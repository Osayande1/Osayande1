import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { spaceKindsForType, floorName, money, roomColor } from "./data";
import { gfaOf, siteMetrics, type Detail, type Room } from "./analysis";
import { ErrorLine, errMsg, FIELDS } from "./ui";
import {
  DarkEmpty, DarkField, DarkPanel, MeterBar, Model3D, toolPrimaryBtn, darkBtn, darkInput,
  downloadFile, slugName, useTools, useToolsInvalidate,
} from "./tools";

/**
 * Snaptrude and Finch, translated: a program spreadsheet that is the model,
 * rule-based concept options you can score and apply, and quick massing
 * before anyone draws a wall. Everything generated says what it is.
 */

type Spec = { floor: number; name: string; kind: string; width: number; length: number; x: number; y: number; finish: string };

/* ---------------- Program spreadsheet ↔ model ---------------- */

export function ProgramSpreadsheet({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const [drafts, setDrafts] = useState<Record<number, Partial<Room>>>({});
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  const rooms = data.rooms.map((r) => ({ ...r, ...drafts[r.id] }));
  const gfa = gfaOf(rooms);
  const targetN = Number(target) || 0;

  const save = useMutation({
    mutationFn: (r: Room) => api.updateRoom({
      id: r.id, floor: r.floor, name: r.name, kind: r.kind, width: r.width,
      length: r.length, x: r.x, y: r.y, finish: r.finish,
    }),
    onSuccess: (_v, r) => setDrafts((d) => { const n = { ...d }; delete n[r.id]; return n; }),
    onError: (e) => setError(errMsg(e, "That row didn't save.")),
    onSettled: invalidate,
  });
  const duplicate = useMutation({
    mutationFn: (r: Room) => api.addRoom({
      projectId: p.id, floor: r.floor, name: `${r.name} ${data.rooms.filter((x) => x.kind === r.kind).length + 1}`,
      kind: r.kind, width: r.width, length: r.length, x: r.x + r.width + 0.5, y: r.y, finish: r.finish,
    }),
    onSettled: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: number) => api.deleteRoom({ id }), onSettled: invalidate });

  const patch = (r: Room, changes: Partial<Room>) =>
    setDrafts((d) => ({ ...d, [r.id]: { ...d[r.id], ...changes } }));
  const commit = (r: Room) => {
    if (!drafts[r.id]) return;
    if (!r.name.trim() || !(r.width > 0) || !(r.length > 0)) {
      setError(`"${r.name || "That room"}" needs a name and real dimensions before it can save.`);
      return;
    }
    setError("");
    save.mutate(r);
  };

  const byKind = [...new Set(rooms.map((r) => r.kind))].map((kind) => {
    const mine = rooms.filter((r) => r.kind === kind);
    return { kind, count: mine.length, area: mine.reduce((s, r) => s + r.width * r.length, 0) };
  }).sort((a, b) => b.area - a.area);
  const cell = "w-full min-w-16 rounded-md border border-transparent bg-transparent px-1.5 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--accent)] focus:bg-[var(--surface-3)]";

  return (
    <DarkPanel kicker="Program · the spreadsheet is the model"
      title="Program spreadsheet"
      sub="Snaptrude's best idea, kept honest: there aren't two documents to reconcile. Type a new width here and the plan, the areas, the materials and the BOQ quantities have already moved — because this table is the rooms themselves."
      action={(
        <div className="text-right">
          <p className="text-xs font-semibold text-[var(--dim)]">Gross floor area</p>
          <p className="text-2xl font-bold text-[var(--accent-soft)]">{gfa.toFixed(1)} m²</p>
          {targetN > 0 && (
            <p className={`font-mono text-xs ${gfa > targetN ? "text-[var(--danger-soft)]" : "text-[var(--success)]"}`}>
              {gfa > targetN ? `${(gfa - targetN).toFixed(0)} m² OVER BRIEF` : `${(targetN - gfa).toFixed(0)} m² INSIDE BRIEF`}
            </p>
          )}
        </div>
      )}>
      {rooms.length === 0 ? (
        <DarkEmpty title="No program yet">
          Add rooms on the plan below, apply a concept option, or drop in a component-library set.
          The spreadsheet appears the moment the model does.
        </DarkEmpty>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-end gap-3">
            <DarkField label="Brief target (m², optional)" className="w-48">
              <input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)}
                placeholder="320" className={darkInput} />
            </DarkField>
            <p className="pb-2 text-[13px] leading-relaxed text-[var(--dim)]">
              Edits save when you leave the cell. Totals react while you type.
            </p>
          </div>
          <ErrorLine error={error} />
          <div className="max-h-[28rem] overflow-auto rounded-lg border border-[var(--border)]">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <thead className="sticky top-0 bg-[var(--surface-3)]">
                <tr className="text-left text-xs font-semibold text-[var(--dim)]">
                  <th className="px-2.5 py-2">Room</th><th className="px-2 py-2">Type</th>
                  <th className="px-2 py-2">Floor</th><th className="px-2 py-2">W (m)</th>
                  <th className="px-2 py-2">L (m)</th><th className="px-2 py-2 text-right">Area</th>
                  <th className="px-2 py-2 text-right">Share</th><th className="px-2 py-2">Count of type</th>
                  <th className="px-2 py-2">Finish</th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((r) => {
                  const count = rooms.filter((x) => x.kind === r.kind).length;
                  return (
                    <tr key={r.id} className={`border-t border-[var(--border)] ${drafts[r.id] ? "bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]" : ""}`}>
                      <td className="px-1.5 py-1">
                        <span className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: roomColor(r.kind) }} aria-hidden />
                          <input {...FIELDS.updateRoom.name} aria-label={`Name of ${r.name}`} value={r.name} className={`${cell} font-semibold`}
                            onChange={(e) => patch(r, { name: e.target.value })} onBlur={() => commit(r)} />
                        </span>
                      </td>
                      <td className="px-1 py-1">
                        <select aria-label={`Type of ${r.name}`} value={r.kind} className={`${cell} [color-scheme:dark]`}
                          onChange={(e) => { patch(r, { kind: e.target.value }); save.mutate({ ...r, kind: e.target.value }); }}>
                          {[...new Set([r.kind, ...spaceKindsForType(p.type).map((k) => k.kind)])].map((k) => <option key={k}>{k}</option>)}
                        </select>
                      </td>
                      <td className="px-1 py-1">
                        <select aria-label={`Floor of ${r.name}`} value={r.floor} className={`${cell} [color-scheme:dark]`}
                          onChange={(e) => { patch(r, { floor: Number(e.target.value) }); save.mutate({ ...r, floor: Number(e.target.value) }); }}>
                          {Array.from({ length: 8 }, (_, i) => <option key={i} value={i}>{floorName(i)}</option>)}
                        </select>
                      </td>
                      <td className="px-1 py-1">
                        <input {...FIELDS.updateRoom.width} aria-label={`Width of ${r.name} in metres`} inputMode="decimal" value={r.width} className={`${cell} w-20 font-mono`}
                          onChange={(e) => patch(r, { width: Number(e.target.value) || 0 })} onBlur={() => commit(r)} />
                      </td>
                      <td className="px-1 py-1">
                        <input {...FIELDS.updateRoom.length} aria-label={`Length of ${r.name} in metres`} inputMode="decimal" value={r.length} className={`${cell} w-20 font-mono`}
                          onChange={(e) => patch(r, { length: Number(e.target.value) || 0 })} onBlur={() => commit(r)} />
                      </td>
                      <td className="px-2 py-1 text-right font-mono text-[13px] font-bold text-[var(--accent-soft)]">
                        {(r.width * r.length).toFixed(1)} m²
                      </td>
                      <td className="px-2 py-1 text-right font-mono text-xs text-[var(--dim)]">
                        {gfa ? `${((r.width * r.length / gfa) * 100).toFixed(0)}%` : "—"}
                      </td>
                      <td className="px-2 py-1">
                        <span className="inline-flex items-center gap-1">
                          <button type="button" aria-label={`Remove ${r.name}`} onClick={() => remove.mutate(r.id)}
                            className="min-h-8 w-8 rounded-md border border-[var(--border)] text-[var(--dim)]">−</button>
                          <span className="w-7 text-center font-mono text-[13px]">{count}</span>
                          <button type="button" aria-label={`Add another ${r.kind}`} onClick={() => duplicate.mutate(r)}
                            className="min-h-8 w-8 rounded-md border border-[var(--border)] text-[var(--dim)]">+</button>
                        </span>
                      </td>
                      <td className="px-1 py-1">
                        <input {...FIELDS.updateRoom.finish} aria-label={`Finish of ${r.name}`} value={r.finish} className={cell}
                          onChange={(e) => patch(r, { finish: e.target.value })} onBlur={() => commit(r)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[var(--surface-3)] font-bold">
                  <td className="px-2.5 py-2.5" colSpan={5}>{rooms.length} rooms · {[...new Set(rooms.map((r) => r.floor))].length} floors</td>
                  <td className="px-2 py-2.5 text-right font-mono text-[var(--accent-soft)]">{gfa.toFixed(1)} m²</td>
                  <td colSpan={3} className="px-2 py-2.5 text-right font-mono text-xs text-[var(--dim)]">
                    {data.site?.buildCostPerM2 ? `≈ ${money(p.currency, gfa * data.site.buildCostPerM2)} AT YOUR BUILD RATE` : ""}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {byKind.map((k) => (
              <li key={k.kind} className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--dim)]">
                <span className="mr-1.5 inline-block h-2 w-2 rounded-sm align-middle" style={{ background: roomColor(k.kind) }} aria-hidden />
                {k.kind} <span className="font-mono text-[var(--dim)]">×{k.count} · {k.area.toFixed(0)} m² · {gfa ? ((k.area / gfa) * 100).toFixed(0) : 0}%</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </DarkPanel>
  );
}

/* ---------------- Generative concept options ---------------- */

const preset = (type: string, kind: string) => spaceKindsForType(type).find((k) => k.kind === kind) ?? spaceKindsForType(type)[spaceKindsForType(type).length - 1]!;

function packFloor(
  projectType: string,
  specs: { name: string; kind: string; width: number; length: number }[],
  env: { x: number; y: number; width: number; length: number },
  floor: number, spine: boolean,
): { rooms: Spec[]; overflow: boolean } {
  const rooms: Spec[] = [];
  let cx = env.x, cy = env.y + (spine ? 1.8 : 0), rowH = 0;
  if (spine && specs.length > 2)
    rooms.push({ floor, name: "Lobby / corridor", kind: "Corridor / lobby",
      width: Math.round(env.width * 10) / 10, length: 1.8, x: env.x, y: env.y, finish: "Tiles" });
  let overflow = false;
  for (const s of specs) {
    // Round to the model's 50 mm grid before packing, or a room rounded up
    // afterwards would overlap its neighbour by centimetres.
    let width = Math.round(s.width * 20) / 20, length = Math.round(s.length * 20) / 20;
    if (width > env.width) { [width, length] = [length, width]; }
    width = Math.min(width, env.width);
    if (cx + width > env.x + env.width + 0.01) { cx = env.x; cy += rowH; rowH = 0; }
    if (cy + length > env.y + env.length + 0.01) overflow = true;
    rooms.push({ floor, name: s.name, kind: s.kind,
      width: Math.round(width * 20) / 20, length: Math.round(length * 20) / 20,
      x: Math.round(cx * 20) / 20, y: Math.round(cy * 20) / 20, finish: preset(projectType, s.kind).finish });
    cx += width;
    rowH = Math.max(rowH, length);
  }
  return { rooms, overflow };
}

type Option = {
  key: string; name: string; idea: string; rooms: Spec[]; overflow: boolean;
  gfa: number; footprint: number; scores: { area: number; daylight: number; cost: number; total: number };
};

export function generateOptions(
  data: Detail, brief: { bedrooms: number; bathrooms: number; floors: number; dining: boolean; office: boolean; garage: boolean; target: number },
): Option[] {
  const p = data.project!;
  const metrics = siteMetrics(data.site, p);
  const env = metrics.envelope ?? { x: 0, y: 0, width: 16, length: 22, area: 352 };
  const strategies = [
    { key: "compact", name: "Compact core", scale: 0.92, spine: false, widthUse: 0.78,
      idea: "Tight rooms around a small core. The cheapest square metre, and the most garden left over." },
    { key: "spine", name: "Corridor spine", scale: 1, spine: true, widthUse: 1,
      idea: "A clear lobby spine with rooms off it. Easy to read, easy to build, circulation you pay for." },
    { key: "generous", name: "Generous family", scale: 1.14, spine: true, widthUse: 1,
      idea: "Rooms sized for furniture and guests rather than minimums. Watch the coverage cap." },
    { key: "courtyard", name: "Narrow & deep", scale: 1, spine: false, widthUse: 0.62,
      idea: "A slim plate running deep into the plot, so more rooms touch an outside wall and catch light and air." },
    { key: "wide", name: "Wide frontage", scale: 1.04, spine: false, widthUse: 1,
      idea: "Spreads across the full envelope for street presence and short internal runs." },
  ];

  return strategies.map((st) => {
    const size = (kind: string, boost = 1) => {
      const k = preset(p.type, kind);
      return { kind, width: k.width * st.scale * boost, length: k.length * st.scale };
    };
    const ground: { name: string; kind: string; width: number; length: number }[] = [
      { name: "Living room", ...size("Living room", 1.1) },
      ...(brief.dining ? [{ name: "Dining", ...size("Dining") }] : []),
      { name: "Kitchen", ...size("Kitchen") },
      { name: "Store / utility", ...size("Store / utility") },
      ...(brief.office ? [{ name: "Office / study", ...size("Office") }] : []),
      ...(brief.garage ? [{ name: "Garage", ...size("Garage / parking") }] : []),
    ];
    const bedrooms = Array.from({ length: brief.bedrooms }, (_, i) => ({
      name: i === 0 ? "Principal bedroom" : `Bedroom ${i + 1}`,
      ...size("Bedroom", i === 0 ? 1.18 : 1),
    }));
    const baths = Array.from({ length: brief.bathrooms }, (_, i) => ({
      name: i === 0 ? "Bathroom" : `Bathroom ${i + 1}`, ...size("Bathroom"),
    }));
    const envUse = { ...env, width: env.width * st.widthUse };
    const floorsSpecs: (typeof ground)[] = [];
    if (brief.floors <= 1) floorsSpecs.push([...ground, ...bedrooms, ...baths]);
    else {
      floorsSpecs.push([...ground, { name: "Staircase", ...size("Staircase") },
        ...(baths.length > 1 ? [baths[baths.length - 1]!] : []),
        ...(brief.bedrooms > 4 ? [bedrooms[bedrooms.length - 1]!] : [])]);
      const upper = [...(brief.bedrooms > 4 ? bedrooms.slice(0, -1) : bedrooms),
        ...(baths.length > 1 ? baths.slice(0, -1) : baths),
        { name: "Staircase", ...size("Staircase") },
        { name: "Family landing", kind: "Corridor / lobby", width: 4.5 * st.scale, length: 2.4 }];
      for (let f = 1; f < brief.floors; f++)
        floorsSpecs.push(f === 1 ? upper : upper.map((r) => ({ ...r, name: `${r.name} (${floorName(f).toLowerCase()})` })));
    }
    const packed = floorsSpecs.map((specs, f) => packFloor(p.type, specs, envUse, f, st.spine));
    const rooms = packed.flatMap((x) => x.rooms);
    const overflow = packed.some((x) => x.overflow);
    const gfa = rooms.reduce((s, r) => s + r.width * r.length, 0);
    const footprint = rooms.filter((r) => r.floor === 0).reduce((s, r) => s + r.width * r.length, 0);
    const circulation = rooms.filter((r) => /corridor|lobby|stair|landing/i.test(`${r.kind} ${r.name}`))
      .reduce((s, r) => s + r.width * r.length, 0);
    // Daylight proxy: share of habitable rooms touching the building's outer edge.
    const habitable = rooms.filter((r) => /living|bedroom|kitchen|dining|office/i.test(`${r.kind} ${r.name}`));
    const lit = habitable.filter((r) => {
      const floorRooms = rooms.filter((x) => x.floor === r.floor);
      const minX = Math.min(...floorRooms.map((x) => x.x)), maxX = Math.max(...floorRooms.map((x) => x.x + x.width));
      const minY = Math.min(...floorRooms.map((x) => x.y)), maxY = Math.max(...floorRooms.map((x) => x.y + x.length));
      return r.x <= minX + 0.1 || r.x + r.width >= maxX - 0.1 || r.y <= minY + 0.1 || r.y + r.length >= maxY - 0.1;
    }).length;
    const target = brief.target || gfa;
    const areaScore = Math.max(0, Math.min(100,
      100 - Math.abs(gfa - target) / Math.max(1, target) * 140 - (overflow ? 35 : 0)
      - Math.max(0, (circulation / Math.max(1, gfa)) * 100 - 12) * 1.4));
    const daylight = habitable.length ? (lit / habitable.length) * 100 : 50;
    const perimeter = rooms.filter((r) => r.floor === 0).reduce((s, r) => s + 2 * (r.width + r.length), 0);
    const costScore = Math.max(0, Math.min(100,
      108 - (perimeter / Math.max(1, footprint)) * 26 - (st.scale - 0.92) * 90 - (overflow ? 20 : 0)));
    return {
      key: st.key, name: st.name, idea: st.idea, rooms, overflow, gfa, footprint,
      scores: {
        area: Math.round(areaScore), daylight: Math.round(daylight), cost: Math.round(costScore),
        total: Math.round(areaScore * 0.4 + daylight * 0.3 + costScore * 0.3),
      },
    };
  }).sort((a, b) => b.scores.total - a.scores.total);
}

export function dxfOf(
  name: string,
  rooms: { floor: number; name: string; kind: string; width: number; length: number; x: number; y: number }[],
  elements: { level: number; name: string; elementType: string; xM: number | null; yM: number | null; widthM: number | null; depthM: number | null }[] = [],
) {
  const lines: string[] = ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "6", "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES"];
  const line = (layer: string, x1: number, y1: number, x2: number, y2: number) =>
    lines.push("0", "LINE", "8", layer, "10", x1.toFixed(3), "20", y1.toFixed(3), "30", "0",
      "11", x2.toFixed(3), "21", y2.toFixed(3), "31", "0");
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b);
  floors.forEach((f, fi) => {
    const offset = fi * 60;
    for (const r of rooms.filter((x) => x.floor === f)) {
      const layer = `${floorName(f).toUpperCase().replace(/\s+/g, "-")}-${r.kind.toUpperCase().replace(/[^\w]+/g, "-")}`;
      const x = r.x + offset, y = -r.y;
      line(layer, x, y, x + r.width, y);
      line(layer, x + r.width, y, x + r.width, y - r.length);
      line(layer, x + r.width, y - r.length, x, y - r.length);
      line(layer, x, y - r.length, x, y);
      lines.push("0", "TEXT", "8", "LABELS", "10", (x + r.width / 2).toFixed(3),
        "20", (y - r.length / 2).toFixed(3), "30", "0", "40", "0.35", "1",
        `${r.name} ${(r.width * r.length).toFixed(1)}m2`, "72", "1");
    }
    for (const e of elements.filter((x) => x.level === f && x.xM != null && x.yM != null)) {
      const layer = `ELEMENTS-${e.elementType.toUpperCase().replace(/[^\w]+/g, "-")}`;
      const ex = e.xM! + offset, ey = -e.yM!;
      const ew = e.widthM ?? 0.6, ed = e.depthM ?? 0.6;
      line(layer, ex, ey, ex + ew, ey);
      line(layer, ex + ew, ey, ex + ew, ey - ed);
      line(layer, ex + ew, ey - ed, ex, ey - ed);
      line(layer, ex, ey - ed, ex, ey);
      lines.push("0", "TEXT", "8", "LABELS", "10", (ex + ew / 2).toFixed(3),
        "20", (ey - ed / 2).toFixed(3), "30", "0", "40", "0.25", "1", e.name, "72", "1");
    }
    lines.push("0", "TEXT", "8", "TITLE", "10", String(offset), "20", "3", "30", "0", "40", "0.8",
      "1", `${name} - ${floorName(f)} floor - concept draft, not a permit set`);
  });
  lines.push("0", "ENDSEC", "0", "EOF");
  return lines.join("\n");
}

export function ConceptOptions({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const refresh = useToolsInvalidate(p.id, invalidate);
  const tools = useTools(p.id);
  const metrics = siteMetrics(data.site, p);
  const [brief, setBrief] = useState({
    bedrooms: 4, bathrooms: 3, floors: Math.max(1, p.floors ?? 2),
    dining: true, office: false, garage: false, target: "",
  });
  const [options, setOptions] = useState<Option[]>([]);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const apply = useMutation({
    mutationFn: (o: Option) => api.applyLayout({
      projectId: p.id, mode: "replace", label: `${o.name} concept (${o.scores.total}/100)`, rooms: o.rooms,
    }),
    onSuccess: (_r, o) => {
      setConfirmKey(null);
      setMessage(`"${o.name}" is now the Studio model — drag it, resize it in the program spreadsheet, and watch the materials and clash run react. It's a concept draft, not a permit set.`);
    },
    onError: (e) => setError(errMsg(e, "Couldn't apply that option.")),
    onSettled: refresh,
  });

  const stepper = (label: string, value: number, min: number, max: number, applyV: (n: number) => void) => (
    <div>
      <p className="text-xs font-semibold text-[var(--dim)]">{label}</p>
      <span className="mt-1 inline-flex items-center gap-1">
        <button type="button" aria-label={`Fewer ${label}`} disabled={value <= min}
          onClick={() => applyV(value - 1)} className="min-h-10 w-10 rounded-md border border-[var(--border)] disabled:opacity-40">−</button>
        <span className="w-9 text-center font-mono font-bold">{value}</span>
        <button type="button" aria-label={`More ${label}`} disabled={value >= max}
          onClick={() => applyV(value + 1)} className="min-h-10 w-10 rounded-md border border-[var(--border)] disabled:opacity-40">+</button>
      </span>
    </div>
  );

  return (
    <DarkPanel kicker="Concept options · rule-based, after finch & maket"
      title="Five ways to arrange the brief"
      sub={metrics.envelope
        ? `Generated inside your real envelope — ${metrics.envelope.width.toFixed(1)} × ${metrics.envelope.length.toFixed(1)} m after setbacks${data.site?.maxCoveragePct ? `, ${data.site.maxCoveragePct}% coverage cap` : ""}. Ranked on area fit, daylight and cost shape, with the working visible.`
        : "No plot recorded yet, so options pack into a nominal 16 × 22 m envelope. Record the site and they will respect your real setbacks."}>
      <div className="flex flex-wrap items-end gap-4">
        {stepper("Bedrooms", brief.bedrooms, 1, 10, (n) => setBrief({ ...brief, bedrooms: n }))}
        {stepper("Bathrooms", brief.bathrooms, 1, 8, (n) => setBrief({ ...brief, bathrooms: n }))}
        {stepper("Floors", brief.floors, 1, 5, (n) => setBrief({ ...brief, floors: n }))}
        <DarkField label="Target area m² (optional)" className="w-40">
          <input inputMode="decimal" value={brief.target} onChange={(e) => setBrief({ ...brief, target: e.target.value })}
            className={darkInput} placeholder="320" />
        </DarkField>
        <div className="flex flex-wrap gap-1.5">
          {([["dining", "Dining"], ["office", "Office / study"], ["garage", "Garage"]] as ["dining" | "office" | "garage", string][]).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={brief[k]} onClick={() => setBrief({ ...brief, [k]: !brief[k] })}
              className={`min-h-10 rounded-full px-3.5 text-xs font-bold ${brief[k] ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {brief[k] ? "◉" : "○"} {label}
            </button>
          ))}
        </div>
        <button type="button" className={toolPrimaryBtn}
          onClick={() => { setOptions(generateOptions(data, { ...brief, target: Number(brief.target) || 0 })); setMessage(""); }}>
          Generate options
        </button>
        {data.rooms.length > 0 && (
          <button type="button" className={darkBtn}
            onClick={() => downloadFile(`${slugName(p.name)}-model.dxf`, dxfOf(p.name, data.rooms, tools.data?.elements ?? []), "application/dxf")}>
            DXF of current model
          </button>
        )}
      </div>
      {message && <p className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]">{message}</p>}
      <ErrorLine error={error} />

      {options.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          Set the brief and generate. These are rule-based arrangements — shelf-packed rooms with
          wet rooms kept near the core — not a neural network's opinion, and they'll say so on every card.
        </p>
      ) : (
        <ul className="mt-5 grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          {options.map((o, rank) => (
            <li key={o.key} className={`rounded-lg border px-4 py-4 ${rank === 0 ? "border-[color-mix(in_srgb,var(--accent)_70%,transparent)] bg-[color-mix(in_srgb,var(--accent)_6%,transparent)]" : "border-[var(--border)]"}`}>
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-3)] font-mono text-base font-bold text-[var(--accent-soft)]">
                  {o.scores.total}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">#{rank + 1} {o.name}</span>
                  <span className="block font-mono text-[11px] text-[var(--dim)]">
                    {o.gfa.toFixed(0)} M² · FOOTPRINT {o.footprint.toFixed(0)} M²
                    {metrics.plotArea ? ` · ${((o.footprint / metrics.plotArea) * 100).toFixed(0)}% COVERAGE` : ""}
                    {data.site?.buildCostPerM2 ? ` · ≈ ${money(p.currency, o.gfa * data.site.buildCostPerM2).toUpperCase()}` : ""}
                  </span>
                </span>
              </div>
              <MiniPlan rooms={o.rooms} env={metrics.envelope} />
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--dim)]">{o.idea}</p>
              {o.overflow && (
                <p className="mt-1.5 rounded bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-3 py-2 text-[13px] leading-relaxed text-[var(--danger-soft)]">
                  This one doesn't fit the envelope — rooms spill past the rear setback. It's ranked
                  down for that, and the clash run will flag it if you apply it anyway.
                </p>
              )}
              <div className="mt-3 space-y-2.5">
                <MeterBar label="Area fit" pct={o.scores.area} color="var(--accent)"
                  note={brief.target ? `Against your ${brief.target} m² target, less wasteful circulation.` : "Circulation share and envelope fit. Set a target for a sharper score."} />
                <MeterBar label="Daylight" pct={o.scores.daylight} color="var(--warning-text)"
                  note="Habitable rooms touching an outside wall. A proxy, not a daylight simulation." />
                <MeterBar label="Cost shape" pct={o.scores.cost} color="var(--success)"
                  note="Compactness — wall length per square metre, and how generous the rooms are." />
              </div>
              <p className="mt-3 text-xs font-semibold text-[var(--warning-text)]">Concept draft — not a permit set</p>
              {confirmKey === o.key ? (
                <div className="mt-2.5 rounded-lg border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] px-3.5 py-3">
                  <p className="text-sm leading-relaxed">
                    Replace the current {data.rooms.length}-room model with this option? The BOQ,
                    materials and programme stay, but they'll be reading a new plan.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" disabled={apply.isPending} onClick={() => apply.mutate(o)} className={toolPrimaryBtn}>
                      Yes, make it the model
                    </button>
                    <button type="button" onClick={() => setConfirmKey(null)} className={darkBtn}>Keep mine</button>
                  </div>
                </div>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <button type="button" className={toolPrimaryBtn}
                    onClick={() => (data.rooms.length ? setConfirmKey(o.key) : apply.mutate(o))}>
                    Apply & edit
                  </button>
                  <button type="button" className={darkBtn}
                    onClick={() => downloadFile(`${slugName(p.name)}-${o.key}-concept.dxf`, dxfOf(`${p.name} ${o.name}`, o.rooms), "application/dxf")}>
                    DXF handoff
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </DarkPanel>
  );
}

function MiniPlan({ rooms, env }: {
  rooms: Spec[]; env: { x: number; y: number; width: number; length: number } | null;
}) {
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b);
  const W = Math.max(env ? env.x + env.width : 0, ...rooms.map((r) => r.x + r.width)) + 1;
  const L = Math.max(env ? env.y + env.length : 0, ...rooms.map((r) => r.y + r.length)) + 1;
  return (
    <div className="mt-3 flex gap-2">
      {floors.map((f) => (
        <svg key={f} viewBox={`-0.5 -1.6 ${W} ${L + 1.6}`} className="h-36 min-w-0 flex-1 rounded bg-[var(--surface-2)]"
          role="img" aria-label={`${floorName(f)} floor concept plan`}>
          {env && <rect x={env.x} y={env.y} width={env.width} height={env.length} fill="none"
            stroke="var(--amber)" strokeWidth={0.12} strokeDasharray="0.7 0.45" />}
          {rooms.filter((r) => r.floor === f).map((r, i) => (
            <g key={i}>
              <rect x={r.x} y={r.y} width={r.width} height={r.length}
                fill={`${roomColor(r.kind)}bb`} stroke="var(--surface-2)" strokeWidth={0.07} rx={0.08} />
              {r.width > 2.6 && (
                <text x={r.x + r.width / 2} y={r.y + r.length / 2 + 0.25} textAnchor="middle"
                  fill="var(--surface-2)" fontSize={Math.min(0.72, r.width * 0.16)} fontWeight={700}>
                  {r.name.length > 14 ? `${r.name.slice(0, 13)}…` : r.name}
                </text>
              )}
            </g>
          ))}
          <text x={0} y={-0.5} fill="var(--dim)" fontSize={0.8} fontFamily="monospace">
            {floorName(f).toUpperCase()}
          </text>
        </svg>
      ))}
    </div>
  );
}

/* ---------------- Quick massing & component library ---------------- */

const LIBRARY: { key: string; name: string; note: string; rooms: [string, string, number, number][] }[] = [
  { key: "flat", name: "Two-bed flat", note: "Living, kitchen, two bedrooms, two baths — a repeatable unit.",
    rooms: [["Living room", "Living room", 5, 4.5], ["Kitchen", "Kitchen", 3.6, 3], ["Bedroom 1", "Bedroom", 4.2, 3.6],
      ["Bedroom 2", "Bedroom", 3.8, 3.4], ["Bathroom", "Bathroom", 2.4, 1.8], ["En-suite", "Bathroom", 2.4, 1.8],
      ["Lobby", "Corridor / lobby", 4, 1.8]] },
  { key: "core", name: "Stair & lift core", note: "Stair, lift-sized plant room and lobby, ready to stack.",
    rooms: [["Staircase", "Staircase", 2.4, 4.5], ["Lift / plant", "Plant / services", 2.2, 2.2],
      ["Core lobby", "Corridor / lobby", 4.6, 2]] },
  { key: "office", name: "Office floor", note: "Open plan, two offices, meeting room, WCs and a tea point.",
    rooms: [["Open plan", "Retail / open plan", 10, 8], ["Office 1", "Office", 4, 3.5], ["Office 2", "Office", 4, 3.5],
      ["Meeting room", "Office", 5, 4], ["WCs", "Bathroom", 3.6, 2.4], ["Tea point", "Kitchen", 2.4, 2]] },
  { key: "clinic", name: "Clinic suite", note: "Waiting, two consulting rooms, treatment, store and WC.",
    rooms: [["Waiting", "Living room", 5, 4], ["Consulting 1", "Office", 3.6, 3.2], ["Consulting 2", "Office", 3.6, 3.2],
      ["Treatment", "Other", 4.5, 3.6], ["Store", "Store / utility", 2.4, 2], ["WC", "Bathroom", 2.2, 1.8]] },
  { key: "retail", name: "Retail unit", note: "Shop floor, stock room, office and WC.",
    rooms: [["Shop floor", "Retail / open plan", 9, 7], ["Stock room", "Store / utility", 4, 3],
      ["Office", "Office", 3, 2.6], ["WC", "Bathroom", 2.2, 1.8]] },
  { key: "services", name: "Services yard", note: "Generator, water storage, gatehouse and parking bay.",
    rooms: [["Generator house", "Plant / services", 3.5, 2.5], ["Water storage", "Plant / services", 3, 3],
      ["Gatehouse", "Other", 2.4, 2.4], ["Parking", "Garage / parking", 5.5, 5]] },
];

export function MassingAndLibrary({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const refresh = useToolsInvalidate(p.id, invalidate);
  const metrics = siteMetrics(data.site, p);
  const env = metrics.envelope;
  const [m, setM] = useState({
    width: Math.round((env?.width ?? 14) * 0.8), length: Math.round((env?.length ?? 20) * 0.7),
    floors: Math.max(1, p.floors ?? 2), floorHeight: 3,
  });
  const [floor, setFloor] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const massRooms: Room[] = Array.from({ length: m.floors }, (_, f) => ({
    id: f + 1, floor: f, name: `${floorName(f)} plate`, kind: f === 0 ? "Living room" : "Bedroom",
    width: m.width, length: m.length, x: env?.x ?? 0, y: env?.y ?? 0, finish: "",
    wallThicknessMm: 225, heightM: m.floorHeight,
  }));
  const gfa = m.width * m.length * m.floors;
  const coverage = metrics.plotArea ? ((m.width * m.length) / metrics.plotArea) * 100 : null;
  const overCap = coverage != null && data.site?.maxCoveragePct != null && coverage > data.site.maxCoveragePct;
  const overFloors = data.site?.maxFloors != null && m.floors > data.site.maxFloors;

  const addSet = useMutation({
    mutationFn: (set: (typeof LIBRARY)[number]) => {
      const base = env ?? { x: 0, y: 0, width: 16, length: 22 };
      const existing = data.rooms.filter((r) => r.floor === floor);
      const startY = existing.length
        ? Math.max(...existing.map((r) => r.y + r.length)) + 0.5 : base.y;
      const { rooms } = packFloor(
        p.type,
        set.rooms.map(([name, kind, width, length]) => ({ name, kind, width, length })),
        { ...base, y: startY, length: Math.max(base.length, startY + 30) }, floor, false);
      return api.applyLayout({ projectId: p.id, mode: "append", label: `${set.name} library set`, rooms });
    },
    onSuccess: (_r, set) => setMessage(`"${set.name}" added to the ${floorName(floor).toLowerCase()} floor. Drag it into place on the plan — the clash run will tell you if it landed on anything.`),
    onError: (e) => setError(errMsg(e, "Couldn't add that set.")),
    onSettled: refresh,
  });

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

  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <DarkPanel kicker="Quick massing · before the plan"
        title="How big can this be?"
        sub="TestFit's first question, answered with your setbacks and caps. Nothing here writes to the model until you draw it.">
        {/* Unmistakable on-screen label, attached to the top of the model
            itself: the badges inside the view say CONCEPT MASSING and
            REALISTIC, and the blue block with a flat brown roof can still be
            read as the house. This strip sits directly on the model view, so
            it is seen before any scrolling — it is a plain strip above the
            viewport (not an overlay), so it never covers the view's own
            badges or controls. */}
        <p className="rounded-t-lg border border-[color-mix(in_srgb,var(--amber)_55%,transparent)] border-b-0 bg-[color-mix(in_srgb,var(--amber)_22%,var(--surface))] px-3 py-2 text-center text-[13px] font-bold leading-snug text-[var(--warning-text)]">
          Concept massing only — size and shape, not the real house.
        </p>
        <Model3D rooms={massRooms} height="h-64" floorHeight={m.floorHeight} interactive status="CONCEPT MASSING"
          label={`Massing study, ${m.width} by ${m.length} metres, ${m.floors} floors`} />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {slider("Plate width", m.width, 4, Math.max(10, Math.ceil((env?.width ?? 24) * 1.2)), 0.5,
            (n) => setM({ ...m, width: n }), `${m.width} m`)}
          {slider("Plate depth", m.length, 4, Math.max(12, Math.ceil((env?.length ?? 30) * 1.2)), 0.5,
            (n) => setM({ ...m, length: n }), `${m.length} m`)}
          {slider("Floors", m.floors, 1, 12, 1, (n) => setM({ ...m, floors: n }), `${m.floors}`)}
          {slider("Floor height", m.floorHeight, 2.6, 4.5, 0.1,
            (n) => setM({ ...m, floorHeight: n }), `${m.floorHeight.toFixed(1)} m`)}
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-3)] sm:grid-cols-4">
          {([
            ["Gross area", `${gfa.toLocaleString()} m²`],
            ["Coverage", coverage != null ? `${coverage.toFixed(0)}%` : "No plot"],
            ["Plot ratio", metrics.plotArea ? (gfa / metrics.plotArea).toFixed(2) : "—"],
            ["Height", `${(m.floors * m.floorHeight).toFixed(1)} m`],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="bg-[var(--surface-3)] px-3.5 py-3">
              <dt className="text-xs font-semibold text-[var(--dim)]">{k}</dt>
              <dd className="mt-0.5 font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        {(overCap || overFloors) && (
          <p className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--danger-soft)]">
            {overCap ? `Coverage is ${coverage!.toFixed(0)}% against a recorded ${data.site!.maxCoveragePct}% cap. ` : ""}
            {overFloors ? `${m.floors} floors against a recorded maximum of ${data.site!.maxFloors}.` : ""}
            {" "}Approvals fail on these two before anyone looks at the architecture.
          </p>
        )}
        {data.site?.buildCostPerM2 ? (
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
            At your recorded {money(p.currency, data.site.buildCostPerM2)}/m², this mass is roughly{" "}
            <span className="font-bold text-[var(--accent-soft)]">{money(p.currency, gfa * data.site.buildCostPerM2)}</span> to build
            {p.budget ? `, against a ${money(p.currency, p.budget)} budget` : ""}. Order-of-magnitude only.
          </p>
        ) : (
          <p className="mt-3 text-sm text-[var(--dim)]">Add a build cost per m² in Site and the mass will price itself as you drag.</p>
        )}
      </DarkPanel>

      <DarkPanel kicker="Component library"
        title="Rooms that travel together"
        sub="Sensible starting sets, sized in real metres. They land below what's already drawn, and every room stays editable — a library should save typing, not make decisions."
        action={(
          <select aria-label="Floor for library sets" value={floor} onChange={(e) => setFloor(Number(e.target.value))}
            className={`${darkInput} w-auto`}>
            {Array.from({ length: 6 }, (_, i) => <option key={i} value={i}>{floorName(i)} floor</option>)}
          </select>
        )}>
        {message && <p className="mb-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]">{message}</p>}
        <ErrorLine error={error} />
        <ul className="grid gap-2.5 sm:grid-cols-2">
          {LIBRARY.map((set) => (
            <li key={set.key} className="rounded-lg border border-[var(--border)] px-4 py-3.5">
              <p className="font-bold">{set.name}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">{set.note}</p>
              <p className="mt-2 font-mono text-[11px] text-[var(--dim)]">
                {set.rooms.length} ROOMS · {set.rooms.reduce((s, r) => s + r[2] * r[3], 0).toFixed(0)} M²
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {set.rooms.map(([name, kind]) => (
                  <span key={name} className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-[var(--surface-3)]"
                    style={{ background: roomColor(kind) }}>{name}</span>
                ))}
              </div>
              <button type="button" disabled={addSet.isPending} onClick={() => addSet.mutate(set)}
                className={`${darkBtn} mt-3`}>
                Add to {floorName(floor).toLowerCase()} floor
              </button>
            </li>
          ))}
        </ul>
      </DarkPanel>
    </div>
  );
}
