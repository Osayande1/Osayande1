DELETE FROM ai_messages WHERE conversation_id IN (SELECT id FROM ai_conversations WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1))
--> statement-breakpoint
DELETE FROM ai_conversations WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM stage_status WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM tasks WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM notes WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM boq_items WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM site_analyses WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM rooms WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM checks WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM schedule_items WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM procurement WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM documents WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM team_members WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM assets WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM maintenance_logs WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM activity_log WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM revisions WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM approvals WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM issues WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM model_elements WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM saved_views WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM discipline_models WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM issue_comments WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM site_constraints WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM transmittals WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM rfis WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM change_events WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM field_records WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM invitations WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM message_threads WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM project_messages WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM quote_requests WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM quotes WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM calc_sheets WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM valuations WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM cost_entries WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM handover_items WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM meter_readings WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM impact_items WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM impact_events WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM decisions WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM risks WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM submittals WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM weather_snapshots WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM weather_observations WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM parcels WHERE project_id IN (SELECT id FROM projects WHERE is_demo = 1)
--> statement-breakpoint
DELETE FROM projects WHERE is_demo = 1
--> statement-breakpoint
ALTER TABLE projects DROP COLUMN is_demo
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN listing_tier text DEFAULT 'basic' NOT NULL
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN verification_status text DEFAULT 'unverified' NOT NULL
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN featured integer DEFAULT 0 NOT NULL
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN categories text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE directory_entries ADD COLUMN service_area text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE products ADD COLUMN brand text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE products ADD COLUMN specification text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE products ADD COLUMN availability text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE products ADD COLUMN delivery text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE invitations ADD COLUMN collaborator_type text DEFAULT 'external' NOT NULL
--> statement-breakpoint
ALTER TABLE invitations ADD COLUMN permissions text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN workspace_key text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN user_id integer
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN plan_key text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN category text DEFAULT 'individual' NOT NULL
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN billing_cycle text DEFAULT 'monthly' NOT NULL
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN unit_price real DEFAULT 0 NOT NULL
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN amount real DEFAULT 0 NOT NULL
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN currency text DEFAULT 'NGN' NOT NULL
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN auto_renew integer DEFAULT 1 NOT NULL
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN cancel_at_period_end integer DEFAULT 0 NOT NULL
--> statement-breakpoint
ALTER TABLE subscriptions ADD COLUMN directory_id integer
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN workspace_key text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN user_id integer
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN lines text DEFAULT '[]' NOT NULL
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN tax_pct real DEFAULT 0 NOT NULL
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN payment_method text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN receipt_number text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN country text DEFAULT '' NOT NULL
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN billing_currency text DEFAULT 'NGN' NOT NULL
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN plan_key text DEFAULT 'explorer' NOT NULL
--> statement-breakpoint
CREATE TABLE organisations (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_key text NOT NULL, name text NOT NULL, country text DEFAULT '' NOT NULL, currency text DEFAULT 'NGN' NOT NULL, created_at integer NOT NULL)
--> statement-breakpoint
CREATE TABLE organisation_members (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, organisation_id integer NOT NULL, workspace_key text NOT NULL, name text NOT NULL, email text DEFAULT '' NOT NULL, role text DEFAULT '' NOT NULL, member_type text DEFAULT 'internal' NOT NULL, seat_paid integer DEFAULT 1 NOT NULL, project_id integer, permissions text DEFAULT '' NOT NULL, status text DEFAULT 'invited' NOT NULL, created_at integer NOT NULL)
--> statement-breakpoint
CREATE TABLE billing_events (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_key text DEFAULT '' NOT NULL, actor text DEFAULT '' NOT NULL, kind text NOT NULL, detail text DEFAULT '' NOT NULL, amount real, currency text DEFAULT 'NGN' NOT NULL, created_at integer NOT NULL)
--> statement-breakpoint
CREATE TABLE credit_ledger (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_key text NOT NULL, kind text DEFAULT 'ai' NOT NULL, delta integer NOT NULL, reason text DEFAULT '' NOT NULL, period text DEFAULT '' NOT NULL, created_at integer NOT NULL)
--> statement-breakpoint
CREATE TABLE material_prices (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_key text NOT NULL, material text NOT NULL, product_name text DEFAULT '' NOT NULL, brand text DEFAULT '' NOT NULL, specification text DEFAULT '' NOT NULL, unit text DEFAULT 'item' NOT NULL, price real NOT NULL, price_low real, price_high real, currency text DEFAULT 'NGN' NOT NULL, country text DEFAULT '' NOT NULL, country_code text DEFAULT '' NOT NULL, region text DEFAULT '' NOT NULL, city text DEFAULT '' NOT NULL, supplier text DEFAULT '' NOT NULL, availability text DEFAULT '' NOT NULL, delivery_location text DEFAULT '' NOT NULL, delivery_charge real, source text NOT NULL, source_type text DEFAULT 'unverified' NOT NULL, verification_status text DEFAULT 'unverified' NOT NULL, price_date text NOT NULL, recorded_by text DEFAULT '' NOT NULL, created_at integer NOT NULL)
--> statement-breakpoint
CREATE TABLE economic_indicators (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_key text NOT NULL, country text NOT NULL, country_code text DEFAULT '' NOT NULL, indicator text NOT NULL, value real NOT NULL, unit text DEFAULT '' NOT NULL, period text DEFAULT '' NOT NULL, source text NOT NULL, source_date text NOT NULL, status text DEFAULT 'confirmed' NOT NULL, notes text DEFAULT '' NOT NULL, created_at integer NOT NULL)
--> statement-breakpoint
CREATE TABLE price_requests (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_key text NOT NULL, material text NOT NULL, country text DEFAULT '' NOT NULL, region text DEFAULT '' NOT NULL, supplier text DEFAULT '' NOT NULL, note text DEFAULT '' NOT NULL, status text DEFAULT 'open' NOT NULL, created_at integer NOT NULL)
--> statement-breakpoint
CREATE TABLE marketplace_transactions (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_key text NOT NULL, project_id integer, category text DEFAULT 'materials' NOT NULL, item text NOT NULL, supplier text DEFAULT '' NOT NULL, buyer text DEFAULT '' NOT NULL, quantity real DEFAULT 1 NOT NULL, unit text DEFAULT 'item' NOT NULL, unit_price real NOT NULL, delivery_charge real DEFAULT 0 NOT NULL, delivery_in_commission integer DEFAULT 0 NOT NULL, tax_pct real DEFAULT 0 NOT NULL, subtotal real DEFAULT 0 NOT NULL, commission_pct real DEFAULT 0 NOT NULL, commission_amount real DEFAULT 0 NOT NULL, commission_payer text DEFAULT 'supplier' NOT NULL, currency text DEFAULT 'NGN' NOT NULL, status text DEFAULT 'quoted' NOT NULL, notes text DEFAULT '' NOT NULL, created_at integer NOT NULL)
--> statement-breakpoint
CREATE TABLE design_requests (id integer PRIMARY KEY AUTOINCREMENT NOT NULL, workspace_key text NOT NULL, title text NOT NULL, description text DEFAULT '' NOT NULL, requirements text DEFAULT '{}' NOT NULL, layout text DEFAULT '{}' NOT NULL, status text DEFAULT 'conceptual' NOT NULL, revision integer DEFAULT 1 NOT NULL, project_id integer, created_at integer NOT NULL, updated_at integer)
