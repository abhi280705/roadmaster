-- RoadMaster GPS Platform
-- Additive migration: preserves existing GPS records.

CREATE TABLE IF NOT EXISTS gps_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    organization_id UUID NOT NULL
        REFERENCES organizations(id) ON DELETE CASCADE,

    vehicle_id UUID NOT NULL
        REFERENCES vehicles(id) ON DELETE CASCADE,

    device_name TEXT NOT NULL,

    device_type TEXT NOT NULL
        CHECK (device_type IN ('hardware', 'mobile')),

    provider TEXT NOT NULL DEFAULT 'generic',

    token_hash CHAR(64) NOT NULL UNIQUE,

    last_seen_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    revoked_at TIMESTAMPTZ
);

-- Link incoming GPS points to the device that reported them.
ALTER TABLE gps_locations
ADD COLUMN IF NOT EXISTS device_id UUID
REFERENCES gps_devices(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS gps_devices_org_vehicle_idx
ON gps_devices(organization_id, vehicle_id);

CREATE INDEX IF NOT EXISTS gps_devices_active_idx
ON gps_devices(organization_id)
WHERE revoked_at IS NULL;

CREATE INDEX IF NOT EXISTS gps_locations_device_time_idx
ON gps_locations(device_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS gps_locations_org_time_idx
ON gps_locations(organization_id, recorded_at DESC);
