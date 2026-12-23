import { useEffect, useMemo, useState } from "react";
import { money } from "./data";
import { gfaOf, siteMetrics, type Detail } from "./analysis";
import { Field, Panel, Stats, inputCls } from "./ui";
import { Bars, OpsHeading, pill } from "./ops";
import { parseProfileData } from "./global";
import { useProjectWeather } from "./Weather";

/**
 * Climate work from recorded coordinates: real solar geometry, shadows
 * thrown by the actual asset, rainwater/catchment yield using sourced
 * typical rainfall when loaded, and drainage falls. The sun's
 * position is astronomy, not a data feed, so this is exact wherever the
 * coordinates are right.
 */

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

function sunPosition(lat: number, dayOfYear: number, solarHour: number) {
  const declination = -23.44 * Math.cos(rad((360 / 365) * (dayOfYear + 10)));
  const hourAngle = 15 * (solarHour - 12);
  const sinAlt = Math.sin(rad(lat)) * Math.sin(rad(declination))
    + Math.cos(rad(lat)) * Math.cos(rad(declination)) * Math.cos(rad(hourAngle));
  const altitude = deg(Math.asin(Math.max(-1, Math.min(1, sinAlt))));
  const cosAz = (Math.sin(rad(declination)) - Math.sin(rad(altitude)) * Math.sin(rad(lat)))
    / Math.max(0.0001, Math.cos(rad(altitude)) * Math.cos(rad(lat)));
  let azimuth = deg(Math.acos(Math.max(-1, Math.min(1, cosAz))));
  if (hourAngle > 0) azimuth = 360 - azimuth;
  // Azimuth measured from north, clockwise.
  return { altitude, azimuth: azimuth % 360, declination };
}

const dayOf = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  return Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86400000);
};
const compass = (az: number) =>
  ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.round(az / 45) % 8]!;

