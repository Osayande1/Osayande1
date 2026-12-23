ALTER TABLE project_access ADD COLUMN token_hash TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE project_access ADD COLUMN token_expires_at TEXT;
--> statement-breakpoint
UPDATE project_access SET status = 'pending', user_id = NULL, accepted_at = NULL WHERE status = 'active';
