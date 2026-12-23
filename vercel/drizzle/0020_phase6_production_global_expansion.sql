ALTER TABLE payment_attempts ADD COLUMN mode TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE supplier_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_key TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'price',
  supplier_name TEXT NOT NULL,
  submitted_by TEXT NOT NULL,
  material TEXT NOT NULL DEFAULT '',
  product_name TEXT NOT NULL DEFAULT '',
  brand TEXT NOT NULL DEFAULT '',
  specification TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT 'item',
  price REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  country TEXT NOT NULL DEFAULT '',
  country_code TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  availability TEXT NOT NULL DEFAULT '',
  delivery TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL,
  source_date TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'submitted',
  verifier_name TEXT NOT NULL DEFAULT '',
  verification_notes TEXT NOT NULL DEFAULT '',
  decided_at INTEGER,
  material_price_id INTEGER,
  product_id INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER
);
--> statement-breakpoint
CREATE INDEX supplier_submissions_workspace_idx ON supplier_submissions (workspace_key, status);
--> statement-breakpoint
CREATE TABLE platform_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_key TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info',
  action TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  duration_ms INTEGER,
  subject_hash TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX platform_events_created_idx ON platform_events (created_at);
--> statement-breakpoint
CREATE INDEX platform_events_category_idx ON platform_events (category, severity);
--> statement-breakpoint
CREATE TABLE acceptance_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  feature_key TEXT NOT NULL,
  feature TEXT NOT NULL,
  phase TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'implemented_not_verified',
  problem TEXT NOT NULL DEFAULT '',
  changes TEXT NOT NULL DEFAULT '',
  test_performed TEXT NOT NULL DEFAULT '',
  test_result TEXT NOT NULL DEFAULT '',
  limitations TEXT NOT NULL DEFAULT '',
  tested_by TEXT NOT NULL DEFAULT '',
  tested_at TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER
);
--> statement-breakpoint
CREATE UNIQUE INDEX acceptance_records_feature_idx ON acceptance_records (feature_key);
--> statement-breakpoint
CREATE TABLE deployment_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  environment TEXT NOT NULL DEFAULT 'production',
  version TEXT NOT NULL,
  commit_ref TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'live',
  notes TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL DEFAULT '',
  deployed_at TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER
);
--> statement-breakpoint
CREATE INDEX deployment_records_env_idx ON deployment_records (environment, status);
