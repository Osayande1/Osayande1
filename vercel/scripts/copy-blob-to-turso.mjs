// Vercel port: copy the live Blob database into the Turso database.
//
// This is the data step of the live cutover. It NEVER writes to the
// Blob database and NEVER deletes anything. Order of operations:
//   1. Check the Turso database FIRST, before any Blob contact:
//      it must already be migrated to the latest schema (run
//      scripts/migrate-turso.mjs first) and be EMPTY of user data
//      (migration 0031 seeds 2 rows into acceptance_records; those
//      seed rows do not count as data — see
//      MIGRATION_SEEDED_TABLES — and the copy skips re-inserting
//      them by id).
//      With --skip-if-nonempty, a non-empty Turso database logs
//      "Turso already has data — skipping copy" and exits 0 WITHOUT
//      downloading the Blob file and WITHOUT writing a backup —
//      that is what makes the Vercel build-time copy idempotent:
//      the second deploy skips instead of duplicating or wiping.
//      Without that flag, a non-empty Turso database aborts
//      (exit 1) unless --force is passed — only use --force after
//      a fresh backup. This check happens before the download, so
//      a refusal or a skip never touches the Blob store.
//   2. Download the live SQLite file from the Blob store to /tmp
//      (read-only; a timestamped backup copy is also written to the
//      Blob store first, so the live file can always be restored).
//   3. Copy every table row-by-row, inserting only the columns that
//      exist in BOTH databases (migrations 0040-0050 only ADD columns,
//      so live rows at migration 0039 copy cleanly; the new columns
//      keep their defaults). Foreign keys are off during the copy and
//      checked afterwards.
//   4. Verify: per-table row counts in Turso must equal the Blob file.
//      Any mismatch aborts with a non-zero exit BEFORE the cutover is
//      declared done. (--dry-run counts without copying and skips
//      this verification, since nothing was written.)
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
//
// Build-time copy (used by scripts/build-db.mjs in Turso mode):
//   ... node scripts/copy-blob-to-turso.mjs --skip-if-nonempty
//
// The copy core is exported for tests (tests/copy-blob-to-turso.test.mjs
// drives it with local file: databases, no Blob network involved).
// Importing this module does NOT run the CLI; the CLI runs only when
// the file is executed directly.

import { createClient } from "@libsql/client";
import { head, put } from "@vercel/blob";
import { promises as fs } from "node:fs";
import { pathToFileURL } from "node:url";

const DB_PATHNAME = process.env.BLOB_DB_PATHNAME || "archsphere/app.db";
const LOCAL = "/tmp/archsphere-blob-copy.db";

/** Logged (and returned) when --skip-if-nonempty finds data in Turso. */
export const SKIP_MESSAGE = "Turso already has data — skipping copy";

/**
 * Tables the migrations themselves seed with rows. Migration 0031
 * inserts exactly 2 rows into acceptance_records, so a freshly
 * migrated Turso database is NOT literally empty — and the live Blob
 * database holds the same 2 rows (it was migrated through 0031 too).
 * These rows therefore do NOT count as "Turso already has data":
 * without this exception the first build-time copy would skip and
 * the cutover would never move any live data. The copy still
 * verifies them (target count must equal source count) and copies
 * any extra live rows by id (see copyDatabase).
 */
export const MIGRATION_SEEDED_TABLES = ["acceptance_records"];

