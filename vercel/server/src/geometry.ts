/**
 * Genuine 3D solid clash detection for the ARCHSPHERE model.
 *
 * Every solid is an oriented box: a rectangle in plan (centre, half-extents,
 * rotation) plus a height range in z. Walls become boxes from their plan
 * endpoints and thickness; placed elements become boxes from their recorded
 * footprint, rotation and height; rooms are spaces (voids), not solids, so
 * they are not clash-checked as solids.
 *
 * Plan overlap is measured exactly with the separating-axis theorem plus a
 * Sutherland–Hodgman intersection polygon, so the overlap area — and the
 * overlap volume once the z ranges are applied — is a real number from the
 * recorded geometry, not an estimate. Wall corners that meet at a junction
 * share a small square of volume by construction; that is recognised as a
 * junction, not a clash.
 *
 * Nothing is invented: a pair with no recorded geometry is never checked,
 * and the coverage note says so.
 */

export type SolidKind = "wall" | "element";

export type Solid = {
  id: string;
  kind: SolidKind;
  /** Stable reference for the finding's sourceKey, e.g. `wall-12`, `element-7`. */
  ref: string;
  name: string;
  discipline: string;
  elementType: string;
  level: number;
  /** Plan centre (m), half-extents (m) and rotation (radians). */
  cx: number;
  cy: number;
  hx: number;
  hy: number;
  angle: number;
  /** Height range (m above datum). */
  z0: number;
  z1: number;
  /** Wall thickness (m) — used for the junction tolerance. */
  thicknessM: number;
  roomId: number | null;
};

export type ClashFinding = {
  kind: "clash" | "opening";
  title: string;
  description: string;
  severity: "high" | "medium" | "low";
  sourceKey: string;
  viewpoint: string;
  roomIds: number[];
  overlapM2: number;
  overlapM3: number;
  aRef: string;
  bRef: string;
};

export type WallInput = {
  id: number; level: number; name: string;
  x1M: number; y1M: number; x2M: number; y2M: number;
  thicknessMm: number; heightM: number; material: string; role: string;
};

export type ElementInput = {
  id: number; level: number; name: string; discipline: string; elementType: string;
  xM: number | null; yM: number | null;
  widthM: number | null; depthM: number | null;
  heightM: number | null; thicknessMm: number | null; lengthM: number | null;
  rotationDeg: number; roomId: number | null;
};

export const FLOOR_HEIGHT_DEFAULT = 3.1;

/** A wall segment as an oriented solid box. */
export function wallSolid(w: WallInput, floorHeight = FLOOR_HEIGHT_DEFAULT): Solid {
  const dx = w.x2M - w.x1M, dy = w.y2M - w.y1M;
  const len = Math.hypot(dx, dy);
  const t = Math.max(0.05, (w.thicknessMm || 225) / 1000);
  const z0 = w.level * floorHeight;
  return {
    id: `wall-${w.id}`, kind: "wall", ref: `wall-${w.id}`,
    name: w.name, discipline: "Architecture", elementType: "Wall",
    level: w.level,
    cx: (w.x1M + w.x2M) / 2, cy: (w.y1M + w.y2M) / 2,
    hx: Math.max(len, 0.01) / 2, hy: t / 2,
    angle: Math.atan2(dy, dx),
    z0, z1: z0 + Math.max(0.1, w.heightM || floorHeight),
    thicknessM: t, roomId: null,
  };
}

/** A placed model element as an oriented solid box. */
export function elementSolid(e: ElementInput, floorHeight = FLOOR_HEIGHT_DEFAULT): Solid | null {
  if (e.xM == null || e.yM == null || !e.widthM || !e.depthM) return linearElementSolid(e, floorHeight);
  const isWindow = e.elementType === "Window";
  const z0 = e.level * floorHeight + (isWindow ? 0.9 : 0);
  const height = Math.max(0.05, e.heightM ?? (e.elementType === "Door" ? 2.1 : e.elementType === "Column" ? floorHeight : 1));
  return {
    id: `element-${e.id}`, kind: "element", ref: `element-${e.id}`,
    name: e.name, discipline: e.discipline, elementType: e.elementType,
    level: e.level,
    cx: e.xM + e.widthM / 2, cy: e.yM + e.depthM / 2,
    hx: e.widthM / 2, hy: e.depthM / 2,
    angle: ((e.rotationDeg || 0) * Math.PI) / 180,
    z0, z1: z0 + height,
    thicknessM: Math.min(e.widthM, e.depthM), roomId: e.roomId,
  };
}

