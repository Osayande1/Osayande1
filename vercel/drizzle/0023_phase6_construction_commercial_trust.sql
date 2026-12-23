ALTER TABLE directory_entries ADD COLUMN submitted_by_workspace_key TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN submitted_by_name TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN verified_by TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN verified_at TEXT;
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN verification_reason TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN featured_by TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN featured_at TEXT;
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN featured_reason TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
UPDATE directory_entries SET submitted_by_workspace_key = workspace_key WHERE submitted_by_workspace_key = '';
--> statement-breakpoint
ALTER TABLE material_prices ADD COLUMN supplier_location TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE material_prices ADD COLUMN last_confirmed_date TEXT;
--> statement-breakpoint
ALTER TABLE supplier_submissions ADD COLUMN supplier_location TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE supplier_submissions ADD COLUMN delivery_charge REAL;
--> statement-breakpoint
ALTER TABLE supplier_submissions ADD COLUMN submitted_by_account TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN doc_number TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN review_status TEXT NOT NULL DEFAULT 'issued';
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN audit_history TEXT NOT NULL DEFAULT '[]';
--> statement-breakpoint
UPDATE invoices SET doc_number = number WHERE doc_number = '';
