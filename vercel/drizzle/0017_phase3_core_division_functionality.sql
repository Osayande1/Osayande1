ALTER TABLE boq_items ADD COLUMN labour_rate REAL NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE boq_items ADD COLUMN material_rate REAL NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE boq_items ADD COLUMN equipment_rate REAL NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE site_analyses ADD COLUMN nearby_infrastructure TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE site_analyses ADD COLUMN slope_pct REAL;
--> statement-breakpoint
ALTER TABLE site_analyses ADD COLUMN drainage_notes TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE site_analyses ADD COLUMN planning_notes TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE rooms ADD COLUMN wall_thickness_mm REAL NOT NULL DEFAULT 225;
--> statement-breakpoint
ALTER TABLE schedule_items ADD COLUMN baseline_start TEXT;
--> statement-breakpoint
ALTER TABLE schedule_items ADD COLUMN baseline_end TEXT;
--> statement-breakpoint
ALTER TABLE schedule_items ADD COLUMN assignee TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE schedule_items ADD COLUMN milestone INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE procurement ADD COLUMN po_number TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE procurement ADD COLUMN expected_delivery TEXT;
--> statement-breakpoint
ALTER TABLE procurement ADD COLUMN delivered_date TEXT;
--> statement-breakpoint
ALTER TABLE procurement ADD COLUMN delivery_note TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE team_members ADD COLUMN access_role TEXT NOT NULL DEFAULT 'contributor';
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN services TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN qualifications TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN portfolio_url TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN x_m REAL;
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN y_m REAL;
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN width_m REAL;
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN depth_m REAL;
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN rotation_deg REAL NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE calc_sheets ADD COLUMN method TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE calc_sheets ADD COLUMN assumptions TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE calc_sheets ADD COLUMN reference_text TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE meter_readings ADD COLUMN source TEXT NOT NULL DEFAULT 'Manual reading';
--> statement-breakpoint
CREATE TABLE plan_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  room_count INTEGER NOT NULL DEFAULT 0,
  element_count INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE boq_change_proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  boq_item_id INTEGER,
  title TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  old_quantity REAL,
  new_quantity REAL,
  old_rate REAL,
  new_rate REAL,
  source TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  proposed_by TEXT NOT NULL DEFAULT '',
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE boq_revisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  total REAL NOT NULL DEFAULT 0,
  snapshot TEXT NOT NULL DEFAULT '[]',
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX idx_plan_snapshots_project ON plan_snapshots(project_id);
--> statement-breakpoint
CREATE INDEX idx_boq_proposals_project_status ON boq_change_proposals(project_id, status);
--> statement-breakpoint
CREATE INDEX idx_boq_revisions_project ON boq_revisions(project_id, revision);
--> statement-breakpoint
CREATE INDEX idx_model_elements_project_level ON model_elements(project_id, level);
