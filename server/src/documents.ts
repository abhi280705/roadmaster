import { Router, Request, Response, NextFunction } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { pool, query } from "./db.js";

const router = Router();

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp"
]);

const storageRoot = path.resolve(
  process.env.DOCUMENT_STORAGE_PATH || ".roadmaster-private-documents"
);

const storage = multer.diskStorage({
  destination: async (_req, _file, callback) => {
    try {
      await mkdir(storageRoot, { recursive: true });
      callback(null, storageRoot);
    } catch (error) {
      callback(error as Error, storageRoot);
    }
  },
  filename: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase().slice(0, 12);
    callback(null, `${randomUUID()}${extension}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return callback(new Error("Only PDF, JPG, PNG and WEBP files are allowed"));
    }
    callback(null, true);
  }
});

const auth = (req: Request, res: Response, next: NextFunction) => {
  if (!req.session.organizationId || !req.session.userId) {
    return res.status(401).json({ error: "Authentication required" });
  }
  next();
};

const org = (req: Request) => req.session.organizationId!;
const user = (req: Request) => req.session.userId!;

const ownerTable = (ownerType: string) => {
  if (ownerType === "vehicle") return "vehicles";
  if (ownerType === "driver") return "drivers";
  return null;
};

async function checkOwner(ownerType: string, ownerId: string, organizationId: string) {
  const table = ownerTable(ownerType);
  if (!table) return false;

  const result = await query(
    `SELECT id FROM ${table} WHERE id = $1 AND organization_id = $2`,
    [ownerId, organizationId]
  );
  return Boolean(result.rowCount);
}

router.use(auth);

/**
 * List documents for the signed-in organization.
 * Optional query parameters: vehicleId, driverId, verificationStatus.
 */
router.get("/", async (req, res, next) => {
  try {
    const values: any[] = [org(req)];
    const conditions = ["d.organization_id = $1"];

    if (req.query.vehicleId) {
      values.push(String(req.query.vehicleId));
      conditions.push(`d.vehicle_id = $${values.length}`);
    }

    if (req.query.driverId) {
      values.push(String(req.query.driverId));
      conditions.push(`d.driver_id = $${values.length}`);
    }

    if (req.query.verificationStatus) {
      values.push(String(req.query.verificationStatus));
      conditions.push(`d.verification_status = $${values.length}`);
    }

    const result = await query(
      `SELECT d.id, d.vehicle_id, d.driver_id, d.document_type,
              d.document_number, d.expires_on, d.verification_status,
              d.version_group_id, d.version_number, d.is_current,
              d.original_filename, d.mime_type, d.size_bytes,
              d.uploaded_by, d.verified_by, d.verified_at,
              d.verification_note, d.created_at,
              v.registration_no, dr.full_name AS driver_name
       FROM documents d
       LEFT JOIN vehicles v
         ON v.id = d.vehicle_id AND v.organization_id = d.organization_id
       LEFT JOIN drivers dr
         ON dr.id = d.driver_id AND dr.organization_id = d.organization_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY d.created_at DESC`,
      values
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

/**
 * Upload a new document or a new version.
 * multipart/form-data fields:
 * ownerType=vehicle|driver, ownerId, documentType,
 * documentNumber?, expiresOn?, versionGroupId?
 * file=<PDF/JPG/PNG/WEBP>
 */
router.post("/", upload.single("file"), async (req, res, next) => {
  const file = req.file;

  try {
    if (!file) {
      return res.status(400).json({ error: "A document file is required" });
    }

    const { ownerType, ownerId, documentType } = req.body as {
      ownerType?: string;
      ownerId?: string;
      documentType?: string;
    };

    if (!ownerType || !ownerId || !documentType?.trim()) {
      return res.status(400).json({
        error: "ownerType, ownerId and documentType are required"
      });
    }

    if (!["vehicle", "driver"].includes(ownerType)) {
      return res.status(400).json({ error: "ownerType must be vehicle or driver" });
    }

    if (!(await checkOwner(ownerType, ownerId, org(req)))) {
      return res.status(404).json({ error: "Vehicle or driver not found in this organization" });
    }

    const vehicleId = ownerType === "vehicle" ? ownerId : null;
    const driverId = ownerType === "driver" ? ownerId : null;
    const requestedGroupId = req.body.versionGroupId
      ? String(req.body.versionGroupId)
      : null;

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      let versionGroupId = requestedGroupId || randomUUID();
      let versionNumber = 1;

      if (requestedGroupId) {
        const previous = await client.query(
          `SELECT id, vehicle_id, driver_id, document_type,
                  version_number AS latest_version
           FROM documents
           WHERE organization_id = $1 AND version_group_id = $2
           ORDER BY version_number DESC
           LIMIT 1
           FOR UPDATE`,
          [org(req), requestedGroupId]
        );

        if (!previous.rowCount) {
          throw new Error("Document version group was not found");
        }

        const old = previous.rows[0];
        if (
          old.vehicle_id !== vehicleId ||
          old.driver_id !== driverId ||
          old.document_type !== documentType
        ) {
          throw new Error("A new version must belong to the same owner and document type");
        }

        versionNumber = Number(old.latest_version) + 1;

        await client.query(
          `UPDATE documents
           SET is_current = false
           WHERE organization_id = $1
             AND version_group_id = $2`,
          [org(req), requestedGroupId]
        );
      }

      const inserted = await client.query(
        `INSERT INTO documents
         (organization_id, vehicle_id, driver_id, document_type,
          document_number, expires_on, storage_key, original_filename,
          mime_type, size_bytes, uploaded_by, version_group_id,
          version_number, is_current)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true)
         RETURNING id, vehicle_id, driver_id, document_type,
                   document_number, expires_on, verification_status,
                   version_group_id, version_number, is_current,
                   original_filename, mime_type, size_bytes, created_at`,
        [
          org(req),
          vehicleId,
          driverId,
          documentType.trim(),
          req.body.documentNumber || null,
          req.body.expiresOn || null,
          file.filename,
          file.originalname,
          file.mimetype,
          file.size,
          user(req),
          versionGroupId,
          versionNumber
        ]
      );

      await client.query("COMMIT");
      res.status(201).json(inserted.rows[0]);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error: any) {
    next(error);
  }
});

/**
 * Download or preview a document. Files are never served from a public static folder.
 */
router.get("/:id/file", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT storage_key, original_filename, mime_type
       FROM documents
       WHERE id = $1 AND organization_id = $2`,
      [req.params.id, org(req)]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: "Document not found" });
    }

    const document = result.rows[0];
    const filePath = path.join(storageRoot, path.basename(document.storage_key));

    try {
      await stat(filePath);
    } catch {
      return res.status(404).json({ error: "Stored document file is missing" });
    }

    res.setHeader("Content-Type", document.mime_type);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${String(document.original_filename).replace(/["\\r\\n]/g, "_")}"`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
});

/**
 * Explicit download endpoint.
 */
router.get("/:id/download", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT storage_key, original_filename, mime_type
       FROM documents
       WHERE id = $1 AND organization_id = $2`,
      [req.params.id, org(req)]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: "Document not found" });
    }

    const document = result.rows[0];
    const filePath = path.join(storageRoot, path.basename(document.storage_key));

    try {
      await stat(filePath);
    } catch {
      return res.status(404).json({ error: "Stored document file is missing" });
    }

    res.download(filePath, document.original_filename);
  } catch (error) {
    next(error);
  }
});

