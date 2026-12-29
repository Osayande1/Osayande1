CREATE TABLE `building_passports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`building_name` text NOT NULL,
	`address` text DEFAULT '' NOT NULL,
	`city` text DEFAULT '' NOT NULL,
	`country` text DEFAULT '' NOT NULL,
	`handover_date` text,
	`status` text DEFAULT 'in_construction' NOT NULL,
	`owner_name` text DEFAULT '' NOT NULL,
	`owner_contact` text DEFAULT '' NOT NULL,
	`manager_name` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `building_passports_project_unique` ON `building_passports` (`project_id`);
--> statement-breakpoint
CREATE TABLE `passport_documents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`passport_id` integer NOT NULL,
	`document_id` integer NOT NULL,
	`section` text DEFAULT 'drawings' NOT NULL,
	`verification_status` text DEFAULT 'uploaded_not_verified' NOT NULL,
	`verified_by` text DEFAULT '' NOT NULL,
	`verified_at` integer,
	`verification_evidence` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `passport_documents_passport_document_unique` ON `passport_documents` (`passport_id`, `document_id`);
--> statement-breakpoint
CREATE TABLE `passport_access_grants` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`passport_id` integer NOT NULL,
	`person_name` text NOT NULL,
	`email` text DEFAULT '' NOT NULL,
	`role` text DEFAULT 'facilities_manager' NOT NULL,
	`permitted_sections` text DEFAULT '[]' NOT NULL,
	`granted_by` text DEFAULT '' NOT NULL,
	`granted_at` integer NOT NULL,
	`expires_at` text,
	`status` text DEFAULT 'active' NOT NULL,
	`revoked_by` text DEFAULT '' NOT NULL,
	`revoked_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `design_expectations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`kind` text DEFAULT 'energy' NOT NULL,
	`metric` text NOT NULL,
	`expected_value` real NOT NULL,
	`unit` text NOT NULL,
	`basis` text DEFAULT '' NOT NULL,
	`recorded_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `performance_readings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`kind` text NOT NULL,
	`value` real NOT NULL,
	`unit` text NOT NULL,
	`date` text NOT NULL,
	`source` text DEFAULT 'Manual reading' NOT NULL,
	`recorded_by` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `performance_lessons` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`title` text NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`evidence` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'recorded' NOT NULL,
	`recorded_by` text DEFAULT '' NOT NULL,
	`resolved_by` text DEFAULT '' NOT NULL,
	`resolved_at` integer,
	`resolution_note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
