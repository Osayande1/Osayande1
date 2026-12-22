ALTER TABLE `site_analyses` ADD `climate` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `site_analyses` ADD `prevailing_wind` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `site_analyses` ADD `rainfall` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `site_analyses` ADD `elevation` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `site_analyses` ADD `latitude` real;
--> statement-breakpoint
ALTER TABLE `site_analyses` ADD `longitude` real;
--> statement-breakpoint
ALTER TABLE `site_analyses` ADD `source_name` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `site_analyses` ADD `source_date` text;
--> statement-breakpoint
ALTER TABLE `site_analyses` ADD `confidence` text DEFAULT 'unknown' NOT NULL;
--> statement-breakpoint
CREATE TABLE `activity_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer,
	`actor` text DEFAULT 'Workspace owner' NOT NULL,
	`action` text NOT NULL,
	`entity` text DEFAULT '' NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `revisions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`division` text DEFAULT 'studio' NOT NULL,
	`kind` text DEFAULT 'drawing' NOT NULL,
	`title` text NOT NULL,
	`reference` text DEFAULT '' NOT NULL,
	`revision` text DEFAULT 'P01' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`document_id` integer,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `approvals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`division` text DEFAULT 'engineering' NOT NULL,
	`title` text NOT NULL,
	`requested_from` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`due_date` text,
	`decision_notes` text DEFAULT '' NOT NULL,
	`decided_by` text DEFAULT '' NOT NULL,
	`decided_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `issues` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`title` text NOT NULL,
	`discipline` text DEFAULT 'Coordination' NOT NULL,
	`severity` text DEFAULT 'medium' NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`assignee` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`source_key` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ai_conversations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`agent` text NOT NULL,
	`title` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ai_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`conversation_id` integer NOT NULL,
	`role` text NOT NULL,
	`body` text NOT NULL,
	`structured` text DEFAULT '' NOT NULL,
	`review_status` text DEFAULT 'pending' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `access_users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`role` text DEFAULT 'Viewer' NOT NULL,
	`organisation` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `integration_settings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`key` text NOT NULL,
	`status` text DEFAULT 'not_started' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`updated_at` integer NOT NULL
);
