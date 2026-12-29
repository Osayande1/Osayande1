/**
 * The six-phase architectural workflow (27 Dec 2026):
 * IDEA → REQUIREMENTS → CONCEPT → DESIGN EXPLORATION → DETAILED 3D
 * MODEL → WALKTHROUGH → REVISIONS → PHOTOREALISTIC RENDERING →
 * ENGINEERING → QUANTITIES/COSTS → DOCUMENTATION → CONSTRUCTION.
 *
 * One guided journey, not two strips: the seven professional stages
 * below (Understand → Develop) map onto the existing client-facing
 * 7-step journey (Concept → Handoff) — see WORKFLOW_MAP. The client
 * steps stay the strip the client sees; the professional stages are
 * the work underneath each step, shown in the same panel.
 *
 * Everything here is a real saved record: requirements, concepts,
 * model versions, validation runs, live sessions, render jobs and
 * viewpoints all live on the project record. Nothing is seeded.
 */
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import type { Detail } from "./analysis";
import { money } from "./data";

/** Dates the workflow server returns are full ISO timestamps
 * ("2026-12-27T21:30:00.000Z"). fmtDate() expects a date-only string and
 * renders "Invalid Date" for those, so workflow timestamps use this. */
const fmtWhen = (d: string | null | undefined): string => {
  if (!d) return "—";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
import { JOURNEY_STEPS } from "./Experience";
import type { Element } from "./tools";
import { Empty, ErrorLine, FIELDS, Field, Panel, ProgressBar, errMsg, ghostBtn, inputCls, numOrNull, primaryBtn } from "./ui";

/** Professional workflow stages, mapped onto the client journey steps. */
export const WORKFLOW_STAGES = [
  { stage: "Understand", step: 1, what: "Listen first: the brief, the site, the way the client lives and works." },
  { stage: "Align", step: 2, what: "Agree the requirements and the concept direction — the green light before anything advances." },
  { stage: "Explore", step: 3, what: "Design alternatives side by side: form, style, arrangement, roof, windows, finishes." },
  { stage: "Experience", step: 4, what: "Walk through the model together, in first person, and comment on the exact view." },
  { stage: "Consider", step: 5, what: "Weigh the design against cost, light and buildability — renders, quantities and the impact trail." },
  { stage: "Connect", step: 6, what: "Share the model with the team and suppliers; every change traces to drawings, BOQ and programme." },
  { stage: "Develop", step: 7, what: "Build it, hand it over, and keep the twin alive — as-built, assets and maintenance." },
] as const;

export const WORKFLOW_MAP = WORKFLOW_STAGES.map((s) => ({
  ...s, clientStep: JOURNEY_STEPS[s.step - 1]!.name,
}));

/** Extensible component catalogue: every type the model can hold, grouped by system. Adding a type here is all it takes to offer it in Studio. */
export const ELEMENT_CATALOGUE: { group: string; items: { type: string; discipline: "Architecture" | "Structure" | "Electrical" | "Mechanical" | "Plumbing" | "Fire" | "Civil"; material: string; unit: string; hint: string }[] }[] = [
  { group: "Structure", items: [
    { type: "Foundation", discipline: "Structure", material: "Concrete", unit: "m³", hint: "Strip, pad or raft — record type in notes." },
    { type: "Column", discipline: "Structure", material: "Concrete", unit: "no.", hint: "Section and height in properties." },
    { type: "Beam", discipline: "Structure", material: "Concrete", unit: "m", hint: "Span and section in properties." },
    { type: "Slab", discipline: "Structure", material: "Concrete", unit: "m²", hint: "Floor slab, thickness in properties." },
    { type: "Lintel", discipline: "Structure", material: "Concrete", unit: "m", hint: "Above doors and windows." },
    { type: "Stair", discipline: "Structure", material: "Concrete", unit: "no.", hint: "Rise, going and flights in notes." },
    { type: "Landing", discipline: "Structure", material: "Concrete", unit: "m²", hint: "Between stair flights." },
  ] },
  { group: "Walls & partitions", items: [
    { type: "Wall", discipline: "Architecture", material: "Blockwork", unit: "m²", hint: "External wall — thickness, height, finish." },
    { type: "Internal wall", discipline: "Architecture", material: "Blockwork", unit: "m²", hint: "Internal wall between rooms." },
    { type: "Partition", discipline: "Architecture", material: "Plasterboard", unit: "m²", hint: "Lightweight partition, non-structural." },
    { type: "Boundary wall", discipline: "Civil", material: "Blockwork", unit: "m", hint: "Fence wall around the plot." },
  ] },
  { group: "Roof", items: [
    { type: "Roof — flat", discipline: "Architecture", material: "Concrete", unit: "m²", hint: "Flat roof with drainage falls." },
    { type: "Roof — pitched", discipline: "Architecture", material: "Roofing sheet", unit: "m²", hint: "Pitch and overhang in notes." },
    { type: "Roof — hip", discipline: "Architecture", material: "Roofing sheet", unit: "m²", hint: "Hip and valley lines in notes." },
    { type: "Roof — gable", discipline: "Architecture", material: "Roofing sheet", unit: "m²", hint: "Gable ends and ridge in notes." },
    { type: "Skylight", discipline: "Architecture", material: "Glass", unit: "no.", hint: "Roof light — size and glazing in properties." },
  ] },
  { group: "Openings", items: [
    { type: "Window", discipline: "Architecture", material: "Aluminium", unit: "no.", hint: "Width, height, frame, glazing, opening type." },
    { type: "Sliding window", discipline: "Architecture", material: "Aluminium", unit: "no.", hint: "Sliding sash — track and panels in notes." },
    { type: "Door", discipline: "Architecture", material: "Timber", unit: "no.", hint: "Width, height, frame and leaf material." },
    { type: "Sliding door", discipline: "Architecture", material: "Glass", unit: "no.", hint: "Patio or balcony slider." },
    { type: "Gate", discipline: "Civil", material: "Steel", unit: "no.", hint: "Pedestrian or vehicle gate." },
  ] },
  { group: "Interiors", items: [
    { type: "Ceiling", discipline: "Architecture", material: "Plasterboard", unit: "m²", hint: "Ceiling finish and height." },
    { type: "Kitchen", discipline: "Architecture", material: "Timber", unit: "no.", hint: "Kitchen fit-out — cabinets and worktop." },
    { type: "Cabinet", discipline: "Architecture", material: "Timber", unit: "no.", hint: "Built-in cabinet or wardrobe." },
    { type: "Wardrobe", discipline: "Architecture", material: "Timber", unit: "no.", hint: "Wardrobe — doors and carcass in notes." },
    { type: "Bathroom", discipline: "Plumbing", material: "Tile", unit: "no.", hint: "Sanitary fit-out — WC, basin, shower." },
    { type: "Sanitary ware", discipline: "Plumbing", material: "Ceramic", unit: "no.", hint: "WC, basin, bath or shower tray." },
    { type: "Furniture", discipline: "Architecture", material: "Timber", unit: "no.", hint: "Loose or built-in furniture." },
    { type: "Lighting", discipline: "Electrical", material: "Metal", unit: "no.", hint: "Light fitting — type and circuit in notes." },
  ] },
  { group: "External works", items: [
    { type: "Balcony", discipline: "Architecture", material: "Concrete", unit: "m²", hint: "Balcony slab and railing." },
    { type: "Railing", discipline: "Architecture", material: "Steel", unit: "m", hint: "Balustrade — height and material." },
    { type: "Driveway", discipline: "Civil", material: "Concrete", unit: "m²", hint: "Vehicle access and parking." },
    { type: "Patio", discipline: "Civil", material: "Tile", unit: "m²", hint: "Outdoor paved area." },
    { type: "Garden", discipline: "Civil", material: "Grass", unit: "m²", hint: "Planted area and soft landscaping." },
    { type: "Pool", discipline: "Civil", material: "Tile", unit: "no.", hint: "Swimming pool — size and finish in notes." },
    { type: "External lighting", discipline: "Electrical", material: "Metal", unit: "no.", hint: "Garden and facade lights." },
  ] },
];

type ReqDraft = {
  briefText: string; buildingType: string; location: string; plot: string;
  bedrooms: number | null; bathrooms: number | null; livingRooms: number | null;
  diningRooms: number | null; kitchens: number | null; studies: number | null;
  storageRooms: number | null; utilityRooms: number | null; parkingSpaces: number | null;
  outdoor: string; floors: number | null; style: string; accessibility: string;
  lifestyle: string; budget: number | null; budgetText: string; detailsJson: string;
};
const emptyReq = (briefText = ""): ReqDraft => ({
  briefText, buildingType: "", location: "", plot: "",
  bedrooms: null, bathrooms: null, livingRooms: null, diningRooms: null,
  kitchens: null, studies: null, storageRooms: null, utilityRooms: null,
  parkingSpaces: null, outdoor: "", floors: null, style: "", accessibility: "",
  lifestyle: "", budget: null, budgetText: "", detailsJson: "{}",
});

export function WorkflowPanel({ data, elements, invalidate, goTab }: {
  data: Detail; elements: Element[]; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const qc = useQueryClient();
  const wf = useQuery({ queryKey: ["workflow", p.id], queryFn: () => api.getWorkflow({ projectId: p.id }) });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["workflow", p.id] });
    qc.invalidateQueries({ queryKey: ["tools", p.id] });
    invalidate();
  };
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const w = wf.data;

  /* ---- Brief & requirements ---- */
  const [briefText, setBriefText] = useState("");
  const [draft, setDraft] = useState<ReqDraft | null>(null);
  const [req, setReq] = useState<ReqDraft | null>(null);
  const [showMoreReq, setShowMoreReq] = useState(false);
  const savedReq = w?.requirements ?? null;
  const reqForm = req ?? (savedReq ? {
    briefText: savedReq.briefText, buildingType: savedReq.buildingType, location: savedReq.location,
    plot: savedReq.plot, bedrooms: savedReq.bedrooms, bathrooms: savedReq.bathrooms,
    livingRooms: savedReq.livingRooms, diningRooms: savedReq.diningRooms, kitchens: savedReq.kitchens,
    studies: savedReq.studies, storageRooms: savedReq.storageRooms, utilityRooms: savedReq.utilityRooms,
    parkingSpaces: savedReq.parkingSpaces, outdoor: savedReq.outdoor, floors: savedReq.floors,
    style: savedReq.style, accessibility: savedReq.accessibility, lifestyle: savedReq.lifestyle,
    budget: savedReq.budget, budgetText: savedReq.budgetText, detailsJson: savedReq.detailsJson,
  } : emptyReq());
  const parseBrief = useMutation({
    mutationFn: (text: string) => api.parseBrief({ text }),
    onSuccess: (d) => {
      setDraft({ ...emptyReq(briefText), ...d, detailsJson: JSON.stringify({ extras: d.extras }) });
      setReq({ ...emptyReq(briefText), ...d, detailsJson: JSON.stringify({ extras: d.extras }) });
      setDone("Brief read — check every extracted line below and correct anything it got wrong before saving.");
      setError("");
    },
    onError: (e) => setError(errMsg(e, "That brief couldn't be read.")),
  });
  const saveReq = useMutation({
    mutationFn: (r: ReqDraft) => api.saveRequirements({ projectId: p.id, ...r }),
    onSuccess: () => { setDone("Requirements saved on the project record."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Those requirements couldn't be saved.")),
  });
  const submitBrief = (e: FormEvent) => { e.preventDefault(); setError(""); setDone(""); parseBrief.mutate(briefText); };

  /* ---- Concepts ---- */
  const [concept, setConcept] = useState({ name: "", form: "", style: "", arrangement: "", roof: "", windows: "", elevations: "", finishes: "", notes: "" });
  const addConcept = useMutation({
    mutationFn: () => api.addDesignConcept({ projectId: p.id, ...concept }),
    onSuccess: () => { setConcept({ name: "", form: "", style: "", arrangement: "", roof: "", windows: "", elevations: "", finishes: "", notes: "" }); setDone("Concept saved — compare it with the others below."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That concept couldn't be saved.")),
  });
  const decideConcept = useMutation({
    mutationFn: (v: { id: number; status: "selected" | "rejected" | "changes_requested" | "proposed"; notes: string }) =>
      api.setConceptStatus({ id: v.id, status: v.status, decidedBy: p.client || "Project owner", notes: v.notes }),
    onSuccess: () => { setDone("Concept decision recorded with a name."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That decision couldn't be recorded.")),
  });

  /* ---- Catalogue ---- */
  const [catalogueGroup, setCatalogueGroup] = useState(ELEMENT_CATALOGUE[0]!.group);
  const addElement = useMutation({
    mutationFn: (item: { type: string; discipline: "Architecture" | "Structure" | "Electrical" | "Mechanical" | "Plumbing" | "Fire" | "Civil"; material: string; unit: string }) => {
      const n = elements.filter((e) => e.elementType === item.type).length + 1;
      return api.saveElement({
        id: null, projectId: p.id, discipline: item.discipline, elementType: item.type,
        name: `${item.type} ${String(n).padStart(2, "0")}`, level: 0, material: item.material,
        quantity: 1, unit: item.unit, status: "modelled", roomId: null, sourceModel: "",
        notes: "Added from the component library — place it on the Studio plan.",
        reference: "", thicknessMm: null, heightM: null, lengthM: null, spec: "",
        xM: null, yM: null, widthM: null, depthM: null, rotationDeg: 0,
        fireRating: "", thermalValue: "", acousticValue: "", unitCost: null,
      });
    },
    onSuccess: (_r, item) => { setDone(`${item.type} added to the model — place it on the Studio plan, then set its size and properties.`); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That component couldn't be added.")),
  });

  /* ---- Versions ---- */
  const [versionLabel, setVersionLabel] = useState("");
  const [versionNote, setVersionNote] = useState("");
  const [restoreId, setRestoreId] = useState<number | null>(null);
  const [cmpA, setCmpA] = useState("");
  const [cmpB, setCmpB] = useState("");
  const [cmpOut, setCmpOut] = useState("");
  const saveVersion = useMutation({
    mutationFn: () => api.saveModelVersion({ projectId: p.id, label: versionLabel.trim(), note: versionNote.trim() }),
    onSuccess: (r) => { setVersionLabel(""); setVersionNote(""); setDone(`Model version V${r.versionNo} saved — rooms, walls and elements as they are now.`); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That version couldn't be saved.")),
  });
  const restoreVersion = useMutation({
    mutationFn: (id: number) => api.restoreModelVersion({ id }),
    onSuccess: () => { setRestoreId(null); setDone("Model restored. BOQ, programme and drawings are flagged for named review on the impact trail."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That version couldn't be restored.")),
  });
  const compareVersions = useMutation({
    mutationFn: () => api.compareModelVersions({ aId: Number(cmpA), bId: Number(cmpB) }),
    onSuccess: (r) => {
      setCmpOut(`${r.aLabel} vs ${r.bLabel}: rooms ${r.roomsA} → ${r.roomsB}, walls ${r.wallsA} → ${r.wallsB}, elements ${r.elementsA} → ${r.elementsB}.` +
        (r.addedRooms.length ? ` Added: ${r.addedRooms.join(", ")}.` : "") +
        (r.removedRooms.length ? ` Removed: ${r.removedRooms.join(", ")}.` : "") +
        (r.resizedRooms.length ? ` Resized: ${r.resizedRooms.join(", ")}.` : "") +
        (r.addedRooms.length + r.removedRooms.length + r.resizedRooms.length === 0 ? " No room changes." : ""));
      setError("");
    },
    onError: (e) => setError(errMsg(e, "Those versions couldn't be compared.")),
  });

  /* ---- Validation ---- */
  const runValidation = useMutation({
    mutationFn: () => api.runValidation({ projectId: p.id }),
    onSuccess: () => { setDone("Validation run — read the findings below. This is a software check, not professional or regulatory approval."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Validation couldn't run.")),
  });

  /* ---- Live sessions ---- */
  const [sessionName, setSessionName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinName, setJoinName] = useState("");
  const [joinRole, setJoinRole] = useState<"viewer" | "commenter" | "presenter">("commenter");
  const createSession = useMutation({
    mutationFn: () => api.createLiveSession({ projectId: p.id, name: sessionName.trim(), createdBy: p.client || "Project owner" }),
    onSuccess: (r) => { setSessionName(""); setDone(`Session open — join code ${r.code}. Share the code; participants open the same project.`); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That session couldn't be opened.")),
  });
  const joinSession = useMutation({
    mutationFn: () => api.joinLiveSession({ code: joinCode.trim(), name: joinName.trim(), role: joinRole }),
    onSuccess: (r) => { setDone(`Joined session ${r.sessionId} — open project ${r.projectId} and walk through it together. Comments you leave are saved records that open sessions re-read automatically every few seconds.`); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That session couldn't be joined — check the code.")),
  });
  const closeSession = useMutation({
    mutationFn: (id: number) => api.closeLiveSession({ id }),
    onSuccess: () => { setDone("Session closed — the code no longer works."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That session couldn't be closed.")),
  });

  /* ---- Render queue ---- */
  const [jobName, setJobName] = useState("");
  const [jobScene, setJobScene] = useState("Exterior");
  const [jobLight, setJobLight] = useState("midday");
  const [jobQuality, setJobQuality] = useState<"Draft" | "Standard" | "High" | "Ultra">("Standard");
  const startJob = useMutation({
    mutationFn: (over: { scene?: string; light?: string; name?: string } = {}) => api.startRenderJob({
      projectId: p.id,
      name: `${over.scene ?? jobScene} — ${(over.name ?? jobName).trim() || (over.light ?? jobLight)}`,
      light: over.light ?? jobLight, quality: jobQuality,
    }),
    onSuccess: () => { setJobName(""); setDone("Render queued — advance it below; the app stays usable while it runs."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That render couldn't be queued.")),
  });
  const advanceJob = useMutation({
    mutationFn: (id: number) => api.advanceRenderJob({ id }),
    onSuccess: () => refresh(),
    onError: (e) => setError(errMsg(e, "That job couldn't advance.")),
  });
  const cancelJob = useMutation({
    mutationFn: (id: number) => api.cancelRenderJob({ id }),
    onSuccess: () => { setDone("Render cancelled."); refresh(); },
    onError: (e) => setError(errMsg(e, "That job couldn't be cancelled.")),
  });

  /* ---- Viewpoint-linked comment ---- */
  const [vpComment, setVpComment] = useState({ viewpointId: "", author: "", body: "", room: "" });
  const addVpComment = useMutation({
    mutationFn: () => {
      const vp = w?.viewpoints.find((v) => v.id === Number(vpComment.viewpointId));
      return api.addReviewComment({
        projectId: p.id, roomId: null, roomName: vpComment.room.trim(),
        viewLabel: vp ? `Walkthrough viewpoint — ${vp.name}` : "Walkthrough",
        viewpointJson: vp ? vp.cameraJson : "{}",
        authorName: vpComment.author.trim(), body: vpComment.body.trim(),
      });
    },
    onSuccess: () => { setVpComment({ viewpointId: "", author: "", body: "", room: "" }); setDone("Comment saved on that viewpoint — open sessions pick it up automatically within a few seconds."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That comment couldn't be saved.")),
  });

  const boqTotal = data.boq.reduce((s, b) => s + b.quantity * b.rate, 0);
  const maxFloor = data.rooms.length ? Math.max(...data.rooms.map((r) => r.floor)) : 0;
  /* Concept decision buttons, shared by the phone cards and the wider
     table below — one place to change what a decision does. */
  const decideButtons = (c: NonNullable<typeof w>["concepts"][number]) => (
    <span className="mt-1 flex flex-col gap-1">
      {c.status !== "selected" && <button type="button" onClick={() => decideConcept.mutate({ id: c.id, status: "selected", notes: c.notes })} className={`${ghostBtn} w-full px-2`}>Select</button>}
      {c.status !== "rejected" && <button type="button" onClick={() => decideConcept.mutate({ id: c.id, status: "rejected", notes: c.notes })} className={`${ghostBtn} w-full px-2`}>Reject</button>}
      {c.status !== "changes_requested" && <button type="button" onClick={() => decideConcept.mutate({ id: c.id, status: "changes_requested", notes: c.notes })} className={`${ghostBtn} w-full px-2`}>Request changes</button>}
    </span>
  );
  const numField = (label: string, value: number | null, set: (n: number | null) => void) => (
    <Field label={label}>
      <input inputMode="numeric" value={value ?? ""} onChange={(e) => set(numOrNull(e.target.value))} className={inputCls} placeholder="—" />
    </Field>
  );

  return (
    <div className="space-y-3">
      {error && <ErrorLine error={error} />}
      {done && <p role="status" className="rounded-md border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3 py-2 text-sm font-medium">{done}</p>}

      <Panel id="workflow-journey" title="One journey — client steps, professional stages underneath"
        sub="The client journey (Concept → Handoff) is the strip the client sees. Each step carries the professional stage that does the work — no second strip, no second place to look.">
        <ol className="mt-3 space-y-2">
          {WORKFLOW_MAP.map((s) => {
            const client = JOURNEY_STEPS[s.step - 1]!;
            const decided = data.journey.filter((j) => j.step === s.step).at(-1);
            return (
              <li key={s.stage} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-md border border-[var(--border)] px-3 py-2">
                <span className="font-mono text-xs font-bold text-[var(--accent)]">{s.stage.toUpperCase()}</span>
                <span className="text-sm text-[var(--dim)]">under</span>
                <button type="button" onClick={() => goTab(client.tab)} className="text-sm font-bold text-[var(--text)] underline decoration-[var(--accent)] underline-offset-2">
                  Step {s.step} · {client.name}
                </button>
                <span className="w-full text-[13px] leading-relaxed text-[var(--dim)]">{s.what}</span>
                {decided && <span className="text-xs font-bold text-[var(--success)]">Last decision: {decided.decision.replace("_", " ")}{decided.decidedBy ? ` by ${decided.decidedBy}` : ""}</span>}
              </li>
            );
          })}
        </ol>
      </Panel>

      <Panel id="workflow-brief" title="Requirements — from a plain-language brief"
        sub="Say what you want to build in ordinary words. ARCHSPHERE reads the brief into structured requirements — you check and correct every line before saving. Only the brief is needed to start; the rest can be added later.">
        <form onSubmit={submitBrief} className="mt-3 space-y-2">
          <Field label="Building brief — plain language">
            <textarea value={briefText} onChange={(e) => setBriefText(e.target.value)} rows={3} className={inputCls} {...FIELDS.parseBrief.text}
              placeholder="I want a modern seven-bedroom duplex with two living rooms, a family lounge upstairs, a study, a swimming pool and parking for four cars, in Lekki, Lagos, budget around ₦180 million…" />
          </Field>
          <button type="submit" disabled={!briefText.trim() || parseBrief.isPending} className={primaryBtn}>
            {parseBrief.isPending ? "Reading the brief…" : "Read the brief into requirements"}
          </button>
        </form>
        {(draft || savedReq) && (
          <form className="mt-4 space-y-3 border-t border-[var(--border)] pt-3"
            onSubmit={(e) => { e.preventDefault(); saveReq.mutate({ ...reqForm, briefText: reqForm.briefText || briefText }); }}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {numField("Bedrooms", reqForm.bedrooms, (n) => setReq({ ...reqForm, bedrooms: n }))}
              {numField("Bathrooms", reqForm.bathrooms, (n) => setReq({ ...reqForm, bathrooms: n }))}
              {numField("Living rooms", reqForm.livingRooms, (n) => setReq({ ...reqForm, livingRooms: n }))}
              {numField("Dining rooms", reqForm.diningRooms, (n) => setReq({ ...reqForm, diningRooms: n }))}
              {numField("Kitchens", reqForm.kitchens, (n) => setReq({ ...reqForm, kitchens: n }))}
              {numField("Studies", reqForm.studies, (n) => setReq({ ...reqForm, studies: n }))}
              {numField("Floors", reqForm.floors, (n) => setReq({ ...reqForm, floors: n }))}
              {numField("Parking spaces", reqForm.parkingSpaces, (n) => setReq({ ...reqForm, parkingSpaces: n }))}
              {numField("Budget (₦)", reqForm.budget, (n) => setReq({ ...reqForm, budget: n }))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Building type"><input value={reqForm.buildingType} onChange={(e) => setReq({ ...reqForm, buildingType: e.target.value })} className={inputCls} {...FIELDS.saveRequirements.buildingType} placeholder="duplex, bungalow, apartment…" /></Field>
              <Field label="Style"><input value={reqForm.style} onChange={(e) => setReq({ ...reqForm, style: e.target.value })} className={inputCls} {...FIELDS.saveRequirements.style} placeholder="modern, contemporary…" /></Field>
              <Field label="Location"><input value={reqForm.location} onChange={(e) => setReq({ ...reqForm, location: e.target.value })} className={inputCls} {...FIELDS.saveRequirements.location} placeholder="Lekki, Lagos" /></Field>
              <Field label="Plot"><input value={reqForm.plot} onChange={(e) => setReq({ ...reqForm, plot: e.target.value })} className={inputCls} {...FIELDS.saveRequirements.plot} placeholder="30 m × 45 m" /></Field>
            </div>
            <button type="button" onClick={() => setShowMoreReq((v) => !v)} className={ghostBtn}>
              {showMoreReq ? "Hide extra details" : "More details — storage, utility, outdoor, accessibility, lifestyle"}
            </button>
            {showMoreReq && (
              <div className="grid gap-2 sm:grid-cols-2">
                {numField("Storage rooms", reqForm.storageRooms, (n) => setReq({ ...reqForm, storageRooms: n }))}
                {numField("Utility rooms", reqForm.utilityRooms, (n) => setReq({ ...reqForm, utilityRooms: n }))}
                <Field label="Outdoor"><input value={reqForm.outdoor} onChange={(e) => setReq({ ...reqForm, outdoor: e.target.value })} className={inputCls} {...FIELDS.saveRequirements.outdoor} placeholder="pool, garden, balcony…" /></Field>
                <Field label="Accessibility"><input value={reqForm.accessibility} onChange={(e) => setReq({ ...reqForm, accessibility: e.target.value })} className={inputCls} {...FIELDS.saveRequirements.accessibility} placeholder="step-free access…" /></Field>
                <Field label="Lifestyle"><input value={reqForm.lifestyle} onChange={(e) => setReq({ ...reqForm, lifestyle: e.target.value })} className={inputCls} {...FIELDS.saveRequirements.lifestyle} placeholder="home office, guest room…" /></Field>
                <Field label="Budget as written"><input value={reqForm.budgetText} onChange={(e) => setReq({ ...reqForm, budgetText: e.target.value })} className={inputCls} {...FIELDS.saveRequirements.budgetText} placeholder="₦180 million" /></Field>
              </div>
            )}
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              Budget here is the client's stated budget, not a quotation and not a price ARCHSPHERE set.
              {savedReq && <> Saved requirements are on the record — edit and save again to revise them.</>}
            </p>
            <button type="submit" disabled={saveReq.isPending} className={primaryBtn}>
              {saveReq.isPending ? "Saving…" : savedReq ? "Save revised requirements" : "Save requirements"}
            </button>
          </form>
        )}
        {!draft && !savedReq && (
          <Empty title="No requirements yet">Paste the brief above, or type one in Intelligence chat and open it here — the extracted requirements land on this record.</Empty>
        )}
      </Panel>

      <Panel id="workflow-concepts" title="Design concepts — alternatives, side by side"
        sub="Meaningful alternatives, not one take-it-or-leave-it design. Compare form, style, arrangement, roof, windows, elevations and finishes — then select one, reject one, or ask for changes, with a named person deciding.">
        <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); addConcept.mutate(); }}>
          <Field label="Concept name"><input value={concept.name} onChange={(e) => setConcept({ ...concept, name: e.target.value })} className={inputCls} {...FIELDS.addDesignConcept.name} placeholder="Courtyard duplex" /></Field>
          <Field label="Form"><textarea rows={2} value={concept.form} onChange={(e) => setConcept({ ...concept, form: e.target.value })} className={inputCls} {...FIELDS.addDesignConcept.form} placeholder="L-shaped, two wings around a courtyard"></textarea></Field>
          <Field label="Style"><input value={concept.style} onChange={(e) => setConcept({ ...concept, style: e.target.value })} className={inputCls} {...FIELDS.addDesignConcept.style} placeholder="Modern tropical" /></Field>
          <Field label="Roof"><input value={concept.roof} onChange={(e) => setConcept({ ...concept, roof: e.target.value })} className={inputCls} {...FIELDS.addDesignConcept.roof} placeholder="Pitched, 30°, wide overhangs" /></Field>
          <Field label="Floor-plan arrangement"><textarea rows={2} value={concept.arrangement} onChange={(e) => setConcept({ ...concept, arrangement: e.target.value })} className={inputCls} {...FIELDS.addDesignConcept.arrangement} placeholder="Living and kitchen ground floor, bedrooms above"></textarea></Field>
          <Field label="Windows"><textarea rows={2} value={concept.windows} onChange={(e) => setConcept({ ...concept, windows: e.target.value })} className={inputCls} {...FIELDS.addDesignConcept.windows} placeholder="Floor-to-ceiling glazing to the garden"></textarea></Field>
          <Field label="Elevations"><textarea rows={2} value={concept.elevations} onChange={(e) => setConcept({ ...concept, elevations: e.target.value })} className={inputCls} {...FIELDS.addDesignConcept.elevations} placeholder="White render, timber screens, blue-grey roof"></textarea></Field>
          <Field label="Finishes"><textarea rows={2} value={concept.finishes} onChange={(e) => setConcept({ ...concept, finishes: e.target.value })} className={inputCls} {...FIELDS.addDesignConcept.finishes} placeholder="Polished concrete, oak, marble kitchen"></textarea></Field>
          <div className="sm:col-span-2">
            <Field label="Notes"><textarea rows={2} value={concept.notes} onChange={(e) => setConcept({ ...concept, notes: e.target.value })} className={inputCls} {...FIELDS.addDesignConcept.notes} placeholder="Why this alternative exists"></textarea></Field>
          </div>
          <div className="sm:col-span-2"><button type="submit" disabled={!concept.name.trim() || addConcept.isPending} className={primaryBtn}>Add concept</button></div>
        </form>
        {(w?.concepts.length ?? 0) > 0 ? (
          <div className="mt-4">
            {/* Phone: one card per concept. The five-column table cannot
                fit a 390 px screen without breaking words mid-word
                ("Roo f", "Selec t"), so phones get stacked cards and the
                table is kept for wider screens. Same records, same
                decisions. */}
            <ul className="space-y-2 sm:hidden">
              {w!.concepts.map((c) => (
                <li key={c.id} className="rounded-md border border-[var(--border)] px-3 py-2">
                  <p className="text-sm">
                    <span className="font-bold">{c.name}</span>{" "}
                    <span className="font-bold">{c.status.replace("_", " ")}</span>
                    {c.decidedBy && <span className="text-xs text-[var(--dim)]"> by {c.decidedBy}</span>}
                  </p>
                  <dl className="mt-1 space-y-0.5 text-[13px] leading-relaxed">
                    <div><dt className="inline font-semibold text-[var(--dim)]">Form / style: </dt><dd className="inline">{c.form}{c.style ? ` — ${c.style}` : ""}</dd></div>
                    <div><dt className="inline font-semibold text-[var(--dim)]">Roof: </dt><dd className="inline">{c.roof || "—"}</dd></div>
                    <div><dt className="inline font-semibold text-[var(--dim)]">Arrangement: </dt><dd className="inline">{c.arrangement || "—"}</dd></div>
                    {(c.windows || c.elevations || c.finishes) && (
                      <div><dt className="inline font-semibold text-[var(--dim)]">Windows / elevations / finishes: </dt><dd className="inline">{[c.windows, c.elevations, c.finishes].filter(Boolean).join(" · ")}</dd></div>
                    )}
                  </dl>
                  {decideButtons(c)}
                </li>
              ))}
            </ul>
            <table className="hidden w-full table-fixed border-collapse text-left text-[13px] sm:table">
              <colgroup><col style={{ width: "21%" }} /><col style={{ width: "21%" }} /><col style={{ width: "13%" }} /><col style={{ width: "17%" }} /><col style={{ width: "28%" }} /></colgroup>
              <thead><tr className="border-b border-[var(--border)] text-[var(--dim)]">
                <th className="py-2 pr-2">Concept</th><th className="py-2 pr-2">Form / style</th><th className="py-2 pr-2">Roof</th><th className="py-2 pr-2">Arrangement</th><th className="py-2">Status</th>
              </tr></thead>
              <tbody>
                {w!.concepts.map((c) => (
                  <tr key={c.id} className="border-b border-[var(--border)] align-top">
                    <td className="py-2 pr-2"><span className="font-bold">{c.name}</span><br /><span className="text-xs text-[var(--dim)]">{c.windows}{c.windows && c.elevations ? " · " : ""}{c.elevations}{c.finishes ? ` · ${c.finishes}` : ""}</span></td>
                    <td className="py-2 pr-2">{c.form}{c.style ? ` — ${c.style}` : ""}</td>
                    <td className="py-2 pr-2">{c.roof || "—"}</td>
                    <td className="py-2 pr-2">{c.arrangement || "—"}</td>
                    <td className="py-2">
                      <span className="font-bold">{c.status.replace("_", " ")}</span>
                      {c.decidedBy && <span className="block text-xs text-[var(--dim)]">by {c.decidedBy}</span>}
                      {decideButtons(c)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
              Rule-based layout options for the same brief live in Studio under “Concept options” — five arrangements scored on area fit, daylight and cost shape, applied to the real model. These concept records are the named alternatives the client chooses between.
            </p>
          </div>
        ) : (
          <Empty title="No concepts yet">Add the first alternative above — the second and third are what make the choice real.</Empty>
        )}
      </Panel>

      <Panel id="workflow-catalogue" title="Component library — every part the model can hold"
        sub="Foundations to furniture to pools. Pick a component to add it to the model as a real element with a discipline, material and unit — then place it on the Studio plan and set its size, position and properties. The list is extensible: a new type here is a new type everywhere.">
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Component groups">
          {ELEMENT_CATALOGUE.map((g) => (
            <button key={g.group} type="button" aria-pressed={catalogueGroup === g.group}
              onClick={() => setCatalogueGroup(g.group)}
              className={`min-h-10 rounded-full px-3.5 text-xs font-bold ${catalogueGroup === g.group ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {g.group}
            </button>
          ))}
        </div>
        <ul className="mt-3 space-y-2">
          {ELEMENT_CATALOGUE.find((g) => g.group === catalogueGroup)!.items.map((item) => (
            <li key={item.type} className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--border)] px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="font-bold">{item.type}</span>
                <span className="block text-xs text-[var(--dim)]">{item.discipline} · {item.material} · per {item.unit} — {item.hint}</span>
                <span className="block text-xs text-[var(--dim)]">Properties per type: {item.type === "Window" ? "width, height, position, frame, glazing, opening, material, colour, wall and room" : item.type === "Wall" || item.type === "Internal wall" ? "length, height, thickness, material, type, finish, floor, openings, structural class" : item.type.startsWith("Roof") ? "type, pitch, dimensions, material, drainage" : "size, position, material, finish, level, room"}</span>
              </span>
              <span className="text-xs text-[var(--dim)]">{elements.filter((e) => e.elementType === item.type).length} in model</span>
              <button type="button" onClick={() => addElement.mutate(item)} disabled={addElement.isPending} className={primaryBtn}>Add to model</button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel id="workflow-hierarchy" title="Model hierarchy — Site → Building → Levels → Rooms → Elements"
        sub="Select anything to see what it is and what it connects to. The Building Intelligence Graph links elements to rooms, quantities, BOQ lines and checks — change one thing and the trail shows what it touches.">
        <div className="mt-3 space-y-1 text-sm">
          <p><span className="font-bold">Site:</span> {data.site ? `${data.site.plotLength ?? "—"} × ${data.site.plotWidth ?? "—"} m plot${data.site.zoning ? `, ${data.site.zoning}` : ""}` : "no site record yet — record the plot in Site."}</p>
          <p><span className="font-bold">Building:</span> {p.name} · {p.type} · {p.location || "location not recorded"}</p>
          {Array.from({ length: maxFloor + 1 }, (_, f) => {
            const floorRooms = data.rooms.filter((r) => r.floor === f);
            const floorElements = elements.filter((e) => (e.level ?? 0) === f);
            return (
              <details key={f} className="rounded-md border border-[var(--border)] px-3 py-2">
                <summary className="cursor-pointer font-bold">Level {f} — {floorRooms.length} room{floorRooms.length === 1 ? "" : "s"}, {floorElements.length} element{floorElements.length === 1 ? "" : "s"}</summary>
                <ul className="mt-2 space-y-1 pl-3">
                  {floorRooms.map((r) => {
                    const roomElements = elements.filter((e) => e.roomId === r.id);
                    return (
                      <li key={r.id}>
                        <span className="font-semibold">{r.name}</span>
                        <span className="text-[var(--dim)]"> — {r.kind}, {(r.width * r.length).toFixed(1)} m², {r.finish || "no finish recorded"}</span>
                        {roomElements.length > 0 && (
                          <ul className="pl-4 text-[13px] text-[var(--dim)]">
                            {roomElements.map((e) => (
                              <li key={e.id}>{e.name} · {e.elementType} · {e.material || "no material"} · {e.status}</li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                  {floorRooms.length === 0 && <li className="text-[var(--dim)]">No rooms on this level yet.</li>}
                  {floorElements.filter((e) => e.roomId == null).map((e) => (
                    <li key={`u${e.id}`} className="text-[var(--dim)]">{e.name} · {e.elementType} · {e.material || "no material"} · not assigned to a room</li>
                  ))}
                </ul>
              </details>
            );
          })}
          <p className="text-xs leading-relaxed text-[var(--dim)]">Structural, engineering systems, materials and furniture sit under their rooms and levels above — every element carries its discipline, material, dimensions and, where recorded, fire, thermal and acoustic performance and unit cost.</p>
        </div>
      </Panel>

      <Panel id="workflow-versions" title="Model versions — non-destructive editing"
        sub="Every change is reversible. Save a version before a big change, restore an earlier one when a direction doesn't work, and compare two versions before you choose. Restoring never deletes the version — it only replaces the current model, and the impact trail records it.">
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); saveVersion.mutate(); }}>
          <Field label="Version label"><input value={versionLabel} onChange={(e) => setVersionLabel(e.target.value)} className={inputCls} {...FIELDS.saveModelVersion.label} placeholder="Before courtyard change" /></Field>
          <Field label="Note"><input value={versionNote} onChange={(e) => setVersionNote(e.target.value)} className={inputCls} {...FIELDS.saveModelVersion.note} placeholder="What changed, and why" /></Field>
          <button type="submit" disabled={!versionLabel.trim() || saveVersion.isPending} className={primaryBtn}>Save current model as a version</button>
        </form>
        {(w?.versions.length ?? 0) > 0 ? (
          <ul className="mt-3 space-y-2">
            {w!.versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--border)] px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="font-bold">V{v.versionNo} — {v.label}</span>
                  <span className="block text-xs text-[var(--dim)]">{fmtWhen(v.createdAt)}{v.createdBy ? ` · by ${v.createdBy}` : ""}{v.note ? ` · ${v.note}` : ""}</span>
                </span>
                {restoreId === v.id ? (
                  <span className="flex gap-1.5">
                    <button type="button" onClick={() => restoreVersion.mutate(v.id)} className={primaryBtn}>Yes, restore V{v.versionNo}</button>
                    <button type="button" onClick={() => setRestoreId(null)} className={ghostBtn}>Keep current</button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setRestoreId(v.id)} className={ghostBtn}>Restore</button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No versions yet">Save the first version above — it is the undo button for the whole model.</Empty>
        )}
        {(w?.versions.length ?? 0) > 1 && (
          <form className="mt-3 flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3"
            onSubmit={(e) => { e.preventDefault(); compareVersions.mutate(); }}>
            <Field label="Compare version A">
              <select value={cmpA} onChange={(e) => setCmpA(e.target.value)} className={inputCls}>
                <option value="">Choose…</option>
                {w!.versions.map((v) => <option key={v.id} value={v.id}>V{v.versionNo} — {v.label}</option>)}
              </select>
            </Field>
            <Field label="with version B">
              <select value={cmpB} onChange={(e) => setCmpB(e.target.value)} className={inputCls}>
                <option value="">Choose…</option>
                {w!.versions.map((v) => <option key={v.id} value={v.id}>V{v.versionNo} — {v.label}</option>)}
              </select>
            </Field>
            <button type="submit" disabled={!cmpA || !cmpB || cmpA === cmpB || compareVersions.isPending} className={primaryBtn}>Compare</button>
            {cmpOut && <p role="status" className="w-full text-sm leading-relaxed">{cmpOut}</p>}
          </form>
        )}
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
          Studio already keeps a 40-step undo/redo history and named plan snapshots for the drafting session; versions here are the durable, named, restorable record of the whole model — rooms, walls and elements together.
        </p>
      </Panel>

      <Panel id="workflow-validation" title="Validation — software check, not approval"
        sub="Checks the model for missing components and materials, inconsistent dimensions, duplicate or unconnected elements, invalid geometry, inconsistent levels, clashes and unpriced BOQ lines. Clearly labelled software validation — it is not professional or regulatory approval, and it never signs anything off.">
        <button type="button" onClick={() => runValidation.mutate()} disabled={runValidation.isPending} className={`${primaryBtn} mt-3`}>
          {runValidation.isPending ? "Checking…" : "Run validation"}
        </button>
        {w?.validation && (
          <div className="mt-3">
            <p className="text-xs text-[var(--dim)]">Latest run {fmtWhen(w.validation.createdAt)} — {w.validation.findings.filter((f) => f.severity === "error").length} errors · {w.validation.findings.filter((f) => f.severity === "warning").length} warnings · {w.validation.findings.filter((f) => f.severity === "info").length} notes</p>
            <ul className="mt-2 space-y-1.5">
              {w.validation.findings.map((f, i) => (
                <li key={i} className={`rounded-md border px-3 py-2 text-sm ${f.severity === "error" ? "border-[color-mix(in_srgb,var(--danger)_45%,transparent)]" : f.severity === "warning" ? "border-[color-mix(in_srgb,var(--warn)_45%,transparent)]" : "border-[var(--border)]"}`}>
                  <span className="font-bold">{f.severity.toUpperCase()} · {f.area}:</span> {f.message}
                </li>
              ))}
            </ul>
          </div>
        )}
        {!w?.validation && <p className="mt-3 text-sm text-[var(--dim)]">No validation run yet for this project.</p>}
      </Panel>

      <Panel id="workflow-live" title="ARCHSPHERE Live — shared walkthrough sessions"
        sub="Open a session, share the join code, and walk through the model together. Participants join as viewer, commenter or presenter. Sessions, comments and design changes are saved records that open sessions re-read automatically every few seconds (Studio → ARCHSPHERE LIVE) — near-live by polling, not instant real-time sync, and this panel says so plainly.">
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); createSession.mutate(); }}>
          <Field label="Session name"><input value={sessionName} onChange={(e) => setSessionName(e.target.value)} className={inputCls} {...FIELDS.createLiveSession.name} placeholder="Client walkthrough — Friday" /></Field>
          <button type="submit" disabled={!sessionName.trim() || createSession.isPending} className={primaryBtn}>Open session</button>
        </form>
        <form className="mt-3 flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3" onSubmit={(e) => { e.preventDefault(); joinSession.mutate(); }}>
          <Field label="Join code"><input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} className={inputCls} {...FIELDS.joinLiveSession.code} placeholder="ABC123" /></Field>
          <Field label="Your name"><input value={joinName} onChange={(e) => setJoinName(e.target.value)} className={inputCls} {...FIELDS.joinLiveSession.name} placeholder="Adaeze" /></Field>
          <Field label="Role">
            <select value={joinRole} onChange={(e) => setJoinRole(e.target.value as "viewer" | "commenter" | "presenter")} className={inputCls}>
              <option value="viewer">Viewer</option><option value="commenter">Commenter</option><option value="presenter">Presenter</option>
            </select>
          </Field>
          <button type="submit" disabled={!joinCode.trim() || !joinName.trim() || joinSession.isPending} className={primaryBtn}>Join session</button>
        </form>
        {(w?.sessions.length ?? 0) > 0 ? (
          <ul className="mt-3 space-y-2">
            {w!.sessions.map((s) => (
              <li key={s.id} className="rounded-md border border-[var(--border)] px-3 py-2">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{s.name}</span>
                  <span className="font-mono text-sm font-bold text-[var(--accent)]">Code {s.code}</span>
                  <span className="text-xs font-bold">{s.status === "open" ? "OPEN" : "CLOSED"}</span>
                  {s.status === "open" && <button type="button" onClick={() => closeSession.mutate(s.id)} className={ghostBtn}>Close session</button>}
                </span>
                <span className="mt-1 block text-xs text-[var(--dim)]">
                  {s.participants.length ? s.participants.map((pt) => `${pt.name} (${pt.role})`).join(", ") : "No participants yet — share the code."}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No sessions yet">Open the first session above and share its code.</Empty>
        )}
        <div className="mt-3 border-t border-[var(--border)] pt-3">
          <p className="text-sm font-bold">Comment on a walkthrough viewpoint</p>
          <p className="text-xs leading-relaxed text-[var(--dim)]">Save a viewpoint in the 3D view first (Walkthrough → Save viewpoint), then pin a comment to it here. The comment carries the exact camera and light, so the team opens the same view.</p>
          <form className="mt-2 grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); addVpComment.mutate(); }}>
            <Field label="Viewpoint">
              <select value={vpComment.viewpointId} onChange={(e) => setVpComment({ ...vpComment, viewpointId: e.target.value })} className={inputCls}>
                <option value="">Choose a saved viewpoint…</option>
                {(w?.viewpoints ?? []).map((v) => <option key={v.id} value={v.id}>{v.name}{v.light ? ` — ${v.light}` : ""}</option>)}
              </select>
            </Field>
            <Field label="Room (optional)"><input value={vpComment.room} onChange={(e) => setVpComment({ ...vpComment, room: e.target.value })} className={inputCls} {...FIELDS.addReviewComment.roomName} placeholder="Living room" /></Field>
            <Field label="Your name"><input value={vpComment.author} onChange={(e) => setVpComment({ ...vpComment, author: e.target.value })} className={inputCls} {...FIELDS.addReviewComment.authorName} placeholder="Adaeze" /></Field>
            <Field label="Comment"><input value={vpComment.body} onChange={(e) => setVpComment({ ...vpComment, body: e.target.value })} className={inputCls} {...FIELDS.addReviewComment.body} placeholder="The kitchen feels dark from here" /></Field>
            <div className="sm:col-span-2"><button type="submit" disabled={!vpComment.viewpointId || !vpComment.author.trim() || !vpComment.body.trim() || addVpComment.isPending} className={primaryBtn}>Save viewpoint comment</button></div>
          </form>
        </div>
      </Panel>

      <Panel id="workflow-render" title="ARCHSPHERE Render — picture queue"
        sub="Queue exterior, interior and exploded scenes by light scenario (day, dusk, night) and quality. Jobs advance in steps and never freeze the app — keep working while they run. The picture itself is drawn by the browser WebGL renderer from the real model; true path-traced output still comes from the OBJ export into Blender Cycles, labelled as such. No Unreal Engine or Chaos Corona integration exists, and none is claimed. High and Ultra are heavy and best on desktop or laptop; on a phone you can queue, review and approve, and the picture is made in the 3D view.">
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); startJob.mutate({}); }}>
          <Field label="Scene">
            <select value={jobScene} onChange={(e) => setJobScene(e.target.value)} className={inputCls} aria-label="Render scene">
              {["Exterior", "Interior · Living room", "Interior · Kitchen", "Exploded model", "Presentation board"].map((sc) => <option key={sc} value={sc}>{sc}</option>)}
            </select>
          </Field>
          <Field label="Render name"><input value={jobName} onChange={(e) => setJobName(e.target.value)} className={inputCls} {...FIELDS.startRenderJob.name} placeholder="Front elevation — golden hour" /></Field>
          <Field label="Light scenario">
            <select value={jobLight} onChange={(e) => setJobLight(e.target.value)} className={inputCls}>
              {["morning", "midday", "afternoon", "sunset", "golden hour", "dusk", "night"].map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </Field>
          <Field label="Quality">
            <select value={jobQuality} onChange={(e) => setJobQuality(e.target.value as "Draft" | "Standard" | "High" | "Ultra")} className={inputCls}>
              <option>Draft</option><option>Standard</option><option>High</option><option>Ultra</option>
            </select>
          </Field>
          <button type="submit" disabled={startJob.isPending} className={primaryBtn}>Queue render</button>
        </form>
        <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">Quality sets the picture size: Draft 1024 px, Standard 2048 px, High 3072 px, Ultra 4096 px wide. Make the picture in the 3D view above at the same scene, light and quality when the job says ready — the presentation scenes there frame exterior, interior and exploded views in one tap.</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" className={ghostBtn} disabled={startJob.isPending}
            onClick={() => startJob.mutate({ scene: "Exterior", light: "dusk", name: "" })}>
            Queue exterior at dusk too
          </button>
          <button type="button" className={ghostBtn}
            onClick={() => document.getElementById("studio-render")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            Open presentation scenes ↑
          </button>
        </div>
        {(w?.jobs.length ?? 0) > 0 ? (
          <ul className="mt-3 space-y-2">
            {w!.jobs.map((j) => (
              <li key={j.id} className="rounded-md border border-[var(--border)] px-3 py-2">
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-bold">{j.name}</span>
                  <span className="text-[var(--dim)]">{j.light} · {j.quality}</span>
                  <span className="font-bold">{j.status.toUpperCase()} · {j.progress}%</span>
                  {j.status !== "done" && j.status !== "cancelled" && (
                    <span className="flex gap-1.5">
                      <button type="button" onClick={() => advanceJob.mutate(j.id)} className={ghostBtn}>Advance a step</button>
                      <button type="button" onClick={() => cancelJob.mutate(j.id)} className={ghostBtn}>Cancel</button>
                    </span>
                  )}
                </span>
                <span className="mt-2 block"><ProgressBar pct={j.progress} label={`${j.progress}%`} /></span>
                {j.resultNote && <span className="mt-1 block text-xs leading-relaxed text-[var(--dim)]">{j.resultNote}</span>}
                <span className="mt-1 block text-xs text-[var(--dim)]">{fmtWhen(j.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No renders queued yet">Queue the first picture above.</Empty>
        )}
      </Panel>

      <Panel id="workflow-ecosystem" title="Ecosystem sync — one change, every consequence"
        sub="The Building Intelligence Graph: a model change already updates areas, quantities and coordination flags live, and flags priced BOQ lines, the programme, procurement and issued drawings for named review — a professional must decide, nothing is silently rewritten. Cost below is a working estimate from recorded BOQ rates, never a verified quotation.">
        <div className="mt-3">
          <p className="text-sm">
            <span className="font-bold">BOQ total on record: {money(p.currency, boqTotal)}.</span>{" "}
            {(savedReq?.budget ?? p.budget) ? <>Client budget: {money(p.currency, (savedReq?.budget ?? p.budget)!)} — {boqTotal <= (savedReq?.budget ?? p.budget)! ? "inside the stated budget on recorded rates." : "above the stated budget on recorded rates — review scope or rates with the quantity surveyor."}</> : "No client budget recorded yet — save one in Requirements to compare."}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
            Engineering coordination: run the clash and structural checks in Engineering after any model change — they recompute against the new geometry. Drawings: a model change flags live revisions for the architect to re-issue; the revision number traces to the model version it was drawn from. Twin: handover registers as-built elements and spaces as assets with maintenance — see Twin.
          </p>
        </div>
        {(w?.impact.length ?? 0) > 0 ? (
          <ul className="mt-3 space-y-1.5">
            {w!.impact.map((e) => (
              <li key={e.id} className="rounded-md border border-[var(--border)] px-3 py-2 text-sm">
                <span className="font-bold">{e.title}</span>
                <span className="block text-xs text-[var(--dim)]">{e.detail}</span>
                <span className="block text-xs text-[var(--dim)]">{e.actor ? `by ${e.actor} · ` : ""}{fmtWhen(e.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No model changes on the trail yet">Change an element, a wall or a room and the trail appears here — what changed, who did it, and what still needs a named review.</Empty>
        )}
        <button type="button" onClick={() => goTab("engineering")} className={`${ghostBtn} mt-3`}>Open Engineering checks</button>
        {" "}
        <button type="button" onClick={() => goTab("build")} className={ghostBtn}>Open BOQ &amp; cost</button>
      </Panel>
    </div>
  );
}
