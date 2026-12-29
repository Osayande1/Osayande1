// Local test harness for scripts/copy-blob-to-turso.mjs — TEST
// databases only, never Fatai's real Turso URL/token, never the
// live Blob file.
//
// Run from the port root:
//   node tests/copy-blob-to-turso.test.mjs
//
// What it proves (all against local file: SQLite databases):
//   1. Both test databases migrate 0001–0050 (50/50).
//   2. copyDatabase copies every seeded row (several tables) and
//      verifies per-table counts and foreign keys.
//   3. A second copy with skipIfNonempty skips (no duplication,
//      no wipe) and a second copy without the flag refuses.
//   4. --dry-run counts without writing anything.
// What it does NOT prove: the real @vercel/blob download/backup
// path in main() — that needs the live Blob store and token, and
// is exercised only by the build-time copy on Vercel. The CLI
// skip/refusal-before-download behaviour is covered separately by
// running the script directly with a fake Blob token (see the
// commands at the bottom of this file); a skip/refusal must exit
// before any Blob call, so a fake token cannot produce a false pass.

import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { promises as fs } from "node:fs";
import { copyDatabase, checkTargetReady, SKIP_MESSAGE } from "../scripts/copy-blob-to-turso.mjs";

const SOURCE_PATH = "/tmp/copy-test-source.db";
const TARGET_PATH = "/tmp/copy-test-target.db";
const TARGET2_PATH = "/tmp/copy-test-target-dryrun.db";

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}

async function migrateFile(path) {
  await fs.rm(path, { force: true });
  const client = createClient({ url: `file:${path}` });
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  const applied = await client.execute(`SELECT count(*) AS n FROM "__drizzle_migrations"`);
  client.close();
  return Number(applied.rows[0]?.n);
}

async function count(client, table) {
  const r = await client.execute(`SELECT count(*) AS n FROM "${table}"`);
  return Number(r.rows[0]?.n);
}

// 1. Migrate both test databases 0001–0050.
const srcApplied = await migrateFile(SOURCE_PATH);
const tgtApplied = await migrateFile(TARGET_PATH);
check("source migrates 50/50", srcApplied === 50, `got ${srcApplied}`);
check("target migrates 50/50", tgtApplied === 50, `got ${tgtApplied}`);

const source = createClient({ url: `file:${SOURCE_PATH}` });
const target = createClient({ url: `file:${TARGET_PATH}` });

// 2. Seed the source with a few rows in several tables.
//    (created_at has no SQL default — Drizzle fills it at runtime —
//    so the raw inserts supply it explicitly.)
const now = Date.now();
await source.execute({
  sql: `INSERT INTO "app_users" ("name", "email", "password_hash", "password_salt", "created_at") VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)`,
  args: ["Test User One", "one@example.test", "hash1", "salt1", now, "Test User Two", "two@example.test", "hash2", "salt2", now],
});
await source.execute({
  sql: `INSERT INTO "app_sessions" ("user_id", "token_hash", "expires_at", "created_at") VALUES (?, ?, ?, ?), (?, ?, ?, ?)`,
  args: [1, "token-one", now + 86400000, now, 2, "token-two", now + 86400000, now],
});
await source.execute({
  sql: `INSERT INTO "projects" ("name", "type", "created_at") VALUES (?, ?, ?)`,
  args: ["Test House", "residential", now],
});
await source.execute({
  sql: `INSERT INTO "tasks" ("project_id", "division", "title", "created_at") VALUES (?, ?, ?, ?), (?, ?, ?, ?)`,
  args: [1, "Studio", "Draw floor plan", now, 1, "Build", "Price BOQ", now],
});
await source.execute({
  sql: `INSERT INTO "notes" ("project_id", "division", "title", "body", "created_at") VALUES (?, ?, ?, ?, ?)`,
  args: [1, "Studio", "Test note", "Harness seed note.", now],
});
await source.execute({
  sql: `INSERT INTO "boq_items" ("project_id", "description", "quantity", "rate", "created_at") VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)`,
  args: [1, "Concrete", 10, 50000, now, 1, "Blocks", 200, 1500, now],
});
const seeded = {
  app_users: 2,
  app_sessions: 2,
  projects: 1,
  tasks: 2,
  notes: 1,
  boq_items: 2,
  // Migration 0031 seeds 2 rows into acceptance_records in EVERY
  // freshly migrated database (source and target alike).
  acceptance_records: 2,
};
for (const [t, n] of Object.entries(seeded)) {
  check(`source seeded ${t} = ${n}`, (await count(source, t)) === n);
}

// 3. Target starts empty of live data (migration-seeded rows excepted).
const ready = await checkTargetReady(target);
check("target ready: journal present, no live data, seeded rows noted",
  ready.journalCount === 50 && ready.nonEmpty.length === 0 && ready.seeded.join(",") === "acceptance_records",
  `journal=${ready.journalCount}, nonEmpty=[${ready.nonEmpty}], seeded=[${ready.seeded}]`);

