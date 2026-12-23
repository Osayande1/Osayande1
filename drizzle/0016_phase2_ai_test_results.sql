CREATE TABLE ai_test_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_key TEXT NOT NULL,
  run_id TEXT NOT NULL,
  test_id TEXT NOT NULL,
  category TEXT NOT NULL,
  question TEXT NOT NULL,
  expected TEXT NOT NULL,
  result TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pass',
  mode TEXT NOT NULL DEFAULT 'deterministic',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX ai_test_results_workspace_idx ON ai_test_results (workspace_key, id);
--> statement-breakpoint
CREATE INDEX ai_conversations_workspace_project_idx ON ai_conversations (workspace_key, project_id, id);
--> statement-breakpoint
CREATE INDEX ai_messages_conversation_idx ON ai_messages (conversation_id, id);
