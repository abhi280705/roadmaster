# RoadMaster SaaS — Full-stack implementation

RoadMaster is a multi-tenant fleet operations platform. This release expands the initial starter into a usable local SaaS foundation with organization-scoped APIs and working workflows for vehicles, drivers, trips, maintenance, compliance, expenses, fuel, rental bookings, service partners, invoices, GPS location ingestion, notifications, reports, branches, team members and audit history.

## Stack
- React + TypeScript + Vite
- Node.js + Express + TypeScript
- PostgreSQL
- Argon2 password hashing, PostgreSQL-backed sessions
- Zod request validation, Helmet, rate limiting
- Docker Compose for local PostgreSQL

## Requirements
- Node.js 20+
- npm 10+
- Docker Desktop (recommended) OR PostgreSQL 15+

## Quick start (Mac)
```bash
cp .env.example .env
# Change SESSION_SECRET and optionally configure provider credentials.
docker compose up -d db
npm install
npm run db:migrate
npm run dev
```
Frontend: http://localhost:5173
API health: http://localhost:5000/api/health

Register your company through the UI. The registering user becomes the organization owner.

## Environment
See `.env.example`. `SESSION_SECRET` must be a long random secret in production.
Optional integrations:
- `MAPBOX_ACCESS_TOKEN` or `GOOGLE_MAPS_API_KEY` for map rendering/geocoding
- `GPS_INGEST_KEY` for authenticated device/server GPS ingestion
- `STRIPE_SECRET_KEY` or `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` for payment gateway integration
- `RESEND_API_KEY` or SMTP configuration for outbound email
- WhatsApp Business Cloud API credentials for WhatsApp messages

The app never pretends an external integration is active when credentials are absent. The `/api/integrations/status` endpoint reports configuration status. GPS location ingestion is implemented; real-time vehicle GPS still requires a device/mobile app/telematics provider to send coordinates. Payment and messaging provider credentials and webhook setup are required before real money/messages are processed.

## Included workflows
- Organization signup, login, logout, session identity
- Organization data isolation on tenant-owned API resources
- Role-based permissions (owner/admin/manager/dispatcher/viewer)
- CRUD APIs and UI for fleet and business records
- Rental booking lifecycle and invoice/payment status records
- GPS location ingestion and latest-location API
- Dashboard KPIs, reports, CSV export from the browser
- In-app notifications, audit log, team and branch records
- Search, refresh, add/edit/delete for supported resource screens

## API overview
All endpoints are under `/api`. Auth:
- `POST /auth/register`
- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/me`

Resource APIs:
- `GET/POST /:resource`
- `PATCH/DELETE /:resource/:id`
- `GET /dashboard`
- `GET /reports/summary`
- `GET /gps/latest`
- `POST /gps/ingest` (requires `x-gps-ingest-key`)
- `GET /integrations/status`
- `GET /audit`
- `GET /notifications`
- `PATCH /notifications/:id/read`

Resource names: `vehicles`, `drivers`, `trips`, `maintenance`, `compliance`, `expenses`, `fuel`, `rentals`, `partners`, `invoices`, `branches`, `team`.

## Security and production checklist
This is a substantial runnable application foundation, but public production launch still requires:
1. Set HTTPS and production cookie settings behind a trusted proxy.
2. Set strong secrets; configure allowed origins.
3. Add email verification, password reset and MFA.
4. Configure object storage + malware scanning before accepting uploaded documents.
5. Configure real payment provider checkout + signed webhooks; never store card data.
6. Connect telematics devices/mobile GPS clients and define consent/retention policies.
7. Configure email/WhatsApp provider templates and opt-in compliance.
8. Add automated integration/e2e tests, monitoring, backups, restore drills and independent penetration testing.
9. Review local tax, privacy, employment, transport and rental regulations for each operating country.

## Development phases
Phase 1: Core fleet CRUD, auth, tenant isolation, dashboard and reports.
Phase 2: Business operations (rentals, service partners, invoices, branches, team).
Phase 3: GPS ingestion, alerts, notifications and integration configuration.
Phase 4: Production hardening and external provider activation.

The current source includes the first three phases' application workflows and provider integration seams. Provider credentials and real devices are external dependencies, not something source code can manufacture.
