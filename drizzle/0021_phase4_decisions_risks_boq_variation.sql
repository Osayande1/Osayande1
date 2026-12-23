ALTER TABLE decisions ADD COLUMN responsible_person TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE decisions ADD COLUMN related_documents TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE decisions ADD COLUMN consequences TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE risks ADD COLUMN explanation TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE boq_change_proposals ADD COLUMN section TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE boq_change_proposals ADD COLUMN unit TEXT NOT NULL DEFAULT '';
