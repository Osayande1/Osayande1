import { Fragment, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { DIVISIONS, compactMoney, fmtDate } from "./data";
import type { Detail } from "./analysis";
import { DarkEmpty, DarkField, DarkPanel, bronzeBtn, darkBtn, darkInput, useTools } from "./tools";
import { ErrorLine, FIELDS, ProgressBar, errMsg } from "./ui";
import { ProjectCover } from "./covers";
import { AppIcon } from "./AppIcons";

/**
 * The Connected view — where the ecosystem proves it is one system:
 * Project Performance Centre, Design Change Impact Engine (simulate a wall
 * change before anything moves), Project Intelligence Timeline, Decision
 * Register, Risk Intelligence, Global Standards Library, submittals, the
 * jurisdiction profile and the 18-step lifecycle journey. Everything reads
 * and writes the same project record the seven divisions use.
 */

type Connected = ApiResponse<typeof api, "getConnected">;
type Decision = Connected["decisions"][number];
type Risk = Connected["risks"][number];
type Standard = Connected["standards"][number];
type Submittal = Connected["submittals"][number];
type Report = ApiResponse<typeof api, "simulateWallChange">;

export function useConnected(projectId: number) {
  return useQuery({
    queryKey: ["connected", projectId],
    queryFn: () => api.getConnected({ projectId }),
  });
}

export function ConnectedTab({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const qc = useQueryClient();
  const connected = useConnected(p.id);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["connected", p.id] });
    invalidate();
  };
  if (connected.isPending)
    return <p className="app-panel mt-3 px-5 py-8 text-slate-400" role="status">Reading the connected record…</p>;
  if (connected.isError || !connected.data)
    return <p className="app-panel mt-3 px-5 py-8 text-red-300" role="alert">The connected view couldn't load. Reload to try again.</p>;
  const c = connected.data;

  return (
    <section className="mt-3 space-y-3">
      {/* Visual identity strip */}
      <div className="app-panel overflow-hidden">
        <div className="relative">
          <ProjectCover project={{ ...p, currentStage: undefined }} className="h-44 sm:h-56" />
          <div className="absolute inset-x-0 bottom-0 px-4 pb-3 sm:px-5">
            <p className="font-mono text-[9px] font-bold tracking-[0.24em] text-[#dcb87a]">
              CONNECTED ECOSYSTEM · ONE RECORD · SEVEN DIVISIONS
            </p>
            <h2 className="mt-1 max-w-2xl text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
              Every feature understands every other feature
            </h2>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-slate-300">
"Change a wall and see architecture, engineering, quantities, cost, construction and documentation answer together — before anything is modified, and never silently."
            </p>
          </div>
        </div>
      </div>

      <PerformanceCentre c={c} currency={p.currency} goTab={goTab} />
      <WallImpact data={data} refresh={refresh} goTab={goTab} />
      <Journey c={c} goTab={goTab} />
      <div className="grid items-start gap-3 xl:grid-cols-2">
        <Decisions c={c} projectId={p.id} refresh={refresh} />
        <Risks c={c} projectId={p.id} refresh={refresh} />
      </div>
      <JurisdictionAndStandards data={data} c={c} refresh={refresh} />
      <Submittals c={c} projectId={p.id} refresh={refresh} />
      <Timeline c={c} goTab={goTab} />
    </section>
  );
}

/* ---------------- Performance Centre ---------------- */

