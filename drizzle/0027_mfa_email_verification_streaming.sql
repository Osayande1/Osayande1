-- Migration 0027 — MFA (items 9), email verification (item 10) and the
-- staged Intelligence answer (item 11, server side; no schema change
-- needed for the staged answer — it reuses ai_messages + structured).
--
-- MFA: TOTP authenticator-app codes (RFC 6238, 6 digits, 30 s steps)
-- with single-use backup codes. The TOTP secret is stored as base32
-- text: this runtime has no secrets store or encryption key, so at-rest
-- encryption of the secret is not possible here — the database file
-- itself is the boundary, as it already is for password and session
-- hashes. That limit is stated in Administration, not hidden.
-- Email verification: 6-digit codes, hashed at rest, 24-hour expiry,
-- single use. There is NO email-sending service connected, so codes are
-- founder-issued in Administration and passed to the user directly
-- (the same honest interim as password recovery) until an email
-- provider is connected; getEmailDeliveryStatus names exactly what
-- would unblock real delivery. No email is ever claimed sent.
ALTER TABLE app_users ADD COLUMN email_verified_at INTEGER;
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN mfa_enabled INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE app_users ADD COLUMN mfa_required INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE app_sessions ADD COLUMN scope TEXT NOT NULL DEFAULT 'full';
--> statement-breakpoint
CREATE TABLE mfa_secrets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  secret TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  confirmed_at INTEGER
);
--> statement-breakpoint
CREATE UNIQUE INDEX mfa_secrets_user_idx ON mfa_secrets (user_id);
--> statement-breakpoint
CREATE TABLE mfa_backup_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  code_hash TEXT NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX mfa_backup_codes_user_idx ON mfa_backup_codes (user_id);
--> statement-breakpoint
CREATE TABLE mfa_challenges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  challenge_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX mfa_challenges_user_idx ON mfa_challenges (user_id);
--> statement-breakpoint
CREATE TABLE mfa_recovery_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',
  token_hash TEXT NOT NULL DEFAULT '',
  requested_by TEXT NOT NULL DEFAULT 'self',
  expires_at INTEGER,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE email_verifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested',
  code_hash TEXT NOT NULL DEFAULT '',
  expires_at INTEGER,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX email_verifications_user_idx ON email_verifications (user_id);
