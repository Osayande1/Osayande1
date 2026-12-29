/**
 * Global Phase 7 — Advanced Innovation.
 *
 * Three panels, all reading the one project record:
 *  1. Urban Intelligence (Site) — the neighbourhood around the
 *     building, from the recorded site analysis, the latest GIS
 *     snapshot and recorded observations. What is not available is
 *     listed as not available, with the source that would provide
 *     it — no city data is invented and no live city feed is claimed.
 *  2. What-If Simulation Engine (Intelligence) — a scenario is a
 *     computed comparison from the BOQ, programme, model and change
 *     record, with its assumptions, sources and unknowns stated. A
 *     decision-support tool, never a forecast and never certified
 *     engineering. Creating or computing a scenario changes nothing
 *     in the project.
 *  3. Autonomous Project Workflows (Intelligence) — a run inspects
 *     the record, organises findings and prepares review tasks. It
 *     approves nothing, instructs nothing and changes nothing: a
 *     named authoriser starts it, a named reviewer approves or
 *     rejects it, and only an approval creates the prepared tasks.
 *
 * No flagship list is published here — Fatai has not decided five or
 * seven. No supplier, price, person or project information is shown
 * unless recorded.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { fmtDate, money } from "./data";
import { Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";

export type UrbanIntelligence = ApiResponse<typeof api, "getUrbanIntelligence">;
export type WhatIf = ApiResponse<typeof api, "getWhatIf">;
export type AutonomousRuns = ApiResponse<typeof api, "getAutonomousRuns">;
type Scenario = WhatIf["scenarios"][number];
type Run = AutonomousRuns["runs"][number];

export function useUrbanIntelligence(projectId: number | null) {
  return useQuery({
    queryKey: ["urban-intelligence", projectId],
    queryFn: () => api.getUrbanIntelligence({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

export function useWhatIf(projectId: number | null) {
  return useQuery({
    queryKey: ["what-if", projectId],
    queryFn: () => api.getWhatIf({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

export function useAutonomousRuns(projectId: number | null) {
  return useQuery({
    queryKey: ["autonomous-runs", projectId],
    queryFn: () => api.getAutonomousRuns({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

function useInnovationRefresh(projectId: number, invalidate?: () => void) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["urban-intelligence", projectId] });
    qc.invalidateQueries({ queryKey: ["what-if", projectId] });
    qc.invalidateQueries({ queryKey: ["autonomous-runs", projectId] });
    qc.invalidateQueries({ queryKey: ["director-full", projectId] });
    qc.invalidateQueries({ queryKey: ["shared-intelligence", projectId] });
    qc.invalidateQueries({ queryKey: ["system", projectId] });
    invalidate?.();
  };
}

const fmtDay = (d: string | null | undefined) => fmtDate(d ? d.slice(0, 10) : d);

const URBAN_CATEGORIES: { id: string; label: string }[] = [
  { id: "road", label: "Roads & access" },
  { id: "drainage", label: "Drainage & water" },
  { id: "land_use", label: "Land use" },
  { id: "density", label: "Building density" },
  { id: "infrastructure", label: "Infrastructure" },
  { id: "environment", label: "Environmental conditions" },
  { id: "planning", label: "Planning & zoning" },
  { id: "note", label: "Note" },
];

const WHAT_IF_KINDS: { id: string; label: string; hint: string }[] = [
  { id: "add_floor", label: "Add another floor", hint: "How many floors to add?" },
  { id: "structural_change", label: "Change the structural arrangement", hint: "Describe the change being tested." },
  { id: "budget_cut", label: "Budget falls", hint: "By what percentage does the budget fall?" },
  { id: "material_unavailable", label: "A major material is unavailable", hint: "Which material?" },
  { id: "delay", label: "Construction is delayed", hint: "By how many weeks?" },
  { id: "facade_alternative", label: "Use an alternative façade system", hint: "Which alternative system?" },
];

const EFFECT_AREA_LABELS: Record<string, string> = {
  cost: "Cost", time: "Time", design: "Design", engineering: "Engineering", procurement: "Procurement",
};

function SeverityChip({ severity }: { severity: "high" | "medium" | "low" }) {
  const cls = severity === "high"
    ? "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger-soft)]"
    : severity === "medium"
      ? "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"
      : "bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]";
  return <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${cls}`}>{severity.toUpperCase()}</span>;
}

function RunStatusChip({ status }: { status: Run["status"] }) {
  const label = status === "awaiting_review" ? "AWAITING HUMAN REVIEW" : status.toUpperCase();
  const cls = status === "approved"
    ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"
    : status === "rejected"
      ? "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger-soft)]"
      : "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]";
  return <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${cls}`}>{label}</span>;
}

/* ------------------------------------------------------------------ */
/* 1. Urban Intelligence (Site)                                        */
/* ------------------------------------------------------------------ */

