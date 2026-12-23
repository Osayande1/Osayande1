-- Migration 0028 — live supplier feeds, exchange-rate ledger (items 6–8).
-- Nothing is seeded: a feed is NOT CONNECTED until the founder registers
-- one and a run succeeds; rates exist only after a real fetch from a named
-- source. Feed prices never enter the material-price ledger directly —
-- they land as supplier submissions and need a named verifier first.
-- Feeds are public-URL only in this version: no supplier API key or
-- secret is ever stored (ARCHSPHERE has no secrets store); authenticated
-- supplier feeds stay roadmap until the founder approves one.
CREATE TABLE supplier_feeds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_key TEXT NOT NULL,
  name TEXT NOT NULL,
  supplier_name TEXT NOT NULL DEFAULT '',
  endpoint_url TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT 'json',
  enabled INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'not_connected',
  last_run_at INTEGER,
  last_error TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER
);
--> statement-breakpoint
CREATE TABLE supplier_feed_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  feed_id INTEGER NOT NULL,
  workspace_key TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  status TEXT NOT NULL DEFAULT 'running',
  rows_fetched INTEGER NOT NULL DEFAULT 0,
  rows_accepted INTEGER NOT NULL DEFAULT 0,
  rows_rejected INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '[]'
);
--> statement-breakpoint
CREATE TABLE exchange_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  base_currency TEXT NOT NULL DEFAULT 'NGN',
  currency TEXT NOT NULL,
  rate REAL NOT NULL,
  source TEXT NOT NULL,
  source_date TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX supplier_feeds_workspace_idx ON supplier_feeds (workspace_key);
--> statement-breakpoint
CREATE INDEX supplier_feed_runs_feed_idx ON supplier_feed_runs (feed_id);
--> statement-breakpoint
CREATE INDEX exchange_rates_currency_fetched_idx ON exchange_rates (currency, fetched_at);
