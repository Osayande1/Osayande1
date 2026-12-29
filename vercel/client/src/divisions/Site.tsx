import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { ORIENTATIONS, UTILITIES, money, placeLabel } from "../data";
import { feasibility, footprintOf, orientationNote, siteMetrics, type Detail } from "../analysis";
import { Empty, ErrorLine, FIELDS, Field, Panel, ProgressBar, Stats, errMsg, ghostBtn, inputCls, labelCls, numOrNull, primaryBtn } from "../ui";
import { SiteSelection } from "../SiteSelection";
import { buildingVerdict, useProjectWeather } from "../Weather";
import { InspectorPanel, InspectorRows, Legend, RailPanel, RailSection, SegmentedTabs, SummaryStrip, Workbench, jumpTo } from "../DivisionChrome";
import { GisMap } from "../GisMap";
import { UrbanIntelligencePanel } from "../AdvancedInnovation";
import { PdfBuilder } from "../pdf";
import { slugName } from "../tools";

export function SiteDivision({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const site = data.site;
  const [editing, setEditing] = useState(!site);
  const [section, setSection] = useState("map");
  const [layers, setLayers] = useState<Set<SiteLayer>>(
    () => new Set(["boundary", "envelope", "model", "access", "sun", "terrain", "planning", "labels"] as SiteLayer[]),
  );
  const toggleLayer = (l: SiteLayer) =>
    setLayers((s) => { const n = new Set(s); if (n.has(l)) n.delete(l); else n.add(l); return n; });
  const metrics = siteMetrics(site, p);
  const feas = feasibility(data);
  const footprint = footprintOf(data.rooms);
  const note = site ? orientationNote(site.orientation, p.latitude ?? site.latitude) : null;
  const weather = useProjectWeather(p.id);
  const [selectedFeature, setSelectedFeature] = useState<SiteLayer>("boundary");
  const [compare, setCompare] = useState(false);
  const verdict = weather.data ? buildingVerdict(weather.data) : null;
  const missingSite = site ? [
    !site.plotLength || !site.plotWidth ? "dimensions" : null,
    !site.sourceName ? "data source" : null,
    !site.sourceDate ? "source date" : null,
    site.floodRisk === "unknown" ? "flood assessment" : null,
    !site.zoning ? "zoning / consent context" : null,
    !site.soil ? "soil" : null,
    p.latitude == null && site.latitude == null ? "coordinates" : null,
  ].filter(Boolean) as string[] : [];
  const coverageUsed = metrics.plotArea && footprint ? (footprint / metrics.plotArea) * 100 : null;

  const featureDetail: Record<SiteLayer, [string, string][]> | null = site ? {
    boundary: [["Dimensions", site.plotWidth && site.plotLength ? `${site.plotWidth} × ${site.plotLength} m` : "Not recorded"],
      ["Area", metrics.plotArea ? `${Math.round(metrics.plotArea).toLocaleString()} m²` : "—"],
      ["Perimeter", metrics.perimeter ? `${metrics.perimeter.toFixed(0)} m` : "—"]],
    envelope: [["Envelope", metrics.envelope ? `${metrics.envelope.width.toFixed(1)} × ${metrics.envelope.length.toFixed(1)} m` : "Needs dimensions & setbacks"],
      ["Setbacks F/S/R", `${site.setbackFront ?? "—"} / ${site.setbackSide ?? "—"} / ${site.setbackRear ?? "—"} m`],
      ["Coverage cap", site.maxCoveragePct ? `${site.maxCoveragePct}%` : "Not recorded"]],
    model: [["Footprint", footprint ? `${footprint.toFixed(0)} m²` : "No model yet"],
      ["Coverage used", coverageUsed != null ? `${coverageUsed.toFixed(0)}%` : "—"],
      ["Spaces", String(data.rooms.length)]],
    access: [["Access", site.accessRoad || "Not recorded"], ["Utilities", site.utilities || "Not recorded"],
      ["Nearby", site.nearbyInfrastructure || "Not recorded"]],
    sun: [["Frontage faces", site.orientation || "Not recorded"], ["Prevailing wind", site.prevailingWind || "Not recorded"],
      ["Climate", site.climate || "Not recorded"]],
    flood: [["Flood risk", site.floodRisk === "unknown" ? "Not assessed" : site.floodRisk],
      ["Drainage", site.drainageNotes || "Not recorded"], ["Terrain", site.terrain || "Not recorded"],
      ["Soil", site.soil || "Not recorded"]],
    terrain: [["Terrain", site.terrain || "Not recorded"], ["Elevation & slope", site.elevation || "Not recorded"],
      ["Slope", site.slopePct != null ? `${site.slopePct}%` : "Not recorded"], ["Soil", site.soil || "Not recorded"]],
    planning: [["Zoning", site.zoning || "Not recorded"],
      ["Coverage cap", site.maxCoveragePct ? `${site.maxCoveragePct}%` : "Not recorded"],
      ["Max floors", site.maxFloors ? String(site.maxFloors) : "Not recorded"],
      ["Planning notes", site.planningNotes || "Not recorded"]],
    labels: [["Zoning", site.zoning || "Not recorded"], ["Planning notes", site.planningNotes || "Not recorded"],
      ["Constraints", site.constraints ? "Recorded — see below" : "None recorded"]],
  } : null;

  return (
    <div className="space-y-3">
      {/* Phase 4 — Site is geography-first: the map is the centre, and
          this strip jumps between its jobs without scrolling the whole
          division. Weather lives with the map in the workspace below. */}
      <SegmentedTabs label="Site sections" active={section}
        tabs={[
          { id: "map", label: "Map" },
          { id: "feasibility", label: "Feasibility" },
          { id: "analysis", label: "Site analysis" },
          { id: "gis", label: "Live GIS" },
          { id: "weather", label: "Weather & climate" },
        ]}
        onPick={(id) => {
          setSection(id);
          jumpTo(id === "map" ? "site-map" : id === "feasibility" ? "site-feasibility"
            : id === "analysis" ? "site-analysis" : id === "gis" ? "site-live-gis" : "site-weather");
        }} />
      {site && !editing && (
        <>
          <Workbench label="Site analysis workbench" centreFirst wideCentre
            left={
              <RailPanel title="Layers" sub="Tap a layer to inspect it. Use Show / Hide to draw it on the map canvas.">
                <RailSection label="Analysis layers">
                  {SITE_LAYERS.map(([id, label]) => (
                    <li key={id} className="flex items-center gap-1">
                      <button type="button" aria-pressed={selectedFeature === id}
                        title={`${label} — tap to inspect`}
                        onClick={() => setSelectedFeature(id)}
                        className={`flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] leading-tight transition-colors ${selectedFeature === id ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] font-bold text-[var(--text)] shadow-[inset_2px_0_0_var(--accent)]" : "font-medium text-[var(--text)] hover:bg-[var(--surface-3)]"}`}>
                        <span className="min-w-0 flex-1 break-words">{label}</span>
                        <span className="shrink-0 font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">{layers.has(id) ? "◉ ON" : "○ OFF"}</span>
                      </button>
                      <button type="button" aria-pressed={layers.has(id)}
                        aria-label={`${layers.has(id) ? "Hide" : "Show"} ${label} layer on the map`}
                        onClick={() => toggleLayer(id)}
                        className={`min-h-9 shrink-0 rounded-md px-2 text-[11px] font-bold ${layers.has(id) ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-soft)]" : "border border-[var(--border-strong)] text-[var(--dim)]"}`}>
                        {layers.has(id) ? "Hide" : "Show"}
                      </button>
                    </li>
                  ))}
                </RailSection>
                <div className="space-y-1 px-1.5 pb-1">
                  <button type="button" aria-pressed={compare} onClick={() => setCompare((v) => !v)}
                    className={`mt-2 min-h-10 w-full rounded-md border px-2 text-xs font-bold ${compare ? "border-[var(--accent)] text-[var(--accent-soft)]" : "border-[var(--border-strong)]"}`}>
                    {compare ? "Close compare" : "Compare two options"}
                  </button>
                  <button type="button" onClick={() => jumpTo("site-live-gis")}
                    className="min-h-10 w-full rounded-md border border-[var(--border-strong)] px-2 text-xs font-bold hover:border-[var(--accent)]">
                    Live GIS ↓
                  </button>
                </div>
              </RailPanel>
            }
            centre={<>
            <Panel id="site-map" headClassName="bg-contour" title="Map canvas" sub="Drawn to scale from your recorded dimensions and the Studio footprint — layers read access, utilities, sun, wind and flood risk. Contours, neighbours and cadastral boundaries are not drawn from imagination."
              action={<button type="button" onClick={() => setEditing(true)} className={ghostBtn}>Edit analysis</button>}>
              {site.plotLength && site.plotWidth ? (
                <>
                  <div className="mt-3">
                    <Legend items={[
                      { swatch: "var(--accent)", label: "Boundary" },
                      { swatch: "var(--amber)", label: "Setback envelope" },
                      { swatch: "var(--success)", label: "Model footprint" },
                      { swatch: "var(--danger)", label: "Flood / constraint" },
                    ]} />
                  </div>
                  {compare ? (
                    <div className="mt-2 grid gap-3 md:grid-cols-2" aria-label="Compare two site options">
                      <figure className="min-w-0">
                        <figcaption className="text-xs font-semibold text-[var(--dim)]">
                          OPTION A · MODEL AS DRAWN{footprint ? ` · ${footprint.toFixed(0)} M² FOOTPRINT` : ""}
                        </figcaption>
                        <PlotDiagram data={data} layers={new Set(["boundary", "envelope", "model", "labels"] as SiteLayer[])} />
                      </figure>
                      <figure className="min-w-0">
                        <figcaption className="text-xs font-semibold text-[var(--dim)]">
                          OPTION B · CONSTRAINTS{metrics.maxFootprint ? ` · MAX ${Math.round(metrics.maxFootprint).toLocaleString()} M²` : ""}
                        </figcaption>
                        <PlotDiagram data={data} layers={new Set(["boundary", "envelope", "access", "sun", "flood", "terrain", "planning", "labels"] as SiteLayer[])} />
                      </figure>
                      <p className="text-[13px] leading-relaxed text-[var(--dim)] md:col-span-2">
                        Same recorded dimensions both sides — A reads the model against the envelope, B reads access, sun and flood
                        against it. Nothing is redrawn or assumed for the comparison.
                      </p>
                    </div>
                  ) : (
                    <PlotDiagram data={data} layers={layers} />
                  )}
                  <p className="mt-2 font-mono text-[11px] leading-relaxed text-[var(--dim)]">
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
                      color={site.maxCoveragePct && coverageUsed > site.maxCoveragePct ? "var(--danger)" : "var(--accent)"}
                      label={`Model footprint uses ${coverageUsed.toFixed(0)} percent of the recorded area`} />
                  </div>
                </div>
              )}
            </Panel>
            <SummaryStrip label="Weather · feasibility"
              tone={missingSite.length ? "warning" : verdict?.tone === "good" ? "success" : verdict?.tone === "poor" ? "danger" : verdict ? "warning" : "neutral"}
              verdict={verdict ? verdict.headline : weather.isPending ? "Loading live weather…" : "Weather unavailable"}
              detail={[
                weather.data?.source?.forecastFetchedAt ? `Open-Meteo, fetched ${weather.data.source.forecastFetchedAt.slice(0, 10)}` : null,
                feas?.profit != null ? `feasibility ${feas.profit >= 0 ? "surplus" : "shortfall"} ${money(p.currency, Math.abs(feas.profit))}` : "feasibility inputs incomplete",
                missingSite.length ? `missing: ${missingSite.join(", ")} — no clean score on empty data` : "site record complete",
              ].filter(Boolean).join(" · ")}
              action={<button type="button" onClick={() => jumpTo("site-feasibility")} className="min-h-10 shrink-0 rounded-md border border-[var(--border-strong)] px-3 text-xs font-bold hover:border-[var(--accent)]">Feasibility ↓</button>} />
            </>}
            right={<div className="space-y-3">
            <InspectorPanel eyebrow="Selected feature" title={SITE_LAYERS.find(([id]) => id === selectedFeature)?.[1] ?? "Site"}
              sub={layers.has(selectedFeature) ? "Layer on — drawn on the canvas." : "Layer off — toggle it in the layer list."}
              action={<button type="button" aria-pressed={layers.has(selectedFeature)} onClick={() => toggleLayer(selectedFeature)}
                className="min-h-9 shrink-0 rounded-md border border-[var(--border-strong)] px-2.5 text-xs font-bold hover:border-[var(--accent)]">
                {layers.has(selectedFeature) ? "Hide layer" : "Show layer"}
              </button>}>
              {featureDetail && <InspectorRows rows={featureDetail[selectedFeature]} />}
              <dl className="mt-2 border-t border-[var(--border)] pt-2">
                <InspectorRows rows={[
                  ["Source", site.sourceName || "Not recorded"],
                  ["Source date", site.sourceDate || "No source date"],
                  ["Confidence", site.confidence],
                  ["Edited", site.updatedAt.slice(0, 10)],
                ]} />
              </dl>
              {missingSite.length > 0 && (
                <p className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--amber)_50%,transparent)] bg-[color-mix(in_srgb,var(--amber)_8%,transparent)] px-3 py-2 text-[13px] leading-relaxed" role="alert">
                  <span className="font-bold">Missing data:</span> {missingSite.join(", ")}. Scores and verdicts stay
                  qualified until these are recorded — never a clean score on empty data.
                </p>
              )}
            </InspectorPanel>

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
                <div className="mt-4 rounded-lg bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] px-4 py-3 text-sm leading-relaxed">
                  <p className="font-mono text-[11px] font-bold text-[var(--warning-text)]">Constraints</p>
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
            </div>}
          />

          <LiveGisPanel data={data} invalidate={invalidate} />

          {/* Global Directive Phase 7 — Urban Intelligence: the
              neighbourhood around the building, from the recorded site,
              the GIS snapshot and recorded observations. What is not
              available is listed as not available, never assumed. */}
          <UrbanIntelligencePanel projectId={p.id} invalidate={invalidate} />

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


          <Panel id="site-feasibility" title="Feasibility" sub="An appraisal from your own numbers, read with the place's weather and climate. Change any input and the margins move; nothing here is assumed for you.">
            <div className="mt-4 rounded-md border border-[color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[var(--accent)]/[0.05] px-3.5 py-3 text-sm leading-relaxed">
              <p className="font-bold">Weather &amp; seasonal feasibility</p>
              <p className="mt-1 text-[var(--dim)]">
                {weather.data?.climate
                  ? <>Typical climate {weather.data.climate.period}: {weather.data.climate.climateZone.code} — {weather.data.climate.climateZone.name}; wettest {weather.data.climate.annual.wettestMonth}, driest {weather.data.climate.annual.driestMonth}, hottest {weather.data.climate.annual.hottestMonth}, coldest {weather.data.climate.annual.coldestMonth}. Source: Open-Meteo archive, fetched {weather.data.source.climateFetchedAt?.slice(0, 10) ?? "date not recorded"}.</>
                  : weather.data?.status === "needs_location"
                    ? "Coordinates are not recorded, so seasonal feasibility cannot be assessed from real climate yet. Pick the place in Weather & climate in this division."
                    : "Typical climate is loading or unavailable; no seasonal allowance has been invented."}
                {" "}Weather delay, curing, drainage and seasonal working allowances are <strong className="text-[var(--text)]">not included in the money appraisal below</strong> unless you record them in costs/contingency.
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
                    <div className={`rounded-xl px-5 py-4 ${feas.profit >= 0 ? "bg-[color-mix(in_srgb,var(--success)_10%,transparent)]" : "bg-[color-mix(in_srgb,var(--danger)_10%,transparent)]"}`}>
                      <p className="text-xs font-semibold text-[var(--dim)]">
                        {feas.profit >= 0 ? "Projected surplus" : "Projected shortfall"}
                      </p>
                      <p className={`mt-1 text-2xl font-bold ${feas.profit >= 0 ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>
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
                        <dd className={`font-mono text-[13px] font-semibold ${feas.budgetGap < 0 ? "text-[var(--danger)]" : ""}`}>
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
  ["sun", "Sun, wind & climate"],
  ["terrain", "Terrain & contours"],
  ["flood", "Flood & drainage"],
  ["planning", "Planning & zoning"],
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
  for (let i = 0; i <= Math.ceil(W); i += 2) grid.push(<line key={`v${i}`} x1={i} y1={0} x2={i} y2={L} stroke="color-mix(in srgb, var(--accent) 12%, transparent)" strokeWidth={0.03} />);
  for (let i = 0; i <= Math.ceil(L); i += 2) grid.push(<line key={`h${i}`} x1={0} y1={i} x2={W} y2={i} stroke="color-mix(in srgb, var(--accent) 12%, transparent)" strokeWidth={0.03} />);
  const utilities = site.utilities ? site.utilities.split(",").map((x) => x.trim()).filter(Boolean) : [];
  const wet = site.floodRisk === "high" || site.floodRisk === "medium";
  // Frontage bearing, so the sun arc and north point mean something.
  const bearing: Record<string, number> = {
    North: 0, "North-east": 45, East: 90, "South-east": 135,
    South: 180, "South-west": 225, West: 270, "North-west": 315,
  };
  const northAngle = -(bearing[site.orientation] ?? 0);

  return (
    <svg viewBox={`${-pad} ${-pad} ${W + pad * 2} ${L + pad * 2}`} className="mx-auto mt-4 h-[52vh] w-full rounded-lg border border-[var(--border)] bg-[var(--surface-2)] lg:h-[66vh]" role="img"
      aria-label={`Site plan, ${W} by ${L} metres, layers: ${[...layers].join(", ")}${ground.length ? `, with ${ground.length} ground floor rooms` : ""}`}>
      <defs>
        <pattern id="flood-hatch" width="1.6" height="1.6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width="1.6" height="1.6" fill="color-mix(in srgb, var(--accent) 14%, transparent)" />
          <line x1="0" y1="0" x2="0" y2="1.6" stroke="color-mix(in srgb, var(--accent-soft) 55%, transparent)" strokeWidth="0.14" />
        </pattern>
      </defs>

      {layers.has("access") && (
        <g>
          <rect x={-pad * 0.8} y={-pad * 0.72} width={W + pad * 1.6} height={pad * 0.52} fill="var(--surface-3)" stroke="color-mix(in srgb, var(--accent) 50%, transparent)" strokeWidth={0.05} />
          <line x1={-pad * 0.8} y1={-pad * 0.46} x2={W + pad * 0.8} y2={-pad * 0.46} stroke="color-mix(in srgb, var(--accent) 70%, transparent)" strokeWidth={0.07} strokeDasharray="1 0.7" />
          {layers.has("labels") && (
            <text x={W / 2} y={-pad * 0.82} textAnchor="middle" fill="var(--accent)" fontSize={fs} fontFamily="monospace">
              {site.accessRoad ? `ACCESS · ${site.accessRoad.toUpperCase().slice(0, 44)}` : "ACCESS ROAD NOT RECORDED"}
            </text>
          )}
          {utilities.map((u, i) => {
            const x = W * ((i + 1) / (utilities.length + 1));
            return (
              <g key={u}>
                <circle cx={x} cy={-pad * 0.1} r={Math.max(W, L) * 0.018} fill="var(--accent)" />
                {layers.has("labels") && (
                  <text x={x} y={pad * 0.22} textAnchor="middle" fill="var(--accent-soft)" fontSize={fs * 0.78} fontFamily="monospace">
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
        fill={layers.has("flood") && wet ? "url(#flood-hatch)" : "color-mix(in srgb, var(--accent) 7%, transparent)"}
        stroke={layers.has("boundary") ? "var(--accent)" : "color-mix(in srgb, var(--accent) 25%, transparent)"} strokeWidth={0.13} />

      {layers.has("flood") && layers.has("labels") && (
        <text x={W / 2} y={L - pad * 0.18} textAnchor="middle"
          fill={wet ? "var(--accent-soft)" : "color-mix(in srgb, var(--dim) 75%, transparent)"} fontSize={fs * 0.9} fontFamily="monospace">
          {site.floodRisk === "unknown" ? "FLOOD RISK NOT ASSESSED" : `FLOOD RISK ${site.floodRisk.toUpperCase()}${site.elevation ? ` · ${site.elevation.toUpperCase().slice(0, 30)}` : ""}`}
        </text>
      )}

      {layers.has("envelope") && metrics.envelope && (
        <g>
          <rect x={metrics.envelope.x} y={metrics.envelope.y} width={metrics.envelope.width} height={metrics.envelope.length}
            fill="none" stroke="var(--amber)" strokeWidth={0.12} strokeDasharray="0.7 0.45" />
          {layers.has("labels") && (
            <>
              <text x={W / 2} y={metrics.envelope.y - fs * 0.3} textAnchor="middle" fill="var(--amber)" fontSize={fs * 0.85} fontFamily="monospace">
                BUILDABLE ENVELOPE · FRONT {site.setbackFront ?? 0}M
              </text>
              <text x={-fs * 0.4} y={L / 2} textAnchor="middle" fill="var(--amber)" fontSize={fs * 0.85} fontFamily="monospace"
                transform={`rotate(-90 ${-fs * 0.4} ${L / 2})`}>
                SIDE {site.setbackSide ?? 0}M · REAR {site.setbackRear ?? 0}M
              </text>
            </>
          )}
        </g>
      )}

      {layers.has("model") && ground.map((r) => (
        <g key={r.id}>
          <rect x={r.x} y={r.y} width={r.width} height={r.length} fill="color-mix(in srgb, var(--amber) 38%, transparent)" stroke="var(--amber)" strokeWidth={0.07} />
          {layers.has("labels") && r.width > 2.2 && (
            <text x={r.x + r.width / 2} y={r.y + r.length / 2 + fs * 0.3} textAnchor="middle" fill="var(--accent)"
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
            fill="none" stroke="color-mix(in srgb, var(--amber) 75%, transparent)" strokeWidth={0.09} strokeDasharray="0.8 0.5" />
          <circle cx={W / 2} cy={-pad * 0.28} r={Math.max(W, L) * 0.028} fill="var(--amber)" />
          {layers.has("labels") && (
            <>
              <text x={W / 2} y={L * 0.72 + fs * 1.4} textAnchor="middle" fill="var(--amber)" fontSize={fs * 0.82} fontFamily="monospace">Schematic sun path</text>
              <text x={W / 2} y={L + pad * 0.55} textAnchor="middle" fill="color-mix(in srgb, var(--amber) 85%, transparent)" fontSize={fs * 0.82} fontFamily="monospace">
                {site.orientation ? `FRONTAGE FACES ${site.orientation.toUpperCase()}` : "ORIENTATION NOT RECORDED"}
                {site.prevailingWind ? ` · WIND ${site.prevailingWind.toUpperCase().slice(0, 26)}` : ""}
              </text>
            </>
          )}
          <g transform={`translate(${W + pad * 0.62} ${pad * 0.1}) rotate(${northAngle})`}>
            <circle r={Math.max(W, L) * 0.05} fill="none" stroke="color-mix(in srgb, var(--accent) 70%, transparent)" strokeWidth={0.05} />
            <path d={`M 0 ${-Math.max(W, L) * 0.045} L ${Math.max(W, L) * 0.016} ${Math.max(W, L) * 0.02} L ${-Math.max(W, L) * 0.016} ${Math.max(W, L) * 0.02} Z`} fill="var(--accent)" />
            <text y={-Math.max(W, L) * 0.07} textAnchor="middle" fill="var(--accent)" fontSize={fs} fontFamily="monospace">N</text>
          </g>
        </g>
      )}

      {layers.has("terrain") && (
        <g>
          {/* Schematic contours from the recorded slope only — labelled as
              schematic, never a surveyed contour set. */}
          {[0.18, 0.38, 0.58, 0.78].map((f) => (
            <path key={f} d={`M 0 ${L * f} Q ${W * 0.3} ${L * f - L * 0.06} ${W * 0.55} ${L * f} T ${W} ${L * f}`}
              fill="none" stroke="color-mix(in srgb, var(--success) 55%, transparent)" strokeWidth={0.05} strokeDasharray="0.5 0.35" />
          ))}
          {layers.has("labels") && (
            <text x={W * 0.04} y={L * 0.3} fill="var(--success)" fontSize={fs * 0.82} fontFamily="monospace">
              {site.slopePct != null || site.terrain || site.elevation
                ? `TERRAIN${site.slopePct != null ? ` · SLOPE ${site.slopePct}%` : ""} · SCHEMATIC`
                : "TERRAIN NOT RECORDED"}
            </text>
          )}
        </g>
      )}

      {layers.has("planning") && layers.has("labels") && (
        <text x={W + pad * 0.35} y={L / 2} textAnchor="middle" fill="var(--accent-soft)" fontSize={fs * 0.85} fontFamily="monospace"
          transform={`rotate(90 ${W + pad * 0.35} ${L / 2})`}>
          {(site.zoning ? site.zoning.toUpperCase().slice(0, 24) : "ZONING NOT RECORDED")
            + (site.maxCoveragePct ? ` · CAP ${site.maxCoveragePct}%` : "")
            + (site.maxFloors ? ` · ${site.maxFloors} FLOORS` : "")}
        </text>
      )}

      {layers.has("labels") && (
        <>
          <text x={W / 2} y={L + pad * 0.92} textAnchor="middle" fill="var(--dim)" fontSize={fs * 0.9} fontFamily="monospace">
            {W} M FRONTAGE · {L} M DEEP{site.latitude != null && site.longitude != null ? ` · ${site.latitude}, ${site.longitude}` : ""}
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
    <Panel id="site-analysis" title={s ? "Edit site analysis" : "Analyse the site"}
      sub="Everything you know about the place, corridor or crossing, in one place. Leave what you don't know blank — ARCHSPHERE will name it as missing rather than guessing.">
      <form className="mt-5 space-y-7" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <fieldset>
          <legend className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">The place / corridor / crossing</legend>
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
          <legend className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">Planning / consent limits for this jurisdiction</legend>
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
          <legend className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">Climate & terrain detail</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Climate"><input value={f.climate} onChange={set("climate")} placeholder="Recorded climate note (sourced weather in this division)" className={inputCls} {...FIELDS.saveSite.climate} /></Field>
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
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
            Coordinates are stored with the project and drive the sourced Open-Meteo forecast and
            2015–2024 typical climate in Weather &amp; climate in this division, plus the live OpenStreetMap
            GIS panel below. Cadastral layers remain unavailable — boundaries and contours are
            never guessed.
          </p>
        </fieldset>

        <fieldset>
          <legend className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">Where this data came from</legend>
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
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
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
      `- Location / jurisdiction: ${placeLabel(p.location, p.country) || "not recorded"}${p.countryCode ? ` (${p.countryCode})` : ""}`,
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
          <p className="text-xs font-semibold text-[var(--dim)]">Source</p>
          <p className="mt-1 font-semibold leading-snug">{site.sourceName || "Not recorded"}</p>
          <p className="text-xs text-[var(--dim)]">
            {site.sourceDate ? `Dated ${site.sourceDate}` : "No source date"} · edited {site.updatedAt.slice(0, 10)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] px-4 py-3">
          <p className="text-xs font-semibold text-[var(--dim)]">Confidence</p>
          <p className={`mt-1 font-semibold capitalize ${site.confidence === "high" ? "text-[var(--success)]" : site.confidence === "low" || site.confidence === "unknown" ? "text-[var(--danger)]" : ""}`}>
            {site.confidence === "unknown" ? "Not stated" : site.confidence}
          </p>
          <p className="text-xs text-[var(--dim)]">
            {feas?.gfaSource === "envelope" ? "Floor area is an envelope maximum, not a design." : feas ? "Floor area measured from the model." : "No appraisal yet."}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border)] px-4 py-3">
          <p className="text-xs font-semibold text-[var(--dim)]">Jurisdiction</p>
          <p className="mt-1 font-semibold leading-snug">{placeLabel(p.jurisdiction, p.country) || "Not recorded"}</p>
          <p className="text-xs text-[var(--dim)]">Codes, approvals, costs and materials belong to this jurisdiction/market, in {p.currency} and {p.unitSystem} units.</p>
        </div>
      </div>

      {scenarios.length > 0 && (
        <div className="mt-5">
          <h3 className="text-xs font-semibold text-[var(--dim)]">What would break it</h3>
          <ul className="mt-2 divide-y divide-[var(--border)] text-sm">
            {scenarios.map(([label, cost, value]) => (
              <li key={label} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 py-2.5">
                <span className="min-w-40 flex-1 font-medium">{label}</span>
                <span className="font-mono text-[13px] text-[var(--dim)]">cost {money(p.currency, cost)}</span>
                {value != null && (
                  <span className={`font-mono text-[13px] font-bold ${value - cost < 0 ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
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
          <h3 className="text-xs font-semibold text-[var(--dim)]">Assumptions & limitations</h3>
          <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
            <li>• Every rate and value was entered by you. ARCHSPHERE holds no market price database, so nothing here is a market quote — and a rate without a date ages quietly.</li>
            <li>• Planning limits are the values recorded for this jurisdiction. Confirm them with the local authority before you rely on them.</li>
            <li>• Finance costs, sales costs, phasing and taxes beyond the project setting aren't modelled.</li>
            <li>• This is a working appraisal, not a valuation and not professional approval.</li>
          </ul>
        </div>
        <div>
          <h3 className="text-xs font-semibold text-[var(--dim)]">Still missing</h3>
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
  pdf.text(48, 120, `${p.type} · ${placeLabel(p.location, p.country) || "place not recorded"} · ${date}`, 11, false, 0.35);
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

const GIS_KIND_LABELS: Record<string, string> = {
  road: "Roads", building: "Buildings", water: "Water", rail: "Rail", amenity: "Amenities", shop: "Shops",
};

/** Live GIS: real OpenStreetMap place, nearby features and map tiles for the
 * recorded coordinates — with the authoritative layers that are NOT
 * available named, and the exact source that would provide them. */
function LiveGisPanel({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const queryClient = useQueryClient();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const gis = useQuery({
    queryKey: ["site-gis", p.id],
    queryFn: () => api.getSiteGis({ projectId: p.id }),
    staleTime: 5 * 60 * 1000,
  });
  const refresh = useMutation({
    mutationFn: (force: boolean) => api.refreshSiteGis({ projectId: p.id, force }),
    onSuccess: (r) => {
      setError("");
      setMessage(r.status === "ok"
        ? `Live GIS refreshed — ${r.placeName ?? "place found"} · ${r.nearbyCount} nearby features within 500 m.`
        : `GIS fetch was partial: ${r.error ?? "some layers did not return"}. What did load is shown; nothing was invented for the rest.`);
      queryClient.invalidateQueries({ queryKey: ["site-gis", p.id] });
      invalidate();
    },
    onError: (e) => { setError(errMsg(e, "The GIS refresh didn't complete.")); setMessage(""); },
  });
  const hasCoords = p.latitude != null && p.longitude != null;
  const rawSnap = gis.data?.snapshot ?? data.gis;
  /* Never show a snapshot fetched for another place: if the project place
     moved, the old map/place/features are hidden until Refresh GIS fetches
     the new coordinates. The server filters the same way; this guards a
     stale project load cached on the client. */
  const snapStale = gis.data?.stale === true || (!!rawSnap && hasCoords
    && (Math.abs(rawSnap.latitude - p.latitude!) > 0.001 || Math.abs(rawSnap.longitude - p.longitude!) > 0.001));
  const snap = snapStale ? null : rawSnap;
  const unavailable = gis.data?.unavailable ?? [];
  const grouped = new Map<string, NonNullable<typeof snap>["nearby"]>();
  for (const f of snap?.nearby ?? []) {
    const list = grouped.get(f.kind) ?? [];
    list.push(f);
    grouped.set(f.kind, list);
  }

  return (
    <Panel id="site-live-gis" title="Live GIS" sub="Real place, nearby features and map for the recorded coordinates — OpenStreetMap and Overpass, fetched live and cached for 10 minutes. Authoritative zoning, cadastral and flood data is not in these sources and is listed as unavailable, with the source that would provide it."
      action={
        <button type="button" disabled={!hasCoords || refresh.isPending} onClick={() => refresh.mutate(false)}
          className={`${primaryBtn} disabled:opacity-50`}>
          {refresh.isPending ? "Refreshing…" : "Refresh GIS"}
        </button>
      }>
      {!hasCoords ? (
        <Empty title="Coordinates needed">
          Record the project place and coordinates in Weather &amp; climate in this division (or in the site
          edit form) and the live map, place name and nearby features load from OpenStreetMap.
          Nothing is shown until real coordinates exist.
        </Empty>
      ) : gis.isPending && !snap ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Loading live GIS…</p>
      ) : snap ? (
        <div className="mt-4 space-y-5">
          <GisMap lat={snap.latitude} lon={snap.longitude} fetchedAt={snap.fetchedAt}
            features={snap.nearby.map((f) => ({ kind: f.kind, name: f.name, distanceM: f.distanceM, lat: f.lat, lon: f.lon }))} />
          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-[var(--dim)]">Place</p>
              <p className="mt-1 text-lg font-bold leading-snug">{snap.place?.displayName ?? "Place name not returned"}</p>
              {snap.place?.address && (
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {[
                    snap.place.address.road, snap.place.address.suburb, snap.place.address.city,
                    snap.place.address.state, snap.place.address.country,
                  ].filter(Boolean).join(" · ")}
                </p>
              )}
              <p className="mt-2 font-mono text-[11px] leading-relaxed text-[var(--dim)]">
                {snap.latitude.toFixed(5)}, {snap.longitude.toFixed(5)} ·
                STATUS {snap.status.toUpperCase()} · FETCHED {snap.fetchedAt.slice(0, 16).replace("T", " ")} ·
                SOURCE NOMINATIM / OVERPASS (OPENSTREETMAP)
              </p>
              {snap.error && (
                <p className="mt-2 rounded-lg bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] px-3 py-2 text-sm leading-relaxed text-[var(--warning-text)]">
                  {snap.error} — what did load is shown above; the missing part was not invented.
                </p>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold text-[var(--dim)]">Nearby within 500 m</p>
              {grouped.size === 0 ? (
                <p className="mt-1 text-sm text-[var(--dim)]">No named features returned within 500 m. That is what the source returned — not an empty site.</p>
              ) : (
                <div className="mt-2 space-y-3">
                  {Array.from(grouped.entries()).map(([kind, list]) => (
                    <div key={kind}>
                      <p className="text-xs font-bold">{GIS_KIND_LABELS[kind] ?? kind} ({list.length})</p>
                      <ul className="mt-1 space-y-1 text-sm">
                        {list.slice(0, 6).map((f, i) => (
                          <li key={i} className="flex justify-between gap-3">
                            <span className="break-words">{f.name}{f.detail && f.detail !== f.name ? ` — ${f.detail}` : ""}</span>
                            <span className="shrink-0 font-mono text-xs text-[var(--dim)]">{f.distanceM} m</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          {snap.extra && (
            <div className="grid gap-5 lg:grid-cols-2">
              <div>
                <p className="text-xs font-semibold text-[var(--dim)]">Terrain — Open-Meteo elevation</p>
                {snap.extra.terrain ? (
                  <ul className="mt-1 space-y-1 text-sm leading-relaxed">
                    <li>Site elevation <span className="font-bold">{snap.extra.terrain.elevationM} m</span> above sea level</li>
                    <li>Across the plot (150 m each way): {snap.extra.terrain.minM}–{snap.extra.terrain.maxM} m · fall about {snap.extra.terrain.gradientPct}%{snap.extra.terrain.aspect ? ` · ground falls to the ${snap.extra.terrain.aspect}` : ""}</li>
                    <li className="text-xs text-[var(--dim)]">{snap.extra.terrain.source}. A survey still decides finished levels — this is terrain context, not a level survey.</li>
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-[var(--dim)]">Terrain did not return on this refresh — nothing was guessed for it.</p>
                )}
                <p className="mt-3 text-xs font-semibold text-[var(--dim)]">Boundaries containing the site — OpenStreetMap</p>
                {snap.extra.boundaries.length ? (
                  <ul className="mt-1 space-y-1 text-sm leading-relaxed">
                    {snap.extra.boundaries.map((b, i) => (
                      <li key={i}>
                        <span className="font-semibold">{b.name}</span>
                        {b.adminLevel != null && <span className="text-[var(--dim)]"> · admin level {b.adminLevel}</span>}
                        {b.areaM2 != null && <span className="text-[var(--dim)]"> · {b.areaM2.toLocaleString()} m² · perimeter {(b.perimeterM! / 1000).toFixed(1)} km</span>}
                      </li>
                    ))}
                    <li className="text-xs text-[var(--dim)]">Administrative areas from OpenStreetMap, not a cadastral survey — the parcel boundary is still the recorded dimensions, and the land registry layer below names the authority that holds it.</li>
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-[var(--dim)]">No containing boundary returned on this refresh.</p>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-[var(--dim)]">Sun today — astronomy from the coordinates</p>
                {snap.extra.sun ? (
                  <ul className="mt-1 space-y-1 text-sm leading-relaxed">
                    <li>Sunrise <span className="font-bold">{snap.extra.sun.sunrise ?? "—"}</span> · sunset <span className="font-bold">{snap.extra.sun.sunset ?? "—"}</span> · solar noon {snap.extra.sun.solarNoon ?? "—"} <span className="text-[var(--dim)]">({snap.extra.sun.timezone})</span></li>
                    <li>Day length {snap.extra.sun.dayLengthMin != null ? `${Math.floor(snap.extra.sun.dayLengthMin / 60)} h ${snap.extra.sun.dayLengthMin % 60} min` : "—"} · highest sun {snap.extra.sun.maxAltitudeDeg ?? "—"}°</li>
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-[var(--dim)]">Sun times did not compute on this refresh.</p>
                )}
                <p className="mt-3 text-xs font-semibold text-[var(--dim)]">Weather now — Open-Meteo at the site</p>
                {snap.extra.weatherNow ? (
                  <ul className="mt-1 space-y-1 text-sm leading-relaxed">
                    <li>
                      {snap.extra.weatherNow.temperatureC != null ? `${snap.extra.weatherNow.temperatureC}°C` : "—"}
                      {snap.extra.weatherNow.windKmh != null && <> · wind {snap.extra.weatherNow.windKmh} km/h{snap.extra.weatherNow.windCompass ? ` from the ${snap.extra.weatherNow.windCompass}` : ""}</>}
                      {snap.extra.weatherNow.precipitationMm != null && <> · rain {snap.extra.weatherNow.precipitationMm} mm</>}
                      {snap.extra.weatherNow.humidityPct != null && <> · humidity {snap.extra.weatherNow.humidityPct}%</>}
                    </li>
                    <li className="text-xs text-[var(--dim)]">Current conditions only — the full forecast and 2015–2024 typical climate live in Weather &amp; climate in this division; flood risk still needs the authority map listed below.</li>
                  </ul>
                ) : (
                  <p className="mt-1 text-sm text-[var(--dim)]">Current weather did not return on this refresh.</p>
                )}
              </div>
            </div>
          )}
          <ExternalGisLayers projectId={p.id} />
          <div className="rounded-xl border border-[var(--border)] px-4 py-3">
            <p className="text-xs font-semibold text-[var(--dim)]">Not available from open sources — do not rely on this panel for these</p>
            <ul className="mt-2 space-y-1.5 text-sm leading-relaxed">
              {unavailable.map((u) => (
                <li key={u.layer} className="flex flex-wrap gap-x-2">
                  <span className="font-semibold">{u.layer}</span>
                  <span className="text-[var(--dim)]">{u.note}</span>
                  <span className="font-mono text-xs text-[var(--dim)]">NEEDS: {u.neededSource}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
              OpenStreetMap is community data — good for place, roads and nearby features, not an
              authoritative survey, title or planning record. Confirm boundaries, zoning and flood
              with the authority before design relies on them.
            </p>
          </div>
        </div>
      ) : (
        <Empty title={snapStale ? "Project place changed — GIS needs a fresh fetch" : "GIS has not loaded yet"}>
          {snapStale
            ? "The saved map belongs to the old place, so it is hidden rather than shown for the new coordinates. Press Refresh GIS to fetch the place and nearby features for the current coordinates."
            : gis.isError ? errMsg(gis.error, "The live GIS couldn't load.") : "Press Refresh GIS to fetch the place and nearby features from OpenStreetMap."}
        </Empty>
      )}
      {message && <p className="mt-3 text-sm font-medium text-[var(--success)]" role="status">{message}</p>}
      {error && <ErrorLine error={error} />}
    </Panel>
  );
}

/** External GIS layers: public GeoJSON feeds from a real provider, e.g.
 * a planning authority's open-data feed. The URL is fetched and
 * validated on the server before the record is stored — a URL that does
 * not serve GeoJSON is rejected, not stored — and no key is ever kept. */
function ExternalGisLayers({ projectId }: { projectId: number }) {
  const queryClient = useQueryClient();
  const [layer, setLayer] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const layers = useQuery({
    queryKey: ["external-gis-layers", projectId],
    queryFn: () => api.getExternalGisLayers({ projectId }),
  });
  const save = useMutation({
    mutationFn: () => api.saveExternalGisLayer({ projectId, layer: layer.trim(), sourceName: sourceName.trim(), sourceUrl: sourceUrl.trim() }),
    onSuccess: (r) => {
      setError("");
      setMessage(`Layer "${r.layer}" registered — ${r.featureCount} features in the feed${r.bbox ? ` · bounds ${r.bbox.map((v) => v.toFixed(3)).join(", ")}` : ""}.`);
      setLayer(""); setSourceName(""); setSourceUrl("");
      queryClient.invalidateQueries({ queryKey: ["external-gis-layers", projectId] });
    },
    onError: (e) => { setError(errMsg(e, "That layer could not be registered — the URL must serve a public GeoJSON FeatureCollection.")); setMessage(""); },
  });
  const remove = useMutation({
    mutationFn: (layerId: number) => api.deleteExternalGisLayer({ projectId, layerId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["external-gis-layers", projectId] }),
    onError: (e) => setError(errMsg(e, "That layer could not be removed.")),
  });
  return (
    <div className="rounded-xl border border-[var(--border)] px-4 py-3">
      <p className="text-xs font-semibold text-[var(--dim)]">External GIS layers — plug in a real authority feed</p>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        Register a public GeoJSON URL from a real provider — for example a planning authority's open-data
        feed for zoning, or a national flood-data feed. The URL is fetched and checked before it is stored;
        no account, key or secret is kept. WMS services and authenticated feeds are not supported yet.
      </p>
      {(layers.data?.layers ?? []).length > 0 && (
        <ul className="mt-2 space-y-1.5 text-sm">
          {layers.data!.layers.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold">{l.layer}</span>
              <span className="text-[var(--dim)]">{l.sourceName || l.sourceUrl} · {l.featureCount} features{l.status === "failed" ? ` · FAILED: ${l.error}` : ""}</span>
              <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(l.id)}
                className="ml-auto min-h-8 rounded-lg border border-[var(--border)] px-2.5 text-xs font-semibold">
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]">
        <input value={layer} onChange={(e) => setLayer(e.target.value)} placeholder="Layer name, e.g. Zoning" aria-label="Layer name" className={inputCls} {...FIELDS.saveExternalGisLayer.layer} />
        <input value={sourceName} onChange={(e) => setSourceName(e.target.value)} placeholder="Source, e.g. LASPPPA open data" aria-label="Source name" className={inputCls} {...FIELDS.saveExternalGisLayer.sourceName} />
        <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…/zoning.geojson" aria-label="GeoJSON URL" className={inputCls} {...FIELDS.saveExternalGisLayer.sourceUrl} />
        <button type="button" disabled={!layer.trim() || !sourceUrl.trim() || save.isPending}
          onClick={() => save.mutate()} className={primaryBtn}>
          {save.isPending ? "Checking…" : "Register layer"}
        </button>
      </div>
      {message && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{message}</p>}
      {error && <ErrorLine error={error} />}
    </div>
  );
}
