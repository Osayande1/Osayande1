CREATE TABLE partners (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  workspace_key text NOT NULL,
  user_id integer NOT NULL,
  company_name text NOT NULL,
  partner_type text DEFAULT 'practice' NOT NULL,
  contact_name text DEFAULT '' NOT NULL,
  contact_email text DEFAULT '' NOT NULL,
  country text DEFAULT '' NOT NULL,
  country_code text DEFAULT '' NOT NULL,
  city text DEFAULT '' NOT NULL,
  website text DEFAULT '' NOT NULL,
  offer text DEFAULT '' NOT NULL,
  looking_for text DEFAULT '' NOT NULL,
  project_types text DEFAULT '' NOT NULL,
  list_catalogue_in_market integer DEFAULT 0 NOT NULL,
  status text DEFAULT 'pending' NOT NULL,
  decided_by text DEFAULT '' NOT NULL,
  decided_at text,
  decision_reason text DEFAULT '' NOT NULL,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX partners_status_idx ON partners (status);
--> statement-breakpoint
CREATE INDEX partners_workspace_idx ON partners (workspace_key);
--> statement-breakpoint
CREATE TABLE partner_collaborations (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  partner_id integer NOT NULL,
  title text NOT NULL,
  body text DEFAULT '' NOT NULL,
  country text DEFAULT '' NOT NULL,
  country_code text DEFAULT '' NOT NULL,
  city text DEFAULT '' NOT NULL,
  project_type text DEFAULT '' NOT NULL,
  seeking_type text DEFAULT 'any' NOT NULL,
  status text DEFAULT 'open' NOT NULL,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX partner_collaborations_status_idx ON partner_collaborations (status);
--> statement-breakpoint
CREATE TABLE partner_collaboration_responses (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  collaboration_id integer NOT NULL,
  partner_id integer NOT NULL,
  message text DEFAULT '' NOT NULL,
  status text DEFAULT 'interested' NOT NULL,
  created_at integer NOT NULL,
  updated_at integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX partner_collaboration_responses_collab_idx ON partner_collaboration_responses (collaboration_id);
