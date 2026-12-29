ALTER TABLE `directory_entries` ADD COLUMN `phone_visibility` text DEFAULT 'show' NOT NULL;
--> statement-breakpoint
ALTER TABLE `directory_entries` ADD COLUMN `contact_preference` text DEFAULT 'message_or_call' NOT NULL;
--> statement-breakpoint
CREATE TABLE `supplier_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_key` text DEFAULT 'owner' NOT NULL,
	`directory_id` integer NOT NULL,
	`product_id` integer,
	`sender_role` text DEFAULT 'buyer' NOT NULL,
	`sender_name` text DEFAULT '' NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `supplier_callback_requests` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workspace_key` text DEFAULT 'owner' NOT NULL,
	`directory_id` integer NOT NULL,
	`product_id` integer,
	`requester_name` text NOT NULL,
	`requester_phone` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'requested' NOT NULL,
	`created_at` integer NOT NULL
);
