
import { Router, Request, Response, NextFunction } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { query } from "./db.js";

const router = Router();

const configs: Record<string, {
  table: string;
  fields: string[];
  required: string[];
  roles?: string[];
}> = {
  vehicles: {
    table: "vehicles",
    fields: [
      "branch_id", "registration_no", "make", "model", "year",
      "vehicle_type", "vin", "color", "status", "odometer_km",
      "purchase_date", "insurance_expiry"
    ],
    required: ["registration_no"]
  },
  drivers: {
    table: "drivers",
    fields: [
      "branch_id", "full_name", "phone", "email", "licence_no",
      "licence_expiry", "emergency_contact", "status"
    ],
    required: ["full_name"]
  },
  trips: {
    table: "trips",
    fields: [
      "vehicle_id", "driver_id", "origin", "destination",
      "scheduled_at", "started_at", "completed_at", "status",
      "distance_km", "notes"
    ],
    required: ["origin", "destination"]
  },
  maintenance: {
    table: "maintenance_jobs",
    fields: [
      "vehicle_id", "title", "provider", "cost",
      "due_date", "status", "notes"
    ],
    required: ["vehicle_id", "title"]
  },
  compliance: {
    table: "compliance_documents",
    fields: [
      "vehicle_id", "driver_id", "document_type",
      "document_number", "expires_on", "status"
    ],
    required: ["document_type", "expires_on"]
  },
  expenses: {
    table: "expenses",
    fields: [
      "vehicle_id", "category", "amount", "currency",
      "occurred_on", "vendor", "description"
    ],
    required: ["category", "amount"]
  },
  fuel: {
    table: "fuel_logs",
    fields: [
      "vehicle_id", "filled_on", "litres",
      "price_per_litre", "odometer_km", "vendor"
    ],
    required: ["vehicle_id", "litres", "price_per_litre"]
  },
  partners: {
    table: "service_partners",
    fields: [
      "name", "service_type", "contact_name", "phone",
      "email", "address", "rating", "notes"
    ],
    required: ["name"]
  },
  rentals: {
    table: "rental_bookings",
    fields: [
      "vehicle_id", "customer_name", "customer_email",
      "customer_phone", "start_at", "end_at",
      "pickup_location", "dropoff_location", "total_amount",
      "currency", "status", "payment_status", "notes"
    ],
    required: [
      "vehicle_id", "customer_name", "start_at", "end_at"
    ]
  },
  invoices: {
    table: "invoices",
    fields: [
      "invoice_number", "customer_name", "customer_email",
      "issue_date", "due_date", "subtotal", "tax", "total",
      "currency", "status", "booking_id", "notes"
    ],
    required: ["invoice_number", "customer_name", "total"]
  },
  branches: {
    table: "branches",
    fields: [
      "name", "address", "city", "country", "phone"
    ],
    required: ["name"]
  }
};

const auth = (
  req: Request,
  res: Response,
  next: NextFunction
) =>
  req.session.organizationId
    ? next()
    : res.status(401).json({ error: "Authentication required" });

const allow = (...roles: string[]) =>
  (req: Request, res: Response, next: NextFunction) =>
    roles.includes(req.session.role || "")
      ? next()
      : res.status(403).json({ error: "Insufficient permissions" });

const org = (req: Request) => req.session.organizationId!;

async function checkRelatedOwnership(
  req: Request,
  resource: string,
  body: any
) {
  const relations: Record<string, Record<string, string>> = {
    vehicles: { branch_id: "branches" },
    drivers: { branch_id: "branches" },
    trips: {
      vehicle_id: "vehicles",
      driver_id: "drivers"
    },
    maintenance: { vehicle_id: "vehicles" },
    compliance: {
      vehicle_id: "vehicles",
      driver_id: "drivers"
    },
    expenses: { vehicle_id: "vehicles" },
    fuel: { vehicle_id: "vehicles" },
    rentals: { vehicle_id: "vehicles" },
    invoices: { booking_id: "rental_bookings" }
  };

  for (const [field, table] of Object.entries(
    relations[resource] || {}
  )) {
    const id = body?.[field];

    if (id) {
      const found = await query(
        `SELECT id FROM ${table}
         WHERE id = $1 AND organization_id = $2`,
        [id, org(req)]
      );

      if (!found.rowCount) {
        return `${field} does not belong to this organization`;
      }
    }
  }

  return null;
}

