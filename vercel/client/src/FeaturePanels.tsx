import { useMemo, useState, type ReactNode } from "react";
import { compactMoney, divisionById, floorName, fmtDate, money } from "./data";
import {
  boqSummary, coordinationFlags, footprintOf, gfaOf, siteMetrics, type Detail,
} from "./analysis";
import { AppIcon, divisionIcon } from "./AppIcons";
import { ProgressBar } from "./ui";

/**
 * Division control rooms — the directive's Section 7 features, made
 * visible and working at the top of each division. Every number here
 * is computed from the project's real record (getProject); anything
 * not recorded says so plainly and offers the working door to record
 * it. Nothing is invented, and no panel repeats a statistic that the
 * division below already owns — these summarise and route.
 */

type Props = {
  data: Detail;
  goTab: (t: string) => void;
  openConnect?: () => void;
};

const jump = (id: string) =>
  document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" });

function ControlRoom({ division, title, sub, features, children }: {
  division: string; title: string; sub: string;
  features: { label: string; run: () => void }[];
  children: ReactNode;
}) {
  const d = divisionById(division);
  return (
    <section className="app-panel overflow-hidden" aria-label={`${d.name} control room`}>
      <div className="on-dark bg-[var(--ink)] px-4 py-4 sm:px-5">
        <p className="flex flex-wrap items-center gap-2 text-xs font-bold tracking-[0.12em] text-[var(--accent-soft)]">
          <AppIcon name={divisionIcon(division)} className="h-4 w-4" />
          {d.code} {d.name.toUpperCase()} · CONTROL ROOM
        </p>
        <h2 className="mt-1 text-xl font-bold leading-tight tracking-tight text-[var(--text)] sm:text-2xl">{title}</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">{sub}</p>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={`${d.name} features`}>
          {features.map((f) => (
            <button key={f.label} type="button" onClick={f.run}
              className="min-h-9 rounded-full border border-[var(--border-strong)] px-3 text-[12.5px] font-bold text-[var(--text)] hover:border-[var(--accent)] hover:bg-[color-mix(in_srgb,var(--accent)_18%,transparent)]">
              {f.label}
            </button>
          ))}
        </div>
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

function Stat({ label, value, note, tone }: {
  label: string; value: string; note?: string; tone?: string;
}) {
  return (
    <div className="min-w-0">
      <p className={`text-[26px] font-extrabold leading-none tracking-tight tabular-nums ${tone ?? ""}`}>{value}</p>
      <p className="mt-1 text-[12.5px] font-semibold leading-tight text-[var(--dim)]">{label}</p>
      {note && <p className="mt-0.5 text-[12px] leading-snug text-[var(--dim)]">{note}</p>}
    </div>
  );
}

function StatGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-4 gap-y-4 lg:grid-cols-4">{children}</div>;
}

function Meter({ label, pct, right, color }: {
  label: string; pct: number; right: string; color?: string;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px] font-semibold">
        <span>{label}</span>
        <span className="tabular-nums text-[var(--dim)]">{right}</span>
      </div>
      <div className="mt-1"><ProgressBar pct={pct} color={color} label={`${label}: ${right}`} /></div>
    </div>
  );
}

function NotRecorded({ what, actionLabel, run }: {
  what: string; actionLabel: string; run: () => void;
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm leading-relaxed text-[var(--dim)]">
      <span>{what} — not recorded yet, so nothing is shown in its place.</span>
      <button type="button" onClick={run} className="min-h-9 font-bold text-[var(--accent-soft)]">
        {actionLabel} →
      </button>
    </p>
  );
}

const pctOf = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

/* ---------------- 01 Intelligence ---------------- */

