// Vercel port shim for `@hatch/space-sdk`.
//
// The Hatch runtime normally provides this module: action definitions,
// the per-invocation context (database, viewer, blobs, inference), and
// the zod re-export. On Vercel there is no Hatch runtime, so this file
// provides the same surface on top of:
//   - Drizzle + a libsql SQLite file (see vercel-db.ts; the file itself is
//     synced to/from a Vercel Blob store so data survives between
//     stateless function invocations),
//   - Vercel Blob for document files (see vercel-blobs.ts),
//   - an inference client that uses an LLM when an API key is configured
//     and otherwise answers deterministically (see vercel-inference.ts).
//
// `server/src/actions.ts` is otherwise UNCHANGED from the Hatch Space,
// apart from its import line and the founder-email owner rule noted there.

import { z } from "zod";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import { getDb } from "./vercel-db.js";
import { vercelBlobs, type BlobClient } from "./vercel-blobs.js";
import { vercelInference, type InferenceClient } from "./vercel-inference.js";
import { hostHandlers, type PrivilegedContract } from "./vercel-privileged.js";

export { z };
export type { PrivilegedContract };
export type { LibSQLDatabase };

export const INFERENCE_SCHEMA_ERROR_BRAND =
  "@hatch/space-sdk/InferenceSchemaError/v1" as const;

export class InferenceSchemaError extends Error {
  readonly __brand = INFERENCE_SCHEMA_ERROR_BRAND;
  readonly issues: readonly z.core.$ZodIssue[];
  constructor(issues: readonly z.core.$ZodIssue[]) {
    super("Inference output did not match the required schema.");
    this.name = "InferenceSchemaError";
    this.issues = issues;
  }
  static is(value: unknown): value is InferenceSchemaError {
    return (
      value instanceof InferenceSchemaError ||
      (typeof value === "object" &&
        value !== null &&
        (value as { __brand?: unknown }).__brand === INFERENCE_SCHEMA_ERROR_BRAND)
    );
  }
}

export type SpaceDb<TSchema extends Record<string, unknown> = Record<string, never>> = Pick<
  LibSQLDatabase<TSchema>,
  "select" | "insert" | "update" | "delete" | "run" | "all" | "get" | "batch"
>;
export type SpaceDbAccessor = <TSchema extends Record<string, unknown> = Record<string, never>>() => SpaceDb<TSchema>;

export interface Viewer {
  isOwner?: boolean;
  [key: string]: unknown;
}

export interface Ctx {
  readonly slug: string;
  executePrivileged: <C extends PrivilegedContract>(
    contract: C,
    args: z.infer<C["request"]>,
  ) => Promise<z.infer<C["response"]>>;
  readonly invocationId: string;
  readonly spaceDir: string;
  readonly db: SpaceDbAccessor;
  readonly viewer?: Viewer;
  readonly blobs: BlobClient;
  readonly agent: {
    spawnTask: (message: string, options?: Record<string, unknown>) => Promise<{ ok: false; error: string }>;
    send: (message: string, options?: Record<string, unknown>) => Promise<{ ok: false; error: string }>;
    status: (taskId: string) => Promise<{ taskId: string; status: "not_found" }>;
  };
  readonly inference: InferenceClient;
  readonly tool: Record<string, never>;
  emit: (data: unknown) => void;
  invalidateQueries: (invalidation?: unknown) => void;
}

export interface ActionDefinition<Req extends z.ZodType = z.ZodType, Res extends z.ZodType = z.ZodType> {
  __brand: string;
  request: Req;
  response: Res;
  description?: string;
  privileged?: readonly PrivilegedContract[];
  handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>>;
}

export type ActionsModule = Record<string, ActionDefinition>;

export function defineAction<Req extends z.ZodType, Res extends z.ZodType>(spec: {
  request: Req;
  response: Res;
  description?: string;
  privileged?: readonly PrivilegedContract[];
  handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>>;
}): ActionDefinition<Req, Res> {
  return {
    __brand: "@hatch/space-sdk/ActionDefinition/v1",
    request: spec.request,
    response: spec.response,
    description: spec.description,
    privileged: spec.privileged,
    handler: spec.handler,
  };
}

/** Build a per-request context. `viewer` is the Vercel-side caller info. */
export function createCtx(viewer?: Viewer): Ctx {
  function dbAccessor<TSchema extends Record<string, unknown>>(): SpaceDb<TSchema> {
    return getDb() as unknown as SpaceDb<TSchema>;
  }
  return {
    slug: "archsphere",
    invocationId: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    spaceDir: process.cwd(),
    db: dbAccessor,
    viewer,
    blobs: vercelBlobs,
    agent: {
      spawnTask: async () => ({
        ok: false as const,
        error: "Background agent tasks are not available on the Vercel deployment.",
      }),
      send: async () => ({
        ok: false as const,
        error: "Background agent tasks are not available on the Vercel deployment.",
      }),
      status: async (taskId: string) => ({ taskId, status: "not_found" as const }),
    },
    inference: vercelInference,
    executePrivileged: (async (contract: PrivilegedContract, args: unknown) => {
      const fn = hostHandlers[contract.id];
      if (!fn) throw new Error(`No privileged handler for ${contract.id} on this deployment.`);
      const parsed = contract.request.parse(args);
      const out = await fn(parsed);
      return contract.response.parse(out);
    }) as Ctx["executePrivileged"],
    tool: {},
    emit: () => undefined,
    invalidateQueries: () => undefined,
  };
}
