/**
 * Preliminary 2D frame analysis — a real direct-stiffness solver on the
 * server (linear-elastic, 3 DOF per node), with the frame defined here
 * from templates you can edit. Every number is traceable: the method,
 * the assumptions and the equilibrium self-check are shown with the
 * results, and the run is stored with its inputs.
 *
 * This is PRELIMINARY ONLY — first-order, no buckling, no dynamic or
 * seismic actions — and is never presented as certified engineering.
 * A run saved as a calculation sheet is a draft until a named person
 * checks it.
 */
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import type { Detail } from "./analysis";
import { ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";

type Frame = Parameters<typeof api.runFrameAnalysis>[0]["frame"];
type FrameResult = Awaited<ReturnType<typeof api.runFrameAnalysis>>["results"];

type TemplateId = "ss-udl" | "cantilever" | "two-span" | "portal" | "propped" | "three-span" | "truss";
const TEMPLATES: { id: TemplateId; name: string; blurb: string }[] = [
  { id: "ss-udl", name: "Simply supported beam — UDL", blurb: "One span, pin at the left, roller at the right, uniform load. The textbook case — reactions wL/2, midspan moment wL²/8." },
  { id: "cantilever", name: "Cantilever — tip load", blurb: "Fixed at the wall, free at the tip, a downward point load at the tip. Fixed-end moment PL, tip deflection PL³/3EI." },
  { id: "two-span", name: "Two-span continuous beam — UDL", blurb: "Two equal spans over three supports, uniform load on both. The middle support carries more than half — the solver shows how much." },
  { id: "portal", name: "Portal frame — UDL + lateral load", blurb: "Two pinned columns and a beam, uniform load on the beam and a sideways push at the eaves. First-order only — no buckling check." },
  { id: "propped", name: "Propped cantilever — UDL", blurb: "Fixed at the wall, roller at the tip, uniform load. The prop carries 3wL/8 and the wall moment is wL²/8 — the solver shows both." },
  { id: "three-span", name: "Three-span continuous beam — UDL", blurb: "Three equal spans over four supports, uniform load on all. The interior supports carry the most; the envelope shows the worst span." },
  { id: "truss", name: "Triangular truss — apex load", blurb: "Two rafters, a tie and a king post under a downward apex load. A rigid-jointed idealisation of a truss — member axial forces are indicative; a pin-jointed truss model is not in this solver." },
];

/** Members that carry the UDL in each beam template. */
function udlMembers(t: TemplateId): string[] {
  if (t === "ss-udl" || t === "propped") return ["AB"];
  if (t === "two-span") return ["AB", "BC"];
  if (t === "three-span") return ["AB", "BC", "CD"];
  return [];
}

const BEAM_TEMPLATES: TemplateId[] = ["ss-udl", "two-span", "three-span", "propped"];

const SECTION_PRESETS: { name: string; eGpa: number; i: number; a: number; note: string }[] = [
  { name: "Concrete beam 225 × 450", eGpa: 25, i: 0.00171, a: 0.101, note: "C30/37, cracked section not allowed for — stiffness is the gross section" },
  { name: "Concrete column 300 × 300", eGpa: 25, i: 0.000675, a: 0.09, note: "C30/37 gross section" },
  { name: "Steel UB 305 × 165", eGpa: 200, i: 0.000099, a: 0.0054, note: "S275, major axis" },
  { name: "Timber beam 50 × 200", eGpa: 10, i: 0.0000333, a: 0.01, note: "C24, single member" },
];

function buildFrame(t: TemplateId, v: { span: number; height: number; w: number; live: number; p: number; lateral: number; eGpa: number; i: number; a: number }): Frame {
  const E = v.eGpa * 1e6; // GPa → kN/m²
  const I = v.i, A = v.a;
  const L = v.span, H = v.height;
  // Total UDL for a single run is dead + live; envelope runs pass 0
  // here and carry the loads as named cases instead.
  const total = v.w + v.live;
  const udl = (members: string[]) => total > 0 ? members.map((memberId) => ({ memberId, kind: "udl" as const, w: total })) : [];
  if (t === "ss-udl") return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: L, y: 0 }],
    members: [{ id: "AB", from: "A", to: "B", E, I, A }],
    supports: [{ nodeId: "A", type: "pin" }, { nodeId: "B", type: "rollerX" }],
    nodeLoads: [],
    memberLoads: udl(["AB"]),
  };
  if (t === "cantilever") return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: L, y: 0 }],
    members: [{ id: "AB", from: "A", to: "B", E, I, A }],
    supports: [{ nodeId: "A", type: "fixed" }],
    nodeLoads: [{ nodeId: "B", fy: -v.p }],
    memberLoads: [],
  };
  if (t === "two-span") return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: L, y: 0 }, { id: "C", x: 2 * L, y: 0 }],
    members: [
      { id: "AB", from: "A", to: "B", E, I, A },
      { id: "BC", from: "B", to: "C", E, I, A },
    ],
    supports: [
      { nodeId: "A", type: "pin" }, { nodeId: "B", type: "rollerX" }, { nodeId: "C", type: "rollerX" },
    ],
    nodeLoads: [],
    memberLoads: udl(["AB", "BC"]),
  };
  if (t === "propped") return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: L, y: 0 }],
    members: [{ id: "AB", from: "A", to: "B", E, I, A }],
    supports: [{ nodeId: "A", type: "fixed" }, { nodeId: "B", type: "rollerX" }],
    nodeLoads: [],
    memberLoads: udl(["AB"]),
  };
  if (t === "three-span") return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: L, y: 0 }, { id: "C", x: 2 * L, y: 0 }, { id: "D", x: 3 * L, y: 0 }],
    members: [
      { id: "AB", from: "A", to: "B", E, I, A },
      { id: "BC", from: "B", to: "C", E, I, A },
      { id: "CD", from: "C", to: "D", E, I, A },
    ],
    supports: [
      { nodeId: "A", type: "pin" }, { nodeId: "B", type: "rollerX" },
      { nodeId: "C", type: "rollerX" }, { nodeId: "D", type: "rollerX" },
    ],
    nodeLoads: [],
    memberLoads: udl(["AB", "BC", "CD"]),
  };
  if (t === "truss") return {
    nodes: [
      { id: "A", x: 0, y: 0 }, { id: "B", x: L, y: 0 },
      { id: "C", x: L / 2, y: H }, { id: "D", x: L / 2, y: 0 },
    ],
    members: [
      { id: "AD", from: "A", to: "D", E, I, A },
      { id: "DB", from: "D", to: "B", E, I, A },
      { id: "AC", from: "A", to: "C", E, I, A },
      { id: "BC", from: "B", to: "C", E, I, A },
      { id: "CD", from: "C", to: "D", E, I, A },
    ],
    supports: [{ nodeId: "A", type: "pin" }, { nodeId: "B", type: "rollerX" }],
    nodeLoads: [{ nodeId: "C", fy: -v.p }],
    memberLoads: [],
  };
  return {
    nodes: [{ id: "A", x: 0, y: 0 }, { id: "B", x: 0, y: H }, { id: "C", x: L, y: H }, { id: "D", x: L, y: 0 }],
    members: [
      { id: "AB", from: "A", to: "B", E, I, A },
      { id: "BC", from: "B", to: "C", E, I, A },
      { id: "CD", from: "C", to: "D", E, I, A },
    ],
    supports: [{ nodeId: "A", type: "pin" }, { nodeId: "D", type: "pin" }],
    nodeLoads: [{ nodeId: "B", fx: v.lateral }],
    // Portal takes the single UDL field only — the dead/live split is
    // a beam-template feature, not a portal one.
    memberLoads: v.w > 0 ? [{ memberId: "BC", kind: "udl" as const, w: v.w }] : [],
  };
}

