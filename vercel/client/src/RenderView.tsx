/**
 * Shaded 3D rendering of the real ARCHSPHERE model — WebGL, no library.
 *
 * Builds boxes from the recorded rooms, drawn walls and placed elements
 * (nothing invented) and shades them with a Phong material model plus
 * procedural surface texture in the fragment shader: roof tile courses,
 * plaster grain, wood grain and door planks, marble veining, concrete
 * speckle, paver joints, patchy grass and reflective glass are drawn
 * from the material each element actually records. A sky backdrop
 * (gradient, sun glow, procedural clouds, stars at night), soft-edged
 * projected shadows and height-based ambient occlusion give the light
 * its depth; trees are tiered canopies, not green boxes. Three light modes —
 * Day (the project's real solar position for the chosen date/time),
 * Dusk (low warm sun, windows glowing) and Night (moonlight, lit
 * windows) — drive the sun, sky, shadows and window glow together.
 * The default camera faces the entrance facade at a low hero angle.
 *
 * What is still stylised, not photoreal: textures are procedural, not
 * photographed; there is no bounced light between surfaces; shadows
 * are projected shapes with a soft edge; trees are tiered masses.
 * That is recorded in the render panel, not hidden.
 *
 * Master Directive Phase 4 — Visualisation (2026-12-28): improved
 * procedural materials (brick courses, ashlar stone, tile grid,
 * brushed metal), realistic lighting (interior warm fill so dusk
 * windows show furnished rooms through the glass, not flat light
 * panels; pool/water fresnel reflection with sun glint and warm
 * window-light streaks when a pool is modelled), exterior and
 * interior scene presets, day/dusk/night scenes, a true 3D exploded
 * view (roof as its own lifted layer, first floor lifted, dashed
 * vertical guides), architectural presentation tools (scene presets,
 * presentation-board PNG export, queue-this-scene into the render
 * queue) and, for the Complete Test House, the five offline Blender
 * Cycles renders as a labelled model-based gallery. The hero picture
 * is NOT swapped for a new render on a sandbox claim — Fatai's phone
 * check decides. Model-based rendering, AI-enhanced imagery and
 * concept/reference inspiration are labelled as three different
 * things; no AI image is presented as a render of the model.
 *
 * Three ways to look: Orbit, Walkthrough (eye height, move room to
 * room) and a guided tour (a slow camera path with captions — an
 * interactive in-app tour, not a rendered video file and never
 * labelled as one). "Make a beautiful
 * picture" renders the real model at 2048px in the chosen light,
 * downloads the PNG and records it as a saved Studio view. Every
 * picture is a visualisation of the design — never a photograph of a
 * real built house and never approved construction work.
 *
 * What it is not: path-traced photoreal rendering. That needs an
 * external engine (Blender Cycles, Twinmotion, Chaos) — the OBJ export
 * is the honest integration point, and the panel says so.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { solarPosition, sunLabel } from "./solar";
import type { Detail } from "./analysis";
import { downloadFile, slugName, useTools, type Element } from "./tools";
import { FIELDS } from "./ui";
// VERCEL PORT ONLY: the render gallery images travel as base64 data
// URIs from ./render-images instead of binary .webp imports, because
// the GitHub snapshot push accepts UTF-8 text only.
import { testHouseDay, testHouseDusk, phase4ExteriorMidday, phase4ExteriorDusk, phase4LivingMidday, phase4LivingDusk, phase4KitchenMidday, v6ExteriorMidday, v6ExteriorDusk, v6LivingMidday, v6LivingDusk, v6KitchenMidday, v6BedroomMidday } from "./render-images";
/** Photoreal v6 (2026-12-28): six Blender Cycles renders of the Test
    House model, 1920×1080, 128 samples — the new gallery set. The
    hero picture (test-house-day.webp) is NOT swapped here; that needs
    Fatai's explicit approval. */

export type LightMode = "day" | "dusk" | "night";
type CamMode = "orbit" | "walk" | "tour";
type V3 = [number, number, number];

/** Procedural material ids read by the fragment shader. */
const MAT = { plain: 0, wood: 1, glass: 2, marble: 3, concrete: 4, metal: 5, carpet: 6, water: 7, grass: 8, roof: 9, paver: 10, brick: 11, stone: 12, tile: 13 } as const;

type Box = {
  name: string;
  corners: V3[];
  color: V3;
  roughness: number;
  mat: number;
  alpha: number;
  /** Landscape/site geometry: drawn, but left out of the camera framing bounds. */
  site?: boolean;
  /** The model element this box is a part of, when it is one — window
      frames and glazing are drawn from an element but named after the
      opening, so the name alone cannot find the element back. */
  elementId?: number;
};

const FINISH_MATERIAL: { match: RegExp; color: V3; roughness: number; mat: number }[] = [
  /* Phase 5 LIVE alternative colours and named finishes first, so
     "Paint (deep blue)" and "Terracotta clay tiles" shade as chosen,
     not as generic paint or tile. */
  { match: /deep blue|navy/i, color: [0.10, 0.20, 0.42], roughness: 0.8, mat: MAT.plain },
  { match: /sky blue|light blue/i, color: [0.55, 0.72, 0.88], roughness: 0.8, mat: MAT.plain },
  { match: /terracotta|clay tile/i, color: [0.62, 0.33, 0.23], roughness: 0.85, mat: MAT.tile },
  { match: /charcoal/i, color: [0.17, 0.18, 0.20], roughness: 0.6, mat: MAT.metal },
  { match: /sand|cream/i, color: [0.88, 0.80, 0.65], roughness: 0.85, mat: MAT.plain },
  { match: /sage|olive green/i, color: [0.52, 0.60, 0.47], roughness: 0.85, mat: MAT.plain },
  { match: /warm white|bright white/i, color: [0.96, 0.95, 0.92], roughness: 0.8, mat: MAT.plain },
  { match: /soft grey|soft gray|light grey|light gray/i, color: [0.72, 0.74, 0.76], roughness: 0.8, mat: MAT.plain },
  { match: /marble|terrazzo/i, color: [0.82, 0.84, 0.86], roughness: 0.25, mat: MAT.marble },
  { match: /granite/i, color: [0.32, 0.32, 0.34], roughness: 0.3, mat: MAT.marble },
  { match: /stone/i, color: [0.72, 0.7, 0.64], roughness: 0.85, mat: MAT.stone },
  { match: /brick/i, color: [0.62, 0.32, 0.24], roughness: 0.9, mat: MAT.brick },
  { match: /tile/i, color: [0.74, 0.78, 0.8], roughness: 0.35, mat: MAT.tile },
  { match: /timber|wood|parquet|laminate|oak/i, color: [0.66, 0.47, 0.29], roughness: 0.6, mat: MAT.wood },
  { match: /concrete|cement|screed/i, color: [0.6, 0.6, 0.58], roughness: 0.9, mat: MAT.concrete },
  { match: /glass|glaz/i, color: [0.55, 0.78, 0.85], roughness: 0.12, mat: MAT.glass },
  { match: /paint|plaster|render/i, color: [0.88, 0.85, 0.79], roughness: 0.85, mat: MAT.plain },
  { match: /carpet|fabric/i, color: [0.45, 0.42, 0.5], roughness: 1, mat: MAT.carpet },
  { match: /metal|steel|aluminium|aluminum/i, color: [0.7, 0.72, 0.74], roughness: 0.3, mat: MAT.metal },
  { match: /roofing|zinc|sheet/i, color: [0.22, 0.25, 0.3], roughness: 0.55, mat: MAT.metal },
];

/** Advanced material system (ARCHSPHERE Render): the named materials the
    renderer understands, with roughness / reflection / transparency
    carried by the shader. Changing an element's material in the 3D view
    re-shades it at once — the material is the record, not a paint layer. */
export const MATERIAL_OPTIONS = [
  "Concrete", "Stone", "Marble", "Granite", "Timber", "Glass",
  "Aluminium", "Steel", "Tile", "Paint", "Fabric", "Brick", "Plaster", "Roofing sheet",
] as const;

function materialFinish(material: string): { color: V3; roughness: number; mat: number } | null {
  if (!material) return null;
  for (const m of FINISH_MATERIAL) if (m.match.test(material)) return m;
  return null;
}

/** A wall's recorded finish, when one is actually recorded. Bare
    structure words (blockwork, concrete block) are not a finish, so
    the default elevation treatment stays until a finish is chosen. */
function wallFinish(material: string): { color: V3; roughness: number; mat: number } | null {
  if (!material || /blockwork|concrete block|sandcrete/i.test(material)) return null;
  return materialFinish(material);
}

/** Plastered external walls, warm white — the house reads as a house. */
const PLASTER: V3 = [0.93, 0.92, 0.88];
/** Pitched roof: dark blue-grey, clearly different from walls and glass. */
const ROOF_COLOUR: V3 = [0.22, 0.25, 0.3];
const FRAME_WHITE: V3 = [0.13, 0.13, 0.14]; // STYLARC lesson 2026-12-28: dark slim aluminium frames, not white — glass reads as glass, frames disappear against the stone/timber
const WOOD_DOOR: V3 = [0.42, 0.3, 0.18];

/** Axis-aligned box, corners in the order boxCorners/FACES expect. */
function aabb(name: string, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number,
  color: V3, roughness = 0.85, mat: number = MAT.plain, alpha = 1, site = false, elementId?: number): Box {
  return {
    name,
    corners: [
      [x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0],
      [x1, y1, z1], [x1, y0, z1], [x0, y0, z1], [x0, y1, z1],
    ],
    color, roughness, mat, alpha, site, elementId,
  };
}

/** Eight corners in boxCorners order: bottom four, then top four.
    Used for sloped and wedge shapes (roof slabs, gable ends, stair mass)
    that an axis-aligned box cannot describe. */
function hex(name: string, bottom: V3[], top: V3[], color: V3, roughness = 0.85, mat: number = MAT.plain, alpha = 1): Box {
  return { name, corners: [...bottom, ...top], color, roughness, mat, alpha };
}

function boxCorners(cx: number, cy: number, hx: number, hy: number, angle: number, z0: number, z1: number): V3[] {
  const c = Math.cos(angle), s = Math.sin(angle);
  const pts: V3[] = [];
  for (const z of [z0, z1])
    for (const [ox, oy] of [[hx, hy], [hx, -hy], [-hx, -hy], [-hx, hy]] as [number, number][])
      pts.push([cx + ox * c - oy * s, cy + ox * s + oy * c, z]);
  return pts;
}

/** Finish-based material for a floor — never the old room-colour
    fallback, which painted whole rooms pink. */
function floorFinish(finish: string, kind: string): { color: V3; roughness: number; mat: number } {
  if (/pool/i.test(kind)) return { color: [0.15, 0.55, 0.75], roughness: 0.1, mat: MAT.water };
  if (/garden|yard|courtyard/i.test(kind)) return { color: [0.35, 0.55, 0.3], roughness: 1, mat: MAT.grass };
  for (const m of FINISH_MATERIAL) if (m.match.test(`${finish} ${kind}`)) return m;
  return { color: [0.85, 0.82, 0.76], roughness: 0.85, mat: MAT.plain };
}

type Opening = {
  a: number; b: number; sill: number; head: number;
  kind: "window" | "door"; name: string; glassDoor?: boolean;
  /** The model element this opening comes from, when one was recorded. */
  elementId?: number;
  /** Recorded frame material/design (Phase 5 window design changes). */
  frameMaterial?: string;
};

/** Window frame colour from the recorded design: dark aluminium by
    default, timber / white uPVC / bronze / steel when so recorded. */
function frameColour(material: string | undefined): V3 {
  const m = material ?? "";
  if (/timber|wood/i.test(m)) return [0.42, 0.30, 0.18];
  if (/white|upvc/i.test(m)) return [0.93, 0.94, 0.95];
  if (/bronze/i.test(m)) return [0.45, 0.32, 0.20];
  if (/steel/i.test(m) && !/aluminium|aluminum/i.test(m)) return [0.45, 0.47, 0.50];
  return FRAME_WHITE;
}

/** Split one axis-aligned wall around its openings: solid runs plus the
    sill below and the header above each opening. */
function splitWall(boxes: Box[], name: string, x0: number, y0: number, x1: number, y1: number,
  thick: number, z0: number, z1: number, openings: Opening[], wallColor: V3 = PLASTER, wallMat: number = MAT.plain) {
  const horiz = y0 === y1;
  const start = horiz ? Math.min(x0, x1) : Math.min(y0, y1);
  const end = horiz ? Math.max(x0, x1) : Math.max(y0, y1);
  const fixed = horiz ? y0 : x0;
  const seg = (a: number, b: number, za: number, zb: number) => {
    if (b - a < 0.02 || zb - za < 0.02) return;
    if (horiz) boxes.push(aabb(`${name} ${a.toFixed(1)}–${b.toFixed(1)} m`, a, fixed - thick / 2, za, b, fixed + thick / 2, zb, wallColor, 0.9, wallMat));
    else boxes.push(aabb(`${name} ${a.toFixed(1)}–${b.toFixed(1)} m`, fixed - thick / 2, a, za, fixed + thick / 2, b, zb, wallColor, 0.9, wallMat));
  };
  let cur = start;
  for (const o of [...openings].sort((p, q) => p.a - q.a)) {
    seg(cur, o.a, z0, z1);
    seg(o.a, o.b, z0, o.sill);
    seg(o.a, o.b, o.head, z1);
    cur = Math.max(cur, o.b);
  }
  seg(cur, end, z0, z1);
}

/** A window set into a wall plane: glass, white frame, projecting sill.
    The head and sill rails fit BETWEEN the side jambs (and the mullion
    between the rails) so no two frame boxes share a coplanar face at
    the corners — overlapping frame boxes z-fought in Cycles and read
    as black squares at every window corner. */
function windowInWall(boxes: Box[], name: string, wallY: number, a: number, b: number, sill: number, head: number, elementId?: number, frameMaterial?: string) {
  const frame = frameColour(frameMaterial);
  const fd = 0.26; // frame depth, slightly proud of both wall faces
  const fw = 0.08;
  boxes.push(aabb(`${name} glazing`, a + 0.05, wallY - 0.06, sill + 0.05, b - 0.05, wallY + 0.06, head - 0.05,
    [0.38, 0.48, 0.55], 0.08, MAT.glass, 0.5, false, elementId));
  boxes.push(aabb(`${name} frame left`, a, wallY - fd / 2, sill, a + fw, wallY + fd / 2, head, frame, 0.7, MAT.plain, 1, false, elementId));
  boxes.push(aabb(`${name} frame right`, b - fw, wallY - fd / 2, sill, b, wallY + fd / 2, head, frame, 0.7, MAT.plain, 1, false, elementId));
  boxes.push(aabb(`${name} frame head`, a + fw, wallY - fd / 2, head - fw, b - fw, wallY + fd / 2, head, frame, 0.7, MAT.plain, 1, false, elementId));
  boxes.push(aabb(`${name} frame sill`, a + fw, wallY - fd / 2, sill, b - fw, wallY + fd / 2, sill + fw, frame, 0.7, MAT.plain, 1, false, elementId));
  if (b - a > 1.6) boxes.push(aabb(`${name} mullion`, (a + b) / 2 - 0.03, wallY - fd / 2, sill + fw, (a + b) / 2 + 0.03, wallY + fd / 2, head - fw, frame, 0.7, MAT.plain, 1, false, elementId));
  boxes.push(aabb(`${name} sill`, a - 0.1, wallY - 0.1, sill - 0.06, b + 0.1, wallY + 0.1, sill, frame, 0.7, MAT.plain, 1, false, elementId));
}

/** A window set into a side wall (fixed x, opening along y). */
function windowInWallSide(boxes: Box[], name: string, wallX: number, a: number, b: number, sill: number, head: number, elementId?: number, frameMaterial?: string) {
  const frame = frameColour(frameMaterial);
  const fd = 0.26; // frame depth, slightly proud of both wall faces
  const fw = 0.08;
  boxes.push(aabb(`${name} glazing`, wallX - 0.06, a + 0.05, sill + 0.05, wallX + 0.06, b - 0.05, head - 0.05,
    [0.38, 0.48, 0.55], 0.08, MAT.glass, 0.5, false, elementId));
  boxes.push(aabb(`${name} frame left`, wallX - fd / 2, a, sill, wallX + fd / 2, a + fw, head, frame, 0.7, MAT.plain, 1, false, elementId));
  boxes.push(aabb(`${name} frame right`, wallX - fd / 2, b - fw, sill, wallX + fd / 2, b, head, frame, 0.7, MAT.plain, 1, false, elementId));
  boxes.push(aabb(`${name} frame head`, wallX - fd / 2, a + fw, head - fw, wallX + fd / 2, b - fw, head, frame, 0.7, MAT.plain, 1, false, elementId));
  boxes.push(aabb(`${name} frame sill`, wallX - fd / 2, a + fw, sill, wallX + fd / 2, b - fw, sill + fw, frame, 0.7, MAT.plain, 1, false, elementId));
  boxes.push(aabb(`${name} sill`, wallX - 0.1, a - 0.1, sill - 0.06, wallX + 0.1, b + 0.1, sill, frame, 0.7, MAT.plain, 1, false, elementId));
}

/** A door set into a wall plane: leaf (wood, or glass for a balcony door), white frame, handle. */
function doorInWall(boxes: Box[], name: string, wallY: number, a: number, b: number, z0: number, height: number, glass = false, elementId?: number) {
  const fd = 0.26;
  const fw = 0.08;
  if (glass) {
    boxes.push(aabb(`${name} glazing`, a + 0.05, wallY - 0.06, z0 + 0.05, b - 0.05, wallY + 0.06, z0 + height - 0.05,
      [0.38, 0.48, 0.55], 0.08, MAT.glass, 0.5, false, elementId));
  } else {
    boxes.push(aabb(`${name} leaf`, a + 0.05, wallY - 0.06, z0 + 0.05, b - 0.05, wallY + 0.06, z0 + height - 0.05,
      WOOD_DOOR, 0.6, MAT.wood, 1, false, elementId));
    boxes.push(aabb(`${name} handle`, b - 0.3, wallY + 0.06, z0 + 1.0, b - 0.22, wallY + 0.12, z0 + 1.08,
      [0.15, 0.15, 0.16], 0.4, MAT.metal, 1, false, elementId));
  }
  boxes.push(aabb(`${name} frame left`, a, wallY - fd / 2, z0, a + fw, wallY + fd / 2, z0 + height, FRAME_WHITE, 0.7, MAT.plain, 1, false, elementId));
  boxes.push(aabb(`${name} frame right`, b - fw, wallY - fd / 2, z0, b, wallY + fd / 2, z0 + height, FRAME_WHITE, 0.7, MAT.plain, 1, false, elementId));
  boxes.push(aabb(`${name} frame head`, a + fw, wallY - fd / 2, z0 + height - fw, b - fw, wallY + fd / 2, z0 + height, FRAME_WHITE, 0.7, MAT.plain, 1, false, elementId));
}

/** Master Directive Phase 2 — Complete Architectural Design.
    Placed furniture and landscape elements are modelled as shaped
    parts (a bed is frame + mattress + bedding + pillows + headboard,
    a sofa is base + back + arms + cushions), built from the element's
    recorded position, size, rotation and material — so living rooms,
    kitchens and bedrooms read as furnished rooms in 3D and in the
    walkthrough, not as empty rooms with generic blocks. Landscape
    types (pool, pond, pergola, planting, path lights, outdoor
    kitchen/dining) are optional modelled elements: they appear only
    when someone adds them to the project, never by default. */
export const FURNITURE_TYPES = new Set([
  "Bed", "Sofa", "Table", "Wardrobe", "Kitchen counter", "WC", "Bath", "Basin", "Shower", "Chair",
]);
export const LANDSCAPE_TYPES = new Set([
  "Pool", "Pond", "Pergola", "Planting", "Path light", "Outdoor kitchen", "Outdoor dining",
]);

/** Furniture placed in a room: by recorded room link, or by plan
    position inside the room when no link was recorded. */
export function furnitureInRoom(_data: Detail, elements: Element[], room: Detail["rooms"][number]): Element[] {
  return elements.filter((e) => FURNITURE_TYPES.has(e.elementType) && e.level === room.floor && (
    e.roomId === room.id ||
    (e.roomId == null && e.xM != null && e.yM != null &&
      e.xM >= room.x - 0.01 && e.yM >= room.y - 0.01 &&
      e.xM + (e.widthM ?? 0) <= room.x + room.width + 0.01 &&
      e.yM + (e.depthM ?? 0) <= room.y + room.length + 0.01)
  ));
}

/** Ceiling height shown for a room: its recorded height, else the
    model's floor-to-floor height. */
export function ceilingHeightM(room: Detail["rooms"][number]): number {
  return room.heightM && room.heightM > 0 ? room.heightM : 3.1;
}

type PartFn = (part: string, lx: number, ly: number, lw: number, ld: number,
  z0: number, z1: number, color: V3, roughness?: number, mat?: number, alpha?: number) => void;

/** Part builder in the element's own plan frame: lx/ly from its
    recorded corner, rotated with the element around its centre.
    `origin` lets the caller clamp furniture inside the shell. */
function partBuilder(boxes: Box[], el: Element, origin: { x: number; y: number }, zBase: number, site = false): PartFn {
  const w = el.widthM ?? 0.6, d = el.depthM ?? 0.6;
  const rot = ((el.rotationDeg || 0) * Math.PI) / 180;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  return (part, lx, ly, lw, ld, z0, z1, color, roughness = 0.8, mat = MAT.plain, alpha = 1) => {
    if (lw < 0.02 || ld < 0.02 || z1 - z0 < 0.015) return;
    const ox = lx + lw / 2 - w / 2, oy = ly + ld / 2 - d / 2;
    const cx = origin.x + w / 2 + ox * cos - oy * sin;
    const cy = origin.y + d / 2 + ox * sin + oy * cos;
    boxes.push({
      name: `${el.name} — ${part}`,
      corners: boxCorners(cx, cy, lw / 2, ld / 2, rot, zBase + z0, zBase + z1),
      color, roughness, mat, alpha, site, elementId: el.id,
    });
  };
}

const shade = (c: V3, f: number): V3 => [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)];
const CERAMIC: V3 = [0.94, 0.95, 0.96];
const LINEN: V3 = [0.93, 0.92, 0.89];
const DUVET: V3 = [0.55, 0.62, 0.72];

