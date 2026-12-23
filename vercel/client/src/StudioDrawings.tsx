import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { floorName, roomColor } from "./data";
import { gfaOf, takeoff, type Detail, type Room } from "./analysis";
import { Empty, ErrorLine, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn, FIELDS } from "./ui";
import { OpsHeading, selectCls, useOpsInvalidate } from "./ops";
import { downloadFile, slugName, useTools, type Element } from "./tools";
import { PdfBuilder } from "./pdf";

/**
 * Documentation and visualisation straight from the Studio model: plans,
 * elevations and a section as proper sheets with title blocks that can be
 * issued into the revision register, plus a shaded massing view in
 * material palettes. Everything drawn here is geometry the model actually
 * holds — no invented windows, no fake render.
 */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function StudioDrawings({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const refresh = useOpsInvalidate(p.id, invalidate);
  const tools = useTools(p.id);
  const elements = tools.data?.elements ?? [];
  const floors = [...new Set(data.rooms.map((r) => r.floor))].sort((a, b) => a - b);
  const [sheet, setSheet] = useState("plan-0");
  const [floorHeight, setFloorHeight] = useState("3.2");
  const [roof, setRoof] = useState<"pitched" | "flat" | "mono">("pitched");
  const [roofRise, setRoofRise] = useState("1.8");
  const [cut, setCut] = useState("");
  const [revision, setRevision] = useState("P01");
  const [status, setStatus] = useState<"draft" | "for_review" | "issued">("for_review");
  const [checkedBy, setCheckedBy] = useState("");
  const [palette, setPalette] = useState(0);
  const [angle, setAngle] = useState(35);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const sheets = [
    ...floors.map((f) => ({ id: `plan-${f}`, no: `A-10${f + 1}`, title: `${floorName(f)} floor plan` })),
    { id: "elev-front", no: "A-201", title: "Front elevation" },
    { id: "elev-side", no: "A-202", title: "Side elevation" },
    { id: "elev-rear", no: "A-203", title: "Rear elevation" },
    { id: "section", no: "A-301", title: "Section A–A" },
    { id: "site", no: "A-001", title: "Site plan" },
  ];
  const current = sheets.find((s) => s.id === sheet) ?? sheets[0];
  const fh = Number(floorHeight) || 3.2;
  const rise = roof === "flat" ? 0.45 : Number(roofRise) || 1.8;
  const bounds = useMemo(() => {
    if (!data.rooms.length) return { x0: 0, y0: 0, x1: 10, y1: 10 };
    return {
      x0: Math.min(...data.rooms.map((r) => r.x)), y0: Math.min(...data.rooms.map((r) => r.y)),
      x1: Math.max(...data.rooms.map((r) => r.x + r.width)), y1: Math.max(...data.rooms.map((r) => r.y + r.length)),
    };
  }, [data.rooms]);
  const cutY = cut === "" ? (bounds.y0 + bounds.y1) / 2 : Number(cut);

  const svg = current && data.rooms.length
    ? sheetSvg(data, current, { fh, rise, roof, cutY, bounds, floors, revision })
    : "";
  const viz = data.rooms.length
    ? massingSvg(data, { fh, rise, roof, bounds, floors, palette: PALETTES[palette]!, angle })
    : "";

  const issue = useMutation({
    mutationFn: () => api.saveRevision({
      projectId: p.id, division: "studio", kind: "drawing",
      title: current!.title, reference: current!.no, revision: revision.trim() || "P01",
      status, checkedBy: checkedBy.trim(),
      notes: `Generated from the Studio model on ${data.today} — ${data.rooms.length} rooms, ${gfaOf(data.rooms).toFixed(0)} m², floor height ${fh}m, ${roof} roof. Concept documentation: openings, structure and details come from the architect's CAD/BIM set.`,
    }),
    onSuccess: () => setMessage(`${current!.no} ${revision} recorded in the revision register as ${status.replace("_", " ")}. Issuing a newer revision will supersede this one visibly.`),
    onError: (e) => setError(errMsg(e, "Couldn't record the sheet.")),
    onSettled: refresh,
  });

  if (!data.rooms.length) {
    return (
      <div id="studio-sheets" className="scroll-mt-3">
        <OpsHeading code="03 STUDIO · DOCUMENTATION & VISUALISATION"
          title="Sheets and massing, from the same model"
          sub="Draw the plan above and this workspace generates the drawing set and the shaded massing view from it — no redrawing, no second copy to keep in sync." />
        <Empty title="No model to document yet">Add rooms or apply a concept layout, then come back. The sheets appear immediately.</Empty>
      </div>
    );
  }

  return (
    <div id="studio-sheets" className="scroll-mt-3">
      <OpsHeading code="03 STUDIO · DOCUMENTATION & VISUALISATION"
        title="Sheets and massing, from the same model"
        sub="Plans with dimensions and areas, front/rear/side elevations, a section cut where you choose, and a site plan showing the envelope — each with a title block, drawing number and revision, each issuable into the revision register. Door, window and material schedules below come from the elements placed on the plan; anything not modelled is not invented." />

      <div className="mt-5 grid gap-3 sm:grid-cols-4">
        <Field label="Floor to floor (m)"><input type="number" step="0.1" value={floorHeight} onChange={(e) => setFloorHeight(e.target.value)} className={inputCls} /></Field>
        <Field label="Roof">
          <select value={roof} onChange={(e) => setRoof(e.target.value as typeof roof)} className={selectCls}>
            <option value="pitched">Pitched</option><option value="mono">Mono-pitch</option><option value="flat">Flat with parapet</option>
          </select>
        </Field>
        <Field label="Roof rise (m)"><input type="number" step="0.1" value={roofRise} onChange={(e) => setRoofRise(e.target.value)} className={inputCls} disabled={roof === "flat"} /></Field>
        <Field label={`Section cut (m from front, 0–${(bounds.y1 - bounds.y0).toFixed(1)})`}>
          <input type="number" step="0.5" value={cut} placeholder={cutY.toFixed(1)} onChange={(e) => setCut(e.target.value)} className={inputCls} />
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

      <div className="mt-4 overflow-hidden rounded-xl border border-[var(--border)] bg-white"
        role="img" aria-label={`${current?.title} generated from the Studio model`}
        dangerouslySetInnerHTML={{ __html: svg }} />

      <div className="mt-4 grid gap-3 sm:grid-cols-5">
        <Field label="Revision"><input value={revision} {...FIELDS.saveRevision.revision} onChange={(e) => setRevision(e.target.value)} className={inputCls} /></Field>
        <Field label={status === "issued" ? "Checked by (required to issue)" : "Checked by"}>
          <input value={checkedBy} {...FIELDS.saveRevision.checkedBy} onChange={(e) => setCheckedBy(e.target.value)}
            placeholder="Named checker" className={inputCls} />
        </Field>
        <Field label="Issue status">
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
          <button type="button" className={ghostBtn} onClick={() => downloadPdfPack(data, sheets, revision, status, fh, rise, elements)}>
            Download PDF drawing pack
          </button>
          <button type="button" className={ghostBtn} onClick={() => {
            for (const s of sheets)
              downloadFile(`${slugName(p.name)}-${s.no}-${slugName(s.title)}.svg`,
                sheetSvg(data, s, { fh, rise, roof, cutY, bounds, floors, revision }), "image/svg+xml");
          }}>
            Download the whole set ({sheets.length})
          </button>
        </div>
      </div>
      <ErrorLine error={error} />
      {message && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{message}</p>}

      <SchedulesPanel data={data} elements={elements} revision={revision} />

      <Panel className="mt-8" title="Shaded massing & material direction"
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
              className="mt-2 w-full accent-[var(--bronze)]" aria-label="View angle" />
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

function SchedulesPanel({ data, elements, revision }: { data: Detail; elements: Element[]; revision: string }) {
  const doors = elements.filter((e) => e.elementType === "Door");
  const windows = elements.filter((e) => e.elementType === "Window");
  const others = elements.filter((e) => e.elementType !== "Door" && e.elementType !== "Window");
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
              <span className="min-w-0 flex-1 break-words font-medium">{e.name}</span>
              <span className="font-mono text-xs text-[var(--dim)]">{size(e)}</span>
              <span className="text-xs text-[var(--dim)]">{floorName(e.level)} · {roomName(e.roomId)}</span>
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
      sub="Door, window, fixture and material schedules measured from the placed model elements and room finishes. Place or edit elements on the plan above and these follow immediately.">
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-2">
        {table("DOOR SCHEDULE", doors, "No doors placed yet — add them from the palette on the plan.")}
        {table("WINDOW SCHEDULE", windows, "No windows placed yet — add them from the palette on the plan.")}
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
  { name: "Bronze & stone", wall: "#d8c8ac", shade: "#b09a76", roof: "#4a3b2a", accent: "#c19a5b", ground: "#2e3a2f",
    note: "Warm rendered walls, dark long-span roof, bronze screens. Ages well in dust and dry-season wind, and the dark roof wants insulation under it." },
  { name: "White modern", wall: "#f2f0ea", shade: "#cfccc2", roof: "#3a4149", accent: "#14606e", ground: "#33413a",
    note: "Crisp and photogenic, and it shows every rain streak. Detail drips and copings properly or it looks tired in two seasons." },
  { name: "Terracotta & timber", wall: "#c98a63", shade: "#a06a48", roof: "#6b3a26", accent: "#e8a13a", ground: "#3a3a28",
    note: "Earthy walls with timber shading. Sits comfortably in a local landscape and hides dust better than anything else here." },
  { name: "Graphite & glass", wall: "#5a6675", shade: "#3f4854", roof: "#1c232e", accent: "#2a7d8c", ground: "#242e2a",
    note: "Commercial and sharp. Dark facades take serious heat gain near the equator, so the glass specification does the real work." },
];

type Opts = {
  fh: number; rise: number; roof: "pitched" | "flat" | "mono"; cutY: number;
  bounds: { x0: number; y0: number; x1: number; y1: number }; floors: number[]; revision: string;
};

function titleBlock(data: Detail, s: { no: string; title: string }, revision: string, W: number, H: number, scale: string) {
  const p = data.project!;
  const x = W - 330, y = H - 108;
  return `
  <g font-family="Archivo, Arial, sans-serif">
    <rect x="${x}" y="${y}" width="310" height="88" fill="#fff" stroke="#10202f" stroke-width="1.6"/>
    <line x1="${x}" y1="${y + 34}" x2="${x + 310}" y2="${y + 34}" stroke="#10202f"/>
    <line x1="${x + 190}" y1="${y + 34}" x2="${x + 190}" y2="${y + 88}" stroke="#10202f"/>
    <text x="${x + 12}" y="${y + 15}" font-size="9" letter-spacing="2" fill="#8a6a35">ARCHSPHERE · CONCEPT DOCUMENTATION</text>
    <text x="${x + 12}" y="${y + 30}" font-size="14" font-weight="700" fill="#10202f">${esc(p.name)}${p.location ? `, ${esc(p.location)}` : ""}</text>
    <text x="${x + 12}" y="${y + 52}" font-size="12" font-weight="600" fill="#10202f">${esc(s.title)}</text>
    <text x="${x + 12}" y="${y + 68}" font-size="9.5" fill="#5b6a7d">Generated from the Studio model ${data.today}</text>
    <text x="${x + 12}" y="${y + 81}" font-size="9.5" fill="#5b6a7d">Openings &amp; details: architect's CAD/BIM set</text>
    <text x="${x + 202}" y="${y + 54}" font-size="17" font-weight="700" fill="#10202f">${esc(s.no)}</text>
    <text x="${x + 202}" y="${y + 70}" font-size="10" fill="#5b6a7d">REV ${esc(revision)} · ${esc(scale)}</text>
    <text x="${x + 202}" y="${y + 83}" font-size="10" fill="#5b6a7d">NOT FOR CONSTRUCTION</text>
  </g>`;
}

const frame = (W: number, H: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="display:block;background:#fdfcf9" font-family="Archivo, Arial, sans-serif">
   <rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="#10202f" stroke-width="2"/>
   <rect x="18" y="18" width="${W - 36}" height="${H - 36}" fill="none" stroke="#c9d2dc"/>${body}</svg>`;

function dimension(x1: number, y1: number, x2: number, y2: number, label: string, vertical = false) {
  const tick = 6;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return `<g stroke="#8a6a35" stroke-width="1">
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>
    <line x1="${x1 - (vertical ? tick : 0)}" y1="${y1 - (vertical ? 0 : tick)}" x2="${x1 + (vertical ? tick : 0)}" y2="${y1 + (vertical ? 0 : tick)}"/>
    <line x1="${x2 - (vertical ? tick : 0)}" y1="${y2 - (vertical ? 0 : tick)}" x2="${x2 + (vertical ? tick : 0)}" y2="${y2 + (vertical ? 0 : tick)}"/>
  </g>
  <text x="${vertical ? mx - 8 : mx}" y="${vertical ? my : my - 7}" font-size="12" font-weight="600" fill="#8a6a35" text-anchor="middle"
    ${vertical ? `transform="rotate(-90 ${mx - 8} ${my})"` : ""}>${esc(label)}</text>`;
}

function sheetSvg(data: Detail, s: { id: string; no: string; title: string }, o: Opts): string {
  const W = 1100, H = 760;
  const { bounds: b, floors, fh, rise } = o;
  const widthM = b.x1 - b.x0, depthM = b.y1 - b.y0;
  const north = `<g transform="translate(${W - 80} 76)"><circle r="26" fill="none" stroke="#10202f"/><polygon points="0,-22 6,6 0,0 -6,6" fill="#10202f"/><text y="-32" font-size="13" font-weight="700" text-anchor="middle" fill="#10202f">N</text></g>`;

  if (s.id.startsWith("plan-") || s.id === "site") {
    const site = data.site;
    const plotW = s.id === "site" && site?.plotWidth ? site.plotWidth : widthM;
    const plotL = s.id === "site" && site?.plotLength ? site.plotLength : depthM;
    const scale = Math.min(760 / Math.max(plotW, 1), 462 / Math.max(plotL, 1));
    const ox = 90, oy = 80;
    const X = (m: number) => ox + (s.id === "site" ? m : m - b.x0) * scale;
    const Y = (m: number) => oy + (s.id === "site" ? plotL - m : depthM - (m - b.y0)) * scale;
    const floor = s.id === "site" ? Math.min(...floors) : Number(s.id.slice(5));
    const rooms = data.rooms.filter((r) => r.floor === floor);
    let body = north;
    if (s.id === "site") {
      body += `<rect x="${X(0)}" y="${Y(plotL)}" width="${plotW * scale}" height="${plotL * scale}" fill="#e9efe4" stroke="#10202f" stroke-width="2"/>
        <text x="${X(plotW / 2)}" y="${Y(plotL) - 10}" font-size="12" fill="#5b6a7d" text-anchor="middle">PLOT ${plotW} × ${plotL} m${site?.orientation ? ` · FRONTAGE FACES ${esc(site.orientation.toUpperCase())}` : ""}</text>
        <rect x="${X(0)}" y="${Y(0) + 6}" width="${plotW * scale}" height="16" fill="#cbd5e1"/>
        <text x="${X(plotW / 2)}" y="${Y(0) + 38}" font-size="11" fill="#5b6a7d" text-anchor="middle">${esc(site?.accessRoad || "ACCESS ROAD")}</text>`;
      if (site && (site.setbackFront || site.setbackSide || site.setbackRear)) {
        const f = site.setbackFront ?? 0, sd = site.setbackSide ?? 0, rr = site.setbackRear ?? 0;
        body += `<rect x="${X(sd)}" y="${Y(plotL - rr)}" width="${(plotW - sd * 2) * scale}" height="${(plotL - f - rr) * scale}"
          fill="none" stroke="#d64545" stroke-dasharray="7 5" stroke-width="1.6"/>
          <text x="${X(sd) + 6}" y="${Y(plotL - rr) + 16}" font-size="11" font-weight="600" fill="#d64545">BUILDABLE ENVELOPE · SETBACKS F ${f} / S ${sd} / R ${rr} m</text>`;
      }
    }
    for (const r of rooms) {
      const x = s.id === "site" ? X(r.x) : X(r.x);
      const yTop = Y(r.y + r.length);
      body += `<rect x="${x}" y="${yTop}" width="${r.width * scale}" height="${r.length * scale}"
          fill="${s.id === "site" ? "#10202f" : roomColor(r.kind) + "33"}" stroke="#10202f" stroke-width="${s.id === "site" ? 1 : 2.4}"/>`;
      if (s.id !== "site" && r.width * scale > 52) {
        body += `<text x="${x + r.width * scale / 2}" y="${yTop + r.length * scale / 2 - 4}" font-size="13" font-weight="700" fill="#10202f" text-anchor="middle">${esc(r.name)}</text>
          <text x="${x + r.width * scale / 2}" y="${yTop + r.length * scale / 2 + 13}" font-size="10.5" fill="#5b6a7d" text-anchor="middle">${r.width.toFixed(1)} × ${r.length.toFixed(1)} m · ${(r.width * r.length).toFixed(1)} m²</text>
          ${r.finish ? `<text x="${x + r.width * scale / 2}" y="${yTop + r.length * scale / 2 + 27}" font-size="9.5" fill="#8a6a35" text-anchor="middle">${esc(r.finish.toUpperCase())}</text>` : ""}`;
      }
    }
    if (s.id === "site")
      body += `<text x="${X(b.x0 + widthM / 2)}" y="${Y(b.y0 + depthM / 2)}" font-size="13" font-weight="700" fill="#fff" text-anchor="middle">${esc(data.project!.name.toUpperCase())}</text>`;
    if (s.id !== "site") {
      // Room-by-room dimension strings along the front, plus overall.
      const front = rooms.filter((r) => r.y <= b.y0 + 0.2).sort((a, c) => a.x - c.x);
      for (const r of front)
        body += dimension(X(r.x), Y(b.y0) + 26, X(r.x + r.width), Y(b.y0) + 26, r.width.toFixed(2));
      body += dimension(X(b.x0), Y(b.y0) + 58, X(b.x1), Y(b.y0) + 58, `${widthM.toFixed(2)} m overall`);
      body += dimension(X(b.x0) - 34, Y(b.y1), X(b.x0) - 34, Y(b.y0), `${depthM.toFixed(2)} m`, true);
      const cy = Y(o.cutY);
      body += `<line x1="${X(b.x0) - 14}" y1="${cy}" x2="${X(b.x1) + 14}" y2="${cy}" stroke="#d64545" stroke-dasharray="12 4 3 4" stroke-width="1.6"/>
        <circle cx="${X(b.x0) - 22}" cy="${cy}" r="11" fill="#fff" stroke="#d64545"/><text x="${X(b.x0) - 22}" y="${cy + 4}" font-size="11" font-weight="700" fill="#d64545" text-anchor="middle">A</text>
        <circle cx="${X(b.x1) + 22}" cy="${cy}" r="11" fill="#fff" stroke="#d64545"/><text x="${X(b.x1) + 22}" y="${cy + 4}" font-size="11" font-weight="700" fill="#d64545" text-anchor="middle">A</text>`;
      const area = rooms.reduce((sum, r) => sum + r.width * r.length, 0);
      body += `<text x="90" y="52" font-size="13" fill="#5b6a7d">${rooms.length} rooms · ${area.toFixed(1)} m² this floor · walls shown as room boundaries</text>`;
    }
    return frame(W, H, body + titleBlock(data, s, o.revision, W, H, s.id === "site" ? "SITE" : "1:100 @ A3"));
  }

  // Elevations and section share a vertical drawing space.
  const horizontalM = s.id === "elev-side" ? depthM : widthM;
  const totalH = floors.length * fh + rise;
  const scale = Math.min(800 / Math.max(horizontalM, 1), 470 / Math.max(totalH, 1));
  const ox = 110, groundY = 610;
  const X = (m: number) => ox + m * scale;
  const Y = (h: number) => groundY - h * scale;
  let body = `<line x1="60" y1="${groundY}" x2="${W - 60}" y2="${groundY}" stroke="#10202f" stroke-width="2.4"/>
    ${Array.from({ length: 34 }, (_, i) => `<line x1="${70 + i * 29}" y1="${groundY}" x2="${58 + i * 29}" y2="${groundY + 11}" stroke="#9db2c8"/>`).join("")}
    <text x="64" y="${groundY + 30}" font-size="11" fill="#5b6a7d">FINISHED GROUND ±0.000</text>`;

  const spansFor = (floor: number): { from: number; to: number; room: Room }[] => {
    const rooms = data.rooms.filter((r) => r.floor === floor);
    if (s.id === "section")
      return rooms.filter((r) => o.cutY >= r.y && o.cutY <= r.y + r.length)
        .map((r) => ({ from: r.x - b.x0, to: r.x + r.width - b.x0, room: r }));
    if (s.id === "elev-side")
      return rooms.map((r) => ({ from: r.y - b.y0, to: r.y + r.length - b.y0, room: r }));
    return rooms.map((r) => ({ from: r.x - b.x0, to: r.x + r.width - b.x0, room: r }));
  };

  floors.forEach((floor, i) => {
    const base = i * fh;
    const spans = spansFor(floor);
    if (!spans.length) return;
    const from = Math.min(...spans.map((x) => x.from)), to = Math.max(...spans.map((x) => x.to));
    body += `<rect x="${X(from)}" y="${Y(base + fh)}" width="${(to - from) * scale}" height="${fh * scale}"
      fill="${s.id === "section" ? "#fff" : "#efe7d8"}" stroke="#10202f" stroke-width="2.2"/>`;
    // Room bays: front rooms label the elevation, cut rooms fill the section.
    const labelled = s.id === "section" ? spans
      : spans.filter(({ room }) => s.id === "elev-side" ? room.x <= b.x0 + 0.2
          : s.id === "elev-rear" ? room.y + room.length >= b.y1 - 0.2 : room.y <= b.y0 + 0.2);
    for (const sp of labelled.length ? labelled : spans) {
      body += `<line x1="${X(sp.from)}" y1="${Y(base + fh)}" x2="${X(sp.from)}" y2="${Y(base)}" stroke="#10202f" stroke-width="${s.id === "section" ? 3.4 : 1.2}"/>
        <line x1="${X(sp.to)}" y1="${Y(base + fh)}" x2="${X(sp.to)}" y2="${Y(base)}" stroke="#10202f" stroke-width="${s.id === "section" ? 3.4 : 1.2}"/>`;
      if ((sp.to - sp.from) * scale > 58)
        body += `<text x="${X((sp.from + sp.to) / 2)}" y="${Y(base + fh / 2)}" font-size="11.5" font-weight="600" fill="#5b6a7d" text-anchor="middle">${esc(sp.room.name)}</text>
          ${s.id === "section" ? `<text x="${X((sp.from + sp.to) / 2)}" y="${Y(base + fh / 2) + 15}" font-size="10" fill="#8a6a35" text-anchor="middle">${fh.toFixed(1)} m floor to floor</text>` : ""}`;
    }
    if (s.id === "section")
      body += `<rect x="${X(from)}" y="${Y(base + fh)}" width="${(to - from) * scale}" height="${Math.max(5, 0.15 * scale)}" fill="#10202f"/>`;
    body += `<line x1="${X(to) + 16}" y1="${Y(base)}" x2="${X(to) + 58}" y2="${Y(base)}" stroke="#8a6a35" stroke-dasharray="5 4"/>
      <text x="${X(to) + 64}" y="${Y(base) + 4}" font-size="11" fill="#8a6a35">${esc(floorName(floor))} +${base.toFixed(2)}</text>`;
  });

  const topSpans = spansFor(floors.at(-1)!);
  if (topSpans.length) {
    const from = Math.min(...topSpans.map((x) => x.from)), to = Math.max(...topSpans.map((x) => x.to));
    const eaves = floors.length * fh;
    const oh = 0.6;
    if (o.roof === "pitched")
      body += `<polygon points="${X(from - oh)},${Y(eaves)} ${X((from + to) / 2)},${Y(eaves + rise)} ${X(to + oh)},${Y(eaves)}"
        fill="${s.id === "section" ? "#fff" : "#4a3b2a"}" stroke="#10202f" stroke-width="2.2"/>`;
    else if (o.roof === "mono")
      body += `<polygon points="${X(from - oh)},${Y(eaves)} ${X(from - oh)},${Y(eaves + rise)} ${X(to + oh)},${Y(eaves + 0.2)} ${X(to + oh)},${Y(eaves)}"
        fill="${s.id === "section" ? "#fff" : "#4a3b2a"}" stroke="#10202f" stroke-width="2.2"/>`;
    else
      body += `<rect x="${X(from)}" y="${Y(eaves + rise)}" width="${(to - from) * scale}" height="${rise * scale}" fill="#e2d8c4" stroke="#10202f" stroke-width="2.2"/>
        <text x="${X((from + to) / 2)}" y="${Y(eaves + rise) - 8}" font-size="11" fill="#5b6a7d" text-anchor="middle">PARAPET</text>`;
    body += `<text x="${X(to) + 64}" y="${Y(eaves + rise) + 4}" font-size="11" fill="#8a6a35">${o.roof === "flat" ? "Parapet" : "Ridge"} +${(eaves + rise).toFixed(2)}</text>
      <line x1="${X(to) + 16}" y1="${Y(eaves + rise)}" x2="${X(to) + 58}" y2="${Y(eaves + rise)}" stroke="#8a6a35" stroke-dasharray="5 4"/>`;
    body += dimension(X(0) - 40, Y(totalH), X(0) - 40, Y(0), `${totalH.toFixed(2)} m`, true);
    body += dimension(X(0), groundY + 52, X(horizontalM), groundY + 52, `${horizontalM.toFixed(2)} m`);
  }
  if (s.id === "section")
    body += `<text x="110" y="56" font-size="13" fill="#5b6a7d">Cut ${(o.cutY - b.y0).toFixed(1)} m from the front wall · slabs shown solid, structure by the engineer</text>
      <rect x="${X(0)}" y="${groundY}" width="${horizontalM * scale}" height="${1.2 * scale}" fill="#e7e0d2" stroke="#c9b896" stroke-dasharray="4 4"/>
      <text x="${X(horizontalM / 2)}" y="${groundY + 1.2 * scale - 6}" font-size="10.5" fill="#8a6a35" text-anchor="middle">FOUNDATIONS INDICATIVE — DEPTH FROM THE SOIL REPORT</text>`;
  return frame(W, H, body + titleBlock(data, s, o.revision, W, H, "1:100 @ A3"));
}

function massingSvg(data: Detail, o: Omit<Opts, "cutY" | "revision"> & { palette: typeof PALETTES[number]; angle: number }): string {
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
            P(wx + ww * 0.7, r.y - 0.02, top - 0.55), P(wx + ww * 0.35, r.y - 0.02, top - 0.55)], "#2a7d8c55");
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
  body += `<g stroke="#10161f" stroke-width="3" stroke-linecap="round">
      <line x1="${px}" y1="${py - ph * 0.82}" x2="${px}" y2="${py - ph * 0.45}"/>
      <line x1="${px}" y1="${py - ph * 0.45}" x2="${px - ph * 0.12}" y2="${py}"/>
      <line x1="${px}" y1="${py - ph * 0.45}" x2="${px + ph * 0.12}" y2="${py}"/></g>
    <circle cx="${px}" cy="${py - ph * 0.92}" r="${Math.max(3, ph * 0.09)}" fill="#10161f"/>`;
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
  status: "draft" | "for_review" | "issued",
  floorHeight: number,
  roofRise: number,
  elements: Element[] = [],
) {
  const p = data.project!;
  const pdf = new PdfBuilder(true);
  const statusLabel = status === "draft" ? "Preliminary" : status === "for_review" ? "Under review" : "Issued";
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
  pdf.text(56, 158, `${p.type}${p.location || p.country ? ` · ${[p.location, p.country].filter(Boolean).join(", ")}` : ""}`, 12, false, 0.35);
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
    "approval can only be granted by a named authorised professional on the project record.",
    104, 10.5, 15, 0.3);
  pdf.paragraph(56, cy + 12,
    "Legend: room fills follow space type; bronze marks doors, blue marks windows, red marks structure. " +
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
      "Legend: bronze/grey blocks are placed doors, windows and fixtures from the model. Verify all dimensions on site.",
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

  pdf.newPage(true).frame();
  pdf.text(48, 58, "Elevations & section", 16, true, 0.1);
  const height = floors.length * floorHeight + roofRise;
  ([["Front elevation", width], ["Side elevation", length], ["Rear elevation", width]] as [string, number][])
    .forEach(([label, w], i) => {
      const ox = 56 + i * 255, oy = 150, scale = 200 / Math.max(w, 8);
      const h = Math.min(250, height * scale * 1.6);
      pdf.text(ox, 104, label, 11, true, 0.15);
      pdf.rect(ox, oy + 26, w * scale, h - 26, 1.1, 0.15, 0.95);
      pdf.line(ox - 8, oy + 26, ox + (w * scale) / 2, oy - 12, 1.1, 0.15);
      pdf.line(ox + (w * scale) / 2, oy - 12, ox + w * scale + 8, oy + 26, 1.1, 0.15);
      pdf.line(ox - 8, oy + h, ox + w * scale + 8, oy + h, 0.8, 0.4);
    });
  pdf.text(56, 440, "Section A-A", 11, true, 0.15);
  pdf.rect(56, 458, 420, Math.min(90, floors.length * 34), 1, 0.15, 0.96);
  pdf.line(48, 458, 266, 430, 1, 0.15);
  pdf.line(266, 430, 484, 458, 1, 0.15);
  pdf.paragraph(500, 462,
    "Openings, structure, services, fire strategy and construction details must come from the responsible professionals' coordinated design. This pack reflects the Studio room model only.",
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
  sched("Fixtures, stairs & equipment", elements.filter((e) => e.elementType !== "Door" && e.elementType !== "Window"));
  pdf.paragraph(56, y,
    `${p.name} · ${p.type}${p.location || p.country ? ` · ${[p.location, p.country].filter(Boolean).join(", ")}` : ""}. ` +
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
