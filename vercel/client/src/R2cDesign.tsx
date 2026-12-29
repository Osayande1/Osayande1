/* R2cDesign.tsx — CLIENT UI for the ARCHSPHERE Reference-to-Construction
 * Complete Building Development Engine: design stages (site, architectural,
 * structural, services, complete model). Workspace app only.
 *
 * Four panels, each loading its own data through api.r2cGetEngine:
 *   R2cSitePanel         — workflow step 4, site & ground investigation
 *   R2cArchitecturalPanel — workflow step 5, architectural design
 *   R2cEngineeringPanel  — workflow step 6, structural + services
 *   R2cModelPanel        — workflow step 7, complete building model
 *
 * NOTE ON TYPES (2026-12-29): the sibling server subagent owns
 * `r2cTypes.ts` and the `r2c*` server actions, and both have now landed.
 * Shared types are imported from `./r2cTypes` as instructed. That file
 * types `siteReport`, `stages` and `approvals` inside its
 * `R2cEngineData` as `unknown` (the step panels own them), so this file
 * narrows those three to the exact shapes of the server zod schemas in
 * `server/src/r2c.ts` (`r2cSiteReportSchema`, `r2cStageSchema`,
 * `r2cApprovalSchema`) — the server shape wins if they ever differ.
 *
 * Honesty rules, as throughout ARCHSPHERE: no invented data, no fake
 * calculations, no claim of certified engineering, no member size ever
 * computed or prescribed here. Every stage is PRELIMINARY — NOT APPROVED
 * FOR CONSTRUCTION until a named approval exists.
 */

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { briefRooms } from "./r2cTypes";
import type { R2cBrief, R2cReference, R2cWorkflow } from "./r2cTypes";
import { DeleteBtn, Empty, ErrorLine, FIELDS, errMsg, Field, ghostBtn, inputCls, Panel, primaryBtn } from "./ui";

export interface R2cPanelProps {
  projectId: number;
  onChanged: () => void;
}

/* ---------------- R2C types ---------------- */

export type R2cStageKey = "architectural" | "structural" | "services" | "model";
export type R2cStageStatus = "preliminary" | "in_review" | "approved";

/** Exact shape of server r2cSiteReportSchema. Each investigation section
 * is a free-form record; this client writes `{ text }` and reads `text`
 * back (falling back to `value` / `finding` / `notes` if another writer
 * used those keys). Groundwater and flood risk are plain strings. */
export interface R2cSiteReport {
  id: number;
  projectId: number;
  survey: Record<string, unknown>;
  topography: Record<string, unknown>;
  boundaries: Record<string, unknown>;
  levels: Record<string, unknown>;
  soil: Record<string, unknown>;
  groundwater: string;
  environment: Record<string, unknown>;
  floodRisk: string;
  climate: Record<string, unknown>;
  regulations: Record<string, unknown>;
  missing: string[];
  status: "draft" | "complete";
  updatedAt: string;
  createdAt: string;
}

/** Exact shape of server r2cStageSchema. */
export interface R2cStage<T = Record<string, unknown>> {
  id: number;
  projectId: number;
  stage: R2cStageKey;
  title: string;
  status: R2cStageStatus;
  content: T;
  updatedAt: string;
  createdAt: string;
}

/** Exact shape of server r2cApprovalSchema. */
export interface R2cApproval {
  id: number;
  projectId: number;
  stage: string;
  approverName: string;
  approverRole: string;
  decision: "approved" | "rejected" | "changes_requested";
  note: string;
  createdAt: string;
}

/** The r2cGetEngine payload, narrowed from the loose
 * `r2cTypes.R2cEngineData` (which leaves siteReport / stages /
 * approvals as `unknown`) to the exact server shapes, because these
 * panels render them. */
export interface R2cEngineData {
  workflow: R2cWorkflow | null;
  references: R2cReference[];
  brief: R2cBrief | null;
  siteReport: R2cSiteReport | null;
  stages: R2cStage[];
  issues: unknown[];
  documents: unknown[];
  approvals: R2cApproval[];
  coordination: Record<string, unknown> | null;
  packageReadiness: Record<string, unknown> | null;
}

/* Stage content shapes (free-form JSON on the server; these are the shapes
 * this client writes and reads). */
export interface ArchitecturalContent {
  concept: string;
  siteLayout: string;
  plans: string[];
  elevations: string[];
  sections: string[];
  roomSchedule: { name: string; area: string; floor: string }[];
  doorSchedule: { id: string; size: string }[];
  windowSchedule: { id: string; size: string }[];
  roofPlan: string;
  ceilingPlan: string;
  details: string[];
  materialSchedule: { material: string; finish: string; location: string }[];
  modelNote: string;
}

export interface StructuralContent {
  foundationType: string;
  footings: string;
  groundBeams: string;
  columns: string;
  beams: string;
  slabs: string;
  walls: string;
  roofStructure: string;
  reinforcement: string;
  connections: string;
  loadPaths: string;
  calculations: string[];
  memberSizesNote: string;
}

export interface ServicesContent {
  levels: string;
  earthworks: string;
  roads: string;
  drainage: string;
  stormwater: string;
  water: string;
  sanitary: string;
  electrical: string;
  lighting: string;
  mechanical: string;
  hvac: string;
  fire: string;
  communications: string;
  security: string;
  coordinated: string[];
}

export interface ModelContent {
  levels: number | null;
  spaces: number | null;
  walls: number | null;
  floors: number | null;
  roofs: number | null;
  doors: number | null;
  windows: number | null;
  stairs: number | null;
  columns: number | null;
  beams: number | null;
  foundations: number | null;
  services: string[];
  materials: string[];
  equipment: string[];
  classifications: string[];
  relationshipsNote: string;
  ifcNote: string;
}

/* ---------------- Shared helpers ---------------- */

function useR2cEngine(projectId: number) {
  return useQuery<R2cEngineData>({
    queryKey: ["r2c-engine", projectId],
    queryFn: () => api.r2cGetEngine({ projectId }),
  });
}

function stageOf(data: R2cEngineData | undefined, stage: R2cStageKey): R2cStage | undefined {
  return data?.stages.find((s) => s.stage === stage);
}

function asRecord(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** Read the finding text out of a site-section record (`{ text }` as
 * written by this client; `value` / `finding` / `notes` as fallbacks). */
function sectionText(v: Record<string, unknown>): string {
  const t = v.text ?? v.value ?? v.finding ?? v.notes;
  return typeof t === "string" ? t : "";
}

function asStr(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function asNumStr(v: unknown): string {
  return typeof v === "number" && Number.isFinite(v) ? String(v) : "";
}

function asStrList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function asRoomSchedule(v: unknown): { name: string; area: string; floor: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .map((r) => ({ name: asStr(r.name), area: asStr(r.area) || asNumStr(r.area), floor: asStr(r.floor) }));
}

function asIdSizeSchedule(v: unknown): { id: string; size: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .map((r) => ({ id: asStr(r.id), size: asStr(r.size) }));
}

function asMaterialSchedule(v: unknown): { material: string; finish: string; location: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null)
    .map((r) => ({ material: asStr(r.material), finish: asStr(r.finish), location: asStr(r.location) }));
}

function fmtWhen(raw: string | undefined): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** PRELIMINARY until a named approval with decision "approved" exists. */
function StageBadge({ approvals, stage }: { approvals: R2cApproval[]; stage: R2cStageKey }) {
  const approval = approvals.find((a) => a.stage === stage && a.decision === "approved");
  if (approval) {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[color-mix(in_srgb,var(--success)_15%,transparent)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--success)]">
        APPROVED — {approval.approverName}
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--warning-text)]">
      PRELIMINARY — NOT APPROVED FOR CONSTRUCTION
    </span>
  );
}

