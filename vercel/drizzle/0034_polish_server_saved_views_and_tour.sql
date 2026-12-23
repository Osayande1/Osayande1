ALTER TABLE saved_views ADD COLUMN surface TEXT NOT NULL DEFAULT 'bim';
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN tour_done INTEGER NOT NULL DEFAULT 0;
