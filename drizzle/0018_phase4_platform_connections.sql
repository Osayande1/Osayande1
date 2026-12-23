ALTER TABLE rooms ADD COLUMN height_m REAL;
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN doc_number TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN review_status TEXT NOT NULL DEFAULT 'not_reviewed';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN access_level TEXT NOT NULL DEFAULT 'workspace';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN uploaded_by TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE documents ADD COLUMN description TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE documents SET doc_number = 'DOC-' || printf('%04d', (SELECT MIN(d2.id) FROM documents d2 WHERE d2.group_key = documents.group_key)) WHERE doc_number = '' AND group_key <> '';
--> statement-breakpoint
UPDATE documents SET doc_number = 'DOC-' || printf('%04d', id) WHERE doc_number = '';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS documents_project_doc_number_idx ON documents (project_id, doc_number);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS documents_group_key_idx ON documents (group_key);
--> statement-breakpoint
ALTER TABLE activity_log ADD COLUMN division TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE activity_log ADD COLUMN entity_type TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE activity_log ADD COLUMN entity_id INTEGER;
--> statement-breakpoint
ALTER TABLE activity_log ADD COLUMN previous_value TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE activity_log ADD COLUMN new_value TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE activity_log ADD COLUMN approval_status TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS activity_log_project_idx ON activity_log (project_id, id);
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN fire_rating TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN thermal_value TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN acoustic_value TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE model_elements ADD COLUMN unit_cost REAL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS model_elements_project_idx ON model_elements (project_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS rooms_project_idx ON rooms (project_id);
--> statement-breakpoint
ALTER TABLE app_sessions ADD COLUMN last_seen_at INTEGER;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS role_permissions_role_capability_idx ON role_permissions (role, capability);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS impact_events_project_idx ON impact_events (project_id, id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS impact_items_project_idx ON impact_items (project_id, state);
--> statement-breakpoint
CREATE TABLE element_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  from_kind TEXT NOT NULL,
  from_id INTEGER NOT NULL,
  to_kind TEXT NOT NULL,
  to_id INTEGER NOT NULL,
  relation TEXT NOT NULL DEFAULT 'related to',
  note TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX element_links_unique_idx ON element_links (project_id, from_kind, from_id, to_kind, to_id, relation);
--> statement-breakpoint
CREATE INDEX element_links_project_idx ON element_links (project_id);
--> statement-breakpoint
CREATE TABLE document_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  document_id INTEGER NOT NULL,
  project_id INTEGER NOT NULL,
  reviewer TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_review',
  notes TEXT NOT NULL DEFAULT '',
  decided_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX document_reviews_document_idx ON document_reviews (document_id);
--> statement-breakpoint
CREATE INDEX document_reviews_project_idx ON document_reviews (project_id);
--> statement-breakpoint
CREATE TABLE change_proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  target_kind TEXT NOT NULL DEFAULT 'manual',
  target_id INTEGER,
  target_label TEXT NOT NULL DEFAULT '',
  field TEXT NOT NULL DEFAULT '',
  from_value TEXT NOT NULL DEFAULT '',
  to_value TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  impact_summary TEXT NOT NULL DEFAULT '[]',
  cost_impact REAL,
  days_impact INTEGER,
  status TEXT NOT NULL DEFAULT 'pending',
  requested_from TEXT NOT NULL DEFAULT '',
  proposed_by TEXT NOT NULL DEFAULT '',
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at INTEGER,
  decision_notes TEXT NOT NULL DEFAULT '',
  approval_id INTEGER,
  decision_id INTEGER,
  applied_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX change_proposals_project_idx ON change_proposals (project_id, status);
