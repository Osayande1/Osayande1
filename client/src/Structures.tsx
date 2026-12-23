import { useId } from "react";
import { projectFamily } from "./global";
import house640 from "./assets/example-house-640.webp";
import house1024 from "./assets/example-house-1024.webp";
import apartment640 from "./assets/example-apartment-640.webp";
import apartment1024 from "./assets/example-apartment-1024.webp";
import office640 from "./assets/example-office-640.webp";
import office1024 from "./assets/example-office-1024.webp";
import skyscraper640 from "./assets/example-skyscraper-640.webp";
import skyscraper1024 from "./assets/example-skyscraper-1024.webp";
import bridge640 from "./assets/example-bridge-640.webp";
import bridge1024 from "./assets/example-bridge-1024.webp";
import road640 from "./assets/example-road-640.webp";
import road1024 from "./assets/example-road-1024.webp";
import hospital640 from "./assets/example-hospital-640.webp";
import hospital1024 from "./assets/example-hospital-1024.webp";
import school640 from "./assets/example-school-640.webp";
import school1024 from "./assets/example-school-1024.webp";
import hotel640 from "./assets/example-hotel-640.webp";
import hotel1024 from "./assets/example-hotel-1024.webp";
import industrial640 from "./assets/example-industrial-640.webp";
import industrial1024 from "./assets/example-industrial-1024.webp";

/**
 * The structure gallery: the project types ARCHSPHERE builds — house,
 * apartments, office, skyscraper, bridge, road, hospital, school,
 * hotel, industrial.
 *
 * These are EXAMPLE / CONCEPTUAL type showcases, labelled as such
 * wherever they appear. They are not client projects, carry no
 * invented customers, prices or data, and tapping one starts a real
 * new project of that type. Each card carries its own concept visual
 * in the founder's chosen style — dusk, warm light in the windows,
 * dark sky, a light blueprint wireframe overlay — and the picture is
 * always the thing its label names: a house for House, a cable-stayed
 * bridge for Bridge, a hospital for Hospital, and so on. No image is
 * reused for a different type. The isometric StructureModel below
 * remains the placeholder for a real project with no modelled spaces
 * yet; the gallery itself is picture-led.
 */

export type StructureKind =
  | "house" | "apartment" | "office" | "skyscraper" | "bridge"
  | "road" | "hospital" | "school" | "hotel" | "industrial";

export type StructureType = {
  kind: StructureKind;
  label: string;
  projectType: string;
  blurb: string;
  does: string;
  chips: string[];
};

export const STRUCTURE_TYPES: StructureType[] = [
  {
    kind: "house", label: "House", projectType: "Residential — single home",
    blurb: "One dwelling, its plot, services and whole life — from first sketch to maintenance.",
    does: "Site weather and feasibility, room-by-room model, BOQ from real quotes, handover into Twin.",
    chips: ["Site & weather", "Room model", "BOQ & budget"],
  },
  {
    kind: "apartment", label: "Apartments", projectType: "Residential — apartments",
    blurb: "Multi-unit housing with shared cores, amenities, parking and long-term operations.",
    does: "Unit mix and cores in Studio, structure and MEP coordination, phased Build programme.",
    chips: ["Unit mix", "Cores & lifts", "Phasing"],
  },
  {
    kind: "office", label: "Office", projectType: "Office building",
    blurb: "Workplace floors, cores, servicing, fit-out and asset operation in one record.",
    does: "Floor-plate model, facade and services coordination, lettable area against cost.",
    chips: ["Floor plates", "Facade", "Fit-out"],
  },
  {
    kind: "skyscraper", label: "Skyscraper", projectType: "Skyscraper / high-rise tower",
    blurb: "Height, cores, lifts, facade, wind and vertical services — the tall-building workflow.",
    does: "Height/cores/lifts profile, wind context, clash detection floor by floor, Twin for operations.",
    chips: ["Height & cores", "Wind context", "Vertical services"],
  },
  {
    kind: "bridge", label: "Bridge", projectType: "Bridge",
    blurb: "Alignment, spans, piers, deck, bearings, clearance and inspection over its whole life.",
    does: "Span and clearance profile, structural checks, quotation rounds for bearings and deck works.",
    chips: ["Spans & piers", "Clearance", "Inspection"],
  },
  {
    kind: "road", label: "Road", projectType: "Road / highway",
    blurb: "Alignment, lanes, pavement, drainage, junctions and road safety, chainage by chainage.",
    does: "Route and climate record, earthworks quantities, programme and materials procurement.",
    chips: ["Alignment", "Drainage", "Earthworks"],
  },
  {
    kind: "hospital", label: "Hospital", projectType: "Hospital / healthcare",
    blurb: "Clinical departments, resilience, medical services and compliance evidence.",
    does: "Department model, MEP resilience checks, approvals trail, asset servicing in Twin.",
    chips: ["Departments", "Resilience", "Compliance"],
  },
  {
    kind: "school", label: "School", projectType: "School / university",
    blurb: "Teaching spaces, safeguarding, sports, dining and campus operations.",
    does: "Space standards in Studio, safeguarding-aware layout checks, phased campus delivery.",
    chips: ["Teaching spaces", "Safeguarding", "Campus ops"],
  },
  {
    kind: "hotel", label: "Hotel", projectType: "Hotel / hospitality",
    blurb: "Keys, guest and back-of-house areas, servicing and day-to-day operations.",
    does: "Key mix and servicing model, cost per key from the BOQ, maintenance forecasting.",
    chips: ["Keys", "Back of house", "Cost per key"],
  },
  {
    kind: "industrial", label: "Industrial", projectType: "Industrial / warehouse",
    blurb: "Clear height, floor loading, docks, yard, fire strategy and logistics.",
    does: "Clear-height profile, dock and yard layout, power capacity and expansion planning.",
    chips: ["Clear height", "Docks & yard", "Power"],
  },
];

