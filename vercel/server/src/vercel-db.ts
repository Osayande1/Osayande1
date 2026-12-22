// Vercel port: database layer.
//
// The app uses Drizzle + libsql (SQLite). Vercel functions are stateless
// with no writable persistent disk, so the SQLite file itself is the unit
// of persistence: it lives in a Vercel Blob store (private) and is synced
// down to /tmp at the start of each invocation and back up after any
// invocation that may have written. That keeps the app's real data model
// (all 14 migrations, workspace isolation, sessions) intact without a
// separate database account.
//
// Honest limits of this approach, documented in README.md:
// - Two function invocations writing at the exact same moment can race
//   (last upload wins). For a founder preview with a handful of users
//   this is acceptable; a busy production deployment should move to a
//   hosted libsql/Turso database and point DATABASE_URL at it.
// - Each invocation downloads the file (~1 MB) and uploads it again after
//   writes, so calls are a little slower than on the Hatch runtime.

import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { promises as fs } from "node:fs";
import { head, put } from "@vercel/blob";

const DB_PATHNAME = process.env.BLOB_DB_PATHNAME || "archsphere/app.db";
const LOCAL_PATH = process.env.LOCAL_DB_PATH || "/tmp/archsphere-app.db";
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN || "";

let client: Client | null = null;
let db: LibSQLDatabase<Record<string, unknown>> | null = null;
let syncedUploadedAt: string | null = null;
let localMtimeMs = 0;

async function blobAvailable(): Promise<boolean> {
  if (!BLOB_TOKEN) return false;
  try {
    await head(DB_PATHNAME, { token: BLOB_TOKEN });
    return true;
  } catch {
    return false;
  }
}

/** Download the database file from Blob if it is newer than our /tmp copy. */
export async function syncDbFromBlob(): Promise<void> {
  if (!BLOB_TOKEN) return;
  try {
    const meta = await head(DB_PATHNAME, { token: BLOB_TOKEN });
    if (meta.uploadedAt === syncedUploadedAt) return;
    const local = await fs.stat(LOCAL_PATH).catch(() => null);
    if (local && meta.uploadedAt && new Date(meta.uploadedAt).getTime() <= local.mtimeMs && syncedUploadedAt) return;
    const res = await fetch(meta.downloadUrl, {
      headers: { authorization: `Bearer ${BLOB_TOKEN}` },
    });
    if (!res.ok) throw new Error(`Blob download failed: ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(LOCAL_PATH, buf);
    syncedUploadedAt = meta.uploadedAt ?? null;
    localMtimeMs = (await fs.stat(LOCAL_PATH)).mtimeMs;
    // Re-open the client against the fresh file.
    if (client) {
      try {
        client.close();
      } catch {
        /* already closed */
      }
      client = null;
      db = null;
    }
  } catch (err) {
    // No blob yet (first boot) or a transient fetch failure: keep the
    // local file if one exists; the caller will create/migrate it.
    const local = await fs.stat(LOCAL_PATH).catch(() => null);
    if (!local) throw err;
  }
}

/** Upload the local file back to Blob when it changed. No-op without a token. */
export async function flushDbToBlob(): Promise<void> {
  if (!BLOB_TOKEN) return;
  try {
    const stat = await fs.stat(LOCAL_PATH);
    // Upload only when the file actually changed since the last sync.
    if (stat.mtimeMs === localMtimeMs) return;
    const buf = await fs.readFile(LOCAL_PATH);
    const res = await put(DB_PATHNAME, buf, {
      access: "private",
      token: BLOB_TOKEN,
      addRandomSuffix: false,
      contentType: "application/x-sqlite3",
    });
    syncedUploadedAt = res.uploadedAt ?? new Date().toISOString();
    localMtimeMs = (await fs.stat(LOCAL_PATH)).mtimeMs;
  } catch (err) {
    console.error("archsphere: failed to upload database to Blob", err);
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
