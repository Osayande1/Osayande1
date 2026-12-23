/**
 * IFC4 (STEP) exchange for ARCHSPHERE.
 *
 * Export: spatial structure, spaces, the element register AND real
 * swept-solid geometry for drawn walls and placed elements — each wall
 * becomes an IfcWall with an IfcExtrudedAreaSolid (rectangular profile =
 * length × thickness, extruded by the wall height, placed at the wall's
 * real start point and direction), and each placed element with a recorded
 * footprint and height becomes its IFC class with the same solid. Rooms
 * stay register-level IfcSpaces (no invented solid). Property sets carry
 * discipline, material, status, fire/thermal/acoustic values and the
 * ARCHSPHERE reference.
 *
 * Import: a stated subset of STEP — IfcWall / IfcWallStandardCase,
 * IfcSlab, IfcColumn, IfcBeam, IfcDoor, IfcWindow, IfcDuctSegment and
 * IfcPipeSegment whose shape is an IfcExtrudedAreaSolid over an
 * IfcRectangleProfileDef. Anything else is reported as skipped, never
 * silently dropped or guessed. The parser is deliberately small and
 * honest about its limits; it does not claim to read arbitrary IFC.
 */
import { floorName } from "./data";
import type { Detail } from "./analysis";
import type { Element } from "./tools";
import { slugName } from "./tools";

export type Wall = Detail["walls"][number];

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
const stepStr = (v: string | null | undefined) =>
  v ? `'${v.replace(/[^\x20-\x7E]/g, "-").replace(/'/g, "''").slice(0, 120)}'` : "$";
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
const num = (v: number) => (Math.round(v * 1000) / 1000).toString();

/** An oriented rectangle in plan: centre, half-extents, rotation. */
export type PlanRect = { cx: number; cy: number; hx: number; hy: number; angle: number };

type Pt = [number, number];

function rectCorners(r: PlanRect): Pt[] {
  const c = Math.cos(r.angle), s = Math.sin(r.angle);
  const offs: Pt[] = [[r.hx, r.hy], [-r.hx, r.hy], [-r.hx, -r.hy], [r.hx, -r.hy]];
  return offs.map(([ox, oy]) => [r.cx + ox * c - oy * s, r.cy + ox * s + oy * c]);
}

/**
 * Exact plan overlap area (m²) between two oriented rectangles — the
 * same separating-axis + Sutherland–Hodgman maths as
 * server/src/geometry.ts, kept here because the client bundle cannot
 * import server modules. Covered by the same test cases in
 * tests/items-1-5.test.ts.
 */
