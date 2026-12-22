import type { ApiResponse } from "./api";
import type { api } from "./api";
import { STAGES, compactMoney, divisionById, fmtDate } from "./data";
import { boqSummary, coordinationFlags, gfaOf, siteMetrics, type Detail } from "./analysis";
import { Model3D } from "./tools";
import { AppIcon, divisionIcon } from "./AppIcons";
import { HealthChip, ProgressBar, RAG, type Rag } from "./ui";
import { SystemSummary, useProjectSystem } from "./System";
import { ProjectCover } from "./covers";
import { TypeSchematic } from "./TypeProfile";
import { LocationWeatherCard } from "./Weather";
import { profileHeadline } from "./global";

type Dash = ApiResponse<typeof api, "getDashboard">;
type Project = Dash["projects"][number];

type ModuleMetric = {
  id: string;
  headline: string;
  detail: string;
  status: "live" | "attention" | "empty";
};

export function EcosystemHome({ data, selected, detail, detailLoading, onOpenTab, onSelectProject }: {
  data: Dash;
  selected: Project;
  detail: Detail | undefined;
  detailLoading: boolean;
  onOpenTab: (projectId: number, tab: string) => void;
  onSelectProject: (id: number) => void;
}) {
  const open = (tab: string) => onOpenTab(selected.id, tab);
  const system = useProjectSystem(selected.id);
  const flags = detail?.project ? coordinationFlags(detail) : [];
  const highFlags = flags.filter((f) => f.severity === "high").length;
  const sum = detail?.project ? boqSummary(detail) : null;
  const metrics = detail?.project ? siteMetrics(detail.site, detail.project) : null;
  const gfa = detail ? gfaOf(detail.rooms) : selected.gfa;
  const programme = selected.scheduleProgress;
  const briefs = detail?.notes.filter((n) => n.kind === "ai_brief").length ?? 0;
  const checksPassed = detail?.checks.filter((c) => c.status === "pass").length ?? 0;
  const checksApplicable = detail?.checks.filter((c) => c.status !== "na").length ?? 0;
  const serviceOverdue = detail?.assets.filter((a) => a.nextService && a.nextService < data.today).length ?? 0;
  const openByDivision = new Map(data.divisionStats.map((d) => [d.division, d]));

  const modules: ModuleMetric[] = [
    {
      id: "intelligence",
      headline: briefs ? `${briefs} brief${briefs === 1 ? "" : "s"} written` : "No brief yet",
      detail: `${openByDivision.get("intelligence")?.open ?? 0} open tasks · agents read this record`,
      status: briefs ? "live" : "empty",
    },
    {
      id: "site",
      headline: detail?.site?.plotLength && detail.site.plotWidth
        ? `${detail.site.plotWidth} × ${detail.site.plotLength} m place/corridor`
        : metrics?.plotArea ? `${metrics.plotArea.toFixed(0)} m² recorded` : "Site not measured",
      detail: detail?.site
        ? `${detail.site.floodRisk} flood risk · ${detail.site.zoning || "zoning not recorded"}`
        : "Place, coordinates, weather/climate and constraints unlock the model",
      status: detail?.site ? (detail.site.floodRisk === "high" ? "attention" : "live") : "empty",
    },
    {
      id: "studio",
      headline: selected.roomCount ? `${gfa.toFixed(0)} m² modelled` : "No project model",
      detail: selected.roomCount
        ? `${selected.roomCount} spaces/components · takeoff feeds Build`
        : "Model spaces, spans or alignment at true scale",
      status: selected.roomCount ? "live" : "empty",
    },
    {
      id: "engineering",
      headline: flags.length ? `${flags.length} coordination flag${flags.length === 1 ? "" : "s"}` : "Coordination clean",
      detail: checksApplicable ? `${checksPassed}/${checksApplicable} checks passed` : "Checks register is empty",
      status: highFlags || selected.failedChecks ? "attention" : selected.roomCount ? "live" : "empty",
    },
    {
      id: "build",
      headline: selected.boqLines ? `${compactMoney(selected.currency, selected.boqTotal)} BOQ` : "No BOQ yet",
      detail: `${programme != null ? `Programme ${programme}%` : "No programme"} · ${compactMoney(selected.currency, selected.committed)} committed`,
      status: selected.budget && selected.boqTotal > selected.budget ? "attention" : selected.boqLines ? "live" : "empty",
    },
    {
      id: "connect",
      headline: detail?.team.length ? `${detail.team.length} on the team` : `${data.directoryCount} in directory`,
      detail: `${data.productCount} priced material${data.productCount === 1 ? "" : "s"} from your quotations`,
      status: detail?.team.length || data.directoryCount ? "live" : "empty",
    },
    {
      id: "twin",
      headline: selected.assetCount ? `${selected.assetCount} assets tracked` : "No assets yet",
      detail: serviceOverdue ? `${serviceOverdue} service${serviceOverdue === 1 ? "" : "s"} overdue` : "Warranties, meters and maintenance",
      status: serviceOverdue ? "attention" : selected.assetCount ? "live" : "empty",
    },
  ];

  const flow: { id: string; label: string; value: string; detail: string }[] = [
    { id: "site", label: "Site", value: metrics?.plotArea ? `${metrics.plotArea.toFixed(0)} m²` : "—", detail: "place, climate & constraints" },
    { id: "studio", label: "Studio", value: gfa ? `${gfa.toFixed(0)} m²` : "—", detail: `${selected.roomCount} spaces/components` },
    { id: "engineering", label: "Engineering", value: String(flags.length), detail: highFlags ? `${highFlags} high flags` : "flags" },
    { id: "build", label: "Build", value: selected.boqLines ? compactMoney(selected.currency, selected.boqTotal) : "—", detail: "priced BOQ" },
    { id: "build", label: "Programme", value: programme != null ? `${programme}%` : "—", detail: "programme" },
    { id: "twin", label: "Twin", value: String(selected.assetCount), detail: "assets" },
  ];

  return (
    <div className="space-y-3">
      <SystemSummary projectId={selected.id} goTab={open} />
      {data.projects.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Choose the ecosystem project">
          {data.projects.map((p) => (
            <button key={p.id} type="button" onClick={() => onSelectProject(p.id)} aria-pressed={p.id === selected.id}
              className={`min-h-10 shrink-0 rounded-md border px-3 text-sm font-bold ${p.id === selected.id ? "border-[#dcb87a] bg-[#c19a5b]/16 text-[#f7e3c0]" : "border-white/12 bg-white/[0.035] text-slate-300"}`}>
              {p.name}
            </button>
          ))}
        </div>
      )}

      <section aria-label="Project Intelligence — all active projects">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2 px-1">
          <div>
            <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">PROJECT INTELLIGENCE</p>
            <h2 className="text-lg font-bold tracking-tight">Your operation at a glance — tap a project to enter it</h2>
          </div>
          <p className="font-mono text-[9px] tracking-wide text-slate-500">
            {data.projects.filter((x) => x.status === "active").length} ACTIVE · {data.projects.length} TOTAL
          </p>
        </div>
        <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {data.projects.slice(0, 6).map((proj) => (
            <li key={proj.id}>
              <button type="button" onClick={() => { onSelectProject(proj.id); onOpenTab(proj.id, "overview"); }}
                className={`app-panel block w-full overflow-hidden text-left transition-colors hover:border-[#2fb6d9]/70 ${proj.id === selected.id ? "border-[#dcb87a]/70" : ""}`}>
                <ProjectCover project={proj} className="h-28" />
                <span className="block px-3.5 py-3">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate font-bold leading-tight">{proj.name}</span>
                      <span className="block truncate text-xs text-slate-400">
                        {[proj.location, proj.jurisdiction, proj.country].filter(Boolean).join(", ") || proj.type}
                        {profileHeadline(proj.type, proj.profileData, proj.floors) ? ` · ${profileHeadline(proj.type, proj.profileData, proj.floors)}` : ""}
                      </span>
                    </span>
                    <HealthChip rag={proj.health.rag as Rag} score={proj.health.score} />
                  </span>
                  <span className="mt-2 block font-mono text-[9px] font-bold tracking-wide text-[#f2c14e]">
                    {String(proj.currentStage + 1).padStart(2, "0")} · {STAGES[proj.currentStage]?.name.toUpperCase()}
                    {proj.pendingImpacts ? ` · ${proj.pendingImpacts} REVIEWS PENDING` : ""}
                    {proj.overdueTasks ? ` · ${proj.overdueTasks} OVERDUE` : ""}
                  </span>
                  <span className="mt-1 block truncate text-xs text-slate-500">{proj.health.reasons[0]}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <LocationWeatherCard projectId={selected.id} onOpenSite={() => open("site")} />

      <section className="grid items-stretch gap-3 xl:grid-cols-[292px_minmax(0,1fr)_318px]" aria-label="Connected project ecosystem">
        {/* Project tree + lifecycle */}
        <aside className="app-panel order-2 flex flex-col xl:order-1">
          <div className="app-panel-head px-4 py-3">
            <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">PROJECT TREE</p>
            <button type="button" onClick={() => open("overview")} className="mt-1 block text-left">
              <span className="block text-lg font-bold leading-tight tracking-tight">{selected.name}</span>
              <span className="mt-0.5 block text-xs leading-snug text-slate-400">
                {selected.type}
                {[selected.location, selected.jurisdiction, selected.country].filter(Boolean).length
                  ? ` · ${[selected.location, selected.jurisdiction, selected.country].filter(Boolean).join(", ")}` : ""}
                {profileHeadline(selected.type, selected.profileData, selected.floors) ? ` · ${profileHeadline(selected.type, selected.profileData, selected.floors)}` : ""}
              </span>
            </button>
          </div>

          <div className="px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[9px] font-bold tracking-[0.18em] text-slate-500">LIFECYCLE</p>
              <p className="font-mono text-[10px] font-bold text-[#dcb87a]">
                {String(selected.currentStage + 1).padStart(2, "0")} · {STAGES[selected.currentStage]?.name.toUpperCase()}
              </p>
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1" role="img"
              aria-label={`${selected.doneStages} of 14 lifecycle stages done; current stage ${STAGES[selected.currentStage]?.name}`}>
              {STAGES.map((s, i) => (
                <span key={s.name} title={`${String(i + 1).padStart(2, "0")} ${s.name}`}
                  className={`h-2 rounded-sm ${i < selected.doneStages ? "bg-emerald-400" : i === selected.currentStage ? "bg-[#e8a13a] shadow-[0_0_10px_rgba(232,161,58,0.55)]" : "bg-white/10"}`} />
              ))}
            </div>
            <div className="mt-2 flex justify-between font-mono text-[9px] text-slate-500">
              <span>{selected.doneStages}/14 DONE</span>
              <span>{selected.targetDate ? `TARGET ${fmtDate(selected.targetDate).toUpperCase()}` : "NO TARGET DATE"}</span>
            </div>
            <ol className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1" aria-label="Lifecycle stages with evidence">
              {(system.data?.lifecycle ?? STAGES.map((stage, i) => ({
                stage: i, name: stage.name,
                status: i < selected.doneStages ? "done" as const : i === selected.currentStage ? "in_progress" as const : "not_started" as const,
                evidence: "", blocker: null, tab: "overview",
              }))).map((stage) => (
                <li key={stage.stage}>
                  <button type="button" onClick={() => open(stage.tab)}
                    title={stage.evidence || stage.name}
                    className="flex min-h-8 w-full items-center gap-1.5 rounded px-1 py-0.5 text-left hover:bg-white/[0.045]">
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[8px] font-bold ${
                      stage.status === "done" ? "bg-emerald-400 text-[#052e22]"
                      : stage.status === "in_progress" ? "bg-[#e8a13a] text-[#2a1a02]"
                      : "border border-white/15 text-slate-500"}`}>
                      {stage.status === "done" ? "✓" : stage.stage + 1}
                    </span>
                    <span className={`min-w-0 flex-1 truncate text-[11px] ${stage.status === "in_progress" ? "font-bold text-slate-100" : "text-slate-400"}`}>
                      {stage.name}
                    </span>
                    {stage.blocker && stage.status !== "not_started" && (
                      <span className={stage.status === "done" ? "text-red-300" : "text-[#e8a13a]"} aria-label={`Blocked: ${stage.blocker}`}>⚠</span>
                    )}
                  </button>
                </li>
              ))}
            </ol>
            {system.data?.lifecycle[selected.currentStage] && (
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                {STAGES[selected.currentStage]?.name}: {system.data.lifecycle[selected.currentStage]!.evidence}
                {system.data.lifecycle[selected.currentStage]!.blocker
                  ? ` — blocked by ${system.data.lifecycle[selected.currentStage]!.blocker!.toLowerCase()}.`
                  : "."}
              </p>
            )}

            <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-white/10 bg-white/10">
              <MiniStat label="Budget" value={selected.budget ? compactMoney(selected.currency, selected.budget) : "Not set"} gold />
              <MiniStat label="BOQ" value={selected.boqLines ? compactMoney(selected.currency, selected.boqTotal) : "Not priced"} />
              <MiniStat label="Model" value={selected.roomCount ? `${selected.roomCount} units` : "Empty"} />
              <MiniStat label="Documents" value={String(selected.documentCount)} />
            </dl>
          </div>

          <nav className="mt-auto border-t border-white/10 px-2 py-2" aria-label="Project modules">
            {modules.map((m) => {
              const d = divisionById(m.id);
              return (
                <button key={m.id} type="button" onClick={() => open(m.id)}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-white/[0.045]">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${m.status === "attention" ? "bg-red-500/14 text-red-300" : m.status === "live" ? "bg-[#2fb6d9]/14 text-[#7fd4ec]" : "bg-white/[0.055] text-slate-500"}`}>
                    <AppIcon name={divisionIcon(m.id)} className="h-[17px] w-[17px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-bold leading-tight">{d.name}</span>
                    <span className="block truncate text-[11px] text-slate-400">{m.headline}</span>
                  </span>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${m.status === "attention" ? "bg-red-400" : m.status === "live" ? "bg-emerald-400" : "bg-slate-600"}`}
                    aria-label={m.status} />
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Central model viewport */}
        <section className="app-panel order-1 xl:order-2" aria-label="Live project model">
          <div className="app-panel-head flex flex-wrap items-center gap-2 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">LIVE PROJECT MODEL · {selected.type.toUpperCase()} · INTELLIGENCE GRAPH</p>
              <h2 className="truncate text-lg font-bold leading-tight tracking-tight">{selected.name}</h2>
            </div>
            <HealthChip rag={selected.health.rag as Rag} score={selected.health.score} />
            <div className="flex gap-1.5">
              <button type="button" onClick={() => open("studio")} className="app-tool">
                <AppIcon name="studio" className="h-4 w-4" /> Studio
              </button>
              <button type="button" onClick={() => open("engineering")} className="app-tool">
                <AppIcon name="engineering" className="h-4 w-4" /> Coordinate
              </button>
              <button type="button" onClick={() => open("overview")} className="app-tool">
                <AppIcon name="inspector" className="h-4 w-4" /> Inspect
              </button>
            </div>
          </div>
          <div className="p-2.5 sm:p-3">
            {selected.roomCount ? (
              <Model3D
                rooms={detail?.rooms ?? []}
                interactive
                status={detailLoading ? "LOADING PROJECT RECORD" : `${selected.roomCount} SPACES/COMPONENTS · ${gfa ? `${gfa.toFixed(0)} M² MODELLED` : "NO AREA"}`}
                height="h-[390px] sm:h-[470px] xl:h-[548px]"
                label={`Interactive 3D model of ${selected.name}`}
                onSelect={() => open("studio")}
              />
            ) : (
              <div className="model-viewport">
                <TypeSchematic project={selected} className="block h-[390px] w-full sm:h-[470px] xl:h-[548px]" />
                <p className="border-t border-white/10 px-3 py-2 text-xs leading-relaxed text-slate-400">
                  {profileHeadline(selected.type, selected.profileData, selected.floors) || "Type profile not recorded yet."}
                  {" · Model spaces, spans or alignment in Studio and the interactive 3D model appears here."}
                </p>
              </div>
            )}
            <div className="mt-2.5 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-white/10 bg-white/10 lg:grid-cols-6"
              aria-label="How a change moves through the ecosystem">
              {flow.map((f, i) => (
                <button key={`${f.label}-${i}`} type="button" onClick={() => open(f.id)}
                  className="relative bg-[#0c1726] px-2.5 py-2.5 text-left hover:bg-[#12233a]">
                  <span className="block font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] text-slate-500">{f.label}</span>
                  <span className={`mt-0.5 block truncate text-sm font-bold ${f.label === "Build" ? "text-[#dcb87a]" : f.label === "Engineering" && highFlags ? "text-red-300" : "text-slate-100"}`}>
                    {f.value}
                  </span>
                  <span className="block truncate text-[10px] text-slate-500">{f.detail}</span>
                  {i < flow.length - 1 && <span className="absolute right-1 top-1/2 hidden -translate-y-1/2 text-[#2fb6d9]/70 lg:block" aria-hidden>›</span>}
                </button>
              ))}
            </div>
            <p className="mt-2 px-1 font-mono text-[9px] leading-relaxed tracking-wide text-slate-500">
              TYPE PROFILE + STUDIO GEOMETRY + WEATHER/CLIMATE → COORDINATION → QUANTITIES → BOQ → PROGRAMME → TWIN
            </p>
          </div>
        </section>

        {/* Score profile + activity */}
        <aside className="app-panel order-3 flex flex-col">
          <div className="app-panel-head px-4 py-3">
            <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#dcb87a]">ECOSYSTEM CONTROL</p>
            <div className="mt-1 flex items-end justify-between gap-3">
              <div>
                <p className="text-5xl font-extrabold leading-none tracking-tight" style={{ color: RAG[selected.health.rag as Rag].dot }}>
                  {selected.health.score}
                </p>
                <p className="mt-1 font-mono text-[9px] tracking-[0.18em] text-slate-500">PROJECT HEALTH / 100</p>
              </div>
              <HealthChip rag={selected.health.rag as Rag} />
            </div>
            <div className="mt-3"><ProgressBar pct={selected.health.score} color={RAG[selected.health.rag as Rag].dot}
              label={`Project health ${selected.health.score} out of 100`} /></div>
          </div>

          <div className="px-4 py-3">
            <ScoreRadar selected={selected} detail={detail} flags={flags} sumTotal={sum?.total ?? selected.boqTotal} />
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Record completeness and control, computed from lifecycle, model, coordination, budget,
              programme, documents and operations. Missing records lower the profile.
            </p>
          </div>

          <div className="mt-auto border-t border-white/10 px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-mono text-[9px] font-bold tracking-[0.2em] text-slate-400">RECENT ACTIVITY</h3>
              <button type="button" onClick={() => open("record")} className="min-h-8 font-mono text-[9px] font-bold text-[#7fd4ec]">
                FULL RECORD →
              </button>
            </div>
            <ActivityFeed detail={detail} loading={detailLoading} onOpen={open}
              impacts={system.data?.impacts ?? []} />
          </div>
        </aside>
      </section>



      {/* Seven live modules */}
      <section aria-label="Seven ARCHSPHERE divisions">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-2 px-1">
          <div>
            <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">ONE ECOSYSTEM · SEVEN DIVISIONS</p>
            <h2 className="text-lg font-bold tracking-tight">Every module is reading the same project record</h2>
          </div>
          <p className="font-mono text-[9px] tracking-wide text-slate-500">GREEN LIVE · RED NEEDS ATTENTION · GREY NOT STARTED</p>
        </div>
        <ul className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
          {modules.map((m) => {
            const d = divisionById(m.id);
            return (
              <li key={m.id}>
                <button type="button" onClick={() => open(m.id)}
                  className="app-panel flex min-h-[142px] w-full flex-col p-3 text-left transition-colors hover:border-[#2fb6d9]/70">
                  <span className="flex items-start justify-between gap-2">
                    <span className={`flex h-10 w-10 items-center justify-center rounded-md ${m.status === "attention" ? "bg-red-500/14 text-red-300" : m.status === "live" ? "bg-[#2fb6d9]/14 text-[#7fd4ec]" : "bg-white/[0.055] text-slate-500"}`}>
                      <AppIcon name={divisionIcon(m.id)} />
                    </span>
                    <span className="font-mono text-[9px] font-bold text-[#dcb87a]">{d.code}</span>
                  </span>
                  <span className="mt-3 block font-bold leading-tight">{d.name}</span>
                  <span className="mt-1 block text-[13px] font-semibold leading-snug text-slate-200">{m.headline}</span>
                  <span className="mt-1 block text-[11px] leading-snug text-slate-500">{m.detail}</span>
                  <span className={`mt-auto pt-2 font-mono text-[8.5px] font-bold tracking-[0.14em] ${m.status === "attention" ? "text-red-300" : m.status === "live" ? "text-emerald-300" : "text-slate-600"}`}>
                    {m.status === "attention" ? "● NEEDS ATTENTION" : m.status === "live" ? "● LIVE" : "○ NOT STARTED"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function MiniStat({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div className="bg-[#0c1726] px-2.5 py-2">
      <dt className="font-mono text-[8px] font-bold uppercase tracking-[0.14em] text-slate-500">{label}</dt>
      <dd className={`mt-0.5 truncate text-[13px] font-bold ${gold ? "text-[#dcb87a]" : "text-slate-100"}`} title={value}>{value}</dd>
    </div>
  );
}

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function ScoreRadar({ selected, detail, flags, sumTotal }: {
  selected: Project;
  detail: Detail | undefined;
  flags: ReturnType<typeof coordinationFlags>;
  sumTotal: number;
}) {
  const rooms = detail?.rooms ?? [];
  const finishShare = rooms.length ? rooms.filter((r) => r.finish.trim()).length / rooms.length : 0;
  const high = flags.filter((f) => f.severity === "high").length;
  const medium = flags.filter((f) => f.severity === "medium").length;
  const budgetScore = !selected.budget || !sumTotal
    ? 18
    : sumTotal <= selected.budget
      ? 100 - (sumTotal / selected.budget) * 22
      : Math.max(0, 100 - ((sumTotal - selected.budget) / selected.budget) * 180);
  const serviceOverdue = detail?.assets.filter((a) => a.nextService && a.nextService < (detail?.today ?? "")).length ?? 0;

  const axes: [string, number][] = [
    ["Lifecycle", clamp((selected.doneStages / 14) * 100)],
    ["Model", clamp((rooms.length ? 58 : 0) + finishShare * 24 + (selected.gfa ? 18 : 0))],
    ["Coordination", clamp(100 - high * 24 - medium * 9 - selected.failedChecks * 14)],
    ["Budget", clamp(budgetScore)],
    ["Programme", clamp((selected.scheduleProgress ?? 12) - selected.overdueTasks * 7)],
    ["Record", clamp(
      (detail?.documents.length ? 34 : 0) +
      (detail?.notes.length ? 24 : 0) +
      (detail?.team.length ? 22 : 0) +
      (detail?.site ? 20 : 0),
    )],
    ["Operations", clamp(selected.assetCount ? 82 - serviceOverdue * 24 : 10)],
  ];

  const cx = 110, cy = 96, radius = 62;
  const point = (i: number, value: number): [number, number] => {
    const a = -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
    return [cx + Math.cos(a) * radius * (value / 100), cy + Math.sin(a) * radius * (value / 100)];
  };
  const ring = (value: number) => axes.map((_, i) => point(i, value).join(",")).join(" ");
  const shape = axes.map(([, v], i) => point(i, v).join(",")).join(" ");

  return (
    <div>
      <svg viewBox="0 0 220 192" className="mx-auto w-full max-w-[290px]" role="img"
        aria-label={`Control profile: ${axes.map(([k, v]) => `${k} ${v}`).join(", ")}`}>
        {[25, 50, 75, 100].map((v) => (
          <polygon key={v} points={ring(v)} fill="none" stroke="rgba(145,166,188,0.18)" strokeWidth="1" />
        ))}
        {axes.map(([label], i) => {
          const [x, y] = point(i, 100);
          const [lx, ly] = point(i, 124);
          return (
            <g key={label}>
              <line x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(145,166,188,0.16)" />
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle"
                fill="#91a6bc" fontSize="8.5" fontFamily="IBM Plex Mono, monospace" fontWeight="700">
                {label.toUpperCase()}
              </text>
            </g>
          );
        })}
        <polygon points={shape} fill="rgba(47,182,217,0.2)" stroke="#2fb6d9" strokeWidth="2"
          strokeLinejoin="round" style={{ filter: "drop-shadow(0 0 7px rgba(47,182,217,0.45))" }} />
        {axes.map(([, v], i) => {
          const [x, y] = point(i, v);
          return <circle key={i} cx={x} cy={y} r="3" fill={v < 40 ? "#f87171" : v < 70 ? "#e8a13a" : "#34d399"} stroke="#07111e" strokeWidth="1.4" />;
        })}
      </svg>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1">
        {axes.map(([label, value]) => (
          <li key={label} className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-400">{label}</span>
            <span className={`font-mono font-bold ${value < 40 ? "text-red-300" : value < 70 ? "text-[#f2c14e]" : "text-emerald-300"}`}>{value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ActivityFeed({ detail, loading, onOpen, impacts }: {
  detail: Detail | undefined;
  loading: boolean;
  onOpen: (tab: string) => void;
  impacts: { id: number; title: string; actor: string; createdAt: string;
    items: { state: string }[] }[];
}) {
  if (loading && !detail) return <p className="py-3 text-sm text-slate-500">Reading the project record…</p>;
  if (!detail?.project) return <p className="py-3 text-sm text-slate-500">Activity appears as work is recorded.</p>;

  const items = [
    ...impacts.map((e) => ({
      key: `impact-${e.id}`, date: e.createdAt, tab: "system",
      kind: e.items.some((i) => i.state === "needs_review") ? "Change · reviews pending" : "Change propagated",
      title: e.title,
    })),
    ...detail.notes.map((n) => ({
      key: `note-${n.id}`, date: n.createdAt, tab: n.division,
      kind: n.kind === "ai_brief" ? "Intelligence brief" : "Note", title: n.title,
    })),
    ...detail.documents.map((d) => ({
      key: `doc-${d.id}`, date: d.createdAt, tab: "documents",
      kind: "Document", title: d.name,
    })),
    ...detail.tasks.map((t) => ({
      key: `task-${t.id}`, date: t.createdAt, tab: t.division,
      kind: t.done ? "Task completed" : "Task", title: t.title,
    })),
    ...detail.maintenance.map((m) => ({
      key: `maint-${m.id}`, date: `${m.date}T12:00:00`, tab: "twin",
      kind: `Maintenance ${m.kind}`, title: detail.assets.find((a) => a.id === m.assetId)?.name ?? "Asset",
    })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);

  if (!items.length)
    return (
      <p className="py-3 text-sm leading-relaxed text-slate-500">
        No changes, notes, documents, tasks or maintenance yet. The feed fills from the record itself.
      </p>
    );

  return (
    <ul className="divide-y divide-white/8">
      {items.map((item) => (
        <li key={item.key}>
          <button type="button" onClick={() => onOpen(item.tab)} className="flex w-full gap-2.5 py-2.5 text-left">
            <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#2fb6d9]" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold leading-snug">{item.title}</span>
              <span className="block font-mono text-[9px] uppercase tracking-wide text-slate-500">
                {item.kind} · {new Date(item.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