function furnitureBoxes(boxes: Box[], el: Element, origin: { x: number; y: number }, zBase: number) {
  const w = el.widthM ?? 0.6, d = el.depthM ?? 0.6;
  const h = Math.max(0.3, el.heightM ?? 0.8);
  const mf = materialFinish(el.material);
  const base: V3 = mf?.color ?? [0.6, 0.55, 0.5];
  const baseMat = mf?.mat ?? MAT.plain;
  const baseRough = mf?.roughness ?? 0.8;
  const P = partBuilder(boxes, el, origin, zBase);
  switch (el.elementType) {
    case "Bed": {
      P("frame", 0, 0, w, d, 0.04, 0.32, shade(base, 0.8), 0.65, MAT.wood);
      P("headboard", 0, 0, w, 0.09, 0, Math.max(h, 0.95), shade(base, 0.9), 0.8, baseMat);
      P("mattress", 0.05, 0.1, w - 0.1, d - 0.14, 0.32, 0.52, LINEN, 0.95, MAT.carpet);
      P("duvet", 0.04, d * 0.34, w - 0.08, d * 0.62, 0.52, 0.6, DUVET, 1, MAT.carpet);
      const pw = Math.min(0.62, (w - 0.24) / 2);
      P("pillow left", 0.1, 0.16, pw, 0.4, 0.52, 0.64, [0.97, 0.96, 0.94], 1, MAT.carpet);
      if (w > 1.1) P("pillow right", w - 0.1 - pw, 0.16, pw, 0.4, 0.52, 0.64, [0.97, 0.96, 0.94], 1, MAT.carpet);
      break;
    }
    case "Sofa": {
      P("base", 0, 0, w, d, 0.1, 0.42, base, 1, MAT.carpet);
      P("back", 0, 0, w, 0.22, 0.42, h, shade(base, 0.92), 1, MAT.carpet);
      P("arm left", 0, 0, 0.18, d, 0.42, Math.min(h, 0.68), shade(base, 0.95), 1, MAT.carpet);
      P("arm right", w - 0.18, 0, 0.18, d, 0.42, Math.min(h, 0.68), shade(base, 0.95), 1, MAT.carpet);
      const seats = w > 1.7 ? 3 : w > 1.1 ? 2 : 1;
      const sw = (w - 0.4) / seats;
      for (let i = 0; i < seats; i++) {
        P(`seat cushion ${i + 1}`, 0.2 + i * sw + 0.02, 0.26, sw - 0.04, d - 0.32, 0.42, 0.52, shade(base, 1.12), 1, MAT.carpet);
        P(`back cushion ${i + 1}`, 0.2 + i * sw + 0.02, 0.2, sw - 0.04, 0.14, 0.52, h - 0.06, shade(base, 1.06), 1, MAT.carpet);
      }
      break;
    }
    case "Table": {
      P("top", 0, 0, w, d, h - 0.05, h, base, baseRough, baseMat);
      const leg = 0.06;
      for (const [lx, ly] of [[0.04, 0.04], [w - 0.04 - leg, 0.04], [0.04, d - 0.04 - leg], [w - 0.04 - leg, d - 0.04 - leg]] as [number, number][])
        P("leg", lx, ly, leg, leg, 0, h - 0.05, shade(base, 0.75), 0.7, MAT.wood);
      break;
    }
    case "Chair": {
      P("seat", 0, 0, w, d, h * 0.55, h * 0.55 + 0.06, base, 1, MAT.carpet);
      P("back", 0, 0, w, 0.07, h * 0.55, h, shade(base, 0.92), 1, MAT.carpet);
      for (const [lx, ly] of [[0.03, 0.03], [w - 0.08, 0.03], [0.03, d - 0.08], [w - 0.08, d - 0.08]] as [number, number][])
        P("leg", lx, ly, 0.05, 0.05, 0, h * 0.55, shade(base, 0.7), 0.6, MAT.wood);
      break;
    }
    case "Wardrobe": {
      P("carcass", 0, 0, w, d, 0, h, shade(base, 0.88), baseRough, baseMat);
      const doors = Math.max(1, Math.round(w / 0.6));
      const dw = w / doors;
      for (let i = 0; i < doors; i++) {
        P(`door ${i + 1}`, i * dw + 0.02, d - 0.03, dw - 0.04, 0.045, 0.04, h - 0.04, shade(base, 1.08), baseRough, baseMat);
        P(`handle ${i + 1}`, i * dw + dw - 0.09, d + 0.015, 0.025, 0.03, h * 0.45, h * 0.45 + 0.22, [0.2, 0.2, 0.22], 0.35, MAT.metal);
      }
      break;
    }
    case "Kitchen counter":
    case "Outdoor kitchen": {
      P("units", 0, 0, w, d, 0.08, h - 0.05, base, baseRough, baseMat);
      P("plinth", 0.03, 0.03, w - 0.06, d - 0.06, 0, 0.08, shade(base, 0.6), 0.9, MAT.plain);
      P("worktop", -0.02, -0.02, w + 0.04, d + 0.04, h - 0.05, h, [0.78, 0.76, 0.72], 0.25, MAT.marble);
      const fronts = Math.max(1, Math.round(Math.max(w, d) / 0.6));
      const alongW = w >= d;
      for (let i = 0; i < fronts; i++) {
        if (alongW) P(`door front ${i + 1}`, (w / fronts) * i + 0.02, d - 0.02, w / fronts - 0.04, 0.04, 0.12, h - 0.12, shade(base, 1.1), baseRough, baseMat);
        else P(`door front ${i + 1}`, w - 0.02, (d / fronts) * i + 0.02, 0.04, d / fronts - 0.04, 0.12, h - 0.12, shade(base, 1.1), baseRough, baseMat);
      }
      if (Math.max(w, d) > 1.7) {
        if (alongW) P("sink", w * 0.58, 0.1, 0.7, d - 0.2, h - 0.02, h + 0.005, [0.45, 0.48, 0.5], 0.3, MAT.metal);
        else P("sink", 0.1, d * 0.58, w - 0.2, 0.7, h - 0.02, h + 0.005, [0.45, 0.48, 0.5], 0.3, MAT.metal);
      }
      break;
    }
    case "WC": {
      P("cistern", 0.02, 0, w - 0.04, 0.16, 0.45, h, CERAMIC, 0.25, MAT.marble);
      P("bowl", 0.04, 0.14, w - 0.08, d - 0.16, 0.05, 0.42, CERAMIC, 0.25, MAT.marble);
      P("seat", 0.03, 0.13, w - 0.06, d - 0.15, 0.42, 0.47, shade(CERAMIC, 0.96), 0.3, MAT.marble);
      break;
    }
    case "Bath": {
      P("shell", 0, 0, w, d, 0.04, h, CERAMIC, 0.25, MAT.marble);
      P("water", 0.12, 0.12, w - 0.24, d - 0.24, h - 0.14, h - 0.1, [0.35, 0.62, 0.78], 0.1, MAT.water, 0.9);
      P("rim", -0.02, -0.02, w + 0.04, d + 0.04, h - 0.04, h, shade(CERAMIC, 1.02), 0.2, MAT.marble);
      P("tap", 0.06, d / 2 - 0.04, 0.08, 0.08, h, h + 0.22, [0.65, 0.67, 0.7], 0.25, MAT.metal);
      break;
    }
    case "Basin": {
      P("pedestal", w / 2 - 0.11, d / 2 - 0.11, 0.22, 0.22, 0, h - 0.14, CERAMIC, 0.3, MAT.marble);
      P("basin", 0, 0, w, d, h - 0.14, h, CERAMIC, 0.22, MAT.marble);
      P("tap", w / 2 - 0.035, 0.03, 0.07, 0.07, h, h + 0.18, [0.65, 0.67, 0.7], 0.25, MAT.metal);
      break;
    }
    case "Shower": {
      P("tray", 0, 0, w, d, 0, 0.08, CERAMIC, 0.35, MAT.marble);
      P("glass screen", 0, d - 0.03, w, 0.03, 0.08, h, [0.55, 0.72, 0.8], 0.08, MAT.glass, 0.45);
      P("glass return", w - 0.03, 0, 0.03, d, 0.08, h, [0.55, 0.72, 0.8], 0.08, MAT.glass, 0.45);
      P("shower head", 0.12, 0.1, 0.2, 0.2, h - 0.12, h - 0.06, [0.65, 0.67, 0.7], 0.25, MAT.metal);
      break;
    }
    default:
      P("body", 0, 0, w, d, 0, h, base, baseRough, baseMat);
  }
}

function landscapeBoxes(boxes: Box[], el: Element, origin: { x: number; y: number }) {
  const w = el.widthM ?? 1, d = el.depthM ?? 1;
  const h = el.heightM ?? 0;
  const mf = materialFinish(el.material);
  const P = partBuilder(boxes, el, origin, 0, true);
  switch (el.elementType) {
    case "Pool": {
      P("deck surround", -0.6, -0.6, w + 1.2, d + 1.2, 0, 0.09, [0.76, 0.72, 0.66], 0.85, MAT.paver);
      P("coping", -0.15, -0.15, w + 0.3, d + 0.3, 0.09, 0.2, [0.82, 0.8, 0.75], 0.6, MAT.concrete);
      P("water", 0, 0, w, d, 0.1, 0.17, [0.12, 0.5, 0.72], 0.08, MAT.water, 0.92);
      P("entry steps", 0.1, d - 0.9, 0.9, 0.8, 0.1, 0.2, [0.7, 0.82, 0.88], 0.4, MAT.marble, 0.9);
      break;
    }
    case "Pond": {
      P("stone edge", -0.25, -0.25, w + 0.5, d + 0.5, 0, 0.16, [0.62, 0.6, 0.55], 0.95, MAT.concrete);
      P("water", 0, 0, w, d, 0.08, 0.14, [0.16, 0.42, 0.5], 0.1, MAT.water, 0.92);
      P("planting clump", w * 0.65, d * 0.1, Math.min(0.9, w * 0.3), Math.min(0.9, d * 0.3), 0.14, 0.55, [0.3, 0.5, 0.26], 1, MAT.grass);
      break;
    }
    case "Pergola": {
      const top = h > 0.5 ? h : 2.4;
      const post = 0.14;
      for (const [lx, ly] of [[0, 0], [w - post, 0], [0, d - post], [w - post, d - post]] as [number, number][])
        P("post", lx, ly, post, post, 0, top, mf?.color ?? [0.45, 0.33, 0.2], 0.7, MAT.wood);
      P("beam front", -0.2, -0.05, w + 0.4, 0.12, top, top + 0.16, shade(mf?.color ?? [0.45, 0.33, 0.2], 0.9), 0.7, MAT.wood);
      P("beam back", -0.2, d - 0.07, w + 0.4, 0.12, top, top + 0.16, shade(mf?.color ?? [0.45, 0.33, 0.2], 0.9), 0.7, MAT.wood);
      const rafters = Math.max(3, Math.round(w / 0.6));
      for (let i = 0; i < rafters; i++)
        P(`rafter ${i + 1}`, (w / rafters) * i + 0.05, -0.25, 0.09, d + 0.5, top + 0.16, top + 0.28, mf?.color ?? [0.5, 0.37, 0.23], 0.7, MAT.wood);
      break;
    }
    case "Planting": {
      P("soil bed", 0, 0, w, d, 0, 0.18, [0.32, 0.24, 0.17], 1, MAT.concrete);
      const cols = Math.max(1, Math.round(w / 0.9)), rows = Math.max(1, Math.round(d / 0.9));
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const s = 0.55 + ((i * 7 + j * 13) % 3) * 0.14;
        P("shrub", (w / cols) * (i + 0.5) - s / 2, (d / rows) * (j + 0.5) - s / 2, s, s, 0.18, 0.18 + s * 0.85,
          [0.27 + ((i + j) % 3) * 0.04, 0.46, 0.23], 1, MAT.grass);
      }
      break;
    }
    case "Path light": {
      const top = h > 0.2 ? h : 0.65;
      P("post", w / 2 - 0.045, d / 2 - 0.045, 0.09, 0.09, 0, top - 0.14, [0.18, 0.19, 0.21], 0.45, MAT.metal);
      P("lamp head", w / 2 - 0.11, d / 2 - 0.11, 0.22, 0.22, top - 0.14, top, [1, 0.82, 0.5], 0.3, MAT.glass, 0.95);
      break;
    }
    case "Outdoor dining": {
      P("table top", 0, d * 0.28, w, d * 0.44, 0.7, 0.76, mf?.color ?? [0.55, 0.42, 0.28], 0.65, MAT.wood);
      for (const lx of [0.08, w - 0.16]) P("table leg panel", lx, d * 0.32, 0.08, d * 0.36, 0, 0.7, shade(mf?.color ?? [0.55, 0.42, 0.28], 0.8), 0.7, MAT.wood);
      P("bench front", 0.1, 0, w - 0.2, 0.32, 0.42, 0.48, mf?.color ?? [0.58, 0.44, 0.3], 0.7, MAT.wood);
      P("bench back", 0.1, d - 0.32, w - 0.2, 0.32, 0.42, 0.48, mf?.color ?? [0.58, 0.44, 0.3], 0.7, MAT.wood);
      break;
    }
    case "Outdoor kitchen":
      furnitureBoxes(boxes, el, origin, 0);
      break;
    default:
      P("body", 0, 0, w, d, 0, Math.max(0.3, h), mf?.color ?? [0.5, 0.55, 0.45], 0.9, mf?.mat ?? MAT.plain);
  }
}

