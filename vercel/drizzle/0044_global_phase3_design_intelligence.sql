CREATE TABLE `review_comment_tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`review_comment_id` integer NOT NULL,
	`task_id` integer NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`resolved_by` text DEFAULT '' NOT NULL,
	`resolved_at` integer,
	`resolution_note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
