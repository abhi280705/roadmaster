import DocumentManagement from "./DocumentManagement";
import GPSMap from "./GPSMap";
import { useEffect, useMemo, useState } from "react";
import {
  Car, LayoutDashboard, Route, Wrench, ShieldCheck, Users, Fuel,
  BarChart3, Lock, FileText, Settings, Plus, Search, LogOut, Menu,
  RefreshCw, Trash2, Edit3, MapPin, Bell, Building2, Handshake,
  Receipt, CalendarDays, Download
} from "lucide-react";

type Field = {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: string[];
  relation?: "vehicles" | "drivers";
};

const sections: any[] = [
  { name: "Overview", key: "dashboard", icon: LayoutDashboard },
  { name: "Vehicles", key: "vehicles", icon: Car },
  { name: "Drivers", key: "drivers", icon: Users },
  { name: "Trips & Dispatch", key: "trips", icon: Route },
  { name: "Maintenance", key: "maintenance", icon: Wrench },
  { name: "Compliance", key: "compliance", icon: ShieldCheck },
  { name: "Documents", key: "documents", icon: FileText },
  { name: "Fuel Logs", key: "fuel", icon: Fuel },
  { name: "Expenses", key: "expenses", icon: Receipt },
  { name: "Rental Bookings", key: "rentals", icon: CalendarDays },
  { name: "Service Partners", key: "partners", icon: Handshake },
  { name: "Invoices", key: "invoices", icon: FileText },
  { name: "Branches", key: "branches", icon: Building2 },
  { name: "GPS Tracking", key: "gps", icon: MapPin },
  { name: "Reports", key: "reports", icon: BarChart3 },
  { name: "Team & Roles", key: "team", icon: Users },
  { name: "Audit Log", key: "audit", icon: Lock },
  { name: "Integrations", key: "integrations", icon: Settings },
  { name: "Notifications", key: "notifications", icon: Bell }
];

