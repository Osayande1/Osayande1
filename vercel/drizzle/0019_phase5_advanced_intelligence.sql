CREATE TABLE material_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_key TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE price_alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_key TEXT NOT NULL,
  material TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  direction TEXT NOT NULL DEFAULT 'any',
  threshold_pct REAL NOT NULL DEFAULT 5,
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE economic_indicators ADD COLUMN region TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE economic_indicators ADD COLUMN city TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE INDEX material_categories_workspace_idx ON material_categories (workspace_key);
--> statement-breakpoint
CREATE INDEX price_alerts_workspace_idx ON price_alerts (workspace_key);