function buildBoxes(data: Detail, elements: Element[]): Box[] {
  const boxes: Box[] = [];
  const floorH = 3.1;
  const rooms = data.rooms;
  /* Footprint from the recorded rooms and walls — never invented.
     Rooms alone stop short of the walls in places, while the recorded
     perimeter walls define the true 16 × 12 m footprint, street
     (front) wall at y 12, garden (rear) wall at y 0. */
  const wallXs = (data.walls ?? []).flatMap((w) => [w.x1M, w.x2M]);
  const wallYs = (data.walls ?? []).flatMap((w) => [w.y1M, w.y2M]);
  let fx0 = 0, fy0 = 0, fx1 = 16, fy1 = 12;
  if (rooms.length || wallXs.length) {
    fx0 = Math.min(...rooms.map((r) => r.x), ...wallXs);
    fy0 = Math.min(...rooms.map((r) => r.y), ...wallYs);
    fx1 = Math.max(...rooms.map((r) => r.x + r.width), ...wallXs);
    fy1 = Math.max(...rooms.map((r) => r.y + r.length), ...wallYs);
  }
  const midY = (fy0 + fy1) / 2;
  const maxFloor = rooms.length ? Math.max(...rooms.map((r) => r.floor)) : 0;

  /* (a) Thin floor slabs per floor, plus a thin finish slab per room.
     Rooms are no longer full-height solids — the house is walls,
     floors and a roof, with air in between. */
  for (let f = 0; f <= maxFloor; f++) {
    const z0 = f * floorH;
    boxes.push(aabb(`Floor slab — ${f === 0 ? "ground" : `level ${f}`}`,
      fx0 + 0.05, fy0 + 0.05, z0, fx1 - 0.05, fy1 - 0.05, z0 + 0.2, [0.88, 0.85, 0.78]));
    for (const r of rooms.filter((r) => r.floor === f)) {
      const m = floorFinish(r.finish, r.kind);
      boxes.push(aabb(`${r.name} floor`, r.x + 0.06, r.y + 0.06, z0 + 0.2,
        r.x + r.width - 0.06, r.y + r.length - 0.06, z0 + 0.25, m.color, m.roughness, m.mat));
    }
  }

  /* Openings from the recorded window/door elements, sorted onto the
     wall face they sit nearest: garden side (y = fy0) or street side
     (y = fy1, the visual front — driveway and entrance). A door
     recorded just inside the street wall (D-01, y 10.8) still belongs
     to the street wall. Internal doors far from both faces stay
     inside and are drawn by the element loop below. */
  const gardenOpenings: Opening[] = [];
  const streetOpenings: Opening[] = [];
  const placedInWall = new Set<number>();
  for (const el of elements) {
    if (el.xM == null || el.yM == null || !el.widthM) continue;
    const zBase = (el.level ?? 0) * floorH;
    if (el.elementType === "Window") {
      const o: Opening = { a: el.xM, b: el.xM + el.widthM, sill: zBase + 0.9, head: zBase + 0.9 + (el.heightM ?? 1.5), kind: "window", name: el.name, elementId: el.id, frameMaterial: el.material };
      if (el.yM - fy0 < 1.5) { gardenOpenings.push(o); placedInWall.add(el.id); }
      else if (fy1 - el.yM < 1.5) { streetOpenings.push(o); placedInWall.add(el.id); }
    } else if (el.elementType === "Door") {
      const o: Opening = { a: el.xM, b: el.xM + el.widthM, sill: zBase, head: zBase + (el.heightM ?? 2.1), kind: "door", name: el.name, elementId: el.id };
      if (el.yM - fy0 < 1.5) { gardenOpenings.push(o); placedInWall.add(el.id); }
      else if (fy1 - el.yM < 1.5) { streetOpenings.push(o); placedInWall.add(el.id); }
    }
  }
  /* Derived first-floor bedroom windows follow the recorded window's
     own wall: the first recorded first-floor window (WIN-02) decides
     which face the set belongs to — street side when it is recorded
     there, garden side when it is recorded there — and each
     first-floor bedroom without a recorded window of its own gets one
     of the recorded size, centred on the room. Bedrooms with a
     recorded window are not duplicated (the overlap check below).
     The old code always put these on the y = 0 wall, which is the
     garden side, so a front-facing set never reached the front. */
  const win02 = elements.find((e) => e.elementType === "Window" && (e.level ?? 0) === 1);
  /* Which wall is the recorded first-floor window on? The nearer
     face wins: street side (y = fy1) when it sits closer to fy1,
     garden side (y = fy0) when it sits closer to fy0. */
  const win02Wall: "garden" | "street" =
    win02?.yM != null && fy1 - win02.yM < win02.yM - fy0 ? "street" : "garden";
  const win02Openings = win02Wall === "street" ? streetOpenings : gardenOpenings;
  if (win02?.widthM && win02.heightM) {
    for (const r of rooms.filter((r) => r.floor === 1 && /bedroom/i.test(r.kind))) {
      const cx = r.x + r.width / 2;
      const a = cx - win02.widthM / 2, b = cx + win02.widthM / 2;
      if (win02Openings.some((o) => Math.min(o.b, b) - Math.max(o.a, a) > (b - a) * 0.5)) continue;
      win02Openings.push({ a, b, sill: floorH + 0.9, head: floorH + 0.9 + win02.heightM, kind: "window", name: `${r.name} window (WIN-02 set)`, elementId: win02.id, frameMaterial: win02.material });
    }
  }
  /* A recorded first-floor balcony gets a glazed door in the street
     wall, centred on the balcony, opening onto the projecting
     balcony slab. */
  const balcony = rooms.find((r) => r.floor === 1 && /balcony|terrace/i.test(r.kind));
  if (balcony) {
    const cx = balcony.x + balcony.width / 2;
    streetOpenings.push({ a: cx - 0.5, b: cx + 0.5, sill: floorH, head: floorH + 2.1, kind: "door", name: "Balcony door", glassDoor: true });
  }
  /* Side windows from the same recorded first-floor window (WIN-02):
     one for each main room that touches a side wall — living room and
     kitchen downstairs, primary bedroom and bedroom 3 upstairs —
     centred on the room, so the side walls are not blank and the
     default 3/4 view shows windows. */
  const leftOpenings: Opening[] = [];
  const rightOpenings: Opening[] = [];
  const sideWindow = (roomName: RegExp, floor: number, wall: "left" | "right") => {
    if (!win02) return; // no recorded first-floor window set, no side windows
    const r = rooms.find((rm) => rm.floor === floor && roomName.test(rm.name));
    if (!r) return;
    const touches = wall === "left" ? Math.abs(r.x - fx0) < 0.05 : Math.abs(r.x + r.width - fx1) < 0.05;
    if (!touches) return;
    const cy = r.y + r.length / 2;
    const o: Opening = { a: cy - 0.75, b: cy + 0.75, sill: floor * floorH + 0.9, head: floor * floorH + 2.4, kind: "window", name: `${r.name} side window (WIN-02 set)`, elementId: win02.id, frameMaterial: win02.material };
    (wall === "left" ? leftOpenings : rightOpenings).push(o);
  };
  sideWindow(/living/i, 0, "left");
  sideWindow(/kitchen/i, 0, "right");
  sideWindow(/primary bedroom/i, 1, "left");
  sideWindow(/bedroom 3/i, 1, "right");

  /* (b) External walls from the recorded wall records, split around the
     openings above; internal walls drawn as recorded. Named exterior
     walls are recognised by name; anything else is drawn whole, so
     other projects keep their recorded walls. */
  const walls = data.walls ?? [];
  const exterior = walls.filter((w) => /external/i.test(w.name));
  const drawWallRecord = (w: (typeof walls)[number], z0: number, z1: number) => {
    const len = Math.hypot(w.x2M - w.x1M, w.y2M - w.y1M);
    if (len < 0.05) return;
    const angle = Math.atan2(w.y2M - w.y1M, w.x2M - w.x1M);
    boxes.push({
      name: w.name,
      corners: boxCorners((w.x1M + w.x2M) / 2, (w.y1M + w.y2M) / 2, len / 2,
        Math.max(0.05, w.thicknessMm / 1000) / 2, angle, z0, z1),
      color: wallFinish(w.material)?.color ?? PLASTER,
      roughness: wallFinish(w.material)?.roughness ?? 0.85,
      mat: wallFinish(w.material)?.mat ?? MAT.plain, alpha: 1,
    });
  };
  if (exterior.length >= 4) {
    for (const w of exterior) {
      const z0 = w.level * floorH, z1 = z0 + floorH;
      const thick = Math.max(0.05, w.thicknessMm / 1000);
      const isGarden = Math.abs(w.y1M - fy0) < 0.05 && Math.abs(w.y2M - fy0) < 0.05;
      const isStreet = Math.abs(w.y1M - fy1) < 0.05 && Math.abs(w.y2M - fy1) < 0.05;
      const isLeft = Math.abs(w.x1M - fx0) < 0.05 && Math.abs(w.x2M - fx0) < 0.05;
      const isRight = Math.abs(w.x1M - fx1) < 0.05 && Math.abs(w.x2M - fx1) < 0.05;
      const openings = (isGarden ? gardenOpenings : isStreet ? streetOpenings : isLeft ? leftOpenings : isRight ? rightOpenings : [])
        .filter((o) => o.sill >= z0 - 0.01 && o.sill < z1);
      /* STYLARC lesson 2026-12-28: the street front is NOT one flat white
         wall. Ground floor reads as warm stone, first floor as dark timber —
         two contrasting materials, like STYLARC's stone + dark timber + glass.
         Side and rear walls stay warm plaster. */
      const STONE: V3 = [0.80, 0.76, 0.68];
      const TIMBER: V3 = [0.38, 0.27, 0.18];
      /* A recorded finish (Phase 5 LIVE exterior wall / colour change)
         wins over the default stone-and-timber front; with no finish
         recorded the STYLARC front stays exactly as approved. */
      const recorded = wallFinish(w.material);
      const frontColor: V3 = recorded?.color ?? (isStreet ? (w.level === 0 ? STONE : TIMBER) : PLASTER);
      const frontMat = recorded?.mat ?? (isStreet ? (w.level === 0 ? MAT.stone : MAT.wood) : MAT.plain);
      splitWall(boxes, w.name, w.x1M, w.y1M, w.x2M, w.y2M, thick, z0, z1, openings, frontColor, frontMat);
    }
    for (const w of walls.filter((w) => !/external/i.test(w.name))) drawWallRecord(w, w.level * floorH, w.level * floorH + floorH);
  } else {
    for (const w of walls) drawWallRecord(w, w.level * floorH, w.level * floorH + Math.max(0.1, w.heightM));
  }

  /* (c) Windows and doors set into the wall planes they open. */
  for (const o of gardenOpenings) {
    if (o.kind === "window") windowInWall(boxes, o.name, fy0, o.a, o.b, o.sill, o.head, o.elementId, o.frameMaterial);
    else doorInWall(boxes, o.name, fy0, o.a, o.b, o.sill, o.head - o.sill, o.glassDoor, o.elementId);
  }
  for (const o of streetOpenings) {
    if (o.kind === "window") windowInWall(boxes, o.name, fy1, o.a, o.b, o.sill, o.head, o.elementId, o.frameMaterial);
    else doorInWall(boxes, o.name, fy1, o.a, o.b, o.sill, o.head - o.sill, o.glassDoor, o.elementId);
  }
  for (const o of leftOpenings) windowInWallSide(boxes, o.name, fx0, o.a, o.b, o.sill, o.head, o.elementId, o.frameMaterial);
  for (const o of rightOpenings) windowInWallSide(boxes, o.name, fx1, o.a, o.b, o.sill, o.head, o.elementId, o.frameMaterial);

  /* (d) Roof from the recorded roof element (ROF-01), in the form the
     record states — Master Directive Phase 2 roof systems: pitched
     (two slopes, gables, ridge), flat (slab + parapet + coping) or
     mono-pitch (one slope, low eave to the garden). The form, eaves
     overhang and parapet height live in the roof element's spec
     ("Roof form: flat · parapet 0.6 m · eaves 0.9 m …"), set from
     Studio → Roof system; no form recorded means pitched, as before.
     The roof element is not also drawn as a flat box. */
  const roofEl = elements.find((e) => e.elementType === "Roof");
  const roofSpec = roofEl?.spec ?? "";
  const roofForm = (/roof form:\s*(flat|mono|pitched)/i.exec(roofSpec)?.[1]?.toLowerCase() ?? "pitched") as "flat" | "mono" | "pitched";
  const specNum = (re: RegExp, fallback: number) => {
    const n = Number(re.exec(roofSpec)?.[1]);
    return Number.isFinite(n) && n > 0 ? Math.min(n, 3) : fallback;
  };
  const eaveZ = (maxFloor + 1) * floorH;
  const ridgeZ = eaveZ + (roofEl?.heightM ?? 1.8);
  const ov = specNum(/eaves\s*([\d.]+)\s*m/i, 0.9); // deep eaves — real shadow line under the roof
  const parapetH = specNum(/parapet\s*([\d.]+)\s*m/i, 0.6);
  const rt = 0.15;
  const roofMf = materialFinish(roofEl?.material ?? "");
  /* Phase 5 LIVE roof finish: a named finish (charcoal, terracotta,
     timber shingles…) shades the roof; the recorded structural
     build-up alone keeps the approved dark roof colour. */
  const roofNamed = /charcoal|terracotta|clay|shingle|timber|grey|gray|blue|green|red|sand/i
    .test(roofEl?.material ?? "") ? roofMf : null;
  const roofColour: V3 = roofNamed?.color ?? (roofForm === "flat" ? [0.42, 0.44, 0.46] : ROOF_COLOUR);
  if (roofForm === "pitched") {
    boxes.push(hex("Roof slope — garden side",
      [[fx1 + ov, midY, ridgeZ - rt], [fx1 + ov, fy0 - ov, eaveZ - rt], [fx0 - ov, fy0 - ov, eaveZ - rt], [fx0 - ov, midY, ridgeZ - rt]],
      [[fx1 + ov, midY, ridgeZ], [fx1 + ov, fy0 - ov, eaveZ], [fx0 - ov, fy0 - ov, eaveZ], [fx0 - ov, midY, ridgeZ]],
      roofColour, 0.55, MAT.roof));
    boxes.push(hex("Roof slope — street side",
      [[fx1 + ov, fy1 + ov, eaveZ - rt], [fx1 + ov, midY, ridgeZ - rt], [fx0 - ov, midY, ridgeZ - rt], [fx0 - ov, fy1 + ov, eaveZ - rt]],
      [[fx1 + ov, fy1 + ov, eaveZ], [fx1 + ov, midY, ridgeZ], [fx0 - ov, midY, ridgeZ], [fx0 - ov, fy1 + ov, eaveZ]],
      roofColour, 0.55, MAT.roof));
    for (const gx of [fx0, fx1]) {
      const t = 0.1125;
      boxes.push(hex(`Gable end — x ${gx} m`,
        [[gx + t, fy1, eaveZ], [gx + t, fy0, eaveZ], [gx - t, fy0, eaveZ], [gx - t, fy1, eaveZ]],
        [[gx + t, midY, ridgeZ], [gx + t, midY, ridgeZ], [gx - t, midY, ridgeZ], [gx - t, midY, ridgeZ]],
        PLASTER));
    }
    boxes.push(aabb("Fascia — garden eave", fx0 - ov - 0.05, fy0 - ov - 0.08, eaveZ - 0.18, fx1 + ov + 0.05, fy0 - ov + 0.05, eaveZ + 0.02, roofColour, 0.6));
    boxes.push(aabb("Fascia — street eave", fx0 - ov - 0.05, fy1 + ov - 0.05, eaveZ - 0.18, fx1 + ov + 0.05, fy1 + ov + 0.08, eaveZ + 0.02, roofColour, 0.6));
    boxes.push(aabb("Ridge cap", fx0 - ov - 0.05, midY - 0.1, ridgeZ, fx1 + ov + 0.05, midY + 0.1, ridgeZ + 0.14, roofColour, 0.6));
  } else if (roofForm === "mono") {
    const rise = Math.min(roofEl?.heightM ?? 1.2, 1.8);
    const highZ = eaveZ + rise;
    boxes.push(hex("Roof slope — mono-pitch",
      [[fx1 + ov, fy1 + ov * 0.4, highZ - rt], [fx1 + ov, fy0 - ov, eaveZ - rt], [fx0 - ov, fy0 - ov, eaveZ - rt], [fx0 - ov, fy1 + ov * 0.4, highZ - rt]],
      [[fx1 + ov, fy1 + ov * 0.4, highZ], [fx1 + ov, fy0 - ov, eaveZ], [fx0 - ov, fy0 - ov, eaveZ], [fx0 - ov, fy1 + ov * 0.4, highZ]],
      roofColour, 0.55, MAT.roof));
    /* Clerestory band under the high edge, side cheeks closing the slope. */
    boxes.push(aabb("Roof clerestory — street side", fx0, fy1 - 0.09, eaveZ, fx1, fy1 + 0.09, highZ - rt, [0.42, 0.52, 0.6], 0.1, MAT.glass, 0.55));
    for (const gx of [fx0, fx1]) {
      const t = 0.1125;
      boxes.push(hex(`Roof cheek — x ${gx} m`,
        [[gx + t, fy1, eaveZ], [gx + t, fy0, eaveZ], [gx - t, fy0, eaveZ], [gx - t, fy1, eaveZ]],
        [[gx + t, fy1, highZ], [gx + t, fy0, eaveZ + 0.02], [gx - t, fy0, eaveZ + 0.02], [gx - t, fy1, highZ]],
        PLASTER));
    }
    boxes.push(aabb("Fascia — garden eave", fx0 - ov - 0.05, fy0 - ov - 0.08, eaveZ - 0.18, fx1 + ov + 0.05, fy0 - ov + 0.05, eaveZ + 0.02, roofColour, 0.6));
    boxes.push(aabb("Fascia — street high edge", fx0 - ov - 0.05, fy1 + ov * 0.4 - 0.05, highZ - 0.18, fx1 + ov + 0.05, fy1 + ov * 0.4 + 0.08, highZ + 0.02, roofColour, 0.6));
  } else {
    /* Flat roof: deck slab inside a parapet with a coping cap. Falls
       and outlets are drainage design, recorded in the spec — the
       model shows the form, not a certified build-up. */
    boxes.push(aabb("Roof deck — flat", fx0 - 0.05, fy0 - 0.05, eaveZ, fx1 + 0.05, fy1 + 0.05, eaveZ + 0.18,
      roofMf?.color ?? roofColour, 0.8, MAT.concrete));
    const pt = 0.22, pz1 = eaveZ + parapetH;
    boxes.push(aabb("Roof parapet — street side", fx0 - pt / 2, fy1 - pt / 2, eaveZ, fx1 + pt / 2, fy1 + pt / 2, pz1, PLASTER, 0.9));
    boxes.push(aabb("Roof parapet — garden side", fx0 - pt / 2, fy0 - pt / 2, eaveZ, fx1 + pt / 2, fy0 + pt / 2, pz1, PLASTER, 0.9));
    boxes.push(aabb("Roof parapet — left side", fx0 - pt / 2, fy0 + pt / 2, eaveZ, fx0 + pt / 2, fy1 - pt / 2, pz1, PLASTER, 0.9));
    boxes.push(aabb("Roof parapet — right side", fx1 - pt / 2, fy0 + pt / 2, eaveZ, fx1 + pt / 2, fy1 - pt / 2, pz1, PLASTER, 0.9));
    boxes.push(aabb("Roof coping — street side", fx0 - pt / 2 - 0.04, fy1 - pt / 2 - 0.04, pz1, fx1 + pt / 2 + 0.04, fy1 + pt / 2 + 0.04, pz1 + 0.07, roofColour, 0.5, MAT.metal));
    boxes.push(aabb("Roof coping — garden side", fx0 - pt / 2 - 0.04, fy0 - pt / 2 - 0.04, pz1, fx1 + pt / 2 + 0.04, fy0 + pt / 2 + 0.04, pz1 + 0.07, roofColour, 0.5, MAT.metal));
    boxes.push(aabb("Roof coping — left side", fx0 - pt / 2 - 0.04, fy0 + pt / 2, pz1, fx0 + pt / 2 + 0.04, fy1 - pt / 2, pz1 + 0.07, roofColour, 0.5, MAT.metal));
    boxes.push(aabb("Roof coping — right side", fx1 - pt / 2 - 0.04, fy0 + pt / 2, pz1, fx1 + pt / 2 + 0.04, fy1 - pt / 2, pz1 + 0.07, roofColour, 0.5, MAT.metal));
  }

  /* (e) Balcony: projecting slab outside the street wall at the recorded
     position, with thin-post railing and a top rail. */
  if (balcony) {
    const bx0 = balcony.x, bx1 = balcony.x + balcony.width;
    const bz1 = floorH + 0.18;
    const yOut = fy1 + balcony.length;
    boxes.push(aabb("Balcony slab", bx0, fy1, floorH, bx1, yOut, bz1, [0.8, 0.8, 0.78], 0.8));
    /* STYLARC lesson 2026-12-28: a balcony reads as a terrace with a
       frameless glass balustrade, not a cage of thin posts. Glass panels
       on the front and sides, dark slim top rail, posts only at corners. */
    const railCol: V3 = [0.25, 0.27, 0.3];
    const railZ1 = bz1 + 1.0;
    const glassCol: V3 = [0.45, 0.55, 0.62];
    boxes.push(aabb("Balcony glass balustrade — front", bx0, yOut - 0.04, bz1, bx1, yOut + 0.04, railZ1, glassCol, 0.08, MAT.glass, 0.6));
    boxes.push(aabb("Balcony glass balustrade — left", bx0 - 0.04, fy1 + 0.05, bz1, bx0 + 0.04, yOut, railZ1, glassCol, 0.08, MAT.glass, 0.6));
    boxes.push(aabb("Balcony glass balustrade — right", bx1 - 0.04, fy1 + 0.05, bz1, bx1 + 0.04, yOut, railZ1, glassCol, 0.08, MAT.glass, 0.6));
    const post = (x: number, y: number) =>
      boxes.push(aabb("Balcony railing post", x - 0.03, y - 0.03, bz1, x + 0.03, y + 0.03, railZ1, railCol, 0.4, MAT.metal));
    const railRun = (x0: number, y0: number, x1: number, y1: number) => {
      const px = x0 === x1 ? 0.04 : 0, py = y0 === y1 ? 0.04 : 0;
      boxes.push(aabb("Balcony top rail", Math.min(x0, x1) - px, Math.min(y0, y1) - py, railZ1 - 0.08,
        Math.max(x0, x1) + px, Math.max(y0, y1) + py, railZ1, railCol, 0.4, MAT.metal));
    };
    post(bx0 + 0.03, yOut); post(bx1 - 0.03, yOut);
    post(bx0 + 0.03, fy1 + 0.6); post(bx1 - 0.03, fy1 + 0.6);
    railRun(bx0, yOut, bx1, yOut);
    railRun(bx0, fy1 + 0.05, bx0, yOut);
    railRun(bx1, fy1 + 0.05, bx1, yOut);
  }

  /* (f) Site, from the recorded civil elements: driveway pavers, the
     drainage channel, two steps at the entrance door, and three
     minimal trees inside the plot. */
  const driveway = elements.find((e) => e.reference === "CIV-02" || (e.discipline === "Civil" && /driveway|parking/i.test(e.name)));
  if (driveway?.xM != null && driveway.yM != null && driveway.widthM && driveway.depthM) {
    boxes.push(aabb("Driveway and parking court", driveway.xM, driveway.yM, 0,
      driveway.xM + driveway.widthM, driveway.yM + driveway.depthM, 0.06,
      [0.62, 0.58, 0.52], 0.9, MAT.paver, 1, true));
  }
  const drain = elements.find((e) => e.reference === "CIV-01" || (e.discipline === "Civil" && /drainage/i.test(e.name)));
  if (drain?.xM != null && drain.yM != null && drain.widthM) {
    boxes.push(aabb("Surface-water drainage channel", drain.xM, drain.yM, 0,
      drain.xM + drain.widthM, drain.yM + (drain.depthM ?? 0.3), 0.08,
      [0.4, 0.42, 0.44], 0.9, MAT.concrete, 1, true));
  }
  const entrance = streetOpenings.find((o) => o.kind === "door" && !o.glassDoor);
  if (entrance) {
    boxes.push(aabb("Entrance step — upper", entrance.a - 0.2, fy1 + 0.05, 0, entrance.b + 0.2, fy1 + 0.5, 0.18, [0.78, 0.77, 0.74], 0.9, MAT.concrete));
    boxes.push(aabb("Entrance step — lower", entrance.a - 0.2, fy1 + 0.5, 0, entrance.b + 0.2, fy1 + 0.95, 0.09, [0.78, 0.77, 0.74], 0.9, MAT.concrete));
  }
  /* A tree reads as a tree when the canopy has tiers and the silhouette
     is irregular: a trunk, three stacked canopies stepping in and
     slightly off-centre, and a low shrub at the base — not one green
     box. Still stylised massing, not a botanical model. */
  const treeAt = (x: number, y: number, s = 1) => {
    boxes.push(aabb("Tree trunk", x - 0.14 * s, y - 0.14 * s, 0, x + 0.14 * s, y + 0.14 * s, 2.0 * s, [0.35, 0.25, 0.16], 0.9, MAT.plain, 1, true));
    boxes.push(aabb("Tree canopy — lower", x - 1.15 * s, y - 1.05 * s, 1.9 * s, x + 1.05 * s, y + 1.15 * s, 3.1 * s, [0.26, 0.44, 0.2], 1, MAT.grass, 1, true));
    boxes.push(aabb("Tree canopy — middle", x - 0.95 * s, y - 0.9 * s, 3.0 * s, x + 0.9 * s, y + 0.95 * s, 4.1 * s, [0.3, 0.5, 0.23], 1, MAT.grass, 1, true));
    boxes.push(aabb("Tree canopy — top", x - 0.6 * s, y - 0.55 * s, 4.0 * s, x + 0.55 * s, y + 0.6 * s, 4.9 * s, [0.34, 0.55, 0.26], 1, MAT.grass, 1, true));
    boxes.push(aabb("Shrub at tree base", x + 0.9 * s, y - 0.5 * s, 0, x + 1.5 * s, y + 0.1 * s, 0.7 * s, [0.3, 0.48, 0.24], 1, MAT.grass, 1, true));
  };
  treeAt(fx0 - 4.5, fy0 - 8);
  treeAt(fx1 + 4.5, fy0 - 7, 0.85);
  treeAt(fx0 - 5, fy1 + 9, 1.1);
  /* Low shrubs flanking the entrance steps, so the front reads as a
     planted approach rather than bare grass. */
  if (entrance) {
    boxes.push(aabb("Shrub — entrance left", entrance.a - 1.3, fy1 + 0.15, 0, entrance.a - 0.5, fy1 + 0.85, 0.8, [0.3, 0.48, 0.24], 1, MAT.grass, 1, true));
    boxes.push(aabb("Shrub — entrance right", entrance.b + 0.5, fy1 + 0.15, 0, entrance.b + 1.3, fy1 + 0.85, 0.8, [0.28, 0.46, 0.22], 1, MAT.grass, 1, true));
  }

  /* (g) Entrance porch, rainwater goods and plinth — built from the
     recorded model, not a pasted facade: the canopy and its posts sit
     over the recorded entrance door, the gutters run along the
     recorded eaves, the downpipes drop from the gutter ends, and the
     plinth is a base band around the recorded footprint, broken at
     the entrance so the steps meet the door. */
  const porchPostCol: V3 = [0.25, 0.27, 0.3];
  if (entrance) {
    /* STYLARC lesson 2026-12-28: the entrance is a sheltered arrival —
       deep timber canopy, stone piers flanking the timber door, posts at
       the canopy edge. Not a thin white slab on two sticks. */
    const CANOPY_WOOD: V3 = [0.45, 0.33, 0.20];
    const STONE_PIER: V3 = [0.80, 0.76, 0.68];
    boxes.push(aabb("Entrance canopy", entrance.a - 0.9, fy1 - 0.05, 2.55, entrance.b + 0.9, fy1 + 1.7, 2.75, CANOPY_WOOD, 0.7, MAT.wood));
    boxes.push(aabb("Entrance pier — left", entrance.a - 0.65, fy1 - 0.05, 0, entrance.a - 0.05, fy1 + 0.3, 2.55, STONE_PIER, 0.9, MAT.stone));
    boxes.push(aabb("Entrance pier — right", entrance.b + 0.05, fy1 - 0.05, 0, entrance.b + 0.65, fy1 + 0.3, 2.55, STONE_PIER, 0.9, MAT.stone));
    for (const px of [entrance.a - 0.75, entrance.b + 0.75])
      boxes.push(aabb("Entrance canopy post", px - 0.06, fy1 + 1.49, 0, px + 0.06, fy1 + 1.61, 2.55, porchPostCol, 0.4, MAT.metal));
  }
  const gutterCol: V3 = [0.25, 0.27, 0.3];
  /* Rainwater goods follow the roof form: pitched drains to both
     eaves, mono-pitch to its low garden eave, flat through parapet
     outlets to corner downpipes (no eaves gutter). */
  if (roofForm === "pitched")
    boxes.push(aabb("Gutter — street eave", fx0 - ov - 0.05, fy1 + ov - 0.02, eaveZ - 0.14, fx1 + ov + 0.05, fy1 + ov + 0.16, eaveZ + 0.04, gutterCol, 0.5, MAT.metal));
  if (roofForm !== "flat")
    boxes.push(aabb("Gutter — garden eave", fx0 - ov - 0.05, fy0 - ov - 0.16, eaveZ - 0.14, fx1 + ov + 0.05, fy0 - ov + 0.02, eaveZ + 0.04, gutterCol, 0.5, MAT.metal));
  const downpipes: [number, number][] = roofForm === "flat"
    ? [[fx0 + 0.18, fy1 + 0.18], [fx1 - 0.18, fy1 + 0.18], [fx0 + 0.18, fy0 - 0.18], [fx1 - 0.18, fy0 - 0.18]]
    : roofForm === "mono"
      ? [[fx0 - ov + 0.15, fy0 - ov - 0.07], [fx1 + ov - 0.15, fy0 - ov - 0.07]]
      : [
        [fx0 - ov + 0.15, fy1 + ov + 0.07], [fx1 + ov - 0.15, fy1 + ov + 0.07],
        [fx0 - ov + 0.15, fy0 - ov - 0.07], [fx1 + ov - 0.15, fy0 - ov - 0.07],
      ];
  for (const [px, py] of downpipes)
    boxes.push(aabb("Downpipe", px - 0.06, py - 0.06, 0, px + 0.06, py + 0.06, eaveZ - 0.02, gutterCol, 0.5, MAT.metal));
  const plinthCol: V3 = [0.58, 0.57, 0.55];
  const plinthRun = (x0: number, y0: number, x1: number, y1: number, name: string) => {
    if (x1 - x0 < 0.05 || y1 - y0 < 0.05) return;
    boxes.push(aabb(name, x0, y0, 0, x1, y1, 0.45, plinthCol, 0.95, MAT.concrete));
  };
  if (entrance) {
    plinthRun(fx0 - 0.05, fy1 - 0.05, entrance.a - 0.2, fy1 + 0.17, "Plinth — street side left");
    plinthRun(entrance.b + 0.2, fy1 - 0.05, fx1 + 0.05, fy1 + 0.17, "Plinth — street side right");
  } else {
    plinthRun(fx0 - 0.05, fy1 - 0.05, fx1 + 0.05, fy1 + 0.17, "Plinth — street side");
  }
  plinthRun(fx0 - 0.05, fy0 - 0.17, fx1 + 0.05, fy0 + 0.05, "Plinth — garden side");
  plinthRun(fx0 - 0.17, fy0 + 0.05, fx0 + 0.05, fy1 - 0.05, "Plinth — left side");
  plinthRun(fx1 - 0.05, fy0 + 0.05, fx1 + 0.17, fy1 - 0.05, "Plinth — right side");

  /* Placed elements that are not part of the walls, floors, roof or site
     above: structure, services, stairs and fittings, as recorded.
     Foundations sit below ground and are not drawn; roof, slab and
     civil elements are already built above; windows and doors placed
     in an exterior wall are not drawn twice. */
  for (const el of elements) {
    if (el.xM == null || el.yM == null || !el.widthM || !el.depthM) continue;
    if (el.elementType === "Roof" || el.elementType === "Slab") continue;
    /* Landscape elements sit outside the shell by design — never
       clamped inside, never skipped with the civil works. */
    if (LANDSCAPE_TYPES.has(el.elementType)) {
      landscapeBoxes(boxes, el, { x: el.xM, y: el.yM });
      continue;
    }
    if (el.discipline === "Civil") continue;
    if (el.elementType === "Foundation") continue;
    if (placedInWall.has(el.id)) continue;
    if (el.elementType === "Stair") {
      /* A stair reads as a sloped mass, not a solid block filling the stairwell. */
      const z0 = el.level * floorH + 0.2;
      const zTop = z0 + (el.heightM ?? floorH);
      const x0 = el.xM, x1 = el.xM + el.widthM, y0 = el.yM, y1 = el.yM + el.depthM;
      boxes.push({ ...hex(`${el.name} — stair mass`,
        [[x1, y1, z0], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0]],
        [[x1, y1, zTop], [x1, y0, z0 + 0.15], [x0, y0, z0 + 0.15], [x0, y1, zTop]],
        [0.74, 0.78, 0.8], 0.35, MAT.marble), elementId: el.id });
      continue;
    }
    const isWindow = el.elementType === "Window";
    const z0 = el.level * floorH + (isWindow ? 0.9 : 0);
    const h = Math.max(0.15, el.heightM ?? (el.elementType === "Door" ? 2.1 : 1));
    /* Clamp the element inside the building shell (inset by the wall
       thickness). The record is a model, not a drawing: an element
       whose recorded extent runs past a wall — the PLB-01 water tank
       runs 0.19 m past the rear wall and read as a blue panel glued
       to the outside — must not poke through the shell. */
    const rot = ((el.rotationDeg || 0) * Math.PI) / 180;
    const hw = el.widthM / 2, hd = el.depthM / 2;
    const ahw = hw * Math.abs(Math.cos(rot)) + hd * Math.abs(Math.sin(rot));
    const ahd = hw * Math.abs(Math.sin(rot)) + hd * Math.abs(Math.cos(rot));
    if (fx1 - fx0 - 0.24 < 2 * ahw || fy1 - fy0 - 0.24 < 2 * ahd) continue;
    const cx = Math.min(Math.max(el.xM + hw, fx0 + 0.12 + ahw), fx1 - 0.12 - ahw);
    const cy = Math.min(Math.max(el.yM + hd, fy0 + 0.12 + ahd), fy1 - 0.12 - ahd);
    /* Placed furniture: shaped parts on the room's finished floor, so
       the walkthrough enters furnished rooms (Phase 2). */
    if (FURNITURE_TYPES.has(el.elementType)) {
      furnitureBoxes(boxes, el, { x: cx - hw, y: cy - hd }, el.level * floorH + 0.25);
      continue;
    }
    const color: V3 = el.elementType === "Door" ? [0.72, 0.58, 0.35]
      : isWindow ? [0.55, 0.78, 0.85]
      : el.discipline === "Structure" ? [0.85, 0.5, 0.35]
      : el.discipline === "Plumbing" ? [0.35, 0.55, 0.85]
      : el.discipline === "Electrical" ? [0.9, 0.65, 0.25]
      : el.discipline === "Mechanical" ? [0.25, 0.75, 0.7] : [0.72, 0.78, 0.85];
    /* The recorded material wins over the discipline colour: assigning
       a material in the 3D view (or in Studio) re-shades the element
       at once — timber reads as timber, marble as marble. */
    const mf = materialFinish(el.material);
    boxes.push({
      name: el.name,
      corners: boxCorners(cx, cy, hw, hd, rot, z0, z0 + h),
      color: mf ? mf.color : color, roughness: mf ? mf.roughness : (isWindow ? 0.12 : 0.6),
      mat: mf ? mf.mat : (isWindow ? MAT.glass : el.elementType === "Door" ? MAT.wood : MAT.plain),
      alpha: isWindow ? 0.5 : 1, elementId: el.id,
    });
  }
  return boxes;
}

