import { Fragment, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { floorName } from "./data";
import { coordinationFlags, type Detail } from "./analysis";
import { useProjectRecord } from "./ProjectRecord";
import { ErrorLine, FIELDS, errMsg } from "./ui";
import {
  DarkEmpty, DarkField, DarkPanel, Model3D, bronzeBtn, darkBtn, darkInput,
  downloadFile, parseCsv, parseIds, slugName, toCsv, useTools, useToolsInvalidate,
  type Element,
} from "./tools";

/**
 * The BIMWorkplace lessons, rebuilt on ARCHSPHERE's model: the building as a
 * grid you can query and bulk-edit, a federation of discipline models, and
 * coordination topics that carry a viewpoint and a conversation.
 */

export const DISCIPLINES = ["Architecture", "Structure", "Electrical", "Mechanical", "Plumbing", "Fire", "Civil"] as const;
const STATUSES = ["modelled", "coordinated", "issued", "built"] as const;
const ELEMENT_TYPES = ["Wall", "Column", "Beam", "Slab", "Foundation", "Roof", "Stair", "Door", "Window",
  "Distribution board", "Cable tray", "Light fitting", "Duct", "AHU / FCU", "Pipe run", "Sanitary set",
  "Water tank", "Fire door", "Detector", "Drainage run", "Other"];

type Row = {
  ref: string; kind: "room" | "element"; id: number; discipline: string; type: string;
  name: string; level: number; material: string; quantity: number | null; unit: string;
  status: string; roomId: number | null; flagged: boolean;
};
type GroupBy = "none" | "discipline" | "level" | "type" | "material";
type ViewConfig = { query: string; discipline: string; level: string; status: string; groupBy: GroupBy };

export function BimExplorer({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const tools = useTools(p.id);
  const refresh = useToolsInvalidate(p.id, invalidate);
  const [view, setView] = useState<ViewConfig>({ query: "", discipline: "all", level: "all", status: "all", groupBy: "discipline" });
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [bulkField, setBulkField] = useState<"material" | "status" | "discipline" | "level">("material");
  const [bulkValue, setBulkValue] = useState("");
  const [viewName, setViewName] = useState("");
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const importRef = useRef<HTMLInputElement>(null);

  const flaggedRooms = useMemo(() => {
    const ids = new Set<number>();
    for (const f of coordinationFlags(data)) f.roomIds?.forEach((id) => ids.add(id));
    return ids;
  }, [data]);

  const elements = tools.data?.elements ?? [];
  const rows: Row[] = useMemo(() => [
    ...data.rooms.map((r): Row => ({
      ref: `room-${r.id}`, kind: "room", id: r.id, discipline: "Architecture", type: `Space — ${r.kind}`,
      name: r.name, level: r.floor, material: r.finish, quantity: Math.round(r.width * r.length * 10) / 10,
      unit: "m²", status: flaggedRooms.has(r.id) ? "modelled" : "coordinated", roomId: r.id,
      flagged: flaggedRooms.has(r.id),
    })),
    ...elements.map((e): Row => ({
      ref: e.reference || `el-${e.id}`, kind: "element", id: e.id, discipline: e.discipline, type: e.elementType,
      name: e.name, level: e.level, material: e.material, quantity: e.quantity, unit: e.unit,
      status: e.status, roomId: e.roomId, flagged: e.roomId != null && flaggedRooms.has(e.roomId),
    })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [data.rooms, tools.data, flaggedRooms]);

  const levels = [...new Set(rows.map((r) => r.level))].sort((a, b) => a - b);
  const visible = rows.filter((r) =>
    (view.discipline === "all" || r.discipline === view.discipline) &&
    (view.level === "all" || r.level === Number(view.level)) &&
    (view.status === "all" || r.status === view.status) &&
    `${r.ref} ${r.name} ${r.type} ${r.material} ${r.discipline}`.toLowerCase().includes(view.query.toLowerCase()));

  const groups = useMemo(() => {
    if (view.groupBy === "none") return [["All elements", visible] as [string, Row[]]];
    const map = new Map<string, Row[]>();
    for (const r of visible) {
      const key = view.groupBy === "discipline" ? r.discipline
        : view.groupBy === "level" ? `${floorName(r.level)} floor`
        : view.groupBy === "type" ? r.type
        : r.material || "No material recorded";
      map.set(key, [...(map.get(key) ?? []), r]);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [visible, view.groupBy]);

  const selected = rows.find((r) => r.ref === selectedRef) ?? null;
  const highlight = selected
    ? new Set(selected.roomId != null ? [selected.roomId] : [])
    : checked.size
      ? new Set(rows.filter((r) => checked.has(r.ref) && r.roomId != null).map((r) => r.roomId!))
      : view.query || view.discipline !== "all" || view.level !== "all" || view.status !== "all"
        ? new Set(visible.filter((r) => r.roomId != null).map((r) => r.roomId!))
        : null;

  const bulk = useMutation({
    mutationFn: () => {
      const mine = rows.filter((r) => checked.has(r.ref));
      return api.bulkEditModel({
        projectId: p.id,
        elementIds: mine.filter((r) => r.kind === "element").map((r) => r.id),
        roomIds: mine.filter((r) => r.kind === "room").map((r) => r.id),
        material: bulkField === "material" ? bulkValue : null,
        status: bulkField === "status" ? (bulkValue as (typeof STATUSES)[number]) : null,
        discipline: bulkField === "discipline" ? (bulkValue as (typeof DISCIPLINES)[number]) : null,
        level: bulkField === "level" ? Number(bulkValue) : null,
      });
    },
    onSuccess: (r) => { setMessage(`${r.updated} rows updated. Rooms take material as their finish and level as their floor; discipline and status belong to elements.`); setChecked(new Set()); },
    onError: (e) => setError(errMsg(e, "The bulk edit didn't go through.")),
    onSettled: refresh,
  });
  const saveView = useMutation({
    mutationFn: () => api.saveView({ projectId: p.id, name: viewName.trim(), config: JSON.stringify(view) }),
    onSuccess: () => setViewName(""),
    onSettled: refresh,
  });
  const removeView = useMutation({ mutationFn: (id: number) => api.deleteView({ id }), onSettled: refresh });
  const derive = useMutation({
    mutationFn: async () => {
      const existing = new Set(elements.map((e) => e.name));
      const made: string[] = [];
      const floors = [...new Set(data.rooms.map((r) => r.floor))].sort((a, b) => a - b);
      const add = async (e: Parameters<typeof api.saveElement>[0]) => {
        if (existing.has(e.name)) return;
        await api.saveElement(e);
        made.push(e.name);
      };
      for (const f of floors) {
        const fr = data.rooms.filter((r) => r.floor === f);
        const perimeters = fr.reduce((s, r) => s + 2 * (r.width + r.length), 0);
        const minX = Math.min(...fr.map((r) => r.x)), maxX = Math.max(...fr.map((r) => r.x + r.width));
        const minY = Math.min(...fr.map((r) => r.y)), maxY = Math.max(...fr.map((r) => r.y + r.length));
        const wallLength = (perimeters + 2 * (maxX - minX + (maxY - minY))) / 2;
        await add({ id: null, projectId: p.id, discipline: "Architecture", elementType: "Wall",
          name: `Walls — ${floorName(f).toLowerCase()} floor`, level: f, material: "",
          quantity: Math.round(wallLength * 10) / 10, unit: "m", status: "modelled", roomId: fr[0]?.id ?? null,
          sourceModel: "Derived from the Studio model",
          notes: "Wall length measured from the rooms, shared walls counted once. Split it into real wall types as design develops." });
        await add({ id: null, projectId: p.id, discipline: "Structure", elementType: f === 0 ? "Foundation" : "Slab",
          name: f === 0 ? "Ground slab & foundations" : `Suspended slab — ${floorName(f).toLowerCase()}`,
          level: f, material: "", quantity: Math.round(fr.reduce((s, r) => s + r.width * r.length, 0) * 10) / 10,
          unit: "m²", status: "modelled", roomId: fr[0]?.id ?? null, sourceModel: "Derived from the Studio model",
          notes: "Plan area from the model. Thickness, beams and reinforcement are the structural engineer's to design." });
      }
      for (const r of data.rooms.filter((x) => /bath|wc|toilet/i.test(`${x.kind} ${x.name}`)))
        await add({ id: null, projectId: p.id, discipline: "Plumbing", elementType: "Sanitary set",
          name: `Sanitary set — ${r.name}`, level: r.floor, material: "", quantity: 1, unit: "set",
          status: "modelled", roomId: r.id, sourceModel: "Derived from the Studio model",
          notes: "One set per bathroom in the model." });
      const top = floors[floors.length - 1];
      if (top != null)
        await add({ id: null, projectId: p.id, discipline: "Architecture", elementType: "Roof",
          name: "Roof covering", level: top, material: "",
          quantity: Math.round(data.rooms.filter((r) => r.floor === top).reduce((s, r) => s + r.width * r.length, 0) * 10) / 10,
          unit: "m²", status: "modelled", roomId: data.rooms.find((r) => r.floor === top)?.id ?? null,
          sourceModel: "Derived from the Studio model", notes: "Plan area of the top floor; pitch and eaves still to come." });
      return made.length;
    },
    onSuccess: (n) => setMessage(n ? `${n} elements derived from the rooms — walls and slabs per floor, a sanitary set per bathroom, the roof. They're measured starting points; split and specify them as design develops.` : "Everything derivable is already in the grid."),
    onError: (e) => setError(errMsg(e, "Couldn't derive the elements.")),
    onSettled: refresh,
  });

  const exportGrid = () => {
    downloadFile(`${slugName(p.name)}-bim-explorer.csv`, toCsv([
      ["ref", "discipline", "type", "name", "level", "material", "quantity", "unit", "status"],
      ...rows.map((r) => [r.ref, r.discipline, r.type, r.name, r.level, r.material, r.quantity ?? "", r.unit, r.status]),
    ]), "text/csv");
    setMessage("Spreadsheet exported. Edit it in Excel or Sheets, keep the ref column, and import it back — referenced rows update in place, new rows become elements.");
  };
  const importGrid = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try {
      const table = parseCsv(await file.text());
      const head = (table[0] ?? []).map((h) => h.trim().toLowerCase());
      const col = (name: string) => head.indexOf(name);
      if (col("name") < 0) throw new Error("That file has no name column. Export the grid first and keep its headings.");
      const get = (r: string[], name: string) => (col(name) >= 0 ? (r[col(name)] ?? "").trim() : "");
      const payload = table.slice(1).filter((r) => get(r, "name")).map((r) => ({
        ref: get(r, "ref"),
        discipline: get(r, "discipline") || "Structure",
        elementType: get(r, "type").replace(/^Space — /, "") || "Element",
        name: get(r, "name").slice(0, 160),
        level: Math.max(0, Math.min(100, Math.round(Number(get(r, "level")) || 0))),
        material: get(r, "material").slice(0, 80),
        quantity: get(r, "quantity") === "" ? null : Number(get(r, "quantity")),
        unit: get(r, "unit") || "no.",
        status: get(r, "status") || "modelled",
      })).filter((r) => r.quantity == null || Number.isFinite(r.quantity));
      const result = await api.importModelGrid({ projectId: p.id, rows: payload });
      setMessage(`Import done: ${result.updated} rows updated, ${result.created} new elements, ${result.skipped} skipped because their reference no longer exists.`);
      refresh();
    } catch (e) {
      setError(errMsg(e, "Couldn't read that spreadsheet."));
    }
    if (importRef.current) importRef.current.value = "";
  };

  return (
    <DarkPanel id="bim-explorer" kicker="BIM EXPLORER · AFTER BIMWORKPLACE"
      title="Your BIM data, in a grid"
      sub="Every space and element as a row you can query, group and bulk-edit. Pick a row and the model isolates it; pick a room in the model and its row lights up. Spaces come straight from Studio, so the grid can never disagree with the plan.">
      <div className="flex flex-wrap gap-2">
        <input aria-label="Search the model grid" value={view.query}
          onChange={(e) => setView({ ...view, query: e.target.value })}
          placeholder="Query — name, type, material…" className={`${darkInput} min-w-48 flex-1`} />
        <select aria-label="Filter by discipline" value={view.discipline}
          onChange={(e) => setView({ ...view, discipline: e.target.value })} className={`${darkInput} w-auto`}>
          <option value="all">All disciplines</option>
          {DISCIPLINES.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select aria-label="Filter by level" value={view.level}
          onChange={(e) => setView({ ...view, level: e.target.value })} className={`${darkInput} w-auto`}>
          <option value="all">All levels</option>
          {levels.map((l) => <option key={l} value={l}>{floorName(l)}</option>)}
        </select>
        <select aria-label="Filter by status" value={view.status}
          onChange={(e) => setView({ ...view, status: e.target.value })} className={`${darkInput} w-auto`}>
          <option value="all">Any status</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Group rows by" value={view.groupBy}
          onChange={(e) => setView({ ...view, groupBy: e.target.value as GroupBy })} className={`${darkInput} w-auto`}>
          <option value="discipline">Group: discipline</option>
          <option value="level">Group: level</option>
          <option value="type">Group: type</option>
          <option value="material">Group: material</option>
          <option value="none">No grouping</option>
        </select>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {(tools.data?.savedViews ?? []).map((v) => (
          <span key={v.id} className="inline-flex items-center gap-1 rounded-full border border-[#c19a5b]/60 pl-3 pr-1">
            <button type="button" className="min-h-9 text-xs font-bold text-[#dcb87a]"
              onClick={() => { try { setView({ ...view, ...(JSON.parse(v.config) as ViewConfig) }); } catch { setError("That saved view couldn't be read."); } }}>
              ◈ {v.name}
            </button>
            <button type="button" aria-label={`Delete view ${v.name}`} onClick={() => removeView.mutate(v.id)}
              className="min-h-9 px-1.5 text-slate-400 hover:text-red-300">✕</button>
          </span>
        ))}
        <input {...FIELDS.saveView.name} aria-label="Name for this view" value={viewName} onChange={(e) => setViewName(e.target.value)}
          placeholder="Save this view as…" className={`${darkInput} w-44`} />
        <button type="button" disabled={!viewName.trim() || saveView.isPending} onClick={() => saveView.mutate()} className={darkBtn}>
          Save view
        </button>
        <span className="flex-1" />
        <button type="button" onClick={exportGrid} disabled={!rows.length} className={darkBtn}>Export for Excel (CSV)</button>
        <button type="button" disabled={!rows.length} className={darkBtn}
          onClick={() => { downloadFile(`${slugName(p.name)}-model.ifc`, buildIfc4(data, elements), "application/octet-stream");
            setMessage("IFC4 file exported: project, site, building, storeys, spaces and the element register with discipline, material and status properties. Solid geometry is not written yet, and IFC import is not supported — federated discipline files stay referenced by version above until the full IFC4 milestone lands."); }}>
          Export IFC4
        </button>
        <input ref={importRef} type="file" accept=".csv,text/csv" className="sr-only" id="bim-import"
          onChange={(e) => importGrid(e.target.files?.[0])} />
        <label htmlFor="bim-import" className={`${darkBtn} inline-flex cursor-pointer items-center`}>Import edited CSV</label>
        <button type="button" disabled={!data.rooms.length || derive.isPending} onClick={() => derive.mutate()} className={darkBtn}>
          {derive.isPending ? "Deriving…" : "Derive walls & services"}
        </button>
        <button type="button" onClick={() => setAdding((a) => !a)} className={bronzeBtn}>
          {adding ? "Close" : "+ Element"}
        </button>
      </div>
      {message && <p className="mt-3 rounded-lg bg-[#2fb6d9]/10 px-4 py-2.5 text-sm leading-relaxed text-[#aee6f5]">{message}</p>}
      <ErrorLine error={error} />
      {adding && <ElementForm data={data} onDone={() => { setAdding(false); refresh(); }} />}

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="min-w-0">
          {rows.length === 0 ? (
            <DarkEmpty title="The grid is empty because the model is">
              <p>Draw rooms in Studio and they arrive here as Architecture spaces, measured. Then derive the walls, slabs and services, or add structural and MEP elements by hand.</p>
              <button type="button" onClick={() => goTab("studio")} className={`${bronzeBtn} mt-3`}>Open Studio</button>
            </DarkEmpty>
          ) : visible.length === 0 ? (
            <DarkEmpty title="Nothing matches that query">Loosen a filter — the model holds {rows.length} rows.</DarkEmpty>
          ) : (
            <div className="max-h-[34rem] overflow-auto rounded-lg border border-white/10">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead className="sticky top-0 bg-[#1c232e]">
                  <tr className="text-left font-mono text-[10px] uppercase tracking-[0.12em] text-slate-400">
                    <th className="px-2 py-2">
                      <input type="checkbox" aria-label="Select every visible row"
                        checked={visible.length > 0 && visible.every((r) => checked.has(r.ref))}
                        onChange={(e) => setChecked(e.target.checked ? new Set(visible.map((r) => r.ref)) : new Set())}
                        className="h-4 w-4 accent-[#c19a5b]" />
                    </th>
                    <th className="px-2 py-2">Element</th><th className="px-2 py-2">Discipline</th>
                    <th className="px-2 py-2">Level</th><th className="px-2 py-2">Material</th>
                    <th className="px-2 py-2 text-right">Quantity</th><th className="px-2 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map(([group, list]) => (
                    <Fragment key={group}>
                      {view.groupBy !== "none" && (
                        <tr key={`g-${group}`} className="bg-white/[0.04]">
                          <td colSpan={7} className="px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.16em] text-[#dcb87a]">
                            {group.toUpperCase()} · {list.length}
                          </td>
                        </tr>
                      )}
                      {list.map((r) => (
                        <tr key={r.ref}
                          className={`cursor-pointer border-t border-white/6 ${selectedRef === r.ref ? "bg-[#c19a5b]/15" : "hover:bg-white/[0.03]"}`}
                          onClick={() => setSelectedRef(selectedRef === r.ref ? null : r.ref)}>
                          <td className="px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" aria-label={`Select ${r.name}`} checked={checked.has(r.ref)}
                              onChange={(e) => setChecked((s) => { const n = new Set(s); if (e.target.checked) n.add(r.ref); else n.delete(r.ref); return n; })}
                              className="h-4 w-4 accent-[#c19a5b]" />
                          </td>
                          <td className="px-2 py-1.5">
                            <span className="font-semibold leading-tight">
                              {r.flagged && <span className="mr-1 text-red-400" aria-label="coordination finding">●</span>}{r.name}
                            </span>
                            <span className="block font-mono text-[10px] text-slate-500">{r.ref} · {r.type}</span>
                          </td>
                          <td className="px-2 py-1.5 text-slate-300">{r.discipline}</td>
                          <td className="px-2 py-1.5 text-slate-300">{floorName(r.level)}</td>
                          <td className="px-2 py-1.5 text-slate-300">{r.material || <span className="text-slate-500">—</span>}</td>
                          <td className="px-2 py-1.5 text-right font-mono text-[13px] text-[#aee6f5]">
                            {r.quantity != null ? `${r.quantity.toLocaleString()} ${r.unit}` : "—"}
                          </td>
                          <td className="px-2 py-1.5">
                            <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                              r.status === "built" ? "bg-emerald-500/20 text-emerald-300"
                              : r.status === "issued" ? "bg-[#2fb6d9]/20 text-[#7fd4ec]"
                              : r.status === "coordinated" ? "bg-[#c19a5b]/20 text-[#dcb87a]"
                              : "bg-white/10 text-slate-300"}`}>
                              {r.status.toUpperCase()}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {checked.size > 0 && (
            <div className="mt-3 flex flex-wrap items-end gap-2 rounded-lg border border-[#c19a5b]/50 bg-[#c19a5b]/8 px-4 py-3">
              <p className="w-full font-mono text-[10px] font-bold tracking-[0.16em] text-[#dcb87a]">
                BULK EDIT · {checked.size} ROWS SELECTED
              </p>
              <select aria-label="Property to change" value={bulkField}
                onChange={(e) => { setBulkField(e.target.value as typeof bulkField); setBulkValue(""); }}
                className={`${darkInput} w-auto`}>
                <option value="material">Material / finish</option>
                <option value="status">Status</option>
                <option value="discipline">Discipline</option>
                <option value="level">Level</option>
              </select>
              {bulkField === "status" ? (
                <select aria-label="New status" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} className={`${darkInput} w-auto`}>
                  <option value="">Choose…</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              ) : bulkField === "discipline" ? (
                <select aria-label="New discipline" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} className={`${darkInput} w-auto`}>
                  <option value="">Choose…</option>{DISCIPLINES.map((d) => <option key={d}>{d}</option>)}
                </select>
              ) : bulkField === "level" ? (
                <select aria-label="New level" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)} className={`${darkInput} w-auto`}>
                  <option value="">Choose…</option>
                  {Array.from({ length: 8 }, (_, i) => <option key={i} value={i}>{floorName(i)}</option>)}
                </select>
              ) : (
                <input {...FIELDS.bulkEditModel.material} aria-label="New material or finish" value={bulkValue} onChange={(e) => setBulkValue(e.target.value)}
                  placeholder="225 mm sandcrete block" className={`${darkInput} min-w-52 flex-1`} />
              )}
              <button type="button" disabled={bulk.isPending || (bulkField !== "material" && bulkValue === "")}
                onClick={() => bulk.mutate()} className={bronzeBtn}>Apply to {checked.size}</button>
              <button type="button" onClick={() => setChecked(new Set())} className={darkBtn}>Clear</button>
            </div>
          )}
          <p className="mt-2 font-mono text-[10px] leading-relaxed text-slate-500">
            {visible.length} OF {rows.length} ROWS · {data.rooms.length} SPACES FROM STUDIO · {elements.length} ELEMENTS · RED ● = LIVE COORDINATION FINDING
          </p>
        </div>

        <div className="min-w-0">
          <Model3D rooms={data.rooms} highlight={highlight} height="h-80" interactive status="BIM EXPLORER · LIVE MODEL"
            label={selected ? `Interactive 3D model isolating ${selected.name}` : "Interactive 3D model of the Studio rooms"}
            onSelect={(room) => setSelectedRef(`room-${room.id}`)} />
          {selected ? (
            <div className="mt-3 rounded-lg border border-white/10 bg-[#141e2c] px-4 py-3">
              <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#dcb87a]">
                ISOLATED · {selected.ref.toUpperCase()}
              </p>
              <p className="mt-0.5 font-bold">{selected.name}</p>
              <p className="text-sm text-slate-400">
                {selected.discipline} · {selected.type} · {floorName(selected.level)} floor
                {selected.quantity != null ? ` · ${selected.quantity.toLocaleString()} ${selected.unit}` : ""}
                {selected.material ? ` · ${selected.material}` : " · no material recorded"}
              </p>
              {selected.kind === "room" ? (
                <button type="button" onClick={() => goTab("studio")} className={`${darkBtn} mt-2.5`}>
                  Edit the space in Studio →
                </button>
              ) : (
                <ElementForm data={data} existing={elements.find((e) => e.id === selected.id)}
                  onDone={refresh} compact />
              )}
            </div>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              The filter is the isolation: query the grid and the model ghosts everything the
              query didn't match. Tap any room in the model to jump to its row.
            </p>
          )}
        </div>
      </div>
    </DarkPanel>
  );
}

function ElementForm({ data, existing, onDone, compact }: {
  data: Detail; existing?: Element; onDone: () => void; compact?: boolean;
}) {
  const p = data.project!;
  const [f, setF] = useState({
    discipline: existing?.discipline ?? ("Structure" as Element["discipline"]),
    elementType: existing?.elementType ?? "Wall",
    name: existing?.name ?? "",
    level: existing?.level ?? 0,
    material: existing?.material ?? "",
    quantity: existing?.quantity?.toString() ?? "",
    unit: existing?.unit ?? "no.",
    status: existing?.status ?? ("modelled" as Element["status"]),
    roomId: existing?.roomId?.toString() ?? "",
    sourceModel: existing?.sourceModel ?? "",
    notes: existing?.notes ?? "",
    reference: existing?.reference ?? "",
    thicknessMm: existing?.thicknessMm?.toString() ?? "",
    lengthM: existing?.lengthM?.toString() ?? "",
    heightM: existing?.heightM?.toString() ?? "",
    spec: existing?.spec ?? "",
    fireRating: existing?.fireRating ?? "",
    thermalValue: existing?.thermalValue ?? "",
    acousticValue: existing?.acousticValue ?? "",
    unitCost: existing?.unitCost?.toString() ?? "",
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveElement({
      id: existing?.id ?? null, projectId: p.id, discipline: f.discipline,
      elementType: f.elementType, name: f.name.trim(), level: f.level, material: f.material,
      quantity: f.quantity === "" ? null : Number(f.quantity), unit: f.unit, status: f.status,
      roomId: f.roomId === "" ? null : Number(f.roomId), sourceModel: f.sourceModel, notes: f.notes,
      reference: f.reference.trim(),
      thicknessMm: f.thicknessMm === "" ? null : Number(f.thicknessMm),
      lengthM: f.lengthM === "" ? null : Number(f.lengthM),
      heightM: f.heightM === "" ? null : Number(f.heightM),
      spec: f.spec,
      fireRating: f.fireRating, thermalValue: f.thermalValue, acousticValue: f.acousticValue,
      unitCost: f.unitCost === "" ? null : Number(f.unitCost),
      widthM: existing?.widthM ?? null, depthM: existing?.depthM ?? null,
      xM: existing?.xM ?? null, yM: existing?.yM ?? null,
      rotationDeg: existing?.rotationDeg ?? 0,
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the element.")),
  });
  const remove = useMutation({
    mutationFn: () => api.deleteElement({ id: existing!.id }),
    onSuccess: onDone,
  });
  return (
    <form className={compact ? "mt-3" : "mt-4 rounded-lg border border-white/10 bg-[#141e2c] px-4 py-4"}
      onSubmit={(e) => {
        e.preventDefault();
        if (!f.name.trim()) { setError("Name the element first."); return; }
        setError(""); save.mutate();
      }}>
      <div className="grid gap-2 sm:grid-cols-3">
        <DarkField label="Element name" className="sm:col-span-2">
          <input {...FIELDS.saveElement.name} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="C1–C8 columns, ground to first" className={darkInput} />
        </DarkField>
        <DarkField label="Discipline">
          <select value={f.discipline} onChange={(e) => setF({ ...f, discipline: e.target.value as Element["discipline"] })} className={darkInput}>
            {DISCIPLINES.map((d) => <option key={d}>{d}</option>)}
          </select>
        </DarkField>
        <DarkField label="Type">
          <select value={f.elementType} onChange={(e) => setF({ ...f, elementType: e.target.value })} className={darkInput}>
            {[...new Set([f.elementType, ...ELEMENT_TYPES])].map((t) => <option key={t}>{t}</option>)}
          </select>
        </DarkField>
        <DarkField label="Level">
          <select value={f.level} onChange={(e) => setF({ ...f, level: Number(e.target.value) })} className={darkInput}>
            {Array.from({ length: 10 }, (_, i) => <option key={i} value={i}>{floorName(i)}</option>)}
          </select>
        </DarkField>
        <DarkField label="Status">
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Element["status"] })} className={darkInput}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </DarkField>
        <DarkField label="Material">
          <input {...FIELDS.saveElement.material} value={f.material} onChange={(e) => setF({ ...f, material: e.target.value })} placeholder="C25/30 concrete" className={darkInput} />
        </DarkField>
        <DarkField label="Quantity">
          <input {...FIELDS.saveElement.quantity} inputMode="decimal" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} className={darkInput} />
        </DarkField>
        <DarkField label="Unit">
          <input {...FIELDS.saveElement.unit} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} className={darkInput} />
        </DarkField>
        <DarkField label="Sits in (room)">
          <select value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })} className={darkInput}>
            <option value="">Whole building</option>
            {data.rooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {floorName(r.floor)}</option>)}
          </select>
        </DarkField>
        <DarkField label="Source model">
          <input {...FIELDS.saveElement.sourceModel} value={f.sourceModel} onChange={(e) => setF({ ...f, sourceModel: e.target.value })} placeholder="Structure V3 (IFC)" className={darkInput} />
        </DarkField>
        <DarkField label="Reference">
          <input {...FIELDS.saveElement.reference} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="Element reference" className={darkInput} />
        </DarkField>
        <DarkField label="Thickness (mm)">
          <input {...FIELDS.saveElement.thicknessMm} inputMode="numeric" value={f.thicknessMm} onChange={(e) => setF({ ...f, thicknessMm: e.target.value })} placeholder="225" className={darkInput} />
        </DarkField>
        <DarkField label="Length (m)">
          <input {...FIELDS.saveElement.lengthM} inputMode="decimal" value={f.lengthM} onChange={(e) => setF({ ...f, lengthM: e.target.value })} className={darkInput} />
        </DarkField>
        <DarkField label="Height (m)">
          <input {...FIELDS.saveElement.heightM} inputMode="decimal" value={f.heightM} onChange={(e) => setF({ ...f, heightM: e.target.value })} className={darkInput} />
        </DarkField>
        <DarkField label="Specification" className="sm:col-span-2">
          <input {...FIELDS.saveElement.spec} value={f.spec} onChange={(e) => setF({ ...f, spec: e.target.value })} placeholder="Build-up and finish as specified" className={darkInput} />
        </DarkField>
        <DarkField label="Fire rating">
          <input {...FIELDS.saveElement.fireRating} value={f.fireRating} onChange={(e) => setF({ ...f, fireRating: e.target.value })} placeholder="e.g. 60 min" className={darkInput} />
        </DarkField>
        <DarkField label="Thermal value">
          <input {...FIELDS.saveElement.thermalValue} value={f.thermalValue} onChange={(e) => setF({ ...f, thermalValue: e.target.value })} placeholder="e.g. U 0.30 W/m²K" className={darkInput} />
        </DarkField>
        <DarkField label="Acoustic value">
          <input {...FIELDS.saveElement.acousticValue} value={f.acousticValue} onChange={(e) => setF({ ...f, acousticValue: e.target.value })} placeholder="e.g. Rw 45 dB" className={darkInput} />
        </DarkField>
        <DarkField label="Unit cost (recorded)">
          <input {...FIELDS.saveElement.unitCost} inputMode="decimal" value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: e.target.value })} placeholder="Per unit, project currency" className={darkInput} />
        </DarkField>
        <DarkField label="Notes">
          <input {...FIELDS.saveElement.notes} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={darkInput} />
        </DarkField>
      </div>
      <ErrorLine error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={save.isPending} className={bronzeBtn}>
          {existing ? "Save element" : "Add to the grid"}
        </button>
        {existing && (
          <button type="button" onClick={() => remove.mutate()}
            className="min-h-10 rounded-lg border border-red-400/50 px-3.5 text-xs font-bold text-red-300">
            Delete element
          </button>
        )}
      </div>
    </form>
  );
}

/* ---------------- Federated models ---------------- */

export function FederatedModels({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const tools = useTools(p.id);
  const refresh = useToolsInvalidate(p.id, invalidate);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ discipline: "Architecture", name: "", version: "V1", sourceFile: "", documentId: "", author: "", notes: "" });
  const [error, setError] = useState("");
  const models = tools.data?.disciplineModels ?? [];

  const save = useMutation({
    mutationFn: (args: Parameters<typeof api.saveDisciplineModel>[0]) => api.saveDisciplineModel(args),
    onSuccess: () => { setAdding(false); setF({ ...f, name: "", sourceFile: "" }); },
    onError: (e) => setError(errMsg(e, "Couldn't register the model.")),
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: (id: number) => api.deleteDisciplineModel({ id }), onSettled: refresh });

  return (
    <DarkPanel kicker="FEDERATION · REFERENCE, DON'T COPY"
      title="Discipline models"
      sub="Architecture, Structure and MEP keep their own models and their own authors. ARCHSPHERE federates them by reference — one active version per discipline, the source file named, nothing silently copied or converted. IFC4 exchange is the Phase-1 interoperability milestone that will read these files properly."
      action={<button type="button" onClick={() => setAdding((a) => !a)} className={bronzeBtn}>{adding ? "Close" : "+ Model version"}</button>}>
      <div className="rounded-lg border border-[#c19a5b]/40 bg-[#c19a5b]/8 px-4 py-3">
        <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#dcb87a]">ARCHSPHERE STUDIO · ALWAYS LIVE</p>
        <p className="mt-0.5 font-bold">The room model — {data.rooms.length} spaces, {data.rooms.reduce((s, r) => s + r.width * r.length, 0).toFixed(0)} m²</p>
        <p className="text-sm text-slate-400">
          This one isn't a reference. It's the model the grid, the materials, the clash run and the
          BOQ all read, so it can't drift out of date with itself.
        </p>
      </div>

      {adding && (
        <form className="mt-4 grid gap-2 sm:grid-cols-3" onSubmit={(e) => {
          e.preventDefault();
          if (!f.name.trim()) { setError("Name the model first."); return; }
          setError("");
          save.mutate({ id: null, projectId: p.id, discipline: f.discipline, name: f.name.trim(),
            version: f.version || "V1", sourceFile: f.sourceFile,
            documentId: f.documentId === "" ? null : Number(f.documentId),
            author: f.author, active: true, notes: f.notes });
        }}>
          <DarkField label="Discipline">
            <select value={f.discipline} onChange={(e) => setF({ ...f, discipline: e.target.value })} className={darkInput}>
              {["Architecture", "Structure", "MEP", "Electrical", "Mechanical", "Plumbing", "Civil", "Landscape"].map((d) => <option key={d}>{d}</option>)}
            </select>
          </DarkField>
          <DarkField label="Model name">
            <input {...FIELDS.saveDisciplineModel.name} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Structural frame" className={darkInput} />
          </DarkField>
          <DarkField label="Version">
            <input {...FIELDS.saveDisciplineModel.version} value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} className={darkInput} />
          </DarkField>
          <DarkField label="Source file (referenced, not copied)">
            <input {...FIELDS.saveDisciplineModel.sourceFile} value={f.sourceFile} onChange={(e) => setF({ ...f, sourceFile: e.target.value })} placeholder="STR-MOD-001_V3.ifc" className={darkInput} />
          </DarkField>
          <DarkField label="Or link an uploaded file">
            <select value={f.documentId} onChange={(e) => setF({ ...f, documentId: e.target.value })} className={darkInput}>
              <option value="">Not uploaded here</option>
              {data.documents.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </DarkField>
          <DarkField label="Author / firm">
            <input {...FIELDS.saveDisciplineModel.author} value={f.author} onChange={(e) => setF({ ...f, author: e.target.value })} className={darkInput} />
          </DarkField>
          <div className="sm:col-span-3">
            <ErrorLine error={error} />
            <button type="submit" disabled={save.isPending} className={`${bronzeBtn} mt-1`}>
              Register and make active
            </button>
          </div>
        </form>
      )}

      {models.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-slate-400">
          No external discipline models registered yet. When the structural engineer sends an IFC or
          the MEP team shares a model, register the version here — coordination topics and grid
          elements can then say which model they came from.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {[...new Set(models.map((m) => m.discipline))].map((discipline) => (
            <li key={discipline} className="rounded-lg border border-white/10 px-4 py-3">
              <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-slate-400">{discipline.toUpperCase()}</p>
              <ul className="mt-2 divide-y divide-white/6">
                {models.filter((m) => m.discipline === discipline).map((m) => {
                  const doc = data.documents.find((d) => d.id === m.documentId);
                  return (
                    <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${m.active ? "bg-emerald-400" : "bg-slate-600"}`} aria-hidden />
                      <span className="min-w-40 flex-1">
                        <span className="font-semibold">{m.name} <span className="font-mono text-xs text-[#dcb87a]">{m.version}</span></span>
                        <span className="block font-mono text-[10px] text-slate-500">
                          {[m.sourceFile || doc?.name || "SOURCE FILE NOT NAMED", m.author, m.createdAt.slice(0, 10)].filter(Boolean).join(" · ").toUpperCase()}
                        </span>
                        {m.notes && <span className="block text-xs text-slate-400">{m.notes}</span>}
                      </span>
                      {doc && (
                        <a href={doc.url} target="_blank" rel="noreferrer" className={`${darkBtn} inline-flex items-center`}>
                          Open file
                        </a>
                      )}
                      {m.active ? (
                        <span className="font-mono text-[10px] font-bold text-emerald-300">ACTIVE IN FEDERATION</span>
                      ) : (
                        <button type="button" disabled={save.isPending} className={darkBtn}
                          onClick={() => save.mutate({ id: m.id, projectId: p.id, discipline: m.discipline, name: m.name,
                            version: m.version, sourceFile: m.sourceFile, documentId: m.documentId,
                            author: m.author, active: true, notes: m.notes })}>
                          Make active
                        </button>
                      )}
                      <button type="button" aria-label={`Remove ${m.name} ${m.version}`} onClick={() => remove.mutate(m.id)}
                        className="min-h-9 px-2 text-slate-400 hover:text-red-300">✕</button>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </DarkPanel>
  );
}

/* ---------------- Coordination topics (BCF pattern) ---------------- */

const xml = (s: string) => s.replace(/[<>&"']/g, (c) =>
  ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]!));

export function CoordinationTopics({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const tools = useTools(p.id);
  const record = useProjectRecord(p.id);
  const refresh = useToolsInvalidate(p.id, invalidate);
  const [openId, setOpenId] = useState<number | null>(null);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [newTopic, setNewTopic] = useState(false);
  const bcfRef = useRef<HTMLInputElement>(null);
  const topics = record.data?.issues ?? [];
  const comments = tools.data?.comments ?? [];
  const flags = coordinationFlags(data);

  /* Geometry clashes: placed elements from different disciplines whose
   * plan footprints overlap on the same level, and openings/fixtures
   * sitting inside structural elements. Measured from the model the
   * user placed in Studio — no geometry, no invented clash. */
  const geometryClashes = (() => {
    const els = (tools.data?.elements ?? []).filter(
      (e) => e.xM != null && e.yM != null && e.widthM && e.depthM);
    const out: { title: string; discipline: string; severity: "high" | "medium" | "low";
      description: string; sourceKey: string; viewpoint: string; roomIds: string; assignee: string }[] = [];
    const roleFor = (d: string) => d === "Structure" ? "Structural engineer"
      : d === "Electrical" ? "Electrical engineer"
      : d === "Mechanical" ? "Mechanical engineer"
      : d === "Plumbing" ? "Plumbing engineer" : "Architect";
    for (let i = 0; i < els.length; i++) {
      for (let j = i + 1; j < els.length; j++) {
        const a = els[i]!, b = els[j]!;
        if (a.level !== b.level || a.discipline === b.discipline) continue;
        const ox = Math.min(a.xM! + a.widthM!, b.xM! + b.widthM!) - Math.max(a.xM!, b.xM!);
        const oy = Math.min(a.yM! + a.depthM!, b.yM! + b.depthM!) - Math.max(a.yM!, b.yM!);
        if (ox <= 0.02 || oy <= 0.02) continue;
        const structural = a.discipline === "Structure" || b.discipline === "Structure";
        const opening = /door|window/i.test(`${a.elementType} ${b.elementType}`);
        out.push({
          title: `Clash: ${a.name} (${a.discipline}) × ${b.name} (${b.discipline})`.slice(0, 240),
          discipline: structural ? "Structure" : "Coordination",
          severity: structural || opening ? "high" : "medium",
          description: `Plan footprints overlap by ${(ox * oy).toFixed(2)} m² on the ${floorName(a.level).toLowerCase()} floor. ` +
            (structural && opening
              ? "An opening inside a structural element needs the structural engineer's detail before it is cut."
              : "Move one element in Studio, or record why the overlap is intentional (sleeve, riser, shared zone)."),
          sourceKey: `geom-clash-${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`,
          viewpoint: `Studio plan · ${floorName(a.level)} floor · ${a.name} at ${a.xM}, ${a.yM} m × ${b.name} at ${b.xM}, ${b.yM} m`,
          roomIds: JSON.stringify([a.roomId, b.roomId].filter((x): x is number => x != null)),
          assignee: roleFor(structural ? "Structure" : b.discipline),
        });
      }
    }
    return out.slice(0, 60);
  })();

  const run = useMutation({
    mutationFn: () => api.runCoordinationTopics({
      projectId: p.id,
      topics: [...geometryClashes, ...flags.map((f) => {
        const rooms = (f.roomIds ?? []).map((id) => data.rooms.find((r) => r.id === id)).filter(Boolean);
        return {
          title: f.title.slice(0, 240), discipline: f.system, severity: f.severity,
          description: f.detail, sourceKey: f.key,
          viewpoint: rooms.length
            ? `Studio model · ${floorName(rooms[0]!.floor)} floor · ${rooms.map((r) => `${r!.name} at ${r!.x}, ${r!.y} m`).join(" + ")}`
            : "Project record — no single viewpoint",
          roomIds: JSON.stringify(f.roomIds ?? []),
          assignee: "",
        };
      })],
    }),
    onSuccess: (r) => setMessage(
      r.created
        ? `Clash run done: ${r.created} topics raised with viewpoints${r.alreadyOpen ? `, ${r.alreadyOpen} findings already had an open topic` : ""}.`
        : r.alreadyOpen ? "Clash run done — every finding already has an open topic, so nothing was duplicated."
        : "Clean run. The model raised no findings to turn into topics."),
    onError: (e) => setError(errMsg(e, "The clash run didn't complete.")),
    onSettled: refresh,
  });

  const exportBcf = () => {
    const body = topics.map((t, i) => {
      const thread = comments.filter((c) => c.issueId === t.id);
      return `  <Topic Guid="archsphere-${p.id}-${t.id}" TopicType="${xml(t.discipline)}" TopicStatus="${xml(t.status)}">
    <ReferenceLink>ARCHSPHERE project ${p.id} · topic ${i + 1}</ReferenceLink>
    <Title>${xml(t.title)}</Title>
    <Priority>${xml(t.severity)}</Priority>
    <CreationDate>${xml(t.createdAt)}</CreationDate>
    <AssignedTo>${xml(t.assignee)}</AssignedTo>
    <Description>${xml(t.description)}</Description>
    <Viewpoint>${xml(t.viewpoint)}</Viewpoint>
    <Markup>${xml(t.markup)}</Markup>
    <Components>${parseIds(t.roomIds).map((id) => `<Component IfcGuid="room-${id}" />`).join("")}</Components>
${thread.map((c) => `    <Comment Author="${xml(c.author)}" Date="${xml(c.createdAt)}">${xml(c.body)}</Comment>`).join("\n")}
  </Topic>`;
    }).join("\n");
    downloadFile(`${slugName(p.name)}-coordination-topics.bcf.xml`,
      `<?xml version="1.0" encoding="UTF-8"?>\n<!-- BCF-style export from ARCHSPHERE, ${data.today}. Topics, viewpoints, markup, components and comments in the BCF shape; full BCF 3.0 packaging is the Phase-1 interoperability milestone. -->\n<Markup Project="${xml(p.name)}" Exported="${data.today}">\n${body}\n</Markup>\n`,
      "application/xml");
    setMessage(`${topics.length} topics exported in the BCF shape — viewpoint, markup, components and the whole comment thread travel with each one.`);
  };

  const importBcf = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    try {
      const doc = new DOMParser().parseFromString(await file.text(), "text/xml");
      const nodes = Array.from(doc.querySelectorAll("Topic"));
      if (!nodes.length) { setError("No Topic elements found in that file — BCF-style XML with Topic entries is what imports here."); return; }
      const text = (node: { querySelector: (t: string) => { textContent: string | null } | null }, tag: string) => node.querySelector(tag)?.textContent?.trim() ?? "";
      const parsed = nodes.slice(0, 200).map((node) => {
        const severityRaw = (text(node, "Priority") || node.getAttribute("Priority") || "").toLowerCase();
        const statusRaw = (node.getAttribute("TopicStatus") || text(node, "TopicStatus") || "open").toLowerCase().replace(/[\s-]+/g, "_");
        return {
          title: (text(node, "Title") || "Imported coordination topic").slice(0, 240),
          discipline: (node.getAttribute("TopicType") || text(node, "TopicType") || "Coordination").slice(0, 60),
          severity: (["low", "medium", "high"].includes(severityRaw) ? severityRaw : "medium") as "low" | "medium" | "high",
          status: (["open", "in_review", "resolved", "closed"].includes(statusRaw) ? statusRaw : "open") as "open" | "in_review" | "resolved" | "closed",
          assignee: text(node, "AssignedTo").slice(0, 120),
          description: text(node, "Description").slice(0, 2000),
          sourceKey: `bcf-${node.getAttribute("Guid") || text(node, "Title")}`.slice(0, 120),
        };
      });
      const result = await api.importBcfTopics({ projectId: p.id, topics: parsed });
      setMessage(`BCF import done: ${result.created} topics added with their status and assignee${result.alreadyOpen ? `, ${result.alreadyOpen} already open and skipped` : ""}. Viewpoints and snapshots from packaged BCF 3.0 files are not read yet — that stays part of the interoperability milestone.`);
      refresh();
    } catch (e) {
      setError(errMsg(e, "That BCF file couldn't be imported."));
    } finally {
      if (bcfRef.current) bcfRef.current.value = "";
    }
  };

  const visible = filter === "open" ? topics.filter((t) => t.status === "open" || t.status === "in_review") : topics;

  return (
    <DarkPanel id="coordination-topics" kicker="COORDINATION TOPICS · BCF PATTERN"
      title="Issues that remember where you were standing"
      sub="A topic isn't a line in a spreadsheet. It carries the viewpoint it was found from, the rooms it touches, markup, an owner, a status and the conversation. The clash run checks model flags plus placed-element geometry across disciplines — doors and windows inside structure, services through each other — and raises assigned topics itself."
      action={(
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={run.isPending} onClick={() => run.mutate()} className={bronzeBtn}>
            {run.isPending ? "Running…" : `Run clashes → topics (${flags.length + geometryClashes.length})`}
          </button>
          <button type="button" disabled={!topics.length} onClick={exportBcf} className={darkBtn}>BCF-style export</button>
          <input ref={bcfRef} type="file" accept=".xml,.bcfxml,text/xml,application/xml" className="sr-only" id="bcf-import"
            onChange={(e) => void importBcf(e.target.files?.[0])} />
          <label htmlFor="bcf-import" className={`${darkBtn} inline-flex cursor-pointer items-center`}>Import BCF topics</label>
          <button type="button" onClick={() => setNewTopic((n) => !n)} className={darkBtn}>+ Topic</button>
        </div>
      )}>
      {message && <p className="rounded-lg bg-[#2fb6d9]/10 px-4 py-2.5 text-sm leading-relaxed text-[#aee6f5]">{message}</p>}
      <ErrorLine error={error} />
      {newTopic && <TopicForm data={data} onDone={() => { setNewTopic(false); refresh(); }} />}

      <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Topic filter">
        {(["open", "all"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`min-h-9 rounded-full px-3.5 text-xs font-bold ${filter === f ? "bg-[#c19a5b] text-[#221806]" : "border border-white/15 text-slate-400"}`}>
            {f === "open" ? `Needs attention ${topics.filter((t) => t.status === "open" || t.status === "in_review").length}` : `All topics ${topics.length}`}
          </button>
        ))}
        <span className="ml-2 font-mono text-[10px] text-slate-500">
          {topics.filter((t) => t.severity === "high" && t.status !== "closed" && t.status !== "resolved").length} HIGH SEVERITY OPEN
        </span>
      </div>

      {visible.length === 0 ? (
        <div className="mt-4">
          <DarkEmpty title={topics.length ? "Nothing needs attention" : "No topics yet"}>
            {topics.length
              ? "Every topic is resolved or closed. The full history is under All topics."
              : "Run the clash check and ARCHSPHERE raises a topic per finding, each with its viewpoint. Or raise one by hand from a site visit."}
          </DarkEmpty>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {visible.map((t) => (
            <TopicRow key={t.id} data={data} topic={t}
              thread={comments.filter((c) => c.issueId === t.id)}
              open={openId === t.id} onToggle={() => setOpenId(openId === t.id ? null : t.id)}
              refresh={refresh} goTab={goTab} />
          ))}
        </ul>
      )}
    </DarkPanel>
  );
}

type Topic = NonNullable<ReturnType<typeof useProjectRecord>["data"]>["issues"][number];

function TopicRow({ data, topic: t, thread, open, onToggle, refresh, goTab }: {
  data: Detail; topic: Topic; thread: { id: number; author: string; body: string; createdAt: string }[];
  open: boolean; onToggle: () => void; refresh: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const [comment, setComment] = useState("");
  const [author, setAuthor] = useState("");
  const [markup, setMarkup] = useState(t.markup);
  const [assignee, setAssignee] = useState(t.assignee);
  const roomIds = parseIds(t.roomIds);

  const update = useMutation({
    mutationFn: (patch: Partial<Topic>) => api.saveIssue({
      id: t.id, projectId: p.id, title: t.title, discipline: t.discipline, severity: t.severity,
      status: patch.status ?? t.status, assignee: patch.assignee ?? assignee,
      description: t.description, sourceKey: t.sourceKey, viewpoint: t.viewpoint,
      markup: patch.markup ?? markup, roomIds: t.roomIds,
    }),
    onSettled: refresh,
  });
  const post = useMutation({
    mutationFn: () => api.addIssueComment({ issueId: t.id, projectId: p.id, author: author.trim(), body: comment.trim() }),
    onSuccess: () => setComment(""),
    onSettled: refresh,
  });

  return (
    <li className={`rounded-lg border ${t.severity === "high" && t.status === "open" ? "border-red-400/50 bg-red-500/[0.05]" : "border-white/10"}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full px-4 py-3 text-left">
        <span className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
            t.severity === "high" ? "bg-red-500/20 text-red-300" : t.severity === "medium" ? "bg-[#e8a13a]/20 text-[#f2c14e]" : "bg-white/10 text-slate-300"}`}>
            {t.severity.toUpperCase()}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-wide text-[#7fd4ec]">{t.discipline}</span>
          <span className="font-mono text-[10px] uppercase text-slate-500">{t.status.replace("_", " ")}</span>
          {thread.length > 0 && <span className="font-mono text-[10px] text-slate-500">{thread.length} COMMENT{thread.length === 1 ? "" : "S"}</span>}
          {t.assignee && <span className="text-xs text-slate-400">→ {t.assignee}</span>}
        </span>
        <span className="mt-1 block font-semibold leading-snug">{t.title}</span>
        {t.viewpoint && <span className="mt-0.5 block font-mono text-[10px] text-slate-500">◈ {t.viewpoint.toUpperCase()}</span>}
      </button>

      {open && (
        <div className="grid gap-4 border-t border-white/8 px-4 py-4 lg:grid-cols-2">
          <div>
            {roomIds.length > 0 && (
              <Model3D rooms={data.rooms} highlight={new Set(roomIds)} height="h-52" interactive status="COORDINATION TOPIC"
                label={`Viewpoint for ${t.title}`} />
            )}
            <p className="mt-3 text-sm leading-relaxed text-slate-300">{t.description || "No description yet."}</p>
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={`Status of ${t.title}`}>
              {(["open", "in_review", "resolved", "closed"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={t.status === s} disabled={update.isPending}
                  onClick={() => update.mutate({ status: s })}
                  className={`min-h-9 rounded-full px-3 text-xs font-bold ${t.status === s ? "bg-[#c19a5b] text-[#221806]" : "border border-white/15 text-slate-400"}`}>
                  {s.replace("_", " ")}
                </button>
              ))}
              {roomIds.length > 0 && (
                <button type="button" onClick={() => goTab("studio")} className={darkBtn}>Fix in Studio</button>
              )}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <DarkField label="Assignee">
                <input {...FIELDS.saveIssue.assignee} value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="Structural engineer" className={darkInput} />
              </DarkField>
              <DarkField label="Markup — what you circled, in words">
                <input {...FIELDS.saveIssue.markup} value={markup} onChange={(e) => setMarkup(e.target.value)} placeholder="Beam drops into the door head, grid B2" className={darkInput} />
              </DarkField>
            </div>
            <button type="button" disabled={update.isPending} onClick={() => update.mutate({})} className={`${darkBtn} mt-2`}>
              Save assignee & markup
            </button>
          </div>

          <div>
            <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-slate-400">THE CONVERSATION</p>
            {thread.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">No comments yet. The decision belongs here, not in a chat thread nobody can find in six months.</p>
            ) : (
              <ul className="mt-2 space-y-2.5">
                {thread.map((c) => (
                  <li key={c.id} className="rounded-lg bg-white/[0.04] px-3.5 py-2.5">
                    <p className="font-mono text-[10px] text-slate-500">{c.author.toUpperCase()} · {c.createdAt.slice(0, 10)}</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed">{c.body}</p>
                  </li>
                ))}
              </ul>
            )}
            <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) post.mutate(); }}>
              <input {...FIELDS.addIssueComment.author} aria-label="Your name for the comment" value={author} onChange={(e) => setAuthor(e.target.value)}
                placeholder="Name (defaults to workspace owner)" className={darkInput} />
              <textarea {...FIELDS.addIssueComment.body} aria-label={`Comment on ${t.title}`} value={comment} onChange={(e) => setComment(e.target.value)}
                rows={3} placeholder="What was agreed, and what happens next…" className={darkInput} />
              <button type="submit" disabled={!comment.trim() || post.isPending} className={bronzeBtn}>Post comment</button>
            </form>
          </div>
        </div>
      )}
    </li>
  );
}

function TopicForm({ data, onDone }: { data: Detail; onDone: () => void }) {
  const p = data.project!;
  const [f, setF] = useState({ title: "", discipline: "Coordination", severity: "medium" as "low" | "medium" | "high", assignee: "", description: "", viewpoint: "", markup: "", roomId: "" });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveIssue({
      id: null, projectId: p.id, title: f.title.trim(), discipline: f.discipline, severity: f.severity,
      status: "open", assignee: f.assignee, description: f.description, sourceKey: "",
      viewpoint: f.viewpoint, markup: f.markup,
      roomIds: JSON.stringify(f.roomId === "" ? [] : [Number(f.roomId)]),
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't raise the topic.")),
  });
  return (
    <form className="mt-4 grid gap-2 rounded-lg border border-white/10 bg-[#141e2c] px-4 py-4 sm:grid-cols-3"
      onSubmit={(e) => { e.preventDefault(); if (!f.title.trim()) { setError("Give the topic a title."); return; } setError(""); save.mutate(); }}>
      <DarkField label="Topic" className="sm:col-span-2">
        <input {...FIELDS.saveIssue.title} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Drainage fall doesn't reach the channel" className={darkInput} />
      </DarkField>
      <DarkField label="Discipline">
        <select value={f.discipline} onChange={(e) => setF({ ...f, discipline: e.target.value })} className={darkInput}>
          {["Coordination", ...DISCIPLINES, "Site", "Regulations"].map((d) => <option key={d}>{d}</option>)}
        </select>
      </DarkField>
      <DarkField label="Severity">
        <select value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value as typeof f.severity })} className={darkInput}>
          <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
        </select>
      </DarkField>
      <DarkField label="Assignee">
        <input {...FIELDS.saveIssue.assignee} value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })} className={darkInput} />
      </DarkField>
      <DarkField label="Room it touches">
        <select value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })} className={darkInput}>
          <option value="">Whole project</option>
          {data.rooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {floorName(r.floor)}</option>)}
        </select>
      </DarkField>
      <DarkField label="Viewpoint" className="sm:col-span-2">
        <input {...FIELDS.saveIssue.viewpoint} value={f.viewpoint} onChange={(e) => setF({ ...f, viewpoint: e.target.value })} placeholder="Ground floor, looking at the rear channel from the kitchen" className={darkInput} />
      </DarkField>
      <DarkField label="Markup">
        <input {...FIELDS.saveIssue.markup} value={f.markup} onChange={(e) => setF({ ...f, markup: e.target.value })} className={darkInput} />
      </DarkField>
      <DarkField label="Description" className="sm:col-span-3">
        <textarea {...FIELDS.saveIssue.description} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={2} className={darkInput} />
      </DarkField>
      <div className="sm:col-span-3">
        <ErrorLine error={error} />
        <button type="submit" disabled={save.isPending} className={`${bronzeBtn} mt-1`}>Raise topic</button>
      </div>
    </form>
  );
}

