import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { fmtDate } from "./data";
import { StatusChip6 } from "./Production";
import { DeleteBtn, Empty, ErrorLine, FIELDS, Field, Panel, Stats, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";

/**
 * Phase 6 founder-only production panels for Administration:
 * monitoring (failed/slow actions by category), measured performance,
 * the security checklist with evidence, the feature acceptance report,
 * and deployment records with the rollback note. All figures come from
 * recorded platform events and live checks — nothing is simulated.
 */

type Health = ApiResponse<typeof api, "getProductionHealth">;
type Acceptance = Health["acceptance"][number];
type Deployment = Health["deployments"][number];

function useProductionHealth() {
  return useQuery({
    queryKey: ["production-health-6"],
    queryFn: () => api.getProductionHealth({}),
  });
}

function HealthGate({ children }: { children: (h: Health) => React.ReactNode }) {
  const health = useProductionHealth();
  if (health.isPending)
    return <p className="text-sm text-[var(--dim)]" role="status">Reading production health…</p>;
  if (health.isError || !health.data)
    return (
      <div role="alert">
        <ErrorLine error={errMsg(health.error, "Production health couldn't load.")} />
        <button type="button" onClick={() => void health.refetch()} className={`${ghostBtn} mt-2`}>Retry</button>
      </div>
    );
  return <>{children(health.data)}</>;
}

const ms = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}s` : `${n}ms`);

/* ------------------------------------------------------------------ */
/* 5 + 7. Monitoring & performance                                     */
/* ------------------------------------------------------------------ */

export function MonitoringPanel() {
  return (
    <HealthGate>
      {(h) => (
        <div className="space-y-6">
          <Panel title="System status"
            sub="Founder-only. Measured just now against the live database; counts are platform-wide aggregates, never another user's content.">
            <div className="mt-4">
              <Stats items={[
                ["Database response", ms(h.databaseMs), "Measured on this load"],
                ["Accounts", String(h.accounts), `${h.projects} projects platform-wide`],
                ["Active sessions", String(h.activeSessions), `${h.expiredSessions} expired waiting for purge`],
                ["Monitoring events", String(h.eventsTotal), "Failures, slow actions, timings (90 days kept)"],
              ]} />
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
              Checked {new Date(h.checkedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.
              Expected refusals (permission, validation, not-found) are recorded as warnings;
              provider, inference, database and timeout failures are errors. Messages are scrubbed
              of emails, keys and tokens before storage, and no request arguments are recorded.
            </p>
          </Panel>

          <Panel title="Errors & warnings — last 7 days, by category"
            sub="Failed AI requests, authentication errors, database errors, file-processing failures, failed project operations, integration and payment failures, and slow endpoints.">
            {h.last7Days.length === 0 ? (
              <Empty title="No failures recorded in the last 7 days">
                Monitoring started with Phase 6, so an empty week can also mean a quiet week.
                Failures and slow actions appear here as they happen.
              </Empty>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[420px] text-left">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--dim)]">
                      <th className="py-2 pr-3">Category</th><th className="py-2 pr-3">Errors</th><th className="py-2">Warnings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {h.last7Days.map((r) => (
                      <tr key={r.category} className="border-b border-[var(--border)]">
                        <td className="py-2 pr-3 font-semibold capitalize">{r.category}</td>
                        <td className={`py-2 pr-3 ${r.errors ? "font-bold text-[var(--danger-soft)]" : ""}`}>{r.errors}</td>
                        <td className="py-2">{r.warnings}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {h.recentFailures.length > 0 && (
              <>
                <h4 className="mt-5 text-xs font-semibold text-[var(--accent-soft)]">Recent failures · newest first</h4>
                <ul className="mt-2 divide-y divide-[var(--border)] text-sm">
                  {h.recentFailures.slice(0, 30).map((e) => (
                    <li key={e.id} className="grid gap-1 py-2.5 sm:grid-cols-[150px_minmax(0,1fr)]">
                      <span className="font-mono text-[11px] text-[var(--dim)]">
                        {new Date(e.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p>
                          <span className={`font-mono text-[11px] font-bold tracking-wide ${e.severity === "error" ? "text-[var(--danger-soft)]" : "text-[var(--warning-text)]"}`}>
                            {e.category.toUpperCase()} · {e.severity.toUpperCase()}
                          </span>{" "}
                          <span className="font-bold">{e.action}</span>
                          {e.durationMs != null ? <span className="text-[var(--dim)]"> · {ms(e.durationMs)}</span> : null}
                        </p>
                        <p className="break-words text-[var(--dim)]">{e.message}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Panel>

          <Panel title="Performance — measured timings"
            sub="Real recorded timings only: client-measured page load and dashboard load, server-measured dashboard/AI/weather actions, every action that ran 2s or slower, and the database response above. Averages hide cold starts, so the slowest run is always shown.">
            {h.timings.length === 0 ? (
              <Empty title="No timings recorded yet">
                Open the dashboard, ask Intelligence a question, or load Site weather — those runs
                are measured and appear here. Nothing is estimated in the meantime.
              </Empty>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-[var(--dim)]">
                      <th className="py-2 pr-3">Measured</th><th className="py-2 pr-3">Samples</th>
                      <th className="py-2 pr-3">Median</th><th className="py-2 pr-3">Average</th>
                      <th className="py-2 pr-3">Slowest</th><th className="py-2">Last</th>
                    </tr>
                  </thead>
                  <tbody>
                    {h.timings.map((t) => (
                      <tr key={t.action} className="border-b border-[var(--border)]">
                        <td className="py-2 pr-3 font-semibold">{t.action}</td>
                        <td className="py-2 pr-3">{t.samples}</td>
                        <td className="py-2 pr-3">{ms(t.medianMs)}</td>
                        <td className="py-2 pr-3">{ms(t.averageMs)}</td>
                        <td className={`py-2 pr-3 ${t.slowestMs >= 10000 ? "font-bold text-[var(--danger-soft)]" : t.slowestMs >= 2000 ? "font-bold text-[var(--warning-text)]" : ""}`}>
                          {ms(t.slowestMs)}
                        </td>
                        <td className="py-2">{ms(t.lastMs)}{t.lastAt ? ` · ${fmtDate(t.lastAt.slice(0, 10))}` : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {h.slowActions.length > 0 && (
              <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
                Slow actions (≥2s): {h.slowActions.map((s) => `${s.action} slowest ${ms(s.slowestMs)} over ${s.runs} measured run${s.runs === 1 ? "" : "s"}`).join(" · ")}.
              </p>
            )}
            <div className="mt-4 rounded-md border border-[color-mix(in_srgb,var(--bronze)_45%,transparent)] bg-[var(--bronze)]/[0.07] px-4 py-3 text-sm leading-relaxed text-[var(--dim)]">
              <p className="text-xs font-semibold text-[var(--bronze-bright)]">
                KNOWN LIVE-DEPLOYMENT COST — STATED HONESTLY, NOT MEASURED HERE
              </p>
              <p className="mt-1">
                On the Vercel copy, the first call after idle has taken about 2 minutes (cold
                start), then roughly 10–20 seconds warm, with weather around 70 seconds — checked
                live in December 2026. That is the temporary Blob-backed database setup: every
                cold start reloads it, and busy use pays that cost repeatedly. A properly hosted
                database with connection pooling is the fix before heavy production traffic; until
                then, expect the first open of the day to be slow and say so to users rather than
                hiding it.
              </p>
            </div>
          </Panel>
        </div>
      )}
    </HealthGate>
  );
}

/* ------------------------------------------------------------------ */
/* 6. Security checklist                                               */
/* ------------------------------------------------------------------ */

export function SecurityPanel() {
  return (
    <HealthGate>
      {(h) => (
        <Panel title="Security checklist — status with evidence"
          sub="Each item states its actual status and the evidence behind it, including what is not done. A checklist that only says “secure” would be a claim, not a test.">
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {h.security.map((item) => (
              <li key={item.item} className="py-4">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="min-w-0 flex-1 font-bold tracking-tight">{item.item}</h4>
                  <StatusChip6 status={item.status} />
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                  <span className="font-semibold text-[var(--success)]">Evidence:</span> {item.evidence}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                  <span className="font-semibold text-[var(--warning-text)]">Limitation:</span> {item.limitation}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
            Before customer data at scale: MFA, a hosted database with backups and disaster
            recovery, an email service for recovery, upload malware scanning, edge rate limiting,
            and qualified legal review of data-ownership and liability terms by jurisdiction.
          </p>
        </Panel>
      )}
    </HealthGate>
  );
}

/* ------------------------------------------------------------------ */
/* 7. Acceptance report                                                */
/* ------------------------------------------------------------------ */

export function AcceptancePanel() {
  const qc = useQueryClient();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const run = useMutation({
    mutationFn: () => api.runAcceptanceChecks({}),
    onSuccess: (r) => {
      setMessage(`Acceptance checks ran against live records: ${r.features} features, ${r.working} working. Features without evidence stay “Implemented — not verified”.`);
      setError("");
      qc.invalidateQueries({ queryKey: ["production-health-6"] });
    },
    onError: (e) => setError(errMsg(e, "Acceptance checks couldn't run.")),
  });
  return (
    <div className="space-y-4">
      <Panel title="Feature acceptance report — Phases 1 to 8"
        sub="Every major feature with its current status, the problem identified, changes implemented, the test performed, its result, and remaining limitations. The automated run checks live records; a feature is Working only with evidence, and you can override any row after a manual test.">
        <button type="button" disabled={run.isPending} onClick={() => run.mutate()} className={`${primaryBtn} mt-3`}>
          {run.isPending ? "Running acceptance checks…" : "Run acceptance checks now"}
        </button>
        {message && <p role="status" className="mt-2 text-sm text-[var(--success)]">{message}</p>}
        <ErrorLine error={error} />
      </Panel>
      <HealthGate>
        {(h) => h.acceptance.length === 0 ? (
          <Panel title="No acceptance report yet">
            <Empty title="Run the checks to produce the report">
              The first run writes one row per major feature from Phases 1–8, plus the honestly-not-implemented roadmap row, tested against the
              records that actually exist.
            </Empty>
          </Panel>
        ) : (
          <>
            <Stats items={[
              ["Working", String(h.acceptance.filter((a) => a.status === "working").length)],
              ["Partially working", String(h.acceptance.filter((a) => a.status === "partially_working").length)],
              ["Implemented — not verified", String(h.acceptance.filter((a) => a.status === "implemented_not_verified").length)],
              ["Broken / not implemented", String(h.acceptance.filter((a) => ["broken", "not_implemented"].includes(a.status)).length)],
            ]} />
            <div className="space-y-3">
              {h.acceptance.map((a) => <AcceptanceRow key={a.id} a={a} />)}
            </div>
          </>
        )}
      </HealthGate>
    </div>
  );
}

function AcceptanceRow({ a }: { a: Acceptance }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [f, setF] = useState({
    status: a.status as "working" | "partially_working" | "broken" | "not_implemented" | "implemented_not_verified",
    problem: a.problem, changes: a.changes, testPerformed: a.testPerformed,
    testResult: a.testResult, limitations: a.limitations,
  });
  const save = useMutation({
    mutationFn: () => api.saveAcceptanceRecord({ id: a.id, ...f }),
    onSuccess: () => {
      setOpen(false); setError("");
      qc.invalidateQueries({ queryKey: ["production-health-6"] });
    },
    onError: (e) => setError(errMsg(e, "Couldn't save that row.")),
  });
  return (
    <section aria-label={a.feature} className="app-panel">
      <div className="app-panel-head flex flex-wrap items-start gap-2 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h4 className="text-[15px] font-bold leading-tight tracking-tight">{a.feature}</h4>
          <p className="mt-0.5 text-xs font-semibold text-[var(--dim)]">
            {a.phase.toUpperCase()}
            {a.testedAt ? ` · TESTED ${a.testedAt}${a.testedBy ? ` BY ${a.testedBy.toUpperCase()}` : ""}` : ""}
          </p>
        </div>
        <StatusChip6 status={a.status} />
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
          className="min-h-10 rounded-md border border-[var(--border)] px-3 text-xs font-bold">
          {open ? "Close" : "Edit after manual test"}
        </button>
      </div>
      <dl className="grid gap-x-6 gap-y-2.5 px-4 py-3 text-sm leading-relaxed sm:grid-cols-2">
        {([
          ["Problem identified", a.problem],
          ["Changes implemented", a.changes],
          ["Test performed", a.testPerformed],
          ["Test result", a.testResult],
          ["Remaining limitations", a.limitations],
        ] as [string, string][]).map(([k, v]) => (
          <div key={k} className={k === "Remaining limitations" ? "sm:col-span-2" : ""}>
            <dt className="text-xs font-semibold text-[var(--dim)]">{k}</dt>
            <dd className="mt-0.5 text-[var(--dim)]">{v || "—"}</dd>
          </div>
        ))}
      </dl>
      {open && (
        <form className="grid gap-3 border-t border-[var(--border)] px-4 py-4"
          onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <Field label="Status">
            <select aria-label={`Status for ${a.feature}`} value={f.status}
              onChange={(e) => setF({ ...f, status: e.target.value as typeof f.status })} className={inputCls}>
              <option value="working">Working</option>
              <option value="partially_working">Partially working</option>
              <option value="broken">Broken</option>
              <option value="not_implemented">Not implemented</option>
              <option value="implemented_not_verified">Implemented but not verified</option>
            </select>
          </Field>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Problem identified">
              <textarea {...FIELDS.saveAcceptanceRecord.problem} rows={3} value={f.problem}
                onChange={(e) => setF({ ...f, problem: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Changes implemented">
              <textarea {...FIELDS.saveAcceptanceRecord.changes} rows={3} value={f.changes}
                onChange={(e) => setF({ ...f, changes: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Test performed">
              <textarea {...FIELDS.saveAcceptanceRecord.testPerformed} rows={3} value={f.testPerformed}
                onChange={(e) => setF({ ...f, testPerformed: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Test result">
              <textarea {...FIELDS.saveAcceptanceRecord.testResult} rows={3} value={f.testResult}
                onChange={(e) => setF({ ...f, testResult: e.target.value })} className={inputCls} />
            </Field>
          </div>
          <Field label="Remaining limitations">
            <textarea {...FIELDS.saveAcceptanceRecord.limitations} rows={2} value={f.limitations}
              onChange={(e) => setF({ ...f, limitations: e.target.value })} className={inputCls} />
          </Field>
          <ErrorLine error={error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={save.isPending} className={primaryBtn}>
              {save.isPending ? "Saving…" : "Save acceptance row"}
            </button>
            <button type="button" className={ghostBtn} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* 8. Deployment & rollback                                            */
/* ------------------------------------------------------------------ */

export function DeploymentPanel() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Deployment | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [f, setF] = useState({
    environment: "production" as "development" | "staging" | "production",
    version: "", commitRef: "", url: "",
    status: "live" as "live" | "superseded" | "rolled_back" | "failed",
    notes: "", deployedAt: new Date().toISOString().slice(0, 10),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["production-health-6"] });
  const save = useMutation({
    mutationFn: () => api.saveDeploymentRecord({
      id: editing?.id ?? null, environment: f.environment, version: f.version.trim(),
      commitRef: f.commitRef.trim(), url: f.url.trim(), status: f.status,
      notes: f.notes.trim(), deployedAt: f.deployedAt,
    }),
    onSuccess: () => {
      setMessage("Deployment recorded. Marking one live supersedes the previous live record in that environment.");
      setError(""); setOpen(false); setEditing(null); refresh();
    },
    onError: (e) => setError(errMsg(e, "Couldn't record that deployment.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteDeploymentRecord({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't delete that record.")),
  });
  const startEdit = (d: Deployment | null) => {
    setEditing(d);
    setF(d ? {
      environment: d.environment as typeof f.environment, version: d.version,
      commitRef: d.commitRef, url: d.url, status: d.status as typeof f.status,
      notes: d.notes, deployedAt: d.deployedAt || new Date().toISOString().slice(0, 10),
    } : {
      environment: "production", version: "", commitRef: "", url: "", status: "live",
      notes: "", deployedAt: new Date().toISOString().slice(0, 10),
    });
    setOpen(true);
  };
  return (
    <HealthGate>
      {(h) => {
        const live = (env: string) => h.deployments.find((d) => d.environment === env && d.status === "live");
        return (
          <div className="space-y-6">
            <Panel title="Environments — development, staging, production"
              sub="Labelled separately so a test build is never mistaken for the live product. No domain is bought and no plan is upgraded from here.">
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {([
                  ["development", "Development", "This Muse workspace and its sandbox. Changes are built and audited here first; sandbox test data never reaches production."],
                  ["staging", "Staging", "No separate staging deployment is recorded. Record one below if a preview deployment is created — until then, staging does not exist and is not claimed."],
                  ["production", "Production", "The live copy users open (the Vercel deployment). Record its version and commit below so the live build and rollback target are always known."],
                ] as [string, string, string][]).map(([env, label, note]) => {
                  const current = live(env);
                  return (
                    <div key={env} className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-4 py-3">
                      <p className="text-xs font-semibold text-[var(--accent-soft)]">{label.toUpperCase()}</p>
                      <p className="mt-1 font-bold leading-snug">
                        {current ? `${current.version} · live` : "No live version recorded"}
                      </p>
                      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{note}</p>
                      {current?.url && (
                        <a href={current.url} target="_blank" rel="noreferrer"
                          className="mt-1 flex min-h-9 items-center break-all font-mono text-[11px] font-bold text-[var(--accent-soft)]">
                          {current.url} ↗
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                <div className="rounded-md bg-[var(--surface-3)] px-4 py-3 text-sm leading-relaxed text-[var(--dim)]">
                  <p className="font-bold">Environment-variable protection</p>
                  <p className="mt-1 text-[var(--dim)]">
                    No secret values are shown anywhere in ARCHSPHERE. The only keys stored are
                    publishable payment keys; provider secret keys are supplied transiently for one
                    verification and never persisted or logged. Hosting environment variables live
                    in the hosting dashboard (Vercel), not in this app or its database — rotate them
                    there if one is ever exposed.
                  </p>
                </div>
                <div className="rounded-md bg-[var(--surface-3)] px-4 py-3 text-sm leading-relaxed text-[var(--dim)]">
                  <p className="font-bold">Rollback — how to restore a previous version</p>
                  <ol className="mt-1 list-decimal space-y-1 pl-5 text-[var(--dim)]">
                    <li>Identify the last known-good version in the records below (superseded, with its commit).</li>
                    <li>On Vercel, open the project's Deployments, choose that deployment, and Promote to Production — or redeploy its GitHub commit.</li>
                    <li>Verify the live URL opens, sign-in works, and Billing still shows the correct provider status.</li>
                    <li>Record the rollback below (status “rolled back” for the bad version, “live” for the restored one) so the next person knows what is actually running.</li>
                  </ol>
                </div>
              </div>
            </Panel>

            <Panel title="Deployment records"
              sub="Record each deployment as it happens — environment, version, commit and URL copied from the deployment itself. The newest live record per environment is the version users are on."
              action={!open
                ? <button type="button" className={primaryBtn} onClick={() => startEdit(null)}>Record a deployment</button>
                : undefined}>
              {message && <p role="status" className="mt-2 text-sm text-[var(--success)]">{message}</p>}
              {open && (
                <form className="mt-4 grid gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] p-3.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!f.version.trim()) { setError("Name the version being recorded."); return; }
                    setError(""); save.mutate();
                  }}>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    <Field label="Environment">
                      <select aria-label="Deployment environment" value={f.environment}
                        onChange={(e) => setF({ ...f, environment: e.target.value as typeof f.environment })} className={inputCls}>
                        <option value="development">Development</option>
                        <option value="staging">Staging</option>
                        <option value="production">Production</option>
                      </select>
                    </Field>
                    <Field label="Version">
                      <input {...FIELDS.saveDeploymentRecord.version} value={f.version}
                        onChange={(e) => setF({ ...f, version: e.target.value })} className={inputCls}
                        placeholder="e.g. Phase 6 production build" />
                    </Field>
                    <Field label="Status">
                      <select aria-label="Deployment status" value={f.status}
                        onChange={(e) => setF({ ...f, status: e.target.value as typeof f.status })} className={inputCls}>
                        <option value="live">Live</option>
                        <option value="superseded">Superseded</option>
                        <option value="rolled_back">Rolled back</option>
                        <option value="failed">Failed</option>
                      </select>
                    </Field>
                    <Field label="Commit / build reference">
                      <input {...FIELDS.saveDeploymentRecord.commitRef} value={f.commitRef}
                        onChange={(e) => setF({ ...f, commitRef: e.target.value })} className={inputCls} />
                    </Field>
                    <Field label="Deployed date">
                      <input aria-label="Deployed date" type="date" value={f.deployedAt}
                        onChange={(e) => setF({ ...f, deployedAt: e.target.value })} className={inputCls}
                        {...FIELDS.saveDeploymentRecord.deployedAt} />
                    </Field>
                    <Field label="URL (copied from the deployment)">
                      <input {...FIELDS.saveDeploymentRecord.url} value={f.url}
                        onChange={(e) => setF({ ...f, url: e.target.value })} className={inputCls} placeholder="https://…" />
                    </Field>
                  </div>
                  <Field label="Notes — what changed, what was verified">
                    <textarea {...FIELDS.saveDeploymentRecord.notes} rows={2} value={f.notes}
                      onChange={(e) => setF({ ...f, notes: e.target.value })} className={inputCls} />
                  </Field>
                  <ErrorLine error={error} />
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={save.isPending} className={primaryBtn}>
                      {save.isPending ? "Recording…" : "Save deployment record"}
                    </button>
                    <button type="button" className={ghostBtn} onClick={() => { setOpen(false); setEditing(null); }}>Cancel</button>
                  </div>
                </form>
              )}
              {!open && <ErrorLine error={error} />}
              {h.deployments.length === 0 ? (
                <Empty title="No deployment recorded in-app yet">
                  The live Vercel copy exists, but its version is not recorded here — record it above
                  (version, commit and URL from the deployment) so rollback never starts from guesswork.
                </Empty>
              ) : (
                <ul className="mt-4 space-y-2">
                  {h.deployments.map((d) => (
                    <li key={d.id} className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 flex-1 font-bold leading-snug">
                          {d.environment} · {d.version}
                        </p>
                        <span className={`inline-flex shrink-0 items-center rounded-md px-2.5 py-1 font-mono text-[11px] font-bold tracking-wide ${
                          d.status === "live" ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"
                          : d.status === "failed" ? "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger-soft)]"
                          : d.status === "rolled_back" ? "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"
                          : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>
                          {d.status.replace("_", " ").toUpperCase()}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-[13px] leading-relaxed text-[var(--dim)]">
                        {d.deployedAt ? `Deployed ${fmtDate(d.deployedAt)} · ` : ""}
                        {d.commitRef ? `commit ${d.commitRef} · ` : ""}
                        recorded by {d.recordedBy || "founder"}
                        {d.notes ? ` — ${d.notes}` : ""}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        {d.url && (
                          <a href={d.url} target="_blank" rel="noreferrer"
                            className="flex min-h-9 items-center break-all font-mono text-[11px] font-bold text-[var(--accent-soft)]">
                            {d.url} ↗
                          </a>
                        )}
                        <button type="button" onClick={() => startEdit(d)}
                          className="min-h-9 px-2 font-mono text-[11px] font-bold text-[var(--accent-soft)]">Edit</button>
                        <DeleteBtn label={`Delete deployment record ${d.version}`} onClick={() => remove.mutate(d.id)} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
                Deployment monitoring here is the record above plus the monitoring panel — failed
                actions and slow runs after a deploy are visible there within minutes. Hosting-side
                build logs stay in Vercel; GitHub auto-deploy is not linked until a GitHub Login
                Connection is added in Vercel Settings, so production redeploys are manual until then.
              </p>
            </Panel>
          </div>
        );
      }}
    </HealthGate>
  );
}
