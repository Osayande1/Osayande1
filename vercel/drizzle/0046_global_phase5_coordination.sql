CREATE TABLE `director_priority_tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`briefing_id` integer NOT NULL,
	`priority_title` text NOT NULL,
	`priority_urgency` integer DEFAULT 0 NOT NULL,
	`agent` text DEFAULT '' NOT NULL,
	`division` text DEFAULT 'connect' NOT NULL,
	`task_id` integer NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `director_priority_tasks_briefing_title_unique` ON `director_priority_tasks` (`briefing_id`, `priority_title`);
--> statement-breakpoint
CREATE TABLE `offline_packs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`document_ids` text DEFAULT '[]' NOT NULL,
	`task_ids` text DEFAULT '[]' NOT NULL,
	`field_record_ids` text DEFAULT '[]' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `offline_changes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`record_kind` text NOT NULL,
	`record_id` integer,
	`action` text NOT NULL,
	`payload` text DEFAULT '{}' NOT NULL,
	`base_version` text DEFAULT 'null' NOT NULL,
	`offline_by` text DEFAULT '' NOT NULL,
	`offline_at` integer,
	`status` text DEFAULT 'queued' NOT NULL,
	`online_version` text DEFAULT 'null' NOT NULL,
	`online_by` text DEFAULT '' NOT NULL,
	`online_at` integer,
	`resolved_by` text DEFAULT '' NOT NULL,
	`resolved_at` integer,
	`resolution` text,
	`resolution_note` text DEFAULT '' NOT NULL,
	`synced_at` integer,
	`created_at` integer NOT NULL
);
