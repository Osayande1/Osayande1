import { useMemo, useRef, useState, type PointerEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api";
import { floorName, money, roomColor, spaceKindsForType, type SpaceKind } from "../data";
import { isLinearProject } from "../global";
import { coordinationFlags, footprintOf, gfaOf, siteMetrics, takeoff, type Detail, type Room } from "../analysis";
import { RevisionsPanel } from "../ProjectRecord";
import { ConceptOptions, MassingAndLibrary, ProgramSpreadsheet } from "../StudioExtras";
import { Empty, ErrorLine, FIELDS, Field, Panel, Stats, errMsg, ghostBtn, inputCls, primaryBtn } from "../ui";
import { Model3D, useTools, useToolsInvalidate, type Element as PlanElement } from "../tools";
import { PlanElementsPanel, PlanSnapshotsPanel, elementFill } from "../StudioPlanTools";

const snap = (n: number) => Math.round(n * 4) / 4;

export function StudioDivision({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const metrics = siteMetrics(data.site, p);
  const rooms = data.rooms;
  const floorCount = Math.max(p.floors ?? 1, rooms.length ? Math.max(...rooms.map((r) => r.floor)) + 1 : 1);
  const kinds = spaceKindsForType(p.type);
  const linear = isLinearProject(p.type);
  const unitWord = linear ? "components" : "spaces";
  const [floor, setFloor] = useState(0);
  const [extraFloors, setExtraFloors] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ id: number; x: number; y: number } | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [showGhost, setShowGhost] = useState(true);
  const [showEnvelope, setShowEnvelope] = useState(true);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragStart = useRef<{ px: number; py: number; x: number; y: number; scale: number } | null>(null);
  const tools = useTools(p.id);
  const refreshTools = useToolsInvalidate(p.id, invalidate);
  const elements = tools.data?.elements ?? [];
  const [selectedElementId, setSelectedElementId] = useState<number | null>(null);
  const [elDrag, setElDrag] = useState<{ id: number; x: number; y: number } | null>(null);
  const [snapStep, setSnapStep] = useState(0.25);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePts, setMeasurePts] = useState<{ x: number; y: number }[]>([]);
  const [history, setHistory] = useState<{ label: string; undo: () => Promise<void>; redo: () => Promise<void> }[]>([]);
  const [redoStack, setRedoStack] = useState<typeof history>([]);
  const [historyNote, setHistoryNote] = useState("");
  const snapTo = (n: number) => (snapStep > 0 ? Math.round(n / snapStep) * snapStep : Math.round(n * 100) / 100);
  const recordHistory = (label: string, undo: () => Promise<void>, redo: () => Promise<void>) => {
    setHistory((h) => [...h.slice(-39), { label, undo, redo }]);
    setRedoStack([]);
  };
  const runUndo = async () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    try { await last.undo(); setRedoStack((r) => [...r, last]); setHistoryNote(`Undid: ${last.label}`); }
    catch { setHistoryNote(`Couldn't undo ${last.label} — the record may have changed since.`); }
    refreshTools();
  };
  const runRedo = async () => {
    const last = redoStack[redoStack.length - 1];
    if (!last) return;
    setRedoStack((r) => r.slice(0, -1));
    try { await last.redo(); setHistory((h) => [...h, last]); setHistoryNote(`Redid: ${last.label}`); }
    catch { setHistoryNote(`Couldn't redo ${last.label}.`); }
    refreshTools();
  };

  const floorRooms = rooms.filter((r) => r.floor === floor);
  const clashing = useMemo(() => {
    const ids = new Set<number>();
    for (const f of coordinationFlags(data))
      if (f.key.startsWith("clash-") || f.key.startsWith("setback-") || f.key.startsWith("plot-"))
        f.roomIds?.forEach((id) => ids.add(id));
    return ids;
  }, [data]);

  const plotW = data.site?.plotWidth ?? Math.max(20, ...rooms.map((r) => r.x + r.width + 2));
  const plotL = data.site?.plotLength ?? Math.max(20, ...rooms.map((r) => r.y + r.length + 2));
  const pad = Math.max(plotW, plotL) * 0.07;

  const update = useMutation({
    mutationFn: (r: Room) => api.updateRoom({
      id: r.id, floor: r.floor, name: r.name, kind: r.kind, width: r.width,
      length: r.length, x: r.x, y: r.y, finish: r.finish, wallThicknessMm: r.wallThicknessMm,
      heightM: r.heightM,
    }),
    onSettled: invalidate,
  });
  const saveRoom = (next: Room, label: string) => {
    const before = rooms.find((r) => r.id === next.id);
    update.mutate(next, {
      onSuccess: () => {
        if (before) recordHistory(label,
          async () => { await api.updateRoom({ ...before }); },
          async () => { await api.updateRoom({ ...next }); });
      },
    });
  };
  const remove = useMutation({ mutationFn: (id: number) => api.deleteRoom({ id }), onSettled: invalidate });
  const add = useMutation({
    mutationFn: (args: Parameters<typeof api.addRoom>[0]) => api.addRoom(args),
    onSuccess: (r, args) => {
      setSelectedId(r.id);
      recordHistory(`Add ${args.name}`,
        async () => { await api.deleteRoom({ id: r.id }); },
        async () => { await api.addRoom(args); });
    },
    onSettled: invalidate,
  });

  const posOf = (r: Room) => (drag?.id === r.id ? { x: drag.x, y: drag.y } : { x: r.x, y: r.y });

  const onDown = (e: PointerEvent, r: Room) => {
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    setSelectedId(r.id);
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragStart.current = {
      px: e.clientX, py: e.clientY, x: r.x, y: r.y,
      scale: Math.max((plotW + pad * 2) / rect.width, (plotL + pad * 2) / rect.height),
    };
    setDrag({ id: r.id, x: r.x, y: r.y });
  };
  const onMove = (e: PointerEvent, r: Room) => {
    const s = dragStart.current;
    if (!s || drag?.id !== r.id) return;
    let x = snapTo(s.x + (e.clientX - s.px) * s.scale);
    let y = snapTo(s.y + (e.clientY - s.py) * s.scale);
    // Alignment snapping: catch the edges of neighbouring spaces.
    let guideX: number | null = null;
    let guideY: number | null = null;
    for (const o of floorRooms) {
      if (o.id === r.id) continue;
      for (const edge of [o.x, o.x + o.width]) {
        if (Math.abs(x - edge) < 0.18) { x = edge; guideX = edge; }
        if (Math.abs(x + r.width - edge) < 0.18) { x = edge - r.width; guideX = edge; }
      }
      for (const edge of [o.y, o.y + o.length]) {
        if (Math.abs(y - edge) < 0.18) { y = edge; guideY = edge; }
        if (Math.abs(y + r.length - edge) < 0.18) { y = edge - r.length; guideY = edge; }
      }
    }
    setGuides({ x: guideX, y: guideY });
    setDrag({ id: r.id, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
  };
  const onUp = (r: Room) => {
    if (drag?.id === r.id && (drag.x !== r.x || drag.y !== r.y))
      saveRoom({ ...r, x: drag.x, y: drag.y }, `Move ${r.name}`);
    dragStart.current = null;
    setDrag(null);
    setGuides({ x: null, y: null });
  };

  /* Placed elements drag on the same plan. */
  const floorElements = elements.filter((e) => e.level === floor && e.xM != null && e.yM != null);
  const elPosOf = (e: PlanElement) => (elDrag?.id === e.id ? { x: elDrag.x, y: elDrag.y } : { x: e.xM ?? 0, y: e.yM ?? 0 });
  const onElDown = (ev: PointerEvent, e: PlanElement) => {
    if (measureMode) return;
    ev.preventDefault(); ev.stopPropagation();
    (ev.target as Element).setPointerCapture(ev.pointerId);
    setSelectedElementId(e.id);
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragStart.current = {
      px: ev.clientX, py: ev.clientY, x: e.xM ?? 0, y: e.yM ?? 0,
      scale: Math.max((plotW + pad * 2) / rect.width, (plotL + pad * 2) / rect.height),
    };
    setElDrag({ id: e.id, x: e.xM ?? 0, y: e.yM ?? 0 });
  };
  const onElMove = (ev: PointerEvent, e: PlanElement) => {
    const s = dragStart.current;
    if (!s || elDrag?.id !== e.id) return;
    setElDrag({ id: e.id,
      x: snapTo(s.x + (ev.clientX - s.px) * s.scale),
      y: snapTo(s.y + (ev.clientY - s.py) * s.scale) });
  };
  const onElUp = (e: PlanElement) => {
    if (elDrag?.id === e.id && (elDrag.x !== e.xM || elDrag.y !== e.yM)) {
      const before = e;
      const next = { ...e, xM: elDrag.x, yM: elDrag.y };
      void api.saveElement(next).then(() => {
        recordHistory(`Move ${e.name}`,
          async () => { await api.saveElement({ ...before }); },
          async () => { await api.saveElement(next); });
        refreshTools();
      }).catch(() => refreshTools());
    }
    dragStart.current = null;
    setElDrag(null);
  };

  /* Measurement: tap two points on the plan, read the true distance. */
  const toPlan = (ev: PointerEvent) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const vbW = plotW + pad * 2, vbH = plotL + pad * 2;
    const scale = Math.min(rect.width / vbW, rect.height / vbH);
    const ox = rect.left + (rect.width - vbW * scale) / 2;
    const oy = rect.top + (rect.height - vbH * scale) / 2;
    return {
      x: Math.round(((ev.clientX - ox) / scale - pad) * 100) / 100,
      y: Math.round(((ev.clientY - oy) / scale - pad) * 100) / 100,
    };
  };
  const onPlanTap = (ev: PointerEvent) => {
    if (!measureMode) return;
    const pt = toPlan(ev);
    if (!pt) return;
    setMeasurePts((pts) => (pts.length >= 2 ? [pt] : [...pts, pt]));
  };
  const measure = measurePts.length === 2 ? (() => {
    const [a, b] = [measurePts[0]!, measurePts[1]!];
    const dx = b.x - a.x, dy = b.y - a.y;
    return { a, b, dx, dy, dist: Math.hypot(dx, dy),
      angle: Math.round(Math.atan2(Math.abs(dy), Math.abs(dx)) * 180 / Math.PI) };
  })() : null;

  const findSpot = (w: number, l: number) => {
    const e = metrics.envelope;
    const ox = e?.x ?? 0, oy = e?.y ?? 0;
    const maxX = e ? e.x + e.width - w : plotW - w;
    const maxY = e ? e.y + e.length - l : plotL - l;
    for (let y = oy; y <= Math.max(oy, maxY); y += 0.5)
      for (let x = ox; x <= Math.max(ox, maxX); x += 0.5) {
        const hit = floorRooms.some((r) =>
          x < r.x + r.width - 0.01 && x + w > r.x + 0.01 && y < r.y + r.length - 0.01 && y + l > r.y + 0.01);
        if (!hit) return { x: snap(x), y: snap(y) };
      }
    return { x: ox, y: oy };
  };

  const selected = rooms.find((r) => r.id === selectedId) ?? null;
  const gfa = gfaOf(rooms);
  const footprint = footprintOf(rooms);
  const gridLines = [];
  for (let i = 0; i <= Math.ceil(plotW); i++) gridLines.push(<line key={`v${i}`} x1={i} y1={0} x2={i} y2={plotL} stroke="rgba(47,182,217,0.13)" strokeWidth={i % 5 === 0 ? 0.05 : 0.02} />);
  for (let i = 0; i <= Math.ceil(plotL); i++) gridLines.push(<line key={`h${i}`} x1={0} y1={i} x2={plotW} y2={i} stroke="rgba(47,182,217,0.13)" strokeWidth={i % 5 === 0 ? 0.05 : 0.02} />);
  const labelSize = Math.max(plotW, plotL) * 0.028;

  return (
    <div className="space-y-3">
      <Stats items={[
        ["Modelled area", gfa ? `${gfa.toFixed(0)} m²` : `No ${unitWord} yet`, `${rooms.length} ${unitWord} modelled`],
        ["Footprint", footprint ? `${footprint.toFixed(0)} m²` : "—",
          metrics.plotArea && footprint ? `${((footprint / metrics.plotArea) * 100).toFixed(0)}% of plot` : undefined],
        ["Levels modelled", rooms.length ? String(Math.max(...rooms.map((r) => r.floor)) + 1) : "0", p.floors ? `${p.floors} planned` : undefined],
        ["Clashes", String(clashing.size ? coordinationFlags(data).filter((f) => f.key.startsWith("clash-")).length : 0),
          clashing.size ? "See Engineering" : "Plan is clean"],
      ]} />


      <div className="grid items-start gap-3 xl:grid-cols-[280px_minmax(0,1fr)_320px]">
        <Panel title="Project browser"
          sub="The model, its levels and the files behind it. Pick anything and the plan/alignment follows.">
          <div className="mt-3 font-mono text-[11px] leading-relaxed">
            <p className="font-bold text-[var(--accent)]">▾ {p.name.toUpperCase()}</p>
            <p className="pl-4 text-[var(--dim)]">▾ MODEL · {rooms.length} {unitWord.toUpperCase()} · {gfa.toFixed(0)} M²</p>
            {Array.from({ length: floorCount + extraFloors }, (_, f) => (
              <div key={f} className="pl-8">
                <button type="button" onClick={() => { setFloor(f); setSelectedId(null); }}
                  aria-pressed={floor === f}
                  className={`min-h-8 text-left ${floor === f ? "font-bold text-[#8a6a35] dark:text-[#dcb87a]" : "text-[var(--dim)]"}`}>
                  {floor === f ? "▾" : "▸"} {linear ? `LEVEL ${f}` : `${floorName(f).toUpperCase()} FLOOR`} · {rooms.filter((r) => r.floor === f).length}
                </button>
                {floor === f && rooms.filter((r) => r.floor === f).map((r) => (
                  <button key={r.id} type="button" onClick={() => setSelectedId(r.id)} aria-pressed={selectedId === r.id}
                    className={`flex min-h-8 w-full items-center gap-2 pl-4 text-left ${selectedId === r.id ? "font-bold" : "text-[var(--dim)]"}`}>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: roomColor(r.kind) }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{r.name}</span>
                    <span>{(r.width * r.length).toFixed(1)}m²</span>
                    {clashing.has(r.id) && <span className="text-red-500" aria-label="clash or breach">●</span>}
                  </button>
                ))}
                {floor === f && rooms.filter((r) => r.floor === f).length === 0 && (
                  <p className="pl-4 text-[var(--dim)]">— empty level</p>
                )}
              </div>
            ))}
            <p className="mt-1 pl-4 text-[var(--dim)]">▾ DRAWINGS & FILES · {data.documents.length}</p>
            {data.documents.slice(0, 8).map((d) => (
              <p key={d.id} className="truncate pl-8 text-[var(--dim)]">
                <a href={d.url} target="_blank" rel="noreferrer" className="hover:text-[var(--accent)]">{d.name}</a>
                {" "}· {d.category.toUpperCase()}
              </p>
            ))}
            {data.documents.length === 0 && <p className="pl-8 text-[var(--dim)]">— upload drawings in Documents</p>}
          </div>
        </Panel>

        <Panel title="Model viewport"
          sub="The same spaces/components you drag in the plan, extruded as the asset. Orbit it, tap one, then coordinate or price it without leaving the record.">
          <div className="mt-3">
            <Model3D
              rooms={rooms}
              highlight={selected ? new Set([selected.id]) : clashing.size ? clashing : null}
              interactive
              status={selected ? `SELECTED · ${selected.name.toUpperCase()}` : clashing.size ? `${clashing.size} ROOMS FLAGGED` : "STUDIO MODEL · LIVE"}
              height="h-[420px] sm:h-[500px]"
              label={`Interactive 3D model of ${p.name}`}
              onSelect={(room) => { setSelectedId(room.id); setFloor(room.floor); }}
            />
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-white/10 bg-white/10 font-mono">
            <div className="bg-[#0c1726] px-3 py-2">
              <p className="text-[8px] tracking-[0.14em] text-slate-500">SELECTED</p>
              <p className="truncate text-xs font-bold">{selected?.name ?? "Whole model"}</p>
            </div>
            <div className="bg-[#0c1726] px-3 py-2">
              <p className="text-[8px] tracking-[0.14em] text-slate-500">AREA</p>
              <p className="text-xs font-bold">{selected ? `${(selected.width * selected.length).toFixed(1)} m²` : `${gfa.toFixed(0)} m² GFA`}</p>
            </div>
            <div className="bg-[#0c1726] px-3 py-2">
              <p className="text-[8px] tracking-[0.14em] text-slate-500">COORDINATION</p>
              <p className={`text-xs font-bold ${clashing.size ? "text-red-300" : "text-emerald-300"}`}>
                {clashing.size ? `${clashing.size} flagged` : "Clean"}
              </p>
            </div>
          </div>
        </Panel>

        <Panel title="Drawing & model tools"
          sub="What works today is a true-scale space/component model with a measured takeoff. Full CAD drafting, BIM authoring, alignments and photoreal rendering need specialist engines — staged on the roadmap, not faked here.">
          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Plan display">
            {([
              ["Metre grid", showGrid, setShowGrid],
              ["Setback envelope", showEnvelope, setShowEnvelope],
              ["Floor below, ghosted", showGhost, setShowGhost],
            ] as [string, boolean, (f: (v: boolean) => boolean) => void][]).map(([label, on, set]) => (
              <button key={label} type="button" aria-pressed={on} onClick={() => set((v) => !v)}
                className={`min-h-10 rounded-full px-3.5 text-xs font-semibold ${on ? "bg-[#141a23] text-[#dcb87a]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                {on ? "◉" : "○"} {label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={ghostBtn} disabled={floorRooms.length === 0}
              onClick={() => {
                const svg = svgRef.current;
                if (!svg) return;
                const clone = svg.cloneNode(true) as SVGSVGElement;
                clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
                const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" }));
                const a = document.createElement("a");
                a.href = url;
                a.download = `${p.name.replace(/[^\w-]+/g, "-").toLowerCase()}-level-${floor}-plan.svg`;
                a.click(); URL.revokeObjectURL(url);
              }}>
              Export this plan (SVG)
            </button>
            <button type="button" className={ghostBtn} disabled={rooms.length === 0}
              onClick={() => {
                const rows = [["level", "space_component", "type", "width_m", "length_m", "area_m2", "x_m", "y_m", "finish"],
                  ...rooms.map((r) => [floorName(r.floor), r.name, r.kind, r.width, r.length, (r.width * r.length).toFixed(2), r.x, r.y, r.finish])];
                const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
                const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
                const a = document.createElement("a");
                a.href = url;
                a.download = `${p.name.replace(/[^\w-]+/g, "-").toLowerCase()}-schedule-of-areas.csv`;
                a.click(); URL.revokeObjectURL(url);
              }}>
              Export areas (CSV)
            </button>
            <button type="button" className={ghostBtn} onClick={() => goTab("engineering")}>Run coordination →</button>
            <button type="button" className={ghostBtn} onClick={() => goTab("record")}>Project record →</button>
          </div>
          <ul className="mt-4 grid gap-x-5 gap-y-1.5 text-sm text-[var(--dim)] sm:grid-cols-2">
            <li><span className="font-semibold text-[var(--text)]">Working:</span> drag rooms, doors, windows, stairs and fixtures at true scale, 250/100 mm snap with alignment guides, wall thickness, measurement, undo/redo, named plan snapshots, levels, ghosting, clash outlines, elevations/sections/site plan and schedules in the drawing pack below, type-aware takeoff into the BOQ, exports.</li>
            <li><span className="font-semibold text-[var(--text)]">Proposed:</span> full CAD drafting, BIM/IFC authoring, photoreal rendering and walkthroughs — specialist engines, staged on the roadmap.</li>
          </ul>
        </Panel>
      </div>

      <Panel id="studio-plan" title="Floor plan"
        sub={data.site?.plotWidth
          ? "Your place/corridor, constraints and spaces/components at true scale — one grid square is one metre. Drag to arrange; red outlines mean a clash or constraint breach."
          : "One grid square is one metre. Drag spaces/components to arrange the model. Record the place in Site and the real boundary/constraints will appear here."}>
        <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Floor">
          {Array.from({ length: floorCount + extraFloors }, (_, f) => (
            <button key={f} type="button" aria-pressed={floor === f} onClick={() => { setFloor(f); setSelectedId(null); }}
              className={`min-h-10 rounded-full px-4 text-sm font-semibold ${floor === f ? "bg-[var(--ink)] text-white dark:bg-[#2fb6d9] dark:text-[#06222e]" : "border border-[var(--border)]"}`}>
              {linear ? `Level ${f}` : floorName(f)}
              <span className="ml-1.5 font-mono text-[11px] opacity-70">
                {rooms.filter((r) => r.floor === f).reduce((s, r) => s + r.width * r.length, 0).toFixed(0)}m²
              </span>
            </button>
          ))}
          <button type="button" onClick={() => { setExtraFloors((n) => n + 1); setFloor(floorCount + extraFloors); }}
            className="min-h-10 rounded-full border border-dashed border-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent)]">
            + Floor
          </button>
          {floor > 0 && rooms.some((r) => r.floor === floor - 1) && (
            <button type="button" disabled={add.isPending}
              onClick={async () => {
                for (const r of rooms.filter((x) => x.floor === floor - 1))
                  await api.addRoom({ projectId: p.id, floor, name: r.name, kind: r.kind, width: r.width, length: r.length, x: r.x, y: r.y, finish: r.finish, wallThicknessMm: r.wallThicknessMm });
                invalidate();
              }}
              className="min-h-10 rounded-full border border-[var(--border)] px-4 text-sm font-semibold">
              Copy level below up
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Plan tools">
          <span className="font-mono text-[10px] font-bold tracking-[0.14em] text-[var(--dim)]">SNAP</span>
          {([[0.25, "250 mm"], [0.1, "100 mm"], [0, "Off"]] as [number, string][]).map(([step, label]) => (
            <button key={label} type="button" aria-pressed={snapStep === step} onClick={() => setSnapStep(step)}
              className={`min-h-10 rounded-full px-3 text-xs font-semibold ${snapStep === step ? "bg-[#141a23] text-[#dcb87a]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {label}
            </button>
          ))}
          <button type="button" aria-pressed={measureMode}
            onClick={() => { setMeasureMode((m) => !m); setMeasurePts([]); }}
            className={`min-h-10 rounded-full px-3.5 text-xs font-bold ${measureMode ? "bg-[#c19a5b] text-[#221806]" : "border border-[var(--border)]"}`}>
            {measureMode ? "Measuring — tap two points" : "Measure"}
          </button>
          {measurePts.length > 0 && (
            <button type="button" onClick={() => setMeasurePts([])}
              className="min-h-10 rounded-full border border-[var(--border)] px-3 text-xs font-semibold">Clear measure</button>
          )}
          <span className="mx-1 hidden h-6 w-px bg-[var(--border)] sm:block" aria-hidden />
          <button type="button" disabled={history.length === 0} onClick={() => void runUndo()}
            aria-label={history.length ? `Undo ${history[history.length - 1]!.label}` : "Undo"}
            className="min-h-10 rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold disabled:opacity-40">
            ↩ Undo{history.length ? `: ${history[history.length - 1]!.label}` : ""}
          </button>
          <button type="button" disabled={redoStack.length === 0} onClick={() => void runRedo()}
            aria-label={redoStack.length ? `Redo ${redoStack[redoStack.length - 1]!.label}` : "Redo"}
            className="min-h-10 rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold disabled:opacity-40">
            ↪ Redo
          </button>
          {historyNote && <span className="text-xs text-[var(--dim)]" role="status">{historyNote}</span>}
        </div>
        {measure && (
          <p className="mt-2 font-mono text-sm font-bold text-[#8a6a35] dark:text-[#dcb87a]" role="status">
            {measure.dist.toFixed(2)} m · Δx {Math.abs(measure.dx).toFixed(2)} m · Δy {Math.abs(measure.dy).toFixed(2)} m · {measure.angle}° from horizontal
          </p>
        )}
        {measureMode && !measure && (
          <p className="mt-2 text-xs text-[var(--dim)]">Tap the first point on the plan, then the second. Distances are true metres from the model grid.</p>
        )}

        <svg ref={svgRef} viewBox={`${-pad} ${-pad} ${plotW + pad * 2} ${plotL + pad * 2}`}
          onPointerDown={onPlanTap}
          className="mx-auto mt-4 h-[68vh] w-full touch-none select-none rounded-xl bg-[#0c1a2e]" role="img"
          aria-label={`Level ${floor} plan with ${floorRooms.length} spaces/components on a ${plotW} by ${plotL} metre place/corridor`}>
          {showGrid && gridLines}
          <rect x={0} y={0} width={plotW} height={plotL} fill="none" stroke="#2fb6d9" strokeWidth={0.1} />
          {showEnvelope && metrics.envelope && (
            <rect x={metrics.envelope.x} y={metrics.envelope.y} width={metrics.envelope.width} height={metrics.envelope.length}
              fill="none" stroke="#e8a13a" strokeWidth={0.09} strokeDasharray="0.6 0.4" />
          )}
          {/* floor below, ghosted, so wet rooms and stairs can stack */}
          {showGhost && floor > 0 && rooms.filter((r) => r.floor === floor - 1).map((r) => (
            <rect key={`g${r.id}`} x={r.x} y={r.y} width={r.width} height={r.length}
              fill="none" stroke="rgba(148,180,210,0.45)" strokeWidth={0.05} strokeDasharray="0.3 0.3" />
          ))}
          {floorRooms.map((r) => {
            const pos = posOf(r);
            const bad = clashing.has(r.id);
            const sel = selectedId === r.id;
            return (
              <g key={r.id}
                onPointerDown={(e) => onDown(e, r)} onPointerMove={(e) => onMove(e, r)}
                onPointerUp={() => onUp(r)} onPointerCancel={() => onUp(r)}
                className="cursor-move" role="button" aria-label={`${r.name}, ${r.width} by ${r.length} metres. Drag to move.`}>
                <rect x={pos.x} y={pos.y} width={r.width} height={r.length}
                  fill={`${roomColor(r.kind)}${sel ? "e6" : "b3"}`}
                  stroke={bad ? "#ff5d5d" : sel ? "#ffffff" : "#0c1a2e"}
                  strokeWidth={bad || sel ? 0.14 : 0.06} rx={0.08} />
                <text x={pos.x + r.width / 2} y={pos.y + r.length / 2 - labelSize * 0.15} textAnchor="middle"
                  fill="#0c1a2e" fontSize={Math.min(labelSize, (r.width * 1.75) / Math.max(6, r.name.length))} fontWeight={700} pointerEvents="none">
                  {r.name.length > 18 ? `${r.name.slice(0, 17)}…` : r.name}
                </text>
                <text x={pos.x + r.width / 2} y={pos.y + r.length / 2 + labelSize * 1.05} textAnchor="middle"
                  fill="rgba(12,26,46,0.75)" fontSize={Math.min(labelSize * 0.85, r.width * 0.14)} fontFamily="monospace" pointerEvents="none">
                  {r.width}×{r.length} · {(r.width * r.length).toFixed(1)}m²
                </text>
              </g>
            );
          })}
          {/* wall thickness band inside each space */}
          {floorRooms.map((r) => {
            const pos = posOf(r);
            const t = Math.min(r.wallThicknessMm / 1000, Math.min(r.width, r.length) / 3);
            return (
              <rect key={`w${r.id}`} x={pos.x + t / 2} y={pos.y + t / 2}
                width={Math.max(0.01, r.width - t)} height={Math.max(0.01, r.length - t)}
                fill="none" stroke="rgba(12,26,46,0.55)" strokeWidth={t} pointerEvents="none" />
            );
          })}
          {/* alignment guides while dragging */}
          {guides.x != null && <line x1={guides.x} y1={-pad * 0.5} x2={guides.x} y2={plotL + pad * 0.5} stroke="#dcb87a" strokeWidth={0.045} strokeDasharray="0.35 0.25" pointerEvents="none" />}
          {guides.y != null && <line x1={-pad * 0.5} y1={guides.y} x2={plotW + pad * 0.5} y2={guides.y} stroke="#dcb87a" strokeWidth={0.045} strokeDasharray="0.35 0.25" pointerEvents="none" />}
          {/* placed elements: doors, windows, fixtures */}
          {floorElements.map((e) => {
            const pos = elPosOf(e);
            const w = e.widthM ?? 0.6, d = e.depthM ?? 0.6;
            const sel = selectedElementId === e.id;
            return (
              <g key={`e${e.id}`}
                transform={e.rotationDeg ? `rotate(${e.rotationDeg} ${pos.x + w / 2} ${pos.y + d / 2})` : undefined}
                onPointerDown={(ev) => onElDown(ev, e)} onPointerMove={(ev) => onElMove(ev, e)}
                onPointerUp={() => onElUp(e)} onPointerCancel={() => onElUp(e)}
                className="cursor-move" role="button"
                aria-label={`${e.name}, ${e.elementType}. Drag to move.`}>
                <rect x={pos.x} y={pos.y} width={w} height={d} rx={0.04}
                  fill={elementFill(e)} fillOpacity={sel ? 1 : 0.88}
                  stroke={sel ? "#ffffff" : "#0c1a2e"} strokeWidth={sel ? 0.07 : 0.035} />
                {e.elementType === "Door" && (
                  <path d={`M ${pos.x} ${pos.y + d} A ${w} ${w} 0 0 1 ${pos.x + w} ${pos.y + d - w}`}
                    fill="none" stroke="rgba(12,26,46,0.6)" strokeWidth={0.03} pointerEvents="none" />
                )}
                {w >= 0.55 && d >= 0.3 && (
                  <text x={pos.x + w / 2} y={pos.y + d / 2 + labelSize * 0.32} textAnchor="middle"
                    fill="#0c1a2e" fontSize={Math.min(labelSize * 0.8, w * 0.22)} fontWeight={700} pointerEvents="none">
                    {e.elementType === "Window" ? "WIN" : e.elementType === "Door" ? "D" : e.elementType.slice(0, 9).toUpperCase()}
                  </text>
                )}
              </g>
            );
          })}
          {/* dimension lines for the selected space */}
          {selected && selected.floor === floor && (() => {
            const pos = posOf(selected);
            const dimY = pos.y - Math.max(0.45, pad * 0.32);
            const dimX = pos.x - Math.max(0.45, pad * 0.32);
            const tick = Math.max(0.14, pad * 0.1);
            return (
              <g stroke="#aee6f5" strokeWidth={0.04} pointerEvents="none">
                <line x1={pos.x} y1={dimY} x2={pos.x + selected.width} y2={dimY} />
                <line x1={pos.x} y1={dimY - tick} x2={pos.x} y2={dimY + tick} />
                <line x1={pos.x + selected.width} y1={dimY - tick} x2={pos.x + selected.width} y2={dimY + tick} />
                <line x1={dimX} y1={pos.y} x2={dimX} y2={pos.y + selected.length} />
                <line x1={dimX - tick} y1={pos.y} x2={dimX + tick} y2={pos.y} />
                <line x1={dimX - tick} y1={pos.y + selected.length} x2={dimX + tick} y2={pos.y + selected.length} />
                <text x={pos.x + selected.width / 2} y={dimY - tick * 1.4} textAnchor="middle" fill="#aee6f5" stroke="none"
                  fontSize={labelSize * 0.95} fontFamily="monospace" fontWeight={700}>{selected.width.toFixed(2)} m</text>
                <text x={dimX - tick * 1.4} y={pos.y + selected.length / 2} textAnchor="middle" fill="#aee6f5" stroke="none"
                  fontSize={labelSize * 0.95} fontFamily="monospace" fontWeight={700}
                  transform={`rotate(-90 ${dimX - tick * 1.4} ${pos.y + selected.length / 2})`}>{selected.length.toFixed(2)} m</text>
              </g>
            );
          })()}
          {/* measurement overlay */}
          {measurePts.map((pt, i) => (
            <circle key={`m${i}`} cx={pt.x} cy={pt.y} r={Math.max(0.14, pad * 0.09)} fill="#dcb87a" stroke="#0c1a2e" strokeWidth={0.04} pointerEvents="none" />
          ))}
          {measure && (
            <g pointerEvents="none">
              <line x1={measure.a.x} y1={measure.a.y} x2={measure.b.x} y2={measure.b.y} stroke="#dcb87a" strokeWidth={0.06} strokeDasharray="0.3 0.18" />
              <text x={(measure.a.x + measure.b.x) / 2} y={(measure.a.y + measure.b.y) / 2 - labelSize * 0.5} textAnchor="middle"
                fill="#f7e3c0" fontSize={labelSize} fontFamily="monospace" fontWeight={700}>
                {measure.dist.toFixed(2)} m
              </text>
            </g>
          )}
          <text x={plotW / 2} y={-pad * 0.3} textAnchor="middle" fill="#aee6f5" fontSize={labelSize} fontFamily="monospace">
            {data.site?.plotWidth ? `${plotW} m frontage${data.site.orientation ? ` · ${data.site.orientation}` : ""}` : "plot not recorded — 1 square = 1 m"}
          </text>
        </svg>

        <AddRoom floor={floor} kinds={kinds} linear={linear} pending={add.isPending}
          onAdd={(kind, name, w, l, finish) => {
            const spot = findSpot(w, l);
            add.mutate({ projectId: p.id, floor, name, kind, width: w, length: l, x: spot.x, y: spot.y, finish });
          }} />

        {selected && selected.floor === floor && (
          <div className="mt-5 rounded-xl bg-[#141a23] px-5 py-4 text-slate-100">
            <p className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#dcb87a]">PROPERTIES INSPECTOR · {selected.name.toUpperCase()}</p>
            <dl className="mt-2 grid gap-x-6 sm:grid-cols-3">
              {([
                ["Type", selected.kind],
                ["Area", `${(selected.width * selected.length).toFixed(1)} m²`],
                ["Clear span", `${Math.min(selected.width, selected.length).toFixed(1)} m`],
                ["Position", `${selected.x}, ${selected.y} m`],
                ["Wall perimeter", `${(2 * (selected.width + selected.length)).toFixed(1)} m`],
                ["Wall thickness", `${selected.wallThicknessMm} mm`],
                ["Finish", selected.finish || "Not specified"],
              ] as [string, string][]).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-white/8 py-2 text-sm">
                  <dt className="text-slate-400">{k}</dt><dd className="font-mono text-[13px] text-[#aee6f5]">{v}</dd>
                </div>
              ))}
            </dl>
            {coordinationFlags(data).filter((f) => f.roomIds?.includes(selected.id)).map((f) => (
              <p key={f.key} className={`mt-2.5 text-sm leading-relaxed ${f.severity === "high" ? "text-red-300" : "text-slate-300"}`}>
                <span className="font-bold">{f.title}.</span> {f.detail}
              </p>
            ))}
            {coordinationFlags(data).every((f) => !f.roomIds?.includes(selected.id)) && (
              <p className="mt-2.5 text-sm text-slate-400">No coordination finding against this space/component. The top-bar inspector shows its sources and what a change here would touch.</p>
            )}
          </div>
        )}
        {selected && selected.floor === floor && (
          <RoomEditor key={selected.id} room={selected} kinds={kinds} linear={linear} floorCount={floorCount + extraFloors}
            onSave={(r) => saveRoom(r, `Edit ${selected.name}`)}
            onDelete={() => {
              const before = selected;
              remove.mutate(before.id, {
                onSuccess: () => recordHistory(`Delete ${before.name}`,
                  async () => {
                    await api.addRoom({ projectId: p.id, floor: before.floor, name: before.name, kind: before.kind,
                      width: before.width, length: before.length, x: before.x, y: before.y,
                      finish: before.finish, wallThicknessMm: before.wallThicknessMm });
                  },
                  async () => { /* recreated room has a new id */ }),
              });
              setSelectedId(null);
            }}
            onDuplicate={() => {
              const spot = findSpot(selected.width, selected.length);
              add.mutate({ projectId: p.id, floor, name: `${selected.name} 2`, kind: selected.kind, width: selected.width, length: selected.length, x: spot.x, y: spot.y, finish: selected.finish, wallThicknessMm: selected.wallThicknessMm });
            }}
            saving={update.isPending} />
        )}
        {floorRooms.length === 0 && (
          <p className="mt-4 text-sm text-[var(--dim)]">
            Nothing on the {floorName(floor).toLowerCase()} floor yet. Add the rooms you need — ARCHSPHERE
            places each one in free space inside the setbacks, then you drag the plan into shape.
          </p>
        )}
      </Panel>

      <PlanElementsPanel data={data} floor={floor} elements={elements}
        selectedId={selectedElementId} onSelect={setSelectedElementId}
        invalidate={invalidate} recordHistory={recordHistory} />
      <PlanSnapshotsPanel data={data} invalidate={invalidate} />

      {rooms.length > 0 && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title="Schedule of areas" sub="Measured from the model, level by level.">
            <div className="mt-4 space-y-5">
              {[...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b).map((f) => {
                const fr = rooms.filter((r) => r.floor === f);
                return (
                  <div key={f}>
                    <div className="flex justify-between font-mono text-xs font-bold">
                      <span>{linear ? `LEVEL ${f}` : `${floorName(f).toUpperCase()} FLOOR`}</span>
                      <span>{fr.reduce((s, r) => s + r.width * r.length, 0).toFixed(1)} m²</span>
                    </div>
                    <ul className="mt-1.5 divide-y divide-[var(--border)] text-sm">
                      {fr.map((r) => (
                        <li key={r.id}>
                          <button type="button" onClick={() => { setFloor(f); setSelectedId(r.id); }}
                            className="flex w-full items-center gap-2.5 py-2 text-left">
                            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: roomColor(r.kind) }} aria-hidden />
                            <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
                            <span className="hidden text-xs text-[var(--dim)] sm:block">{r.finish}</span>
                            <span className="font-mono text-xs text-[var(--dim)]">{r.width}×{r.length}</span>
                            <span className="w-16 text-right font-mono text-[13px]">{(r.width * r.length).toFixed(1)} m²</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              <div className="flex justify-between border-t-2 border-[var(--ink)] pt-3 font-bold dark:border-[#2fb6d9]">
                <span>Modelled area</span><span className="font-mono">{gfa.toFixed(1)} m²</span>
              </div>
            </div>
          </Panel>
          <Takeoff data={data} invalidate={invalidate} goTab={goTab} />
        </div>
      )}
      <ProgramSpreadsheet data={data} invalidate={invalidate} />
      <ConceptOptions data={data} invalidate={invalidate} />
      <MassingAndLibrary data={data} invalidate={invalidate} />
      <RevisionsPanel data={data} invalidate={invalidate} division="studio" title="Revision timeline — drawings & model" />
    </div>
  );
}

function AddRoom({ floor, kinds, linear, pending, onAdd }: {
  floor: number; kinds: SpaceKind[]; linear: boolean; pending: boolean;
  onAdd: (kind: string, name: string, w: number, l: number, finish: string) => void;
}) {
  const [kind, setKind] = useState(kinds[0]!.kind);
  const [name, setName] = useState("");
  const [w, setW] = useState(String(kinds[0]!.width));
  const [l, setL] = useState(String(kinds[0]!.length));
  const [error, setError] = useState("");
  const preset = kinds.find((r) => r.kind === kind) ?? kinds[0]!;

  return (
    <form className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_90px_90px_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!(Number(w) > 0) || !(Number(l) > 0)) { setError("Width and length need to be above zero."); return; }
        setError("");
        onAdd(kind, name.trim() || kind, Number(w), Number(l), preset.finish);
        setName("");
      }}>
      <Field label={`Add to ${linear ? `level ${floor}` : `${floorName(floor).toLowerCase()} floor`}`}>
        <select value={kind} className={inputCls} onChange={(e) => {
          setKind(e.target.value);
          const pr = kinds.find((r) => r.kind === e.target.value);
          if (pr) { setW(String(pr.width)); setL(String(pr.length)); }
        }}>
          {kinds.map((r) => <option key={r.kind}>{r.kind}</option>)}
        </select>
      </Field>
      <Field label="Name (optional)"><input value={name} onChange={(e) => setName(e.target.value)} placeholder={kind} className={inputCls} {...FIELDS.addRoom.name} required={false} /></Field>
      <Field label="Width m"><input inputMode="decimal" step="any" value={w} onChange={(e) => setW(e.target.value)} className={inputCls} {...FIELDS.addRoom.width} /></Field>
      <Field label="Length m"><input inputMode="decimal" step="any" value={l} onChange={(e) => setL(e.target.value)} className={inputCls} {...FIELDS.addRoom.length} /></Field>
      <button type="submit" disabled={pending} className={`${primaryBtn} self-end`}>Add {linear ? "component" : "space"}</button>
      <div className="sm:col-span-5"><ErrorLine error={error} /></div>
    </form>
  );
}

