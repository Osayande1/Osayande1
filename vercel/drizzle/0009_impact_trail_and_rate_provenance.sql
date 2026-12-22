CREATE TABLE impact_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  origin TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT '',
  entity_id INTEGER,
  title TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL DEFAULT 'Workspace owner',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE impact_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  project_id INTEGER NOT NULL,
  division TEXT NOT NULL,
  area TEXT NOT NULL,
  effect TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'needs_review',
  required_role TEXT NOT NULL DEFAULT '',
  suggested_owner TEXT NOT NULL DEFAULT '',
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at INTEGER,
  decision_note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX impact_events_project ON impact_events (project_id, id);
--> statement-breakpoint
CREATE INDEX impact_items_project ON impact_items (project_id, state);
--> statement-breakpoint
ALTER TABLE boq_items ADD COLUMN source_date TEXT;
--> statement-breakpoint
ALTER TABLE boq_items ADD COLUMN confidence TEXT NOT NULL DEFAULT 'unknown';
--> statement-breakpoint
ALTER TABLE boq_items ADD COLUMN updated_at INTEGER;
--> statement-breakpoint
ALTER TABLE products ADD COLUMN source TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE products ADD COLUMN source_date TEXT;
--> statement-breakpoint
ALTER TABLE products ADD COLUMN confidence TEXT NOT NULL DEFAULT 'unknown';
