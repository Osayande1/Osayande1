/**
 * Turso readiness helpers — pure and unit-testable.
 *
 * Honest boundary: the workspace copy's database comes from the Hatch
 * Space SDK context (ctx.db, backed by the space's local app.db file).
 * The SDK does NOT support a remote Turso backend for the workspace
 * copy, so nothing here rewires ctx.db and nothing here may claim the
 * workspace app runs on Turso. These helpers only report whether the
 * two Turso variables are set and what the live cutover still needs.
 *
 * The real Turso cutover is the Vercel deployment: there, the same
 * helpers are reused and `databaseBackend()` returns "turso" once
 * TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are both set as Vercel
 * environment variables.
 *
 * Secrets rule: the URL and token values are NEVER logged or returned.
 * Only booleans reach a caller, plus — for the URL — its host prefix
 * up to the first dot (e.g. libsql://archsphere-...), which identifies
 * the database without exposing anything usable.
 */

export type DatabaseBackend = "local" | "turso";

export interface TursoConfig {
  /** TURSO_DATABASE_URL is set (non-empty). */
  urlConfigured: boolean;
  /** TURSO_AUTH_TOKEN is set (non-empty). */
  tokenConfigured: boolean;
  /** Both variables are set — the only state that enables Turso. */
  configured: boolean;
  /**
   * Host prefix of TURSO_DATABASE_URL up to the first dot, e.g.
   * "libsql://archsphere-...". Null when the URL is not set.
   * Never the full URL.
   */
  urlHostPrefix: string | null;
}

/** Host prefix of a libsql URL up to the first dot — never the full URL. */
export function tursoUrlHostPrefix(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const withoutScheme = trimmed.includes("://")
    ? trimmed.slice(trimmed.indexOf("://") + 3)
    : trimmed;
  const host = withoutScheme.split("/")[0] ?? "";
  const prefix = host.split(".")[0] ?? "";
  if (!prefix) return null;
  const scheme = trimmed.includes("://") ? trimmed.slice(0, trimmed.indexOf("://")) : "libsql";
  return `${scheme}://${prefix}...`;
}

/**
 * Pure: the caller supplies the environment. Action code must stay
 * portable and cannot read the `process` global, so the host layer
 * (server/src/privileged.ts) passes its environment in and only the
 * booleans and host prefix below ever come back.
 */
export function tursoConfig(
  env: Record<string, string | undefined>,
): TursoConfig {
  const url = (env.TURSO_DATABASE_URL ?? "").trim();
  const token = (env.TURSO_AUTH_TOKEN ?? "").trim();
  const urlConfigured = url.length > 0;
  const tokenConfigured = token.length > 0;
  return {
    urlConfigured,
    tokenConfigured,
    configured: urlConfigured && tokenConfigured,
    urlHostPrefix: urlConfigured ? tursoUrlHostPrefix(url) : null,
  };
}

/**
 * Which database backend is active. "turso" only when BOTH variables
 * are set; anything else is the local file database ("local" in the
 * workspace copy, where the SDK supplies ctx.db from app.db).
 */
export function databaseBackend(
  config: Pick<TursoConfig, "configured">,
): DatabaseBackend {
  return config.configured ? "turso" : "local";
}

export interface CutoverStep {
  step: number;
  title: string;
  detail: string;
}

/**
 * The live cutover steps, in order. Plain words, no secrets, no
 * claim that any step is done until it is actually done and verified.
 */
export function tursoCutoverChecklist(): CutoverStep[] {
  return [
    {
      step: 1,
      title: "Add the two Vercel variables",
      detail:
        "In the Vercel project settings, add TURSO_DATABASE_URL and TURSO_AUTH_TOKEN from the Turso database. Both are needed — one alone changes nothing.",
    },
    {
      step: 2,
      title: "Deploy the live app",
      detail:
        "Redeploy on Vercel so the live app picks up the new variables and starts using Turso.",
    },
    {
      step: 3,
      title: "Run migrations on the empty Turso database",
      detail:
        "Apply every migration (0001 to 0050) to the new Turso database so all the tables exist before any data moves.",
    },
    {
      step: 4,
      title: "Copy the live data across",
      detail:
        "Move the live data from the current Blob-backed database into Turso, so no project, account or payment record is lost.",
    },
    {
      step: 5,
      title: "Check sign-ups survive a parallel burst",
      detail:
        "Sign up several test accounts at the same moment and confirm none of them disappears — the test that the old database failed.",
    },
    {
      step: 6,
      title: "Confirm on Fatai's phone",
      detail:
        "The founder signs in on the live app on his phone and checks the app works as before. Only then is the cutover done.",
    },
  ];
}
