CREATE TABLE `procurement_chains` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`boq_item_id` integer,
	`model_element_id` integer,
	`requirement_id` integer,
	`item_name` text NOT NULL,
	`quantity` real NOT NULL,
	`unit` text DEFAULT 'no.' NOT NULL,
	`specification` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`decision` text DEFAULT 'pending' NOT NULL,
	`decided_by` text DEFAULT '' NOT NULL,
	`decided_at` integer,
	`decision_note` text DEFAULT '' NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `procurement_chain_stages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chain_id` integer NOT NULL,
	`project_id` integer NOT NULL,
	`stage` text NOT NULL,
	`status` text DEFAULT 'not_done' NOT NULL,
	`recorded_by` text DEFAULT '' NOT NULL,
	`recorded_at` integer,
	`source` text DEFAULT '' NOT NULL,
	`document_id` integer,
	`note` text DEFAULT '' NOT NULL,
	`supplier` text DEFAULT '' NOT NULL,
	`amount` real,
	`currency` text DEFAULT '' NOT NULL,
	`amount_date` text,
	`linked_quote_id` integer,
	`linked_procurement_id` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `procurement_chain_stages_chain_stage_unique` ON `procurement_chain_stages` (`chain_id`, `stage`);
--> statement-breakpoint
CREATE TABLE `procurement_outcomes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`chain_id` integer NOT NULL,
	`project_id` integer NOT NULL,
	`material` text NOT NULL,
	`region` text DEFAULT '' NOT NULL,
	`country` text DEFAULT '' NOT NULL,
	`quoted_amount` real,
	`actual_amount` real,
	`currency` text DEFAULT '' NOT NULL,
	`promised_delivery_days` integer,
	`actual_delivery_days` integer,
	`inspection_outcome` text DEFAULT 'not_recorded' NOT NULL,
	`inspection_note` text DEFAULT '' NOT NULL,
	`permission_granted_by` text DEFAULT '' NOT NULL,
	`share_anonymised` integer DEFAULT false NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