const FACES: [number, number, number, number][] = [
  [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0],
];

function faceNormal(a: V3, b: V3, c: V3): V3 {
  const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  // FACES winding runs clockwise seen from outside, so v×u is the outward normal.
  const n: V3 = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}

const VERT = `
attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor;
attribute float aRough; attribute float aAlpha; attribute float aMat;
uniform mat4 uMVP;
varying vec3 vNormal; varying vec3 vColor; varying vec3 vWorld;
varying float vRough; varying float vAlpha; varying float vMat;
void main() {
  vWorld = aPos; vNormal = aNormal; vColor = aColor;
  vRough = aRough; vAlpha = aAlpha; vMat = aMat;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;
const FRAG = `
precision mediump float;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAmbient;
uniform vec3 uCam; uniform vec3 uSky; uniform vec3 uGround; uniform float uGlow;
uniform vec4 uHouse; uniform float uHouseTop;
varying vec3 vNormal; varying vec3 vColor; varying vec3 vWorld;
varying float vRough; varying float vAlpha; varying float vMat;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 textured(vec3 base) {
  vec3 p = vWorld;
  if (vMat > 0.5 && vMat < 1.5) {            /* wood grain + door planks */
    float grain = fract((p.x + p.y) * 0.8 + sin(p.z * 3.0 + p.x * 1.2) * 0.08);
    float ring = smoothstep(0.0, 0.25, grain) * smoothstep(1.0, 0.55, grain);
    float plank = smoothstep(0.94, 1.0, fract(p.x * 2.2 + p.y * 0.4));
    return base * (0.86 + 0.2 * ring) * (1.0 - 0.14 * plank);
  }
  if (vMat > 2.5 && vMat < 3.5) {            /* marble veins, subtle — no tile joints */
    float vein = abs(sin((p.x * 0.5 + p.y * 0.8 + p.z * 0.4) * 1.2 + sin(p.x * 1.5 + p.y) * 0.5));
    float v = smoothstep(0.97, 1.0, vein);
    return mix(base, base * 0.7, v * 0.3);
  }
  if (vMat > 3.5 && vMat < 4.5) {            /* concrete speckle, quiet */
    return base * (0.96 + 0.07 * hash(floor(p * 22.0)));
  }
  if (vMat > 5.5 && vMat < 6.5) {            /* carpet pile */
    return base * (0.85 + 0.3 * hash(floor(p * 30.0)));
  }
  if (vMat > 6.5 && vMat < 7.5) {            /* pool water ripple */
    float rip = sin(p.x * 7.0 + sin(p.y * 5.0) * 2.0) * sin(p.y * 6.0);
    return base * (0.9 + 0.25 * rip);
  }
  if (vMat > 7.5 && vMat < 8.5) {            /* grass: patchy blades + mow bands */
    float patch = hash(floor(p.xy * 2.0)) * 0.5 + hash(floor(p.xy * 7.0)) * 0.5;
    float band = 0.5 + 0.5 * sin((p.x + p.y) * 1.1);
    return base * (0.86 + 0.22 * patch + 0.06 * band);
  }
  if (vMat > 8.5 && vMat < 9.5) {            /* roof tiles: courses + staggered joints */
    /* Roof slopes run in x/y with z as height: courses step with the
       slope, so use the in-plane coordinates of the face. */
    float course = fract((p.z * 2.6) + (p.x + p.y) * 0.02);
    float row = floor(p.z * 2.6);
    float joint = fract(p.x * 1.4 + p.y * 1.4 + mod(row, 2.0) * 0.5);
    float jointLine = smoothstep(0.0, 0.06, joint) * smoothstep(1.0, 0.94, joint);
    float courseLine = smoothstep(0.0, 0.12, course) * smoothstep(1.0, 0.88, course);
    float tileTone = 0.92 + 0.16 * hash(vec3(floor(p.x * 1.4 + mod(row, 2.0) * 0.5), floor(p.y * 1.4), row));
    return base * tileTone * (0.82 + 0.18 * jointLine * courseLine);
  }
  if (vMat > 4.5 && vMat < 5.5) {            /* brushed metal */
    return base * (0.94 + 0.1 * hash(vec3(floor(p.x * 60.0), floor(p.y * 60.0), 0.0)));
  }
  if (vMat > 10.5 && vMat < 11.5) {          /* brick courses, staggered perpends */
    float course = fract(p.z * 13.0);
    float row = floor(p.z * 13.0);
    float perp = fract((p.x + p.y) * 2.2 + mod(row, 2.0) * 0.5);
    float mortar = smoothstep(0.0, 0.1, course) * smoothstep(1.0, 0.9, course)
      * smoothstep(0.0, 0.04, perp) * smoothstep(1.0, 0.96, perp);
    float tone = 0.88 + 0.24 * hash(vec3(floor((p.x + p.y) * 2.2 + mod(row, 2.0) * 0.5), row, 0.0));
    return mix(vec3(0.78, 0.74, 0.68), base * tone, 0.25 + 0.75 * mortar);
  }
  if (vMat > 11.5 && vMat < 12.5) {          /* ashlar stone blocks */
    float course = fract(p.z * 2.2);
    float row = floor(p.z * 2.2);
    float joint = fract((p.x + p.y) * 0.85 + mod(row, 2.0) * 0.5);
    float line = smoothstep(0.0, 0.05, course) * smoothstep(1.0, 0.95, course)
      * smoothstep(0.0, 0.025, joint) * smoothstep(1.0, 0.975, joint);
    float tone = 0.92 + 0.14 * hash(vec3(floor((p.x + p.y) * 0.85 + mod(row, 2.0) * 0.5), row, 1.0));
    return base * tone * (0.8 + 0.2 * line) * (0.97 + 0.05 * hash(floor(p * 18.0)));
  }
  if (vMat > 12.5) {                         /* large-format tiles, 600 mm grid */
    float jx = smoothstep(0.0, 0.03, fract(p.x * 1.67)) * smoothstep(1.0, 0.97, fract(p.x * 1.67));
    float jy = smoothstep(0.0, 0.03, fract(p.y * 1.67)) * smoothstep(1.0, 0.97, fract(p.y * 1.67));
    float tone = 0.96 + 0.07 * hash(floor(p.xy * 1.67));
    return base * tone * (0.82 + 0.18 * jx * jy);
  }
  if (vMat > 9.5 && vMat < 10.5) {           /* driveway pavers: 1 m joints */
    float jx = smoothstep(0.0, 0.05, fract(p.x)) * smoothstep(1.0, 0.95, fract(p.x));
    float jy = smoothstep(0.0, 0.05, fract(p.y)) * smoothstep(1.0, 0.95, fract(p.y));
    float tone = 0.94 + 0.1 * hash(floor(p.xy));
    return base * tone * (0.78 + 0.22 * jx * jy);
  }
  /* Plaster / plain: a whisper of render texture, so the walls are not
     flat colour — quiet enough to stay clean at phone size. */
  return base * (0.97 + 0.05 * hash(floor(p * 14.0)));
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 viewDir = normalize(uCam - vWorld);
  if (dot(n, viewDir) < 0.0 && vAlpha < 0.99) n = -n;
  float diff = max(dot(n, uSunDir), 0.0);
  vec3 halfDir = normalize(uSunDir + viewDir);
  float spec = pow(max(dot(n, halfDir), 0.0), mix(8.0, 110.0, 1.0 - vRough)) * (1.0 - vRough) * 0.55;
  vec3 hemi = uSky * (0.5 + 0.5 * n.z) + uGround * (0.5 - 0.5 * n.z);
  vec3 base = textured(vColor);
  /* Ambient occlusion feel: vertical faces darken toward the ground
     (contact shadow where wall meets earth and plinth), so the house
     reads as grounded rather than floating. No ray tracing — a
     height-based approximation. */
  float ao = 1.0 - 0.22 * smoothstep(0.9, 0.0, vWorld.z) * (1.0 - abs(n.z));
  vec3 col = base * (uAmbient + uSunColor * diff + hemi) * ao + uSunColor * spec;
  /* Interior fill (Phase 4): fragments inside the recorded footprint
     get a soft daylight lift by day and a warm lamp fill at dusk and
     night, so furnished rooms read through the glass and in the
     walkthrough instead of sitting black behind a glowing pane.
     The margin keeps the outer wall faces out of it. */
  float inside = step(uHouse.x + 0.25, vWorld.x) * step(vWorld.x, uHouse.y - 0.25)
    * step(uHouse.z + 0.25, vWorld.y) * step(vWorld.y, uHouse.w - 0.25)
    * step(0.08, vWorld.z) * step(vWorld.z, uHouseTop - 0.15);
  col += base * inside * (vec3(0.16, 0.18, 0.2) * (1.0 - clamp(uGlow, 0.0, 1.0))
    + vec3(1.0, 0.6, 0.3) * clamp(uGlow, 0.0, 1.0) * 0.62);
  float alpha = vAlpha;
  if (vMat > 6.5 && vMat < 7.5) {            /* pool / pond water: reflection */
    vec3 wn = normalize(vec3(sin(vWorld.x * 6.0 + vWorld.y * 3.0) * 0.08,
      cos(vWorld.y * 5.0 - vWorld.x * 2.0) * 0.08, 1.0));
    float fres = pow(1.0 - max(dot(wn, viewDir), 0.0), 3.0);
    vec3 refl = uSky * 1.5 + vec3(0.12);
    col = mix(col, refl, 0.25 + 0.6 * fres);
    vec3 wh = normalize(uSunDir + viewDir);
    col += uSunColor * pow(max(dot(wn, wh), 0.0), 90.0) * 0.9;
    /* Warm window light streaking on the water at dusk and night. */
    float streak = pow(0.5 + 0.5 * sin(vWorld.x * 9.0 + sin(vWorld.y * 14.0) * 1.5), 6.0);
    col += vec3(1.0, 0.55, 0.2) * streak * clamp(uGlow, 0.0, 1.0) * 0.35;
  }
  if (vMat > 1.5 && vMat < 2.5) {            /* glass: sky reflection + lit windows */
    float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 2.0);
    /* Not every window is lit at once: the glow varies per window
       (hashed in 4 m cells), so dusk reads as a lived-in house rather
       than a row of identical lamps. The pane goes nearly opaque
       with the glow, because a half-transparent pane over a dark
       interior halves the light and the window reads as unlit. */
    float lit = 0.7 + 0.3 * hash(floor(vWorld * 0.25));
    float glow = clamp(uGlow * lit, 0.0, 1.0);
    /* A stronger sky reflection at glancing angles: the pane reads
       as glass in daylight instead of flat blue. */
    col = mix(col, uSky * 1.6 + vec3(0.25), (0.3 + 0.6 * fres) * (1.0 - glow * 0.85));
    /* Phase 4: the pane stays see-through enough that the furnished
       room behind it reads — sofa, table, pendants — instead of a
       flat amber panel. Warm tint, not an opaque lamp. */
    col = mix(col, vec3(1.0, 0.62, 0.26), glow * 0.42);
    alpha = mix(vAlpha, 0.74, glow);
  }
  float dist = length(uCam - vWorld);
  col = mix(col, uSky, 1.0 - exp(-dist * 0.0022));
  /* Gentle highlight roll-off, so sunlit plaster and glass keep
     detail instead of clipping to white. */
  col = col / (1.0 + 0.22 * max(col - 0.82, vec3(0.0)));
  gl_FragColor = vec4(col, alpha);
}`;

/** Sky backdrop: a fullscreen pass behind the model — vertical gradient
    from horizon to zenith, a glow around the sun's screen position,
    soft procedural clouds in daylight and dusk, faint stars at night.
    Screen-space, not a dome: it is a backdrop, and it is labelled as
    part of the visualisation, not a photograph of a real sky. */
const SKY_VERT = `
attribute vec2 aXY; varying vec2 vUV;
void main() { vUV = aXY * 0.5 + 0.5; gl_Position = vec4(aXY, 0.0, 1.0); }`;
const SKY_FRAG = `
precision mediump float;
uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uSunColor; uniform vec2 uSunPos;
uniform float uCloud; uniform float uStars;
varying vec2 vUV;
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
             mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.13) * 0.28 + noise(p * 4.31) * 0.17; }
void main() {
  vec2 uv = vUV;
  vec3 col = mix(uHorizon, uTop, pow(clamp(uv.y, 0.0, 1.0), 0.75));
  float d = distance(uv, uSunPos);
  col += uSunColor * (0.55 * exp(-d * d * 18.0) + 0.22 * exp(-d * d * 4.0));
  if (uCloud > 0.01) {
    float c = fbm(uv * vec2(3.0, 1.6) + vec2(0.7, 0.2));
    float cl = smoothstep(0.58, 0.78, c) * smoothstep(0.15, 0.55, uv.y) * uCloud;
    col = mix(col, mix(vec3(1.0), uSunColor, 0.25), cl * 0.75);
  }
  if (uStars > 0.01) {
    vec2 g = floor(uv * vec2(160.0, 90.0));
    float s = step(0.997, hash2(g)) * smoothstep(0.35, 0.8, uv.y);
    col += vec3(0.9) * s * uStars;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

function mat4Multiply(a: number[], b: number[]): number[] {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    for (let k = 0; k < 4; k++) o[c * 4 + r] = (o[c * 4 + r] ?? 0) + a[k * 4 + r]! * b[c * 4 + k]!;
  return o;
}
function perspective(fovDeg: number, aspect: number, near: number, far: number): number[] {
  const f = 1 / Math.tan((fovDeg * Math.PI) / 360);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
}
function lookAt(eye: V3, target: V3, up: V3): number[] {
  const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const z = norm(sub(eye, target));
  const x = norm(cross(up, z));
  const y = cross(z, x);
  return [
    x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
    -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]),
    -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]),
    -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]), 1,
  ];
}
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (t: number) => t * t * (3 - 2 * t);

type LightPreset = {
  clear: V3; sunDir: V3 | null; sunColor: V3; ambient: V3; sky: V3; groundHemi: V3;
  groundColor: V3; glow: number; shadowAlpha: number; label: string;
  /** Sky backdrop: zenith and horizon colours, cloud strength, star strength. */
  skyTop: V3; skyHorizon: V3; cloud: number; stars: number;
};
const LIGHTS: Record<LightMode, LightPreset> = {
  day: {
    clear: [0.62, 0.76, 0.9], sunDir: null, sunColor: [1, 0.95, 0.85],
    ambient: [0.37, 0.38, 0.4], sky: [0.32, 0.4, 0.52], groundHemi: [0.3, 0.28, 0.24],
    groundColor: [0.38, 0.5, 0.31], glow: 0, shadowAlpha: 0.22,
    skyTop: [0.3, 0.52, 0.78], skyHorizon: [0.78, 0.86, 0.94], cloud: 0.9, stars: 0,
    label: "Day — real sun for the date and time below",
  },
  dusk: {
    /* Sun low in front of the entrance facade (the +y wall the default
       camera faces), not behind the house: with the sun at -y the
       whole front sat in shade and the house read as a near-
       silhouette with no lit windows visible. Ambient and sky are
       lifted for the same reason; glow is near night strength so the
       windows clearly read as lit. */
    clear: [0.85, 0.62, 0.47], sunDir: [-0.62, 0.58, 0.3], sunColor: [1.15, 0.62, 0.34],
    ambient: [0.37, 0.34, 0.37], sky: [0.46, 0.38, 0.45], groundHemi: [0.27, 0.22, 0.17],
    groundColor: [0.34, 0.44, 0.27], glow: 0.95, shadowAlpha: 0.2,
    skyTop: [0.42, 0.28, 0.42], skyHorizon: [0.98, 0.62, 0.38], cloud: 0.7, stars: 0.15,
    label: "Dusk — low warm sun, windows lit",
  },
  night: {
    clear: [0.03, 0.06, 0.14], sunDir: [0.4, 0.3, 0.85], sunColor: [0.22, 0.3, 0.48],
    ambient: [0.1, 0.13, 0.22], sky: [0.1, 0.14, 0.28], groundHemi: [0.04, 0.05, 0.07],
    groundColor: [0.09, 0.13, 0.1], glow: 1, shadowAlpha: 0.16,
    skyTop: [0.02, 0.04, 0.1], skyHorizon: [0.07, 0.11, 0.21], cloud: 0.15, stars: 1,
    label: "Night — moonlight, windows glowing",
  },
};

/** Lighting scenarios (ARCHSPHERE Render): seven times of day over the
    three rendered light modes. Morning / midday / afternoon use the
    project's real sun where coordinates are recorded, with the sun
    angle set for the time of day; sunset and golden hour are warm
    low-sun presets; dusk and night light the windows. */
export type Scenario = "morning" | "midday" | "afternoon" | "sunset" | "golden" | "dusk" | "night";
const SCENARIOS: Record<Scenario, { base: LightMode; sunDir?: V3; sunColor?: V3; label: string }> = {
  morning: { base: "day", sunDir: [0.9, -0.4, 0.35], label: "Morning — low cool sun from the east" },
  midday: { base: "day", sunDir: [0.2, -0.2, 0.95], label: "Midday — high sun, short shadows" },
  afternoon: { base: "day", sunDir: [-0.7, -0.5, 0.55], label: "Afternoon — warm sun from the west" },
  sunset: { base: "dusk", sunDir: [-0.8, 0.45, 0.14], sunColor: [1.15, 0.58, 0.3], label: "Sunset — low orange sun" },
  golden: { base: "dusk", sunDir: [-0.75, 0.5, 0.22], sunColor: [1.2, 0.75, 0.42], label: "Golden hour — warm low light, long shadows" },
  dusk: { base: "dusk", label: "Dusk — low warm sun, windows lit" },
  night: { base: "night", label: "Night — moonlight, windows glowing" },
};
/** Quality presets (ARCHSPHERE Render): Draft 1024, Standard 2048,
    High 3072, Ultra 4096 px wide. */
export const QUALITY_PRESETS = { Draft: 1024, Standard: 2048, High: 3072, Ultra: 4096 } as const;
export type QualityPreset = keyof typeof QUALITY_PRESETS;

/** Phase 4 model-based gallery (Complete Test House only): five
    offline Blender Cycles path-traces of the exported model —
    exterior Midday/Dusk, living Midday/Dusk, kitchen Midday —
    re-rendered 2026-12-28 with the normals fault fixed, interiors
    re-framed from the corners and glass emission lowered so rooms
    read through the glass. House and furniture are the model; lawn,
    trees, hedges and bollard lights are presentation context. No
    pool is shown: the model has no pool. These are candidate
    renders for the founder's phone check — the hero picture above
    is unchanged until he approves a swap. */
const PHASE4_GALLERY = [
  { src: phase4ExteriorMidday, title: "Exterior — Midday", file: "phase4-exterior-midday.webp",
    alt: "Blender Cycles render of the Complete Test House exterior at midday, stone ground floor, timber first floor, pitched roof, balcony and driveway" },
  { src: phase4ExteriorDusk, title: "Exterior — Dusk", file: "phase4-exterior-dusk.webp",
    alt: "Blender Cycles render of the Complete Test House exterior at dusk, warm furnished rooms visible through the glass" },
  { src: phase4LivingMidday, title: "Interior · Living room — Midday", file: "phase4-interior-living-midday.webp",
    alt: "Blender Cycles render inside the living room at midday, sofa and coffee table with daylight through the front glass" },
  { src: phase4LivingDusk, title: "Interior · Living room — Dusk", file: "phase4-interior-living-dusk.webp",
    alt: "Blender Cycles render inside the living room at dusk, warm pendant light and the garden darkening beyond the glass" },
  { src: phase4KitchenMidday, title: "Interior · Kitchen — Midday", file: "phase4-interior-kitchen-midday.webp",
    alt: "Blender Cycles render inside the kitchen at midday, island and counter runs with daylight through the tall window" },
] as const;