/**
 * One concept visual per example type, generated for ARCHSPHERE in the
 * dusk / warm-window-light / blueprint-wireframe style (see
 * DATA-PLAN.md). Every image depicts the type it is keyed to, and no
 * image serves two types.
 */
export const EXAMPLE_TYPE_IMAGES: Record<StructureKind, { src: string; srcSet: string; alt: string }> = {
  house: {
    src: house1024, srcSet: `${house640} 640w, ${house1024} 1024w`,
    alt: "Concept visual — a modern two-storey house at dusk, warm light in its windows, garden and driveway in front",
  },
  apartment: {
    src: apartment1024, srcSet: `${apartment640} 640w, ${apartment1024} 1024w`,
    alt: "Concept visual — a mid-rise apartment block at dusk, rows of balconies with warm light in the apartment windows",
  },
  office: {
    src: office1024, srcSet: `${office640} 640w, ${office1024} 1024w`,
    alt: "Concept visual — a glass office building at dusk, lit office floors above a bright lobby entrance and plaza",
  },
  skyscraper: {
    src: skyscraper1024, srcSet: `${skyscraper640} 640w, ${skyscraper1024} 1024w`,
    alt: "Concept visual — a tall glass skyscraper tower at dusk rising far above the city skyline, windows lit",
  },
  bridge: {
    src: bridge1024, srcSet: `${bridge640} 640w, ${bridge1024} 1024w`,
    alt: "Concept visual — a cable-stayed bridge with two pylons spanning a river at dusk, light trails on its deck",
  },
  road: {
    src: road1024, srcSet: `${road640} 640w, ${road1024} 1024w`,
    alt: "Concept visual — a multi-lane road sweeping towards a city skyline at dusk, street lights and car light trails",
  },
  hospital: {
    src: hospital1024, srcSet: `${hospital640} 640w, ${hospital1024} 1024w`,
    alt: "Concept visual — a hospital building at dusk with a red cross, covered emergency entrance, ambulance and rooftop helipad",
  },
  school: {
    src: school1024, srcSet: `${school640} 640w, ${school1024} 1024w`,
    alt: "Concept visual — a school campus at dusk, clock tower, glowing classroom windows, sports court and playing field",
  },
  hotel: {
    src: hotel1024, srcSet: `${hotel640} 640w, ${hotel1024} 1024w`,
    alt: "Concept visual — a luxury hotel at dusk, balconies and warm guest-room windows, covered entrance and pool terrace",
  },
  industrial: {
    src: industrial1024, srcSet: `${industrial640} 640w, ${industrial1024} 1024w`,
    alt: "Concept visual — an industrial warehouse and factory at dusk, sawtooth roof, loading docks with trucks, silos behind",
  },
};

/** The picture for one example type. Decorative beside its label; the
 * alt text still names what the picture shows. */
export function ExampleTypeImage({ kind, className = "h-44 sm:h-48" }: {
  kind: StructureKind; className?: string;
}) {
  const image = EXAMPLE_TYPE_IMAGES[kind];
  return (
    <span className={`relative block overflow-hidden bg-[#17191d] ${className}`}>
      <img src={image.src} srcSet={image.srcSet}
        sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 430px"
        alt={image.alt} loading="lazy"
        className="absolute inset-0 h-full w-full object-cover" />
    </span>
  );
}

/** "Start a bridge project" / "Start an office project". */
export function startProjectLabel(label: string): string {
  const lower = label.toLowerCase();
  return `Start ${/^[aeiou]/.test(lower) ? "an" : "a"} ${lower} project`;
}

/** Which showcase model stands for a real project's type when it has
 * no modelled rooms yet. The label always says concept/example. */
