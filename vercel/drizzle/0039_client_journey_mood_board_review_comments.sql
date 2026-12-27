CREATE TABLE `mood_board_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`kind` text DEFAULT 'style' NOT NULL,
	`title` text NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`swatch` text DEFAULT '' NOT NULL,
	`added_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `client_review_comments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`room_id` integer,
	`room_name` text DEFAULT '' NOT NULL,
	`view_label` text DEFAULT '' NOT NULL,
	`author_name` text NOT NULL,
	`body` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `journey_decisions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`step` integer NOT NULL,
	`decision` text DEFAULT 'in_progress' NOT NULL,
	`decided_by` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `mood_board_items_project_idx` ON `mood_board_items` (`project_id`);
--> statement-breakpoint
CREATE INDEX `client_review_comments_project_idx` ON `client_review_comments` (`project_id`);
--> statement-breakpoint
CREATE INDEX `journey_decisions_project_idx` ON `journey_decisions` (`project_id`);
