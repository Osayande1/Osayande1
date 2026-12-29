CREATE TABLE `project_requirements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`brief_text` text DEFAULT '' NOT NULL,
	`building_type` text DEFAULT '' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`plot` text DEFAULT '' NOT NULL,
	`bedrooms` integer,
	`bathrooms` integer,
	`living_rooms` integer,
	`dining_rooms` integer,
	`kitchens` integer,
	`studies` integer,
	`storage_rooms` integer,
	`utility_rooms` integer,
	`parking_spaces` integer,
	`outdoor` text DEFAULT '' NOT NULL,
	`floors` integer,
	`style` text DEFAULT '' NOT NULL,
	`accessibility` text DEFAULT '' NOT NULL,
	`lifestyle` text DEFAULT '' NOT NULL,
	`budget` real,
	`budget_text` text DEFAULT '' NOT NULL,
	`details_json` text DEFAULT '{}' NOT NULL,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `design_concepts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`name` text NOT NULL,
	`form` text DEFAULT '' NOT NULL,
	`style` text DEFAULT '' NOT NULL,
	`arrangement` text DEFAULT '' NOT NULL,
	`roof` text DEFAULT '' NOT NULL,
	`windows` text DEFAULT '' NOT NULL,
	`elevations` text DEFAULT '' NOT NULL,
	`finishes` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'proposed' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`decided_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `model_versions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`version_no` integer NOT NULL,
	`label` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`snapshot_json` text NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `validation_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`findings_json` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `live_sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `live_session_participants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`project_id` integer NOT NULL,
	`name` text NOT NULL,
	`role` text DEFAULT 'viewer' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `render_jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`name` text NOT NULL,
	`light` text DEFAULT 'day' NOT NULL,
	`quality` text DEFAULT 'Standard' NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`progress` integer DEFAULT 0 NOT NULL,
	`result_note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `walkthrough_viewpoints` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`name` text NOT NULL,
	`camera_json` text NOT NULL,
	`floor` integer,
	`light` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `client_review_comments` ADD COLUMN `viewpoint_json` text DEFAULT '{}' NOT NULL;
--> statement-breakpoint
CREATE INDEX `project_requirements_project_idx` ON `project_requirements` (`project_id`);
--> statement-breakpoint
CREATE INDEX `design_concepts_project_idx` ON `design_concepts` (`project_id`);
--> statement-breakpoint
CREATE INDEX `model_versions_project_idx` ON `model_versions` (`project_id`);
--> statement-breakpoint
CREATE INDEX `validation_runs_project_idx` ON `validation_runs` (`project_id`);
--> statement-breakpoint
CREATE INDEX `live_sessions_project_idx` ON `live_sessions` (`project_id`);
--> statement-breakpoint
CREATE INDEX `render_jobs_project_idx` ON `render_jobs` (`project_id`);
--> statement-breakpoint
CREATE INDEX `walkthrough_viewpoints_project_idx` ON `walkthrough_viewpoints` (`project_id`);
