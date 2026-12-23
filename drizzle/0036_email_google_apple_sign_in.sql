ALTER TABLE `app_users` ADD `auth_provider` text DEFAULT 'password' NOT NULL;--> statement-breakpoint
ALTER TABLE `app_users` ADD `google_subject` text;--> statement-breakpoint
ALTER TABLE `app_users` ADD `google_linked_at` integer;--> statement-breakpoint
ALTER TABLE `app_users` ADD `apple_subject` text;--> statement-breakpoint
ALTER TABLE `app_users` ADD `apple_linked_at` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `app_users_google_subject_unique` ON `app_users` (`google_subject`);--> statement-breakpoint
CREATE UNIQUE INDEX `app_users_apple_subject_unique` ON `app_users` (`apple_subject`);--> statement-breakpoint
CREATE TABLE `oauth_states` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`provider` text NOT NULL,
	`intent` text DEFAULT 'signin' NOT NULL,
	`user_id` integer,
	`state_hash` text NOT NULL,
	`nonce_hash` text NOT NULL,
	`code_verifier_hash` text DEFAULT '' NOT NULL,
	`mode` text DEFAULT 'signin' NOT NULL,
	`profession` text DEFAULT '' NOT NULL,
	`organisation` text DEFAULT '' NOT NULL,
	`theme_preference` text DEFAULT 'light' NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX `oauth_states_state_hash_unique` ON `oauth_states` (`state_hash`);--> statement-breakpoint
CREATE INDEX `oauth_states_expires_at_idx` ON `oauth_states` (`expires_at`);