function RoomEditor({ room, kinds, linear, floorCount, onSave, onDelete, onDuplicate, saving }: {
  room: Room; kinds: SpaceKind[]; linear: boolean; floorCount: number; onSave: (r: Room) => void;
  onDelete: () => void; onDuplicate: () => void; saving: boolean;
}) {
  const [f, setF] = useState({ ...room, width: String(room.width), length: String(room.length),
    wallThicknessMm: String(room.wallThicknessMm) });
  const [error, setError] = useState("");
  return (
    <form className="mt-5 rounded-xl bg-[var(--bg)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!f.name.trim() || !(Number(f.width) > 0) || !(Number(f.length) > 0)) {
        setError("The space/component needs a name and real dimensions."); return;
      }
      setError("");
      onSave({ ...room, name: f.name.trim(), kind: f.kind, width: Number(f.width), length: Number(f.length), finish: f.finish, floor: f.floor,
        wallThicknessMm: Math.min(1000, Math.max(50, Number(f.wallThicknessMm) || 225)) });
    }}>
      <p className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">
        SELECTED · {room.name.toUpperCase()} · {(room.width * room.length).toFixed(1)} m² · AT {room.x}, {room.y} m
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} {...FIELDS.updateRoom.name} /></Field>
        <Field label="Type">
          <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })} className={inputCls}>
            {kinds.map((r) => <option key={r.kind}>{r.kind}</option>)}
          </select>
        </Field>
        <Field label="Floor finish"><input value={f.finish} onChange={(e) => setF({ ...f, finish: e.target.value })} placeholder="Tiles" className={inputCls} {...FIELDS.updateRoom.finish} /></Field>
        <Field label="Width m"><input inputMode="decimal" step="any" value={f.width} onChange={(e) => setF({ ...f, width: e.target.value })} className={inputCls} {...FIELDS.updateRoom.width} /></Field>
        <Field label="Length m"><input inputMode="decimal" step="any" value={f.length} onChange={(e) => setF({ ...f, length: e.target.value })} className={inputCls} {...FIELDS.updateRoom.length} /></Field>
        <Field label="Wall thickness mm">
          <input inputMode="numeric" value={f.wallThicknessMm} list="wall-thicknesses"
            onChange={(e) => setF({ ...f, wallThicknessMm: e.target.value })} className={inputCls} />
          <datalist id="wall-thicknesses">
            <option value="100" /><option value="150" /><option value="225" /><option value="300" />
          </datalist>
        </Field>
        <Field label="Floor">
          <select value={f.floor} onChange={(e) => setF({ ...f, floor: Number(e.target.value) })} className={inputCls}>
            {Array.from({ length: floorCount }, (_, i) => <option key={i} value={i}>{linear ? `Level ${i}` : floorName(i)}</option>)}
          </select>
        </Field>
      </div>
      <ErrorLine error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className={primaryBtn}>Save {linear ? "component" : "space"}</button>
        <button type="button" onClick={() => onSave({ ...room, width: room.length, length: room.width })} className={ghostBtn}>Rotate 90°</button>
        <button type="button" onClick={onDuplicate} className={ghostBtn}>Duplicate</button>
        <button type="button" onClick={onDelete} className="min-h-11 rounded-lg border border-red-300 px-4 text-sm font-semibold text-red-600 dark:border-red-900 dark:text-red-400">Delete {linear ? "component" : "space"}</button>
      </div>
    </form>
  );
}

