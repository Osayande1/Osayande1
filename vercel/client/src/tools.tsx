import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { floorName, fmtArea, fmtLength, roomColor } from "./data";
import type { Room } from "./analysis";

/**
 * Shared machinery for the competitor-research tools: the tool records
 * query, the solid interactive 3D model every panel points at, charts drawn
 * from the same numbers the tables show, and spreadsheet round-tripping.
 */

export type Tools = ApiResponse<typeof api, "getProjectTools">;
export type Element = Tools["elements"][number];
export type Parcel = Tools["parcels"][number];
export type Rfi = Tools["rfis"][number];
export type ChangeEvent = Tools["changeEvents"][number];
export type FieldRecord = Tools["fieldRecords"][number];

export function useTools(projectId: number) {
  return useQuery({
    queryKey: ["tools", projectId],
    queryFn: () => api.getProjectTools({ projectId }),
  });
}
export function useToolsInvalidate(projectId: number, invalidate: () => void) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["tools", projectId] });
    qc.invalidateQueries({ queryKey: ["record", projectId] });
    qc.invalidateQueries({ queryKey: ["admin"] });
    invalidate();
  };
}

export const parseIds = (json: string): number[] => {
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : [];
  } catch { return []; }
};

export function downloadFile(filename: string, content: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
export const slugName = (s: string) => s.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "project";
export const toCsv = (rows: (string | number)[][]) =>
  rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");

/** Small, honest CSV reader: quoted fields, embedded commas, CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const push = () => { row.push(cell); cell = ""; };
  const endRow = () => { push(); if (row.some((c) => c.trim() !== "")) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") push();
    else if (ch === "\n") endRow();
    else if (ch !== "\r") cell += ch;
  }
  if (cell !== "" || row.length) endRow();
  return rows;
}

/* ---------------- Shared tool panels (one component language) ---------------- */

export const darkInput =
  "w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)] outline-none transition-colors placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_14%,transparent)] sm:text-sm";
export const darkBtn =
  "min-h-11 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-4 text-sm font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent)] hover:bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] disabled:opacity-50";
export const toolPrimaryBtn =
  "min-h-11 rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-strong)] disabled:opacity-50";
export const darkLabel = "block text-[13px] font-semibold text-[var(--dim)]";

export function DarkPanel({ id, kicker, title, sub, action, children }: {
  id?: string; kicker: string; title: string; sub?: string; action?: ReactNode; children: ReactNode;
}) {
  return (
    <section id={id} data-panel className="app-panel scroll-mt-3 text-[var(--text)]">
      <div className="app-panel-head flex flex-wrap items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">{kicker}</p>
          <h3 className="mt-0.5 text-[16px] font-bold leading-tight tracking-tight">{title}</h3>
          {sub && <p className="mt-0.5 max-w-3xl text-[12.5px] leading-relaxed text-[var(--dim)]">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="px-4 py-4">{children}</div>
    </section>
  );
}

export function DarkField({ label, children, className = "" }: {
  label: string; children: ReactNode; className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className={darkLabel}>{label}</span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

export function DarkEmpty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--surface-3)] px-4 py-5">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{children}</div>}
    </div>
  );
}

/* ---------------- The interactive 3D model ---------------- */

/** The geometry the 3D model needs — a full Room satisfies this, and
 * so does the lightweight modelRooms preview in the project browser. */
export type ModelRoom = Pick<Room, "id" | "name" | "kind" | "x" | "y" | "width" | "length" | "floor" | "finish">;

type ModelTag = {
  id?: string; key?: string; label: string; detail?: string;
  roomIds?: number[]; roomId?: number; color?: string; active?: boolean;
  onClick?: () => void;
};

function hexShade(hex: string, factor: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor)));
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `rgb(${r},${g},${b})`;
}

/** Real finish words drive real facade colours; kind colour is the fallback. */
function finishColor(finish: string, kind: string): string {
  const f = finish.toLowerCase();
  if (/glass|glaz|curtain/.test(f)) return "#60A5FA";
  if (/timber|wood|oak|walnut|teak/.test(f)) return "#a9743f";
  if (/brick/.test(f)) return "#a85b43";
  if (/stone|granite|marble/.test(f)) return "#b7ab98";
  if (/tile|ceramic|porcelain/.test(f)) return "#7d9aa8";
  if (/metal|steel|aluminium|aluminum|zinc/.test(f)) return "#8fa3b5";
  if (/concrete|cement|render|plaster/.test(f)) return "#b9b4a8";
  if (/paint|white|cream|emulsion/.test(f)) return "#ddd3bd";
  if (/terrazzo|vinyl|laminate|carpet/.test(f)) return "#9a8d76";
  return roomColor(kind);
}

/**
 * The Live Project Model: a solid, shaded, orbitable 3D representation built
 * from the project's real rooms — floors, walls, windows, roof, materials.
 * Drag to orbit (yaw + pitch), scroll/pinch/buttons to zoom, layer toggles,
 * realistic / materials / x-ray modes and material tags that highlight the
 * rooms they belong to. An empty model stays honestly empty.
 */
export type ModelElement = {
  id: number; name: string; elementType: string; discipline: string; level: number;
  xM: number | null; yM: number | null; widthM: number | null; depthM: number | null;
  heightM: number | null; material: string; rotationDeg: number;
};

