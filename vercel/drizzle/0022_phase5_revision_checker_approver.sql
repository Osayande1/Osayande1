ALTER TABLE revisions ADD COLUMN checked_by TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE revisions ADD COLUMN approved_by TEXT NOT NULL DEFAULT '';
