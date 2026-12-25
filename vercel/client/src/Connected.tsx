import { Fragment, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { DIVISIONS, compactMoney, fmtDate } from "./data";
import type { Detail } from "./analysis";
import { DarkEmpty, DarkField, DarkPanel, toolPrimaryBtn, darkBtn, darkInput, useTools } from "./tools";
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
    return <p className="app-panel mt-3 px-5 py-8 text-[var(--dim)]" role="status">Reading the connected record…</p>;
  if (connected.isError || !connected.data)
    return <p className="app-panel mt-3 px-5 py-8 text-[var(--danger-soft)]" role="alert">The connected view couldn't load. Reload to try again.</p>;
  const c = connected.data;

  return (
    <section className="mt-3 space-y-3">
      {/* Visual identity strip */}
      <div className="app-panel overflow-hidden">
        <div className="relative">
          <ProjectCover project={{ ...p, currentStage: undefined }} className="h-44 sm:h-56" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/45 to-transparent px-4 pb-3 pt-10 sm:px-5">
            <p className="text-xs font-semibold text-[var(--accent-soft)]">Connected ecosystem · one record · seven divisions</p>
            <h2 className="mt-1 max-w-2xl text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
              Every feature understands every other feature
            </h2>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/85">
"Change a wall and see architecture, engineering, quantities, cost, construction and documentation answer together — before anything is modified, and never silently."
            </p>
          </div>
        </div>
      </div>

      <DivisionFlow c={c} goTab={goTab} />
      <PerformanceCentre c={c} currency={p.currency} goTab={goTab} />
      <ChangeImpact data={data} c={c} refresh={refresh} goTab={goTab} />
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
    { label: "Design", pct: perf.designPct, note: "Model, finishes, issued revisions", tab: "studio", color: "var(--accent)" },
    { label: "Engineering", pct: perf.engineeringPct, note: "Checks passed of applicable", tab: "engineering", color: "var(--success)" },
    { label: "Budget used", pct: perf.budgetPct, note: perf.budgetPct == null ? "Needs a budget and a BOQ" : "BOQ against budget", tab: "build", color: perf.budgetPct != null && perf.budgetPct > 100 ? "var(--danger)" : "var(--accent)" },
    { label: "Programme", pct: perf.programmePct, note: perf.programmePct == null ? "No programme yet" : "Average phase progress", tab: "build", color: "var(--amber)" },
    { label: "Record completeness", pct: perf.recordPct, note: "Site, model, BOQ, docs, team, revisions, decisions, risks", tab: "record", color: "var(--dim)" },
  ];
  return (
    <DarkPanel kicker="Project performance centre" title="Schedule, cost, design and construction — one profile"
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
                <span className="mt-0.5 block text-[11px] text-[var(--dim)]">{b.note} →</span>
              </button>
            </li>
          ))}
        </ul>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)]">
          {([
            ["Modelled area", perf.gfa ? `${perf.gfa.toLocaleString()} m²` : "No model"],
            ["Cost per m²", perf.costPerM2 ? compactMoney(currency, perf.costPerM2) : "Not priced"],
            ["Open risk exposure", String(perf.riskExposure)],
            ["Decisions recorded", String(c.decisions.length)],
            ["Standards on file", String(c.standards.length)],
            ["Submittals awaiting", String(c.submittals.filter((s) => ["submitted", "under_review"].includes(s.status)).length)],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="bg-[var(--surface-2)] px-3 py-2.5">
              <dt className="text-[11px] font-semibold text-[var(--dim)]">{k}</dt>
              <dd className="mt-0.5 break-words text-lg font-bold tracking-tight text-[var(--text)]" title={v}>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </DarkPanel>
  );
}

/* ---------------- Shared project identity ---------------- */

function DivisionFlow({ c, goTab }: { c: Connected; goTab: (t: string) => void }) {
  const flow = c.divisionCounts.filter((d) => d.division !== "intelligence");
  const intelligence = c.divisionCounts.find((d) => d.division === "intelligence");
  return (
    <DarkPanel kicker="Shared project data · one identity"
      title="Site → Studio → Engineering → Build → Connect → Twin"
      sub="The seven divisions share one project record, one permission model, one revision and approval chain, and one event timeline. Intelligence reads across all of them. A change in one division is flagged in the others — never copied, never silently rewritten.">
      <ol className="flex flex-wrap items-stretch gap-1.5" aria-label="Division flow">
        {flow.map((d, i) => (
          <Fragment key={d.division}>
            {i > 0 && <li className="flex items-center text-[var(--accent)]" aria-hidden>→</li>}
            <li className="min-w-[104px] flex-1">
              <button type="button" onClick={() => goTab(d.tab)}
                className="h-full w-full rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3 py-2.5 text-left hover:border-[color-mix(in_srgb,var(--accent)_60%,transparent)]">
                <span className="block text-xs font-semibold text-[var(--accent-soft)]">
                  {d.label.toUpperCase()}
                </span>
                <span className="mt-0.5 block text-lg font-extrabold leading-none">{d.records}</span>
                <span className="mt-1 block text-[11px] leading-tight text-[var(--dim)]">
                  {d.records === 1 ? "record" : "records"}
                  {d.pending > 0 && <span className="font-bold text-[var(--amber)]"> · {d.pending} review{d.pending === 1 ? "" : "s"} pending</span>}
                </span>
              </button>
            </li>
          </Fragment>
        ))}
      </ol>
      {intelligence && (
        <button type="button" onClick={() => goTab("intelligence")}
          className="mt-2 flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent)]/[0.07] px-3.5 py-2.5 text-left hover:border-[var(--accent)]">
          <span className="text-xs font-semibold text-[var(--accent-soft)]">Intelligence · across all divisions</span>
          <span className="text-sm text-[var(--dim)]">
            {intelligence.records} change, decision, risk and proposal records
            {intelligence.pending > 0
              ? <span className="font-bold text-[var(--amber)]"> · {intelligence.pending} downstream reviews pending a named person</span>
              : <span className="text-[var(--success)]"> · every division reads the current record</span>}
          </span>
        </button>
      )}
    </DarkPanel>
  );
}

/* ---------------- Design Change Impact Engine ---------------- */

type SimReport = ApiResponse<typeof api, "simulateElementChange">;
type Proposal = Connected["changeProposals"][number];

const FIELD_OPTIONS: Record<string, { field: string; label: string; unit: string }[]> = {
  Wall: [
    { field: "thicknessMm", label: "Thickness", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
    { field: "fireRating", label: "Fire rating", unit: "" },
  ],
  Slab: [
    { field: "thicknessMm", label: "Thickness", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
  ],
  Column: [
    { field: "thicknessMm", label: "Section size", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
  ],
  Beam: [
    { field: "thicknessMm", label: "Section depth", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
  ],
  Foundation: [
    { field: "thicknessMm", label: "Thickness", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
  ],
  Roof: [
    { field: "thicknessMm", label: "Build-up thickness", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
  ],
  Door: [
    { field: "widthM", label: "Width", unit: "m" },
    { field: "heightM", label: "Height", unit: "m" },
    { field: "material", label: "Material / door set", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
    { field: "fireRating", label: "Fire rating", unit: "" },
  ],
  Window: [
    { field: "widthM", label: "Width", unit: "m" },
    { field: "heightM", label: "Height", unit: "m" },
    { field: "material", label: "Material / glazing", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
  ],
  Service: [
    { field: "quantity", label: "Quantity / count", unit: "" },
    { field: "material", label: "Material / equipment", unit: "" },
    { field: "spec", label: "Specification", unit: "" },
  ],
  Circulation: [
    { field: "widthM", label: "Width", unit: "m" },
    { field: "material", label: "Material", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
  ],
  Element: [
    { field: "quantity", label: "Quantity", unit: "" },
    { field: "material", label: "Material", unit: "" },
    { field: "thicknessMm", label: "Thickness", unit: "mm" },
    { field: "lengthM", label: "Length", unit: "m" },
    { field: "heightM", label: "Height", unit: "m" },
  ],
  Space: [
    { field: "width", label: "Width", unit: "m" },
    { field: "length", label: "Length", unit: "m" },
    { field: "wallThicknessMm", label: "Wall thickness", unit: "mm" },
    { field: "heightM", label: "Clear height", unit: "m" },
    { field: "finish", label: "Floor finish", unit: "" },
  ],
};

function kindOf(elementType: string, discipline: string): string {
  const t = elementType.toLowerCase();
  if (/wall|partition/.test(t)) return "Wall";
  if (/door/.test(t)) return "Door";
  if (/window|glazing|curtain/.test(t)) return "Window";
  if (/slab|floor plate|deck/.test(t)) return "Slab";
  if (/column|pier/.test(t)) return "Column";
  if (/beam/.test(t)) return "Beam";
  if (/stair|ramp|lift|escalator/.test(t)) return "Circulation";
  if (/foundation|footing|pile|raft/.test(t)) return "Foundation";
  if (/roof/.test(t)) return "Roof";
  if (["Electrical", "Mechanical", "Plumbing", "Fire"].includes(discipline)) return "Service";
  return "Element";
}

function ChangeImpact({ data, c, refresh, goTab }: {
  data: Detail; c: Connected; refresh: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const tools = useTools(p.id);
  const elements = tools.data?.elements ?? [];
  const rooms = data.rooms;
  const [target, setTarget] = useState("");
  const [field, setField] = useState("thicknessMm");
  const [fromValue, setFromValue] = useState("");
  const [toValue, setToValue] = useState("");
  const [report, setReport] = useState<SimReport | null>(null);
  const [error, setError] = useState("");
  const [requestedFrom, setRequestedFrom] = useState("");
  const [daysImpact, setDaysImpact] = useState("");
  const [proposed, setProposed] = useState(false);

  const [targetKind, targetIdRaw] = target.split(":");
  const targetId = Number(targetIdRaw);
  const element = targetKind === "element" ? elements.find((e) => e.id === targetId) : undefined;
  const room = targetKind === "room" ? rooms.find((r) => r.id === targetId) : undefined;
  const kind = element ? kindOf(element.elementType, element.discipline) : "Space";
  const options = FIELD_OPTIONS[kind] ?? FIELD_OPTIONS.Element!;
  const option = options.find((o) => o.field === field) ?? options[0]!;

  const currentValue = (f: string): string => {
    const source = (element ?? room) as unknown as Record<string, unknown> | undefined;
    const v = source?.[f];
    return v == null ? "" : String(v);
  };

  const pickTarget = (value: string) => {
    setTarget(value);
    setReport(null); setProposed(false); setError("");
    const [k, idRaw] = value.split(":");
    const id = Number(idRaw);
    const el = k === "element" ? elements.find((e) => e.id === id) : undefined;
    const rm = k === "room" ? rooms.find((r) => r.id === id) : undefined;
    const kd = el ? kindOf(el.elementType, el.discipline) : "Space";
    const first = (FIELD_OPTIONS[kd] ?? FIELD_OPTIONS.Element!)[0]!;
    setField(first.field);
    const source = (el ?? rm) as unknown as Record<string, unknown> | undefined;
    const cur = source?.[first.field];
    setFromValue(cur == null ? "" : String(cur));
    setToValue("");
  };

  const pickField = (f: string) => {
    setField(f);
    setReport(null); setProposed(false);
    setFromValue(currentValue(f));
    setToValue("");
  };

  const simulate = useMutation({
    mutationFn: () => api.simulateElementChange({
      projectId: p.id,
      targetKind: targetKind as "element" | "room",
      targetId, field, fromValue: fromValue.trim(), toValue: toValue.trim(),
    }),
    onSuccess: (r) => { setReport(r); setError(""); setProposed(false); },
    onError: (e) => setError(errMsg(e, "The simulation couldn't run. Check the values.")),
  });

  const propose = useMutation({
    mutationFn: () => api.proposeChange({
      projectId: p.id,
      title: report!.title,
      description: report!.sections.map((s) => `${s.area}: ${s.lines.join(" ")}`).join("\n").slice(0, 4000),
      targetKind: targetKind as "element" | "room",
      targetId,
      targetLabel: report!.targetLabel,
      field: report!.field,
      fromValue: report!.fromValue,
      toValue: report!.toValue,
      unit: report!.unit,
      impactSummary: JSON.stringify(report!.sections),
      costImpact: report!.costImpact,
      daysImpact: daysImpact.trim() === "" ? null : Number(daysImpact),
      requestedFrom: requestedFrom.trim(),
    }),
    onSuccess: () => { setProposed(true); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't raise the change proposal.")),
  });

  const stateChip = (state: SimReport["sections"][number]["state"]) =>
    state === "calculated" ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]"
    : state === "needs_review" ? "bg-[color-mix(in_srgb,var(--amber)_16%,transparent)] text-[var(--warning-text)]"
    : "bg-[var(--surface-3)] text-[var(--dim)]";

  return (
    <DarkPanel kicker="Building intelligence graph · design change impact engine"
      title="Change any component. See everything it touches — before it moves."
      sub="Rooms, walls, doors, windows, slabs, columns, services and materials: the engine calculates geometry from this project's record, prices only from recorded BOQ rates, flags what needs a named specialist, and raises a proposal for approval. Approved budgets, issued drawings and the model itself are never silently modified.">
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!target) { setError("Pick the room or component to change first."); return; }
          if (!toValue.trim()) { setError("Give the proposed new value — a change of nothing has no impact to report."); return; }
          if (fromValue.trim() && fromValue.trim() === toValue.trim()) {
            setError("The proposed value equals the current value. Change something to see its impact.");
            return;
          }
          simulate.mutate();
        }}>
        <DarkField label="Component or room">
          <select aria-label="Component or room to change" value={target} className={darkInput}
            onChange={(e) => pickTarget(e.target.value)}>
            <option value="">Pick a recorded component or room…</option>
            {rooms.length > 0 && (
              <optgroup label="Rooms / spaces">
                {rooms.map((r) => (
                  <option key={`room-${r.id}`} value={`room:${r.id}`}>
                    {r.name} — {r.width} × {r.length} m · floor {r.floor}
                  </option>
                ))}
              </optgroup>
            )}
            {elements.length > 0 && (
              <optgroup label="Model elements">
                {elements.map((el) => (
                  <option key={`element-${el.id}`} value={`element:${el.id}`}>
                    {el.reference ? `${el.reference} · ` : ""}{el.name} ({kindOf(el.elementType, el.discipline).toLowerCase()} · {el.discipline})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </DarkField>
        <DarkField label="Property to change">
          <select aria-label="Property to change" value={field} className={darkInput}
            onChange={(e) => pickField(e.target.value)} disabled={!target}>
            {options.map((o) => (
              <option key={o.field} value={o.field}>{o.label}{o.unit ? ` (${o.unit})` : ""}</option>
            ))}
          </select>
        </DarkField>
        <div className="grid grid-cols-2 gap-2">
          <DarkField label={`From${option.unit ? ` (${option.unit})` : ""}`}>
            <input {...FIELDS.simulateElementChange.fromValue} aria-label="Current value" value={fromValue} onChange={(e) => setFromValue(e.target.value)}
              placeholder="Recorded value" className={darkInput} />
          </DarkField>
          <DarkField label={`To${option.unit ? ` (${option.unit})` : ""}`}>
            <input {...FIELDS.simulateElementChange.toValue} aria-label="Proposed value" value={toValue} onChange={(e) => setToValue(e.target.value)}
              placeholder="Proposed value" className={darkInput} />
          </DarkField>
        </div>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
          <button type="submit" disabled={simulate.isPending || !target} className={`${toolPrimaryBtn} min-h-11 flex-1 text-sm`}>
            {simulate.isPending ? "Tracing consequences…" : "Run impact report"}
          </button>
          <button type="button" className={`${darkBtn} min-h-11`} onClick={() => goTab("system")}>
            Building Intelligence Graph
          </button>
          <button type="button" className={`${darkBtn} min-h-11`} onClick={() => goTab("engineering")}>
            BIM Explorer
          </button>
        </div>
      </form>
      <ErrorLine error={error} />
      {elements.length === 0 && rooms.length === 0 && (
        <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
          No rooms or elements are recorded yet. Draw the plan in Studio and record walls, doors,
          windows, slabs, columns and services in the BIM Explorer — with geometry, material,
          fire/thermal/acoustic values and unit cost — and the graph traces every change through
          quantities, cost, drawings, programme and the Twin.
        </p>
      )}

      {report && (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-3">
            <AppIcon name="inspector" className="h-6 w-6 text-[var(--accent-soft)]" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[var(--accent-soft)]">Impact report</p>
              <p className="text-lg font-bold leading-tight">{report.title}</p>
              <p className="text-xs text-[var(--dim)]">
                {report.costImpact != null
                  ? <>Priced impact <strong className="text-[var(--text)]">{report.currency} {report.costImpact.toLocaleString("en-US", { maximumFractionDigits: 0 })}</strong> from recorded rates · </>
                  : "Cost not priceable from recorded rates yet · "}
                Nothing has been modified.
              </p>
            </div>
          </div>
          <div className="mt-3 grid items-start gap-2.5 lg:grid-cols-2">
            {report.sections.map((s) => (
              <article key={s.area} className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold">{s.area}</h4>
                  <span className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide ${stateChip(s.state)}`}>
                    {s.state === "calculated" ? "CALCULATED" : s.state === "needs_review" ? "SPECIALIST REVIEW" : "NOT RECORDED"}
                  </span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {s.lines.map((line) => (
                    <li key={line} className="flex gap-2 text-[13px] leading-relaxed text-[var(--dim)]">
                      <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rotate-45 bg-[var(--accent)]" aria-hidden />
                      {line}
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={() => goTab(s.division)}
                  className="mt-2 min-h-8 font-mono text-[11px] font-bold tracking-wide text-[var(--accent-soft)]">
                  OPEN {DIVISIONS.find((d) => d.id === s.division)?.name.toUpperCase() ?? s.division.toUpperCase()} →
                </button>
              </article>
            ))}
          </div>
          <ul className="mt-3 space-y-1">
            {report.assumptions.map((a) => (
              <li key={a} className="text-[13px] leading-relaxed text-[var(--dim)]">Assumption — {a}</li>
            ))}
          </ul>
          {proposed ? (
            <p className="mt-4 rounded-md border border-[color-mix(in_srgb,var(--success)_35%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-4 py-3 text-sm leading-relaxed" role="status">
              <strong className="text-[var(--success)]">Change proposal raised.</strong>{" "}
              It is in the register below, the approval register, the Decision Register and the
              impact trail — architecture, engineering, quantities, construction, the client and
              the Twin each have a named review waiting. The component itself has not moved.
            </p>
          ) : (
            <div className="mt-4 grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_140px_auto]">
              <DarkField label="Request approval from">
                <input {...FIELDS.proposeChange.requestedFrom} aria-label="Request approval from" value={requestedFrom}
                  onChange={(e) => setRequestedFrom(e.target.value)}
                  placeholder="Named architect / client" className={darkInput} />
              </DarkField>
              <DarkField label="Days impact (if known)">
                <input {...FIELDS.proposeChange.daysImpact} aria-label="Days impact if known" inputMode="numeric" value={daysImpact}
                  onChange={(e) => setDaysImpact(e.target.value)} placeholder="—" className={darkInput} />
              </DarkField>
              <button type="button" disabled={propose.isPending}
                onClick={() => propose.mutate()} className={`${toolPrimaryBtn} min-h-11 text-sm`}>
                {propose.isPending ? "Raising…" : "Propose change — change nothing yet"}
              </button>
            </div>
          )}
        </div>
      )}

      <ProposalRegister c={c} currency={p.currency} refresh={refresh} />
    </DarkPanel>
  );
}

function ProposalRegister({ c, currency, refresh }: {
  c: Connected; currency: string; refresh: () => void;
}) {
  const proposals = c.changeProposals;
  if (!proposals.length)
    return (
      <p className="mt-5 border-t border-[var(--border)] pt-4 text-sm leading-relaxed text-[var(--dim)]">
        No change proposals yet. Run an impact report above and propose the change — it lands here
        with its report attached, waiting for a named approver.
      </p>
    );
  return (
    <div className="mt-5 border-t border-[var(--border)] pt-4">
      <p className="text-xs font-semibold text-[var(--accent-soft)]">
        CHANGE PROPOSAL REGISTER · {proposals.filter((x) => x.status === "pending").length} PENDING
      </p>
      <ul className="mt-3 space-y-2.5">
        {proposals.map((proposal) => (
          <ProposalRow key={proposal.id} proposal={proposal} currency={currency} refresh={refresh} />
        ))}
      </ul>
    </div>
  );
}

function ProposalRow({ proposal, currency, refresh }: {
  proposal: Proposal; currency: string; refresh: () => void;
}) {
  const [decidedBy, setDecidedBy] = useState(proposal.requestedFrom);
  const [notes, setNotes] = useState("");
  const [showImpact, setShowImpact] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const decide = useMutation({
    mutationFn: (decision: "approved" | "rejected" | "applied") =>
      api.decideChangeProposal({
        id: proposal.id, decision,
        decidedBy: decidedBy.trim(), decisionNotes: notes.trim(),
      }),
    onSuccess: (r) => { setMessage(r.note); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that decision.")),
  });
  const submit = (decision: "approved" | "rejected" | "applied") => {
    if (!decidedBy.trim()) {
      setError("Name the person deciding — anonymous approvals don't move a design.");
      return;
    }
    decide.mutate(decision);
  };
  let impactSections: SimReport["sections"] = [];
  try { impactSections = JSON.parse(proposal.impactSummary) as SimReport["sections"]; }
  catch { impactSections = []; }
  const chipCls =
    proposal.status === "pending" ? "bg-[color-mix(in_srgb,var(--amber)_16%,transparent)] text-[var(--warning-text)]"
    : proposal.status === "applied" ? "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]"
    : proposal.status === "approved" ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-soft)]"
    : "bg-[var(--surface-3)] text-[var(--dim)]";
  return (
    <li className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-4 py-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-bold leading-snug">{proposal.title}</p>
          <p className="mt-0.5 font-mono text-[11px] tracking-wide text-[var(--dim)]">
            {fmtDate(proposal.createdAt.slice(0, 10)).toUpperCase()} · PROPOSED BY {proposal.proposedBy.toUpperCase()}
            {proposal.requestedFrom ? ` · WAITING ON ${proposal.requestedFrom.toUpperCase()}` : ""}
            {proposal.costImpact != null ? ` · ${currency} ${proposal.costImpact.toLocaleString("en-US", { maximumFractionDigits: 0 })}` : ""}
            {proposal.daysImpact != null ? ` · ${proposal.daysImpact} DAYS` : ""}
          </p>
          {proposal.decidedBy && (
            <p className="mt-1 text-xs text-[var(--dim)]">
              {proposal.status} by <strong className="text-[var(--text)]">{proposal.decidedBy}</strong>
              {proposal.decidedAt ? ` · ${fmtDate(proposal.decidedAt.slice(0, 10))}` : ""}
              {proposal.decisionNotes ? ` · “${proposal.decisionNotes}”` : ""}
            </p>
          )}
        </div>
        <span className={`rounded px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide ${chipCls}`}>
          {proposal.status.toUpperCase()}
        </span>
      </div>
      {impactSections.length > 0 && (
        <>
          <button type="button" onClick={() => setShowImpact(!showImpact)}
            className="mt-2 min-h-8 font-mono text-[11px] font-bold tracking-wide text-[var(--accent-soft)]">
            {showImpact ? "Hide impact report" : "View impact report"}
          </button>
          {showImpact && (
            <div className="mt-2 grid items-start gap-2 lg:grid-cols-2">
              {impactSections.map((s) => (
                <article key={s.area} className="rounded-md bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] px-3.5 py-2.5">
                  <h5 className="text-[13px] font-bold">{s.area}</h5>
                  <ul className="mt-1 space-y-1">
                    {s.lines.map((line) => (
                      <li key={line} className="text-[13px] leading-relaxed text-[var(--dim)]">{line}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          )}
        </>
      )}
      {(proposal.status === "pending" || proposal.status === "approved") && (
        <form className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)_auto]"
          onSubmit={(e) => { e.preventDefault(); submit(proposal.status === "pending" ? "approved" : "applied"); }}>
          <DarkField label="Decided by (named person)">
            <input {...FIELDS.decideChangeProposal.decidedBy} aria-label={`Who decides ${proposal.title}`} value={decidedBy}
              onChange={(e) => setDecidedBy(e.target.value)} placeholder="Full name" className={darkInput} />
          </DarkField>
          <DarkField label="Decision note (optional)">
            <input {...FIELDS.decideChangeProposal.decisionNotes} aria-label={`Decision note for ${proposal.title}`} value={notes}
              onChange={(e) => setNotes(e.target.value)} placeholder="Why, and any conditions" className={darkInput} />
          </DarkField>
          <div className="flex flex-wrap items-end gap-2">
            {proposal.status === "pending" ? (
              <>
                <button type="submit" disabled={decide.isPending} className={`${toolPrimaryBtn} min-h-11 text-sm`}>
                  Approve
                </button>
                <button type="button" disabled={decide.isPending} onClick={() => submit("applied")}
                  className={`${darkBtn} min-h-11 text-sm`}>
                  Approve &amp; apply
                </button>
                <button type="button" disabled={decide.isPending} onClick={() => submit("rejected")}
                  className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_40%,transparent)] px-3.5 text-sm font-bold text-[var(--danger-soft)]">
                  Reject
                </button>
              </>
            ) : (
              <button type="submit" disabled={decide.isPending} className={`${toolPrimaryBtn} min-h-11 text-sm`}>
                Apply to the model
              </button>
            )}
          </div>
        </form>
      )}
      {message && <p className="mt-2 text-sm leading-relaxed text-[var(--success)]" role="status">{message}</p>}
      <ErrorLine error={error} />
    </li>
  );
}
/* ---------------- 18-step journey ---------------- */

function Journey({ c, goTab }: { c: Connected; goTab: (t: string) => void }) {
  const done = c.journey.filter((j) => j.done).length;
  return (
    <DarkPanel kicker="Lifecycle journey · 18 steps"
      title={`${done} of 18 steps evidenced on this record`}
sub="The fourteen lifecycle stages, checked end-to-end in eighteen connected steps from land to Twin. Each step shows its evidence or what is still missing. Tap a step to open where its evidence lives.">
      <ol className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
        {c.journey.map((j) => (
          <li key={j.step}>
            <button type="button" onClick={() => goTab(j.tab)}
              className={`flex min-h-[64px] w-full items-start gap-2.5 rounded-md border px-3 py-2.5 text-left ${
                j.done ? "border-[color-mix(in_srgb,var(--success)_30%,transparent)] bg-[color-mix(in_srgb,var(--success)_6%,transparent)]" : "border-[var(--border)] bg-[var(--surface-3)] hover:border-[color-mix(in_srgb,var(--accent)_50%,transparent)]"}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold ${
                j.done ? "bg-[var(--success)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                {j.done ? "✓" : j.step}
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold leading-tight">{j.title}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-[var(--dim)]">{j.evidence}</span>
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

const chip = (tone: string) => `rounded px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide ${tone}`;

function Decisions({ c, projectId, refresh }: { c: Connected; projectId: number; refresh: () => void }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Decision | null>(null);
  const [form, setForm] = useState({ title: "", context: "", decision: "", rationale: "", division: "intelligence", status: "proposed" as Decision["status"], decidedBy: "", responsiblePerson: "", relatedDocuments: "", consequences: "" });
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
    setForm(d ? { title: d.title, context: d.context, decision: d.decision, rationale: d.rationale, division: d.division, status: d.status, decidedBy: d.decidedBy, responsiblePerson: d.responsiblePerson, relatedDocuments: d.relatedDocuments, consequences: d.consequences }
      : { title: "", context: "", decision: "", rationale: "", division: "intelligence", status: "proposed", decidedBy: "", responsiblePerson: "", relatedDocuments: "", consequences: "" });
    setOpen(true);
  };
  const tone = (s: Decision["status"]) =>
    s === "approved" ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]"
    : s === "rejected" ? "bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger-soft)]"
    : s === "superseded" ? "bg-[var(--surface-3)] text-[var(--dim)]"
    : "bg-[color-mix(in_srgb,var(--amber)_16%,transparent)] text-[var(--warning-text)]";
  return (
    <RegisterShell kicker="Decision register" title="Why choices were made, preserved"
      sub="Thousands of decisions shape a building. Each one keeps its context, reasoning and named approver — agents respect approved decisions and flag conflicts."
      action={<button type="button" className={toolPrimaryBtn} onClick={() => start(null)}>Record decision</button>}>
      {open && (
        <form className="mb-4 grid gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] p-3.5"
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
          <div className="grid gap-2 sm:grid-cols-2">
            <DarkField label="Person responsible for carrying it out">
              <input {...FIELDS.saveDecision.responsiblePerson} aria-label="Person responsible" value={form.responsiblePerson} onChange={(e) => setForm({ ...form, responsiblePerson: e.target.value })} className={darkInput} />
            </DarkField>
            <DarkField label="Related documents (numbers / titles)">
              <input {...FIELDS.saveDecision.relatedDocuments} aria-label="Related documents" value={form.relatedDocuments} onChange={(e) => setForm({ ...form, relatedDocuments: e.target.value })} className={darkInput} placeholder="e.g. DOC-0003 structural report V2" />
            </DarkField>
          </div>
          <DarkField label="Consequences — what follows from this decision">
            <textarea {...FIELDS.saveDecision.consequences} aria-label="Decision consequences" rows={2} value={form.consequences} onChange={(e) => setForm({ ...form, consequences: e.target.value })} className={darkInput} />
          </DarkField>
          <ErrorLine error={error} />
          <div className="flex gap-2">
            <button type="submit" disabled={save.isPending} className={toolPrimaryBtn}>{save.isPending ? "Saving…" : "Save decision"}</button>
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
        <ul className="divide-y divide-[var(--border)]">
          {c.decisions.map((d) => (
            <li key={d.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 font-bold leading-snug">{d.title}</p>
                <span className={chip(tone(d.status))}>{d.status.toUpperCase()}</span>
              </div>
              {d.decision && <p className="mt-1 text-sm leading-relaxed text-[var(--text)]">{d.decision}</p>}
              {d.rationale && <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]"><span className="font-semibold text-[var(--dim)]">Why:</span> {d.rationale}</p>}
              {d.context && <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{d.context}</p>}
              {d.consequences && <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]"><span className="font-semibold">Consequences:</span> {d.consequences}</p>}
              <p className="mt-1.5 text-xs font-semibold text-[var(--dim)]">
                {DIVISIONS.find((x) => x.id === d.division)?.name ?? d.division}
                {d.decidedBy ? ` · decided by ${d.decidedBy}` : " · awaiting a named approver"}
                {d.responsiblePerson ? ` · responsible: ${d.responsiblePerson}` : " · no responsible person recorded"}
                {d.relatedDocuments ? ` · documents: ${d.relatedDocuments}` : ""}
                {d.decidedAt ? ` · ${fmtDate(d.decidedAt.slice(0, 10))}` : ""}
              </p>
              <div className="mt-1.5 flex gap-2">
                <button type="button" className="min-h-8 text-xs font-bold text-[var(--accent-soft)]" onClick={() => start(d)}>Edit</button>
                <button type="button" className="min-h-8 text-xs font-bold text-[var(--danger-soft)]" onClick={() => remove.mutate(d.id)}>Remove</button>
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
  const [form, setForm] = useState({ title: "", category: "budget" as Risk["category"], likelihood: 3, impact: 3, owner: "", explanation: "", mitigation: "", division: "intelligence", status: "open" as Risk["status"], reviewDate: "" });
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
    setForm(r ? { title: r.title, category: r.category, likelihood: r.likelihood, impact: r.impact, owner: r.owner, explanation: r.explanation, mitigation: r.mitigation, division: r.division, status: r.status, reviewDate: r.reviewDate ?? "" }
      : { title: "", category: "budget", likelihood: 3, impact: 3, owner: "", explanation: "", mitigation: "", division: "intelligence", status: "open", reviewDate: "" });
    setOpen(true);
  };
  const scoreTone = (score: number) =>
    score >= 15 ? "bg-[var(--danger)] text-white" : score >= 8 ? "bg-[var(--amber)] text-[var(--on-accent)]" : "bg-[color-mix(in_srgb,var(--success)_20%,transparent)] text-[var(--success)]";
  return (
    <RegisterShell kicker="Project risk intelligence" title="Budget, schedule, design, procurement, material, site, quality and compliance risk — owned"
      sub="Likelihood × impact, a named owner, an explanation and a recommended action. The score is a recorded judgement aid, not a prediction. High open risks surface in the Command Centre, validation and every agent automatically."
      action={<button type="button" className={toolPrimaryBtn} onClick={() => start(null)}>Record risk</button>}>
      {/* 5×5 exposure grid */}
      <div className="mb-4 grid grid-cols-[auto_repeat(5,1fr)] items-center gap-1" role="img"
        aria-label={`Risk exposure grid. ${c.risks.filter((r) => r.status === "open").length} open risks.`}>
        <span className="font-mono text-[11px] text-[var(--dim)]">L\I</span>
        {[1, 2, 3, 4, 5].map((i) => <span key={i} className="text-center font-mono text-[11px] text-[var(--dim)]">{i}</span>)}
        {[5, 4, 3, 2, 1].map((l) => (
          <Fragment key={l}>
            <span key={`l${l}`} className="font-mono text-[11px] text-[var(--dim)]">{l}</span>
            {[1, 2, 3, 4, 5].map((i) => {
              const count = c.risks.filter((r) => r.status === "open" && r.likelihood === l && r.impact === i).length;
              const score = l * i;
              return (
                <span key={`${l}-${i}`} title={`Likelihood ${l}, impact ${i}: ${count} open`}
                  className={`flex h-7 items-center justify-center rounded font-mono text-[11px] font-bold ${
                    count ? scoreTone(score) : score >= 15 ? "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] text-[var(--danger-soft)]/40" : score >= 8 ? "bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] text-[color-mix(in_srgb,var(--warning-text)_40%,transparent)]" : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>
                  {count || "·"}
                </span>
              );
            })}
          </Fragment>
        ))}
      </div>
      {open && (
        <form className="mb-4 grid gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] p-3.5"
          onSubmit={(e) => { e.preventDefault(); if (!form.title.trim()) { setError("Name the risk."); return; } save.mutate(); }}>
          <DarkField label="Risk">
            <input {...FIELDS.saveRisk.title} aria-label="Risk title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={darkInput} placeholder="e.g. Roofing delivery slips into the rains" />
          </DarkField>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <DarkField label="Category">
              <select aria-label="Risk category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as Risk["category"] })} className={darkInput}>
                {["budget", "schedule", "design", "procurement", "material", "site", "quality", "compliance", "technical", "financial", "operational"].map((x) => <option key={x} value={x}>{x[0]!.toUpperCase() + x.slice(1)}</option>)}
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
          <DarkField label="Explanation — why this risk exists and what drives the score">
            <textarea {...FIELDS.saveRisk.explanation} aria-label="Risk explanation" rows={2} value={form.explanation} onChange={(e) => setForm({ ...form, explanation: e.target.value })} className={darkInput} />
          </DarkField>
          <DarkField label="Recommended action">
            <textarea {...FIELDS.saveRisk.mitigation} aria-label="Risk recommended action" rows={2} value={form.mitigation} onChange={(e) => setForm({ ...form, mitigation: e.target.value })} className={darkInput} />
          </DarkField>
          <p className="text-[11px] leading-relaxed text-[var(--dim)]">
            Score basis: likelihood {form.likelihood}/5 × impact {form.impact}/5 = {form.likelihood * form.impact}.
            A recorded judgement aid — not a prediction, probability or certified assessment.
          </p>
          <ErrorLine error={error} />
          <div className="flex gap-2">
            <button type="submit" disabled={save.isPending} className={toolPrimaryBtn}>{save.isPending ? "Saving…" : "Save risk"}</button>
            <button type="button" className={darkBtn} onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      )}
      {!open && <ErrorLine error={error} />}
      {c.risks.length === 0 ? (
        <DarkEmpty title="No risks recorded">
          Every real project has them. Recording the first three — budget, schedule, material —
          with owners and explanations is what turns worry into management.
        </DarkEmpty>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {c.risks.map((r) => (
            <li key={r.id} className="flex gap-3 py-3">
              <span className={`flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded font-mono ${scoreTone(r.score)}`}>
                <span className="text-sm font-extrabold leading-none">{r.score}</span>
                <span className="text-[11px] font-bold">{r.likelihood}×{r.impact}</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-snug">{r.title}</p>
                {r.explanation && <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]"><span className="font-semibold">Why:</span> {r.explanation}</p>}
                {r.mitigation && <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]"><span className="font-semibold">Recommended action:</span> {r.mitigation}</p>}
                <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
                  {r.category} · {r.status} · {r.owner ? `owner ${r.owner}` : "NO OWNER"}
                  {r.reviewDate ? ` · review ${fmtDate(r.reviewDate)}` : ""}
                </p>
                <details className="mt-1.5">
                  <summary className="min-h-8 cursor-pointer font-mono text-[11px] font-bold text-[var(--accent-soft)]">Score basis & limitations</summary>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12px] leading-relaxed text-[var(--dim)]">
                    {r.scoreFactors.map((f) => <li key={f}>{f}</li>)}
                  </ul>
                  <p className="mt-1 text-[12px] leading-relaxed text-[var(--dim)]">{r.scoreLimitation}</p>
                </details>
                <div className="mt-1 flex gap-2">
                  <button type="button" className="min-h-8 text-xs font-bold text-[var(--accent-soft)]" onClick={() => start(r)}>Edit</button>
                  <button type="button" className="min-h-8 text-xs font-bold text-[var(--danger-soft)]" onClick={() => remove.mutate(r.id)}>Remove</button>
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
    s === "verified" ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]"
    : s === "superseded" ? "bg-[var(--surface-3)] text-[var(--dim)]"
    : "bg-[color-mix(in_srgb,var(--amber)_16%,transparent)] text-[var(--warning-text)]";
  const matching = c.standards.filter((s) => s.matchesProject);
  return (
    <DarkPanel kicker="Global built environment intelligence"
      title={`${p.jurisdiction ? `${p.jurisdiction}, ` : ""}${p.country || "Country not recorded"} — ${p.currency} · ${p.unitSystem}`}
      sub="Each project reasons with its own country/jurisdiction context — for example Lagos with Nigerian context or Berlin with German, never borrowed blindly. Standards enter the library only from a named, dated source you record — ARCHSPHERE shows which version was used and where uncertainty remains, and never claims compliance because an agent said so."
      action={<button type="button" className={toolPrimaryBtn} onClick={() => start(null)}>Record a standard</button>}>
      <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] lg:grid-cols-4">
        {([
          ["Country", p.country || "Not recorded"],
          ["Jurisdiction", p.jurisdiction || "Not recorded — add in Project details"],
          ["Currency & units", `${p.currency} · ${p.unitSystem}`],
          ["Standards for this country", `${matching.length} on file · ${matching.filter((s) => s.status === "verified").length} verified`],
        ] as [string, string][]).map(([k, v]) => (
          <div key={k} className="bg-[var(--surface-2)] px-3 py-2.5">
            <dt className="text-[11px] font-semibold text-[var(--dim)]">{k}</dt>
            <dd className="mt-0.5 text-sm font-bold leading-snug text-[var(--text)]">{v}</dd>
          </div>
        ))}
      </dl>
      {open && (
        <form className="mb-4 grid gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] p-3.5"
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
            <button type="submit" disabled={save.isPending} className={toolPrimaryBtn}>{save.isPending ? "Saving…" : "Save to library"}</button>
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
        <ul className="divide-y divide-[var(--border)]">
          {c.standards.map((s) => (
            <li key={s.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 font-bold leading-snug">{s.title}</p>
                {s.matchesProject && <span className={chip("bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-soft)]")}>This project</span>}
                <span className={chip(tone(s.status))}>{s.status.replace("_", " ").toUpperCase()}</span>
              </div>
              <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
                {[s.country, s.jurisdiction, s.reference, s.version ? `version ${s.version}` : ""].filter(Boolean).join(" · ")}
              </p>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                Source: {s.source || "not recorded"}{s.sourceDate ? ` · ${fmtDate(s.sourceDate)}` : " · no date"}
                {s.notes ? ` — ${s.notes}` : ""}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-3">
                {s.sourceUrl && (
                  <a href={s.sourceUrl} target="_blank" rel="noreferrer"
                    className="flex min-h-8 items-center font-mono text-[11px] font-bold text-[var(--accent-soft)]">Open source ↗</a>
                )}
                <button type="button" className="min-h-8 text-xs font-bold text-[var(--accent-soft)]" onClick={() => start(s)}>Edit</button>
                <button type="button" className="min-h-8 text-xs font-bold text-[var(--danger-soft)]" onClick={() => remove.mutate(s.id)}>Remove</button>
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
    s === "approved" ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]"
    : s === "rejected" || s === "resubmit" ? "bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger-soft)]"
    : s === "draft" ? "bg-[var(--surface-3)] text-[var(--dim)]"
    : "bg-[color-mix(in_srgb,var(--amber)_16%,transparent)] text-[var(--warning-text)]";
  return (
    <DarkPanel kicker="Central document & submittal control" title="Submittals — materials and shop drawings"
      sub="Nothing is ordered or built from an unapproved submittal. Awaiting reviews appear in Upcoming Actions with their reviewer and due date."
      action={<button type="button" className={toolPrimaryBtn} onClick={() => start(null)}>New submittal</button>}>
      {open && (
        <form className="mb-4 grid gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] p-3.5"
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
            <button type="submit" disabled={save.isPending} className={toolPrimaryBtn}>{save.isPending ? "Saving…" : "Save submittal"}</button>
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
        <ul className="divide-y divide-[var(--border)]">
          {c.submittals.map((s) => (
            <li key={s.id} className="py-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 font-bold leading-snug">{s.title}</p>
                <span className={chip(tone(s.status))}>{s.status.replace("_", " ").toUpperCase()}</span>
              </div>
              <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
                {[s.specSection, s.submittedBy ? `from ${s.submittedBy}` : "", s.reviewer ? `reviewer ${s.reviewer}` : "no reviewer",
                  s.dueDate ? `due ${fmtDate(s.dueDate)}` : ""].filter(Boolean).join(" · ")}
              </p>
              {s.notes && <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{s.notes}</p>}
              <div className="mt-1 flex gap-2">
                <button type="button" className="min-h-8 text-xs font-bold text-[var(--accent-soft)]" onClick={() => start(s)}>Edit</button>
                <button type="button" className="min-h-8 text-xs font-bold text-[var(--danger-soft)]" onClick={() => remove.mutate(s.id)}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DarkPanel>
  );
}

/* ---------------- Project Intelligence Timeline ---------------- */

const TIMELINE_DIVISIONS = [
  ["all", "All divisions"], ["site", "Site"], ["studio", "Studio"],
  ["engineering", "Engineering"], ["build", "Build"], ["connect", "Connect"],
  ["twin", "Twin"], ["intelligence", "Intelligence"],
] as const;

function Timeline({ c, goTab }: { c: Connected; goTab: (t: string) => void }) {
  const [division, setDivision] = useState<string>("all");
  const [kind, setKind] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(40);
  const kinds = [...new Set(c.timeline.map((t) => t.kind))].sort();
  const q = search.trim().toLowerCase();
  const filtered = c.timeline.filter((t) =>
    (division === "all" || t.division === division) &&
    (kind === "all" || t.kind === kind) &&
    (!q || [t.title, t.detail, t.actor, t.entity, t.previousValue, t.newValue]
      .join(" ").toLowerCase().includes(q)));
  const visible = filtered.slice(0, shown);
  const approvalChip = (status: string) =>
    status === "approved" || status === "applied" ? "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]"
    : status === "pending" ? "bg-[color-mix(in_srgb,var(--amber)_16%,transparent)] text-[var(--warning-text)]"
    : status === "rejected" ? "bg-[color-mix(in_srgb,var(--danger)_16%,transparent)] text-[var(--danger-soft)]"
    : "bg-[var(--surface-3)] text-[var(--dim)]";
  return (
    <DarkPanel kicker="Project intelligence timeline"
      title="The project's history — who did what, when, and what it replaced"
      sub="Project creation, design changes, document uploads and revisions, AI reports, engineering reviews, approvals, budget changes, procurement, construction progress, inspections and handover — one ordered record from the shared project data.">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_180px]">
        <input aria-label="Search the timeline" value={search} onChange={(e) => { setSearch(e.target.value); setShown(40); }}
          placeholder="Search what happened, who, which element…" className={darkInput} />
        <select aria-label="Filter timeline by division" value={division} className={darkInput}
          onChange={(e) => { setDivision(e.target.value); setShown(40); }}>
          {TIMELINE_DIVISIONS.map(([id, label]) => (
            <option key={id} value={id}>{label}</option>
          ))}
        </select>
        <select aria-label="Filter timeline by kind" value={kind} className={darkInput}
          onChange={(e) => { setKind(e.target.value); setShown(40); }}>
          <option value="all">All event kinds</option>
          {kinds.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
      </div>
      <p className="mt-2 font-mono text-[11px] tracking-wide text-[var(--dim)]">
        SHOWING {visible.length} OF {filtered.length} ENTRIES{c.timeline.length >= 160 ? " · LATEST 160 EVENTS LOADED" : ""}
      </p>
      {filtered.length === 0 ? (
        <DarkEmpty title="Nothing matches that filter">
          The timeline fills itself as the project moves: create a design, upload a document,
          propose a change, approve a valuation — each lands here with its author and what it replaced.
        </DarkEmpty>
      ) : (
        <ol className="mt-3">
          {visible.map((t, i) => (
            <li key={`${t.date}-${t.kind}-${i}`} className="relative flex gap-3.5 pb-4 last:pb-0">
              <span className="relative flex w-5 shrink-0 justify-center" aria-hidden>
                <span className="mt-1.5 h-2.5 w-2.5 rotate-45 bg-[var(--accent)]" />
                {i < visible.length - 1 && <span className="absolute bottom-[-4px] top-5 w-px bg-[var(--surface-3)]" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-sm font-bold leading-snug">{t.title}</p>
                  <span className="rounded bg-[var(--surface-3)] px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">
                    {t.division.toUpperCase()}
                  </span>
                  {t.approvalStatus && (
                    <span className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wide ${approvalChip(t.approvalStatus)}`}>
                      {t.approvalStatus.toUpperCase()}
                    </span>
                  )}
                </div>
                <p className="font-mono text-[11px] tracking-wide text-[var(--dim)]">
                  {fmtDate(t.date.slice(0, 10)).toUpperCase()} · {t.kind.toUpperCase()} · {t.actor.toUpperCase()}
                  {t.entity ? ` · ${t.entity.toUpperCase()}` : ""}
                </p>
                {t.detail && <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">{t.detail}</p>}
                {(t.previousValue || t.newValue) && (
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px]">
                    {t.previousValue && (
                      <span className="rounded bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-2 py-0.5 text-[var(--danger-soft)] line-through decoration-red-300/50">
                        {t.previousValue}
                      </span>
                    )}
                    {t.previousValue && t.newValue && <span className="text-[var(--accent)]" aria-hidden>→</span>}
                    {t.newValue && (
                      <span className="rounded bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-2 py-0.5 font-semibold text-[var(--success)]">
                        {t.newValue}
                      </span>
                    )}
                  </p>
                )}
                <button type="button" onClick={() => goTab(t.tab)}
                  className="mt-1 min-h-7 font-mono text-[11px] font-bold tracking-wide text-[var(--accent-soft)]">Open →</button>
              </div>
            </li>
          ))}
        </ol>
      )}
      {filtered.length > shown && (
        <button type="button" onClick={() => setShown(shown + 60)}
          className={`${darkBtn} mt-3 min-h-11 w-full text-sm`}>
          Show more history ({filtered.length - shown} older entries)
        </button>
      )}
    </DarkPanel>
  );
}