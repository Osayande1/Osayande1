CREATE INDEX IF NOT EXISTS projects_workspace_key_idx ON projects (workspace_key);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS tasks_project_id_idx ON tasks (project_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS boq_items_project_id_idx ON boq_items (project_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS documents_project_id_idx ON documents (project_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS app_sessions_user_id_idx ON app_sessions (user_id);
--> statement-breakpoint
ALTER TABLE ai_messages ADD COLUMN question_id INTEGER;
--> statement-breakpoint
ALTER TABLE ai_messages ADD COLUMN idempotency_key TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS ai_messages_answer_for_question_idx ON ai_messages (question_id) WHERE role = 'assistant' AND question_id IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS ai_messages_idempotency_idx ON ai_messages (idempotency_key) WHERE idempotency_key <> '';
--> statement-breakpoint
CREATE TABLE password_resets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',
  token_hash TEXT NOT NULL DEFAULT '',
  requested_by TEXT NOT NULL DEFAULT 'self',
  expires_at INTEGER,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX password_resets_user_id_idx ON password_resets (user_id);
--> statement-breakpoint
CREATE INDEX password_resets_status_idx ON password_resets (status);