export function structureKindForType(type: string): StructureKind {
  const t = type.toLowerCase();
  if (/hospital|health|clinic/.test(t)) return "hospital";
  if (/school|university|education/.test(t)) return "school";
  if (/hotel|hospitality/.test(t)) return "hotel";
  if (/apartment|estate|housing|living/.test(t)) return "apartment";
  if (/office/.test(t)) return "office";
  switch (projectFamily(type)) {
    case "tower": return "skyscraper";
    case "bridge": return "bridge";
    case "road": case "transport": return "road";
    case "industrial": case "infrastructure": return "industrial";
    case "commercial": return "office";
    case "public": return "school";
    default: return "house";
  }
}

/* ---------------- Isometric geometry ---------------- */

type Pt = [number, number, number];
type Shape =
  | { kind: "poly"; pts: Pt[]; fill: string; stroke?: string; opacity?: number; depth: number }
  | { kind: "line"; a: Pt; b: Pt; stroke: string; width: number; opacity?: number; depth: number }
  | { kind: "dot"; at: Pt; r: number; fill: string; opacity?: number; depth: number };

const depthOf = (pts: Pt[]) =>
  pts.reduce((s, p) => s + p[0] + p[1], 0) / pts.length + Math.max(...pts.map((p) => p[2])) * 0.02;

