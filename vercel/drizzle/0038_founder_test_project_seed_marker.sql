CREATE TABLE `founder_test_project_seeds` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_key` text NOT NULL,
	`project_id` integer,
	`status` text DEFAULT 'seeded' NOT NULL,
	`seeded_at` integer NOT NULL,
	`deleted_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `founder_test_project_seeds_workspace_key_unique` ON `founder_test_project_seeds` (`workspace_key`);
