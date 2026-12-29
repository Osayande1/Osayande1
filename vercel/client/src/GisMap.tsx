/**
 * Live map from OpenStreetMap raster tiles — no mapping library, just the
 * slippy-map tile maths (Web Mercator) and <img decoding="async"> tiles,
 * with attribution. The tiles are the live map, but a phone connection
 * (or a network that blocks the tile host) must never leave the Site
 * view as a grey error box: a tile source that returns nothing is
 * retried once, then the map falls through to a second tile host and a
 * third, and if no live tiles load at all the panel draws the saved GIS
 * snapshot as a proper map — the project marker and every nearby
 * feature plotted at its real offset, with distance rings and a scale
 * bar, labelled as a snapshot. Nothing on it is invented: every dot is
 * a feature from the saved snapshot, and the panel says when it was
 * fetched. "Try live map again" re-attempts the live tiles.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

export type GisMapFeature = { kind: string; name: string; distanceM: number; lat: number; lon: number };

const TILE = 256;
const MIN_ZOOM = 10;
const MAX_ZOOM = 18;

/** Live tile hosts, tried in order. Same slippy-map scheme, so the
    tile maths never changes — only the host and the attribution. */
const TILE_SOURCES = [
  {
    id: "osm",
    url: (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    attrib: "OpenStreetMap contributors",
  },
  {
    id: "osm-de",
    url: (z: number, x: number, y: number) => `https://tile.openstreetmap.de/${z}/${x}/${y}.png`,
    attrib: "OpenStreetMap contributors",
  },
  {
    id: "carto",
    url: (z: number, x: number, y: number) => `https://basemaps.cartocdn.com/light_all/${z}/${x}/${y}.png`,
    attrib: "OpenStreetMap contributors © CARTO",
  },
] as const;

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

function kindColor(kind: string): string {
  return kind === "road" ? "var(--amber)" : kind === "water" ? "var(--accent)"
    : kind === "building" ? "var(--accent)" : kind === "rail" ? "var(--danger)" : "var(--success)";
}

export function GisMap({ lat, lon, features, fetchedAt }: {
  lat: number; lon: number; features?: GisMapFeature[]; fetchedAt?: string;
}) {
  const [zoom, setZoom] = useState(16);
  const [centre, setCentre] = useState({ lat, lon });
  /* If the snapshot is replaced (e.g. Refresh GIS returns a new one),
     re-centre on the new coordinates instead of keeping a stale centre
     from the first mount. */
  useEffect(() => { setCentre({ lat, lon }); }, [lat, lon]);
  /* Live tiles, with fallback: which tile host is being tried, and
     whether every host has been exhausted (snapshot mode). `attempt`
     forces a fresh tile set when the user retries the live map. */
  const [sourceIdx, setSourceIdx] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [snapshotMode, setSnapshotMode] = useState(false);
  const tileStats = useRef({ loaded: 0, errored: 0, total: 0 });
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
  }), [cx, cy, zoom, W, H]);

  /* Tile accounting for the current source: reset when the source or
     the retry attempt changes. A source is abandoned when several of
     its tiles have actually errored and none loaded — a slow
     connection is not a failed one, so the 6 s timer below is the
     backstop for tiles that are still pending, not the first error. */
  useEffect(() => {
    tileStats.current = { loaded: 0, errored: 0, total: tiles.length };
    advancedFrom.current = -1;
    setSnapshotMode(false);
    const t = setTimeout(() => {
      if (tileStats.current.loaded === 0) advanceSource();
    }, 6000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceIdx, attempt]);
  /* Guard so one dead source advances exactly once: several tile
     errors can fire in the same batch with a stale sourceIdx, and
     without this each one would bump the source again and walk past
     the last host. */
  const advancedFrom = useRef(-1);
  const advanceSource = () => {
    if (tileStats.current.loaded > 0) return; // some tiles drew — this host works
    if (advancedFrom.current === sourceIdx) return; // already leaving this source
    advancedFrom.current = sourceIdx;
    if (sourceIdx < TILE_SOURCES.length - 1) setSourceIdx((i) => i + 1);
    else setSnapshotMode(true);
  };
  const onTileLoad = () => {
    tileStats.current.loaded += 1;
  };
  const onTileError = () => {
    tileStats.current.errored += 1;
    /* A host that fails several tiles with none loaded is effectively
       unreachable — move on now instead of waiting for all 16 tiles
       to fail or for the timer. (Waiting for every tile made the
       fallback take up to ~18 s across three hosts on a blocked
       connection.) A slow host that is actually loading still wins,
       because any loaded tile blocks advancing. */
    const total = tileStats.current.total;
    if (total > 0 && tileStats.current.loaded === 0
      && tileStats.current.errored >= Math.min(4, total)) advanceSource();
  };
  const retryLive = () => {
    tileStats.current = { loaded: 0, errored: 0, total: tiles.length };
    advancedFrom.current = -1;
    setSnapshotMode(false);
    setSourceIdx(0);
    setAttempt((a) => a + 1);
  };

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
  const source = TILE_SOURCES[sourceIdx]!;
  const visibleFeatures = (features ?? []).filter((f) => !hiddenKinds.has(f.kind));
  /* Snapshot labels: the nearest few named features, so the snapshot
     reads as a map of the place, not a scatter of dots. */
  const labelled = [...visibleFeatures]
    .filter((f) => f.name.trim())
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, 6);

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
        role="group" aria-label={`${snapshotMode ? "Saved snapshot map" : "Live map"} centred on ${lat.toFixed(4)}, ${lon.toFixed(4)}`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {!snapshotMode && tiles.map((t) => (
          <img decoding="async" key={`${source.id}/${attempt}/${t.x}/${t.y}/${zoom}`} draggable={false}
            src={source.url(zoom, t.x, t.y)}
            alt="" width={TILE} height={TILE}
            className="absolute max-w-none"
            style={{ left: t.left, top: t.top }}
            onLoad={onTileLoad}
            onError={onTileError} />
        ))}
        {snapshotMode && (
          <svg className="absolute inset-0 h-full w-full" role="img"
            aria-label={`Saved snapshot map: ${visibleFeatures.length} nearby features plotted from the saved GIS snapshot`}>
            {/* Snapshot ground: a calm paper-blue field with a faint
                grid, so the panel reads as a drawn map, not an empty box. */}
            <rect x="0" y="0" width={W} height={H} fill="#E8EEF5" />
            {Array.from({ length: Math.ceil(W / 64) + 1 }, (_, i) => (
              <line key={`v${i}`} x1={i * 64} y1="0" x2={i * 64} y2={H} stroke="#D7E0EB" strokeWidth="1" />
            ))}
            {Array.from({ length: Math.ceil(H / 64) + 1 }, (_, i) => (
              <line key={`h${i}`} x1="0" y1={i * 64} x2={W} y2={i * 64} stroke="#D7E0EB" strokeWidth="1" />
            ))}
            {/* Distance rings around the project: 100 m, 250 m, 500 m. */}
            {[100, 250, 500].map((m) => (
              <g key={m}>
                <circle cx={marker.x} cy={marker.y} r={m / mpp} fill="none" stroke="#9FB3C8" strokeWidth="1" strokeDasharray="4 4" />
                <text x={marker.x + 4} y={marker.y - m / mpp + 12} fontSize="10" fill="#526985">{m} m</text>
              </g>
            ))}
            {/* Nearby features at their real offsets, coloured by kind. */}
            {visibleFeatures.map((f, i) => {
              const p = toPx(f.lat, f.lon);
              if (p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) return null;
              return (
                <g key={i}>
                  <circle cx={p.x} cy={p.y} r="6" fill={f.kind === "road" ? "#D97706" : f.kind === "water" ? "#2563EB" : f.kind === "building" ? "#2563EB" : f.kind === "rail" ? "#DC2626" : "#16A34A"} fillOpacity="0.9" stroke="#FFFFFF" strokeWidth="1.5" />
                  <title>{`${f.name} · ${f.distanceM} m`}</title>
                </g>
              );
            })}
            {/* Labels for the nearest named features. */}
            {labelled.map((f) => {
              const p = toPx(f.lat, f.lon);
              if (p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) return null;
              return (
                <text key={`l-${f.name}`} x={Math.min(Math.max(p.x + 9, 4), W - 90)} y={Math.min(Math.max(p.y - 8, 12), H - 6)}
                  fontSize="11" fontWeight="600" fill="#172B4D">{f.name}</text>
              );
            })}
          </svg>
        )}
        {/* nearby features (live tiles) */}
        {!snapshotMode && visibleFeatures.map((f, i) => {
          const p = toPx(f.lat, f.lon);
          if (p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) return null;
          return (
            <span key={i} className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/80"
              style={{ left: p.x, top: p.y, background: kindColor(f.kind) }} title={`${f.name} · ${f.distanceM} m`} />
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
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/95 text-base font-bold text-[#172B4D] shadow disabled:opacity-40">−</button>
          <button type="button" aria-label="Re-centre on the project site" onClick={recenter}
            className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/95 text-base font-bold text-[#172B4D] shadow">◎</button>
        </div>
        {snapshotMode && (
          <div className="absolute inset-x-3 top-3 ml-14 rounded-lg bg-white/95 px-3 py-2 shadow">
            <p className="text-[13px] font-bold leading-snug text-[#172B4D]">Saved snapshot map — live tiles could not load</p>
            <p className="text-xs leading-snug text-[#526985]">
              {visibleFeatures.length} nearby features from the saved GIS snapshot
              {fetchedAt ? `, fetched ${fetchedAt.slice(0, 16).replace("T", " ")}` : ""} — nothing here is invented.
            </p>
            <button type="button" onClick={retryLive}
              className="mt-1.5 min-h-9 rounded-md bg-[var(--accent)] px-3 text-xs font-bold text-[var(--on-accent)]">
              Try live map again
            </button>
          </div>
        )}
        <div className="absolute bottom-3 left-3 rounded bg-white/90 px-2 py-1 font-mono text-[11px] text-[#172B4D] shadow">
          <span className="inline-block h-[3px] bg-[#172B4D] align-middle" style={{ width: barPx }} /> {barLabel}
        </div>
        <div className="absolute bottom-3 right-3 rounded bg-white/90 px-2 py-1 text-[11px] text-[#526985] shadow">
          © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">{source.attrib}</a>
        </div>
      </div>
      <p className="mt-2 font-mono text-[11px] leading-relaxed text-[var(--dim)]">
        {snapshotMode
          ? `SNAPSHOT MAP: SAVED GIS SNAPSHOT · CENTRE ${centre.lat.toFixed(4)}, ${centre.lon.toFixed(4)} · ZOOM ${zoom} · DRAG TO PAN · Live tiles will be retried when you tap “Try live map again”.`
          : `LIVE TILES: ${source.attrib.toUpperCase()} · CENTRE ${centre.lat.toFixed(4)}, ${centre.lon.toFixed(4)} · ZOOM ${zoom} · DRAG TO PAN · OpenStreetMap is community data, not an authoritative survey.`}
      </p>
    </div>
  );
}
