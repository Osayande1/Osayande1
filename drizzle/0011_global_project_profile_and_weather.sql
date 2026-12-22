ALTER TABLE projects ADD COLUMN country_code TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN latitude REAL;
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN longitude REAL;
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN timezone TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN regulatory_context TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN approval_context TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN profile_data TEXT NOT NULL DEFAULT '{}';
--> statement-breakpoint
CREATE TABLE weather_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  cache_key TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  timezone TEXT NOT NULL DEFAULT '',
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL DEFAULT '',
  forecast_json TEXT NOT NULL DEFAULT '',
  climate_json TEXT NOT NULL DEFAULT '',
  forecast_fetched_at INTEGER,
  climate_fetched_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX weather_snapshots_project_cache_idx ON weather_snapshots (project_id, cache_key);
--> statement-breakpoint
CREATE TABLE weather_observations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL,
  observed_at TEXT NOT NULL,
  temperature_c REAL,
  humidity_pct REAL,
  rainfall_mm REAL,
  wind_speed_kmh REAL,
  wind_direction_deg REAL,
  solar_wm2 REAL,
  conditions TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX weather_observations_project_idx ON weather_observations (project_id, observed_at);
--> statement-breakpoint
UPDATE projects
SET country_code = 'NG',
    latitude = 6.4474,
    longitude = 3.4729,
    timezone = 'Africa/Lagos',
    profile_data = '{"units":1,"grossFloorAreaM2":420,"structuralSystem":"Reinforced concrete frame (demonstration)","occupancy":"Single household (demonstration)","designLifeYears":60}'
WHERE is_demo = 1 AND country = 'Nigeria';
