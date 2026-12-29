// Vercel build step: prepare the database, Blob or Turso.
//
// - Turso mode (TURSO_DATABASE_URL set): apply migrations to the
//   hosted Turso database (scripts/migrate-turso.mjs), then copy the
//   live Blob data into it (scripts/copy-blob-to-turso.mjs
//   --skip-if-nonempty) when BLOB_READ_WRITE_TOKEN is also set. The
//   copy is idempotent: on the first deploy Turso is empty so the
//   live rows move over; on every later deploy Turso already has
//   data, the copy logs "Turso already has data — skipping copy"
//   and exits 0, so a redeploy never duplicates or wipes data. A
//   non-zero exit from the copy aborts the build. When the Blob
//   token is absent the build only migrates and warns — the app
//   then runs on an empty Turso database until a deploy with the
//   token runs the copy. The Blob database itself is left alone —
//   it stays as the pre-cutover backup until the cutover is verified.
// - Blob mode (no Turso variables): the original behaviour — create
//   the Blob database only on the very first deploy, then apply any
//   pending migrations to the live file. Setting TURSO_AUTH_TOKEN
//   alone (without TURSO_DATABASE_URL) changes nothing: Blob mode.

import { spawnSync } from "node:child_process";

function run(script, args = []) {
  const r = spawnSync(process.execPath, [script, ...args], { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

if ((process.env.TURSO_DATABASE_URL || "").trim()) {
  console.log("Turso mode: migrating the hosted Turso database.");
  run("scripts/migrate-turso.mjs");
  if ((process.env.BLOB_READ_WRITE_TOKEN || "").trim()) {
    console.log("Turso mode: copying live Blob data into Turso (skips if Turso already has data).");
    run("scripts/copy-blob-to-turso.mjs", ["--skip-if-nonempty"]);
  } else {
    console.warn(
      "WARNING: BLOB_READ_WRITE_TOKEN is not set — skipping the Blob→Turso data copy. " +
      "Turso was migrated but holds no live data yet; set the token (Vercel injects it when " +
      "the Blob store is linked) and redeploy to copy the live data.",
    );
  }
} else {
  console.log("Blob mode: setting up / migrating the Blob database.");
  run("scripts/setup-db.mjs", ["--if-missing"]);
  run("scripts/migrate-live.mjs");
}
