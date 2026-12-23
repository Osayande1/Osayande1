import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { DIVISIONS, divisionById, fmtDate } from "./data";
import {
  Empty, ErrorLine, FIELDS, Field, Panel, StatusChip, errMsg, ghostBtn, inputCls, primaryBtn,
} from "./ui";
import { AppIcon, divisionIcon } from "./AppIcons";

export type ProjectSystem = ApiResponse<typeof api, "getProjectSystem">;
type ImpactEvent = ProjectSystem["impacts"][number];
type ImpactItem = ImpactEvent["items"][number];

export function useProjectSystem(projectId: number | null) {
  return useQuery({
    queryKey: ["system", projectId],
    queryFn: () => api.getProjectSystem({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

export function useSystemInvalidate(projectId: number, invalidate?: () => void) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["system", projectId] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    invalidate?.();
  };
}

const divisionName = (id: string) =>
  DIVISIONS.some((d) => d.id === id) ? divisionById(id).name : id;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });

/** Compact one-system strip for Overview and the ecosystem home. */
export function SystemSummary({ projectId, goTab }: {
  projectId: number; goTab: (t: string) => void;
}) {
  const system = useProjectSystem(projectId);
  const data = system.data;
  const errors = data?.validation.filter((v) => v.severity === "error").length ?? 0;
  const warnings = data?.validation.filter((v) => v.severity === "warning").length ?? 0;
  const next = data?.nextSteps[0];
  return (
    <section className="app-panel" aria-label="One-system status">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 px-4 py-3">
        <span className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${errors ? "bg-red-400" : data?.pendingImpacts ? "bg-[#e8a13a]" : "bg-emerald-400"}`} aria-hidden />
          <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#7fd4ec]">ONE SYSTEM</span>
        </span>
        {system.isPending ? (
          <span className="text-sm text-slate-400">Reading the impact trail…</span>
        ) : system.isError || !data ? (
          <span className="text-sm text-slate-400">The system read didn't load — open Impact &amp; Graph to retry.</span>
        ) : (
          <>
            <button type="button" onClick={() => goTab("system")} className="min-h-9 text-sm font-semibold hover:text-white">
              {data.pendingImpacts
                ? <span className="text-[#e8a13a]">{data.pendingImpacts} downstream review{data.pendingImpacts === 1 ? "" : "s"} pending a named person</span>
                : <span className="text-emerald-300">Every division reads the current record</span>}
            </button>
            <button type="button" onClick={() => goTab("system")} className="min-h-9 text-sm text-slate-400 hover:text-white">
              {errors ? <span className="font-bold text-red-300">{errors} validation error{errors === 1 ? "" : "s"}</span> : "No validation errors"}
              {warnings ? ` · ${warnings} warning${warnings === 1 ? "" : "s"}` : ""}
            </button>
            {next && (
              <button type="button" onClick={() => goTab(next.tab)}
                className="min-h-9 min-w-0 text-left text-sm text-slate-400 hover:text-white">
                Next: <span className="font-semibold text-slate-200">{next.title}</span>
              </button>
            )}
          </>
        )}
        <button type="button" onClick={() => goTab("system")} className="app-tool ml-auto">
          Impact &amp; Graph →
        </button>
      </div>
    </section>
  );
}

/** The full Impact & Graph tab: trail, validation, graph, lifecycle, provenance. */
export function SystemTab({ projectId, invalidate, goTab }: {
  projectId: number; invalidate: () => void; goTab: (t: string) => void;
}) {
  const system = useProjectSystem(projectId);
  if (system.isPending)
    return (
      <div className="app-panel mt-3 px-5 py-8" role="status">
        <p className="font-mono text-[10px] tracking-[0.22em] text-[#7fd4ec]">IMPACT &amp; GRAPH</p>
        <p className="mt-2 text-lg font-bold tracking-tight">Tracing every change through the seven divisions…</p>
      </div>
    );
  if (system.isError || !system.data)
    return (
      <div className="app-panel mt-3 px-5 py-8">
        <p className="font-bold">The system read didn't load.</p>
        <p className="mt-1 text-sm text-slate-400">{errMsg(system.error, "Try again in a moment.")}</p>
        <button type="button" onClick={() => system.refetch()} className={`${primaryBtn} mt-4`}>Retry</button>
      </div>
    );
  const data = system.data;
  return (
    <section className="mt-3 space-y-3">
      <header className="app-ribbon px-4 py-4">
        <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">
          ONE SHARED PROJECT MODEL · NO DIVISION WORKS ON A COPY
        </p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight">Impact &amp; Graph</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-400">
          Every material change in any division lands here: what changed, what already updated
          because it reads the same record, what is flagged for a named person's review, and what
          has been approved — by whom, and when. Approved drawings, priced lines and certified
          work are never silently rewritten.
        </p>
        <div className="mt-3 flex flex-wrap gap-2 font-mono text-[10px] font-bold tracking-wide">
          <span className={`rounded-full px-3 py-1.5 ${data.pendingImpacts ? "bg-[#e8a13a]/15 text-[#e8a13a]" : "bg-emerald-500/12 text-emerald-300"}`}>
            {data.pendingImpacts} PENDING REVIEW{data.pendingImpacts === 1 ? "" : "S"}
          </span>
          <span className="rounded-full bg-white/[0.06] px-3 py-1.5 text-slate-300">
            {data.impacts.length} CHANGES ON THE TRAIL
          </span>
          <span className={`rounded-full px-3 py-1.5 ${data.validation.some((v) => v.severity === "error") ? "bg-red-500/12 text-red-300" : "bg-white/[0.06] text-slate-300"}`}>
            {data.validation.filter((v) => v.severity === "error").length} ERRORS · {data.validation.filter((v) => v.severity === "warning").length} WARNINGS
          </span>
        </div>
      </header>

      <NextSteps data={data} goTab={goTab} />
      <ImpactTrail data={data} projectId={projectId} invalidate={invalidate} goTab={goTab} />
      <Validation data={data} goTab={goTab} />
      <Graph data={data} projectId={projectId} invalidate={invalidate} goTab={goTab} />
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <LifecycleEvidence data={data} goTab={goTab} />
        <Provenance data={data} goTab={goTab} />
      </div>
    </section>
  );
}

function NextSteps({ data, goTab }: { data: ProjectSystem; goTab: (t: string) => void }) {
  if (!data.nextSteps.length) return null;
  return (
    <Panel title="Next real records" sub="Ordered by what unlocks the most of the system. Each step creates evidence other divisions then read.">
      <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {data.nextSteps.map((step, i) => (
          <li key={step.title}>
            <button type="button" onClick={() => goTab(step.tab)}
              className="flex min-h-[92px] w-full items-start gap-3 rounded-md border border-white/10 bg-white/[0.03] px-3.5 py-3 text-left hover:border-[#2fb6d9]/60">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#2fb6d9]/14 font-mono text-xs font-bold text-[#7fd4ec]">
                {i + 1}
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-bold leading-tight">
                  <AppIcon name={divisionIcon(step.division)} className="h-4 w-4 shrink-0 text-[#dcb87a]" />
                  {step.title}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-slate-400">{step.detail}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

const IMPACT_STATES = [
  ["all", "All states"],
  ["needs_review", "Needs review"],
  ["updated", "Updated automatically"],
  ["approved", "Approved"],
  ["not_applicable", "Not applicable"],
] as const;

function ImpactTrail({ data, projectId, invalidate, goTab }: {
  data: ProjectSystem; projectId: number; invalidate: () => void; goTab: (t: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [state, setState] = useState<string>("all");
  const [division, setDivision] = useState("all");
  const q = query.trim().toLowerCase();
  const events = data.impacts
    .map((event) => ({
      event,
      items: event.items.filter((item) =>
        (state === "all" || item.state === state) &&
        (division === "all" || item.division === division)),
    }))
    .filter(({ event, items }) =>
      items.length > 0 &&
      (!q || `${event.title} ${event.detail} ${event.actor} ${event.origin}`.toLowerCase().includes(q) ||
        items.some((i) => `${i.area} ${i.effect} ${i.suggestedOwner} ${i.decidedBy}`.toLowerCase().includes(q))));

  return (
    <Panel title="Impact trail"
      sub="What changed, what it touched, who approved it, when — and what is still pending. Derived views update themselves; priced, issued and approved records wait for a named person.">
      <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_180px]">
        <input aria-label="Search the impact trail" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Search changes, areas, people…" className={inputCls} />
        <select aria-label="Filter by state" value={state} onChange={(e) => setState(e.target.value)} className={inputCls}>
          {IMPACT_STATES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select aria-label="Filter by division" value={division} onChange={(e) => setDivision(e.target.value)} className={inputCls}>
          <option value="all">All divisions</option>
          {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>

      {data.impacts.length === 0 ? (
        <Empty title="No changes on the trail yet">
          Record the site, draw a room, or price a BOQ line — the moment anything material
          changes, this trail shows exactly which divisions updated and which need a named
          person's review. Nothing is invented to fill it.
        </Empty>
      ) : events.length === 0 ? (
        <Empty title="Nothing matches those filters">Clear the search or widen the filters to see the full trail.</Empty>
      ) : (
        <ol className="mt-4 space-y-3">
          {events.map(({ event, items }) => (
            <li key={event.id} className="rounded-md border border-white/10 bg-white/[0.025] px-4 py-3.5">
              <div className="flex flex-wrap items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#2fb6d9]/13 text-[#7fd4ec]">
                  <AppIcon name={divisionIcon(event.origin)} className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold leading-snug">{event.title}</p>
                  <p className="mt-0.5 font-mono text-[10px] tracking-wide text-slate-500">
                    {divisionName(event.origin).toUpperCase()} · BY {event.actor.toUpperCase()} · {when(event.createdAt).toUpperCase()}
                  </p>
                  {event.detail && <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{event.detail}</p>}
                </div>
                {items.some((i) => i.state === "needs_review") && (
                  <span className="rounded-full bg-[#e8a13a]/15 px-2.5 py-1 font-mono text-[10px] font-bold text-[#e8a13a]">
                    {items.filter((i) => i.state === "needs_review").length} PENDING
                  </span>
                )}
              </div>
              <ul className="mt-3 space-y-2 border-t border-white/8 pt-3">
                {items.map((item) => (
                  <ImpactItemRow key={item.id} item={item} projectId={projectId}
                    invalidate={invalidate} goTab={goTab} />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

function ImpactItemRow({ item, projectId, invalidate, goTab }: {
  item: ImpactItem; projectId: number; invalidate: () => void; goTab: (t: string) => void;
}) {
  const refresh = useSystemInvalidate(projectId, invalidate);
  const [decidedBy, setDecidedBy] = useState(item.suggestedOwner);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const resolve = useMutation({
    mutationFn: (state: "approved" | "not_applicable") =>
      api.resolveImpactItem({ id: item.id, state, decidedBy: decidedBy.trim(), decisionNote: note.trim() }),
    onSuccess: () => { setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't close that review.")),
  });
  const submit = (state: "approved" | "not_applicable") => {
    if (!decidedBy.trim()) { setError("Name the person who reviewed this — anonymous approvals don't close reviews."); return; }
    resolve.mutate(state);
  };
  return (
    <li className="rounded-md bg-[#0b1624]/70 px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip status={item.state} />
        <button type="button" onClick={() => goTab(item.division)}
          className="min-h-9 text-left text-sm font-bold hover:text-[#7fd4ec]">
          {item.area}
        </button>
        <span className="font-mono text-[10px] tracking-wide text-slate-500">
          {divisionName(item.division).toUpperCase()}
        </span>
        {item.state === "needs_review" && (
          <span className="ml-auto text-xs font-semibold text-[#e8a13a]">
            Needs {item.suggestedOwner || item.requiredRole || "a named reviewer"}
            {item.suggestedOwner && item.requiredRole ? ` (${item.requiredRole})` : ""}
          </span>
        )}
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{item.effect}</p>
      {(item.state === "approved" || item.state === "not_applicable") && item.decidedBy && (
        <p className="mt-1.5 text-xs text-slate-500">
          {item.state === "approved" ? "Approved" : "Marked not applicable"} by{" "}
          <span className="font-semibold text-slate-300">{item.decidedBy}</span>
          {item.decidedAt ? ` · ${when(item.decidedAt)}` : ""}
          {item.decisionNote ? ` · “${item.decisionNote}”` : ""}
        </p>
      )}
      {item.state === "needs_review" && (
        <form className="mt-2.5 grid gap-2 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)_auto_auto]"
          onSubmit={(e) => { e.preventDefault(); submit("approved"); }}>
          <Field label="Reviewed by (named person)">
            <input value={decidedBy} onChange={(e) => setDecidedBy(e.target.value)}
              placeholder={item.requiredRole || "Full name"} className={inputCls}
              aria-label={`Who reviewed ${item.area}`} {...FIELDS.resolveImpactItem.decidedBy} />
          </Field>
          <Field label="Note (optional)">
            <input value={note} onChange={(e) => setNote(e.target.value)}
              placeholder="What was checked or changed" className={inputCls}
              aria-label={`Review note for ${item.area}`} {...FIELDS.resolveImpactItem.decisionNote} />
          </Field>
          <button type="submit" disabled={resolve.isPending} className={`${primaryBtn} self-end`}>
            Approve — caught up
          </button>
          <button type="button" disabled={resolve.isPending}
            onClick={() => submit("not_applicable")} className={`${ghostBtn} self-end`}>
            Not applicable
          </button>
          <div className="sm:col-span-4"><ErrorLine error={error} /></div>
        </form>
      )}
    </li>
  );
}

function Validation({ data, goTab }: { data: ProjectSystem; goTab: (t: string) => void }) {
  const [severity, setSeverity] = useState("all");
  const [division, setDivision] = useState("all");
  const items = data.validation.filter((v) =>
    (severity === "all" || v.severity === severity) &&
    (division === "all" || v.division === division));
  const counts = {
    error: data.validation.filter((v) => v.severity === "error").length,
    warning: data.validation.filter((v) => v.severity === "warning").length,
    info: data.validation.filter((v) => v.severity === "info").length,
  };
  return (
    <Panel title="Record validation"
      sub="The whole project record checked at once: missing rates, unapproved changes, clashes, overdue work, stale prices and lifecycle stages marked done without evidence. Plain language, each item opens where it is fixed.">
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {([["all", `All (${data.validation.length})`], ["error", `Errors (${counts.error})`],
          ["warning", `Warnings (${counts.warning})`], ["info", `Notes (${counts.info})`]] as const).map(([value, label]) => (
          <button key={value} type="button" aria-pressed={severity === value}
            onClick={() => setSeverity(value)}
            className={`min-h-10 rounded-md px-3.5 text-sm font-bold ${severity === value
              ? "bg-[#2fb6d9] text-[#03202b]"
              : "border border-white/14 text-slate-300 hover:border-[#2fb6d9]"}`}>
            {label}
          </button>
        ))}
        <select aria-label="Filter validation by division" value={division}
          onChange={(e) => setDivision(e.target.value)} className={`${inputCls} w-auto`}>
          <option value="all">All divisions</option>
          {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
      {data.validation.length === 0 ? (
        <Empty title="The record validates clean">
          No missing rates, clashes, overdue items or unapproved changes detected. As soon as
          something drifts, it appears here with the fix.
        </Empty>
      ) : items.length === 0 ? (
        <Empty title="Nothing at that level">No {severity} items{division !== "all" ? ` in ${divisionName(division)}` : ""} right now.</Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {items.map((v) => (
            <li key={v.id}>
              <button type="button" onClick={() => goTab(v.tab)}
                className={`flex w-full items-start gap-3 rounded-md border px-3.5 py-3 text-left ${
                  v.severity === "error" ? "border-red-400/45 bg-red-500/[0.06] hover:border-red-400"
                  : v.severity === "warning" ? "border-[#e8a13a]/40 bg-[#e8a13a]/[0.05] hover:border-[#e8a13a]"
                  : "border-white/10 bg-white/[0.025] hover:border-[#2fb6d9]/60"}`}>
                <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                  v.severity === "error" ? "bg-red-500/15 text-red-300"
                  : v.severity === "warning" ? "bg-[#e8a13a]/15 text-[#e8a13a]"
                  : "bg-[#2fb6d9]/13 text-[#7fd4ec]"}`} aria-hidden>
                  <AppIcon name={divisionIcon(v.division)} className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-bold leading-snug">{v.title}</span>
                    <span className="font-mono text-[9px] font-bold tracking-[0.14em] text-slate-500">
                      {v.severity.toUpperCase()} · {divisionName(v.division).toUpperCase()}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-slate-400">{v.detail}</span>
                </span>
                <span className="shrink-0 self-center text-[#2fb6d9]" aria-hidden>→</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* ---------------- Building Intelligence Graph (live) ---------------- */

const GRAPH_COLUMNS: string[][] = [
  ["Project", "Site", "Team"],
  ["Space"],
  ["Wall", "Door", "Window", "Slab", "Column", "Beam", "Foundation", "Roof",
    "Circulation", "Service", "Element", "Elements"],
  ["Checks", "Issue", "Revision", "Document", "Documents"],
  ["Quantities", "Cost", "Programme"],
  ["Asset"],
];
const NODE_W = 176;
const NODE_H = 42;
const COL_GAP = 196;
const ROW_GAP = 54;
const LINKABLE = ["element", "room", "document", "boq", "revision", "asset", "check", "calc"];

function Graph({ data, projectId, invalidate, goTab }: {
  data: ProjectSystem; projectId: number; invalidate: () => void; goTab: (t: string) => void;
}) {
  const refresh = useSystemInvalidate(projectId, invalidate);
  const [selectedId, setSelectedId] = useState<string>("project");
  const [query, setQuery] = useState("");
  const [linkTarget, setLinkTarget] = useState("");
  const [linkRelation, setLinkRelation] = useState("related to");
  const [linkError, setLinkError] = useState("");
  const { nodes, edges } = data.graph;
  const q = query.trim().toLowerCase();
  const matches = q
    ? nodes.filter((n) => `${n.label} ${n.kind} ${n.detail}`.toLowerCase().includes(q))
    : [];

  const placed = useMemo(() => {
    const columns = GRAPH_COLUMNS.map((kinds) => nodes.filter((n) => kinds.includes(n.kind)));
    const other = nodes.filter((n) => !GRAPH_COLUMNS.flat().includes(n.kind));
    if (other.length) columns.push(other);
    const height = Math.max(1, ...columns.map((c) => c.length)) * ROW_GAP + 28;
    const pos = new Map<string, { x: number; y: number }>();
    columns.forEach((column, ci) => {
      const offset = (height - column.length * ROW_GAP) / 2;
      column.forEach((node, ri) => pos.set(node.id, { x: 14 + ci * COL_GAP, y: offset + ri * ROW_GAP + 6 }));
    });
    return { pos, width: 14 + columns.length * COL_GAP, height };
  }, [nodes]);

  const selected = nodes.find((n) => n.id === selectedId) ?? nodes[0];
  const connected = selected
    ? edges.filter((e) => e.from === selected.id || e.to === selected.id)
    : [];
  const labelOf = (id: string) => nodes.find((n) => n.id === id)?.label ?? id;
  const refLabel = (kind: string, id: number) =>
    nodes.find((n) => n.refKind === kind && n.refId === id)?.label ?? `${kind} #${id}`;
  const hasModel = nodes.some((n) => n.kind === "Space" || n.kind === "Site");
  const linkable = nodes.filter((n) =>
    n.refKind && n.refId != null && LINKABLE.includes(n.refKind) && n.id !== selected?.id);
  const selectedLinks = selected?.refKind && selected.refId != null
    ? data.links.filter((l) =>
      (l.fromKind === selected.refKind && l.fromId === selected.refId) ||
      (l.toKind === selected.refKind && l.toId === selected.refId))
    : [];

  const saveLink = useMutation({
    mutationFn: () => {
      const [toKind, toIdRaw] = linkTarget.split(":");
      return api.saveElementLink({
        projectId,
        fromKind: selected!.refKind as "element" | "room" | "document" | "boq" | "revision" | "asset" | "check" | "calc",
        fromId: selected!.refId!,
        toKind: toKind as "element" | "room" | "document" | "boq" | "revision" | "asset" | "check" | "calc",
        toId: Number(toIdRaw),
        relation: linkRelation.trim() || "related to",
        note: "",
      });
    },
    onSuccess: () => { setLinkTarget(""); setLinkError(""); refresh(); },
    onError: (e) => setLinkError(errMsg(e, "Couldn't save that relationship.")),
  });
  const removeLink = useMutation({
    mutationFn: (id: number) => api.deleteElementLink({ id }),
    onSuccess: () => { setLinkError(""); refresh(); },
    onError: (e) => setLinkError(errMsg(e, "Couldn't remove that relationship.")),
  });

  return (
    <Panel title="Building Intelligence Graph"
      sub="Every component carries its geometry, material, cost and fire/thermal/acoustic record, and its relationships: openings in walls, services in rooms, quantities priced in the BOQ, drawings, checks and Twin assets. Tap any node to inspect its properties — and state a relationship the model hasn't inferred yet.">
      <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <input aria-label="Search the graph" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a wall, door, room, drawing…" className={inputCls} />
        {q && (
          <div className="flex flex-wrap items-center gap-1.5">
            {matches.length === 0
              ? <span className="text-sm text-slate-400">No record matches “{query}”.</span>
              : matches.slice(0, 8).map((n) => (
                <button key={n.id} type="button" onClick={() => setSelectedId(n.id)}
                  className="min-h-9 rounded-full border border-[#2fb6d9]/50 px-3 text-xs font-semibold text-[#7fd4ec] hover:bg-[#2fb6d9]/12">
                  {n.label}
                </button>
              ))}
          </div>
        )}
      </div>
      <p className="mt-2 font-mono text-[10px] tracking-wide text-slate-500">
        {nodes.length} COMPONENTS &amp; RECORDS · {edges.length} RELATIONSHIPS · {data.links.length} STATED BY THE TEAM · {data.changeProposals.filter((x) => x.status === "pending").length} CHANGE PROPOSALS PENDING
      </p>

      {!hasModel ? (
        <Empty title="The graph is waiting for its first records">
          Record the site and draw the first rooms in Studio. The graph then grows from the real
          model — walls, doors, slabs and services attach with their properties, and quantities,
          cost, programme, drawings and assets follow as you record them.
          <span className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => goTab("site")} className={primaryBtn}>Record the site</button>
            <button type="button" onClick={() => goTab("studio")} className={ghostBtn}>Draw the plan</button>
          </span>
        </Empty>
      ) : (
        <>
          <div className="model-viewport mt-4 overflow-x-auto">
            <svg viewBox={`0 0 ${placed.width} ${placed.height}`} className="block h-auto w-full min-w-[720px]"
              role="img" aria-label={`Building Intelligence Graph: ${nodes.length} records, ${edges.length} relationships`}>
              {edges.map((edge, i) => {
                const a = placed.pos.get(edge.from);
                const b = placed.pos.get(edge.to);
                if (!a || !b) return null;
                const active = selected && (edge.from === selected.id || edge.to === selected.id);
                return (
                  <g key={i}>
                    <line x1={a.x + NODE_W} y1={a.y + NODE_H / 2} x2={b.x} y2={b.y + NODE_H / 2}
                      stroke={active ? "#dcb87a" : "rgba(47,182,217,0.35)"}
                      strokeWidth={active ? 1.8 : 1} />
                    <title>{`${labelOf(edge.from)} — ${edge.label} — ${labelOf(edge.to)}`}</title>
                  </g>
                );
              })}
              {nodes.map((node) => {
                const pos = placed.pos.get(node.id);
                if (!pos) return null;
                const active = selected?.id === node.id;
                const dimmed = q && !matches.some((m) => m.id === node.id);
                return (
                  <g key={node.id} transform={`translate(${pos.x},${pos.y})`}
                    opacity={dimmed ? 0.35 : 1} className="cursor-pointer"
                    onClick={() => setSelectedId(node.id)} role="button"
                    aria-label={`${node.kind}: ${node.label}`}>
                    <rect width={NODE_W} height={NODE_H} rx={7}
                      fill={active ? "rgba(193,154,91,0.22)" : "rgba(13,26,42,0.92)"}
                      stroke={active ? "#dcb87a" : node.kind === "Issue" ? "rgba(248,113,113,0.7)" : "rgba(47,182,217,0.55)"}
                      strokeWidth={active ? 1.8 : 1.1} />
                    <text x={10} y={16} fill="#7fd4ec" fontSize={8.5} fontFamily="IBM Plex Mono, monospace" letterSpacing={1.2}>
                      {node.kind.toUpperCase()}
                    </text>
                    <text x={10} y={32} fill="#e9f0f7" fontSize={12} fontWeight={700}>
                      {node.label.length > 24 ? `${node.label.slice(0, 23)}…` : node.label}
                    </text>
                    <title>{`${node.label} — ${node.detail}`}</title>
                  </g>
                );
              })}
            </svg>
          </div>
          {selected && (
            <div className="mt-3 rounded-md border border-[#c19a5b]/45 bg-[#c19a5b]/[0.07] px-4 py-3.5">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[9px] font-bold tracking-[0.18em] text-[#dcb87a]">
                    {selected.kind.toUpperCase()} · {divisionName(selected.division).toUpperCase()}
                  </p>
                  <p className="mt-0.5 text-lg font-bold leading-tight">{selected.label}</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-300">{selected.detail}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(selected.refKind === "element" || selected.refKind === "room") && (
                    <button type="button" onClick={() => goTab("connected")} className={ghostBtn}>
                      Simulate a change →
                    </button>
                  )}
                  <button type="button" onClick={() => goTab(selected.tab)} className={primaryBtn}>
                    Open in {divisionName(selected.division)} →
                  </button>
                </div>
              </div>

              {selected.properties.length > 0 && (
                <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-white/10 bg-white/10 sm:grid-cols-3 lg:grid-cols-4">
                  {selected.properties.map((prop) => (
                    <div key={prop.label} className="bg-[#0c1726] px-3 py-2">
                      <dt className="font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] text-slate-500">{prop.label}</dt>
                      <dd className="mt-0.5 break-words text-[13px] font-semibold text-slate-100">{prop.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {connected.length > 0 && (
                <>
                  <p className="mt-3 font-mono text-[9px] font-bold tracking-[0.16em] text-slate-500">
                    RELATIONSHIPS · {connected.length}
                  </p>
                  <ul className="mt-1.5 flex flex-wrap gap-1.5">
                    {connected.slice(0, 20).map((edge, i) => {
                      const otherId = edge.from === selected.id ? edge.to : edge.from;
                      return (
                        <li key={i}>
                          <button type="button" onClick={() => setSelectedId(otherId)}
                            className="min-h-9 rounded-full border border-white/16 px-3 text-xs font-semibold text-slate-200 hover:border-[#dcb87a]">
                            {edge.from === selected.id ? `${edge.label} → ${labelOf(otherId)}` : `${labelOf(otherId)} → ${edge.label}`}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}

              {selected.refKind && selected.refId != null && LINKABLE.includes(selected.refKind) && (
                <div className="mt-4 border-t border-white/10 pt-3">
                  <p className="font-mono text-[9px] font-bold tracking-[0.16em] text-slate-500">
                    STATED RELATIONSHIPS
                  </p>
                  {selectedLinks.length > 0 ? (
                    <ul className="mt-2 space-y-1.5">
                      {selectedLinks.map((l) => (
                        <li key={l.id} className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
                          <span>
                            {l.fromKind === selected.refKind && l.fromId === selected.refId
                              ? <>{selected.label} <strong className="text-[#7fd4ec]">{l.relation}</strong> {refLabel(l.toKind, l.toId)}</>
                              : <>{refLabel(l.fromKind, l.fromId)} <strong className="text-[#7fd4ec]">{l.relation}</strong> {selected.label}</>}
                            {l.note ? <span className="text-slate-500"> · {l.note}</span> : null}
                            <span className="text-slate-500"> · by {l.createdBy}</span>
                          </span>
                          <button type="button" disabled={removeLink.isPending}
                            onClick={() => removeLink.mutate(l.id)}
                            aria-label={`Remove relationship ${l.relation} ${refLabel(l.toKind, l.toId)}`}
                            className="min-h-8 rounded border border-red-400/35 px-2 text-xs font-bold text-red-300">
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
                      None stated yet. Link this {selected.kind.toLowerCase()} to its drawing,
                      quantity, check, calculation or asset and the graph — and every impact
                      report — will carry that relationship.
                    </p>
                  )}
                  <form className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_auto]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!linkTarget) { setLinkError("Pick what this is related to first."); return; }
                      saveLink.mutate();
                    }}>
                    <select aria-label="Related record" value={linkTarget} className={inputCls}
                      onChange={(e) => setLinkTarget(e.target.value)}>
                      <option value="">Related to…</option>
                      {linkable.map((n) => (
                        <option key={n.id} value={`${n.refKind}:${n.refId}`}>
                          {n.kind} · {n.label}
                        </option>
                      ))}
                    </select>
                    <input {...FIELDS.saveElementLink.relation} aria-label="Relationship" value={linkRelation}
                      onChange={(e) => setLinkRelation(e.target.value)}
                      placeholder="shown on / priced in / supports…" className={inputCls} />
                    <button type="submit" disabled={saveLink.isPending} className={primaryBtn}>
                      {saveLink.isPending ? "Linking…" : "State relationship"}
                    </button>
                  </form>
                  <ErrorLine error={linkError} />
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
function LifecycleEvidence({ data, goTab }: { data: ProjectSystem; goTab: (t: string) => void }) {
  return (
    <Panel title="14-stage lifecycle, with evidence"
      sub="A living track, not a marketing list: each stage shows the record that proves it and what blocks it. A stage marked done without evidence says so.">
      <ol className="mt-4 space-y-1.5">
        {data.lifecycle.map((stage) => (
          <li key={stage.stage}>
            <button type="button" onClick={() => goTab(stage.tab)}
              className={`flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3.5 py-2.5 text-left ${
                stage.status === "in_progress" ? "border-[#e8a13a]/60 bg-[#e8a13a]/[0.07]"
                : "border-white/10 bg-white/[0.025] hover:border-[#2fb6d9]/55"}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                stage.status === "done" ? "bg-emerald-400 text-[#052e22]"
                : stage.status === "in_progress" ? "bg-[#e8a13a] text-[#2a1a02]"
                : "border border-white/15 text-slate-500"}`}>
                {stage.status === "done" ? "✓" : String(stage.stage + 1).padStart(2, "0")}
              </span>
              <span className="min-w-[150px] flex-1">
                <span className="block text-sm font-bold leading-tight">
                  {stage.name}
                  <span className="ml-2 font-mono text-[9px] font-bold tracking-[0.14em] text-slate-500">
                    {stage.status === "done" ? "DONE" : stage.status === "in_progress" ? "ACTIVE" : "TO DO"}
                  </span>
                </span>
                <span className="block text-xs leading-snug text-slate-400">{stage.evidence}</span>
              </span>
              {stage.blocker && (
                <span className={`font-mono text-[10px] font-bold ${stage.status === "done" ? "text-red-300" : "text-[#e8a13a]"}`}>
                  {stage.status === "done" ? "⚠ " : ""}{stage.blocker.toUpperCase()}
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function Provenance({ data, goTab }: { data: ProjectSystem; goTab: (t: string) => void }) {
  const p = data.provenance;
  const rows: [string, string, boolean][] = [
    ["BOQ lines", `${p.boqLines} (${p.pricedLines} priced, ${p.unpricedLines} unpriced)`, p.unpricedLines > 0],
    ["Rates naming a source", p.pricedLines ? `${p.withSource} of ${p.pricedLines}` : "No priced lines yet", p.pricedLines > 0 && p.withSource < p.pricedLines],
    ["Rates carrying a date", p.pricedLines ? `${p.withDate} of ${p.pricedLines}` : "—", p.pricedLines > 0 && p.withDate < p.pricedLines],
    ["Oldest rate date", p.oldestRateDate ? fmtDate(p.oldestRateDate) : "No dated rates", p.staleRates > 0],
    ["Rates over 6 months old", String(p.staleRates), p.staleRates > 0],
    ["Confidence recorded", `High ${p.confidence.high} · Medium ${p.confidence.medium} · Low ${p.confidence.low} · Unknown ${p.confidence.unknown}`, p.confidence.unknown > 0 && p.boqLines > 0],
    ["Procurement", `${p.procurementItems} items · ${p.procurementWithoutSupplier} without supplier · ${p.procurementWithoutCost} without cost`, p.procurementWithoutCost > 0],
    ["Site facts", p.siteSource ? `${p.siteSource}${p.siteSourceDate ? ` · ${fmtDate(p.siteSourceDate)}` : ""} · confidence ${p.siteConfidence}` : "No source recorded", !p.siteSource],
  ];
  return (
    <Panel title="Where the numbers come from"
      sub={`Every figure in ${p.currency}, traced to its source, date and confidence. ARCHSPHERE holds no market price database — a number without provenance is flagged, never filled in.`}>
      <dl className="mt-4 divide-y divide-white/8">
        {rows.map(([label, value, warn]) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
            <dt className="shrink-0 text-sm text-slate-400">{label}</dt>
            <dd className={`min-w-0 text-right font-mono text-[12px] font-semibold ${warn ? "text-[#e8a13a]" : "text-slate-100"}`}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => goTab("build")} className={ghostBtn}>Open the BOQ</button>
        <button type="button" onClick={() => goTab("connect")} className={ghostBtn}>Quotations in Connect</button>
        <button type="button" onClick={() => goTab("site")} className={ghostBtn}>Site source</button>
      </div>
    </Panel>
  );
}
