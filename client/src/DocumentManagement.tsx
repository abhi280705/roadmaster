
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Upload, FileText, Download, Eye, History, RefreshCw,
  ShieldCheck, Search, X, CheckCircle2, Clock, AlertCircle
} from "lucide-react";

type OwnerType = "vehicle" | "driver";

type DocumentRecord = {
  id: string;
  vehicle_id: string | null;
  driver_id: string | null;
  document_type: string;
  document_number: string | null;
  expires_on: string | null;
  verification_status: "pending" | "verified" | "rejected";
  verification_note?: string | null;
  version_group_id: string;
  version_number: number;
  is_current: boolean;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  registration_no?: string | null;
  driver_name?: string | null;
  created_at: string;
};

type Owner = {
  id: string;
  registration_no?: string;
  full_name?: string;
};

const documentTypes = {
  vehicle: ["RC", "Insurance", "PUC", "Permit", "Fitness Certificate", "Other"],
  driver: ["Driving Licence", "Fitness Certificate", "Other"]
};

async function request<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    credentials: "include",
    ...options
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }

  return data as T;
}

function formatDate(value?: string | null) {
  if (!value) return "Not provided";
  return new Date(value).toLocaleDateString();
}

function formatSize(bytes: number) {
  if (!bytes) return "—";
  return bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function StatusBadge({ status }: { status: string }) {
  const className =
    status === "verified" ? "doc-status verified" :
    status === "rejected" ? "doc-status rejected" :
    "doc-status pending";

  return <span className={className}>{status}</span>;
}

export default function DocumentManagement() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [vehicles, setVehicles] = useState<Owner[]>([]);
  const [drivers, setDrivers] = useState<Owner[]>([]);
  const [ownerType, setOwnerType] = useState<OwnerType>("vehicle");
  const [ownerId, setOwnerId] = useState("");
  const [documentType, setDocumentType] = useState("RC");
  const [documentNumber, setDocumentNumber] = useState("");
  const [expiresOn, setExpiresOn] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [versions, setVersions] = useState<DocumentRecord[] | null>(null);
  const [selectedDocument, setSelectedDocument] = useState<DocumentRecord | null>(null);
  const [verificationNote, setVerificationNote] = useState("");

  const owners = ownerType === "vehicle" ? vehicles : drivers;

  const load = useCallback(async () => {
    setBusy(true);
    setError("");

    try {
      const [docs, vehicleRows, driverRows] = await Promise.all([
        request<DocumentRecord[]>("/api/documents"),
        request<Owner[]>("/api/vehicles"),
        request<Owner[]>("/api/drivers")
      ]);

      setDocuments(docs);
      setVehicles(vehicleRows);
      setDrivers(driverRows);
    } catch (e: any) {
      setError(e.message || "Unable to load documents.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setOwnerId("");
    setDocumentType(ownerType === "vehicle" ? "RC" : "Driving Licence");
  }, [ownerType]);

  const visibleDocuments = useMemo(() => {
    return documents.filter(document => {
      const statusMatch =
        filter === "all" ||
        document.verification_status === filter;

      const text = [
        document.document_type,
        document.document_number,
        document.original_filename,
        document.registration_no,
        document.driver_name
      ].join(" ").toLowerCase();

      return statusMatch && text.includes(search.toLowerCase());
    });
  }, [documents, filter, search]);

  const counts = useMemo(() => ({
    total: documents.filter(d => d.is_current).length,
    pending: documents.filter(d => d.is_current && d.verification_status === "pending").length,
    verified: documents.filter(d => d.is_current && d.verification_status === "verified").length,
    rejected: documents.filter(d => d.is_current && d.verification_status === "rejected").length
  }), [documents]);

  async function uploadDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!ownerId) {
      setError(`Select a ${ownerType} first.`);
      return;
    }

    if (!file) {
      setError("Choose a document file to upload.");
      return;
    }

    const allowedTypes = [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/webp"
    ];

    if (!allowedTypes.includes(file.type)) {
      setError("Only PDF, JPG, PNG and WEBP files are allowed.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("The maximum file size is 10 MB.");
      return;
    }

    const form = new FormData();
    form.append("ownerType", ownerType);
    form.append("ownerId", ownerId);
    form.append("documentType", documentType);
    form.append("documentNumber", documentNumber);
    form.append("expiresOn", expiresOn);
    form.append("file", file);

    setUploading(true);

    try {
      await request("/api/documents", {
        method: "POST",
        body: form
      });

      setSuccess("Document uploaded successfully.");
      setDocumentNumber("");
      setExpiresOn("");
      setFile(null);

      const input = document.getElementById("document-file") as HTMLInputElement | null;
      if (input) input.value = "";

      await load();
    } catch (e: any) {
      setError(e.message || "Document upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function previewDocument(document: DocumentRecord) {
    window.open(
      `/api/documents/${document.id}/file`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  function downloadDocument(document: DocumentRecord) {
    window.open(
      `/api/documents/${document.id}/download`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  async function loadVersions(document: DocumentRecord) {
    setError("");
    setSelectedDocument(document);

    try {
      const result = await request<DocumentRecord[]>(
        `/api/documents/versions/${document.version_group_id}`
      );
      setVersions(result);
    } catch (e: any) {
      setError(e.message || "Unable to load version history.");
    }
  }

  async function updateVerification(
    document: DocumentRecord,
    status: "pending" | "verified" | "rejected"
  ) {
    setError("");
    setSuccess("");

    if (status === "rejected" && !verificationNote.trim()) {
      setError("Enter a reason before rejecting the document.");
      return;
    }

    try {
      await request(`/api/documents/${document.id}/verification`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          verificationStatus: status,
          verificationNote: verificationNote.trim()
        })
      });

      setSuccess(`Document marked as ${status}.`);
      setVerificationNote("");
      await load();

      if (selectedDocument) {
        const updatedVersions = await request<DocumentRecord[]>(
          `/api/documents/versions/${selectedDocument.version_group_id}`
        );
        setVersions(updatedVersions);
      }
    } catch (e: any) {
      setError(e.message || "Unable to update verification status.");
    }
  }

  return (
    <div className="documents-page">
      <div className="documents-intro">
        <div>
          <span className="doc-eyebrow">FLEET RECORDS</span>
          <h2>Document Management</h2>
          <p>Store, review and manage vehicle and driver documents.</p>
        </div>

        <button className="secondary" onClick={load} disabled={busy}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <div className="doc-stat-grid">
        <div className="doc-stat">
          <span>Total current documents</span>
          <strong>{counts.total}</strong>
        </div>
        <div className="doc-stat">
          <span>Pending review</span>
          <strong>{counts.pending}</strong>
        </div>
        <div className="doc-stat">
          <span>Verified</span>
          <strong>{counts.verified}</strong>
        </div>
        <div className="doc-stat">
          <span>Rejected</span>
          <strong>{counts.rejected}</strong>
        </div>
      </div>

      {error && <div className="error doc-message">{error}</div>}
      {success && <div className="doc-success doc-message">{success}</div>}

      <div className="doc-layout">
        <form className="panel doc-upload" onSubmit={uploadDocument}>
          <div className="panelhead">
            <div>
              <h2>Upload a document</h2>
              <p className="muted">Add a file to a vehicle or driver profile.</p>
            </div>
            <Upload size={20} />
          </div>

          <label>
            Document owner
            <select
              value={ownerType}
              onChange={e => setOwnerType(e.target.value as OwnerType)}
            >
              <option value="vehicle">Vehicle</option>
              <option value="driver">Driver</option>
            </select>
          </label>

          <label>
            Select {ownerType}
            <select
              value={ownerId}
              onChange={e => setOwnerId(e.target.value)}
              required
            >
              <option value="">Choose {ownerType}…</option>
              {owners.map(owner => (
                <option key={owner.id} value={owner.id}>
                  {ownerType === "vehicle"
                    ? owner.registration_no
                    : owner.full_name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Document type
            <select
              value={documentType}
              onChange={e => setDocumentType(e.target.value)}
            >
              {documentTypes[ownerType].map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </label>

          <label>
            Document number <span className="doc-optional">Optional</span>
            <input
              value={documentNumber}
              onChange={e => setDocumentNumber(e.target.value)}
              placeholder="Enter document number"
            />
          </label>

          <label>
            Expiry date <span className="doc-optional">Optional</span>
            <input
              type="date"
              value={expiresOn}
              onChange={e => setExpiresOn(e.target.value)}
            />
          </label>

          <label className="doc-file-label" htmlFor="document-file">
            <Upload size={18} />
            <span>{file ? file.name : "Choose PDF or image file"}</span>
            <small>PDF, JPG, PNG or WEBP · Maximum 10 MB</small>
          </label>

          <input
            id="document-file"
            className="doc-file-input"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
            onChange={e => setFile(e.target.files?.[0] || null)}
          />

          <button className="primary full" disabled={uploading}>
            <Upload size={16} />
            {uploading ? "Uploading…" : "Upload document"}
          </button>
        </form>

        <div className="panel doc-library">
          <div className="panelhead doc-library-head">
            <div>
              <h2>Document library</h2>
              <p className="muted">All documents belonging to this workspace.</p>
            </div>
            <FileText size={20} />
          </div>

          <div className="doc-toolbar">
            <div className="doc-search">
              <Search size={15} />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search documents…"
              />
            </div>

            <select value={filter} onChange={e => setFilter(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {busy ? (
            <div className="empty">Loading documents…</div>
          ) : visibleDocuments.length === 0 ? (
            <div className="empty">
              <FileText size={28} />
              <p>No documents found.</p>
              <small>Upload a vehicle or driver document to get started.</small>
            </div>
          ) : (
            <div className="doc-list">
              {visibleDocuments.map(document => (
                <article className="doc-item" key={document.id}>
                  <div className="doc-file-icon">
                    <FileText size={21} />
                  </div>

                  <div className="doc-main">
                    <div className="doc-title-row">
                      <strong>{document.document_type}</strong>
                      <StatusBadge status={document.verification_status} />
                      {document.is_current && (
                        <span className="doc-current">Current version</span>
                      )}
                    </div>

                    <p>
                      {document.registration_no ||
                        document.driver_name ||
                        "Workspace document"}
                      {document.document_number
                        ? ` · ${document.document_number}`
                        : ""}
                    </p>

                    <small>
                      {document.original_filename} · Version {document.version_number}
                      {" · "}{formatSize(document.size_bytes)}
                    </small>

                    <small>
                      Expires: {formatDate(document.expires_on)}
                    </small>

                    {document.verification_note && (
                      <small className="doc-note">
                        Note: {document.verification_note}
                      </small>
                    )}
                  </div>

                  <div className="doc-actions">
                    <button
                      className="iconbtn"
                      title="Preview"
                      onClick={() => previewDocument(document)}
                    >
                      <Eye size={16} />
                    </button>

                    <button
                      className="iconbtn"
                      title="Download"
                      onClick={() => downloadDocument(document)}
                    >
                      <Download size={16} />
                    </button>

                    <button
                      className="iconbtn"
                      title="Version history"
                      onClick={() => loadVersions(document)}
                    >
                      <History size={16} />
                    </button>
                  </div>

                  {document.is_current && (
                    <div className="doc-review">
                      <input
                        value={verificationNote}
                        onChange={e => setVerificationNote(e.target.value)}
                        placeholder="Verification note / rejection reason"
                      />

                      <button
                        className="doc-verify-btn"
                        onClick={() => updateVerification(document, "verified")}
                      >
                        <CheckCircle2 size={14} /> Verify
                      </button>

                      <button
                        className="doc-reject-btn"
                        onClick={() => updateVerification(document, "rejected")}
                      >
                        <AlertCircle size={14} /> Reject
                      </button>

                      {document.verification_status !== "pending" && (
                        <button
                          className="textbtn"
                          onClick={() => updateVerification(document, "pending")}
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>

      {versions && selectedDocument && (
        <div className="overlay" onClick={() => setVersions(null)}>
          <div className="modal doc-version-modal" onClick={e => e.stopPropagation()}>
            <div className="panelhead">
              <div>
                <h2>Document version history</h2>
                <p className="muted">{selectedDocument.document_type}</p>
              </div>
              <button
                type="button"
                className="iconbtn"
                onClick={() => setVersions(null)}
              >
                <X size={18} />
              </button>
            </div>

            {versions.map(version => (
              <div className="doc-version-row" key={version.id}>
                <div>
                  <strong>Version {version.version_number}</strong>
                  <small>{version.original_filename}</small>
                  <small>Uploaded {formatDate(version.created_at)}</small>
                </div>

                <div className="doc-version-actions">
                  {version.is_current && (
                    <span className="doc-current">Current</span>
                  )}
                  <StatusBadge status={version.verification_status} />
                  <button
                    className="iconbtn"
                    title="Preview this version"
                    onClick={() => previewDocument(version)}
                  >
                    <Eye size={15} />
                  </button>
                  <button
                    className="iconbtn"
                    title="Download this version"
                    onClick={() => downloadDocument(version)}
                  >
                    <Download size={15} />
                  </button>
                </div>
              </div>
            ))}

            <div className="modalfoot">
              <button className="secondary" onClick={() => setVersions(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
