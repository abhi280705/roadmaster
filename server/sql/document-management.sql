-- RoadMaster: private vehicle and driver document management
-- Run this migration once against the existing RoadMaster database.

CREATE TABLE IF NOT EXISTS documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL
    REFERENCES organizations(id) ON DELETE CASCADE,
  vehicle_id uuid REFERENCES vehicles(id) ON DELETE CASCADE,
  driver_id uuid REFERENCES drivers(id) ON DELETE CASCADE,

  document_type text NOT NULL,
  document_number text,
  expires_on date,

  -- Random storage filename only; actual files remain outside public web assets.
  storage_key text NOT NULL,
  original_filename text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),

  uploaded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verification_note text,
  verified_by uuid REFERENCES users(id) ON DELETE SET NULL,
  verified_at timestamptz,

  version_group_id uuid NOT NULL,
  version_number integer NOT NULL DEFAULT 1 CHECK (version_number > 0),
  is_current boolean NOT NULL DEFAULT true,

  created_at timestamptz NOT NULL DEFAULT now(),

  CHECK (
    (vehicle_id IS NOT NULL AND driver_id IS NULL)
    OR
    (vehicle_id IS NULL AND driver_id IS NOT NULL)
  ),
  UNIQUE (organization_id, version_group_id, version_number)
);

CREATE INDEX IF NOT EXISTS documents_org_created_idx
  ON documents (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS documents_vehicle_idx
  ON documents (organization_id, vehicle_id)
  WHERE vehicle_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS documents_driver_idx
  ON documents (organization_id, driver_id)
  WHERE driver_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS documents_expiry_idx
  ON documents (organization_id, expires_on)
  WHERE expires_on IS NOT NULL;

CREATE INDEX IF NOT EXISTS documents_version_idx
  ON documents (organization_id, version_group_id, version_number DESC);

CREATE UNIQUE INDEX IF NOT EXISTS documents_one_current_version_idx
  ON documents (organization_id, version_group_id)
  WHERE is_current = true;
