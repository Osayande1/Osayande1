ALTER TABLE `schedule_items` ADD `room_ids` text DEFAULT '[]' NOT NULL;
--> statement-breakpoint
ALTER TABLE `documents` ADD `folder` text DEFAULT '04 Documents' NOT NULL;
--> statement-breakpoint
ALTER TABLE `documents` ADD `version` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `documents` ADD `status` text DEFAULT 'shared' NOT NULL;
--> statement-breakpoint
ALTER TABLE `documents` ADD `group_key` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `issues` ADD `viewpoint` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `issues` ADD `markup` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `issues` ADD `room_ids` text DEFAULT '[]' NOT NULL;
--> statement-breakpoint
CREATE TABLE `model_elements` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `discipline` text DEFAULT 'Structure' NOT NULL, `element_type` text DEFAULT 'Wall' NOT NULL, `name` text NOT NULL, `level` integer DEFAULT 0 NOT NULL, `material` text DEFAULT '' NOT NULL, `quantity` real, `unit` text DEFAULT 'no.' NOT NULL, `status` text DEFAULT 'modelled' NOT NULL, `room_id` integer, `source_model` text DEFAULT '' NOT NULL, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `saved_views` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `name` text NOT NULL, `config` text DEFAULT '{}' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `discipline_models` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `discipline` text DEFAULT 'Architecture' NOT NULL, `name` text NOT NULL, `version` text DEFAULT 'V1' NOT NULL, `source_file` text DEFAULT '' NOT NULL, `document_id` integer, `author` text DEFAULT '' NOT NULL, `active` integer DEFAULT 1 NOT NULL, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `issue_comments` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `issue_id` integer NOT NULL, `project_id` integer NOT NULL, `author` text DEFAULT 'Workspace owner' NOT NULL, `body` text NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `site_constraints` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `name` text DEFAULT 'Default constraints' NOT NULL, `min_area_m2` real DEFAULT 300 NOT NULL, `max_area_m2` real DEFAULT 5000 NOT NULL, `max_roof_age_years` integer DEFAULT 30 NOT NULL, `floodplain` text DEFAULT 'no' NOT NULL, `protected_habitat` text DEFAULT 'no' NOT NULL, `max_occupied_pct` real DEFAULT 10 NOT NULL, `max_slope_pct` real DEFAULT 5 NOT NULL, `max_slope_deviation_pct` real DEFAULT 10 NOT NULL, `updated_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `parcels` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `parcel_ref` text NOT NULL, `area_m2` real NOT NULL, `locality` text DEFAULT '' NOT NULL, `country` text DEFAULT '' NOT NULL, `land_use` text DEFAULT 'Residential' NOT NULL, `project_id` integer, `roof_age_years` integer, `floodplain` integer, `protected_habitat` integer, `occupied_pct` real, `slope_pct` real, `slope_deviation_pct` real, `asking_price` real, `currency` text DEFAULT 'NGN' NOT NULL, `permit_status` text DEFAULT 'unknown' NOT NULL, `permit_date` text, `source_name` text DEFAULT '' NOT NULL, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `transmittals` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `reference` text NOT NULL, `title` text NOT NULL, `recipient` text DEFAULT '' NOT NULL, `purpose` text DEFAULT 'For information' NOT NULL, `document_ids` text DEFAULT '[]' NOT NULL, `issued_date` text NOT NULL, `notes` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `rfis` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `number` integer NOT NULL, `subject` text NOT NULL, `question` text DEFAULT '' NOT NULL, `raised_by` text DEFAULT '' NOT NULL, `assigned_to` text DEFAULT '' NOT NULL, `due_date` text, `status` text DEFAULT 'open' NOT NULL, `revision_id` integer, `document_id` integer, `answer` text DEFAULT '' NOT NULL, `answered_by` text DEFAULT '' NOT NULL, `approval_status` text DEFAULT 'pending' NOT NULL, `approved_by` text DEFAULT '' NOT NULL, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `change_events` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `rfi_id` integer, `title` text NOT NULL, `description` text DEFAULT '' NOT NULL, `status` text DEFAULT 'potential' NOT NULL, `cost_impact` real, `days_impact` integer, `decided_by` text DEFAULT '' NOT NULL, `boq_item_id` integer, `created_at` integer NOT NULL);
--> statement-breakpoint
CREATE TABLE `field_records` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `project_id` integer NOT NULL, `kind` text NOT NULL, `title` text NOT NULL, `date` text NOT NULL, `status` text DEFAULT 'open' NOT NULL, `location` text DEFAULT '' NOT NULL, `assignee` text DEFAULT '' NOT NULL, `weather` text DEFAULT '' NOT NULL, `crew` integer, `detail` text DEFAULT '' NOT NULL, `document_id` integer, `room_id` integer, `created_at` integer NOT NULL);
