// Typed RPC client. Types come straight from `server/src/actions.ts` — no
// codegen. `createActionClient` returns a proxy that POSTs `{action, args}`
// to `./actions` and returns the typed response.
//
// `import type { Actions }` is type-only by design: the client bundle never
// pulls in any server runtime (bun:sqlite, file APIs, etc.). With
// `verbatimModuleSyntax: true`, dropping `type` is a compile error.
//
// Signed-up users authenticate with a session token issued at sign-in. It is
// held in localStorage and attached to every action call automatically; the
// server resolves it to that user's own workspace on each request. The
// founder needs no token — the runtime verifies ownership itself.

import type { Actions } from "../../server/src/actions";
import { createActionClient } from "@hatch/space-sdk/client";

const SESSION_KEY = "archsphere-session-token";
let memoryToken: string | null = null;

export function getSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY) ?? memoryToken;
  } catch {
    return memoryToken;
  }
}

export function setSessionToken(token: string | null) {
  memoryToken = token;
  try {
    if (token) localStorage.setItem(SESSION_KEY, token);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* private mode: the in-memory token carries this tab's session */
  }
}

const base = createActionClient<typeof Actions>();

export const api = new Proxy(base, {
  get(target, prop, receiver) {
    const fn = Reflect.get(target, prop, receiver);
    if (typeof fn !== "function") return fn;
    return (args: Record<string, unknown> = {}) => {
      const token = getSessionToken();
      return fn(token ? { ...args, sessionToken: token } : args);
    };
  },
}) as typeof base;

// Re-exported for convenience so client code can do
//
//     import { api, type ApiResponse } from "./api";
//     type Article = ApiResponse<typeof api, "listArticles">["articles"][number];
//
// They are also available directly from "@hatch/space-sdk/client".
export type { ApiRequest, ApiResponse } from "@hatch/space-sdk/client";