export function SiteEnvironment({ data }: { data: Detail }) {
  const p = data.project!;
  const site = data.site;
  const [lat, setLat] = useState(p.latitude != null ? String(p.latitude) : site?.latitude != null ? String(site.latitude) : "");
  const [lon, setLon] = useState(p.longitude != null ? String(p.longitude) : site?.longitude != null ? String(site.longitude) : "");
  const [date, setDate] = useState(data.today);
  const [hour, setHour] = useState(15);
  const profile = parseProfileData(p.profileData);
  const [height, setHeight] = useState(String(typeof profile.heightM === "number" ? profile.heightM : Math.max(3.2, (p.floors ?? 1) * 3.2 + 1.8).toFixed(1)));
  const [rainfall, setRainfall] = useState("");
  const weather = useProjectWeather(p.id);
  useEffect(() => {
    const annual = weather.data?.climate?.annual.precipitationMm;
    if (annual != null) setRainfall((current) => current === "" ? String(Math.round(annual)) : current);
  }, [weather.data?.climate?.annual.precipitationMm]);
  const [runoff, setRunoff] = useState("0.85");
  const [fallDistance, setFallDistance] = useState(String(site?.plotLength ?? 30));
  const [fallDrop, setFallDrop] = useState("0.6");

  const latitude = lat === "" ? null : Number(lat);
  const longitude = lon === "" ? null : Number(lon);
  const metrics = siteMetrics(site, p);
  const footprint = data.rooms.length
    ? Math.max(...[...new Set(data.rooms.map((r) => r.floor))]
        .map((f) => data.rooms.filter((r) => r.floor === f).reduce((s, r) => s + r.width * r.length, 0)))
    : metrics.maxFootprint ?? 0;
  const roofArea = footprint * 1.18;

  const sun = latitude != null && Number.isFinite(latitude)
    ? sunPosition(latitude, dayOf(date), hour) : null;
  const paths = useMemo(() => {
    if (latitude == null || !Number.isFinite(latitude)) return [];
    return [
      { label: "21 June", day: 172, color: "var(--amber)" },
      { label: "21 March / Sept", day: 80, color: "var(--accent)" },
      { label: "21 December", day: 355, color: "var(--dim)" },
      { label: "Chosen date", day: dayOf(date), color: "var(--text)" },
    ].map((s) => ({
      ...s,
      points: Array.from({ length: 49 }, (_, i) => 5 + i * 0.29)
        .map((h) => ({ h, ...sunPosition(latitude, s.day, h) }))
        .filter((x) => x.altitude > 0),
    }));
  }, [latitude, date]);
  const noonAltitude = latitude != null ? sunPosition(latitude, dayOf(date), 12).altitude : null;
  const shadow = sun && sun.altitude > 1 ? (Number(height) || 0) / Math.tan(rad(sun.altitude)) : null;
  const yieldLitres = roofArea * (Number(rainfall) || 0) * (Number(runoff) || 0);
  const slope = (Number(fallDrop) || 0) / Math.max(1, Number(fallDistance) || 1) * 100;

  return (
    <div>
      <OpsHeading code="02 SITE · CLIMATE & ENVIRONMENT"
        title="Sun, shadow, rain and falls"
        sub="Solar geometry from the recorded latitude: where the sun stands over this place on any date, how far the asset throws its shadow, what the roof/deck/catchment can harvest, and whether the site drains." />

      <div className="mt-5 grid gap-3 sm:grid-cols-4">
        <Field label="Latitude (°)">
          <input type="number" step="0.0001" value={lat} onChange={(e) => setLat(e.target.value)} className={inputCls} placeholder="Recorded latitude" />
        </Field>
        <Field label="Longitude (°)">
          <input type="number" step="0.0001" value={lon} onChange={(e) => setLon(e.target.value)} className={inputCls} placeholder="Recorded longitude" />
        </Field>
        <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
        <Field label="Asset height (m)">
          <input type="number" step="0.1" value={height} onChange={(e) => setHeight(e.target.value)} className={inputCls} />
        </Field>
      </div>
      {p.latitude == null && site?.latitude == null && (
        <p className="mt-2 text-sm text-[var(--dim)]">
          No coordinates recorded yet. Pick the place in Weather &amp; climate above, or type
          coordinates here to try the solar work, then save them in the project foundation/site
          form so every division uses the same ones.
        </p>
      )}

      {sun && latitude != null ? (
        <>
          <div className="mt-5">
            <Stats items={[
              ["Sun at " + `${String(Math.floor(hour)).padStart(2, "0")}:${hour % 1 ? "30" : "00"}`,
                sun.altitude > 0 ? `${sun.altitude.toFixed(0)}° high` : "Below the horizon",
                sun.altitude > 0 ? `In the ${compass(sun.azimuth)} (${sun.azimuth.toFixed(0)}°)` : undefined],
              ["Noon altitude", `${noonAltitude!.toFixed(0)}°`, noonAltitude! > 75 ? "Almost overhead — the roof is the facade that matters" : undefined],
              ["Shadow length", shadow ? `${shadow.toFixed(1)} m` : "—", shadow ? `Falling to the ${compass((sun.azimuth + 180) % 360)}` : undefined],
              ["Declination", `${sun.declination.toFixed(1)}°`, `Latitude ${latitude.toFixed(2)}°${longitude != null ? `, longitude ${longitude.toFixed(2)}°` : ""}`],
            ]} />
          </div>

          <Panel className="mt-6" title="Sun path and shadows"
            sub="Altitude through the day for the solstices, the equinox and your chosen date, with the asset shadow at the hour you pick. Drag the time and watch which neighbour, yard, facade or work area loses its sun.">
            <label className="mt-4 block">
              <span className="text-[13px] font-semibold text-[var(--dim)]">
                Solar time — {String(Math.floor(hour)).padStart(2, "0")}:{hour % 1 ? "30" : "00"}
                {p.timezone ? ` (solar time; clock time follows ${p.timezone}, longitude and daylight saving)` : " (solar time; clock time depends on timezone and longitude)"}
              </span>
              <input type="range" min="6" max="18.5" step="0.5" value={hour}
                onChange={(e) => setHour(Number(e.target.value))} className="mt-2 w-full accent-[var(--amber)]" aria-label="Solar time" />
            </label>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <SunPath paths={paths} hour={hour} />
              <ShadowPlan data={data} sun={sun} shadow={shadow} height={Number(height) || 0} />
            </div>
            <ul className="mt-4 space-y-2 text-sm leading-relaxed text-[var(--dim)]">
              {Math.abs(latitude) < 15 && (
                <li><span className="font-bold text-[var(--text)]">Near the equator, the roof does the work.</span> The sun passes within {Math.abs(latitude).toFixed(0)}° of overhead twice a year, so roof insulation, a ventilated cavity and generous overhangs beat any amount of wall shading. East and west walls take the low, hard sun — keep their openings small or screened.</li>
              )}
              <li><span className="font-bold text-[var(--text)]">Afternoon is the test.</span> Set the time to 15:00–17:00 in the hottest typical month and see which spaces, facades or work areas the sun is driving into.</li>
              {site?.prevailingWind && (
                <li><span className="font-bold text-[var(--text)]">Wind is recorded as {site.prevailingWind}.</span> For buildings, put openings on that side and a way out on the other; for civil assets, check wind exposure, dust, spray and operational limits.</li>
              )}
              {shadow != null && metrics.plotArea != null && (
                <li>At this hour the shadow runs {shadow.toFixed(1)} m. {site?.setbackSide != null && shadow > site.setbackSide
                  ? `That is well past the ${site.setbackSide} m side setback, so it lands beyond the boundary — worth knowing before the consent conversation.`
                  : "Check it against the setbacks before anyone else does."}</li>
              )}
            </ul>
          </Panel>
        </>
      ) : (
        <Panel className="mt-6" title="Sun path and shadows"
          sub="Enter the latitude above and the solar work appears. Latitude is all the astronomy needs; longitude only shifts clock time.">
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
            Use the project's real coordinates — latitude sign sets the hemisphere and seasons,
            and a few degrees changes noon altitude by the same few degrees. Pick the place in
            Weather &amp; climate above rather than borrowing another city's latitude.
          </p>
        </Panel>
      )}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Rainwater the roof / deck / catchment can harvest"
          sub="Catchment area from the model. Annual rainfall is prefilled only from the sourced 2015–2024 Open-Meteo typical climate when loaded; you can replace it with a dated local station value.">
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Annual rainfall (mm)"><input type="number" value={rainfall} onChange={(e) => setRainfall(e.target.value)} placeholder={weather.data?.climate ? "Typical climate loaded" : "Load weather or enter sourced value"} className={inputCls} /></Field>
            <Field label="Runoff coefficient"><input type="number" step="0.05" value={runoff} onChange={(e) => setRunoff(e.target.value)} className={inputCls} /></Field>
          </div>
          {roofArea > 0 ? (
            <>
              <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
                A {roofArea.toFixed(0)} m² catchment (model footprint plus allowance) at {rainfall || "unknown"} mm
                yields <span className="font-bold text-[var(--text)]">{Math.round(yieldLitres).toLocaleString()} litres a year</span> —
                about {Math.round(yieldLitres / 365).toLocaleString()} litres a day averaged out, though the monthly climate above shows how unevenly it falls.
              </p>
              <Bars format={(x) => `${Math.round(x).toLocaleString()} L`} rows={[
                { label: "Garden and washing, a year", value: yieldLitres * 0.4, color: "var(--success)", note: "If 40% goes to non-potable use" },
                { label: "Tank for 21 dry days", value: yieldLitres / 365 * 21, color: "var(--accent)", note: "Storage that bridges a dry spell, not a season" },
                { label: "One 50mm storm scenario", value: roofArea * 50 * (Number(runoff) || 0), color: "var(--amber)", note: "Scenario only — design drainage from local intensity/duration data" },
              ]} />
              <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
                First-flush diversion, filtration, storage and discharge consent decide whether this
                is reusable water or a drainage load. Budget tanks/drains in Build and size storm
                drainage from local design rainfall, not annual totals.
              </p>
            </>
          ) : (
            <p className="mt-4 text-sm text-[var(--dim)]">Model the project in Studio, or record place/corridor dimensions and coverage, and the catchment area appears.</p>
          )}
        </Panel>

        <Panel title="Levels, falls and drainage"
          sub="Whether water leaves the place/corridor by gravity, and what the slope costs in foundations, pavement, retaining and erosion control.">
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Distance front to back (m)"><input type="number" step="any" value={fallDistance} onChange={(e) => setFallDistance(e.target.value)} className={inputCls} /></Field>
            <Field label="Level difference (m)"><input type="number" step="any" value={fallDrop} onChange={(e) => setFallDrop(e.target.value)} className={inputCls} /></Field>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="font-mono text-3xl font-semibold">{slope.toFixed(1)}%</p>
            <span className={pill(slope < 1 ? "warn" : slope <= 5 ? "ok" : slope <= 10 ? "warn" : "bad")}>
              {slope < 1 ? "TOO FLAT TO DRAIN" : slope <= 5 ? "COMFORTABLE" : slope <= 10 ? "STEPPED FOUNDATIONS" : "RETAINING & TERRACES"}
            </span>
            <p className="font-mono text-xs text-[var(--dim)]">1 IN {slope > 0 ? Math.round(100 / slope) : "—"}</p>
          </div>
          <svg viewBox="0 0 520 150" className="mt-3 w-full" role="img" aria-label={`Site section at ${slope.toFixed(1)} percent fall`}>
            <rect width="520" height="150" fill="var(--surface-3)" rx="10" />
            {(() => {
              const drop = Math.min(90, Math.abs(Number(fallDrop) || 0) * 26);
              const down = (Number(fallDrop) || 0) >= 0;
              const y1 = down ? 46 : 46 + drop, y2 = down ? 46 + drop : 46;
              return <>
                <polygon points={`30,${y1} 490,${y2} 490,150 30,150`} fill="color-mix(in srgb, var(--bronze) 32%, var(--surface))" />
                <line x1="30" y1={y1} x2="490" y2={y2} stroke="var(--bronze)" strokeWidth="3" />
                <line x1="30" y1={y1} x2="490" y2={y1} stroke="var(--dim)" strokeDasharray="5 5" />
                <rect x="200" y={Math.min(y1, y2) - 34} width="130" height="34" fill="var(--surface-3)" stroke="var(--bronze-bright)" />
                <text x="265" y={Math.min(y1, y2) - 14} fontSize="11" fill="var(--bronze-bright)" textAnchor="middle">Asset platform</text>
                <text x="34" y={y1 - 8} fontSize="11" fill="var(--dim)">FRONT ±0.00</text>
                <text x="486" y={y2 - 8} fontSize="11" fill="var(--dim)" textAnchor="end">REAR {(Number(fallDrop) || 0) >= 0 ? "−" : "+"}{Math.abs(Number(fallDrop) || 0).toFixed(2)}</text>
                <text x="265" y="140" fontSize="11" fill="var(--dim)" textAnchor="middle">{fallDistance} m · water runs {down ? "to the rear" : "to the road"}</text>
              </>;
            })()}
          </svg>
          <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
            <li>Surface water needs about 1% to move reliably, foul drains 1 in 60 to 1 in 40. {slope < 1
              ? "This place/corridor is flatter than that, so falls have to be built with fill, channels or a pumped outfall — price it now."
              : "Gravity will do the work here if levels are set out carefully."}</li>
            {slope > 5 && <li>Above 5%, stepped foundations, retaining walls and erosion control during construction belong in the BOQ, not in a variation.</li>}
            <li>Finished levels should sit comfortably above access/water levels and any recorded flood level{site?.floodRisk && site.floodRisk !== "unknown" ? ` — flood risk here is recorded as ${site.floodRisk}` : ""}.</li>
            {gfaOf(data.rooms) > 0 && <li>Platform fill, very roughly: {Math.round(footprint * Math.abs(Number(fallDrop) || 0) / 2)} m³ to level the footprint, before compaction and waste.</li>}
          </ul>
          <span className="sr-only">{money(p.currency, 0)}</span>
        </Panel>
      </div>
    </div>
  );
}