function PerformanceCentre({ c, currency, goTab }: {
  c: Connected; currency: string; goTab: (t: string) => void;
}) {
  const perf = c.performance;
  const bars: { label: string; pct: number | null; note: string; tab: string; color: string }[] = [
    { label: "Design", pct: perf.designPct, note: "Model, finishes, issued revisions", tab: "studio", color: "#2fb6d9" },
    { label: "Engineering", pct: perf.engineeringPct, note: "Checks passed of applicable", tab: "engineering", color: "#3ec6b8" },
    { label: "Budget used", pct: perf.budgetPct, note: perf.budgetPct == null ? "Needs a budget and a BOQ" : "BOQ against budget", tab: "build", color: perf.budgetPct != null && perf.budgetPct > 100 ? "#d64545" : "#dcb87a" },
    { label: "Programme", pct: perf.programmePct, note: perf.programmePct == null ? "No programme yet" : "Average phase progress", tab: "build", color: "#e8a13a" },
    { label: "Record completeness", pct: perf.recordPct, note: "Site, model, BOQ, docs, team, revisions, decisions, risks", tab: "record", color: "#8f7fe8" },
  ];
  return (
    <DarkPanel kicker="PROJECT PERFORMANCE CENTRE" title="Schedule, cost, design and construction — one profile"
      sub="Computed from the shared record, so it can never disagree with the divisions. Missing records lower the profile honestly.">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <ul className="space-y-3">
          {bars.map((b) => (
            <li key={b.label}>
              <button type="button" onClick={() => goTab(b.tab)} className="block w-full text-left">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-bold">{b.label}</span>
                  <span className="font-mono text-sm font-bold" style={{ color: b.color }}>
                    {b.pct == null ? "—" : `${b.pct}%`}
                  </span>
                </span>
                <span className="mt-1 block">
                  <ProgressBar pct={b.pct ?? 0} color={b.color} label={`${b.label} ${b.pct ?? 0} percent`} />
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">{b.note} →</span>
              </button>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-white/10 bg-white/10">
          {([
            ["Modelled area", perf.gfa ? `${perf.gfa.toLocaleString()} m²` : "No model"],
            ["Cost per m²", perf.costPerM2 ? compactMoney(currency, perf.costPerM2) : "Not priced"],
            ["Open risk exposure", String(perf.riskExposure)],
            ["Decisions recorded", String(c.decisions.length)],
            ["Standards on file", String(c.standards.length)],
            ["Submittals awaiting", String(c.submittals.filter((s) => ["submitted", "under_review"].includes(s.status)).length)],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="bg-[#0c1726] px-3 py-2.5">
              <dt className="font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] text-slate-500">{k}</dt>
              <dd className="mt-0.5 truncate text-lg font-bold tracking-tight text-slate-100" title={v}>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </DarkPanel>
  );
}

/* ---------------- Design Change Impact Engine ---------------- */

function WallImpact({ data, refresh, goTab }: {
  data: Detail; refresh: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const tools = useTools(p.id);
  const walls = (tools.data?.elements ?? []).filter((e) => /wall/i.test(e.elementType));
  const [elementId, setElementId] = useState<number | null>(null);
  const [reference, setReference] = useState("");
  const [lengthM, setLengthM] = useState("12.6");
  const [heightM, setHeightM] = useState("3.1");
  const [fromMm, setFromMm] = useState("150");
  const [toMm, setToMm] = useState("200");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [requested, setRequested] = useState(false);
  const [requestedFrom, setRequestedFrom] = useState("");

  const pickWall = (id: number | null) => {
    setElementId(id);
    setReport(null); setRequested(false);
    const w = walls.find((x) => x.id === id);
    if (w) {
      setReference(w.reference || w.name);
      if (w.lengthM) setLengthM(String(w.lengthM));
      if (w.heightM) setHeightM(String(w.heightM));
      if (w.thicknessMm) { setFromMm(String(w.thicknessMm)); setToMm(String(Math.round(w.thicknessMm * 1.33))); }
    }
  };

  const simulate = useMutation({
    mutationFn: () => api.simulateWallChange({
      projectId: p.id, elementId, reference: reference.trim() || "selected wall",
      lengthM: Number(lengthM), heightM: Number(heightM),
      fromMm: Number(fromMm), toMm: Number(toMm),
    }),
    onSuccess: (r) => { setReport(r); setError(""); setRequested(false); },
    onError: (e) => setError(errMsg(e, "The simulation couldn't run. Check the dimensions.")),
  });
  const requestApproval = useMutation({
    mutationFn: () => api.requestChangeApproval({
      projectId: p.id,
      title: `Wall ${report!.reference}: ${report!.fromMm} mm → ${report!.toMm} mm`,
      detail: report!.sections.map((s) => `${s.area}: ${s.lines.join(" ")}`).join("\n"),
      requestedFrom: requestedFrom.trim(),
    }),
    onSuccess: () => { setRequested(true); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't raise the approval request.")),
  });

  const stateChip = (state: Report["sections"][number]["state"]) =>
    state === "calculated" ? "bg-emerald-500/14 text-emerald-300"
    : state === "needs_review" ? "bg-[#e8a13a]/16 text-[#f2c14e]"
    : "bg-slate-500/16 text-slate-300";

  return (
    <DarkPanel kicker="BUILDING INTELLIGENCE GRAPH · DESIGN CHANGE IMPACT ENGINE"
      title="Change a wall. See everything it touches — before it moves."
      sub="Pick a recorded wall element — or enter its reference and dimensions — and test a thickness change. The engine calculates what it can from this project's record, flags what needs a specialist, and requests approval. Approved work is never silently modified.">
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!(Number(lengthM) > 0) || !(Number(fromMm) > 0) || !(Number(toMm) > 0) || fromMm === toMm) {
            setError("Give a real length and two different thicknesses — a change of nothing has no impact to report.");
            return;
          }
          simulate.mutate();
        }}>
        <DarkField label="Wall element">
          <select aria-label="Wall element" value={elementId ?? ""} className={darkInput}
            onChange={(e) => pickWall(e.target.value ? Number(e.target.value) : null)}>
            <option value="">No element linked — enter dimensions manually</option>
            {walls.map((w) => (
              <option key={w.id} value={w.id}>
                {w.reference ? `${w.reference} · ` : ""}{w.name}{w.thicknessMm ? ` (${w.thicknessMm} mm)` : ""}
              </option>
            ))}
          </select>
        </DarkField>
        <DarkField label="Reference">
          <input {...FIELDS.simulateWallChange.reference} aria-label="Wall reference" value={reference} onChange={(e) => setReference(e.target.value)} className={darkInput} />
        </DarkField>
        <div className="grid grid-cols-2 gap-2">
          <DarkField label="Length (m)">
            <input {...FIELDS.simulateWallChange.lengthM} aria-label="Wall length in metres" inputMode="decimal" value={lengthM} onChange={(e) => setLengthM(e.target.value)} className={darkInput} />
          </DarkField>
          <DarkField label="Height (m)">
            <input {...FIELDS.simulateWallChange.heightM} aria-label="Wall height in metres" inputMode="decimal" value={heightM} onChange={(e) => setHeightM(e.target.value)} className={darkInput} />
          </DarkField>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <DarkField label="From (mm)">
            <input {...FIELDS.simulateWallChange.fromMm} aria-label="Current thickness in millimetres" inputMode="numeric" value={fromMm} onChange={(e) => setFromMm(e.target.value)} className={darkInput} />
          </DarkField>
          <DarkField label="To (mm)">
            <input {...FIELDS.simulateWallChange.toMm} aria-label="Proposed thickness in millimetres" inputMode="numeric" value={toMm} onChange={(e) => setToMm(e.target.value)} className={darkInput} />
          </DarkField>
        </div>
        <div className="flex items-end gap-2">
          <button type="submit" disabled={simulate.isPending} className={`${bronzeBtn} min-h-11 flex-1 text-sm`}>
            {simulate.isPending ? "Tracing consequences…" : "Run impact report"}
          </button>
          <button type="button" className={`${darkBtn} min-h-11`} onClick={() => goTab("engineering")}>
            BIM Explorer
          </button>
        </div>
      </form>
      <ErrorLine error={error} />
      {walls.length === 0 && (
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          No wall elements are recorded yet, so this runs as the worked example against your BOQ,
          revisions and checks. Add walls with references, thickness, material and specification in
          the BIM Explorer and the graph traces room, openings and spec automatically.
        </p>
      )}

      {report && (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-[#dcb87a]/40 bg-[#c19a5b]/10 px-4 py-3">
            <AppIcon name="inspector" className="h-6 w-6 text-[#dcb87a]" />
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[9px] font-bold tracking-[0.2em] text-[#dcb87a]">IMPACT REPORT</p>
              <p className="text-lg font-bold leading-tight">
                Wall {report.reference} — thickness {report.fromMm} mm → {report.toMm} mm
              </p>
              <p className="text-xs text-slate-400">
                {report.roomName}{report.material ? ` · ${report.material}` : ""}{report.spec ? ` · ${report.spec}` : ""}
                {" "}· Nothing has been modified.
              </p>
            </div>
          </div>
          <div className="mt-3 grid items-start gap-2.5 lg:grid-cols-2">
            {report.sections.map((s) => (
              <article key={s.area} className="rounded-md border border-white/10 bg-white/[0.025] px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold">{s.area}</h4>
                  <span className={`rounded px-2 py-0.5 font-mono text-[9px] font-bold tracking-wide ${stateChip(s.state)}`}>
                    {s.state === "calculated" ? "CALCULATED" : s.state === "needs_review" ? "SPECIALIST REVIEW" : "NOT RECORDED"}
                  </span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {s.lines.map((line) => (
                    <li key={line} className="flex gap-2 text-[13px] leading-relaxed text-slate-300">
                      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rotate-45 bg-[#2fb6d9]" aria-hidden />
                      {line}
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={() => goTab(s.division)}
                  className="mt-2 min-h-8 font-mono text-[10px] font-bold tracking-wide text-[#7fd4ec]">
                  OPEN {DIVISIONS.find((d) => d.id === s.division)?.name.toUpperCase() ?? s.division.toUpperCase()} →
                </button>
              </article>
            ))}
          </div>
          <ul className="mt-3 space-y-1">
            {report.assumptions.map((a) => (
              <li key={a} className="text-xs leading-relaxed text-slate-500">Assumption — {a}</li>
            ))}
          </ul>
          {requested ? (
            <p className="mt-4 rounded-md border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-sm leading-relaxed" role="status">
              <strong className="text-emerald-300">Approval requested.</strong>{" "}
              The proposal is in the Decision Register, the approval register and the impact trail —
              architecture, engineering, quantities, construction and the client each have a named
              review waiting. The wall itself has not moved.
            </p>
          ) : (
            <div className="mt-4 flex flex-wrap items-end gap-2">
              <DarkField label="Request approval from" className="min-w-56 flex-1">
                <input {...FIELDS.requestChangeApproval.requestedFrom} aria-label="Request approval from" value={requestedFrom}
                  onChange={(e) => setRequestedFrom(e.target.value)}
                  placeholder="Named architect / client" className={darkInput} />
              </DarkField>
              <button type="button" disabled={requestApproval.isPending}
                onClick={() => requestApproval.mutate()} className={`${bronzeBtn} min-h-11 text-sm`}>
                {requestApproval.isPending ? "Raising…" : "Request approval — change nothing yet"}
              </button>
            </div>
          )}
        </div>
      )}
    </DarkPanel>
  );
}

/* ---------------- 18-step journey ---------------- */

function Journey({ c, goTab }: { c: Connected; goTab: (t: string) => void }) {
  const done = c.journey.filter((j) => j.done).length;
  return (
    <DarkPanel kicker="LIFECYCLE JOURNEY · 18 STEPS"
      title={`${done} of 18 steps evidenced on this record`}
sub="The fourteen lifecycle stages, checked end-to-end in eighteen connected steps from land to Twin. Each step shows its evidence or what is still missing. Tap a step to open where its evidence lives.">
      <ol className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
        {c.journey.map((j) => (
          <li key={j.step}>
            <button type="button" onClick={() => goTab(j.tab)}
              className={`flex min-h-[64px] w-full items-start gap-2.5 rounded-md border px-3 py-2.5 text-left ${
                j.done ? "border-emerald-400/30 bg-emerald-500/[0.06]" : "border-white/10 bg-white/[0.02] hover:border-[#2fb6d9]/50"}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold ${
                j.done ? "bg-emerald-400 text-[#052e22]" : "border border-white/18 text-slate-400"}`}>
                {j.done ? "✓" : j.step}
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold leading-tight">{j.title}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">{j.evidence}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </DarkPanel>
  );
}

/* ---------------- Decision Register ---------------- */

function RegisterShell({ kicker, title, sub, children, action }: {
  kicker: string; title: string; sub: string; children: ReactNode; action?: ReactNode;
}) {
  return <DarkPanel kicker={kicker} title={title} sub={sub} action={action}>{children}</DarkPanel>;
}

const chip = (tone: string) => `rounded px-2 py-0.5 font-mono text-[9px] font-bold tracking-wide ${tone}`;

function Decisions({ c, projectId, refresh }: { c: Connected; projectId: number; refresh: () => void }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Decision | null>(null);
  const [form, setForm] = useState({ title: "", context: "", decision: "", rationale: "", division: "intelligence", status: "proposed" as Decision["status"], decidedBy: "" });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveDecision({ id: editing?.id ?? null, projectId, ...form }),
    onSuccess: () => { setOpen(false); setEditing(null); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't save the decision.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteDecision({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't remove the decision.")),
  });
  const start = (d: Decision | null) => {
    setEditing(d);
    setForm(d ? { title: d.title, context: d.context, decision: d.decision, rationale: d.rationale, division: d.division, status: d.status, decidedBy: d.decidedBy }
      : { title: "", context: "", decision: "", rationale: "", division: "intelligence", status: "proposed", decidedBy: "" });
    setOpen(true);
  };
  const tone = (s: Decision["status"]) =>
    s === "approved" ? "bg-emerald-500/14 text-emerald-300"
    : s === "rejected" ? "bg-red-500/14 text-red-300"
    : s === "superseded" ? "bg-slate-500/16 text-slate-400"
    : "bg-[#e8a13a]/16 text-[#f2c14e]";
  return (
    <RegisterShell kicker="DECISION REGISTER" title="Why choices were made, preserved"
      sub="Thousands of decisions shape a building. Each one keeps its context, reasoning and named approver — agents respect approved decisions and flag conflicts."
      action={<button type="button" className={bronzeBtn} onClick={() => start(null)}>Record decision</button>}>
      {open && (
        <form className="mb-4 grid gap-3 rounded-md border border-white/12 bg-white/[0.025] p-3.5"
          onSubmit={(e) => { e.preventDefault(); if (!form.title.trim()) { setError("Give the decision a title."); return; } save.mutate(); }}>
          <DarkField label="Decision title">
            <input {...FIELDS.saveDecision.title} aria-label="Decision title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={darkInput} placeholder="e.g. External wall build-up for south-west elevation" />
          </DarkField>
          <DarkField label="Context — what prompted it">
            <textarea {...FIELDS.saveDecision.context} aria-label="Decision context" rows={2} value={form.context} onChange={(e) => setForm({ ...form, context: e.target.value })} className={darkInput} />
          </DarkField>
          <DarkField label="The decision">
            <textarea {...FIELDS.saveDecision.decision} aria-label="The decision" rows={2} value={form.decision} onChange={(e) => setForm({ ...form, decision: e.target.value })} className={darkInput} />
          </DarkField>
          <DarkField label="Rationale — why this, over the alternatives">
            <textarea {...FIELDS.saveDecision.rationale} aria-label="Decision rationale" rows={2} value={form.rationale} onChange={(e) => setForm({ ...form, rationale: e.target.value })} className={darkInput} />
          </DarkField>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <DarkField label="Division">
              <select aria-label="Decision division" value={form.division} onChange={(e) => setForm({ ...form, division: e.target.value })} className={darkInput}>
                {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </DarkField>
            <DarkField label="Status">
              <select aria-label="Decision status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Decision["status"] })} className={darkInput}>
                <option value="proposed">Proposed</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="superseded">Superseded</option>
              </select>
            </DarkField>
            <DarkField label="Decided by (named person)">
              <input {...FIELDS.saveDecision.decidedBy} aria-label="Decided by" value={form.decidedBy} onChange={(e) => setForm({ ...form, decidedBy: e.target.value })} className={darkInput} placeholder="Required to approve" />
            </DarkField>
          </div>
          <ErrorLine error={error} />
          <div className="flex gap-2">
            <button type="submit" disabled={save.isPending} className={bronzeBtn}>{save.isPending ? "Saving…" : "Save decision"}</button>
            <button type="button" className={darkBtn} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {!open && <ErrorLine error={error} />}
      {c.decisions.length === 0 ? (
        <DarkEmpty title="No decisions recorded yet">
          The first real choice — a wall build-up, a supplier, a layout — is worth recording with its
          reasoning. Future you, and every agent, will thank present you.
        </DarkEmpty>
      ) : (
        <ul className="divide-y divide-white/8">
          {c.decisions.map((d) => (
            <li key={d.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 font-bold leading-snug">{d.title}</p>
                <span className={chip(tone(d.status))}>{d.status.toUpperCase()}</span>
              </div>
              {d.decision && <p className="mt-1 text-sm leading-relaxed text-slate-200">{d.decision}</p>}
              {d.rationale && <p className="mt-1 text-[13px] leading-relaxed text-slate-400"><span className="font-semibold text-slate-300">Why:</span> {d.rationale}</p>}
              {d.context && <p className="mt-1 text-[13px] leading-relaxed text-slate-500">{d.context}</p>}
              <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-wide text-slate-500">
                {DIVISIONS.find((x) => x.id === d.division)?.name ?? d.division}
                {d.decidedBy ? ` · decided by ${d.decidedBy}` : " · awaiting a named approver"}
                {d.decidedAt ? ` · ${fmtDate(d.decidedAt.slice(0, 10))}` : ""}
              </p>
              <div className="mt-1.5 flex gap-2">
                <button type="button" className="min-h-8 font-mono text-[10px] font-bold text-[#7fd4ec]" onClick={() => start(d)}>EDIT</button>
                <button type="button" className="min-h-8 font-mono text-[10px] font-bold text-red-300" onClick={() => remove.mutate(d.id)}>REMOVE</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </RegisterShell>
  );
}

/* ---------------- Risk Intelligence ---------------- */

function Risks({ c, projectId, refresh }: { c: Connected; projectId: number; refresh: () => void }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Risk | null>(null);
  const [form, setForm] = useState({ title: "", category: "technical" as Risk["category"], likelihood: 3, impact: 3, owner: "", mitigation: "", division: "intelligence", status: "open" as Risk["status"], reviewDate: "" });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveRisk({ id: editing?.id ?? null, projectId, ...form, reviewDate: form.reviewDate || null }),
    onSuccess: () => { setOpen(false); setEditing(null); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't save the risk.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteRisk({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't remove the risk.")),
  });
  const start = (r: Risk | null) => {
    setEditing(r);
    setForm(r ? { title: r.title, category: r.category, likelihood: r.likelihood, impact: r.impact, owner: r.owner, mitigation: r.mitigation, division: r.division, status: r.status, reviewDate: r.reviewDate ?? "" }
      : { title: "", category: "technical", likelihood: 3, impact: 3, owner: "", mitigation: "", division: "intelligence", status: "open", reviewDate: "" });
    setOpen(true);
  };
  const scoreTone = (score: number) =>
    score >= 15 ? "bg-red-500 text-white" : score >= 8 ? "bg-[#e8a13a] text-[#2a1a02]" : "bg-emerald-500/20 text-emerald-300";
  return (
    <RegisterShell kicker="PROJECT RISK INTELLIGENCE" title="Technical, financial and schedule risk — owned"
      sub="Likelihood × impact, a named owner and a mitigation. High open risks surface in the Command Centre, validation and every agent automatically."
      action={<button type="button" className={bronzeBtn} onClick={() => start(null)}>Record risk</button>}>
      {/* 5×5 exposure grid */}
      <div className="mb-4 grid grid-cols-[auto_repeat(5,1fr)] items-center gap-1" role="img"
        aria-label={`Risk exposure grid. ${c.risks.filter((r) => r.status === "open").length} open risks.`}>
        <span className="font-mono text-[8px] text-slate-500">L\I</span>
        {[1, 2, 3, 4, 5].map((i) => <span key={i} className="text-center font-mono text-[9px] text-slate-500">{i}</span>)}
        {[5, 4, 3, 2, 1].map((l) => (
          <Fragment key={l}>
            <span key={`l${l}`} className="font-mono text-[9px] text-slate-500">{l}</span>
            {[1, 2, 3, 4, 5].map((i) => {
              const count = c.risks.filter((r) => r.status === "open" && r.likelihood === l && r.impact === i).length;
              const score = l * i;
              return (
                <span key={`${l}-${i}`} title={`Likelihood ${l}, impact ${i}: ${count} open`}
                  className={`flex h-7 items-center justify-center rounded font-mono text-[11px] font-bold ${
                    count ? scoreTone(score) : score >= 15 ? "bg-red-500/10 text-red-300/40" : score >= 8 ? "bg-[#e8a13a]/10 text-[#f2c14e]/40" : "bg-white/[0.04] text-slate-600"}`}>
                  {count || "·"}
                </span>
              );
            })}
          </Fragment>
        ))}
      </div>
      {open && (
        <form className="mb-4 grid gap-3 rounded-md border border-white/12 bg-white/[0.025] p-3.5"
          onSubmit={(e) => { e.preventDefault(); if (!form.title.trim()) { setError("Name the risk."); return; } save.mutate(); }}>
          <DarkField label="Risk">
            <input {...FIELDS.saveRisk.title} aria-label="Risk title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={darkInput} placeholder="e.g. Roofing delivery slips into the rains" />
          </DarkField>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <DarkField label="Category">
              <select aria-label="Risk category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Risk["category"] })} className={darkInput}>
                {["technical", "financial", "schedule", "compliance", "operational"].map((x) => <option key={x} value={x}>{x[0]!.toUpperCase() + x.slice(1)}</option>)}
              </select>
            </DarkField>
            <DarkField label="Likelihood 1–5">
              <input {...FIELDS.saveRisk.likelihood} aria-label="Risk likelihood" value={form.likelihood} onChange={(e) => setForm({ ...form, likelihood: Number(e.target.value) })} className={darkInput} />
            </DarkField>
            <DarkField label="Impact 1–5">
              <input {...FIELDS.saveRisk.impact} aria-label="Risk impact" value={form.impact} onChange={(e) => setForm({ ...form, impact: Number(e.target.value) })} className={darkInput} />
            </DarkField>
            <DarkField label="Status">
              <select aria-label="Risk status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Risk["status"] })} className={darkInput}>
                {["open", "monitoring", "mitigated", "closed"].map((x) => <option key={x} value={x}>{x[0]!.toUpperCase() + x.slice(1)}</option>)}
              </select>
            </DarkField>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <DarkField label="Owner (named person)">
              <input {...FIELDS.saveRisk.owner} aria-label="Risk owner" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} className={darkInput} />
            </DarkField>
            <DarkField label="Review date">
              <input {...FIELDS.saveRisk.reviewDate} aria-label="Risk review date" type="date" value={form.reviewDate} onChange={(e) => setForm({ ...form, reviewDate: e.target.value })} className={darkInput} />
            </DarkField>
          </div>
          <DarkField label="Mitigation">
            <textarea {...FIELDS.saveRisk.mitigation} aria-label="Risk mitigation" rows={2} value={form.mitigation} onChange={(e) => setForm({ ...form, mitigation: e.target.value })} className={darkInput} />
          </DarkField>
          <ErrorLine error={error} />
          <div className="flex gap-2">
            <button type="submit" disabled={save.isPending} className={bronzeBtn}>{save.isPending ? "Saving…" : "Save risk"}</button>
            <button type="button" className={darkBtn} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {!open && <ErrorLine error={error} />}
      {c.risks.length === 0 ? (
        <DarkEmpty title="No risks recorded">
          Every real project has them. Recording the first three — technical, financial, schedule —
          with owners is what turns worry into management.
        </DarkEmpty>
      ) : (
        <ul className="divide-y divide-white/8">
          {c.risks.map((r) => (
            <li key={r.id} className="flex gap-3 py-3">
              <span className={`flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded font-mono ${scoreTone(r.score)}`}>
                <span className="text-sm font-extrabold leading-none">{r.score}</span>
                <span className="text-[8px] font-bold">{r.likelihood}×{r.impact}</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-snug">{r.title}</p>
                {r.mitigation && <p className="mt-0.5 text-[13px] leading-relaxed text-slate-400">{r.mitigation}</p>}
                <p className="mt-1 font-mono text-[9.5px] uppercase tracking-wide text-slate-500">
                  {r.category} · {r.status} · {r.owner ? `owner ${r.owner}` : "NO OWNER"}
                  {r.reviewDate ? ` · review ${fmtDate(r.reviewDate)}` : ""}
                </p>
                <div className="mt-1 flex gap-2">
                  <button type="button" className="min-h-8 font-mono text-[10px] font-bold text-[#7fd4ec]" onClick={() => start(r)}>EDIT</button>
                  <button type="button" className="min-h-8 font-mono text-[10px] font-bold text-red-300" onClick={() => remove.mutate(r.id)}>REMOVE</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </RegisterShell>
  );
}

/* ---------------- Jurisdiction + Global Standards Library ---------------- */

function JurisdictionAndStandards({ data, c, refresh }: {
  data: Detail; c: Connected; refresh: () => void;
}) {
  const p = data.project!;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Standard | null>(null);
  const [form, setForm] = useState({
    country: p.country || "", jurisdiction: p.jurisdiction || "", title: "", reference: "",
    version: "", source: "", sourceDate: "", sourceUrl: "", notes: "",
    status: "needs_check" as Standard["status"],
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveStandard({ id: editing?.id ?? null, ...form, sourceDate: form.sourceDate || null }),
    onSuccess: () => { setOpen(false); setEditing(null); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't save the standard.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteStandard({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't remove the entry.")),
  });
  const start = (s: Standard | null) => {
    setEditing(s);
    setForm(s ? {
      country: s.country, jurisdiction: s.jurisdiction, title: s.title, reference: s.reference,
      version: s.version, source: s.source, sourceDate: s.sourceDate ?? "", sourceUrl: s.sourceUrl,
      notes: s.notes, status: s.status,
    } : {
      country: p.country || "", jurisdiction: p.jurisdiction || "", title: "", reference: "",
      version: "", source: "", sourceDate: "", sourceUrl: "", notes: "", status: "needs_check",
    });
    setOpen(true);
  };
  const tone = (s: Standard["status"]) =>
    s === "verified" ? "bg-emerald-500/14 text-emerald-300"
    : s === "superseded" ? "bg-slate-500/16 text-slate-400"
    : "bg-[#e8a13a]/16 text-[#f2c14e]";
  const matching = c.standards.filter((s) => s.matchesProject);
  return (
    <DarkPanel kicker="GLOBAL BUILT ENVIRONMENT INTELLIGENCE"
      title={`${p.jurisdiction ? `${p.jurisdiction}, ` : ""}${p.country || "Country not recorded"} — ${p.currency} · ${p.unitSystem}`}
      sub="Each project reasons with its own country/jurisdiction context — for example Lagos with Nigerian context or Berlin with German, never borrowed blindly. Standards enter the library only from a named, dated source you record — ARCHSPHERE shows which version was used and where uncertainty remains, and never claims compliance because an agent said so."
      action={<button type="button" className={bronzeBtn} onClick={() => start(null)}>Record a standard</button>}>
      <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-white/10 bg-white/10 lg:grid-cols-4">
        {([
          ["Country", p.country || "Not recorded"],
          ["Jurisdiction", p.jurisdiction || "Not recorded — add in Edit details"],
          ["Currency & units", `${p.currency} · ${p.unitSystem}`],
          ["Standards for this country", `${matching.length} on file · ${matching.filter((s) => s.status === "verified").length} verified`],
        ] as [string, string][]).map(([k, v]) => (
          <div key={k} className="bg-[#0c1726] px-3 py-2.5">
            <dt className="font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] text-slate-500">{k}</dt>
            <dd className="mt-0.5 text-sm font-bold leading-snug text-slate-100">{v}</dd>
          </div>
        ))}
      </dl>
      {open && (
        <form className="mb-4 grid gap-3 rounded-md border border-white/12 bg-white/[0.025] p-3.5"
          onSubmit={(e) => { e.preventDefault(); if (!form.title.trim() || !form.country.trim()) { setError("A standard needs a title and a country."); return; } save.mutate(); }}>
          <div className="grid gap-2 sm:grid-cols-2">
            <DarkField label="Title">
              <input {...FIELDS.saveStandard.title} aria-label="Standard title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={darkInput} placeholder="As named by the authority" />
            </DarkField>
            <DarkField label="Reference">
              <input {...FIELDS.saveStandard.reference} aria-label="Standard reference" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} className={darkInput} />
            </DarkField>
            <DarkField label="Country">
              <input {...FIELDS.saveStandard.country} aria-label="Standard country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className={darkInput} />
            </DarkField>
            <DarkField label="Jurisdiction">
              <input {...FIELDS.saveStandard.jurisdiction} aria-label="Standard jurisdiction" value={form.jurisdiction} onChange={(e) => setForm({ ...form, jurisdiction: e.target.value })} className={darkInput} placeholder="State / city / authority" />
            </DarkField>
            <DarkField label="Version / edition">
              <input {...FIELDS.saveStandard.version} aria-label="Standard version" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} className={darkInput} />
            </DarkField>
            <DarkField label="Status">
              <select aria-label="Standard status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Standard["status"] })} className={darkInput}>
                <option value="needs_check">Needs check</option>
                <option value="verified">Verified (source + date required)</option>
                <option value="superseded">Superseded</option>
              </select>
            </DarkField>
            <DarkField label="Source (authority / publication)">
              <input {...FIELDS.saveStandard.source} aria-label="Standard source" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} className={darkInput} />
            </DarkField>
            <DarkField label="Source date">
              <input {...FIELDS.saveStandard.sourceDate} aria-label="Standard source date" type="date" value={form.sourceDate} onChange={(e) => setForm({ ...form, sourceDate: e.target.value })} className={darkInput} />
            </DarkField>
          </div>
          <DarkField label="Source link (copied from the source itself)">
            <input {...FIELDS.saveStandard.sourceUrl} aria-label="Standard source link" value={form.sourceUrl} onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })} className={darkInput} placeholder="https://…" />
          </DarkField>
          <DarkField label="Notes — scope and uncertainty">
            <textarea {...FIELDS.saveStandard.notes} aria-label="Standard notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={darkInput} />
          </DarkField>
          <ErrorLine error={error} />
          <div className="flex gap-2">
            <button type="submit" disabled={save.isPending} className={bronzeBtn}>{save.isPending ? "Saving…" : "Save to library"}</button>
            <button type="button" className={darkBtn} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {!open && <ErrorLine error={error} />}
      {c.standards.length === 0 ? (
        <DarkEmpty title="The library is empty — honestly">
          No regulation has been recorded with a dated source yet, so agents keep regulatory answers
          general and name what to verify with the authority. Record the first standard from its
          official publication and every project in that jurisdiction inherits it.
        </DarkEmpty>
      ) : (
        <ul className="divide-y divide-white/8">
          {c.standards.map((s) => (
            <li key={s.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 font-bold leading-snug">{s.title}</p>
                {s.matchesProject && <span className={chip("bg-[#2fb6d9]/16 text-[#7fd4ec]")}>THIS PROJECT</span>}
                <span className={chip(tone(s.status))}>{s.status.replace("_", " ").toUpperCase()}</span>
              </div>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-slate-500">
                {[s.country, s.jurisdiction, s.reference, s.version ? `version ${s.version}` : ""].filter(Boolean).join(" · ")}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-slate-400">
                Source: {s.source || "not recorded"}{s.sourceDate ? ` · ${fmtDate(s.sourceDate)}` : " · no date"}
                {s.notes ? ` — ${s.notes}` : ""}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-3">
                {s.sourceUrl && (
                  <a href={s.sourceUrl} target="_blank" rel="noreferrer"
                    className="flex min-h-8 items-center font-mono text-[10px] font-bold text-[#7fd4ec]">
                    OPEN SOURCE ↗
                  </a>
                )}
                <button type="button" className="min-h-8 font-mono text-[10px] font-bold text-[#7fd4ec]" onClick={() => start(s)}>EDIT</button>
                <button type="button" className="min-h-8 font-mono text-[10px] font-bold text-red-300" onClick={() => remove.mutate(s.id)}>REMOVE</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DarkPanel>
  );
}

/* ---------------- Submittals ---------------- */

export function SubmittalsPanel({ projectId, refresh }: { projectId: number; refresh: () => void }) {
  const connected = useConnected(projectId);
  if (!connected.data) return null;
  return <Submittals c={connected.data} projectId={projectId} refresh={() => {
    connected.refetch(); refresh();
  }} />;
}

function Submittals({ c, projectId, refresh }: { c: Connected; projectId: number; refresh: () => void }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Submittal | null>(null);
  const [form, setForm] = useState({ title: "", specSection: "", submittedBy: "", reviewer: "", status: "submitted" as Submittal["status"], dueDate: "", notes: "" });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveSubmittal({ id: editing?.id ?? null, projectId, ...form, dueDate: form.dueDate || null }),
    onSuccess: () => { setOpen(false); setEditing(null); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't save the submittal.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteSubmittal({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't remove the submittal.")),
  });
  const start = (s: Submittal | null) => {
    setEditing(s);
    setForm(s ? { title: s.title, specSection: s.specSection, submittedBy: s.submittedBy, reviewer: s.reviewer, status: s.status, dueDate: s.dueDate ?? "", notes: s.notes }
      : { title: "", specSection: "", submittedBy: "", reviewer: "", status: "submitted", dueDate: "", notes: "" });
    setOpen(true);
  };
  const tone = (s: Submittal["status"]) =>
    s === "approved" ? "bg-emerald-500/14 text-emerald-300"
    : s === "rejected" || s === "resubmit" ? "bg-red-500/14 text-red-300"
    : s === "draft" ? "bg-slate-500/16 text-slate-400"
    : "bg-[#e8a13a]/16 text-[#f2c14e]";
  return (
    <DarkPanel kicker="CENTRAL DOCUMENT & SUBMITTAL CONTROL" title="Submittals — materials and shop drawings"
      sub="Nothing is ordered or built from an unapproved submittal. Awaiting reviews appear in Upcoming Actions with their reviewer and due date."
      action={<button type="button" className={bronzeBtn} onClick={() => start(null)}>New submittal</button>}>
      {open && (
        <form className="mb-4 grid gap-3 rounded-md border border-white/12 bg-white/[0.025] p-3.5"
          onSubmit={(e) => { e.preventDefault(); if (!form.title.trim()) { setError("Name the submittal."); return; } save.mutate(); }}>
          <div className="grid gap-2 sm:grid-cols-2">
            <DarkField label="Submittal">
              <input {...FIELDS.saveSubmittal.title} aria-label="Submittal title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={darkInput} placeholder="e.g. Roofing sheet sample and colour" />
            </DarkField>
            <DarkField label="Specification section">
              <input {...FIELDS.saveSubmittal.specSection} aria-label="Submittal specification section" value={form.specSection} onChange={(e) => setForm({ ...form, specSection: e.target.value })} className={darkInput} />
            </DarkField>
            <DarkField label="Submitted by">
              <input {...FIELDS.saveSubmittal.submittedBy} aria-label="Submittal submitted by" value={form.submittedBy} onChange={(e) => setForm({ ...form, submittedBy: e.target.value })} className={darkInput} />
            </DarkField>
            <DarkField label="Reviewer (named person)">
              <input {...FIELDS.saveSubmittal.reviewer} aria-label="Submittal reviewer" value={form.reviewer} onChange={(e) => setForm({ ...form, reviewer: e.target.value })} className={darkInput} />
            </DarkField>
            <DarkField label="Status">
              <select aria-label="Submittal status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Submittal["status"] })} className={darkInput}>
                {["draft", "submitted", "under_review", "approved", "rejected", "resubmit"].map((x) => (
                  <option key={x} value={x}>{x.replace("_", " ")[0]!.toUpperCase() + x.replace("_", " ").slice(1)}</option>
                ))}
              </select>
            </DarkField>
            <DarkField label="Review due">
              <input {...FIELDS.saveSubmittal.dueDate} aria-label="Submittal review due date" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className={darkInput} />
            </DarkField>
          </div>
          <DarkField label="Notes">
            <textarea {...FIELDS.saveSubmittal.notes} aria-label="Submittal notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={darkInput} />
          </DarkField>
          <ErrorLine error={error} />
          <div className="flex gap-2">
            <button type="submit" disabled={save.isPending} className={bronzeBtn}>{save.isPending ? "Saving…" : "Save submittal"}</button>
            <button type="button" className={darkBtn} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {!open && <ErrorLine error={error} />}
      {c.submittals.length === 0 ? (
        <DarkEmpty title="No submittals yet">
          Samples, product data and shop drawings belong here, tied to their specification section
          and a named reviewer — before procurement commits money to them.
        </DarkEmpty>
      ) : (
        <ul className="divide-y divide-white/8">
          {c.submittals.map((s) => (
            <li key={s.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 font-bold leading-snug">{s.title}</p>
                <span className={chip(tone(s.status))}>{s.status.replace("_", " ").toUpperCase()}</span>
              </div>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-slate-500">
                {[s.specSection, s.submittedBy ? `from ${s.submittedBy}` : "", s.reviewer ? `reviewer ${s.reviewer}` : "no reviewer",
                  s.dueDate ? `due ${fmtDate(s.dueDate)}` : ""].filter(Boolean).join(" · ")}
              </p>
              {s.notes && <p className="mt-1 text-[13px] leading-relaxed text-slate-400">{s.notes}</p>}
              <div className="mt-1 flex gap-2">
                <button type="button" className="min-h-8 font-mono text-[10px] font-bold text-[#7fd4ec]" onClick={() => start(s)}>EDIT</button>
                <button type="button" className="min-h-8 font-mono text-[10px] font-bold text-red-300" onClick={() => remove.mutate(s.id)}>REMOVE</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DarkPanel>
  );
}

/* ---------------- Project Intelligence Timeline ---------------- */

function Timeline({ c, goTab }: { c: Connected; goTab: (t: string) => void }) {
  const [filter, setFilter] = useState("all");
  const kinds = [...new Set(c.timeline.map((t) => t.kind.split(" · ")[0]!))];
  const rows = filter === "all" ? c.timeline : c.timeline.filter((t) => t.kind.startsWith(filter));
  return (
    <DarkPanel kicker="PROJECT INTELLIGENCE TIMELINE" title="The whole history, with its reasoning"
      sub="Concept, decisions, approved drawings, engineering reviews, material and cost changes, procurement, construction, inspections and handover — one chronological memory, drawn from the record itself.">
      {c.timeline.length === 0 ? (
        <DarkEmpty title="The timeline starts with the first record">
          Create the site record, draw the plan or record a decision — history writes itself from there.
        </DarkEmpty>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter timeline">
            {["all", ...kinds].map((k) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
                className={`min-h-9 rounded-md border px-3 font-mono text-[10px] font-bold tracking-wide ${
                  filter === k ? "border-[#dcb87a] bg-[#c19a5b]/18 text-[#f7e3c0]" : "border-white/14 text-slate-400 hover:text-white"}`}>
                {k.toUpperCase()}
              </button>
            ))}
          </div>
          <ol className="relative space-y-0 border-l border-white/12 pl-5">
            {rows.slice(0, 40).map((t) => (
              <li key={t.key} className="relative pb-4 last:pb-1">
                <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[#0c1726] bg-[#2fb6d9]" aria-hidden />
                <button type="button" onClick={() => goTab(t.tab)} className="block w-full text-left">
                  <span className="font-mono text-[9px] font-bold tracking-[0.16em] text-[#dcb87a]">
                    {t.kind.toUpperCase()} · {fmtDate(t.date.slice(0, 10)).toUpperCase()}
                    {t.actor ? ` · ${t.actor.toUpperCase()}` : ""}
                  </span>
                  <span className="block font-semibold leading-snug">{t.title}</span>
                  {t.detail && <span className="mt-0.5 block text-[13px] leading-relaxed text-slate-400">{t.detail}</span>}
                </button>
              </li>
            ))}
          </ol>
          {rows.length > 40 && <p className="mt-2 text-xs text-slate-500">Showing the latest 40 of {rows.length} events.</p>}
        </>
      )}
    </DarkPanel>
  );
}
