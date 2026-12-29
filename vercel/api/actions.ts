// Vercel serverless function: the Hatch action bridge, re-implemented.
//
// The client posts `{ action, args, actionCallId }` to `./actions`
// (rewritten to `/api/actions` by vercel.json) and expects
// `{ data }` on success or `{ error }` on failure — the same shape the
// Hatch daemon returns, so the bundled client works unchanged.
//
// One function handles all actions: it validates the request against
// the action's zod schema, runs the handler with a Vercel-backed context
// (see server/src/vercel-shim.ts), validates the response, syncs the
// SQLite file back to the Blob store, and returns.
//
// Concurrency: the database is one Blob file (see vercel-db.ts). When
// a parallel invocation writes first, this invocation's conditional
// flush is refused (DbConflictError) instead of overwriting the newer
// database. The action is then re-run against a fresh sync — bounded
// retries with jitter — because the losing attempt's writes never left
// its local copy. This is what stops a sign-up being erased by the
// phone's parallel Home/access/timing calls (2026-12-23 live bug).

import { z } from "zod";
import { Actions } from "../server/src/actions.js";
import { createCtx } from "../server/src/vercel-shim.js";
import { syncDbFromBlob, flushDbToBlob, getDb, DbConflictError, isTursoMode, TURSO_AUTH_TOKEN, TURSO_DATABASE_URL } from "../server/src/vercel-db.js";

export const config = {
  maxDuration: 60,
};

type Handler = (req: any, res: any) => Promise<void>;

const MAX_ATTEMPTS = 8;

function zodIssues(err: z.ZodError): { path: (string | number)[]; message: string; code: string }[] {
  return err.issues.map((i) => ({
    path: i.path as (string | number)[],
    message: i.message,
    code: i.code,
  }));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const handler: Handler = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: { message: "Method not allowed.", code: "method_not_allowed" } });
    return;
  }
  const body = req.body ?? {};
  const actionName = typeof body.action === "string" ? body.action : "";
  const args = (body.args ?? {}) as Record<string, unknown>;
  const def = (Actions as Record<string, { request: z.ZodType; response: z.ZodType; handler: (ctx: any, args: any) => Promise<unknown> }>)[actionName];
  if (!def) {
    res.status(404).json({ error: { message: `Unknown action: ${actionName}`, code: "not_found" } });
    return;
  }

  let parsedArgs: unknown;
  try {
    parsedArgs = def.request.parse(args);
  } catch (err) {
    if (err instanceof z.ZodError) {
      const issues = zodIssues(err);
      res.status(400).json({ error: `invalid args: ${JSON.stringify(issues)}`, issues });
      return;
    }
    throw err;
  }

  // Turso mode: the two variables must both be present for a remote
  // database. Fail fast with a clear message instead of reporting the
  // database as "not initialised".
  if (
    isTursoMode() &&
    /^(libsql|https?|wss?):\/\//i.test(TURSO_DATABASE_URL) &&
    !TURSO_AUTH_TOKEN
  ) {
    res.status(503).json({
      error: {
        message: "TURSO_DATABASE_URL is set but TURSO_AUTH_TOKEN is missing. Add both variables in Vercel and redeploy.",
        code: "action_outcome_unknown",
      },
    });
    return;
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      // First attempt syncs if the Blob changed; retries force a fresh
      // download to discard the losing attempt's local writes.
      await syncDbFromBlob(attempt > 1);
    } catch (err) {
      console.error("archsphere: database sync failed", err);
      res.status(503).json({
        error: {
          message: "The database could not be loaded. Reload to try again.",
          code: "action_outcome_unknown",
        },
      });
      return;
    }

    // The database must have been migrated (see scripts/setup-db.mjs).
    try {
      const db = getDb();
      await db.run("SELECT 1 FROM projects LIMIT 1");
    } catch {
      res.status(503).json({
        error: {
          message: "The database has not been initialised yet. The founder needs to run the setup step once.",
          code: "action_outcome_unknown",
        },
      });
      return;
    }

    let result: unknown;
    let handlerError: unknown = null;
    try {
      const ctx = createCtx({ isOwner: false });
      // Fresh args per attempt: a handler may mutate what it is given.
      result = await def.handler(ctx, structuredClone(parsedArgs));
    } catch (err) {
      handlerError = err;
    }

    // Persist any writes before answering — including writes made
    // before a handler error, so a retry or reload sees saved state.
    // A conflict means a parallel invocation wrote first: re-run the
    // whole action on the fresh database rather than overwriting it.
    // This also heals stale-read refusals (e.g. "sign in" answered
    // from a copy that predated the sign-up).
    try {
      await flushDbToBlob();
    } catch (err) {
      if (err instanceof DbConflictError && attempt < MAX_ATTEMPTS) {
        await sleep(80 * attempt + Math.random() * 160);
        continue;
      }
      console.error(`archsphere: database flush failed for ${actionName}`, err);
      res.status(503).json({
        error: {
          message: "Your change could not be saved safely because the database was busy. Please try again.",
          code: "action_outcome_unknown",
        },
      });
      return;
    }

    if (handlerError) {
      const message = handlerError instanceof Error ? handlerError.message : "Something went wrong. Please try again.";
      console.error(`archsphere: action ${actionName} failed`, handlerError);
      res.status(400).json({ error: { message: message.replace(/^Error: /, "").slice(0, 500), code: "action_error" } });
      return;
    }

    let data: unknown = result;
    try {
      data = def.response.parse(result);
    } catch (err) {
      if (err instanceof z.ZodError) {
        console.error(`archsphere: response validation failed for ${actionName}`, err.issues);
        res.status(500).json({
          error: { message: "response validation failed: the server produced an invalid answer.", code: "action_outcome_unknown" },
        });
        return;
      }
      throw err;
    }
    res.status(200).json({ data });
    return;
  }
};

export default handler;