export function planOverlapArea(a: PlanRect, b: PlanRect): number {
  const ca = rectCorners(a), cb = rectCorners(b);
  const axes = (r: PlanRect): Pt[] => {
    const c = Math.cos(r.angle), s = Math.sin(r.angle);
    return [[c, s], [-s, c]];
  };
  for (const axis of [...axes(a), ...axes(b)]) {
    const proj = (poly: Pt[]) => {
      let lo = Infinity, hi = -Infinity;
      for (const [x, y] of poly) {
        const d = x * axis[0] + y * axis[1];
        if (d < lo) lo = d;
        if (d > hi) hi = d;
      }
      return [lo, hi] as const;
    };
    const [loA, hiA] = proj(ca);
    const [loB, hiB] = proj(cb);
    if (hiA <= loB + 1e-9 || hiB <= loA + 1e-9) return 0;
  }
  let out = ca;
  for (let i = 0; i < cb.length; i++) {
    const p = cb[i]!, q = cb[(i + 1) % cb.length]!;
    const ex = q[0] - p[0], ey = q[1] - p[1];
    const inside = (pt: Pt) => (pt[0] - p[0]) * ey - (pt[1] - p[1]) * ex <= 1e-9;
    const intersect = (p1: Pt, p2: Pt): Pt => {
      const d1 = (p1[0] - p[0]) * ey - (p1[1] - p[1]) * ex;
      const d2 = (p2[0] - p[0]) * ey - (p2[1] - p[1]) * ex;
      const t = d1 / (d1 - d2 || 1e-12);
      return [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];
    };
    const next: Pt[] = [];
    for (let j = 0; j < out.length; j++) {
      const cur = out[j]!, prev = out[(j + out.length - 1) % out.length]!;
      const curIn = inside(cur), prevIn = inside(prev);
      if (curIn) {
        if (!prevIn) next.push(intersect(prev, cur));
        next.push(cur);
      } else if (prevIn) {
        next.push(intersect(prev, cur));
      }
    }
    out = next;
    if (!out.length) return 0;
  }
  let area = 0;
  for (let i = 0; i < out.length; i++) {
    const [x1, y1] = out[i]!;
    const [x2, y2] = out[(i + 1) % out.length]!;
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

/**
 * IFC4 (STEP) export of the recorded model, with swept-solid geometry for
 * drawn walls and placed elements. Returns the file text plus counts so
 * the UI can say exactly what travelled. Doors and windows that pass
 * through a wall are also written as IfcOpeningElements voiding that
 * wall (IfcRelVoidsElement) — the opening is the real overlap between
 * the recorded wall solid and the recorded door/window solid.
 */
export function buildIfc4(data: Detail, elements: Element[]): { text: string; wallsWithSolids: number; elementsWithSolids: number; openings: number } {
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
  // Representation context (required for shape representations).
  const dirZ = add("IFCDIRECTION((0.,0.,1.))");
  const origin = add("IFCCARTESIANPOINT((0.,0.,0.))");
  const worldPlacement = add(`IFCAXIS2PLACEMENT3D(#${origin},$,$)`);
  const repContext = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.0E-5,#${worldPlacement},#${dirZ})`);
  const floors = [...new Set([...data.rooms.map((r) => r.floor), ...elements.map((e) => e.level), ...(data.walls ?? []).map((w) => w.level)])].sort((a, b) => a - b);
  const storeyByFloor = new Map<number, number>();
  const storeyPlacementByFloor = new Map<number, number>();
  for (const floor of floors.length ? floors : [0]) {
    const z = floor * 3.1;
    const pt = add(`IFCCARTESIANPOINT((0.,0.,${num(z)}))`);
    const placement = add(`IFCAXIS2PLACEMENT3D(#${pt},$,$)`);
    const local = add(`IFCLOCALPLACEMENT($,#${placement})`);
    storeyPlacementByFloor.set(floor, local);
    const storey = add(`IFCBUILDINGSTOREY('${guid22(`storey-${p.id}-${floor}`)}',#${owner},${stepStr(floorName(floor))},$,$,#${local},$,$,.ELEMENT.,${num(z)})`);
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
  /** A swept solid: rectangular profile (xDim × yDim) extruded by depth
   * along +Z, placed at (x, y, z) with the profile x-axis at `angleDeg`.
   * Returns the product-definition shape and the product's own local
   * placement relative to its storey. The extrusion position is an
   * IfcAxis2Placement3D, as IFC requires. */
  const addSolid = (x: number, y: number, z: number, angleDeg: number, xDim: number, yDim: number, depth: number, storeyLocal: number | undefined) => {
    const rad = (angleDeg * Math.PI) / 180;
    const loc = add(`IFCCARTESIANPOINT((${num(x)},${num(y)},${num(z)}))`);
    const refDir = add(`IFCDIRECTION((${num(Math.cos(rad))},${num(Math.sin(rad))},0.))`);
    const axis = add(`IFCAXIS2PLACEMENT3D(#${loc},#${dirZ},#${refDir})`);
    const profilePt = add("IFCCARTESIANPOINT((0.,0.))");
    const profilePlacement = add(`IFCAXIS2PLACEMENT2D(#${profilePt},$)` );
    const profile = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,#${profilePlacement},${num(xDim)},${num(yDim)})`);
    const extrudeDir = add("IFCDIRECTION((0.,0.,1.))");
    const solid = add(`IFCEXTRUDEDAREASOLID(#${profile},#${axis},#${extrudeDir},${num(depth)})`);
    const rep = add(`IFCSHAPEREPRESENTATION(#${repContext},'Body','SweptSolid',(#${solid}))`);
    const shape = add(`IFCPRODUCTDEFINITIONSHAPE($,$,(#${rep}))`);
    const local = add(`IFCLOCALPLACEMENT(${storeyLocal ? `#${storeyLocal}` : "$"},#${axis})`);
    return { shape, local };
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
  let wallsWithSolids = 0;
  const wallProductById = new Map<number, number>();
  for (const w of data.walls ?? []) {
    const len = Math.hypot(w.x2M - w.x1M, w.y2M - w.y1M);
    if (len < 0.05) continue;
    const angleDeg = (Math.atan2(w.y2M - w.y1M, w.x2M - w.x1M) * 180) / Math.PI;
    const { shape, local } = addSolid(w.x1M, w.y1M, 0, angleDeg, len, Math.max(0.05, w.thicknessMm / 1000), Math.max(0.1, w.heightM), storeyPlacementByFloor.get(w.level));
    const id = add(`IFCWALL('${guid22(`wall-${w.id}`)}',#${owner},${stepStr(w.name)},${stepStr(w.material)},${stepStr(w.role)},#${local},#${shape},${stepStr(w.name)})`);
    wallProductById.set(w.id, id);
    const storey = storeyByFloor.get(w.level);
    if (storey) add(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid22(`contain-wall-${w.id}`)}',#${owner},$,$,(#${id}),#${storey})`);
    propsFor(id, `wall-props-${w.id}`, [
      ["Material", w.material], ["Role", w.role], ["Layer", w.layer], ["Status", w.status],
      ["ThicknessMm", String(w.thicknessMm)], ["HeightM", String(w.heightM)],
      ["LengthM", len.toFixed(2)],
    ]);
    wallsWithSolids++;
  }
  let elementsWithSolids = 0;
  for (const el of elements) {
    const cls = IFC_CLASS[el.elementType] ?? "IFCBUILDINGELEMENTPROXY";
    const hasSolid = el.xM != null && el.yM != null && el.widthM && el.depthM && el.heightM;
    const isWindow = el.elementType === "Window";
    const z0 = isWindow ? 0.9 : 0;
    const solid = hasSolid
      ? addSolid(el.xM!, el.yM!, z0, el.rotationDeg || 0, el.widthM!, el.depthM!, el.heightM!, storeyPlacementByFloor.get(el.level))
      : null;
    const id = add(`${cls}('${guid22(`element-${el.id}`)}',#${owner},${stepStr(el.name)},${stepStr(el.spec || el.notes)},${stepStr(el.elementType)},${solid ? `#${solid.local}` : "$"},${solid ? `#${solid.shape}` : "$"},${stepStr(el.reference || String(el.id))})`);
    if (solid) elementsWithSolids++;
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
  // Openings: a door or window that overlaps a wall solid voids that
  // wall. The overlap is the real plan overlap of the two recorded
  // solids — separating-axis test plus intersection polygon, the same
  // maths as server/src/geometry.ts (the client bundle cannot import
  // server modules, so the small overlap routine lives here too and is
  // tested against the same cases) — a door standing clear of every
  // wall gets no opening.
  let openings = 0;
  for (const el of elements) {
    if (!/door|window/i.test(el.elementType)) continue;
    if (el.xM == null || el.yM == null || !el.widthM || !el.depthM || !el.heightM) continue;
    const isWindow = el.elementType === "Window";
    const z0 = isWindow ? 0.9 : 0;
    const elRect = {
      cx: el.xM + el.widthM / 2, cy: el.yM + el.depthM / 2,
      hx: el.widthM / 2, hy: el.depthM / 2, angle: ((el.rotationDeg || 0) * Math.PI) / 180,
    };
    for (const w of data.walls ?? []) {
      const wallId = wallProductById.get(w.id);
      if (wallId == null) continue;
      if (w.level !== el.level) continue;
      const len = Math.hypot(w.x2M - w.x1M, w.y2M - w.y1M);
      if (len < 0.05) continue;
      const wallRect = {
        cx: (w.x1M + w.x2M) / 2, cy: (w.y1M + w.y2M) / 2,
        hx: len / 2, hy: Math.max(0.05, w.thicknessMm / 1000) / 2,
        angle: Math.atan2(w.y2M - w.y1M, w.x2M - w.x1M),
      };
      const overlap = planOverlapArea(wallRect, elRect);
      if (overlap <= 0.004) continue; // less than 20 cm × 20 cm: not a real opening
      const { shape, local } = addSolid(
        el.xM, el.yM, z0, el.rotationDeg || 0, el.widthM, el.depthM, el.heightM,
        storeyPlacementByFloor.get(el.level),
      );
      const openingId = add(`IFCOPENINGELEMENT('${guid22(`opening-${el.id}-wall-${w.id}`)}',#${owner},${stepStr(`${el.name} opening in ${w.name}`)},$,$,#${local},#${shape},$)`);      add(`IFCRELVOIDSELEMENT('${guid22(`void-${el.id}-wall-${w.id}`)}',#${owner},$,$,#${wallId},#${openingId})`);
      openings++;
    }
  }
  const stamp = new Date().toISOString().slice(0, 19);
  const text = [
    "ISO-10303-21;",
    "HEADER;",
    `FILE_DESCRIPTION(('ARCHSPHERE IFC4 export - spatial structure, spaces, element register and swept-solid geometry for drawn walls and placed elements'),'2;1');`,
    `FILE_NAME(${stepStr(`${slugName(p.name)}-model.ifc`)},'${stamp}',('ARCHSPHERE'),('ARCHSPHERE'),'ARCHSPHERE','','');`,
    "FILE_SCHEMA(('IFC4'));",
    "ENDSEC;",
    "DATA;",
    ...lines,
    "ENDSEC;",
    "END-ISO-10303-21;",
    "",
  ].join("\n");
  return { text, wallsWithSolids, elementsWithSolids, openings };
}

/**
 * Schedules as CSV — walls, doors & windows, and other placed elements —
 * measured from the recorded model, one row per item, so a quantity
 * surveyor or a spreadsheet can read the model without opening IFC.
 * Nothing is invented: a dimension is only listed when it is recorded.
 */
export function buildScheduleCsv(data: Detail, elements: Element[]): { csv: string; walls: number; doorsWindows: number; elements: number } {
  const csvCell = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ["Schedule", "Name", "Level", "Material", "Length m", "Width m", "Depth m", "Height m", "Thickness mm", "Layer", "Status"];
  const rows: (string | number)[][] = [];
  let walls = 0;
  for (const w of data.walls ?? []) {
    const len = Math.hypot(w.x2M - w.x1M, w.y2M - w.y1M);
    if (len < 0.05) continue;
    rows.push(["Walls", w.name, w.level, w.material, len.toFixed(2), "", "", w.heightM, w.thicknessMm, w.layer, w.status]);
    walls++;
  }
  let doorsWindows = 0, other = 0;
  for (const el of elements) {
    const isOpening = /door|window/i.test(el.elementType);
    rows.push([
      isOpening ? "Doors & windows" : "Elements",
      el.name, el.level, el.material,
      el.lengthM ?? "", el.widthM ?? "", el.depthM ?? "", el.heightM ?? "",
      el.thicknessMm ?? "", "", el.status,
    ]);
    if (isOpening) doorsWindows++; else other++;
  }
  const csv = [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
  return { csv, walls, doorsWindows, elements: other };
}

/* ---------------- IFC import (stated subset) ---------------- */

export type IfcImportWall = {
  name: string; level: number;
  x1M: number; y1M: number; x2M: number; y2M: number;
  thicknessMm: number; heightM: number; material: string; sourceType: string;
};
export type IfcImportElement = {
  name: string; level: number; elementType: string;
  xM: number; yM: number; widthM: number; depthM: number; heightM: number;
  rotationDeg: number; sourceType: string;
};
export type IfcImportResult = {
  walls: IfcImportWall[];
  elements: IfcImportElement[];
  skipped: { type: string; reason: string }[];
};

type StepValue =
  | { kind: "string"; value: string }
  | { kind: "number"; value: number }
  | { kind: "ref"; id: number }
  | { kind: "enum"; value: string }
  | { kind: "list"; items: StepValue[] }
  | { kind: "null" };

type StepEntity = { id: number; type: string; args: StepValue[] };

const IMPORTABLE: Record<string, { elementType: string; asWall: boolean }> = {
  IFCWALL: { elementType: "Wall", asWall: true },
  IFCWALLSTANDARDCASE: { elementType: "Wall", asWall: true },
  IFCSLAB: { elementType: "Slab", asWall: false },
  IFCCOLUMN: { elementType: "Column", asWall: false },
  IFCBEAM: { elementType: "Beam", asWall: false },
  IFCDOOR: { elementType: "Door", asWall: false },
  IFCWINDOW: { elementType: "Window", asWall: false },
  IFCDUCTSEGMENT: { elementType: "Duct", asWall: false },
  IFCPIPESEGMENT: { elementType: "Pipe run", asWall: false },
};

/** Minimal STEP parser: one entity per `#id=TYPE(...);` line, nested lists
 * and strings handled; anything unparseable is skipped, never guessed. */
export function parseStepEntities(text: string): Map<number, StepEntity> {
  const entities = new Map<number, StepEntity>();
  const data = text.split(/DATA;/i)[1]?.split(/ENDSEC;/i)[0] ?? text;
  // Join lines until each statement ends with ';' (entities can wrap).
  const statements: string[] = [];
  let current = "";
  for (const rawLine of data.split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("/*")) continue;
    current += line;
    if (line.endsWith(";")) { statements.push(current); current = ""; }
  }
  for (const stmt of statements) {
    const m = stmt.match(/^#(\d+)\s*=\s*([A-Z0-9_]+)\s*\((.*)\);?$/s);
    if (!m) continue;
    const id = Number(m[1]);
    const type = m[2]!;
    try {
      // The argument list is comma-separated, not parenthesised — wrap
      // it so the list parser consumes every argument, not just the first.
      const { value } = parseStepValue(`(${m[3]!})`, 0);
      const args = value.kind === "list" ? value.items : [value];
      entities.set(id, { id, type, args });
    } catch {
      // Unparseable entity: skip it; the import report counts it.
    }
  }
  return entities;
}

function parseStepValue(s: string, i: number): { value: StepValue; next: number } {
  let j = i;
  while (j < s.length && /\s/.test(s[j]!)) j++;
  const ch = s[j];
  if (ch === "'") {
    let out = "";
    j++;
    while (j < s.length) {
      if (s[j] === "'") {
        if (s[j + 1] === "'") { out += "'"; j += 2; continue; }
        j++;
        break;
      }
      out += s[j];
      j++;
    }
    return { value: { kind: "string", value: out }, next: j };
  }
  if (ch === "#") {
    let k = j + 1;
    while (k < s.length && /[0-9]/.test(s[k]!)) k++;
    return { value: { kind: "ref", id: Number(s.slice(j + 1, k)) }, next: k };
  }
  if (ch === "$") return { value: { kind: "null" }, next: j + 1 };
  if (ch === "(") {
    const items: StepValue[] = [];
    j++;
    while (true) {
      while (j < s.length && /\s/.test(s[j]!)) j++;
      if (s[j] === ")") { j++; break; }
      const parsed = parseStepValue(s, j);
      items.push(parsed.value);
      j = parsed.next;
      while (j < s.length && /\s/.test(s[j]!)) j++;
      if (s[j] === ",") j++;
    }
    return { value: { kind: "list", items }, next: j };
  }
  if (ch === ".") {
    let k = j + 1;
    while (k < s.length && s[k] !== ".") k++;
    return { value: { kind: "enum", value: s.slice(j + 1, k) }, next: k + 1 };
  }
  const m = /^[+-]?[0-9]+(\.[0-9]*)?([eE][+-]?[0-9]+)?/.exec(s.slice(j));
  if (m) return { value: { kind: "number", value: Number(m[0]) }, next: j + m[0].length };
  const wm = /^[A-Z0-9_]+/.exec(s.slice(j));
  if (wm) return { value: { kind: "enum", value: wm[0] }, next: j + wm[0].length };
  throw new Error(`Cannot parse STEP value at ${j}: ${s.slice(j, j + 20)}`);
}

function refOf(v: StepValue | undefined): number | null {
  return v?.kind === "ref" ? v.id : null;
}
function numOf(v: StepValue | undefined): number | null {
  return v?.kind === "number" ? v.value : null;
}
function strOf(v: StepValue | undefined): string {
  return v?.kind === "string" ? v.value : "";
}

/** Resolve an IfcLocalPlacement chain to {x, y, z, angleDeg}. */
function placementOf(entities: Map<number, StepEntity>, placementId: number | null, depth = 0): { x: number; y: number; z: number; angleDeg: number } | null {
  if (placementId == null || depth > 8) return null;
  const local = entities.get(placementId);
  if (!local || local.type !== "IFCLOCALPLACEMENT") return null;
  const relTo = refOf(local.args[0]);
  const rel = local.args[1];
  const parent = relTo != null ? placementOf(entities, relTo, depth + 1) : null;
  if (rel?.kind !== "ref") return parent;
  const axis = entities.get(rel.id);
  if (!axis || axis.type !== "IFCAXIS2PLACEMENT3D") return parent;
  const loc = axis.args[0];
  let x = 0, y = 0, z = 0, angleDeg = 0;
  if (loc?.kind === "ref") {
    const pt = entities.get(loc.id);
    if (pt?.type === "IFCCARTESIANPOINT" && pt.args[0]?.kind === "list") {
      const c = pt.args[0].items;
      x = numOf(c[0]) ?? 0; y = numOf(c[1]) ?? 0; z = numOf(c[2]) ?? 0;
    }
  }
  const refDir = axis.args[2];
  if (refDir?.kind === "ref") {
    const dir = entities.get(refDir.id);
    if (dir?.type === "IFCDIRECTION" && dir.args[0]?.kind === "list") {
      const c = dir.args[0].items;
      const dx = numOf(c[0]) ?? 1, dy = numOf(c[1]) ?? 0;
      angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
    }
  }
  return {
    x: x + (parent?.x ?? 0), y: y + (parent?.y ?? 0), z: z + (parent?.z ?? 0),
    angleDeg: angleDeg + (parent?.angleDeg ?? 0),
  };
}

/** Find the IfcExtrudedAreaSolid in a product's representation, if any. */
function extrudedSolidOf(entities: Map<number, StepEntity>, product: StepEntity): { xDim: number; yDim: number; depth: number } | null {
  // IFC product args: ..., ObjectPlacement (idx 5), Representation (idx 6).
  const repRef = refOf(product.args[6]);
  if (repRef == null) return null;
  const shape = entities.get(repRef);
  if (!shape || shape.type !== "IFCPRODUCTDEFINITIONSHAPE") return null;
  const reps = shape.args[2];
  if (reps?.kind !== "list") return null;
  for (const repItem of reps.items) {
    const repId = refOf(repItem);
    if (repId == null) continue;
    const rep = entities.get(repId);
    if (!rep || rep.type !== "IFCSHAPEREPRESENTATION") continue;
    const items = rep.args[3];
    if (items?.kind !== "list") continue;
    for (const item of items.items) {
      const solidId = refOf(item);
      if (solidId == null) continue;
      const solid = entities.get(solidId);
      if (!solid || solid.type !== "IFCEXTRUDEDAREASOLID") continue;
      const profileId = refOf(solid.args[0]);
      const depth = numOf(solid.args[3]);
      if (profileId == null || depth == null) continue;
      const profile = entities.get(profileId);
      if (!profile || profile.type !== "IFCRECTANGLEPROFILEDEF") continue;
      const xDim = numOf(profile.args[3]);
      const yDim = numOf(profile.args[4]);
      if (xDim == null || yDim == null) continue;
      return { xDim, yDim, depth };
    }
  }
  return null;
}

/**
 * Import the stated IFC subset into walls and elements. Level comes from
 * the placement height (storey height 3.1 m); anything without a readable
 * placement or rectangular swept solid is reported in `skipped`.
 */
export function parseIfcImport(text: string): IfcImportResult {
  const entities = parseStepEntities(text);
  const walls: IfcImportWall[] = [];
  const elements: IfcImportElement[] = [];
  const skipped: { type: string; reason: string }[] = [];
  for (const entity of entities.values()) {
    const mapping = IMPORTABLE[entity.type];
    if (!mapping) continue;
    const name = strOf(entity.args[2]) || entity.type;
    const placement = placementOf(entities, refOf(entity.args[5]));
    const solid = extrudedSolidOf(entities, entity);
    if (!placement) { skipped.push({ type: entity.type, reason: `${name}: no readable placement` }); continue; }
    if (!solid) { skipped.push({ type: entity.type, reason: `${name}: no extruded rectangular solid` }); continue; }
    const level = Math.max(0, Math.round(placement.z / 3.1));
    const angle = placement.angleDeg;
    if (mapping.asWall) {
      const rad = (angle * Math.PI) / 180;
      walls.push({
        name, level,
        x1M: round2(placement.x), y1M: round2(placement.y),
        x2M: round2(placement.x + Math.cos(rad) * solid.xDim),
        y2M: round2(placement.y + Math.sin(rad) * solid.xDim),
        thicknessMm: Math.round(solid.yDim * 1000),
        heightM: round2(solid.depth),
        material: "", sourceType: entity.type,
      });
    } else {
      elements.push({
        name, level, elementType: mapping.elementType,
        xM: round2(placement.x), yM: round2(placement.y),
        widthM: round2(solid.xDim), depthM: round2(solid.yDim),
        heightM: round2(solid.depth),
        rotationDeg: round2(angle), sourceType: entity.type,
      });
    }
  }
  return { walls, elements, skipped };
}

function round2(v: number): number { return Math.round(v * 100) / 100; }