/**
 * Verify or reject a document. Only owner/admin roles may change verification.
 */
router.patch("/:id/verification", async (req, res, next) => {
  try {
    if (!["owner", "admin"].includes(req.session.role || "")) {
      return res.status(403).json({ error: "Only owners and admins can verify documents" });
    }

    const status = req.body?.verificationStatus;
    const note = typeof req.body?.verificationNote === "string"
      ? req.body.verificationNote.trim().slice(0, 1000)
      : null;

    if (!["pending", "verified", "rejected"].includes(status)) {
      return res.status(400).json({
        error: "verificationStatus must be pending, verified or rejected"
      });
    }

    const result = await query(
      `UPDATE documents
       SET verification_status = $1,
           verification_note = $2,
           verified_by = CASE
             WHEN $1 = 'pending' THEN NULL::uuid
             ELSE $3::uuid
           END,
           verified_at = CASE
             WHEN $1 = 'pending' THEN NULL::timestamptz
             ELSE now()
           END
       WHERE id = $4::uuid
         AND organization_id = $5::uuid
       RETURNING id, verification_status, verification_note,
                 verified_by, verified_at`,
      [status, note, user(req), req.params.id, org(req)]
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: "Document not found" });
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

/**
 * List all versions belonging to a logical document.
 */
router.get("/versions/:versionGroupId", async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, document_type, original_filename, mime_type,
              size_bytes, version_number, is_current,
              verification_status, created_at, uploaded_by
       FROM documents
       WHERE organization_id = $1 AND version_group_id = $2
       ORDER BY version_number DESC`,
      [org(req), req.params.versionGroupId]
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.use((error: any, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof multer.MulterError) {
    const message = error.code === "LIMIT_FILE_SIZE"
      ? "File must be 10 MB or smaller"
      : "Document upload failed";
    return res.status(400).json({ error: message });
  }

  if (error?.message?.includes("Only PDF")) {
    return res.status(400).json({ error: error.message });
  }

  if (
    error?.message?.includes("version group") ||
    error?.message?.includes("same owner")
  ) {
    return res.status(400).json({ error: error.message });
  }

  console.error("Document route error:", error);
  res.status(500).json({ error: "Document operation failed" });
});

export default router;