function shade(hex: string, f: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

type Palette = { top: string; left: string; right: string; glass: string; accent: string };

function box(
  shapes: Shape[], x: number, y: number, w: number, d: number, h: number,
  pal: Palette, opts: {
    z?: number; windows?: { cols: number; rows: number; lit?: number };
    roof?: string; parapet?: boolean;
  } = {},
) {
  const z = opts.z ?? 0;
  const x1 = x + w, y1 = y + d, z1 = z + h;
  const left: Pt[] = [[x, y1, z], [x1, y1, z], [x1, y1, z1], [x, y1, z1]];
  const right: Pt[] = [[x1, y, z], [x1, y1, z], [x1, y1, z1], [x1, y, z1]];
  const top: Pt[] = [[x, y, z1], [x1, y, z1], [x1, y1, z1], [x, y1, z1]];
  shapes.push(
    { kind: "poly", pts: left, fill: pal.left, stroke: "rgba(23,25,29,0.35)", depth: depthOf(left) },
    { kind: "poly", pts: right, fill: pal.right, stroke: "rgba(23,25,29,0.35)", depth: depthOf(right) },
    { kind: "poly", pts: top, fill: opts.roof ?? pal.top, stroke: "rgba(23,25,29,0.35)", depth: depthOf(top) },
  );
  if (opts.parapet) {
    const p = 0.14, ph = 0.32;
    box(shapes, x - p, y - p, w + p * 2, d + p * 2, ph, { ...pal, top: shade(pal.top, 0.92) }, { z: z1 });
  }
  const win = opts.windows;
  if (win) {
    // Window grid interpolated across both visible faces.
    const face = (a: Pt, b: Pt, cols: number) => {
      for (let r = 0; r < win.rows; r++) {
        for (let c = 0; c < cols; c++) {
          const u0 = (c + 0.22) / cols, u1 = (c + 0.78) / cols;
          const v0 = (r + 0.28) / win.rows, v1 = (r + 0.82) / win.rows;
          const at = (u: number, v: number): Pt => [
            a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, z + h * v,
          ];
          const pts = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
          const lit = win.lit != null && ((r * 7 + c * 3) % 11) / 11 < win.lit;
          shapes.push({
            kind: "poly", pts, depth: depthOf(pts) + 0.01,
            fill: lit ? "#f2c879" : pal.glass, opacity: lit ? 0.95 : 0.88,
            stroke: "rgba(23,25,29,0.25)",
          });
        }
      }
    };
    face([x, y1, z], [x1, y1, z], win.cols);
    face([x1, y, z], [x1, y1, z], Math.max(2, Math.round(win.cols * d / w)));
  }
}

function prismRoof(shapes: Shape[], x: number, y: number, w: number, d: number, z: number, rise: number, color: string, gable: string) {
  const x1 = x + w, y1 = y + d, ym = y + d / 2, zr = z + rise;
  const slopeA: Pt[] = [[x, y1, z], [x1, y1, z], [x1, ym, zr], [x, ym, zr]];
  const slopeB: Pt[] = [[x1, y, z], [x1, ym, zr], [x, ym, zr], [x, y, z]];
  const gableR: Pt[] = [[x1, y, z], [x1, y1, z], [x1, ym, zr]];
  const gableL: Pt[] = [[x, y1, z], [x, y, z], [x, ym, zr]];
  shapes.push(
    { kind: "poly", pts: gableL, fill: gable, stroke: "rgba(23,25,29,0.3)", depth: depthOf(gableL) },
    { kind: "poly", pts: slopeB, fill: shade(color, 0.78), stroke: "rgba(23,25,29,0.3)", depth: depthOf(slopeB) },
    { kind: "poly", pts: slopeA, fill: color, stroke: "rgba(23,25,29,0.3)", depth: depthOf(slopeA) },
    { kind: "poly", pts: gableR, fill: shade(gable, 0.9), stroke: "rgba(23,25,29,0.3)", depth: depthOf(gableR) },
  );
}

function tree(shapes: Shape[], x: number, y: number, s = 1) {
  shapes.push(
    { kind: "line", a: [x, y, 0], b: [x, y, 0.9 * s], stroke: "#6b4a2f", width: 2.2, depth: x + y },
    { kind: "dot", at: [x, y, 1.55 * s], r: 0.62 * s, fill: "#3f7d5a", depth: x + y + 0.05 },
    { kind: "dot", at: [x - 0.3 * s, y + 0.2 * s, 1.25 * s], r: 0.42 * s, fill: "#4c8f68", depth: x + y + 0.06 },
  );
}

const GLASS = "#7fc4d8";
const pal = (base: string, glass = GLASS, accent = "#b08d57"): Palette => ({
  top: shade(base, 1.14), left: shade(base, 0.82), right: base, glass, accent,
});

function buildShapes(kind: StructureKind): Shape[] {
  const s: Shape[] = [];
  switch (kind) {
    case "house": {
      const wall = pal("#e8dcc4");
      box(s, 0, 0, 7, 5.4, 3.1, wall, { windows: { cols: 4, rows: 1, lit: 0.3 } });
      box(s, 0.4, 0.4, 6.2, 4.6, 2.9, pal("#dfcfae"), { z: 3.1, windows: { cols: 4, rows: 1 } });
      prismRoof(s, -0.3, -0.3, 7.6, 6, 6.0, 2.1, "#8a5a3b", "#e8dcc4");
      box(s, 7.2, 1.2, 3.4, 4.2, 2.7, pal("#d9c9a8"), { windows: { cols: 2, rows: 1 } });
      prismRoof(s, 7.0, 1.0, 3.8, 4.6, 2.7, 1.2, "#7c4f33", "#d9c9a8");
      // Door + path
      const door: Pt[] = [[3.1, 5.41, 0], [4.1, 5.41, 0], [4.1, 5.41, 2.2], [3.1, 5.41, 2.2]];
      s.push({ kind: "poly", pts: door, fill: "#14606e", depth: depthOf(door) + 0.02 });
      tree(s, -1.8, 4.6, 1.15); tree(s, 9.6, 6.4, 0.95); tree(s, 11.4, 2.2, 1.25);
      break;
    }
    case "apartment": {
      const body = pal("#cfd6d4");
      box(s, 0, 0, 9, 5.6, 11.5, body, { windows: { cols: 6, rows: 5, lit: 0.22 }, parapet: true });
      // Balcony slabs on the front face
      for (let f = 0; f < 5; f++) {
        for (let c = 0; c < 3; c++) {
          box(s, 0.7 + c * 3, 5.6, 2.2, 0.9, 0.22, pal("#b08d57"), { z: 1.15 + f * 2.25 });
        }
      }
      box(s, 9.6, 0.8, 4.6, 4.6, 7.6, pal("#bcc7c4"), { windows: { cols: 3, rows: 3, lit: 0.18 }, parapet: true });
      tree(s, -1.6, 6.8, 1.1); tree(s, 6.2, 7.6, 0.9); tree(s, 14.6, 6.2, 1.2);
      break;
    }
    case "office": {
      const glassPal: Palette = { top: "#9db8c0", left: "#2a6b7a", right: "#3590a3", glass: "#bfe6f2", accent: "#b08d57" };
      box(s, 0, 0, 10, 6.4, 9.5, glassPal, { windows: { cols: 8, rows: 6, lit: 0.15 }, parapet: true });
      box(s, 2.2, 6.4, 5.6, 1.6, 3.4, pal("#e3ddd2"), { windows: { cols: 5, rows: 2 } });
      box(s, 10.7, 1.4, 4.2, 4.6, 5.8, pal("#8fa3b5"), { windows: { cols: 3, rows: 3 } });
      tree(s, -1.7, 5.4, 1); tree(s, 8.6, 8.8, 0.9); tree(s, 15.6, 6.8, 1.15);
      break;
    }
    case "skyscraper": {
      const tower: Palette = { top: "#a8c4cc", left: "#1d5a6b", right: "#2a7d8c", glass: "#cdeef7", accent: "#b08d57" };
      box(s, 0, 0, 6.4, 6.4, 15, tower, { windows: { cols: 5, rows: 10, lit: 0.2 } });
      box(s, 0.7, 0.7, 5, 5, 6.5, tower, { z: 15, windows: { cols: 4, rows: 4, lit: 0.2 } });
      box(s, 1.5, 1.5, 3.4, 3.4, 4.2, { ...tower, right: "#3590a3" }, { z: 21.5, windows: { cols: 3, rows: 3, lit: 0.25 } });
      s.push({ kind: "line", a: [3.2, 3.2, 25.7], b: [3.2, 3.2, 28.6], stroke: "#b08d57", width: 2.4, depth: 7 });
      s.push({ kind: "dot", at: [3.2, 3.2, 28.7], r: 0.22, fill: "#d64545", depth: 7.1 });
      box(s, -3.4, 1.2, 2.8, 4.4, 5.4, pal("#9db3ba"), { windows: { cols: 2, rows: 3, lit: 0.15 } });
      box(s, 7.2, 0.6, 3.2, 5, 7.8, pal("#87a3ad"), { windows: { cols: 2, rows: 4, lit: 0.15 } });
      tree(s, -2.2, 7.4, 0.9); tree(s, 8.8, 7.2, 1);
      break;
    }
    case "bridge": {
      const water: Pt[] = [[-6, -3.4, -0.55], [22, -3.4, -0.55], [22, 9.4, -0.55], [-6, 9.4, -0.55]];
      s.push({ kind: "poly", pts: water, fill: "#4d94ad", opacity: 0.55, depth: -20 });
      const deck = pal("#9aa3a8");
      box(s, -4.5, 1.6, 25, 3.4, 0.55, deck, { z: 4.6, roof: "#5b6066" });
      // Lane line on the deck
      s.push({ kind: "line", a: [-4.5, 3.3, 5.17], b: [20.5, 3.3, 5.17], stroke: "#f2c879", width: 2, depth: 30 });
      for (const px of [1.5, 8, 14.5]) {
        box(s, px, 2.2, 1.1, 2.2, 5.2, pal("#b9b4a8"), { z: -0.6 });
      }
      // Cable-stayed pylons + stays
      for (const px of [4.8, 11.4]) {
        box(s, px, 2.95, 0.55, 0.7, 8.6, pal("#e3ddd2"), { z: 5.15 });
        for (let i = 1; i <= 4; i++) {
          const top: Pt = [px + 0.27, 3.3, 13.4 - i * 0.9];
          s.push({ kind: "line", a: top, b: [px - i * 1.55, 3.3, 5.2], stroke: "#14606e", width: 1.3, opacity: 0.85, depth: 26 });
          s.push({ kind: "line", a: top, b: [px + 0.55 + i * 1.55, 3.3, 5.2], stroke: "#14606e", width: 1.3, opacity: 0.85, depth: 26 });
        }
      }
      tree(s, -5.4, 6.6, 1); tree(s, 20.8, 6.8, 1.1);
      break;
    }
    case "road": {
      const carriage: Pt[] = [[-5, 0.6, 0.02], [19, 0.6, 0.02], [19, 6.2, 0.02], [-5, 6.2, 0.02]];
      s.push({ kind: "poly", pts: carriage, fill: "#4a4f55", stroke: "rgba(23,25,29,0.4)", depth: -10 });
      for (const ly of [2.45, 4.35]) {
        for (let x = -4.4; x < 18.4; x += 2.1) {
          s.push({ kind: "line", a: [x, ly, 0.05], b: [x + 1.1, ly, 0.05], stroke: "#f5f1e6", width: 2.4, depth: x + ly });
        }
      }
      s.push({ kind: "line", a: [-5, 3.4, 0.05], b: [19, 3.4, 0.05], stroke: "#f2c879", width: 2.6, depth: 14 });
      // Barriers, lamps, a gantry sign
      for (const by of [0.35, 6.45]) {
        s.push({ kind: "line", a: [-5, by, 0.75], b: [19, by, 0.75], stroke: "#b8c7d9", width: 2.6, depth: by + 8 });
        for (let x = -4; x <= 18; x += 3.2) {
          s.push({ kind: "line", a: [x, by, 0], b: [x, by, 0.75], stroke: "#8a8f94", width: 1.8, depth: x + by });
        }
      }
      for (let x = -2.5; x <= 17; x += 6.5) {
        s.push({ kind: "line", a: [x, 6.7, 0], b: [x, 6.7, 3.6], stroke: "#5b6066", width: 2.2, depth: x + 6.7 });
        s.push({ kind: "line", a: [x, 6.7, 3.6], b: [x, 5.4, 3.85], stroke: "#5b6066", width: 2, depth: x + 6.7 });
        s.push({ kind: "dot", at: [x, 5.35, 3.8], r: 0.2, fill: "#f2c879", depth: x + 6.8 });
      }
      box(s, 6.4, 0.1, 0.4, 0.4, 4.6, pal("#8a8f94"));
      box(s, 6.4, 6.3, 0.4, 0.4, 4.6, pal("#8a8f94"));
      const sign: Pt[] = [[6.55, 1.6, 3.5], [6.55, 5.2, 3.5], [6.55, 5.2, 4.7], [6.55, 1.6, 4.7]];
      s.push({ kind: "poly", pts: sign, fill: "#14606e", stroke: "#f5f1e6", depth: 13 });
      tree(s, -3.6, 8.4, 1.1); tree(s, 3.4, 8.8, 0.95); tree(s, 12.6, 8.6, 1.15); tree(s, 17.8, 8.2, 0.9);
      break;
    }
    case "hospital": {
      const body = pal("#eef0ee");
      box(s, 0, 0, 11, 5.6, 8.6, body, { windows: { cols: 8, rows: 4, lit: 0.3 }, parapet: true });
      box(s, 11.7, 0.8, 4.8, 4.6, 5.6, pal("#dfe7e4"), { windows: { cols: 3, rows: 3, lit: 0.25 }, parapet: true });
      // Teal cross on the front face
      const cx = 5.5, cy = 5.62, cz = 6.4;
      const vBar: Pt[] = [[cx - 0.45, cy, cz - 1.35], [cx + 0.45, cy, cz - 1.35], [cx + 0.45, cy, cz + 1.35], [cx - 0.45, cy, cz + 1.35]];
      const hBar: Pt[] = [[cx - 1.35, cy, cz - 0.45], [cx + 1.35, cy, cz - 0.45], [cx + 1.35, cy, cz + 0.45], [cx - 1.35, cy, cz + 0.45]];
      s.push(
        { kind: "poly", pts: vBar, fill: "#0f7d6c", depth: depthOf(vBar) + 0.05 },
        { kind: "poly", pts: hBar, fill: "#0f7d6c", depth: depthOf(hBar) + 0.06 },
      );
      // Entrance canopy + helipad disc on the annex roof
      box(s, 4.2, 5.6, 2.6, 1.5, 0.25, pal("#14606e"), { z: 2.6 });
      s.push({ kind: "dot", at: [14.1, 3.1, 5.72], r: 1.5, fill: "#5b6066", depth: 17.4 });
      s.push({ kind: "dot", at: [14.1, 3.1, 5.74], r: 0.5, fill: "#f5f1e6", depth: 17.5 });
      tree(s, -1.8, 6.6, 1); tree(s, 9.4, 7.8, 0.9); tree(s, 17.4, 6.4, 1.1);
      break;
    }
    case "school": {
      const brick = pal("#c08a68");
      box(s, 0, 0, 10, 5.2, 6.2, brick, { windows: { cols: 7, rows: 3, lit: 0.2 } });
      prismRoof(s, -0.3, -0.3, 10.6, 5.8, 6.2, 1.9, "#6e4a35", "#c08a68");
      box(s, 10.7, 0.9, 5.4, 4.4, 4.2, pal("#b57e5c"), { windows: { cols: 4, rows: 2, lit: 0.2 } });
      prismRoof(s, 10.5, 0.7, 5.8, 4.8, 4.2, 1.4, "#63422f", "#b57e5c");
      // Clock tower
      box(s, 4.3, 4.6, 1.7, 1.7, 9.4, pal("#a8765a"), { windows: { cols: 1, rows: 3 } });
      prismRoof(s, 4.15, 4.45, 2, 2, 9.4, 1.5, "#4a3b2c", "#a8765a");
      s.push({ kind: "dot", at: [5.15, 6.32, 8.3], r: 0.52, fill: "#f5f1e6", depth: 11.6 });
      s.push({ kind: "dot", at: [5.15, 6.34, 8.3], r: 0.14, fill: "#33373d", depth: 11.7 });
      tree(s, -2, 6.2, 1.15); tree(s, 8.8, 7.4, 0.95); tree(s, 16.8, 6.2, 1.2);
      break;
    }
    case "hotel": {
      const body = pal("#e6d3ae");
      box(s, 0, 0, 7.6, 5.6, 12.4, body, { windows: { cols: 5, rows: 6, lit: 0.45 }, parapet: true });
      box(s, 8.3, 0.9, 4.6, 4.4, 7.8, pal("#dcc49c"), { windows: { cols: 3, rows: 4, lit: 0.4 }, parapet: true });
      // Porte-cochère canopy + pool
      box(s, 2.2, 5.6, 3.4, 2, 0.3, pal("#b08d57"), { z: 2.9 });
      for (const px of [2.5, 5.3]) box(s, px, 7.2, 0.3, 0.3, 2.9, pal("#8a6d3f"));
      const pool: Pt[] = [[8.6, 6.2, 0.06], [13.4, 6.2, 0.06], [13.4, 9.2, 0.06], [8.6, 9.2, 0.06]];
      s.push({ kind: "poly", pts: pool, fill: "#4db3cc", opacity: 0.9, depth: depthOf(pool) });
      tree(s, -1.9, 6.4, 1.2); tree(s, 6.8, 8.6, 1); tree(s, 14.2, 5.6, 1.1);
      break;
    }
    case "industrial": {
      const body = pal("#b9c0c4");
      box(s, 0, 0, 13, 7.4, 4.6, body, { windows: { cols: 7, rows: 1 } });
      // Sawtooth roof
      for (let i = 0; i < 4; i++) {
        const x0 = i * 3.25;
        const slope: Pt[] = [[x0, 0, 4.6], [x0 + 3.25, 0, 4.6], [x0 + 3.25, 7.4, 6.1], [x0, 7.4, 6.1]];
        const glassFace: Pt[] = [[x0, 7.4, 6.1], [x0 + 3.25, 7.4, 6.1], [x0 + 3.25, 7.4, 4.6], [x0, 7.4, 4.6]];
        s.push(
          { kind: "poly", pts: slope, fill: "#8fa3b5", stroke: "rgba(23,25,29,0.3)", depth: depthOf(slope) },
          { kind: "poly", pts: glassFace, fill: "#7fc4d8", opacity: 0.9, stroke: "rgba(23,25,29,0.3)", depth: depthOf(glassFace) },
        );
      }
      // Dock doors on the front face
      for (let i = 0; i < 4; i++) {
        const dx = 1 + i * 3.1;
        const door: Pt[] = [[dx, 7.42, 0], [dx + 2.1, 7.42, 0], [dx + 2.1, 7.42, 2.9], [dx, 7.42, 2.9]];
        s.push({ kind: "poly", pts: door, fill: "#5b6066", stroke: "rgba(23,25,29,0.4)", depth: depthOf(door) + 0.02 });
        for (let r = 1; r < 4; r++) {
          s.push({ kind: "line", a: [dx, 7.44, r * 0.72], b: [dx + 2.1, 7.44, r * 0.72], stroke: "#9aa3a8", width: 1.2, depth: depthOf(door) + 0.03 });
        }
      }
      box(s, 13.8, 1.6, 3.6, 4.4, 6.8, pal("#a7b2b8"), { windows: { cols: 2, rows: 3 } });
      s.push({ kind: "line", a: [15.6, 3.8, 6.8], b: [15.6, 3.8, 9.6], stroke: "#8a8f94", width: 3, depth: 19.5 });
      tree(s, -2, 8.4, 1); tree(s, 11.8, 9.4, 0.9);
      break;
    }
  }
  return s;
}

const project = ([x, y, z]: Pt): [number, number] => [
  (x - y) * 0.866, (x + y) * 0.5 - z,
];

/** One complete, framed 3D structure model. Decorative geometry with
 * an honest label supplied by the caller. */
export function StructureModel({ kind, label, className = "h-48" }: {
  kind: StructureKind; label: string; className?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const shapes = buildShapes(kind);
  // Ground plate sized to the structure, drawn first.
  const all: Pt[] = shapes.flatMap((sh) =>
    sh.kind === "poly" ? sh.pts : sh.kind === "line" ? [sh.a, sh.b] : [sh.at]);
  const minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]));
  const minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]));
  const pad = 2.6;
  const ground: Pt[] = [
    [minX - pad, minY - pad, -0.02], [maxX + pad, minY - pad, -0.02],
    [maxX + pad, maxY + pad, -0.02], [minX - pad, maxY + pad, -0.02],
  ];
  const groundShape: Shape = {
    kind: "poly", pts: ground, fill: "var(--surface-3)",
    stroke: "color-mix(in srgb, var(--accent) 22%, transparent)", depth: -100,
  };
  const ordered: Shape[] = [groundShape, ...shapes].sort((a, b) => a.depth - b.depth);

  const pts2d = ordered.flatMap((sh) =>
    sh.kind === "poly" ? sh.pts.map(project)
    : sh.kind === "line" ? [project(sh.a), project(sh.b)]
    : [project(sh.at)]);
  const xs = pts2d.map((p) => p[0]), ys = pts2d.map((p) => p[1]);
  const vx = Math.min(...xs) - 1.2, vy = Math.min(...ys) - 1.2;
  const vw = Math.max(...xs) - vx + 1.2, vh = Math.max(...ys) - vy + 1.2;
  const line = (pts: Pt[]) => pts.map((p) => project(p).join(",")).join(" ");

  return (
    <span className={`relative block overflow-hidden ${className}`}>
      <svg viewBox={`${vx} ${vy} ${vw} ${vh}`} preserveAspectRatio="xMidYMid meet"
        role="img" aria-label={label} className="h-full w-full">
        <defs>
          <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--surface-3)" />
            <stop offset="62%" stopColor="var(--surface-2)" />
            <stop offset="100%" stopColor="var(--bg)" />
          </linearGradient>
        </defs>
        <rect x={vx} y={vy} width={vw} height={vh} fill={`url(#sky-${uid})`} />
        <circle cx={vx + vw * 0.86} cy={vy + vh * 0.16} r={Math.min(vw, vh) * 0.055}
          fill="color-mix(in srgb, var(--bronze-bright) 65%, transparent)" />
        {ordered.map((sh, i) => {
          if (sh.kind === "poly") {
            return (
              <polygon key={i} points={line(sh.pts)} fill={sh.fill}
                fillOpacity={sh.opacity ?? 1} stroke={sh.stroke ?? "none"}
                strokeWidth={0.045} strokeLinejoin="round" />
            );
          }
          if (sh.kind === "line") {
            const [ax, ay] = project(sh.a), [bx, by] = project(sh.b);
            return (
              <line key={i} x1={ax} y1={ay} x2={bx} y2={by} stroke={sh.stroke}
                strokeWidth={sh.width * 0.035} strokeOpacity={sh.opacity ?? 1} strokeLinecap="round" />
            );
          }
          const [cx, cy] = project(sh.at);
          return <circle key={i} cx={cx} cy={cy} r={sh.r} fill={sh.fill} fillOpacity={sh.opacity ?? 1} />;
        })}
      </svg>
    </span>
  );
}