/** Photoreal v6 model-based gallery (Complete Test House only): six
    offline Blender Cycles path-traces of the exported model, rendered
    2026-12-28 at 1920×1080, 128 samples — exterior Midday/Dusk,
    living room Midday/Dusk, kitchen Midday, bedroom Midday. The new
    gallery set, shown after the Phase 4 set; the Phase 4 set stays.
    House and furniture are the model; lawn, trees and hedges are
    presentation context. Model-based render — visualisation, not a
    photograph of a built house. No STYLARC-grade photorealism is
    claimed. The hero picture above is unchanged until Fatai approves
    a swap. */
const V6_GALLERY = [
  { src: v6ExteriorMidday, title: "Exterior Midday", file: "v6-exterior-midday.webp",
    alt: "Blender Cycles v6 render of the Complete Test House exterior at midday, stone ground floor, timber first floor, pitched roof, balcony and driveway" },
  { src: v6ExteriorDusk, title: "Exterior Dusk", file: "v6-exterior-dusk.webp",
    alt: "Blender Cycles v6 render of the Complete Test House exterior at dusk, warm furnished rooms visible through the glass" },
  { src: v6LivingMidday, title: "Living Room Midday", file: "v6-interior-living-midday.webp",
    alt: "Blender Cycles v6 render inside the living room at midday, sofa and coffee table with daylight through the front glass" },
  { src: v6LivingDusk, title: "Living Room Dusk", file: "v6-interior-living-dusk.webp",
    alt: "Blender Cycles v6 render inside the living room at dusk, warm pendant light and the garden darkening beyond the glass" },
  { src: v6KitchenMidday, title: "Kitchen Midday", file: "v6-interior-kitchen-midday.webp",
    alt: "Blender Cycles v6 render inside the kitchen at midday, island and counter runs with daylight through the tall window" },
  { src: v6BedroomMidday, title: "Bedroom Midday", file: "v6-interior-bedroom-midday.webp",
    alt: "Blender Cycles v6 render inside a bedroom at midday, bed and wardrobe with daylight through the window" },
] as const;

