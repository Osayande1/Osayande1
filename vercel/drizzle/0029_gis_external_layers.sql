-- Migration 0029 — Live GIS depth (items 1–5, worker A).
-- gis_snapshots gains extra_json: terrain (Open-Meteo elevation),
-- containing administrative boundaries (Overpass is_in, with the most
-- local boundary polygon when returned), current weather now
-- (Open-Meteo) and sun times (astronomy). Nothing here is seeded: the
-- extra block is only written by a real refreshSiteGis fetch.
-- gis_external_layers is the plug-in point for a real authority feed:
-- a project registers a public GeoJSON URL (e.g. a planning authority's
-- open-data feed); the URL is fetched and validated before the record
-- is stored, and no key or secret is ever stored.
ALTER TABLE `gis_snapshots` ADD COLUMN `extra_json` text NOT NULL DEFAULT '{}';
--> statement-breakpoint
CREATE TABLE `gis_external_layers` (
  `id` integer PRIMARY KEY AUTOINCREMENT,
  `project_id` integer NOT NULL,
  `workspace_key` text NOT NULL DEFAULT '',
  `layer` text NOT NULL,
  `source_name` text NOT NULL DEFAULT '',
  `source_url` text NOT NULL,
  `status` text NOT NULL DEFAULT 'ok',
  `feature_count` integer NOT NULL DEFAULT 0,
  `bbox_json` text NOT NULL DEFAULT 'null',
  `property_keys_json` text NOT NULL DEFAULT '[]',
  `error` text NOT NULL DEFAULT '',
  `last_checked_at` integer,
  `created_at` integer NOT NULL DEFAULT (unixepoch() * 1000)
);
--> statement-breakpoint
CREATE INDEX `gis_external_layers_project_idx` ON `gis_external_layers` (`project_id`);
