CREATE TABLE `walls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`level` integer DEFAULT 0 NOT NULL,
	`name` text DEFAULT 'Wall' NOT NULL,
	`x1_m` real NOT NULL,
	`y1_m` real NOT NULL,
	`x2_m` real NOT NULL,
	`y2_m` real NOT NULL,
	`thickness_mm` real DEFAULT 225 NOT NULL,
	`height_m` real DEFAULT 3.1 NOT NULL,
	`material` text DEFAULT '' NOT NULL,
	`role` text DEFAULT 'non_load_bearing' NOT NULL,
	`layer` text DEFAULT 'walls' NOT NULL,
	`status` text DEFAULT 'modelled' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `gis_snapshots` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`latitude` real NOT NULL,
	`longitude` real NOT NULL,
	`place_json` text DEFAULT '{}' NOT NULL,
	`nearby_json` text DEFAULT '[]' NOT NULL,
	`unavailable_json` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'ok' NOT NULL,
	`error` text DEFAULT '' NOT NULL,
	`fetched_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `clash_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`findings_json` text DEFAULT '[]' NOT NULL,
	`solids_checked` integer DEFAULT 0 NOT NULL,
	`clashes_found` integer DEFAULT 0 NOT NULL,
	`openings_found` integer DEFAULT 0 NOT NULL,
	`coverage_note` text DEFAULT '' NOT NULL,
	`run_at` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `structural_runs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`calc_sheet_id` integer,
	`title` text NOT NULL,
	`template` text DEFAULT 'custom' NOT NULL,
	`method` text DEFAULT '' NOT NULL,
	`inputs_json` text DEFAULT '{}' NOT NULL,
	`results_json` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'preliminary' NOT NULL,
	`checked_by` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL
);