function SaveBar({ saving, savedAt, error, onSave, saveLabel }: {
  saving: boolean;
  savedAt: string | null;
  error: string;
  onSave: () => void;
  saveLabel: string;
}) {
  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onSave} disabled={saving} className={primaryBtn}>
          {saving ? "Saving…" : saveLabel}
        </button>
        {savedAt && <span className="text-sm font-semibold text-[var(--success)]">Saved {savedAt}</span>}
      </div>
      <ErrorLine error={error} />
    </div>
  );
}

function StringListEditor({ label, hint, items, onChange, placeholder, addLabel }: {
  label: string;
  hint?: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  addLabel: string;
}) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    onChange([...items, v]);
    setDraft("");
  };
  return (
    <div>
      <Field label={label}>
        <span className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={placeholder}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
            className={`${inputCls} min-w-0 flex-1`}
          />
          <button type="button" onClick={add} disabled={!draft.trim()} className={ghostBtn}>{addLabel}</button>
        </span>
      </Field>
      {hint && <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{hint}</p>}
      {items.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {items.map((item, i) => (
            <li key={`${item}-${i}`} className="flex items-center gap-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 py-2">
              <span className="min-w-0 flex-1 break-words text-sm">{item}</span>
              <DeleteBtn label={`Remove ${item}`} onClick={() => onChange(items.filter((_, j) => j !== i))} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------- Step 4 — Site & ground investigation ---------------- */

const SITE_SECTIONS = [
  { key: "survey", label: "Survey", placeholder: "Boundary survey and setting out as recorded — surveyor, date, what was measured." },
  { key: "topography", label: "Topography", placeholder: "Ground shape, slopes, high and low points." },
  { key: "boundaries", label: "Boundaries", placeholder: "Plot edges, adjoining plots, fences, walls and any dispute or uncertainty." },
  { key: "levels", label: "Levels", placeholder: "Existing ground levels and the finished floor level datum." },
  { key: "soil", label: "Soil", placeholder: "Soil type and bearing found on site, and how it was found (trial pit, borehole, observation)." },
  { key: "groundwater", label: "Groundwater", placeholder: "Water table depth and any seasonal change observed." },
  { key: "environment", label: "Environment", placeholder: "Trees, vegetation, wildlife, contamination or heritage notes." },
  { key: "floodRisk", label: "Flood risk", placeholder: "Flood history, flood zone and drainage of the surrounding area." },
  { key: "climate", label: "Climate", placeholder: "Sun path, prevailing wind, rainfall and temperature range." },
  { key: "regulations", label: "Regulations", placeholder: "Planning, building control and local rules that apply to this plot." },
] as const;

type SiteKey = (typeof SITE_SECTIONS)[number]["key"];

const SITE_LABEL: Record<SiteKey, string> = Object.fromEntries(
  SITE_SECTIONS.map((s) => [s.key, s.label]),
) as Record<SiteKey, string>;

interface SiteForm {
  values: Record<SiteKey, string>;
  unknown: SiteKey[];
  status: "draft" | "complete";
}

function emptySiteForm(): SiteForm {
  return {
    values: {
      survey: "", topography: "", boundaries: "", levels: "", soil: "",
      groundwater: "", environment: "", floodRisk: "", climate: "", regulations: "",
    },
    unknown: [],
    status: "draft",
  };
}

function siteFormFromReport(report: R2cSiteReport | null): SiteForm {
  const form = emptySiteForm();
  if (!report) return form;
  (Object.keys(form.values) as SiteKey[]).forEach((k) => {
    const v = report[k];
    // Record sections carry the finding in `{ text }`; groundwater and
    // flood risk are plain strings on the server.
    form.values[k] = typeof v === "string" ? v : sectionText(v);
  });
  form.unknown = SITE_SECTIONS.filter((s) => report.missing.includes(s.label)).map((s) => s.key);
  form.status = report.status;
  return form;
}

/** Exact shape of the r2cSaveSiteReport request. Record sections are
 * sent as `{ text }`; groundwater and flood risk as plain strings. */
type SiteReportInput = {
  projectId: number;
  survey?: Record<string, unknown>;
  topography?: Record<string, unknown>;
  boundaries?: Record<string, unknown>;
  levels?: Record<string, unknown>;
  soil?: Record<string, unknown>;
  groundwater?: string;
  environment?: Record<string, unknown>;
  floodRisk?: string;
  climate?: Record<string, unknown>;
  regulations?: Record<string, unknown>;
  missing?: string[];
  status?: "draft" | "complete";
};

/** The ten sections split by their server shape. */
type SiteRecordKey =
  | "survey" | "topography" | "boundaries" | "levels" | "soil"
  | "environment" | "climate" | "regulations";
const SITE_RECORD_KEYS: SiteRecordKey[] = [
  "survey", "topography", "boundaries", "levels", "soil", "environment", "climate", "regulations",
];

export function R2cSitePanel({ projectId, onChanged }: R2cPanelProps) {
  const engine = useR2cEngine(projectId);
  const qc = useQueryClient();
  const [form, setForm] = useState<SiteForm | null>(null);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => { setForm(null); setSavedAt(null); }, [projectId]);
  useEffect(() => {
    if (engine.data && form === null) setForm(siteFormFromReport(engine.data.siteReport));
  }, [engine.data, form]);

  const save = useMutation({
    mutationFn: (input: SiteReportInput) => api.r2cSaveSiteReport(input),
    onSuccess: (res) => {
      if (res.siteReport) setForm(siteFormFromReport(res.siteReport));
      setSavedAt(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
      setError("");
      qc.invalidateQueries({ queryKey: ["r2c-engine", projectId] });
      onChanged();
    },
    onError: (e) => setError(errMsg(e, "Couldn't save the site report.")),
  });

  const savedMissing = engine.data?.siteReport?.missing ?? [];
  const localMissing = form?.unknown.map((k) => SITE_LABEL[k]) ?? [];
  const unsavedAdditions = localMissing.filter((m) => !savedMissing.includes(m));
  const pendingRemovals = savedMissing.filter((m) => !localMissing.includes(m));

  const saveReport = () => {
    if (!form) return;
    const payload: SiteReportInput = {
      projectId,
      missing: localMissing,
      status: form.status,
    };
    // Every section is sent, so the saved report matches the form. A
    // section ticked "Not yet known" keeps its text (if any) in the
    // record — the missing list, not deletion, is what marks it unknown.
    SITE_RECORD_KEYS.forEach((k) => {
      payload[k] = { text: form.values[k].trim() };
    });
    payload.groundwater = form.values.groundwater.trim();
    payload.floodRisk = form.values.floodRisk.trim();
    setError("");
    save.mutate(payload);
  };

  return (
    <Panel
      id="r2c-site"
      title="Site & ground investigation"
      sub="Workflow step 4 — Record what the site survey and ground investigation found. Anything not yet known goes on the missing list, in plain sight — never treated as known."
      action={
        form ? (
          <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11.5px] font-bold ${
            form.status === "complete"
              ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"
              : "bg-[var(--surface-3)] text-[var(--dim)]"
          }`}>
            {form.status === "complete" ? "COMPLETE" : "DRAFT"}
          </span>
        ) : undefined
      }
    >
      {engine.isPending || form === null ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Loading the site report…</p>
      ) : engine.isError || !engine.data ? (
        <div className="mt-3">
          <p className="text-sm text-[var(--danger)]">The site report couldn't load.</p>
          <button type="button" onClick={() => engine.refetch()} className={`${ghostBtn} mt-2`}>Try again</button>
        </div>
      ) : (
        <>
          {/* Missing essential information — always visible, never hidden. */}
          <div className="mt-4 rounded-md border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] bg-[color-mix(in_srgb,var(--amber)_8%,transparent)] px-4 py-3">
            <h4 className="text-sm font-bold">Missing essential information</h4>
            {savedMissing.length === 0 && localMissing.length === 0 ? (
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                Nothing flagged as missing. Tick “Not yet known” on any section below to add it here.
              </p>
            ) : (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                {savedMissing.map((m) => <li key={m} className="break-words">{m}</li>)}
                {unsavedAdditions.map((m) => (
                  <li key={`new-${m}`} className="break-words">
                    {m} <span className="text-xs font-semibold text-[var(--dim)]">(not saved yet)</span>
                  </li>
                ))}
              </ul>
            )}
            {pendingRemovals.length > 0 && (
              <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                Will be removed from the list when you save: {pendingRemovals.join(", ")}.
              </p>
            )}
            <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
              This list stays visible until the information is recorded. Nothing on this list is treated as known.
            </p>
          </div>

          <div className="mt-5 space-y-4">
            {SITE_SECTIONS.map((s) => {
              const isUnknown = form.unknown.includes(s.key);
              return (
                <div key={s.key} className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] p-3">
                  <Field label={s.label}>
                    <textarea
                      value={form.values[s.key]}
                      disabled={isUnknown}
                      onChange={(e) => setForm({ ...form, values: { ...form.values, [s.key]: e.target.value } })}
                      rows={3}
                      maxLength={s.key === "floodRisk" ? 200 : s.key === "groundwater" ? 2000 : undefined}
                      placeholder={isUnknown ? "Not yet known — ticked below." : s.placeholder}
                      className={inputCls}
                    />
                  </Field>
                  {s.key === "floodRisk" && (
                    <p className="mt-1 text-xs text-[var(--dim)]">Kept short on purpose — 200 characters maximum.</p>
                  )}
                  <label className="mt-2 flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={isUnknown}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
                      onChange={(e) => setForm({
                        ...form,
                        unknown: e.target.checked
                          ? [...form.unknown, s.key]
                          : form.unknown.filter((k) => k !== s.key),
                      })}
                    />
                    <span>Not yet known — add to the missing essential information list</span>
                  </label>
                </div>
              );
            })}
          </div>

          <div className="mt-5">
            <span className="block text-[13px] font-semibold text-[var(--dim)]">Report status</span>
            <div className="mt-1 flex flex-wrap gap-1.5" role="group" aria-label="Report status">
              {(["draft", "complete"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={form.status === s}
                  onClick={() => setForm({ ...form, status: s })}
                  className={`min-h-10 rounded-full px-4 text-sm font-bold ${
                    form.status === s
                      ? "bg-[var(--accent)] text-[var(--on-accent)]"
                      : "border border-[var(--border-strong)]"
                  }`}
                >
                  {s === "draft" ? "DRAFT" : "COMPLETE"}
                </button>
              ))}
            </div>
            {form.status === "complete" && localMissing.length > 0 && (
              <p className="mt-2 text-sm font-semibold text-[var(--warning-text)]">
                Marked complete with {localMissing.length} item{localMissing.length === 1 ? "" : "s"} still listed as
                missing essential information — the missing list stays shown above.
              </p>
            )}
            <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
              Only mark complete when you have checked the findings yourself. The missing list is shown alongside either way.
            </p>
          </div>

          <SaveBar saving={save.isPending} savedAt={savedAt} error={error} onSave={saveReport} saveLabel="Save site report" />
        </>
      )}
    </Panel>
  );
}

/* ---------------- Step 5 — Architectural design ---------------- */

interface ArchForm {
  title: string;
  concept: string;
  siteLayout: string;
  plans: string[];
  elevations: string[];
  sections: string[];
  roomSchedule: { name: string; area: string; floor: string }[];
  doorSchedule: { id: string; size: string }[];
  windowSchedule: { id: string; size: string }[];
  roofPlan: string;
  ceilingPlan: string;
  details: string[];
  materialSchedule: { material: string; finish: string; location: string }[];
  modelNote: string;
}

function emptyArchForm(): ArchForm {
  return {
    title: "Architectural design",
    concept: "", siteLayout: "", plans: [], elevations: [], sections: [],
    roomSchedule: [], doorSchedule: [], windowSchedule: [],
    roofPlan: "", ceilingPlan: "", details: [], materialSchedule: [], modelNote: "",
  };
}

function archFormFromStage(stage: R2cStage | undefined): ArchForm {
  const form = emptyArchForm();
  if (!stage) return form;
  form.title = stage.title || "Architectural design";
  const c = asRecord(stage.content);
  form.concept = asStr(c.concept);
  form.siteLayout = asStr(c.siteLayout);
  form.plans = asStrList(c.plans);
  form.elevations = asStrList(c.elevations);
  form.sections = asStrList(c.sections);
  form.roomSchedule = asRoomSchedule(c.roomSchedule);
  form.doorSchedule = asIdSizeSchedule(c.doorSchedule);
  form.windowSchedule = asIdSizeSchedule(c.windowSchedule);
  form.roofPlan = asStr(c.roofPlan);
  form.ceilingPlan = asStr(c.ceilingPlan);
  form.details = asStrList(c.details);
  form.materialSchedule = asMaterialSchedule(c.materialSchedule);
  form.modelNote = asStr(c.modelNote);
  return form;
}

function archContent(form: ArchForm): ArchitecturalContent {
  return {
    concept: form.concept,
    siteLayout: form.siteLayout,
    plans: form.plans,
    elevations: form.elevations,
    sections: form.sections,
    roomSchedule: form.roomSchedule,
    doorSchedule: form.doorSchedule,
    windowSchedule: form.windowSchedule,
    roofPlan: form.roofPlan,
    ceilingPlan: form.ceilingPlan,
    details: form.details,
    materialSchedule: form.materialSchedule,
    modelNote: form.modelNote,
  };
}

export function R2cArchitecturalPanel({ projectId, onChanged }: R2cPanelProps) {
  const engine = useR2cEngine(projectId);
  const qc = useQueryClient();
  const [form, setForm] = useState<ArchForm | null>(null);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => { setForm(null); setSavedAt(null); }, [projectId]);
  useEffect(() => {
    if (engine.data && form === null) setForm(archFormFromStage(stageOf(engine.data, "architectural")));
  }, [engine.data, form]);

  const stage = engine.data ? stageOf(engine.data, "architectural") : undefined;

  const save = useMutation({
    mutationFn: (input: { projectId: number; stage: R2cStageKey; title: string; content: Record<string, unknown> }) =>
      api.r2cSaveStage(input),
    onSuccess: () => {
      setSavedAt(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
      setError("");
      qc.invalidateQueries({ queryKey: ["r2c-engine", projectId] });
      onChanged();
    },
    onError: (e) => setError(errMsg(e, "Couldn't save the architectural design.")),
  });

  const saveStage = () => {
    if (!form) return;
    const title = form.title.trim() || "Architectural design";
    setError("");
    save.mutate({ projectId, stage: "architectural", title, content: { ...archContent(form) } });
  };

  const setRows = <K extends "roomSchedule" | "doorSchedule" | "windowSchedule" | "materialSchedule">(
    key: K, rows: ArchForm[K],
  ) => {
    if (!form) return;
    setForm({ ...form, [key]: rows });
  };

  return (
    <Panel
      id="r2c-architectural"
      title="Architectural design"
      sub="Workflow step 5 — Concept, drawings and schedules. Everything here is preliminary until a named approver signs it off. It must never be used as approved construction work."
      action={engine.data ? <StageBadge approvals={engine.data.approvals} stage="architectural" /> : undefined}
    >
      {engine.isPending || form === null ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Loading the architectural design…</p>
      ) : engine.isError || !engine.data ? (
        <div className="mt-3">
          <p className="text-sm text-[var(--danger)]">The architectural design couldn't load.</p>
          <button type="button" onClick={() => engine.refetch()} className={`${ghostBtn} mt-2`}>Try again</button>
        </div>
      ) : (
        <>
          {!stage && (
            <Empty title="No architectural design saved yet">
              Fill in the sections below and save — the design is recorded as preliminary until a named approver signs it off.
            </Empty>
          )}
          {stage && (
            <p className="mt-3 text-xs text-[var(--dim)]">Last saved {fmtWhen(stage.updatedAt)}</p>
          )}

          <div className="mt-4 space-y-4">
            <Field label="Stage title">
              <input {...FIELDS.r2cSaveStage.title} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} />
            </Field>

            <Field label="Design concept">
              <textarea value={form.concept} onChange={(e) => setForm({ ...form, concept: e.target.value })} rows={3}
                placeholder="The idea behind the building — form, light, how it sits on the plot."
                className={inputCls} />
            </Field>

            <Field label="Site layout">
              <textarea value={form.siteLayout} onChange={(e) => setForm({ ...form, siteLayout: e.target.value })} rows={3}
                placeholder="Where the building, access, parking, garden and services sit on the plot."
                className={inputCls} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <StringListEditor label="Floor plans" items={form.plans}
                onChange={(plans) => setForm({ ...form, plans })}
                placeholder="e.g. Ground floor plan" addLabel="Add plan" />
              <StringListEditor label="Elevations" items={form.elevations}
                onChange={(elevations) => setForm({ ...form, elevations })}
                placeholder="e.g. Front elevation" addLabel="Add elevation" />
              <StringListEditor label="Sections" items={form.sections}
                onChange={(sections) => setForm({ ...form, sections })}
                placeholder="e.g. Section A–A" addLabel="Add section" />
            </div>

            <div>
              <span className="block text-[13px] font-semibold text-[var(--dim)]">Room schedule</span>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">Every room in the design, with its area and floor.</p>
              <div className="mt-2 space-y-2">
                {form.roomSchedule.map((row, i) => (
                  <div key={i} className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] p-3">
                    <div className="grid gap-2 sm:grid-cols-[1fr_110px_110px_auto] sm:items-end">
                      <Field label="Room name">
                        <input value={row.name} placeholder="e.g. Living room"
                          onChange={(e) => setRows("roomSchedule", form.roomSchedule.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)))}
                          className={inputCls} />
                      </Field>
                      <Field label="Area (m²)">
                        <input value={row.area} inputMode="decimal" placeholder="e.g. 24.5"
                          onChange={(e) => setRows("roomSchedule", form.roomSchedule.map((r, j) => (j === i ? { ...r, area: e.target.value } : r)))}
                          className={inputCls} />
                      </Field>
                      <Field label="Floor">
                        <input value={row.floor} placeholder="e.g. Ground"
                          onChange={(e) => setRows("roomSchedule", form.roomSchedule.map((r, j) => (j === i ? { ...r, floor: e.target.value } : r)))}
                          className={inputCls} />
                      </Field>
                      <DeleteBtn label={`Remove room ${row.name || i + 1}`}
                        onClick={() => setRows("roomSchedule", form.roomSchedule.filter((_, j) => j !== i))} />
                    </div>
                  </div>
                ))}
              </div>
              <button type="button"
                onClick={() => setRows("roomSchedule", [...form.roomSchedule, { name: "", area: "", floor: "" }])}
                className={`${ghostBtn} mt-2`}>
                Add room
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span className="block text-[13px] font-semibold text-[var(--dim)]">Door schedule</span>
                <div className="mt-2 space-y-2">
                  {form.doorSchedule.map((row, i) => (
                    <div key={i} className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] p-3">
                      <div className="grid gap-2 sm:grid-cols-[1fr_130px_auto] sm:items-end">
                        <Field label="Door ID">
                          <input value={row.id} placeholder="e.g. D-01"
                            onChange={(e) => setRows("doorSchedule", form.doorSchedule.map((r, j) => (j === i ? { ...r, id: e.target.value } : r)))}
                            className={inputCls} />
                        </Field>
                        <Field label="Size">
                          <input value={row.size} placeholder="e.g. 900 × 2100"
                            onChange={(e) => setRows("doorSchedule", form.doorSchedule.map((r, j) => (j === i ? { ...r, size: e.target.value } : r)))}
                            className={inputCls} />
                        </Field>
                        <DeleteBtn label={`Remove door ${row.id || i + 1}`}
                          onClick={() => setRows("doorSchedule", form.doorSchedule.filter((_, j) => j !== i))} />
                      </div>
                    </div>
                  ))}
                </div>
                <button type="button"
                  onClick={() => setRows("doorSchedule", [...form.doorSchedule, { id: "", size: "" }])}
                  className={`${ghostBtn} mt-2`}>
                  Add door
                </button>
              </div>
              <div>
                <span className="block text-[13px] font-semibold text-[var(--dim)]">Window schedule</span>
                <div className="mt-2 space-y-2">
                  {form.windowSchedule.map((row, i) => (
                    <div key={i} className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] p-3">
                      <div className="grid gap-2 sm:grid-cols-[1fr_130px_auto] sm:items-end">
                        <Field label="Window ID">
                          <input value={row.id} placeholder="e.g. W-01"
                            onChange={(e) => setRows("windowSchedule", form.windowSchedule.map((r, j) => (j === i ? { ...r, id: e.target.value } : r)))}
                            className={inputCls} />
                        </Field>
                        <Field label="Size">
                          <input value={row.size} placeholder="e.g. 1500 × 1200"
                            onChange={(e) => setRows("windowSchedule", form.windowSchedule.map((r, j) => (j === i ? { ...r, size: e.target.value } : r)))}
                            className={inputCls} />
                        </Field>
                        <DeleteBtn label={`Remove window ${row.id || i + 1}`}
                          onClick={() => setRows("windowSchedule", form.windowSchedule.filter((_, j) => j !== i))} />
                      </div>
                    </div>
                  ))}
                </div>
                <button type="button"
                  onClick={() => setRows("windowSchedule", [...form.windowSchedule, { id: "", size: "" }])}
                  className={`${ghostBtn} mt-2`}>
                  Add window
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Roof plan">
                <textarea value={form.roofPlan} onChange={(e) => setForm({ ...form, roofPlan: e.target.value })} rows={3}
                  placeholder="Roof form, slopes, gutters, downpipes and access."
                  className={inputCls} />
              </Field>
              <Field label="Ceiling plan">
                <textarea value={form.ceilingPlan} onChange={(e) => setForm({ ...form, ceilingPlan: e.target.value })} rows={3}
                  placeholder="Ceiling heights, finishes and light positions, room by room."
                  className={inputCls} />
              </Field>
            </div>

            <StringListEditor label="Details" items={form.details}
              onChange={(details) => setForm({ ...form, details })}
              placeholder="e.g. Window head detail"
              hint="Named construction details — junctions, edges and fixings the builder must follow."
              addLabel="Add detail" />

            <div>
              <span className="block text-[13px] font-semibold text-[var(--dim)]">Material &amp; finishes schedule</span>
              <div className="mt-2 space-y-2">
                {form.materialSchedule.map((row, i) => (
                  <div key={i} className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] p-3">
                    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                      <Field label="Material">
                        <input value={row.material} placeholder="e.g. Plaster"
                          onChange={(e) => setRows("materialSchedule", form.materialSchedule.map((r, j) => (j === i ? { ...r, material: e.target.value } : r)))}
                          className={inputCls} />
                      </Field>
                      <Field label="Finish">
                        <input value={row.finish} placeholder="e.g. White emulsion"
                          onChange={(e) => setRows("materialSchedule", form.materialSchedule.map((r, j) => (j === i ? { ...r, finish: e.target.value } : r)))}
                          className={inputCls} />
                      </Field>
                      <Field label="Location">
                        <input value={row.location} placeholder="e.g. Living room walls"
                          onChange={(e) => setRows("materialSchedule", form.materialSchedule.map((r, j) => (j === i ? { ...r, location: e.target.value } : r)))}
                          className={inputCls} />
                      </Field>
                      <DeleteBtn label={`Remove material ${row.material || i + 1}`}
                        onClick={() => setRows("materialSchedule", form.materialSchedule.filter((_, j) => j !== i))} />
                    </div>
                  </div>
                ))}
              </div>
              <button type="button"
                onClick={() => setRows("materialSchedule", [...form.materialSchedule, { material: "", finish: "", location: "" }])}
                className={`${ghostBtn} mt-2`}>
                Add material
              </button>
            </div>

            <Field label="Drawings and model must agree — list any difference here">
              <textarea value={form.modelNote} onChange={(e) => setForm({ ...form, modelNote: e.target.value })} rows={3}
                placeholder="e.g. The first-floor plan shows a window the model does not have yet. Leave blank when drawings and model agree."
                className={inputCls} />
            </Field>
            <p className="-mt-2 text-xs leading-relaxed text-[var(--dim)]">
              Leave blank when the drawings and the model agree. Anything written here is stored with the architectural stage.
            </p>
          </div>

          <SaveBar saving={save.isPending} savedAt={savedAt} error={error} onSave={saveStage} saveLabel="Save architectural design" />
        </>
      )}
    </Panel>
  );
}

/* ---------------- Step 6 — Engineering: structural & services ---------------- */

const STRUCT_FIELDS = [
  { key: "foundationType", label: "Foundation type", hint: "For example strip footings, raft or piles — as determined by the engineer." },
  { key: "footings", label: "Footings / piles", hint: "What the engineer specified, and where." },
  { key: "groundBeams", label: "Ground beams", hint: "Layout and purpose as specified by the engineer." },
  { key: "columns", label: "Columns", hint: "Positions and role, as specified by the engineer." },
  { key: "beams", label: "Beams", hint: "Positions and role, as specified by the engineer." },
  { key: "slabs", label: "Slabs", hint: "Floor and roof slabs, as specified by the engineer." },
  { key: "walls", label: "Walls (structural)", hint: "Load-bearing walls, as specified by the engineer." },
  { key: "roofStructure", label: "Roof structure", hint: "Trusses, beams or slab — as specified by the engineer." },
  { key: "reinforcement", label: "Reinforcement", hint: "Bars, mesh and cover, as specified by the engineer." },
  { key: "connections", label: "Connections", hint: "How members join — column to beam, beam to slab, wall to foundation." },
  { key: "loadPaths", label: "Load paths", hint: "In plain words: how loads travel from the roof down to the foundations." },
] as const;

type StructKey = (typeof STRUCT_FIELDS)[number]["key"];

const SERVICE_FIELDS = [
  { key: "levels", label: "Levels & setting out" },
  { key: "earthworks", label: "Earthworks" },
  { key: "roads", label: "Roads & paving" },
  { key: "drainage", label: "Drainage (foul)" },
  { key: "stormwater", label: "Stormwater" },
  { key: "water", label: "Water supply" },
  { key: "sanitary", label: "Sanitary & plumbing" },
  { key: "electrical", label: "Electrical" },
  { key: "lighting", label: "Lighting" },
  { key: "mechanical", label: "Mechanical" },
  { key: "hvac", label: "Heating, ventilation & air conditioning (HVAC)" },
  { key: "fire", label: "Fire protection & detection" },
  { key: "communications", label: "Communications" },
  { key: "security", label: "Security" },
] as const;

type ServiceKey = (typeof SERVICE_FIELDS)[number]["key"];

interface StructForm {
  title: string;
  fields: Record<StructKey, string>;
  calculations: string[];
  memberSizesNote: string;
}

interface ServicesForm {
  title: string;
  fields: Record<ServiceKey, string>;
  coordinated: ServiceKey[];
}

function emptyStructForm(): StructForm {
  return {
    title: "Structural design",
    fields: {
      foundationType: "", footings: "", groundBeams: "", columns: "", beams: "",
      slabs: "", walls: "", roofStructure: "", reinforcement: "", connections: "", loadPaths: "",
    },
    calculations: [],
    memberSizesNote: "",
  };
}

function emptyServicesForm(): ServicesForm {
  return {
    title: "Building services",
    fields: {
      levels: "", earthworks: "", roads: "", drainage: "", stormwater: "", water: "",
      sanitary: "", electrical: "", lighting: "", mechanical: "", hvac: "", fire: "",
      communications: "", security: "",
    },
    coordinated: [],
  };
}

function structFormFromStage(stage: R2cStage | undefined): StructForm {
  const form = emptyStructForm();
  if (!stage) return form;
  form.title = stage.title || "Structural design";
  const c = asRecord(stage.content);
  (Object.keys(form.fields) as StructKey[]).forEach((k) => {
    form.fields[k] = asStr(c[k]);
  });
  form.calculations = asStrList(c.calculations);
  form.memberSizesNote = asStr(c.memberSizesNote);
  return form;
}

function servicesFormFromStage(stage: R2cStage | undefined): ServicesForm {
  const form = emptyServicesForm();
  if (!stage) return form;
  form.title = stage.title || "Building services";
  const c = asRecord(stage.content);
  (Object.keys(form.fields) as ServiceKey[]).forEach((k) => {
    form.fields[k] = asStr(c[k]);
  });
  form.coordinated = asStrList(c.coordinated).filter((x): x is ServiceKey =>
    SERVICE_FIELDS.some((f) => f.key === x));
  return form;
}

function structContent(form: StructForm): StructuralContent {
  return {
    foundationType: form.fields.foundationType,
    footings: form.fields.footings,
    groundBeams: form.fields.groundBeams,
    columns: form.fields.columns,
    beams: form.fields.beams,
    slabs: form.fields.slabs,
    walls: form.fields.walls,
    roofStructure: form.fields.roofStructure,
    reinforcement: form.fields.reinforcement,
    connections: form.fields.connections,
    loadPaths: form.fields.loadPaths,
    calculations: form.calculations,
    memberSizesNote: form.memberSizesNote,
  };
}

function servicesContent(form: ServicesForm): ServicesContent {
  return {
    levels: form.fields.levels,
    earthworks: form.fields.earthworks,
    roads: form.fields.roads,
    drainage: form.fields.drainage,
    stormwater: form.fields.stormwater,
    water: form.fields.water,
    sanitary: form.fields.sanitary,
    electrical: form.fields.electrical,
    lighting: form.fields.lighting,
    mechanical: form.fields.mechanical,
    hvac: form.fields.hvac,
    fire: form.fields.fire,
    communications: form.fields.communications,
    security: form.fields.security,
    coordinated: form.coordinated,
  };
}

export function R2cEngineeringPanel({ projectId, onChanged }: R2cPanelProps) {
  const engine = useR2cEngine(projectId);
  const qc = useQueryClient();
  const [tab, setTab] = useState<"structural" | "services">("structural");
  const [structForm, setStructForm] = useState<StructForm | null>(null);
  const [servicesForm, setServicesForm] = useState<ServicesForm | null>(null);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => { setStructForm(null); setServicesForm(null); setSavedAt(null); }, [projectId]);
  useEffect(() => {
    if (engine.data && structForm === null) setStructForm(structFormFromStage(stageOf(engine.data, "structural")));
  }, [engine.data, structForm]);
  useEffect(() => {
    if (engine.data && servicesForm === null) setServicesForm(servicesFormFromStage(stageOf(engine.data, "services")));
  }, [engine.data, servicesForm]);

  const structStage = engine.data ? stageOf(engine.data, "structural") : undefined;
  const servicesStage = engine.data ? stageOf(engine.data, "services") : undefined;

  const save = useMutation({
    mutationFn: (input: { projectId: number; stage: R2cStageKey; title: string; content: Record<string, unknown> }) =>
      api.r2cSaveStage(input),
    onSuccess: () => {
      setSavedAt(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
      setError("");
      qc.invalidateQueries({ queryKey: ["r2c-engine", projectId] });
      onChanged();
    },
    onError: (e) => setError(errMsg(e, "Couldn't save this engineering stage.")),
  });

  const saveStructural = () => {
    if (!structForm) return;
    const title = structForm.title.trim() || "Structural design";
    setError("");
    save.mutate({ projectId, stage: "structural", title, content: { ...structContent(structForm) } });
  };

  const saveServices = () => {
    if (!servicesForm) return;
    const title = servicesForm.title.trim() || "Building services";
    setError("");
    save.mutate({ projectId, stage: "services", title, content: { ...servicesContent(servicesForm) } });
  };

  const loaded = engine.data && structForm !== null && servicesForm !== null;

  return (
    <Panel
      id="r2c-engineering"
      title="Engineering — structure & services"
      sub="Workflow step 6 — Structural design and building services, coordinated with the architectural model. Both are preliminary until a named approver signs them off."
      action={engine.data ? <StageBadge approvals={engine.data.approvals} stage={tab} /> : undefined}
    >
      {engine.isPending || !loaded ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Loading the engineering stages…</p>
      ) : engine.isError || !engine.data ? (
        <div className="mt-3">
          <p className="text-sm text-[var(--danger)]">The engineering stages couldn't load.</p>
          <button type="button" onClick={() => engine.refetch()} className={`${ghostBtn} mt-2`}>Try again</button>
        </div>
      ) : (
        <>
          {!structStage && !servicesStage && (
            <Empty title="No engineering stages saved yet">
              Fill in the structural tab, the services tab, or both, and save each one — each is recorded as preliminary until a named approver signs it off.
            </Empty>
          )}

          <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Engineering stages">
            {(["structural", "services"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`min-h-10 rounded-full px-4 text-sm font-bold ${
                  tab === t ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border-strong)]"
                }`}
              >
                {t === "structural" ? "Structural" : "Services"}
              </button>
            ))}
          </div>

          {tab === "structural" && structForm && (
            <div className="mt-4 space-y-4">
              {/* Always visible. Member sizes are never prescribed here. */}
              <div role="note" className="rounded-md border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] bg-[color-mix(in_srgb,var(--amber)_8%,transparent)] px-4 py-3">
                <p className="text-sm font-bold text-[var(--warning-text)]">
                  Member sizes are NOT prescribed automatically.
                </p>
                <p className="mt-1 text-sm leading-relaxed">
                  Sizes require sufficient inputs and calculations by a qualified structural engineer.
                  ARCHSPHERE records what the engineer determines — it does not size members for you.
                </p>
              </div>

              {structStage && (
                <p className="text-xs text-[var(--dim)]">Last saved {fmtWhen(structStage.updatedAt)}</p>
              )}

              <Field label="Stage title">
                <input {...FIELDS.r2cSaveStage.title} value={structForm.title} onChange={(e) => setStructForm({ ...structForm, title: e.target.value })} className={inputCls} />
              </Field>

              {STRUCT_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <textarea
                    value={structForm.fields[f.key]}
                    onChange={(e) => setStructForm({ ...structForm, fields: { ...structForm.fields, [f.key]: e.target.value } })}
                    rows={2}
                    placeholder={f.hint}
                    className={inputCls}
                  />
                </Field>
              ))}

              <StringListEditor label="Calculations" items={structForm.calculations}
                onChange={(calculations) => setStructForm({ ...structForm, calculations })}
                placeholder="e.g. Foundation design calc — sheet F-01"
                hint="Name each calculation the engineer carried out, with its reference. ARCHSPHERE does not run the calculation — it records that it was done."
                addLabel="Add calculation" />

              <Field label="Member sizes note">
                <textarea
                  value={structForm.memberSizesNote}
                  onChange={(e) => setStructForm({ ...structForm, memberSizesNote: e.target.value })}
                  rows={3}
                  placeholder="Record member sizes only as determined by the qualified structural engineer, with the calculation reference."
                  className={inputCls}
                />
              </Field>
              <p className="-mt-2 text-xs leading-relaxed text-[var(--dim)]">
                Sizes written here must come from the engineer's own calculations. Nothing on this page works a size out for you.
              </p>

              <SaveBar saving={save.isPending} savedAt={savedAt} error={error} onSave={saveStructural} saveLabel="Save structural design" />
            </div>
          )}

          {tab === "services" && servicesForm && (
            <div className="mt-4 space-y-4">
              {servicesStage && (
                <p className="text-xs text-[var(--dim)]">Last saved {fmtWhen(servicesStage.updatedAt)}</p>
              )}

              <Field label="Stage title">
                <input {...FIELDS.r2cSaveStage.title} value={servicesForm.title} onChange={(e) => setServicesForm({ ...servicesForm, title: e.target.value })} className={inputCls} />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                {SERVICE_FIELDS.map((f) => (
                  <Field key={f.key} label={f.label}>
                    <textarea
                      value={servicesForm.fields[f.key]}
                      onChange={(e) => setServicesForm({ ...servicesForm, fields: { ...servicesForm.fields, [f.key]: e.target.value } })}
                      rows={2}
                      placeholder={`What is planned for ${f.label.toLowerCase()} — routes, sizes and equipment as designed.`}
                      className={inputCls}
                    />
                  </Field>
                ))}
              </div>

              <div>
                <span className="block text-[13px] font-semibold text-[var(--dim)]">Coordination</span>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">
                  Tick each service that has been checked against the architectural and structural model.
                </p>
                <ul className="mt-2 space-y-1.5">
                  {SERVICE_FIELDS.map((f) => {
                    const checked = servicesForm.coordinated.includes(f.key);
                    return (
                      <li key={f.key} className="flex items-center gap-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 py-2">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={checked}
                            className="h-5 w-5 shrink-0 accent-[var(--accent)]"
                            onChange={(e) => setServicesForm({
                              ...servicesForm,
                              coordinated: e.target.checked
                                ? [...servicesForm.coordinated, f.key]
                                : servicesForm.coordinated.filter((k) => k !== f.key),
                            })}
                          />
                          <span className="min-w-0 break-words">
                            {f.label} — coordinated with architectural / structural model
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <SaveBar saving={save.isPending} savedAt={savedAt} error={error} onSave={saveServices} saveLabel="Save building services" />
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

/* ---------------- Step 7 — Complete building model ---------------- */

const MODEL_COUNTS = [
  { key: "levels", label: "Levels (storeys)", entity: "IfcBuildingStorey" },
  { key: "spaces", label: "Spaces (rooms)", entity: "IfcSpace" },
  { key: "walls", label: "Walls", entity: "IfcWall" },
  { key: "floors", label: "Floors / slabs", entity: "IfcSlab" },
  { key: "roofs", label: "Roofs", entity: "IfcRoof" },
  { key: "doors", label: "Doors", entity: "IfcDoor" },
  { key: "windows", label: "Windows", entity: "IfcWindow" },
  { key: "stairs", label: "Stairs", entity: "IfcStair" },
  { key: "columns", label: "Columns", entity: "IfcColumn" },
  { key: "beams", label: "Beams", entity: "IfcBeam" },
  { key: "foundations", label: "Foundations", entity: "IfcFooting" },
] as const;

type ModelCountKey = (typeof MODEL_COUNTS)[number]["key"];

interface ModelForm {
  title: string;
  counts: Record<ModelCountKey, string>;
  services: string[];
  materials: string[];
  equipment: string[];
  classifications: string[];
  relationshipsNote: string;
  ifcNote: string;
}

function emptyModelForm(): ModelForm {
  return {
    title: "Complete building model",
    counts: {
      levels: "", spaces: "", walls: "", floors: "", roofs: "", doors: "",
      windows: "", stairs: "", columns: "", beams: "", foundations: "",
    },
    services: [], materials: [], equipment: [], classifications: [],
    relationshipsNote: "", ifcNote: "",
  };
}

function modelFormFromStage(stage: R2cStage | undefined): ModelForm {
  const form = emptyModelForm();
  if (!stage) return form;
  form.title = stage.title || "Complete building model";
  const c = asRecord(stage.content);
  (Object.keys(form.counts) as ModelCountKey[]).forEach((k) => {
    form.counts[k] = asNumStr(c[k]);
  });
  form.services = asStrList(c.services);
  form.materials = asStrList(c.materials);
  form.equipment = asStrList(c.equipment);
  form.classifications = asStrList(c.classifications);
  form.relationshipsNote = asStr(c.relationshipsNote);
  form.ifcNote = asStr(c.ifcNote);
  return form;
}

/** Whole number (0 or more), null when blank, NaN when not a whole number. */
function parseCount(s: string): number | null {
  const t = s.trim();
  if (t === "") return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
}

function modelContent(form: ModelForm): ModelContent {
  const counts = {} as Record<ModelCountKey, number | null>;
  (Object.keys(form.counts) as ModelCountKey[]).forEach((k) => {
    counts[k] = parseCount(form.counts[k]);
  });
  return {
    levels: counts.levels,
    spaces: counts.spaces,
    walls: counts.walls,
    floors: counts.floors,
    roofs: counts.roofs,
    doors: counts.doors,
    windows: counts.windows,
    stairs: counts.stairs,
    columns: counts.columns,
    beams: counts.beams,
    foundations: counts.foundations,
    services: form.services,
    materials: form.materials,
    equipment: form.equipment,
    classifications: form.classifications,
    relationshipsNote: form.relationshipsNote,
    ifcNote: form.ifcNote,
  };
}

function modelHasData(form: ModelForm): boolean {
  if ((Object.keys(form.counts) as ModelCountKey[]).some((k) => form.counts[k].trim() !== "")) return true;
  return [form.services, form.materials, form.equipment, form.classifications].some((l) => l.length > 0);
}

/** IFC summary built client-side from the entered values only. Blank
 * values are left out — nothing is invented, and no zeros are assumed. */
function buildIfcSummary(form: ModelForm): string {
  const lines: string[] = [];
  lines.push("IFC export summary — complete building model");
  lines.push(`Prepared ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} from the model data entered in ARCHSPHERE.`);
  lines.push("");
  MODEL_COUNTS.forEach(({ key, label, entity }) => {
    const v = form.counts[key].trim();
    if (v !== "") lines.push(`${label}: ${v} (${entity})`);
  });
  const list = (label: string, items: string[]) => {
    const clean = items.map((x) => x.trim()).filter(Boolean);
    if (clean.length > 0) lines.push(`${label}: ${clean.join(", ")}`);
  };
  list("Services included", form.services);
  list("Materials", form.materials);
  list("Equipment", form.equipment);
  list("Classifications", form.classifications);
  lines.push("");
  lines.push("This is a text summary only. It does not create or download an IFC file, and it has not been checked in another BIM tool.");
  return lines.join("\n");
}

interface BriefReview {
  briefRoomNames: string[];
  spaces: number | null;
  spacesValid: boolean;
  countLine: string;
  countOk: boolean | null;
  roomLines: { name: string; inSchedule: boolean }[];
  hasArchSchedule: boolean;
}

function buildBriefReview(data: R2cEngineData | undefined, form: ModelForm): BriefReview {
  // Room names come from the shared briefRooms() parser in r2cTypes —
  // the brief stores rooms as free-form JSON, not typed rows.
  const briefRoomNames = briefRooms(data?.brief);
  const briefApproved = data?.brief?.status === "approved";
  const briefWord = briefApproved ? "The approved brief" : "The brief (still draft)";
  const archStage = stageOf(data, "architectural");
  const archRooms = asRoomSchedule(asRecord(archStage?.content).roomSchedule)
    .map((r) => r.name.trim())
    .filter(Boolean);
  const hasArchSchedule = archRooms.length > 0;
  const spaces = parseCount(form.counts.spaces);
  const spacesValid = spaces !== null || form.counts.spaces.trim() === "";

  let countLine: string;
  let countOk: boolean | null = null;
  if (briefRoomNames.length === 0) {
    countLine = `${briefWord} lists no rooms yet, so there is nothing to compare.`;
  } else if (spaces === null && !spacesValid) {
    countLine = "The spaces count is not a whole number — fix it above before comparing.";
  } else if (spaces === null) {
    countLine = `${briefWord} lists ${briefRoomNames.length} room${briefRoomNames.length === 1 ? "" : "s"}. Enter the spaces count above to compare.`;
  } else {
    const diff = spaces - briefRoomNames.length;
    countOk = diff === 0;
    countLine = countOk
      ? `Brief: ${briefRoomNames.length} rooms. Model: ${spaces} spaces. The counts agree.`
      : `Brief: ${briefRoomNames.length} rooms. Model: ${spaces} spaces. The counts differ by ${Math.abs(diff)} — check the model against the brief.`;
  }

  const roomLines = briefRoomNames.map((name) => ({
    name,
    inSchedule: archRooms.some((a) => a.toLowerCase() === name.toLowerCase()),
  }));

  return { briefRoomNames, spaces, spacesValid, countLine, countOk, roomLines, hasArchSchedule };
}

export function R2cModelPanel({ projectId, onChanged }: R2cPanelProps) {
  const engine = useR2cEngine(projectId);
  const qc = useQueryClient();
  const [form, setForm] = useState<ModelForm | null>(null);
  const [error, setError] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => { setForm(null); setSavedAt(null); }, [projectId]);
  useEffect(() => {
    if (engine.data && form === null) setForm(modelFormFromStage(stageOf(engine.data, "model")));
  }, [engine.data, form]);

  const stage = engine.data ? stageOf(engine.data, "model") : undefined;
  const review = useMemo(
    () => (form ? buildBriefReview(engine.data, form) : null),
    [engine.data, form],
  );

  const save = useMutation({
    mutationFn: (input: { projectId: number; stage: R2cStageKey; title: string; content: Record<string, unknown> }) =>
      api.r2cSaveStage(input),
    onSuccess: () => {
      setSavedAt(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
      setError("");
      qc.invalidateQueries({ queryKey: ["r2c-engine", projectId] });
      onChanged();
    },
    onError: (e) => setError(errMsg(e, "Couldn't save the complete model.")),
  });

  const saveModel = (next: ModelForm): boolean => {
    const bad = (Object.keys(next.counts) as ModelCountKey[]).find((k) => Number.isNaN(parseCount(next.counts[k])));
    if (bad) {
      const label = MODEL_COUNTS.find((c) => c.key === bad)?.label ?? bad;
      setError(`${label} must be a whole number (0 or more), or left blank.`);
      return false;
    }
    const title = next.title.trim() || "Complete building model";
    setError("");
    save.mutate({ projectId, stage: "model", title, content: { ...modelContent(next) } });
    return true;
  };

  const prepareIfc = () => {
    if (!form) return;
    if (!modelHasData(form)) {
      setError("Enter at least one model count or list item first — the IFC summary is built from what you entered, and nothing is entered yet.");
      return;
    }
    const next = { ...form, ifcNote: buildIfcSummary(form) };
    setForm(next);
    saveModel(next);
  };

  return (
    <Panel
      id="r2c-model"
      title="Complete building model"
      sub="Workflow step 7 — One coordinated model of the whole building: every level, space and element, the services inside it, and what it is made of — checked against the brief."
      action={engine.data ? <StageBadge approvals={engine.data.approvals} stage="model" /> : undefined}
    >
      {engine.isPending || form === null ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Loading the complete model…</p>
      ) : engine.isError || !engine.data ? (
        <div className="mt-3">
          <p className="text-sm text-[var(--danger)]">The complete model couldn't load.</p>
          <button type="button" onClick={() => engine.refetch()} className={`${ghostBtn} mt-2`}>Try again</button>
        </div>
      ) : (
        <>
          {!stage && (
            <Empty title="No complete model saved yet">
              Fill in the counts from the coordinated model below and save — the model is recorded as preliminary until a named approver signs it off.
            </Empty>
          )}
          {stage && (
            <p className="mt-3 text-xs text-[var(--dim)]">Last saved {fmtWhen(stage.updatedAt)}</p>
          )}

          <div className="mt-4 space-y-4">
            <Field label="Stage title">
              <input {...FIELDS.r2cSaveStage.title} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} />
            </Field>

            <div>
              <span className="block text-[13px] font-semibold text-[var(--dim)]">Model counts</span>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">
                Count what is in the coordinated model. Leave a count blank when it does not apply — blanks are never filled in for you.
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {MODEL_COUNTS.map((c) => (
                  <Field key={c.key} label={c.label}>
                    <input
                      value={form.counts[c.key]}
                      inputMode="numeric"
                      placeholder="—"
                      onChange={(e) => setForm({ ...form, counts: { ...form.counts, [c.key]: e.target.value } })}
                      className={inputCls}
                    />
                  </Field>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <StringListEditor label="Services included" items={form.services}
                onChange={(services) => setForm({ ...form, services })}
                placeholder="e.g. Electrical distribution"
                addLabel="Add service" />
              <StringListEditor label="Materials" items={form.materials}
                onChange={(materials) => setForm({ ...form, materials })}
                placeholder="e.g. Concrete C25/30"
                addLabel="Add material" />
              <StringListEditor label="Equipment" items={form.equipment}
                onChange={(equipment) => setForm({ ...form, equipment })}
                placeholder="e.g. 200-litre water heater"
                addLabel="Add item" />
              <StringListEditor label="Classifications" items={form.classifications}
                onChange={(classifications) => setForm({ ...form, classifications })}
                placeholder="e.g. Uniclass Ss_20_05"
                addLabel="Add classification" />
            </div>

            <Field label="How the parts relate">
              <textarea value={form.relationshipsNote} onChange={(e) => setForm({ ...form, relationshipsNote: e.target.value })} rows={3}
                placeholder="For example: the first-floor slab rests on the ground-floor walls and columns; the stair connects ground to first floor; the roof drains to the rear gutters."
                className={inputCls} />
            </Field>
            <p className="-mt-2 text-xs leading-relaxed text-[var(--dim)]">
              In plain words: what sits on what, what connects to what, and what depends on what.
            </p>
          </div>

          <div className="mt-6 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-4 py-3">
            <h4 className="text-sm font-bold">IFC interoperability</h4>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              IFC (Industry Foundation Classes) is the open format other BIM tools read. From the model data entered
              above, ARCHSPHERE can prepare a text summary of what would be exported: levels as IfcBuildingStorey,
              spaces as IfcSpace, walls as IfcWall, floors as IfcSlab, roofs as IfcRoof, doors as IfcDoor, windows as
              IfcWindow, stairs as IfcStair, columns as IfcColumn, beams as IfcBeam and foundations as IfcFooting —
              together with the services, materials, equipment and classifications listed.
            </p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              This prepares a text summary only, from the numbers you entered. It does not create or download an IFC
              file, and it has not been checked in another BIM tool.
            </p>
            <button type="button" onClick={prepareIfc} disabled={save.isPending} className={`${ghostBtn} mt-3`}>
              {save.isPending ? "Saving…" : "Prepare IFC export summary"}
            </button>
            {form.ifcNote && (
              <pre className="mt-3 whitespace-pre-wrap break-words rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 font-mono text-xs leading-relaxed">
                {form.ifcNote}
              </pre>
            )}
          </div>

          {review && (
            <div className="mt-6 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-4 py-3">
              <h4 className="text-sm font-bold">Review against brief</h4>
              <p className={`mt-1 text-sm leading-relaxed ${review.countOk === false ? "font-semibold text-[var(--warning-text)]" : ""}`}>
                {review.countLine}
              </p>
              {review.briefRoomNames.length > 0 && (
                <>
                  {!review.hasArchSchedule && (
                    <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                      No architectural room schedule saved yet, so room names cannot be checked against the model.
                    </p>
                  )}
                  {review.hasArchSchedule && (
                    <ul className="mt-2 space-y-1">
                      {review.roomLines.map((r) => (
                        <li key={r.name} className="flex items-start gap-2 text-sm">
                          <span aria-hidden className={r.inSchedule ? "text-[var(--success)]" : "text-[var(--warning-text)]"}>
                            {r.inSchedule ? "✓" : "!"}
                          </span>
                          <span className="min-w-0 break-words">
                            {r.name} — {r.inSchedule
                              ? "recorded in the architectural room schedule"
                              : "not in the architectural room schedule yet"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                Compared here, from the brief and the model as saved — nothing is guessed.
              </p>
            </div>
          )}

          <SaveBar saving={save.isPending} savedAt={savedAt} error={error} onSave={() => { if (form) saveModel(form); }} saveLabel="Save complete model" />
        </>
      )}
    </Panel>
  );
}