async function audit(
  req: Request,
  action: string,
  type: string,
  id: string,
  metadata: any = {}
) {
  await query(
    `INSERT INTO audit_logs
     (organization_id, user_id, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      org(req),
      req.session.userId,
      action,
      type,
      id,
      JSON.stringify(metadata)
    ]
  );
}

router.post("/gps/ingest", async (req, res, next) => {
  const token = req.header("x-gps-device-token");

  if (!token || !/^rmd_[a-f0-9]{64}$/.test(token)) {
    return res.status(401).json({
      error: "Missing or invalid GPS device token"
    });
  }

  const p = z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    speedKph: z.number().min(0).optional(),
    heading: z.number().min(0).max(360).optional(),
    recordedAt: z.string().datetime().optional()
  }).safeParse(req.body);

  if (!p.success) {
    return res.status(400).json({
      error: "Invalid GPS payload",
      details: p.error.flatten()
    });
  }

  try {
    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    const deviceResult = await query(
      `SELECT
         id,
         organization_id,
         vehicle_id,
         device_type
       FROM gps_devices
       WHERE token_hash = $1
         AND revoked_at IS NULL`,
      [tokenHash]
    );

    if (!deviceResult.rowCount) {
      return res.status(401).json({
        error: "GPS device is not registered or has been revoked"
      });
    }

    const device = deviceResult.rows[0];
    const x = p.data;

    const result = await query(
      `INSERT INTO gps_locations
       (
         organization_id,
         vehicle_id,
         device_id,
         latitude,
         longitude,
         speed_kph,
         heading,
         recorded_at,
         source
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7,
         COALESCE($8::timestamptz, NOW()),
         $9
       )
       RETURNING *`,
      [
        device.organization_id,
        device.vehicle_id,
        device.id,
        x.latitude,
        x.longitude,
        x.speedKph ?? null,
        x.heading ?? null,
        x.recordedAt ?? null,
        device.device_type
      ]
    );

    await query(
      `UPDATE gps_devices
       SET last_seen_at = NOW()
       WHERE id = $1`,
      [device.id]
    );

    res.status(201).json({
      message: "GPS location received successfully",
      location: result.rows[0]
    });
  } catch (e) {
    next(e);
  }
});

router.use(auth);

router.get("/dashboard", async (req, res, next) => {
  try {
    const o = org(req);

    const [
      vehicles,
      trips,
      maintenance,
      monthlyExpenses,
      compliance,
      rentals,
      drivers,
      expenseBreakdown,
      monthlyExpenseTrend,
      tripPerformance,
      recentActivity
    ] = await Promise.all([
      query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE status = 'on_trip')::int AS on_trip,
           COUNT(*) FILTER (WHERE status = 'maintenance')::int AS maintenance,
           COUNT(*) FILTER (WHERE status = 'idle')::int AS available
         FROM vehicles
         WHERE organization_id = $1`,
        [o]
      ),
      query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE status = 'ongoing')::int AS ongoing,
           COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
           COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
           COUNT(*) FILTER (WHERE status = 'pending')::int AS pending
         FROM trips
         WHERE organization_id = $1`,
        [o]
      ),
      query(
        `SELECT COUNT(*)::int AS open
         FROM maintenance_jobs
         WHERE organization_id = $1
           AND status IN ('open', 'in_progress')`,
        [o]
      ),
      query(
        `SELECT currency, SUM(amount)::numeric(14,2) AS total
         FROM expenses
         WHERE organization_id = $1
           AND occurred_on >= DATE_TRUNC('month', CURRENT_DATE)
           AND occurred_on < DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month'
         GROUP BY currency
         ORDER BY currency`,
        [o]
      ),
      query(
        `SELECT COUNT(*)::int AS due
         FROM compliance_documents
         WHERE organization_id = $1
           AND expires_on >= CURRENT_DATE
           AND expires_on <= CURRENT_DATE + INTERVAL '30 days'`,
        [o]
      ),
      query(
        `SELECT COUNT(*)::int AS pending
         FROM rental_bookings
         WHERE organization_id = $1
           AND status IN ('pending', 'confirmed', 'active')`,
        [o]
      ),
      query(
        `SELECT COUNT(*)::int AS total
         FROM drivers
         WHERE organization_id = $1
           AND status <> 'inactive'`,
        [o]
      ),
      query(
        `SELECT currency, category, SUM(amount)::numeric(14,2) AS total
         FROM expenses
         WHERE organization_id = $1
           AND occurred_on >= CURRENT_DATE - INTERVAL '11 months'
         GROUP BY currency, category
         ORDER BY currency, total DESC`,
        [o]
      ),
      query(
        `SELECT
           currency,
           TO_CHAR(DATE_TRUNC('month', occurred_on), 'YYYY-MM') AS month,
           SUM(amount)::numeric(14,2) AS total
         FROM expenses
         WHERE organization_id = $1
           AND occurred_on >= DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '5 months'
         GROUP BY currency, DATE_TRUNC('month', occurred_on)
         ORDER BY currency, DATE_TRUNC('month', occurred_on)`,
        [o]
      ),
      query(
        `SELECT
           COUNT(*)::int AS total,
           COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
           COUNT(*) FILTER (WHERE status = 'ongoing')::int AS ongoing,
           COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
           COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled
         FROM trips
         WHERE organization_id = $1`,
        [o]
      ),
      query(
        `SELECT
           a.id,
           a.action,
           a.entity_type,
           a.entity_id,
           a.metadata,
           a.created_at,
           u.full_name AS actor
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.user_id
         WHERE a.organization_id = $1
         ORDER BY a.created_at DESC
         LIMIT 8`,
        [o]
      )
    ]);

    const vehicleStats = vehicles.rows[0];
    const tripStats = trips.rows[0];
    const vehicleTotal = Number(vehicleStats.total || 0);
    const tripTotal = Number(tripPerformance.rows[0].total || 0);
    const completedTrips = Number(tripPerformance.rows[0].completed || 0);

    res.json({
      vehicles: vehicleStats,
      trips: tripStats,
      maintenance: maintenance.rows[0],
      // Backward-compatible scalar only when there is one currency.
      // When multiple currencies exist, the frontend should use monthlyExpensesByCurrency.
      monthlyExpenses: monthlyExpenses.rows.length === 1
        ? monthlyExpenses.rows[0].total
        : null,
      monthlyExpensesByCurrency: monthlyExpenses.rows,
      complianceDue: compliance.rows[0].due,
      rentals: rentals.rows[0].pending,
      drivers: drivers.rows[0].total,
      analytics: {
        fleetUtilisation: {
          total: vehicleTotal,
          inUse: Number(vehicleStats.on_trip || 0),
          available: Number(vehicleStats.available || 0),
          maintenance: Number(vehicleStats.maintenance || 0),
          utilisationPercent: vehicleTotal
            ? Number(((Number(vehicleStats.on_trip || 0) / vehicleTotal) * 100).toFixed(1))
            : 0,
          availabilityPercent: vehicleTotal
            ? Number(((Number(vehicleStats.available || 0) / vehicleTotal) * 100).toFixed(1))
            : 0
        },
        tripPerformance: {
          ...tripPerformance.rows[0],
          completionRate: tripTotal
            ? Number(((completedTrips / tripTotal) * 100).toFixed(1))
            : 0
        },
        expensesByCategory: expenseBreakdown.rows,
        monthlyExpenseTrend: monthlyExpenseTrend.rows,
        recentActivity: recentActivity.rows
      }
    });
  } catch (e) {
    next(e);
  }
});

/* Currency-aware reports */
router.get("/reports/summary", async (req, res, next) => {
  try {
    const o = org(req);

    const [expense, monthly, fleet, trip] = await Promise.all([
      query(
        `SELECT
           currency,
           category,
           SUM(amount)::numeric(14,2) AS total
         FROM expenses
         WHERE organization_id = $1
         GROUP BY currency, category
         ORDER BY currency, total DESC`,
        [o]
      ),
      query(
        `SELECT
           currency,
           TO_CHAR(DATE_TRUNC('month', occurred_on), 'YYYY-MM') AS month,
           SUM(amount)::numeric(14,2) AS total
         FROM expenses
         WHERE organization_id = $1
           AND occurred_on >= CURRENT_DATE - INTERVAL '11 months'
         GROUP BY currency, DATE_TRUNC('month', occurred_on)
         ORDER BY currency, DATE_TRUNC('month', occurred_on)`,
        [o]
      ),
      query(
        `SELECT status, COUNT(*)::int AS count
         FROM vehicles
         WHERE organization_id = $1
         GROUP BY status
         ORDER BY status`,
        [o]
      ),
      query(
        `SELECT status, COUNT(*)::int AS count
         FROM trips
         WHERE organization_id = $1
         GROUP BY status
         ORDER BY status`,
        [o]
      )
    ]);

    res.json({
      expensesByCategory: expense.rows,
      monthlyExpenses: monthly.rows,
      vehiclesByStatus: fleet.rows,
      tripsByStatus: trip.rows
    });
  } catch (e) {
    next(e);
  }
});

router.get("/integrations/status", (req, res) =>
  res.json({
    maps: !!(
      process.env.MAPBOX_ACCESS_TOKEN ||
      process.env.GOOGLE_MAPS_API_KEY
    ),
    gpsIngestion: !!process.env.GPS_INGEST_KEY,
    stripe: !!process.env.STRIPE_SECRET_KEY,
    razorpay: !!(
      process.env.RAZORPAY_KEY_ID &&
      process.env.RAZORPAY_KEY_SECRET
    ),
    email: !!process.env.RESEND_API_KEY,
    whatsapp: !!(
      process.env.WHATSAPP_ACCESS_TOKEN &&
      process.env.WHATSAPP_PHONE_NUMBER_ID
    )
  })
);

// Register a hardware or mobile GPS device for a vehicle.
router.post(
  "/gps/devices",
  allow("owner", "admin"),
  async (req, res, next) => {
    const p = z.object({
      vehicleId: z.string().uuid(),
      deviceName: z.string().trim().min(2).max(100),
      deviceType: z.enum(["hardware", "mobile"]),
      provider: z.string().trim().min(2).max(100).default("generic")
    }).safeParse(req.body);

    if (!p.success) {
      return res.status(400).json({
        error: "Invalid GPS device details",
        details: p.error.flatten()
      });
    }

    try {
      const x = p.data;
      const organizationId = org(req);

      const vehicle = await query(
        `SELECT id, registration_no
         FROM vehicles
         WHERE id = $1 AND organization_id = $2`,
        [x.vehicleId, organizationId]
      );

      if (!vehicle.rowCount) {
        return res.status(404).json({
          error: "Vehicle not found in this organization"
        });
      }

      // The raw token is returned only once.
      const token = `rmd_${randomBytes(32).toString("hex")}`;
      const tokenHash = createHash("sha256")
        .update(token)
        .digest("hex");

      const result = await query(
        `INSERT INTO gps_devices
         (
           organization_id,
           vehicle_id,
           device_name,
           device_type,
           provider,
           token_hash
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING
           id,
           vehicle_id,
           device_name,
           device_type,
           provider,
           created_at`,
        [
          organizationId,
          x.vehicleId,
          x.deviceName,
          x.deviceType,
          x.provider,
          tokenHash
        ]
      );

      res.status(201).json({
        message: "GPS device registered successfully",
        device: result.rows[0],
        token,
        warning: "Save this token securely. It cannot be retrieved again."
      });
    } catch (e) {
      next(e);
    }
  }
);

// Revoke a GPS device token.
router.patch(
  "/gps/devices/:id/revoke",
  allow("owner", "admin"),
  async (req, res, next) => {
    const p = z.object({
      id: z.string().uuid()
    }).safeParse(req.params);

    if (!p.success) {
      return res.status(400).json({
        error: "Invalid device ID"
      });
    }

    try {
      const result = await query(
        `UPDATE gps_devices
         SET revoked_at = NOW()
         WHERE id = $1
           AND organization_id = $2
           AND revoked_at IS NULL
         RETURNING id, device_name, revoked_at`,
        [p.data.id, org(req)]
      );

      if (!result.rowCount) {
        return res.status(404).json({
          error: "Active GPS device not found"
        });
      }

      res.json({
        message: "GPS device revoked successfully",
        device: result.rows[0]
      });
    } catch (e) {
      next(e);
    }
  }
);

router.get("/gps/latest", async (req, res, next) => {
  try {
    const r = await query(
      `SELECT DISTINCT ON (g.vehicle_id)
         g.*,
         v.registration_no
       FROM gps_locations g
       JOIN vehicles v
         ON v.id = g.vehicle_id
         AND v.organization_id = g.organization_id
       WHERE g.organization_id = $1
       ORDER BY g.vehicle_id, g.recorded_at DESC`,
      [org(req)]
    );

    res.json(r.rows);
  } catch (e) {
    next(e);
  }
});


router.get(
  "/audit",
  allow("owner", "admin"),
  async (req, res, next) => {
    try {
      const r = await query(
        `SELECT a.*, u.full_name actor
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.user_id
         WHERE a.organization_id = $1
         ORDER BY a.created_at DESC
         LIMIT 300`,
        [org(req)]
      );

      res.json(r.rows);
    } catch (e) {
      next(e);
    }
  }
);

/**
 * Generate one shared notification for each expiry milestone reached.
 * Milestones: 30 days, 15 days, 7 days, and already expired.
 * Safe to run repeatedly: an existing notification with the same title/body
 * is not inserted again.
 */
export async function runComplianceExpiryChecks(organizationId?: string) {
  const values: any[] = organizationId ? [organizationId] : [];
  const orgFilter = organizationId ? 'WHERE x.organization_id = $1' : '';

  const inserted = await query(
    `WITH expiry_items AS (
       SELECT
         v.organization_id,
         'vehicle-insurance:' || v.id::text AS item_key,
         'Vehicle insurance'::text AS document_label,
         'vehicle ' || v.registration_no AS subject_label,
         v.insurance_expiry AS expires_on
       FROM vehicles v
       WHERE v.insurance_expiry IS NOT NULL

       UNION ALL

       SELECT
         d.organization_id,
         'driver-licence:' || d.id::text,
         'Driver licence'::text,
         'driver ' || d.full_name,
         d.licence_expiry
       FROM drivers d
       WHERE d.licence_expiry IS NOT NULL
         AND d.status <> 'inactive'

       UNION ALL

       SELECT
         cd.organization_id,
         'compliance-document:' || cd.id::text,
         INITCAP(cd.document_type) || ' document',
         CASE
           WHEN v.registration_no IS NOT NULL THEN 'vehicle ' || v.registration_no
           WHEN d.full_name IS NOT NULL THEN 'driver ' || d.full_name
           ELSE 'fleet record'
         END,
         cd.expires_on
       FROM compliance_documents cd
       LEFT JOIN vehicles v ON v.id = cd.vehicle_id
       LEFT JOIN drivers d ON d.id = cd.driver_id
       WHERE cd.expires_on IS NOT NULL
     ), staged AS (
       SELECT
         x.*,
         CASE
           WHEN x.expires_on < CURRENT_DATE THEN 'Expired'
           WHEN x.expires_on <= CURRENT_DATE + 7 THEN '7-day reminder'
           WHEN x.expires_on <= CURRENT_DATE + 15 THEN '15-day reminder'
           WHEN x.expires_on <= CURRENT_DATE + 30 THEN '30-day reminder'
           ELSE NULL
         END AS milestone
       FROM expiry_items x
       ${orgFilter}
     ), candidates AS (
       SELECT
         organization_id,
         CASE
           WHEN milestone = 'Expired' THEN document_label || ' expired'
           ELSE document_label || ' expiring'
         END AS title,
         document_label || ' for ' || subject_label ||
           CASE
             WHEN milestone = 'Expired' THEN ' expired on '
             ELSE ' expires on '
           END || TO_CHAR(expires_on, 'DD Mon YYYY') ||
           CASE
             WHEN milestone = 'Expired' THEN ' (expired).'
             ELSE ' (' || milestone || ').'
           END AS body
       FROM staged
       WHERE milestone IS NOT NULL
     )
     INSERT INTO notifications (organization_id, user_id, title, body)
     SELECT c.organization_id, NULL, c.title, c.body
     FROM candidates c
     WHERE NOT EXISTS (
       SELECT 1
       FROM notifications n
       WHERE n.organization_id = c.organization_id
         AND n.user_id IS NULL
         AND n.title = c.title
         AND n.body = c.body
     )`,
    values
  );

  const expired = await query(
    `UPDATE compliance_documents
     SET status = CASE
       WHEN expires_on < CURRENT_DATE THEN 'expired'
       WHEN status = 'expired' THEN 'valid'
       ELSE status
     END
     WHERE (
       (expires_on < CURRENT_DATE AND status <> 'expired')
       OR (expires_on >= CURRENT_DATE AND status = 'expired')
     )
       ${organizationId ? 'AND organization_id = $1' : ''}`,
    values
  );

  return {
    notificationsCreated: inserted.rowCount || 0,
    complianceDocumentsMarkedExpired: expired.rowCount || 0
  };
}

// Owner/admin can run a check immediately for testing or operational review.
router.post('/compliance/check-expiries', allow('owner', 'admin'), async (req, res, next) => {
  try {
    const result = await runComplianceExpiryChecks(org(req));
    res.json({ success: true, ...result });
  } catch (e) {
    next(e);
  }
});

router.get("/notifications", async (req, res, next) => {
  try {
    const r = await query(
      `SELECT *
       FROM notifications
       WHERE organization_id = $1
       AND (user_id = $2 OR user_id IS NULL)
       ORDER BY created_at DESC
       LIMIT 100`,
      [org(req), req.session.userId]
    );

    res.json(r.rows);
  } catch (e) {
    next(e);
  }
});

router.patch(
  "/notifications/:id/read",
  async (req, res, next) => {
    try {
      const r = await query(
        `UPDATE notifications
         SET read_at = now()
         WHERE id = $1
         AND organization_id = $2
         AND (user_id = $3 OR user_id IS NULL)
         RETURNING *`,
        [req.params.id, org(req), req.session.userId]
      );

      if (!r.rowCount) {
        return res.status(404).json({
          error: "Notification not found"
        });
      }

      res.json(r.rows[0]);
    } catch (e) {
      next(e);
    }
  }
);

router.get(
  "/team",
  allow("owner", "admin"),
  async (req, res, next) => {
    try {
      const r = await query(
        `SELECT
           m.id,
           m.role,
           u.id user_id,
           u.full_name,
           u.email,
           m.created_at
         FROM memberships m
         JOIN users u ON u.id = m.user_id
         WHERE m.organization_id = $1
         ORDER BY m.created_at`,
        [org(req)]
      );

      res.json(r.rows);
    } catch (e) {
      next(e);
    }
  }
);

router.patch(
  "/team/:id",
  allow("owner", "admin"),
  async (req, res, next) => {
    const p = z.object({
      role: z.enum([
        "admin", "manager", "dispatcher", "viewer"
      ])
    }).safeParse(req.body);

    if (!p.success) {
      return res.status(400).json({
        error: "Invalid role"
      });
    }

    try {
      const r = await query(
        `UPDATE memberships
         SET role = $1
         WHERE id = $2
         AND organization_id = $3
         AND role <> 'owner'
         RETURNING *`,
        [p.data.role, req.params.id, org(req)]
      );

      if (!r.rowCount) {
        return res.status(404).json({
          error: "Membership not found or owner role cannot be changed"
        });
      }

      res.json(r.rows[0]);
    } catch (e) {
      next(e);
    }
  }
);

router.get("/:resource", async (req, res, next) => {
  if (req.params.resource === "team") return next();

  const cfg = configs[req.params.resource];

  if (!cfg) {
    return res.status(404).json({
      error: "Unknown resource"
    });
  }

  try {
    const r = await query(
      `SELECT * FROM ${cfg.table}
       WHERE organization_id = $1
       ORDER BY created_at DESC
       LIMIT 500`,
      [org(req)]
    );

    res.json(r.rows);
  } catch (e) {
    next(e);
  }
});

router.post(
  "/:resource",
  allow("owner", "admin", "manager", "dispatcher"),
  async (req, res, next) => {
    const cfg = configs[req.params.resource];

    if (!cfg) {
      return res.status(404).json({
        error: "Unknown resource"
      });
    }

    const b = req.body || {};

    for (const f of cfg.required) {
      if (b[f] === undefined || b[f] === null || b[f] === "") {
        return res.status(400).json({
          error: `${f} is required`
        });
      }
    }

    const fields = cfg.fields.filter(f => b[f] !== undefined);

    if (!fields.length) {
      return res.status(400).json({
        error: "No supported fields supplied"
      });
    }

    try {
      const relationError = await checkRelatedOwnership(
        req,
        req.params.resource,
        b
      );

      if (relationError) {
        return res.status(400).json({
          error: relationError
        });
      }

      const values = fields.map(f => b[f]);
      const cols = ["organization_id", ...fields];
      const params = [org(req), ...values];

      const sql = `
        INSERT INTO ${cfg.table} (${cols.join(",")})
        VALUES (${params.map((_, i) => `$${i + 1}`).join(",")})
        RETURNING *
      `;

      const r = await query(sql, params);

      await audit(
        req,
        "create",
        req.params.resource,
        r.rows[0].id
      );

      res.status(201).json(r.rows[0]);
    } catch (e: any) {
      if (e.code === "23505") {
        return res.status(409).json({
          error: "A record with these details already exists"
        });
      }

      if (e.code === "23503") {
        return res.status(400).json({
          error: "Related record not found in this organization"
        });
      }

      next(e);
    }
  }
);

router.patch(
  "/:resource/:id",
  allow("owner", "admin", "manager", "dispatcher"),
  async (req, res, next) => {
    const cfg = configs[req.params.resource];

    if (!cfg) {
      return res.status(404).json({
        error: "Unknown resource"
      });
    }

    const fields = cfg.fields.filter(
      f => req.body?.[f] !== undefined
    );

    if (!fields.length) {
      return res.status(400).json({
        error: "No supported fields supplied"
      });
    }

    try {
      const relationError = await checkRelatedOwnership(
        req,
        req.params.resource,
        req.body
      );

      if (relationError) {
        return res.status(400).json({
          error: relationError
        });
      }

      const values = fields.map(f => req.body[f]);
      const sets = fields.map(
        (f, i) => `${f} = $${i + 1}`
      );

      const r = await query(
        `UPDATE ${cfg.table}
         SET ${sets.join(",")}
         WHERE id = $${fields.length + 1}
         AND organization_id = $${fields.length + 2}
         RETURNING *`,
        [...values, req.params.id, org(req)]
      );

      if (!r.rowCount) {
        return res.status(404).json({
          error: "Record not found"
        });
      }

      await audit(
        req,
        "update",
        req.params.resource,
        req.params.id
      );

      res.json(r.rows[0]);
    } catch (e: any) {
      if (e.code === "23503") {
        return res.status(400).json({
          error: "Related record not found in this organization"
        });
      }

      next(e);
    }
  }
);

router.delete(
  "/:resource/:id",
  allow("owner", "admin"),
  async (req, res, next) => {
    const cfg = configs[req.params.resource];

    if (!cfg) {
      return res.status(404).json({
        error: "Unknown resource"
      });
    }

    try {
      const r = await query(
        `DELETE FROM ${cfg.table}
         WHERE id = $1 AND organization_id = $2
         RETURNING id`,
        [req.params.id, org(req)]
      );

      if (!r.rowCount) {
        return res.status(404).json({
          error: "Record not found"
        });
      }

      await audit(
        req,
        "delete",
        req.params.resource,
        req.params.id
      );

      res.status(204).end();
    } catch (e: any) {
      if (e.code === "23503") {
        return res.status(409).json({
          error: "This record is linked to other records and cannot be deleted"
        });
      }

      next(e);
    }
  }
);

export default router;
