ALTER TABLE projects ADD COLUMN status TEXT NOT NULL DEFAULT 'active';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN start_date TEXT;
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN target_date TEXT;
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN contingency_pct REAL NOT NULL DEFAULT 5;
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN tax_pct REAL NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN assignee TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE boq_items ADD COLUMN section TEXT NOT NULL DEFAULT 'General';
--> statement-breakpoint
ALTER TABLE boq_items ADD COLUMN source TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE site_analyses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  plot_length REAL,
  plot_width REAL,
  orientation TEXT NOT NULL DEFAULT '',
  terrain TEXT NOT NULL DEFAULT '',
  soil TEXT NOT NULL DEFAULT '',
  flood_risk TEXT NOT NULL DEFAULT 'unknown',
  access_road TEXT NOT NULL DEFAULT '',
  zoning TEXT NOT NULL DEFAULT '',
  setback_front REAL,
  setback_side REAL,
  setback_rear REAL,
  max_coverage_pct REAL,
  max_floors INTEGER,
  utilities TEXT NOT NULL DEFAULT '',
  constraints TEXT NOT NULL DEFAULT '',
  land_cost REAL,
  build_cost_per_m2 REAL,
  expected_value REAL,
  professional_fees_pct REAL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  floor INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'Other',
  width REAL NOT NULL,
  length REAL NOT NULL,
  x REAL NOT NULL DEFAULT 0,
  y REAL NOT NULL DEFAULT 0,
  finish TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  system TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  severity TEXT NOT NULL DEFAULT 'medium',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE schedule_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE procurement (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  item TEXT NOT NULL,
  supplier TEXT NOT NULL DEFAULT '',
  directory_id INTEGER,
  quantity REAL NOT NULL,
  unit TEXT NOT NULL DEFAULT 'item',
  unit_cost REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'quoted',
  needed_by TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Other',
  division TEXT NOT NULL DEFAULT 'studio',
  blob_key TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE team_members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT '',
  firm TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  division TEXT NOT NULL DEFAULT 'connect',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE directory_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'supplier',
  name TEXT NOT NULL,
  discipline TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  contact TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id INTEGER,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  unit TEXT NOT NULL DEFAULT 'item',
  price REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  lead_time_days INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  system TEXT NOT NULL DEFAULT 'General',
  location_in_building TEXT NOT NULL DEFAULT '',
  installed_date TEXT,
  warranty_end TEXT,
  condition TEXT NOT NULL DEFAULT 'good',
  service_interval_months INTEGER,
  last_service_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE maintenance_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL,
  project_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'service',
  status TEXT NOT NULL DEFAULT 'done',
  cost REAL,
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
