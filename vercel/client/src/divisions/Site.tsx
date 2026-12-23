import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api";
import { ORIENTATIONS, UTILITIES, money } from "../data";
import { feasibility, footprintOf, orientationNote, siteMetrics, type Detail } from "../analysis";
import { Empty, ErrorLine, FIELDS, Field, Panel, ProgressBar, Stats, errMsg, ghostBtn, inputCls, labelCls, numOrNull, primaryBtn } from "../ui";
import { SiteSelection } from "../SiteSelection";
import { useProjectWeather } from "../Weather";
import { PdfBuilder } from "../pdf";
import { slugName } from "../tools";

export function SiteDivision({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const site = data.site;
  const [editing, setEditing] = useState(!site);
  const [layers, setLayers] = useState<Set<SiteLayer>>(
    () => new Set(["boundary", "envelope", "model", "access", "sun", "labels"] as SiteLayer[]),
  );
  const toggleLayer = (l: SiteLayer) =>
    setLayers((s) => { const n = new Set(s); if (n.has(l)) n.delete(l); else n.add(l); return n; });
  const metrics = siteMetrics(site, p);
  const feas = feasibility(data);
  const footprint = footprintOf(data.rooms);
  const note = site ? orientationNote(site.orientation, p.latitude ?? site.latitude) : null;
  const weather = useProjectWeather(p.id);
  const coverageUsed = metrics.plotArea && footprint ? (footprint / metrics.plotArea) * 100 : null;

  return (
    <div className="space-y-6">
      {site && !editing && (
        <>
          <Stats items={[
            ["Place / corridor area", metrics.plotArea ? `${Math.round(metrics.plotArea).toLocaleString()} m²` : "Not set",
              site.plotLength && site.plotWidth ? `${site.plotWidth} × ${site.plotLength} m` : undefined],
            ["Developable envelope", metrics.envelope ? `${Math.round(metrics.envelope.area).toLocaleString()} m²` : "—",
              metrics.envelope ? `${metrics.envelope.width.toFixed(1)} × ${metrics.envelope.length.toFixed(1)} m after setbacks` : "Add dimensions & setbacks"],
            ["Max footprint / works area", metrics.maxFootprint ? `${Math.round(metrics.maxFootprint).toLocaleString()} m²` : "—",
              site.maxCoveragePct ? `Coverage cap ${site.maxCoveragePct}%` : undefined],
            ["Max modelled area", metrics.maxGfa ? `${Math.round(metrics.maxGfa).toLocaleString()} m²` : "—",
              p.floors ? `${p.floors} floors planned${site.maxFloors ? ` · max ${site.maxFloors}` : ""}` : site.maxFloors ? `Up to ${site.maxFloors} floors` : undefined],
          ]} />

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel id="site-map" title="Map canvas" sub="Drawn to scale from your dimensions, constraints and the Studio footprint/alignment — switch layers to read access, utilities, sun, wind and flood risk. Real weather/climate loads above from coordinates; this canvas is still not live GIS, so contours, neighbours and cadastral boundaries are not drawn from imagination."
              action={<button type="button" onClick={() => setEditing(true)} className={ghostBtn}>Edit analysis</button>}>
              {site.plotLength && site.plotWidth ? (
                <>
                  <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Map layers">
                    {SITE_LAYERS.map(([id, label]) => (
                      <button key={id} type="button" aria-pressed={layers.has(id)} onClick={() => toggleLayer(id)}
                        className={`min-h-9 rounded-full px-3 text-xs font-semibold ${layers.has(id) ? "bg-[#141a23] text-[#dcb87a]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                        {layers.has(id) ? "◉" : "○"} {label}
                      </button>
                    ))}
                  </div>
                  <PlotDiagram data={data} layers={layers} />
                  <p className="mt-2 font-mono text-[10px] leading-relaxed text-[var(--dim)]">
                    SOURCE: {site.sourceName ? site.sourceName.toUpperCase() : "NOT RECORDED"}
                    {site.sourceDate ? ` · DATED ${site.sourceDate}` : " · NO SOURCE DATE"} · CONFIDENCE {site.confidence.toUpperCase()} · EDITED {site.updatedAt.slice(0, 10)}
                  </p>
                </>
              ) : (
                <Empty title="No dimensions yet">Add the place/corridor length and width and the boundary, constraints and coverage become real numbers.</Empty>
              )}
              {coverageUsed != null && (
                <div className="mt-4">
                  <div className="flex justify-between font-mono text-xs text-[var(--dim)]">
                    <span>MODEL FOOTPRINT {footprint.toFixed(0)} m²</span>
                    <span>{coverageUsed.toFixed(0)}% OF RECORDED AREA{site.maxCoveragePct ? ` · CAP ${site.maxCoveragePct}%` : ""}</span>
                  </div>
                  <div className="mt-1.5">
                    <ProgressBar pct={site.maxCoveragePct ? (coverageUsed / site.maxCoveragePct) * 100 : coverageUsed}
                      color={site.maxCoveragePct && coverageUsed > site.maxCoveragePct ? "#d64545" : "#2fb6d9"}
                      label={`Model footprint uses ${coverageUsed.toFixed(0)} percent of the recorded area`} />
                  </div>
                </div>
              )}
            </Panel>

            <Panel title="What the site is like">
              <dl className="mt-3 divide-y divide-[var(--border)] text-sm">
                {([
                  ["Frontage faces", site.orientation],
                  ["Terrain", site.terrain],
                  ["Soil", site.soil],
                  ["Flood risk", site.floodRisk === "unknown" ? "Not assessed" : site.floodRisk[0]!.toUpperCase() + site.floodRisk.slice(1)],
                  ["Access", site.accessRoad],
                  ["Zoning / consent context", site.zoning],
                  ["Setbacks (F / S / R)", [site.setbackFront, site.setbackSide, site.setbackRear].some((n) => n != null)
                    ? `${site.setbackFront ?? "—"} / ${site.setbackSide ?? "—"} / ${site.setbackRear ?? "—"} m` : ""],
                  ["Utilities", site.utilities],
                  ["Climate", site.climate],
                  ["Prevailing wind", site.prevailingWind],
                  ["Rainfall & seasons", site.rainfall],
                  ["Elevation & slope", site.elevation],
                  ["Slope", site.slopePct != null ? `${site.slopePct}% (about 1 in ${site.slopePct > 0 ? Math.round(100 / site.slopePct) : "—"})` : ""],
                  ["Nearby infrastructure", site.nearbyInfrastructure],
                  ["Drainage", site.drainageNotes],
                  ["Planning notes", site.planningNotes],
                  ["Coordinates", p.latitude != null && p.longitude != null ? `${p.latitude}, ${p.longitude}${p.timezone ? ` · ${p.timezone}` : ""}` : site.latitude != null && site.longitude != null ? `${site.latitude}, ${site.longitude}` : ""],
                  ["Data source", site.sourceName ? `${site.sourceName}${site.sourceDate ? ` (${site.sourceDate})` : ""}` : ""],
                  ["Confidence", site.confidence === "unknown" ? "Not stated" : site.confidence[0]!.toUpperCase() + site.confidence.slice(1)],
                  ["Boundary length", metrics.perimeter ? `${metrics.perimeter.toFixed(0)} m perimeter` : ""],
                ] as [string, string][]).filter(([, v]) => v).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-2">
                    <dt className="shrink-0 text-[var(--dim)]">{k}</dt>
                    <dd className="text-right font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
              {site.constraints && (
                <div className="mt-4 rounded-lg bg-[#e8a13a]/10 px-4 py-3 text-sm leading-relaxed">
                  <p className="font-mono text-[11px] font-bold text-[#8a5a06] dark:text-[#e8a13a]">CONSTRAINTS</p>
                  <p className="mt-1 whitespace-pre-wrap">{site.constraints}</p>
                </div>
              )}
              {note && <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]"><span className="font-semibold text-[var(--text)]">Sun & orientation — </span>{note}</p>}
              <p className="mt-4 text-xs text-[var(--dim)]">
                Setbacks, coverage, height/floor limits and consent constraints are the values you
                recorded for {p.jurisdiction || "this jurisdiction"}{p.country ? `, ${p.country}` : ""}.
                Confirm them with the authority before submission — ARCHSPHERE checks your model
                against them, it doesn't replace the authority or claim compliance.
              </p>
            </Panel>
          </div>

          <Panel id="site-feasibility" title="Feasibility" sub="An appraisal from your own numbers, read with the place's weather and climate. Change any input and the margins move; nothing here is assumed for you.">
            <div className="mt-4 rounded-md border border-[#2fb6d9]/30 bg-[#2fb6d9]/[0.05] px-3.5 py-3 text-sm leading-relaxed">
              <p className="font-bold">Weather &amp; seasonal feasibility</p>
              <p className="mt-1 text-[var(--dim)]">
                {weather.data?.climate
                  ? <>Typical climate {weather.data.climate.period}: {weather.data.climate.climateZone.code} — {weather.data.climate.climateZone.name}; wettest {weather.data.climate.annual.wettestMonth}, driest {weather.data.climate.annual.driestMonth}, hottest {weather.data.climate.annual.hottestMonth}, coldest {weather.data.climate.annual.coldestMonth}. Source: Open-Meteo archive, fetched {weather.data.source.climateFetchedAt?.slice(0, 10) ?? "date not recorded"}.</>
                  : weather.data?.status === "needs_location"
                    ? "Coordinates are not recorded, so seasonal feasibility cannot be assessed from real climate yet. Pick the place in Weather & climate above."
                    : "Typical climate is loading or unavailable; no seasonal allowance has been invented."}
                {" "}Weather delay, curing, drainage and seasonal working allowances are <strong className="text-slate-100">not included in the money appraisal below</strong> unless you record them in costs/contingency.
              </p>
            </div>
            {feas ? (
              <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                <div className="divide-y divide-[var(--border)] text-sm">
                  {([
                    [`Modelled area (${feas.gfaSource === "model" ? "from the Studio model" : "envelope maximum — model the project for a real figure"})`, `${Math.round(feas.gfa).toLocaleString()} m²`],
                    ["Land / acquisition", site.landCost ? money(p.currency, site.landCost) : "Not set"],
                    [`Build cost${site.buildCostPerM2 ? ` at ${money(p.currency, site.buildCostPerM2)}/m²` : ""}`, feas.buildCost ? money(p.currency, feas.buildCost) : "Set a build cost per m²"],
                    [`Professional fees${site.professionalFeesPct != null ? ` (${site.professionalFeesPct}%)` : ""}`, feas.fees != null ? money(p.currency, feas.fees) : "—"],
                    [`Contingency (${p.contingencyPct}%)`, feas.contingency != null ? money(p.currency, feas.contingency) : "—"],
                    ["Total project cost", feas.totalCost ? money(p.currency, feas.totalCost) : "—"],
                    ["Expected value / benefit on completion", site.expectedValue ? money(p.currency, site.expectedValue) : "Not set"],
                  ] as [string, string][]).map(([k, v], i) => (
                    <div key={k} className={`flex justify-between gap-4 py-2.5 ${i === 5 ? "font-bold" : ""}`}>
                      <span className="text-[var(--dim)]">{k}</span>
                      <span className="shrink-0 font-mono text-[13px]">{v}</span>
                    </div>
                  ))}
                </div>
                <div>
                  {feas.profit != null ? (
                    <div className={`rounded-xl px-5 py-4 ${feas.profit >= 0 ? "bg-emerald-500/10" : "bg-red-500/10"}`}>
                      <p className="font-mono text-[11px] uppercase tracking-wide text-[var(--dim)]">
                        {feas.profit >= 0 ? "Projected surplus" : "Projected shortfall"}
                      </p>
                      <p className={`mt-1 text-2xl font-bold ${feas.profit >= 0 ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
                        {money(p.currency, Math.abs(feas.profit))}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                        {feas.marginOnValue != null && `${feas.marginOnValue.toFixed(1)}% of completed value · `}
                        {feas.marginOnCost != null && `${feas.marginOnCost.toFixed(1)}% return on cost`}
                      </p>
                    </div>
                  ) : (
                    <p className="rounded-xl bg-[var(--bg)] px-5 py-4 text-sm leading-relaxed text-[var(--dim)]">
                      Add an expected value on completion and ARCHSPHERE will show the surplus and margins.
                    </p>
                  )}
                  <dl className="mt-4 space-y-2 text-sm">
                    {feas.breakevenValuePerM2 != null && (
                      <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Break-even value needed</dt><dd className="font-mono text-[13px]">{money(p.currency, feas.breakevenValuePerM2)}/m²</dd></div>
                    )}
                    {feas.landSharePct != null && (
                      <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Land share of total cost</dt><dd className="font-mono text-[13px]">{feas.landSharePct.toFixed(0)}%</dd></div>
                    )}
                    {feas.budgetGap != null && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-[var(--dim)]">Budget vs build cost</dt>
                        <dd className={`font-mono text-[13px] font-semibold ${feas.budgetGap < 0 ? "text-red-600 dark:text-red-400" : ""}`}>
                          {feas.budgetGap < 0 ? `${money(p.currency, -feas.budgetGap)} short` : `${money(p.currency, feas.budgetGap)} headroom`}
                        </dd>
                      </div>
                    )}
                  </dl>
                  <button type="button" onClick={() => goTab("intelligence")} className={`${ghostBtn} mt-4`}>
                    Ask Intelligence to stress-test this
                  </button>
                </div>
              </div>
            ) : (
              <Empty title="No feasibility inputs yet">
                Edit the analysis and add acquisition cost, a build cost per m² from a real source and
                an expected value/benefit. With the project modelled in Studio the appraisal uses its
                real modelled area; for bridges/roads, also price the type profile in Build.
              </Empty>
            )}
          </Panel>
          <FeasibilityReport data={data} />
        </>
      )}

      {editing && <SiteForm data={data} invalidate={invalidate} onDone={() => setEditing(false)} />}
      <SiteSelection data={data} invalidate={invalidate} />
    </div>
  );
}

const SITE_LAYERS = [
  ["boundary", "Boundary & grid"],
  ["envelope", "Setbacks"],
  ["model", "Project model"],
  ["access", "Access & utilities"],
  ["sun", "Sun & wind"],
  ["flood", "Flood & drainage"],
  ["labels", "Labels"],
] as const;
type SiteLayer = (typeof SITE_LAYERS)[number][0];

/**
 * The map canvas. Every layer draws from a recorded fact — dimensions,
 * setbacks, the Studio footprint, the access road, flood risk, orientation —
 * so it's a working site plan, and it's labelled as one. It is not GIS, and
 * it doesn't pretend to know the neighbour's boundary or a contour.
 */
function PlotDiagram({ data, layers }: { data: Detail; layers: Set<SiteLayer> }) {
  const site = data.site!;
  const p = data.project!;
  const metrics = siteMetrics(site, p);
  const W = site.plotWidth!, L = site.plotLength!;
  const ground = data.rooms.filter((r) => r.floor === 0);
  const pad = Math.max(W, L) * 0.16;
  const fs = Math.max(W, L) * 0.032;
  const grid = [];
  for (let i = 0; i <= Math.ceil(W); i += 2) grid.push(<line key={`v${i}`} x1={i} y1={0} x2={i} y2={L} stroke="rgba(47,182,217,0.12)" strokeWidth={0.03} />);
  for (let i = 0; i <= Math.ceil(L); i += 2) grid.push(<line key={`h${i}`} x1={0} y1={i} x2={W} y2={i} stroke="rgba(47,182,217,0.12)" strokeWidth={0.03} />);
  const utilities = site.utilities ? site.utilities.split(",").map((x) => x.trim()).filter(Boolean) : [];
  const wet = site.floodRisk === "high" || site.floodRisk === "medium";
  // Frontage bearing, so the sun arc and north point mean something.
  const bearing: Record<string, number> = {
    North: 0, "North-east": 45, East: 90, "South-east": 135,
    South: 180, "South-west": 225, West: 270, "North-west": 315,
  };
  const northAngle = -(bearing[site.orientation] ?? 0);

  return (
    <svg viewBox={`${-pad} ${-pad} ${W + pad * 2} ${L + pad * 2}`} className="mx-auto mt-4 h-[52vh] w-full rounded-lg bg-[#0c1a2e]" role="img"
      aria-label={`Site plan, ${W} by ${L} metres, layers: ${[...layers].join(", ")}${ground.length ? `, with ${ground.length} ground floor rooms` : ""}`}>
      <defs>
        <pattern id="flood-hatch" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width="1.6" height="1.6" fill="rgba(47,140,217,0.14)" />
          <line x1="0" y1="0" x2="0" y2="1.6" stroke="rgba(96,180,240,0.55)" strokeWidth="0.14" />
        </pattern>
      </defs>

      {layers.has("access") && (
        <g>
          <rect x={-pad * 0.8} y={-pad * 0.72} width={W + pad * 1.6} height={pad * 0.52} fill="#232c38" stroke="rgba(193,154,91,0.5)" strokeWidth={0.05} />
          <line x1={-pad * 0.8} y1={-pad * 0.46} x2={W + pad * 0.8} y2={-pad * 0.46} stroke="rgba(220,184,122,0.7)" strokeWidth={0.07} strokeDasharray="1 0.7" />
          {layers.has("labels") && (
            <text x={W / 2} y={-pad * 0.82} textAnchor="middle" fill="#dcb87a" fontSize={fs} fontFamily="monospace">
              {site.accessRoad ? `ACCESS · ${site.accessRoad.toUpperCase().slice(0, 44)}` : "ACCESS ROAD NOT RECORDED"}
            </text>
          )}
          {utilities.map((u, i) => {
            const x = W * ((i + 1) / (utilities.length + 1));
            return (
              <g key={u}>
                <circle cx={x} cy={-pad * 0.1} r={Math.max(W, L) * 0.018} fill="#2fb6d9" />
                {layers.has("labels") && (
                  <text x={x} y={pad * 0.22} textAnchor="middle" fill="#aee6f5" fontSize={fs * 0.78} fontFamily="monospace">
                    {u.toUpperCase().slice(0, 12)}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      )}

      {layers.has("boundary") && grid}
      <rect x={0} y={0} width={W} height={L}
        fill={layers.has("flood") && wet ? "url(#flood-hatch)" : "rgba(47,182,217,0.07)"}
        stroke={layers.has("boundary") ? "#2fb6d9" : "rgba(47,182,217,0.25)"} strokeWidth={0.13} />

      {layers.has("flood") && layers.has("labels") && (
        <text x={W / 2} y={L - pad * 0.18} textAnchor="middle"
          fill={wet ? "#8fc9f2" : "rgba(148,180,210,0.75)"} fontSize={fs * 0.9} fontFamily="monospace">
          {site.floodRisk === "unknown" ? "FLOOD RISK NOT ASSESSED" : `FLOOD RISK ${site.floodRisk.toUpperCase()}${site.elevation ? ` · ${site.elevation.toUpperCase().slice(0, 30)}` : ""}`}
        </text>
      )}

      {layers.has("envelope") && metrics.envelope && (
        <g>
          <rect x={metrics.envelope.x} y={metrics.envelope.y} width={metrics.envelope.width} height={metrics.envelope.length}
            fill="none" stroke="#e8a13a" strokeWidth={0.12} strokeDasharray="0.7 0.45" />
          {layers.has("labels") && (
            <>
              <text x={W / 2} y={metrics.envelope.y - fs * 0.3} textAnchor="middle" fill="#e8a13a" fontSize={fs * 0.85} fontFamily="monospace">
                BUILDABLE ENVELOPE · FRONT {site.setbackFront ?? 0}M
              </text>
              <text x={-fs * 0.4} y={L / 2} textAnchor="middle" fill="#e8a13a" fontSize={fs * 0.85} fontFamily="monospace"
                transform={`rotate(-90 ${-fs * 0.4} ${L / 2})`}>
                SIDE {site.setbackSide ?? 0}M · REAR {site.setbackRear ?? 0}M
              </text>
            </>
          )}
        </g>
      )}

      {layers.has("model") && ground.map((r) => (
        <g key={r.id}>
          <rect x={r.x} y={r.y} width={r.width} height={r.length} fill="rgba(232,161,58,0.38)" stroke="#e8a13a" strokeWidth={0.07} />
          {layers.has("labels") && r.width > 2.2 && (
            <text x={r.x + r.width / 2} y={r.y + r.length / 2 + fs * 0.3} textAnchor="middle" fill="#f7e3c0"
              fontSize={Math.min(fs * 0.85, r.width * 0.16)} fontFamily="monospace">
              {r.name.toUpperCase().slice(0, 14)}
            </text>
          )}
        </g>
      ))}

      {layers.has("sun") && (
        <g>
          {/* Schematic sun path; the north point carries the recorded frontage. */}
          <path d={`M ${-pad * 0.55} ${L * 0.72} Q ${W / 2} ${-pad * 0.9} ${W + pad * 0.55} ${L * 0.72}`}
            fill="none" stroke="rgba(232,193,58,0.75)" strokeWidth={0.09} strokeDasharray="0.8 0.5" />
          <circle cx={W / 2} cy={-pad * 0.28} r={Math.max(W, L) * 0.028} fill="#e8c13a" />
          {layers.has("labels") && (
            <>
              <text x={W / 2} y={L * 0.72 + fs * 1.4} textAnchor="middle" fill="#e8c13a" fontSize={fs * 0.82} fontFamily="monospace">SCHEMATIC SUN PATH</text>
              <text x={W / 2} y={L + pad * 0.55} textAnchor="middle" fill="rgba(232,193,58,0.85)" fontSize={fs * 0.82} fontFamily="monospace">
                {site.orientation ? `FRONTAGE FACES ${site.orientation.toUpperCase()}` : "ORIENTATION NOT RECORDED"}
                {site.prevailingWind ? ` · WIND ${site.prevailingWind.toUpperCase().slice(0, 26)}` : ""}
              </text>
            </>
          )}
          <g transform={`translate(${W + pad * 0.62} ${pad * 0.1}) rotate(${northAngle})`}>
            <circle r={Math.max(W, L) * 0.05} fill="none" stroke="rgba(220,184,122,0.7)" strokeWidth={0.05} />
            <path d={`M 0 ${-Math.max(W, L) * 0.045} L ${Math.max(W, L) * 0.016} ${Math.max(W, L) * 0.02} L ${-Math.max(W, L) * 0.016} ${Math.max(W, L) * 0.02} Z`} fill="#dcb87a" />
            <text y={-Math.max(W, L) * 0.07} textAnchor="middle" fill="#dcb87a" fontSize={fs} fontFamily="monospace">N</text>
          </g>
        </g>
      )}

      {layers.has("labels") && (
        <>
          <text x={W / 2} y={L + pad * 0.92} textAnchor="middle" fill="#7d93ab" fontSize={fs * 0.9} fontFamily="monospace">
            {W} M FRONTAGE · {L} M DEEP{site.latitude != null && site.longitude != null ? ` · ${site.latitude}, ${site.longitude}` : ""}
          </text>
          <text x={W + pad * 0.35} y={L / 2} textAnchor="middle" fill="#7d93ab" fontSize={fs * 0.85} fontFamily="monospace"
            transform={`rotate(90 ${W + pad * 0.35} ${L / 2})`}>
            {site.zoning ? site.zoning.toUpperCase().slice(0, 48) : "ZONING NOT RECORDED"}
          </text>
        </>
      )}
    </svg>
  );
}

function SiteForm({ data, invalidate, onDone }: { data: Detail; invalidate: () => void; onDone: () => void }) {
  const p = data.project!;
  const s = data.site;
  const [f, setF] = useState({
    plotLength: s?.plotLength?.toString() ?? "", plotWidth: s?.plotWidth?.toString() ?? "",
    orientation: s?.orientation ?? "", terrain: s?.terrain ?? "", soil: s?.soil ?? "",
    floodRisk: (s?.floodRisk ?? "unknown") as "unknown" | "low" | "medium" | "high",
    accessRoad: s?.accessRoad ?? "", zoning: s?.zoning ?? "",
    setbackFront: s?.setbackFront?.toString() ?? "", setbackSide: s?.setbackSide?.toString() ?? "",
    setbackRear: s?.setbackRear?.toString() ?? "", maxCoveragePct: s?.maxCoveragePct?.toString() ?? "",
    maxFloors: s?.maxFloors?.toString() ?? "", constraints: s?.constraints ?? "",
    landCost: s?.landCost?.toString() ?? "", buildCostPerM2: s?.buildCostPerM2?.toString() ?? "",
    expectedValue: s?.expectedValue?.toString() ?? "", professionalFeesPct: s?.professionalFeesPct?.toString() ?? "",
    climate: s?.climate ?? "", prevailingWind: s?.prevailingWind ?? "", rainfall: s?.rainfall ?? "",
    elevation: s?.elevation ?? "", latitude: s?.latitude?.toString() ?? "", longitude: s?.longitude?.toString() ?? "",
    sourceName: s?.sourceName ?? "", sourceDate: s?.sourceDate ?? "",
    nearbyInfrastructure: s?.nearbyInfrastructure ?? "",
    slopePct: s?.slopePct?.toString() ?? "",
    drainageNotes: s?.drainageNotes ?? "", planningNotes: s?.planningNotes ?? "",
    confidence: (s?.confidence ?? "unknown") as "unknown" | "low" | "medium" | "high",
  });
  const [utilities, setUtilities] = useState<string[]>(
    s?.utilities ? s.utilities.split(",").map((x) => x.trim()).filter(Boolean) : [],
  );
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const save = useMutation({
    mutationFn: () => api.saveSite({
      projectId: p.id,
      plotLength: numOrNull(f.plotLength), plotWidth: numOrNull(f.plotWidth),
      orientation: f.orientation, terrain: f.terrain, soil: f.soil, floodRisk: f.floodRisk,
      accessRoad: f.accessRoad, zoning: f.zoning,
      setbackFront: numOrNull(f.setbackFront), setbackSide: numOrNull(f.setbackSide),
      setbackRear: numOrNull(f.setbackRear), maxCoveragePct: numOrNull(f.maxCoveragePct),
      maxFloors: f.maxFloors === "" ? null : Math.round(Number(f.maxFloors)),
      utilities: utilities.join(", "), constraints: f.constraints,
      landCost: numOrNull(f.landCost), buildCostPerM2: numOrNull(f.buildCostPerM2),
      expectedValue: numOrNull(f.expectedValue), professionalFeesPct: numOrNull(f.professionalFeesPct),
      climate: f.climate, prevailingWind: f.prevailingWind, rainfall: f.rainfall,
      elevation: f.elevation, latitude: numOrNull(f.latitude), longitude: numOrNull(f.longitude),
      sourceName: f.sourceName, sourceDate: f.sourceDate || null, confidence: f.confidence,
      nearbyInfrastructure: f.nearbyInfrastructure, slopePct: numOrNull(f.slopePct),
      drainageNotes: f.drainageNotes, planningNotes: f.planningNotes,
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the site analysis. Check the numbers.")),
    onSettled: invalidate,
  });

  const num = (label: string, k: keyof typeof f, placeholder = "") => (
    <Field label={label}>
      <input inputMode="decimal" value={f[k]} onChange={set(k)} placeholder={placeholder} className={inputCls} />
    </Field>
  );

  return (
    <Panel title={s ? "Edit site analysis" : "Analyse the site"}
      sub="Everything you know about the place, corridor or crossing, in one place. Leave what you don't know blank — ARCHSPHERE will name it as missing rather than guessing.">
      <form className="mt-5 space-y-7" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <fieldset>
          <legend className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">THE PLACE / CORRIDOR / CROSSING</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {num("Width / frontage / corridor width (m)", "plotWidth", "Recorded width")}
            {num("Length / depth / route length (m)", "plotLength", "Recorded length")}
            <Field label="Frontage faces">
              <select value={f.orientation} onChange={set("orientation")} className={inputCls}>
                <option value="">Not recorded</option>
                {ORIENTATIONS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </Field>
            <Field label="Terrain"><input value={f.terrain} onChange={set("terrain")} placeholder="Flat, falls to the rear…" className={inputCls} {...FIELDS.saveSite.terrain} /></Field>
            <Field label="Soil"><input value={f.soil} onChange={set("soil")} placeholder="Ground model / investigation status" className={inputCls} {...FIELDS.saveSite.soil} /></Field>
            <Field label="Flood risk">
              <select value={f.floodRisk} onChange={(e) => setF({ ...f, floodRisk: e.target.value as typeof f.floodRisk })} className={inputCls}>
                <option value="unknown">Not assessed</option><option value="low">Low</option>
                <option value="medium">Medium</option><option value="high">High</option>
              </select>
            </Field>
            <Field label="Access"><input value={f.accessRoad} onChange={set("accessRoad")} placeholder="Road/rail/water access, width, restrictions…" className={inputCls} {...FIELDS.saveSite.accessRoad} /></Field>
            <Field label="Zoning / consent context" className="sm:col-span-2"><input value={f.zoning} onChange={set("zoning")} placeholder="Land use, consent route, protected designations…" className={inputCls} {...FIELDS.saveSite.zoning} /></Field>
          </div>
          <p className={`${labelCls} mt-4`}>Utilities available</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {UTILITIES.map((u) => {
              const on = utilities.includes(u);
              return (
                <button key={u} type="button" aria-pressed={on}
                  onClick={() => setUtilities(on ? utilities.filter((x) => x !== u) : [...utilities, u])}
                  className={`min-h-9 rounded-full px-3 text-xs font-semibold ${on ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                  {u}
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">PLANNING / CONSENT LIMITS FOR THIS JURISDICTION</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {num("Front setback (m)", "setbackFront", "6")}
            {num("Side setbacks (m)", "setbackSide", "1.5")}
            {num("Rear setback (m)", "setbackRear", "3")}
            {num("Max coverage (%)", "maxCoveragePct", "50")}
            {num("Max floors / levels", "maxFloors", "If applicable")}
          </div>
          <Field label="Planning notes" className="mt-3">
            <textarea value={f.planningNotes} onChange={set("planningNotes")} rows={2} className={inputCls} {...FIELDS.saveSite.planningNotes}
              placeholder="Consent route, pre-application advice, authority requirements, approval timeline…" />
          </Field>
          <Field label="Constraints" className="mt-3">
            <textarea value={f.constraints} onChange={set("constraints")} rows={3} className={inputCls} {...FIELDS.saveSite.constraints}
              placeholder="Watercourse, utilities, rights of way, protected habitat, live operations, neighbouring assets…" />
          </Field>
        </fieldset>

        <fieldset>
          <legend className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">CLIMATE & TERRAIN DETAIL</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Climate"><input value={f.climate} onChange={set("climate")} placeholder="Recorded climate note (sourced weather loads above)" className={inputCls} {...FIELDS.saveSite.climate} /></Field>
            <Field label="Prevailing wind"><input value={f.prevailingWind} onChange={set("prevailingWind")} placeholder="Recorded prevailing wind and season" className={inputCls} {...FIELDS.saveSite.prevailingWind} /></Field>
            <Field label="Rainfall & seasons"><input value={f.rainfall} onChange={set("rainfall")} placeholder="Recorded rainfall/seasons with source" className={inputCls} {...FIELDS.saveSite.rainfall} /></Field>
            <Field label="Elevation & slope"><input value={f.elevation} onChange={set("elevation")} placeholder="Elevation, slope, water level…" className={inputCls} {...FIELDS.saveSite.elevation} /></Field>
            <Field label="Nearby infrastructure" className="sm:col-span-2">
              <input value={f.nearbyInfrastructure} onChange={set("nearbyInfrastructure")} className={inputCls} {...FIELDS.saveSite.nearbyInfrastructure}
                placeholder="Roads, rail, port, power, water, sewer, schools, hospital — what is actually near, and how far" />
            </Field>
            {num("Slope (%)", "slopePct", "e.g. 4 for a gentle fall")}
            <Field label="Drainage notes">
              <input value={f.drainageNotes} onChange={set("drainageNotes")} className={inputCls} {...FIELDS.saveSite.drainageNotes}
                placeholder="Outfall, watercourse, soakaway, standing water…" />
            </Field>
            {num("Latitude", "latitude", p.latitude != null ? String(p.latitude) : "e.g. 52.5200")}
            {num("Longitude", "longitude", p.longitude != null ? String(p.longitude) : "e.g. 13.4050")}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
            Coordinates are stored with the project and drive the sourced Open-Meteo forecast and
            2015–2024 typical climate in Weather &amp; climate above. Live GIS/cadastral layers remain
            a roadmap integration; boundaries and contours are never guessed.
          </p>
        </fieldset>

        <fieldset>
          <legend className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">WHERE THIS DATA CAME FROM</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label="Source" className="sm:col-span-2"><input value={f.sourceName} onChange={set("sourceName")} placeholder="Survey, authority record, investigation, site visit…" className={inputCls} {...FIELDS.saveSite.sourceName} /></Field>
            <Field label="Source date"><input type="date" value={f.sourceDate} onChange={set("sourceDate")} className={inputCls} /></Field>
            <Field label="Confidence">
              <select value={f.confidence} onChange={(e) => setF({ ...f, confidence: e.target.value as typeof f.confidence })} className={inputCls}>
                <option value="unknown">Not stated</option><option value="low">Low — verbal or old</option>
                <option value="medium">Medium — documented</option><option value="high">High — surveyed & current</option>
              </select>
            </Field>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
            The canvas, the feasibility report and every agent citation carry this source and date.
          </p>
        </fieldset>

        <fieldset>
          <legend className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">FEASIBILITY INPUTS ({p.currency})</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {num("Land / acquisition cost", "landCost", "In project currency")}
            {num("Build cost per m² (sourced)", "buildCostPerM2", "From a dated quote/project")}
            {num("Expected value / benefit", "expectedValue", "In project currency")}
            {num("Professional fees (%)", "professionalFeesPct", "8")}
          </div>
        </fieldset>

        <ErrorLine error={error} />
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={save.isPending} className={primaryBtn}>
            {save.isPending ? "Saving…" : "Save site analysis"}
          </button>
          {s && <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>}
        </div>
      </form>
    </Panel>
  );
}

/**
 * The feasibility report as a document, not just a panel: inputs with their
 * sources and dates, confidence, what's assumed, what would break it, and a
 * file you can send. A cost figure without a source and a date is a rumour.
 */
function FeasibilityReport({ data }: { data: Detail }) {
  const p = data.project!;
  const site = data.site!;
  const feas = feasibility(data);
  const metrics = siteMetrics(site, p);
  const missing = [
    !site.soil && "Soil investigation",
    site.floodRisk === "unknown" && "Flood risk assessment",
    !site.zoning && "Confirmed zoning",
    site.setbackFront == null && "Planning setbacks from the authority",
    !site.sourceName && "A named source for the site data",
    !site.sourceDate && "The date that source was produced",
    !data.rooms.length && "A drawn model, so modelled area stops being an envelope maximum",
    p.latitude == null && "Project coordinates, so real weather/typical climate can load",
    !site.buildCostPerM2 && "A build cost per m² from a real quotation or recent project",
    !site.expectedValue && "An expected value on completion",
  ].filter(Boolean) as string[];

  const scenarios = feas?.totalCost != null && feas.buildCost != null
    ? [
        ["As recorded", feas.totalCost, site.expectedValue],
        ["Build cost +10%", feas.totalCost + feas.buildCost * 0.1, site.expectedValue],
        ["Build cost +20%", feas.totalCost + feas.buildCost * 0.2, site.expectedValue],
        ["Build cost −10%", feas.totalCost - feas.buildCost * 0.1, site.expectedValue],
        ...(site.expectedValue ? [["Completed value −10%", feas.totalCost, site.expectedValue * 0.9] as [string, number, number | null]] : []),
      ] as [string, number, number | null][]
    : [];

  const download = () => {
    const lines = [
      `# Feasibility report — ${p.name}`,
      ``,
      `Prepared in ARCHSPHERE on ${data.today}. Guidance from recorded inputs; not a valuation, and not professional approval.`,
      ``,
      `## Project`,
      `- Type: ${p.type}`,
      `- Location / jurisdiction: ${[p.location, p.jurisdiction, p.country].filter(Boolean).join(", ") || "not recorded"}${p.countryCode ? ` (${p.countryCode})` : ""}`,
      `- Coordinates / timezone: ${p.latitude ?? "not recorded"}, ${p.longitude ?? "not recorded"} · ${p.timezone || "not recorded"}`,
      `- Budget: ${p.budget != null ? money(p.currency, p.budget) : "not set"}`,
      ``,
      `## Site, with its source`,
      `- Place/corridor: ${site.plotWidth ?? "?"} x ${site.plotLength ?? "?"} m${metrics.plotArea ? ` (${Math.round(metrics.plotArea)} m²)` : ""}`,
      `- Zoning: ${site.zoning || "not recorded"} · Flood risk: ${site.floodRisk} · Soil: ${site.soil || "not recorded"}`,
      `- Climate: ${site.climate || "not recorded"} · Wind: ${site.prevailingWind || "not recorded"} · Rainfall: ${site.rainfall || "not recorded"}`,
      `- Slope: ${site.slopePct != null ? `${site.slopePct}%` : "not recorded"} · Drainage: ${site.drainageNotes || "not recorded"}`,
      `- Nearby infrastructure: ${site.nearbyInfrastructure || "not recorded"}`,
      `- Planning notes: ${site.planningNotes || "not recorded"}`,
      `- Planning limits: setbacks F/S/R ${site.setbackFront ?? "?"}/${site.setbackSide ?? "?"}/${site.setbackRear ?? "?"} m, coverage cap ${site.maxCoveragePct ?? "?"}%, max floors ${site.maxFloors ?? "?"}`,
      `- Source: ${site.sourceName || "NOT RECORDED"}${site.sourceDate ? `, dated ${site.sourceDate}` : ", no source date"} · confidence ${site.confidence} · last edited ${site.updatedAt.slice(0, 10)}`,
      ``,
      `## Appraisal (your inputs, ARCHSPHERE arithmetic)`,
      ...(feas ? [
        `- Modelled area: ${Math.round(feas.gfa)} m² (${feas.gfaSource === "model" ? "measured from the Studio model" : "ENVELOPE MAXIMUM — no model drawn yet"})`,
        `- Land: ${site.landCost ? money(p.currency, site.landCost) : "not set"}`,
        `- Build cost: ${feas.buildCost ? money(p.currency, feas.buildCost) : "not set"}${site.buildCostPerM2 ? ` at ${money(p.currency, site.buildCostPerM2)}/m²` : ""}`,
        `- Fees and contingency: ${feas.fees != null ? money(p.currency, feas.fees) : "—"} / ${feas.contingency != null ? money(p.currency, feas.contingency) : "—"}`,
        `- Total development cost: ${feas.totalCost ? money(p.currency, feas.totalCost) : "—"}`,
        `- Expected value: ${site.expectedValue ? money(p.currency, site.expectedValue) : "not set"}`,
        `- Projected ${feas.profit != null && feas.profit < 0 ? "shortfall" : "surplus"}: ${feas.profit != null ? money(p.currency, Math.abs(feas.profit)) : "—"}`,
      ] : [`- Not enough inputs recorded to appraise.`]),
      ``,
      `## Sensitivity`,
      ...scenarios.map(([label, cost, value]) =>
        `- ${label}: total cost ${money(p.currency, cost)}${value != null ? `, margin ${money(p.currency, value - cost)}` : ""}`),
      ``,
      `## Assumptions and limitations`,
      `- Every rate and value above was entered by the project owner. ARCHSPHERE holds no market price database, so nothing here is a market quote.`,
      `- Planning/consent limits are the values recorded for this jurisdiction; confirm them with the authority before submission.`,
      `- Weather/climate is sourced separately in Site from Open-Meteo for the recorded coordinates; forecast/typical values are planning guidance, not design values, and weather allowances are not in this appraisal unless recorded in costs/contingency.`,
      `- Finance costs, taxes beyond the project setting, sales costs and phasing are not modelled.`,
      ``,
      `## Still missing`,
      ...(missing.length ? missing.map((m) => `- ${m}`) : [`- Nothing on the checklist.`]),
    ].join("\n");
    const url = URL.createObjectURL(new Blob([lines], { type: "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${p.name.replace(/[^\w-]+/g, "-").toLowerCase()}-feasibility-${data.today}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Panel title="Feasibility report"
      sub="Two documents from the same record: the site analysis report (PDF) — place, terrain, environment, planning, feasibility, sources and what's unavailable — and the feasibility appraisal (.md) with sensitivity and limitations."
      action={(
        <span className="flex flex-wrap gap-2">
          <button type="button" onClick={() => downloadSitePdf(data)} className={ghostBtn}>Site analysis report (PDF)</button>
          <button type="button" onClick={download} className={ghostBtn}>Feasibility report (.md)</button>
        </span>
      )}>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] px-4 py-3">
          <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[var(--dim)]">SOURCE</p>
          <p className="mt-1 font-semibold leading-snug">{site.sourceName || "Not recorded"}</p>
          <p className="text-xs text-[var(--dim)]">
            {site.sourceDate ? `Dated ${site.sourceDate}` : "No source date"} · edited {site.updatedAt.slice(0, 10)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] px-4 py-3">
          <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[var(--dim)]">CONFIDENCE</p>
          <p className={`mt-1 font-semibold capitalize ${site.confidence === "high" ? "text-emerald-700 dark:text-emerald-300" : site.confidence === "low" || site.confidence === "unknown" ? "text-red-600 dark:text-red-400" : ""}`}>
            {site.confidence === "unknown" ? "Not stated" : site.confidence}
          </p>
          <p className="text-xs text-[var(--dim)]">
            {feas?.gfaSource === "envelope" ? "Floor area is an envelope maximum, not a design." : feas ? "Floor area measured from the model." : "No appraisal yet."}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] px-4 py-3">
          <p className="font-mono text-[10px] font-bold tracking-[0.14em] text-[var(--dim)]">JURISDICTION</p>
          <p className="mt-1 font-semibold leading-snug">{[p.location, p.jurisdiction, p.country].filter(Boolean).join(", ") || "Not recorded"}</p>
          <p className="text-xs text-[var(--dim)]">Codes, approvals, costs and materials belong to this jurisdiction/market, in {p.currency} and {p.unitSystem} units.</p>
        </div>
      </div>

      {scenarios.length > 0 && (
        <div className="mt-5">
          <h3 className="font-mono text-[11px] font-bold tracking-[0.16em] text-[var(--dim)]">WHAT WOULD BREAK IT</h3>
          <ul className="mt-2 divide-y divide-[var(--border)] text-sm">
            {scenarios.map(([label, cost, value]) => (
              <li key={label} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-2.5">
                <span className="min-w-40 flex-1 font-medium">{label}</span>
                <span className="font-mono text-[13px] text-[var(--dim)]">cost {money(p.currency, cost)}</span>
                {value != null && (
                  <span className={`font-mono text-[13px] font-bold ${value - cost < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-300"}`}>
                    {value - cost < 0 ? "−" : "+"}{money(p.currency, Math.abs(value - cost))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="font-mono text-[11px] font-bold tracking-[0.16em] text-[var(--dim)]">ASSUMPTIONS & LIMITATIONS</h3>
          <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
            <li>• Every rate and value was entered by you. ARCHSPHERE holds no market price database, so nothing here is a market quote — and a rate without a date ages quietly.</li>
            <li>• Planning limits are the values recorded for this jurisdiction. Confirm them with the local authority before you rely on them.</li>
            <li>• Finance costs, sales costs, phasing and taxes beyond the project setting aren't modelled.</li>
            <li>• This is a working appraisal, not a valuation and not professional approval.</li>
          </ul>
        </div>
        <div>
          <h3 className="font-mono text-[11px] font-bold tracking-[0.16em] text-[var(--dim)]">STILL MISSING</h3>
          {missing.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--dim)]">Nothing on the checklist — source, date, soil, zoning, model and money are all recorded.</p>
          ) : (
            <ul className="mt-2 space-y-1.5 text-sm text-[var(--dim)]">
              {missing.map((m) => <li key={m}>— {m}</li>)}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}

/** Downloadable site analysis report (PDF). Every line is a recorded
 * fact with its source, or is named as not recorded / unavailable.
 * No GIS, contours, neighbours or regulations are invented. */
function downloadSitePdf(data: Detail) {
  const p = data.project!;
  const site = data.site!;
  const metrics = siteMetrics(site, p);
  const feas = feasibility(data);
  const pdf = new PdfBuilder(false);
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const nr = (v: string | number | null | undefined, suffix = "") =>
    v == null || v === "" ? "Not recorded / unavailable" : `${v}${suffix}`;

  pdf.frame();
  pdf.text(48, 70, "ARCHSPHERE — SITE ANALYSIS REPORT", 10, true, 0.4);
  pdf.text(48, 98, p.name.slice(0, 52), 22, true, 0.08);
  pdf.text(48, 120, `${p.type} · ${[p.location, p.jurisdiction, p.country].filter(Boolean).join(", ") || "place not recorded"} · ${date}`, 11, false, 0.35);
  let y = 152;
  const section = (title: string, rows: [string, string][]) => {
    if (y > 700) { pdf.newPage(false).frame(); y = 70; }
    pdf.text(48, y, title, 13, true, 0.12); y += 8;
    pdf.line(48, y, 547, y, 0.8, 0.5); y += 20;
    for (const [k, v] of rows) {
      if (y > 760) { pdf.newPage(false).frame(); y = 70; }
      pdf.text(48, y, k, 10, true, 0.3);
      y = pdf.paragraph(210, y, v, 62, 10.5, 14, 0.18) + 4;
    }
    y += 14;
  };

  section("1 · Place & plot", [
    ["Coordinates", p.latitude != null && p.longitude != null
      ? `${p.latitude}, ${p.longitude}${p.timezone ? ` · ${p.timezone}` : ""}`
      : "Not recorded / unavailable — pick the place in Weather & climate"],
    ["Plot dimensions", site.plotWidth && site.plotLength
      ? `${site.plotWidth} x ${site.plotLength} m${metrics.plotArea ? ` · ${Math.round(metrics.plotArea).toLocaleString()} m2` : ""}${metrics.perimeter ? ` · boundary ${metrics.perimeter.toFixed(0)} m` : ""}`
      : "Not recorded / unavailable"],
    ["Frontage faces", nr(site.orientation)],
    ["Developable envelope", metrics.envelope
      ? `${metrics.envelope.width.toFixed(1)} x ${metrics.envelope.length.toFixed(1)} m (${Math.round(metrics.envelope.area).toLocaleString()} m2) after recorded setbacks`
      : "Cannot be derived — dimensions or setbacks not recorded"],
    ["Access", nr(site.accessRoad)],
    ["Nearby infrastructure", nr(site.nearbyInfrastructure)],
    ["Utilities recorded", nr(site.utilities)],
  ]);
  section("2 · Terrain, soil & drainage", [
    ["Terrain", nr(site.terrain)],
    ["Slope", site.slopePct != null ? `${site.slopePct}%` : "Not recorded / unavailable"],
    ["Elevation", nr(site.elevation)],
    ["Soil", nr(site.soil)],
    ["Flood risk", site.floodRisk === "unknown" ? "Not assessed" : site.floodRisk],
    ["Drainage", nr(site.drainageNotes)],
  ]);
  section("3 · Environment & climate (recorded notes)", [
    ["Climate", nr(site.climate)],
    ["Prevailing wind", nr(site.prevailingWind)],
    ["Rainfall & seasons", nr(site.rainfall)],
    ["Sun & orientation", orientationNote(site.orientation, p.latitude ?? site.latitude) ?? "Orientation or latitude not recorded"],
    ["Live weather & typical climate",
      "Sourced in the workspace from Open-Meteo for the recorded coordinates (current/forecast plus 2015-2024 typical climate), with fetch dates shown there. This report does not reprint forecast values, which change daily."],
  ]);
  section("4 · Planning & constraints", [
    ["Zoning / consent context", nr(site.zoning)],
    ["Setbacks F / S / R", [site.setbackFront, site.setbackSide, site.setbackRear].some((n) => n != null)
      ? `${site.setbackFront ?? "-"} / ${site.setbackSide ?? "-"} / ${site.setbackRear ?? "-"} m`
      : "Not recorded / unavailable"],
    ["Coverage cap / max floors",
      `${site.maxCoveragePct != null ? `${site.maxCoveragePct}%` : "not recorded"} / ${site.maxFloors != null ? site.maxFloors : "not recorded"}`],
    ["Constraints", nr(site.constraints)],
    ["Planning notes", nr(site.planningNotes)],
  ]);
  section("5 · Feasibility summary (recorded inputs)", feas ? [
    ["Modelled area", `${Math.round(feas.gfa)} m2 (${feas.gfaSource === "model" ? "measured from the Studio model" : "envelope maximum — no model drawn yet"})`],
    ["Land cost", site.landCost ? money(p.currency, site.landCost) : "Not recorded"],
    ["Build cost", feas.buildCost ? `${money(p.currency, feas.buildCost)}${site.buildCostPerM2 ? ` at ${money(p.currency, site.buildCostPerM2)}/m2` : ""}` : "Not recorded"],
    ["Total development cost", feas.totalCost ? money(p.currency, feas.totalCost) : "Not enough inputs"],
    ["Expected value", site.expectedValue ? money(p.currency, site.expectedValue) : "Not recorded"],
  ] : [["Appraisal", "Not enough inputs recorded to appraise."]]);
  section("6 · Sources, confidence & limitations", [
    ["Source", nr(site.sourceName)],
    ["Source date", nr(site.sourceDate)],
    ["Confidence", site.confidence],
    ["Last edited", site.updatedAt.slice(0, 10)],
    ["Limitations",
      "Boundaries, contours and neighbouring plots are drawn from recorded dimensions only — this is not a cadastral/GIS survey. Planning limits are the values recorded for this jurisdiction and must be confirmed with the authority. Soil, flood and drainage statements need investigation before design relies on them."],
  ]);

  pdf.titleBlock([
    ["Project", p.name], ["Report", "Site analysis"],
    ["Date", date], ["Status", "Working record — not professional approval"],
  ], "Site analysis");
  pdf.download(`${slugName(p.name)}-site-analysis-${data.today}.pdf`);
}
