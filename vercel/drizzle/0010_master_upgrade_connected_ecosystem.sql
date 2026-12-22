ALTER TABLE projects ADD COLUMN jurisdiction TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN unit_system TEXT NOT NULL DEFAULT 'metric';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN cover_kind TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN reference TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN thickness_mm REAL;
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN height_m REAL;
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN length_m REAL;
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN spec TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  division TEXT NOT NULL DEFAULT 'intelligence',
  title TEXT NOT NULL,
  context TEXT NOT NULL DEFAULT '',
  decision TEXT NOT NULL DEFAULT '',
  rationale TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'proposed',
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE risks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  division TEXT NOT NULL DEFAULT 'intelligence',
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'technical',
  likelihood INTEGER NOT NULL DEFAULT 3,
  impact INTEGER NOT NULL DEFAULT 3,
  owner TEXT NOT NULL DEFAULT '',
  mitigation TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  review_date TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE standards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_key TEXT NOT NULL DEFAULT 'owner',
  country TEXT NOT NULL DEFAULT '',
  jurisdiction TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  version TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  source_date TEXT,
  source_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'needs_check',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE submittals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  spec_section TEXT NOT NULL DEFAULT '',
  submitted_by TEXT NOT NULL DEFAULT '',
  reviewer TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'draft',
  due_date TEXT,
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
