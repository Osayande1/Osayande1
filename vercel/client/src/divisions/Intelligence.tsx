import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api";
import { divisionById } from "../data";
import { coordinationFlags, type Detail } from "../analysis";
import { AgentDirectory } from "../Agents";
import { ErrorLine, FIELDS, HealthChip, Panel, errMsg, type Rag } from "../ui";
import { SkeletonRows } from "../DivisionChrome";

const BRIEFS = [
  { id: "project", name: "Project brief", what: "Where things stand and what matters at this stage" },
  { id: "feasibility", name: "Feasibility", what: "Stress-tests land, build cost and expected value" },
  { id: "cost", name: "Cost review", what: "BOQ against budget, sections and commitments" },
  { id: "risk", name: "Risk & coordination", what: "Failed checks, clashes, late work and gaps" },
] as const;
type BriefType = (typeof BRIEFS)[number]["id"];

export function IntelligenceDivision({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const [briefType, setBriefType] = useState<BriefType>("project");
  const [focus, setFocus] = useState("");
  const [error, setError] = useState("");
  const [suggested, setSuggested] = useState<{ title: string; division: string }[]>([]);
  const [added, setAdded] = useState<Set<string>>(new Set());

  const brief = useMutation({
    mutationFn: () => api.generateBrief({ projectId: p.id, briefType, focus: focus.trim() }),
    onSuccess: (r) => { setFocus(""); setError(""); setSuggested(r.nextTasks); setAdded(new Set()); },
    onError: (e) => setError(errMsg(e, "The brief couldn't be generated. Try again.")),
    onSettled: invalidate,
  });
  const addTask = useMutation({
    mutationFn: (t: { title: string; division: string }) =>
      api.addTask({ projectId: p.id, division: t.division, title: t.title, priority: "normal", dueDate: null, assignee: "" }),
    onSuccess: (_r, t) => setAdded((s) => new Set(s).add(t.title)),
    onSettled: invalidate,
  });

  const known = [
    ["Site analysis", !!data.site, "site"],
    ["Floor-plan model", data.rooms.length > 0, "studio"],
    ["Engineering checks", data.checks.length > 0, "engineering"],
    ["Bill of quantities", data.boq.length > 0, "build"],
    ["Programme", data.schedule.length > 0, "build"],
    ["Team", data.team.length > 0, "connect"],
    ["Documents", data.documents.length > 0, "documents"],
    ["Budget & dates", p.budget != null && !!p.targetDate, "overview"],
  ] as const;
  const flags = coordinationFlags(data);

  return (
    <div className="space-y-3">
      <button type="button"
        onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }))}
        className="flex min-h-12 w-full items-center gap-3 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-left transition-colors hover:border-[var(--accent)]"
        aria-label="Open command palette — search projects, BOQ lines, documents and actions">
        <span className="min-w-0 flex-1 break-words text-sm text-[var(--dim)]">
          Search projects, BOQ lines, documents, actions — or jump anywhere
        </span>
        <kbd className="shrink-0 rounded border border-[var(--border-strong)] bg-[var(--surface-3)] px-2 py-1 font-mono text-[11px] font-bold">Ctrl/⌘ K</kbd>
      </button>
      <AgentDirectory data={data} invalidate={invalidate} goTab={goTab} />
      <div id="intelligence-briefs" className="app-panel scroll-mt-3 p-5 text-[var(--text)] sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-lg font-bold">Written briefs</h3>
          {data.health && <HealthChip rag={data.health.rag as Rag} score={data.health.score} />}
        </div>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
          It reads the whole workspace — site, model and its clashes, checks, BOQ by section,
          programme, procurement, team and dates — then writes from those facts alone. Missing
          information gets named, not invented.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2" role="group" aria-label="Brief type">
          {BRIEFS.map((b) => (
            <button key={b.id} type="button" aria-pressed={briefType === b.id} onClick={() => setBriefType(b.id)}
              className={`rounded-lg border px-4 py-3 text-left ${briefType === b.id ? "border-[var(--amber)] bg-[color-mix(in_srgb,var(--amber)_15%,transparent)]" : "border-[var(--border)] hover:bg-[var(--surface-3)]"}`}>
              <span className={`block text-sm font-bold ${briefType === b.id ? "text-[var(--amber)]" : "text-[var(--text)]"}`}>{b.name}</span>
              <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--dim)]">{b.what}</span>
            </button>
          ))}
        </div>
        <form className="mt-4 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => { e.preventDefault(); if (!brief.isPending) brief.mutate(); }}>
          <input aria-label="Optional focus for the brief" value={focus} onChange={(e) => setFocus(e.target.value)}
            {...FIELDS.generateBrief.focus}
            placeholder="Optional focus — e.g. getting approvals in Lagos, cutting 10% of cost"
            className="min-h-12 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-3 text-base text-[var(--text)] placeholder:text-[var(--dim)] outline-none focus:border-[var(--accent)]" />
          <button type="submit" disabled={brief.isPending}
            className="min-h-12 shrink-0 rounded-lg bg-[var(--accent)] px-6 font-semibold text-[var(--on-accent)] disabled:opacity-60">
            {brief.isPending ? "Intelligence is writing…" : `Write the ${BRIEFS.find((b) => b.id === briefType)?.name.toLowerCase()}`}
          </button>
        </form>
        {brief.isPending && <div className="mt-4"><SkeletonRows rows={5} label="Writing the brief from the project record" /></div>}
        {error && <p role="alert" className="mt-3 text-sm text-[var(--danger-soft)]">{error}</p>}
      </div>

      {suggested.length > 0 && (
        <Panel title="Suggested next tasks" sub="From the brief just written. Add the ones you agree with — each lands in its own division.">
          <ul className="mt-4 space-y-2">
            {suggested.map((t) => (
              <li key={t.title} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
                <span className="font-mono text-[11px] font-bold text-[var(--accent)]">
                  {divisionById(t.division).code} {divisionById(t.division).name.toUpperCase()}
                </span>
                <span className="min-w-0 flex-1 font-medium">{t.title}</span>
                <button type="button" disabled={addTask.isPending || added.has(t.title)} onClick={() => addTask.mutate(t)}
                  className="min-h-10 rounded-lg border border-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent)] disabled:opacity-50">
                  {added.has(t.title) ? "✓ Added" : "Add task"}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" disabled={addTask.isPending}
            onClick={async () => { for (const t of suggested) if (!added.has(t.title)) await addTask.mutateAsync(t); }}
            className="mt-3 min-h-10 font-mono text-xs font-bold text-[var(--accent)]">
            ADD ALL {suggested.length}
          </button>
        </Panel>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel title="What Intelligence knows" sub="Briefs get sharper as the workspace fills in. Tap anything missing to go and record it.">
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {known.map(([label, has, tab]) => (
              <li key={label}>
                <button type="button" onClick={() => goTab(tab)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${has ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]" : "border border-[var(--border)] text-[var(--dim)]"}`} aria-hidden>
                    {has ? "✓" : "—"}
                  </span>
                  <span className={`flex-1 font-medium ${has ? "" : "text-[var(--dim)]"}`}>{label}</span>
                  {!has && <span className="font-mono text-[11px] font-bold text-[var(--accent)]">Add →</span>}
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 font-mono text-xs text-[var(--dim)]">
            {known.filter(([, has]) => has).length} / {known.length} SOURCES RECORDED
          </p>
        </Panel>

        <Panel title="Standing warnings" sub="Computed from the workspace right now, without asking the AI.">
          {data.health && (
            <div className="mt-3">
              <HealthChip rag={data.health.rag as Rag} score={data.health.score} />
              <ul className="mt-2.5 space-y-1 text-sm text-[var(--dim)]">
                {data.health.reasons.map((r) => <li key={r}>• {r}</li>)}
              </ul>
            </div>
          )}
          {flags.length > 0 ? (
            <>
              <p className="mt-4 text-xs font-semibold text-[var(--dim)]">
                {flags.length} coordination flag{flags.length === 1 ? "" : "s"}
              </p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {flags.slice(0, 5).map((f) => (
                  <li key={f.key} className={f.severity === "high" ? "font-semibold text-[var(--danger)]" : "text-[var(--dim)]"}>
                    {f.title}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => goTab("engineering")} className="mt-3 min-h-9 font-mono text-xs font-bold text-[var(--accent)]">Open the coordination run →</button>
            </>
          ) : (
            <p className="mt-4 text-sm text-[var(--dim)]">No coordination flags in the current model.</p>
          )}
          <ErrorLine error="" />
        </Panel>
      </div>
    </div>
  );
}