/**
 * The busy, picture-led structure gallery for Home and Projects.
 * Every card is a labelled example; the only action starts a real
 * project of that type.
 */
export function StructureGallery({ onStart, heading, sub, cta, note }: {
  onStart: (projectType: string) => void;
  heading: string;
  sub: string;
  /** Button wording; Home sends the tap to Projects instead of creating. */
  cta?: (label: string) => string;
  note?: string;
}) {
  const ctaFor = cta ?? ((label: string) => `${startProjectLabel(label)} →`);
  return (
    <section className="app-panel" aria-label={heading}>
      <div className="app-panel-head flex flex-wrap items-end justify-between gap-2 px-4 py-4 sm:px-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">
            Example types — not projects · tap one to start a real project of that type
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight">{heading}</h2>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">{sub}</p>
        </div>
        <p className="text-xs font-semibold text-[var(--dim)]">10 project types · any country</p>
      </div>
      <ul className="grid gap-3 p-3 sm:grid-cols-2 sm:p-4 xl:grid-cols-3">
        {STRUCTURE_TYPES.map((t) => (
          <li key={t.kind} className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <button type="button" onClick={() => onStart(t.projectType)}
              aria-label={ctaFor(t.label).replace(/ →$/, "")}
              className="block w-full text-left">
              <span className="relative block">
                <ExampleTypeImage kind={t.kind} className="h-44 sm:h-48" />
                <span className="absolute left-2.5 top-2.5 rounded bg-black/55 px-2 py-1 text-[11px] font-bold tracking-wide text-white">
                  EXAMPLE TYPE · {t.label.toUpperCase()}
                </span>
                <span className="absolute bottom-2.5 right-2.5 rounded bg-black/55 px-2 py-1 font-mono text-[10px] font-bold tracking-[0.14em] text-white/90">
                  CONCEPT VISUAL
                </span>
              </span>
            </button>
            <div className="px-4 py-3.5">
              <h3 className="font-bold leading-tight tracking-tight">{t.label}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{t.blurb}</p>
              <p className="mt-2 text-[13px] leading-relaxed">
                <span className="font-bold text-[var(--accent-soft)]">In ARCHSPHERE: </span>
                {t.does}
              </p>
              <p className="mt-2.5 flex flex-wrap gap-1.5">
                {t.chips.map((c) => (
                  <span key={c} className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-semibold text-[var(--dim)]">
                    {c}
                  </span>
                ))}
              </p>
              <p className="mt-3 text-[13px] font-semibold leading-relaxed">
                Example type — tap to start a real project of this type.
              </p>
              <button type="button" onClick={() => onStart(t.projectType)}
                className="mt-2 min-h-11 w-full rounded-md border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] px-4 text-sm font-bold text-[var(--accent-soft)] hover:bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]">
                {ctaFor(t.label)}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="border-t border-[var(--border)] px-4 py-3 text-[13px] leading-relaxed text-[var(--dim)] sm:px-5">
        These are example types, not projects and not real client work — concept
        visuals that show what each type looks like in ARCHSPHERE, never
        construction-ready designs. {note ?? "Tap one to start a real project of that type; its structure is then created automatically."}
      </p>
    </section>
  );
}
