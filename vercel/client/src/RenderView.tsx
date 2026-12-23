/**
 * Shaded 3D rendering of the real ARCHSPHERE model — WebGL, no library.
 *
 * What it genuinely does: builds boxes from the recorded rooms, drawn
 * walls and placed elements (nothing invented), shades them with a Phong
 * material model (diffuse colour per finish/material, specular from
 * roughness), lights them with a directional sun placed from the
 * project's real solar position for the chosen date and time — warm at
 * a low sun, white at noon — plus a hemisphere sky/ground fill light,
 * and casts geometric ground shadows by projecting each solid along the
 * sun direction onto the ground plane. Exports a high-resolution PNG
 * (up to 4096 px) and an OBJ+MTL of the same model, with vertex
 * normals and specular values so Blender reads the materials.
 *
 * What it is not: path-traced photoreal rendering. That needs an
 * external engine and licence (Blender Cycles, Twinmotion, Chaos) — the
 * OBJ export is the honest integration point, and the panel says so.
 * If WebGL is unavailable, the panel says so instead of showing a
 * picture.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { roomColor } from "./data";
import { solarPosition, sunLabel } from "./solar";
import type { Detail } from "./analysis";
import type { Element } from "./tools";
import { downloadFile, slugName } from "./tools";

type Box = {
  name: string;
  corners: [number, number, number][]; // 8 corners
  color: [number, number, number];
  roughness: number; // 0 shiny … 1 matte
};

type V3 = [number, number, number];

const FINISH_MATERIAL: { match: RegExp; color: [number, number, number]; roughness: number }[] = [
  { match: /tile|marble|granite|terrazzo/i, color: [0.72, 0.76, 0.78], roughness: 0.35 },
  { match: /timber|wood|parquet|laminate/i, color: [0.62, 0.45, 0.28], roughness: 0.6 },
  { match: /concrete|cement|screed/i, color: [0.58, 0.58, 0.56], roughness: 0.9 },
  { match: /glass|glaz/i, color: [0.55, 0.78, 0.85], roughness: 0.15 },
  { match: /paint|plaster|render/i, color: [0.85, 0.82, 0.76], roughness: 0.85 },
  { match: /carpet/i, color: [0.45, 0.42, 0.5], roughness: 1 },
  { match: /metal|steel|aluminium|aluminum/i, color: [0.68, 0.7, 0.72], roughness: 0.35 },
];

function materialFor(finish: string, kind: string): { color: [number, number, number]; roughness: number } {
  for (const m of FINISH_MATERIAL) if (m.match.test(`${finish} ${kind}`)) return m;
  const hex = roomColor(kind);
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  return { color: [r, g, b], roughness: 0.8 };
}

function boxCorners(cx: number, cy: number, hx: number, hy: number, angle: number, z0: number, z1: number): V3[] {
  const c = Math.cos(angle), s = Math.sin(angle);
  const pts: V3[] = [];
  for (const z of [z0, z1]) {
    for (const [ox, oy] of [[hx, hy], [hx, -hy], [-hx, -hy], [-hx, hy]] as [number, number][]) {
      pts.push([cx + ox * c - oy * s, cy + ox * s + oy * c, z]);
    }
  }
  return pts;
}

function buildBoxes(data: Detail, elements: Element[]): Box[] {
  const boxes: Box[] = [];
  const floorH = 3.1;
  for (const r of data.rooms) {
    const mat = materialFor(r.finish, r.kind);
    boxes.push({
      name: r.name,
      corners: boxCorners(r.x + r.width / 2, r.y + r.length / 2, r.width / 2, r.length / 2, 0, r.floor * floorH, r.floor * floorH + (r.heightM ?? floorH)),
      color: mat.color, roughness: mat.roughness,
    });
  }
  for (const w of data.walls ?? []) {
    const len = Math.hypot(w.x2M - w.x1M, w.y2M - w.y1M);
    if (len < 0.05) continue;
    const angle = Math.atan2(w.y2M - w.y1M, w.x2M - w.x1M);
    const mat = /concrete/i.test(w.material) ? { color: [0.58, 0.58, 0.56] as [number, number, number], roughness: 0.9 }
      : /timber|wood/i.test(w.material) ? { color: [0.62, 0.45, 0.28] as [number, number, number], roughness: 0.6 }
      : { color: [0.82, 0.79, 0.72] as [number, number, number], roughness: 0.85 };
    boxes.push({
      name: w.name,
      corners: boxCorners((w.x1M + w.x2M) / 2, (w.y1M + w.y2M) / 2, len / 2, Math.max(0.05, w.thicknessMm / 1000) / 2, angle, w.level * floorH, w.level * floorH + Math.max(0.1, w.heightM)),
      color: mat.color, roughness: mat.roughness,
    });
  }
  for (const el of elements) {
    if (el.xM == null || el.yM == null || !el.widthM || !el.depthM) continue;
    const isWindow = el.elementType === "Window";
    const z0 = el.level * floorH + (isWindow ? 0.9 : 0);
    const h = Math.max(0.15, el.heightM ?? (el.elementType === "Door" ? 2.1 : 1));
    const color: [number, number, number] = el.elementType === "Door" ? [0.72, 0.58, 0.35]
      : isWindow ? [0.55, 0.78, 0.85]
      : el.discipline === "Structure" ? [0.85, 0.5, 0.35]
      : el.discipline === "Plumbing" ? [0.35, 0.55, 0.85]
      : el.discipline === "Electrical" ? [0.9, 0.65, 0.25]
      : el.discipline === "Mechanical" ? [0.25, 0.75, 0.7] : [0.72, 0.78, 0.85];
    boxes.push({
      name: el.name,
      corners: boxCorners(el.xM + el.widthM / 2, el.yM + el.depthM / 2, el.widthM / 2, el.depthM / 2, ((el.rotationDeg || 0) * Math.PI) / 180, z0, z0 + h),
      color, roughness: isWindow ? 0.15 : 0.6,
    });
  }
  return boxes;
}

/** 6 faces of a box, as index quadruples into the 8 corners (bottom 0-3, top 4-7). */
const FACES: [number, number, number, number][] = [
  [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7], [4, 5, 6, 7], [3, 2, 1, 0],
];

