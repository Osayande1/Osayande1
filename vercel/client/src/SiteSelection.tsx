import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { compactMoney, fmtDate } from "./data";
import type { Detail } from "./analysis";
import { ErrorLine, errMsg, FIELDS } from "./ui";
import {
  CHART_COLORS, DarkEmpty, DarkField, DarkPanel, Donut, LineChart, bronzeBtn, darkBtn,
  darkInput, useTools, useToolsInvalidate, type Parcel, type Tools,
} from "./tools";

/**
 * Site selection the TestFit way — constraints on the left, parcels scored
 * against them, a sites list you can act on — with one honest difference:
 * TestFit scores a live parcel database, ARCHSPHERE scores the parcels you
 * recorded from surveys and site visits. The canvas is schematic, sized by
 * area, because drawing invented geography would be worse than useless.
 */

type Constraints = {
  name: string; minAreaM2: number; maxAreaM2: number; maxRoofAgeYears: number;
  floodplain: "yes" | "no" | "either"; protectedHabitat: "yes" | "no" | "either";
  maxOccupiedPct: number; maxSlopePct: number; maxSlopeDeviationPct: number;
};
const DEFAULTS: Constraints = {
  name: "Default constraints", minAreaM2: 300, maxAreaM2: 5000, maxRoofAgeYears: 30,
  floodplain: "no", protectedHabitat: "no", maxOccupiedPct: 10, maxSlopePct: 5,
  maxSlopeDeviationPct: 10,
};

export type Score = { total: number; parts: { label: string; got: number; of: number; note: string }[]; missing: string[] };

export function scoreParcel(x: Parcel, c: Constraints): Score {
  const parts: Score["parts"] = [];
  const missing: string[] = [];
  const unknown = (label: string, of: number) => {
    missing.push(label);
    parts.push({ label, got: Math.round(of * 0.4), of, note: "Not recorded — scored cautiously, not optimistically" });
  };

  const areaOk = x.areaM2 >= c.minAreaM2 && x.areaM2 <= c.maxAreaM2;
  const areaNear = x.areaM2 >= c.minAreaM2 * 0.7 && x.areaM2 <= c.maxAreaM2 * 1.5;
  parts.push({ label: "Parcel area", of: 25, got: areaOk ? 25 : areaNear ? 13 : 3,
    note: `${x.areaM2.toLocaleString()} m² against ${c.minAreaM2.toLocaleString()}–${c.maxAreaM2.toLocaleString()} m²` });

  const flag = (label: string, of: number, value: boolean | null, want: "yes" | "no" | "either") => {
    if (want === "either") { parts.push({ label, of, got: of, note: "Either is acceptable" }); return; }
    if (value == null) { unknown(label, of); return; }
    const ok = want === "yes" ? value : !value;
    parts.push({ label, of, got: ok ? of : 0, note: value ? "Present on the parcel" : "Clear" });
  };
  flag("Floodplain", 20, x.floodplain, c.floodplain);
  flag("Protected habitat", 10, x.protectedHabitat, c.protectedHabitat);

  const ceiling = (label: string, of: number, value: number | null, max: number, unit: string) => {
    if (value == null) { unknown(label, of); return; }
    const ratio = max > 0 ? value / max : value > 0 ? 2 : 0;
    const got = ratio <= 0.6 ? of : ratio <= 1 ? Math.round(of * 0.8) : ratio <= 1.5 ? Math.round(of * 0.4) : 0;
    parts.push({ label, of, got, note: `${value}${unit} against a ${max}${unit} ceiling` });
  };
  ceiling("Area occupied by buildings", 15, x.occupiedPct, c.maxOccupiedPct, "%");
  ceiling("Average slope", 15, x.slopePct, c.maxSlopePct, "%");
  ceiling("Max slope deviation", 5, x.slopeDeviationPct, c.maxSlopeDeviationPct, "%");
  ceiling("Roof age", 10, x.roofAgeYears, c.maxRoofAgeYears, " yrs");

  return { total: parts.reduce((s, p) => s + p.got, 0), parts, missing };
}

export const scoreColor = (n: number) =>
  n >= 80 ? "#3aa981" : n >= 65 ? "#2a7d8c" : n >= 50 ? "#d99a2b" : n >= 35 ? "#b08d57" : "#d64545";

const LAYERS = [
  ["score", "Parcel score", true],
  ["zoning", "Zoning / land-use", true],
  ["flood", "Flood", true],
  ["terrain", "Terrain & slope", true],
  ["green", "Green space & habitat", true],
  ["roads", "Roads & access", false],
  ["utilities", "Utilities", false],
] as const;

