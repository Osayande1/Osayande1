/**
 * Live map from OpenStreetMap raster tiles — no mapping library, just the
 * slippy-map tile maths (Web Mercator) and <img decoding="async"> tiles from
 * tile.openstreetmap.org, with attribution. The tiles are the live map:
 * if they cannot load (no connection), the panel says so instead of
 * drawing a fake map. Drag to pan, buttons to zoom; nearby features from
 * the GIS snapshot are plotted as dots at their real offsets.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

export type GisMapFeature = { kind: string; name: string; distanceM: number; lat: number; lon: number };

const TILE = 256;
const MIN_ZOOM = 10;
const MAX_ZOOM = 18;

function lonToX(lon: number, zoom: number): number {
  return ((lon + 180) / 360) * 2 ** zoom;
}
function latToY(lat: number, zoom: number): number {
  const s = Math.sin((lat * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** zoom;
}
function xToLon(x: number, zoom: number): number {
  return (x / 2 ** zoom) * 360 - 180;
}
function yToLat(y: number, zoom: number): number {
  const n = Math.PI * (1 - (2 * y) / 2 ** zoom);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

/** Metres per pixel at a latitude/zoom (Web Mercator). */
export function metresPerPixel(lat: number, zoom: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}

export function GisMap({ lat, lon, features }: {
  lat: number; lon: number; features?: GisMapFeature[];
}) {
  const [zoom, setZoom] = useState(16);
  const [centre, setCentre] = useState({ lat, lon });
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const drag = useRef<{ x: number; y: number; lat: number; lon: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  /* The coordinate space is the box's real pixel size, so the project
     marker stays centred on a phone as well as on desktop. */
  const [box, setBox] = useState({ w: 640, h: 380 });
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0) setBox({ w: Math.round(r.width), h: Math.round(r.height) || 380 });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [hiddenKinds, setHiddenKinds] = useState<Set<string>>(new Set());
  const kinds = [...new Set((features ?? []).map((f) => f.kind))];
  const toggleKind = (k: string) =>
    setHiddenKinds((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });

  const W = box.w;
  const H = box.h;
  const cx = lonToX(centre.lon, zoom);
  const cy = latToY(centre.lat, zoom);
  const scale = TILE; // pixels per tile
  const tilesX = Math.ceil(W / TILE) + 2;
  const tilesY = Math.ceil(H / TILE) + 2;
  const startX = Math.floor(cx - tilesX / 2);
  const startY = Math.floor(cy - tilesY / 2);
  const tiles: { x: number; y: number; left: number; top: number }[] = [];
  for (let i = 0; i < tilesX; i++) {
    for (let j = 0; j < tilesY; j++) {
      const tx = startX + i, ty = startY + j;
      tiles.push({
        x: tx, y: ty,
        left: (tx - cx) * scale + W / 2,
        top: (ty - cy) * scale + H / 2,
      });
    }
  }
  const toPx = useCallback((plat: number, plon: number) => ({
    x: (lonToX(plon, zoom) - cx) * scale + W / 2,
    y: (latToY(plat, zoom) - cy) * scale + H / 2,
  }), [cx, cy, zoom]);

  const onDown = (e: PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, lat: centre.lat, lon: centre.lon };
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !boxRef.current) return;
    const dxTiles = (e.clientX - d.x) / TILE;
    const dyTiles = (e.clientY - d.y) / TILE;
    const baseX = lonToX(d.lon, zoom) - dxTiles;
    const baseY = latToY(d.lat, zoom) - dyTiles;
    setCentre({
      lon: Math.max(-180, Math.min(180, xToLon(baseX, zoom))),
      lat: Math.max(-85, Math.min(85, yToLat(baseY, zoom))),
    });
  };
  const onUp = () => { drag.current = null; };
  const recenter = () => setCentre({ lat, lon });
  const mpp = metresPerPixel(centre.lat, zoom);
  // Nice scale bar: pick 1/2/5 × 10^n metres close to 100 px.
  const targetM = mpp * 100;
  const pow10 = 10 ** Math.floor(Math.log10(targetM));
  const barM = [1, 2, 5, 10].map((m) => m * pow10).reduce((best, v) =>
    Math.abs(v - targetM) < Math.abs(best - targetM) ? v : best, pow10);
  const barPx = barM / mpp;
  const barLabel = barM >= 1000 ? `${(barM / 1000).toFixed(barM % 1000 === 0 ? 0 : 1)} km` : `${Math.round(barM)} m`;
  const marker = toPx(lat, lon);

  return (
    <div>
      {kinds.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Map feature layers">
          <span className="text-xs font-semibold text-[var(--dim)]">Map layers</span>
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={!hiddenKinds.has(k)}
              aria-label={`${hiddenKinds.has(k) ? "Show" : "Hide"} ${k} features on the map`}
              onClick={() => toggleKind(k)}
              className={`min-h-9 rounded-full px-3 text-xs font-bold ${!hiddenKinds.has(k) ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-soft)]" : "border border-[var(--border-strong)] text-[var(--dim)]"}`}>
              {hiddenKinds.has(k) ? "○" : "◉"} {k[0]!.toUpperCase() + k.slice(1)}
            </button>
          ))}
        </div>
      )}
      <div ref={boxRef}
        className="relative h-[380px] w-full touch-none overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-2)] select-none"
        role="group" aria-label={`Live OpenStreetMap map centred on ${lat.toFixed(4)}, ${lon.toFixed(4)}`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {tiles.map((t) => (
          <img decoding="async" key={`${t.x}/${t.y}/${zoom}`} draggable={false}
            src={`https://tile.openstreetmap.org/${zoom}/${t.x}/${t.y}.png`}
            alt="" width={TILE} height={TILE}
            className="absolute max-w-none"
            style={{ left: t.left, top: t.top }}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)} />
        ))}
        {/* nearby features */}
        {(features ?? []).filter((f) => !hiddenKinds.has(f.kind)).map((f, i) => {
          const p = toPx(f.lat, f.lon);
          if (p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) return null;
          const color = f.kind === "road" ? "var(--amber)" : f.kind === "water" ? "var(--accent)"
            : f.kind === "building" ? "var(--accent)" : f.kind === "rail" ? "var(--danger)" : "var(--success)";
          return (
            <span key={i} className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80"
              style={{ left: p.x, top: p.y, background: color }} title={`${f.name} · ${f.distanceM} m`} />
          );
        })}
        {/* project marker */}
        <span className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: marker.x, top: marker.y }} title="Project site">
          <span className="block h-4 w-4 rounded-full border-2 border-white bg-[var(--danger)] shadow-lg" />
          <span className="absolute inset-0 -z-10 h-4 w-4 animate-ping rounded-full bg-[var(--danger)] opacity-40" />
        </span>
        <div className="absolute left-3 top-3 flex flex-col gap-1.5">
          <button type="button" aria-label="Zoom in" disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/95 text-lg font-bold text-[#172B4D] shadow disabled:opacity-40">+</button>
          <button type="button" aria-label="Zoom out" disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/95 text-lg font-bold text-[#172B4D] shadow disabled:opacity-40">−</button>
          <button type="button" aria-label="Re-centre on the project site" onClick={recenter}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/95 text-base font-bold text-[#172B4D] shadow">◎</button>
        </div>
        <div className="absolute bottom-3 left-3 rounded bg-white/90 px-2 py-1 font-mono text-[11px] text-[#172B4D] shadow">
          <span className="inline-block h-[3px] bg-[#172B4D] align-middle" style={{ width: barPx }} /> {barLabel}
        </div>
        <div className="absolute bottom-3 right-3 rounded bg-white/90 px-2 py-1 text-[11px] text-[#526985] shadow">
          © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">OpenStreetMap</a> contributors
        </div>
        {failed && !loaded && (
          <div className="absolute inset-0 flex items-center justify-center bg-[color-mix(in_srgb,var(--bg)_85%,transparent)] px-6 text-center">
            <p className="text-sm leading-relaxed text-[var(--text)]">
              Map tiles could not load — check the connection and try again. The place and nearby
              features below still come from the saved GIS snapshot, not from a drawn map.
            </p>
          </div>
        )}
      </div>
      <p className="mt-2 font-mono text-[11px] leading-relaxed text-[var(--dim)]">
        LIVE TILES: OPENSTREETMAP · CENTRE {centre.lat.toFixed(4)}, {centre.lon.toFixed(4)} · ZOOM {zoom} ·
        DRAG TO PAN · OpenStreetMap is community data, not an authoritative survey.
      </p>
    </div>
  );
}
