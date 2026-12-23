ALTER TABLE app_users ADD COLUMN language TEXT NOT NULL DEFAULT 'en-GB';
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN units TEXT NOT NULL DEFAULT 'metric';
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN notif_updates INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN notif_approvals INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN notif_decisions INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN notif_mentions INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN notif_billing INTEGER NOT NULL DEFAULT 1;
