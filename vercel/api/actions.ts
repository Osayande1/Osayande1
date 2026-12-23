// Vercel serverless function: the Hatch action bridge, re-implemented.
//
// The client posts `{ action, args, actionCallId }` to `./actions`
// (rewritten to `/api/actions` by vercel.json) and expects
// `{ data }` on success or `{ error }` on failure — the same shape the
// Hatch daemon returns, so the bundled client works unchanged.
//
// One function handles all 211 actions: it validates the request against
// the action's zod schema, runs the handler with a Vercel-backed context
// (see server/src/vercel-shim.ts), validates the response, syncs the
// SQLite file back to the Blob store, and returns.

import { z } from "zod";
import { Actions } from "../server/src/actions.js";
import { createCtx } from "../server/src/vercel-shim.js";
import { syncDbFromBlob, flushDbToBlob, getDb } from "../server/src/vercel-db.js";

export const config = {
  maxDuration: 60,
};

type Handler = (req: any, res: any) => Promise<void>;

function zodIssues(err: z.ZodError): { path: (string | number)[]; message: string; code: string }[] {
  return err.issues.map((i) => ({
    path: i.path as (string | number)[],
    message: i.message,
    code: i.code,
  }));
}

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

  try {
    await syncDbFromBlob();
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

  try {
    const ctx = createCtx({ isOwner: false });
    const result = await def.handler(ctx, parsedArgs);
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
    // Persist any writes before answering.
    await flushDbToBlob();
    res.status(200).json({ data });
  } catch (err) {
    // A write may have happened before the error; persist it so a retry
    // or a reload sees the saved state instead of losing it.
    await flushDbToBlob().catch(() => undefined);
    const message = err instanceof Error ? err.message : "Something went wrong. Please try again.";
    console.error(`archsphere: action ${actionName} failed`, err);
    res.status(400).json({ error: { message: message.replace(/^Error: /, "").slice(0, 500), code: "action_error" } });
  }
};

export default handler;