const config: Record<string, {
  title: string;
  fields: Field[];
  columns: string[];
}> = {
  vehicles: {
    title: "Vehicles",
    fields: [
      { key: "registration_no", label: "Registration number", required: true },
      { key: "make", label: "Make" },
      { key: "model", label: "Model" },
      { key: "year", label: "Year", type: "number" },
      { key: "vehicle_type", label: "Vehicle type" },
      { key: "vin", label: "VIN / chassis number" },
      { key: "color", label: "Color" },
      {
        key: "status", label: "Status", type: "select",
        options: ["idle", "on_trip", "maintenance", "inactive"]
      },
      { key: "odometer_km", label: "Odometer (km)", type: "number" },
      { key: "insurance_expiry", label: "Insurance expiry", type: "date" }
    ],
    columns: [
      "registration_no", "make", "model", "vehicle_type",
      "status", "odometer_km", "insurance_expiry"
    ]
  },

  drivers: {
    title: "Drivers",
    fields: [
      { key: "full_name", label: "Full name", required: true },
      { key: "phone", label: "Phone" },
      { key: "email", label: "Email", type: "email" },
      { key: "licence_no", label: "Licence number" },
      { key: "licence_expiry", label: "Licence expiry", type: "date" },
      { key: "emergency_contact", label: "Emergency contact" },
      {
        key: "status", label: "Status", type: "select",
        options: ["available", "assigned", "inactive"]
      }
    ],
    columns: [
      "full_name", "phone", "email", "licence_no",
      "licence_expiry", "status"
    ]
  },

  trips: {
    title: "Trips",
    fields: [
      { key: "vehicle_id", label: "Vehicle", relation: "vehicles" },
      { key: "driver_id", label: "Driver", relation: "drivers" },
      { key: "origin", label: "Origin", required: true },
      { key: "destination", label: "Destination", required: true },
      { key: "scheduled_at", label: "Scheduled time", type: "datetime-local" },
      {
        key: "status", label: "Status", type: "select",
        options: ["scheduled", "ongoing", "completed", "cancelled"]
      },
      { key: "distance_km", label: "Distance (km)", type: "number" },
      { key: "notes", label: "Notes" }
    ],
    columns: [
      "origin", "destination", "scheduled_at",
      "status", "distance_km"
    ]
  },

  maintenance: {
    title: "Maintenance jobs",
    fields: [
      {
        key: "vehicle_id",
        label: "Vehicle registration",
        relation: "vehicles",
        required: true
      },
      { key: "title", label: "Work required", required: true },
      { key: "provider", label: "Workshop / provider" },
      { key: "cost", label: "Cost", type: "number" },
      { key: "due_date", label: "Due date", type: "date" },
      {
        key: "status", label: "Status", type: "select",
        options: ["open", "in_progress", "completed", "cancelled"]
      },
      { key: "notes", label: "Notes" }
    ],
    columns: [
      "vehicle_id", "title", "provider",
      "cost", "due_date", "status"
    ]
  },

  compliance: {
    title: "Compliance documents",
    fields: [
      {
        key: "vehicle_id",
        label: "Vehicle registration (optional)",
        relation: "vehicles"
      },
      {
        key: "driver_id",
        label: "Driver (optional)",
        relation: "drivers"
      },
      {
        key: "document_type",
        label: "Document type",
        required: true,
        type: "select",
        options: [
          "Insurance",
          "PUC",
          "Fitness Certificate",
          "Permit",
          "Driving Licence",
          "Other"
        ]
      },
      { key: "document_number", label: "Document number" },
      {
        key: "expires_on",
        label: "Expiry date",
        type: "date",
        required: true
      },
      {
        key: "status",
        label: "Status",
        type: "select",
        options: ["valid", "expired", "pending"]
      }
    ],
    columns: [
      "document_type", "document_number",
      "expires_on", "status"
    ]
  },

  fuel: {
    title: "Fuel logs",
    fields: [
      {
        key: "vehicle_id",
        label: "Vehicle registration",
        relation: "vehicles",
        required: true
      },
      { key: "filled_on", label: "Date", type: "date" },
      { key: "litres", label: "Litres", type: "number", required: true },
      { key: "price_per_litre", label: "Price per litre", type: "number", required: true },
      { key: "odometer_km", label: "Odometer (km)", type: "number" },
      { key: "vendor", label: "Fuel station" }
    ],
    columns: [
      "vehicle_id", "filled_on", "litres",
      "price_per_litre", "odometer_km", "vendor"
    ]
  },

  expenses: {
    title: "Expenses",
    fields: [
      {
        key: "vehicle_id",
        label: "Vehicle registration",
        relation: "vehicles"
      },
      { key: "category", label: "Category", required: true },
      { key: "amount", label: "Amount", type: "number", required: true },
      {
        key: "currency", label: "Currency", type: "select",
        options: ["INR", "USD", "GBP", "EUR", "AED"]
      },
      { key: "occurred_on", label: "Date", type: "date" },
      { key: "vendor", label: "Vendor" },
      { key: "description", label: "Description" }
    ],
    columns: [
      "category", "amount", "currency",
      "occurred_on", "vendor", "description"
    ]
  },

  rentals: {
    title: "Rental bookings",
    fields: [
      {
        key: "vehicle_id",
        label: "Vehicle registration",
        relation: "vehicles",
        required: true
      },
      { key: "customer_name", label: "Customer name", required: true },
      { key: "customer_email", label: "Customer email", type: "email" },
      { key: "customer_phone", label: "Customer phone" },
      { key: "start_at", label: "Start", type: "datetime-local", required: true },
      { key: "end_at", label: "End", type: "datetime-local", required: true },
      { key: "pickup_location", label: "Pickup location" },
      { key: "dropoff_location", label: "Drop-off location" },
      { key: "total_amount", label: "Total amount", type: "number" },
      {
        key: "currency", label: "Currency", type: "select",
        options: ["INR", "USD", "GBP", "EUR", "AED"]
      },
      {
        key: "status", label: "Booking status", type: "select",
        options: ["pending", "confirmed", "active", "completed", "cancelled"]
      },
      {
        key: "payment_status", label: "Payment status", type: "select",
        options: ["unpaid", "pending", "paid", "refunded"]
      },
      { key: "notes", label: "Notes" }
    ],
    columns: [
      "customer_name", "vehicle_id", "start_at", "end_at",
      "total_amount", "status", "payment_status"
    ]
  },

  partners: {
    title: "Service partners",
    fields: [
      { key: "name", label: "Business name", required: true },
      { key: "service_type", label: "Service type" },
      { key: "contact_name", label: "Contact person" },
      { key: "phone", label: "Phone" },
      { key: "email", label: "Email", type: "email" },
      { key: "address", label: "Address" },
      { key: "rating", label: "Rating (0–5)", type: "number" },
      { key: "notes", label: "Notes" }
    ],
    columns: [
      "name", "service_type", "contact_name",
      "phone", "email", "rating"
    ]
  },

  invoices: {
    title: "Invoices",
    fields: [
      { key: "invoice_number", label: "Invoice number", required: true },
      { key: "customer_name", label: "Customer name", required: true },
      { key: "customer_email", label: "Customer email", type: "email" },
      { key: "issue_date", label: "Issue date", type: "date" },
      { key: "due_date", label: "Due date", type: "date" },
      { key: "subtotal", label: "Subtotal", type: "number" },
      { key: "tax", label: "Tax", type: "number" },
      { key: "total", label: "Total", type: "number", required: true },
      {
        key: "currency", label: "Currency", type: "select",
        options: ["INR", "USD", "GBP", "EUR", "AED"]
      },
      {
        key: "status", label: "Status", type: "select",
        options: ["draft", "sent", "paid", "overdue", "void"]
      },
      { key: "notes", label: "Notes" }
    ],
    columns: [
      "invoice_number", "customer_name", "issue_date",
      "due_date", "total", "currency", "status"
    ]
  },

  branches: {
    title: "Branches",
    fields: [
      { key: "name", label: "Branch name", required: true },
      { key: "address", label: "Address" },
      { key: "city", label: "City" },
      { key: "country", label: "Country" },
      { key: "phone", label: "Phone" }
    ],
    columns: ["name", "city", "country", "phone"]
  }
};

