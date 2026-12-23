// Vercel port: database layer.
//
// The app uses Drizzle + libsql (SQLite). Vercel functions are stateless
// with no writable persistent disk, so the SQLite file itself is the unit
// of persistence: it lives in a Vercel Blob store (private) and is synced
// down to /tmp at the start of each invocation and back up after any
// invocation that may have written. That keeps the app's real data model
// (all migrations, workspace isolation, sessions) intact without a
// separate database account.
//
// Concurrency (fixed 2026-12-23 after the founder's live sign-up was
// erased): the whole file is the unit of persistence, so two warm
// function instances each hold a copy and parallel requests race. The
// old sync compared `meta.uploadedAt` (a Date) with a stored string —
// never equal — then fell into an mtime check that always kept the
// stale local copy, so a warm instance never saw another instance's
// writes; its next flush then overwrote them (last upload wins). A
// sign-up followed by the phone's parallel Home/access/timing calls
// reproduced it exactly: some calls answered as guest, then the account
// was gone entirely.
//
// The fix is optimistic concurrency on the Blob ETag:
// - sync downloads whenever the Blob ETag differs from the ETag this
//   instance last synced (no mtime guessing);
// - flush uploads with `ifMatch: <synced ETag>`, so a stale instance
//   can never overwrite a newer database — the put is refused with a
//   precondition failure, surfaced as DbConflictError;
// - api/actions.ts catches DbConflictError, re-syncs, and re-runs the
//   action against the fresh file (bounded retries). The losing
//   attempt's writes existed only in its local copy, so re-running is
//   the correct recovery; only non-database side effects (an email
//   send, a model call) can repeat, and only under a genuine
//   concurrent-write conflict.
// A busy production deployment should still move to a hosted
// libsql/Turso database; this makes the Blob file safe, not fast.

import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { promises as fs } from "node:fs";
import { head, put, BlobPreconditionFailedError } from "@vercel/blob";

const DB_PATHNAME = process.env.BLOB_DB_PATHNAME || "archsphere/app.db";
const LOCAL_PATH = process.env.LOCAL_DB_PATH || "/tmp/archsphere-app.db";
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN || "";

let client: Client | null = null;
let db: LibSQLDatabase<Record<string, unknown>> | null = null;
/** ETag of the Blob database this instance's local file is based on. */
let syncedEtag: string | null = null;
let localMtimeMs = 0;

/** Another invocation wrote the database since this instance synced.
 * The caller must re-sync and re-run; never overwrite. */
export class DbConflictError extends Error {
  constructor() {
    super("database changed under this invocation");
    this.name = "DbConflictError";
  }
}

function closeClient() {
  if (client) {
    try {
      client.close();
    } catch {
      /* already closed */
    }
    client = null;
    db = null;
  }
}

async function blobAvailable(): Promise<boolean> {
  if (!BLOB_TOKEN) return false;
  try {
    await head(DB_PATHNAME, { token: BLOB_TOKEN });
    return true;
  } catch {
    return false;
  }
}

/**
 * Download the database file from Blob whenever its ETag differs from
 * the copy this instance is based on. `force` re-downloads even when
 * the ETag matches (used after a conflict, where the local file holds
 * a losing attempt's writes that must be discarded).
 */
export async function syncDbFromBlob(force = false): Promise<void> {
  if (!BLOB_TOKEN) return;
  const meta = await head(DB_PATHNAME, { token: BLOB_TOKEN });
  if (!force && meta.etag === syncedEtag) return;
  const res = await fetch(meta.downloadUrl, {
    headers: { authorization: `Bearer ${BLOB_TOKEN}` },
  });
  if (!res.ok) throw new Error(`Blob download failed: ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  // Close before replacing the file: an open client caches pages and
  // could write the old database back over the fresh download.
  closeClient();
  await fs.writeFile(LOCAL_PATH, buf);
  // A stale WAL/journal from the previous copy must not replay over
  // the fresh file.
  await fs.rm(`${LOCAL_PATH}-wal`, { force: true }).catch(() => undefined);
  await fs.rm(`${LOCAL_PATH}-shm`, { force: true }).catch(() => undefined);
  await fs.rm(`${LOCAL_PATH}-journal`, { force: true }).catch(() => undefined);
  syncedEtag = meta.etag;
  localMtimeMs = (await fs.stat(LOCAL_PATH)).mtimeMs;
}

/**
 * Upload the local file back to Blob when it changed, conditional on
 * nobody else having written since this instance synced. Throws
 * DbConflictError on a lost race (caller re-syncs and re-runs) and
 * rethrows other failures — a write that could not be persisted must
 * never be reported to the user as saved. No-op without a token.
 */
export async function flushDbToBlob(): Promise<void> {
  if (!BLOB_TOKEN) return;
  // Fold any WAL back into the main file so the upload is complete.
  if (client) {
    await client.execute("PRAGMA wal_checkpoint(TRUNCATE)").catch(() => undefined);
  }
  const stat = await fs.stat(LOCAL_PATH);
  // Upload only when the file actually changed since the last sync.
  if (stat.mtimeMs === localMtimeMs) return;
  const buf = await fs.readFile(LOCAL_PATH);
  try {
    const res = await put(DB_PATHNAME, buf, {
      access: "private",
      token: BLOB_TOKEN,
      addRandomSuffix: false,
      allowOverwrite: true,
      // Optimistic concurrency: refuse to overwrite a database newer
      // than the one this invocation read.
      ...(syncedEtag ? { ifMatch: syncedEtag } : {}),
      contentType: "application/x-sqlite3",
    });
    syncedEtag = res.etag;
    localMtimeMs = (await fs.stat(LOCAL_PATH)).mtimeMs;
  } catch (err) {
    if (
      err instanceof BlobPreconditionFailedError ||
      (err instanceof Error && /precondition|etag|if-?match/i.test(err.message))
    ) {
      throw new DbConflictError();
    }
    throw err;
  }
}

export function getDb(): LibSQLDatabase<Record<string, unknown>> {
  if (!db) {
    client = createClient({ url: `file:${LOCAL_PATH}` });
    db = drizzle(client);
  }
  return db;
}

/** Used by the local migration/setup script: path of the working DB file. */
export function localDbPath(): string {
  return LOCAL_PATH;
}

export async function dbExistsInBlob(): Promise<boolean> {
  return blobAvailable();
}