function SunPath({ paths, hour }: {
  paths: { label: string; color: string; points: { h: number; altitude: number; azimuth: number }[] }[];
  hour: number;
}) {
  const W = 520, H = 300, base = 258;
  const X = (h: number) => 40 + ((h - 5) / 14) * (W - 70);
  const Y = (alt: number) => base - (alt / 90) * 215;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl" role="img" aria-label="Sun altitude through the day across the seasons">
        <rect width={W} height={H} fill="var(--surface-3)" />
        {[0, 30, 60, 90].map((a) => (
          <g key={a}>
            <line x1="40" y1={Y(a)} x2={W - 30} y2={Y(a)} stroke="color-mix(in srgb, var(--text) 9%, transparent)" />
            <text x="34" y={Y(a) + 4} fontSize="10" fill="var(--dim)" textAnchor="end">{a}°</text>
          </g>
        ))}
        {[6, 9, 12, 15, 18].map((h) => (
          <text key={h} x={X(h)} y={base + 20} fontSize="10" fill="var(--dim)" textAnchor="middle">{h}:00</text>
        ))}
        <line x1={X(hour)} y1="26" x2={X(hour)} y2={base} stroke="var(--amber)" strokeDasharray="4 4" />
        {paths.map((s) => (
          <polyline key={s.label} fill="none" stroke={s.color} strokeWidth={s.label === "Chosen date" ? 3 : 1.8}
            points={s.points.map((pt) => `${X(pt.h).toFixed(1)},${Y(pt.altitude).toFixed(1)}`).join(" ")} />
        ))}
        {paths.filter((s) => s.label === "Chosen date").map((s) => {
          const pt = s.points.reduce((m, x) => Math.abs(x.h - hour) < Math.abs(m.h - hour) ? x : m, s.points[0] ?? { h: hour, altitude: 0, azimuth: 0 });
          return pt.altitude > 0 ? <circle key="sun" cx={X(pt.h)} cy={Y(pt.altitude)} r="9" fill="var(--bronze-bright)" /> : null;
        })}
      </svg>
      <figcaption className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[var(--dim)]">
        {paths.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="h-2 w-4 rounded" style={{ background: s.color === "var(--text)" ? "var(--dim)" : s.color }} />
            {s.label.toUpperCase()}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

function ShadowPlan({ data, sun, shadow, height }: {
  data: Detail; sun: { altitude: number; azimuth: number }; shadow: number | null; height: number;
}) {
  const site = data.site;
  const plotW = site?.plotWidth ?? 18, plotL = site?.plotLength ?? 30;
  const W = 520, H = 300;
  const scale = Math.min((W - 110) / plotW, (H - 70) / plotL);
  const ox = (W - plotW * scale) / 2, oy = (H - plotL * scale) / 2;
  const X = (m: number) => ox + m * scale;
  const Y = (m: number) => oy + (plotL - m) * scale;
  const rooms = data.rooms.filter((r) => r.floor === Math.min(...data.rooms.map((x) => x.floor), 0));
  const box = rooms.length
    ? { x0: Math.min(...rooms.map((r) => r.x)), y0: Math.min(...rooms.map((r) => r.y)),
        x1: Math.max(...rooms.map((r) => r.x + r.width)), y1: Math.max(...rooms.map((r) => r.y + r.length)) }
    : { x0: plotW * 0.2, y0: plotL * 0.3, x1: plotW * 0.8, y1: plotL * 0.75 };
  // Shadow falls opposite the sun's azimuth.
  const dir = rad((sun.azimuth + 180) % 360);
  const dx = (shadow ?? 0) * Math.sin(dir), dy = (shadow ?? 0) * Math.cos(dir);
  const corners: [number, number][] = [[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1], [box.x0, box.y1]];
  const hull = [...corners, ...corners.map(([x, y]) => [x + dx, y + dy] as [number, number])];
  const cx = hull.reduce((s, p) => s + p[0], 0) / hull.length;
  const cy = hull.reduce((s, p) => s + p[1], 0) / hull.length;
  const ordered = [...hull].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl" role="img"
        aria-label={shadow ? `The building throws a ${shadow.toFixed(1)} metre shadow to the ${compass((sun.azimuth + 180) % 360)}` : "No shadow, the sun is down"}>
        <rect width={W} height={H} fill="var(--surface-3)" />
        <rect x={X(0)} y={Y(plotL)} width={plotW * scale} height={plotL * scale} fill="color-mix(in srgb, var(--success) 20%, var(--surface))" stroke="var(--dim)" />
        {shadow != null && shadow > 0 && (
          <polygon points={ordered.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(" ")} fill="rgba(0,0,0,0.53)" />
        )}
        <rect x={X(box.x0)} y={Y(box.y1)} width={(box.x1 - box.x0) * scale} height={(box.y1 - box.y0) * scale}
          fill="var(--bronze)" stroke="var(--bronze-bright)" strokeWidth="1.6" />
        <text x={X((box.x0 + box.x1) / 2)} y={Y((box.y0 + box.y1) / 2) + 4} fontSize="11" fontWeight="700" fill="var(--on-bronze)" textAnchor="middle">
          {height.toFixed(1)} m
        </text>
        <g transform={`translate(${W - 46} 44)`}>
          <circle r="20" fill="none" stroke="var(--dim)" />
          <polygon points="0,-17 5,5 0,0 -5,5" fill="var(--bronze-bright)" />
          <text y="-25" fontSize="11" fill="var(--bronze-bright)" textAnchor="middle">N</text>
        </g>
        {sun.altitude > 0 && (() => {
          const a = rad(sun.azimuth);
          const sx = W / 2 + Math.sin(a) * 215, sy = H / 2 - Math.cos(a) * 128;
          return <>
            <line x1={sx} y1={sy} x2={W / 2} y2={H / 2} stroke="var(--amber)" strokeDasharray="3 6" opacity="0.6" />
            <circle cx={sx} cy={sy} r="13" fill="var(--bronze-bright)" />
          </>;
        })()}
        <text x="18" y={H - 14} fontSize="10.5" fill="var(--dim)">
          PLACE/CORRIDOR {plotW} × {plotL} m{rooms.length ? "" : " · FOOTPRINT ASSUMED UNTIL MODELLED"}
        </text>
      </svg>
      <figcaption className="mt-2 font-mono text-[11px] text-[var(--dim)]">
        {shadow ? `SHADOW ${shadow.toFixed(1)} m TO THE ${compass((sun.azimuth + 180) % 360).toUpperCase()}` : "SUN BELOW THE HORIZON"}
      </figcaption>
    </figure>
  );
}