// 4. First copy: every seeded row moves, counts verify.
//    (acceptance_records: 0 rows inserted — the 2 seed rows are
//    already in the target — but the count still verifies 2 == 2.)
const first = await copyDatabase({ source, target });
check("first copy not skipped", first.skipped === false);
check("first copy total = 10 rows inserted", first.totalCopied === 10, `got ${first.totalCopied}`);
for (const [t, n] of Object.entries(seeded)) {
  check(`target ${t} = ${n} after copy`, (await count(target, t)) === n);
}
const expectedTotal = Object.values(seeded).reduce((a, b) => a + b, 0);
check(`target total rows across seeded tables = ${expectedTotal}`,
  (await Promise.all(Object.keys(seeded).map((t) => count(target, t)))).reduce((a, b) => a + b, 0) === expectedTotal);

// 5. Second copy with skipIfNonempty: skips, no duplication, no wipe.
const second = await copyDatabase({ source, target, skipIfNonempty: true });
check("second copy skipped", second.skipped === true);
for (const [t, n] of Object.entries(seeded)) {
  check(`target ${t} still = ${n} after skip`, (await count(target, t)) === n);
}

// 6. Second copy without the flag refuses (default behaviour).
let refused = false;
try {
  await copyDatabase({ source, target });
} catch (err) {
  refused = /Refusing to copy/.test(err.message);
}
check("copy without flag refuses on non-empty target", refused);
for (const [t, n] of Object.entries(seeded)) {
  check(`target ${t} still = ${n} after refusal`, (await count(target, t)) === n);
}

// 6b. --force bypasses the refusal but verification still guards:
//     a fresh target holding one extra tasks row (id 99, no PK clash
//     with the source rows) gets the copy, then aborts on the count
//     mismatch — --force is not a silent merge.
const TARGET3_PATH = "/tmp/copy-test-target-force.db";
await migrateFile(TARGET3_PATH);
const target3 = createClient({ url: `file:${TARGET3_PATH}` });
await target3.execute({
  sql: `INSERT INTO "tasks" ("id", "project_id", "division", "title", "created_at") VALUES (?, ?, ?, ?, ?)`,
  args: [99, 1, "Studio", "Pre-existing target row", Date.now()],
});
let forceErr = "";
try {
  await copyDatabase({ source, target: target3, force: true });
} catch (err) {
  forceErr = err.message;
}
check("--force bypasses refusal (no 'Refusing to copy')", forceErr.length > 0 && !/Refusing to copy/.test(forceErr), forceErr.split("\n")[0]);
check("--force still aborts on row-count mismatch", /ROW COUNT MISMATCHES/.test(forceErr));
check("pre-existing target row survives the aborted --force copy", (await count(target3, "tasks")) === 3);
target3.close();

// 7. Dry run against a fresh empty target: counts, writes nothing.
const dryApplied = await migrateFile(TARGET2_PATH);
check("dry-run target migrates 50/50", dryApplied === 50, `got ${dryApplied}`);
const target2 = createClient({ url: `file:${TARGET2_PATH}` });
const dry = await copyDatabase({ source, target: target2, dryRun: true });
check("dry run not skipped", dry.skipped === false);
check("dry run reports 10 rows", dry.totalCopied === 10, `got ${dry.totalCopied}`);
let dryClean = true;
for (const t of Object.keys(seeded)) {
  if (t === "acceptance_records") continue; // migration-seeded, present before the run
  if ((await count(target2, t)) !== 0) dryClean = false;
}
check("dry run wrote 0 rows to target", dryClean);
check("dry run left migration-seeded rows untouched", (await count(target2, "acceptance_records")) === 2);

source.close();
target.close();
target2.close();

console.log(failures === 0 ? "COPY TEST PASS: all checks passed." : `COPY TEST FAIL: ${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);

// CLI skip/refusal-before-download checks (run by hand, fake Blob token):
//   TURSO_DATABASE_URL=file:/tmp/copy-test-target.db BLOB_READ_WRITE_TOKEN=fake \
//     node scripts/copy-blob-to-turso.mjs --skip-if-nonempty
//     → exit 0, prints "Turso already has data — skipping copy", no /tmp/archsphere-blob-copy.db
//   TURSO_DATABASE_URL=file:/tmp/copy-test-target.db BLOB_READ_WRITE_TOKEN=fake \
//     node scripts/copy-blob-to-turso.mjs
//     → exit 1, prints "Refusing to copy", no /tmp/archsphere-blob-copy.db
// A fake token means any Blob call would fail loudly, so exit 0 / exit 1
// here proves the check ran before any download or backup.
