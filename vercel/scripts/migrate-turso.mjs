// Vercel port: apply Drizzle migrations to the hosted Turso database.
//
// Run AFTER setting TURSO_DATABASE_URL and TURSO_AUTH_TOKEN (in Vercel
// as environment variables, or locally in the shell for a test run):
//   TURSO_DATABASE_URL=libsql://... TURSO_AUTH_TOKEN=... node scripts/migrate-turso.mjs
//
// The Drizzle migrator is idempotent: it applies only the journal
// entries not yet recorded in __drizzle_migrations, so re-running it
// is a safe no-op. It creates the schema on an empty Turso database
// (migrations 0001-0050) and brings an existing one up to date.
//
// This script never touches the Blob database and never deletes data.
// For the live cutover, run it first, then scripts/copy-blob-to-turso.mjs
// to copy the live Blob data into the migrated Turso database.

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

const url = (process.env.TURSO_DATABASE_URL || "").trim();
const token = (process.env.TURSO_AUTH_TOKEN || "").trim();

if (!url) {
  console.error("TURSO_DATABASE_URL is not set.");
  process.exit(1);
}
const isRemote = /^(libsql|https?|wss?):\/\//i.test(url);
if (isRemote && !token) {
  console.error("TURSO_DATABASE_URL is a remote URL but TURSO_AUTH_TOKEN is not set.");
  process.exit(1);
}

const client = createClient({ url, ...(token ? { authToken: token } : {}) });
const db = drizzle(client);
await migrate(db, { migrationsFolder: "./drizzle" });

const rows = await client.execute(
  `SELECT count(*) AS n FROM "__drizzle_migrations"`,
);
console.log(`Turso database migrated; applied migrations: ${rows.rows[0]?.n}`);
client.close();
