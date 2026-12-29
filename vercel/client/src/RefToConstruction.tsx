/* Reference-to-Construction — CLIENT UI (workspace app only).
 *
 * Workflow shell, reference intake and brief. Steps 4–11 render the
 * sibling step panels from ./R2cDesign and ./R2cDelivery, wired into
 * the shell below.
 *
 * No fake data: every displayed value comes from api.r2cGetEngine or
 * from the user's own input. */

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { R2cArchitecturalPanel, R2cEngineeringPanel, R2cModelPanel, R2cSitePanel } from "./R2cDesign";
import { R2cCoordinationPanel, R2cCostsPanel, R2cDocumentsPanel, R2cGovernancePanel, R2cPackagePanel } from "./R2cDelivery";
import { api } from "./api";
import { Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, labelCls, numOrNull, primaryBtn } from "./ui";
import {
  BUILDING_TYPES,
  BUILDING_TYPE_LABEL,
  OBSERVATION_FIELDS,
  R2C_REFERENCE_CATEGORIES,
  WORKFLOW_STEPS,
  briefPerformanceNotes,
  briefRooms,
  briefSpaces,
  type BriefSpace,
  type BuildingTypeId,
  type ObservationFields,
  type R2cBrief,
  type R2cEngineData,
  type R2cReference,
  type ReferenceKind,
} from "./r2cTypes";

/* Field with an optional inline tag — ui.Field takes a string label only,
 * so the "from reference" marker needs its own wrapper. */
function Labeled({ label, tag, children }: { label: string; tag?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}{tag}</span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

/* ---------------- Shared engine loading ---------------- */

export const R2C_QUERY_KEY = (projectId: number) => ["r2c-engine", projectId] as const;

function useR2cEngine(projectId: number) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: R2C_QUERY_KEY(projectId),
    queryFn: () => api.r2cGetEngine({ projectId }) as unknown as Promise<R2cEngineData>,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: R2C_QUERY_KEY(projectId) });
  return { engine: query.data ?? null, isLoading: query.isPending, error: query.error ? errMsg(query.error, "Couldn't load the engine.") : "", refresh };
}

function stepDef(n: number) {
  return WORKFLOW_STEPS.find((s) => s.number === n) ?? WORKFLOW_STEPS[0]!;
}

function stepTitle(n: number) {
  const s = stepDef(n);
  return `Step ${s.number} — ${s.title}`;
}

/* ---------------- R2cStartCard ---------------- */