/* ---------------- IFC4 export (register-level) ---------------- */

const IFC_CLASS: Record<string, string> = {
  Wall: "IFCWALL", Column: "IFCCOLUMN", Beam: "IFCBEAM", Slab: "IFCSLAB",
  Foundation: "IFCFOOTING", Roof: "IFCROOF", Stair: "IFCSTAIR", Door: "IFCDOOR",
  Window: "IFCWINDOW", "Distribution board": "IFCELECTRICDISTRIBUTIONBOARD",
  "Cable tray": "IFCCABLECARRIERSEGMENT", "Light fitting": "IFCLIGHTFIXTURE",
  Duct: "IFCDUCTSEGMENT", "AHU / FCU": "IFCUNITARYEQUIPMENT",
  "Pipe run": "IFCPIPESEGMENT", "Sanitary set": "IFCSANITARYTERMINAL",
  "Water tank": "IFCTANK", "Fire door": "IFCDOOR", Detector: "IFCSENSOR",
  "Drainage run": "IFCPIPESEGMENT",
};
const stepStr = (v: string) => `'${v.replace(/[^\x20-\x7E]/g, "-").replace(/'/g, "''").slice(0, 120)}'`;
const guid22 = (seed: string) => {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
  let h = 2166136261;
  let out = "";
  for (let i = 0; i < 22; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i % Math.max(1, seed.length)) ^ i, 16777619) >>> 0;
    // A compressed IFC GlobalId's first character is restricted to 0-3.
    out += i === 0 ? String(h % 4) : alphabet[h % 64];
  }
  return out;
};

