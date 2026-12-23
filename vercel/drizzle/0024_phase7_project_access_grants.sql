ALTER TABLE invitations ADD COLUMN access_level TEXT NOT NULL DEFAULT 'viewer';
--> statement-breakpoint
CREATE TABLE project_access (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  invitation_id INTEGER,
  org_member_id INTEGER,
  email TEXT NOT NULL DEFAULT '',
  user_id INTEGER,
  name TEXT NOT NULL DEFAULT '',
  collaborator_type TEXT NOT NULL DEFAULT 'external',
  access_level TEXT NOT NULL DEFAULT 'viewer',
  matrix_role TEXT NOT NULL DEFAULT 'Viewer',
  professional_role TEXT NOT NULL DEFAULT '',
  permissions TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  invited_by TEXT NOT NULL DEFAULT '',
  accepted_at TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
);
--> statement-breakpoint
CREATE INDEX project_access_project_idx ON project_access (project_id);
--> statement-breakpoint
CREATE INDEX project_access_email_idx ON project_access (email);
--> statement-breakpoint
CREATE INDEX project_access_user_idx ON project_access (user_id);