export function R2cStartCard({ projectId, onOpen }: { projectId: number; onOpen: () => void }) {
  const { engine, isLoading, error, refresh } = useR2cEngine(projectId);
  const [buildingType, setBuildingType] = useState<BuildingTypeId>("residential");
  const [startError, setStartError] = useState("");
  const chosen = BUILDING_TYPES.find((t) => t.id === buildingType)!;

  const start = useMutation({
    mutationFn: () => api.r2cStartWorkflow({ projectId, buildingType }) as unknown as Promise<{ workflow: unknown }>,
    onSuccess: () => { setStartError(""); refresh(); onOpen(); },
    onError: (e) => setStartError(errMsg(e, "Couldn't start the engine.")),
  });

  if (isLoading) {
    return (
      <Panel title="Reference-to-Construction" sub="Loading the engine…">
        <p className="text-sm text-[var(--dim)]">Checking whether this project already has a workflow.</p>
      </Panel>
    );
  }
  if (error) {
    return (
      <Panel title="Reference-to-Construction" sub="Turn a building reference into a complete coordinated project.">
        <ErrorLine error={error} />
        <button type="button" onClick={refresh} className={`${ghostBtn} mt-3`}>Try again</button>
      </Panel>
    );
  }

  const workflow = engine?.workflow ?? null;
  if (workflow) {
    return (
      <Panel title="Reference-to-Construction"
        sub="Turn a building reference into a complete coordinated project — site investigation through design, engineering, documentation and handover.">
        <p className="text-sm leading-relaxed">
          Engine running · <strong>{BUILDING_TYPE_LABEL[workflow.buildingType as BuildingTypeId] ?? workflow.buildingType}</strong>
          {" · "}{stepTitle(workflow.currentStep)}
        </p>
        <button type="button" onClick={onOpen} className={`${primaryBtn} mt-3`}>Continue — {stepTitle(workflow.currentStep)}</button>
      </Panel>
    );
  }

  return (
    <Panel title="Reference-to-Construction"
      sub="Turn a building reference into a complete coordinated project — site investigation through design, engineering, documentation and handover, in 11 steps inside this project.">
      <Field label="Building type">
        <select value={buildingType} onChange={(e) => setBuildingType(e.target.value as BuildingTypeId)} className={inputCls}>
          {BUILDING_TYPES.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
      </Field>
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">{chosen.description}</p>
      <button type="button" disabled={start.isPending} onClick={() => start.mutate()} className={`${primaryBtn} mt-3`}>
        {start.isPending ? "Starting…" : "Start engine"}
      </button>
      <ErrorLine error={startError} />
    </Panel>
  );
}

/* ---------------- R2cWorkflowShell ---------------- */

export function R2cWorkflowShell({ projectId, onChanged, onBack }: {
  projectId: number;
  onChanged: () => void;
  onBack?: () => void;
}) {
  const { engine, isLoading, error, refresh } = useR2cEngine(projectId);
  const [viewStep, setViewStep] = useState(1);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [advanceError, setAdvanceError] = useState("");
  const syncedFor = useRef<number | null>(null);

  const workflow = engine?.workflow ?? null;
  const currentStep = workflow?.currentStep ?? 1;

  // First load (or a new workflow): show the step the engine is on.
  // Later refreshes must not yank the user away from the step they opened.
  useEffect(() => {
    if (workflow && syncedFor.current !== workflow.id) {
      syncedFor.current = workflow.id;
      setViewStep(workflow.currentStep);
      setBlocked([]);
    }
  }, [workflow]);

  const advance = useMutation({
    mutationFn: () => api.r2cAdvanceStep({ projectId, step: currentStep + 1 }) as unknown as Promise<{ workflow: R2cEngineData["workflow"]; blocked: string[] }>,
    onSuccess: (res) => {
      setAdvanceError("");
      if (res.blocked.length > 0) {
        // NOT advanced — show the reasons, stay on this step.
        setBlocked(res.blocked);
        return;
      }
      setBlocked([]);
      refresh();
      onChanged();
      if (res.workflow) setViewStep(res.workflow.currentStep);
    },
    onError: (e) => setAdvanceError(errMsg(e, "Couldn't move to the next step.")),
  });

  if (isLoading) {
    return (
      <Panel title="Reference-to-Construction" sub="Loading the engine…">
        <p className="text-sm text-[var(--dim)]">Loading the workflow, references and brief.</p>
      </Panel>
    );
  }
  if (error || !workflow) {
    return (
      <Panel title="Reference-to-Construction" sub="Turn a building reference into a complete coordinated project.">
        <ErrorLine error={error || "No engine workflow exists for this project yet — start it from the project card first."} />
        <button type="button" onClick={refresh} className={`${ghostBtn} mt-3`}>Try again</button>
      </Panel>
    );
  }

  const viewing = stepDef(viewStep);
  const isCurrent = viewStep === currentStep;
  const isDone = viewStep < currentStep;
  const isLocked = viewStep > currentStep;
  const canAdvance = isCurrent && currentStep < WORKFLOW_STEPS.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Reference-to-Construction</h2>
          <p className="text-[13px] text-[var(--dim)]">
            {BUILDING_TYPE_LABEL[workflow.buildingType as BuildingTypeId] ?? workflow.buildingType}
            {" · "}{stepTitle(currentStep)}
          </p>
        </div>
        {onBack && (
          <button type="button" onClick={onBack} className={ghostBtn}>← Back to project</button>
        )}
      </div>

      {/* Stepper — horizontal scroll on phone, chips never wrap letter by letter. */}
      <div className="overflow-x-auto pb-1" role="list" aria-label="Workflow steps">
        <ol className="flex min-w-max gap-1.5">
          {WORKFLOW_STEPS.map((s) => {
            const done = s.number < currentStep;
            const current = s.number === currentStep;
            const locked = s.number > currentStep;
            return (
              <li key={s.number} role="listitem">
                <button type="button" disabled={locked} onClick={() => { setViewStep(s.number); setBlocked([]); }}
                  aria-current={current ? "step" : undefined}
                  title={locked ? `Locked — complete step ${currentStep} first` : stepTitle(s.number)}
                  className={`flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-3 text-[13px] font-bold ${
                    current
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                      : done
                        ? "border-[var(--border-strong)] bg-[var(--surface-3)] text-[var(--text)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] opacity-70"
                  }`}>
                  <span aria-hidden>{done ? "✓" : s.number}</span>
                  <span className="hidden sm:inline">{s.title}</span>
                  <span className="sm:hidden">{s.title.split(" ")[0]}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      {blocked.length > 0 && (
        <div role="alert" className="rounded-md border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] bg-[color-mix(in_srgb,var(--amber)_8%,transparent)] px-3.5 py-3">
          <p className="text-sm font-bold">This step is not ready to advance yet:</p>
          <ul className="mt-1 list-disc pl-5 text-sm leading-relaxed">
            {blocked.map((b, i) => <li key={i}>{b}</li>)}
          </ul>
        </div>
      )}
      <ErrorLine error={advanceError} />

      {/* Current-step panel area. Steps 1–3 are owned here; 4–11 are the sibling step panels. */}
      <Panel title={stepTitle(viewStep)} sub={`${viewing.description} · ${viewing.section}`}
        action={isDone ? <span className="rounded-full bg-[color-mix(in_srgb,var(--success)_15%,transparent)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--success)]">✓ Done</span>
          : isLocked ? <span className="rounded-full bg-[var(--surface-3)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--dim)]">Locked</span>
          : <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--accent-soft)]">Current step</span>}>
        {viewStep === 1 || viewStep === 2 ? (
          <R2cReferencePanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
        ) : viewStep === 3 ? (
          <R2cBriefPanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
        ) : viewStep === 4 ? (
          <R2cSitePanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
        ) : viewStep === 5 ? (
          <R2cArchitecturalPanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
        ) : viewStep === 6 ? (
          <div className="space-y-4">
            <R2cEngineeringPanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
            <R2cCoordinationPanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
          </div>
        ) : viewStep === 7 ? (
          <R2cModelPanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
        ) : viewStep === 8 ? (
          <R2cDocumentsPanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
        ) : viewStep === 9 ? (
          <R2cCostsPanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
        ) : viewStep === 10 ? (
          <R2cGovernancePanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
        ) : (
          <R2cPackagePanel projectId={projectId} onChanged={() => { refresh(); onChanged(); }} />
        )}

        {canAdvance && (
          <div className="mt-4 border-t border-[var(--border)] pt-4">
            <button type="button" disabled={advance.isPending} onClick={() => advance.mutate()} className={primaryBtn}>
              {advance.isPending ? "Checking…" : `Complete step ${currentStep} — continue to step ${currentStep + 1}`}
            </button>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
              The engine checks this step is really done before moving on. If anything is missing, it says what — the step stays open.
            </p>
          </div>
        )}
      </Panel>
    </div>
  );
}

/* ---------------- R2cReferencePanel (steps 1–2) ---------------- */

type SourceMode = "archsphere" | "upload" | "describe";

const UPLOAD_KINDS: { id: Exclude<ReferenceKind, "archsphere_design" | "description">; label: string }[] = [
  { id: "photo", label: "Photo" },
  { id: "drawing", label: "Drawing" },
  { id: "model", label: "Model file" },
];

export function R2cReferencePanel({ projectId, onChanged }: { projectId: number; onChanged: () => void }) {
  const { engine, isLoading, error, refresh } = useR2cEngine(projectId);
  const [mode, setMode] = useState<SourceMode>("archsphere");
  const [category, setCategory] = useState<string>("exterior");
  const [uploadKind, setUploadKind] = useState<"photo" | "drawing" | "model">("photo");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileData, setFileData] = useState<{ base64: string; mimeType: string } | null>(null);
  const [fileError, setFileError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [observed, setObserved] = useState<ObservationFields>({});
  const [estimated, setEstimated] = useState<ObservationFields>({});
  const [unknown, setUnknown] = useState<ObservationFields>({});
  const [intelError, setIntelError] = useState("");

  const references = engine?.references ?? [];
  const selected = references.find((r) => r.id === selectedId) ?? null;

  // When a reference is picked for editing, load its intelligence into the form.
  useEffect(() => {
    if (selected) {
      setObserved(selected.observed ?? {});
      setEstimated(selected.estimated ?? {});
      setUnknown(selected.unknown ?? {});
      setIntelError("");
    }
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveRef = useMutation({
    mutationFn: async () => {
      if (mode === "upload") {
        if (!fileData) throw new Error("Choose a file to upload first.");
        if (!title.trim()) throw new Error("Give the reference a title first.");
        const doc = await api.uploadDocument({
          projectId,
          name: fileName || title.trim(),
          category: "Reference",
          division: "studio",
          mimeType: fileData.mimeType,
          dataBase64: fileData.base64,
          folder: "04 Documents",
          description: description.trim() || `Reference upload for the Reference-to-Construction engine.`,
        }) as unknown as { id: number; docNumber: string };
        return api.r2cSaveReference({
          projectId, kind: uploadKind, title: title.trim(),
          sourceLabel: `Uploaded file · ${doc.docNumber}`,
          description: description.trim(), observed: {}, estimated: {}, unknown: {},
          documentId: doc.id,
        }) as unknown as Promise<{ reference: R2cReference }>;
      }
      if (mode === "describe") {
        if (!title.trim()) throw new Error("Give the reference a title first.");
        if (!description.trim()) throw new Error("Describe the building first — what it looks like, how many floors, what it is made of.");
        return api.r2cSaveReference({
          projectId, kind: "description", title: title.trim(),
          sourceLabel: "Written description",
          description: description.trim(), observed: {}, estimated: {}, unknown: {},
        }) as unknown as Promise<{ reference: R2cReference }>;
      }
      const cat = R2C_REFERENCE_CATEGORIES.find((c) => c.id === category)!;
      return api.r2cSaveReference({
        projectId, kind: "archsphere_design",
        title: title.trim() || `ARCHSPHERE reference — ${cat.label}`,
        sourceLabel: `Architectural Reference Library · ${cat.label}`,
        description: description.trim() || cat.note,
        observed: {}, estimated: {}, unknown: {},
      }) as unknown as Promise<{ reference: R2cReference }>;
    },
    onSuccess: (res) => {
      setSaveError("");
      setTitle("");
      setDescription("");
      setFileName("");
      setFileData(null);
      setSelectedId(res.reference.id);
      refresh();
      onChanged();
    },
    onError: (e) => setSaveError(errMsg(e, "Couldn't save the reference.")),
  });

  const saveIntel = useMutation({
    mutationFn: () => api.r2cUpdateReference({ id: selected!.id, observed, estimated, unknown }) as unknown as Promise<{ reference: R2cReference }>,
    onSuccess: () => { setIntelError(""); refresh(); onChanged(); },
    onError: (e) => setIntelError(errMsg(e, "Couldn't save the reference intelligence.")),
  });

  const onFile = (file: File | undefined) => {
    setFileError("");
    if (!file) { setFileData(null); setFileName(""); return; }
    if (file.size > 16 * 1024 * 1024) {
      setFileError("That file is over the 16 MB limit — choose a smaller file.");
      setFileData(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1]! : dataUrl;
      setFileData({ base64, mimeType: file.type || "application/octet-stream" });
      setFileName(file.name);
      if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ""));
    };
    reader.onerror = () => setFileError("Couldn't read that file — try again.");
    reader.readAsDataURL(file);
  };

  if (isLoading) return <p className="text-sm text-[var(--dim)]">Loading references…</p>;
  if (error) return <><ErrorLine error={error} /><button type="button" onClick={refresh} className={`${ghostBtn} mt-3`}>Try again</button></>;

  const cat = R2C_REFERENCE_CATEGORIES.find((c) => c.id === category)!;
  const setField = (group: "observed" | "estimated" | "unknown", key: keyof ObservationFields, value: string) => {
    const setter = group === "observed" ? setObserved : group === "estimated" ? setEstimated : setUnknown;
    setter((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="space-y-5">
      {/* (a) Pick a reference source */}
      <div>
        <p className={labelCls}>Reference source</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Reference source">
          {([
            ["archsphere", "ARCHSPHERE reference design"],
            ["upload", "Upload photo / drawing / model"],
            ["describe", "Describe in words"],
          ] as [SourceMode, string][]).map(([m, label]) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
              className={`min-h-10 rounded-full px-3.5 text-xs font-bold ${mode === m ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border-strong)]"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === "archsphere" && (
        <div>
          <p className={labelCls}>ARCHSPHERE reference designs</p>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
            {R2C_REFERENCE_CATEGORIES.map((c) => (
              <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}
                className={`min-h-11 rounded-md border px-3 py-2.5 text-left ${category === c.id ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]" : "border-[var(--border-strong)] bg-[var(--surface-3)]"}`}>
                <span className="block text-sm font-bold">{c.label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">{c.note}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
            These are reference designs from the Architectural Reference Library in Studio — study material for what Studio should produce, not completed ARCHSPHERE projects. Open the library to search, compare and add a specific picture to this project.
          </p>
        </div>
      )}

      {mode === "upload" && (
        <div className="space-y-2">
          <Field label="What kind of file is this?">
            <select value={uploadKind} onChange={(e) => setUploadKind(e.target.value as typeof uploadKind)} className={inputCls}>
              {UPLOAD_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </Field>
          <Field label="File — photo, drawing or model (max 16 MB)">
            <input type="file" accept="image/*,.pdf,.dwg,.dxf,.ifc,.obj,.fbx,.skp,.3dm,.step,.stp"
              onChange={(e) => onFile(e.target.files?.[0])} className={inputCls} />
          </Field>
          {fileName && <p className="text-sm text-[var(--dim)]">Selected: <strong className="text-[var(--text)]">{fileName}</strong> — stored in Central Document Control when you save.</p>}
          <ErrorLine error={fileError} />
        </div>
      )}

      {mode === "describe" && (
        <Field label="Describe the building">
          <textarea {...FIELDS.r2cSaveReference.description} value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={inputCls}
            placeholder="e.g. A two-storey modern house with a flat roof, white render and timber cladding, full-height glass to a garden, with a pool terrace at the back…" />
        </Field>
      )}

      <div className="space-y-2">
        <Field label="Reference title">
          <input {...FIELDS.r2cSaveReference.title} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls}
            placeholder={mode === "archsphere" ? `ARCHSPHERE reference — ${cat.label}` : "e.g. Client's photo of the house in Lekki"} />
        </Field>
        {mode !== "describe" && (
          <Field label="Notes about this reference (optional)">
            <textarea {...FIELDS.r2cSaveReference.description} value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className={inputCls}
              placeholder="Where it came from, what the client said about it…" />
          </Field>
        )}
        <button type="button" disabled={saveRef.isPending} onClick={() => saveRef.mutate()} className={primaryBtn}>
          {saveRef.isPending ? "Saving…" : "Save reference"}
        </button>
        <ErrorLine error={saveError} />
      </div>

      {/* Saved references */}
      {references.length > 0 && (
        <div>
          <p className={labelCls}>Saved references ({references.length})</p>
          <ul className="mt-2 space-y-2">
            {references.map((r) => (
              <li key={r.id}>
                <button type="button" aria-pressed={selectedId === r.id} onClick={() => setSelectedId(r.id)}
                  className={`w-full rounded-md border px-3.5 py-3 text-left ${selectedId === r.id ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]" : "border-[var(--border-strong)] bg-[var(--surface-3)]"}`}>
                  <span className="block text-sm font-bold">{r.title}</span>
                  <span className="mt-0.5 block text-xs text-[var(--dim)]">{r.sourceLabel} · {r.kind.replace("_", " ")} · {new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span>
                  {r.description && <span className="mt-1 line-clamp-2 block text-[13px] leading-relaxed text-[var(--dim)]">{r.description}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* (b) Reference intelligence form */}
      {selected && (
        <div className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-4 py-4">
          <h4 className="text-base font-bold tracking-tight">Reference intelligence — {selected.title}</h4>
          <p className="mt-1 rounded-md bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] px-3 py-2 text-[13px] font-semibold leading-relaxed text-[var(--warning-text)]">
            Hidden structural systems are never shown as verified facts — only what can be seen is observed.
          </p>
          {([
            ["observed", "OBSERVED — what is actually visible", "Only what can be seen in the reference."],
            ["estimated", "ESTIMATED — inferred, marked as estimate", "Best judgement from what is visible. Never treated as a verified fact."],
            ["unknown", "UNKNOWN / NOT VISIBLE — gaps", "What cannot be seen or known yet. These become investigation items."],
          ] as const).map(([group, heading, hint]) => (
            <fieldset key={group} className="mt-4">
              <legend className="text-[13px] font-bold tracking-wide">{heading}</legend>
              <p className="mt-0.5 text-xs text-[var(--dim)]">{hint}</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {OBSERVATION_FIELDS.map((f) => (
                  <Field key={f.key} label={f.label}>
                    <input value={(group === "observed" ? observed : group === "estimated" ? estimated : unknown)[f.key] ?? ""}
                      onChange={(e) => setField(group, f.key, e.target.value)}
                      placeholder={f.hint} className={inputCls} />
                  </Field>
                ))}
              </div>
            </fieldset>
          ))}
          <button type="button" disabled={saveIntel.isPending} onClick={() => saveIntel.mutate()} className={`${primaryBtn} mt-4`}>
            {saveIntel.isPending ? "Saving…" : "Save reference intelligence"}
          </button>
          <ErrorLine error={intelError} />
        </div>
      )}
      {references.length === 0 && (
        <Empty title="No reference saved yet">Pick a source above and save a reference to start this project.</Empty>
      )}
    </div>
  );
}

/* ---------------- R2cBriefPanel (step 3) ---------------- */

function guessBuildingType(observedType: string | undefined): BuildingTypeId | null {
  const t = (observedType ?? "").toLowerCase();
  if (!t) return null;
  if (t.includes("skyscraper") || t.includes("very tall") || t.includes("super tall")) return "skyscraper";
  if (t.includes("hospital") || t.includes("clinic") || t.includes("health")) return "hospital";
  if (t.includes("school") || t.includes("classroom") || t.includes("university") || t.includes("college")) return "school";
  if (t.includes("hotel") || t.includes("guest house") || t.includes("lodge")) return "hotel";
  if (t.includes("warehouse") || t.includes("storage") || t.includes("logistics")) return "warehouse";
  if (t.includes("industrial") || t.includes("factory") || t.includes("production") || t.includes("manufacturing")) return "industrial";
  if (t.includes("apartment") || t.includes("flat") || t.includes("multi-unit") || t.includes("residential block")) return "apartments";
  if (t.includes("office")) return "office_tower";
  if (t.includes("mixed") || t.includes("shop") && t.includes("flat")) return "mixed_use";
  if (t.includes("commercial") || t.includes("retail") || t.includes("shop") || t.includes("mall") || t.includes("market")) return "commercial";
  if (t.includes("public") || t.includes("civic") || t.includes("government") || t.includes("community centre") || t.includes("community center")) return "public_infrastructure";
  if (t.includes("house") || t.includes("home") || t.includes("villa") || t.includes("bungalow") || t.includes("residential")) return "residential";
  return null;
}

export function R2cBriefPanel({ projectId, onChanged }: { projectId: number; onChanged: () => void }) {
  const { engine, isLoading, error, refresh } = useR2cEngine(projectId);
  const brief = engine?.brief ?? null;
  const references = engine?.references ?? [];

  const [location, setLocation] = useState("");
  const [siteAreaSqm, setSiteAreaSqm] = useState("");
  const [buildingType, setBuildingType] = useState<BuildingTypeId>("residential");
  const [buildingUse, setBuildingUse] = useState("");
  const [floors, setFloors] = useState("");
  const [spaces, setSpaces] = useState<BriefSpace[]>([]);
  const [rooms, setRooms] = useState<string[]>([]);
  const [occupancy, setOccupancy] = useState("");
  const [budgetNgn, setBudgetNgn] = useState("");
  const [designPrefs, setDesignPrefs] = useState("");
  const [materialPrefs, setMaterialPrefs] = useState("");
  const [performance, setPerformance] = useState("");
  const [prefilled, setPrefilled] = useState<Set<string>>(new Set());
  const [saveError, setSaveError] = useState("");
  const [savedNote, setSavedNote] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [approveError, setApproveError] = useState("");
  const loadedFor = useRef<number | null>(null);

  // Load the saved brief into the form once (and when a different brief appears).
  useEffect(() => {
    if (brief && loadedFor.current !== (brief.id ?? -1)) {
      loadedFor.current = brief.id ?? -1;
      setLocation(brief.location ?? "");
      setSiteAreaSqm(brief.siteAreaSqm != null ? String(brief.siteAreaSqm) : "");
      if (brief.buildingType) setBuildingType(brief.buildingType as BuildingTypeId);
      setBuildingUse(brief.buildingUse ?? "");
      setFloors(brief.floors != null ? String(brief.floors) : "");
      setSpaces(briefSpaces(brief));
      setRooms(briefRooms(brief));
      setOccupancy(brief.occupancy != null ? String(brief.occupancy) : "");
      setBudgetNgn(brief.budgetNgn != null ? String(brief.budgetNgn) : "");
      setDesignPrefs(brief.designPrefs ?? "");
      setMaterialPrefs(brief.materialPrefs ?? "");
      setPerformance(briefPerformanceNotes(brief));
      setPrefilled(new Set());
    }
  }, [brief]);

  const save = useMutation({
    mutationFn: () => api.r2cSaveBrief({
      projectId,
      referenceId: references.length > 0 ? references[references.length - 1]!.id : undefined,
      location: location.trim(),
      siteAreaSqm: numOrNull(siteAreaSqm),
      buildingType,
      buildingUse: buildingUse.trim(),
      floors: numOrNull(floors),
      spaces: spaces.filter((s) => s.name.trim()),
      rooms: rooms.filter((r) => r.trim()),
      occupancy: numOrNull(occupancy),
      budgetNgn: numOrNull(budgetNgn),
      designPrefs: designPrefs.trim(),
      materialPrefs: materialPrefs.trim(),
      // Performance is stored as a record on the server; the form edits its notes.
      performance: performance.trim() ? { notes: performance.trim() } : {},
    }) as unknown as Promise<{ brief: R2cBrief }>,
    onSuccess: () => { setSaveError(""); setSavedNote("Brief saved as DRAFT — review it below, then approve it."); refresh(); onChanged(); },
    onError: (e) => { setSaveError(errMsg(e, "Couldn't save the brief.")); setSavedNote(""); },
  });

  const approve = useMutation({
    mutationFn: () => api.r2cApproveBrief({ projectId, reviewedBy: reviewer.trim() }) as unknown as Promise<{ brief: R2cBrief }>,
    onSuccess: () => { setApproveError(""); refresh(); onChanged(); },
    onError: (e) => setApproveError(errMsg(e, "Couldn't approve the brief.")),
  });

  const prefillFromReference = () => {
    const latest = references[references.length - 1];
    if (!latest) return;
    const next = new Set<string>();
    const obs = latest.observed ?? {};
    const guessed = guessBuildingType(obs.type);
    if (guessed) { setBuildingType(guessed); next.add("buildingType"); }
    const levelMatch = obs.levels?.match(/\d+/);
    if (levelMatch) { setFloors(levelMatch[0]); next.add("floors"); }
    const summary = [
      obs.style ? `Style: ${obs.style}` : "",
      obs.form ? `Form: ${obs.form}` : "",
      obs.facade ? `Façade: ${obs.facade}` : "",
      obs.materials ? `Materials seen: ${obs.materials}` : "",
      obs.externalFeatures ? `Outside: ${obs.externalFeatures}` : "",
    ].filter(Boolean).join(" · ");
    if (summary) {
      setDesignPrefs((prev) => prev.trim() ? prev : `From reference “${latest.title}”: ${summary}`);
      next.add("designPrefs");
    }
    if (obs.materials) { setMaterialPrefs((prev) => prev.trim() ? prev : obs.materials!); next.add("materialPrefs"); }
    if (obs.type && !buildingUse.trim()) { setBuildingUse(obs.type); next.add("buildingUse"); }
    setPrefilled(next);
    setSavedNote(next.size > 0
      ? `Prefilled from “${latest.title}” — values marked “from reference” need review before use.`
      : `“${latest.title}” has no usable observed detail to prefill — fill the brief in by hand.`);
    setSaveError("");
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!location.trim()) { setSaveError("Location is required — where is the project?"); return; }
    if (!buildingUse.trim()) { setSaveError("Building use is required — what is the building for?"); return; }
    save.mutate();
  };

  const fromRef = (key: string) => prefilled.has(key) && (
    <span className="ml-2 rounded bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-1.5 py-0.5 text-[10.5px] font-bold text-[var(--accent-soft)]">from reference — review before use</span>
  );

  if (isLoading) return <p className="text-sm text-[var(--dim)]">Loading the brief…</p>;
  if (error) return <><ErrorLine error={error} /><button type="button" onClick={refresh} className={`${ghostBtn} mt-3`}>Try again</button></>;

  const approved = brief?.status === "approved";
  const latestRef = references[references.length - 1];

  return (
    <div className="space-y-5">
      {/* Status */}
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Brief status:</span>
        {brief ? (
          approved ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--success)_15%,transparent)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--success)]">
              ✓ APPROVED{brief.reviewedBy ? ` — ${brief.reviewedBy}` : ""}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-[var(--surface-3)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--dim)]">DRAFT</span>
          )
        ) : (
          <span className="text-[var(--dim)]">No brief saved yet</span>
        )}
      </p>

      {latestRef && (
        <button type="button" onClick={prefillFromReference} className={ghostBtn}>
          Generate brief from reference — “{latestRef.title}”
        </button>
      )}
      {references.length === 0 && (
        <p className="text-sm text-[var(--dim)]">No reference saved yet — save one in steps 1–2 first, then the brief can be generated from what it shows.</p>
      )}

      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Labeled label="Location" tag={fromRef("location")}>
            <input {...FIELDS.r2cSaveBrief.location} value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} placeholder="e.g. Lekki, Lagos, Nigeria" />
          </Labeled>
          <Field label="Site area (m²)">
            <input {...FIELDS.r2cSaveBrief.siteAreaSqm} value={siteAreaSqm} onChange={(e) => setSiteAreaSqm(e.target.value)} inputMode="decimal" className={inputCls} placeholder="e.g. 1350" />
          </Field>
          <Labeled label="Building type" tag={fromRef("buildingType")}>
            <select value={buildingType} onChange={(e) => { setBuildingType(e.target.value as BuildingTypeId); setPrefilled((p) => { const n = new Set(p); n.delete("buildingType"); return n; }); }} className={inputCls}>
              {BUILDING_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </Labeled>
          <Labeled label="Building use" tag={fromRef("buildingUse")}>
            <input {...FIELDS.r2cSaveBrief.buildingUse} value={buildingUse} onChange={(e) => setBuildingUse(e.target.value)} className={inputCls} placeholder="e.g. Four-bedroom family house" />
          </Labeled>
          <Labeled label="Floors" tag={fromRef("floors")}>
            <input {...FIELDS.r2cSaveBrief.floors} value={floors} onChange={(e) => setFloors(e.target.value)} inputMode="numeric" className={inputCls} placeholder="e.g. 2" />
          </Labeled>
          <Field label="Occupancy (people)">
            <input {...FIELDS.r2cSaveBrief.occupancy} value={occupancy} onChange={(e) => setOccupancy(e.target.value)} inputMode="numeric" className={inputCls} placeholder="e.g. 6" />
          </Field>
          <Field label="Budget (NGN)">
            <input {...FIELDS.r2cSaveBrief.budgetNgn} value={budgetNgn} onChange={(e) => setBudgetNgn(e.target.value)} inputMode="numeric" className={inputCls} placeholder="e.g. 85000000" />
          </Field>
        </div>

        {/* Spaces list */}
        <div>
          <p className={labelCls}>Spaces — name + area (m²)</p>
          <ul className="mt-2 space-y-2">
            {spaces.map((s, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 py-2.5">
                <input aria-label={`Space ${i + 1} name`} value={s.name} placeholder="e.g. Living room"
                  onChange={(e) => setSpaces(spaces.map((x, j) => j === i ? { ...x, name: e.target.value } : x))}
                  className="min-w-0 flex-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-2 text-sm outline-none" />
                <input aria-label={`Space ${i + 1} area in square metres`} value={s.areaSqm ?? ""} inputMode="decimal" placeholder="m²"
                  onChange={(e) => setSpaces(spaces.map((x, j) => j === i ? { ...x, areaSqm: numOrNull(e.target.value) } : x))}
                  className="w-24 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-2 text-sm outline-none" />
                <button type="button" aria-label={`Remove space ${s.name || i + 1}`} onClick={() => setSpaces(spaces.filter((_, j) => j !== i))}
                  className="min-h-9 px-2 text-sm text-[var(--dim)] hover:text-[var(--danger)]">✕</button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setSpaces([...spaces, { name: "", areaSqm: null }])} className={`${ghostBtn} mt-2`}>+ Add space</button>
        </div>

        {/* Rooms list */}
        <div>
          <p className={labelCls}>Rooms</p>
          <ul className="mt-2 space-y-2">
            {rooms.map((r, i) => (
              <li key={i} className="flex items-center gap-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 py-2.5">
                <input aria-label={`Room ${i + 1}`} value={r} placeholder="e.g. Master bedroom"
                  onChange={(e) => setRooms(rooms.map((x, j) => j === i ? e.target.value : x))}
                  className="min-w-0 flex-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-2 text-sm outline-none" />
                <button type="button" aria-label={`Remove room ${r || i + 1}`} onClick={() => setRooms(rooms.filter((_, j) => j !== i))}
                  className="min-h-9 px-2 text-sm text-[var(--dim)] hover:text-[var(--danger)]">✕</button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setRooms([...rooms, ""])} className={`${ghostBtn} mt-2`}>+ Add room</button>
        </div>

        <Labeled label="Design preferences" tag={fromRef("designPrefs")}>
          <textarea {...FIELDS.r2cSaveBrief.designPrefs} value={designPrefs} onChange={(e) => setDesignPrefs(e.target.value)} rows={3} className={inputCls}
            placeholder="Style, form, light, how the building should feel…" />
        </Labeled>
        <Labeled label="Material preferences" tag={fromRef("materialPrefs")}>
          <textarea {...FIELDS.r2cSaveBrief.materialPrefs} value={materialPrefs} onChange={(e) => setMaterialPrefs(e.target.value)} rows={2} className={inputCls}
            placeholder="Materials the client wants — or wants to avoid…" />
        </Labeled>
        <Field label="Performance notes">
          <textarea value={performance} onChange={(e) => setPerformance(e.target.value)} rows={2} className={inputCls}
            placeholder="Energy, ventilation, acoustics, accessibility…" />
        </Field>

        <button type="submit" disabled={save.isPending} className={primaryBtn}>
          {save.isPending ? "Saving…" : brief ? "Save brief changes" : "Save brief"}
        </button>
        <ErrorLine error={saveError} />
        {savedNote && <p className="mt-2 text-sm text-[var(--success)]">{savedNote}</p>}
      </form>

      {/* Review & approval */}
      {brief && (
        <div className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-4 py-4">
          <h4 className="text-base font-bold tracking-tight">Review brief</h4>
          <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold text-[var(--dim)]">Location</dt><dd>{brief.location}</dd></div>
            <div><dt className="font-semibold text-[var(--dim)]">Building type</dt><dd>{BUILDING_TYPE_LABEL[brief.buildingType as BuildingTypeId] ?? brief.buildingType}</dd></div>
            <div><dt className="font-semibold text-[var(--dim)]">Use</dt><dd>{brief.buildingUse}</dd></div>
            <div><dt className="font-semibold text-[var(--dim)]">Floors</dt><dd>{brief.floors ?? "—"}</dd></div>
            <div><dt className="font-semibold text-[var(--dim)]">Site area</dt><dd>{brief.siteAreaSqm != null ? `${brief.siteAreaSqm.toLocaleString()} m²` : "—"}</dd></div>
            <div><dt className="font-semibold text-[var(--dim)]">Occupancy</dt><dd>{brief.occupancy ?? "—"}</dd></div>
            <div><dt className="font-semibold text-[var(--dim)]">Budget</dt><dd>{brief.budgetNgn != null ? `₦${brief.budgetNgn.toLocaleString()}` : "—"}</dd></div>
            <div><dt className="font-semibold text-[var(--dim)]">Spaces</dt><dd>{briefSpaces(brief).length ? briefSpaces(brief).map((s) => `${s.name}${s.areaSqm != null ? ` (${s.areaSqm} m²)` : ""}`).join(", ") : "—"}</dd></div>
            <div><dt className="font-semibold text-[var(--dim)]">Rooms</dt><dd>{briefRooms(brief).length ? briefRooms(brief).join(", ") : "—"}</dd></div>
          </dl>
          {brief.designPrefs && <p className="mt-2 text-sm"><span className="font-semibold text-[var(--dim)]">Design: </span>{brief.designPrefs}</p>}
          {brief.materialPrefs && <p className="mt-1 text-sm"><span className="font-semibold text-[var(--dim)]">Materials: </span>{brief.materialPrefs}</p>}
          {briefPerformanceNotes(brief) && <p className="mt-1 text-sm"><span className="font-semibold text-[var(--dim)]">Performance: </span>{briefPerformanceNotes(brief)}</p>}

          {approved ? (
            <p className="mt-3 rounded-md bg-[color-mix(in_srgb,var(--success)_12%,transparent)] px-3 py-2 text-sm font-bold text-[var(--success)]">
              ✓ APPROVED{brief.reviewedBy ? ` by ${brief.reviewedBy}` : ""}{brief.updatedAt ? ` · ${new Date(brief.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              <Field label="Reviewer's name (required to approve)">
                <input {...FIELDS.r2cApproveBrief.reviewedBy} value={reviewer} onChange={(e) => setReviewer(e.target.value)} className={inputCls} placeholder="Who reviewed this brief?" />
              </Field>
              <p className="text-xs leading-relaxed text-[var(--dim)]">The reviewer must be a person who may approve on this project — a viewer or contributor cannot be written down as the approver. Saving changes to an approved brief returns it to draft, so it must be approved again.</p>
              <button type="button" disabled={approve.isPending || !reviewer.trim()} onClick={() => approve.mutate()} className={primaryBtn}>
                {approve.isPending ? "Approving…" : "Approve brief"}
              </button>
              <ErrorLine error={approveError} />
              {!reviewer.trim() && <p className="text-xs text-[var(--dim)]">Enter the reviewer's name to enable approval.</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
