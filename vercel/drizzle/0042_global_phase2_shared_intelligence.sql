CREATE TABLE `director_briefings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`payload` text DEFAULT '{}' NOT NULL,
	`generated_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cost_options` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'other' NOT NULL,
	`basis` text DEFAULT '' NOT NULL,
	`boq_item_id` integer,
	`boq_section` text DEFAULT '' NOT NULL,
	`alternative_rate` real,
	`alternative_source` text DEFAULT '' NOT NULL,
	`alternative_source_date` text,
	`total` real,
	`delta_vs_original` real,
	`tradeoffs` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'proposed' NOT NULL,
	`decided_by` text DEFAULT '' NOT NULL,
	`decided_at` integer,
	`decision_note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
