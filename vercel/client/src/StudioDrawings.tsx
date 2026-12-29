import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { floorName, placeLabel, roomColor } from "./data";
import { gfaOf, takeoff, type Detail, type Room } from "./analysis";
import { Empty, ErrorLine, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn, FIELDS } from "./ui";
import { OpsHeading, selectCls, useOpsInvalidate } from "./ops";
import { downloadFile, slugName, toCsv, useTools, type Element } from "./tools";
import { PdfBuilder } from "./pdf";
import { dxfOf } from "./StudioExtras";

/**
 * Documentation and visualisation straight from the Studio model
 * (Master Directive Phase 3): floor plans with furniture symbols and
 * recorded openings, a roof plan, elevations drawing every recorded
 * window/door on its own face with dimension strings, a section with
 * ceiling heights, furniture silhouettes and a person for scale, site
 * plan, schedules, and title blocks issuable into the revision
 * register. Everything drawn here is geometry the model actually
 * holds — an opening appears only where a window/door element is
 * recorded, furniture only where placed; anything unplaced is flagged
 * in the coordination check, never invented. This reconciles the
 * standalone audit drawings (audits/2026-12-28-stylarc-house/*.svg)
 * into the live sheets: same seed data, now generated from the model.
 * Front (street) face is the y-max wall, rear (garden) y-min — the
 * same convention the 3D renderer uses.
 */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function StudioDrawings({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const refresh = useOpsInvalidate(p.id, invalidate);
  const tools = useTools(p.id);
  const elements = tools.data?.elements ?? [];
  const record = useQuery({
    queryKey: ["project-record", p.id],
    queryFn: () => api.getProjectRecord({ projectId: p.id }),
  });
  const floors = [...new Set(data.rooms.map((r) => r.floor))].sort((a, b) => a - b);
  const [sheet, setSheet] = useState("plan-0");
  const [floorHeight, setFloorHeight] = useState("3.2");
  const [roof, setRoof] = useState<"pitched" | "flat" | "mono">("pitched");
  const [roofTouched, setRoofTouched] = useState(false);
  const [roofRise, setRoofRise] = useState("1.8");
  const [riseTouched, setRiseTouched] = useState(false);
  const [cut, setCut] = useState("");
  const [revision, setRevision] = useState("P01");
  const [status, setStatus] = useState<"draft" | "for_review" | "issued">("for_review");
  const [checkedBy, setCheckedBy] = useState("");
  const [palette, setPalette] = useState(0);
  const [angle, setAngle] = useState(35);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  /* On a phone the sheet starts in Readable mode, so room labels and
     dimensions are legible at once — "Fit screen" shrinks them too small. */
  const [sheetView, setSheetView] = useState<"fit" | "readable">(() =>
    typeof window !== "undefined" && window.innerWidth < 640 ? "readable" : "fit");

  const sheets = [
    ...floors.map((f) => ({ id: `plan-${f}`, no: `A-10${f + 1}`, title: `${floorName(f)} floor plan` })),
    { id: "roof", no: "A-110", title: "Roof plan" },
    { id: "elev-front", no: "A-201", title: "Front elevation" },
    { id: "elev-side", no: "A-202", title: "Side elevation" },
    { id: "elev-rear", no: "A-203", title: "Rear elevation" },
    { id: "section", no: "A-301", title: "Section A–A" },
    { id: "site", no: "A-001", title: "Site plan" },
  ];
  const current = sheets.find((s) => s.id === sheet) ?? sheets[0];
  const fh = Number(floorHeight) || 3.2;
  // The recorded roof element decides the form/rise until the user
  // overrides it here — sheets stay coordinated with the model.
  const roofElement = elements.find((e) => e.elementType === "Roof");
  const recordedRoofForm = (/roof form:\s*(flat|mono|pitched)/i.exec(roofElement?.spec ?? "")?.[1]?.toLowerCase()
    ?? (/flat/i.test(roofElement?.name ?? "") ? "flat" : /mono/i.test(roofElement?.name ?? "") ? "mono" : null)) as
    "pitched" | "flat" | "mono" | null;
  const effectiveRoof = roofTouched ? roof : (recordedRoofForm ?? roof);
  const recordedRise = roofElement?.heightM && roofElement.heightM > 0 ? roofElement.heightM : null;
  const rise = effectiveRoof === "flat" ? 0.45
    : riseTouched ? (Number(roofRise) || 1.8) : (recordedRise ?? (Number(roofRise) || 1.8));
  const bounds = useMemo(() => {
    if (!data.rooms.length) return { x0: 0, y0: 0, x1: 10, y1: 10 };
    return {
      x0: Math.min(...data.rooms.map((r) => r.x)), y0: Math.min(...data.rooms.map((r) => r.y)),
      x1: Math.max(...data.rooms.map((r) => r.x + r.width)), y1: Math.max(...data.rooms.map((r) => r.y + r.length)),
    };
  }, [data.rooms]);
  // Section A–A cuts front-to-back (profile along the depth, as the
  // audit section did). Default cut passes through the widest recorded
  // ground-floor window so its opening is cut and labelled; the user
  // can move it. Nothing is drawn at a cut the model doesn't support.
  const widestWindow = elements
    .filter((e) => e.elementType === "Window" && e.level === Math.min(...floors, 0) && e.xM != null && e.widthM)
    .sort((a, b) => (b.widthM ?? 0) - (a.widthM ?? 0))[0];
  const defaultCutX = widestWindow?.xM != null && widestWindow.widthM
    ? widestWindow.xM + widestWindow.widthM / 2
    : (bounds.x0 + bounds.x1) / 2;
  const cutX = cut === "" ? defaultCutX : Math.min(bounds.x1, Math.max(bounds.x0, Number(cut) || defaultCutX));
  const coordination = coordinationCheck(elements, bounds);
  // Export authority is derived from the revision register, never from
  // the selector alone: typing a revision or choosing "Issued" cannot
  // turn a conceptual pack into an issued/approved document. Only a
  // matching recorded revision (same revision label, Studio drawing)
  // carries its status, checker and approver into the export.
  const recordedRevisions = (record.data?.revisions ?? []).filter(
    (r) => r.division === "studio" && r.kind === "drawing"
      && r.revision.trim().toLowerCase() === (revision.trim() || "P01").toLowerCase());
  const statusRank: Record<string, number> = {
    approved: 5, issued: 4, for_review: 3, draft: 2, superseded: 1,
  };
  const recordedRevision = [...recordedRevisions]
    .sort((a, b) => (statusRank[b.status] ?? 0) - (statusRank[a.status] ?? 0))[0];
  const modelChangedSinceRevision = recordedRevision
    ? (record.data?.activity ?? []).some((a) =>
        a.createdAt > recordedRevision.createdAt
        && /studio model|model element|approved change applied|layout|room|space/i.test(`${a.action} ${a.entity}`))
    : false;
  const exportStatusLabel = !recordedRevision
    ? "Preliminary — not recorded"
    : modelChangedSinceRevision
      ? "Preliminary — model changed since recorded revision"
    : recordedRevision.status === "approved"
      ? "Approved by authorised professional"
      : recordedRevision.status === "issued"
        ? "Issued"
        : recordedRevision.status === "for_review"
          ? "Under review"
          : recordedRevision.status === "superseded"
            ? "Superseded — do not use"
            : "Preliminary";
  const exportAuthority = recordedRevision
    ? `${recordedRevision.reference || "Drawing"} rev ${recordedRevision.revision} · ${exportStatusLabel}` +
      `${modelChangedSinceRevision ? " · record a new revision before issuing this model" : ""}` +
      `${recordedRevision.checkedBy ? ` · checked by ${recordedRevision.checkedBy}` : ""}` +
      `${recordedRevision.approvedBy ? ` · approved by ${recordedRevision.approvedBy}` : ""}`
    : `Revision ${revision.trim() || "P01"} is not in the register yet — exports stay Preliminary until it is recorded with its checker/approver.`;

  const svg = current && data.rooms.length
    ? sheetSvg(data, current, { fh, rise, roof: effectiveRoof, cutX, bounds, floors, revision, statusLabel: exportStatusLabel, elements })
    : "";
  const viz = data.rooms.length
    ? massingSvg(data, { fh, rise, roof: effectiveRoof, bounds, floors, palette: PALETTES[palette]!, angle, elements })
    : "";

  const issue = useMutation({
    mutationFn: () => api.saveRevision({
      projectId: p.id, division: "studio", kind: "drawing",
      title: current!.title, reference: current!.no, revision: revision.trim() || "P01",
      status, checkedBy: checkedBy.trim(),
      notes: `Generated from the Studio model on ${data.today} — ${data.rooms.length} rooms, ${gfaOf(data.rooms).toFixed(0)} m², floor height ${fh}m, ${effectiveRoof} roof, section cut ${cutX.toFixed(1)} m from the left wall. Openings and furniture drawn are the recorded elements; structure and details come from the architect's CAD/BIM set.`,
    }),
    onSuccess: () => {
      setMessage(`${current!.no} ${revision} recorded in the revision register as ${status.replace("_", " ")}. Issuing a newer revision will supersede this one visibly.`);
      void record.refetch();
    },
    onError: (e) => setError(errMsg(e, "Couldn't record the sheet.")),
    onSettled: refresh,
  });

  if (!data.rooms.length) {
    return (
      <div id="studio-sheets" className="scroll-mt-3">
        <OpsHeading code="03 STUDIO · DESIGN & DOCUMENTATION"
          title="Sheets and massing, from the same model"
          sub="Draw the plan above and this workspace generates the drawing set and the shaded massing view from it — no redrawing, no second copy to keep in sync." />
        <section className="app-panel mt-5" aria-label="Design and documentation">
          <div className="app-panel-head px-4 py-4 sm:px-5">
            <p className="text-xs font-bold text-[var(--accent-soft)]">Building description</p>
            <h3 className="section-title mt-1">{p.name}</h3>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
              {p.description || `${p.type}${placeLabel(p.location, p.country) ? ` in ${placeLabel(p.location, p.country)}` : ""}. No description recorded yet — add one in the project details and it appears here.`}
            </p>
          </div>
          <div className="px-4 py-4 sm:px-5">
            <Empty title="No model to document yet">
              Add rooms or apply a concept layout, then come back. Conceptual floor plans with
              room labels and dimensions, elevations, sections, the site layout, basic 3D,
              material suggestions, printable sheets, PDF exports and revision management
              all appear here, derived from that model.
            </Empty>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div id="studio-sheets" className="scroll-mt-3">
      <OpsHeading code="03 STUDIO · DESIGN & DOCUMENTATION"
        title="Sheets and massing, from the same model"
        sub="Floor plans with furniture symbols, a roof plan, front/side/rear elevations drawing every recorded window and door on its own face, a section with ceiling heights and a person for scale, and a site plan — each with dimensions, a title block, drawing number and revision, each issuable into the revision register. Schedules below come from the elements placed on the plan; anything not modelled is flagged, never invented, and no sheet here is construction-approved or professionally certified." />

      {modelChangedSinceRevision && (
        <p className="mt-4 rounded-md border border-[color-mix(in_srgb,var(--amber)_55%,transparent)] bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] px-4 py-3 text-sm leading-relaxed" role="alert">
          <span className="font-bold">Documentation flagged for review.</span> The model changed
          after revision {revision.trim() || "P01"} was recorded, so every sheet in this set
          ({sheets.map((s) => s.no).join(", ")}) is affected and exports stay Preliminary.
          Issued or approved sheets in the register are <span className="font-semibold">not</span> altered —
          check the regenerated sheets and record a new revision when they are right.
        </p>
      )}

      <DocumentationCentre data={data} sheets={sheets} currentSheet={sheet}
        onSheet={(id) => { setSheet(id); setMessage(""); }}
        revision={revision} exportStatusLabel={exportStatusLabel}
        exportAuthority={exportAuthority}
        recordedRevisions={(record.data?.revisions ?? []).filter((r) => r.division === "studio")}
        elements={elements} floors={floors} bounds={bounds} fh={fh} rise={rise} roof={effectiveRoof}
        coordination={coordination} modelChanged={modelChangedSinceRevision} />

      <div className="mt-5 grid gap-3 sm:grid-cols-4">
        <Field label="Floor to floor (m)"><input type="number" step="0.1" value={floorHeight} onChange={(e) => setFloorHeight(e.target.value)} className={inputCls} /></Field>
        <Field label="Roof">
          <select value={effectiveRoof} onChange={(e) => { setRoof(e.target.value as typeof roof); setRoofTouched(true); }} className={selectCls} aria-label="Roof form for the sheets">
            <option value="pitched">Pitched</option><option value="mono">Mono-pitch</option><option value="flat">Flat with parapet</option>
          </select>
        </Field>
        <Field label={`Roof rise (m)${recordedRise && !riseTouched ? " — from roof element" : ""}`}><input type="number" step="0.1" value={riseTouched ? roofRise : String(rise)} onChange={(e) => { setRoofRise(e.target.value); setRiseTouched(true); }} className={inputCls} disabled={effectiveRoof === "flat"} /></Field>
        <Field label={`Section A–A cut (m from left wall, ${bounds.x0.toFixed(1)}–${bounds.x1.toFixed(1)})`}>
          <input type="number" step="0.5" value={cut} placeholder={cutX.toFixed(1)} onChange={(e) => setCut(e.target.value)} className={inputCls} />
        </Field>
      </div>

      <nav className="mt-5 flex flex-wrap gap-1.5" aria-label="Drawing sheets">
        {sheets.map((s) => (
          <button key={s.id} type="button" aria-pressed={sheet === s.id} onClick={() => { setSheet(s.id); setMessage(""); }}
            className={`min-h-10 rounded-full px-4 text-sm font-semibold ${
              sheet === s.id ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)] bg-[var(--surface)]"
            }`}>
            <span className="font-mono text-[11px] opacity-70">{s.no}</span> {s.title}
          </button>
        ))}
      </nav>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-bold">Sheet view</span>
        {([["fit", "Fit screen"], ["readable", "Readable — scroll the sheet"]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={sheetView === id} onClick={() => setSheetView(id)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${sheetView === id
              ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--text)]"
              : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"}`}>
            {label}
          </button>
        ))}
        <span className="text-[13px] text-[var(--dim)]">
          On a phone, Readable keeps room labels and dimensions legible — swipe sideways across the sheet.
        </span>
      </div>
      <div className={`mt-3 rounded-xl border border-[var(--border)] bg-white ${sheetView === "readable" ? "overflow-x-auto overscroll-x-contain" : "overflow-hidden"}`}>
        <div className={sheetView === "readable" ? "min-w-[720px]" : ""}
          role="img" aria-label={`${current?.title} generated from the Studio model, revision ${revision}, ${exportStatusLabel}`}
          dangerouslySetInnerHTML={{ __html: svg }} />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-5">
        <Field label="Revision"><input value={revision} {...FIELDS.saveRevision.revision} onChange={(e) => setRevision(e.target.value)} className={inputCls} /></Field>
        <Field label={status === "issued" ? "Checked by (required to issue)" : "Checked by"}>
          <input value={checkedBy} {...FIELDS.saveRevision.checkedBy} onChange={(e) => setCheckedBy(e.target.value)}
            placeholder="Named checker" className={inputCls} />
        </Field>
        <Field label="Record as">
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectCls}>
            <option value="draft">Draft</option><option value="for_review">For review</option><option value="issued">Issued</option>
          </select>
        </Field>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-3">
          <button type="button" disabled={issue.isPending} onClick={() => {
            if (status === "issued" && !checkedBy.trim()) {
              setError("Issuing needs a named checker. Who checked this sheet?"); return;
            }
            setError(""); issue.mutate();
          }} className={primaryBtn}>
            Record {current?.no} in the register
          </button>
          <button type="button" className={ghostBtn}
            onClick={() => downloadFile(`${slugName(p.name)}-${current!.no}-${slugName(current!.title)}-${revision}.svg`, svg, "image/svg+xml")}>
            Download SVG sheet
          </button>
          <button type="button" className={ghostBtn} onClick={() => downloadPdfPack(data, sheets, revision, exportStatusLabel, exportAuthority, fh, rise, elements, effectiveRoof, cutX)}>
            Download PDF drawing pack
          </button>
          <button type="button" className={ghostBtn} onClick={() => {
            for (const s of sheets)
              downloadFile(`${slugName(p.name)}-${s.no}-${slugName(s.title)}.svg`,
                sheetSvg(data, s, { fh, rise, roof: effectiveRoof, cutX, bounds, floors, revision, statusLabel: exportStatusLabel, elements }), "image/svg+xml");
          }}>
            Download the whole set ({sheets.length})
          </button>
          <button type="button" className={ghostBtn}
            onClick={() => downloadFile(`${slugName(p.name)}-plans-${revision || "P01"}.dxf`,
              dxfOf(p.name, data.rooms, elements), "application/dxf")}>
            Download DXF plans (CAD handoff)
          </button>
          <button type="button" className={ghostBtn}
            onClick={() => downloadFile(`${slugName(p.name)}-schedules-${revision || "P01"}.csv`,
              schedulesCsv(data, elements, bounds), "text/csv")}>
            Download schedules CSV
          </button>
        </div>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]" role="status">
        Export status: <span className="font-semibold text-[var(--text)]">{exportStatusLabel}</span>. {exportAuthority}
        {" "}Conceptual sheets remain not for construction unless the register records approval by a named authorised professional.
      </p>
      <ErrorLine error={error} />
      {message && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{message}</p>}

      <SchedulesPanel data={data} elements={elements} revision={revision} bounds={bounds} fh={fh} />

      <Panel id="studio-massing" className="mt-8 scroll-mt-3" title="Shaded massing & material direction"
        sub="The model's real volumes in a material palette, turned to the view you want. It's massing for decisions and client conversations — photoreal rendering stays an integration with Chaos or Twinmotion on the roadmap, not a filter pretending to be one.">
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {PALETTES.map((pal, i) => (
            <button key={pal.name} type="button" aria-pressed={palette === i} onClick={() => setPalette(i)}
              className={`flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ${
                palette === i ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)] bg-[var(--surface)]"
              }`}>
              <span className="flex overflow-hidden rounded-full" aria-hidden>
                {[pal.wall, pal.roof, pal.accent].map((c) => <span key={c} className="h-4 w-4" style={{ background: c }} />)}
              </span>
              {pal.name}
            </button>
          ))}
        </div>
        <div className="mt-4 overflow-hidden rounded-xl" role="img"
          aria-label={`Shaded massing of ${p.name} in the ${PALETTES[palette]!.name} palette`}
          dangerouslySetInnerHTML={{ __html: viz }} />
        <div className="mt-4 flex flex-wrap items-end gap-4">
          <label className="min-w-[220px] flex-1">
            <span className="block text-[13px] font-semibold text-[var(--dim)]">Turn the building — {angle}°</span>
            <input type="range" min="10" max="80" value={angle} onChange={(e) => setAngle(Number(e.target.value))}
              className="mt-2 w-full accent-[var(--accent)]" aria-label="View angle" />
          </label>
          <button type="button" className={ghostBtn}
            onClick={() => downloadFile(`${slugName(p.name)}-massing-${slugName(PALETTES[palette]!.name)}.svg`, viz, "image/svg+xml")}>
            Download this view
          </button>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          <span className="font-semibold text-[var(--text)]">{PALETTES[palette]!.name}.</span> {PALETTES[palette]!.note}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
          {([
            ["Footprint", `${(bounds.x1 - bounds.x0).toFixed(1)} × ${(bounds.y1 - bounds.y0).toFixed(1)} m`],
            ["Height to ridge", `${(floors.length * fh + rise).toFixed(1)} m`],
            ["Gross floor area", `${gfaOf(data.rooms).toFixed(0)} m²`],
            ["Volume", `${Math.round(gfaOf(data.rooms) * fh).toLocaleString()} m³`],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="bg-[var(--surface)] px-4 py-3">
              <dt className="text-xs font-semibold text-[var(--dim)]">{k}</dt>
              <dd className="mt-0.5 font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  );
}

/* ---------------- Section 14: design & documentation centre ----------------
 * Building description, sheet index, authority ladder, revision register
 * and material suggestions — every line derived from the actual Studio
 * model, the recorded site and the revision register at this revision.
 * Conceptual work is never dressed as authorised construction documents:
 * the ladder shows exactly where this pack stands, and only a recorded
 * approval by a named authorised professional moves it. */

type RecordedRevision = {
  id: number; reference: string; title: string; revision: string;
  status: string; kind: string; checkedBy: string; approvedBy: string;
  notes: string; createdAt: string;
};

function DocumentationCentre({ data, sheets, currentSheet, onSheet, revision,
  exportStatusLabel, exportAuthority, recordedRevisions, elements, floors, bounds, fh, rise, roof,
  coordination, modelChanged }: {
  data: Detail;
  sheets: { id: string; no: string; title: string }[];
  currentSheet: string; onSheet: (id: string) => void;
  revision: string; exportStatusLabel: string; exportAuthority: string;
  recordedRevisions: RecordedRevision[];
  elements: Element[]; floors: number[];
  bounds: { x0: number; y0: number; x1: number; y1: number };
  fh: number; rise: number; roof: string;
  coordination: Coordination; modelChanged: boolean;
}) {
  const p = data.project!;
  const site = data.site;
  const gfa = gfaOf(data.rooms);
  const widthM = bounds.x1 - bounds.x0, depthM = bounds.y1 - bounds.y0;
  const finishes = [...new Set(data.rooms.map((r) => r.finish).filter(Boolean))];
  const elementMaterials = [...new Set(elements.map((e) => e.material).filter(Boolean))];
  const approved = exportStatusLabel.startsWith("Approved");
  const ladder: { label: string; detail: string; current: boolean }[] = [
    { label: "Conceptual", detail: "Generated from the Studio model for design decisions. Not for construction.",
      current: exportStatusLabel.startsWith("Preliminary") },
    { label: "Under review", detail: "Recorded in the register and with a named checker.",
      current: exportStatusLabel === "Under review" },
    { label: "Issued", detail: "Recorded as issued, checked by a named person. Still not an approval.",
      current: exportStatusLabel === "Issued" },
    { label: "Approved construction document", detail: "Only when the register records approval by a named authorised professional.",
      current: approved },
  ];
  const roomsByFloor = floors.map((f) => ({
    floor: f,
    rooms: data.rooms.filter((r) => r.floor === f),
  }));

  return (
    <section className="app-panel mt-5" aria-label="Design and documentation centre">
      <div className="app-panel-head px-4 py-4 sm:px-5">
        <p className="text-xs font-bold text-[var(--accent-soft)]">
          Design &amp; documentation · revision {revision.trim() || "P01"} · {exportStatusLabel}
        </p>
        <h3 className="section-title mt-1">Building description, sheet index and authority</h3>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          Everything below is read from the model you have actually drawn, the site you have
          recorded and the revision register — change the model and this description, the
          sheets and the PDF pack change with it.
        </p>
      </div>

      <div className="grid items-start gap-5 px-4 py-4 sm:px-5 lg:grid-cols-2">
        <div>
          <h4 className="text-sm font-bold">Building description</h4>
          <p className="mt-1.5 text-sm leading-relaxed">
            {p.description
              ? p.description
              : `${p.name} is a ${p.type.toLowerCase()}${placeLabel(p.location, p.country) ? ` in ${placeLabel(p.location, p.country)}` : ""}, modelled over ${floors.length} floor${floors.length === 1 ? "" : "s"} with ${data.rooms.length} labelled spaces and ${gfa.toFixed(0)} m² of modelled floor area.`}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--border)]">
            {([
              ["Footprint", `${widthM.toFixed(1)} × ${depthM.toFixed(1)} m`],
              ["Height to ridge", `${(floors.length * fh + rise).toFixed(1)} m · ${roof} roof`],
              ["Floor to floor", `${fh.toFixed(1)} m`],
              ["Gross floor area", `${gfa.toFixed(0)} m²`],
              ["Plot", site?.plotWidth && site?.plotLength
                ? `${site.plotWidth} × ${site.plotLength} m${site.orientation ? ` · frontage ${site.orientation}` : ""}`
                : "Not recorded in Site yet"],
              ["Setbacks", site && (site.setbackFront || site.setbackSide || site.setbackRear)
                ? `Front ${site.setbackFront ?? 0} · side ${site.setbackSide ?? 0} · rear ${site.setbackRear ?? 0} m`
                : "Not recorded"],
            ] as [string, string][]).map(([k, v]) => (
              <div key={k} className="bg-[var(--surface)] px-3 py-2.5">
                <dt className="text-[11px] font-semibold text-[var(--dim)]">{k}</dt>
                <dd className="mt-0.5 break-words text-sm font-bold">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 space-y-2">
            {roomsByFloor.map(({ floor, rooms }) => (
              <p key={floor} className="text-sm leading-relaxed text-[var(--dim)]">
                <span className="font-bold text-[var(--text)]">{floorName(floor)} floor — </span>
                {rooms.map((r) => `${r.name} ${r.width.toFixed(1)} × ${r.length.toFixed(1)} m`).join(" · ")}
                {` (${rooms.reduce((s, r) => s + r.width * r.length, 0).toFixed(1)} m²)`}
              </p>
            ))}
          </div>

          <h4 className="mt-5 text-sm font-bold">Material suggestions</h4>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            {finishes.length || elementMaterials.length
              ? <>Recorded on the model: {[...finishes, ...elementMaterials].join(" · ")}. </>
              : "No finishes or element materials recorded yet — set them on rooms and elements and they are scheduled below. "}
            Direction palettes to try on the massing view: {PALETTES.map((pal) => pal.name).join(" · ")}.
            Suggestions only — specifications, prices and availability come from sourced
            supplier records, never from this panel.
          </p>
          <button type="button"
            onClick={() => document.getElementById("studio-massing")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="mt-2 min-h-11 rounded-md border border-[var(--border)] px-4 text-sm font-bold text-[var(--accent-soft)] hover:border-[var(--accent)]">
            Try palettes on the 3D massing ↓
          </button>
        </div>

        <div>
          <h4 className="text-sm font-bold">Conceptual or authorised? Where this pack stands</h4>
          <ol className="mt-2 space-y-1.5">
            {ladder.map((step) => (
              <li key={step.label}
                className={`rounded-md border px-3.5 py-2.5 ${step.current
                  ? approved
                    ? "border-[color-mix(in_srgb,var(--success)_55%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)]"
                    : "border-[color-mix(in_srgb,var(--amber)_55%,transparent)] bg-[color-mix(in_srgb,var(--amber)_8%,transparent)]"
                  : "border-[var(--border)]"}`}
                aria-current={step.current ? "step" : undefined}>
                <p className="text-sm font-bold">
                  {step.label}{step.current ? " — this pack, now" : ""}
                </p>
                <p className="text-[13px] leading-snug text-[var(--dim)]">{step.detail}</p>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]" role="status">
            {exportAuthority}
          </p>

          <h4 className="mt-5 text-sm font-bold">Sheet index — printable set at revision {revision.trim() || "P01"}</h4>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {sheets.map((s) => {
              const rec = recordedRevisions.find((r) =>
                r.reference === s.no
                && r.revision.trim().toLowerCase() === (revision.trim() || "P01").toLowerCase());
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => onSheet(s.id)} aria-pressed={currentSheet === s.id}
                    aria-label={`Show sheet ${s.no}, ${s.title}`}
                    className="flex min-h-11 w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-left hover:bg-[var(--surface-2)]">
                    <span className="w-16 shrink-0 font-mono text-xs font-bold text-[var(--accent-soft)]">{s.no}</span>
                    <span className={`min-w-0 grow basis-full font-semibold leading-snug sm:basis-40 ${currentSheet === s.id ? "text-[var(--accent-soft)]" : ""}`}>
                      {s.title}
                    </span>
                    <span className="text-[12.5px] text-[var(--dim)]">
                      {modelChanged && rec ? "⚠ flagged for review — model changed since this revision · " : ""}
                      {rec
                        ? `${rec.status.replace("_", " ")}${rec.checkedBy ? ` · checked by ${rec.checkedBy}` : ""}${rec.approvedBy ? ` · approved by ${rec.approvedBy}` : ""}`
                        : "from the model · not recorded yet"}
                    </span>
                  </button>
                </li>
              );
            })}
            <li className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
              <span className="w-16 shrink-0 font-mono text-xs font-bold text-[var(--accent-soft)]">A-401</span>
              <span className="min-w-0 grow basis-full font-semibold leading-snug sm:basis-40">Room, door, window &amp; material schedules</span>
              <span className="text-[12.5px] text-[var(--dim)]">in the PDF pack · schedules below</span>
            </li>
          </ul>

          <h4 className="mt-5 text-sm font-bold">Coordination check — openings &amp; furniture</h4>
          <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
            <li>
              <span className="font-semibold text-[var(--text)]">Front elevation (A-201):</span>{" "}
              {coordination.front.length
                ? `${coordination.front.map((e) => e.reference || e.name).join(", ")} drawn from the recorded elements.`
                : "no openings recorded on the front face — the elevation is honestly blank there."}
            </li>
            <li>
              <span className="font-semibold text-[var(--text)]">Rear elevation (A-203):</span>{" "}
              {coordination.rear.length
                ? `${coordination.rear.map((e) => e.reference || e.name).join(", ")} drawn from the recorded elements.`
                : "no openings recorded on the rear face."}
            </li>
            <li>
              <span className="font-semibold text-[var(--text)]">Side elevation (A-202):</span>{" "}
              {coordination.side.length
                ? `${coordination.side.map((e) => e.reference || e.name).join(", ")} drawn from the recorded elements.`
                : "no openings recorded on the side face — none are invented to fill it."}
            </li>
            <li>
              <span className="font-semibold text-[var(--text)]">Furniture:</span>{" "}
              {coordination.furniture} placed piece{coordination.furniture === 1 ? "" : "s"} drawn as
              symbols on the floor plans and silhouettes in the section where the cut passes through them.
            </li>
            {coordination.unplaced.length > 0 && (
              <li className="text-[var(--warning-text)]">
                <span className="font-semibold">Flagged:</span>{" "}
                {coordination.unplaced.map((e) => e.reference || e.name).join(", ")} recorded without a
                plan position or size, so they cannot be drawn on any sheet yet — place them on the
                Studio plan and they appear here automatically.
              </li>
            )}
            {coordination.internal.length > 0 && (
              <li>
                Internal doors ({coordination.internal.map((e) => e.reference || e.name).join(", ")})
                are drawn on the floor plans, not the elevations.
              </li>
            )}
          </ul>

          <h4 className="mt-5 text-sm font-bold">Revision management</h4>
          {recordedRevisions.length === 0 ? (
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              No Studio revision recorded yet. Record the sheet below with its checker and it
              enters the register; issuing a newer revision of the same drawing supersedes the
              old one visibly, and exports carry that status with them.
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-[var(--border)]">
              {recordedRevisions.slice(0, 8).map((r) => (
                <li key={r.id} className="py-2 text-sm">
                  <span className="font-mono text-xs font-bold text-[var(--accent-soft)]">
                    {r.reference || r.kind.toUpperCase()} · rev {r.revision}
                  </span>{" "}
                  <span className={`font-semibold ${r.status === "superseded" ? "text-[var(--dim)] line-through" : ""}`}>{r.title}</span>
                  <span className="block text-[13px] text-[var(--dim)]">
                    {r.status.replace("_", " ")}
                    {r.checkedBy ? ` · checked by ${r.checkedBy}` : ""}
                    {r.approvedBy ? ` · approved by ${r.approvedBy}` : ""}
                    {" · "}{new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function SchedulesPanel({ data, elements, revision, bounds, fh }: {
  data: Detail; elements: Element[]; revision: string;
  bounds: { x0: number; y0: number; x1: number; y1: number }; fh: number;
}) {
  const doors = elements.filter((e) => e.elementType === "Door");
  const windows = elements.filter((e) => e.elementType === "Window");
  const furniture = elements.filter((e) => FURNITURE_TYPES.has(e.elementType));
  const others = elements.filter((e) => e.elementType !== "Door" && e.elementType !== "Window"
    && !FURNITURE_TYPES.has(e.elementType));
  const roomName = (id: number | null) => data.rooms.find((r) => r.id === id)?.name ?? "—";
  const size = (e: Element) => e.widthM
    ? `${Math.round(e.widthM * 1000)} × ${e.heightM ? Math.round(e.heightM * 1000) : "—"} mm`
    : "size not recorded";
  const finishes = new Map<string, number>();
  for (const r of data.rooms) if (r.finish) finishes.set(r.finish, (finishes.get(r.finish) ?? 0) + r.width * r.length);
  const materials = new Map<string, number>();
  for (const e of elements) if (e.material) materials.set(e.material, (materials.get(e.material) ?? 0) + 1);

  const table = (title: string, list: Element[], empty: string) => (
    <div>
      <p className="text-xs font-semibold text-[var(--dim)]">{title} · {list.length}</p>
      {list.length === 0 ? <p className="mt-1.5 text-sm text-[var(--dim)]">{empty}</p> : (
        <ul className="mt-1.5 divide-y divide-[var(--border)] text-sm">
          {list.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline gap-x-2 py-1.5">
              <span className="min-w-0 grow basis-full break-words font-medium sm:basis-0">
                {e.reference ? <span className="font-mono text-xs font-bold text-[var(--accent-soft)]">{e.reference} </span> : null}{e.name}
              </span>
              <span className="shrink-0 whitespace-nowrap font-mono text-xs text-[var(--dim)]">{size(e)}</span>
              <span className="text-xs text-[var(--dim)]">{floorName(e.level)} · {roomName(e.roomId)}
                {(e.elementType === "Door" || e.elementType === "Window")
                  ? ` · ${faceLabel(openingFace(e, bounds))} · sill +${sillOf(e, fh).toFixed(2)} / head +${(sillOf(e, fh) + (e.heightM ?? 0)).toFixed(2)}`
                  : ""}</span>
              {e.material && <span className="text-xs">{e.material}</span>}
              {e.spec && <span className="w-full text-xs text-[var(--dim)]">{e.spec}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <Panel id="studio-schedules" className="mt-8" title={`Schedules — revision ${revision || "P01"}`}
      sub="Room, door, window, furniture, fixture and material schedules measured from the modelled spaces, placed elements and room finishes — window/door rows carry the face they are drawn on and their sill/head levels. Place or edit elements on the plan above and these follow immediately.">
      <div className="mt-4">
        <p className="text-xs font-semibold text-[var(--dim)]">
          ROOM SCHEDULE · {data.rooms.length} SPACES · {gfaOf(data.rooms).toFixed(1)} m² MODELLED
        </p>
        <ul className="mt-1.5 divide-y divide-[var(--border)] text-sm">
          {[...data.rooms].sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name)).map((r) => (
            <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5">
              <span className="min-w-0 grow basis-full break-words font-semibold sm:basis-40">{r.name}</span>
              <span className="text-xs text-[var(--dim)]">{floorName(r.floor)} floor · {r.kind}</span>
              <span className="font-mono text-xs">{r.width.toFixed(1)} × {r.length.toFixed(1)} m · {(r.width * r.length).toFixed(1)} m²</span>
              <span className="text-xs text-[var(--dim)]">
                {r.wallThicknessMm} mm walls{r.finish ? ` · ${r.finish}` : " · finish not recorded"}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        {table("DOOR SCHEDULE", doors, "No doors placed yet — add them from the palette on the plan.")}
        {table("WINDOW SCHEDULE", windows, "No windows placed yet — add them from the palette on the plan.")}
        {table("FURNITURE SCHEDULE", furniture, "No furniture placed yet — place beds, sofas, tables and wardrobes on the plan and they are drawn and scheduled here.")}
        {table("FIXTURES, STAIRS & EQUIPMENT", others, "No fixtures or equipment elements yet.")}
        <div>
          <p className="text-xs font-semibold text-[var(--dim)]">Material / finish schedule</p>
          {finishes.size === 0 && materials.size === 0 ? (
            <p className="mt-1.5 text-sm text-[var(--dim)]">No finishes or element materials recorded yet.</p>
          ) : (
            <ul className="mt-1.5 divide-y divide-[var(--border)] text-sm">
              {[...finishes.entries()].map(([finish, area]) => (
                <li key={finish} className="flex justify-between gap-2 py-1.5">
                  <span>{finish} (floor)</span><span className="font-mono text-xs">{area.toFixed(1)} m²</span>
                </li>
              ))}
              {[...materials.entries()].map(([material, count]) => (
                <li key={material} className="flex justify-between gap-2 py-1.5">
                  <span>{material}</span><span className="font-mono text-xs">{count} element{count === 1 ? "" : "s"}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs font-semibold text-[var(--dim)]">Walls</p>
          <ul className="mt-1.5 divide-y divide-[var(--border)] text-sm">
            {[...new Set(data.rooms.map((r) => r.wallThicknessMm))].sort((a, b) => a - b).map((mm) => (
              <li key={mm} className="flex justify-between gap-2 py-1.5">
                <span>{mm} mm walls</span>
                <span className="font-mono text-xs">{data.rooms.filter((r) => r.wallThicknessMm === mm).length} spaces</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Panel>
  );
}

const PALETTES = [
  { name: "Architectural white & blue", wall: "#F7FAFF", shade: "#DCE6F2", roof: "#102A56", accent: "#2563EB", ground: "#526985",
    note: "Architectural white walls, deep-blue roof and precision-blue screens — the ARCHSPHERE identity on the building itself. White shows dust and rain streaks, so detail drips and copings properly." },
  { name: "Soft blueprint & glass", wall: "#E8F1FF", shade: "#B9CBE4", roof: "#172B4D", accent: "#2563EB", ground: "#526985",
    note: "Soft blueprint-blue panels with full-height glass. Crisp and photogenic; the glass specification does the real work on heat gain." },
  { name: "White render & steel blue", wall: "#F7FAFF", shade: "#DCE6F2", roof: "#172B4D", accent: "#526985", ground: "#526985",
    note: "White render with steel-blue shading as the one accent. Sits comfortably in a local landscape and hides dust better than plain white." },
  { name: "Deep blue & glass", wall: "#16335F", shade: "#102A56", roof: "#0A1F42", accent: "#8FB6FF", ground: "#526985",
    note: "Commercial and sharp. Dark facades take serious heat gain near the equator, so the glass specification does the real work." },
];


function titleBlock(data: Detail, s: { no: string; title: string }, revision: string, W: number, H: number, scale: string, statusLabel = "Preliminary — not recorded") {
  const p = data.project!;
  const x = W - 330, y = H - 108;
  return `
  <g font-family="Archivo, Arial, sans-serif">
    <rect x="${x}" y="${y}" width="310" height="88" fill="#fff" stroke="#102A56" stroke-width="1.6"/>
    <line x1="${x}" y1="${y + 34}" x2="${x + 310}" y2="${y + 34}" stroke="#102A56"/>
    <line x1="${x + 190}" y1="${y + 34}" x2="${x + 190}" y2="${y + 88}" stroke="#102A56"/>
    <text x="${x + 12}" y="${y + 15}" font-size="9" letter-spacing="2" fill="#2563EB">ARCHSPHERE · CONCEPT DOCUMENTATION</text>
    <text x="${x + 12}" y="${y + 30}" font-size="14" font-weight="700" fill="#102A56">${esc(p.name)}${p.location ? `, ${esc(p.location)}` : ""}</text>
    <text x="${x + 12}" y="${y + 52}" font-size="12" font-weight="600" fill="#102A56">${esc(s.title)}</text>
    <text x="${x + 12}" y="${y + 68}" font-size="9.5" fill="#526985">Generated from the Studio model ${data.today}</text>
    <text x="${x + 12}" y="${y + 81}" font-size="9.5" fill="#526985">Openings/furniture: recorded elements only</text>
    <text x="${x + 202}" y="${y + 54}" font-size="17" font-weight="700" fill="#102A56">${esc(s.no)}</text>
    <text x="${x + 202}" y="${y + 70}" font-size="10" fill="#526985">REV ${esc(revision)} · ${esc(scale)}</text>
    <text x="${x + 202}" y="${y + 83}" font-size="8.5" fill="#526985">${esc(statusLabel.toUpperCase())} · NOT FOR CONSTRUCTION</text>
  </g>`;
}

const frame = (W: number, H: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="display:block;background:#F7FAFF" font-family="Archivo, Arial, sans-serif">
   <rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="#102A56" stroke-width="2"/>
   <rect x="18" y="18" width="${W - 36}" height="${H - 36}" fill="none" stroke="#c9d2dc"/>${body}</svg>`;

function dimension(x1: number, y1: number, x2: number, y2: number, label: string, vertical = false) {
  const tick = 6;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return `<g stroke="#2563EB" stroke-width="1">
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>
    <line x1="${x1 - (vertical ? tick : 0)}" y1="${y1 - (vertical ? 0 : tick)}" x2="${x1 + (vertical ? tick : 0)}" y2="${y1 + (vertical ? 0 : tick)}"/>
    <line x1="${x2 - (vertical ? tick : 0)}" y1="${y2 - (vertical ? 0 : tick)}" x2="${x2 + (vertical ? tick : 0)}" y2="${y2 + (vertical ? 0 : tick)}"/>
  </g>
  <text x="${vertical ? mx - 8 : mx}" y="${vertical ? my : my - 7}" font-size="12" font-weight="600" fill="#2563EB" text-anchor="middle"
    ${vertical ? `transform="rotate(-90 ${mx - 8} ${my})"` : ""}>${esc(label)}</text>`;
}

type Opts = {
  fh: number; rise: number; roof: "pitched" | "flat" | "mono"; cutX: number;
  bounds: { x0: number; y0: number; x1: number; y1: number }; floors: number[]; revision: string;
  statusLabel?: string; elements: Element[];
};

/* ---- Phase 3 coordination helpers ------------------------------------
 * One classification shared by elevations, section, plans, schedules,
 * the coordination check and the PDF pack, so a recorded opening is
 * drawn on exactly the face it belongs to everywhere. Front (street)
 * is the y-max wall, rear (garden) y-min, matching the 3D renderer:
 * an opening belongs to a face when its recorded position sits within
 * 1.5 m of that face (the entrance door is recorded just inside the
 * front wall). Side openings must be recorded rotated onto a side
 * wall. Anything else is internal (plans only) or unplaced (flagged).
 */
export const FURNITURE_TYPES = new Set([
  "Bed", "Sofa", "Table", "Wardrobe", "Kitchen counter", "WC", "Bath", "Basin", "Shower", "Chair",
]);

type Face = "front" | "rear" | "side" | "internal" | "unplaced";
type Bounds = { x0: number; y0: number; x1: number; y1: number };

function openingFace(e: Element, b: Bounds): Face {
  if (e.xM == null || e.yM == null || !e.widthM) return "unplaced";
  const rot = Math.abs(((e.rotationDeg || 0) % 180 + 180) % 180);
  const sideways = rot > 45 && rot < 135;
  if (sideways && (e.xM - b.x0 < 1.5 || b.x1 - e.xM < 1.5)) return "side";
  if (b.y1 - e.yM < 1.5 && b.y1 - e.yM <= e.yM - b.y0) return "front";
  if (e.yM - b.y0 < 1.5) return "rear";
  return "internal";
}
const faceLabel = (f: Face) =>
  f === "front" ? "front (street) face" : f === "rear" ? "rear (garden) face"
  : f === "side" ? "side face" : f === "internal" ? "internal — plan only" : "not placed yet";
/** Sill level: doors sit on their floor; windows use the model's
 *  0.90 m sill convention (no sill field is recorded) — stated on
 *  every elevation so nobody mistakes it for a surveyed level. */
const sillOf = (e: Element, fh: number) => e.level * fh + (e.elementType === "Door" ? 0 : 0.9);
const refOf = (e: Element) => e.reference || e.name;

type Coordination = {
  front: Element[]; rear: Element[]; side: Element[];
  internal: Element[]; unplaced: Element[]; furniture: number;
};
export function coordinationCheck(elements: Element[], b: Bounds): Coordination {
  const openings = elements.filter((e) => e.elementType === "Door" || e.elementType === "Window");
  const by = (f: Face) => openings.filter((e) => openingFace(e, b) === f);
  return {
    front: by("front"), rear: by("rear"), side: by("side"),
    internal: by("internal"), unplaced: by("unplaced"),
    furniture: elements.filter((e) => FURNITURE_TYPES.has(e.elementType) && e.xM != null && e.yM != null).length,
  };
}

function schedulesCsv(data: Detail, elements: Element[], b: Bounds): string {
  const roomName = (id: number | null) => data.rooms.find((r) => r.id === id)?.name ?? "";
  const rows: (string | number)[][] = [
    ["ARCHSPHERE schedules — generated from the Studio model", data.project!.name, data.today],
    ["Concept documentation — not for construction, not professionally certified"],
    [],
    ["ROOM SCHEDULE", "Floor", "Kind", "Width m", "Length m", "Area m2", "Wall mm", "Finish"],
    ...data.rooms.map((r) => [r.name, floorName(r.floor), r.kind, r.width, r.length,
      (r.width * r.length).toFixed(1), r.wallThicknessMm, r.finish]),
    [],
    ["OPENING SCHEDULE", "Reference", "Type", "Floor", "Room", "Face", "Width mm", "Height mm", "Material", "Spec"],
    ...elements.filter((e) => e.elementType === "Door" || e.elementType === "Window")
      .map((e) => [e.name, e.reference, e.elementType, floorName(e.level), roomName(e.roomId),
        faceLabel(openingFace(e, b)), e.widthM ? Math.round(e.widthM * 1000) : "",
        e.heightM ? Math.round(e.heightM * 1000) : "", e.material, e.spec]),
    [],
    ["FURNITURE SCHEDULE", "Reference", "Type", "Floor", "Room", "Width m", "Depth m", "Height m", "Material"],
    ...elements.filter((e) => FURNITURE_TYPES.has(e.elementType))
      .map((e) => [e.name, e.reference, e.elementType, floorName(e.level), roomName(e.roomId),
        e.widthM ?? "", e.depthM ?? "", e.heightM ?? "", e.material]),
  ];
  return toCsv(rows);
}

/** Plan symbol for one placed furniture element, at its recorded
 *  footprint and rotation. Symbols only — sizes are the element's. */
function furnitureSymbol(e: Element, X: (m: number) => number, Y: (m: number) => number, scale: number): string {
  if (e.xM == null || e.yM == null) return "";
  const w = (e.widthM ?? 0.6) * scale, d = (e.depthM ?? 0.6) * scale;
  const x = X(e.xM), y = Y(e.yM + (e.depthM ?? 0.6));
  const cx = x + w / 2, cy = y + d / 2;
  const rot = e.rotationDeg || 0;
  let inner = "";
  const line = (x1: number, y1: number, x2: number, y2: number) =>
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#2563EB" stroke-width="0.9"/>`;
  switch (e.elementType) {
    case "Bed":
      inner = line(x, y + d * 0.16, x + w, y + d * 0.16) + line(x, y + d * 0.34, x + w, y + d * 0.34)
        + `<rect x="${x + w * 0.08}" y="${y + d * 0.04}" width="${w * 0.36}" height="${d * 0.1}" fill="#fff" stroke="#2563EB" stroke-width="0.8"/>`
        + (w > 34 ? `<rect x="${x + w * 0.56}" y="${y + d * 0.04}" width="${w * 0.36}" height="${d * 0.1}" fill="#fff" stroke="#2563EB" stroke-width="0.8"/>` : "");
      break;
    case "Sofa":
      inner = line(x, y + d * 0.24, x + w, y + d * 0.24) + line(x + w * 0.14, y, x + w * 0.14, y + d)
        + line(x + w * 0.86, y, x + w * 0.86, y + d);
      break;
    case "Wardrobe": {
      const doors = Math.max(1, Math.round((e.widthM ?? 0.6) / 0.6));
      for (let i = 1; i < doors; i++) inner += line(x + (w / doors) * i, y, x + (w / doors) * i, y + d);
      inner += line(x, y + d * 0.82, x + w, y + d * 0.82);
      break;
    }
    case "Kitchen counter":
      inner = line(x, y + d * 0.5, x + w, y + d * 0.5)
        + `<circle cx="${cx}" cy="${cy}" r="${Math.min(w, d) * 0.22}" fill="none" stroke="#2563EB" stroke-width="0.9"/>`;
      break;
    case "Bath":
      inner = `<rect x="${x + 3}" y="${y + 3}" width="${Math.max(2, w - 6)}" height="${Math.max(2, d - 6)}" rx="${Math.min(w, d) * 0.3}" fill="#fff" stroke="#2563EB" stroke-width="0.9"/>`;
      break;
    case "WC":
      inner = `<ellipse cx="${cx}" cy="${y + d * 0.62}" rx="${w * 0.34}" ry="${d * 0.34}" fill="#fff" stroke="#2563EB" stroke-width="0.9"/>`
        + line(x, y + d * 0.2, x + w, y + d * 0.2);
      break;
    case "Basin":
      inner = `<circle cx="${cx}" cy="${cy}" r="${Math.min(w, d) * 0.3}" fill="#fff" stroke="#2563EB" stroke-width="0.9"/>`;
      break;
    case "Shower":
      inner = line(x, y, x + w, y + d) + line(x + w, y, x, y + d);
      break;
    case "Chair":
      inner = line(x, y + d * 0.18, x + w, y + d * 0.18);
      break;
    default:
      inner = `<rect x="${x + 2.5}" y="${y + 2.5}" width="${Math.max(2, w - 5)}" height="${Math.max(2, d - 5)}" fill="none" stroke="#2563EB" stroke-width="0.8"/>`;
  }
  const label = w > 44 && d > 20
    ? `<text x="${cx}" y="${cy + 3}" font-size="8" fill="#2563EB" text-anchor="middle">${esc(refOf(e))}</text>` : "";
  return `<g ${rot ? `transform="rotate(${-rot} ${cx} ${cy})"` : ""}>
    <rect x="${x}" y="${y}" width="${w}" height="${d}" rx="2" fill="#E8F1FF" fill-opacity="0.85" stroke="#2563EB" stroke-width="1.1"/>
    ${inner}${label}</g>`;
}

/** A 1.75 m person for scale — a scale figure, labelled as such. */
function personFigure(cx: number, groundY: number, scale: number): string {
  const h = 1.75 * scale;
  return `<g stroke="#102A56" stroke-width="1.8" stroke-linecap="round" fill="none">
    <circle cx="${cx}" cy="${groundY - h + h * 0.07}" r="${h * 0.07}" fill="#fff"/>
    <path d="M ${cx} ${groundY - h * 0.86} L ${cx} ${groundY - h * 0.45}
             M ${cx} ${groundY - h * 0.45} L ${cx - h * 0.11} ${groundY}
             M ${cx} ${groundY - h * 0.45} L ${cx + h * 0.11} ${groundY}
             M ${cx} ${groundY - h * 0.78} L ${cx - h * 0.16} ${groundY - h * 0.55}
             M ${cx} ${groundY - h * 0.78} L ${cx + h * 0.16} ${groundY - h * 0.55}"/></g>
    <text x="${cx}" y="${groundY + 13}" font-size="8.5" fill="#526985" text-anchor="middle">1.75 m</text>`;
}

export function sheetSvg(data: Detail, s: { id: string; no: string; title: string }, o: Opts): string {
  const W = 1100, H = 760;
  const { bounds: b, floors, fh, rise, elements } = o;
  const widthM = b.x1 - b.x0, depthM = b.y1 - b.y0;
  const north = `<g transform="translate(${W - 80} 76)"><circle r="26" fill="none" stroke="#102A56"/><polygon points="0,-22 6,6 0,0 -6,6" fill="#102A56"/><text y="-32" font-size="13" font-weight="700" text-anchor="middle" fill="#102A56">N</text></g>`;
  const roofElement = elements.find((e) => e.elementType === "Roof");
  const eavesRecorded = /eaves\s*([\d.]+)\s*m/i.exec(roofElement?.spec ?? "")?.[1];
  const eaves = eavesRecorded ? Number(eavesRecorded) : 0.6;

  /* ---------- floor plans, roof plan, site plan ---------- */
  if (s.id.startsWith("plan-") || s.id === "site" || s.id === "roof") {
    const site = data.site;
    const plotW = s.id === "site" && site?.plotWidth ? site.plotWidth : widthM + (s.id === "roof" ? eaves * 2 : 0);
    const plotL = s.id === "site" && site?.plotLength ? site.plotLength : depthM + (s.id === "roof" ? eaves * 2 : 0);
    const scale = Math.min(740 / Math.max(plotW, 1), 440 / Math.max(plotL, 1));
    const ox = 110, oy = 96;
    const X = (m: number) => ox + (s.id === "site" ? m : m - b.x0 + (s.id === "roof" ? eaves : 0)) * scale;
    const Y = (m: number) => oy + (s.id === "site" ? plotL - m : depthM - (m - b.y0) + (s.id === "roof" ? eaves : 0)) * scale;
    const floor = s.id === "site" || s.id === "roof" ? Math.min(...floors) : Number(s.id.slice(5));
    const rooms = data.rooms.filter((r) => r.floor === floor);
    let body = north;

    if (s.id === "roof") {
      // Roof plan: wall outline, eaves outline, ridge/fall geometry from
      // the recorded roof form — a plan, not another elevation.
      const topRooms = data.rooms.filter((r) => r.floor === Math.max(...floors));
      body += `<rect x="${X(b.x0 - eaves)}" y="${Y(b.y1 + eaves)}" width="${(widthM + eaves * 2) * scale}" height="${(depthM + eaves * 2) * scale}"
          fill="#DCE6F2" stroke="#102A56" stroke-width="2.2"/>
        <rect x="${X(b.x0)}" y="${Y(b.y1)}" width="${widthM * scale}" height="${depthM * scale}"
          fill="none" stroke="#102A56" stroke-width="1.4" stroke-dasharray="7 4"/>
        <text x="${X(b.x0) + 8}" y="${Y(b.y1) + 18}" font-size="11" fill="#526985">WALL FACE BELOW (DASHED) · EAVES ${eavesRecorded ? `${eaves.toFixed(2)} m RECORDED` : "OVERHANG NOT RECORDED — 0.60 m SHOWN"}</text>`;
      for (const r of topRooms.filter((r) => /balcony|terrace/i.test(r.kind)))
        body += `<rect x="${X(r.x)}" y="${Y(r.y + r.length)}" width="${r.width * scale}" height="${r.length * scale}"
            fill="none" stroke="#2563EB" stroke-dasharray="4 4"/>
          <text x="${X(r.x + r.width / 2)}" y="${Y(r.y + r.length / 2)}" font-size="10.5" fill="#2563EB" text-anchor="middle">${esc(r.name.toUpperCase())} BELOW</text>`;
      const midY = (b.y0 + b.y1) / 2;
      const arrow = (x: number, yFrom: number, yTo: number) =>
        `<g stroke="#2563EB" stroke-width="1.6"><line x1="${X(x)}" y1="${Y(yFrom)}" x2="${X(x)}" y2="${Y(yTo)}"/>
         <polygon points="${X(x) - 5},${Y(yTo) + (yTo > yFrom ? -8 : 8)} ${X(x) + 5},${Y(yTo) + (yTo > yFrom ? -8 : 8)} ${X(x)},${Y(yTo)}" fill="#2563EB" stroke="none"/></g>`;
      if (o.roof === "pitched") {
        body += `<line x1="${X(b.x0 - eaves)}" y1="${Y(midY)}" x2="${X(b.x1 + eaves)}" y2="${Y(midY)}" stroke="#102A56" stroke-width="3"/>
          <text x="${X((b.x0 + b.x1) / 2)}" y="${Y(midY) - 10}" font-size="12" font-weight="700" fill="#102A56" text-anchor="middle">RIDGE +${(floors.length * fh + rise).toFixed(2)} · RISE ${rise.toFixed(2)} m</text>
          <text x="${X(b.x0 - eaves) + 6}" y="${Y(midY) - 10}" font-size="11" fill="#526985">GABLE</text>
          <text x="${X(b.x1 + eaves) - 6}" y="${Y(midY) - 10}" font-size="11" fill="#526985" text-anchor="end">GABLE</text>`;
        for (const fx of [0.25, 0.5, 0.75]) {
          body += arrow(b.x0 + widthM * fx, midY + depthM * 0.06, b.y1 + eaves * 0.6);
          body += arrow(b.x0 + widthM * fx, midY - depthM * 0.06, b.y0 - eaves * 0.6);
        }
        body += `<text x="${X((b.x0 + b.x1) / 2)}" y="${Y(b.y1 + eaves) - 8}" font-size="11" fill="#2563EB" text-anchor="middle">FRONT EAVE +${(floors.length * fh).toFixed(2)} — FALL TO GUTTER</text>
          <text x="${X((b.x0 + b.x1) / 2)}" y="${Y(b.y0 - eaves) + 20}" font-size="11" fill="#2563EB" text-anchor="middle">REAR EAVE +${(floors.length * fh).toFixed(2)} — FALL TO GUTTER</text>`;
        body += dimension(X(b.x1) + 34, Y(b.y1), X(b.x1) + 34, Y(midY), `${(depthM / 2).toFixed(2)}`, true);
        body += dimension(X(b.x1) + 34, Y(midY), X(b.x1) + 34, Y(b.y0), `${(depthM / 2).toFixed(2)}`, true);
      } else if (o.roof === "mono") {
        body += `<line x1="${X(b.x0 - eaves)}" y1="${Y(b.y0)}" x2="${X(b.x1 + eaves)}" y2="${Y(b.y0)}" stroke="#102A56" stroke-width="3"/>
          <text x="${X((b.x0 + b.x1) / 2)}" y="${Y(b.y0) - 10}" font-size="12" font-weight="700" fill="#102A56" text-anchor="middle">HIGH EDGE +${(floors.length * fh + rise).toFixed(2)}</text>
          <text x="${X((b.x0 + b.x1) / 2)}" y="${Y(b.y1 + eaves) - 8}" font-size="11" fill="#2563EB" text-anchor="middle">LOW EAVE +${(floors.length * fh).toFixed(2)} — FALL TO FRONT GUTTER</text>`;
        for (const fx of [0.25, 0.5, 0.75]) body += arrow(b.x0 + widthM * fx, b.y0 + depthM * 0.08, b.y1 + eaves * 0.6);
      } else {
        const parapet = /parapet\s*([\d.]+)\s*m/i.exec(roofElement?.spec ?? "")?.[1];
        body += `<rect x="${X(b.x0) + 7}" y="${Y(b.y1) + 7}" width="${widthM * scale - 14}" height="${depthM * scale - 14}"
            fill="#E8F1FF" stroke="#102A56" stroke-width="1.6"/>
          <text x="${X((b.x0 + b.x1) / 2)}" y="${Y(midY)}" font-size="12" font-weight="700" fill="#102A56" text-anchor="middle">FLAT ROOF DECK INSIDE PARAPET${parapet ? ` ${Number(parapet).toFixed(2)} m RECORDED` : ""}</text>
          <text x="${X((b.x0 + b.x1) / 2)}" y="${Y(midY) + 18}" font-size="11" fill="#526985" text-anchor="middle">FALLS AND OUTLETS TO CONFIRM — NOT RECORDED ON THE MODEL</text>`;
      }
      body += dimension(X(b.x0 - eaves), Y(b.y1 + eaves) - 30, X(b.x1 + eaves), Y(b.y1 + eaves) - 30,
        `${(widthM + eaves * 2).toFixed(2)} m incl. eaves`);
      body += dimension(X(b.x0 - eaves) - 34, Y(b.y1 + eaves), X(b.x0 - eaves) - 34, Y(b.y0 - eaves),
        `${(depthM + eaves * 2).toFixed(2)} m`, true);
      body += `<text x="110" y="56" font-size="13" fill="#526985">${o.roof === "flat" ? "Flat roof with parapet" : o.roof === "mono" ? "Mono-pitch roof" : "Pitched roof"}${roofElement ? ` · ${esc(refOf(roofElement))} ${esc(roofElement.material)}${roofElement.quantity ? ` · ${roofElement.quantity} ${esc(roofElement.unit)} recorded` : ""}` : " · no roof element recorded — form from the sheet controls"}</text>`;
      return frame(W, H, body + titleBlock(data, s, o.revision, W, H, "1:100 @ A3", o.statusLabel));
    }

    if (s.id === "site") {
      body += `<rect x="${X(0)}" y="${Y(plotL)}" width="${plotW * scale}" height="${plotL * scale}" fill="#E8F1FF" stroke="#102A56" stroke-width="2"/>
        <text x="${X(plotW / 2)}" y="${Y(plotL) - 10}" font-size="12" fill="#526985" text-anchor="middle">PLOT ${plotW} × ${plotL} m${site?.orientation ? ` · FRONTAGE FACES ${esc(site.orientation.toUpperCase())}` : ""}</text>
        <rect x="${X(0)}" y="${Y(0) + 6}" width="${plotW * scale}" height="16" fill="#cbd5e1"/>
        <text x="${X(plotW / 2)}" y="${Y(0) + 38}" font-size="11" fill="#526985" text-anchor="middle">${esc(site?.accessRoad || "ACCESS ROAD")}</text>`;
      if (site && (site.setbackFront || site.setbackSide || site.setbackRear)) {
        const f = site.setbackFront ?? 0, sd = site.setbackSide ?? 0, rr = site.setbackRear ?? 0;
        body += `<rect x="${X(sd)}" y="${Y(plotL - rr)}" width="${(plotW - sd * 2) * scale}" height="${(plotL - f - rr) * scale}"
          fill="none" stroke="#d64545" stroke-dasharray="7 5" stroke-width="1.6"/>
          <text x="${X(sd) + 6}" y="${Y(plotL - rr) + 16}" font-size="11" font-weight="600" fill="#d64545">BUILDABLE ENVELOPE · SETBACKS F ${f} / S ${sd} / R ${rr} m</text>`;
      }
    }
    // Room fills first, then furniture symbols, then recorded openings,
    // then labels — so nothing the model holds is hidden under a label.
    for (const r of rooms) {
      body += `<rect x="${X(r.x)}" y="${Y(r.y + r.length)}" width="${r.width * scale}" height="${r.length * scale}"
          fill="${s.id === "site" ? "#102A56" : roomColor(r.kind) + "33"}" stroke="#102A56" stroke-width="${s.id === "site" ? 1 : 2.4}"/>`;
    }
    if (s.id !== "site") {
      for (const e of elements.filter((e) => e.level === floor && FURNITURE_TYPES.has(e.elementType)))
        body += furnitureSymbol(e, X, Y, scale);
      // Recorded doors/windows on this floor: gap in the wall line,
      // glazing lines for windows, leaf + swing for doors.
      for (const e of elements.filter((e) => e.level === floor
        && (e.elementType === "Door" || e.elementType === "Window") && e.xM != null && e.yM != null && e.widthM)) {
        const face = openingFace(e, b);
        const w = e.widthM! * scale;
        if (face === "front" || face === "rear") {
          const wy = face === "front" ? Y(b.y1) : Y(b.y0);
          body += `<rect x="${X(e.xM!)}" y="${wy - 4}" width="${w}" height="8" fill="#F7FAFF"/>`;
          if (e.elementType === "Window")
            body += `<g stroke="#2563EB" stroke-width="1.6"><line x1="${X(e.xM!)}" y1="${wy - 3}" x2="${X(e.xM!) + w}" y2="${wy - 3}"/>
              <line x1="${X(e.xM!)}" y1="${wy}" x2="${X(e.xM!) + w}" y2="${wy}"/>
              <line x1="${X(e.xM!)}" y1="${wy + 3}" x2="${X(e.xM!) + w}" y2="${wy + 3}"/></g>
              <text x="${X(e.xM!) + w / 2}" y="${face === "front" ? wy - 9 : wy + 17}" font-size="9.5" font-weight="600" fill="#2563EB" text-anchor="middle">${esc(refOf(e))}</text>`;
          else
            body += `<path d="M ${X(e.xM!)} ${wy} A ${w} ${w} 0 0 ${face === "front" ? 0 : 1} ${X(e.xM!) + w} ${wy + (face === "front" ? w : -w)}"
                fill="none" stroke="#2563EB" stroke-width="1" stroke-dasharray="3 2"/>
              <line x1="${X(e.xM!)}" y1="${wy}" x2="${X(e.xM!)}" y2="${wy + (face === "front" ? w : -w)}" stroke="#2563EB" stroke-width="1.8"/>
              <text x="${X(e.xM!) + w / 2}" y="${face === "front" ? wy + w + 14 : wy - w - 6}" font-size="9.5" font-weight="600" fill="#2563EB" text-anchor="middle">${esc(refOf(e))}</text>`;
        } else {
          // Internal door / side opening: drawn at its recorded footprint.
          const d = (e.depthM ?? 0.1) * scale;
          body += `<rect x="${X(e.xM!)}" y="${Y(e.yM! + (e.depthM ?? 0.1))}" width="${w}" height="${Math.max(3, d)}"
              fill="#fff" stroke="#2563EB" stroke-width="1.4"/>
            <text x="${X(e.xM!) + w / 2}" y="${Y(e.yM!) + 13}" font-size="9" fill="#2563EB" text-anchor="middle">${esc(refOf(e))}</text>`;
        }
      }
    }
    for (const r of rooms) {
      if (s.id !== "site" && r.width * scale > 52) {
        const cxp = X(r.x) + r.width * scale / 2, cyp = Y(r.y + r.length) + r.length * scale / 2;
        body += `<text x="${cxp}" y="${cyp - 4}" font-size="13" font-weight="700" fill="#102A56" text-anchor="middle" paint-order="stroke" stroke="#F7FAFF" stroke-width="3">${esc(r.name)}</text>
          <text x="${cxp}" y="${cyp + 13}" font-size="10.5" fill="#526985" text-anchor="middle" paint-order="stroke" stroke="#F7FAFF" stroke-width="3">${r.width.toFixed(1)} × ${r.length.toFixed(1)} m · ${(r.width * r.length).toFixed(1)} m²</text>
          ${r.finish ? `<text x="${cxp}" y="${cyp + 27}" font-size="9.5" fill="#2563EB" text-anchor="middle" paint-order="stroke" stroke="#F7FAFF" stroke-width="3">${esc(r.finish.toUpperCase())}</text>` : ""}`;
      }
    }
    if (s.id === "site")
      body += `<text x="${X(b.x0 + widthM / 2)}" y="${Y(b.y0 + depthM / 2)}" font-size="13" font-weight="700" fill="#fff" text-anchor="middle">${esc(data.project!.name.toUpperCase())}</text>`;
    if (s.id !== "site") {
      // Front bay dimensions above the plan (front is the top edge),
      // overall above them, depth at the left, scale bar below.
      const front = rooms.filter((r) => r.y + r.length >= b.y1 - 0.2 && !/balcony|terrace/i.test(r.kind))
        .sort((a, c) => a.x - c.x);
      for (const r of front)
        body += dimension(X(r.x), Y(b.y1) - 24, X(r.x + r.width), Y(b.y1) - 24, r.width.toFixed(2));
      body += dimension(X(b.x0), Y(b.y1) - 52, X(b.x1), Y(b.y1) - 52, `${widthM.toFixed(2)} m overall`);
      body += dimension(X(b.x0) - 34, Y(b.y1), X(b.x0) - 34, Y(b.y0), `${depthM.toFixed(2)} m`, true);
      body += `<text x="${X((b.x0 + b.x1) / 2)}" y="${Y(b.y1) - 62}" font-size="11" font-weight="700" fill="#102A56" text-anchor="middle">FRONT (STREET)</text>
        <text x="${X((b.x0 + b.x1) / 2)}" y="${Y(b.y0) + 22}" font-size="11" fill="#526985" text-anchor="middle">REAR (GARDEN)</text>`;
      const cxp = X(o.cutX);
      body += `<line x1="${cxp}" y1="${Y(b.y1) - 14}" x2="${cxp}" y2="${Y(b.y0) + 14}" stroke="#d64545" stroke-dasharray="12 4 3 4" stroke-width="1.6"/>
        <circle cx="${cxp}" cy="${Y(b.y1) - 24}" r="11" fill="#fff" stroke="#d64545"/><text x="${cxp}" y="${Y(b.y1) - 20}" font-size="11" font-weight="700" fill="#d64545" text-anchor="middle">A</text>
        <circle cx="${cxp}" cy="${Y(b.y0) + 24}" r="11" fill="#fff" stroke="#d64545"/><text x="${cxp}" y="${Y(b.y0) + 28}" font-size="11" font-weight="700" fill="#d64545" text-anchor="middle">A</text>`;
      const area = rooms.reduce((sum, r) => sum + r.width * r.length, 0);
      const furn = elements.filter((e) => e.level === floor && FURNITURE_TYPES.has(e.elementType) && e.xM != null).length;
      const opens = elements.filter((e) => e.level === floor && (e.elementType === "Door" || e.elementType === "Window") && e.xM != null).length;
      body += `<text x="110" y="52" font-size="13" fill="#526985">${rooms.length} rooms · ${area.toFixed(1)} m² this floor · ${furn} furniture symbols · ${opens} recorded openings · section A–A at ${o.cutX.toFixed(1)} m from the left wall</text>`;
      const barY = Y(b.y0) + 44;
      body += `<g font-size="10" fill="#526985">${[0, 1, 2, 3, 4, 5].map((m) =>
        `<rect x="${110 + m * scale}" y="${barY}" width="${scale}" height="6" fill="${m % 2 ? "#fff" : "#102A56"}" stroke="#102A56"/>
         <text x="${110 + m * scale}" y="${barY + 20}" text-anchor="middle">${m}</text>`).join("")}
        <text x="${110 + 5 * scale + 8}" y="${barY + 6}">m</text></g>`;
    }
    return frame(W, H, body + titleBlock(data, s, o.revision, W, H, s.id === "site" ? "SITE" : "1:100 @ A3", o.statusLabel));
  }

  /* ---------- elevations ---------- */
  if (s.id.startsWith("elev-")) {
    const face: Face = s.id === "elev-front" ? "front" : s.id === "elev-rear" ? "rear" : "side";
    const horizontalM = face === "side" ? depthM : widthM;
    const totalH = floors.length * fh + rise;
    const scale = Math.min(760 / Math.max(horizontalM + eaves * 2, 1), 440 / Math.max(totalH, 1));
    const ox = 120, groundY = 596;
    const X = (m: number) => ox + m * scale;
    const Y = (h: number) => groundY - h * scale;
    let body = `<line x1="60" y1="${groundY}" x2="${W - 60}" y2="${groundY}" stroke="#102A56" stroke-width="2.4"/>
      ${Array.from({ length: 34 }, (_, i) => `<line x1="${70 + i * 29}" y1="${groundY}" x2="${58 + i * 29}" y2="${groundY + 11}" stroke="#9db2c8"/>`).join("")}
      <text x="64" y="${groundY + 30}" font-size="11" fill="#526985">FINISHED GROUND ±0.000</text>`;

    const spansFor = (floor: number): { from: number; to: number; room: Room }[] => {
      const rooms = data.rooms.filter((r) => r.floor === floor && !/balcony|terrace/i.test(r.kind));
      if (face === "side")
        return rooms.filter((r) => r.x <= b.x0 + 0.2)
          .map((r) => ({ from: r.y - b.y0, to: r.y + r.length - b.y0, room: r }));
      if (face === "rear")
        return rooms.filter((r) => r.y <= b.y0 + 0.2)
          .map((r) => ({ from: r.x - b.x0, to: r.x + r.width - b.x0, room: r }));
      return rooms.filter((r) => r.y + r.length >= b.y1 - 0.2)
        .map((r) => ({ from: r.x - b.x0, to: r.x + r.width - b.x0, room: r }));
    };

    floors.forEach((floor, i) => {
      const base = i * fh;
      const spans = spansFor(floor);
      body += `<rect x="${X(0)}" y="${Y(base + fh)}" width="${horizontalM * scale}" height="${fh * scale}"
        fill="#E8F1FF" stroke="#102A56" stroke-width="2.2"/>`;
      for (const sp of spans) {
        body += `<line x1="${X(sp.from)}" y1="${Y(base + fh)}" x2="${X(sp.from)}" y2="${Y(base)}" stroke="#102A56" stroke-width="1.1"/>
          <line x1="${X(sp.to)}" y1="${Y(base + fh)}" x2="${X(sp.to)}" y2="${Y(base)}" stroke="#102A56" stroke-width="1.1"/>`;
        if ((sp.to - sp.from) * scale > 64)
          body += `<text x="${X((sp.from + sp.to) / 2)}" y="${Y(base + 0.32)}" font-size="10.5" font-weight="600" fill="#526985" text-anchor="middle">${esc(sp.room.name)}</text>`;
      }
      body += `<line x1="${X(horizontalM) + 16}" y1="${Y(base)}" x2="${X(horizontalM) + 52}" y2="${Y(base)}" stroke="#2563EB" stroke-dasharray="5 4"/>
        <text x="${X(horizontalM) + 58}" y="${Y(base) + 4}" font-size="11" fill="#2563EB">${esc(floorName(floor))} +${base.toFixed(2)}</text>`;
    });

    // Balcony slab on the front, from the recorded balcony room.
    if (face === "front") {
      for (const r of data.rooms.filter((r) => /balcony|terrace/i.test(r.kind) && r.y + r.length >= b.y1 - 0.2)) {
        const lvl = floors.indexOf(r.floor) * fh;
        body += `<rect x="${X(r.x - b.x0)}" y="${Y(lvl + 0.15)}" width="${r.width * scale}" height="${0.15 * scale}" fill="#DCE6F2" stroke="#102A56" stroke-width="1.6"/>
          <line x1="${X(r.x - b.x0)}" y1="${Y(lvl + 1.1)}" x2="${X(r.x - b.x0 + r.width)}" y2="${Y(lvl + 1.1)}" stroke="#2563EB" stroke-dasharray="5 4"/>
          <text x="${X(r.x - b.x0 + r.width / 2)}" y="${Y(lvl + 1.22)}" font-size="10" fill="#2563EB" text-anchor="middle">${esc(r.name.toUpperCase())} ${r.width.toFixed(1)} × ${r.length.toFixed(1)} m · BALUSTRADE HEIGHT TO CONFIRM</text>`;
      }
    }

    // Every recorded opening on this face, at its recorded position
    // and size, labelled with its reference. Nothing else is drawn.
    const faceOpenings = elements
      .filter((e) => (e.elementType === "Door" || e.elementType === "Window") && openingFace(e, b) === face)
      .sort((a, c) => a.level - c.level || (a.xM ?? 0) - (c.xM ?? 0));
    for (const e of faceOpenings) {
      const from = face === "side" ? (e.yM! - b.y0) : (e.xM! - b.x0);
      const wM = face === "side" ? (e.depthM ?? e.widthM!) : e.widthM!;
      const sill = sillOf(e, fh), head = sill + (e.heightM ?? 1.5);
      const x = X(from), w = wM * scale;
      if (e.elementType === "Window") {
        body += `<rect x="${x}" y="${Y(head)}" width="${w}" height="${(head - sill) * scale}" fill="#BFD9E8" stroke="#102A56" stroke-width="1.8"/>
          <rect x="${x + 4}" y="${Y(head) + 4}" width="${Math.max(2, w - 8)}" height="${Math.max(2, (head - sill) * scale - 8)}" fill="none" stroke="#102A56" stroke-width="0.9"/>
          ${wM > 1.3 ? `<line x1="${x + w / 2}" y1="${Y(head)}" x2="${x + w / 2}" y2="${Y(sill)}" stroke="#102A56" stroke-width="1"/>` : ""}
          <line x1="${x - 4}" y1="${Y(sill)}" x2="${x + w + 4}" y2="${Y(sill)}" stroke="#102A56" stroke-width="2"/>
          <text x="${x + w / 2}" y="${Y(head) - 7}" font-size="10.5" font-weight="700" fill="#102A56" text-anchor="middle">${esc(refOf(e))} ${wM.toFixed(1)}×${(e.heightM ?? 0).toFixed(1)}</text>`;
      } else {
        body += `<rect x="${x}" y="${Y(head)}" width="${w}" height="${(head - sill) * scale}" fill="#8A6A45" stroke="#102A56" stroke-width="1.8"/>
          <line x1="${x + w / 2}" y1="${Y(head)}" x2="${x + w / 2}" y2="${Y(sill)}" stroke="#102A56" stroke-width="1"/>
          <circle cx="${x + w - 9}" cy="${Y(sill + 1.05)}" r="3" fill="#102A56"/>
          <text x="${x + w / 2}" y="${Y(head) - 7}" font-size="10.5" font-weight="700" fill="#102A56" text-anchor="middle">${esc(refOf(e))} ${wM.toFixed(1)}×${(e.heightM ?? 0).toFixed(1)}</text>`;
      }
    }

    // Roof as this face actually sees it: front/rear see the slope
    // face between eave and ridge; the side sees the gable profile.
    const eavesZ = floors.length * fh;
    if (o.roof === "pitched" && face === "side")
      body += `<polygon points="${X(-eaves)},${Y(eavesZ)} ${X(horizontalM / 2)},${Y(eavesZ + rise)} ${X(horizontalM + eaves)},${Y(eavesZ)}"
        fill="#102A56" stroke="#102A56" stroke-width="2.2"/>`;
    else if (o.roof === "mono" && face === "side")
      body += `<polygon points="${X(-eaves)},${Y(eavesZ + rise)} ${X(horizontalM + eaves)},${Y(eavesZ)} ${X(horizontalM + eaves)},${Y(eavesZ - 0.18)} ${X(-eaves)},${Y(eavesZ + rise - 0.18)}"
        fill="#102A56" stroke="#102A56" stroke-width="2.2"/>`;
    else if (o.roof === "flat")
      body += `<rect x="${X(0)}" y="${Y(eavesZ + rise)}" width="${horizontalM * scale}" height="${rise * scale}" fill="#DCE6F2" stroke="#102A56" stroke-width="2.2"/>
        <text x="${X(horizontalM / 2)}" y="${Y(eavesZ + rise) - 8}" font-size="11" fill="#526985" text-anchor="middle">PARAPET</text>`;
    else
      body += `<rect x="${X(-eaves)}" y="${Y(eavesZ + rise)}" width="${(horizontalM + eaves * 2) * scale}" height="${rise * scale}" fill="#102A56" stroke="#102A56" stroke-width="2.2"/>
        <line x1="${X(-eaves)}" y1="${Y(eavesZ + rise)}" x2="${X(horizontalM + eaves)}" y2="${Y(eavesZ + rise)}" stroke="#2563EB" stroke-width="2.4"/>
        <text x="${X(horizontalM / 2)}" y="${Y(eavesZ + rise / 2) + 4}" font-size="11" fill="#F7FAFF" text-anchor="middle">${o.roof === "mono" ? "MONO-PITCH SLOPE" : "ROOF SLOPE"} · EAVES ${eaves.toFixed(2)} m</text>`;
    body += `<text x="${X(horizontalM) + 58}" y="${Y(eavesZ + rise) + 4}" font-size="11" fill="#2563EB">${o.roof === "flat" ? "Parapet" : "Ridge"} +${(eavesZ + rise).toFixed(2)}</text>
      <line x1="${X(horizontalM) + 16}" y1="${Y(eavesZ + rise)}" x2="${X(horizontalM) + 52}" y2="${Y(eavesZ + rise)}" stroke="#2563EB" stroke-dasharray="5 4"/>
      <text x="${X(horizontalM) + 58}" y="${Y(eavesZ) + 4}" font-size="11" fill="#2563EB">Eaves +${eavesZ.toFixed(2)}</text>`;

    // Dimensions: overall, opening-position string, floor heights.
    body += dimension(X(0), groundY + 52, X(horizontalM), groundY + 52, `${horizontalM.toFixed(2)} m overall`);
    const intervals = faceOpenings
      .map((e) => {
        const from = face === "side" ? (e.yM! - b.y0) : (e.xM! - b.x0);
        return { from, to: from + (face === "side" ? (e.depthM ?? e.widthM!) : e.widthM!) };
      })
      .sort((a, c) => a.from - c.from);
    if (intervals.length) {
      const pts = [0, ...intervals.flatMap((i) => [i.from, i.to]), horizontalM]
        .filter((v, i, arr) => i === 0 || v - arr[i - 1]! > 0.01);
      for (let i = 0; i + 1 < pts.length; i++)
        if (pts[i + 1]! - pts[i]! > 0.05)
          body += dimension(X(pts[i]!), groundY + 84, X(pts[i + 1]!), groundY + 84, (pts[i + 1]! - pts[i]!).toFixed(2));
      body += `<text x="${X(0)}" y="${groundY + 104}" font-size="10.5" fill="#526985">Opening positions from the ${face === "side" ? "rear" : "left"} wall · window sill 0.90 m above its floor (model convention, confirm on site)</text>`;
    }
    floors.forEach((_, i) => {
      body += dimension(X(0) - 40, Y((i + 1) * fh), X(0) - 40, Y(i * fh), fh.toFixed(2), true);
    });
    body += dimension(X(0) - 74, Y(totalH), X(0) - 74, Y(0), `${totalH.toFixed(2)} m`, true);
    body += `<text x="110" y="56" font-size="13" fill="#526985">${faceOpenings.length
      ? `${faceOpenings.length} recorded opening${faceOpenings.length === 1 ? "" : "s"} drawn: ${faceOpenings.map(refOf).join(", ")}`
      : `No openings recorded on the ${face} face — none invented to fill it. Place windows/doors on this wall in Studio and they draw here.`}</text>`;
    body += personFigure(X(horizontalM) + 34, groundY, scale);
    return frame(W, H, body + titleBlock(data, s, o.revision, W, H, "1:100 @ A3", o.statusLabel));
  }

  /* ---------- section A–A (profile along the depth) ---------- */
  const totalH = floors.length * fh + rise;
  const scale = Math.min(720 / Math.max(depthM + eaves * 2, 1), 440 / Math.max(totalH, 1));
  const ox = 130, groundY = 596;
  const X = (m: number) => ox + (m - b.y0) * scale; // rear left, front right
  const Y = (h: number) => groundY - h * scale;
  let body = `<line x1="60" y1="${groundY}" x2="${W - 60}" y2="${groundY}" stroke="#102A56" stroke-width="2.4"/>
    ${Array.from({ length: 34 }, (_, i) => `<line x1="${70 + i * 29}" y1="${groundY}" x2="${58 + i * 29}" y2="${groundY + 11}" stroke="#9db2c8"/>`).join("")}
    <text x="${X(b.y0)}" y="${groundY + 30}" font-size="11" fill="#526985">REAR (GARDEN)</text>
    <text x="${X(b.y1)}" y="${groundY + 30}" font-size="11" fill="#526985" text-anchor="end">FRONT (STREET)</text>
    <rect x="${X(b.y0)}" y="${groundY}" width="${depthM * scale}" height="${0.9 * scale}" fill="#E8F1FF" stroke="#B9CBE4" stroke-dasharray="4 4"/>
    <text x="${X((b.y0 + b.y1) / 2)}" y="${groundY + 0.9 * scale - 6}" font-size="10.5" fill="#2563EB" text-anchor="middle">FOUNDATIONS INDICATIVE — DEPTH FROM THE SOIL REPORT</text>`;

  const cutRooms = (floor: number) => data.rooms
    .filter((r) => r.floor === floor && o.cutX >= r.x - 0.01 && o.cutX <= r.x + r.width + 0.01)
    .sort((a, c) => a.y - c.y);
  floors.forEach((floor, i) => {
    const base = i * fh;
    // Slab zone at the top of each floor; ceiling = floor-to-floor
    // less the slab zone unless the room records a lower height.
    body += `<rect x="${X(b.y0)}" y="${Y(base + fh)}" width="${depthM * scale}" height="${Math.max(5, 0.15 * scale)}" fill="#102A56"/>`;
    const rooms = cutRooms(floor);
    if (!rooms.length)
      body += `<text x="${X((b.y0 + b.y1) / 2)}" y="${Y(base + fh / 2)}" font-size="12" fill="#526985" text-anchor="middle">Cut passes outside the modelled rooms on this floor — move the cut</text>`;
    for (const r of rooms) {
      const ceiling = r.heightM && r.heightM > 0 && r.heightM < fh ? r.heightM : fh - 0.15;
      body += `<rect x="${X(r.y)}" y="${Y(base + ceiling)}" width="${r.length * scale}" height="${ceiling * scale}"
          fill="#fff" stroke="#102A56" stroke-width="1.6"/>
        <line x1="${X(r.y)}" y1="${Y(base + fh)}" x2="${X(r.y)}" y2="${Y(base)}" stroke="#102A56" stroke-width="3.4"/>
        <line x1="${X(r.y + r.length)}" y1="${Y(base + fh)}" x2="${X(r.y + r.length)}" y2="${Y(base)}" stroke="#102A56" stroke-width="3.4"/>`;
      if (r.length * scale > 70)
        body += `<text x="${X(r.y + r.length / 2)}" y="${Y(base + ceiling) + 22}" font-size="12" font-weight="700" fill="#102A56" text-anchor="middle">${esc(r.name)}</text>
          <text x="${X(r.y + r.length / 2)}" y="${Y(base + ceiling) + 38}" font-size="10.5" fill="#2563EB" text-anchor="middle">ceiling ${ceiling.toFixed(2)} m · ${r.width.toFixed(1)} × ${r.length.toFixed(1)} m</text>`;
    }
    // Furniture silhouettes the cut passes through, at recorded size.
    for (const e of elements.filter((e) => e.level === floor && FURNITURE_TYPES.has(e.elementType)
      && e.xM != null && e.yM != null && o.cutX >= e.xM && o.cutX <= e.xM + (e.widthM ?? 0))) {
      const h = e.heightM ?? 0.8, d = e.depthM ?? 0.6;
      body += `<rect x="${X(e.yM!)}" y="${Y(base + h)}" width="${d * scale}" height="${h * scale}"
          fill="#E8F1FF" stroke="#2563EB" stroke-width="1.2"/>
        ${d * scale > 30 ? `<text x="${X(e.yM! + d / 2)}" y="${Y(base + h) - 5}" font-size="8.5" fill="#2563EB" text-anchor="middle">${esc(refOf(e))}</text>` : ""}`;
    }
    // Person for scale in the widest cut room on this floor.
    const widest = [...rooms].sort((a, c) => c.length - a.length)[0];
    if (widest) body += personFigure(X(widest.y + widest.length * 0.78), Y(base), scale);
    body += `<line x1="${X(b.y1) + 16}" y1="${Y(base)}" x2="${X(b.y1) + 52}" y2="${Y(base)}" stroke="#2563EB" stroke-dasharray="5 4"/>
      <text x="${X(b.y1) + 58}" y="${Y(base) + 4}" font-size="11" fill="#2563EB">${esc(floorName(floor))} +${base.toFixed(2)}</text>`;
  });

  // Openings the cut passes through, drawn in the wall they sit in.
  const cutOpenings = elements.filter((e) => (e.elementType === "Door" || e.elementType === "Window")
    && e.xM != null && e.widthM && o.cutX >= e.xM && o.cutX <= e.xM + e.widthM);
  for (const e of cutOpenings) {
    const face = openingFace(e, b);
    const wallY = face === "front" ? b.y1 : face === "rear" ? b.y0 : (e.yM ?? b.y0);
    const sill = sillOf(e, fh), head = sill + (e.heightM ?? 1.5);
    body += `<rect x="${X(wallY) - 5}" y="${Y(head)}" width="10" height="${(head - sill) * scale}"
        fill="${e.elementType === "Window" ? "#BFD9E8" : "#8A6A45"}" stroke="#2563EB" stroke-width="1.4"/>
      <text x="${X(wallY) + (face === "rear" ? -10 : 10)}" y="${Y((sill + head) / 2) + 4}" font-size="10" font-weight="700"
        fill="#2563EB" text-anchor="${face === "rear" ? "end" : "start"}">${esc(refOf(e))} ${(e.widthM ?? 0).toFixed(1)}×${(e.heightM ?? 0).toFixed(1)}</text>`;
  }

  const eavesZ = floors.length * fh, midY = (b.y0 + b.y1) / 2;
  if (o.roof === "pitched")
    body += `<polygon points="${X(b.y0 - eaves)},${Y(eavesZ)} ${X(midY)},${Y(eavesZ + rise)} ${X(b.y1 + eaves)},${Y(eavesZ)}"
      fill="#fff" stroke="#102A56" stroke-width="2.4"/>
      <line x1="${X(b.y0)}" y1="${Y(eavesZ)}" x2="${X(b.y1)}" y2="${Y(eavesZ)}" stroke="#102A56" stroke-width="1.2" stroke-dasharray="5 4"/>`;
  else if (o.roof === "mono")
    body += `<polygon points="${X(b.y0 - eaves)},${Y(eavesZ + rise)} ${X(b.y1 + eaves)},${Y(eavesZ)} ${X(b.y1 + eaves)},${Y(eavesZ - 0.18)} ${X(b.y0 - eaves)},${Y(eavesZ + rise - 0.18)}"
      fill="#fff" stroke="#102A56" stroke-width="2.4"/>`;
  else
    body += `<rect x="${X(b.y0)}" y="${Y(eavesZ + rise)}" width="${depthM * scale}" height="${rise * scale}" fill="#DCE6F2" stroke="#102A56" stroke-width="2.2"/>
      <text x="${X(midY)}" y="${Y(eavesZ + rise) - 8}" font-size="11" fill="#526985" text-anchor="middle">PARAPET</text>`;
  body += `<text x="${X(b.y1) + 58}" y="${Y(eavesZ + rise) + 4}" font-size="11" fill="#2563EB">${o.roof === "flat" ? "Parapet" : "Ridge"} +${(eavesZ + rise).toFixed(2)}</text>
    <line x1="${X(b.y1) + 16}" y1="${Y(eavesZ + rise)}" x2="${X(b.y1) + 52}" y2="${Y(eavesZ + rise)}" stroke="#2563EB" stroke-dasharray="5 4"/>`;
  body += dimension(X(b.y0), groundY + 52, X(b.y1), groundY + 52, `${depthM.toFixed(2)} m rear → front`);
  floors.forEach((_, i) => {
    body += dimension(X(b.y0) - 40, Y((i + 1) * fh), X(b.y0) - 40, Y(i * fh), fh.toFixed(2), true);
  });
  body += dimension(X(b.y0) - 74, Y(totalH), X(b.y0) - 74, Y(0), `${totalH.toFixed(2)} m`, true);
  body += `<text x="110" y="56" font-size="13" fill="#526985">Cut ${o.cutX.toFixed(1)} m from the left wall${cutOpenings.length ? ` · through ${cutOpenings.map(refOf).join(", ")}` : " · through no recorded opening"} · slabs shown solid, structure by the engineer · person 1.75 m for scale</text>`;
  return frame(W, H, body + titleBlock(data, s, o.revision, W, H, "1:100 @ A3", o.statusLabel));
}


function massingSvg(data: Detail, o: Omit<Opts, "cutX" | "revision"> & { palette: typeof PALETTES[number]; angle: number }): string {
  const W = 1100, H = 620;
  const { bounds: b, floors, fh, rise, palette: pal } = o;
  const a = (o.angle * Math.PI) / 180;
  const cosA = Math.cos(a), sinA = Math.sin(a);
  const widthM = b.x1 - b.x0, depthM = b.y1 - b.y0;
  const buildingH = floors.length * fh + rise;
  const scale = Math.min(
    700 / Math.max(1, widthM * cosA + depthM * sinA),
    400 / Math.max(1, buildingH + (widthM * sinA + depthM * cosA) * 0.42),
  );
  const ox = W / 2 - ((widthM * cosA - depthM * sinA) * scale) / 2;
  const oy = 86 + buildingH * scale;
  // Isometric-ish projection: x runs right and down, y runs left and down.
  const P = (x: number, y: number, z: number): [number, number] => [
    ox + ((x - b.x0) * cosA - (y - b.y0) * sinA) * scale,
    oy + ((x - b.x0) * sinA + (y - b.y0) * cosA) * scale * 0.42 - z * scale,
  ];
  const poly = (pts: [number, number][], fill: string, extra = "") =>
    `<polygon points="${pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")}" fill="${fill}" ${extra}/>`;
  let body = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#16283c"/><stop offset="0.62" stop-color="#3d5468"/><stop offset="1" stop-color="#8a7a5c"/>
    </linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    <circle cx="${W - 170}" cy="96" r="34" fill="#f4d9a0" opacity="0.9"/>
    <circle cx="${W - 170}" cy="96" r="62" fill="#f4d9a0" opacity="0.18"/>`;
  const pad = Math.max(3, widthM * 0.35);
  body += poly([P(b.x0 - pad, b.y0 - pad, 0), P(b.x1 + pad, b.y0 - pad, 0), P(b.x1 + pad, b.y1 + pad, 0), P(b.x0 - pad, b.y1 + pad, 0)], pal.ground);
  // Shadow, thrown away from the sun in the top right.
  const sh = (floors.length * fh + rise) * 0.55;
  body += poly([
    P(b.x0 - sh * 0.5, b.y0 + sh * 0.35, 0), P(b.x1 - sh * 0.5, b.y0 + sh * 0.35, 0),
    P(b.x1, b.y1, 0), P(b.x0, b.y1, 0),
  ], "#00000055");
  // Access strip along the front.
  body += poly([P(b.x0 - pad, b.y0 - pad, 0), P(b.x1 + pad, b.y0 - pad, 0), P(b.x1 + pad, b.y0 - pad + 1.6, 0), P(b.x0 - pad, b.y0 - pad + 1.6, 0)], "#4c5560");

  const sorted = [...data.rooms].sort((r1, r2) =>
    (r1.floor - r2.floor) || ((r2.y + r2.length) - (r1.y + r1.length)) || (r1.x - r2.x));
  floors.forEach((floor, i) => {
    const base = i * fh, top = base + fh;
    for (const r of sorted.filter((x) => x.floor === floor)) {
      const front = r.y <= b.y0 + 0.2, side = r.x + r.width >= b.x1 - 0.2;
      body += poly([P(r.x, r.y, base), P(r.x + r.width, r.y, base), P(r.x + r.width, r.y, top), P(r.x, r.y, top)],
        pal.wall, 'stroke="#00000022"');
      body += poly([P(r.x + r.width, r.y, base), P(r.x + r.width, r.y + r.length, base), P(r.x + r.width, r.y + r.length, top), P(r.x + r.width, r.y, top)],
        pal.shade, 'stroke="#00000022"');
      // Floor slab edge, the line that makes massing read as a building.
      body += poly([P(r.x, r.y, top - 0.18), P(r.x + r.width, r.y, top - 0.18), P(r.x + r.width, r.y, top), P(r.x, r.y, top)], pal.accent);
      if (front) {
        const bays = Math.max(1, Math.round(r.width / 1.6));
        for (let k = 0; k < bays; k++) {
          const wx = r.x + (r.width / bays) * (k + 0.22), ww = (r.width / bays) * 0.56;
          body += poly([P(wx, r.y - 0.01, base + 0.9), P(wx + ww, r.y - 0.01, base + 0.9),
            P(wx + ww, r.y - 0.01, top - 0.55), P(wx, r.y - 0.01, top - 0.55)], "#1d2f3f", 'stroke="#0e1a26"');
          body += poly([P(wx, r.y - 0.02, base + 0.9), P(wx + ww * 0.35, r.y - 0.02, base + 0.9),
            P(wx + ww * 0.7, r.y - 0.02, top - 0.55), P(wx + ww * 0.35, r.y - 0.02, top - 0.55)], "#3B82F655");
        }
      }
      if (side) {
        const bays = Math.max(1, Math.round(r.length / 1.8));
        for (let k = 0; k < bays; k++) {
          const wy = r.y + (r.length / bays) * (k + 0.25), wl = (r.length / bays) * 0.5;
          body += poly([P(r.x + r.width + 0.01, wy, base + 0.9), P(r.x + r.width + 0.01, wy + wl, base + 0.9),
            P(r.x + r.width + 0.01, wy + wl, top - 0.55), P(r.x + r.width + 0.01, wy, top - 0.55)], "#16242f");
        }
      }
    }
  });
  const eaves = floors.length * fh, oh = 0.7;
  if (o.roof === "flat") {
    body += poly([P(b.x0, b.y0, eaves + rise), P(b.x1, b.y0, eaves + rise), P(b.x1, b.y1, eaves + rise), P(b.x0, b.y1, eaves + rise)], pal.roof);
    body += poly([P(b.x0, b.y0, eaves), P(b.x1, b.y0, eaves), P(b.x1, b.y0, eaves + rise), P(b.x0, b.y0, eaves + rise)], pal.wall);
    body += poly([P(b.x1, b.y0, eaves), P(b.x1, b.y1, eaves), P(b.x1, b.y1, eaves + rise), P(b.x1, b.y0, eaves + rise)], pal.shade);
  } else if (o.roof === "mono") {
    body += poly([P(b.x0 - oh, b.y0 - oh, eaves + 0.2), P(b.x1 + oh, b.y0 - oh, eaves + 0.2),
      P(b.x1 + oh, b.y1 + oh, eaves + rise), P(b.x0 - oh, b.y1 + oh, eaves + rise)], pal.roof, 'stroke="#00000033"');
  } else {
    const midY = (b.y0 + b.y1) / 2;
    body += poly([P(b.x0 - oh, midY, eaves + rise), P(b.x1 + oh, midY, eaves + rise), P(b.x1 + oh, b.y1 + oh, eaves), P(b.x0 - oh, b.y1 + oh, eaves)], "#00000030");
    body += poly([P(b.x0 - oh, b.y0 - oh, eaves), P(b.x1 + oh, b.y0 - oh, eaves), P(b.x1 + oh, midY, eaves + rise), P(b.x0 - oh, midY, eaves + rise)], pal.roof, 'stroke="#00000033"');
    body += poly([P(b.x1 + oh, b.y0 - oh, eaves), P(b.x1 + oh, b.y1 + oh, eaves), P(b.x1 + oh, midY, eaves + rise)], pal.shade);
    const [rx1, ry1] = P(b.x0 - oh, midY, eaves + rise), [rx2, ry2] = P(b.x1 + oh, midY, eaves + rise);
    body += `<line x1="${rx1}" y1="${ry1}" x2="${rx2}" y2="${ry2}" stroke="${pal.accent}" stroke-width="3"/>`;
  }
  // Trees for scale — a person-height reference matters more than detail.
  const trees: [number, number, number][] = [
    [b.x0 - pad * 0.55, b.y0 + depthM * 0.2, 6], [b.x1 + pad * 0.5, b.y0 + depthM * 0.75, 7.5],
    [b.x0 - pad * 0.3, b.y1 + pad * 0.4, 5], [b.x1 + pad * 0.65, b.y0 - pad * 0.2, 5.5],
  ];
  for (const [tx, ty, th] of trees) {
    const [x, y] = P(tx, ty, 0);
    const h = th * scale;
    body += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - h * 0.45}" stroke="#3a2c1e" stroke-width="4"/>
      <circle cx="${x}" cy="${y - h * 0.72}" r="${h * 0.3}" fill="#33503a"/>
      <circle cx="${x - h * 0.16}" cy="${y - h * 0.58}" r="${h * 0.2}" fill="#3f6247"/>
      <circle cx="${x + h * 0.15}" cy="${y - h * 0.86}" r="${h * 0.18}" fill="#2a4531"/>`;
  }
  const [px, py] = P(b.x0 + widthM * 0.12, b.y0 - pad * 0.45, 0);
  const ph = 1.75 * scale;
  body += `<g stroke="#0A1F42" stroke-width="3" stroke-linecap="round">
      <line x1="${px}" y1="${py - ph * 0.82}" x2="${px}" y2="${py - ph * 0.45}"/>
      <line x1="${px}" y1="${py - ph * 0.45}" x2="${px - ph * 0.12}" y2="${py}"/>
      <line x1="${px}" y1="${py - ph * 0.45}" x2="${px + ph * 0.12}" y2="${py}"/></g>
    <circle cx="${px}" cy="${py - ph * 0.92}" r="${Math.max(3, ph * 0.09)}" fill="#0A1F42"/>`;
  body += `<g font-family="Archivo, Arial, sans-serif">
    <text x="36" y="${H - 44}" font-size="19" font-weight="700" fill="#ffffff">${esc(data.project!.name)}</text>
    <text x="36" y="${H - 22}" font-size="12" fill="#c8d4e2">${esc(pal.name)} · massing from the Studio model, ${data.today} · openings indicative, not a render</text>
  </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="display:block">${body}</svg>`;
}


function downloadPdfPack(
  data: Detail,
  sheets: { id: string; no: string; title: string }[],
  revision: string,
  statusLabel: string,
  authority: string,
  floorHeight: number,
  roofRise: number,
  elements: Element[] = [],
  roofForm: "pitched" | "flat" | "mono" = "pitched",
  cutX = 0,
) {
  const p = data.project!;
  const pdf = new PdfBuilder(true);
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const block = (sheet: { no: string; title: string }) => pdf.titleBlock([
    ["Project", p.name], ["Drawing", `${sheet.no} — ${sheet.title}`],
    ["Revision", revision || "P01"], ["Date", date],
    ["Scale", "From Studio model — verify before construction"], ["Status", statusLabel],
  ], statusLabel);
  const floors = [...new Set(data.rooms.map((r) => r.floor))].sort((a, b) => a - b);
  // Presentation / cover sheet
  pdf.frame();
  pdf.text(56, 84, "ARCHSPHERE", 13, true, 0.35);
  pdf.text(56, 130, p.name.slice(0, 52), 26, true, 0.08);
  pdf.text(56, 158, `${p.type}${placeLabel(p.location, p.country) ? ` · ${placeLabel(p.location, p.country)}` : ""}`, 12, false, 0.35);
  pdf.text(56, 184, `Drawing pack · revision ${revision || "P01"} · ${statusLabel} · ${date}`, 12, false, 0.35);
  let cy = pdf.paragraph(56, 224,
    `Modelled area ${gfaOf(data.rooms).toFixed(0)} m2 across ${floors.length} level(s), ${data.rooms.length} spaces, ` +
    `${elements.length} placed elements. Sheets: ${sheets.map((x) => `${x.no} ${x.title}`).join("; ")}; ` +
    "A-401 schedules; A-501 preliminary quantities.",
    104, 11, 16, 0.25);
  cy = pdf.paragraph(56, cy + 12,
    "Technical notes: dimensions are taken from the Studio room/element model at this revision and must be " +
    "verified on site before construction. Openings shown are the doors and windows actually placed on the " +
    "plan. Structure, services, fire strategy and construction details come from the responsible " +
    "professionals' coordinated design. Conceptual or preliminary sheets are never construction-ready, and " +
    `approval can only be granted by a named authorised professional on the project record. Register authority for this pack: ${authority}`,
    104, 10.5, 15, 0.3);
  pdf.paragraph(56, cy + 12,
    "Legend: room fills follow space type; precision blue marks doors, soft blue marks windows, red marks structure. " +
    "Dashed lines mark the buildable envelope after setbacks where recorded.",
    104, 10.5, 15, 0.3);
  block({ no: "A-000", title: "Presentation sheet" });
  const x0 = Math.min(...data.rooms.map((r) => r.x));
  const y0 = Math.min(...data.rooms.map((r) => r.y));
  const x1 = Math.max(...data.rooms.map((r) => r.x + r.width));
  const y1 = Math.max(...data.rooms.map((r) => r.y + r.length));
  const width = Math.max(1, x1 - x0), length = Math.max(1, y1 - y0);

  floors.forEach((floor) => {
    pdf.newPage(true);
    pdf.frame();
    const sheet = sheets.find((x) => x.id === `plan-${floor}`) ?? { no: `A-10${floor + 1}`, title: `${floorName(floor)} floor plan` };
    pdf.text(48, 58, sheet.title, 16, true, 0.1);
    const scale = Math.min(560 / width, 380 / length);
    const ox = 70, oy = 92;
    pdf.rect(ox, oy, width * scale, length * scale, 1.6, 0.1);
    for (const r of data.rooms.filter((x) => x.floor === floor)) {
      pdf.rect(ox + (r.x - x0) * scale, oy + (r.y - y0) * scale, r.width * scale, r.length * scale, 0.8, 0.3, 0.94);
      pdf.text(ox + (r.x - x0 + r.width / 2) * scale - r.name.length * 2.4,
        oy + (r.y - y0 + r.length / 2) * scale, r.name, 8.5, true, 0.12);
      pdf.text(ox + (r.x - x0 + r.width / 2) * scale - 28,
        oy + (r.y - y0 + r.length / 2) * scale + 13,
        `${r.width.toFixed(1)} x ${r.length.toFixed(1)} m`, 7.5, false, 0.4);
    }
    for (const e of elements.filter((x) => x.level === floor && x.xM != null && x.yM != null)) {
      pdf.rect(ox + (e.xM! - x0) * scale, oy + (e.yM! - y0) * scale,
        Math.max(3, (e.widthM ?? 0.6) * scale), Math.max(3, (e.depthM ?? 0.6) * scale),
        0.9, e.elementType === "Door" ? 0.45 : 0.2, e.elementType === "Window" ? 0.75 : 0.88);
    }
    pdf.text(ox, oy + length * scale + 24,
      `Overall ${width.toFixed(1)} m x ${length.toFixed(1)} m · revision ${revision || "P01"} · scale approx 1:${Math.max(20, Math.round(2835 / scale / 10) * 10)} at A4 (verify dimensions, do not scale off paper)`,
      9, false, 0.4);
    pdf.text(ox, oy + length * scale + 40,
      "Legend: furniture symbols, doors and windows are the placed elements from the model, labelled by reference. Verify all dimensions on site.",
      8.5, false, 0.45);
    block(sheet);
  });

  // Site plan from the recorded plot, where one exists
  pdf.newPage(true).frame();
  pdf.text(48, 58, "Site plan", 16, true, 0.1);
  const site = data.site;
  if (site?.plotWidth && site?.plotLength) {
    const sScale = Math.min(520 / site.plotWidth, 380 / site.plotLength);
    const sox = 70, soy = 92;
    pdf.rect(sox, soy, site.plotWidth * sScale, site.plotLength * sScale, 1.4, 0.15, 0.96);
    const sf = site.setbackFront ?? 0, ss = site.setbackSide ?? 0, sr = site.setbackRear ?? 0;
    if (sf || ss || sr)
      pdf.rect(sox + ss * sScale, soy + sr * sScale,
        Math.max(4, (site.plotWidth - ss * 2) * sScale), Math.max(4, (site.plotLength - sf - sr) * sScale), 0.9, 0.45);
    for (const r of data.rooms.filter((x) => x.floor === floors[0]))
      pdf.rect(sox + r.x * sScale, soy + r.y * sScale, r.width * sScale, r.length * sScale, 1, 0.1, 0.82);
    pdf.text(sox, soy + site.plotLength * sScale + 24,
      `Plot ${site.plotWidth} x ${site.plotLength} m${site.orientation ? ` · frontage faces ${site.orientation}` : ""} · setbacks F ${sf} / S ${ss} / R ${sr} m${site.accessRoad ? ` · access: ${site.accessRoad}` : ""}`,
      9, false, 0.4);
    pdf.text(sox, soy + site.plotLength * sScale + 40,
      "Footprint is the ground-floor model; inner rectangle is the buildable envelope after recorded setbacks.",
      8.5, false, 0.45);
  } else {
    pdf.paragraph(56, 110,
      "No plot dimensions are recorded for this project yet, so no site plan can be drawn honestly. " +
      "Record the plot, setbacks, orientation and access road in Site and this sheet will draw itself from that record.",
      100, 11, 16, 0.3);
  }
  block(sheets.find((x) => x.id === "site") ?? { no: "A-001", title: "Site plan" });

  // Roof plan page (A-110): outline, ridge/fall from the recorded form.
  pdf.newPage(true).frame();
  pdf.text(48, 58, "Roof plan", 16, true, 0.1);
  {
    const rScale = Math.min(560 / width, 340 / length);
    const rox = 70, roy = 92;
    pdf.rect(rox, roy, width * rScale, length * rScale, 1.6, 0.1, 0.92);
    pdf.rect(rox + 6, roy + 6, width * rScale - 12, length * rScale - 12, 0.8, 0.35);
    if (roofForm === "pitched") {
      pdf.line(rox, roy + (length * rScale) / 2, rox + width * rScale, roy + (length * rScale) / 2, 1.6, 0.1);
      pdf.text(rox + width * rScale / 2 - 90, roy + (length * rScale) / 2 - 10,
        `Ridge +${(floors.length * floorHeight + roofRise).toFixed(2)} - rise ${roofRise.toFixed(2)} m`, 10, true, 0.15);
    } else if (roofForm === "mono") {
      pdf.line(rox, roy + length * rScale, rox + width * rScale, roy + length * rScale, 1.6, 0.1);
      pdf.text(rox + 8, roy + length * rScale - 10, "High edge - fall to front gutter", 10, true, 0.15);
    } else {
      pdf.text(rox + 8, roy + (length * rScale) / 2, "Flat deck inside parapet - falls and outlets to confirm", 10, true, 0.15);
    }
    const roofEl = elements.find((e) => e.elementType === "Roof");
    pdf.text(rox, roy + length * rScale + 24,
      `${width.toFixed(1)} x ${length.toFixed(1)} m footprint - ${roofForm} roof${roofEl ? ` - ${roofEl.reference || roofEl.name} ${roofEl.material}` : " - no roof element recorded"}`,
      9, false, 0.4);
  }
  block(sheets.find((x) => x.id === "roof") ?? { no: "A-110", title: "Roof plan" });

  pdf.newPage(true).frame();
  pdf.text(48, 58, "Elevations & section", 16, true, 0.1);
  const height = floors.length * floorHeight + roofRise;
  const pdfBounds = { x0, y0, x1, y1 };
  ([["Front elevation A-201", width, "front"], ["Side elevation A-202", length, "side"], ["Rear elevation A-203", width, "rear"]] as [string, number, Face][])
    .forEach(([label, w, face], i) => {
      const ox = 56 + i * 255, oy = 150, scale = 200 / Math.max(w, 8);
      const h = Math.min(250, height * scale * 1.6);
      pdf.text(ox, 104, label, 11, true, 0.15);
      pdf.rect(ox, oy + 26, w * scale, h - 26, 1.1, 0.15, 0.95);
      if (roofForm === "pitched" && face === "side") {
        pdf.line(ox - 8, oy + 26, ox + (w * scale) / 2, oy - 12, 1.1, 0.15);
        pdf.line(ox + (w * scale) / 2, oy - 12, ox + w * scale + 8, oy + 26, 1.1, 0.15);
      } else {
        pdf.rect(ox - 6, oy - 12, w * scale + 12, 38, 1.1, 0.15, 0.85);
      }
      pdf.line(ox - 8, oy + h, ox + w * scale + 8, oy + h, 0.8, 0.4);
      // Recorded openings on this face, at recorded position/size.
      const faceEls = elements.filter((e) => (e.elementType === "Door" || e.elementType === "Window")
        && openingFace(e, pdfBounds) === face);
      const zScale = (h - 26) / Math.max(height, 1);
      for (const e of faceEls) {
        const from = face === "side" ? (e.yM! - y0) : (e.xM! - x0);
        const sill = sillOf(e, floorHeight);
        pdf.rect(ox + from * scale, oy + h - (sill + (e.heightM ?? 1.5)) * zScale,
          Math.max(3, (e.widthM ?? 0.6) * scale), Math.max(3, (e.heightM ?? 1.5) * zScale),
          0.9, 0.2, e.elementType === "Window" ? 0.8 : 0.6);
      }
      pdf.paragraph(ox, oy + h + 18, faceEls.length
        ? `Openings drawn: ${faceEls.map((e) => `${e.reference || e.name} ${(e.widthM ?? 0).toFixed(1)}x${(e.heightM ?? 0).toFixed(1)}`).join(", ")}`
        : "No openings recorded on this face - none invented.", 42, 8.5, 12, 0.4);
    });
  pdf.text(56, 452, `Section A-A (cut ${cutX.toFixed(1)} m from the left wall)`, 11, true, 0.15);
  pdf.rect(56, 470, 420, Math.min(70, floors.length * 30), 1, 0.15, 0.96);
  pdf.line(48, 470, 266, 444, 1, 0.15);
  pdf.line(266, 444, 484, 470, 1, 0.15);
  pdf.paragraph(500, 462,
    `Ceiling height ${(floorHeight - 0.15).toFixed(2)} m (floor-to-floor ${floorHeight.toFixed(2)} m less slab zone); ` +
    "furniture silhouettes and a 1.75 m person for scale are on the A-301 sheet. Structure, services, fire strategy " +
    "and construction details must come from the responsible professionals' coordinated design.",
    58, 9.5, 14, 0.3);
  block(sheets.find((x) => x.id === "elev-front") ?? { no: "A-201", title: "Elevations & section" });

  pdf.newPage(true).frame();
  pdf.text(48, 58, "Room schedule & project summary", 16, true, 0.1);
  let y = 96;
  for (const r of data.rooms) {
    pdf.text(56, y, `${r.name} · ${floorName(r.floor)}`, 9.5, false, 0.2);
    pdf.text(430, y, `${r.width.toFixed(1)} x ${r.length.toFixed(1)} m · ${(r.width * r.length).toFixed(1)} m2 · ${r.wallThicknessMm}mm walls`, 9, false, 0.35);
    y += 15;
    if (y > 500) { block({ no: "A-401", title: "Room schedule" }); pdf.newPage(true).frame(); y = 72; }
  }
  y += 12;
  const sched = (title: string, list: Element[]) => {
    pdf.text(56, y, `${title} (${list.length})`, 11, true, 0.15); y += 16;
    if (!list.length) { pdf.text(56, y, "None placed on the model.", 9, false, 0.4); y += 15; }
    for (const e of list) {
      pdf.text(56, y, `${e.name} · ${floorName(e.level)}${e.material ? ` · ${e.material}` : ""}`, 9.5, false, 0.2);
      pdf.text(500, y, e.widthM ? `${Math.round(e.widthM * 1000)} x ${e.heightM ? Math.round(e.heightM * 1000) : "-"} mm` : "size not recorded", 9, false, 0.35);
      y += 15;
      if (y > 500) { block({ no: "A-401", title: "Schedules" }); pdf.newPage(true).frame(); y = 72; }
    }
    y += 8;
  };
  sched("Door schedule", elements.filter((e) => e.elementType === "Door"));
  sched("Window schedule", elements.filter((e) => e.elementType === "Window"));
  sched("Furniture schedule", elements.filter((e) => FURNITURE_TYPES.has(e.elementType)));
  sched("Fixtures, stairs & equipment", elements.filter((e) => e.elementType !== "Door" && e.elementType !== "Window" && !FURNITURE_TYPES.has(e.elementType)));
  pdf.paragraph(56, y,
    `${p.name} · ${p.type}${placeLabel(p.location, p.country) ? ` · ${placeLabel(p.location, p.country)}` : ""}. ` +
    `Modelled area ${gfaOf(data.rooms).toFixed(0)} m2 across ${floors.length} level(s). ` +
    "Schedules above are measured from the elements placed on the Studio plan at this revision. Preliminary quantities live in the BOQ in Build; nothing on this sheet is invented.",
    104, 10, 15, 0.3);
  block({ no: "A-401", title: "Room schedule & summary" });

  pdf.newPage(true).frame();
  pdf.text(48, 58, "Material schedule & preliminary quantities", 16, true, 0.1);
  let qy = 96;
  const finishes = new Map<string, number>();
  for (const r of data.rooms) if (r.finish) finishes.set(r.finish, (finishes.get(r.finish) ?? 0) + r.width * r.length);
  const materials = new Map<string, number>();
  for (const e of elements) if (e.material) materials.set(e.material, (materials.get(e.material) ?? 0) + 1);
  pdf.text(56, qy, "Material / finish schedule", 11, true, 0.15); qy += 18;
  if (!finishes.size && !materials.size) { pdf.text(56, qy, "No finishes or element materials recorded yet.", 9.5, false, 0.4); qy += 16; }
  for (const [finish, area] of finishes) {
    pdf.text(56, qy, `${finish} (floor finish)`, 9.5, false, 0.2);
    pdf.text(500, qy, `${area.toFixed(1)} m2`, 9, false, 0.35); qy += 15;
  }
  for (const [material, count] of materials) {
    pdf.text(56, qy, material, 9.5, false, 0.2);
    pdf.text(500, qy, `${count} element${count === 1 ? "" : "s"}`, 9, false, 0.35); qy += 15;
  }
  qy += 12;
  pdf.text(56, qy, "Preliminary quantity schedule (measured from the model, unpriced)", 11, true, 0.15); qy += 18;
  for (const line of takeoff(data, floorHeight)) {
    pdf.text(56, qy, `${line.section} — ${line.description}`.slice(0, 86), 9.5, false, 0.2);
    pdf.text(640, qy, `${line.quantity.toLocaleString()} ${line.unit}`, 9, false, 0.35);
    qy += 15;
    if (qy > 500) { block({ no: "A-501", title: "Preliminary quantities" }); pdf.newPage(true).frame(); qy = 72; }
  }
  pdf.paragraph(56, qy + 8,
    "Preliminary quantities only: wall measures count shared walls once and do not deduct openings. " +
    "A quantity surveyor must verify against detailed drawings; prices come from recorded quotations in Build, never from this sheet.",
    104, 9.5, 14, 0.35);
  block({ no: "A-501", title: "Material schedule & preliminary quantities" });
  pdf.download(`${slugName(p.name)}-drawing-pack-${revision || "P01"}.pdf`);
}
