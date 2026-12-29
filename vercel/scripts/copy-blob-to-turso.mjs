// Vercel port: copy the live Blob database into the Turso database.
//
// This is the data step of the live cutover. It NEVER writes to the
// Blob database and NEVER deletes anything. Order of operations:
//   1. Download the live SQLite file from the Blob store to /tmp
//      (read-only; a timestamped backup copy is also written to the
//      Blob store first, so the live file can always be restored).
//   2. Refuse unless the Turso database is already migrated to the
//      latest schema (run scripts/migrate-turso.mjs first) and is
//      EMPTY of user data (any user table with rows aborts, unless
//      --force is passed — only use --force after a fresh backup).
//   3. Copy every table row-by-row, inserting only the columns that
//      exist in BOTH databases (migrations 0040-0050 only ADD columns,
//      so live rows at migration 0039 copy cleanly; the new columns
//      keep their defaults). Foreign keys are off during the copy and
//      checked afterwards.
//   4. Verify: per-table row counts in Turso must equal the Blob file.
//      Any mismatch aborts with a non-zero exit BEFORE the cutover is
//      declared done.
//
// Document FILES are not in this database — they live as objects in
// the Vercel Blob store and stay there; only the rows that reference
// them (documents, assets) move to Turso.
//
// Usage (from the port root):
//   BLOB_READ_WRITE_TOKEN=... TURSO_DATABASE_URL=libsql://... \
//     TURSO_AUTH_TOKEN=... node scripts/copy-blob-to-turso.mjs
//
// Dry run (downloads and counts, copies nothing):
//   ... node scripts/copy-blob-to-turso.mjs --dry-run

import { createClient } from "@libsql/client";
import { head, put } from "@vercel/blob";
import { promises as fs } from "node:fs";

const DB_PATHNAME = process.env.BLOB_DB_PATHNAME || "archsphere/app.db";
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN || "";
const TURSO_URL = (process.env.TURSO_DATABASE_URL || "").trim();
const TURSO_TOKEN = (process.env.TURSO_AUTH_TOKEN || "").trim();
const DRY_RUN = process.argv.includes("--dry-run");
const FORCE = process.argv.includes("--force");
const LOCAL = "/tmp/archsphere-blob-copy.db";

if (!BLOB_TOKEN) {
  console.error("BLOB_READ_WRITE_TOKEN is not set.");
  process.exit(1);
}
if (!TURSO_URL) {
  console.error("TURSO_DATABASE_URL is not set.");
  process.exit(1);
}
if (/^(libsql|https?|wss?):\/\//i.test(TURSO_URL) && !TURSO_TOKEN) {
  console.error("TURSO_DATABASE_URL is remote but TURSO_AUTH_TOKEN is not set.");
  process.exit(1);
}

// 1. Download the live file (read-only) and back it up in Blob first.
const meta = await head(DB_PATHNAME, { token: BLOB_TOKEN });
const res = await fetch(meta.downloadUrl, {
  headers: { authorization: `Bearer ${BLOB_TOKEN}` },
});
if (!res.ok) throw new Error(`Blob download failed: HTTP ${res.status}`);
const original = Buffer.from(await res.arrayBuffer());
await fs.writeFile(LOCAL, original);
console.log(`downloaded live database (${original.length} bytes).`);
const stamp = new Date().toISOString().replace(/[-:T.]/g, "").slice(0, 14);
await put(`archsphere/app.db.backup-turso-cutover-${stamp}`, original, {
  access: "private",
  token: BLOB_TOKEN,
  addRandomSuffix: false,
  allowOverwrite: true,
  contentType: "application/x-sqlite3",
});
console.log(`backup written to Blob: archsphere/app.db.backup-turso-cutover-${stamp}`);

const source = createClient({ url: `file:${LOCAL}` });
const target = createClient({ url: TURSO_URL, ...(TURSO_TOKEN ? { authToken: TURSO_TOKEN } : {}) });

const tableRows = await source.execute(
  `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
);
const tables = tableRows.rows.map((r) => String(r.name)).filter((n) => n !== "__drizzle_migrations");

// 2. Turso must be migrated (journal present) and empty of user data.
const journal = await target.execute(
  `SELECT count(*) AS n FROM "__drizzle_migrations"`,
).catch(() => null);
if (!journal) {
  console.error("Turso database has no migration journal — run scripts/migrate-turso.mjs first.");
  process.exit(1);
}
console.log(`Turso migrations applied: ${journal.rows[0]?.n}`);
let nonEmpty = [];
for (const t of tables) {
  const c = await target.execute(`SELECT count(*) AS n FROM "${t}"`);
  if (Number(c.rows[0]?.n) > 0) nonEmpty.push(t);
}
if (nonEmpty.length > 0 && !FORCE) {
  console.error(`Refusing to copy: Turso already has data in: ${nonEmpty.join(", ")}. Use --force only after a fresh backup.`);
  process.exit(1);
}
if (nonEmpty.length > 0) console.log(`--force: Turso already has data in ${nonEmpty.length} table(s); copying anyway.`);

async function columns(client, table) {
  const r = await client.execute(`PRAGMA table_info("${table}")`);
  return r.rows.map((row) => String(row.name));
}

// 3. Copy, table by table, on the shared columns only.
await target.execute("PRAGMA foreign_keys=OFF");
const report = [];
for (const table of tables) {
  const srcCols = await columns(source, table);
  const dstCols = await columns(target, table);
  const shared = srcCols.filter((c) => dstCols.includes(c));
  if (shared.length === 0) {
    console.log(`skip ${table}: no shared columns`);
    continue;
  }
  const all = await source.execute(`SELECT ${shared.map((c) => `"${c}"`).join(", ")} FROM "${table}"`);
  let copied = 0;
  if (!DRY_RUN) {
    for (let i = 0; i < all.rows.length; i += 500) {
      const batch = all.rows.slice(i, i + 500);
      const placeholders = batch.map(() => `(${shared.map(() => "?").join(", ")})`).join(", ");
      const values = batch.flatMap((row) => shared.map((c) => row[c] ?? null));
      await target.execute({
        sql: `INSERT INTO "${table}" (${shared.map((c) => `"${c}"`).join(", ")}) VALUES ${placeholders}`,
        args: values,
      });
      copied += batch.length;
    }
  } else {
    copied = all.rows.length;
  }
  report.push({ table, source: all.rows.length, copied });
  console.log(`${DRY_RUN ? "[dry-run] " : ""}${table}: ${copied}/${all.rows.length} rows`);
}
await target.execute("PRAGMA foreign_keys=ON");

// 4. Verify row counts match.
let mismatches = [];
for (const { table, source: srcCount } of report) {
  const c = await target.execute(`SELECT count(*) AS n FROM "${table}"`);
  const dstCount = Number(c.rows[0]?.n);
  if (dstCount !== srcCount) mismatches.push(`${table}: source ${srcCount}, turso ${dstCount}`);
}
const fk = await target.execute("PRAGMA foreign_key_check").catch(() => ({ rows: [] }));
if (fk.rows.length > 0) {
  console.error(`foreign key violations after copy: ${fk.rows.length}`);
  process.exit(1);
}
if (mismatches.length > 0) {
  console.error("ROW COUNT MISMATCHES:\n" + mismatches.join("\n"));
  process.exit(1);
}
console.log(
  `${DRY_RUN ? "Dry run OK" : "Copy complete and verified"}: ${report.length} tables, ` +
  `${report.reduce((s, r) => s + r.copied, 0)} rows, 0 mismatches, 0 foreign-key violations.`,
);
source.close();
target.close();
await fs.rm(LOCAL, { force: true });