export function SiteSelection({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const tools = useTools(p.id);
  if (tools.isPending)
    return <p className="text-sm text-[var(--dim)]">Reading parcels and constraints…</p>;
  if (!tools.data)
    return <p className="text-sm text-[var(--dim)]">Parcels didn't load. Reopen this division and ARCHSPHERE will try again.</p>;
  const saved = tools.data?.constraints;
  return (
    <SiteSelectionInner key={saved ? `${saved.id}-${saved.updatedAt}` : "new"}
      data={data} invalidate={invalidate} tools={tools.data!}
      initial={saved ? {
        name: saved.name, minAreaM2: saved.minAreaM2, maxAreaM2: saved.maxAreaM2,
        maxRoofAgeYears: saved.maxRoofAgeYears, floodplain: saved.floodplain,
        protectedHabitat: saved.protectedHabitat, maxOccupiedPct: saved.maxOccupiedPct,
        maxSlopePct: saved.maxSlopePct, maxSlopeDeviationPct: saved.maxSlopeDeviationPct,
      } : DEFAULTS} />
  );
}

function SiteSelectionInner({ data, invalidate, tools, initial }: {
  data: Detail; invalidate: () => void; tools: Tools; initial: Constraints;
}) {
  const p = data.project!;
  const refresh = useToolsInvalidate(p.id, invalidate);
  const [c, setC] = useState<Constraints>(initial);
  const [dirty, setDirty] = useState(false);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [layer, setLayer] = useState<string>("score");
  const [editing, setEditing] = useState<Parcel | "new" | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [targetProject, setTargetProject] = useState("");
  const [mergeRef, setMergeRef] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const parcels = tools.parcels;

  const set = (patch: Partial<Constraints>) => { setC({ ...c, ...patch }); setDirty(true); };
  const scored = useMemo(
    () => parcels.map((x) => ({ x, s: scoreParcel(x, c) })).sort((a, b) => b.s.total - a.s.total),
    [parcels, c],
  );
  const picked = scored.find((r) => r.x.id === pickedId) ?? null;

  const saveConstraints = useMutation({
    mutationFn: () => api.saveConstraints({ projectId: p.id, ...c }),
    onSuccess: () => { setDirty(false); setMessage("Constraints saved. Every parcel on the list is scored against exactly these numbers."); },
    onError: (e) => setError(errMsg(e, "Couldn't save the constraints.")),
    onSettled: refresh,
  });
  const act = useMutation({
    mutationFn: async (kind: "new" | "existing" | "merge" | "release") => {
      const ids = [...checked];
      if (kind === "new") {
        const r = await api.projectFromParcels({ ids, name: newProjectName.trim(), type: p.type });
        return `Project "${newProjectName.trim()}" created from ${ids.length} parcel${ids.length === 1 ? "" : "s"} — area, locality and country carried over. Switch to it from the top bar. (#${r.id})`;
      }
      if (kind === "merge") {
        await api.mergeParcels({ ids, parcelRef: mergeRef.trim() });
        return `Merged into ${mergeRef.trim()}: areas added, percentages area-weighted, and flood or habitat on any part flags the whole site. The originals stay listed.`;
      }
      await api.assignParcels({ ids, projectId: kind === "release" ? null : Number(targetProject) });
      return kind === "release"
        ? `${ids.length} parcels released back to the pool.`
        : `${ids.length} parcels added to ${tools.projects.find((x) => x.id === Number(targetProject))?.name ?? "the project"}.`;
    },
    onSuccess: (m) => { setMessage(m); setChecked(new Set()); setNewProjectName(""); setMergeRef(""); },
    onError: (e) => setError(errMsg(e, "That didn't go through.")),
    onSettled: refresh,
  });
  const removeParcel = useMutation({ mutationFn: (id: number) => api.deleteParcel({ id }), onSettled: refresh });

  const slider = (label: string, value: number, min: number, max: number, step: number,
    apply: (n: number) => void, display: string) => (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--dim)]">{label}</span>
        <span className="font-mono text-xs text-[var(--accent-soft)]">{display}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={label}
        onChange={(e) => apply(Number(e.target.value))} className="mt-1 w-full accent-[var(--accent)]" />
    </label>
  );
  const tri = (label: string, value: "yes" | "no" | "either", apply: (v: "yes" | "no" | "either") => void) => (
    <div>
      <p className="text-xs font-semibold text-[var(--dim)]">{label}</p>
      <div className="mt-1.5 flex gap-1" role="group" aria-label={label}>
        {(["yes", "no", "either"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => apply(v)}
            className={`min-h-9 flex-1 rounded-md text-xs font-bold capitalize ${value === v ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
            {v}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <DarkPanel kicker="Site selection"
      title="Constraints in, parcel scores out"
      sub="Recorded-data scores, not live GIS. ARCHSPHERE has no parcel database and won't pretend to — you record what surveys, listings and site visits tell you, and the scoring is transparent arithmetic you can argue with. Live layers are a roadmap integration with a real GIS provider.">
      {message && <p className="mb-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]">{message}</p>}
      <ErrorLine error={error} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,6fr)_minmax(0,3fr)]">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-4 py-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--bronze-bright)]">Constraints</p>
            {dirty && <span className="font-mono text-[11px] text-[var(--warning-text)]">Unsaved</span>}
          </div>
          <input {...FIELDS.saveConstraints.name} aria-label="Constraint set name" value={c.name}
            onChange={(e) => set({ name: e.target.value })} className={`${darkInput} mt-2`} />
          <div className="mt-4 space-y-3.5">
            {slider("Parcel area — minimum", c.minAreaM2, 0, 5000, 50,
              (n) => set({ minAreaM2: Math.min(n, c.maxAreaM2) }), `${c.minAreaM2.toLocaleString()} m²`)}
            {slider("Parcel area — maximum", c.maxAreaM2, 500, 50000, 250,
              (n) => set({ maxAreaM2: Math.max(n, c.minAreaM2) }), `${c.maxAreaM2.toLocaleString()} m²`)}
            {slider("Roof age ceiling", c.maxRoofAgeYears, 0, 80, 1,
              (n) => set({ maxRoofAgeYears: n }), `${c.maxRoofAgeYears} yrs`)}
            {tri("Floodplain", c.floodplain, (v) => set({ floodplain: v }))}
            {tri("Protected habitat", c.protectedHabitat, (v) => set({ protectedHabitat: v }))}
            {slider("% area occupied by buildings", c.maxOccupiedPct, 0, 80, 1,
              (n) => set({ maxOccupiedPct: n }), `< ${c.maxOccupiedPct}%`)}
            {slider("Average slope", c.maxSlopePct, 0, 30, 0.5,
              (n) => set({ maxSlopePct: n }), `< ${c.maxSlopePct}%`)}
            {slider("Max slope deviation", c.maxSlopeDeviationPct, 0, 40, 1,
              (n) => set({ maxSlopeDeviationPct: n }), `${c.maxSlopeDeviationPct}%`)}
          </div>
          <button type="button" disabled={saveConstraints.isPending} onClick={() => saveConstraints.mutate()}
            className={`${bronzeBtn} mt-4 w-full`}>
            {saveConstraints.isPending ? "Saving…" : "Save constraints"}
          </button>
          <p className="mt-2.5 text-[13px] leading-relaxed text-[var(--dim)]">
            Scores move as you drag. Unrecorded fields score cautiously rather than optimistically —
            a parcel shouldn't win because nobody checked the flooding.
          </p>

          <p className="mt-5 text-xs font-semibold text-[var(--dim)]">Map layers</p>
          <ul className="mt-2 space-y-1">
            {LAYERS.map(([id, label, real]) => (
              <li key={id}>
                <button type="button" aria-pressed={layer === id} onClick={() => setLayer(id)}
                  className={`flex min-h-9 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm ${layer === id ? "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent-soft)]" : "text-[var(--dim)]"}`}>
                  <span aria-hidden>{layer === id ? "◉" : "○"}</span>
                  <span className="flex-1">{label}</span>
                  {!real && <span className="font-mono text-[11px] font-bold text-[var(--warning-text)]">Roadmap</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="min-w-0">
          <ParcelCanvas scored={scored} layer={layer} pickedId={pickedId}
            onPick={(id) => setPickedId(pickedId === id ? null : id)} />
          {picked ? (
            <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-lg font-mono text-lg font-bold text-[var(--surface-3)]"
                  style={{ background: scoreColor(picked.s.total) }}>{picked.s.total}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{picked.x.parcelRef}</span>
                  <span className="block text-sm text-[var(--dim)]">
                    {picked.x.areaM2.toLocaleString()} m² · {[picked.x.locality, picked.x.country].filter(Boolean).join(", ") || "Locality not recorded"} · {picked.x.landUse}
                    {picked.x.askingPrice ? ` · ${compactMoney(picked.x.currency, picked.x.askingPrice)} (${compactMoney(picked.x.currency, picked.x.askingPrice / picked.x.areaM2)}/m²)` : ""}
                  </span>
                  <span className="block font-mono text-[11px] text-[var(--dim)]">
                    SOURCE: {(picked.x.sourceName || "NOT RECORDED").toUpperCase()} · PERMIT {picked.x.permitStatus.toUpperCase()}
                    {picked.x.permitDate ? ` ${picked.x.permitDate}` : ""}
                  </span>
                </span>
                <button type="button" onClick={() => setEditing(picked.x)} className={darkBtn}>Edit</button>
              </div>
              <ul className="mt-3 divide-y divide-[var(--border)] text-sm">
                {picked.s.parts.map((part) => (
                  <li key={part.label} className="flex flex-wrap items-baseline gap-x-3 py-1.5">
                    <span className="min-w-44 font-medium">{part.label}</span>
                    <span className="flex-1 text-xs text-[var(--dim)]">{part.note}</span>
                    <span className={`font-mono text-[13px] font-bold ${part.got === part.of ? "text-[var(--success)]" : part.got === 0 ? "text-[var(--danger-soft)]" : "text-[var(--warning-text)]"}`}>
                      {part.got}/{part.of}
                    </span>
                  </li>
                ))}
              </ul>
              {picked.s.missing.length > 0 && (
                <p className="mt-2.5 text-[13px] leading-relaxed text-[var(--dim)]">
                  Still to check on this parcel: {picked.s.missing.join(", ").toLowerCase()}. A site
                  visit that answers those is worth more than any score.
                </p>
              )}
              {picked.x.notes && <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{picked.x.notes}</p>}
            </div>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              Tap a parcel for its score, criterion by criterion. Blocks are sized by area and
              arranged for comparison — this isn't geography, and it doesn't claim to be.
            </p>
          )}
        </div>

        <SiteRail parcels={parcels} />
      </div>

      <div className="mt-5">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="font-bold">Sites list ({parcels.length})</h4>
          <span className="flex-1" />
          <button type="button" onClick={() => setEditing(editing === "new" ? null : "new")} className={bronzeBtn}>
            + Record a parcel
          </button>
        </div>

        {checked.size > 0 && (
          <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-[color-mix(in_srgb,var(--bronze)_50%,transparent)] bg-[color-mix(in_srgb,var(--bronze)_8%,transparent)] px-4 py-3">
            <p className="w-full text-xs font-semibold text-[var(--bronze-bright)]">
              {checked.size} SELECTED · {parcels.filter((x) => checked.has(x.id)).reduce((s, x) => s + x.areaM2, 0).toLocaleString()} M² TOGETHER
            </p>
            <input {...FIELDS.projectFromParcels.name} aria-label="Name for the new project" value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)} placeholder="New project name" className={`${darkInput} w-48`} />
            <button type="button" disabled={!newProjectName.trim() || act.isPending} onClick={() => act.mutate("new")} className={bronzeBtn}>
              Add to new project
            </button>
            <select aria-label="Existing project" value={targetProject} onChange={(e) => setTargetProject(e.target.value)} className={`${darkInput} w-48`}>
              <option value="">Existing project…</option>
              {tools.projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <button type="button" disabled={!targetProject || act.isPending} onClick={() => act.mutate("existing")} className={darkBtn}>
              Add to existing
            </button>
            <input {...FIELDS.mergeParcels.parcelRef} aria-label="Reference for the merged site" value={mergeRef}
              onChange={(e) => setMergeRef(e.target.value)} placeholder="Merged site ref" className={`${darkInput} w-40`} />
            <button type="button" disabled={checked.size < 2 || !mergeRef.trim() || act.isPending}
              onClick={() => act.mutate("merge")} className={darkBtn}>
              Merge selected
            </button>
            <button type="button" disabled={act.isPending} onClick={() => act.mutate("release")} className={darkBtn}>
              Release
            </button>
          </div>
        )}

        {checked.size === 2 && (
          <div className="mt-3 grid gap-3 md:grid-cols-2" aria-label="Compare two parcels">
            {scored.filter((r) => checked.has(r.x.id)).map(({ x, s: score }) => (
              <article key={x.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h5 className="break-words font-bold">{x.parcelRef}</h5>
                    <p className="text-xs text-[var(--dim)]">{x.areaM2.toLocaleString()} m² · {[x.locality, x.country].filter(Boolean).join(", ") || "Locality not recorded"} · {x.landUse}</p>
                  </div>
                  <span className="shrink-0 rounded-md px-2.5 py-1 font-mono text-sm font-extrabold text-white"
                    style={{ background: scoreColor(score.total) }} title={score.missing.length ? `Qualified score — missing ${score.missing.join(", ")}` : "Score on recorded data"}>
                    {score.total}{score.missing.length ? "*" : ""}
                  </span>
                </div>
                <ul className="mt-2 divide-y divide-[var(--border)] text-xs">
                  {score.parts.map((part) => (
                    <li key={part.label} className="flex justify-between gap-3 py-1.5">
                      <span className="text-[var(--dim)]">{part.label}</span>
                      <span className="font-mono font-bold">{part.got}/{part.of}</span>
                    </li>
                  ))}
                </ul>
                {score.missing.length > 0 ? (
                  <p className="mt-2 text-xs font-semibold text-[var(--warning-text)]" role="alert">
                    * Not a clean score — still to check: {score.missing.join(", ").toLowerCase()}.
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-[var(--dim)]">Every scored fact is recorded for this parcel.</p>
                )}
                <p className="mt-1 font-mono text-[11px] text-[var(--dim)]">
                  SOURCE: {(x.sourceName || "NOT RECORDED").toUpperCase()}{x.askingPrice ? ` · ${compactMoney(x.currency, x.askingPrice)}` : " · NO ASKING PRICE"}
                </p>
                <button type="button" onClick={() => setPickedId(x.id)} className={`${darkBtn} mt-2`}>Inspect {x.parcelRef}</button>
              </article>
            ))}
          </div>
        )}

        {editing && (
          <ParcelForm data={data} existing={editing === "new" ? undefined : editing}
            onDone={() => { setEditing(null); refresh(); }} onCancel={() => setEditing(null)} />
        )}

        {parcels.length === 0 ? (
          <div className="mt-4">
            <DarkEmpty title="No parcels recorded yet">
              Record the plots you're actually considering — from the survey plan, the agent's
              listing, or standing on the land with your phone. Leave what you don't know blank;
              the score will say so instead of guessing.
            </DarkEmpty>
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-[var(--border)]">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead className="bg-[var(--surface-3)]">
                <tr className="text-left text-xs font-semibold text-[var(--dim)]">
                  <th className="px-3 py-2"><span className="sr-only">Select</span></th>
                  <th className="px-2 py-2">Parcel ID</th><th className="px-2 py-2 text-right">Area</th>
                  <th className="px-2 py-2">Locality</th><th className="px-2 py-2">Use / type</th>
                  <th className="px-2 py-2">Project</th><th className="px-2 py-2 text-right">Asking</th>
                  <th className="px-2 py-2 text-right">Parcel score</th><th className="px-2 py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {scored.map(({ x, s }) => (
                  <tr key={x.id} onClick={() => setPickedId(pickedId === x.id ? null : x.id)}
                    className={`cursor-pointer border-t border-[var(--border)] ${pickedId === x.id ? "bg-[color-mix(in_srgb,var(--bronze)_12%,transparent)]" : "hover:bg-[var(--surface-3)]"}`}>
                    <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`Select parcel ${x.parcelRef}`} checked={checked.has(x.id)}
                        onChange={(e) => setChecked((set) => { const n = new Set(set); if (e.target.checked) n.add(x.id); else n.delete(x.id); return n; })}
                        className="h-4 w-4 accent-[var(--bronze)]" />
                    </td>
                    <td className="px-2 py-2 font-mono text-[13px] font-semibold text-[var(--accent-soft)]">{x.parcelRef}</td>
                    <td className="px-2 py-2 text-right font-mono text-[13px]">{x.areaM2.toLocaleString()} m²</td>
                    <td className="px-2 py-2 text-[var(--dim)]">{[x.locality, x.country].filter(Boolean).join(", ") || "—"}</td>
                    <td className="px-2 py-2 text-[var(--dim)]">{x.landUse}</td>
                    <td className="px-2 py-2 text-[var(--dim)]">
                      {x.projectId ? tools.projects.find((t) => t.id === x.projectId)?.name ?? "—" : <span className="text-[var(--dim)]">In the pool</span>}
                    </td>
                    <td className="px-2 py-2 text-right font-mono text-[13px] text-[var(--dim)]">
                      {x.askingPrice ? compactMoney(x.currency, x.askingPrice) : "—"}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <span className="inline-flex min-w-11 justify-center rounded px-2 py-0.5 font-mono text-[13px] font-bold text-[var(--surface-3)]"
                        style={{ background: scoreColor(s.total) }}>{s.total}</span>
                    </td>
                    <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
                      <button type="button" aria-label={`Delete parcel ${x.parcelRef}`} onClick={() => removeParcel.mutate(x.id)}
                        className="min-h-9 px-2 text-[var(--dim)] hover:text-[var(--danger-soft)]">✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 font-mono text-[11px] leading-relaxed text-[var(--dim)]">
          SCORES FROM RECORDED FIELDS ONLY · AREA 25 · FLOOD 20 · OCCUPATION 15 · SLOPE 15 · HABITAT 10 · ROOF AGE 10 · DEVIATION 5
        </p>
      </div>
    </DarkPanel>
  );
}

function ParcelCanvas({ scored, layer, pickedId, onPick }: {
  scored: { x: Parcel; s: Score }[]; layer: string; pickedId: number | null; onPick: (id: number) => void;
}) {
  if (!scored.length)
    return (
      <div className="blueprint-grid flex h-80 w-full items-center justify-center rounded-lg px-6 text-center">
        <p className="max-w-sm text-sm leading-relaxed text-[var(--dim)]">
          The canvas fills with the parcels you record, sized by area and coloured by score.
          Live GIS — cadastral boundaries, roads, utilities — needs a geospatial provider, and
          that integration is on the roadmap rather than faked here.
        </p>
      </div>
    );
  const roadmap = layer === "roads" || layer === "utilities";
  const uses = [...new Set(scored.map((r) => r.x.landUse))];
  const W = 640, gap = 10;
  // Shelf packing: each block's side follows the square root of its area.
  const scale = 2.6;
  let cx = gap, cy = gap, rowH = 0;
  const blocks = scored.map((r) => {
    const side = Math.max(54, Math.min(190, Math.sqrt(r.x.areaM2) * scale));
    const w = side * 1.25, h = side * 0.82;
    if (cx + w > W - gap) { cx = gap; cy += rowH + gap; rowH = 0; }
    const block = { ...r, x0: cx, y0: cy, w, h };
    cx += w + gap;
    rowH = Math.max(rowH, h);
    return block;
  });
  const H = Math.max(240, cy + rowH + gap + 26);

  const fill = (r: { x: Parcel; s: Score }) => {
    if (layer === "flood") return r.x.floodplain == null ? "var(--surface-3)" : r.x.floodplain ? "color-mix(in srgb, var(--accent) 55%, var(--surface))" : "color-mix(in srgb, var(--success) 30%, var(--surface))";
    if (layer === "terrain") {
      if (r.x.slopePct == null) return "var(--surface-3)";
      return r.x.slopePct <= 2 ? "color-mix(in srgb, var(--success) 30%, var(--surface))" : r.x.slopePct <= 5 ? "color-mix(in srgb, var(--amber) 28%, var(--surface))" : r.x.slopePct <= 10 ? "color-mix(in srgb, var(--bronze) 42%, var(--surface))" : "color-mix(in srgb, var(--danger) 38%, var(--surface))";
    }
    if (layer === "green") return r.x.protectedHabitat == null ? "var(--surface-3)" : r.x.protectedHabitat ? "color-mix(in srgb, var(--success) 45%, var(--surface))" : "var(--surface-3)";
    if (layer === "zoning") return `${CHART_COLORS[uses.indexOf(r.x.landUse) % CHART_COLORS.length]}44`;
    return `${scoreColor(r.s.total)}33`;
  };
  const caption = (r: { x: Parcel; s: Score }) =>
    layer === "flood" ? (r.x.floodplain == null ? "FLOOD UNKNOWN" : r.x.floodplain ? "FLOODPLAIN" : "CLEAR")
    : layer === "terrain" ? (r.x.slopePct == null ? "SLOPE UNKNOWN" : `SLOPE ${r.x.slopePct}%`)
    : layer === "green" ? (r.x.protectedHabitat == null ? "HABITAT UNKNOWN" : r.x.protectedHabitat ? "PROTECTED" : "CLEAR")
    : layer === "zoning" ? r.x.landUse.toUpperCase()
    : `SCORE ${r.s.total}`;

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg bg-[var(--surface-2)]" role="img"
        aria-label={`Schematic parcel canvas, ${scored.length} parcels sized by area, ${layer} layer`}>
        <defs>
          <pattern id="parcel-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="color-mix(in srgb, var(--accent) 9%, transparent)" strokeWidth="1" />
          </pattern>
          <pattern id="parcel-flood" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
            <line x1="0" y1="0" x2="0" y2="9" stroke="color-mix(in srgb, var(--accent-soft) 60%, transparent)" strokeWidth="1.6" />
          </pattern>
        </defs>
        <rect width={W} height={H} fill="url(#parcel-grid)" />
        {blocks.map((b) => (
          <g key={b.x.id} onClick={() => onPick(b.x.id)} className="cursor-pointer" role="button"
            aria-label={`${b.x.parcelRef}, score ${b.s.total}`} aria-pressed={pickedId === b.x.id}>
            <rect x={b.x0} y={b.y0} width={b.w} height={b.h} rx={5} fill={fill(b)}
              stroke={pickedId === b.x.id ? "var(--bronze-bright)" : scoreColor(b.s.total)}
              strokeWidth={pickedId === b.x.id ? 2.5 : 1.4} />
            {layer === "flood" && b.x.floodplain && (
              <rect x={b.x0} y={b.y0} width={b.w} height={b.h} rx={5} fill="url(#parcel-flood)" />
            )}
            {b.x.occupiedPct != null && b.x.occupiedPct > 0 && (
              <rect x={b.x0 + 6} y={b.y0 + b.h - 6 - (b.h - 12) * Math.min(1, b.x.occupiedPct / 100) * 0.55}
                width={(b.w - 12) * Math.min(1, Math.sqrt(b.x.occupiedPct / 100))}
                height={(b.h - 12) * Math.min(1, b.x.occupiedPct / 100) * 0.55}
                fill="color-mix(in srgb, var(--bronze-bright) 35%, transparent)" stroke="color-mix(in srgb, var(--bronze-bright) 70%, transparent)" strokeWidth={1} />
            )}
            <text x={b.x0 + 8} y={b.y0 + 18} fill="var(--text)" fontSize={12} fontWeight={700} fontFamily="monospace">
              {b.x.parcelRef.length > 16 ? `${b.x.parcelRef.slice(0, 15)}…` : b.x.parcelRef}
            </text>
            <text x={b.x0 + 8} y={b.y0 + 33} fill="var(--dim)" fontSize={10} fontFamily="monospace">
              {b.x.areaM2.toLocaleString()} m²
            </text>
            <text x={b.x0 + b.w - 8} y={b.y0 + 18} textAnchor="end" fill={scoreColor(b.s.total)}
              fontSize={15} fontWeight={800} fontFamily="monospace">{b.s.total}</text>
            <text x={b.x0 + 8} y={b.y0 + b.h - 8} fill="var(--dim)" fontSize={9} fontFamily="monospace">
              {caption(b)}
            </text>
          </g>
        ))}
        <text x={10} y={H - 8} fill="var(--dim)" fontSize={9} fontFamily="monospace">
          SCHEMATIC — SIZED BY AREA, NOT GEOGRAPHY · BRONZE BLOCK = EXISTING BUILDINGS
        </text>
      </svg>
      {roadmap && (
        <p className="mt-2 rounded-lg bg-[color-mix(in_srgb,var(--amber)_12%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--warning-text)]">
          {layer === "roads" ? "Roads and access" : "Utilities"} need a live GIS feed — Esri/ArcGIS
          or a national provider, priced country by country. That integration is on the roadmap;
          until then, record access and services in each parcel's notes and in the Site analysis,
          where they're checked rather than drawn.
        </p>
      )}
    </div>
  );
}

function SiteRail({ parcels }: { parcels: Parcel[] }) {
  const byUse = [...new Set(parcels.map((x) => x.landUse))].map((use, i) => ({
    label: use,
    value: parcels.filter((x) => x.landUse === use).reduce((s, x) => s + x.areaM2, 0),
    color: CHART_COLORS[i % CHART_COLORS.length]!,
  }));
  const sorted = [...parcels].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let running = 0;
  const trend = sorted.map((x) => { running += x.areaM2; return { date: x.createdAt.slice(0, 10), value: running }; });
  const permits = parcels.filter((x) => x.permitStatus !== "unknown")
    .sort((a, b) => (b.permitDate ?? "").localeCompare(a.permitDate ?? "")).slice(0, 6);

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <p className="text-xs font-semibold text-[var(--dim)]">Land-use distribution</p>
        <div className="mt-2.5">
          {parcels.length ? (
            <Donut center={`${parcels.length}`} label="Recorded parcel area by land use" slices={byUse} />
          ) : <p className="text-sm text-[var(--dim)]">Recorded parcels will split by use here.</p>}
        </div>
      </div>
      <div>
        <p className="text-xs font-semibold text-[var(--dim)]">Development trends · your pipeline</p>
        <div className="mt-2">
          <LineChart points={trend} format={(n) => `${Math.round(n).toLocaleString()} m²`}
            label="Cumulative recorded parcel area over time" />
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
          Your own land pipeline, because that's the trend ARCHSPHERE can actually know. Market-wide
          development data arrives with the GIS integration, not before.
        </p>
      </div>
      <div>
        <p className="text-xs font-semibold text-[var(--dim)]">Recent permits · recorded</p>
        {permits.length === 0 ? (
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            No permit status recorded on any parcel yet. Add it when you record a plot — an approved
            permit changes what the land is worth.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {permits.map((x) => (
              <li key={x.id} className="rounded-lg border border-[var(--border)] px-3.5 py-2.5">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 break-words font-mono text-[13px] font-semibold text-[var(--accent-soft)]">{x.parcelRef}</span>
                  <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
                    x.permitStatus === "approved" ? "bg-[color-mix(in_srgb,var(--success)_20%,transparent)] text-[var(--success)]"
                    : x.permitStatus === "refused" ? "bg-[color-mix(in_srgb,var(--danger)_20%,transparent)] text-[var(--danger-soft)]"
                    : x.permitStatus === "applied" ? "bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-[var(--accent-soft)]"
                    : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>
                    {x.permitStatus.toUpperCase()}
                  </span>
                </span>
                <span className="mt-0.5 block text-xs text-[var(--dim)]">
                  {x.landUse}{x.locality ? ` · ${x.locality}` : ""}{x.permitDate ? ` · ${fmtDate(x.permitDate)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ParcelForm({ data, existing, onDone, onCancel }: {
  data: Detail; existing?: Parcel; onDone: () => void; onCancel: () => void;
}) {
  const p = data.project!;
  const tri = (v: boolean | null | undefined) => (v == null ? "" : v ? "yes" : "no");
  const [f, setF] = useState({
    parcelRef: existing?.parcelRef ?? "", areaM2: existing?.areaM2?.toString() ?? "",
    locality: existing?.locality ?? p.location, country: existing?.country ?? p.country,
    landUse: existing?.landUse ?? "Residential",
    roofAgeYears: existing?.roofAgeYears?.toString() ?? "",
    floodplain: tri(existing?.floodplain), protectedHabitat: tri(existing?.protectedHabitat),
    occupiedPct: existing?.occupiedPct?.toString() ?? "", slopePct: existing?.slopePct?.toString() ?? "",
    slopeDeviationPct: existing?.slopeDeviationPct?.toString() ?? "",
    askingPrice: existing?.askingPrice?.toString() ?? "", currency: existing?.currency ?? p.currency,
    permitStatus: existing?.permitStatus ?? ("unknown" as Parcel["permitStatus"]),
    permitDate: existing?.permitDate ?? "", sourceName: existing?.sourceName ?? "",
    notes: existing?.notes ?? "", attach: existing ? existing.projectId === p.id : false,
  });
  const [error, setError] = useState("");
  const n = (s: string) => (s.trim() === "" ? null : Number(s));
  const b = (s: string) => (s === "" ? null : s === "yes");
  const save = useMutation({
    mutationFn: () => api.saveParcel({
      id: existing?.id ?? null, parcelRef: f.parcelRef.trim(), areaM2: Number(f.areaM2),
      locality: f.locality, country: f.country, landUse: f.landUse,
      projectId: f.attach ? p.id : existing && existing.projectId !== p.id ? existing.projectId : null,
      roofAgeYears: f.roofAgeYears === "" ? null : Math.round(Number(f.roofAgeYears)),
      floodplain: b(f.floodplain), protectedHabitat: b(f.protectedHabitat),
      occupiedPct: n(f.occupiedPct), slopePct: n(f.slopePct), slopeDeviationPct: n(f.slopeDeviationPct),
      askingPrice: n(f.askingPrice), currency: f.currency || p.currency,
      permitStatus: f.permitStatus, permitDate: f.permitDate || null,
      sourceName: f.sourceName, notes: f.notes,
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't record the parcel. Check the numbers.")),
  });
  const field = (label: string, k: keyof typeof f, placeholder = "") => (
    <DarkField label={label}>
      <input value={String(f[k])} placeholder={placeholder}
        onChange={(e) => setF({ ...f, [k]: e.target.value })} className={darkInput} />
    </DarkField>
  );
  const triField = (label: string, k: "floodplain" | "protectedHabitat") => (
    <DarkField label={label}>
      <select value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} className={darkInput}>
        <option value="">Not checked</option><option value="no">No — clear</option><option value="yes">Yes — present</option>
      </select>
    </DarkField>
  );

  return (
    <form className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-4 py-4" onSubmit={(e) => {
      e.preventDefault();
      if (!f.parcelRef.trim() || !(Number(f.areaM2) > 0)) { setError("A parcel needs a reference and a real area."); return; }
      setError(""); save.mutate();
    }}>
      <p className="text-xs font-semibold text-[var(--bronze-bright)]">
        {existing ? `EDIT ${existing.parcelRef.toUpperCase()}` : "RECORD A PARCEL FROM WHAT YOU KNOW"}
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {field("Parcel ID / reference", "parcelRef", "EDO-BEN-0417")}
        {field("Area (m²)", "areaM2", "648")}
        {field("Locality", "locality", "GRA, City / corridor")}
        {field("Country", "country")}
        <DarkField label="Use / type">
          <select value={f.landUse} onChange={(e) => setF({ ...f, landUse: e.target.value })} className={darkInput}>
            {["Residential", "Commercial", "Mixed use", "Industrial", "Institutional", "Agricultural", "Green space"].map((u) => <option key={u}>{u}</option>)}
          </select>
        </DarkField>
        {field("Roof age (years)", "roofAgeYears", "Vacant? leave blank")}
        {triField("Floodplain", "floodplain")}
        {triField("Protected habitat", "protectedHabitat")}
        {field("% occupied by buildings", "occupiedPct", "0")}
        {field("Average slope %", "slopePct", "2")}
        {field("Max slope deviation %", "slopeDeviationPct", "4")}
        {field(`Asking price (${f.currency})`, "askingPrice")}
        <DarkField label="Permit status">
          <select value={f.permitStatus} onChange={(e) => setF({ ...f, permitStatus: e.target.value as Parcel["permitStatus"] })} className={darkInput}>
            <option value="unknown">Not known</option><option value="none">None</option>
            <option value="applied">Applied</option><option value="approved">Approved</option>
            <option value="refused">Refused</option>
          </select>
        </DarkField>
        <DarkField label="Permit date">
          <input type="date" value={f.permitDate} onChange={(e) => setF({ ...f, permitDate: e.target.value })} className={darkInput} />
        </DarkField>
        {field("Source", "sourceName", "Survey plan, agent, site visit")}
        <DarkField label="Attach to this project">
          <select value={f.attach ? "yes" : "no"} onChange={(e) => setF({ ...f, attach: e.target.value === "yes" })} className={darkInput}>
            <option value="no">Keep in the pool</option><option value="yes">Yes — {p.name}</option>
          </select>
        </DarkField>
      </div>
      <DarkField label="Notes — access, title, services, neighbours" className="mt-2">
        <textarea {...FIELDS.saveParcel.notes} value={f.notes} rows={2} onChange={(e) => setF({ ...f, notes: e.target.value })}
          placeholder="Tarred road on the frontage, title/consent record sighted, water supply needed, drainage channel to the east…"
          className={darkInput} />
      </DarkField>
      <ErrorLine error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={save.isPending} className={bronzeBtn}>
          {existing ? "Save parcel" : "Add to the sites list"}
        </button>
        <button type="button" onClick={onCancel} className={darkBtn}>Cancel</button>
      </div>
    </form>
  );
}
