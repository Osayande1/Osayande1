import { useQuery } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { ErrorLine, Panel, errMsg } from "./ui";

export type DatabaseStatus = ApiResponse<typeof api, "getDatabaseStatus">;

/**
 * Database card — Turso readiness surface.
 *
 * Shows which database this copy runs on, whether the Turso variables
 * are set, how many migrations the database has applied, and the
 * cutover checklist in plain words. The workspace copy always runs on
 * its local file database; Turso only takes effect in the live Vercel
 * deployment once both variables are set there. No secret value is
 * ever shown — only booleans and, for the URL, its host prefix.
 */
export function DatabaseStatusPanel() {
  const status = useQuery({
    queryKey: ["database-status"],
    queryFn: () => api.getDatabaseStatus({}),
  });
  const d = status.data;
  return (
    <Panel
      title="Database"
      sub="Where ARCHSPHERE stores its data, and what is still needed before the live app moves to Turso — the hosted database that fixes sign-ups disappearing when several people sign up at once."
    >
      {status.isPending && (
        <p className="text-sm text-[var(--dim)]" role="status">Reading database status…</p>
      )}
      {status.isError && (
        <ErrorLine error={errMsg(status.error, "Database status couldn't load.")} />
      )}
      {d && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-extrabold tracking-wide ${d.backend === "turso" ? "border-[color-mix(in_srgb,var(--success)_50%,transparent)] text-[var(--success)]" : "border-[color-mix(in_srgb,var(--accent)_50%,transparent)] text-[var(--accent-soft)]"}`}>
              {d.backend === "turso" ? "● TURSO" : "● LOCAL DATABASE"}
            </span>
            <span className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-extrabold tracking-wide ${d.tursoConfigured ? "border-[color-mix(in_srgb,var(--success)_50%,transparent)] text-[var(--success)]" : "border-[color-mix(in_srgb,var(--warning-text)_60%,transparent)] bg-[color-mix(in_srgb,var(--warning-text)_10%,transparent)] text-[var(--warning-text)]"}`}>
              {d.tursoConfigured ? "○ TURSO CONFIGURED" : "○ TURSO NOT CONFIGURED"}
            </span>
          </div>
          <dl className="mt-3 grid gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] sm:grid-cols-2">
            {([
              ["Database", d.backend === "turso" ? "Turso (hosted)" : "Local file database"],
              ["Turso configured", d.tursoConfigured
                ? "Yes — URL and token both set"
                : d.tursoUrlConfigured || d.tursoTokenConfigured
                  ? "Partly — one of the two is still missing"
                  : "No — neither is set"],
              ["Migrations applied", d.migrationCount > 0 ? String(d.migrationCount) : "Not recorded yet"],
              ["Turso database", d.tursoUrlHostPrefix ?? "—"],
            ] as [string, string][]).map(([k, v]) => (
              <div key={k} className="bg-[var(--surface-2)] px-3.5 py-3">
                <dt className="text-[11px] font-semibold text-[var(--dim)]">{k}</dt>
                <dd className="mt-0.5 font-bold leading-snug">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-sm font-bold">Before the live app moves to Turso</p>
          <ol className="mt-1.5 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--dim)]">
            {d.checklist.map((s) => (
              <li key={s.step}>
                <strong className="text-[var(--text)]">{s.title}.</strong> {s.detail}
              </li>
            ))}
          </ol>
          <p className="mt-3 rounded-md bg-[var(--surface-3)] px-3 py-2 text-[13px] leading-relaxed text-[var(--dim)]">
            {d.note}
          </p>
        </>
      )}
    </Panel>
  );
}