export function RenderView({ data, elements, compact = false, initialLight = "day", heightClass = "h-[420px]", heroAction = false }: {
  data: Detail; elements: Element[]; compact?: boolean; initialLight?: LightMode; heightClass?: string;
  /** Studio: the picture button is the first, large action directly under the 3D view. */
  heroAction?: boolean;
}) {
  const p = data.project!;
  const queryClient = useQueryClient();
  const tools = useTools(p.id);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<WebGLRenderingContext | null>(null);
  const progRef = useRef<WebGLProgram | null>(null);
  const skyProgRef = useRef<WebGLProgram | null>(null);
  const [webglError, setWebglError] = useState("");
  const [light, setLight] = useState<LightMode>(initialLight);
  const [scenario, setScenario] = useState<Scenario>(
    initialLight === "dusk" ? "dusk" : initialLight === "night" ? "night" : "midday");
  const pickScenario = (s: Scenario) => { setScenario(s); setLight(SCENARIOS[s].base); };
  /* Rendered picture view (Complete Test House only): a photorealistic
     picture of this model — eye level from the driveway, real
     proportions, real weight — is the first thing shown. The live WebGL
     model stays underneath as "Explore the model". Other projects have
     no picture yet, so they open straight on the model. The picture is
     a Blender Cycles path-trace of the exported model itself (see
     audits/2026-12-28-front-windows/render_cycles.py), not a photograph
     of a built house — the panel says so. It replaced the earlier
     AI-generated picture on 2026-12-28 because that picture showed a
     grander house than the model: floor-to-ceiling glass, a wide
     balcony and a front gable the model does not have. */
  const isTestHouse = p.name === "Complete Test House — Lagos, Nigeria";
  const showPicture = isTestHouse && !compact;
  const [view, setView] = useState<"picture" | "model">(showPicture ? "picture" : "model");
  const isDuskPicture = scenario === "sunset" || scenario === "golden" || scenario === "dusk" || scenario === "night";
  const pictureSrc = isDuskPicture ? testHouseDusk : testHouseDay;
  const pictureFile = `${slugName(p.name)}-rendered-picture-${isDuskPicture ? "dusk" : "midday"}.webp`;
  /** LightMix-style lighting groups: sun strength, warmth, cool ambient
      and interior lights, adjusted independently after the render. */
  const [lightMix, setLightMix] = useState({ sun: 1, warm: 1, cool: 1, interior: 1 });
  const [mode, setMode] = useState<CamMode>("orbit");
  /* Default view: near-front of the entrance facade (the +y side, where
     the front door is), at a low hero angle — the house faces the viewer
     at first glance on a phone, instead of a 3/4 rear view. */
  const [yaw, setYaw] = useState(165);
  const [pitch, setPitch] = useState(18);
  const [zoom, setZoom] = useState(1.15);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("12:00");
  const [quality, setQuality] = useState<1024 | 2048 | 3072 | 4096>(2048);
  const qualityPreset = (Object.keys(QUALITY_PRESETS) as QualityPreset[])
    .find((k) => QUALITY_PRESETS[k] === quality) ?? "Standard";
  const pickQuality = (q: QualityPreset) => setQuality(QUALITY_PRESETS[q]);
  /* Performance: Balanced draws the live view at 0.6× backing
     resolution on small screens — the model is identical, the frame
     is cheaper. Picture exports always use the chosen quality. */
  const [perfMode, setPerfMode] = useState<"full" | "balanced">("full");
  /* Cutaway: hide the roof so the rooms inside can be inspected. */
  const [showRoof, setShowRoof] = useState(true);
  /* True 3D exploded view (Phase 4): the roof lifts as its own layer,
     the first floor lifts above the ground floor, dashed vertical
     guides tie the layers back to the footprint. Animated, and the
     OBJ export always writes the unexploded model. */
  const [exploded, setExploded] = useState(false);
  const [explodeAmt, setExplodeAmt] = useState(0);
  useEffect(() => {
    const target = exploded ? 1 : 0;
    if (explodeAmt === target) return;
    let raf = 0; let last = performance.now(); let current = explodeAmt;
    const step = (now: number) => {
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
      const next = current + Math.sign(target - current) * dt * 1.5;
      current = Math.abs(target - next) < 0.02 ? target : Math.max(0, Math.min(1, next));
      setExplodeAmt(current);
      if (current !== target) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exploded]);
  /* Floor navigation for the walkthrough: which floor the room jumps
     offer, and which floor a saved viewpoint belongs to. */
  const maxFloor = data.rooms.length ? Math.max(...data.rooms.map((r) => r.floor)) : 0;
  const [walkFloor, setWalkFloor] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");
  const [walkRoom, setWalkRoom] = useState("");
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  /* ---- Element selection and editing in the 3D view (Phase 2) ---- */
  const [selectedBox, setSelectedBox] = useState<string | null>(null);
  const [selectedBoxElementId, setSelectedBoxElementId] = useState<number | null>(null);
  const [hiddenNames, setHiddenNames] = useState<Set<string>>(new Set());
  const [lockedIds, setLockedIds] = useState<Set<number>>(new Set());
  const [history3d, setHistory3d] = useState<{ label: string; undo: () => Promise<void>; redo: () => Promise<void> }[]>([]);
  const [redo3d, setRedo3d] = useState<typeof history3d>([]);
  const [historyNote, setHistoryNote] = useState("");
  const [editError, setEditError] = useState("");
  /* Saved walkthrough viewpoints (Phase 3): camera + light, on the record. */
  const wf = useQuery({
    queryKey: ["workflow", p.id],
    queryFn: () => api.getWorkflow({ projectId: p.id }),
  });
  const [vpName, setVpName] = useState("");
  const viewpoints = wf.data?.viewpoints ?? [];
  const saveViewpoint = useMutation({
    mutationFn: (name: string) => api.saveViewpoint({
      projectId: p.id, name,
      cameraJson: JSON.stringify({
        mode, yaw, pitch, zoom, walkPos, lookYaw, lookPitch, scenario,
      }),
      floor: mode === "walk" ? walkFloor : null, light: scenario,
    }),
    onSuccess: () => { setVpName(""); setMessage("Viewpoint saved — return to this exact view any time, and pin comments to it in Studio → Workflow."); queryClient.invalidateQueries({ queryKey: ["workflow", p.id] }); },
    onError: (e) => setEditError(e instanceof Error ? e.message : "That viewpoint couldn't be saved."),
  });
  const deleteViewpoint = useMutation({
    mutationFn: (id: number) => api.deleteViewpoint({ id }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["workflow", p.id] }),
  });
  const goToViewpoint = (cameraJson: string) => {
    try {
      const c = JSON.parse(cameraJson) as {
        mode?: CamMode; yaw?: number; pitch?: number; zoom?: number;
        walkPos?: V3; lookYaw?: number; lookPitch?: number; scenario?: Scenario;
      };
      if (c.mode) setMode(c.mode);
      if (c.yaw != null) setYaw(c.yaw);
      if (c.pitch != null) setPitch(c.pitch);
      if (c.zoom != null) setZoom(c.zoom);
      if (c.walkPos) setWalkPos(c.walkPos);
      if (c.lookYaw != null) setLookYaw(c.lookYaw);
      if (c.lookPitch != null) setLookPitch(c.lookPitch);
      if (c.scenario) pickScenario(c.scenario);
      setMessage("Viewpoint restored.");
    } catch { setEditError("That viewpoint couldn't be opened."); }
  };

  const baseBoxes = useMemo(() => {
    const all = buildBoxes(data, elements);
    return all.filter((b) => {
      if (!showRoof && /^(Roof|Ridge|Fascia|Gable)/.test(b.name)) return false;
      if (hiddenNames.has(b.name)) return false;
      return true;
    });
  }, [data, elements, showRoof, hiddenNames]);
  /* Exploded layers: roof (slopes, gables, fascia, ridge, gutters)
     lifts highest; everything whose base sits on the first floor
     (walls, windows, furniture, balcony) lifts above the ground
     floor; site and ground floor stay. Downpipes stay as guides. */
  const layerLift = useCallback((b: Box): number => {
    if (b.site) return 0;
    if (/^(Roof|Ridge|Fascia|Gable|Gutter)/.test(b.name)) return 3.4;
    const minZ = Math.min(...b.corners.map((c) => c[2]));
    return minZ >= 3.05 ? 1.7 : 0;
  }, []);
  const boxes = useMemo(() => {
    if (explodeAmt <= 0.001) return baseBoxes;
    return baseBoxes.map((b) => {
      const lift = layerLift(b) * explodeAmt;
      if (!lift) return b;
      return { ...b, corners: b.corners.map(([x, y, z]): V3 => [x, y, z + lift]) };
    });
  }, [baseBoxes, explodeAmt, layerLift]);
  /* Recorded footprint (rooms + walls) for the interior-light fill
     and the exploded guides — the house itself, not the plot. */
  const footprint = useMemo(() => {
    const xs = [...data.rooms.map((r) => r.x), ...data.rooms.map((r) => r.x + r.width),
      ...(data.walls ?? []).flatMap((w) => [w.x1M, w.x2M])];
    const ys = [...data.rooms.map((r) => r.y), ...data.rooms.map((r) => r.y + r.length),
      ...(data.walls ?? []).flatMap((w) => [w.y1M, w.y2M])];
    if (!xs.length || !ys.length) return null;
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }, [data.rooms, data.walls]);
  const bounds = useMemo(() => {
    /* Site boxes (driveway, trees) are left out, so the camera frames
       the house, not the plot. */
    const framed = boxes.filter((b) => !b.site);
    const list = framed.length ? framed : boxes;
    if (!list.length) return { x: 0, y: 0, z: 0, span: 10, minX: 0, maxX: 0, minY: 0, maxY: 0, maxZ: 3 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = 0;
    for (const b of list) for (const [x, y, z] of b.corners) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      maxZ = Math.max(maxZ, z);
    }
    return {
      x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: maxZ / 2,
      span: Math.max(maxX - minX, maxY - minY, 4) * (explodeAmt > 0.001 ? 1.18 : 1),
      minX, maxX, minY, maxY, maxZ,
    };
  }, [boxes, explodeAmt]);
  /* The recorded plot is 30 m × 45 m; the grass plane is that size,
     centred on the house, instead of an arbitrary square. The centre
     comes from rooms and walls together, as in buildBoxes. */
  const plot = useMemo(() => {
    if (!data.rooms.length && !(data.walls ?? []).length) return null;
    const xs = [...data.rooms.map((r) => r.x), ...data.rooms.map((r) => r.x + r.width),
      ...(data.walls ?? []).flatMap((w) => [w.x1M, w.x2M])];
    const ys = [...data.rooms.map((r) => r.y), ...data.rooms.map((r) => r.y + r.length),
      ...(data.walls ?? []).flatMap((w) => [w.y1M, w.y2M])];
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    return { x0: cx - 15, x1: cx + 15, y0: cy - 22.5, y1: cy + 22.5 };
  }, [data.rooms, data.walls]);

  /* Walkthrough camera: eye height inside the recorded rooms. */
  const [walkPos, setWalkPos] = useState<V3 | null>(null);
  /* Start on the driveway facing the front door (yaw 180° = looking
     toward −y): a live arrival at the house, not a blank stretch of
     the front wall from 4 m away. Room jumps reset the look to 0°. */
  const [lookYaw, setLookYaw] = useState(180);
  const [lookPitch, setLookPitch] = useState(0);
  const roomCentre = useCallback((r: Detail["rooms"][number]): V3 =>
    [r.x + r.width / 2, r.y + r.length / 2, r.floor * 3.1 + 1.6], []);
  const goToRoom = useCallback((r: Detail["rooms"][number]) => {
    const c = roomCentre(r);
    setWalkPos([c[0], Math.max(bounds.minY + 0.6, c[1] - Math.min(2.2, r.length / 2 - 0.4)), c[2]]);
    setLookYaw(0); setLookPitch(0); setWalkRoom(r.name);
  }, [roomCentre, bounds.minY]);
  /* Studio's furnished-room cards walk straight into a room here. */
  useEffect(() => {
    const onWalkRoom = (e: Event) => {
      const roomId = (e as CustomEvent<{ roomId?: number }>).detail?.roomId;
      const r = data.rooms.find((rm) => rm.id === roomId);
      if (!r) return;
      setView("model"); setMode("walk"); setWalkFloor(r.floor);
      goToRoom(r);
    };
    window.addEventListener("archsphere-walk-room", onWalkRoom);
    return () => window.removeEventListener("archsphere-walk-room", onWalkRoom);
  }, [data.rooms, goToRoom]);

  /* Phase 5 ARCHSPHERE LIVE: the LIVE panel (presentation mode, day/
     night, lighting presets, staircase) drives this same 3D view, so
     what the client sees change is the real model, not a copy. */
  useEffect(() => {
    const onLiveScene = (e: Event) => {
      const d = (e as CustomEvent<{
        scene?: string; scenario?: Scenario; roomId?: number;
        lightMix?: { sun: number; warm: number; cool: number; interior: number };
      }>).detail ?? {};
      setView("model");
      if (d.scenario) pickScenario(d.scenario);
      if (d.lightMix) setLightMix(d.lightMix);
      if (d.scene === "exterior") {
        setMode("orbit"); setExploded(false); setYaw(165); setPitch(18); setZoom(1.15);
        setMessage("Presentation — exterior view.");
      } else if (d.scene === "exploded") {
        setMode("orbit"); setExploded(true);
        setMessage("Presentation — exploded model.");
      } else if (d.scene === "tour") {
        setExploded(false); setMode("tour");
        tourPosRef.current = { seg: 0, t: 0 }; tourPhaseRef.current = 0;
        setTourSeg(0); setTourCaptionPhase(0); setTourPlaying(true);
        setMessage("Presentation — guided tour playing.");
      } else if (d.scene === "room" && d.roomId != null) {
        const r = data.rooms.find((rm) => rm.id === d.roomId);
        if (r) {
          setExploded(false); setMode("walk"); setWalkFloor(r.floor); goToRoom(r);
          setMessage(`Presentation — inside ${r.name}.`);
        }
      } else if (d.scene === "stairs-up" || d.scene === "stairs-down") {
        const target = d.scene === "stairs-up" ? walkFloor + 1 : walkFloor - 1;
        const stair = data.rooms.find((rm) => rm.floor === target && /stair/i.test(`${rm.name} ${rm.kind}`));
        const anyRoom = stair ?? data.rooms.find((rm) => rm.floor === target);
        if (anyRoom) {
          setExploded(false); setMode("walk"); setWalkFloor(target); goToRoom(anyRoom);
          setMessage(stair
            ? `Up the staircase — ${anyRoom.name}, floor ${target}.`
            : `Floor ${target} — no staircase space is recorded on that floor, so this is a floor jump, not a stair climb.`);
        }
      }
    };
    window.addEventListener("archsphere-live-scene", onLiveScene);
    return () => window.removeEventListener("archsphere-live-scene", onLiveScene);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.rooms, goToRoom, walkFloor]);

  /* Guided tour (interactive, not a video file): stops from the recorded rooms. */
  const tourStops = useMemo(() => {
    const find = (re: RegExp) => data.rooms.find((r) => re.test(`${r.name} ${r.kind}`));
    const living = find(/living|lounge|family/i);
    const kitchen = find(/kitchen/i);
    const outdoor = find(/pool|garden|terrace|yard|courtyard/i);
    const entrance = find(/entrance|hall|foyer|porch|lobby/i) ?? living;
    const s = bounds.span;
    const stops: { caption: string; eye: V3; target: V3 }[] = [
      { caption: `Aerial arrival — ${p.name} from above`,
        /* Same framing as the Orbit camera (yaw 145°, pitch 24°,
           distance 1.9× span, zoom 1.15), which is known to frame the model. */
        eye: [bounds.x + s * 0.87, bounds.y + s * 1.24, bounds.z + s * 0.67],
        target: [bounds.x, bounds.y, bounds.z] },
      { caption: entrance ? `Front door — into the ${entrance.name}` : "Front door",
        /* Approach from the entrance side (driveway), where the door is. */
        eye: [entrance ? roomCentre(entrance)[0] : bounds.x, bounds.maxY + 8, 2.1],
        target: entrance ? roomCentre(entrance) : [bounds.x, bounds.y, 1.6] },
    ];
    if (living) stops.push({ caption: `Living room — ${living.name}`,
      eye: [living.x + 0.7, living.y + 0.7, living.floor * 3.1 + 1.7],
      target: roomCentre(living) });
    if (kitchen) stops.push({ caption: `Kitchen — ${kitchen.name}`,
      eye: [kitchen.x + 0.7, kitchen.y + 0.7, kitchen.floor * 3.1 + 1.7],
      target: roomCentre(kitchen) });
    stops.push(outdoor
      ? { caption: `Outside — ${outdoor.name}`,
          eye: [outdoor.x + outdoor.width / 2, outdoor.y - 7.5, 2.4],
          target: [outdoor.x + outdoor.width / 2, outdoor.y + outdoor.length / 2, 0.6] }
      : { caption: "Driveway side — looking back at the house",
          eye: [bounds.x, bounds.maxY + s * 0.55, 2.4],
          target: [bounds.x, bounds.y, bounds.z] });
    stops.push({ caption: "Aerial finish — the whole design",
      eye: [bounds.x + s * 0.87, bounds.y + s * 1.24, bounds.z + s * 0.67],
      target: [bounds.x, bounds.y, bounds.z] });
    return stops;
  }, [data.rooms, bounds, p.name, roomCentre]);
  const [tourSeg, setTourSeg] = useState(0);
  const [tourCaptionPhase, setTourCaptionPhase] = useState(0);
  const [tourPlaying, setTourPlaying] = useState(false);
  /* Tour position lives in a ref and frames are drawn imperatively in
     the rAF loop; React state changes only when the segment or the
     caption changes, not on every animation frame. */
  const tourPosRef = useRef({ seg: 0, t: 0 });
  const tourPhaseRef = useRef(0);
  const renderRef = useRef<((w: number, h: number, cam?: { eye: V3; target: V3 }) => boolean) | null>(null);
  /* Draw one frame right now, inside the click handler that asked for
     it, with the camera passed explicitly because the mode state has
     not applied yet inside the handler. Entry, restart, pause and
     next stop all show their frame immediately instead of waiting
     for the next effect or animation frame. */
  const drawNow = useCallback((cam?: { eye: V3; target: V3 }) => {
    const canvas = canvasRef.current;
    if (!canvas || !renderRef.current) return;
    try {
      const scale = perfMode === "balanced" ? 0.6 : 1;
      renderRef.current(Math.round((canvas.clientWidth || 800) * scale), Math.round((canvas.clientHeight || 420) * scale), cam);
    } catch (e) {
      setWebglError(e instanceof Error ? e.message : "The shaded render could not be drawn.");
    }
  }, [perfMode]);
  const tourCamAt = useCallback((seg: number, t: number) => {
    const a = tourStops[Math.min(seg, tourStops.length - 1)]!;
    const b = tourStops[Math.min(seg + 1, tourStops.length - 1)]!;
    /* Clamp both ends: smooth() outside [0,1] extrapolates the camera
       far past the stops, which is how the aerial arrival once
       rendered as clear colour alone (see the dt clamp below). */
    const s = smooth(Math.max(0, Math.min(1, t)));
    return { eye: lerp3(a.eye, b.eye, s), target: lerp3(a.target, b.target, s) };
  }, [tourStops]);
  const tourCaption = useMemo(() => {
    const a = tourStops[Math.min(tourSeg, tourStops.length - 1)]!;
    const b = tourStops[Math.min(tourSeg + 1, tourStops.length - 1)]!;
    return tourCaptionPhase === 0 ? a.caption : b.caption;
  }, [tourStops, tourSeg, tourCaptionPhase]);
  useEffect(() => {
    if (mode !== "tour" || !tourPlaying) return;
    let raf = 0; let last = performance.now();
    const step = (now: number) => {
      /* Clamp dt at zero as well as above. `last` starts as
         performance.now(), and a first rAF timestamp can be far
         smaller than that in some browsers/webviews; unclamped, the
         first dt was hugely negative, t plunged far below zero and
         the aerial-arrival camera extrapolated kilometres away, so
         the opening frame was clear colour only while later stops
         (which reset t) drew correctly. */
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000)); last = now;
      const pos = tourPosRef.current;
      pos.t += dt / 5; // ~5s per slow camera move
      if (pos.t >= 1) {
        if (pos.seg >= tourStops.length - 2) {
          pos.t = 1;
          tourPhaseRef.current = 1;
          setTourCaptionPhase(1);
          setTourPlaying(false);
        } else {
          pos.seg += 1; pos.t = 0;
          tourPhaseRef.current = 0;
          setTourSeg(pos.seg);
          setTourCaptionPhase(0);
        }
      } else {
        /* Only touch React state when the caption actually changes,
           not on every animation frame. */
        const phase = pos.t < 0.45 ? 0 : 1;
        if (phase !== tourPhaseRef.current) {
          tourPhaseRef.current = phase;
          setTourCaptionPhase(phase);
        }
      }
      drawNow();
      if (tourPosRef.current.t < 1 || tourPosRef.current.seg < tourStops.length - 2)
        raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    /* Entering the tour mounts the caption bar and controls and the
       page may scroll the canvas into view; redraw once after that
       settles so the opening frame is the settled size. */
    const settle = setTimeout(() => drawNow(), 350);
    return () => { cancelAnimationFrame(raf); clearTimeout(settle); };
  }, [mode, tourPlaying, tourStops.length, drawNow]);

  /* Switching back to the model re-draws the canvas at its real size:
     while the picture was showing, the canvas was hidden and its
     backing store was the fallback size. */
  useEffect(() => {
    if (view !== "model") return;
    const t = setTimeout(() => drawNow(), 60);
    return () => clearTimeout(t);
  }, [view, drawNow]);

  const when = useMemo(() => {
    const d = new Date(`${date}T${time}:00Z`);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [date, time]);
  const sun = useMemo(() => {
    if (p.latitude == null || p.longitude == null) return null;
    return solarPosition(p.latitude, p.longitude, when);
  }, [p.latitude, p.longitude, when]);
  const preset = LIGHTS[light];
  const scenarioDef = SCENARIOS[scenario];
  const sunDir: V3 = scenarioDef.sunDir ?? preset.sunDir ?? (sun && sun.isDaylight
    ? [sun.sunVector.x, sun.sunVector.y, Math.max(0.08, sun.sunVector.z)]
    : [0.5, -0.4, 0.85]);
  const sunColorBase: V3 = scenarioDef.sunColor ?? (light === "day" && sun && sun.isDaylight
    ? (() => { const t = Math.min(1, Math.max(0, sun.altitudeDeg / 60)); return [1, 0.62 + 0.33 * t, 0.38 + 0.47 * t]; })()
    : preset.sunColor);
  /* LightMix groups applied on top of the scenario: sun strength,
     warmth, cool ambient and interior lights. */
  const sunColor: V3 = [
    sunColorBase[0] * lightMix.sun * (1 + 0.15 * (lightMix.warm - 1)),
    sunColorBase[1] * lightMix.sun,
    sunColorBase[2] * lightMix.sun * (1 - 0.1 * (lightMix.warm - 1)),
  ];
  const ambientMix: V3 = preset.ambient.map((v) => v * lightMix.cool) as V3;
  const glowMix = preset.glow * lightMix.interior;
  const sunLabelText = scenario === "morning" || scenario === "midday" || scenario === "afternoon"
    ? (sun ? sunLabel(sun) : "No coordinates recorded — a default sun is used. Record the project place for the real sun.")
    : scenarioDef.label;

  const camera = useCallback((): { eye: V3; target: V3 } => {
    /* The 45° field of view is vertical, so on a portrait canvas the
       horizontal slice is much narrower than on a landscape one. Pull
       the camera back in proportion when the canvas is narrower than
       it is tall, so the whole house still fits at first glance on a
       phone. Landscape canvases are unchanged, and the walkthrough
       (first-person, inside the house) is untouched. */
    const canvas = canvasRef.current;
    const aspect = canvas && canvas.clientHeight > 0 ? canvas.clientWidth / canvas.clientHeight : 1.4;
    const fit = aspect < 1 ? Math.max(0.6, aspect) : 1;
    if (mode === "tour") {
      const cam = tourCamAt(tourPosRef.current.seg, tourPosRef.current.t);
      const t = cam.target;
      return { eye: [t[0] + (cam.eye[0] - t[0]) / fit, t[1] + (cam.eye[1] - t[1]) / fit, t[2] + (cam.eye[2] - t[2]) / fit], target: t };
    }
    if (mode === "walk") {
      const pos = walkPos ?? [bounds.x, bounds.maxY + 4, 1.7] as V3;
      const yr = (lookYaw * Math.PI) / 180, pr = (lookPitch * Math.PI) / 180;
      const fwd: V3 = [Math.sin(yr) * Math.cos(pr), Math.cos(yr) * Math.cos(pr), Math.sin(pr)];
      return { eye: pos, target: [pos[0] + fwd[0] * 10, pos[1] + fwd[1] * 10, pos[2] + fwd[2] * 10] };
    }
    const yr = (yaw * Math.PI) / 180, pr = (pitch * Math.PI) / 180;
    /* 1.9× span: the whole house (17 m wide, 8 m tall) fits a phone
       frame at 45° FOV from a 3/4 angle. 1.4× cropped the sides. The
       `fit` factor above already pulled the camera back on portrait
       canvases; the zoom the user chose still applies on top. */
    const dist = (bounds.span * 1.9) / (zoom * fit);
    return {
      eye: [bounds.x + dist * Math.cos(pr) * Math.sin(yr),
        bounds.y - dist * Math.cos(pr) * Math.cos(yr),
        bounds.z + dist * Math.sin(pr)],
      target: [bounds.x, bounds.y, bounds.z],
    };
  }, [mode, tourCamAt, walkPos, lookYaw, lookPitch, yaw, pitch, zoom, bounds]);

  const render = useCallback((width: number, height: number, camOverride?: { eye: V3; target: V3 }) => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    let gl = glRef.current;
    if (!gl) {
      /* alpha: false — the drawing buffer is opaque. Without it the
         translucent shadow and glass fragments write alpha < 1 into
         the buffer, and the canvas composites over the light app
         background: at dusk the shadows washed out into pale
         blue-grey rectangles instead of reading as shadows. */
      gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: true, alpha: false });
      if (!gl) { setWebglError("WebGL is not available in this browser, so no shaded render can be drawn here."); return false; }
      glRef.current = gl;
    }
    const compile = (type: number, src: string) => {
      const sh = gl!.createShader(type)!;
      gl!.shaderSource(sh, src);
      gl!.compileShader(sh);
      if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS)) throw new Error(`Shader: ${gl!.getShaderInfoLog(sh)}`);
      return sh;
    };
    if (!progRef.current) {
      const prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      progRef.current = prog;
    }
    const prog = progRef.current;
    gl.useProgram(prog);
    // Resizing a canvas clears its drawing buffer. The tour re-renders
    // every animation frame, so only resize on a real size change —
    // otherwise the compositor can present the cleared (blank) buffer.
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.clearColor(preset.clear[0], preset.clear[1], preset.clear[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const { eye, target } = camOverride ?? camera();
    const view = lookAt(eye, target, [0, 0, 1]);
    const proj = perspective(mode === "walk" ? 62 : 45, width / height, 0.1, 1000);
    const mvp = mat4Multiply(proj, view);
    /* Sky backdrop first: gradient, sun glow, clouds, stars. The sun's
       screen position comes from projecting a point far along the sun
       direction through the same view, so the glow sits where the
       light actually comes from. */
    if (!skyProgRef.current) {
      const sky = gl.createProgram()!;
      gl.attachShader(sky, compile(gl.VERTEX_SHADER, SKY_VERT));
      gl.attachShader(sky, compile(gl.FRAGMENT_SHADER, SKY_FRAG));
      gl.linkProgram(sky);
      skyProgRef.current = sky;
    }
    {
      const sky = skyProgRef.current;
      gl.useProgram(sky);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      const sd = Math.hypot(sunDir[0], sunDir[1], sunDir[2]) || 1;
      const sp: V3 = [target[0] + (sunDir[0] / sd) * 100, target[1] + (sunDir[1] / sd) * 100, target[2] + (sunDir[2] / sd) * 100];
      const cx4 = mvp[0]! * sp[0] + mvp[4]! * sp[1] + mvp[8]! * sp[2] + mvp[12]!;
      const cy4 = mvp[1]! * sp[0] + mvp[5]! * sp[1] + mvp[9]! * sp[2] + mvp[13]!;
      const cw4 = mvp[3]! * sp[0] + mvp[7]! * sp[1] + mvp[11]! * sp[2] + mvp[15]!;
      const sunUV: [number, number] = cw4 > 0 ? [(cx4 / cw4 + 1) / 2, (cy4 / cw4 + 1) / 2] : [0.5, -1];
      const skyBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const aXY = gl.getAttribLocation(sky, "aXY");
      gl.enableVertexAttribArray(aXY);
      gl.vertexAttribPointer(aXY, 2, gl.FLOAT, false, 0, 0);
      gl.uniform3f(gl.getUniformLocation(sky, "uTop"), preset.skyTop[0], preset.skyTop[1], preset.skyTop[2]);
      gl.uniform3f(gl.getUniformLocation(sky, "uHorizon"), preset.skyHorizon[0], preset.skyHorizon[1], preset.skyHorizon[2]);
      gl.uniform3f(gl.getUniformLocation(sky, "uSunColor"), sunColor[0], sunColor[1], sunColor[2]);
      gl.uniform2f(gl.getUniformLocation(sky, "uSunPos"), sunUV[0], sunUV[1]);
      gl.uniform1f(gl.getUniformLocation(sky, "uCloud"), preset.cloud);
      gl.uniform1f(gl.getUniformLocation(sky, "uStars"), preset.stars);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.deleteBuffer(skyBuf);
      gl.useProgram(prog);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
    }
    const setUniforms = () => {
      gl!.uniformMatrix4fv(gl.getUniformLocation(prog, "uMVP"), false, new Float32Array(mvp));
      const sd = Math.hypot(sunDir[0], sunDir[1], sunDir[2]) || 1;
      gl!.uniform3f(gl.getUniformLocation(prog, "uSunDir"), sunDir[0] / sd, sunDir[1] / sd, sunDir[2] / sd);
      gl!.uniform3f(gl.getUniformLocation(prog, "uSunColor"), sunColor[0], sunColor[1], sunColor[2]);
      gl!.uniform3f(gl.getUniformLocation(prog, "uAmbient"), ambientMix[0], ambientMix[1], ambientMix[2]);
      gl!.uniform3f(gl.getUniformLocation(prog, "uSky"), preset.sky[0], preset.sky[1], preset.sky[2]);
      gl!.uniform3f(gl.getUniformLocation(prog, "uGround"), preset.groundHemi[0], preset.groundHemi[1], preset.groundHemi[2]);
      gl!.uniform3f(gl.getUniformLocation(prog, "uCam"), eye[0], eye[1], eye[2]);
      gl!.uniform1f(gl.getUniformLocation(prog, "uGlow"), glowMix);
      const fp = footprint ?? { x0: bounds.minX, x1: bounds.maxX, y0: bounds.minY, y1: bounds.maxY };
      gl!.uniform4f(gl.getUniformLocation(prog, "uHouse"), fp.x0, fp.x1, fp.y0, fp.y1);
      gl!.uniform1f(gl.getUniformLocation(prog, "uHouseTop"), (maxFloor + 1) * 3.1);
    };

    const push = (arr: number[], pt: V3, n: V3, color: V3, rough: number, alpha: number, mat: number) =>
      arr.push(pt[0], pt[1], pt[2], n[0], n[1], n[2], color[0], color[1], color[2], rough, alpha, mat);

    const g = bounds.span * 1.05 + 4;
    const ground: number[] = [];
    /* Plot-sized grass (30 m × 45 m from the record), centred on the
       house; without rooms, fall back to a square around the model. */
    const gc: V3[] = plot
      ? [[plot.x0, plot.y0, 0], [plot.x1, plot.y0, 0], [plot.x1, plot.y1, 0], [plot.x0, plot.y1, 0]]
      : [
        [bounds.x - g, bounds.y - g, 0], [bounds.x + g, bounds.y - g, 0],
        [bounds.x + g, bounds.y + g, 0], [bounds.x - g, bounds.y + g, 0],
      ];
    for (const i of [0, 1, 2, 0, 2, 3]) push(ground, gc[i]!, [0, 0, 1], preset.groundColor, 1, 1, MAT.grass);

    const shadow: number[] = [];
    const shadowSoft: number[] = [];
    const sLen = Math.hypot(sunDir[0], sunDir[1], sunDir[2]) || 1;
    const sx = sunDir[0] / sLen, sy = sunDir[1] / sLen, sz = Math.max(0.06, sunDir[2] / sLen);
    for (const b of boxes) {
      /* Only the building casts a shadow: glass lets light through,
         and trees/landscape would draw hard squares on the grass.
         Projected to 0.07 m — just above the driveway top (0.06 m) —
         so the shadow lands on the pavers instead of hiding under them.
         The throw is capped at 8 m: at dusk the low sun would throw
         the roof shadow 28 m across the plot as a hard slab, which
         reads as a panel, not a shadow. A second, slightly expanded
         and much fainter copy is drawn under the hard one, so the edge
         reads as a soft penumbra instead of a cut-out. */
      if (b.mat === MAT.glass || b.site || explodeAmt > 0.02) continue;
      const projPts = b.corners.slice(4).map(([x, y, z]): V3 => {
        const ox = -(sx / sz) * z, oy = -(sy / sz) * z;
        const len = Math.hypot(ox, oy), cap = len > 8 ? 8 / len : 1;
        return [x + ox * cap, y + oy * cap, 0.07];
      });
      for (const i of [0, 1, 2, 0, 2, 3]) push(shadow, projPts[i]!, [0, 0, 1], [0, 0, 0], 1, preset.shadowAlpha, MAT.plain);
      const cc: V3 = [0, 0, 0];
      for (const [x, y] of projPts) { cc[0] += x / 4; cc[1] += y / 4; }
      const softPts = projPts.map(([x, y]): V3 => [cc[0] + (x - cc[0]) * 1.09, cc[1] + (y - cc[1]) * 1.09, 0.06]);
      for (const i of [0, 1, 2, 0, 2, 3]) push(shadowSoft, softPts[i]!, [0, 0, 1], [0, 0, 0], 1, preset.shadowAlpha * 0.45, MAT.plain);
    }

    const opaque: number[] = [], glass: number[] = [];
    for (const b of boxes) {
      const arr = b.alpha < 0.99 ? glass : opaque;
      for (const face of FACES) {
        const [a, bIdx, c, d] = face;
        const n = faceNormal(b.corners[a]!, b.corners[bIdx]!, b.corners[c]!);
        for (const idx of [a, bIdx, c, a, c, d])
          push(arr, b.corners[idx]!, n, b.color, b.roughness, b.alpha, b.mat);
      }
    }
    const draw = (arr: number[], blending: boolean, mode: number = gl!.TRIANGLES) => {
      if (!arr.length) return;
      const buf = gl!.createBuffer();
      gl!.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl!.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      const stride = 12 * 4;
      const loc = (name: string, size: number, offset: number) => {
        const l = gl!.getAttribLocation(prog, name);
        gl!.enableVertexAttribArray(l);
        gl!.vertexAttribPointer(l, size, gl.FLOAT, false, stride, offset * 4);
      };
      loc("aPos", 3, 0); loc("aNormal", 3, 3); loc("aColor", 3, 6);
      loc("aRough", 1, 9); loc("aAlpha", 1, 10); loc("aMat", 1, 11);
      if (blending) { gl!.enable(gl.BLEND); gl!.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl!.depthMask(false); }
      setUniforms();
      gl!.drawArrays(mode, 0, arr.length / 12);
      if (blending) { gl!.depthMask(true); gl!.disable(gl.BLEND); }
      gl!.deleteBuffer(buf);
    };
    /* Shadows after the opaque pass: the depth buffer then lets them
       land on the driveway and the grass while the walls and slabs
       keep them off the building itself. Drawn before the opaque
       pass they were sliced by the driveway slab into floating
       rectangles on the grass. */
    draw(ground, false);
    draw(opaque, false);
    draw(shadowSoft, true);
    draw(shadow, true);
    /* Dashed vertical guides for the exploded layers: from the ground
       footprint corners up through the lifted first floor to the
       lifted roof, so each layer reads as part of one building. */
    if (explodeAmt > 0.02 && footprint) {
      const guides: number[] = [];
      const top = (maxFloor + 1) * 3.1 + 3.4 * explodeAmt;
      const inset = 0.35;
      for (const [gx, gy] of [
        [footprint.x0 + inset, footprint.y0 + inset], [footprint.x1 - inset, footprint.y0 + inset],
        [footprint.x0 + inset, footprint.y1 - inset], [footprint.x1 - inset, footprint.y1 - inset],
        [(footprint.x0 + footprint.x1) / 2, footprint.y0 + inset],
        [(footprint.x0 + footprint.x1) / 2, footprint.y1 - inset],
      ] as [number, number][]) {
        for (let z = 0.1; z < top; z += 0.46) {
          push(guides, [gx, gy, z], [0, 0, 1], [0.1, 0.32, 0.78], 1, 0.9, MAT.plain);
          push(guides, [gx, gy, Math.min(top, z + 0.27)], [0, 0, 1], [0.1, 0.32, 0.78], 1, 0.9, MAT.plain);
        }
      }
      draw(guides, true, gl.LINES);
    }
    draw(glass, true);
    return true;
  }, [boxes, bounds, camera, mode, preset, sunDir, sunColor, ambientMix, glowMix, plot, footprint, explodeAmt, maxFloor]);

  renderRef.current = render;
  /* Layout effect, not passive: the frame for a mode/light/camera
     change is drawn before the browser paints that change, so the
     first tour frame (aerial arrival) is on screen with its caption
     bar instead of presenting the clear colour for a paint. */
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const scale = perfMode === "balanced" ? 0.6 : 1;
      render(Math.round((canvas.clientWidth || 800) * scale), Math.round((canvas.clientHeight || 420) * scale));
    }
    catch (e) { setWebglError(e instanceof Error ? e.message : "The shaded render could not be drawn."); }
  }, [render, perfMode]);

  const capturePng = useCallback((w: number, h: number, filename: string, done: (ok: boolean, url?: string) => void) => {
    try {
      if (!render(w, h)) { done(false); return; }
      canvasRef.current?.toBlob((blob) => {
        if (!blob) { done(false); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = filename; a.click();
        /* The download is kept, and the same picture also opens in the
           app (see previewUrl) — on a phone the download alone lands
           silently in Downloads, so the preview is the picture the
           user actually sees. The caller owns the URL: the preview
           revokes it on close, an export revokes it at once. */
        const canvas = canvasRef.current;
        if (canvas) render(canvas.clientWidth || 800, canvas.clientHeight || 420);
        done(true, url);
      }, "image/png");
    } catch { done(false); }
  }, [render]);

  /* In-app preview of the last beautiful picture, so it is seen — not
     only downloaded. */
  const [preview, setPreview] = useState<{ url: string; filename: string; light: LightMode } | null>(null);
  const closePreview = () => {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };
  const canShareFile = (() => {
    try {
      return typeof navigator !== "undefined" && typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [new File([], "picture.png", { type: "image/png" })] });
    } catch { return false; }
  })();
  const sharePreview = async () => {
    if (!preview) return;
    try {
      const blob = await (await fetch(preview.url)).blob();
      const file = new File([blob], preview.filename, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `${p.name} — ${preview.light} light` });
      }
    } catch { /* sharing dismissed or unavailable — the picture stays open */ }
  };

  const savePicture = useMutation({
    mutationFn: (lightMode: LightMode) => api.saveView({
      projectId: p.id, surface: "studio",
      name: `Picture — ${lightMode} — ${new Date().toISOString().slice(0, 19)}`,
      config: JSON.stringify({ kind: "beautiful-picture", light: lightMode, madeAt: new Date().toISOString() }),
    }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["tools", p.id] }),
  });

  const makeBeautifulPicture = () => {
    setExporting(true); setMessage("");
    const filename = `${slugName(p.name)}-beautiful-picture-${scenario}.png`;
    capturePng(quality, Math.round((quality * 9) / 16), filename, (ok, url) => {
      setExporting(false);
      if (!ok) { setMessage("The picture did not render, so nothing was downloaded or recorded."); return; }
      if (url) {
        if (preview) URL.revokeObjectURL(preview.url);
        setPreview({ url, filename, light });
      }
      savePicture.mutate(light);
      setMessage(`Beautiful picture made — ${scenario} light, ${qualityPreset} quality, ${quality}×${Math.round((quality * 9) / 16)} PNG. It is a visualisation of the design, not a photograph of a real built house.`);
    });
  };

  const exportPng = () => {
    setExporting(true); setMessage("");
    capturePng(quality, Math.round((quality * 9) / 16), `${slugName(p.name)}-shaded-render-${quality}px.png`, (ok, url) => {
      if (url) URL.revokeObjectURL(url);
      setExporting(false);
      setMessage(ok
        ? `Shaded render exported at ${quality}×${Math.round((quality * 9) / 16)} px — real model, real light, real shadows. A visualisation, not a photograph.`
        : "The render did not draw, so there is no PNG to export.");
    });
  };

  const exportObj = () => {
    const lines: string[] = [
      "# ARCHSPHERE model export — Wavefront OBJ",
      `# Project: ${p.name} · ${new Date().toISOString().slice(0, 10)}`,
      "# Real model geometry (rooms, walls, placed elements). Materials are approximate presets.",
      "# Open in Blender and render with Cycles for path-traced photoreal output.",
      "mtllib model.mtl", "",
    ];
    const mtl: string[] = [];
    let vOff = 1, nOff = 1;
    /* Always the unexploded model, even while the exploded view is on. */
    baseBoxes.forEach((b, bi) => {
      const ks = ((1 - b.roughness) * 0.5).toFixed(3);
      const ns = Math.round(8 + (1 - b.roughness) * 88);
      mtl.push(`newmtl mat_${bi}`, `Kd ${b.color[0].toFixed(3)} ${b.color[1].toFixed(3)} ${b.color[2].toFixed(3)}`, `Ks ${ks} ${ks} ${ks}`, `Ns ${ns}`, "");
      lines.push(`g ${b.name.replace(/[^\w-]+/g, "_")}`, `usemtl mat_${bi}`);
      for (const [x, y, z] of b.corners) lines.push(`v ${x.toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)}`);
      for (const [a, bIdx, c, d] of FACES) {
        const n = faceNormal(b.corners[a]!, b.corners[bIdx]!, b.corners[c]!);
        if (Math.hypot(n[0], n[1], n[2]) < 1e-6) continue; // collapsed edge (gable ridge) — no face
        lines.push(`vn ${n[0].toFixed(4)} ${n[1].toFixed(4)} ${n[2].toFixed(4)}`);
        lines.push(`f ${vOff + a}//${nOff} ${vOff + bIdx}//${nOff} ${vOff + c}//${nOff} ${vOff + d}//${nOff}`);
        nOff++;
      }
      vOff += 8;
      lines.push("");
    });
    downloadFile(`${slugName(p.name)}-model.obj`, lines.join("\n"), "text/plain");
    downloadFile(`${slugName(p.name)}-model.mtl`, mtl.join("\n"), "text/plain");
    setMessage("OBJ + MTL exported — open the OBJ in Blender, assign Cycles, and render photoreal there. That step is outside ARCHSPHERE: no render engine or licence is connected.");
  };

  /* ---- Architectural presentation tools (Phase 4) ---- */
  const [sceneLabel, setSceneLabel] = useState("Exterior — Midday");
  const applyScene = (label: string, fn: () => void) => { setSceneLabel(label); fn(); };
  const sceneExterior = (sc: Scenario, label: string) => applyScene(label, () => {
    setExploded(false); setMode("orbit"); setYaw(165); setPitch(18); setZoom(1.15); pickScenario(sc);
    setMessage(`${label} — exterior scene framed. Make a beautiful picture, export a presentation board, or queue this scene below.`);
  });
  const sceneInterior = (re: RegExp, label: string, sc: Scenario = "midday") => applyScene(label, () => {
    const room = data.rooms.find((r) => re.test(`${r.name} ${r.kind}`) && r.floor === 0)
      ?? data.rooms.find((r) => re.test(`${r.name} ${r.kind}`));
    if (!room) { setMessage(`No ${label.toLowerCase()} room is modelled yet — add the space in Studio and this scene frames it.`); return; }
    setExploded(false); setMode("walk"); setWalkFloor(room.floor); pickScenario(sc); goToRoom(room);
    setMessage(`${label} — inside the ${room.name} at eye height, ${ceilingHeightM(room).toFixed(1)} m ceiling, ${furnitureInRoom(data, elements, room).length} furniture pieces. Drag to look around.`);
  });
  const sceneExploded = () => applyScene("Exploded model", () => {
    setMode("orbit"); setYaw(145); setPitch(30); setZoom(0.95); pickScenario("midday"); setExploded(true);
    setMessage("Exploded model — roof lifted as its own layer, first floor above the ground floor, dashed guides tying the layers to the footprint. Drag to orbit it.");
  });
  const queueScene = useMutation({
    mutationFn: () => api.startRenderJob({
      projectId: p.id, name: `${sceneLabel} — ${scenario}`, light: scenario, quality: qualityPreset,
    }),
    onSuccess: () => {
      setMessage(`Queued: ${sceneLabel} at ${scenario} light, ${qualityPreset} quality. Advance it in the render queue below — the picture is made here in the 3D view when the job says ready.`);
      queryClient.invalidateQueries({ queryKey: ["workflow", p.id] });
    },
    onError: (e) => setEditError(e instanceof Error ? e.message : "That scene couldn't be queued."),
  });
  /* Presentation board: the current view composed on a titled sheet
     with the scene, light and honesty label — ready to send to a
     client. A visualisation sheet, never a photograph. */
  const exportBoard = () => {
    setExporting(true); setMessage("");
    try {
      if (!render(1600, 900)) { setExporting(false); setMessage("The board did not render, so nothing was downloaded."); return; }
      canvasRef.current?.toBlob((blob) => {
        const canvas = canvasRef.current;
        if (canvas) render(canvas.clientWidth || 800, canvas.clientHeight || 420);
        if (!blob) { setExporting(false); setMessage("The board did not render, so nothing was downloaded."); return; }
        const img = new Image();
        const url = URL.createObjectURL(blob);
        img.onload = () => {
          const board = document.createElement("canvas");
          board.width = 1600; board.height = 1080;
          const g = board.getContext("2d");
          if (!g) { setExporting(false); URL.revokeObjectURL(url); return; }
          g.fillStyle = "#F7FAFF"; g.fillRect(0, 0, 1600, 1080);
          g.fillStyle = "#102A56"; g.fillRect(0, 0, 1600, 118);
          g.fillStyle = "#FFFFFF"; g.font = "700 40px Archivo, system-ui, sans-serif";
          g.fillText(p.name, 48, 58);
          g.font = "600 24px Archivo, system-ui, sans-serif"; g.fillStyle = "#B9CBE4";
          g.fillText(`${sceneLabel} · ${scenario} light · ${qualityPreset} quality`, 48, 96);
          g.drawImage(img, 48, 142, 1504, 846);
          g.fillStyle = "#526985"; g.font = "500 22px Archivo, system-ui, sans-serif";
          g.fillText("Model-based visualisation of the design — not a photograph of a built house, not approved construction work.", 48, 1032);
          URL.revokeObjectURL(url);
          board.toBlob((bb) => {
            setExporting(false);
            if (!bb) { setMessage("The board did not render, so nothing was downloaded."); return; }
            const bUrl = URL.createObjectURL(bb);
            const a = document.createElement("a");
            a.href = bUrl; a.download = `${slugName(p.name)}-presentation-board-${scenario}.png`; a.click();
            if (preview) URL.revokeObjectURL(preview.url);
            setPreview({ url: bUrl, filename: a.download, light });
            setMessage("Presentation board made — titled sheet with the scene and honesty label, shown full screen and downloaded.");
          }, "image/png");
        };
        img.src = url;
      }, "image/png");
    } catch { setExporting(false); setMessage("The board did not render, so nothing was downloaded."); }
  };

  const onDown = (e: PointerEvent) => {
    if (mode === "tour") return;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = mode === "walk"
      ? { x: e.clientX, y: e.clientY, yaw: lookYaw, pitch: lookPitch }
      : { x: e.clientX, y: e.clientY, yaw, pitch };
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (mode === "walk") {
      setLookYaw(d.yaw + (e.clientX - d.x) * 0.35);
      setLookPitch(Math.max(-55, Math.min(55, d.pitch - (e.clientY - d.y) * 0.3)));
    } else {
      setYaw(d.yaw + (e.clientX - d.x) * 0.4);
      setPitch(Math.max(8, Math.min(85, d.pitch - (e.clientY - d.y) * 0.3)));
    }
  };
  const moveWalk = (forward: number, strafe: number) => {
    const pos = walkPos ?? [bounds.x, bounds.maxY + 4, 1.7] as V3;
    const yr = (lookYaw * Math.PI) / 180;
    const fx = Math.sin(yr), fy = Math.cos(yr);
    setWalkPos([
      pos[0] + fx * forward + fy * strafe,
      pos[1] + fy * forward - fx * strafe,
      pos[2],
    ]);
  };

  /* ---- Tap an element in the 3D view (Phase 2): the box centre is
     projected through the same camera the renderer uses, and the
     nearest projected box under the tap wins. Rooms, walls and placed
     elements are all selectable; the panel below shows what it is and
     lets it be edited right there. ---- */
  const projectCentre = useCallback((b: Box, width: number, height: number) => {
    const c: V3 = [0, 0, 0];
    for (const pt of b.corners) { c[0] += pt[0]; c[1] += pt[1]; c[2] += pt[2]; }
    c[0] /= 8; c[1] /= 8; c[2] /= 8;
    const { eye, target } = camera();
    const mvp = mat4Multiply(perspective(mode === "walk" ? 62 : 45, width / height, 0.1, 1000), lookAt(eye, target, [0, 0, 1]));
    const x = c[0], y = c[1], z = c[2];
    const cx = mvp[0]! * x + mvp[4]! * y + mvp[8]! * z + mvp[12]!;
    const cy = mvp[1]! * x + mvp[5]! * y + mvp[9]! * z + mvp[13]!;
    const cw = mvp[3]! * x + mvp[7]! * y + mvp[11]! * z + mvp[15]!;
    if (cw <= 0) return null;
    return { x: ((cx / cw) + 1) / 2 * width, y: (1 - (cy / cw)) / 2 * height, depth: (mvp[2]! * x + mvp[6]! * y + mvp[10]! * z + mvp[14]!) / cw };
  }, [camera, mode]);
  const pickAt = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left, py = clientY - rect.top;
    let best: { name: string; dist: number; depth: number; elementId?: number } | null = null;
    for (const b of boxes) {
      const pr = projectCentre(b, rect.width, rect.height);
      if (!pr) continue;
      const dist = Math.hypot(pr.x - px, pr.y - py);
      if (dist < 48 && (!best || pr.depth < best.depth)) best = { name: b.name, dist, depth: pr.depth, elementId: b.elementId };
    }
    setSelectedBox(best ? best.name : null);
    setSelectedBoxElementId(best?.elementId ?? null);
    if (best) setEditError("");
  }, [boxes, projectCentre]);

  const elementPayload = (el: Element) => ({
    id: el.id, projectId: el.projectId, discipline: el.discipline, elementType: el.elementType,
    name: el.name, level: el.level, material: el.material, quantity: el.quantity, unit: el.unit,
    status: el.status, roomId: el.roomId, sourceModel: el.sourceModel, notes: el.notes,
    reference: el.reference, thicknessMm: el.thicknessMm, heightM: el.heightM, lengthM: el.lengthM,
    spec: el.spec, xM: el.xM, yM: el.yM, widthM: el.widthM, depthM: el.depthM,
    rotationDeg: el.rotationDeg, fireRating: el.fireRating, thermalValue: el.thermalValue,
    acousticValue: el.acousticValue, unitCost: el.unitCost,
  });
  const saveElement3d = useMutation({
    mutationFn: (args: Parameters<typeof api.saveElement>[0]) => api.saveElement(args),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["tools", p.id] }),
    onError: (e) => setEditError(e instanceof Error ? e.message : "That change couldn't be saved."),
  });
  const deleteElement3d = useMutation({
    mutationFn: (id: number) => api.deleteElement({ id }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["tools", p.id] }),
    onError: (e) => setEditError(e instanceof Error ? e.message : "That element couldn't be deleted."),
  });
  const record3d = (label: string, undo: () => Promise<void>, redo: () => Promise<void>) => {
    setHistory3d((h) => [...h.slice(-39), { label, undo, redo }]);
    setRedo3d([]);
  };
  const undo3d = async () => {
    const last = history3d[history3d.length - 1];
    if (!last) return;
    setHistory3d((h) => h.slice(0, -1));
    try { await last.undo(); setRedo3d((r) => [...r, last]); setHistoryNote(`Undid in 3D: ${last.label}`); }
    catch { setHistoryNote(`Couldn't undo ${last.label} — the record may have changed since.`); }
  };
  const redo3dFn = async () => {
    const last = redo3d[redo3d.length - 1];
    if (!last) return;
    setRedo3d((r) => r.slice(0, -1));
    try { await last.redo(); setHistory3d((h) => [...h, last]); setHistoryNote(`Redid in 3D: ${last.label}`); }
    catch { setHistoryNote(`Couldn't redo ${last.label}.`); }
  };
  /* Box names can carry a sub-part suffix ("… frame right", "… glazing",
     "10.8–13.3 m"), so an exact name match is tried first and then the
     longest name that is a prefix of the box name. Window/door frames and
     glazing carry the source element's id on the box, so they resolve to
     the recorded element even though the box is named after the opening. */
  const selectedElement = selectedBoxElementId != null
    ? elements.find((e) => e.id === selectedBoxElementId) ?? null
    : selectedBox
      ? elements.find((e) => e.name === selectedBox)
        ?? [...elements].filter((e) => selectedBox.startsWith(`${e.name} `)).sort((a, b) => b.name.length - a.name.length)[0]
        ?? null
      : null;
  const selectedRoom = !selectedElement && selectedBox
    ? data.rooms.find((r) => selectedBox.startsWith(r.name)) ?? null : null;
  const selectedWall = !selectedElement && !selectedRoom && selectedBox
    ? (data.walls ?? []).find((w) => w.name === selectedBox)
      ?? [...(data.walls ?? [])].filter((w) => selectedBox.startsWith(`${w.name} `)).sort((a, b) => b.name.length - a.name.length)[0]
      ?? null
    : null;
  const applyElementChange = (el: Element, label: string, next: Partial<ReturnType<typeof elementPayload>>) => {
    if (lockedIds.has(el.id)) { setEditError(`${el.name} is locked — unlock it to edit.`); return; }
    const before = elementPayload(el);
    const after = { ...before, ...next };
    record3d(label,
      async () => { await api.saveElement(before); },
      async () => { await api.saveElement(after); });
    setHistoryNote(`${label} — saved on the model. Undo is available below.`);
    saveElement3d.mutate(after);
  };

  const pictures = (tools.data?.savedViews ?? []).filter((v) => v.surface === "studio" && v.name.startsWith("Picture —"));
  const walkRooms = data.rooms.filter((r) => r.floor === walkFloor).slice(0, 10);

  if (!boxes.length) return null;
  return (
    <div>
      {showPicture && view === "picture" && (
        <div>
          <div className="relative">
            <img src={pictureSrc}
              alt={`Rendered picture of ${p.name} — ${isDuskPicture ? "dusk" : "midday"} light, eye level from the driveway`}
              className={`${heightClass} w-full rounded-xl border border-[var(--border)] object-cover`} />
            <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold text-white">
                RENDERED PICTURE · {isDuskPicture ? "DUSK" : "MIDDAY"}
              </span>
              <span className="rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold text-white">Visualisation — not a photograph of a built house</span>
            </div>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
            This design, seen at eye level from the driveway — two full floors, pitched roof,
            windows on both floors, entrance door with canopy and balcony, as recorded in the
            model. A Blender Cycles path-trace of the exported model — a visualisation, not a
            photograph of a built house: the house has not been built. The measured
            3D model is underneath — tap “Explore the model” to orbit it, walk through it and
            change it.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setView("model")}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 text-base font-bold">
              Explore the model ↓
            </button>
          </div>
        </div>
      )}
      <div className={showPicture && view === "picture" ? "relative hidden" : "relative"}>
        <canvas ref={canvasRef} className={`${heightClass} w-full cursor-grab touch-none rounded-xl border border-[var(--border)] active:cursor-grabbing`}
          role="img" aria-label={`Shaded 3D visualisation of ${p.name}: ${boxes.length} solids, ${light} light. ${sunLabelText}`}
          onPointerDown={onDown} onPointerMove={onMove}
          onPointerUp={(e) => {
            const d = drag.current;
            drag.current = null;
            /* A tap, not a drag: select the element under the finger. */
            if (d && mode !== "tour" && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) pickAt(e.clientX, e.clientY);
          }} onPointerCancel={() => { drag.current = null; }}
          onWheel={(e) => { if (!e.ctrlKey || mode !== "orbit") return; e.preventDefault(); setZoom((z) => Math.max(0.5, Math.min(2.5, z * (e.deltaY < 0 ? 1.08 : 0.93)))); }} />
        {webglError && (
          <p className="absolute inset-0 flex items-center justify-center rounded-xl bg-[var(--surface)]/90 px-6 text-center text-sm leading-relaxed">{webglError}</p>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold text-white">
            {mode === "tour" ? "GUIDED TOUR · INTERACTIVE, NOT A VIDEO FILE" : exploded ? "EXPLODED MODEL · ROOF + FLOORS LIFTED" : mode === "walk" ? `WALKTHROUGH${walkRoom ? ` · ${walkRoom.toUpperCase()}` : ""}` : "3D VISUALISATION"} · {scenario.toUpperCase()}
          </span>
          <span className="rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold text-white">Tap an element to select it</span>
          {mode === "walk" && (() => {
            const r = data.rooms.find((rm) => rm.name === walkRoom);
            if (!r) return null;
            const furn = furnitureInRoom(data, elements, r);
            return (
              <span className="rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold text-white">
                {r.name} · {ceilingHeightM(r).toFixed(1)} m ceiling{furn.length ? ` · ${furn.length} furniture piece${furn.length === 1 ? "" : "s"}` : " · unfurnished"}
              </span>
            );
          })()}
        </div>
        {mode === "tour" && (
          <div className="absolute inset-x-3 bottom-3 rounded-lg bg-black/65 px-4 py-2.5 text-white">
            <p className="text-sm font-bold leading-snug">{tourCaption}</p>
            <div className="mt-1.5 flex gap-1" aria-hidden>
              {tourStops.map((s, i) => (
                <span key={s.caption} className={`h-1 flex-1 rounded-full ${i <= tourSeg ? "bg-white" : "bg-white/30"}`} />
              ))}
            </div>
          </div>
        )}
        {mode === "walk" && !compact && (
          <div className="absolute bottom-3 right-3 grid grid-cols-3 gap-1" role="group" aria-label="Walk controls">
            <span />
            <button type="button" aria-label="Walk forward" onClick={() => moveWalk(1.4, 0)} className="min-h-11 min-w-11 rounded-lg bg-black/60 text-lg font-bold text-white">↑</button>
            <span />
            <button type="button" aria-label="Step left" onClick={() => moveWalk(0, -1.2)} className="min-h-11 min-w-11 rounded-lg bg-black/60 text-lg font-bold text-white">←</button>
            <button type="button" aria-label="Walk back" onClick={() => moveWalk(-1.4, 0)} className="min-h-11 min-w-11 rounded-lg bg-black/60 text-lg font-bold text-white">↓</button>
            <button type="button" aria-label="Step right" onClick={() => moveWalk(0, 1.2)} className="min-h-11 min-w-11 rounded-lg bg-black/60 text-lg font-bold text-white">→</button>
          </div>
        )}
      </div>

      {/* Selected element in the 3D view: properties, material, move /
          rotate / duplicate / delete, hide and lock — with undo/redo.
          The change is saved on the model at once, so the BOQ, clash
          run and impact trail all read it; it is not a paint layer. */}
      {!compact && selectedBox && (
        <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3" role="region" aria-label="Selected in 3D">
          <p className="text-sm font-bold">Selected: {selectedBox}</p>
          {selectedElement && (
            <>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                {selectedElement.elementType} · {selectedElement.discipline} · Level {selectedElement.level} · {selectedElement.material || "no material recorded"}
                {selectedElement.widthM ? ` · ${selectedElement.widthM} × ${selectedElement.depthM ?? "—"} m` : ""}
                {selectedElement.heightM ? ` · ${selectedElement.heightM} m high` : ""}
                {selectedElement.unitCost != null ? ` · ${selectedElement.unitCost} per ${selectedElement.unit}` : ""}
                {selectedElement.roomId != null ? ` · in ${data.rooms.find((r) => r.id === selectedElement.roomId)?.name ?? "a room"}` : ""}
                {selectedElement.notes ? ` — ${selectedElement.notes}` : ""}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <label className="text-xs font-semibold text-[var(--dim)]">Material
                  <select value={selectedElement.material} disabled={lockedIds.has(selectedElement.id)}
                    onChange={(e) => applyElementChange(selectedElement, `Material of ${selectedElement.name} → ${e.target.value}`, { material: e.target.value })}
                    className="ml-2 min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm text-[var(--text)] disabled:opacity-40">
                    <option value="">No material</option>
                    {MATERIAL_OPTIONS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </label>
                {selectedElement.xM != null && selectedElement.yM != null ? (
                  <span className="flex flex-wrap gap-1.5" role="group" aria-label="Move element">
                    <button type="button" disabled={lockedIds.has(selectedElement.id)} onClick={() => applyElementChange(selectedElement, `Move ${selectedElement.name} north`, { yM: (selectedElement.yM ?? 0) + 0.5 })} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold disabled:opacity-40">↑ 0.5 m</button>
                    <button type="button" disabled={lockedIds.has(selectedElement.id)} onClick={() => applyElementChange(selectedElement, `Move ${selectedElement.name} south`, { yM: (selectedElement.yM ?? 0) - 0.5 })} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold disabled:opacity-40">↓ 0.5 m</button>
                    <button type="button" disabled={lockedIds.has(selectedElement.id)} onClick={() => applyElementChange(selectedElement, `Move ${selectedElement.name} west`, { xM: (selectedElement.xM ?? 0) - 0.5 })} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold disabled:opacity-40">← 0.5 m</button>
                    <button type="button" disabled={lockedIds.has(selectedElement.id)} onClick={() => applyElementChange(selectedElement, `Move ${selectedElement.name} east`, { xM: (selectedElement.xM ?? 0) + 0.5 })} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold disabled:opacity-40">→ 0.5 m</button>
                    <button type="button" disabled={lockedIds.has(selectedElement.id)} onClick={() => applyElementChange(selectedElement, `Rotate ${selectedElement.name}`, { rotationDeg: ((selectedElement.rotationDeg ?? 0) + 90) % 360 })} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold disabled:opacity-40">Rotate 90°</button>
                  </span>
                ) : (
                  <span className="text-xs text-[var(--dim)]">Not placed on the plan yet — place it in Studio to move it here.</span>
                )}
                <button type="button" disabled={lockedIds.has(selectedElement.id)}
                  onClick={() => {
                    const before = elementPayload(selectedElement);
                    const copy = { ...before, id: null, name: `${selectedElement.name} copy`, xM: selectedElement.xM != null ? selectedElement.xM + 0.5 : null };
                    void saveElement3d.mutateAsync(copy).then((r) => {
                      record3d(`Duplicate ${selectedElement.name}`,
                        async () => { await api.deleteElement({ id: r.id }); },
                        async () => { await api.saveElement(copy); });
                      setHistoryNote(`Duplicated ${selectedElement.name}.`);
                    });
                  }}
                  className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold disabled:opacity-40">Duplicate</button>
                <button type="button" disabled={lockedIds.has(selectedElement.id)}
                  onClick={() => {
                    const before = elementPayload(selectedElement);
                    record3d(`Delete ${selectedElement.name}`,
                      async () => { await api.saveElement(before); },
                      async () => { await api.deleteElement({ id: selectedElement.id }); });
                    setSelectedBox(null);
                    deleteElement3d.mutate(selectedElement.id);
                  }}
                  className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold text-[var(--danger-soft)] disabled:opacity-40">Delete</button>
                <button type="button" onClick={() => setHiddenNames((s) => new Set(s).add(selectedBox))} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold">Hide</button>
                <button type="button" onClick={() => setLockedIds((s) => {
                  const n = new Set(s);
                  if (n.has(selectedElement.id)) n.delete(selectedElement.id); else n.add(selectedElement.id);
                  return n;
                })} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold">
                  {lockedIds.has(selectedElement.id) ? "Unlock" : "Lock"}
                </button>
                <button type="button" onClick={() => { setSelectedBox(null); setSelectedBoxElementId(null); }} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold">Close</button>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                Material changes re-shade the element at once. Moving, rotating, duplicating and deleting save on the model — the impact trail flags BOQ, programme and drawings for named review. Undo and redo for 3D edits are below.
              </p>
            </>
          )}
          {selectedRoom && (
            <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
              Room · {(selectedRoom.width * selectedRoom.length).toFixed(1)} m² · floor {selectedRoom.floor} · {ceilingHeightM(selectedRoom).toFixed(1)} m ceiling · {furnitureInRoom(data, elements, selectedRoom).length} furniture pieces · {selectedRoom.finish || "no finish recorded"} · edit rooms on the Studio plan.
            </p>
          )}
          {selectedWall && (
            <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
              Wall · {selectedWall.thicknessMm} mm · {selectedWall.heightM} m high · {selectedWall.material || "no material recorded"} · {selectedWall.role.replace("_", " ")} · edit walls on the Studio plan.
            </p>
          )}
          {!selectedElement && !selectedRoom && !selectedWall && (
            <p className="mt-0.5 text-[13px] text-[var(--dim)]">A modelled part of the building — roof, slab, balcony or site. Edit the element it came from in Studio.</p>
          )}
          <span className="mt-2 flex flex-wrap items-center gap-1.5">
            <button type="button" disabled={history3d.length === 0} onClick={() => void undo3d()} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold disabled:opacity-40">
              Undo{history3d.length ? ` — ${history3d[history3d.length - 1]!.label}` : ""}
            </button>
            <button type="button" disabled={redo3d.length === 0} onClick={() => void redo3dFn()} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold disabled:opacity-40">Redo</button>
            {hiddenNames.size > 0 && <button type="button" onClick={() => setHiddenNames(new Set())} className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold">Show hidden ({hiddenNames.size})</button>}
            {historyNote && <span className="text-xs text-[var(--dim)]">{historyNote}</span>}
          </span>
          {editError && <p className="mt-2 text-sm font-medium text-[var(--danger-soft)]" role="alert">{editError}</p>}
        </div>
      )}

      {/* Beautiful-picture preview: the rendered PNG itself, full screen,
          with Save / Open / Share / Close — a download alone is invisible
          on a phone, so the picture is shown here instead of only landing
          in Downloads. */}
      {preview && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-black/90 p-4" role="dialog" aria-modal="true" aria-label="Your beautiful picture">
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <img src={preview.url} alt={`Visualisation of ${p.name} in ${preview.light} light`} className="max-h-full max-w-full rounded-lg object-contain" />
          </div>
          <p className="mt-3 text-center text-sm font-bold text-white">
            Your picture — {scenario} light · {qualityPreset} · {quality}×{Math.round((quality * 9) / 16)} · visualisation, not a photograph
          </p>
          <div className="mt-3 flex flex-col gap-2">
            <a href={preview.url} download={preview.filename}
              className="flex min-h-12 items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-base font-bold text-[var(--on-accent)]">
              Save picture
            </a>
            <div className="flex gap-2">
              <button type="button" onClick={() => window.open(preview.url, "_blank", "noopener")}
                className="min-h-12 flex-1 rounded-xl border border-white/40 px-4 text-base font-bold text-white">
                Open picture
              </button>
              {canShareFile && (
                <button type="button" onClick={() => void sharePreview()}
                  className="min-h-12 flex-1 rounded-xl border border-white/40 px-4 text-base font-bold text-white">
                  Share
                </button>
              )}
              <button type="button" onClick={closePreview}
                className="min-h-12 flex-1 rounded-xl bg-white px-4 text-base font-bold text-black">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {!compact && (
        <>
          {/* The one primary action, directly under the 3D view — large,
              first, and impossible to miss. In picture view it saves the
              rendered picture; in model view it makes a picture from the
              live 3D model. */}
          {heroAction && showPicture && view === "picture" ? (
            <a href={pictureSrc} download={pictureFile}
              className="mt-3 flex min-h-14 w-full items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-lg font-bold text-[var(--on-accent)]">
              Save this picture
            </a>
          ) : heroAction ? (
            <button type="button" disabled={exporting} onClick={makeBeautifulPicture}
              className="mt-3 flex min-h-14 w-full items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-lg font-bold text-[var(--on-accent)] disabled:opacity-50">
              {exporting ? "Making picture…" : "Make a beautiful picture"}
            </button>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Light scenario">
            <span className="text-xs font-semibold text-[var(--dim)]">Light</span>
            {(Object.keys(SCENARIOS) as Scenario[]).map((s) => (
              <button key={s} type="button" aria-pressed={scenario === s} onClick={() => pickScenario(s)}
                className={`min-h-11 rounded-full border px-3.5 text-sm font-bold capitalize ${scenario === s
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border-[var(--border)] text-[var(--dim)]"}`}>
                {s === "morning" ? "☀ Morning" : s === "midday" ? "☀ Midday" : s === "afternoon" ? "☀ Afternoon" : s === "sunset" ? "◐ Sunset" : s === "golden" ? "◐ Golden hour" : s === "dusk" ? "◐ Dusk" : "☾ Night"}
              </button>
            ))}
            <span className="text-xs text-[var(--dim)]">{scenarioDef.label}</span>
          </div>

          {/* The model-only controls below (viewpoints, camera, walkthrough,
              tour, render settings) are hidden while the picture is showing
              — the picture view keeps only the light buttons above. */}
          {(!showPicture || view === "model") && (
            <>
          {/* ARCHSPHERE Live — saved camera positions (Phase 3). */}
          <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="text-sm font-bold">Saved viewpoints — return to the exact same view</p>
            <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (vpName.trim()) saveViewpoint.mutate(vpName.trim()); }}>
              <label className="text-xs font-semibold text-[var(--dim)]">Save this view as
                <input value={vpName} onChange={(e) => setVpName(e.target.value)} placeholder="Front door — golden hour" {...FIELDS.saveViewpoint.name}
                  className="ml-2 min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm text-[var(--text)]" />
              </label>
              <button type="submit" disabled={!vpName.trim() || saveViewpoint.isPending} className="min-h-10 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">Save viewpoint</button>
              <span className="text-xs text-[var(--dim)]">Saves the camera ({mode}), floor and {scenario} light.</span>
            </form>
            {viewpoints.length > 0 ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {viewpoints.map((v) => (
                  <li key={v.id} className="flex items-center gap-1 rounded-full border border-[var(--border)] py-1 pl-3 pr-1 text-xs font-semibold">
                    <button type="button" onClick={() => goToViewpoint(v.cameraJson)} className="text-[var(--text)]">
                      {v.name}{v.light ? ` · ${v.light}` : ""}{v.floor != null ? ` · floor ${v.floor}` : ""}
                    </button>
                    <button type="button" aria-label={`Delete viewpoint ${v.name}`} onClick={() => deleteViewpoint.mutate(v.id)} className="min-h-8 min-w-8 rounded-full text-[var(--dim)]">×</button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-[var(--dim)]">No viewpoints saved yet — frame a view and save it here.</p>
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Camera">
            {showPicture && (
              <button type="button" onClick={() => setView("picture")}
                className="min-h-11 rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
                ↑ See the picture
              </button>
            )}
            <button type="button" aria-pressed={mode === "orbit"} onClick={() => setMode("orbit")}
              className={`min-h-11 rounded-md border px-4 text-sm font-bold ${mode === "orbit" ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
              Orbit
            </button>
            <button type="button" aria-pressed={mode === "walk"}
              onClick={() => {
                setMode("walk");
                if (!walkPos) {
                  /* Open on the driveway facing the front door — the
                     entrance side (maxY), aligned with the entrance
                     lobby/door — not inside the first room facing a wall. */
                  const entrance = data.rooms.find((r) => /entrance|hall|foyer|porch|lobby/i.test(`${r.name} ${r.kind}`));
                  const door = elements.find((e) => e.elementType === "Door" && e.xM != null && (e.yM ?? 0) > bounds.y);
                  const x = door?.xM != null ? door.xM + (door.widthM ?? 1) / 2
                    : entrance ? entrance.x + entrance.width / 2 : bounds.x;
                  setWalkPos([x, bounds.maxY + 5, 1.7]);
                  setLookYaw(180); setLookPitch(0); setWalkRoom("Front door");
                }
              }}
              className={`min-h-11 rounded-md border px-4 text-sm font-bold ${mode === "walk" ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
              Walk through it
            </button>
            <button type="button" aria-pressed={mode === "tour"}
              onClick={() => {
                tourPosRef.current = { seg: 0, t: 0 }; tourPhaseRef.current = 0;
                setTourSeg(0); setTourCaptionPhase(0); setMode("tour"); setTourPlaying(true);
                drawNow(tourCamAt(0, 0));
              }}
              className={`min-h-11 rounded-md border px-4 text-sm font-bold ${mode === "tour" ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
              ▶ Play guided tour
            </button>
            <button type="button" aria-pressed={exploded}
              onClick={() => { if (exploded) { setExploded(false); setMessage("Exploded view off — the building is whole again."); } else sceneExploded(); }}
              className={`min-h-11 rounded-md border px-4 text-sm font-bold ${exploded ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
              {exploded ? "Assemble model" : "Exploded view"}
            </button>
            {!heroAction && (
              <button type="button" disabled={exporting} onClick={makeBeautifulPicture}
                className="min-h-11 rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">
                {exporting ? "Making picture…" : "Make a beautiful picture"}
              </button>
            )}
          </div>

          {/* Architectural presentation tools (Phase 4): one-tap scenes,
              a titled presentation board, and queue-this-scene into the
              render queue. Three kinds of picture, labelled apart:
              model-based rendering (this view and the Cycles gallery),
              AI-enhanced imagery (never presented as a render of the
              model) and concept/reference inspiration (the reference
              board in Studio). */}
          <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="text-sm font-bold">Presentation scenes — exterior, interior, day, dusk, night, exploded</p>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Presentation scenes">
              <button type="button" onClick={() => sceneExterior("midday", "Exterior — Midday")} className="min-h-11 rounded-full border border-[var(--border)] px-3.5 text-sm font-bold">Exterior · Midday</button>
              <button type="button" onClick={() => sceneExterior("dusk", "Exterior — Dusk")} className="min-h-11 rounded-full border border-[var(--border)] px-3.5 text-sm font-bold">Exterior · Dusk</button>
              <button type="button" onClick={() => sceneExterior("night", "Exterior — Night")} className="min-h-11 rounded-full border border-[var(--border)] px-3.5 text-sm font-bold">Exterior · Night</button>
              <button type="button" onClick={() => sceneInterior(/living|lounge|family/i, "Interior · Living room")} className="min-h-11 rounded-full border border-[var(--border)] px-3.5 text-sm font-bold">Interior · Living room</button>
              <button type="button" onClick={() => sceneInterior(/kitchen/i, "Interior · Kitchen")} className="min-h-11 rounded-full border border-[var(--border)] px-3.5 text-sm font-bold">Interior · Kitchen</button>
              <button type="button" onClick={() => sceneInterior(/living|lounge|family/i, "Interior · Living room at dusk", "dusk")} className="min-h-11 rounded-full border border-[var(--border)] px-3.5 text-sm font-bold">Interior · Living at dusk</button>
              <button type="button" onClick={sceneExploded} className="min-h-11 rounded-full border border-[var(--border)] px-3.5 text-sm font-bold">Exploded model</button>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button type="button" disabled={exporting} onClick={exportBoard}
                className="min-h-11 rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">
                {exporting ? "Making board…" : "Export presentation board"}
              </button>
              <button type="button" disabled={queueScene.isPending} onClick={() => queueScene.mutate()}
                className="min-h-11 rounded-md border border-[var(--border)] px-4 text-sm font-bold disabled:opacity-50">
                {queueScene.isPending ? "Queueing…" : `Queue this scene (${sceneLabel})`}
              </button>
              <button type="button" onClick={() => document.getElementById("workflow-render")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                className="min-h-11 rounded-md border border-[var(--border)] px-4 text-sm font-bold">
                Open render queue ↓
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
              Three kinds of picture, kept apart: <strong>model-based rendering</strong> (this 3D view and the
              Blender Cycles gallery below — the actual model), <strong>AI-enhanced imagery</strong> (never
              presented as a render of the model), and <strong>concept / reference inspiration</strong> (the
              labelled reference board in Studio). The guided tour is interactive in the app — there is no
              cinematic walkthrough video file, and none is claimed.
            </p>
            {isTestHouse && (
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                <p className="text-sm font-bold">Model-based renders — Blender Cycles, five scenes</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                  Offline path-traces of the exported model (house and its real furniture), re-rendered with the
                  normals fault fixed, interiors framed from the corners and glass emission lowered so rooms read
                  through the glass. Lawn, trees, hedges and bollard lights are presentation context; no pool is
                  shown because the model has no pool. Candidate renders for your phone check — the hero picture
                  at the top is unchanged until you approve a swap. Not Corona, not Unreal, not a photograph.
                </p>
                <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                  {PHASE4_GALLERY.map((g) => (
                    <figure key={g.file} className="overflow-hidden rounded-lg border border-[var(--border)]">
                      <img src={g.src} alt={g.alt} loading="lazy" className="aspect-[16/9] w-full object-cover" />
                      <figcaption className="flex flex-wrap items-center gap-2 px-3 py-2">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold">{g.title}</span>
                          <span className="block text-[11px] font-bold text-[var(--accent-soft)]">MODEL-BASED RENDER · BLENDER CYCLES · VISUALISATION</span>
                        </span>
                        <a href={g.src} download={g.file}
                          aria-label={`Save render: ${g.title}`}
                          className="flex min-h-10 items-center rounded-lg border border-[var(--border)] px-3 text-sm font-bold">
                          Save
                        </a>
                      </figcaption>
                    </figure>
                  ))}
                </div>
                <div id="studio-v6-gallery" className="mt-4 scroll-mt-3 border-t border-[var(--border)] pt-3">
                  <p className="text-sm font-bold">New house pictures — Blender Cycles v6, six scenes</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                    The new gallery set, rendered 2026-12-28 from the same exported model — exterior Midday and
                    Dusk, living room Midday and Dusk, kitchen Midday, bedroom Midday. Model-based render —
                    visualisation, not a photograph of a built house. House and furniture are the model; lawn,
                    trees and hedges are presentation context. The hero picture at the top is unchanged until
                    you approve a swap.
                  </p>
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                    {V6_GALLERY.map((g) => (
                      <figure key={g.file} className="overflow-hidden rounded-lg border border-[var(--border)]">
                        <img src={g.src} alt={g.alt} loading="lazy" className="aspect-[16/9] w-full object-cover" />
                        <figcaption className="flex flex-wrap items-center gap-2 px-3 py-2">
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-bold">{g.title}</span>
                            <span className="block text-[11px] font-bold text-[var(--accent-soft)]">MODEL-BASED RENDER · BLENDER CYCLES · 1920×1080 · 128 SAMPLES · VISUALISATION</span>
                          </span>
                          <a href={g.src} download={g.file}
                            aria-label={`Save render: ${g.title}`}
                            className="flex min-h-10 items-center rounded-lg border border-[var(--border)] px-3 text-sm font-bold">
                            Save
                          </a>
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {mode === "walk" && (
            <div className="mt-2">
              <p className="text-[13px] leading-relaxed text-[var(--dim)]">
                Eye height inside the furnished rooms. Drag to look, use the arrows to walk, or jump to a room — ceiling height and furniture count on each:
              </p>
              {maxFloor > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Floor">
                  {Array.from({ length: maxFloor + 1 }, (_, f) => (
                    <button key={f} type="button" aria-pressed={walkFloor === f} onClick={() => { setWalkFloor(f); setWalkRoom(""); }}
                      className={`min-h-10 rounded-full border px-3.5 text-[13px] font-bold ${walkFloor === f
                        ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]"
                        : "border-[var(--border)] text-[var(--dim)]"}`}>
                      {f === 0 ? "Ground floor" : `Floor ${f}`}
                    </button>
                  ))}
                </div>
              )}
              {maxFloor > 0 && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Staircase navigation">
                  <button type="button" disabled={walkFloor <= 0}
                    onClick={() => window.dispatchEvent(new CustomEvent("archsphere-live-scene", { detail: { scene: "stairs-down" } }))}
                    className="min-h-10 rounded-full border border-[var(--border)] px-3.5 text-[13px] font-bold disabled:opacity-40">
                    ↓ Down the staircase
                  </button>
                  <button type="button" disabled={walkFloor >= maxFloor}
                    onClick={() => window.dispatchEvent(new CustomEvent("archsphere-live-scene", { detail: { scene: "stairs-up" } }))}
                    className="min-h-10 rounded-full border border-[var(--accent)] px-3.5 text-[13px] font-bold text-[var(--accent-soft)] disabled:opacity-40">
                    ↑ Up the staircase
                  </button>
                  <span className="text-xs text-[var(--dim)]">
                    {data.rooms.some((r) => /stair/i.test(`${r.name} ${r.kind}`))
                      ? "Moves you to the recorded staircase space on the next floor, at eye height."
                      : "No staircase space is recorded — these jump between floors until one is modelled in Studio."}
                  </span>
                </div>
              )}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {walkRooms.map((r) => {
                  const furn = furnitureInRoom(data, elements, r).length;
                  return (
                    <button key={r.id} type="button" aria-pressed={walkRoom === r.name} onClick={() => goToRoom(r)}
                      aria-label={`Walk into ${r.name}, ${ceilingHeightM(r).toFixed(1)} metre ceiling, ${furn} furniture pieces`}
                      className={`min-h-10 rounded-full border px-3 text-[13px] font-semibold ${walkRoom === r.name
                        ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]"
                        : "border-[var(--border)] text-[var(--dim)]"}`}>
                      {r.name} · {ceilingHeightM(r).toFixed(1)} m{furn ? ` · ${furn} pcs` : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mode === "tour" && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => {
                  const pos = tourPosRef.current;
                  if (!tourPlaying && pos.seg >= tourStops.length - 2 && pos.t >= 0.99) {
                    tourPosRef.current = { seg: 0, t: 0 }; tourPhaseRef.current = 0;
                    setTourSeg(0); setTourCaptionPhase(0);
                  }
                  setTourPlaying((v) => !v);
                  drawNow(tourCamAt(tourPosRef.current.seg, tourPosRef.current.t));
                }}
                className="min-h-11 rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
                {tourPlaying ? "❚❚ Pause tour" : "▶ Play tour"}
              </button>
              <button type="button" onClick={() => {
                  const seg = Math.min(tourStops.length - 2, tourPosRef.current.seg + 1);
                  tourPosRef.current = { seg, t: 0 }; tourPhaseRef.current = 0;
                  setTourSeg(seg); setTourCaptionPhase(0);
                  drawNow(tourCamAt(seg, 0));
                }}
                className="min-h-11 rounded-md border border-[var(--border)] px-4 text-sm font-semibold">Next stop →</button>
              <button type="button" onClick={() => {
                  tourPosRef.current = { seg: 0, t: 0 }; tourPhaseRef.current = 0;
                  setTourSeg(0); setTourCaptionPhase(0); setTourPlaying(true);
                  drawNow(tourCamAt(0, 0));
                }}
                className="min-h-11 rounded-md border border-[var(--border)] px-4 text-sm font-semibold">Restart</button>
              <button type="button" onClick={() => { setTourPlaying(false); setMode("orbit"); }}
                className="min-h-11 rounded-md border border-[var(--border)] px-4 text-sm font-semibold">Exit tour</button>
              <span className="text-xs text-[var(--dim)]">
                Guided camera tour inside the app — not a rendered video file.
              </span>
            </div>
          )}

          {pictures.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold text-[var(--dim)]">Pictures made ({pictures.length})</p>
              <ul className="mt-1 flex flex-wrap gap-1.5">
                {pictures.slice(-8).map((pic) => {
                  let madeAt = "";
                  try { madeAt = String((JSON.parse(pic.config) as { madeAt?: string }).madeAt ?? ""); } catch { madeAt = ""; }
                  return (
                    <li key={pic.id} className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-semibold text-[var(--dim)]">
                      {pic.name.replace(/ — \d{4}-\d{2}-\d{2}T.*$/, "")}
                      {madeAt ? ` · ${madeAt.slice(0, 10)}` : ""} · visualisation
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <details className="explain mt-1">
            <summary>Render settings &amp; exports</summary>
            <div className="flex flex-wrap items-end gap-3 pb-2">
              <label className="text-xs font-semibold text-[var(--dim)]">Render date
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="ml-2 min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm text-[var(--text)]" />
              </label>
              <label className="text-xs font-semibold text-[var(--dim)]">Time (UTC)
                <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="ml-2 min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm text-[var(--text)]" />
              </label>
              <span className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Picture quality">
                <span className="text-xs font-semibold text-[var(--dim)]">Quality</span>
                {(Object.keys(QUALITY_PRESETS) as QualityPreset[]).map((q) => (
                  <button key={q} type="button" aria-pressed={qualityPreset === q} onClick={() => pickQuality(q)}
                    className={`min-h-10 rounded-lg border px-3 text-sm font-semibold ${qualityPreset === q ? "border-[var(--accent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                    {q} · {QUALITY_PRESETS[q]} px
                  </button>
                ))}
              </span>
              <button type="button" disabled={exporting} onClick={exportPng} className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold disabled:opacity-50">
                Export PNG
              </button>
              <button type="button" onClick={exportObj} className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">
                Export OBJ for Blender / Cycles
              </button>
              <button type="button" onClick={() => { setMode("orbit"); setYaw(165); setPitch(18); setZoom(1.15); }}
                className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">Reset view</button>
              <button type="button" onClick={() => { setMode("orbit"); setYaw(0); setPitch(85); setZoom(1); }}
                className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">Top view</button>
              <button type="button" aria-pressed={!showRoof} onClick={() => setShowRoof((v) => !v)}
                className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">
                {showRoof ? "Hide roof (cutaway)" : "Show roof"}
              </button>
              <span className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Live view performance">
                <span className="text-xs font-semibold text-[var(--dim)]">Live view</span>
                {(["full", "balanced"] as const).map((m) => (
                  <button key={m} type="button" aria-pressed={perfMode === m} onClick={() => setPerfMode(m)}
                    className={`min-h-10 rounded-lg border px-3 text-sm font-semibold capitalize ${perfMode === m ? "border-[var(--accent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                    {m === "full" ? "Full detail" : "Balanced (faster)"}
                  </button>
                ))}
              </span>
            </div>
            <div className="mt-2 grid gap-3 pb-2 sm:grid-cols-2">
              <p className="text-xs font-bold text-[var(--dim)]">LightMix — adjust the lighting groups after the render, like a lighting desk</p>
              {([
                ["sun", "Sun strength"], ["warm", "Warmth"], ["cool", "Cool ambient"], ["interior", "Interior lights"],
              ] as ["sun" | "warm" | "cool" | "interior", string][]).map(([key, label]) => (
                <label key={key} className="text-xs font-semibold text-[var(--dim)]">{label} — {lightMix[key].toFixed(2)}×
                  <input type="range" min={0.3} max={1.8} step={0.05} value={lightMix[key]}
                    onChange={(e) => setLightMix({ ...lightMix, [key]: Number(e.target.value) })}
                    className="ml-2 w-40 align-middle" />
                </label>
              ))}
              <p className="text-xs leading-relaxed text-[var(--dim)] sm:col-span-2">
                How a real render works (the Chaos Corona method, applied honestly): a path tracer
                traces rays of light from the camera and bounces them around the scene many times,
                so light comes from the sun and from light bouncing off walls, floors, sky and
                ground — that is why real shadows are soft, corners are warm and rooms glow. Every
                material carries real properties — roughness, reflection, glass that lets light
                through, grain and bump — and the sun and sky are real light sources by time of
                day. Thousands of light paths per pixel, then denoising, make the picture smooth —
                which is why it runs offline, in the background, not live in the browser. This
                browser view is WebGL, not a path tracer: the picture above is a generated render
                matched to this model, and true path-traced output comes from the OBJ export into
                Blender Cycles, outside ARCHSPHERE. No Unreal Engine or Chaos Corona integration
                exists. What is still stylised here: the textures are procedural, not photographed;
                there is no bounced light between surfaces; shadows are projected shapes with a
                soft edge; trees are tiered masses. High and Ultra quality are heavy exports and
                run best on a desktop or laptop; on a phone, Draft or Standard is quickest.
              </p>
            </div>
          </details>
            </>
          )}
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {sunLabelText} · A visualisation of the design, never a photograph of a real built house.
            Drag to {mode === "walk" ? "look around" : "orbit"}{mode === "orbit" ? ", Ctrl+scroll to zoom" : ""}.
          </p>
          {message && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{message}</p>}
          {savePicture.isError && <p className="mt-2 text-sm font-medium text-[var(--danger-soft)]" role="alert">The picture downloaded, but recording it in Pictures made failed — check your connection and make it again.</p>}
        </>
      )}
    </div>
  );
}
