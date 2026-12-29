import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api";
import { floorName, fmtArea, money, roomColor, spaceKindsForType, type SpaceKind } from "../data";
import { isLinearProject } from "../global";
import { coordinationFlags, footprintOf, gfaOf, siteMetrics, takeoff, type Detail, type Room } from "../analysis";
import { RevisionsPanel } from "../ProjectRecord";
import { ConceptOptions, MassingAndLibrary, ProgramSpreadsheet } from "../StudioExtras";
import { Empty, ErrorLine, FIELDS, Field, Panel, Stats, errMsg, ghostBtn, inputCls, primaryBtn } from "../ui";
import { Model3D, useTools, useToolsInvalidate, type Element as PlanElement } from "../tools";
import { PlanElementsPanel, PlanSnapshotsPanel, elementFill } from "../StudioPlanTools";
import { RenderView } from "../RenderView";
import { FurnishedRoomsPanel, LandscapePanel, MaterialLibraryPanel, RoofSystemPanel } from "../Phase2Design";
import { WorkflowPanel } from "../Workflow";
import { LivePanel } from "../LiveExperience";
import { StudioIntelligencePanel } from "../StudioIntelligence";
import { DesignIntelligencePanel } from "../DesignIntelligence";
import { StudioLessonsPanel } from "../Lifecycle";
import { ReferenceBoard } from "../ReferenceBoard";
import { InfoItem, InfoStrip, InspectorRows, PipelineStrip, RailPanel, RailSection, SegmentedTabs, ToolRibbon, TreeButton, ViewStrip, ViewToggle, jumpTo } from "../DivisionChrome";

type Wall = Detail["walls"][number];

/* Plan labels: what a label says and how big it is drawn, in plan metres.
   The whole 30 × 45 m plot squeezed onto a 390 px phone shrank room names
   to ~3 px, so labels are now fitted to their space instead of shrunk to
   fit the plot: long names are shortened (a trailing "(…)" qualifier is
   dropped) and wrapped to at most two lines, narrow-but-long spaces read
   vertically, and the size/dimension line and small element tags are only
   drawn when they actually fit. An element whose type is just "Other" is
   labelled with its real name (e.g. the driveway), never "OTHER". */
export const shortPlanName = (name: string) => name.replace(/\s*\([^)]*\)\s*$/, "");
/** Rough width of bold SVG text in plan metres: ~0.62 × font size per char. */
const textWidthM = (text: string, fontSize: number) => text.length * fontSize * 0.62;
/** Split a label into at most two lines that fit `maxWidthM` at `fontSize`.
    A word that still overflows is cut with "…", so callers can tell the
    label did not fit and fall back to a shorter form. Hyphenated words may
    break after the hyphen. */
export function wrapPlanLabel(text: string, maxWidthM: number, fontSize: number): string[] {
  const maxChars = Math.max(3, Math.floor(maxWidthM / (fontSize * 0.62)));
  const words = text.split(/\s+/).filter(Boolean)
    .flatMap((w) => w.split(/(?<=-)/));
  const lines: string[] = [""];
  for (const word of words) {
    const cur = lines[lines.length - 1]!;
    const next = cur ? `${cur}${cur.endsWith("-") ? "" : " "}${word}` : word;
    if (next.length <= maxChars) { lines[lines.length - 1] = next; continue; }
    if (lines.length === 1) {
      lines.push(word.length > maxChars ? `${word.slice(0, maxChars - 1)}…` : word);
      continue;
    }
    lines[1] = `${lines[1]!.replace(/…$/, "").slice(0, Math.max(0, maxChars - 1))}…`;
    break;
  }
  return lines.filter((l) => l.length > 0);
}

export type PlanRoomLabel = {
  lines: string[]; font: number; vertical: boolean;
  dimsText: string; dimsFont: number; dimsDy: number; showDims: boolean;
};
/** The fitted label for one room at `labelSize`: short name, at most two
    lines (vertical for narrow-but-long spaces, e.g. the staircase), the
    room-type word when even that will not fit, and a size line only when
    it fits at a readable size and inside the room. `dimsDy` is the size
    line's offset below the room centre, so the render and the collision
    boxes below stay in step. */
export function planRoomLabel(name: string, width: number, length: number, labelSize: number): PlanRoomLabel {
  const plainName = shortPlanName(name);
  const vertical = width < 2.2 && length >= 3;
  let font = vertical
    ? Math.max(0.45, Math.min(labelSize, (length * 0.94) / Math.max(1, plainName.length * 0.62)))
    : Math.max(0.5, Math.min(labelSize, (width * 1.9) / Math.max(4, plainName.length)));
  let lines = vertical ? [plainName] : wrapPlanLabel(plainName, width * 0.94, font);
  if (vertical && textWidthM(plainName, font) > length * 0.94) {
    const maxChars = Math.max(1, Math.floor(length * 0.94 / (font * 0.62)) - 1);
    lines = [`${plainName.slice(0, maxChars)}…`];
  }
  if (!vertical && lines.some((l) => l.endsWith("…"))) {
    const raw = plainName.split(/\s+/).pop() ?? plainName;
    const last = raw.charAt(0).toUpperCase() + raw.slice(1);
    font = Math.max(0.45, Math.min(labelSize, (width * 0.94) / Math.max(1, last.length * 0.62)));
    lines = [textWidthM(last, font) <= width * 0.94 ? last
      : `${last.slice(0, Math.max(1, Math.floor(width * 0.94 / (font * 0.62)) - 1))}…`];
  }
  const dimsText = `${width}×${length} · ${(width * length).toFixed(1)}m²`;
  const dimsFont = Math.min(labelSize * 0.85, width * 0.14, (width * 0.92) / (dimsText.length * 0.6));
  const dimsDy = lines.length > 1 ? font * 2.1 : font * 1.5;
  const showDims = width >= 3 && dimsFont >= 0.45 && dimsDy + dimsFont * 0.3 <= length / 2 - 0.05;
  return { lines, font, vertical, dimsText, dimsFont, dimsDy, showDims };
}

/** The tag drawn on one placed element, fitted to the element. An element
    whose type is just "Other" is labelled with its real name (e.g. the
    driveway, parking court and gate), never "OTHER". Small elements get no
    tag: at plan scale their letters collided with the room names. Returns
    null when nothing should be drawn. */