function faceNormal(a: V3, b: V3, c: V3): V3 {
  const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n: V3 = [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
  const len = Math.hypot(n[0], n[1], n[2]) || 1;
  return [n[0] / len, n[1] / len, n[2] / len];
}

const VERT = `
attribute vec3 aPos; attribute vec3 aNormal; attribute vec3 aColor; attribute float aRough; attribute float aAlpha;
uniform mat4 uMVP; uniform mat4 uModel;
varying vec3 vNormal; varying vec3 vColor; varying vec3 vWorld; varying float vRough; varying float vAlpha;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vColor = aColor; vRough = aRough; vAlpha = aAlpha;
  gl_Position = uMVP * w;
}`;
const FRAG = `
precision mediump float;
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAmbient; uniform vec3 uCam; uniform vec3 uSky; uniform vec3 uGround;
varying vec3 vNormal; varying vec3 vColor; varying vec3 vWorld; varying float vRough; varying float vAlpha;
void main() {
  vec3 n = normalize(vNormal);
  float diff = max(dot(n, uSunDir), 0.0);
  vec3 viewDir = normalize(uCam - vWorld);
  vec3 halfDir = normalize(uSunDir + viewDir);
  float spec = pow(max(dot(n, halfDir), 0.0), mix(8.0, 96.0, 1.0 - vRough)) * (1.0 - vRough) * 0.5;
  vec3 hemi = uSky * (0.5 + 0.5 * n.z) + uGround * (0.5 - 0.5 * n.z);
  vec3 col = vColor * (uAmbient + uSunColor * diff + hemi) + uSunColor * spec;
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
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]),
    -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]),
    -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]),
    1,
  ];
}

export function RenderView({ data, elements }: { data: Detail; elements: Element[] }) {
  const p = data.project!;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<WebGLRenderingContext | null>(null);
  const [webglError, setWebglError] = useState("");
  const [yaw, setYaw] = useState(-35);
  const [pitch, setPitch] = useState(42);
  const [zoom, setZoom] = useState(1);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("12:00");
  const [quality, setQuality] = useState<1024 | 2048 | 4096>(2048);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  const boxes = useMemo(() => buildBoxes(data, elements), [data, elements]);
  const centre = useMemo(() => {
    if (!boxes.length) return { x: 0, y: 0, z: 0, span: 10 };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = 0;
    for (const b of boxes) for (const [x, y, z] of b.corners) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      maxZ = Math.max(maxZ, z);
    }
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: maxZ / 2, span: Math.max(maxX - minX, maxY - minY, 4) };
  }, [boxes]);

  const when = useMemo(() => {
    const d = new Date(`${date}T${time}:00Z`);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [date, time]);
  const sun = useMemo(() => {
    if (p.latitude == null || p.longitude == null) return null;
    return solarPosition(p.latitude, p.longitude, when);
  }, [p.latitude, p.longitude, when]);
  // Sun direction in model coords: x east, y north, z up — the model plan
  // uses x across the frontage and y back along the plot, which we treat
  // as east/north for the render. The label states this plainly.
  const sunDir: V3 = useMemo(() => (sun && sun.isDaylight
    ? [sun.sunVector.x, sun.sunVector.y, Math.max(0.05, sun.sunVector.z)]
    : [0.5, -0.4, 0.75]), [sun]);
  const sunLabelText = sun ? sunLabel(sun) : "No coordinates recorded — a default sun is used. Record the project place for the real sun.";
  // Sun colour: warm orange at a low sun, near-white at noon — the
  // render's light follows the real solar altitude, not a fixed lamp.
  const sunColor: V3 = useMemo(() => {
    if (!sun || !sun.isDaylight) return [1, 0.95, 0.85];
    const t = Math.min(1, Math.max(0, sun.altitudeDeg / 60));
    return [1, 0.6 + 0.35 * t, 0.35 + 0.5 * t];
  }, [sun]);

  const render = useCallback((width: number, height: number) => {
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
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0.05, 0.09, 0.14, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);

    const yr = (yaw * Math.PI) / 180, pr = (pitch * Math.PI) / 180;
    const dist = (centre.span * 1.9) / zoom;
    const eye: V3 = [
      centre.x + dist * Math.cos(pr) * Math.sin(yr),
      centre.y - dist * Math.cos(pr) * Math.cos(yr),
      centre.z + dist * Math.sin(pr),
    ];
    const view = lookAt(eye, [centre.x, centre.y, centre.z], [0, 0, 1]);
    const proj = perspective(45, width / height, 0.1, 1000);
    const mvp = mat4Multiply(proj, view);
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const setUniforms = () => {
      gl!.uniformMatrix4fv(gl.getUniformLocation(prog, "uMVP"), false, new Float32Array(mvp));
      gl!.uniformMatrix4fv(gl.getUniformLocation(prog, "uModel"), false, new Float32Array(identity));
      const sd = Math.hypot(sunDir[0], sunDir[1], sunDir[2]);
      gl!.uniform3f(gl.getUniformLocation(prog, "uSunDir"), sunDir[0] / sd, sunDir[1] / sd, sunDir[2] / sd);
      gl!.uniform3f(gl.getUniformLocation(prog, "uSunColor"), sunColor[0], sunColor[1], sunColor[2]);
      gl!.uniform3f(gl.getUniformLocation(prog, "uAmbient"), 0.28, 0.32, 0.38);
      gl!.uniform3f(gl.getUniformLocation(prog, "uSky"), 0.32, 0.38, 0.48);
      gl!.uniform3f(gl.getUniformLocation(prog, "uGround"), 0.16, 0.13, 0.1);
      gl!.uniform3f(gl.getUniformLocation(prog, "uCam"), eye[0], eye[1], eye[2]);
    };

    // Ground plane.
    const g = centre.span * 1.6 + 4;
    const ground: number[] = [];
    const groundCorners: V3[] = [
      [centre.x - g, centre.y - g, 0], [centre.x + g, centre.y - g, 0],
      [centre.x + g, centre.y + g, 0], [centre.x - g, centre.y + g, 0],
    ];
    const groundTris = [0, 1, 2, 0, 2, 3];
    for (const i of groundTris) {
      const c = groundCorners[i]!;
      ground.push(c[0], c[1], c[2], 0, 0, 1, 0.11, 0.16, 0.21, 1, 1);
    }
    // Ground shadows: project each box's top corners along the sun
    // direction onto z = 0, drawn dark and translucent (alpha 0.32).
    const shadow: number[] = [];
    const sLen = Math.hypot(sunDir[0], sunDir[1], sunDir[2]);
    const sx = sunDir[0] / sLen, sy = sunDir[1] / sLen, sz = Math.max(0.05, sunDir[2] / sLen);
    for (const b of boxes) {
      const top = b.corners.slice(4);
      const projPts = top.map(([x, y, z]): V3 => [x - (sx / sz) * z, y - (sy / sz) * z, 0.02]);
      const tris = [0, 1, 2, 0, 2, 3];
      for (const i of tris) {
        const c = projPts[i]!;
        shadow.push(c[0], c[1], c[2], 0, 0, 1, 0, 0, 0, 1, 0.32);
      }
    }
    // Boxes.
    const verts: number[] = [];
    for (const b of boxes) {
      for (const face of FACES) {
        const [a, bIdx, c, d] = face;
        const n = faceNormal(b.corners[a]!, b.corners[bIdx]!, b.corners[c]!);
        for (const idx of [a, bIdx, c, a, c, d]) {
          const pt = b.corners[idx]!;
          verts.push(pt[0], pt[1], pt[2], n[0], n[1], n[2], b.color[0], b.color[1], b.color[2], b.roughness, 1);
        }
      }
    }
    const draw = (dataArr: number[], blending: boolean) => {
      const buf = gl!.createBuffer();
      gl!.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl!.bufferData(gl.ARRAY_BUFFER, new Float32Array(dataArr), gl.STATIC_DRAW);
      const stride = 11 * 4;
      const loc = (name: string, size: number, offset: number) => {
        const l = gl!.getAttribLocation(prog, name);
        gl!.enableVertexAttribArray(l);
        gl!.vertexAttribPointer(l, size, gl.FLOAT, false, stride, offset * 4);
      };
      loc("aPos", 3, 0); loc("aNormal", 3, 3); loc("aColor", 3, 6); loc("aRough", 1, 9); loc("aAlpha", 1, 10);
      if (blending) { gl!.enable(gl.BLEND); gl!.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); }
      setUniforms();
      gl!.drawArrays(gl.TRIANGLES, 0, dataArr.length / 11);
      if (blending) gl!.disable(gl.BLEND);
      gl!.deleteBuffer(buf);
    };
    draw(ground, false);
    draw(shadow, true);
    draw(verts, false);
    return true;
  }, [boxes, centre, yaw, pitch, zoom, sunDir, sunColor]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = canvas.clientWidth || 800;
    const h = canvas.clientHeight || 420;
    try { render(w, h); } catch (e) {
      setWebglError(e instanceof Error ? e.message : "The shaded render could not be drawn.");
    }
  }, [render]);

  const exportPng = () => {
    setExporting(true);
    setMessage("");
    try {
      const ok = render(quality, Math.round((quality * 9) / 16));
      if (!ok) { setMessage("The render did not draw, so there is no PNG to export."); return; }
      canvasRef.current?.toBlob((blob) => {
        if (!blob) { setMessage("The PNG export produced nothing."); setExporting(false); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${slugName(p.name)}-shaded-render-${quality}px.png`;
        a.click();
        URL.revokeObjectURL(url);
        setMessage(`Shaded render exported at ${quality}×${Math.round((quality * 9) / 16)} px — real model, real sun, real shadows.`);
        const canvas = canvasRef.current;
        if (canvas) render(canvas.clientWidth || 800, canvas.clientHeight || 420);
        setExporting(false);
      }, "image/png");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "The PNG export failed.");
      setExporting(false);
    }
  };

  const exportObj = () => {
    const lines: string[] = [
      "# ARCHSPHERE model export — Wavefront OBJ",
      `# Project: ${p.name} · ${new Date().toISOString().slice(0, 10)}`,
      "# Real model geometry (rooms, walls, placed elements). Materials are approximate presets.",
      "# Open in Blender and render with Cycles for path-traced photoreal output.",
      "mtllib model.mtl",
      "",
    ];
    const mtl: string[] = [];
    let vOff = 1, nOff = 1;
    boxes.forEach((b, bi) => {
      const matName = `mat_${bi}`;
      const ks = ((1 - b.roughness) * 0.5).toFixed(3);
      const ns = Math.round(8 + (1 - b.roughness) * 88);
      mtl.push(`newmtl ${matName}`, `Kd ${b.color[0].toFixed(3)} ${b.color[1].toFixed(3)} ${b.color[2].toFixed(3)}`, `Ks ${ks} ${ks} ${ks}`, `Ns ${ns}`, "");
      lines.push(`g ${b.name.replace(/[^\w-]+/g, "_")}`, `usemtl ${matName}`);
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
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, yaw, pitch };
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    setYaw(d.yaw + (e.clientX - d.x) * 0.4);
    setPitch(Math.max(8, Math.min(85, d.pitch - (e.clientY - d.y) * 0.3)));
  };

  if (!boxes.length) return null;
  return (
    <div>
      <div className="relative">
        <canvas ref={canvasRef} className="h-[420px] w-full cursor-grab touch-none rounded-xl border border-[var(--border)] active:cursor-grabbing"
          role="img" aria-label={`Shaded 3D render of ${p.name}: ${boxes.length} solids, sun ${sunLabelText}`}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
          onWheel={(e) => { if (!e.ctrlKey) return; e.preventDefault(); setZoom((z) => Math.max(0.5, Math.min(2.5, z * (e.deltaY < 0 ? 1.08 : 0.93)))); }} />
        {webglError && (
          <p className="absolute inset-0 flex items-center justify-center rounded-xl bg-[var(--surface)]/90 px-6 text-center text-sm leading-relaxed">{webglError}</p>
        )}
        <div className="absolute left-3 top-3 flex gap-1.5">
          <button type="button" onClick={() => { setYaw(-35); setPitch(42); setZoom(1); }} className="min-h-9 rounded-full bg-black/55 px-3 text-xs font-bold text-white">Reset view</button>
          <button type="button" onClick={() => { setYaw(0); setPitch(85); setZoom(1); }} className="min-h-9 rounded-full bg-black/55 px-3 text-xs font-bold text-white">Top view</button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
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
        <button type="button" disabled={exporting} onClick={exportPng} className="min-h-10 rounded-lg bg-[var(--bronze)] px-4 text-sm font-bold text-[var(--on-bronze)] disabled:opacity-50">
          {exporting ? "Rendering…" : "Export PNG"}
        </button>
        <button type="button" onClick={exportObj} className="min-h-10 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold">
          Export OBJ for Blender / Cycles
        </button>
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
        {sunLabelText} · Drag to orbit, Ctrl+scroll to zoom. The plan's x runs east and y runs north
        for the sun math — check the orientation in Site if the plot faces another way.
      </p>
      {message && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{message}</p>}
    </div>
  );
}
