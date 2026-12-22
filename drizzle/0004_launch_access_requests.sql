CREATE TABLE `access_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text DEFAULT 'early_access' NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text DEFAULT '' NOT NULL,
	`organisation` text DEFAULT '' NOT NULL,
	`country` text DEFAULT '' NOT NULL,
	`team_size` text DEFAULT '' NOT NULL,
	`interests` text DEFAULT '' NOT NULL,
	`message` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	`created_at` integer NOT NULL
);
