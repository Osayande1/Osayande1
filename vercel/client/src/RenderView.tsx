/**
 * Shaded 3D rendering of the real ARCHSPHERE model — WebGL, no library.
 *
 * Builds boxes from the recorded rooms, drawn walls and placed elements
 * (nothing invented) and shades them with a Phong material model plus
 * procedural surface texture in the fragment shader: wood grain, marble
 * veining, tile joints, concrete speckle and reflective glass are drawn
 * from the material each element actually records. Three light modes —
 * Day (the project's real solar position for the chosen date/time),
 * Dusk (low warm sun, windows glowing) and Night (moonlight, lit
 * windows) — drive the sun, sky, shadows and window glow together.
 *
 * Three ways to look: Orbit, Walkthrough (eye height, move room to
 * room) and a guided Video tour (a slow camera path with captions —
 * an in-app guided tour, not a rendered video file). "Make a beautiful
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
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { roomColor } from "./data";
import { solarPosition, sunLabel } from "./solar";
import type { Detail } from "./analysis";
import { downloadFile, slugName, useTools, type Element } from "./tools";

export type LightMode = "day" | "dusk" | "night";
type CamMode = "orbit" | "walk" | "tour";
type V3 = [number, number, number];

/** Procedural material ids read by the fragment shader. */
const MAT = { plain: 0, wood: 1, glass: 2, marble: 3, concrete: 4, metal: 5, carpet: 6, water: 7, grass: 8 } as const;

type Box = {
  name: string;
  corners: V3[];
  color: V3;
  roughness: number;
  mat: number;
  alpha: number;
};

const FINISH_MATERIAL: { match: RegExp; color: V3; roughness: number; mat: number }[] = [
  { match: /marble|granite|terrazzo/i, color: [0.82, 0.84, 0.86], roughness: 0.25, mat: MAT.marble },
  { match: /tile/i, color: [0.74, 0.78, 0.8], roughness: 0.35, mat: MAT.marble },
  { match: /timber|wood|parquet|laminate/i, color: [0.66, 0.47, 0.29], roughness: 0.6, mat: MAT.wood },
  { match: /concrete|cement|screed/i, color: [0.6, 0.6, 0.58], roughness: 0.9, mat: MAT.concrete },
  { match: /glass|glaz/i, color: [0.55, 0.78, 0.85], roughness: 0.12, mat: MAT.glass },
  { match: /paint|plaster|render/i, color: [0.88, 0.85, 0.79], roughness: 0.85, mat: MAT.plain },
  { match: /carpet/i, color: [0.45, 0.42, 0.5], roughness: 1, mat: MAT.carpet },
  { match: /metal|steel|aluminium|aluminum/i, color: [0.7, 0.72, 0.74], roughness: 0.3, mat: MAT.metal },
];

function materialFor(finish: string, kind: string): { color: V3; roughness: number; mat: number } {
  if (/pool/i.test(kind)) return { color: [0.15, 0.55, 0.75], roughness: 0.1, mat: MAT.water };
  if (/garden|terrace|yard|courtyard/i.test(kind)) return { color: [0.35, 0.55, 0.3], roughness: 1, mat: MAT.grass };
  for (const m of FINISH_MATERIAL) if (m.match.test(`${finish} ${kind}`)) return m;
  const hex = roomColor(kind);
  return {
    color: [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255],
    roughness: 0.8, mat: MAT.plain,
  };
}

function boxCorners(cx: number, cy: number, hx: number, hy: number, angle: number, z0: number, z1: number): V3[] {
  const c = Math.cos(angle), s = Math.sin(angle);
  const pts: V3[] = [];
  for (const z of [z0, z1])
    for (const [ox, oy] of [[hx, hy], [hx, -hy], [-hx, -hy], [-hx, hy]] as [number, number][])
      pts.push([cx + ox * c - oy * s, cy + ox * s + oy * c, z]);
  return pts;
}

