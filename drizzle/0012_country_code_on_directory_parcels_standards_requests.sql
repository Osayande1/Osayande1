ALTER TABLE directory_entries ADD COLUMN country_code TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE access_requests ADD COLUMN country_code TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE parcels ADD COLUMN country_code TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE standards ADD COLUMN country_code TEXT NOT NULL DEFAULT '';
