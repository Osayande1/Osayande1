// Vercel port: incremental live-database migration.
//
// Downloads the live SQLite database from the Vercel Blob store, applies
// only the migrations Drizzle has not applied yet (the migrator tracks
// applied migrations in its journal table), and uploads the migrated file
// back — uploading ONLY when something actually changed. A timestamped
// backup of the pre-migration file is written to the Blob store first
// (`archsphere/app.db.backup-<timestamp>`).
//
// This is the safe path for schema changes on a live database. It never
// wipes live data: unlike scripts/setup-db.mjs, which builds a FRESH
// database from scratch and replaces the live one, this script migrates
// the live file in place. Never run setup-db.mjs without --if-missing
// against the live database.
//
// Run from the port root as part of the Vercel build step, AFTER
// `setup-db.mjs --if-missing` (which creates the database on the very
// first deploy, already at the latest migration, so this script is then
// a no-op for fresh databases):
//   node scripts/migrate-live.mjs
//
// Requires BLOB_READ_WRITE_TOKEN (auto-injected at Vercel build time
// from the linked Blob store). Exits 0 without uploading when the
// database is already up to date. Exits non-zero on any failure BEFORE
// uploading, so the live database is never left half-migrated.
//
// Known limit (same as the rest of the port): if a user writes at the
// exact moment a deploy migrates the database, that write can be lost
// (last upload wins). For a founder preview with a handful of users
// this is acceptable; a busy production deployment should move to a
// hosted libsql/Turso database.

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { head, put } from "@vercel/blob";
import { promises as fs } from "node:fs";

const DB_PATHNAME = process.env.BLOB_DB_PATHNAME || "archsphere/app.db";
const TOKEN = process.env.BLOB_READ_WRITE_TOKEN || "";
const LOCAL = "/tmp/archsphere-migrate.db";

if (!TOKEN) {
  console.error("BLOB_READ_WRITE_TOKEN is not set. It is auto-injected at Vercel build time from the linked Blob store.");
  process.exit(1);
}

// The live database must already exist (setup-db.mjs --if-missing in the
// build step creates it on first deploy). If it does not, there is nothing
// to migrate.
let meta;
try {
  meta = await head(DB_PATHNAME, { token: TOKEN });
} catch {
  console.log(`no live database in Blob store yet (${DB_PATHNAME}); nothing to migrate.`);
  process.exit(0);
}

const res = await fetch(meta.downloadUrl, {
  headers: { authorization: `Bearer ${TOKEN}` },
});
if (!res.ok) throw new Error(`Blob download failed: HTTP ${res.status}`);
const original = Buffer.from(await res.arrayBuffer());
await fs.writeFile(LOCAL, original);
console.log(`downloaded live database (${original.length} bytes, uploaded ${meta.uploadedAt}).`);

async function appliedHashes() {
  const c = createClient({ url: `file:${LOCAL}` });
  try {
    const rows = await c.execute(`SELECT hash FROM "__drizzle_migrations" ORDER BY created_at`);
    return rows.rows.map((r) => String(r.hash));
  } catch {
    // Older databases predate the journal table: do not guess.
    throw new Error("live database has no drizzle migration journal; refusing to migrate blindly.");
  } finally {
    c.close();
  }
}

const before = await appliedHashes();
console.log(`applied migrations before: ${before.length}`);

// Drizzle's migrator applies only the journal entries not yet recorded.
const client = createClient({ url: `file:${LOCAL}` });
const db = drizzle(client);
await migrate(db, { migrationsFolder: "./drizzle" });
client.close();

const after = await appliedHashes();
const newly = after.filter((h) => !before.includes(h));
if (newly.length === 0) {
  console.log("live database is already up to date; nothing uploaded.");
  await fs.rm(LOCAL, { force: true });
  process.exit(0);
}
console.log(`applying ${newly.length} migration(s) to the live database.`);

// Back up the pre-migration file first, then upload the migrated one.
const stamp = new Date().toISOString().replace(/[-:T.]/g, "").slice(0, 14);
const backupPath = `archsphere/app.db.backup-${stamp}`;
await put(backupPath, original, {
  access: "private",
  token: TOKEN,
  addRandomSuffix: false,
  allowOverwrite: true,
  contentType: "application/x-sqlite3",
});
console.log(`backed up pre-migration database to Blob: ${backupPath}`);

const migrated = await fs.readFile(LOCAL);
const uploaded = await put(DB_PATHNAME, migrated, {
  access: "private",
  token: TOKEN,
  addRandomSuffix: false,
  allowOverwrite: true,
  contentType: "application/x-sqlite3",
});
console.log(`uploaded migrated database to Blob: ${uploaded.pathname} (${migrated.length} bytes, ${after.length} migrations applied).`);
await fs.rm(LOCAL, { force: true });