export function Model3D({
  rooms, floorHeight = 3.1, className, height = "h-80", interactive = true, label, status,
  highlight, tags, onSelect, emptyAction, elements, onSelectElement, selectedElementId,
  minimal = false,
}: {
  rooms: ModelRoom[];
  floorHeight?: number;
  className?: string;
  height?: string;
  interactive?: boolean;
  label?: string;
  status?: string;
  highlight?: number[] | Set<number> | null;
  tags?: ModelTag[];
  onSelect?: (room: ModelRoom) => void;
  emptyAction?: { label: string; onClick: () => void };
  /** Placed doors, windows, columns and fixtures from the real model. */
  elements?: ModelElement[];
  onSelectElement?: (element: ModelElement) => void;
  selectedElementId?: number | null;
  /** Browser-card preview: the solid model only, no viewport chrome. */
  minimal?: boolean;
}) {
  const frameClass = className ?? height;
  const highlightIds = highlight ? [...highlight] : undefined;
  const [yaw, setYaw] = useState(-32);
  const [pitch, setPitch] = useState(38);
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState<"realistic" | "materials" | "xray">("realistic");
  const [layers, setLayers] = useState({ envelope: true, interiors: true, roof: true, structure: false, labels: true });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);
  const [floorSel, setFloorSel] = useState<number | null>(null);
  const [showDims, setShowDims] = useState(false);
  const [exploded, setExploded] = useState(false);
  const [explodeT, setExplodeT] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const reducedMotion = typeof window !== "undefined"
    && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      || document.documentElement.dataset.motion === "reduced");
  /* Smooth motion: auto-orbit and the exploded-floors separation run on
     requestAnimationFrame with real elapsed time, zoom eases toward its
     target, and a flicked orbit keeps a decaying inertia — the model
     glides instead of stepping. Reduced-motion users get none of the
     inertia and an instant explode. */
  const zoomTarget = useRef(1);
  const yawVelocity = useRef(0);
  const zoomRef = useRef(1);
  const explodeRef = useRef(0);
  const [animWake, setAnimWake] = useState(0);
  useEffect(() => {
    if (!interactive) return;
    let raf = 0; let last = performance.now(); let stopped = false;
    const tick = (now: number) => {
      if (stopped) return;
      const dt = Math.min(64, now - last); last = now;
      // Performance: the loop runs only while something is actually
      // moving — auto-orbit, flick inertia, zoom easing or floors
      // separating — and pauses entirely while the tab is hidden.
      // A still model costs no rendering at all.
      const explodeTarget = exploded ? 1 : 0;
      const moving = autoRotate
        || (!reducedMotion && Math.abs(yawVelocity.current) > 0.002 && !drag.current)
        || Math.abs(zoomTarget.current - zoomRef.current) >= 0.001
        || Math.abs(explodeTarget - explodeRef.current) >= 0.001;
      if (!moving) return;
      if (typeof document !== "undefined" && document.hidden) {
        raf = requestAnimationFrame(tick);
        return;
      }
      if (autoRotate && !reducedMotion) setYaw((y) => y + dt * 0.014);
      else if (!reducedMotion && Math.abs(yawVelocity.current) > 0.002 && !drag.current) {
        setYaw((y) => y + yawVelocity.current * dt);
        yawVelocity.current *= Math.pow(0.92, dt / 16.7);
      }
      const nextZoom = reducedMotion
        ? zoomTarget.current
        : zoomRef.current + (zoomTarget.current - zoomRef.current) * Math.min(1, dt / 90);
      zoomRef.current = Math.abs(zoomTarget.current - nextZoom) < 0.001
        ? zoomTarget.current : nextZoom;
      setZoom(zoomRef.current);
      explodeRef.current = reducedMotion
        ? explodeTarget
        : explodeRef.current
          + Math.sign(explodeTarget - explodeRef.current)
            * Math.min(Math.abs(explodeTarget - explodeRef.current), dt / 650);
      setExplodeT(explodeRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { stopped = true; cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRotate, exploded, interactive, reducedMotion, animWake]);
  const easeZoom = (next: number) => {
    zoomTarget.current = Math.max(0.55, Math.min(2.6, next));
    if (reducedMotion) { zoomRef.current = zoomTarget.current; setZoom(zoomTarget.current); }
    else setAnimWake((w) => w + 1);
  };
  const [tagHighlight, setTagHighlight] = useState<number[] | null>(null);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number; pan?: boolean; lastX?: number; lastT?: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchDist = useRef<number | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameAspect, setFrameAspect] = useState(800 / 560);
  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setFrameAspect(r.width / r.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const effectiveHighlight = tagHighlight ?? highlightIds;

  const autoTags: ModelTag[] = (() => {
    if (tags?.length) return tags;
    const groups = new Map<string, ModelRoom[]>();
    for (const r of rooms) {
      const key = r.finish.trim() ? r.finish.trim() : r.kind;
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return [...groups.entries()].slice(0, 6).map(([key, list]) => ({
      id: `auto-${key}`,
      label: key,
      detail: `${list.length} space${list.length === 1 ? "" : "s"} · ${list.reduce((s, r) => s + r.width * r.length, 0).toFixed(0)} m²`,
      roomIds: list.map((r) => r.id),
    }));
  })();

  if (!rooms.length) {
    return (
      <div className={`model-viewport flex ${frameClass} flex-col items-center justify-center px-6 text-center`}>
        <svg viewBox="0 0 120 90" className="h-24 w-32 opacity-80" aria-hidden>
          <polygon points="60,12 104,34 60,56 16,34" fill="none" stroke="var(--accent)" strokeWidth="1.4" />
          <polygon points="16,34 60,56 60,80 16,58" fill="color-mix(in srgb, var(--accent) 8%, transparent)" stroke="var(--accent)" strokeWidth="1.2" />
          <polygon points="104,34 60,56 60,80 104,58" fill="color-mix(in srgb, var(--accent) 10%, transparent)" stroke="var(--accent)" strokeWidth="1.2" />
        </svg>
        <p className="mt-3 max-w-sm text-sm font-bold text-[var(--text)]">No modelled spaces yet</p>
        <p className="mt-1 max-w-md text-[13px] leading-relaxed text-[var(--dim)]">
          Add rooms, floors, walls and finishes in Studio and this becomes the project's large
          interactive 3D model — orbitable, zoomable, layered and material-tagged. ARCHSPHERE
          never invents a building to fill the viewport.
        </p>
        {emptyAction && (
          <button type="button" onClick={emptyAction.onClick}
            className="mt-4 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
            {emptyAction.label}
          </button>
        )}
      </div>
    );
  }

  const maxX = Math.max(...rooms.map((r) => r.x + r.width), 1);
  const maxY = Math.max(...rooms.map((r) => r.y + r.length), 1);
  const maxFloor = Math.max(...rooms.map((r) => r.floor), 0);
  const cx = maxX / 2, cy = maxY / 2;
  const yr = (yaw * Math.PI) / 180, pr = (pitch * Math.PI) / 180;
  const cosY = Math.cos(yr), sinY = Math.sin(yr), sinP = Math.sin(pr), cosP = Math.cos(pr);
  type Pt = [number, number, number];
  const project = ([x, y, z]: Pt): [number, number] => {
    const dx = x - cx, dy = y - cy;
    const rx = dx * cosY - dy * sinY;
    const ry = dx * sinY + dy * cosY;
    return [rx, ry * sinP - z * cosP];
  };
  const depthOf = ([x, y]: Pt) => (x - cx) * sinY + (y - cy) * cosY;

  const hasAbove = (r: ModelRoom) => rooms.some((o) =>
    o.floor === r.floor + 1 && o.x < r.x + r.width - 0.05 && o.x + o.width > r.x + 0.05 &&
    o.y < r.y + r.length - 0.05 && o.y + o.length > r.y + 0.05);

  type Face = {
    key: string; pts: Pt[]; fill: string; stroke: string; opacity: number;
    room?: ModelRoom; element?: ModelElement;
    kind: "side" | "top" | "slab" | "roof" | "ground" | "glass" | "shadow";
    depth: number; zAvg: number;
  };
  const faces: Face[] = [];
  const addFace = (key: string, pts: Pt[], fill: string, opts: Partial<Face> = {}) => {
    faces.push({
      key, pts, fill,
      stroke: opts.stroke ?? "rgba(23,25,29,0.55)",
      opacity: opts.opacity ?? 1,
      room: opts.room, element: opts.element, kind: opts.kind ?? "side",
      depth: pts.reduce((s, p) => s + depthOf(p), 0) / pts.length,
      zAvg: pts.reduce((s, p) => s + p[2], 0) / pts.length,
    });
  };

  // Ground plate, forecourt and soft shadow — context, not invented building.
  const pad = Math.max(maxX, maxY) * 0.16 + 1.2;
  addFace("shadow", [
    [-pad * 0.4 + 1.2, -pad * 0.4 + 1.6, 0.01], [maxX + pad * 0.4 + 1.2, -pad * 0.4 + 1.6, 0.01],
    [maxX + pad * 0.4 + 1.2, maxY + pad * 0.4 + 1.6, 0.01], [-pad * 0.4 + 1.2, maxY + pad * 0.4 + 1.6, 0.01],
  ], "rgba(0,0,0,0.35)", { kind: "shadow", stroke: "none" });
  addFace("ground", [
    [-pad, -pad, 0], [maxX + pad, -pad, 0], [maxX + pad, maxY + pad, 0], [-pad, maxY + pad, 0],
  ], mode === "xray" ? "color-mix(in srgb, var(--accent) 5%, transparent)" : "var(--surface-3)", { kind: "ground", stroke: "color-mix(in srgb, var(--accent-soft) 25%, transparent)" });

  const dimmed = (r: ModelRoom) => effectiveHighlight?.length && !effectiveHighlight.includes(r.id);
  const visibleRooms = floorSel == null ? rooms : rooms.filter((r) => r.floor === floorSel);
  const placedElements = (elements ?? []).filter(
    (e) => e.xM != null && e.yM != null && (floorSel == null || e.level === floorSel));

  const explodeGap = floorHeight * 0.85 * explodeT;
  const floorZ = (floor: number) => floor * (floorHeight + explodeGap);
  for (const r of visibleRooms) {
    const z0 = floorZ(r.floor), z1 = z0 + floorHeight;
    const x0 = r.x, x1 = r.x + r.width, y0 = r.y, y1 = r.y + r.length;
    const base = finishColor(r.finish, r.kind);
    const ghost = dimmed(r);
    const wallOpacity = mode === "xray" ? 0.16 : ghost ? 0.28 : 0.97;
    // Floor plate (interiors layer / slab edge)
    if (layers.interiors || !layers.envelope) {
      addFace(`floor-${r.id}`, [[x0, y0, z0 + 0.02], [x1, y0, z0 + 0.02], [x1, y1, z0 + 0.02], [x0, y1, z0 + 0.02]],
        mode === "xray" ? "color-mix(in srgb, var(--accent) 10%, transparent)" : hexShade(roomColor(r.kind), ghost ? 0.5 : 0.85),
        { room: r, kind: "top", opacity: ghost ? 0.35 : 0.95 });
    }
    if (layers.envelope) {
      const sides: { name: string; pts: Pt[]; shade: number; len: number }[] = [
        { name: "front", pts: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], shade: 1.0, len: r.width },
        { name: "back", pts: [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], shade: 0.62, len: r.width },
        { name: "left", pts: [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], shade: 0.78, len: r.length },
        { name: "right", pts: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], shade: 0.88, len: r.length },
      ];
      for (const side of sides) {
        addFace(`${r.id}-${side.name}`, side.pts,
          mode === "xray" ? "color-mix(in srgb, var(--accent) 16%, transparent)" : hexShade(base, side.shade * (ghost ? 0.55 : 1)),
          { room: r, opacity: wallOpacity, stroke: mode === "xray" ? "color-mix(in srgb, var(--accent-soft) 80%, transparent)" : "rgba(23,25,29,0.5)" });
      }
    }
    // Facade glazing: a window band on the two visible faces, sized
    // from the room's real width/length. Placed Window elements (below)
    // still draw at their recorded position on top of this.
    if (layers.envelope && mode !== "xray" && !ghost) {
      const band = (a: Pt, b: Pt, len: number, key: string) => {
        const cols = Math.max(1, Math.min(8, Math.floor(len / 1.4)));
        for (let c = 0; c < cols; c++) {
          const u0 = (c + 0.2) / cols, u1 = (c + 0.8) / cols;
          const at = (u: number, v: number): Pt => [
            a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, z0 + floorHeight * v,
          ];
          addFace(`${r.id}-win-${key}-${c}`,
            [at(u0, 0.34), at(u1, 0.34), at(u1, 0.8), at(u0, 0.8)],
            mode === "materials" ? "#60A5FA" : "url(#archsphere-glass)",
            { room: r, kind: "glass", opacity: 0.96, stroke: "rgba(18,42,52,0.65)" });
          // Diagonal sheen + transom line: glazing reads as glass with a
          // frame, not a flat blue band, at every zoom.
          addFace(`${r.id}-win-sheen-${key}-${c}`,
            [at(u0 + (u1 - u0) * 0.12, 0.8), at(u0 + (u1 - u0) * 0.42, 0.8),
             at(u0 + (u1 - u0) * 0.2, 0.34), at(u0 + (u1 - u0) * 0.02, 0.34)],
            "rgba(255,255,255,0.34)", { room: r, kind: "glass", opacity: 0.5, stroke: "none" });
          addFace(`${r.id}-win-transom-${key}-${c}`,
            [at(u0, 0.555), at(u1, 0.555), at(u1, 0.575), at(u0, 0.575)],
            "rgba(18,42,52,0.55)", { room: r, kind: "glass", opacity: 0.8, stroke: "none" });
        }
      };
      band([x0, y0 - 0.012, z0], [x1, y0 - 0.012, z0], r.width, "front");
      band([x1 + 0.012, y0, z0], [x1 + 0.012, y1, z0], r.length, "right");
      band([x1, y1 + 0.012, z0], [x0, y1 + 0.012, z0], r.width, "back");
      band([x0 - 0.012, y1, z0], [x0 - 0.012, y0, z0], r.length, "left");
    }
    // Slab edge at each floor line
    addFace(`slab-${r.id}`, [[x0 - 0.06, y0 - 0.06, z1], [x1 + 0.06, y0 - 0.06, z1], [x1 + 0.06, y1 + 0.06, z1], [x0 - 0.06, y1 + 0.06, z1]],
      mode === "xray" ? "color-mix(in srgb, var(--accent) 12%, transparent)" : hexShade("#d8d2c4", ghost ? 0.5 : 0.95),
      { room: r, kind: "slab", opacity: ghost ? 0.4 : 0.98 });
    // Roof on topmost rooms
    if (layers.roof && !hasAbove(r)) {
      const rz = z1 + 0.28;
      addFace(`roof-${r.id}`, [[x0 - 0.18, y0 - 0.18, rz], [x1 + 0.18, y0 - 0.18, rz], [x1 + 0.18, y1 + 0.18, rz], [x0 - 0.18, y1 + 0.18, rz]],
        mode === "xray" ? "color-mix(in srgb, var(--accent) 18%, transparent)" : hexShade("#5b4a38", ghost ? 0.6 : 1),
        { room: r, kind: "roof", opacity: ghost ? 0.45 : 1, stroke: "color-mix(in srgb, var(--accent) 50%, transparent)" });
      addFace(`roof-edge-${r.id}`, [[x0 - 0.18, y0 - 0.18, z1], [x1 + 0.18, y0 - 0.18, z1], [x1 + 0.18, y0 - 0.18, rz], [x0 - 0.18, y0 - 0.18, rz]],
        mode === "xray" ? "color-mix(in srgb, var(--accent) 14%, transparent)" : hexShade("#4a3b2c", ghost ? 0.6 : 1),
        { room: r, kind: "roof", opacity: ghost ? 0.45 : 1 });
    }
  }

  // Real placed elements — doors, windows, columns, stairs, fixtures —
  // drawn at their recorded position and size. Nothing is invented:
  // an opening that was never placed never appears.
  for (const el of placedElements) {
    const w = Math.max(0.08, el.widthM ?? 0.6), d = Math.max(0.08, el.depthM ?? 0.6);
    const x0 = el.xM!, y0 = el.yM!;
    const baseZ = floorZ(el.level);
    const isWindow = el.elementType === "Window";
    const z0 = baseZ + (isWindow ? 0.9 : 0);
    const z1 = z0 + Math.max(0.15, el.heightM ?? (el.elementType === "Door" ? 2.1 : 1));
    const fill = el.elementType === "Door" ? "#526985"
      : isWindow ? "color-mix(in srgb, var(--accent-soft) 85%, transparent)"
      : el.discipline === "Structure" ? "#2563EB"
      : el.discipline === "Plumbing" ? "#5b8def"
      : el.discipline === "Electrical" ? "#B45309"
      : el.discipline === "Mechanical" ? "#3ec6b8" : "#b8c7d9";
    const sel = selectedElementId === el.id;
    const stroke = sel ? "#ffffff" : "rgba(23,43,77,0.65)";
    const corners: Pt[] = [[x0, y0, z0], [x0 + w, y0, z0], [x0 + w, y0 + d, z0], [x0, y0 + d, z0]];
    const tops: Pt[] = corners.map(([x, y]) => [x, y, z1] as Pt);
    for (let i = 0; i < 4; i++) {
      const a = corners[i]!, b = corners[(i + 1) % 4]!;
      addFace(`el-${el.id}-side-${i}`, [a, b, [b[0], b[1], z1], [a[0], a[1], z1]],
        fill, { kind: isWindow ? "glass" : "side", stroke, opacity: mode === "xray" ? 0.35 : 0.95, element: el });
    }
    addFace(`el-${el.id}-top`, tops, fill, { kind: "top", stroke, opacity: mode === "xray" ? 0.35 : 0.95, element: el });
  }

  faces.sort((a, b) => (a.depth - b.depth) || (a.zAvg - b.zAvg));
  const projected = faces.map((f) => ({ ...f, screen: f.pts.map(project) }));
  /* Fit the building itself, not the ground plate: the plate is context
     and may run to the viewport edges, but it must never shrink the
     model to a corner of its own viewport. The viewBox follows the
     frame's real aspect, so a tall phone viewport is filled, not
     letterboxed. */
  const fitPts = projected.filter((f) => f.kind !== "ground" && f.kind !== "shadow")
    .flatMap((f) => f.screen);
  const allPts = fitPts.length ? fitPts : projected.flatMap((f) => f.screen);
  const minX = Math.min(...allPts.map((p) => p[0])), maxPX = Math.max(...allPts.map((p) => p[0]));
  const minY = Math.min(...allPts.map((p) => p[1])), maxPY = Math.max(...allPts.map((p) => p[1]));
  const spanX = Math.max(maxPX - minX, 1), spanY = Math.max(maxPY - minY, 1);
  const viewH = Math.max(360, Math.min(900, 800 / Math.max(0.5, frameAspect)));
  const scale = Math.min(740 / spanX, (viewH - 70) / spanY) * zoom;
  const toScreen = ([x, y]: [number, number]): [number, number] => [
    400 + pan.x + (x - (minX + maxPX) / 2) * scale,
    viewH / 2 + pan.y + (y - (minY + maxPY) / 2) * scale,
  ];
  const poly = (pts: [number, number][]) => pts.map((p) => toScreen(p).join(",")).join(" ");
  const totalArea = rooms.reduce((s, r) => s + r.width * r.length, 0);

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchDist.current = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      drag.current = null;
    } else if (panMode || e.shiftKey || e.button === 1) {
      drag.current = { x: e.clientX, y: e.clientY, yaw: pan.x, pitch: pan.y, pan: true };
    } else {
      drag.current = { x: e.clientX, y: e.clientY, yaw, pitch };
    }
  };
  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!interactive || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinchDist.current) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      easeZoom(zoomTarget.current * (d / pinchDist.current!));
      pinchDist.current = d;
      return;
    }
    if (!drag.current) return;
    if (drag.current.pan) {
      setPan({ x: drag.current.yaw + (e.clientX - drag.current.x), y: drag.current.pitch + (e.clientY - drag.current.y) });
      return;
    }
    const now = performance.now();
    if (drag.current.lastT != null && now > drag.current.lastT)
      yawVelocity.current = ((e.clientX - (drag.current.lastX ?? e.clientX)) * 0.45) / (now - drag.current.lastT);
    drag.current.lastX = e.clientX; drag.current.lastT = now;
    setYaw(drag.current.yaw + (e.clientX - drag.current.x) * 0.45);
    setPitch(Math.max(8, Math.min(82, drag.current.pitch + (e.clientY - drag.current.y) * 0.3)));
  };
  const endPointer = (e: PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinchDist.current = null;
    if (!pointers.current.size) {
      // A stale flick (held still before release) must not spin the model.
      if (drag.current?.lastT != null && performance.now() - drag.current.lastT > 90)
        yawVelocity.current = 0;
      drag.current = null;
      if (Math.abs(yawVelocity.current) > 0.002) setAnimWake((w) => w + 1);
    }
  };
  const reset = () => { setYaw(-32); setPitch(38); easeZoom(1); setPan({ x: 0, y: 0 }); setFloorSel(null); yawVelocity.current = 0; };
  const toggleLayer = (key: keyof typeof layers) => setLayers((l) => ({ ...l, [key]: !l[key] }));

  return (
    <div className="bg-[var(--surface)]">
      <div ref={frameRef} className={`model-viewport relative ${frameClass}`}>
        <svg
          viewBox={`0 0 800 ${viewH}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          tabIndex={interactive ? 0 : undefined}
          aria-label={label ?? `Interactive 3D model: ${rooms.length} spaces over ${maxFloor + 1} floor${maxFloor ? "s" : ""}, ${totalArea.toFixed(0)} square metres modelled. Drag to orbit, or focus here and use arrow keys to orbit, plus and minus to zoom, 0 to reset.`}
          onKeyDown={(e) => {
            if (!interactive) return;
            const step = e.shiftKey ? 24 : 8;
            if (e.key === "ArrowLeft") { e.preventDefault(); setYaw((y) => y - step); }
            else if (e.key === "ArrowRight") { e.preventDefault(); setYaw((y) => y + step); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setPitch((p) => Math.min(82, p + step / 2)); }
            else if (e.key === "ArrowDown") { e.preventDefault(); setPitch((p) => Math.max(8, p - step / 2)); }
            else if (e.key === "+" || e.key === "=") { e.preventDefault(); easeZoom(zoomTarget.current * 1.18); }
            else if (e.key === "-" || e.key === "_") { e.preventDefault(); easeZoom(zoomTarget.current / 1.18); }
            else if (e.key === "0") { e.preventDefault(); reset(); }
          }}
          className={`h-full w-full ${interactive ? "cursor-grab touch-none active:cursor-grabbing" : ""}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onWheel={(e) => {
            if (!interactive || !e.ctrlKey) return;
            e.preventDefault();
            easeZoom(zoomTarget.current * (e.deltaY < 0 ? 1.08 : 0.93));
          }}
        >
          <defs>
            <linearGradient id="archsphere-glass" x1="0" y1="0" x2="0.7" y2="1">
              <stop offset="0%" stopColor="#cfeef7" />
              <stop offset="42%" stopColor="#8FB6FF" />
              <stop offset="72%" stopColor="#3d7f99" />
              <stop offset="100%" stopColor="#5ea9c2" />
            </linearGradient>
            <linearGradient id="archsphere-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--surface-3)" />
              <stop offset="58%" stopColor="var(--surface-2)" />
              <stop offset="100%" stopColor="var(--bg)" />
            </linearGradient>
          </defs>
          <rect x="0" y="0" width="800" height={viewH} fill="url(#archsphere-sky)" />
          <circle cx="688" cy={Math.max(46, viewH * 0.14)} r="26" fill="color-mix(in srgb, var(--accent) 20%, transparent)" />
          <circle cx="688" cy={Math.max(46, viewH * 0.14)} r="13" fill="color-mix(in srgb, var(--accent) 75%, transparent)" />
          {projected.map((f) => (
            <polygon
              key={f.key}
              points={poly(f.screen)}
              fill={f.fill}
              fillOpacity={f.opacity}
              stroke={f.stroke}
              strokeWidth={f.kind === "glass" ? 0.7 : 1}
              strokeLinejoin="round"
              onClick={f.element && onSelectElement ? () => onSelectElement(f.element!)
                : f.room && onSelect ? () => onSelect(f.room!) : undefined}
              className={(f.element && onSelectElement) || (f.room && onSelect) ? "cursor-pointer" : undefined}
            >
              {f.element
                ? <title>{`${f.element.name} · ${f.element.elementType} · ${f.element.discipline}${f.element.widthM ? ` · ${Math.round(f.element.widthM * 1000)} mm wide` : ""}${f.element.material ? ` · ${f.element.material}` : ""}`}</title>
                : f.room && <title>{`${f.room.name} · ${f.room.kind} · ${f.room.width} x ${f.room.length} m · ${(f.room.width * f.room.length).toFixed(1)} m²${f.room.finish ? ` · ${f.room.finish}` : ""}`}</title>}
            </polygon>
          ))}
          {explodeT > 0.02 && maxFloor > 0 && (() => {
            // Vertical guides tie each lifted floor plate back to the
            // footprint below it, so the separation reads as one building.
            const corners: Pt[] = [[0, 0, 0], [maxX, 0, 0], [maxX, maxY, 0], [0, maxY, 0]];
            const topZ = floorZ(maxFloor) + floorHeight;
            return (
              <g stroke="color-mix(in srgb, var(--accent-soft) 55%, transparent)" strokeWidth="1.2" strokeDasharray="4 4" opacity={explodeT}>
                {corners.map((c, i) => {
                  const a = toScreen(project(c));
                  const b = toScreen(project([c[0], c[1], topZ]));
                  return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
                })}
              </g>
            );
          })()}
          {layers.structure && visibleRooms.map((r) => {
            const z0 = floorZ(r.floor), z1 = z0 + floorHeight;
            const corners: Pt[] = [[r.x, r.y, z0], [r.x + r.width, r.y, z0], [r.x + r.width, r.y + r.length, z0], [r.x, r.y + r.length, z0]];
            return (
              <g key={`cols-${r.id}`} stroke="var(--accent)" strokeWidth="2.4" opacity={dimmed(r) ? 0.3 : 0.9}>
                {corners.map((c, i) => {
                  const a = toScreen(project(c));
                  const b = toScreen(project([c[0], c[1], z1]));
                  return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
                })}
              </g>
            );
          })}
          {layers.labels && visibleRooms.length <= 28 && visibleRooms
            /* A covered room's label lands on the facade below it; only
               the top of each stack is labelled until floors explode. */
            .filter((r) => explodeT > 0.4 || !hasAbove(r))
            .map((r) => {
            const topZ = floorZ(r.floor) + floorHeight + (layers.roof && !hasAbove(r) ? 0.3 : 0.05);
            const [sx, sy] = toScreen(project([r.x + r.width / 2, r.y + r.length / 2, topZ]));
            if (r.width * scale < 54) return null;
            return (
              <text key={`label-${r.id}`} x={sx} y={sy} textAnchor="middle"
                fontSize="11" fontWeight="700" fill="var(--text)"
                style={{ paintOrder: "stroke", stroke: "color-mix(in srgb, var(--bg) 85%, transparent)", strokeWidth: 3 }}
                opacity={dimmed(r) ? 0.35 : 0.96}>
                {r.name}
              </text>
            );
          })}
          {showDims && (() => {
            const minRX = Math.min(...rooms.map((r) => r.x)), minRY = Math.min(...rooms.map((r) => r.y));
            const heightM = (maxFloor + 1) * floorHeight;
            const a = toScreen(project([minRX, minRY, 0]));
            const b = toScreen(project([maxX, minRY, 0]));
            const c = toScreen(project([maxX, maxY, 0]));
            const top = toScreen(project([minRX, minRY, heightM]));
            const dim = (p1: [number, number], p2: [number, number], text: string) => (
              <g stroke="var(--accent)" strokeWidth="1.4">
                <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} strokeDasharray="5 4" />
                <text x={(p1[0] + p2[0]) / 2} y={(p1[1] + p2[1]) / 2 - 6} textAnchor="middle" stroke="none"
                  fill="var(--accent)" fontSize="12" fontWeight="700" fontFamily="monospace"
                  style={{ paintOrder: "stroke", stroke: "color-mix(in srgb, var(--bg) 90%, transparent)", strokeWidth: 3 }}>{text}</text>
              </g>
            );
            return (<>
              {dim(a, b, fmtLength(maxX - minRX))}
              {dim(b, c, fmtLength(maxY - minRY))}
              {dim(a, top, fmtLength(heightM))}
            </>);
          })()}
        </svg>

        {!minimal && (<div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          <span className="rounded bg-black/55 px-2 py-1 text-xs font-semibold text-white">
            {status ?? `LIVE 3D · ${rooms.length} SPACES · ${maxFloor + 1} FLOOR${maxFloor ? "S" : ""} · ${totalArea.toFixed(0)} M²`}
          </span>
          <span className="hidden rounded bg-black/55 px-2 py-1 text-xs font-semibold text-white sm:inline">
            {panMode ? "DRAG TO PAN" : "DRAG ORBIT · SHIFT-DRAG PAN"} · PINCH / CTRL-SCROLL ZOOM
          </span>
        </div>)}

        {interactive && !minimal && (
          <div className="absolute bottom-2.5 right-2.5 flex gap-1.5">
            <ViewportButton label="Zoom in" onClick={() => easeZoom(zoomTarget.current * 1.18)}>+</ViewportButton>
            <ViewportButton label="Zoom out" onClick={() => easeZoom(zoomTarget.current / 1.18)}>−</ViewportButton>
            <ViewportButton label="Reset view" onClick={reset}>⌂</ViewportButton>
            <ViewportButton label="Fullscreen model" onClick={() => {
              const el = frameRef.current;
              if (el?.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
            }}>⛶</ViewportButton>
          </div>
        )}
        {!minimal && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded bg-black/55 px-2 py-1 text-xs font-semibold text-white">
            {mode.toUpperCase()} · {Math.round(((yaw % 360) + 360) % 360)}° · {Math.round(zoom * 100)}%
            {exploded ? " · EXPLODED" : ""}{autoRotate ? " · ORBITING" : ""}
          </div>
        )}
        {!minimal && (() => {
          // North is +y on the plan; point the arrow where +y actually
          // projects on screen at the current yaw/pitch.
          const northDeg = Math.atan2(Math.cos(yr) * sinP, -Math.sin(yr)) * 180 / Math.PI + 90;
          return (
            <div className="pointer-events-none absolute right-2.5 top-2.5 flex h-12 w-12 flex-col items-center justify-center rounded-full border border-[var(--border)] bg-black/50 text-white"
              role="img" aria-label="North point: the arrow shows plan north at the current view angle">
              <span className="text-[13px] font-bold leading-none" style={{ transform: `rotate(${northDeg}deg)` }} aria-hidden>↑</span>
              <span className="text-[10px] font-bold leading-none" aria-hidden>N</span>
            </div>
          );
        })()}
      </div>

      {interactive && (
        <div className="flex flex-wrap items-center gap-1.5 border-x border-b border-[color-mix(in_srgb,var(--accent)_28%,transparent)] bg-[var(--surface)] px-2.5 py-2">
          <span className="text-xs font-semibold text-[var(--dim)]">View</span>
          {(["realistic", "materials", "xray"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
              className={`min-h-9 rounded px-2.5 text-[11px] font-bold capitalize ${mode === m ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)] hover:border-[var(--accent)]"}`}>
              {m === "xray" ? "X-ray" : m}
            </button>
          ))}
          <span className="ml-1 text-xs font-semibold text-[var(--dim)]">Layers</span>
          {(Object.keys(layers) as (keyof typeof layers)[]).map((key) => (
            <button key={key} type="button" aria-pressed={layers[key]} onClick={() => toggleLayer(key)}
              className={`min-h-9 rounded px-2.5 text-[11px] font-bold capitalize ${layers[key] ? "bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-[var(--accent-soft)] ring-1 ring-[color-mix(in_srgb,var(--accent)_60%,transparent)]" : "border border-[var(--border)] text-[var(--dim)] hover:border-[var(--accent)]"}`}>
              {key}
            </button>
          ))}
        </div>
      )}

      {interactive && (
        <div className="flex flex-wrap items-center gap-1.5 border-x border-b border-[color-mix(in_srgb,var(--accent)_28%,transparent)] bg-[var(--surface)] px-2.5 py-2">
          <span className="text-xs font-semibold text-[var(--dim)]">Architectural view</span>
          {([["Orbit", -32, 38], ["Front", 0, 10], ["Side", 90, 10], ["Rear", 180, 10], ["Top", 0, 82]] as [string, number, number][]).map(([name, y, p]) => (
            <button key={name} type="button" aria-label={`${name} view`}
              onClick={() => { setYaw(y); setPitch(p); setPanMode(false); }}
              className="min-h-9 rounded border border-[var(--border)] px-2.5 text-[11px] font-bold text-[var(--dim)] hover:border-[var(--accent)]">
              {name}
            </button>
          ))}
          {maxFloor > 0 && (<>
            <span className="ml-1 text-xs font-semibold text-[var(--dim)]">Floor</span>
            <button type="button" aria-pressed={floorSel == null} onClick={() => setFloorSel(null)}
              className={`min-h-9 rounded px-2.5 text-[11px] font-bold ${floorSel == null ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
              All floors
            </button>
            {Array.from({ length: maxFloor + 1 }, (_, f) => (
              <button key={f} type="button" aria-pressed={floorSel === f} aria-label={`View ${floorName(f)} floor only`}
                onClick={() => setFloorSel(floorSel === f ? null : f)}
                className={`min-h-9 rounded px-2.5 text-[11px] font-bold ${floorSel === f ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                {floorName(f)}
              </button>
            ))}
          </>)}
          <button type="button" aria-pressed={panMode} onClick={() => setPanMode((v) => !v)}
            className={`min-h-9 rounded px-2.5 text-[11px] font-bold ${panMode ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
            Pan
          </button>
          <button type="button" aria-pressed={showDims} onClick={() => setShowDims((v) => !v)}
            className={`min-h-9 rounded px-2.5 text-[11px] font-bold ${showDims ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
            Dimensions
          </button>
          {maxFloor > 0 && (
            <button type="button" aria-pressed={exploded} onClick={() => setExploded((v) => !v)}
              className={`min-h-9 rounded px-2.5 text-[11px] font-bold ${exploded ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
              Exploded floors
            </button>
          )}
          <button type="button" aria-pressed={autoRotate} onClick={() => setAutoRotate((v) => !v)}
            className={`min-h-9 rounded px-2.5 text-[11px] font-bold ${autoRotate ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
            Auto-orbit
          </button>
          <span className="text-xs font-semibold text-[var(--dim)]">
            MODEL INFO · {rooms.length} SPACES · {maxFloor + 1} FLOOR{maxFloor ? "S" : ""} · {fmtArea(totalArea)} · FOOTPRINT {fmtLength(maxX - Math.min(...rooms.map((r) => r.x)))} × {fmtLength(maxY - Math.min(...rooms.map((r) => r.y)))} · HEIGHT {fmtLength((maxFloor + 1) * floorHeight)}
            {placedElements.length ? ` · ${placedElements.length} PLACED ELEMENTS` : ""}
          </span>
        </div>
      )}

      {interactive && autoTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-x border-b border-[color-mix(in_srgb,var(--accent)_28%,transparent)] bg-[var(--surface)] px-2.5 py-2" aria-label="Material tags">
          <span className="py-1.5 text-xs font-semibold text-[var(--dim)]">Material tags</span>
          {autoTags.map((tag) => {
            const tagId = tag.id ?? tag.key ?? tag.label;
            const tagRooms = tag.roomIds ?? (tag.roomId != null ? [tag.roomId] : []);
            const isActive = tag.active ?? activeTag === tagId;
            return (
            <button key={tagId} type="button" aria-pressed={isActive}
              onClick={() => {
                if (tag.onClick) { tag.onClick(); return; }
                if (activeTag === tagId) { setActiveTag(null); setTagHighlight(null); }
                else { setActiveTag(tagId); setTagHighlight(tagRooms); setMode("materials"); }
              }}
              className={`min-h-9 rounded-full px-3 text-[11px] font-bold ${isActive ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[color-mix(in_srgb,var(--accent)_50%,transparent)] text-[var(--accent-soft)] hover:bg-[color-mix(in_srgb,var(--accent)_15%,transparent)]"}`}>
              {tag.color && <span aria-hidden className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-[-1px]" style={{ background: tag.color }} />}
              {tag.label}{tag.detail ? <span className="font-medium opacity-75"> · {tag.detail}</span> : null}
            </button>
            );
          })}
          {activeTag && (
            <button type="button" onClick={() => { setActiveTag(null); setTagHighlight(null); }}
              className="min-h-9 rounded-full border border-[var(--border)] px-3 text-[11px] font-bold text-[var(--text)]">
              Show all
            </button>
          )}
        </div>
      )}
    </div>
  );
}


function ViewportButton({ label, onClick, children }: {
  label: string; onClick: () => void; children: ReactNode;
}) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className="flex min-h-10 min-w-10 items-center justify-center border-r border-[var(--border)] text-base font-bold text-[var(--text)] last:border-r-0 hover:bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] hover:text-[var(--text)]">
      {children}
    </button>
  );
}

/* ---------------- Charts, from the same numbers as the tables ---------------- */

export const CHART_COLORS = ["#2563EB", "#102A56", "#3B82F6", "#7C90AB", "#526985", "#B45309", "#047857", "#B91C1C"];

export function Donut({ slices, center, label }: {
  slices: { label: string; value: number; color: string }[]; center: string; label: string;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  if (!total) return <p className="text-sm text-[var(--dim)]">Nothing to split yet.</p>;
  let angle = -Math.PI / 2;
  const R = 44, r = 28, C = 50;
  const paths = slices.filter((s) => s.value > 0).map((s) => {
    const sweep = (s.value / total) * Math.PI * 2;
    const a0 = angle, a1 = angle + sweep;
    angle = a1;
    const large = sweep > Math.PI ? 1 : 0;
    const p = (rad: number, a: number) => `${(C + rad * Math.cos(a)).toFixed(2)},${(C + rad * Math.sin(a)).toFixed(2)}`;
    const d = sweep >= Math.PI * 2 - 0.001
      ? `M ${p(R, a0)} A ${R} ${R} 0 1 1 ${p(R, a0 + Math.PI)} A ${R} ${R} 0 1 1 ${p(R, a0)} M ${p(r, a0)} A ${r} ${r} 0 1 0 ${p(r, a0 + Math.PI)} A ${r} ${r} 0 1 0 ${p(r, a0)} Z`
      : `M ${p(R, a0)} A ${R} ${R} 0 ${large} 1 ${p(R, a1)} L ${p(r, a1)} A ${r} ${r} 0 ${large} 0 ${p(r, a0)} Z`;
    return { ...s, d, pct: (s.value / total) * 100 };
  });
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg viewBox="0 0 100 100" className="h-32 w-32 shrink-0" role="img" aria-label={label}>
        {paths.map((s) => <path key={s.label} d={s.d} fill={s.color} fillRule="evenodd" stroke="var(--surface-3)" strokeWidth={1} />)}
        <text x={50} y={54} textAnchor="middle" fill="var(--text)" fontSize={11} fontWeight={700}>{center}</text>
      </svg>
      <ul className="min-w-36 flex-1 space-y-1.5 text-xs">
        {paths.map((s) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} aria-hidden />
            <span className="min-w-0 flex-1 break-words text-[var(--dim)]">{s.label}</span>
            <span className="font-mono text-[var(--dim)]">{s.pct.toFixed(0)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Bars({ items, format, onPick, active }: {
  items: { key: string; label: string; value: number; color: string }[];
  format: (n: number) => string;
  onPick?: (key: string) => void;
  active?: string | null;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-2">
      {items.map((i) => {
        const row = (
          <>
            <span className="flex items-baseline justify-between gap-2 text-xs">
              <span className={`min-w-0 break-words ${active === i.key ? "font-bold text-[var(--accent-soft)]" : "text-[var(--dim)]"}`}>{i.label}</span>
              <span className="shrink-0 font-mono text-[var(--dim)]">{format(i.value)}</span>
            </span>
            <span className="mt-1 block h-2.5 overflow-hidden rounded bg-[var(--surface-3)]">
              <span className="block h-full rounded" style={{ width: `${(i.value / max) * 100}%`, background: i.color }} />
            </span>
          </>
        );
        return (
          <li key={i.key}>
            {onPick ? (
              <button type="button" onClick={() => onPick(i.key)} aria-pressed={active === i.key}
                className="block w-full text-left" aria-label={`${i.label}: ${format(i.value)}`}>{row}</button>
            ) : row}
          </li>
        );
      })}
    </ul>
  );
}

/** Cumulative line over dated points — cost committed, progress, permits. */
export function LineChart({ points, label, format }: {
  points: { date: string; value: number }[]; label: string; format: (n: number) => string;
}) {
  if (points.length < 2)
    return <p className="text-sm leading-relaxed text-[var(--dim)]">Two dated records make a line. Programme phases and procurement dates will draw this.</p>;
  const W = 320, H = 120, padL = 6, padR = 6, padT = 12, padB = 20;
  const times = points.map((p) => new Date(`${p.date}T00:00:00`).getTime());
  const t0 = Math.min(...times), t1 = Math.max(...times) || t0 + 1;
  const vmax = Math.max(1, ...points.map((p) => p.value));
  const xy = points.map((p, i): [number, number] => [
    padL + ((times[i]! - t0) / Math.max(1, t1 - t0)) * (W - padL - padR),
    padT + (1 - p.value / vmax) * (H - padT - padB),
  ]);
  const first = points[0]!, last = points[points.length - 1]!;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label}>
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={padL} x2={W - padR} y1={padT + (1 - f) * (H - padT - padB)} y2={padT + (1 - f) * (H - padT - padB)}
            stroke="color-mix(in srgb, var(--text) 8%, transparent)" strokeWidth={1} />
        ))}
        <polyline points={`${xy[0]![0]},${H - padB} ${xy.map((p) => p.join(",")).join(" ")} ${xy[xy.length - 1]![0]},${H - padB}`}
          fill="color-mix(in srgb, var(--accent) 14%, transparent)" stroke="none" />
        <polyline points={xy.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
        {xy.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r={2.6} fill="var(--accent)" />)}
        <text x={padL} y={H - 6} fill="var(--dim)" fontSize={9} fontFamily="monospace">{first.date}</text>
        <text x={W - padR} y={H - 6} textAnchor="end" fill="var(--dim)" fontSize={9} fontFamily="monospace">{last.date}</text>
      </svg>
      <p className="mt-1 font-mono text-[11px] text-[var(--dim)]">PEAK {format(vmax).toUpperCase()}</p>
    </div>
  );
}

export function MeterBar({ label, pct, note, color = "var(--accent)" }: {
  label: string; pct: number; note: string; color?: string;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[13px] font-semibold text-[var(--dim)]">{label}</p>
        <p className="font-mono text-sm font-bold" style={{ color }}>{Math.round(pct)}%</p>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--surface-3)]" role="img" aria-label={`${label}: ${Math.round(pct)} percent`}>
        <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{note}</p>
    </div>
  );
}
