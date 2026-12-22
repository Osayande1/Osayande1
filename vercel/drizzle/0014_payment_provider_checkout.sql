CREATE TABLE payment_provider_configs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL,
  public_key TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'test',
  business_name TEXT NOT NULL DEFAULT '',
  currencies TEXT NOT NULL DEFAULT 'NGN',
  enabled INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER
);
--> statement-breakpoint
CREATE UNIQUE INDEX payment_provider_configs_provider_idx ON payment_provider_configs (provider);
--> statement-breakpoint
CREATE TABLE payment_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL,
  subscription_id INTEGER,
  workspace_key TEXT NOT NULL DEFAULT '',
  user_id INTEGER,
  provider TEXT NOT NULL,
  reference TEXT NOT NULL,
  provider_transaction_id TEXT NOT NULL DEFAULT '',
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'initiated',
  channel TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER
);
--> statement-breakpoint
CREATE UNIQUE INDEX payment_attempts_reference_idx ON payment_attempts (reference);
--> statement-breakpoint
CREATE INDEX payment_attempts_invoice_idx ON payment_attempts (invoice_id);