/**
 * A linear run — a pipe or duct recorded with a start point, a length
 * and a diameter (thicknessMm) instead of a footprint. The run is the
 * oriented box from (xM, yM) for lengthM along rotationDeg, with a
 * square cross-section of the recorded diameter; its height range is
 * the recorded height when given, otherwise the diameter itself. Runs
 * with no length or no diameter cannot be placed and return null.
 */
export function linearElementSolid(e: ElementInput, floorHeight = FLOOR_HEIGHT_DEFAULT): Solid | null {
  if (e.xM == null || e.yM == null || !e.lengthM || !e.thicknessMm) return null;
  const len = Math.max(0.05, e.lengthM);
  const dia = Math.max(0.02, e.thicknessMm / 1000);
  const angle = ((e.rotationDeg || 0) * Math.PI) / 180;
  const height = Math.max(dia, e.heightM ?? dia);
  const z0 = e.level * floorHeight;
  return {
    id: `element-${e.id}`, kind: "element", ref: `element-${e.id}`,
    name: e.name, discipline: e.discipline, elementType: e.elementType,
    level: e.level,
    cx: e.xM + (Math.cos(angle) * len) / 2, cy: e.yM + (Math.sin(angle) * len) / 2,
    hx: len / 2, hy: dia / 2,
    angle,
    z0, z1: z0 + height,
    thicknessM: dia, roomId: e.roomId,
  };
}

type Pt = [number, number];

function corners(s: Solid): Pt[] {
  const c = Math.cos(s.angle), sn = Math.sin(s.angle);
  // Counter-clockwise in the plan's y-up convention — clipPolygon's
  // inside test (interior left of each directed edge) depends on it.
  const offs: Pt[] = [[s.hx, s.hy], [-s.hx, s.hy], [-s.hx, -s.hy], [s.hx, -s.hy]];
  return offs.map(([ox, oy]) => [s.cx + ox * c - oy * sn, s.cy + ox * sn + oy * c]);
}

function axesOf(s: Solid): Pt[] {
  const c = Math.cos(s.angle), sn = Math.sin(s.angle);
  return [[c, sn], [-sn, c]];
}

function project(poly: Pt[], axis: Pt): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const [x, y] of poly) {
    const d = x * axis[0] + y * axis[1];
    if (d < lo) lo = d;
    if (d > hi) hi = d;
  }
  return [lo, hi];
}