export function planElementTag(
  e: { elementType: string; name: string; widthM?: number | null; depthM?: number | null },
  labelSize: number,
): { lines: string[]; font: number } | null {
  if (e.elementType === "Note") return null;
  const w = e.widthM ?? 0.6, d = e.depthM ?? 0.6;
  if (e.elementType === "Other") {
    const real = shortPlanName(e.name);
    /* Shrink until the real name fits on two lines; at the floor it stays
       truncated rather than shrinking past readability. */
    let font = Math.max(0.5, labelSize * 0.8);
    let lines = wrapPlanLabel(real, w * 0.94, font);
    while (lines.some((l) => l.endsWith("…")) && font > 0.5) {
      font = Math.max(0.5, font * 0.85);
      lines = wrapPlanLabel(real, w * 0.94, font);
    }
    return { lines, font };
  }
  const tag = e.elementType === "Window" ? "WIN"
    : e.elementType === "Door" ? "D"
    : e.elementType.slice(0, 9).trim().toUpperCase();
  const font = Math.min(labelSize * 0.8, w * 0.22);
  if (w < 1 || d < 0.3 || font < 0.45 || textWidthM(tag, font) > w * 0.9) return null;
  return { lines: [tag], font };
}
type WallInput = {
  id: number | null; level: number; name: string; x1M: number; y1M: number; x2M: number; y2M: number;
  thicknessMm: number; heightM: number; material: string;
  role: "load_bearing" | "non_load_bearing" | "partition" | "retaining";
  layer: string; status: "modelled" | "coordinated" | "issued" | "built"; notes: string;
};
const wallInputOf = (w: Wall): WallInput => ({
  id: w.id, level: w.level, name: w.name, x1M: w.x1M, y1M: w.y1M, x2M: w.x2M, y2M: w.y2M,
  thicknessMm: w.thicknessMm, heightM: w.heightM, material: w.material, role: w.role,
  layer: w.layer, status: w.status, notes: w.notes,
});
const wallLength = (w: Wall | WallInput) => Math.hypot(w.x2M - w.x1M, w.y2M - w.y1M);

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
  const [section, setSection] = useState("canvas");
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
  /* Walls: real drafted elements on the plan, not just room outlines. */
  const walls = data.walls ?? [];
  const floorWalls = walls.filter((w) => w.level === floor);
  const [wallMode, setWallMode] = useState(false);
  const [wallStart, setWallStart] = useState<{ x: number; y: number } | null>(null);
  const [wallPreview, setWallPreview] = useState<{ x: number; y: number } | null>(null);
  const [selectedWallId, setSelectedWallId] = useState<number | null>(null);
  const [showWalls, setShowWalls] = useState(true);
  const [showRooms, setShowRooms] = useState(true);
  const [showElements, setShowElements] = useState(true);
  const [showDims, setShowDims] = useState(true);
  const [wallError, setWallError] = useState("");
  const selectedWall = walls.find((w) => w.id === selectedWallId) ?? null;
  /* Saved view: scale/visibility/display/revision state the architect can
     return to, kept on the project record on the server (like BIM Explorer
     and Build views) so it follows the account across devices and sign-in.
     Drifting from it is named, never silent. A view saved on this device
     before that change can be moved onto the record in one tap. */
  const [displayStyle, setDisplayStyle] = useState<"shaded" | "wireframe" | "xray">("shaded");
  const [revisionFilter, setRevisionFilter] = useState<"all" | "current" | "superseded">("all");
  type SavedView = { floor: number; showGrid: boolean; showEnvelope: boolean; showGhost: boolean;
    showWalls: boolean; showRooms: boolean; showElements: boolean; showDims: boolean;
    displayStyle: "shaded" | "wireframe" | "xray"; revisionFilter: "all" | "current" | "superseded" };
  const serverSavedView = (() => {
    const row = (tools.data?.savedViews ?? []).find((v) => v.surface === "studio" && v.name === "Studio view");
    if (!row) return null;
    try { return JSON.parse(row.config) as SavedView; } catch { return null; }
  })();
  const [deviceSavedView, setDeviceSavedView] = useState<SavedView | null>(() => {
    try { const raw = localStorage.getItem(`archsphere-studio-view-${p.id}`); return raw ? JSON.parse(raw) as SavedView : null; }
    catch { return null; }
  });
  const [justSavedView, setJustSavedView] = useState<SavedView | null>(null);
  const savedView = justSavedView ?? serverSavedView;
  const [viewSaveError, setViewSaveError] = useState("");
  const currentView: SavedView = { floor, showGrid, showEnvelope, showGhost, showWalls, showRooms, showElements, showDims, displayStyle, revisionFilter };
  const viewModified = savedView != null && JSON.stringify(savedView) !== JSON.stringify(currentView);
  const saveViewMut = useMutation({
    mutationFn: (view: SavedView) =>
      api.saveView({ projectId: p.id, surface: "studio", name: "Studio view", config: JSON.stringify(view) }),
    onSuccess: (_r, view) => {
      setJustSavedView(view); setViewSaveError("");
      try { localStorage.removeItem(`archsphere-studio-view-${p.id}`); } catch { /* private mode */ }
      setDeviceSavedView(null);
    },
    onError: (e) => setViewSaveError(errMsg(e, "That view couldn't be saved to the project record.")),
    onSettled: () => refreshTools(),
  });
  const saveCurrentView = () => saveViewMut.mutate(currentView);
  const restoreSavedView = () => {
    if (!savedView) return;
    setFloor(savedView.floor); setShowGrid(savedView.showGrid); setShowEnvelope(savedView.showEnvelope);
    setShowGhost(savedView.showGhost); setShowWalls(savedView.showWalls); setShowRooms(savedView.showRooms);
    setShowElements(savedView.showElements); setShowDims(savedView.showDims);
    setDisplayStyle(savedView.displayStyle); setRevisionFilter(savedView.revisionFilter);
  };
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); void runUndo(); }
      if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) { e.preventDefault(); void runRedo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, redoStack]);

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
  const floorElements = elements.filter((e) => e.level === floor && e.xM != null && e.yM != null);

  /* Plan fit: the whole plot squeezed onto a phone makes every label
     unreadable, so on a narrow screen the plan opens zoomed to the modelled
     building and its site elements (driveway included) at a readable size,
     with "Whole plot" one tap away. Desktop keeps the whole plot. This only
     changes the viewBox — the model, rooms and sizes are untouched. */
  const [planFit, setPlanFit] = useState<"model" | "plot">(() =>
    typeof window !== "undefined" && window.innerWidth < 640 ? "model" : "plot");
  const contentBounds = useMemo(() => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const include = (x: number, y: number, w: number, l: number) => {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + l);
    };
    for (const r of floorRooms) include(r.x, r.y, r.width, r.length);
    for (const e of floorElements) include(e.xM ?? 0, e.yM ?? 0, e.widthM ?? 0.6, e.depthM ?? 0.6);
    for (const w of floorWalls) include(Math.min(w.x1M, w.x2M), Math.min(w.y1M, w.y2M),
      Math.abs(w.x2M - w.x1M), Math.abs(w.y2M - w.y1M));
    if (!isFinite(x0)) return null;
    return { x0, y0, w: x1 - x0, h: y1 - y0 };
  }, [floorRooms, floorElements, floorWalls]);
  /* The viewBox the plan, taps and drags all share, in plan metres. */
  const vb = planFit === "model" && contentBounds
    ? (() => {
        const cPad = Math.max(contentBounds.w, contentBounds.h) * 0.07;
        return {
          x: contentBounds.x0 - cPad, y: contentBounds.y0 - cPad * 1.45,
          w: contentBounds.w + cPad * 2, h: contentBounds.h + cPad * 2.45,
        };
      })()
    : { x: -pad, y: -pad * 1.45, w: plotW + pad * 2, h: plotL + pad * 2.45 };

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

  /* Walls. */
  const saveWallMut = useMutation({
    mutationFn: (w: WallInput) => api.saveWall({ ...w, projectId: p.id }),
    onError: (e) => setWallError(errMsg(e, "Couldn't save that wall.")),
    onSettled: invalidate,
  });
  const deleteWallMut = useMutation({
    mutationFn: (id: number) => api.deleteWall({ id }),
    onError: (e) => setWallError(errMsg(e, "Couldn't delete that wall.")),
    onSettled: invalidate,
  });
  const saveWall = (w: WallInput, label: string, before?: Wall) => {
    setWallError("");
    saveWallMut.mutate(w, {
      onSuccess: (r) => {
        setSelectedWallId(r.id);
        if (before) recordHistory(label,
          async () => { await api.saveWall({ ...wallInputOf(before), projectId: p.id }); },
          async () => { await api.saveWall({ ...w, projectId: p.id }); });
        else recordHistory(label,
          async () => { await api.deleteWall({ id: r.id }); },
          async () => { await api.saveWall({ ...w, id: null, projectId: p.id }); });
      },
    });
  };
  const deleteWall = (w: Wall) => {
    const before = wallInputOf(w);
    deleteWallMut.mutate(w.id, {
      onSuccess: () => {
        setSelectedWallId(null);
        recordHistory(`Delete ${w.name}`,
          async () => { await api.saveWall({ ...before, id: null, projectId: p.id }); },
          async () => { await api.deleteWall({ id: w.id }); });
      },
    });
  };
  /** Wall endpoints snap to the grid, then to wall ends and room corners. */
  const snapWallPoint = (pt: { x: number; y: number }) => {
    let x = snapTo(pt.x), y = snapTo(pt.y);
    const catchPt = (cx: number, cy: number) => {
      if (Math.abs(x - cx) < 0.25 && Math.abs(y - cy) < 0.25) { x = cx; y = cy; }
    };
    for (const w of floorWalls) { catchPt(w.x1M, w.y1M); catchPt(w.x2M, w.y2M); }
    for (const r of floorRooms) {
      catchPt(r.x, r.y); catchPt(r.x + r.width, r.y);
      catchPt(r.x, r.y + r.length); catchPt(r.x + r.width, r.y + r.length);
    }
    return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
  };

  const posOf = (r: Room) => (drag?.id === r.id ? { x: drag.x, y: drag.y } : { x: r.x, y: r.y });

  const onDown = (e: PointerEvent, r: Room) => {
    if (wallMode) return;
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    setSelectedId(r.id);
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragStart.current = {
      px: e.clientX, py: e.clientY, x: r.x, y: r.y,
      scale: Math.max(vb.w / rect.width, vb.h / rect.height),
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
  const elPosOf = (e: PlanElement) => (elDrag?.id === e.id ? { x: elDrag.x, y: elDrag.y } : { x: e.xM ?? 0, y: e.yM ?? 0 });
  const onElDown = (ev: PointerEvent, e: PlanElement) => {
    if (measureMode || wallMode) return;
    ev.preventDefault(); ev.stopPropagation();
    (ev.target as Element).setPointerCapture(ev.pointerId);
    setSelectedElementId(e.id);
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragStart.current = {
      px: ev.clientX, py: ev.clientY, x: e.xM ?? 0, y: e.yM ?? 0,
      scale: Math.max(vb.w / rect.width, vb.h / rect.height),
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

  /* Measurement: tap two points on the plan, read the true distance.
     Uses the plan's actual viewBox (model fit or whole plot), so taps land
     on the right metre in either fit. */
  const toPlan = (ev: PointerEvent) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const scale = Math.min(rect.width / vb.w, rect.height / vb.h);
    const ox = rect.left + (rect.width - vb.w * scale) / 2;
    const oy = rect.top + (rect.height - vb.h * scale) / 2;
    return {
      x: Math.round(((ev.clientX - ox) / scale + vb.x) * 100) / 100,
      y: Math.round(((ev.clientY - oy) / scale + vb.y) * 100) / 100,
    };
  };
  const onPlanTap = (ev: PointerEvent) => {
    const pt = toPlan(ev);
    if (!pt) return;
    if (wallMode) {
      const s = snapWallPoint(pt);
      if (!wallStart) { setWallStart(s); setSelectedWallId(null); setSelectedId(null); return; }
      if (Math.hypot(s.x - wallStart.x, s.y - wallStart.y) < 0.05) { setWallStart(null); setWallPreview(null); return; }
      const start = wallStart;
      setWallStart(null);
      setWallPreview(null);
      const name = `Wall ${floorWalls.length + 1}`;
      saveWall({
        id: null, level: floor, name, x1M: start.x, y1M: start.y, x2M: s.x, y2M: s.y,
        thicknessMm: 225, heightM: 3.1, material: "Blockwork", role: "load_bearing",
        layer: "walls", status: "modelled", notes: "",
      }, `Draw ${name}`);
      return;
    }
    if (!measureMode) return;
    setMeasurePts((pts) => (pts.length >= 2 ? [pt] : [...pts, pt]));
  };
  const onPlanMove = (ev: PointerEvent) => {
    if (!wallMode || !wallStart) return;
    const pt = toPlan(ev);
    if (pt) setWallPreview(snapWallPoint(pt));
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
  const selectedElement = elements.find((e) => e.id === selectedElementId) ?? null;
  const gfa = gfaOf(rooms);
  const footprint = footprintOf(rooms);
  const gridLines = [];
  for (let i = 0; i <= Math.ceil(plotW); i++) gridLines.push(<line key={`v${i}`} x1={i} y1={0} x2={i} y2={plotL} stroke="color-mix(in srgb, var(--accent) 13%, transparent)" strokeWidth={i % 5 === 0 ? 0.05 : 0.02} />);
  for (let i = 0; i <= Math.ceil(plotL); i++) gridLines.push(<line key={`h${i}`} x1={0} y1={i} x2={plotW} y2={i} stroke="color-mix(in srgb, var(--accent) 13%, transparent)" strokeWidth={i % 5 === 0 ? 0.05 : 0.02} />);
  /* Label sizes are in plan metres and scale with the viewBox, so a label
     that reads at model fit still reads at whole-plot fit on a big screen. */
  const labelSize = Math.max(vb.w, vb.h) * 0.028;
  /* Frontage line: just the plot width. The orientation note ("Frontage
     facing south-west (test record — verify by survey)") is long enough to
     run off the plan's edges and sit on the wall dimensions, and it already
     lives in the Site record — so it is not repeated on the plan. */
  const frontageText = data.site?.plotWidth
    ? `${plotW} m frontage`
    : "plot not recorded — 1 square = 1 m";
  const frontageMaxChars = Math.max(8, Math.floor(vb.w / (labelSize * 0.62)));
  const frontageLabel = frontageText.length > frontageMaxChars
    ? `${frontageText.slice(0, frontageMaxChars - 1)}…` : frontageText;
  /* Where the room names and size lines sit on this level, in plan metres
     (a little margin included). An element tag that would land on one of
     them is not drawn — the element keeps its name in the list below. */
  type LabelRect = { x0: number; y0: number; x1: number; y1: number };
  const roomLabelRects: LabelRect[] = floorRooms.flatMap((r) => {
    const p = posOf(r);
    const rl = planRoomLabel(r.name, r.width, r.length, labelSize);
    const cx = p.x + r.width / 2, cy = p.y + r.length / 2;
    const rects: LabelRect[] = [];
    if (rl.vertical) {
      const w = textWidthM(rl.lines[0] ?? "", rl.font);
      rects.push({ x0: cx - rl.font * 0.6, y0: cy - w / 2, x1: cx + rl.font * 0.6, y1: cy + w / 2 });
    } else {
      const w = Math.max(...rl.lines.map((l) => textWidthM(l, rl.font)));
      const yTop = rl.lines.length > 1 ? cy - rl.font * 0.95 : cy - rl.font * 0.8;
      const yBottom = rl.lines.length > 1 ? cy + rl.font * 1.05 : cy + rl.font * 0.5;
      rects.push({ x0: cx - w / 2, y0: yTop, x1: cx + w / 2, y1: yBottom });
    }
    if (rl.showDims && planFit === "model") {
      const dimsY = cy + rl.dimsDy;
      const w = textWidthM(rl.dimsText, rl.dimsFont);
      rects.push({ x0: cx - w / 2, y0: dimsY - rl.dimsFont * 0.9, x1: cx + w / 2, y1: dimsY + rl.dimsFont * 0.3 });
    }
    return rects;
  });
  const hitsRoomLabel = (box: LabelRect) =>
    roomLabelRects.some((b) => box.x0 < b.x1 + 0.05 && box.x1 > b.x0 - 0.05 && box.y0 < b.y1 + 0.05 && box.y1 > b.y0 - 0.05);
  /* Element tags, for the same collision checks: the tag boxes a wall
     dimension must not land on. Tags suppressed by a room-label collision
     are still listed here, so a wall label is never drawn on top of where
     a tag would have been. */
  const elementTagRects: LabelRect[] = floorElements.flatMap((e) => {
    const tag = planElementTag(e, labelSize);
    if (!tag) return [];
    const pos = elPosOf(e);
    const w = e.widthM ?? 0.6, d = e.depthM ?? 0.6;
    const tagW = Math.max(...tag.lines.map((l) => textWidthM(l, tag.font)));
    const cy = pos.y + d / 2;
    return [{
      x0: pos.x + w / 2 - tagW / 2, x1: pos.x + w / 2 + tagW / 2,
      y0: cy - tag.font * (tag.lines.length > 1 ? 1.0 : 0.8),
      y1: cy + tag.font * (tag.lines.length > 1 ? 1.1 : 0.5),
    }];
  });
  const hitsAnyLabel = (box: LabelRect) =>
    [...roomLabelRects, ...elementTagRects,
      ...(planFit === "plot" ? [{
        x0: plotW / 2 - textWidthM(frontageLabel, labelSize) / 2,
        x1: plotW / 2 + textWidthM(frontageLabel, labelSize) / 2,
        y0: plotL + pad * 0.5 - labelSize * 0.8, y1: plotL + pad * 0.5 + labelSize * 0.3,
      } as LabelRect] : [])].some((b) =>
      box.x0 < b.x1 + 0.05 && box.x1 > b.x0 - 0.05 && box.y0 < b.y1 + 0.05 && box.y1 > b.y0 - 0.05);

  return (
    <div className="space-y-3">
      <ToolRibbon label="Studio tools" groups={[
        { label: "Draw", tools: [
          { label: "Draw wall", active: wallMode, onClick: () => { setWallMode((m) => !m); setWallStart(null); setWallPreview(null); setMeasureMode(false); setMeasurePts([]); jumpTo("studio-plan"); } },
          { label: "Add space", onClick: () => jumpTo("studio-plan") },
          { label: "Doors & windows", onClick: () => jumpTo("studio-elements") },
        ]},
        { label: "Edit", tools: [
          { label: "Undo", disabled: history.length === 0, title: history.length ? `Undo ${history[history.length - 1]!.label}` : "Nothing to undo", onClick: () => void runUndo() },
          { label: "Redo", disabled: redoStack.length === 0, onClick: () => void runRedo() },
          { label: "Coordinate", onClick: () => goTab("engineering") },
        ]},
        { label: "Measure", tools: [
          { label: "Measure", active: measureMode, onClick: () => { setMeasureMode((m) => !m); setMeasurePts([]); jumpTo("studio-plan"); } },
          { label: "Takeoff", onClick: () => jumpTo("studio-takeoff") },
        ]},
        { label: "View", tools: [
          { label: "2D plan", onClick: () => jumpTo("studio-plan") },
          { label: "3D model", onClick: () => jumpTo("studio-viewport") },
          { label: "Elevations & section", onClick: () => jumpTo("studio-sheets") },
          { label: "Site plan", onClick: () => jumpTo("studio-sheets") },
          { label: "Render", onClick: () => jumpTo("studio-render") },
          { label: "Furnished rooms", onClick: () => jumpTo("studio-furnished-rooms") },
          { label: "Landscape", onClick: () => jumpTo("studio-landscape") },
          { label: "Roof system", onClick: () => jumpTo("studio-roof-system") },
          { label: "Material library", onClick: () => jumpTo("studio-material-library") },
          { label: "ARCHSPHERE LIVE", onClick: () => jumpTo("studio-live") },
          { label: "Intelligence & alternatives", onClick: () => jumpTo("studio-intelligence") },
          { label: "Design intelligence", onClick: () => jumpTo("studio-design-intelligence") },
          { label: "Workflow", onClick: () => jumpTo("workflow-journey") },
          { label: "Reference library", onClick: () => jumpTo("studio-reference-board") },
          { label: "Drawing register", onClick: () => jumpTo("studio-sheets") },
          { label: "Revisions", onClick: () => jumpTo("studio-revisions") },
        ]},
      ]} />
      {/* The picture comes first: the 3D view and its one primary action
          sit at the top of Studio, before the drafting workbench — big
          picture, one clear action, nothing buried. */}
      {/* Phase 4 — Studio sections: the design canvas first in the
          navigation (floor plan, then the 3D model at its centre), then
          pictures, drawings, takeoff and revisions. */}
      <SegmentedTabs label="Studio sections" active={section}
        tabs={[
          { id: "canvas", label: "Design canvas" },
          { id: "model", label: "3D model" },
          { id: "pictures", label: "Pictures & renders" },
          { id: "reference", label: "Reference-to-Construction" },
          { id: "library", label: "Reference library" },
          { id: "drawings", label: "Drawings" },
          { id: "takeoff", label: "Takeoff" },
          { id: "revisions", label: "Revisions" },
        ]}
        onPick={(id) => {
          setSection(id);
          jumpTo(id === "canvas" ? "studio-plan" : id === "model" ? "studio-viewport"
            : id === "pictures" ? "studio-render" : id === "reference" ? "reference-to-construction"
            : id === "library" ? "studio-reference-board"
            : id === "drawings" ? "studio-sheets"
            : id === "takeoff" ? "studio-takeoff" : "studio-revisions");
        }} />
      <Panel id="studio-render" title="Beautiful pictures & 3D visualisation"
        sub="The real model in seven light scenarios — morning to night — with exterior, interior and exploded presentation scenes, dusk windows that show the furnished rooms, a presentation-board export, the render queue and pictures at Draft to Ultra quality. A visualisation, not a photograph.">
        <div className="mt-3">
          <RenderView data={data} elements={elements} heroAction heightClass="h-[min(48dvh,420px)]" />
        </div>
        {rooms.length === 0 && (
          <p className="mt-3 text-sm text-[var(--dim)]">Add a space or draw a wall and the render appears here.</p>
        )}
      </Panel>

      {/* Master Directive Phase 5 — Immersive Experience / ARCHSPHERE
          LIVE: presentation mode, design changes while viewing, and
          collaborative review with the honest scope labelled. */}
      <LivePanel data={data} elements={elements} invalidate={invalidate} />

      {/* Master Directive Phase 6 — Intelligence and Ecosystem
          Integration: alternatives evaluated against brief/budget/
          light/cost, change preview with cost/drawing/schedule
          effects before confirming, running BOQ delta, validation
          gates, engineering status, Graph trail, site/construction/
          twin connections — all inside Studio. */}
      <StudioIntelligencePanel data={data} elements={elements} invalidate={invalidate} goTab={goTab} />

      {/* Global Directive Phase 3 — Architectural and Design
          Intelligence: Live Architectural Experience over the same
          model, client comments become named tasks, the Phase 2
          shared engines in Studio, and the STYLARC 7-step journey
          over the real record. */}
      <DesignIntelligencePanel data={data} invalidate={invalidate} goTab={goTab} />

      {/* Global Directive Phase 6 — Building Lifecycle Intelligence:
          lessons from real occupied buildings, in front of the
          designer, so a future design learns from them. */}
      <StudioLessonsPanel projectId={p.id} goTab={goTab} />

      {/* Master Directive Phase 2 — Complete Architectural Design:
          furnished interior architecture, landscape modelling, roof
          systems and the visual material library, all on the model. */}
      <FurnishedRoomsPanel data={data} />
      <div className="grid items-start gap-3 xl:grid-cols-2">
        <LandscapePanel data={data} invalidate={invalidate} />
        <RoofSystemPanel data={data} invalidate={invalidate} />
      </div>
      <MaterialLibraryPanel data={data} invalidate={invalidate} />

      {/* Six-phase workflow: brief → requirements → concepts → library →
          hierarchy → versions → validation → live sessions → render queue →
          ecosystem sync. One journey with the client steps above it. */}
      <div id="studio-workflow">
        <WorkflowPanel data={data} elements={elements} invalidate={invalidate} goTab={goTab} />
      </div>

      <div className="grid items-start gap-3 xl:grid-cols-[240px_minmax(0,1fr)] 2xl:grid-cols-[260px_minmax(0,1fr)_320px]">
        <RailPanel className="order-2 xl:order-1" title="Model tree" sub="Double-click a view or sheet to open it. Placed and unplaced stay visible.">
          <RailSection label="Views">
            {Array.from({ length: floorCount + extraFloors }, (_, f) => (
              <TreeButton key={f} active={floor === f}
                label={`${linear ? `Level ${f}` : `${floorName(f)} floor`} plan`}
                meta={rooms.some((r) => r.floor === f) ? "PLACED" : "EMPTY"}
                badge={String(rooms.filter((r) => r.floor === f).length)}
                onClick={() => { setFloor(f); setSelectedId(null); }}
                onDoubleClick={() => { setFloor(f); jumpTo("studio-plan"); }} />
            ))}
            <TreeButton label="3D model" meta={rooms.length ? "PLACED" : "EMPTY"} onClick={() => jumpTo("studio-viewport")} onDoubleClick={() => jumpTo("studio-viewport")} />
            <TreeButton label="Shaded render" meta={rooms.length ? "PLACED" : "EMPTY"} onClick={() => jumpTo("studio-render")} onDoubleClick={() => jumpTo("studio-render")} />
          </RailSection>
          <RailSection label={`Building hierarchy · ${linear ? `Level ${floor}` : `${floorName(floor)} floor`} · ${rooms.filter((r) => r.floor === floor).length} ${unitWord} · ${elements.filter((e) => e.level === floor).length} elements · ${walls.filter((w) => w.level === floor).length} walls`}>
            {rooms.filter((r) => r.floor === floor).map((r) => {
              const roomElements = elements.filter((e) => e.level === floor && e.roomId === r.id);
              return [
                <TreeButton key={r.id} active={selectedId === r.id} label={r.name}
                  meta={`${(r.width * r.length).toFixed(1)} M²${clashing.has(r.id) ? " · CLASH" : ""}`}
                  badge={roomElements.length ? String(roomElements.length) : undefined}
                  onClick={() => setSelectedId(r.id)}
                  onDoubleClick={() => { setSelectedId(r.id); jumpTo("studio-plan"); }} />,
                ...roomElements.map((e) => (
                  <TreeButton key={`el${e.id}`} indent dim active={selectedElementId === e.id}
                    label={e.name} meta={e.elementType.toUpperCase()}
                    onClick={() => { setSelectedElementId(e.id); setSelectedId(r.id); }}
                    onDoubleClick={() => { setSelectedElementId(e.id); jumpTo("studio-plan"); }} />
                )),
              ];
            })}
            {elements.filter((e) => e.level === floor && e.roomId == null).map((e) => (
              <TreeButton key={`el${e.id}`} indent dim active={selectedElementId === e.id}
                label={e.name} meta={`${e.elementType.toUpperCase()} · NO ROOM`}
                onClick={() => setSelectedElementId(e.id)}
                onDoubleClick={() => { setSelectedElementId(e.id); jumpTo("studio-plan"); }} />
            ))}
            {walls.filter((w) => w.level === floor).map((w) => (
              <TreeButton key={`bw${w.id}`} active={selectedWallId === w.id} label={w.name}
                meta={`${wallLength(w).toFixed(1)} M`}
                onClick={() => { setSelectedWallId(w.id); setSelectedId(null); }}
                onDoubleClick={() => { setSelectedWallId(w.id); jumpTo("studio-plan"); }} />
            ))}
            {rooms.filter((r) => r.floor === floor).length === 0 && walls.filter((w) => w.level === floor).length === 0 && (
              <li className="px-2 py-1 text-xs text-[var(--dim)]">Empty level — add a space on the plan.</li>
            )}
          </RailSection>
          <RailSection label="Schedules">
            <TreeButton label="Schedule of areas" meta={rooms.length ? "PLACED" : "EMPTY"} onClick={() => jumpTo("studio-takeoff")} onDoubleClick={() => jumpTo("studio-takeoff")} />
            <TreeButton label="Quantity takeoff" meta={rooms.length ? "PLACED" : "EMPTY"} onClick={() => jumpTo("studio-takeoff")} onDoubleClick={() => jumpTo("studio-takeoff")} />
            <TreeButton label="Door / window / material schedules" meta={elements.length ? "PLACED" : "EMPTY"} onClick={() => jumpTo("studio-schedules")} onDoubleClick={() => jumpTo("studio-schedules")} />
          </RailSection>
          <RailSection label="Sheets · drawing management">
            {Array.from({ length: floorCount + extraFloors }, (_, f) =>
              `${linear ? `Level ${f}` : `${floorName(f)} floor`} plan · A-10${f + 1}`).map((label) => (
              <TreeButton key={label} label={label} meta={rooms.length ? "PLACED" : "UNPLACED"}
                onClick={() => jumpTo("studio-sheets")} onDoubleClick={() => jumpTo("studio-sheets")} />
            ))}
            {["Front elevation · A-201", "Side elevation · A-202", "Rear elevation · A-203", "Section A–A · A-301", "Site plan · A-001"].map((label) => (
              <TreeButton key={label} label={label} meta={rooms.length ? "PLACED" : "UNPLACED"}
                onClick={() => jumpTo("studio-sheets")} onDoubleClick={() => jumpTo("studio-sheets")} />
            ))}
            <TreeButton label="Revision control" meta="REGISTER"
              onClick={() => jumpTo("studio-revisions")} onDoubleClick={() => jumpTo("studio-revisions")} />
          </RailSection>
          <RailSection label={`Documents · ${data.documents.length}`}>
            {data.documents
              .filter((d) => revisionFilter === "all" || (revisionFilter === "superseded" ? d.status === "superseded" : d.status !== "superseded"))
              .slice(0, 8).map((d) => (
              <li key={d.id}>
                <a href={d.url} target="_blank" rel="noreferrer"
                  className="flex min-h-9 items-center gap-2 rounded-md px-2 py-1.5 text-[13px] font-medium hover:bg-[var(--surface-3)]">
                  <span className="min-w-0 flex-1 break-words">{d.name}</span>
                  <span className="shrink-0 font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">
                    {d.docNumber ? "PLACED" : "UNPLACED"} · {d.status.toUpperCase()}
                  </span>
                </a>
              </li>
            ))}
            {data.documents.length === 0 && (
              <li className="px-2 py-1 text-xs text-[var(--dim)]">No sheets filed yet — upload drawings in Documents.</li>
            )}
          </RailSection>
        </RailPanel>

        <Panel id="studio-viewport" className="order-1 xl:order-2" title="Model viewport"
          sub="The same spaces/components you drag in the plan, extruded as the asset. Orbit it, tap one, then coordinate or price it without leaving the record.">
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Canvas view">
            {([["3D model", "studio-viewport", true], ["2D floor plan", "studio-plan", false],
               ["Elevations & section", "studio-sheets", false], ["Site plan", "studio-sheets", false],
               ["Shaded render", "studio-render", false]] as [string, string, boolean][]).map(([label, id, active]) => (
              <button key={label} type="button" aria-pressed={active} onClick={() => jumpTo(id)}
                className={`min-h-10 rounded-full px-3.5 text-xs font-bold ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border-strong)]"}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="mt-3">
            <Model3D
              rooms={rooms}
              highlight={selected ? new Set([selected.id]) : clashing.size ? clashing : null}
              interactive
              status={selected ? `SELECTED · ${selected.name.toUpperCase()}` : clashing.size ? `${clashing.size} ROOMS FLAGGED` : "STUDIO MODEL · LIVE"}
              height="h-[min(56dvh,480px)] sm:h-[560px]"
              label={`Interactive 3D model of ${p.name}`}
              onSelect={(room) => { setSelectedId(room.id); setFloor(room.floor); }}
              elements={elements}
              selectedElementId={selectedElementId}
              onSelectElement={(el) => { setSelectedElementId(el.id); setFloor(el.level); }}
            />
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] font-mono">
            <div className="bg-[var(--surface-2)] px-3 py-2">
              <p className="text-[11px] tracking-[0.14em] text-[var(--dim)]">Selected</p>
              <p className="break-words text-xs font-bold">{selected?.name ?? "Whole model"}</p>
            </div>
            <div className="bg-[var(--surface-2)] px-3 py-2">
              <p className="text-[11px] tracking-[0.14em] text-[var(--dim)]">Area</p>
              <p className="text-xs font-bold">{selected ? `${(selected.width * selected.length).toFixed(1)} m²` : `${gfa.toFixed(0)} m² GFA`}</p>
            </div>
            <div className="bg-[var(--surface-2)] px-3 py-2">
              <p className="text-[11px] tracking-[0.14em] text-[var(--dim)]">Coordination</p>
              <p className={`text-xs font-bold ${clashing.size ? "text-[var(--danger-soft)]" : "text-[var(--success)]"}`}>
                {clashing.size ? `${clashing.size} flagged` : "Clean"}
              </p>
            </div>
          </div>
        </Panel>

        <Panel className="order-3 xl:col-span-2 2xl:col-span-1" title="Properties"
          sub="Type on top, instance values below. Edit Type changes the shared values; the plan editor below changes this one instance.">
          <div className="mt-3">
            {selectedElement ? (
              <>
                <p className="text-xs font-semibold text-[var(--dim)]">
                  Element · {selectedElement.elementType} · {selectedElement.discipline}
                </p>
                <p className="mt-1 text-sm font-bold">{selectedElement.name}</p>
                <div className="mt-2">
                  <InspectorRows rows={[
                    ["Reference", selectedElement.reference || "Not recorded"],
                    ["Level", linear ? `Level ${selectedElement.level}` : `${floorName(selectedElement.level)} floor`],
                    ["Room", rooms.find((r) => r.id === selectedElement.roomId)?.name ?? "Not assigned"],
                    ["Size", selectedElement.widthM ? `${selectedElement.widthM} × ${selectedElement.depthM ?? "—"} m${selectedElement.heightM ? ` · ${selectedElement.heightM} m high` : ""}` : "Size not recorded"],
                    ["Position", selectedElement.xM != null ? `${selectedElement.xM}, ${selectedElement.yM} m on plan` : "Not placed on plan"],
                    ["Material", selectedElement.material || "Not specified"],
                    ["Status", selectedElement.status],
                  ]} />
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" onClick={() => jumpTo("studio-elements")}
                    className="min-h-10 rounded-md border border-[var(--border-strong)] px-3.5 text-xs font-bold hover:border-[var(--accent)]">
                    Edit element ↓
                  </button>
                  <button type="button" onClick={() => jumpTo("studio-viewport")}
                    className="min-h-10 rounded-md border border-[var(--border-strong)] px-3.5 text-xs font-bold hover:border-[var(--accent)]">
                    Show in 3D model ↑
                  </button>
                  <button type="button" onClick={() => setSelectedElementId(null)}
                    className="min-h-10 rounded-md border border-[var(--border-strong)] px-3.5 text-xs font-bold hover:border-[var(--accent)]">
                    Clear element selection
                  </button>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
                  One element, every view: the plan, the 3D model, the schedule and the
                  clash check all read this same record — move it in one place and the
                  others follow.
                </p>
              </>
            ) : selected ? (
              <>
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--dim)]">Type · {selected.name}</span>
                  <select aria-label={`Type of ${selected.name}`} value={selected.kind}
                    onChange={(e) => saveRoom({ ...selected, kind: e.target.value }, `Retype ${selected.name}`)}
                    className="mt-1 min-h-11 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold">
                    {kinds.map((k) => <option key={k.kind} value={k.kind}>{k.kind}</option>)}
                    {!kinds.some((k) => k.kind === selected.kind) && <option value={selected.kind}>{selected.kind}</option>}
                  </select>
                </label>
                <div className="mt-2">
                  <InspectorRows rows={[
                    ["Area", `${(selected.width * selected.length).toFixed(1)} m²`],
                    ["Size", `${selected.width} × ${selected.length} m`],
                    ["Level", linear ? `Level ${selected.floor}` : `${floorName(selected.floor)} floor`],
                    ["Wall thickness", `${selected.wallThicknessMm} mm`],
                    ["Finish", selected.finish || "Not specified"],
                    ["Coordination", clashing.has(selected.id) ? "Flagged — see Engineering" : "Clean"],
                  ]} />
                </div>
                <button type="button" onClick={() => jumpTo("studio-plan")}
                  className="mt-2 min-h-10 rounded-md border border-[var(--border-strong)] px-3.5 text-xs font-bold hover:border-[var(--accent)]">
                  Edit Type & instance in plan editor ↓
                </button>
              </>
            ) : selectedWall ? (
              <>
                <p className="text-xs font-semibold text-[var(--dim)]">Type · wall</p>
                <p className="mt-1 text-sm font-bold">{selectedWall.role.replace(/_/g, " ")} · {selectedWall.thicknessMm} mm · {selectedWall.material || "material not recorded"}</p>
                <div className="mt-2">
                  <InspectorRows rows={[
                    ["Length", `${wallLength(selectedWall).toFixed(2)} m`],
                    ["Height", `${selectedWall.heightM} m`],
                    ["Layer", selectedWall.layer || "—"],
                    ["Status", selectedWall.status],
                  ]} />
                </div>
                <button type="button" onClick={() => jumpTo("studio-plan")}
                  className="mt-2 min-h-10 rounded-md border border-[var(--border-strong)] px-3.5 text-xs font-bold hover:border-[var(--accent)]">
                  Edit Type & instance in wall editor ↓
                </button>
              </>
            ) : (
              <>
                <p className="text-xs font-semibold text-[var(--dim)]">View properties · nothing selected</p>
                <div className="mt-2">
                  <InspectorRows rows={[
                    ["Level", linear ? `Level ${floor}` : `${floorName(floor)} floor`],
                    ["Display style", displayStyle],
                    ["Scale", "1 square = 1 m"],
                    ["Plot", `${plotW} × ${plotL} m`],
                    ["Modelled area", `${fmtArea(gfa)}`],
                    ["Saved view", savedView ? (viewModified ? "Modified" : "Current") : "Not saved"],
                  ]} />
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">Select a space, wall or element on the plan or in the tree and its type and instance values appear here.</p>
              </>
            )}
          </div>
          <p className="mt-3 border-t border-[var(--border)] pt-3 text-[13px] leading-relaxed text-[var(--dim)]">
            True-scale drafting: spaces, drawn walls, doors, windows, stairs and fixtures, measured takeoff and shaded render.
            Full CAD/BIM authoring (alignments, DWG import, photoreal ray-tracing) needs specialist engines — on the roadmap, not faked here.
          </p>
          <p className="mt-4 text-xs font-semibold text-[var(--dim)]">Layers</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Layers">
            {([
              ["Metre grid", showGrid, setShowGrid],
              ["Setback envelope", showEnvelope, setShowEnvelope],
              ["Floor below, ghosted", showGhost, setShowGhost],
              ["Walls layer", showWalls, setShowWalls],
              ["Rooms layer", showRooms, setShowRooms],
              ["Elements layer", showElements, setShowElements],
              ["Dimensions", showDims, setShowDims],
            ] as [string, boolean, (f: (v: boolean) => boolean) => void][]).map(([label, on, set]) => (
              <button key={label} type="button" aria-pressed={on} onClick={() => set((v) => !v)}
                className={`min-h-10 rounded-full px-3.5 text-xs font-semibold ${on ? "bg-[var(--surface-3)] text-[var(--accent-soft)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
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
            <li><span className="font-semibold text-[var(--text)]">Working:</span> drag rooms, doors, windows, stairs and fixtures at true scale, draw walls as real elements (thickness, height, material, role, status) with snapping to grid, wall ends and room corners, wall lengths and overall plan dimensions, 250/100 mm snap with alignment guides, wall thickness, measurement, undo/redo, named plan snapshots, levels, ghosting, clash outlines, elevations/sections/site plan and schedules in the drawing pack below, type-aware takeoff into the BOQ (drawn walls measured separately), exports, IFC4 export with wall and element solids, shaded 3D render with real sun and shadows.</li>
            <li><span className="font-semibold text-[var(--text)]">Proposed:</span> full CAD drafting (alignments, DWG import), BIM/IFC authoring beyond the current solid subset, and photoreal ray-traced rendering and walkthroughs — specialist engines, staged on the roadmap. The OBJ export below is the integration point for Blender Cycles.</li>
          </ul>
        </Panel>
      </div>

      <div className="hidden md:block"><InfoStrip tool={wallMode ? "Draw wall" : measureMode ? "Measure" : selected ? `Selected · ${selected.name}` : selectedWall ? `Selected · ${selectedWall.name}` : "Select"}>
        <InfoItem label="Level" value={linear ? `Level ${floor}` : `${floorName(floor)} floor`} />
        <InfoItem label="Snap" value={snapStep === 0 ? "Off" : `${snapStep * 1000} mm`} />
        <InfoItem label="Scale" value="1 square = 1 m" />
        <InfoItem label="Selection" value={selected ? `${selected.width} × ${selected.length} m · ${(selected.width * selected.length).toFixed(1)} m²`
          : selectedWall ? `${wallLength(selectedWall).toFixed(2)} m · ${selectedWall.thicknessMm} mm · ${selectedWall.role.replace(/_/g, " ")}`
          : `${floorRooms.length} ${unitWord} · ${floorWalls.length} walls on this level`} />
        {wallMode && <span className="text-xs text-[var(--dim)]">{wallStart ? "Tap the end point — ends snap to grid, wall ends and room corners." : "Tap the start point on the plan."}</span>}
        {measureMode && <span className="text-xs text-[var(--dim)]">Tap two points on the plan.</span>}
      </InfoStrip></div>
      <div className="hidden md:block"><PipelineStrip steps={[
        { label: "Model", state: rooms.length ? `${rooms.length} ${unitWord} · ${gfa.toFixed(0)} m²` : "Nothing modelled yet", onClick: () => jumpTo("studio-plan") },
        { label: "Saved view", state: savedView ? (viewModified ? "Modified — restore below" : "Saved on the project record") : deviceSavedView ? "On this device only — move it below" : "Not saved yet", onClick: () => jumpTo("studio-plan") },
        { label: "Sheet", state: rooms.length ? "Title block fed from the record" : "Needs a model first", onClick: () => jumpTo("studio-sheets") },
        { label: "Publish set", state: data.documents.length ? `${data.documents.length} controlled documents` : "Nothing issued yet", onClick: () => goTab("documents") },
      ]} /></div>

      {/* Phone: the model comes first — stats and strips return at md. */}
      <div className="hidden md:block"><Stats items={[
        ["Modelled area", gfa ? `${fmtArea(gfa)}` : `No ${unitWord} yet`, `${rooms.length} ${unitWord} modelled`],
        ["Footprint", footprint ? `${footprint.toFixed(0)} m²` : "—",
          metrics.plotArea && footprint ? `${((footprint / metrics.plotArea) * 100).toFixed(0)}% of plot` : undefined],
        ["Levels modelled", rooms.length ? String(Math.max(...rooms.map((r) => r.floor)) + 1) : "0", p.floors ? `${p.floors} planned` : undefined],
        ["Clashes", String(clashing.size ? coordinationFlags(data).filter((f) => f.key.startsWith("clash-")).length : 0),
          clashing.size ? "See Engineering" : "Plan is clean"],
      ]} /></div>

      <Panel id="studio-plan" title="Floor plan"
        sub={data.site?.plotWidth
          ? "Your place/corridor, constraints and spaces/components at true scale — one grid square is one metre. Drag to arrange; red outlines mean a clash or constraint breach."
          : "One grid square is one metre. Drag spaces/components to arrange the model. Record the place in Site and the real boundary/constraints will appear here."}>
        <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Floor">
          {Array.from({ length: floorCount + extraFloors }, (_, f) => (
            <button key={f} type="button" aria-pressed={floor === f} onClick={() => { setFloor(f); setSelectedId(null); }}
              className={`min-h-10 rounded-full px-4 text-sm font-semibold ${floor === f ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)]"}`}>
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
          <span className="text-xs font-semibold text-[var(--dim)]">Snap</span>
          {([[0.25, "250 mm"], [0.1, "100 mm"], [0, "Off"]] as [number, string][]).map(([step, label]) => (
            <button key={label} type="button" aria-pressed={snapStep === step} onClick={() => setSnapStep(step)}
              className={`min-h-10 rounded-full px-3 text-xs font-semibold ${snapStep === step ? "bg-[var(--surface-3)] text-[var(--accent-soft)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {label}
            </button>
          ))}
          <button type="button" aria-pressed={measureMode}
            onClick={() => { setMeasureMode((m) => !m); setMeasurePts([]); }}
            className={`min-h-10 rounded-full px-3.5 text-xs font-bold ${measureMode ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)]"}`}>
            {measureMode ? "Measuring — tap two points" : "Measure"}
          </button>
          <span className="text-xs font-semibold text-[var(--dim)]">Fit</span>
          {(["model", "plot"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={planFit === f} onClick={() => setPlanFit(f)}
              title={f === "model" ? "Zoom to the modelled building and its site elements, at a readable size" : "Show the whole plot"}
              className={`min-h-10 rounded-full px-3 text-xs font-semibold ${planFit === f ? "bg-[var(--surface-3)] text-[var(--accent-soft)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {f === "model" ? "Model" : "Whole plot"}
            </button>
          ))}
          <button type="button" aria-pressed={wallMode}
            onClick={() => { setWallMode((m) => !m); setWallStart(null); setWallPreview(null); setMeasureMode(false); setMeasurePts([]); }}
            className={`min-h-10 rounded-full px-3.5 text-xs font-bold ${wallMode ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)]"}`}>
            {wallMode ? "Drawing wall — tap the end point" : "Draw wall"}
          </button>
          {wallMode && wallStart && (
            <button type="button" onClick={() => { setWallStart(null); setWallPreview(null); }}
              className="min-h-10 rounded-full border border-[var(--border)] px-3 text-xs font-semibold">Cancel wall</button>
          )}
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
          <p className="mt-2 font-mono text-sm font-bold text-[var(--accent-soft)]" role="status">
            {measure.dist.toFixed(2)} m · Δx {Math.abs(measure.dx).toFixed(2)} m · Δy {Math.abs(measure.dy).toFixed(2)} m · {measure.angle}° from horizontal
          </p>
        )}
        {measureMode && !measure && (
          <p className="mt-2 text-xs text-[var(--dim)]">Tap the first point on the plan, then the second. Distances are true metres from the model grid.</p>
        )}
        {wallMode && (
          <p className="mt-2 text-xs text-[var(--dim)]">
            {wallStart ? "Start point set — tap the end point. Ends snap to the grid, wall ends and room corners." : "Tap the wall's start point on the plan. New walls start as 225 mm blockwork, 3.1 m high, load-bearing — change the role, thickness and material in the wall editor below."}
          </p>
        )}
        {wallError && <ErrorLine error={wallError} />}

        {/* Extra headroom above the plot so the dimension chain and its
            label are never clipped by the canvas edge. */}
        {planFit === "model" && (
          <p className="mt-2 text-xs text-[var(--dim)]">
            Showing the modelled building and its driveway at a readable size — tap “Whole plot” for the full {plotW} × {plotL} m site.
          </p>
        )}
        <svg ref={svgRef} viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
          onPointerDown={onPlanTap} onPointerMove={onPlanMove}
          className={`bg-drafting mx-auto mt-4 h-[52vh] w-full touch-none select-none rounded-xl sm:h-[68vh] ${wallMode ? "cursor-crosshair" : ""}`} role="img"
          aria-label={`Level ${floor} plan with ${floorRooms.length} spaces/components on a ${plotW} by ${plotL} metre place/corridor`}>
          {showGrid && gridLines}
          <rect x={0} y={0} width={plotW} height={plotL} fill="none" stroke="var(--accent)" strokeWidth={0.1} />
          {showEnvelope && metrics.envelope && (
            <rect x={metrics.envelope.x} y={metrics.envelope.y} width={metrics.envelope.width} height={metrics.envelope.length}
              fill="none" stroke="var(--amber)" strokeWidth={0.09} strokeDasharray="0.6 0.4" />
          )}
          {/* floor below, ghosted, so wet rooms and stairs can stack */}
          {showGhost && floor > 0 && rooms.filter((r) => r.floor === floor - 1).map((r) => (
            <rect key={`g${r.id}`} x={r.x} y={r.y} width={r.width} height={r.length}
              fill="none" stroke="color-mix(in srgb, var(--dim) 45%, transparent)" strokeWidth={0.05} strokeDasharray="0.3 0.3" />
          ))}
          {showRooms && floorRooms.map((r) => {
            const pos = posOf(r);
            const bad = clashing.has(r.id);
            const sel = selectedId === r.id;
            return (
              <g key={r.id}
                onPointerDown={(e) => onDown(e, r)} onPointerMove={(e) => onMove(e, r)}
                onPointerUp={() => onUp(r)} onPointerCancel={() => onUp(r)}
                className="cursor-move" role="button" aria-label={`${r.name}, ${r.width} by ${r.length} metres. Drag to move.`}>
                <rect x={pos.x} y={pos.y} width={r.width} height={r.length}
                  fill={displayStyle === "wireframe" ? "transparent" : `${roomColor(r.kind)}${displayStyle === "xray" ? "40" : sel ? "e6" : "b3"}`}
                  stroke={bad ? "var(--danger)" : sel ? "var(--text)" : "var(--ink)"}
                  strokeWidth={bad || sel ? 0.14 : 0.06} rx={0.08} />
              </g>
            );
          })}
          {/* wall thickness band inside each space */}
          {showRooms && floorRooms.map((r) => {
            const pos = posOf(r);
            const t = Math.min(r.wallThicknessMm / 1000, Math.min(r.width, r.length) / 3);
            return (
              <rect key={`w${r.id}`} x={pos.x + t / 2} y={pos.y + t / 2}
                width={Math.max(0.01, r.width - t)} height={Math.max(0.01, r.length - t)}
                fill="none" stroke="rgba(23,25,29,0.55)" strokeWidth={t} pointerEvents="none" />
            );
          })}
          {/* drawn walls: real elements with thickness, role and length */}
          {showWalls && floorWalls.map((w) => {
            const len = wallLength(w);
            const sel = selectedWallId === w.id;
            return (
              <g key={`wall${w.id}`}
                onPointerDown={(e) => { e.stopPropagation(); setSelectedWallId(w.id); setSelectedId(null); setSelectedElementId(null); }}
                className="cursor-pointer" role="button"
                aria-label={`${w.name}, ${len.toFixed(2)} metres, ${w.thicknessMm} mm thick, ${w.role.replace(/_/g, " ")}.`}>
                <line x1={w.x1M} y1={w.y1M} x2={w.x2M} y2={w.y2M} stroke="transparent" strokeWidth={0.5} />
                <line x1={w.x1M} y1={w.y1M} x2={w.x2M} y2={w.y2M}
                  stroke={sel ? "var(--accent)" : "color-mix(in srgb, var(--accent) 55%, var(--surface))"}
                  strokeWidth={Math.max(0.06, w.thicknessMm / 1000)} strokeLinecap="square" />
                <line x1={w.x1M} y1={w.y1M} x2={w.x2M} y2={w.y2M}
                  stroke="rgba(23,25,29,0.7)" strokeWidth={0.03} strokeDasharray="0.25 0.18" />
                <circle cx={w.x1M} cy={w.y1M} r={0.09} fill="var(--accent)" />
                <circle cx={w.x2M} cy={w.y2M} r={0.09} fill="var(--accent)" />
              </g>
            );
          })}
          {/* wall being drawn: live preview with its length */}
          {wallMode && wallStart && wallPreview && (
            <g pointerEvents="none">
              <line x1={wallStart.x} y1={wallStart.y} x2={wallPreview.x} y2={wallPreview.y}
                stroke="var(--accent)" strokeWidth={0.12} strokeDasharray="0.3 0.2" />
              <text x={(wallStart.x + wallPreview.x) / 2} y={(wallStart.y + wallPreview.y) / 2 - 0.22}
                textAnchor="middle" fill="var(--accent)" fontSize={labelSize * 0.9} fontFamily="monospace" fontWeight={700}>
                {Math.hypot(wallPreview.x - wallStart.x, wallPreview.y - wallStart.y).toFixed(2)} m
              </text>
            </g>
          )}
          {wallMode && wallStart && (
            <circle cx={wallStart.x} cy={wallStart.y} r={0.12} fill="var(--accent)" pointerEvents="none" />
          )}
          {/* alignment guides while dragging */}
          {guides.x != null && <line x1={guides.x} y1={-pad * 0.5} x2={guides.x} y2={plotL + pad * 0.5} stroke="var(--accent)" strokeWidth={0.045} strokeDasharray="0.35 0.25" pointerEvents="none" />}
          {guides.y != null && <line x1={-pad * 0.5} y1={guides.y} x2={plotW + pad * 0.5} y2={guides.y} stroke="var(--accent)" strokeWidth={0.045} strokeDasharray="0.35 0.25" pointerEvents="none" />}
          {/* placed elements: doors, windows, fixtures */}
          {showElements && floorElements.map((e) => {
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
                  stroke={sel ? "var(--text)" : "var(--ink)"} strokeWidth={sel ? 0.07 : 0.035} />
                {e.elementType === "Door" && (
                  <path d={`M ${pos.x} ${pos.y + d} A ${w} ${w} 0 0 1 ${pos.x + w} ${pos.y + d - w}`}
                    fill="none" stroke="rgba(23,25,29,0.6)" strokeWidth={0.03} pointerEvents="none" />
                )}
              </g>
            );
          })}
          {/* Wall lengths, element tags and notes, drawn with the room labels
              below so no placed element ever covers them: the length labels
              used to sit under furniture rects drawn after them. */}
          {showDims && showWalls && floorWalls.map((w) => {
            const len = wallLength(w);
            if (len < 0.6) return null;
            const midX = (w.x1M + w.x2M) / 2, midY = (w.y1M + w.y2M) / 2;
            /* A wall length is supplementary — it is not drawn when it would
               sit on a room name, an element tag or the frontage line. The
               length stays in the wall editor below. */
            const dimFont = Math.max(0.45, labelSize * 0.85);
            const dimText = `${len.toFixed(2)} m`;
            const dimBox = {
              x0: midX - textWidthM(dimText, dimFont) / 2,
              x1: midX + textWidthM(dimText, dimFont) / 2,
              y0: midY - 0.22 - dimFont * 0.8, y1: midY - 0.22 + dimFont * 0.3,
            };
            if (hitsAnyLabel(dimBox)) return null;
            return (
              <text key={`wd${w.id}`} x={midX} y={midY - 0.22} textAnchor="middle" fill="var(--accent)"
                fontSize={dimFont} fontFamily="monospace" fontWeight={700} pointerEvents="none">
                {dimText}
              </text>
            );
          })}
          {showElements && floorElements.map((e) => {
            const pos = elPosOf(e);
            const w = e.widthM ?? 0.6, d = e.depthM ?? 0.6;
            /* Element tag, fitted to the element — see planElementTag above.
               A tag that would land on a room name or size line is not
               drawn; the element keeps its name in the list below. */
            const tag = planElementTag(e, labelSize);
            if (e.elementType === "Note") {
              /* Note text is cut to the plan's right edge instead of running
                 off the canvas. */
              const noteText = e.spec || e.name;
              const noteFont = labelSize * 0.9;
              const noteMaxChars = Math.max(8, Math.floor((vb.x + vb.w - pos.x) / (noteFont * 0.62)));
              const noteShown = noteText.length > noteMaxChars
                ? `${noteText.slice(0, noteMaxChars - 1)}…` : noteText;
              return (
                <text key={`nt${e.id}`} x={pos.x} y={pos.y - labelSize * 0.25} fill="var(--accent)"
                  fontSize={noteFont} fontWeight={700} pointerEvents="none">
                  {noteShown}
                </text>
              );
            }
            if (!tag) return null;
            const tagW = Math.max(...tag.lines.map((l) => textWidthM(l, tag.font)));
            const tagBox = {
              x0: pos.x + w / 2 - tagW / 2, x1: pos.x + w / 2 + tagW / 2,
              y0: pos.y + d / 2 - tag.font * (tag.lines.length > 1 ? 1.0 : 0.8),
              y1: pos.y + d / 2 + tag.font * (tag.lines.length > 1 ? 1.1 : 0.5),
            };
            if (hitsRoomLabel(tagBox)) return null;
            return (
              <text key={`tg${e.id}`} x={pos.x + w / 2}
                y={pos.y + d / 2 + (tag.lines.length > 1 ? -tag.font * 0.1 : tag.font * 0.32)}
                textAnchor="middle"
                fill="var(--ink)" fontSize={tag.font} fontWeight={700} pointerEvents="none">
                {tag.lines.map((line, i) => (
                  <tspan key={i} x={pos.x + w / 2} dy={i === 0 ? "0" : tag.font * 1.05}>{line}</tspan>
                ))}
              </text>
            );
          })}
          {/* Room names and size lines, drawn last so placed furniture and
              drawn walls never cover them: a sofa or counter drawn over a
              room's centre used to hide the room's own name. This layer is
              pointer-transparent, so taps still reach the room or element
              underneath. */}
          {showRooms && floorRooms.map((r) => {
            const pos = posOf(r);
            const cx = pos.x + r.width / 2, cy = pos.y + r.length / 2;
            const rl = planRoomLabel(r.name, r.width, r.length, labelSize);
            const { lines: nameLines, font: nameFont, vertical } = rl;
            return (
              <g key={`lbl${r.id}`} pointerEvents="none" aria-hidden="true">
                {vertical ? (
                  <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
                    fill="var(--ink)" fontSize={nameFont} fontWeight={700}
                    transform={`rotate(-90 ${cx} ${cy})`}>
                    {nameLines[0]}
                  </text>
                ) : nameLines.length === 1 ? (
                  <text x={cx} y={cy + nameFont * 0.35} textAnchor="middle"
                    fill="var(--ink)" fontSize={nameFont} fontWeight={700}>
                    {nameLines[0]}
                  </text>
                ) : (
                  <text x={cx} y={cy - nameFont * 0.15} textAnchor="middle"
                    fill="var(--ink)" fontSize={nameFont} fontWeight={700}>
                    <tspan x={cx} dy="0">{nameLines[0]}</tspan>
                    <tspan x={cx} dy={nameFont * 1.05}>{nameLines[1]}</tspan>
                  </text>
                )}
                {/* Room size line: model fit only. At whole-plot fit on a
                    phone it shrinks to ~4 px — unreadable clutter that also
                    crowds the room names. The size stays in the room list
                    and inspector below. */}
                {rl.showDims && planFit === "model" && (
                  <text x={cx} y={cy + rl.dimsDy} textAnchor="middle"
                    fill="rgba(23,25,29,0.75)" fontSize={rl.dimsFont} fontFamily="monospace">
                    {rl.dimsText}
                  </text>
                )}
              </g>
            );
          })}
          {/* dimension lines for the selected space */}
          {showDims && selected && selected.floor === floor && (() => {
            const pos = posOf(selected);
            const dimY = pos.y - Math.max(0.45, pad * 0.32);
            const dimX = pos.x - Math.max(0.45, pad * 0.32);
            const tick = Math.max(0.14, pad * 0.1);
            return (
              <g stroke="var(--accent-soft)" strokeWidth={0.04} pointerEvents="none">
                <line x1={pos.x} y1={dimY} x2={pos.x + selected.width} y2={dimY} />
                <line x1={pos.x} y1={dimY - tick} x2={pos.x} y2={dimY + tick} />
                <line x1={pos.x + selected.width} y1={dimY - tick} x2={pos.x + selected.width} y2={dimY + tick} />
                <line x1={dimX} y1={pos.y} x2={dimX} y2={pos.y + selected.length} />
                <line x1={dimX - tick} y1={pos.y} x2={dimX + tick} y2={pos.y} />
                <line x1={dimX - tick} y1={pos.y + selected.length} x2={dimX + tick} y2={pos.y + selected.length} />
                <text x={pos.x + selected.width / 2} y={dimY - tick * 1.4} textAnchor="middle" fill="var(--accent-soft)" stroke="none"
                  fontSize={labelSize * 0.95} fontFamily="monospace" fontWeight={700}>{selected.width.toFixed(2)} m</text>
                <text x={dimX - tick * 1.4} y={pos.y + selected.length / 2} textAnchor="middle" fill="var(--accent-soft)" stroke="none"
                  fontSize={labelSize * 0.95} fontFamily="monospace" fontWeight={700}
                  transform={`rotate(-90 ${dimX - tick * 1.4} ${pos.y + selected.length / 2})`}>{selected.length.toFixed(2)} m</text>
              </g>
            );
          })()}
          {/* measurement overlay */}
          {measurePts.map((pt, i) => (
            <circle key={`m${i}`} cx={pt.x} cy={pt.y} r={Math.max(0.14, pad * 0.09)} fill="var(--accent)" stroke="var(--ink)" strokeWidth={0.04} pointerEvents="none" />
          ))}
          {measure && (
            <g pointerEvents="none">
              <line x1={measure.a.x} y1={measure.a.y} x2={measure.b.x} y2={measure.b.y} stroke="var(--accent)" strokeWidth={0.06} strokeDasharray="0.3 0.18" />
              <text x={(measure.a.x + measure.b.x) / 2} y={(measure.a.y + measure.b.y) / 2 - labelSize * 0.5} textAnchor="middle"
                fill="var(--accent)" fontSize={labelSize} fontFamily="monospace" fontWeight={700}>
                {measure.dist.toFixed(2)} m
              </text>
            </g>
          )}
          {/* Frontage and the overall plot dimensions only describe the whole
              plot, so they are drawn in whole-plot fit, never over the
              zoomed-to-model plan. The frontage line sits below the plot,
              where nothing else is drawn — at the top it collided with the
              dimension chain's own label. */}
          {planFit === "plot" && (
            <text x={plotW / 2} y={plotL + pad * 0.5} textAnchor="middle" fill="var(--accent-soft)" fontSize={labelSize} fontFamily="monospace">
              {frontageLabel}
            </text>
          )}
          {/* overall plan dimension chain */}
          {showDims && planFit === "plot" && (
            <g stroke="var(--accent-soft)" strokeWidth={0.04} pointerEvents="none">
              <line x1={0} y1={-pad * 0.62} x2={plotW} y2={-pad * 0.62} />
              <line x1={0} y1={-pad * 0.62 - 0.14} x2={0} y2={-pad * 0.62 + 0.14} />
              <line x1={plotW} y1={-pad * 0.62 - 0.14} x2={plotW} y2={-pad * 0.62 + 0.14} />
              <text x={plotW / 2} y={-pad * 0.62 - 0.2} textAnchor="middle" fill="var(--accent-soft)" stroke="none"
                fontSize={labelSize * 0.95} fontFamily="monospace" fontWeight={700}>{plotW.toFixed(2)} m</text>
              <line x1={-pad * 0.62} y1={0} x2={-pad * 0.62} y2={plotL} />
              <line x1={-pad * 0.62 - 0.14} y1={0} x2={-pad * 0.62 + 0.14} y2={0} />
              <line x1={-pad * 0.62 - 0.14} y1={plotL} x2={-pad * 0.62 + 0.14} y2={plotL} />
              <text x={-pad * 0.62 - 0.2} y={plotL / 2} textAnchor="middle" fill="var(--accent-soft)" stroke="none"
                fontSize={labelSize * 0.95} fontFamily="monospace" fontWeight={700}
                transform={`rotate(-90 ${-pad * 0.62 - 0.2} ${plotL / 2})`}>{plotL.toFixed(2)} m</text>
            </g>
          )}
        </svg>

        <AddRoom floor={floor} kinds={kinds} linear={linear} pending={add.isPending}
          onAdd={(kind, name, w, l, finish) => {
            const spot = findSpot(w, l);
            add.mutate({ projectId: p.id, floor, name, kind, width: w, length: l, x: spot.x, y: spot.y, finish });
          }} />

        {selected && selected.floor === floor && (
          <div className="mt-5 rounded-xl bg-[var(--surface-3)] px-5 py-4 text-[var(--text)]">
            <p className="text-xs font-semibold text-[var(--accent-soft)]">PROPERTIES INSPECTOR · {selected.name.toUpperCase()}</p>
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
                <div key={k} className="flex justify-between gap-3 border-b border-[var(--border)] py-2 text-sm">
                  <dt className="text-[var(--dim)]">{k}</dt><dd className="font-mono text-[13px] text-[var(--accent-soft)]">{v}</dd>
                </div>
              ))}
            </dl>
            {coordinationFlags(data).filter((f) => f.roomIds?.includes(selected.id)).map((f) => (
              <p key={f.key} className={`mt-2.5 text-sm leading-relaxed ${f.severity === "high" ? "text-[var(--danger-soft)]" : "text-[var(--dim)]"}`}>
                <span className="font-bold">{f.title}.</span> {f.detail}
              </p>
            ))}
            {coordinationFlags(data).every((f) => !f.roomIds?.includes(selected.id)) && (
              <p className="mt-2.5 text-sm text-[var(--dim)]">No coordination finding against this space/component. The top-bar inspector shows its sources and what a change here would touch.</p>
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
        {selectedWall && selectedWall.level === floor && (
          <WallEditor key={selectedWall.id} wall={selectedWall}
            onSave={(w) => saveWall(w, `Edit ${selectedWall.name}`, selectedWall)}
            onDelete={() => deleteWall(selectedWall)}
            saving={saveWallMut.isPending} deleting={deleteWallMut.isPending} />
        )}
        {floorRooms.length === 0 && (
          <p className="mt-4 text-sm text-[var(--dim)]">
            Nothing on the {floorName(floor).toLowerCase()} floor yet. Add the rooms you need — ARCHSPHERE
            places each one in free space inside the setbacks, then you drag the plan into shape.
          </p>
        )}
        <div className="mt-4">
          <ViewStrip modified={viewModified} onRestore={restoreSavedView}>
            <InfoItem label="Scale" value="1:100 @ A3 · 1 square = 1 m" />
            <span className="inline-flex flex-wrap items-center gap-1" role="group" aria-label="Visibility set">
              <ViewToggle label="Rooms" on={showRooms} onClick={() => setShowRooms((v) => !v)} />
              <ViewToggle label="Walls" on={showWalls} onClick={() => setShowWalls((v) => !v)} />
              <ViewToggle label="Elements" on={showElements} onClick={() => setShowElements((v) => !v)} />
              <ViewToggle label="Dimensions" on={showDims} onClick={() => setShowDims((v) => !v)} />
              <ViewToggle label="Grid" on={showGrid} onClick={() => setShowGrid((v) => !v)} />
            </span>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--dim)]">
              Display
              <select aria-label="Display style" value={displayStyle}
                onChange={(e) => setDisplayStyle(e.target.value as typeof displayStyle)}
                className="min-h-9 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-xs font-bold text-[var(--text)]">
                <option value="shaded">Shaded</option>
                <option value="wireframe">Wireframe</option>
                <option value="xray">X-ray</option>
              </select>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--dim)]">
              Revisions
              <select aria-label="Revision filter" value={revisionFilter}
                onChange={(e) => setRevisionFilter(e.target.value as typeof revisionFilter)}
                className="min-h-9 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-xs font-bold text-[var(--text)]">
                <option value="all">All revisions</option>
                <option value="current">Current only</option>
                <option value="superseded">Superseded only</option>
              </select>
            </label>
            <button type="button" onClick={saveCurrentView} disabled={saveViewMut.isPending}
              className="min-h-9 rounded-md border border-[var(--border-strong)] px-2.5 text-xs font-bold hover:border-[var(--accent)] disabled:opacity-50">
              {saveViewMut.isPending ? "Saving…" : savedView ? "Save as saved view" : "Save this view"}
            </button>
            <span className="text-xs text-[var(--dim)]">
              {savedView
                ? "Saved on the project record — follows your account to any device"
                : "Saves to the project record — follows your account to any device"}
            </span>
            {!savedView && deviceSavedView && (
              <button type="button" disabled={saveViewMut.isPending}
                onClick={() => saveViewMut.mutate(deviceSavedView)}
                className="min-h-9 rounded-md border border-[var(--border-strong)] px-2.5 text-xs font-bold hover:border-[var(--accent)] disabled:opacity-50">
                Move my device view to the project record
              </button>
            )}
            {viewSaveError && <span role="alert" className="text-xs font-semibold text-[var(--danger-soft)]">{viewSaveError}</span>}
          </ViewStrip>
        </div>
      </Panel>

      <div id="studio-elements" className="scroll-mt-3">
      <PlanElementsPanel data={data} floor={floor} elements={elements}
        selectedId={selectedElementId} onSelect={setSelectedElementId}
        invalidate={invalidate} recordHistory={recordHistory} />
      </div>
      <PlanSnapshotsPanel data={data} invalidate={invalidate} />
      <ReferenceBoard projectId={p.id} projectName={p.name} />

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
                            <span className="min-w-0 grow basis-full break-words font-medium sm:basis-0">{r.name}</span>
                            <span className="hidden text-xs text-[var(--dim)] sm:block">{r.finish}</span>
                            <span className="font-mono text-xs text-[var(--dim)]">{r.width}×{r.length}</span>
                            <span className="min-w-16 shrink-0 whitespace-nowrap text-right font-mono text-[13px]">{(r.width * r.length).toFixed(1)} m²</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              <div className="flex justify-between border-t-2 border-[var(--ink)] pt-3 font-bold">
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
      <div id="studio-revisions" className="scroll-mt-3"><RevisionsPanel data={data} invalidate={invalidate} division="studio" title="Revision control — drawings & model" /></div>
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
    wallThicknessMm: String(room.wallThicknessMm), heightM: String(room.heightM ?? "") });
  const [error, setError] = useState("");
  return (
    <form className="mt-5 rounded-xl bg-[var(--bg)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!f.name.trim() || !(Number(f.width) > 0) || !(Number(f.length) > 0)) {
        setError("The space/component needs a name and real dimensions."); return;
      }
      setError("");
      onSave({ ...room, name: f.name.trim(), kind: f.kind, width: Number(f.width), length: Number(f.length), finish: f.finish, floor: f.floor,
        heightM: f.heightM.trim() === "" ? null : Math.min(30, Math.max(1, Number(f.heightM) || 3.1)),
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
        <Field label="Ceiling height m"><input inputMode="decimal" step="any" value={f.heightM} onChange={(e) => setF({ ...f, heightM: e.target.value })} placeholder="3.1" className={inputCls} /></Field>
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
        <button type="button" onClick={onDelete} className="min-h-11 rounded-lg border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] px-4 text-sm font-semibold text-[var(--danger)]">Delete {linear ? "component" : "space"}</button>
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
            <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">{line.section} · {line.basis}</p>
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

function WallEditor({ wall, onSave, onDelete, saving, deleting }: {
  wall: Wall; onSave: (w: WallInput) => void; onDelete: () => void; saving: boolean; deleting: boolean;
}) {
  const [f, setF] = useState({
    name: wall.name, thicknessMm: String(wall.thicknessMm), heightM: String(wall.heightM),
    material: wall.material, role: wall.role, layer: wall.layer, status: wall.status, notes: wall.notes,
  });
  const [error, setError] = useState("");
  const len = wallLength(wall);
  return (
    <form className="mt-5 rounded-xl bg-[var(--bg)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!f.name.trim() || !(Number(f.thicknessMm) > 0) || !(Number(f.heightM) > 0)) {
        setError("The wall needs a name, a thickness and a height."); return;
      }
      setError("");
      onSave({
        ...wallInputOf(wall), name: f.name.trim(),
        thicknessMm: Math.min(1000, Math.max(50, Number(f.thicknessMm) || 225)),
        heightM: Math.min(30, Math.max(0.3, Number(f.heightM) || 3.1)),
        material: f.material.trim() || "Blockwork", role: f.role, layer: f.layer.trim() || "walls",
        status: f.status, notes: f.notes,
      });
    }}>
      <p className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">
        SELECTED WALL · {wall.name.toUpperCase()} · {len.toFixed(2)} m LONG · FROM ({wall.x1M}, {wall.y1M}) TO ({wall.x2M}, {wall.y2M}) m
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
        A drawn wall is a real model element: it appears in the 3D model and shaded render, in IFC
        export as a wall solid, in solid clash checks, and in the takeoff as measured wall length
        and block volume. Confirm the role — load-bearing walls are checked as structure.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} {...FIELDS.saveWall.name} /></Field>
        <Field label="Thickness mm">
          <input inputMode="numeric" value={f.thicknessMm} list="wall-thicknesses-2"
            onChange={(e) => setF({ ...f, thicknessMm: e.target.value })} className={inputCls} />
          <datalist id="wall-thicknesses-2">
            <option value="100" /><option value="150" /><option value="225" /><option value="300" />
          </datalist>
        </Field>
        <Field label="Height m"><input inputMode="decimal" step="any" value={f.heightM} onChange={(e) => setF({ ...f, heightM: e.target.value })} className={inputCls} /></Field>
        <Field label="Material"><input value={f.material} onChange={(e) => setF({ ...f, material: e.target.value })} placeholder="Blockwork" className={inputCls} {...FIELDS.saveWall.material} /></Field>
        <Field label="Role">
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as WallInput["role"] })} className={inputCls}>
            <option value="load_bearing">Load-bearing</option>
            <option value="non_load_bearing">Non-load-bearing</option>
            <option value="partition">Partition</option>
            <option value="retaining">Retaining</option>
          </select>
        </Field>
        <Field label="Status">
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as WallInput["status"] })} className={inputCls}>
            <option value="modelled">Modelled</option>
            <option value="coordinated">Coordinated</option>
            <option value="issued">Issued</option>
            <option value="built">Built</option>
          </select>
        </Field>
        <Field label="Layer"><input value={f.layer} onChange={(e) => setF({ ...f, layer: e.target.value })} className={inputCls} {...FIELDS.saveWall.layer} /></Field>
        <Field label="Notes"><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="e.g. external wall, 9-inch block" className={inputCls} {...FIELDS.saveWall.notes} /></Field>
      </div>
      <ErrorLine error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className={primaryBtn}>Save wall</button>
        <button type="button" onClick={onDelete} disabled={deleting}
          className="min-h-11 rounded-lg border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] px-4 text-sm font-semibold text-[var(--danger)] disabled:opacity-50">
          Delete wall
        </button>
      </div>
    </form>
  );
}