const num = (x: number, d = 2) => x.toLocaleString("en-GB", { maximumFractionDigits: d, minimumFractionDigits: 0 });

type RunSummary = { maxDeflectionMm?: number; equilibrium?: { residualKN?: number } };
const parseRunSummary = (json: string): RunSummary | null => {
  try { return JSON.parse(json) as RunSummary; } catch { return null; }
};

export function FrameAnalysis({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const [template, setTemplate] = useState<TemplateId>("ss-udl");
  const [title, setTitle] = useState("");
  const [span, setSpan] = useState("5");
  const [height, setHeight] = useState("3.1");
  const [w, setW] = useState("10");
  const [liveW, setLiveW] = useState("5");
  const [envelopeOn, setEnvelopeOn] = useState(false);
  const [tipLoad, setTipLoad] = useState("20");
  const [lateral, setLateral] = useState("10");
  const [preset, setPreset] = useState(0);
  const [eGpa, setEGpa] = useState(String(SECTION_PRESETS[0]!.eGpa));
  const [iVal, setIVal] = useState(String(SECTION_PRESETS[0]!.i));
  const [aVal, setAVal] = useState(String(SECTION_PRESETS[0]!.a));
  const [saveSheet, setSaveSheet] = useState(true);
  const [checkedBy, setCheckedBy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [results, setResults] = useState<FrameResult | null>(null);
  const [envelope, setEnvelope] = useState<Awaited<ReturnType<typeof api.runFrameAnalysis>>["envelope"] | null>(null);
  const [resultTitle, setResultTitle] = useState("");
  const [memberId, setMemberId] = useState("");
  const def = TEMPLATES.find((t) => t.id === template)!;
  const isBeam = BEAM_TEMPLATES.includes(template);
  const runs = data.structuralRuns ?? [];

  const run = useMutation({
    mutationFn: () => {
      const v = {
        span: Math.max(0.5, Number(span) || 5), height: Math.max(0.5, Number(height) || 3.1),
        w: Number(w) || 0, live: Number(liveW) || 0, p: Number(tipLoad) || 0, lateral: Number(lateral) || 0,
        eGpa: Math.max(0.1, Number(eGpa) || 25), i: Math.max(1e-9, Number(iVal) || 0.001), a: Math.max(1e-6, Number(aVal) || 0.1),
      };
      const useEnvelope = envelopeOn && isBeam;
      const frame = useEnvelope ? buildFrame(template, { ...v, w: 0, live: 0 }) : buildFrame(template, v);
      const members = udlMembers(template);
      const loadCases = useEnvelope ? [
        { name: "Dead", nodeLoads: [] as never[], memberLoads: members.map((memberId) => ({ memberId, kind: "udl" as const, w: v.w })) },
        { name: "Live", nodeLoads: [] as never[], memberLoads: members.map((memberId) => ({ memberId, kind: "udl" as const, w: v.live })) },
      ] : [];
      const combinations = useEnvelope ? [
        { name: "ULS 1.35D + 1.5L", factors: { Dead: 1.35, Live: 1.5 } },
        { name: "SLS 1.0D + 1.0L", factors: { Dead: 1.0, Live: 1.0 } },
      ] : [];
      return api.runFrameAnalysis({
        projectId: p.id,
        title: title.trim() || `${def.name} — ${data.today}`,
        template: def.id,
        frame,
        loadCases,
        combinations,
        saveAsCalcSheet: saveSheet,
        checkedBy: checkedBy.trim(),
      });
    },
    onSuccess: (r) => {
      setResults(r.results);
      setEnvelope(r.envelope);
      setResultTitle(title.trim() || def.name);
      setMemberId(r.results.members[0]?.id ?? "");
      setError("");
      setMessage(`Frame solved: max deflection ${num(Math.abs(r.results.maxDeflectionMm), 1)} mm · equilibrium residual ${num(r.results.equilibrium.residualKN, 4)} kN${r.envelope ? " · ULS/SLS envelope over Dead + Live" : ""}${r.calcSheetId ? " · saved as a calculation sheet" : ""}. Preliminary only — see the note below.`);
      invalidate();
    },
    onError: (e) => { setError(errMsg(e, "The frame didn't solve — check the supports and loads.")); setMessage(""); },
  });

  const member = useMemo(
    () => results?.members.find((m) => m.id === memberId) ?? results?.members[0],
    [results, memberId],
  );

  return (
    <Panel className="mt-6" title="Frame analysis — preliminary"
      sub="A real 2D linear-elastic frame solver (direct stiffness, 3 DOF per node) running on the model you define. Pick a template, edit the spans, loads and section, and read reactions, moments, shear and deflection — with the method and the equilibrium self-check on screen.">
      <div className="mt-4 rounded-xl border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] bg-[var(--amber)]/[0.08] px-4 py-3 text-sm leading-relaxed" role="note">
        <span className="font-bold">Preliminary — not certified engineering.</span> First-order
        linear-elastic analysis only: prismatic members, supports as stated, gravity and the stated
        lateral load only. No buckling, no second-order effects, no dynamic or seismic actions.
        Beam templates can run a ULS/SLS envelope over separate Dead and Live loads; deflection
        limits shown are common L/250 and L/360 guidance, not a code check. A qualified engineer
        must verify and sign any design that relies on these numbers.
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Frame template">
        {TEMPLATES.map((t) => (
          <button key={t.id} type="button" aria-pressed={template === t.id}
            onClick={() => { setTemplate(t.id); setResults(null); setEnvelope(null); setMessage(""); }}
            className={`min-h-10 rounded-full px-4 text-sm font-semibold ${template === t.id ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)]"}`}>
            {t.name}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-[var(--dim)]">{def.blurb}</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Span (m)"><input inputMode="decimal" value={span} onChange={(e) => setSpan(e.target.value)} className={inputCls} /></Field>
        {(template === "portal" || template === "truss") && <Field label="Column height (m)"><input inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} className={inputCls} /></Field>}
        {template === "portal" && (
          <Field label="Uniform load w (kN/m, downward +)"><input inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} className={inputCls} /></Field>
        )}
        {isBeam && (
          <>
            <Field label="Dead load w (kN/m, downward +)"><input inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} className={inputCls} /></Field>
            <Field label="Live load q (kN/m, downward +)"><input inputMode="decimal" value={liveW} onChange={(e) => setLiveW(e.target.value)} className={inputCls} /></Field>
          </>
        )}
        {template === "cantilever" && <Field label="Tip load P (kN, downward)"><input inputMode="decimal" value={tipLoad} onChange={(e) => setTipLoad(e.target.value)} className={inputCls} /></Field>}
        {template === "truss" && <Field label="Apex load P (kN, downward)"><input inputMode="decimal" value={tipLoad} onChange={(e) => setTipLoad(e.target.value)} className={inputCls} /></Field>}
        {template === "portal" && <Field label="Lateral load at eaves (kN →)"><input inputMode="decimal" value={lateral} onChange={(e) => setLateral(e.target.value)} className={inputCls} /></Field>}
        <Field label="Section preset">
          <select value={preset} className={inputCls} onChange={(e) => {
            const idx = Number(e.target.value);
            setPreset(idx);
            const pr = SECTION_PRESETS[idx]!;
            setEGpa(String(pr.eGpa)); setIVal(String(pr.i)); setAVal(String(pr.a));
          }}>
            {SECTION_PRESETS.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="E — Young's modulus (GPa)"><input inputMode="decimal" value={eGpa} onChange={(e) => setEGpa(e.target.value)} className={inputCls} /></Field>
        <Field label="I — second moment of area (m⁴)"><input inputMode="decimal" value={iVal} onChange={(e) => setIVal(e.target.value)} className={inputCls} /></Field>
        <Field label="A — cross-section area (m²)"><input inputMode="decimal" value={aVal} onChange={(e) => setAVal(e.target.value)} className={inputCls} /></Field>
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
        {SECTION_PRESETS[preset]!.note}. Section values are typical and editable — confirm the real
        section before relying on the result. Sign conventions: UDL w is downward positive (kN/m);
        node loads fy positive upward, fx positive to the right; moments sagging-positive; deflections
        are shown as magnitudes (the solver reports downward deflection as negative).
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Field label="Run title"><input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder={`${def.name} — ${data.today}`} {...FIELDS.runFrameAnalysis.title} /></Field>
        <Field label="Checked by (a named person — optional)">
          <input value={checkedBy} onChange={(e) => setCheckedBy(e.target.value)} className={inputCls} placeholder="Leave blank for a draft" {...FIELDS.runFrameAnalysis.checkedBy} />
        </Field>
        <label className="flex min-h-11 items-end gap-2 pb-1 text-sm">
          <input type="checkbox" checked={saveSheet} onChange={(e) => setSaveSheet(e.target.checked)} className="h-5 w-5 accent-[var(--bronze)]" />
          Save as a calculation sheet
        </label>
      </div>
      {isBeam && (
        <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <input type="checkbox" checked={envelopeOn} onChange={(e) => setEnvelopeOn(e.target.checked)} className="h-5 w-5 accent-[var(--bronze)]" />
          <span>Run the ULS / SLS envelope — Dead and Live as separate cases: <span className="font-mono">ULS 1.35×Dead + 1.5×Live</span> and <span className="font-mono">SLS 1.0×Dead + 1.0×Live</span>. The main results below are the ULS run; the envelope table shows the worst value per member across both.</span>
        </label>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={run.isPending} onClick={() => run.mutate()} className={primaryBtn}>
          {run.isPending ? "Solving…" : "Run frame analysis"}
        </button>
        <button type="button" className={ghostBtn} onClick={() => { setResults(null); setEnvelope(null); setMessage(""); }}>Clear results</button>
      </div>
      <ErrorLine error={error} />
      {message && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{message}</p>}

      {results && (
        <div className="mt-5 space-y-5">
          <div>
            <p className="text-xs font-semibold text-[var(--bronze-bright)]">
              RESULTS · {resultTitle.toUpperCase()} · PRELIMINARY
            </p>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-[var(--surface-3)] px-4 py-3">
                <p className="text-xs font-semibold text-[var(--dim)]">Max deflection</p>
                <p className="mt-0.5 text-xl font-bold">{num(Math.abs(results.maxDeflectionMm), 1)} mm</p>
                <p className="text-xs text-[var(--dim)]">Magnitude; downward is negative in the solver.</p>
              </div>
              <div className="rounded-xl bg-[var(--surface-3)] px-4 py-3">
                <p className="text-xs font-semibold text-[var(--dim)]">Equilibrium residual</p>
                <p className="mt-0.5 text-xl font-bold">{num(results.equilibrium.residualKN, 4)} kN</p>
                <p className="text-xs text-[var(--dim)]">Applied vs reactions — near zero means the solution balances.</p>
              </div>
              <div className="rounded-xl bg-[var(--surface-3)] px-4 py-3">
                <p className="text-xs font-semibold text-[var(--dim)]">Reactions</p>
                <p className="mt-0.5 text-sm leading-relaxed">
                  {results.reactions.map((r) => `${r.nodeId}: ${num(r.fx, 1)} kN →, ${num(r.fy, 1)} kN ↑${Math.abs(r.m) > 0.005 ? `, ${num(r.m, 1)} kNm` : ""}`).join(" · ")}
                </p>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold text-[var(--dim)]">
                  <th className="px-2 py-2">Member</th>
                  <th className="px-2 py-2 text-right">Axial start / end (kN)</th>
                  <th className="px-2 py-2 text-right">Shear start / end (kN)</th>
                  <th className="px-2 py-2 text-right">Moment start / end (kNm)</th>
                  <th className="px-2 py-2 text-right">Max moment (kNm)</th>
                  <th className="px-2 py-2 text-right">Max shear (kN)</th>
                  <th className="px-2 py-2 text-right">Max deflection (mm)</th>
                </tr>
              </thead>
              <tbody>
                {results.members.map((m) => (
                  <tr key={m.id} className="border-t border-[var(--border)]">
                    <td className="px-2 py-2 font-bold">{m.id}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(m.axialStart, 1)} / {num(m.axialEnd, 1)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(m.shearStart, 1)} / {num(m.shearEnd, 1)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(m.momentStart, 1)} / {num(m.momentEnd, 1)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px] font-bold">{num(m.maxMoment, 1)} @ {num(m.maxMomentAt, 2)} m</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(m.maxShear, 1)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(Math.abs(m.maxDeflectionMm), 1)} @ {num(m.maxDeflectionAt, 2)} m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto">
            <p className="text-xs font-semibold text-[var(--bronze-bright)]">Deflection checks — guidance limits, not a code check</p>
            <table className="mt-2 w-full min-w-[560px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold text-[var(--dim)]">
                  <th className="px-2 py-2">Member</th>
                  <th className="px-2 py-2 text-right">Span (m)</th>
                  <th className="px-2 py-2 text-right">Deflection (mm)</th>
                  <th className="px-2 py-2 text-right">L/250 limit (mm)</th>
                  <th className="px-2 py-2 text-right">L/360 limit (mm)</th>
                  <th className="px-2 py-2 text-right">Span / deflection</th>
                  <th className="px-2 py-2 text-right">Verdict</th>
                </tr>
              </thead>
              <tbody>
                {results.deflectionChecks.map((c) => (
                  <tr key={c.memberId} className="border-t border-[var(--border)]">
                    <td className="px-2 py-2 font-bold">{c.memberId}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(c.spanM, 2)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(Math.abs(c.maxDeflectionMm), 1)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(c.limitMm250, 1)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(c.limitMm360, 1)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{c.ratio250 != null ? `L/${c.ratio250}` : "—"}</td>
                    <td className="px-2 py-2 text-right">
                      <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${c.passes360 ? "bg-[var(--surface-3)] text-[var(--success)]" : c.passes250 ? "bg-[var(--surface-3)] text-[var(--warning-text)]" : "bg-[var(--surface-3)] text-[var(--danger)]"}`}>
                        {c.passes360 ? "PASSES L/360" : c.passes250 ? "PASSES L/250 ONLY" : "FAILS L/250"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{results.deflectionBasis}</p>
          </div>

          {envelope && (
            <div className="overflow-x-auto">
              <p className="text-xs font-semibold text-[var(--bronze-bright)]">
                LOAD ENVELOPE — WORST VALUE PER MEMBER ACROSS {envelope.combinationNames.join(" · ").toUpperCase()}
              </p>
              <table className="mt-2 w-full min-w-[560px] border-collapse text-sm">
                <thead>
                  <tr className="text-left text-xs font-semibold text-[var(--dim)]">
                    <th className="px-2 py-2">Member</th>
                    <th className="px-2 py-2 text-right">Max moment (kNm)</th>
                    <th className="px-2 py-2 text-right">Min moment (kNm)</th>
                    <th className="px-2 py-2 text-right">Max shear (kN)</th>
                    <th className="px-2 py-2 text-right">Max deflection (mm)</th>
                    <th className="px-2 py-2">Governed by</th>
                  </tr>
                </thead>
                <tbody>
                  {envelope.members.map((m) => (
                    <tr key={m.id} className="border-t border-[var(--border)]">
                      <td className="px-2 py-2 font-bold">{m.id}</td>
                      <td className="px-2 py-2 text-right font-mono text-[13px] font-bold">{num(m.maxMoment, 1)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[13px]">{num(m.minMoment, 1)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[13px]">{num(m.maxShear, 1)}</td>
                      <td className="px-2 py-2 text-right font-mono text-[13px]">{num(Math.abs(m.maxDeflectionMm), 1)}</td>
                      <td className="px-2 py-2 font-mono text-[13px]">{m.governingCombination}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">The main results above are the {envelope.combinationNames[0]} run; this table is the worst case per member across all combinations. Factors are the ones stated on the run — a code's real combination factors must be confirmed for the project jurisdiction.</p>
            </div>
          )}

          {member && member.samples.length > 1 && (
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-[var(--bronze-bright)]">Bending moment diagram</p>
                {results.members.length > 1 && (
                  <select aria-label="Member for the moment diagram" value={member.id} onChange={(e) => setMemberId(e.target.value)} className={`${inputCls} w-auto py-1`}>
                    {results.members.map((m) => <option key={m.id} value={m.id}>{m.id}</option>)}
                  </select>
                )}
              </div>
              <MomentDiagram samples={member.samples} />
              <p className="mt-1 text-xs text-[var(--dim)]">Sagging-positive moments, drawn from the solver's own samples along member {member.id} — not a sketch.</p>
            </div>
          )}

          <p className="rounded-lg bg-[var(--surface-3)] px-4 py-3 text-[13px] leading-relaxed text-[var(--dim)]">
            METHOD — {results.method}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold text-[var(--dim)]">
                  <th className="px-2 py-2">Node</th>
                  <th className="px-2 py-2 text-right">ux (mm)</th>
                  <th className="px-2 py-2 text-right">uy (mm)</th>
                  <th className="px-2 py-2 text-right">Rotation (mrad)</th>
                </tr>
              </thead>
              <tbody>
                {results.nodes.map((n) => (
                  <tr key={n.id} className="border-t border-[var(--border)]">
                    <td className="px-2 py-2 font-bold">{n.id}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(n.uxMm, 2)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(n.uyMm, 2)}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{num(n.rotationMrad, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {runs.length > 0 && (
        <div className="mt-6">
          <p className="text-xs font-semibold text-[var(--bronze-bright)]">PAST FRAME RUNS · {runs.length}</p>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {runs.map((r) => {
              const summary = parseRunSummary(r.results);
              return (
                <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 font-medium">{r.title}</span>
                  <span className="font-mono text-xs text-[var(--dim)]">{r.template}</span>
                  <span className="font-mono text-xs text-[var(--dim)]">{new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                  {summary?.maxDeflectionMm != null && (
                    <span className="font-mono text-xs">max δ {num(Math.abs(summary.maxDeflectionMm), 1)} mm</span>
                  )}
                  {summary?.equilibrium?.residualKN != null && (
                    <span className="font-mono text-xs text-[var(--dim)]">residual {num(summary.equilibrium.residualKN, 4)} kN</span>
                  )}
                  <span className="rounded-full bg-[var(--surface-3)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--warning-text)]">
                    {r.status.toUpperCase()}{r.checkedBy ? ` · ${r.checkedBy.toUpperCase()}` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}

function MomentDiagram({ samples }: { samples: { x: number; moment: number; shear: number; deflectionMm: number }[] }) {
  const W = 640, H = 180, padL = 44, padR = 16, padT = 14, padB = 28;
  const maxX = Math.max(...samples.map((s) => s.x), 0.001);
  const maxAbs = Math.max(...samples.map((s) => Math.abs(s.moment)), 0.001);
  const xOf = (x: number) => padL + (x / maxX) * (W - padL - padR);
  const yOf = (m: number) => padT + (1 - (m + maxAbs) / (2 * maxAbs)) * (H - padT - padB);
  const pts = samples.map((s) => `${xOf(s.x).toFixed(1)},${yOf(s.moment).toFixed(1)}`).join(" ");
  const zeroY = yOf(0);
  const area = `${padL},${zeroY} ${pts} ${xOf(maxX)},${zeroY}`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full max-w-2xl rounded-xl border border-[var(--border)] bg-[var(--surface-3)]" role="img"
      aria-label={`Bending moment diagram, maximum ${Math.max(...samples.map((s) => s.moment)).toFixed(1)} kNm`}>
      <polygon points={area} fill="var(--accent)" opacity={0.18} />
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth={2} />
      <line x1={padL} y1={zeroY} x2={W - padR} y2={zeroY} stroke="var(--dim)" strokeWidth={1} strokeDasharray="4 3" />
      <text x={padL} y={padT - 2} fill="var(--dim)" fontSize={10} fontFamily="monospace">+{maxAbs.toFixed(1)} kNm</text>
      <text x={padL} y={H - 8} fill="var(--dim)" fontSize={10} fontFamily="monospace">0 m</text>
      <text x={W - padR} y={H - 8} textAnchor="end" fill="var(--dim)" fontSize={10} fontFamily="monospace">{maxX.toFixed(2)} m</text>
      <text x={padL} y={zeroY - 4} fill="var(--dim)" fontSize={10} fontFamily="monospace">0 kNm</text>
    </svg>
  );
}
