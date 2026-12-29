// Vercel build step: prepare the database, Blob or Turso.
//
// - Turso mode (TURSO_DATABASE_URL set): apply migrations to the
//   hosted Turso database (scripts/migrate-turso.mjs) and skip the
//   Blob setup/migration entirely. The Blob database is left alone —
//   it stays as the pre-cutover backup until the cutover is verified.
// - Blob mode (no Turso variables): the original behaviour — create
//   the Blob database only on the very first deploy, then apply any
//   pending migrations to the live file.

import { spawnSync } from "node:child_process";

function run(script, args = []) {
  const r = spawnSync(process.execPath, [script, ...args], { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

if ((process.env.TURSO_DATABASE_URL || "").trim()) {
  console.log("Turso mode: migrating the hosted Turso database.");
  run("scripts/migrate-turso.mjs");
} else {
  console.log("Blob mode: setting up / migrating the Blob database.");
  run("scripts/setup-db.mjs", ["--if-missing"]);
  run("scripts/migrate-live.mjs");
}
