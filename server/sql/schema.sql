CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS organizations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL,
 country_code char(2) NOT NULL DEFAULT 'IN', currency char(3) NOT NULL DEFAULT 'INR',
 timezone text NOT NULL DEFAULT 'Asia/Kolkata', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL UNIQUE,
 full_name text NOT NULL, password_hash text NOT NULL, is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS memberships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('owner','admin','manager','dispatcher','viewer')),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,user_id)
);
CREATE TABLE IF NOT EXISTS branches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 name text NOT NULL, address text, city text, country text, phone text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS vehicles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 branch_id uuid REFERENCES branches(id) ON DELETE SET NULL, registration_no text NOT NULL,
 make text, model text, year int, vehicle_type text, vin text, color text,
 status text NOT NULL DEFAULT 'idle' CHECK(status IN ('idle','on_trip','maintenance','inactive')),
 odometer_km numeric(12,1) NOT NULL DEFAULT 0, purchase_date date, insurance_expiry date,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,registration_no)
);
CREATE TABLE IF NOT EXISTS drivers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 branch_id uuid REFERENCES branches(id) ON DELETE SET NULL, full_name text NOT NULL, phone text, email text,
 licence_no text, licence_expiry date, emergency_contact text,
 status text NOT NULL DEFAULT 'available' CHECK(status IN ('available','assigned','inactive')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS trips (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 vehicle_id uuid REFERENCES vehicles(id), driver_id uuid REFERENCES drivers(id),
 origin text NOT NULL, destination text NOT NULL, scheduled_at timestamptz,
 started_at timestamptz, completed_at timestamptz,
 status text NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','ongoing','completed','cancelled')),
 distance_km numeric(12,1), notes text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS maintenance_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 vehicle_id uuid NOT NULL REFERENCES vehicles(id), title text NOT NULL, provider text,
 cost numeric(12,2) NOT NULL DEFAULT 0, due_date date,
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','completed','cancelled')),
 notes text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS compliance_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 vehicle_id uuid REFERENCES vehicles(id), driver_id uuid REFERENCES drivers(id),
 document_type text NOT NULL, document_number text, expires_on date NOT NULL,
 status text NOT NULL DEFAULT 'valid', created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(vehicle_id IS NOT NULL OR driver_id IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS expenses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 vehicle_id uuid REFERENCES vehicles(id), category text NOT NULL, amount numeric(12,2) NOT NULL CHECK(amount>=0),
 currency char(3) NOT NULL DEFAULT 'INR', occurred_on date NOT NULL DEFAULT CURRENT_DATE,
 vendor text, description text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS fuel_logs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 vehicle_id uuid NOT NULL REFERENCES vehicles(id), filled_on date NOT NULL DEFAULT CURRENT_DATE,
 litres numeric(12,3) NOT NULL CHECK(litres>0), price_per_litre numeric(12,2) NOT NULL CHECK(price_per_litre>=0),
 odometer_km numeric(12,1), vendor text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS service_partners (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 name text NOT NULL, service_type text, contact_name text, phone text, email text,
 address text, rating numeric(2,1), notes text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rental_bookings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 vehicle_id uuid NOT NULL REFERENCES vehicles(id), customer_name text NOT NULL, customer_email text,
 customer_phone text, start_at timestamptz NOT NULL, end_at timestamptz NOT NULL,
 pickup_location text, dropoff_location text, total_amount numeric(12,2) NOT NULL DEFAULT 0,
 currency char(3) NOT NULL DEFAULT 'INR',
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','active','completed','cancelled')),
 payment_status text NOT NULL DEFAULT 'unpaid' CHECK(payment_status IN ('unpaid','pending','paid','refunded')),
 notes text, created_at timestamptz NOT NULL DEFAULT now(), CHECK(end_at>start_at)
);
CREATE TABLE IF NOT EXISTS invoices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 invoice_number text NOT NULL, customer_name text NOT NULL, customer_email text,
 issue_date date NOT NULL DEFAULT CURRENT_DATE, due_date date,
 subtotal numeric(12,2) NOT NULL DEFAULT 0, tax numeric(12,2) NOT NULL DEFAULT 0,
 total numeric(12,2) NOT NULL DEFAULT 0, currency char(3) NOT NULL DEFAULT 'INR',
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','sent','paid','overdue','void')),
 booking_id uuid REFERENCES rental_bookings(id), notes text, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,invoice_number)
);
CREATE TABLE IF NOT EXISTS gps_locations (
 id bigserial PRIMARY KEY, organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 vehicle_id uuid NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 speed_kph numeric(8,2), heading numeric(6,2), recorded_at timestamptz NOT NULL DEFAULT now(),
 source text NOT NULL DEFAULT 'device'
);
CREATE INDEX IF NOT EXISTS gps_latest_idx ON gps_locations(organization_id,vehicle_id,recorded_at DESC);
CREATE TABLE IF NOT EXISTS notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 user_id uuid REFERENCES users(id) ON DELETE CASCADE, title text NOT NULL, body text NOT NULL,
 read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id bigserial PRIMARY KEY, organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
 user_id uuid REFERENCES users(id), action text NOT NULL, entity_type text NOT NULL,
 entity_id text, metadata jsonb NOT NULL DEFAULT '{}'::jsonb, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vehicles_org_idx ON vehicles(organization_id);
CREATE INDEX IF NOT EXISTS drivers_org_idx ON drivers(organization_id);
CREATE INDEX IF NOT EXISTS trips_org_idx ON trips(organization_id,created_at DESC);
CREATE INDEX IF NOT EXISTS maintenance_org_idx ON maintenance_jobs(organization_id,due_date);
CREATE INDEX IF NOT EXISTS compliance_expiry_idx ON compliance_documents(organization_id,expires_on);
CREATE INDEX IF NOT EXISTS expenses_org_idx ON expenses(organization_id,occurred_on DESC);
CREATE INDEX IF NOT EXISTS rentals_org_idx ON rental_bookings(organization_id,start_at);
CREATE INDEX IF NOT EXISTS invoices_org_idx ON invoices(organization_id,issue_date DESC);
