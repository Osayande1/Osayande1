ALTER TABLE `assets` ADD `expected_life_years` integer;
--> statement-breakpoint
ALTER TABLE `assets` ADD `replacement_cost` real;
--> statement-breakpoint
ALTER TABLE `assets` ADD `manufacturer` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `assets` ADD `model_no` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `assets` ADD `serial` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `assets` ADD `room_id` integer;
--> statement-breakpoint
ALTER TABLE `assets` ADD `source_key` text DEFAULT '' NOT NULL;
--> statement-breakpoint
CREATE TABLE `invitations` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `name` text NOT NULL, `email` text DEFAULT '' NOT NULL, `organisation` text DEFAULT '' NOT NULL, `role` text DEFAULT 'Viewer' NOT NULL, `division` text DEFAULT 'connect' NOT NULL, `status` text DEFAULT 'draft' NOT NULL, `message` text DEFAULT '' NOT NULL, `sent_date` text, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `message_threads` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `title` text NOT NULL, `division` text DEFAULT 'connect' NOT NULL, `participants` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `project_messages` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `thread_id` integer NOT NULL, `project_id` integer NOT NULL, `author` text DEFAULT 'Workspace owner' NOT NULL, `body` text NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `quote_requests` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `reference` text NOT NULL, `item` text NOT NULL, `specification` text DEFAULT '' NOT NULL, `quantity` real DEFAULT 1 NOT NULL, `unit` text DEFAULT 'item' NOT NULL, `needed_by` text, `boq_item_id` integer, `status` text DEFAULT 'open' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `quotes` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `rfq_id` integer NOT NULL, `project_id` integer NOT NULL, `directory_id` integer, `supplier` text NOT NULL, `unit_price` real NOT NULL, `delivery_days` integer, `valid_until` text, `notes` text DEFAULT '' NOT NULL, `status` text DEFAULT 'received' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `calc_sheets` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `discipline` text NOT NULL, `calc_type` text NOT NULL, `title` text NOT NULL, `inputs` text DEFAULT '{}' NOT NULL, `results` text DEFAULT '[]' NOT NULL, `status` text DEFAULT 'draft' NOT NULL, `checked_by` text DEFAULT '' NOT NULL, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `valuations` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `number` integer NOT NULL, `period_end` text NOT NULL, `gross_value` real NOT NULL, `materials_on_site` real DEFAULT 0 NOT NULL, `retention_pct` real DEFAULT 5 NOT NULL, `status` text DEFAULT 'draft' NOT NULL, `certified_by` text DEFAULT '' NOT NULL, `paid_date` text, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `cost_entries` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `date` text NOT NULL, `section` text DEFAULT 'General' NOT NULL, `description` text NOT NULL, `supplier` text DEFAULT '' NOT NULL, `amount` real NOT NULL, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `handover_items` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `title` text NOT NULL, `category` text DEFAULT 'Documents' NOT NULL, `responsible` text DEFAULT '' NOT NULL, `status` text DEFAULT 'pending' NOT NULL, `document_id` integer, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `meter_readings` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `meter` text NOT NULL, `date` text NOT NULL, `reading` real NOT NULL, `unit` text DEFAULT 'kWh' NOT NULL, `cost` real, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `billing_plans` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `name` text NOT NULL, `audience` text DEFAULT '' NOT NULL, `price` real DEFAULT 0 NOT NULL, `currency` text DEFAULT 'NGN' NOT NULL, `period` text DEFAULT 'month' NOT NULL, `seats_included` integer, `features` text DEFAULT '' NOT NULL, `status` text DEFAULT 'draft' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `subscriptions` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `plan_id` integer, `organisation` text NOT NULL, `contact_name` text DEFAULT '' NOT NULL, `contact_email` text DEFAULT '' NOT NULL, `seats` integer DEFAULT 1 NOT NULL, `status` text DEFAULT 'trial' NOT NULL, `start_date` text, `renewal_date` text, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `invoices` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `subscription_id` integer, `number` text NOT NULL, `organisation` text NOT NULL, `amount` real NOT NULL, `currency` text DEFAULT 'NGN' NOT NULL, `issued_date` text NOT NULL, `due_date` text, `status` text DEFAULT 'draft' NOT NULL, `paid_date` text, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `role_permissions` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `role` text NOT NULL, `capability` text NOT NULL, `allowed` integer DEFAULT false NOT NULL);
