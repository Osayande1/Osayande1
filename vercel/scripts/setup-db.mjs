// Vercel port: one-time database setup.
//
// Creates a fresh SQLite database, runs migrations 0001–0014 from
// ./drizzle, and uploads it to the Vercel Blob store as
// `archsphere/app.db` (private). The serverless function downloads it
// from there on every invocation.
//
// Run from the port root after creating the Blob store and setting
// BLOB_READ_WRITE_TOKEN (and optionally BLOB_DB_PATHNAME):
//   BLOB_READ_WRITE_TOKEN=... bun ./scripts/setup-db.mjs
// Re-running it REPLACES the live database — only run it for the first
// setup, or when a migration must be applied to a fresh database.
//
// With --if-missing (used by the Vercel build step, where the token is
// auto-injected from the linked Blob store), it does nothing when a
// database is already in the store, so redeploys never wipe live data.

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { put, head } from "@vercel/blob";
import { promises as fs } from "node:fs";

const DB_PATHNAME = process.env.BLOB_DB_PATHNAME || "archsphere/app.db";
const TOKEN = process.env.BLOB_READ_WRITE_TOKEN || "";
const LOCAL = "/tmp/archsphere-setup.db";
const IF_MISSING = process.argv.includes("--if-missing");

if (!TOKEN) {
  console.error("BLOB_READ_WRITE_TOKEN is not set. Create the Blob store first (see README.md).");
  process.exit(1);
}

if (IF_MISSING) {
  try {
    await head(DB_PATHNAME, { token: TOKEN });
    console.log(`database already exists in Blob store (${DB_PATHNAME}); leaving it alone.`);
    process.exit(0);
  } catch {
    console.log(`no database in Blob store yet (${DB_PATHNAME}); creating a fresh one.`);
  }
}

await fs.rm(LOCAL, { force: true });
const client = createClient({ url: `file:${LOCAL}` });
const db = drizzle(client);
await migrate(db, { migrationsFolder: "./drizzle" });
client.close();

const tables = await (async () => {
  const c = createClient({ url: `file:${LOCAL}` });
  const rows = await c.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
  c.close();
  return rows.rows.map((r) => r.name);
})();
console.log(`migrated fresh database; tables: ${tables.join(", ")}`);

const buf = await fs.readFile(LOCAL);
const res = await put(DB_PATHNAME, buf, {
  access: "private",
  token: TOKEN,
  addRandomSuffix: false,
  contentType: "application/x-sqlite3",
});
console.log(`uploaded to Blob: ${res.pathname} (${buf.length} bytes)`);
