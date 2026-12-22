DELETE FROM ai_messages WHERE conversation_id IN (SELECT id FROM ai_conversations WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%'));
--> statement-breakpoint
DELETE FROM ai_conversations WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM stage_status WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM tasks WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM notes WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM boq_items WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM site_analyses WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM rooms WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM checks WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM schedule_items WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM procurement WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM documents WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM team_members WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM assets WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM maintenance_logs WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM activity_log WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM revisions WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM approvals WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM issues WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM model_elements WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM saved_views WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM discipline_models WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM issue_comments WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM site_constraints WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM transmittals WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM rfis WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM change_events WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM field_records WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM invitations WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM message_threads WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM project_messages WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM quote_requests WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM quotes WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM calc_sheets WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM valuations WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM cost_entries WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM handover_items WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM meter_readings WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM parcels WHERE project_id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM projects WHERE id IN (SELECT id FROM projects WHERE lower(name) LIKE '%momoh%');
--> statement-breakpoint
DELETE FROM activity_log WHERE lower(entity) LIKE '%momoh%' OR lower(detail) LIKE '%momoh%' OR lower(action) LIKE '%momoh%';
--> statement-breakpoint
DELETE FROM access_requests WHERE lower(name) LIKE '%momoh%' OR lower(message) LIKE '%momoh%';
--> statement-breakpoint
DELETE FROM tasks WHERE lower(title) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM notes WHERE lower(title) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM notes WHERE lower(body) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM documents WHERE lower(name) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM boq_items WHERE lower(description) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM rooms WHERE lower(name) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM assets WHERE lower(name) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM issues WHERE lower(title) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM revisions WHERE lower(title) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM directory_entries WHERE lower(name) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM directory_entries WHERE lower(notes) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM products WHERE lower(name) LIKE '%jennifer momoh%';
--> statement-breakpoint
DELETE FROM parcels WHERE lower(notes) LIKE '%jennifer momoh%';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN workspace_key text NOT NULL DEFAULT 'owner';
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN workspace_key text NOT NULL DEFAULT 'owner';
--> statement-breakpoint
ALTER TABLE products ADD COLUMN workspace_key text NOT NULL DEFAULT 'owner';
--> statement-breakpoint
ALTER TABLE parcels ADD COLUMN workspace_key text NOT NULL DEFAULT 'owner';
--> statement-breakpoint
CREATE TABLE ai_conversations_new (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  workspace_key text NOT NULL DEFAULT 'owner',
  project_id integer,
  agent text NOT NULL,
  title text NOT NULL,
  created_at integer NOT NULL
);
--> statement-breakpoint
INSERT INTO ai_conversations_new (id, workspace_key, project_id, agent, title, created_at) SELECT id, 'owner', project_id, agent, title, created_at FROM ai_conversations;
--> statement-breakpoint
DROP TABLE ai_conversations;
--> statement-breakpoint
ALTER TABLE ai_conversations_new RENAME TO ai_conversations;
--> statement-breakpoint
CREATE TABLE app_users (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  name text NOT NULL,
  email text NOT NULL,
  password_hash text NOT NULL,
  password_salt text NOT NULL,
  profession text NOT NULL DEFAULT '',
  organisation text NOT NULL DEFAULT '',
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX app_users_email_unique ON app_users (email);
--> statement-breakpoint
CREATE TABLE app_sessions (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  user_id integer NOT NULL,
  token_hash text NOT NULL,
  expires_at integer NOT NULL,
  created_at integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX app_sessions_token_unique ON app_sessions (token_hash);