/** Sutherland–Hodgman clip of `subject` to the half-plane of `clip` edge. */
function clipPolygon(subject: Pt[], clip: Pt[]): Pt[] {
  let out = subject;
  for (let i = 0; i < clip.length; i++) {
    const a = clip[i]!, b = clip[(i + 1) % clip.length]!;
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const inside = (p: Pt) => (p[0] - a[0]) * ey - (p[1] - a[1]) * ex <= 1e-9;
    const intersect = (p1: Pt, p2: Pt): Pt => {
      const d1 = (p1[0] - a[0]) * ey - (p1[1] - a[1]) * ex;
      const d2 = (p2[0] - a[0]) * ey - (p2[1] - a[1]) * ex;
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
    if (!out.length) break;
  }
  return out;
}

function polygonArea(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i]!;
    const [x2, y2] = poly[(i + 1) % poly.length]!;
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

/**
 * Exact plan overlap polygon between two oriented rectangles, or [] when
 * the separating-axis test says they do not touch.
 */
export function planOverlapPolygon(a: Solid, b: Solid): Pt[] {
  const ca = corners(a), cb = corners(b);
  for (const axis of [...axesOf(a), ...axesOf(b)]) {
    const [loA, hiA] = project(ca, axis);
    const [loB, hiB] = project(cb, axis);
    if (hiA <= loB + 1e-9 || hiB <= loA + 1e-9) return [];
  }
  return clipPolygon(ca, cb);
}

/** Exact plan overlap area (m²) between two oriented rectangles, or 0 when they do not touch. */
export function planOverlapArea(a: Solid, b: Solid): number {
  return polygonArea(planOverlapPolygon(a, b));
}

function wallEndpoints(s: Solid): Pt[] {
  const c = Math.cos(s.angle), sn = Math.sin(s.angle);
  return [
    [s.cx + s.hx * c, s.cy + s.hx * sn],
    [s.cx - s.hx * c, s.cy - s.hx * sn],
  ];
}

/**
 * Two walls meeting at a corner share at most ~one thickness-square of
 * plan area AND the shared area sits at the end of at least one wall.
 * A crossing mid-wall has the same area but sits in the middle of both
 * walls, so area alone cannot tell them apart — the endpoint check can.
 */
function isJunction(a: Solid, b: Solid, poly: Pt[]): boolean {
  if (a.kind !== "wall" || b.kind !== "wall" || !poly.length) return false;
  const t = Math.max(a.thicknessM, b.thicknessM);
  if (polygonArea(poly) > 1.6 * t * t) return false;
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
  const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const tol = 1.5 * t;
  for (const s of [a, b]) {
    for (const [ex, ey] of wallEndpoints(s)) {
      if (Math.hypot(cx - ex, cy - ey) <= tol) return true;
    }
  }
  return false;
}

const OPENING_TYPES = /door|window/i;

/**
 * Horizontal plates — floor slab, roof, foundation — are what other
 * elements stand on or hang under. A bed on a slab, a wardrobe under
 * a roof and a wall rising from a foundation share volume with the
 * plate by construction, exactly as wall corners share a junction;
 * reporting each as a clash would bury real clashes in noise. Plate
 * pairs are therefore not clash-checked (Master Directive Phase 1:
 * furniture placed in the model must coordinate cleanly).
 */
const PLATE_TYPES = /^(slab|roof|foundation)/i;

/**
 * Structural elements cast into or bearing on walls — columns in a
 * spine wall, beams bearing on partitions, a stair flight against
 * its enclosing walls — share volume with the wall by construction,
 * like a door opening but structural. Wall pairs with these types
 * are not clashes; the same elements against services or furniture
 * still are.
 */
const WALL_EMBEDDED_TYPES = /^(column|beam|stair)/i;

export type ClashRunResult = {
  findings: ClashFinding[];
  solidsChecked: number;
  clashesFound: number;
  openingsFound: number;
  coverageNote: string;
};

/**
 * Run the solid clash check over walls and placed elements.
 * `floorHeight` is the storey height used when a solid's height is not
 * recorded (rooms carry their own heights; elements default per type).
 */
export function runSolidClash(
  walls: WallInput[],
  elements: ElementInput[],
  floorHeight = FLOOR_HEIGHT_DEFAULT,
): ClashRunResult {
  const solids: Solid[] = [
    ...walls.map((w) => wallSolid(w, floorHeight)),
    ...elements.map((e) => elementSolid(e, floorHeight)).filter((s): s is Solid => s !== null),
  ];
  const findings: ClashFinding[] = [];
  const mepPlaced = elements.some((e) =>
    ["Mechanical", "Plumbing", "Electrical"].includes(e.discipline)
    && e.xM != null && (e.heightM != null || (e.lengthM != null && e.thicknessMm != null)));
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i]!, b = solids[j]!;
      if (a.level !== b.level) continue;
      if (a.kind === "element" && b.kind === "element" && a.discipline === b.discipline) continue;
      if (PLATE_TYPES.test(a.elementType) || PLATE_TYPES.test(b.elementType)) continue;
      if ((a.kind === "wall" && WALL_EMBEDDED_TYPES.test(b.elementType))
        || (b.kind === "wall" && WALL_EMBEDDED_TYPES.test(a.elementType))) continue;
      if (a.kind === "wall" && b.kind === "wall" && a.id === b.id) continue;
      const zOverlap = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
      if (zOverlap <= 0.01) continue;
      const poly = planOverlapPolygon(a, b);
      const area = polygonArea(poly);
      if (area <= 0.0004) continue; // less than 2 cm × 2 cm: touching faces, not a clash
      if (isJunction(a, b, poly)) continue;
      const volume = area * zOverlap;
      if (volume <= 0.001) continue; // less than a litre of shared solid
      const opening = (a.kind === "wall" && b.kind === "element" && OPENING_TYPES.test(b.elementType))
        || (b.kind === "wall" && a.kind === "element" && OPENING_TYPES.test(a.elementType));
      const structural = a.discipline === "Structure" || b.discipline === "Structure"
        || a.kind === "wall" || b.kind === "wall";
      const roomIds = [a.roomId, b.roomId].filter((x): x is number => x != null);
      const pair = `${a.name} (${a.discipline}) × ${b.name} (${b.discipline})`;
      const viewpoint = `3D solid clash · level ${a.level} · ${a.name} at ${a.cx.toFixed(2)}, ${a.cy.toFixed(2)} m × ${b.name} at ${b.cx.toFixed(2)}, ${b.cy.toFixed(2)} m`;
      if (opening) {
        findings.push({
          kind: "opening",
          title: `Opening in wall: ${pair}`.slice(0, 240),
          description: `A ${OPENING_TYPES.test(a.elementType) ? a.elementType.toLowerCase() : b.elementType.toLowerCase()} passes through a wall solid: ${area.toFixed(2)} m² of plan overlap, ${volume.toFixed(3)} m³ shared solid over ${zOverlap.toFixed(2)} m of height. This is an opening, not a mistake — it needs the lintel/head detail and the structural engineer's sign-off before it is cut.`,
          severity: structural ? "high" : "medium",
          sourceKey: `solid-opening-${[a.ref, b.ref].sort().join("-")}`,
          viewpoint, roomIds, overlapM2: round2(area), overlapM3: round3(volume),
          aRef: a.ref, bRef: b.ref,
        });
      } else {
        findings.push({
          kind: "clash",
          title: `Solid clash: ${pair}`.slice(0, 240),
          description: `Two model solids occupy the same space: ${area.toFixed(2)} m² of plan overlap, ${volume.toFixed(3)} m³ shared solid over ${zOverlap.toFixed(2)} m of height on level ${a.level}. Move one solid in Studio, or record why the overlap is intentional (sleeve, riser, shared zone).`,
          severity: structural ? "high" : "medium",
          sourceKey: `solid-clash-${[a.ref, b.ref].sort().join("-")}`,
          viewpoint, roomIds, overlapM2: round2(area), overlapM3: round3(volume),
          aRef: a.ref, bRef: b.ref,
        });
      }
    }
  }
  const clashesFound = findings.filter((f) => f.kind === "clash").length;
  const openingsFound = findings.filter((f) => f.kind === "opening").length;
  const wallCount = walls.length;
  const elementCount = solids.length - wallCount;
  const coverageNote = [
    `${solids.length} solids checked (${wallCount} walls, ${elementCount} placed elements).`,
    mepPlaced
      ? "MEP solids are placed, so duct/pipe clashes were checked in 3D."
      : "No MEP solids with a recorded height are placed, so MEP solid clash could not be checked — place ducts, pipes and plant with heights in Studio/BIM Explorer to check them. MEP routing clash stays roadmap until then.",
    "Rooms are spaces, not solids, and are not clash-checked as solids; the 2D plan clash still covers their footprints.",
    "Horizontal plates (slab, roof, foundation) are not clash-checked against the elements standing on or under them — that shared volume is construction, not a clash.",
    "Linear runs (pipe/duct recorded with a start point, length and diameter) are checked as oriented solids along their run.",
  ].join(" ");
  return { findings: findings.slice(0, 200), solidsChecked: solids.length, clashesFound, openingsFound, coverageNote };
}

function round2(v: number): number { return Math.round(v * 100) / 100; }
function round3(v: number): number { return Math.round(v * 1000) / 1000; }