/**
 * Register-level IFC4 (STEP) export of the recorded model: spatial
 * structure, spaces and elements with ARCHSPHERE properties. Solid
 * geometry is deliberately not claimed — placed dimensions travel as
 * properties until full geometry exchange lands.
 */
function buildIfc4(data: Detail, elements: Element[]): string {
  const p = data.project!;
  const lines: string[] = [];
  let n = 0;
  const add = (body: string) => { lines.push(`#${++n}=${body};`); return n; };
  const owner = add("IFCOWNERHISTORY($,$,$,.ADDED.,$,$,$,0)");
  const project = add(`IFCPROJECT('${guid22(`project-${p.id}`)}',#${owner},${stepStr(p.name)},$,$,$,$,$,$)`);
  const site = add(`IFCSITE('${guid22(`site-${p.id}`)}',#${owner},${stepStr([p.location, p.country].filter(Boolean).join(", ") || "Site")},$,$,$,$,$,.ELEMENT.,$,$,$,$,$)`);
  const building = add(`IFCBUILDING('${guid22(`building-${p.id}`)}',#${owner},${stepStr(p.name)},$,$,$,$,$,.ELEMENT.,$,$,$)`);
  add(`IFCRELAGGREGATES('${guid22(`agg-site-${p.id}`)}',#${owner},$,$,#${project},(#${site}))`);
  add(`IFCRELAGGREGATES('${guid22(`agg-building-${p.id}`)}',#${owner},$,$,#${site},(#${building}))`);
  const floors = [...new Set([...data.rooms.map((r) => r.floor), ...elements.map((e) => e.level)])].sort((a, b) => a - b);
  const storeyByFloor = new Map<number, number>();
  for (const floor of floors.length ? floors : [0]) {
    const storey = add(`IFCBUILDINGSTOREY('${guid22(`storey-${p.id}-${floor}`)}',#${owner},${stepStr(floorName(floor))},$,$,$,$,$,.ELEMENT.,${(floor * 3.1).toFixed(2)})`);
    storeyByFloor.set(floor, storey);
    add(`IFCRELAGGREGATES('${guid22(`agg-storey-${p.id}-${floor}`)}',#${owner},$,$,#${building},(#${storey}))`);
  }
  const propsFor = (target: number, seed: string, props: [string, string][]) => {
    const filled = props.filter(([, v]) => v);
    if (!filled.length) return;
    const ids = filled.map(([k, v]) =>
      add(`IFCPROPERTYSINGLEVALUE(${stepStr(k)},$,IFCLABEL(${stepStr(v)}),$)`));
    const pset = add(`IFCPROPERTYSET('${guid22(seed)}',#${owner},'ARCHSPHERE',$,(${ids.map((i) => `#${i}`).join(",")}))`);
    add(`IFCRELDEFINESBYPROPERTIES('${guid22(`${seed}-rel`)}',#${owner},$,$,(#${target}),#${pset})`);
  };
  for (const room of data.rooms) {
    const space = add(`IFCSPACE('${guid22(`room-${room.id}`)}',#${owner},${stepStr(room.name)},${stepStr(room.kind)},$,$,$,$,.ELEMENT.,.INTERNAL.,$)`);
    const storey = storeyByFloor.get(room.floor);
    if (storey) add(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid22(`contain-room-${room.id}`)}',#${owner},$,$,(#${space}),#${storey})`);
    propsFor(space, `room-props-${room.id}`, [
      ["WidthM", String(room.width)], ["LengthM", String(room.length)],
      ["AreaM2", (room.width * room.length).toFixed(2)], ["Kind", room.kind],
    ]);
  }
  for (const el of elements) {
    const cls = IFC_CLASS[el.elementType] ?? "IFCBUILDINGELEMENTPROXY";
    const id = add(`${cls}('${guid22(`element-${el.id}`)}',#${owner},${stepStr(el.name)},${stepStr(el.spec || el.notes)},${stepStr(el.elementType)},$,$,${stepStr(el.reference || String(el.id))})`);
    const storey = storeyByFloor.get(el.level);
    if (storey) add(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid22(`contain-el-${el.id}`)}',#${owner},$,$,(#${id}),#${storey})`);
    propsFor(id, `el-props-${el.id}`, [
      ["Discipline", el.discipline], ["Material", el.material], ["Status", el.status],
      ["SourceModel", el.sourceModel],
      ["Quantity", el.quantity != null ? `${el.quantity} ${el.unit}` : ""],
      ["ThicknessMm", el.thicknessMm != null ? String(el.thicknessMm) : ""],
      ["HeightM", el.heightM != null ? String(el.heightM) : ""],
      ["LengthM", el.lengthM != null ? String(el.lengthM) : ""],
      ["FireRating", el.fireRating], ["ThermalValue", el.thermalValue],
      ["AcousticValue", el.acousticValue],
    ]);
  }
  const stamp = new Date().toISOString().slice(0, 19);
  return [
    "ISO-10303-21;",
    "HEADER;",
    `FILE_DESCRIPTION(('ARCHSPHERE register-level IFC4 export - spatial structure, spaces and element register with properties; solid geometry not included'),'2;1');`,
    `FILE_NAME(${stepStr(`${slugName(p.name)}-model.ifc`)},'${stamp}',('ARCHSPHERE'),('ARCHSPHERE'),'ARCHSPHERE','','');`,
    "FILE_SCHEMA(('IFC4'));",
    "ENDSEC;",
    "DATA;",
    ...lines,
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");
}
