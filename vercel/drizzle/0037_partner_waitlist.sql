CREATE TABLE partner_waitlist (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  workspace_key text NOT NULL,
  user_id integer NOT NULL,
  contact_name text DEFAULT '' NOT NULL,
  company_name text NOT NULL,
  contact_email text DEFAULT '' NOT NULL,
  explore text DEFAULT '' NOT NULL,
  status text DEFAULT 'waiting' NOT NULL,
  decided_by text DEFAULT '' NOT NULL,
  decided_at text,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX partner_waitlist_status_idx ON partner_waitlist (status);
--> statement-breakpoint
CREATE INDEX partner_waitlist_workspace_idx ON partner_waitlist (workspace_key);