export function IntelligenceControlRoom({ data, goTab }: Props) {
  const p = data.project!;
  const [severity, setSeverity] = useState<"all" | "high" | "medium" | "low">("all");
  const areas: { label: string; recorded: boolean; tab: string; detail: string }[] = [
    { label: "Site analysis", recorded: !!data.site, tab: "site", detail: data.site ? `${data.site.sourceName || "Source not named"}${data.site.sourceDate ? ` · ${fmtDate(data.site.sourceDate)}` : ""}` : "No site record" },
    { label: "Floor-plan model", recorded: data.rooms.length > 0, tab: "studio", detail: data.rooms.length ? `${data.rooms.length} spaces modelled` : "No spaces modelled" },
    { label: "Engineering checks", recorded: data.checks.length > 0, tab: "engineering", detail: data.checks.length ? `${data.checks.filter((c) => c.status === "pass").length} passed · ${data.checks.filter((c) => c.status === "fail").length} failed` : "No checks recorded" },
    { label: "Bill of quantities", recorded: data.boq.length > 0, tab: "build", detail: data.boq.length ? `${data.boq.length} lines · ${data.boq.filter((b) => b.source.trim()).length} with a named source` : "No BOQ lines" },
    { label: "Programme", recorded: data.schedule.length > 0, tab: "build", detail: data.schedule.length ? `${data.schedule.length} programme items` : "No programme" },
    { label: "Team", recorded: data.team.length > 0, tab: "connect", detail: data.team.length ? `${data.team.length} people on the team` : "Nobody attached yet" },
    { label: "Documents", recorded: data.documents.length > 0, tab: "documents", detail: data.documents.length ? `${data.documents.length} files on record` : "No files yet" },
    { label: "Budget & dates", recorded: p.budget != null && !!p.targetDate, tab: "overview", detail: p.budget != null ? `${compactMoney(p.currency, p.budget)} budget${p.targetDate ? ` · target ${fmtDate(p.targetDate)}` : ""}` : "Budget not set" },
  ];
  const recordedCount = areas.filter((a) => a.recorded).length;
  const confidence = pctOf(recordedCount, areas.length);
  const confidenceLabel = confidence >= 75 ? "High" : confidence >= 40 ? "Medium" : "Low";
  const flags = coordinationFlags(data);
  const shownFlags = flags.filter((f) => severity === "all" || f.severity === severity);
  const briefs = data.notes.filter((n) => n.kind === "ai_brief");
  const sourcedPrices = data.boq.filter((b) => b.rate > 0 && b.source.trim() && b.sourceDate).length;
  const pricedLines = data.boq.filter((b) => b.rate > 0).length;

  return (
    <ControlRoom division="intelligence"
      title="AI specialists, insights and confidence — from the real record"
      sub="Project-aware conversations and written briefs read only what is recorded here. The confidence indicator below is earned by the record itself: the more of the project is on file, the sharper every answer gets."
      features={[
        { label: "AI specialist agents", run: () => jump("intelligence-agents") },
        { label: "Written briefs", run: () => jump("intelligence-briefs") },
        { label: "Research & sources", run: () => jump("intelligence-sources") },
        { label: "Insights", run: () => jump("intelligence-insights") },
        { label: "Impact & Graph", run: () => goTab("system") },
      ]}>
      <StatGrid>
        <Stat label="Record confidence" value={`${confidence}%`}
          note={`${confidenceLabel} — ${recordedCount} of ${areas.length} record areas on file`}
          tone={confidence >= 75 ? "text-[var(--success-soft)]" : confidence >= 40 ? "text-[var(--warning-text)]" : "text-[var(--danger-soft)]"} />
        <Stat label="Briefs written" value={String(briefs.length)}
          note={briefs[0] ? `Latest: ${briefs[0].title}` : "No brief yet — write one below"} />
        <Stat label="Coordination insights" value={String(flags.length)}
          note={`${flags.filter((f) => f.severity === "high").length} high severity`}
          tone={flags.some((f) => f.severity === "high") ? "text-[var(--danger-soft)]" : undefined} />
        <Stat label="Sourced prices" value={`${sourcedPrices}/${pricedLines}`}
          note="Priced BOQ lines carrying source and date" />
      </StatGrid>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
        <div id="intelligence-sources" className="scroll-mt-3">
          <h3 className="text-sm font-bold">What Intelligence can read — source references</h3>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {areas.map((a) => (
              <li key={a.label}>
                <button type="button" onClick={() => goTab(a.tab)}
                  aria-label={`${a.label}: ${a.recorded ? "recorded" : "not recorded"} — open`}
                  className="flex min-h-11 w-full items-center gap-3 py-2 text-left hover:bg-[var(--surface-2)]">
                  <span aria-hidden className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${a.recorded ? "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success-soft)]" : "border border-[var(--border-strong)] text-[var(--faint)]"}`}>
                    {a.recorded ? "✓" : "＋"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-tight">{a.label}</span>
                    <span className="block break-words text-[13px] leading-snug text-[var(--dim)]">{a.detail}</span>
                  </span>
                  <span aria-hidden className="shrink-0 font-bold text-[var(--accent-soft)]">→</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
            Answers cite these records. Where an area is empty, Intelligence names the
            gap instead of inventing a fact to fill it — and controlled actions
            (adding suggested tasks) always wait for your approval.
          </p>
        </div>

        <div id="intelligence-insights" className="scroll-mt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">AI insights — coordination flags</h3>
            <div className="flex gap-1" role="group" aria-label="Filter insights by severity">
              {(["all", "high", "medium", "low"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={severity === s} onClick={() => setSeverity(s)}
                  className={`min-h-9 rounded-md px-2.5 text-[12.5px] font-bold capitalize ${severity === s ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                  {s}
                </button>
              ))}
            </div>
          </div>
          {shownFlags.length === 0 ? (
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              {flags.length === 0
                ? "No coordination flags on the current record — model, site, checks and programme agree with each other."
                : `No ${severity}-severity flags. Switch the filter to see the rest.`}
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {shownFlags.slice(0, 5).map((f) => (
                <li key={f.key} className="rounded-md border border-[var(--border)] px-3.5 py-3">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-bold leading-snug">
                    <span className={f.severity === "high" ? "text-[var(--danger-soft)]" : f.severity === "medium" ? "text-[var(--warning-text)]" : "text-[var(--dim)]"}>
                      {f.severity.toUpperCase()}
                    </span>
                    <span>{f.title}</span>
                  </p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">{f.system} · {f.detail}</p>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => goTab("engineering")}
            className="mt-3 min-h-11 text-sm font-bold text-[var(--accent-soft)]">
            Work these in Engineering →
          </button>
        </div>
      </div>
    </ControlRoom>
  );
}

/* ---------------- 02 Site ---------------- */

export function SiteControlRoom({ data, goTab }: Props) {
  const p = data.project!;
  const site = data.site;
  const metrics = siteMetrics(site, p);
  const footprint = footprintOf(data.rooms);
  const coverage = metrics.plotArea && footprint ? (footprint / metrics.plotArea) * 100 : null;
  const categories: { id: string; label: string; value: string | null; detail: string }[] = site ? [
    { id: "boundaries", label: "Boundaries & dimensions",
      value: site.plotWidth && site.plotLength ? `${site.plotWidth} × ${site.plotLength} m` : null,
      detail: metrics.plotArea ? `Plot area ${Math.round(metrics.plotArea).toLocaleString()} m²${metrics.perimeter ? ` · perimeter ${metrics.perimeter.toFixed(0)} m` : ""}. Setbacks front ${site.setbackFront ?? "—"} m, sides ${site.setbackSide ?? "—"} m, rear ${site.setbackRear ?? "—"} m.` : "Dimensions decide the envelope, coverage and every setback check." },
    { id: "terrain", label: "Terrain & contours",
      value: site.terrain || (site.slopePct != null ? `${site.slopePct}% slope` : null),
      detail: `${site.elevation ? `Elevation: ${site.elevation}. ` : ""}${site.slopePct != null ? `Recorded slope ${site.slopePct}% drives the schematic contours on the map canvas. ` : ""}${site.soil ? `Soil: ${site.soil}.` : "Soil not recorded."}` },
    { id: "climate", label: "Climate, sunlight & wind",
      value: site.climate || site.orientation || null,
      detail: `Frontage faces ${site.orientation || "not recorded"}; prevailing wind ${site.prevailingWind || "not recorded"}${site.rainfall ? `; rainfall ${site.rainfall}` : ""}. Live Open-Meteo weather and 2015–2024 typical climate sit below, from the project's coordinates.` },
    { id: "flood", label: "Flood & drainage",
      value: site.floodRisk === "unknown" ? null : `${site.floodRisk} flood risk`,
      detail: site.drainageNotes || "Drainage notes not recorded. Flood risk is assessed from a named source — never guessed." },
    { id: "access", label: "Access & infrastructure",
      value: site.accessRoad || null,
      detail: `Utilities: ${site.utilities || "not recorded"}. Nearby: ${site.nearbyInfrastructure || "not recorded"}.` },
    { id: "planning", label: "Planning & zoning",
      value: site.zoning || null,
      detail: `${site.maxCoveragePct ? `Coverage cap ${site.maxCoveragePct}%. ` : ""}${site.maxFloors ? `Max floors ${site.maxFloors}. ` : ""}${site.planningNotes || site.constraints || "Planning notes and constraints not recorded."}` },
  ] : [];
  const [sel, setSel] = useState<string>("boundaries");
  const selected = categories.find((c) => c.id === sel) ?? categories[0];
  const recordedCats = categories.filter((c) => c.value).length;

  return (
    <ControlRoom division="site"
      title="Site intelligence — map, terrain, climate and planning in one view"
      sub="The map canvas below is the visual centre, drawn from the recorded boundary, setbacks and model footprint, with live GIS and sourced weather beside it. This scorecard shows what is assessed, what is missing, and where each answer comes from."
      features={[
        { label: "Map & layers", run: () => jump("site-map") },
        { label: "Weather & climate", run: () => jump("site-weather") },
        { label: "Feasibility", run: () => jump("site-feasibility") },
        { label: "Site analysis", run: () => jump("site-analysis") },
        { label: "Studio boundary", run: () => goTab("studio") },
      ]}>
      {!site ? (
        <NotRecorded what="Site analysis" actionLabel="Record the site" run={() => jump("site-analysis")} />
      ) : (
        <>
          <StatGrid>
            <Stat label="Plot area" value={metrics.plotArea ? `${Math.round(metrics.plotArea).toLocaleString()} m²` : "—"}
              note={site.plotWidth && site.plotLength ? `${site.plotWidth} × ${site.plotLength} m recorded boundary` : "Dimensions not recorded"} />
            <Stat label="Coverage used" value={coverage != null ? `${coverage.toFixed(0)}%` : "—"}
              note={site.maxCoveragePct ? `Cap ${site.maxCoveragePct}% · footprint ${footprint.toFixed(0)} m²` : footprint ? `Footprint ${footprint.toFixed(0)} m² · no cap recorded` : "No model footprint yet"}
              tone={coverage != null && site.maxCoveragePct != null && coverage > site.maxCoveragePct ? "text-[var(--danger-soft)]" : undefined} />
            <Stat label="Flood risk" value={site.floodRisk === "unknown" ? "Not assessed" : site.floodRisk}
              note={site.sourceName ? `Source: ${site.sourceName}${site.sourceDate ? ` · ${fmtDate(site.sourceDate)}` : ""}` : "No source named yet"}
              tone={site.floodRisk === "high" ? "text-[var(--danger-soft)]" : site.floodRisk === "medium" ? "text-[var(--warning-text)]" : undefined} />
            <Stat label="Assessment completeness" value={`${recordedCats}/${categories.length}`}
              note="Environmental categories with a recorded answer" />
          </StatGrid>

          <div className="mt-5">
            <Meter label="Environmental analysis completeness" pct={pctOf(recordedCats, categories.length)}
              right={`${recordedCats} of ${categories.length} categories recorded`} />
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Site analysis categories">
            {categories.map((c) => (
              <button key={c.id} type="button" aria-pressed={sel === c.id} onClick={() => setSel(c.id)}
                className={`min-h-10 rounded-md px-3 text-[13px] font-bold ${sel === c.id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] hover:border-[var(--accent)]"}`}>
                {c.value ? "✓ " : ""}{c.label}
              </button>
            ))}
          </div>
          {selected && (
            <div className="mt-3 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3.5" aria-live="polite">
              <p className="text-sm font-bold">{selected.label}: {selected.value ?? "Not recorded"}</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{selected.detail}</p>
              {!selected.value && (
                <button type="button" onClick={() => jump("site-analysis")}
                  className="mt-1 min-h-9 text-sm font-bold text-[var(--accent-soft)]">
                  Record it in site analysis ↓
                </button>
              )}
            </div>
          )}
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
            Satellite imagery and authority GIS feeds (cadastral boundaries, floodplain,
            surveyed contours) need a licensed or authority source and are labelled
            unavailable in the GIS panel — never faked with another tile source.
          </p>
        </>
      )}
    </ControlRoom>
  );
}

/* ---------------- 03 Studio ---------------- */

export function StudioControlRoom({ data, goTab }: Props) {
  const p = data.project!;
  const floors = useMemo(
    () => [...new Set(data.rooms.map((r) => r.floor))].sort((a, b) => a - b),
    [data.rooms],
  );
  const [floor, setFloor] = useState<number | null>(null);
  const activeFloor = floor != null && floors.includes(floor) ? floor : (floors[0] ?? 0);
  const floorRooms = data.rooms.filter((r) => r.floor === activeFloor);
  const gfa = gfaOf(data.rooms);
  const footprint = footprintOf(data.rooms);
  const drawings = data.documents.filter((d) =>
    /drawing|plan|elevation|section|sheet/i.test(`${d.category} ${d.name} ${d.docNumber}`));
  const approvedDrawings = drawings.filter((d) => d.reviewStatus === "approved").length;
  const kinds = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of data.rooms) m.set(r.kind || "space", (m.get(r.kind || "space") ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [data.rooms]);
  const sheets: { code: string; name: string; ready: boolean; note: string }[] = [
    { code: "A-001", name: "Site plan", ready: !!data.site, note: data.site ? "From the recorded boundary" : "Needs the site record" },
    ...floors.map((f) => ({
      code: `A-${101 + Math.max(0, f)}`, name: `Floor plan — ${floorName(f)}`,
      ready: true, note: `${data.rooms.filter((r) => r.floor === f).length} spaces at true scale`,
    })),
    { code: "A-110", name: "Roof plan", ready: data.rooms.length > 0, note: data.rooms.length ? "Ridge, eaves and falls from the recorded roof form" : "Needs a model first" },
    { code: "A-201–203", name: "Elevations", ready: data.rooms.length > 0, note: data.rooms.length ? "Recorded windows/doors drawn on their own face, with dimensions" : "Needs a model first" },
    { code: "A-301", name: "Section", ready: data.rooms.length > 0, note: data.rooms.length ? "Ceiling heights, furniture and person scale at the cut" : "Needs a model first" },
  ];

  return (
    <ControlRoom division="studio"
      title="Design control — canvas, sheets, layers and revisions"
      sub="2D drawing and 3D modelling share one model around the large central canvas below: floor plans, elevations, sections and site plan all derive from the same spaces, so quantities, coordination and sheets never drift apart."
      features={[
        { label: "Central canvas", run: () => jump("studio-plan") },
        { label: "Drawing sheets & PDF", run: () => jump("studio-sheets") },
        { label: "Takeoff", run: () => jump("studio-takeoff") },
        { label: "Coordinate", run: () => goTab("engineering") },
        { label: "Price in Build", run: () => goTab("build") },
      ]}>
      {data.rooms.length === 0 ? (
        <NotRecorded what="Model" actionLabel="Add the first space on the canvas" run={() => jump("studio-plan")} />
      ) : (
        <>
          <StatGrid>
            <Stat label="Gross floor area" value={`${Math.round(gfa).toLocaleString()} m²`}
              note={`${data.rooms.length} spaces · ${floors.length} level${floors.length === 1 ? "" : "s"}`} />
            <Stat label="Footprint" value={`${Math.round(footprint).toLocaleString()} m²`}
              note={data.site?.plotWidth && data.site?.plotLength
                ? `${((footprint / (data.site.plotWidth * data.site.plotLength)) * 100).toFixed(0)}% of the recorded plot`
                : "Plot dimensions not recorded in Site"} />
            <Stat label="Walls modelled" value={String(data.walls.length)}
              note={data.walls.length ? "Wall elements on the model" : "Spaces only — walls not drawn yet"} />
            <Stat label="Drawing register" value={`${approvedDrawings}/${drawings.length}`}
              note="Approved of registered drawing files" />
          </StatGrid>

          <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-bold">Sheet set — derived from the model</h3>
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {sheets.map((s) => (
                  <li key={s.code} className="flex min-h-11 items-center gap-3 py-2">
                    <span className="w-20 shrink-0 font-mono text-[12px] font-bold text-[var(--accent-soft)]">{s.code}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold leading-tight">{s.name}</span>
                      <span className="block text-[13px] leading-snug text-[var(--dim)]">{s.note}</span>
                    </span>
                    <span className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-bold ${s.ready ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success-soft)]" : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>
                      {s.ready ? "READY" : "WAITING"}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
                Printable sheets and PDF exports carry their revision and authority —
                conceptual, preliminary or approved — from the register, never chosen
                freely at export time. {p.name} exports derive from this model.
              </p>
              <button type="button" onClick={() => jump("studio-sheets")}
                className="mt-1 min-h-11 text-sm font-bold text-[var(--accent-soft)]">
                Open drawing management &amp; revisions ↓
              </button>
            </div>

            <div>
              <h3 className="text-sm font-bold">Model navigation — levels &amp; layers</h3>
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Choose a level">
                {floors.map((f) => (
                  <button key={f} type="button" aria-pressed={activeFloor === f} onClick={() => setFloor(f)}
                    className={`min-h-10 rounded-md px-3 text-[13px] font-bold ${activeFloor === f ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] hover:border-[var(--accent)]"}`}>
                    {floorName(f)}
                  </button>
                ))}
              </div>
              <ul className="mt-2 divide-y divide-[var(--border)]" aria-label={`Spaces on ${floorName(activeFloor)}`}>
                {floorRooms.slice(0, 6).map((r) => (
                  <li key={r.id} className="flex min-h-10 items-baseline justify-between gap-3 py-2 text-sm">
                    <span className="min-w-0 font-semibold">{r.name}
                      <span className="ml-2 text-[12.5px] font-medium capitalize text-[var(--dim)]">{r.kind}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-[var(--dim)]">
                      {r.width} × {r.length} m · {(r.width * r.length).toFixed(1)} m²
                    </span>
                  </li>
                ))}
              </ul>
              {floorRooms.length > 6 && (
                <p className="mt-1 text-[13px] text-[var(--dim)]">+ {floorRooms.length - 6} more spaces on this level — all on the canvas below.</p>
              )}
              <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
                Layers by kind: {kinds.map(([k, n]) => `${k} ×${n}`).join(" · ") || "none yet"}.
                Dimensions and properties are edited on the canvas; every change flags
                its downstream effects in Impact &amp; Graph.
              </p>
            </div>
          </div>
        </>
      )}
    </ControlRoom>
  );
}

/* ---------------- 04 Engineering ---------------- */

const DISCIPLINES: { id: string; label: string; systems: string[] }[] = [
  { id: "structural", label: "Structural", systems: ["structural"] },
  { id: "civil", label: "Civil", systems: ["civil", "geotechnical"] },
  { id: "electrical", label: "Electrical", systems: ["electrical"] },
  { id: "mechanical", label: "Mechanical & HVAC", systems: ["mechanical"] },
  { id: "plumbing", label: "Plumbing", systems: ["plumbing"] },
  { id: "drainage", label: "Drainage", systems: ["drainage"] },
  { id: "fire", label: "Fire protection", systems: ["fire", "safety"] },
  { id: "coordination", label: "Coordination", systems: ["systems", "facade", "utilities", "vertical_transport", "commissioning", "resilience", "operations"] },
];

export function EngineeringControlRoom({ data, goTab }: Props) {
  const [sel, setSel] = useState<string>("structural");
  const flags = coordinationFlags(data);
  const rows = DISCIPLINES.map((d) => {
    const checks = data.checks.filter((c) => d.systems.includes(c.system));
    return {
      ...d, checks,
      pass: checks.filter((c) => c.status === "pass").length,
      fail: checks.filter((c) => c.status === "fail").length,
      pending: checks.filter((c) => c.status === "pending").length,
    };
  });
  const selected = rows.find((r) => r.id === sel) ?? rows[0]!;
  const totalPass = data.checks.filter((c) => c.status === "pass").length;
  const totalFail = data.checks.filter((c) => c.status === "fail").length;
  const totalPending = data.checks.filter((c) => c.status === "pending").length;
  const decided = totalPass + totalFail;

  return (
    <ControlRoom division="engineering"
      title="Engineering control — every discipline, analysis to coordination"
      sub="Structural, civil, electrical, mechanical and HVAC, plumbing, drainage and fire protection in one matrix: validation state per discipline, calculation sheets with method and checker, and coordination flags from the live model. Preliminary sheets are never certified design."
      features={[
        { label: "Checks register", run: () => jump("engineering-checks") },
        { label: "Calculation sheets", run: () => jump("engineering-calcs") },
        { label: "BIM Explorer", run: () => jump("bim-explorer") },
        { label: "Coordination topics", run: () => jump("coordination-topics") },
        { label: "Fix in Studio", run: () => goTab("studio") },
      ]}>
      <StatGrid>
        <Stat label="Checks passed" value={String(totalPass)}
          note={decided ? `${pctOf(totalPass, decided)}% of decided checks` : "No decided checks yet"}
          tone={totalPass ? "text-[var(--success-soft)]" : undefined} />
        <Stat label="Checks failed" value={String(totalFail)}
          note={totalFail ? "Each needs a fix or a recorded decision" : "Nothing failing"}
          tone={totalFail ? "text-[var(--danger-soft)]" : undefined} />
        <Stat label="Checks pending" value={String(totalPending)}
          note={`${data.checks.length} checks on the register`} />
        <Stat label="Coordination flags" value={String(flags.length)}
          note={`${flags.filter((f) => f.severity === "high").length} high · ${data.structuralRuns.length} structural runs`}
          tone={flags.some((f) => f.severity === "high") ? "text-[var(--danger-soft)]" : undefined} />
      </StatGrid>

      <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4" role="group" aria-label="Engineering disciplines">
        {rows.map((r) => (
          <button key={r.id} type="button" aria-pressed={sel === r.id} onClick={() => setSel(r.id)}
            aria-label={`${r.label}: ${r.pass} passed, ${r.fail} failed, ${r.pending} pending`}
            className={`rounded-md border px-3.5 py-3 text-left ${sel === r.id ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_8%,var(--surface))]" : "border-[var(--border)] hover:border-[var(--accent)]"}`}>
            <span className="block text-sm font-bold leading-tight">{r.label}</span>
            <span className="mt-1 block text-[12.5px] tabular-nums text-[var(--dim)]">
              {r.checks.length === 0 ? "No checks recorded" : `${r.pass} pass · ${r.fail} fail · ${r.pending} pending`}
            </span>
            <span className="mt-2 block">
              <ProgressBar pct={r.checks.length ? pctOf(r.pass, r.checks.length) : 0}
                color={r.fail ? "var(--danger)" : "var(--success)"}
                label={`${r.label} validation: ${r.pass} of ${r.checks.length} checks passed`} />
            </span>
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3.5" aria-live="polite">
        <p className="text-sm font-bold">{selected.label} — validation detail</p>
        {selected.checks.length === 0 ? (
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            No {selected.label.toLowerCase()} checks are on the register yet, so this
            discipline shows nothing rather than a borrowed verdict.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {selected.checks.slice(0, 6).map((c) => (
              <li key={c.id} className="flex min-h-10 flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm">
                <span className={`w-16 shrink-0 text-[11.5px] font-extrabold uppercase tracking-wide ${c.status === "pass" ? "text-[var(--success-soft)]" : c.status === "fail" ? "text-[var(--danger-soft)]" : "text-[var(--dim)]"}`}>
                  {c.status === "na" ? "N/A" : c.status}
                </span>
                <span className="min-w-0 flex-1 font-semibold leading-snug">{c.title}</span>
                <span className="text-[12.5px] capitalize text-[var(--dim)]">{c.severity} severity</span>
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={() => jump("engineering-checks")}
          className="mt-1 min-h-10 text-sm font-bold text-[var(--accent-soft)]">
          Work the checks register ↓
        </button>
      </div>
    </ControlRoom>
  );
}

/* ---------------- 05 Build ---------------- */

const PROC_STAGES = ["quoted", "ordered", "in_transit", "delivered", "installed"] as const;

export function BuildControlRoom({ data, goTab }: Props) {
  const p = data.project!;
  const [view, setView] = useState<"schedule" | "budget" | "procurement" | "quality">("schedule");
  const sum = boqSummary(data);
  const priced = data.boq.filter((b) => b.rate > 0).length;
  const sourced = data.boq.filter((b) => b.rate > 0 && b.source.trim() && b.sourceDate).length;
  const progressItems = data.schedule.filter((s) => !s.milestone);
  const avgProgress = progressItems.length
    ? Math.round(progressItems.reduce((s, i) => s + i.progress, 0) / progressItems.length) : null;
  const overdueItems = data.schedule.filter((s) => s.endDate < data.today && s.progress < 100);
  const failedChecks = data.checks.filter((c) => c.status === "fail");
  const openHighTasks = data.tasks.filter((t) => t.division === "build" && !t.done && t.priority === "high");
  const variations = data.documents.filter((d) => /variation|change/i.test(`${d.category} ${d.name}`));

  return (
    <ControlRoom division="build"
      title="Delivery control — schedule, budget, quantities and procurement"
      sub="Construction operations from the real record: programme progress, BOQ against budget, committed and delivered spend, the procurement pipeline from quotation to installed, quality failures and risks — each with its visual indicator."
      features={[
        { label: "BOQ & quantities", run: () => jump("build-boq") },
        { label: "Programme", run: () => jump("build-programme") },
        { label: "Procurement & quotations", run: () => jump("build-procurement") },
        { label: "Site reporting & CDE", run: () => jump("build-cde") },
        { label: "Materials & prices", run: () => jump("material-quantity") },
      ]}>
      <StatGrid>
        <Stat label="Programme progress" value={avgProgress != null ? `${avgProgress}%` : "—"}
          note={data.schedule.length ? `${data.schedule.length} items · ${overdueItems.length} past their end date` : "No programme recorded"}
          tone={overdueItems.length ? "text-[var(--danger-soft)]" : undefined} />
        <Stat label="BOQ total" value={data.boq.length ? compactMoney(p.currency, sum.total) : "—"}
          note={p.budget != null ? `Budget ${compactMoney(p.currency, p.budget)}${sum.total > p.budget ? " — over budget" : ""}` : "Budget not set"}
          tone={p.budget != null && sum.total > p.budget ? "text-[var(--danger-soft)]" : undefined} />
        <Stat label="Committed / delivered" value={compactMoney(p.currency, sum.committed)}
          note={`${compactMoney(p.currency, sum.delivered)} delivered or installed`} />
        <Stat label="Priced from sources" value={`${sourced}/${priced}`}
          note="Priced lines with source and effective date" />
      </StatGrid>

      <div className="mt-5 flex flex-wrap gap-1.5" role="group" aria-label="Delivery control views">
        {([
          ["schedule", "Schedule"], ["budget", "Budget & quantities"],
          ["procurement", "Procurement"], ["quality", "Quality, risks & variations"],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
            className={`min-h-10 rounded-md px-3 text-[13px] font-bold ${view === id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] hover:border-[var(--accent)]"}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4" aria-live="polite">
        {view === "schedule" && (
          data.schedule.length === 0
            ? <NotRecorded what="Programme" actionLabel="Build the programme" run={() => jump("build-programme")} />
            : <div className="space-y-3">
                {[...data.schedule].sort((a, b) => a.startDate.localeCompare(b.startDate)).slice(0, 6).map((s) => (
                  <Meter key={s.id} label={`${s.milestone ? "◆ " : ""}${s.name}`}
                    pct={s.progress}
                    right={`${s.progress}% · ${fmtDate(s.startDate)} → ${fmtDate(s.endDate)}${s.endDate < data.today && s.progress < 100 ? " · overdue" : ""}`}
                    color={s.endDate < data.today && s.progress < 100 ? "var(--danger)" : s.progress >= 100 ? "var(--success)" : undefined} />
                ))}
                {data.schedule.length > 6 && <p className="text-[13px] text-[var(--dim)]">+ {data.schedule.length - 6} more programme items in the Gantt below.</p>}
              </div>
        )}
        {view === "budget" && (
          data.boq.length === 0
            ? <NotRecorded what="Bill of quantities" actionLabel="Start the BOQ" run={() => jump("build-boq")} />
            : <div className="space-y-3">
                <Meter label="BOQ against budget" pct={p.budget ? pctOf(sum.total, p.budget) : 0}
                  right={p.budget ? `${money(p.currency, sum.total)} of ${money(p.currency, p.budget)}` : `${money(p.currency, sum.total)} · budget not set`}
                  color={p.budget != null && sum.total > p.budget ? "var(--danger)" : undefined} />
                <Meter label="Committed against BOQ" pct={pctOf(sum.committed, sum.total)}
                  right={`${money(p.currency, sum.committed)} committed · ${money(p.currency, sum.quoted)} still at quotation`} />
                <Meter label="Delivered against committed" pct={pctOf(sum.delivered, sum.committed)}
                  right={`${money(p.currency, sum.delivered)} delivered or installed`} color="var(--success)" />
                <p className="text-[13px] leading-relaxed text-[var(--dim)]">
                  {data.boq.length} quantity lines across {new Set(data.boq.map((b) => b.section)).size} sections.
                  Prices come from recorded rates and quotations with source, date and
                  confidence — an AI estimate is never presented as a verified quotation.
                </p>
              </div>
        )}
        {view === "procurement" && (
          data.procurement.length === 0
            ? <NotRecorded what="Procurement" actionLabel="Record the first quotation" run={() => jump("build-procurement")} />
            : <div>
                <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Procurement pipeline">
                  {PROC_STAGES.map((stage) => {
                    const items = data.procurement.filter((o) => o.status === stage);
                    const value = items.reduce((s, o) => s + o.quantity * o.unitCost, 0);
                    return (
                      <li key={stage} className="rounded-md border border-[var(--border)] px-3 py-3">
                        <p className="text-[22px] font-extrabold leading-none tabular-nums">{items.length}</p>
                        <p className="mt-1 text-[12.5px] font-bold capitalize leading-tight">{stage.replace("_", " ")}</p>
                        <p className="mt-0.5 text-[12px] tabular-nums text-[var(--dim)]">{items.length ? compactMoney(p.currency, value) : "—"}</p>
                      </li>
                    );
                  })}
                </ol>
                <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
                  Supplier quotations move left to right — quoted, ordered, in transit,
                  delivered, installed. Nothing counts as committed before it is ordered.
                </p>
              </div>
        )}
        {view === "quality" && (
          <div className="grid items-start gap-4 lg:grid-cols-3">
            <div>
              <h3 className="text-sm font-bold">Quality</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                {failedChecks.length === 0
                  ? "No failed engineering checks on the register."
                  : `${failedChecks.length} failed check${failedChecks.length === 1 ? "" : "s"}: ${failedChecks.slice(0, 3).map((c) => c.title).join("; ")}.`}
              </p>
              <button type="button" onClick={() => goTab("engineering")} className="mt-1 min-h-10 text-sm font-bold text-[var(--accent-soft)]">
                Open Engineering →
              </button>
            </div>
            <div>
              <h3 className="text-sm font-bold">Risks</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                {openHighTasks.length === 0 && overdueItems.length === 0
                  ? "No high-priority Build tasks open and nothing past its programme end date."
                  : `${openHighTasks.length} high-priority Build task${openHighTasks.length === 1 ? "" : "s"} open; ${overdueItems.length} programme item${overdueItems.length === 1 ? "" : "s"} past end date.`}
              </p>
              <button type="button" onClick={() => jump("build-programme")} className="mt-1 min-h-10 text-sm font-bold text-[var(--accent-soft)]">
                Open the programme ↓
              </button>
            </div>
            <div>
              <h3 className="text-sm font-bold">Variations &amp; documentation</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                {variations.length === 0
                  ? `No variation records filed. ${data.documents.length} project documents are on record in the CDE.`
                  : `${variations.length} variation record${variations.length === 1 ? "" : "s"} filed, among ${data.documents.length} project documents.`}
              </p>
              <button type="button" onClick={() => jump("build-cde")} className="mt-1 min-h-10 text-sm font-bold text-[var(--accent-soft)]">
                Open site reporting &amp; CDE ↓
              </button>
            </div>
          </div>
        )}
      </div>
    </ControlRoom>
  );
}

/* ---------------- 06 Connect ---------------- */

export function ConnectControlRoom({ data, goTab, openConnect }: Props) {
  const [division, setDivision] = useState<string>("all");
  const firms = [...new Set(data.team.map((t) => t.firm).filter(Boolean))];
  const suppliers = [...new Set(data.procurement.map((o) => o.supplier).filter(Boolean))];
  const quoted = data.procurement.filter((o) => o.status === "quoted");
  const sharedDocs = data.documents.filter((d) => d.status === "shared" || d.status === "published");
  const teamDivisions = [...new Set(data.team.map((t) => t.division).filter(Boolean))];
  const shownTeam = data.team.filter((t) => division === "all" || t.division === division);

  return (
    <ControlRoom division="connect"
      title="Ecosystem control — people, firms, suppliers and marketplace"
      sub="Professional and company profiles, team collaboration, supplier discovery, manufacturer catalogues, materials and equipment, service providers and quotations — connected to this project's real team and procurement record."
      features={[
        { label: "Project team", run: () => jump("connect-team") },
        { label: "Quoted prices", run: () => jump("connect-prices") },
        { label: "Directory & marketplace", run: () => openConnect?.() },
        { label: "Partner Hub", run: () => openConnect?.() },
        { label: "Procurement", run: () => goTab("build") },
      ]}>
      <StatGrid>
        <Stat label="People on the team" value={String(data.team.length)}
          note={firms.length ? `Across ${firms.length} firm${firms.length === 1 ? "" : "s"}` : "No firms attached yet"} />
        <Stat label="Suppliers quoted" value={String(suppliers.length)}
          note={`${quoted.length} quotation${quoted.length === 1 ? "" : "s"} awaiting a decision`} />
        <Stat label="Shared documents" value={String(sharedDocs.length)}
          note={`${data.documents.length} files on the project record`} />
        <Stat label="Approvers" value={String(data.team.filter((t) => t.accessRole === "approver" || t.accessRole === "admin").length)}
          note="Team members who can approve or administer" />
      </StatGrid>

      <div className="mt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold">Team communication — who carries what</h3>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter team by division">
            {["all", ...teamDivisions].map((d) => (
              <button key={d} type="button" aria-pressed={division === d} onClick={() => setDivision(d)}
                className={`min-h-9 rounded-md px-2.5 text-[12.5px] font-bold capitalize ${division === d ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                {d === "all" ? "Everyone" : d}
              </button>
            ))}
          </div>
        </div>
        {data.team.length === 0 ? (
          <div className="mt-3">
            <NotRecorded what="Project team" actionLabel="Add the team" run={() => jump("connect-team")} />
          </div>
        ) : shownTeam.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--dim)]">Nobody is attached to {division} yet.</p>
        ) : (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {shownTeam.slice(0, 9).map((t) => (
              <li key={t.id} className="flex items-start gap-3 rounded-md border border-[var(--border)] px-3.5 py-3">
                <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-sm font-extrabold text-[var(--accent-soft)]">
                  {t.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <span className="min-w-0">
                  <span className="block break-words text-sm font-bold leading-tight">{t.name}</span>
                  <span className="block break-words text-[13px] leading-snug text-[var(--dim)]">
                    {[t.role, t.firm].filter(Boolean).join(" · ") || "Role not recorded"}
                  </span>
                  <span className="mt-0.5 block text-[12px] font-semibold capitalize text-[var(--dim)]">
                    {t.division || "project-wide"} · {t.accessRole}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
          Supplier discovery, manufacturer catalogues, materials, equipment and service
          providers live in the Directory and marketplace; quotations they send land in
          this project's procurement pipeline in Build. Verification labels stay honest —
          unverified is never shown as verified.
        </p>
        <button type="button" onClick={() => openConnect?.()}
          className="mt-1 min-h-11 text-sm font-bold text-[var(--accent-soft)]">
          Open Directory, marketplace &amp; Partner Hub →
        </button>
      </div>
    </ControlRoom>
  );
}

/* ---------------- 07 Twin ---------------- */

const CONDITIONS = ["excellent", "good", "fair", "poor"] as const;

export function TwinControlRoom({ data, goTab }: Props) {
  const p = data.project!;
  const [condition, setCondition] = useState<string>("all");
  const overdue = data.assets.filter((a) => a.nextService && a.nextService < data.today);
  const dueSoon = data.assets.filter((a) => a.nextService && a.nextService >= data.today);
  const scheduled = data.maintenance.filter((m) => m.status === "scheduled");
  const replacementTotal = data.assets.reduce((s, a) => s + (a.replacementCost ?? 0), 0);
  const conditionScore = data.assets.length
    ? Math.round(data.assets.reduce((s, a) =>
        s + ({ excellent: 100, good: 80, fair: 55, poor: 25 }[a.condition]), 0) / data.assets.length)
    : null;
  const predictive = data.assets.filter((a) =>
    a.condition === "poor" || a.condition === "fair" ||
    (a.nextService != null && a.nextService < data.today) ||
    (a.warrantyEnd != null && a.warrantyEnd < data.today));
  const shown = data.assets.filter((a) => condition === "all" || a.condition === condition);

  return (
    <ControlRoom division="twin"
      title="Operations control — assets, maintenance and building performance"
      sub="The digital twin of the handed-over building: 3D model, asset register, equipment, operational monitoring, maintenance rhythm, lifecycle and predictive maintenance — from recorded assets and service history, never pretend telemetry."
      features={[
        { label: "Asset register", run: () => jump("twin-assets") },
        { label: "3D building model", run: () => goTab("studio") },
        { label: "Documents & handover", run: () => goTab("documents") },
        { label: "Project record", run: () => goTab("record") },
      ]}>
      {data.assets.length === 0 ? (
        <NotRecorded what="Asset register" actionLabel="Register the first asset" run={() => jump("twin-assets")} />
      ) : (
        <>
          <StatGrid>
            <Stat label="Assets registered" value={String(data.assets.length)}
              note={`${new Set(data.assets.map((a) => a.system).filter(Boolean)).size} building systems`} />
            <Stat label="Building performance" value={conditionScore != null ? `${conditionScore}/100` : "—"}
              note="Condition-weighted across the register"
              tone={conditionScore != null && conditionScore < 55 ? "text-[var(--danger-soft)]" : undefined} />
            <Stat label="Maintenance overdue" value={String(overdue.length)}
              note={`${scheduled.length} service${scheduled.length === 1 ? "" : "s"} scheduled · ${dueSoon.length} with a future service date`}
              tone={overdue.length ? "text-[var(--danger-soft)]" : undefined} />
            <Stat label="Lifecycle replacement value" value={replacementTotal ? compactMoney(p.currency, replacementTotal) : "—"}
              note={replacementTotal ? "Sum of recorded replacement costs" : "Replacement costs not recorded"} />
          </StatGrid>

          <div className="mt-5 grid items-start gap-5 lg:grid-cols-2">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Asset register by condition</h3>
                <div className="flex flex-wrap gap-1" role="group" aria-label="Filter assets by condition">
                  {["all", ...CONDITIONS].map((c) => (
                    <button key={c} type="button" aria-pressed={condition === c} onClick={() => setCondition(c)}
                      className={`min-h-9 rounded-md px-2.5 text-[12.5px] font-bold capitalize ${condition === c ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              {shown.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--dim)]">No assets in {condition} condition.</p>
              ) : (
                <ul className="mt-2 divide-y divide-[var(--border)]">
                  {shown.slice(0, 6).map((a) => (
                    <li key={a.id} className="flex min-h-11 flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold leading-tight">{a.name}</span>
                        <span className="block text-[13px] leading-snug text-[var(--dim)]">
                          {[a.system, a.locationInBuilding, a.manufacturer].filter(Boolean).join(" · ") || "System not recorded"}
                        </span>
                      </span>
                      <span className={`shrink-0 text-[12px] font-extrabold uppercase tracking-wide ${a.condition === "poor" ? "text-[var(--danger-soft)]" : a.condition === "fair" ? "text-[var(--warning-text)]" : "text-[var(--success-soft)]"}`}>
                        {a.condition}
                      </span>
                      <span className="w-full text-[12.5px] tabular-nums text-[var(--dim)] sm:w-auto">
                        {a.nextService ? `Next service ${fmtDate(a.nextService)}${a.nextService < data.today ? " — overdue" : ""}` : "No service date"}
                        {a.expectedLifeYears ? ` · ${a.expectedLifeYears}-year life` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-sm font-bold">Predictive maintenance &amp; monitoring</h3>
              {predictive.length === 0 ? (
                <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
                  Nothing is flagging: no poor or fair condition, no overdue service,
                  no expired warranty on the register.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {predictive.slice(0, 5).map((a) => (
                    <li key={a.id} className="rounded-md border border-[var(--border)] px-3.5 py-3 text-sm">
                      <span className="font-bold">{a.name}</span>
                      <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--dim)]">
                        {[
                          a.condition === "poor" || a.condition === "fair" ? `${a.condition} condition` : null,
                          a.nextService && a.nextService < data.today ? `service overdue since ${fmtDate(a.nextService)}` : null,
                          a.warrantyEnd && a.warrantyEnd < data.today ? `warranty ended ${fmtDate(a.warrantyEnd)}` : null,
                        ].filter(Boolean).join(" · ")}
                        {a.replacementCost ? ` · replacement ${compactMoney(p.currency, a.replacementCost)}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
                Sensor integrations: no live sensors are connected to this twin, so
                operational readings stay source-labelled — manual, bill or named
                meter — in the monitoring panels below. Connect a meter source and
                its readings appear with their origin, never as pretend telemetry.
              </p>
              <button type="button" onClick={() => jump("twin-assets")}
                className="mt-1 min-h-11 text-sm font-bold text-[var(--accent-soft)]">
                Open the asset register &amp; maintenance ↓
              </button>
            </div>
          </div>
        </>
      )}
    </ControlRoom>
  );
}

/* ---------------- dispatcher ---------------- */

export function DivisionControlRoom({ divisionId, data, goTab, openConnect }: Props & { divisionId: string }) {
  switch (divisionId) {
    case "intelligence": return <IntelligenceControlRoom data={data} goTab={goTab} />;
    case "site": return <SiteControlRoom data={data} goTab={goTab} />;
    case "studio": return <StudioControlRoom data={data} goTab={goTab} />;
    case "engineering": return <EngineeringControlRoom data={data} goTab={goTab} />;
    case "build": return <BuildControlRoom data={data} goTab={goTab} />;
    case "connect": return <ConnectControlRoom data={data} goTab={goTab} openConnect={openConnect} />;
    case "twin": return <TwinControlRoom data={data} goTab={goTab} />;
    default: return null;
  }
}
