CREATE TABLE `r2c_workflows` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`building_type` text NOT NULL,
	`current_step` integer DEFAULT 1 NOT NULL,
	`steps_json` text DEFAULT '{}' NOT NULL,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `r2c_workflows_project_id_unique` UNIQUE(`project_id`)
);
--> statement-breakpoint
CREATE TABLE `r2c_references` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`kind` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`source_label` text DEFAULT '' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`observed_json` text DEFAULT '{}' NOT NULL,
	`estimated_json` text DEFAULT '{}' NOT NULL,
	`unknown_json` text DEFAULT '{}' NOT NULL,
	`document_id` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `r2c_briefs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`reference_id` integer,
	`location` text DEFAULT '' NOT NULL,
	`site_area_sqm` real,
	`building_type` text NOT NULL,
	`building_use` text DEFAULT '' NOT NULL,
	`floors` integer,
	`spaces_json` text DEFAULT '[]' NOT NULL,
	`rooms_json` text DEFAULT '[]' NOT NULL,
	`occupancy` integer,
	`budget_ngn` real,
	`design_prefs` text DEFAULT '' NOT NULL,
	`material_prefs` text DEFAULT '' NOT NULL,
	`performance_json` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`reviewed_by` text,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `r2c_briefs_project_id_unique` UNIQUE(`project_id`)
);
--> statement-breakpoint
CREATE TABLE `r2c_site_reports` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`survey_json` text DEFAULT '{}' NOT NULL,
	`topography_json` text DEFAULT '{}' NOT NULL,
	`boundaries_json` text DEFAULT '{}' NOT NULL,
	`levels_json` text DEFAULT '{}' NOT NULL,
	`soil_json` text DEFAULT '{}' NOT NULL,
	`groundwater` text DEFAULT '' NOT NULL,
	`environment_json` text DEFAULT '{}' NOT NULL,
	`flood_risk` text DEFAULT '' NOT NULL,
	`climate_json` text DEFAULT '{}' NOT NULL,
	`regulations_json` text DEFAULT '{}' NOT NULL,
	`missing_json` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `r2c_site_reports_project_id_unique` UNIQUE(`project_id`)
);
--> statement-breakpoint
CREATE TABLE `r2c_stage_outputs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`stage` text NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'preliminary' NOT NULL,
	`content_json` text DEFAULT '{}' NOT NULL,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `r2c_issues` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`title` text NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`severity` text DEFAULT 'medium' NOT NULL,
	`affected_json` text DEFAULT '[]' NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`resolution` text,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `r2c_documents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`discipline` text DEFAULT '' NOT NULL,
	`revision` text DEFAULT 'P01' NOT NULL,
	`review_status` text DEFAULT 'draft' NOT NULL,
	`status_label` text DEFAULT '' NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`assumptions_json` text DEFAULT '[]' NOT NULL,
	`standards_json` text DEFAULT '[]' NOT NULL,
	`methodology` text DEFAULT '' NOT NULL,
	`responsible_discipline` text DEFAULT '' NOT NULL,
	`updated_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `r2c_approvals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`stage` text NOT NULL,
	`approver_name` text NOT NULL,
	`approver_role` text NOT NULL,
	`decision` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