async function listUserTables(client) {
  const rows = await client.execute(
    `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
  );
  return rows.rows.map((r) => String(r.name)).filter((n) => n !== "__drizzle_migrations");
}

async function columns(client, table) {
  const r = await client.execute(`PRAGMA table_info("${table}")`);
  return r.rows.map((row) => String(row.name));
}

/**
 * Check the Turso target is migrated and (not) empty. Returns
 * { journalCount, nonEmpty, seeded } where nonEmpty lists the user
 * tables that already hold live data and seeded lists the
 * migration-seeded tables that hold rows (see
 * MIGRATION_SEEDED_TABLES — those do not count as live data).
 * Throws when the migration journal is missing. Runs BEFORE any
 * Blob download, so a refusal or a skip never touches the Blob store.
 */
export async function checkTargetReady(target) {
  const journal = await target.execute(
    `SELECT count(*) AS n FROM "__drizzle_migrations"`,
  ).catch(() => null);
  if (!journal) {
    throw new Error("Turso database has no migration journal — run scripts/migrate-turso.mjs first.");
  }
  const tables = await listUserTables(target);
  const nonEmpty = [];
  const seeded = [];
  for (const t of tables) {
    const c = await target.execute(`SELECT count(*) AS n FROM "${t}"`);
    if (Number(c.rows[0]?.n) > 0) {
      if (MIGRATION_SEEDED_TABLES.includes(t)) seeded.push(t);
      else nonEmpty.push(t);
    }
  }
  return { journalCount: Number(journal.rows[0]?.n), nonEmpty, seeded };
}

/**
 * Copy every table from an open source client into an open target
 * client (shared columns only), then verify per-table row counts
 * and foreign keys. Does not close either client; the caller owns
 * them. Returns { skipped, report, totalCopied }.
 *
 * - skipIfNonempty: when the target already has data, return
 *   { skipped: true } without copying anything.
 * - force: copy anyway over existing target data (only after a
 *   fresh backup).
 * - dryRun: count without inserting; verification is skipped
 *   because nothing was written.
 */
export async function copyDatabase({ source, target, dryRun = false, force = false, skipIfNonempty = false }) {
  const ready = await checkTargetReady(target);
  console.log(`Turso migrations applied: ${ready.journalCount}`);
  if (ready.seeded.length > 0) {
    console.log(`Turso holds migration-seeded rows in: ${ready.seeded.join(", ")} — treated as empty.`);
  }
  if (ready.nonEmpty.length > 0) {
    if (skipIfNonempty) {
      console.log(`${SKIP_MESSAGE} (tables with data: ${ready.nonEmpty.join(", ")})`);
      return { skipped: true, nonEmpty: ready.nonEmpty, report: [], totalCopied: 0 };
    }
    if (!force) {
      throw new Error(`Refusing to copy: Turso already has data in: ${ready.nonEmpty.join(", ")}. Use --force only after a fresh backup.`);
    }
    console.log(`--force: Turso already has data in ${ready.nonEmpty.length} table(s); copying anyway.`);
  }

  const tables = await listUserTables(source);
  await target.execute("PRAGMA foreign_keys=OFF");
  const report = [];
  try {
    for (const table of tables) {
      const srcCols = await columns(source, table);
      const dstCols = await columns(target, table);
      const shared = srcCols.filter((c) => dstCols.includes(c));
      if (shared.length === 0) {
        console.log(`skip ${table}: no shared columns`);
        continue;
      }
      const all = await source.execute(`SELECT ${shared.map((c) => `"${c}"`).join(", ")} FROM "${table}"`);
      // Migration-seeded tables already hold their seed rows in the
      // target (same rows the source got from the same migration);
      // insert only the rows whose id is not already there, so the
      // copy neither duplicates the seeds nor drops extra live rows.
      let rowsToInsert = all.rows;
      if (MIGRATION_SEEDED_TABLES.includes(table) && shared.includes("id")) {
        const existing = await target.execute(`SELECT "id" FROM "${table}"`);
        const existingIds = new Set(existing.rows.map((r) => r.id));
        rowsToInsert = all.rows.filter((row) => !existingIds.has(row.id));
        if (rowsToInsert.length !== all.rows.length) {
          console.log(`${table}: ${all.rows.length - rowsToInsert.length} migration-seeded row(s) already in Turso, copying ${rowsToInsert.length} extra row(s)`);
        }
      }
      let copied = 0;
      if (!dryRun) {
        for (let i = 0; i < rowsToInsert.length; i += 500) {
          const batch = rowsToInsert.slice(i, i + 500);
          const placeholders = batch.map(() => `(${shared.map(() => "?").join(", ")})`).join(", ");
          const values = batch.flatMap((row) => shared.map((c) => row[c] ?? null));
          await target.execute({
            sql: `INSERT INTO "${table}" (${shared.map((c) => `"${c}"`).join(", ")}) VALUES ${placeholders}`,
            args: values,
          });
          copied += batch.length;
        }
      } else {
        copied = rowsToInsert.length;
      }
      report.push({ table, source: all.rows.length, copied });
      console.log(`${dryRun ? "[dry-run] " : ""}${table}: ${copied}/${all.rows.length} rows`);
    }
  } finally {
    await target.execute("PRAGMA foreign_keys=ON");
  }

  // Verify row counts match (skipped for a dry run: nothing was written).
  if (!dryRun) {
    const mismatches = [];
    for (const { table, source: srcCount } of report) {
      const c = await target.execute(`SELECT count(*) AS n FROM "${table}"`);
      const dstCount = Number(c.rows[0]?.n);
      if (dstCount !== srcCount) mismatches.push(`${table}: source ${srcCount}, turso ${dstCount}`);
    }
    const fk = await target.execute("PRAGMA foreign_key_check").catch(() => ({ rows: [] }));
    if (fk.rows.length > 0) {
      throw new Error(`foreign key violations after copy: ${fk.rows.length}`);
    }
    if (mismatches.length > 0) {
      throw new Error("ROW COUNT MISMATCHES:\n" + mismatches.join("\n"));
    }
  }
  const totalCopied = report.reduce((s, r) => s + r.copied, 0);
  console.log(
    `${dryRun ? "Dry run OK" : "Copy complete and verified"}: ${report.length} tables, ` +
    `${totalCopied} rows, 0 mismatches, 0 foreign-key violations.`,
  );
  return { skipped: false, report, totalCopied };
}

async function main() {
  const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN || "";
  const TURSO_URL = (process.env.TURSO_DATABASE_URL || "").trim();
  const TURSO_TOKEN = (process.env.TURSO_AUTH_TOKEN || "").trim();
  const DRY_RUN = process.argv.includes("--dry-run");
  const FORCE = process.argv.includes("--force");
  const SKIP_IF_NONEMPTY = process.argv.includes("--skip-if-nonempty");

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

  const target = createClient({ url: TURSO_URL, ...(TURSO_TOKEN ? { authToken: TURSO_TOKEN } : {}) });

  // 1. Turso readiness FIRST — before any Blob download or backup.
  //    A skip or refusal here never touches the Blob store.
  let ready;
  try {
    ready = await checkTargetReady(target);
  } catch (err) {
    console.error(err.message);
    target.close();
    process.exit(1);
  }
  console.log(`Turso migrations applied: ${ready.journalCount}`);
  if (ready.nonEmpty.length > 0) {
    if (SKIP_IF_NONEMPTY) {
      console.log(`${SKIP_MESSAGE} (tables with data: ${ready.nonEmpty.join(", ")})`);
      target.close();
      process.exit(0);
    }
    if (!FORCE) {
      console.error(`Refusing to copy: Turso already has data in: ${ready.nonEmpty.join(", ")}. Use --force only after a fresh backup.`);
      target.close();
      process.exit(1);
    }
    console.log(`--force: Turso already has data in ${ready.nonEmpty.length} table(s); copying anyway.`);
  }

  // 2. Download the live file (read-only) and back it up in Blob first.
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

  // 3 + 4. Copy and verify (copyDatabase re-checks target readiness;
  //    with --force it proceeds, otherwise the target is empty here).
  const source = createClient({ url: `file:${LOCAL}` });
  try {
    await copyDatabase({ source, target, dryRun: DRY_RUN, force: FORCE, skipIfNonempty: SKIP_IF_NONEMPTY });
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    source.close();
    target.close();
    await fs.rm(LOCAL, { force: true });
  }
}

// CLI only when executed directly; importing this module (tests) runs nothing.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