function Takeoff({ data, invalidate, goTab }: { data: Detail; invalidate: () => void; goTab: (t: string) => void }) {
  const p = data.project!;
  const [wallHeight, setWallHeight] = useState("3.0");
  const [rates, setRates] = useState<Record<string, string>>({});
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const lines = takeoff(data, Number(wallHeight) > 0 ? Number(wallHeight) : 3);

  const addLine = useMutation({
    mutationFn: (line: (typeof lines)[number]) => api.addBoqItem({
      projectId: p.id, section: line.section, description: line.description, unit: line.unit,
      quantity: line.quantity, rate: Number(rates[line.key] ?? 0), source: "Studio takeoff",
      sourceDate: new Date().toISOString().slice(0, 10), confidence: "medium",
    }),
    onSuccess: (_r, line) => setAdded((s) => new Set(s).add(line.key)),
    onError: (e) => setError(errMsg(e, "Couldn't add that line to the BOQ.")),
    onSettled: invalidate,
  });

  if (!lines.length) return null;
  return (
    <Panel id="studio-takeoff" title="Quantity takeoff"
      sub="Measured from the model, with the basis shown on every line. Price a line and send it to the bill of quantities — then verify against detailed drawings before you build from it.">
      <div className="mt-4 flex items-end gap-3">
        <Field label="Wall height (m)">
          <input inputMode="decimal" value={wallHeight} onChange={(e) => setWallHeight(e.target.value)} className={`${inputCls} w-28`} />
        </Field>
        <button type="button" onClick={() => goTab("build")} className={ghostBtn}>Open the BOQ →</button>
      </div>
      <ul className="mt-4 divide-y divide-[var(--border)]">
        {lines.map((line) => (
          <li key={line.key} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">{line.description}</p>
              <p className="font-mono text-sm font-bold">{line.quantity.toLocaleString()} {line.unit}</p>
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">{line.section} · {line.basis}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <input aria-label={`Rate for ${line.description} in ${p.currency} per ${line.unit}`}
                inputMode="decimal" placeholder={`Rate ${p.currency}/${line.unit}`}
                value={rates[line.key] ?? ""} onChange={(e) => setRates({ ...rates, [line.key]: e.target.value })}
                className="min-h-10 w-40 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none focus:border-[var(--accent)]" {...FIELDS.addBoqItem.rate} />
              {Number(rates[line.key]) > 0 && (
                <span className="font-mono text-xs text-[var(--dim)]">= {money(p.currency, line.quantity * Number(rates[line.key]))}</span>
              )}
              <button type="button" disabled={addLine.isPending || added.has(line.key)}
                onClick={() => addLine.mutate(line)}
                className="min-h-10 rounded-lg border border-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent)] disabled:opacity-50">
                {added.has(line.key) ? "✓ In the BOQ" : "Add to BOQ"}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <ErrorLine error={error} />
      <Empty title="How far to trust this">
        Room areas are exact for the model you drew. Wall measures count shared walls once and don't
        deduct doors and windows, so treat them as a pricing starting point for a quantity surveyor,
        not a final measurement.
      </Empty>
    </Panel>
  );
}