function buildBoxes(data: Detail, elements: Element[]): Box[] {
  const boxes: Box[] = [];
  const floorH = 3.1;
  for (const r of data.rooms) {
    const mat = materialFor(r.finish, r.kind);
    const outdoor = /pool|garden|terrace|yard|courtyard/i.test(r.kind);
    boxes.push({
      name: r.name,
      corners: boxCorners(r.x + r.width / 2, r.y + r.length / 2, r.width / 2, r.length / 2, 0,
        r.floor * floorH, r.floor * floorH + (outdoor ? 0.5 : (r.heightM ?? floorH))),
      color: mat.color, roughness: mat.roughness, mat: mat.mat, alpha: 1,
    });
  }
  for (const w of data.walls ?? []) {
    const len = Math.hypot(w.x2M - w.x1M, w.y2M - w.y1M);
    if (len < 0.05) continue;
    const angle = Math.atan2(w.y2M - w.y1M, w.x2M - w.x1M);
    const mat = materialFor(w.material, "");
    boxes.push({
      name: w.name,
      corners: boxCorners((w.x1M + w.x2M) / 2, (w.y1M + w.y2M) / 2, len / 2,
        Math.max(0.05, w.thicknessMm / 1000) / 2, angle, w.level * floorH, w.level * floorH + Math.max(0.1, w.heightM)),
      color: mat.color, roughness: mat.roughness, mat: mat.mat, alpha: mat.mat === MAT.glass ? 0.45 : 1,
    });
  }
  for (const el of elements) {
    if (el.xM == null || el.yM == null || !el.widthM || !el.depthM) continue;
    const isWindow = el.elementType === "Window";
    const z0 = el.level * floorH + (isWindow ? 0.9 : 0);
    const h = Math.max(0.15, el.heightM ?? (el.elementType === "Door" ? 2.1 : 1));
    const color: V3 = el.elementType === "Door" ? [0.72, 0.58, 0.35]
      : isWindow ? [0.55, 0.78, 0.85]
      : el.discipline === "Structure" ? [0.85, 0.5, 0.35]
      : el.discipline === "Plumbing" ? [0.35, 0.55, 0.85]
      : el.discipline === "Electrical" ? [0.9, 0.65, 0.25]
      : el.discipline === "Mechanical" ? [0.25, 0.75, 0.7] : [0.72, 0.78, 0.85];
    boxes.push({
      name: el.name,
      corners: boxCorners(el.xM + el.widthM / 2, el.yM + el.depthM / 2, el.widthM / 2, el.depthM / 2,
        ((el.rotationDeg || 0) * Math.PI) / 180, z0, z0 + h),
      color, roughness: isWindow ? 0.12 : 0.6,
      mat: isWindow ? MAT.glass : el.elementType === "Door" ? MAT.wood : MAT.plain,
      alpha: isWindow ? 0.5 : 1,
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
varying vec3 vNormal; varying vec3 vColor; varying vec3 vWorld;
varying float vRough; varying float vAlpha; varying float vMat;
float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 textured(vec3 base) {
  vec3 p = vWorld;
  if (vMat > 0.5 && vMat < 1.5) {            /* wood grain */
    float grain = fract((p.x + p.y) * 2.2 + sin(p.z * 9.0 + p.x * 3.0) * 0.18);
    float ring = smoothstep(0.0, 0.25, grain) * smoothstep(1.0, 0.55, grain);
    return base * (0.82 + 0.28 * ring);
  }
  if (vMat > 2.5 && vMat < 3.5) {            /* marble veins + tile joints */
    float vein = abs(sin((p.x * 1.1 + p.y * 1.7 + p.z * 0.8) * 1.5 + sin(p.x * 3.0 + p.y * 2.0) * 0.9));
    float v = smoothstep(0.965, 1.0, vein);
    vec2 g = abs(fract(vec2(p.x, p.y) * 1.0) - 0.5);
    float joint = smoothstep(0.485, 0.5, max(g.x, g.y)) * step(0.7, abs(vNormal.z));
    return mix(base, base * 0.55, v * 0.55) * (1.0 - joint * 0.22);
  }
  if (vMat > 3.5 && vMat < 4.5) {            /* concrete speckle */
    return base * (0.93 + 0.14 * hash(floor(p * 22.0)));
  }
  if (vMat > 5.5 && vMat < 6.5) {            /* carpet pile */
    return base * (0.85 + 0.3 * hash(floor(p * 30.0)));
  }
  if (vMat > 6.5 && vMat < 7.5) {            /* pool water ripple */
    float rip = sin(p.x * 7.0 + sin(p.y * 5.0) * 2.0) * sin(p.y * 6.0);
    return base * (0.9 + 0.25 * rip);
  }
  if (vMat > 7.5) {                          /* grass */
    return base * (0.88 + 0.24 * hash(floor(p * 26.0)));
  }
  return base;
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
  vec3 col = base * (uAmbient + uSunColor * diff + hemi) + uSunColor * spec;
  if (vMat > 1.5 && vMat < 2.5) {            /* glass: sky reflection + lit windows */
    float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 2.0);
    col = mix(col, uSky * 1.6 + vec3(0.25), 0.25 + 0.55 * fres);
    col += vec3(1.0, 0.72, 0.38) * uGlow * 0.85;
  }
  float dist = length(uCam - vWorld);
  col = mix(col, uSky, 1.0 - exp(-dist * 0.0022));
  gl_FragColor = vec4(col, vAlpha);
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
};
const LIGHTS: Record<LightMode, LightPreset> = {
  day: {
    clear: [0.62, 0.76, 0.9], sunDir: null, sunColor: [1, 0.95, 0.85],
    ambient: [0.3, 0.34, 0.4], sky: [0.32, 0.4, 0.52], groundHemi: [0.18, 0.16, 0.12],
    groundColor: [0.38, 0.5, 0.31], glow: 0, shadowAlpha: 0.38,
    label: "Day — real sun for the date and time below",
  },
  dusk: {
    clear: [0.82, 0.59, 0.45], sunDir: [-0.85, -0.35, 0.24], sunColor: [1.15, 0.58, 0.3],
    ambient: [0.27, 0.25, 0.29], sky: [0.4, 0.33, 0.4], groundHemi: [0.2, 0.15, 0.11],
    groundColor: [0.32, 0.42, 0.25], glow: 0.6, shadowAlpha: 0.3,
    label: "Dusk — low warm sun, windows lit",
  },
  night: {
    clear: [0.03, 0.06, 0.14], sunDir: [0.4, 0.3, 0.85], sunColor: [0.22, 0.3, 0.48],
    ambient: [0.1, 0.13, 0.22], sky: [0.1, 0.14, 0.28], groundHemi: [0.04, 0.05, 0.07],
    groundColor: [0.09, 0.13, 0.1], glow: 1, shadowAlpha: 0.16,
    label: "Night — moonlight, windows glowing",
  },
};

export function RenderView({ data, elements, compact = false, initialLight = "day", heightClass = "h-[420px]" }: {
  data: Detail; elements: Element[]; compact?: boolean; initialLight?: LightMode; heightClass?: string;
}) {
  const p = data.project!;
  const queryClient = useQueryClient();
  const tools = useTools(p.id);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<WebGLRenderingContext | null>(null);
  const progRef = useRef<WebGLProgram | null>(null);
  const [webglError, setWebglError] = useState("");
  const [light, setLight] = useState<LightMode>(initialLight);
  const [mode, setMode] = useState<CamMode>("orbit");
  const [yaw, setYaw] = useState(-35);
  const [pitch, setPitch] = useState(34);
  const [zoom, setZoom] = useState(1);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("12:00");
  const [quality, setQuality] = useState<1024 | 2048 | 4096>(2048);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");
  const [walkRoom, setWalkRoom] = useState("");
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  const boxes = useMemo(() => buildBoxes(data, elements), [data, elements]);
  const bounds = useMemo(() => {
    if (!boxes.length) return { x: 0, y: 0, z: 0, span: 10, minX: 0, maxX: 0, minY: 0, maxY: 0, maxZ: 3 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = 0;
    for (const b of boxes) for (const [x, y, z] of b.corners) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      maxZ = Math.max(maxZ, z);
    }
    return {
      x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: maxZ / 2,
      span: Math.max(maxX - minX, maxY - minY, 4), minX, maxX, minY, maxY, maxZ,
    };
  }, [boxes]);

  /* Walkthrough camera: eye height inside the recorded rooms. */
  const [walkPos, setWalkPos] = useState<V3 | null>(null);
  const [lookYaw, setLookYaw] = useState(0);
  const [lookPitch, setLookPitch] = useState(0);
  const roomCentre = useCallback((r: Detail["rooms"][number]): V3 =>
    [r.x + r.width / 2, r.y + r.length / 2, r.floor * 3.1 + 1.6], []);
  const goToRoom = useCallback((r: Detail["rooms"][number]) => {
    const c = roomCentre(r);
    setWalkPos([c[0], Math.max(bounds.minY + 0.6, c[1] - Math.min(2.2, r.length / 2 - 0.4)), c[2]]);
    setLookYaw(0); setLookPitch(0); setWalkRoom(r.name);
  }, [roomCentre, bounds.minY]);

  /* Guided video tour: stops from the recorded rooms. */
  const tourStops = useMemo(() => {
    const find = (re: RegExp) => data.rooms.find((r) => re.test(`${r.name} ${r.kind}`));
    const living = find(/living|lounge|family/i);
    const kitchen = find(/kitchen/i);
    const outdoor = find(/pool|garden|terrace|yard|courtyard/i);
    const entrance = find(/entrance|hall|foyer|porch|lobby/i) ?? living;
    const s = bounds.span;
    const stops: { caption: string; eye: V3; target: V3 }[] = [
      { caption: `Aerial arrival — ${p.name} from above`,
        /* Same framing as the Orbit camera (yaw −35°, pitch 34°,
           distance 1.6× span), which is known to frame the model. */
        eye: [bounds.x - s * 0.76, bounds.y - s * 1.09, bounds.z + s * 0.89],
        target: [bounds.x, bounds.y, bounds.z] },
      { caption: entrance ? `Front door — into the ${entrance.name}` : "Front door",
        eye: [entrance ? roomCentre(entrance)[0] : bounds.x, bounds.minY - Math.max(8, s * 0.8), 2.1],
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
      : { caption: "Garden side — looking back at the house",
          eye: [bounds.x, bounds.maxY + s * 0.55, 2.4],
          target: [bounds.x, bounds.y, bounds.z] });
    stops.push({ caption: "Aerial finish — the whole design",
      eye: [bounds.x + s * 0.76, bounds.y - s * 1.09, bounds.z + s * 0.89],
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
      renderRef.current(canvas.clientWidth || 800, canvas.clientHeight || 420, cam);
    } catch (e) {
      setWebglError(e instanceof Error ? e.message : "The shaded render could not be drawn.");
    }
  }, []);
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

  const when = useMemo(() => {
    const d = new Date(`${date}T${time}:00Z`);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [date, time]);
  const sun = useMemo(() => {
    if (p.latitude == null || p.longitude == null) return null;
    return solarPosition(p.latitude, p.longitude, when);
  }, [p.latitude, p.longitude, when]);
  const preset = LIGHTS[light];
  const sunDir: V3 = preset.sunDir ?? (sun && sun.isDaylight
    ? [sun.sunVector.x, sun.sunVector.y, Math.max(0.08, sun.sunVector.z)]
    : [0.5, -0.4, 0.85]);
  const sunColor: V3 = light === "day" && sun && sun.isDaylight
    ? (() => { const t = Math.min(1, Math.max(0, sun.altitudeDeg / 60)); return [1, 0.62 + 0.33 * t, 0.38 + 0.47 * t]; })()
    : preset.sunColor;
  const sunLabelText = light !== "day"
    ? preset.label
    : sun ? sunLabel(sun) : "No coordinates recorded — a default sun is used. Record the project place for the real sun.";

  const camera = useCallback((): { eye: V3; target: V3 } => {
    if (mode === "tour") return tourCamAt(tourPosRef.current.seg, tourPosRef.current.t);
    if (mode === "walk") {
      const pos = walkPos ?? [bounds.x, bounds.minY - 4, 1.7] as V3;
      const yr = (lookYaw * Math.PI) / 180, pr = (lookPitch * Math.PI) / 180;
      const fwd: V3 = [Math.sin(yr) * Math.cos(pr), Math.cos(yr) * Math.cos(pr), Math.sin(pr)];
      return { eye: pos, target: [pos[0] + fwd[0] * 10, pos[1] + fwd[1] * 10, pos[2] + fwd[2] * 10] };
    }
    const yr = (yaw * Math.PI) / 180, pr = (pitch * Math.PI) / 180;
    const dist = (bounds.span * 1.6) / zoom;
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
      gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, antialias: true });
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
    gl.enable(gl.DEPTH_TEST);

    const { eye, target } = camOverride ?? camera();
    const view = lookAt(eye, target, [0, 0, 1]);
    const proj = perspective(mode === "walk" ? 62 : 45, width / height, 0.1, 1000);
    const mvp = mat4Multiply(proj, view);
    const setUniforms = () => {
      gl!.uniformMatrix4fv(gl.getUniformLocation(prog, "uMVP"), false, new Float32Array(mvp));
      const sd = Math.hypot(sunDir[0], sunDir[1], sunDir[2]) || 1;
      gl!.uniform3f(gl.getUniformLocation(prog, "uSunDir"), sunDir[0] / sd, sunDir[1] / sd, sunDir[2] / sd);
      gl!.uniform3f(gl.getUniformLocation(prog, "uSunColor"), sunColor[0], sunColor[1], sunColor[2]);
      gl!.uniform3f(gl.getUniformLocation(prog, "uAmbient"), preset.ambient[0], preset.ambient[1], preset.ambient[2]);
      gl!.uniform3f(gl.getUniformLocation(prog, "uSky"), preset.sky[0], preset.sky[1], preset.sky[2]);
      gl!.uniform3f(gl.getUniformLocation(prog, "uGround"), preset.groundHemi[0], preset.groundHemi[1], preset.groundHemi[2]);
      gl!.uniform3f(gl.getUniformLocation(prog, "uCam"), eye[0], eye[1], eye[2]);
      gl!.uniform1f(gl.getUniformLocation(prog, "uGlow"), preset.glow);
    };

    const push = (arr: number[], pt: V3, n: V3, color: V3, rough: number, alpha: number, mat: number) =>
      arr.push(pt[0], pt[1], pt[2], n[0], n[1], n[2], color[0], color[1], color[2], rough, alpha, mat);

    const g = bounds.span * 1.05 + 4;
    const ground: number[] = [];
    const gc: V3[] = [
      [bounds.x - g, bounds.y - g, 0], [bounds.x + g, bounds.y - g, 0],
      [bounds.x + g, bounds.y + g, 0], [bounds.x - g, bounds.y + g, 0],
    ];
    for (const i of [0, 1, 2, 0, 2, 3]) push(ground, gc[i]!, [0, 0, 1], preset.groundColor, 1, 1, MAT.grass);

    const shadow: number[] = [];
    const sLen = Math.hypot(sunDir[0], sunDir[1], sunDir[2]) || 1;
    const sx = sunDir[0] / sLen, sy = sunDir[1] / sLen, sz = Math.max(0.06, sunDir[2] / sLen);
    for (const b of boxes) {
      const projPts = b.corners.slice(4).map(([x, y, z]): V3 => [x - (sx / sz) * z, y - (sy / sz) * z, 0.02]);
      for (const i of [0, 1, 2, 0, 2, 3]) push(shadow, projPts[i]!, [0, 0, 1], [0, 0, 0], 1, preset.shadowAlpha, MAT.plain);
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
    const draw = (arr: number[], blending: boolean) => {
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
      gl!.drawArrays(gl.TRIANGLES, 0, arr.length / 12);
      if (blending) { gl!.depthMask(true); gl!.disable(gl.BLEND); }
      gl!.deleteBuffer(buf);
    };
    draw(ground, false);
    draw(shadow, true);
    draw(opaque, false);
    draw(glass, true);
    return true;
  }, [boxes, bounds, camera, mode, preset, sunDir, sunColor]);

  renderRef.current = render;
  /* Layout effect, not passive: the frame for a mode/light/camera
     change is drawn before the browser paints that change, so the
     first tour frame (aerial arrival) is on screen with its caption
     bar instead of presenting the clear colour for a paint. */
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try { render(canvas.clientWidth || 800, canvas.clientHeight || 420); }
    catch (e) { setWebglError(e instanceof Error ? e.message : "The shaded render could not be drawn."); }
  }, [render]);

  const capturePng = useCallback((w: number, h: number, filename: string, done: (ok: boolean) => void) => {
    try {
      if (!render(w, h)) { done(false); return; }
      canvasRef.current?.toBlob((blob) => {
        if (!blob) { done(false); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = filename; a.click();
        URL.revokeObjectURL(url);
        const canvas = canvasRef.current;
        if (canvas) render(canvas.clientWidth || 800, canvas.clientHeight || 420);
        done(true);
      }, "image/png");
    } catch { done(false); }
  }, [render]);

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
    capturePng(2048, 1152, `${slugName(p.name)}-beautiful-picture-${light}.png`, (ok) => {
      setExporting(false);
      if (!ok) { setMessage("The picture did not render, so nothing was downloaded or recorded."); return; }
      savePicture.mutate(light);
      setMessage(`Beautiful picture made — ${light} light, 2048×1152 PNG downloaded and recorded below in Pictures made. It is a visualisation of the design, not a photograph of a real built house.`);
    });
  };

  const exportPng = () => {
    setExporting(true); setMessage("");
    capturePng(quality, Math.round((quality * 9) / 16), `${slugName(p.name)}-shaded-render-${quality}px.png`, (ok) => {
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
    boxes.forEach((b, bi) => {
      const ks = ((1 - b.roughness) * 0.5).toFixed(3);
      const ns = Math.round(8 + (1 - b.roughness) * 88);
      mtl.push(`newmtl mat_${bi}`, `Kd ${b.color[0].toFixed(3)} ${b.color[1].toFixed(3)} ${b.color[2].toFixed(3)}`, `Ks ${ks} ${ks} ${ks}`, `Ns ${ns}`, "");
      lines.push(`g ${b.name.replace(/[^\w-]+/g, "_")}`, `usemtl mat_${bi}`);
      for (const [x, y, z] of b.corners) lines.push(`v ${x.toFixed(3)} ${y.toFixed(3)} ${z.toFixed(3)}`);
      for (const [a, bIdx, c, d] of FACES) {
        const n = faceNormal(b.corners[a]!, b.corners[bIdx]!, b.corners[c]!);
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
    const pos = walkPos ?? [bounds.x, bounds.minY - 4, 1.7] as V3;
    const yr = (lookYaw * Math.PI) / 180;
    const fx = Math.sin(yr), fy = Math.cos(yr);
    setWalkPos([
      pos[0] + fx * forward + fy * strafe,
      pos[1] + fy * forward - fx * strafe,
      pos[2],
    ]);
  };

  const pictures = (tools.data?.savedViews ?? []).filter((v) => v.surface === "studio" && v.name.startsWith("Picture —"));
  const walkRooms = data.rooms.slice(0, 10);

  if (!boxes.length) return null;
  return (
    <div>
      <div className="relative">
        <canvas ref={canvasRef} className={`${heightClass} w-full cursor-grab touch-none rounded-xl border border-[var(--border)] active:cursor-grabbing`}
          role="img" aria-label={`Shaded 3D visualisation of ${p.name}: ${boxes.length} solids, ${light} light. ${sunLabelText}`}
          onPointerDown={onDown} onPointerMove={onMove}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
          onWheel={(e) => { if (!e.ctrlKey || mode !== "orbit") return; e.preventDefault(); setZoom((z) => Math.max(0.5, Math.min(2.5, z * (e.deltaY < 0 ? 1.08 : 0.93)))); }} />
        {webglError && (
          <p className="absolute inset-0 flex items-center justify-center rounded-xl bg-[var(--surface)]/90 px-6 text-center text-sm leading-relaxed">{webglError}</p>
        )}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-black/55 px-3 py-1.5 text-xs font-bold text-white">
            {mode === "tour" ? "VIDEO TOUR · GUIDED IN-APP TOUR" : mode === "walk" ? `WALKTHROUGH${walkRoom ? ` · ${walkRoom.toUpperCase()}` : ""}` : "3D VISUALISATION"} · {light.toUpperCase()}
          </span>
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

      {!compact && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Light">
            <span className="text-xs font-semibold text-[var(--dim)]">Light</span>
            {(["day", "dusk", "night"] as LightMode[]).map((l) => (
              <button key={l} type="button" aria-pressed={light === l} onClick={() => setLight(l)}
                className={`min-h-11 rounded-full border px-4 text-sm font-bold capitalize ${light === l
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border-[var(--border)] text-[var(--dim)]"}`}>
                {l === "day" ? "☀ Day" : l === "dusk" ? "◐ Dusk" : "☾ Night"}
              </button>
            ))}
            <span className="text-xs text-[var(--dim)]">{preset.label}</span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Camera">
            <button type="button" aria-pressed={mode === "orbit"} onClick={() => setMode("orbit")}
              className={`min-h-11 rounded-md border px-4 text-sm font-bold ${mode === "orbit" ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
              Orbit
            </button>
            <button type="button" aria-pressed={mode === "walk"}
              onClick={() => { setMode("walk"); if (!walkPos) { const first = data.rooms[0]; if (first) goToRoom(first); } }}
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
              ▶ Play video tour
            </button>
            <button type="button" disabled={exporting} onClick={makeBeautifulPicture}
              className="min-h-11 rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">
              {exporting ? "Making picture…" : "Make a beautiful picture"}
            </button>
          </div>

          {mode === "walk" && (
            <div className="mt-2">
              <p className="text-[13px] leading-relaxed text-[var(--dim)]">
                You are inside at eye height. Drag to look around, use the arrows to walk,
                or jump straight to a room:
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {walkRooms.map((r) => (
                  <button key={r.id} type="button" aria-pressed={walkRoom === r.name} onClick={() => goToRoom(r)}
                    className={`min-h-10 rounded-full border px-3 text-[13px] font-semibold ${walkRoom === r.name
                      ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]"
                      : "border-[var(--border)] text-[var(--dim)]"}`}>
                    {r.name}
                  </button>
                ))}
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
                A guided camera tour inside the app — aerial, front door, living room, kitchen,
                outside, aerial finish. It is not a rendered video file.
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
              <label className="text-xs font-semibold text-[var(--dim)]">PNG size
                <select value={quality} onChange={(e) => setQuality(Number(e.target.value) as 1024 | 2048 | 4096)} className="ml-2 min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm text-[var(--text)]">
                  <option value={1024}>1024 px</option>
                  <option value={2048}>2048 px</option>
                  <option value={4096}>4096 px</option>
                </select>
              </label>
              <button type="button" disabled={exporting} onClick={exportPng} className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold disabled:opacity-50">
                Export PNG
              </button>
              <button type="button" onClick={exportObj} className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">
                Export OBJ for Blender / Cycles
              </button>
              <button type="button" onClick={() => { setMode("orbit"); setYaw(-35); setPitch(34); setZoom(1); }}
                className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">Reset view</button>
              <button type="button" onClick={() => { setMode("orbit"); setYaw(0); setPitch(85); setZoom(1); }}
                className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">Top view</button>
            </div>
          </details>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {sunLabelText} · Materials follow the record — wood grain, marble veining and
            reflective glass are drawn from each finish. This is a visualisation of the design,
            never a photograph of a real built house and never approved construction work.
            Drag to {mode === "walk" ? "look around" : "orbit"}{mode === "orbit" ? ", Ctrl+scroll to zoom" : ""}.
          </p>
          {message && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{message}</p>}
          {savePicture.isError && <p className="mt-2 text-sm font-medium text-[var(--danger-soft)]" role="alert">The picture downloaded, but recording it in Pictures made failed — check your connection and make it again.</p>}
        </>
      )}
    </div>
  );
}