export function UrbanIntelligencePanel({ projectId, invalidate }: {
  projectId: number; invalidate: () => void;
}) {
  const q = useUrbanIntelligence(projectId);
  const refresh = useInnovationRefresh(projectId, invalidate);
  const [category, setCategory] = useState("note");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [source, setSource] = useState("");
  const [recordedBy, setRecordedBy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const save = useMutation({
    mutationFn: () => api.recordUrbanObservation({
      projectId, category: category as "road" | "drainage" | "land_use" | "density" | "infrastructure" | "environment" | "planning" | "note",
      title: title.trim(), detail: detail.trim(), source: source.trim(), recordedBy: recordedBy.trim(),
    }),
    onSuccess: () => {
      setTitle(""); setDetail(""); setSource(""); setError("");
      setMessage("Observation recorded — only what was observed, with its source.");
      refresh();
    },
    onError: (e) => { setError(errMsg(e, "That observation couldn't be recorded.")); setMessage(""); },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteUrbanObservation({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "That observation couldn't be removed.")),
  });

  const data = q.data;
  const site = data?.site ?? null;
  const hasAnything = !!data && (!!site || !!data.gis || data.parcels.length > 0 || data.observations.length > 0);

  return (
    <Panel id="site-urban-intelligence" title="Urban Intelligence" sub="How this development fits into its neighbourhood — from the recorded site, the GIS snapshot and observations people actually recorded. What is not available is listed as not available, never assumed.">
      {q.isPending ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Reading the recorded site and neighbourhood…</p>
      ) : q.isError ? (
        <ErrorLine error={errMsg(q.error, "Urban Intelligence couldn't load.")} />
      ) : data && (
        <div className="mt-3 space-y-4">
          {!hasAnything ? (
            <Empty title="Nothing recorded about the neighbourhood yet">
              Record the site analysis first — plot, setbacks, zoning, flood risk, access — then add
              observations from a site visit or a planning document. Until then this panel says so
              plainly instead of guessing what surrounds the plot.
            </Empty>
          ) : (
            <>
              {site && (
                <div>
                  <p className="text-xs font-semibold text-[var(--dim)]">RECORDED SITE — THE BOUNDARY THIS DEVELOPMENT SITS IN</p>
                  <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                    {site.plotLength && site.plotWidth && <><dt className="text-[var(--dim)]">Plot</dt><dd className="font-medium">{site.plotWidth} m × {site.plotLength} m</dd></>}
                    {site.orientation && <><dt className="text-[var(--dim)]">Orientation</dt><dd className="font-medium">{site.orientation}</dd></>}
                    {site.terrain && <><dt className="text-[var(--dim)]">Terrain</dt><dd className="font-medium">{site.terrain}</dd></>}
                    {site.soil && <><dt className="text-[var(--dim)]">Soil</dt><dd className="font-medium">{site.soil}</dd></>}
                    <dt className="text-[var(--dim)]">Flood risk</dt><dd className="font-medium">{site.floodRisk === "unknown" ? "Not assessed" : site.floodRisk}</dd>
                    {site.zoning && <><dt className="text-[var(--dim)]">Zoning</dt><dd className="font-medium">{site.zoning}</dd></>}
                    {site.accessRoad && <><dt className="text-[var(--dim)]">Access road</dt><dd className="font-medium">{site.accessRoad}</dd></>}
                    {site.maxFloors != null && <><dt className="text-[var(--dim)]">Max floors (recorded)</dt><dd className="font-medium">{site.maxFloors}</dd></>}
                    {site.maxCoveragePct != null && <><dt className="text-[var(--dim)]">Coverage cap (recorded)</dt><dd className="font-medium">{site.maxCoveragePct}%</dd></>}
                    {(site.setbackFront != null || site.setbackSide != null || site.setbackRear != null) && <><dt className="text-[var(--dim)]">Setbacks</dt><dd className="font-medium">Front {site.setbackFront ?? "—"} m · Side {site.setbackSide ?? "—"} m · Rear {site.setbackRear ?? "—"} m</dd></>}
                    {site.utilities && <><dt className="text-[var(--dim)]">Utilities</dt><dd className="font-medium">{site.utilities}</dd></>}
                    {site.nearbyInfrastructure && <><dt className="text-[var(--dim)]">Nearby infrastructure</dt><dd className="font-medium">{site.nearbyInfrastructure}</dd></>}
                    {site.drainageNotes && <><dt className="text-[var(--dim)]">Drainage</dt><dd className="font-medium">{site.drainageNotes}</dd></>}
                    {site.planningNotes && <><dt className="text-[var(--dim)]">Planning notes</dt><dd className="font-medium">{site.planningNotes}</dd></>}
                    {site.constraints && <><dt className="text-[var(--dim)]">Constraints</dt><dd className="font-medium">{site.constraints}</dd></>}
                  </dl>
                  <p className="mt-2 font-mono text-xs text-[var(--dim)]">
                    SOURCE: {site.sourceName || "not recorded"} · CONFIDENCE: {site.confidence.toUpperCase()}
                  </p>
                </div>
              )}
              {data.gis && (
                <div>
                  <p className="text-xs font-semibold text-[var(--dim)]">GIS SNAPSHOT — PLACE AND NEARBY FEATURES</p>
                  <p className="mt-1 text-sm leading-relaxed">
                    {data.gis.placeName || `${data.gis.latitude.toFixed(4)}, ${data.gis.longitude.toFixed(4)}`}
                    {data.gis.nearbyTotal > 0 && (
                      <> — {data.gis.nearbyTotal} nearby feature{data.gis.nearbyTotal === 1 ? "" : "s"}: {data.gis.nearbyCounts.map((c) => `${c.kind} (${c.count})`).join(", ")}</>
                    )}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[var(--dim)]">
                    FETCHED {fmtDay(data.gis.fetchedAt)} · {data.gis.status.toUpperCase()} · OpenStreetMap / Overpass — community data, not an authoritative survey
                  </p>
                </div>
              )}
              {data.parcels.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-[var(--dim)]">PARCELS LINKED TO THIS PROJECT</p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {data.parcels.map((pc) => (
                      <li key={pc.id} className="flex flex-wrap gap-x-2">
                        <span className="font-semibold">{pc.parcelRef}</span>
                        <span className="text-[var(--dim)]">{pc.areaM2.toLocaleString()} m² · {pc.landUse}{pc.locality ? ` · ${pc.locality}` : ""} · permit: {pc.permitStatus}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div>
                <p className="text-xs font-semibold text-[var(--dim)]">FIT IN THE NEIGHBOURHOOD — FROM THE RECORD ONLY</p>
                <p className="mt-1 text-sm leading-relaxed">{data.fitNote}</p>
              </div>
            </>
          )}

          {data.observations.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[var(--dim)]">RECORDED OBSERVATIONS ({data.observations.length})</p>
              <ul className="mt-2 space-y-2">
                {data.observations.map((o) => (
                  <li key={o.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-mono text-[11px] font-bold text-[var(--accent)]">{o.categoryLabel.toUpperCase()}</span>
                      <span className="min-w-0 flex-1 font-semibold">{o.title}</span>
                      <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(o.id)} className={ghostBtn}>
                        Remove
                      </button>
                    </div>
                    {o.detail && <p className="mt-1 text-sm leading-relaxed">{o.detail}</p>}
                    <p className="mt-1 font-mono text-xs text-[var(--dim)]">SOURCE: {o.source} · RECORDED BY {o.recordedBy} · {fmtDay(o.createdAt)}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <form className="space-y-2 rounded-xl border border-[var(--border)] px-4 py-3"
            onSubmit={(e) => { e.preventDefault(); if (!save.isPending) save.mutate(); }}>
            <p className="text-xs font-semibold text-[var(--dim)]">RECORD AN OBSERVATION ABOUT THE NEIGHBOURHOOD</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Category">
                <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Observation category" className={inputCls}>
                  {URBAN_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </Field>
              <Field label="Observation">
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. The access road floods after heavy rain" aria-label="Observation title" className={inputCls} {...FIELDS.recordUrbanObservation.title} />
              </Field>
            </div>
            <Field label="Detail">
              <textarea value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="What was actually seen or read — not a guess." rows={2} aria-label="Observation detail" className={inputCls} {...FIELDS.recordUrbanObservation.detail} />
            </Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Source — where did this come from?">
                <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="e.g. Site visit, 28 Dec 2026" aria-label="Observation source" className={inputCls} {...FIELDS.recordUrbanObservation.source} />
              </Field>
              <Field label="Recorded by">
                <input value={recordedBy} onChange={(e) => setRecordedBy(e.target.value)} placeholder="Your name" aria-label="Recorded by" className={inputCls} {...FIELDS.recordUrbanObservation.recordedBy} />
              </Field>
            </div>
            <button type="submit" disabled={!title.trim() || !source.trim() || !recordedBy.trim() || save.isPending} className={primaryBtn}>
              {save.isPending ? "Recording…" : "Record observation"}
            </button>
            {message && <p className="text-sm font-medium text-[var(--success)]" role="status">{message}</p>}
            {error && <ErrorLine error={error} />}
          </form>

          <div className="rounded-xl border border-[var(--border)] px-4 py-3">
            <p className="text-xs font-semibold text-[var(--dim)]">NOT AVAILABLE — DO NOT RELY ON THIS PANEL FOR THESE</p>
            <ul className="mt-2 space-y-1.5 text-sm leading-relaxed">
              {data.unavailable.map((u) => (
                <li key={u.layer} className="flex flex-wrap gap-x-2">
                  <span className="font-semibold">{u.layer}</span>
                  <span className="text-[var(--dim)]">{u.note}</span>
                  <span className="font-mono text-xs text-[var(--dim)]">NEEDS: {u.neededSource}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* 2. What-If Simulation Engine (Intelligence)                         */
/* ------------------------------------------------------------------ */

function ScenarioResult({ scenario, currency }: { scenario: Scenario; currency: string }) {
  const r = scenario.result;
  if (!r) return null;
  const byArea = new Map<string, { area: string; text: string }[]>();
  for (const e of r.effects) {
    const list = byArea.get(e.area) ?? [];
    list.push(e);
    byArea.set(e.area, list);
  }
  return (
    <div className="mt-3 space-y-3 border-t border-[var(--border)] pt-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <div><p className="text-xs font-semibold text-[var(--dim)]">BASELINE — PRICED BOQ</p><p className="mt-0.5 font-mono text-sm font-bold">{money(currency, r.baseline.boqTotal)}</p></div>
        <div><p className="text-xs font-semibold text-[var(--dim)]">BASELINE — BUDGET</p><p className="mt-0.5 font-mono text-sm font-bold">{r.baseline.budget != null ? money(currency, r.baseline.budget) : "Not recorded"}</p></div>
        <div><p className="text-xs font-semibold text-[var(--dim)]">BASELINE — PROGRAMME</p><p className="mt-0.5 font-mono text-sm font-bold">{r.baseline.scheduleEnd ? `${r.baseline.scheduleDays} days · ends ${fmtDay(r.baseline.scheduleEnd)}` : "Not recorded"}</p></div>
      </div>
      {[...byArea.entries()].map(([area, effects]) => (
        <div key={area}>
          <p className="text-xs font-semibold text-[var(--dim)]">{(EFFECT_AREA_LABELS[area] ?? area).toUpperCase()}</p>
          <ul className="mt-1 space-y-1 text-sm leading-relaxed">
            {effects.map((e, i) => <li key={i}>• {e.text}</li>)}
          </ul>
        </div>
      ))}
      <div>
        <p className="text-xs font-semibold text-[var(--dim)]">ASSUMPTIONS</p>
        <ul className="mt-1 space-y-1 text-sm leading-relaxed text-[var(--dim)]">
          {r.assumptions.map((a, i) => <li key={i}>• {a}</li>)}
        </ul>
      </div>
      <div>
        <p className="text-xs font-semibold text-[var(--dim)]">SOURCES</p>
        <ul className="mt-1 space-y-1 text-sm leading-relaxed text-[var(--dim)]">
          {r.sources.map((s, i) => <li key={i}>• {s}</li>)}
        </ul>
      </div>
      {r.unknowns.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-[var(--dim)]">WHAT IS UNKNOWN</p>
          <ul className="mt-1 space-y-1 text-sm leading-relaxed text-[var(--dim)]">
            {r.unknowns.map((u, i) => <li key={i}>• {u}</li>)}
          </ul>
        </div>
      )}
      <p className="text-[13px] leading-relaxed text-[var(--dim)]">{r.disclaimer}</p>
    </div>
  );
}

export function WhatIfPanel({ projectId, invalidate }: {
  projectId: number; invalidate: () => void;
}) {
  const q = useWhatIf(projectId);
  const refresh = useInnovationRefresh(projectId, invalidate);
  const [name, setName] = useState("");
  const [kind, setKind] = useState("add_floor");
  const [percent, setPercent] = useState("15");
  const [weeks, setWeeks] = useState("4");
  const [floors, setFloors] = useState("1");
  const [material, setMaterial] = useState("");
  const [system, setSystem] = useState("");
  const [description, setDescription] = useState("");
  const [createdBy, setCreatedBy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const create = useMutation({
    mutationFn: () => api.createWhatIfScenario({
      projectId, name: name.trim(),
      kind: kind as "add_floor" | "structural_change" | "budget_cut" | "material_unavailable" | "delay" | "facade_alternative",
      percent: kind === "budget_cut" ? Number(percent) || null : null,
      weeks: kind === "delay" ? Number(weeks) || null : null,
      floors: kind === "add_floor" ? Number(floors) || null : null,
      material: material.trim(), system: system.trim(), description: description.trim(),
      createdBy: createdBy.trim(),
    }),
    onSuccess: () => {
      setName(""); setMaterial(""); setSystem(""); setDescription(""); setError("");
      setMessage("Scenario created as a draft — compute it to compare it against the project record.");
      refresh();
    },
    onError: (e) => { setError(errMsg(e, "That scenario couldn't be created.")); setMessage(""); },
  });
  const compute = useMutation({
    mutationFn: (id: number) => api.computeWhatIfScenario({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "That scenario couldn't be computed.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteWhatIfScenario({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "That scenario couldn't be removed.")),
  });

  const data = q.data;
  const kindHint = WHAT_IF_KINDS.find((k) => k.id === kind)?.hint ?? "";

  return (
    <Panel id="intelligence-what-if" title="What-If Simulation Engine" sub="Test a decision before committing — against this project's own BOQ, programme, model and change record. A scenario is a comparison, not a forecast and not certified engineering. Creating or computing one changes nothing in the project.">
      {q.isPending ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Reading the baseline and scenarios…</p>
      ) : q.isError ? (
        <ErrorLine error={errMsg(q.error, "The What-If Engine couldn't load.")} />
      ) : data && (
        <div className="mt-3 space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div><p className="text-xs font-semibold text-[var(--dim)]">PRICED BOQ TOTAL</p><p className="mt-0.5 font-mono text-sm font-bold">{money(data.currency, data.baseline.boqTotal)}</p><p className="text-xs text-[var(--dim)]">{data.baseline.boqLines} lines</p></div>
            <div><p className="text-xs font-semibold text-[var(--dim)]">BUDGET</p><p className="mt-0.5 font-mono text-sm font-bold">{data.baseline.budget != null ? money(data.currency, data.baseline.budget) : "Not recorded"}</p></div>
            <div><p className="text-xs font-semibold text-[var(--dim)]">FLOORS MODELLED</p><p className="mt-0.5 font-mono text-sm font-bold">{data.baseline.floors}</p></div>
            <div><p className="text-xs font-semibold text-[var(--dim)]">PROGRAMME</p><p className="mt-0.5 font-mono text-sm font-bold">{data.baseline.scheduleEnd ? `${data.baseline.scheduleDays} days · ends ${fmtDay(data.baseline.scheduleEnd)}` : "Not recorded"}</p><p className="text-xs text-[var(--dim)]">{data.baseline.scheduleItems} items</p></div>
          </div>

          {data.scenarios.length === 0 ? (
            <Empty title="No scenario yet">
              Ask the first what-if — add a floor, cut the budget, lose a material, slip the
              programme — and the engine compares it with the record. Where the record has no
              figure, the scenario says so instead of guessing.
            </Empty>
          ) : (
            <ul className="space-y-3">
              {data.scenarios.map((s) => (
                <li key={s.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-[11px] font-bold text-[var(--accent)]">{s.kindLabel.toUpperCase()}</span>
                    <span className="min-w-0 flex-1 font-semibold">{s.name}</span>
                    <span className="font-mono text-[11px] font-bold text-[var(--dim)]">{s.status === "computed" ? `COMPUTED ${fmtDay(s.computedAt)}` : "DRAFT"}</span>
                    {s.status === "draft" && (
                      <button type="button" disabled={compute.isPending} onClick={() => compute.mutate(s.id)} className={primaryBtn}>
                        {compute.isPending ? "Computing…" : "Compute"}
                      </button>
                    )}
                    <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(s.id)} className={ghostBtn}>
                      Remove
                    </button>
                  </div>
                  <p className="mt-1 font-mono text-xs text-[var(--dim)]">
                    TESTED BY {s.createdBy} · {fmtDay(s.createdAt)}
                    {s.kind === "budget_cut" && typeof s.parameters.percent === "number" ? ` · budget −${s.parameters.percent}%` : ""}
                    {s.kind === "delay" && typeof s.parameters.weeks === "number" ? ` · +${s.parameters.weeks} weeks` : ""}
                    {s.kind === "add_floor" && typeof s.parameters.floors === "number" ? ` · +${s.parameters.floors} floor${s.parameters.floors === 1 ? "" : "s"}` : ""}
                    {s.kind === "material_unavailable" && typeof s.parameters.material === "string" ? ` · ${s.parameters.material}` : ""}
                    {s.kind === "facade_alternative" && typeof s.parameters.system === "string" ? ` · ${s.parameters.system}` : ""}
                    {s.kind === "structural_change" && typeof s.parameters.description === "string" ? ` · ${s.parameters.description}` : ""}
                  </p>
                  <ScenarioResult scenario={s} currency={data.currency} />
                </li>
              ))}
            </ul>
          )}

          <form className="space-y-2 rounded-xl border border-[var(--border)] px-4 py-3"
            onSubmit={(e) => { e.preventDefault(); if (!create.isPending) create.mutate(); }}>
            <p className="text-xs font-semibold text-[var(--dim)]">ASK A WHAT-IF</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Scenario — the decision being tested">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. What if the budget falls by 15%?" aria-label="Scenario name" className={inputCls} {...FIELDS.createWhatIfScenario.name} />
              </Field>
              <Field label="Question">
                <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Scenario kind" className={inputCls}>
                  {WHAT_IF_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                </select>
              </Field>
            </div>
            <Field label={kindHint}>
              {kind === "budget_cut" && (
                <input value={percent} onChange={(e) => setPercent(e.target.value)} inputMode="numeric" placeholder="15" aria-label="Budget cut percentage" className={inputCls} {...FIELDS.createWhatIfScenario.percent} />
              )}
              {kind === "delay" && (
                <input value={weeks} onChange={(e) => setWeeks(e.target.value)} inputMode="numeric" placeholder="4" aria-label="Delay in weeks" className={inputCls} {...FIELDS.createWhatIfScenario.weeks} />
              )}
              {kind === "add_floor" && (
                <input value={floors} onChange={(e) => setFloors(e.target.value)} inputMode="numeric" placeholder="1" aria-label="Floors to add" className={inputCls} {...FIELDS.createWhatIfScenario.floors} />
              )}
              {kind === "material_unavailable" && (
                <input value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="e.g. cement" aria-label="Unavailable material" className={inputCls} {...FIELDS.createWhatIfScenario.material} />
              )}
              {kind === "facade_alternative" && (
                <input value={system} onChange={(e) => setSystem(e.target.value)} placeholder="e.g. Aluminium composite panels" aria-label="Alternative façade system" className={inputCls} {...FIELDS.createWhatIfScenario.system} />
              )}
              {kind === "structural_change" && (
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Move the stair core to the north wall and use a flat slab" rows={2} aria-label="Structural change description" className={inputCls} {...FIELDS.createWhatIfScenario.description} />
              )}
            </Field>
            <Field label="Tested by — your name">
              <input value={createdBy} onChange={(e) => setCreatedBy(e.target.value)} placeholder="Your name" aria-label="Tested by" className={inputCls} {...FIELDS.createWhatIfScenario.createdBy} />
            </Field>
            <button type="submit" disabled={!name.trim() || !createdBy.trim() || create.isPending} className={primaryBtn}>
              {create.isPending ? "Creating…" : "Create scenario"}
            </button>
            {message && <p className="text-sm font-medium text-[var(--success)]" role="status">{message}</p>}
            {error && <ErrorLine error={error} />}
          </form>
          <p className="text-[13px] leading-relaxed text-[var(--dim)]">{data.disclaimer}</p>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Autonomous Project Workflows (Intelligence)                      */
/* ------------------------------------------------------------------ */

export function AutonomousWorkflowsPanel({ projectId, invalidate }: {
  projectId: number; invalidate: () => void;
}) {
  const q = useAutonomousRuns(projectId);
  const refresh = useInnovationRefresh(projectId, invalidate);
  const [template, setTemplate] = useState("design_review");
  const [scope, setScope] = useState("");
  const [authoriser, setAuthoriser] = useState("");
  const [createdBy, setCreatedBy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [reviewer, setReviewer] = useState<Record<number, string>>({});
  const [reviewNote, setReviewNote] = useState<Record<number, string>>({});
  const [decision, setDecision] = useState<Record<number, "approved" | "rejected">>({});

  const start = useMutation({
    mutationFn: () => api.runAutonomousWorkflow({
      projectId,
      template: template as "design_review" | "coordination_check",
      scope: scope.trim(), authoriser: authoriser.trim(), createdBy: createdBy.trim(),
    }),
    onSuccess: (r) => {
      setScope(""); setError("");
      setMessage(`Run started — ${r.findingCount} finding${r.findingCount === 1 ? "" : "s"}, ${r.preparedTaskCount} review task${r.preparedTaskCount === 1 ? "" : "s"} prepared. Nothing was applied; a named reviewer must approve it first.`);
      refresh();
    },
    onError: (e) => { setError(errMsg(e, "That run couldn't be started.")); setMessage(""); },
  });
  const review = useMutation({
    mutationFn: (args: { id: number; decision: "approved" | "rejected"; reviewedBy: string; reviewNote: string }) =>
      api.reviewAutonomousRun(args),
    onSuccess: (r, v) => {
      setError("");
      setMessage(v.decision === "approved"
        ? `Run approved — ${r.tasksCreated} review task${r.tasksCreated === 1 ? "" : "s"} created in their divisions. Nothing else was changed.`
        : "Run rejected — no tasks were created.");
      refresh();
    },
    onError: (e) => { setError(errMsg(e, "That review couldn't be recorded.")); setMessage(""); },
  });

  const data = q.data;

  return (
    <Panel id="intelligence-autonomous" title="Autonomous Project Workflows" sub="Authorised AI agents carry out a controlled, multi-step task — inspect the record, organise the findings, prepare review tasks. A run approves no engineering work, issues no construction instruction and changes nothing: its report is a proposal, and a named reviewer approves or rejects it before anything is applied.">
      {q.isPending ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Reading the runs…</p>
      ) : q.isError ? (
        <ErrorLine error={errMsg(q.error, "Autonomous workflows couldn't load.")} />
      ) : data && (
        <div className="mt-3 space-y-4">
          {data.runs.length === 0 ? (
            <Empty title="No run yet">
              Start the first one — a preliminary design review, or a coordination check. The
              agents read this project's record and prepare a report; nothing is applied until
              a named person reviews it.
            </Empty>
          ) : (
            <ul className="space-y-3">
              {data.runs.map((run) => {
                const rb = reviewer[run.id] ?? "";
                const rn = reviewNote[run.id] ?? "";
                const dec = decision[run.id] ?? "approved";
                return (
                  <li key={run.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-mono text-[11px] font-bold text-[var(--accent)]">{run.templateLabel.toUpperCase()}</span>
                      <span className="min-w-0 flex-1 font-semibold">
                        {run.report.findings.length} finding{run.report.findings.length === 1 ? "" : "s"} · {run.report.preparedTasks.length} review task{run.report.preparedTasks.length === 1 ? "" : "s"} prepared
                      </span>
                      <RunStatusChip status={run.status} />
                    </div>
                    <p className="mt-1 font-mono text-xs text-[var(--dim)]">
                      AUTHORISED BY {run.authoriser} · STARTED BY {run.createdBy} · {fmtDay(run.createdAt)}
                      {run.scope ? ` · SCOPE: ${run.scope}` : ""}
                    </p>
                    {run.report.cleanNote && (
                      <p className="mt-2 text-sm leading-relaxed">{run.report.cleanNote}</p>
                    )}
                    {run.report.findings.length > 0 && (
                      <ul className="mt-2 space-y-2">
                        {run.report.findings.map((f, i) => (
                          <li key={i} className="rounded-lg border border-[var(--border)] px-3 py-2">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <SeverityChip severity={f.severity} />
                              <span className="font-mono text-[11px] font-bold text-[var(--dim)]">{f.area.toUpperCase()}</span>
                              <span className="min-w-0 flex-1 text-sm font-semibold">{f.title}</span>
                            </div>
                            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{f.detail}</p>
                            <p className="mt-0.5 font-mono text-xs text-[var(--dim)]">SOURCE: {f.source}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                    {run.report.preparedTasks.length > 0 && (
                      <div className="mt-2">
                        <p className="text-xs font-semibold text-[var(--dim)]">PREPARED REVIEW TASKS — CREATED ONLY IF A REVIEWER APPROVES</p>
                        <ul className="mt-1 space-y-1 text-sm">
                          {run.report.preparedTasks.map((t, i) => (
                            <li key={i} className="flex flex-wrap gap-x-2">
                              <SeverityChip severity={t.severity} />
                              <span className="font-mono text-[11px] font-bold text-[var(--dim)]">{t.division.toUpperCase()}</span>
                              <span>{t.title}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">{run.report.limits}</p>
                    {run.status === "awaiting_review" ? (
                      <form className="mt-3 space-y-2 rounded-xl border border-[var(--border)] px-4 py-3"
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!review.isPending && rb.trim() && rn.trim())
                            review.mutate({ id: run.id, decision: dec, reviewedBy: rb.trim(), reviewNote: rn.trim() });
                        }}>
                        <p className="text-xs font-semibold text-[var(--dim)]">HUMAN REVIEW — NOTHING IS APPLIED UNTIL YOU DECIDE</p>
                        <div className="flex flex-wrap gap-2" role="group" aria-label="Review decision">
                          {(["approved", "rejected"] as const).map((d) => (
                            <button key={d} type="button" aria-pressed={dec === d}
                              onClick={() => setDecision((m) => ({ ...m, [run.id]: d }))}
                              className={`rounded-lg border px-4 py-2 text-sm font-bold ${dec === d ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent)]" : "border-[var(--border)]"}`}>
                              {d === "approved" ? "Approve — create the review tasks" : "Reject — create nothing"}
                            </button>
                          ))}
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <Field label="Reviewed by — your name">
                            <input value={rb} onChange={(e) => setReviewer((m) => ({ ...m, [run.id]: e.target.value }))} placeholder="Your name" aria-label="Reviewed by" className={inputCls} {...FIELDS.reviewAutonomousRun.reviewedBy} />
                          </Field>
                          <Field label="Decision note — what you decided and why">
                            <input value={rn} onChange={(e) => setReviewNote((m) => ({ ...m, [run.id]: e.target.value }))} placeholder="e.g. Approved — the findings match the record" aria-label="Review note" className={inputCls} {...FIELDS.reviewAutonomousRun.reviewNote} />
                          </Field>
                        </div>
                        <button type="submit" disabled={!rb.trim() || !rn.trim() || review.isPending} className={primaryBtn}>
                          {review.isPending ? "Recording…" : "Record review"}
                        </button>
                      </form>
                    ) : (
                      <p className="mt-2 text-sm leading-relaxed">
                        <span className="font-semibold">{run.status === "approved" ? "Approved" : "Rejected"} by {run.reviewedBy}</span>
                        {run.reviewedAt ? ` · ${fmtDay(run.reviewedAt)}` : ""} — {run.reviewNote}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <form className="space-y-2 rounded-xl border border-[var(--border)] px-4 py-3"
            onSubmit={(e) => { e.preventDefault(); if (!start.isPending) start.mutate(); }}>
            <p className="text-xs font-semibold text-[var(--dim)]">START A CONTROLLED RUN</p>
            <p className="text-[13px] leading-relaxed text-[var(--dim)]">
              The agents inspect this project's record only — checks, approvals, change proposals,
              issues, RFIs, BOQ, programme and tasks. They prepare a report and review tasks. They
              do not approve engineering work, issue construction instructions or change anything.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Task">
                <select value={template} onChange={(e) => setTemplate(e.target.value)} aria-label="Run template" className={inputCls}>
                  <option value="design_review">Prepare a preliminary design review and identify outstanding coordination issues</option>
                  <option value="coordination_check">Coordination check — clashes, reviews, submittals, issues and RFIs</option>
                </select>
              </Field>
              <Field label="Scope — what should the run cover? (optional)">
                <input value={scope} onChange={(e) => setScope(e.target.value)} placeholder="e.g. Structure and MEP only" aria-label="Run scope" className={inputCls} {...FIELDS.runAutonomousWorkflow.scope} />
              </Field>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Authorised by — the named authoriser">
                <input value={authoriser} onChange={(e) => setAuthoriser(e.target.value)} placeholder="Name of the person authorising this run" aria-label="Authoriser" className={inputCls} {...FIELDS.runAutonomousWorkflow.authoriser} />
              </Field>
              <Field label="Started by — your name">
                <input value={createdBy} onChange={(e) => setCreatedBy(e.target.value)} placeholder="Your name" aria-label="Started by" className={inputCls} {...FIELDS.runAutonomousWorkflow.createdBy} />
              </Field>
            </div>
            <button type="submit" disabled={!authoriser.trim() || !createdBy.trim() || start.isPending} className={primaryBtn}>
              {start.isPending ? "Running…" : "Start run"}
            </button>
            {message && <p className="text-sm font-medium text-[var(--success)]" role="status">{message}</p>}
            {error && <ErrorLine error={error} />}
          </form>
        </div>
      )}
    </Panel>
  );
}