async function api(path: string, opts: any = {}) {
  const r = await fetch("/api" + path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...opts.headers
    },
    ...opts
  });

  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(e.error || `Request failed (${r.status})`);
  }

  return r.status === 204 ? null : r.json();
}

function nice(v: any) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export default function App() {
  const [me, setMe] = useState<any>(null);
  const [page, setPage] = useState("dashboard");
  const [data, setData] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [authMode, setAuthMode] = useState("register");
  const [mobile, setMobile] = useState(false);
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [search, setSearch] = useState("");
  const [notificationFilter, setNotificationFilter] = useState("all");
  const [report, setReport] = useState<any>(null);
  const [relations, setRelations] = useState<any>({
    vehicles: [],
    drivers: []
  });

  async function load() {
    if (!me) return;

    setBusy(true);
    setError("");

    try {
      if (page === "dashboard") {
        setStats(await api("/dashboard"));
      } else if (page === "reports") {
        setReport(await api("/reports/summary"));
      } else if (page === "gps") {
        setData(await api("/gps/latest"));
      } else if (page === "audit") {
        setData(await api("/audit"));
      } else if (page === "notifications") {
        setData(await api("/notifications"));
      } else if (page === "team") {
        setData(await api("/team"));
      } else if (config[page]) {
        setData(await api("/" + page));
      } else if (page === "integrations") {
        setData([await api("/integrations/status")]);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    api("/auth/me").then(setMe).catch(() => setMe(null));
  }, []);

  useEffect(() => {
    load();
  }, [page, me]);

useEffect(() => {
  if (page !== "gps" || !me) return;

  const interval = window.setInterval(async () => {
    try {
      const locations = await api("/gps/latest");
      setData(locations);
    } catch (e: any) {
      setError(e.message);
    }
  }, 15000);

  return () => window.clearInterval(interval);
}, [page, me]);


  async function authSubmit(e: any) {
    e.preventDefault();
    setError("");

    try {
      const f = e.currentTarget;

      const result = authMode === "register"
        ? await api("/auth/register", {
            method: "POST",
            body: JSON.stringify({
              organizationName: f.organizationName.value,
              fullName: f.fullName.value,
              email: f.email.value,
              password: f.password.value,
              countryCode: f.countryCode.value,
              currency: f.currency.value
            })
          })
        : await api("/auth/login", {
            method: "POST",
            body: JSON.stringify({
              email: f.email.value,
              password: f.password.value
            })
          });

      setMe(result);
    } catch (x: any) {
      setError(x.message);
    }
  }

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    setMe(null);
  }

  async function loadRelations() {
    const needsVehicles = [
      "trips",
      "maintenance",
      "compliance",
      "fuel",
      "expenses",
      "rentals"
    ].includes(page);

    const needsDrivers = ["trips", "compliance"].includes(page);

    const [vehicles, drivers] = await Promise.all([
      needsVehicles ? api("/vehicles") : Promise.resolve([]),
      needsDrivers ? api("/drivers") : Promise.resolve([])
    ]);

    setRelations({ vehicles, drivers });
  }

  async function openNew() {
    setEditing(null);
    setForm({});
    setError("");

    try {
      await loadRelations();
      setModal(true);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function openEdit(row: any) {
    setEditing(row);
    setError("");

    const next: any = {};
    (config[page]?.fields || []).forEach(f => {
      next[f.key] = row[f.key] ?? "";
    });

    setForm(next);

    try {
      await loadRelations();
      setModal(true);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function save(e: any) {
    e.preventDefault();
    setError("");

    try {
      const payload = { ...form };

      for (const k of Object.keys(payload)) {
        if (payload[k] === "") delete payload[k];
      }

      if (editing) {
        await api(`/${page}/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
      } else {
        await api(`/${page}`, {
          method: "POST",
          body: JSON.stringify(payload)
        });
      }

      setModal(false);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function remove(row: any) {
    if (!confirm("Delete this record? This cannot be undone.")) return;

    try {
      await api(`/${page}/${row.id}`, { method: "DELETE" });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const filtered = useMemo(
    () => data.filter(row =>
      JSON.stringify(row).toLowerCase().includes(search.toLowerCase())
    ),
    [data, search]
  );

  const unreadNotifications = useMemo(
    () => data.filter(n => !n.read_at),
    [data]
  );

  const visibleNotifications = useMemo(
    () => filtered.filter(n =>
      notificationFilter === "unread" ? !n.read_at : true
    ),
    [filtered, notificationFilter]
  );

  function exportCsv() {
    const rows = filtered;
    if (!rows.length) return;

    const keys = Object.keys(rows[0]).filter(
      k => k !== "organization_id"
    );

    const csv = [
      keys.join(","),
      ...rows.map(r =>
        keys.map(k =>
          `"${String(r[k] ?? "").replaceAll('"', '""')}"`
        ).join(",")
      )
    ].join("\n");

    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([csv], { type: "text/csv" })
    );
    a.download = `roadmaster-${page}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!me) {
    return (
      <div className="auth">
        <form className="authbox" onSubmit={authSubmit}>
          <div className="brandmark">
            ↗ <b>RoadMaster</b>
            <small>FLEET · SERVICE · COMPLIANCE</small>
          </div>

          <h1>
            {authMode === "register"
              ? "Create your workspace"
              : "Welcome back"}
          </h1>

          <p>One workspace for your fleet operations.</p>

          {authMode === "register" && (
            <>
              <input
                name="organizationName"
                placeholder="Company / organization name"
                required
              />
              <input
                name="fullName"
                placeholder="Your full name"
                required
              />
              <div className="twocol">
                <input
                  name="countryCode"
                  defaultValue="IN"
                  maxLength={2}
                  aria-label="Country code"
                />
                <input
                  name="currency"
                  defaultValue="INR"
                  maxLength={3}
                  aria-label="Currency"
                />
              </div>
            </>
          )}

          <input
            name="email"
            type="email"
            placeholder="Work email"
            required
          />

          <input
            name="password"
            type="password"
            minLength={authMode === "register" ? 12 : 1}
            placeholder={
              authMode === "register"
                ? "Password (minimum 12 characters)"
                : "Password"
            }
            required
          />

          {error && <div className="error">{error}</div>}

          <button className="primary">
            {authMode === "register"
              ? "Create workspace"
              : "Sign in"}
          </button>

          <button
            type="button"
            className="link"
            onClick={() =>
              setAuthMode(
                authMode === "register" ? "login" : "register"
              )
            }
          >
            {authMode === "register"
              ? "Already have an account? Sign in"
              : "Create a new company workspace"}
          </button>

          <small>
            Organization records are separated by server-side tenant checks.
          </small>
        </form>
      </div>
    );
  }

  const section =
    sections.find(s => s.key === page) || sections[0];
  const cfg = config[page];

  return (
    <div className="shell">
      <aside className={mobile ? "sidebar open" : "sidebar"}>
        <div className="brandmark">
          ↗ <b>RoadMaster</b>
          <small>FLEET OPERATIONS</small>
        </div>

        <div className="orglabel">{me.organization.name}</div>

        <nav>
          {sections.map(s => (
            <button
              key={s.key}
              className={page === s.key ? "navitem active" : "navitem"}
              onClick={() => {
                setPage(s.key);
                setMobile(false);
                setSearch("");
              }}
            >
              <s.icon size={17} />
              {s.name}
            </button>
          ))}
        </nav>

        <div className="sidefoot">
          <Lock size={15} /> Private workspace · {me.role}
        </div>
      </aside>

      <main className="main">
        <header>
          <button
            className="iconbtn mobilemenu"
            onClick={() => setMobile(!mobile)}
          >
            <Menu />
          </button>

          <div className="search">
            <Search size={16} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search current records…"
            />
          </div>

          <div className="headright">
            <span className="secure">
              <Lock size={14} /> Secure session
            </span>

            <div className="user">
              <b>{me.user.name}</b>
              <small>{me.user.email}</small>
            </div>

            <button
              className="iconbtn"
              onClick={logout}
              title="Sign out"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <section className="content">
          <div className="pagehead">
            <div>
              <h1>{section.name}</h1>
              <p>
                {page === "dashboard"
                  ? "A clear view of your vehicles, people and operations."
                  : `Manage ${section.name.toLowerCase()} for ${me.organization.name}.`}
              </p>
            </div>

            <div className="actions">
              {cfg && (
                <>
                  <button className="secondary" onClick={exportCsv}>
                    <Download size={16} /> Export CSV
                  </button>

                  <button className="primary" onClick={openNew}>
                    <Plus size={17} /> Add{" "}
                    {cfg.title.replace(/s$/, "").toLowerCase()}
                  </button>
                </>
              )}

{!cfg && page !== "documents" && (
  <button className="secondary" onClick={load}>
                
                  <RefreshCw size={16} /> Refresh
                </button>
              )}
            </div>
          </div>

          {error && <div className="error banner">{error}</div>}
          {page === "documents" && <DocumentManagement />}

          {page === "dashboard" && (
            <>
              {stats && (
                <>
                  <div className="stats">
                    <Stat label="Total vehicles" value={stats.vehicles?.total} />
                    <Stat label="Vehicles on trips" value={stats.vehicles?.on_trip} />
                    <Stat label="Active drivers" value={stats.drivers} />
                    <Stat label="Open maintenance" value={stats.maintenance?.open} />
                    <Stat label="Compliance due · 30 days" value={stats.complianceDue} />
                    <Stat label="Active rental bookings" value={stats.rentals} />
                    <Stat label="Trips in progress" value={stats.trips?.ongoing} />
                  </div>

                  <section className="dash-section">
                    <div className="dash-section-title">
                      <div><span className="eyebrow">FLEET INTELLIGENCE</span><h2>Operational overview</h2></div>
                      <span className="live-label"><i /> Based on saved records</span>
                    </div>
                    <div className="dash-grid dash-grid-two">
                      <FleetUtilisation data={stats.analytics?.fleetUtilisation} />
                      <TripPerformance data={stats.analytics?.tripPerformance} />
                    </div>
                  </section>

                  <section className="dash-section">
                    <div className="dash-section-title">
                      <div><span className="eyebrow">FINANCIAL INTELLIGENCE</span><h2>Expense analytics</h2></div>
                    </div>
                    <div className="dash-grid dash-grid-two">
                      <ExpenseBreakdown rows={stats.analytics?.expensesByCategory || []} />
                      <ExpenseTrend rows={stats.analytics?.monthlyExpenseTrend || []} />
                    </div>
                  </section>

                  <section className="dash-section">
                    <div className="dash-section-title">
                      <div><span className="eyebrow">WORKSPACE HISTORY</span><h2>Recent activity</h2></div>
                      <button className="text-action" onClick={() => setPage("audit")}>View audit log →</button>
                    </div>
                    <ActivityFeed rows={stats.analytics?.recentActivity || []} />
                  </section>
                </>
              )}

              {!stats && !busy && <div className="panel empty">Dashboard data is not available yet. Use Refresh to try again.</div>}

              <div className="panel">
                <div className="panelhead"><h2>Operational shortcuts</h2></div>
                <div className="shortcutgrid">
                  {[
                    ["Add a vehicle", "vehicles", Car],
                    ["Register a driver", "drivers", Users],
                    ["Schedule a trip", "trips", Route],
                    ["Create a rental", "rentals", CalendarDays],
                    ["Log maintenance", "maintenance", Wrench],
                    ["Record an expense", "expenses", Receipt]
                  ].map(([label, key, Icon]: any) => (
                    <button className="shortcut" key={key} onClick={() => setPage(key)}>
                      <Icon /><b>{label}</b><span>Open module →</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="panel">
                <h2>Getting started</h2>
                <p className="muted">Add your fleet and drivers first. Then schedule trips, record maintenance, attach compliance expiry dates and track operating costs. GPS requires a device or mobile app to send location data.</p>
              </div>
            </>
          )}

          {cfg && (
            <div className="panel">
              <div className="panelhead">
                <h2>
                  {cfg.title}{" "}
                  <span className="count">{filtered.length} records</span>
                </h2>

                <button className="iconbtn" onClick={load}>
                  <RefreshCw size={17} />
                </button>
              </div>

              {busy ? (
                "Loading records…"
              ) : !filtered.length ? (
                <div className="empty">
                  {data.length
                    ? "No matching records."
                    : "No records yet. Add your first record to get started."}
                </div>
              ) : (
                <div className="tablewrap">
                  <table>
                    <thead>
                      <tr>
                        {cfg.columns.map(k => (
                          <th key={k}>{k.replaceAll("_", " ")}</th>
                        ))}
                        <th>Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filtered.map(row => (
                        <tr key={row.id}>
                          {cfg.columns.map(k => (
                            <td key={k}>{nice(row[k])}</td>
                          ))}

                          <td>
                            <div className="rowactions">
                              <button
                                className="iconbtn"
                                onClick={() => openEdit(row)}
                                title="Edit"
                              >
                                <Edit3 size={15} />
                              </button>

                              <button
                                className="iconbtn danger"
                                onClick={() => remove(row)}
                                title="Delete"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {page === "gps" && (
            <div className="panel">
              <div className="panelhead">
                <h2>Latest reported vehicle locations</h2>
                <button className="iconbtn" onClick={load}>
                  <RefreshCw size={17} />
                </button>
              </div>

              <p className="muted">
  Vehicle locations are displayed on the live map.
  Connected GPS trackers and mobile applications report
  coordinates automatically. Locations refresh every 15 seconds.
</p>

<div
  style={{
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "14px",
    margin: "20px 0"
  }}
>
  <div className="panel" style={{ margin: 0, padding: "18px" }}>
    <p className="muted">Vehicles reporting</p>
    <h2>{data.length}</h2>
    <span className="muted">Vehicles with GPS records</span>
  </div>

  <div className="panel" style={{ margin: 0, padding: "18px" }}>
    <p className="muted">Moving vehicles</p>
    <h2>
      {data.filter((row: any) => Number(row.speed_kph) > 0).length}
    </h2>
    <span className="muted">Reported speed above 0 km/h</span>
  </div>

  <div className="panel" style={{ margin: 0, padding: "18px" }}>
    <p className="muted">Last GPS update</p>
    <h2 style={{ fontSize: "17px" }}>
      {data.length
        ? new Date(
            Math.max(...data.map((row: any) =>
              new Date(row.recorded_at).getTime()
            ))
          ).toLocaleTimeString()
        : "No updates"}
    </h2>
    <span className="muted">Most recent recorded location</span>
  </div>
</div>

              <div style={{ margin: "20px 0" }}>
  <GPSMap locations={data} />
</div>

              {!filtered.length ? (
                <div className="empty">No GPS reports received yet.</div>
              ) : (
                <DataTable
                  rows={filtered}
                  keys={[
                    "registration_no", "latitude", "longitude",
                    "speed_kph", "heading", "recorded_at", "source"
                  ]}
                />
              )}
            </div>
          )}

          {page === "reports" && (
            <div className="reportgrid">
              {busy ? (
                <div className="panel">Loading reports...</div>
              ) : report ? (
                <>
                  <Report
                    title="Expenses by category"
                    rows={report.expensesByCategory}
                    label="category"
                    showCurrency
                  />
                  <Report
                    title="Monthly expenses"
                    rows={report.monthlyExpenses}
                    label="month"
                    showCurrency
                  />
                  <Report
                    title="Fleet status"
                    rows={report.vehiclesByStatus}
                    label="status"
                  />
                  <Report
                    title="Trip status"
                    rows={report.tripsByStatus}
                    label="status"
                  />
                </>
              ) : (
                <div className="panel">No report data available.</div>
              )}
            </div>
          )}

          {page === "integrations" && (
            <div className="panel">
              <h2>Connected service configuration</h2>
              <p className="muted">
                Set provider credentials in the server environment.
                Restart the API after changing them.
              </p>

              {data[0] && (
                <div className="integrationgrid">
                  {Object.entries(data[0]).map(([k, v]: any) => (
                    <div className="integration" key={k}>
                      <b>{k.replaceAll(/([A-Z])/g, " $1")}</b>
                      <span className={v ? "connected" : "disconnected"}>
                        {v ? "Configured" : "Not configured"}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <p className="muted">
                This status checks configuration presence only. It does
                not verify provider account approval, webhook delivery
                or live transactions.
              </p>
            </div>
          )}

          {page === "team" && (
            <div className="panel">
              <h2>Workspace members</h2>
              <p className="muted">
                Invite flow is not enabled in this release. Existing
                memberships and role changes are visible to owners and admins.
              </p>
              <DataTable
                rows={filtered}
                keys={["full_name", "email", "role", "created_at"]}
              />
            </div>
          )}

          {page === "audit" && (
            <div className="panel">
              <h2>Recent workspace activity</h2>
              <DataTable
                rows={filtered}
                keys={[
                  "actor", "action", "entity_type",
                  "entity_id", "created_at"
                ]}
              />
            </div>
          )}

          {page === "notifications" && (
            <div className="notification-center">
              <div className="notification-summary">
                <div>
                  <span className="eyebrow">WORKSPACE INBOX</span>
                  <h2>Notifications</h2>
                  <p>Keep track of updates and actions across your fleet.</p>
                </div>
                <div className="notification-count">
                  <strong>{unreadNotifications.length}</strong>
                  <span>Unread</span>
                </div>
              </div>

              <div className="notification-toolbar">
                <div className="notification-tabs">
                  <button
                    className={notificationFilter === "all" ? "active" : ""}
                    onClick={() => setNotificationFilter("all")}
                  >All ({data.length})</button>
                  <button
                    className={notificationFilter === "unread" ? "active" : ""}
                    onClick={() => setNotificationFilter("unread")}
                  >Unread ({unreadNotifications.length})</button>
                </div>
                <div className="notification-actions">
                  <button className="iconbtn" onClick={load} title="Refresh notifications">
                    <RefreshCw size={16} />
                  </button>
                  {unreadNotifications.length > 0 && (
                    <button
                      className="notification-markall"
                      onClick={async () => {
                        try {
                          await Promise.all(unreadNotifications.map(n =>
                            api(`/notifications/${n.id}/read`, { method: "PATCH" })
                          ));
                          await load();
                        } catch (e: any) {
                          setError(e.message);
                        }
                      }}
                    >Mark all as read</button>
                  )}
                </div>
              </div>

              {!visibleNotifications.length ? (
                <div className="notification-empty">
                  <div className="notification-empty-icon"><Bell size={22} /></div>
                  <b>{notificationFilter === "unread" ? "You're all caught up" : "No notifications yet"}</b>
                  <span>{notificationFilter === "unread" ? "There are no unread notifications." : "New workspace updates will appear here."}</span>
                </div>
              ) : (
                <div className="notification-list">
                  {visibleNotifications.map(n => (
                    <article className={`notification-card ${n.read_at ? "is-read" : "is-unread"}`} key={n.id}>
                      <div className="notification-card-icon"><Bell size={16} /></div>
                      <div className="notification-card-content">
                        <div className="notification-card-heading">
                          <b>{n.title || "Workspace notification"}</b>
                          {!n.read_at && <span className="unread-pill">NEW</span>}
                        </div>
                        <p>{n.body || "There is an update in your workspace."}</p>
                        <time>{n.created_at ? new Date(n.created_at).toLocaleString() : "Date unavailable"}</time>
                      </div>
                      {!n.read_at && (
                        <button
                          className="notification-read-btn"
                          onClick={async () => {
                            try {
                              await api(`/notifications/${n.id}/read`, { method: "PATCH" });
                              await load();
                            } catch (e: any) {
                              setError(e.message);
                            }
                          }}
                        >Mark read</button>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      {modal && cfg && (
        <div className="overlay">
          <form className="modal" onSubmit={save}>
            <div className="panelhead">
              <h2>
                {editing ? "Edit" : "Add"} {cfg.title}
              </h2>

              <button
                type="button"
                className="iconbtn"
                onClick={() => setModal(false)}
              >
                ✕
              </button>
            </div>

            <div className="formgrid">
              {cfg.fields.map(f => (
                <label key={f.key}>
                  {f.label}

                  {f.relation ? (
                    <select
                      required={f.required}
                      value={form[f.key] ?? ""}
                      onChange={e =>
                        setForm({
                          ...form,
                          [f.key]: e.target.value
                        })
                      }
                    >
                      <option value="">
                        Select {f.relation === "vehicles"
                          ? "vehicle"
                          : "driver"}…
                      </option>

                      {relations[f.relation].map((item: any) => (
                        <option key={item.id} value={item.id}>
                          {f.relation === "vehicles"
                            ? item.registration_no
                            : item.full_name}
                        </option>
                      ))}
                    </select>
                  ) : f.options ? (
                    <select
                      required={f.required}
                      value={form[f.key] ?? ""}
                      onChange={e =>
                        setForm({
                          ...form,
                          [f.key]: e.target.value
                        })
                      }
                    >
                      <option value="">Select…</option>
                      {f.options.map(o => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required={f.required}
                      type={f.type || "text"}
                      step={f.type === "number" ? "any" : undefined}
                      value={form[f.key] ?? ""}
                      onChange={e =>
                        setForm({
                          ...form,
                          [f.key]: e.target.value
                        })
                      }
                    />
                  )}
                </label>
              ))}
            </div>

            <div className="modalfoot">
              <button
                type="button"
                className="secondary"
                onClick={() => setModal(false)}
              >
                Cancel
              </button>

              <button className="primary">
                {editing ? "Save changes" : "Create record"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: any) {
  return (
    <div className="stat">
      <span>{label}</span>
      <b>{value ?? 0}</b>
      <small>From your saved records</small>
    </div>
  );
}


function money(value: any, currency = "") {
  const amount = Number(value || 0);
  return `${currency ? currency + " " : ""}${amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function FleetUtilisation({ data }: any) {
  const d = data || {};
  const total = Number(d.total || 0);
  const parts = [
    { label: "In use", value: Number(d.inUse || 0), color: "#3478f6" },
    { label: "Available", value: Number(d.available || 0), color: "#19a784" },
    { label: "Maintenance", value: Number(d.maintenance || 0), color: "#e5a13a" }
  ];
  let offset = 0;
  const gradient = total ? parts.map(part => {
    const from = offset; offset += (part.value / total) * 100;
    return `${part.color} ${from}% ${offset}%`;
  }).join(", ") : "#e9edf4 0% 100%";
  return <div className="analytics-card">
    <div className="analytics-card-head"><div><h3>Fleet utilisation</h3><p>How your vehicles are currently allocated</p></div><span className="card-icon">▣</span></div>
    <div className="fleet-chart-wrap">
      <div className="donut" style={{ background: `conic-gradient(${gradient})` }}><div><strong>{Number(d.utilisationPercent || 0)}%</strong><small>in use</small></div></div>
      <div className="legend-list">{parts.map(part => <div className="legend-row" key={part.label}><i style={{ background: part.color }} /><span>{part.label}</span><b>{part.value}</b></div>)}<div className="legend-total"><span>Total fleet</span><b>{total}</b></div></div>
    </div>
    {!total && <p className="empty-hint">Add vehicles to see fleet utilisation.</p>}
  </div>;
}

function TripPerformance({ data }: any) {
  const d = data || {};
  const total = Number(d.total || 0);
  const parts = [
    { label: "Completed", value: Number(d.completed || 0), color: "#19a784" },
    { label: "Ongoing", value: Number(d.ongoing || 0), color: "#3478f6" },
    { label: "Pending / scheduled", value: Number(d.pending || 0), color: "#e5a13a" },
    { label: "Cancelled", value: Number(d.cancelled || 0), color: "#d66b73" }
  ];
  return <div className="analytics-card">
    <div className="analytics-card-head"><div><h3>Trip performance</h3><p>Trip status distribution across your workspace</p></div><span className="card-icon">↗</span></div>
    <div className="trip-rate"><strong>{Number(d.completionRate || 0)}%</strong><span>completion rate</span><small>{total} total trips</small></div>
    <div className="stacked-bar">{parts.map(part => <i key={part.label} style={{ width: `${total ? (part.value / total) * 100 : 0}%`, background: part.color }} />)}</div>
    <div className="trip-legend">{parts.map(part => <div key={part.label}><i style={{ background: part.color }} /><span>{part.label}</span><b>{part.value}</b></div>)}</div>
    {!total && <p className="empty-hint">Trips will appear here once scheduled.</p>}
  </div>;
}

function ExpenseBreakdown({ rows }: any) {
  const groups = Object.entries((rows || []).reduce((acc: any, row: any) => {
    const currency = row.currency || "Unspecified";
    (acc[currency] ||= []).push(row);
    return acc;
  }, {}));
  return <div className="analytics-card">
    <div className="analytics-card-head"><div><h3>Spending by category</h3><p>Expense totals grouped by currency</p></div><span className="card-icon">₹</span></div>
    {!groups.length ? <p className="empty-hint">No expense records in the reporting period.</p> : groups.map(([currency, items]: any) => {
      const max = Math.max(1, ...items.map((r: any) => Number(r.total || 0)));
      return <div className="currency-group" key={currency}><div className="currency-heading">{currency}</div>{items.slice(0, 7).map((r: any, i: number) => <div className="expense-row" key={`${currency}-${r.category}-${i}`}><div><span>{r.category || "Uncategorised"}</span><b>{money(r.total, currency)}</b></div><div className="expense-track"><i style={{ width: `${(Number(r.total || 0) / max) * 100}%` }} /></div></div>)}</div>;
    })}
  </div>;
}

function ExpenseTrend({ rows }: any) {
  const groups = Object.entries((rows || []).reduce((acc: any, row: any) => {
    const currency = row.currency || "Unspecified";
    (acc[currency] ||= []).push(row);
    return acc;
  }, {}));
  return <div className="analytics-card">
    <div className="analytics-card-head"><div><h3>Monthly expense trend</h3><p>Last six months, shown separately by currency</p></div><span className="card-icon">⌁</span></div>
    {!groups.length ? <p className="empty-hint">Monthly spending will appear when expenses are recorded.</p> : groups.map(([currency, items]: any) => {
      const max = Math.max(1, ...items.map((r: any) => Number(r.total || 0)));
      return <div className="trend-group" key={currency}><div className="currency-heading">{currency}</div><div className="trend-chart">{items.map((r: any) => <div className="trend-column" key={`${currency}-${r.month}`} title={`${r.month}: ${money(r.total, currency)}`}><div className="trend-bar-area"><i style={{ height: `${Math.max(3, (Number(r.total || 0) / max) * 100)}%` }} /></div><span>{new Date(`${r.month}-01T00:00:00`).toLocaleDateString("en", { month: "short" })}</span></div>)}</div></div>;
    })}
  </div>;
}

function ActivityFeed({ rows }: any) {
  if (!rows?.length) return <div className="analytics-card"><p className="empty-hint">No activity has been recorded yet.</p></div>;
  return <div className="analytics-card activity-feed">{rows.map((row: any, index: number) => <div className="activity-row" key={row.id || index}><div className="activity-dot">{String(row.action || "A").slice(0, 1).toUpperCase()}</div><div className="activity-copy"><b>{String(row.action || "Updated").replaceAll("_", " ")}</b><span>{row.actor || "Workspace user"} · {String(row.entity_type || "record").replaceAll("_", " ")}</span></div><time>{row.created_at ? new Date(row.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</time></div>)}</div>;
}

function DataTable({ rows, keys }: any) {
  return !rows?.length ? (
    <div className="empty">No records available.</div>
  ) : (
    <div className="tablewrap">
      <table>
        <thead>
          <tr>
            {keys.map((k: string) => (
              <th key={k}>{k.replaceAll("_", " ")}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r: any, i: number) => (
            <tr key={r.id || i}>
              {keys.map((k: string) => (
                <td key={k}>{nice(r[k])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Report({
  title,
  rows,
  label,
  showCurrency = false
}: any) {
  const max = Math.max(
    1,
    ...(rows || []).map((r: any) =>
      Number(r.total ?? r.count ?? 0)
    )
  );

  return (
    <div className="panel">
      <h2>{title}</h2>

      {!rows?.length ? (
        <p className="muted">No data yet.</p>
      ) : (
        rows.map((r: any, i: number) => (
          <div className="barrow" key={i}>
            <div>
              <span>
                {r[label]}
                {showCurrency && r.currency
                  ? ` (${r.currency})`
                  : ""}
              </span>

              <b>
                {showCurrency
                  ? `${r.currency || ""} ${Number(r.total || 0).toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2
                    })}`
                  : r.total ?? r.count}
              </b>
            </div>

            <div className="bar">
              <i
                style={{
                  width: `${Math.max(
                    3,
                    Number(r.total ?? r.count ?? 0) / max * 100
                  )}%`
                }}
              />
            </div>
          </div>
        ))
      )}
    </div>
  );
}
