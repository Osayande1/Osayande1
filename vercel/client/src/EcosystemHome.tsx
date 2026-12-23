import type { ApiResponse } from "./api";
import type { api } from "./api";
import { STAGES, compactMoney, divisionById, dueLabel, fmtArea, fmtDate } from "./data";
import { boqSummary, coordinationFlags, gfaOf, siteMetrics, type Detail } from "./analysis";
import { Model3D } from "./tools";
import { AppIcon, divisionIcon } from "./AppIcons";
import { HealthChip, ProgressBar, RAG, type Rag } from "./ui";
import { TypeSchematic } from "./TypeProfile";
import { LocationWeatherCard } from "./Weather";
import { profileHeadline } from "./global";

type Dash = ApiResponse<typeof api, "getDashboard">;
type Project = Dash["projects"][number];
type Props = {
  data: Dash; selected: Project; detail: Detail | undefined; detailLoading: boolean;
  onOpenTab: (projectId: number, tab: string) => void;
  onSelectProject: (id: number) => void;
};

function moduleStatus(data: Dash, selected: Project, detail: Detail | undefined) {
  const flags = detail?.project ? coordinationFlags(detail) : [];
  const high = flags.filter((f) => f.severity === "high").length;
  const serviceOverdue = detail?.assets.filter((a) => a.nextService && a.nextService < data.today).length ?? 0;
  const briefs = detail?.notes.filter((n) => n.kind === "ai_brief").length ?? 0;
  return [
    { id: "intelligence", headline: briefs ? `${briefs} brief${briefs === 1 ? "" : "s"}` : "No brief yet", status: briefs ? "live" : "empty" },
    { id: "site", headline: detail?.site ? "Analysed" : "Not measured", status: detail?.site ? (detail.site.floodRisk === "high" ? "attention" : "live") : "empty" },
    { id: "studio", headline: selected.roomCount ? `${fmtArea(selected.gfa)} modelled` : "No model", status: selected.roomCount ? "live" : "empty" },
    { id: "engineering", headline: flags.length ? `${flags.length} flags` : "Clean", status: high || selected.failedChecks ? "attention" : selected.roomCount ? "live" : "empty" },
    { id: "build", headline: selected.boqLines ? `${compactMoney(selected.currency, selected.boqTotal)} BOQ` : "No BOQ", status: selected.budget && selected.boqTotal > selected.budget ? "attention" : selected.boqLines ? "live" : "empty" },
    { id: "connect", headline: detail?.team.length ? `${detail.team.length} on team` : `${data.directoryCount} in directory`, status: detail?.team.length || data.directoryCount ? "live" : "empty" },
    { id: "twin", headline: selected.assetCount ? `${selected.assetCount} assets` : "No assets", status: serviceOverdue ? "attention" : selected.assetCount ? "live" : "empty" },
  ] as const;
}

/** Hero project summary: identity once, stage, health, next decision. */
export function ProjectHero({ data, selected, detail, onOpenTab, onSelectProject }: Props) {
  const open = (tab: string) => onOpenTab(selected.id, tab);
  const mine = data.openItems.filter((i) => i.projectId === selected.id);
  const next = mine.find((i) => i.mine && (i.kind === "Approval" || i.kind === "Downstream review"))
    ?? mine.find((i) => i.kind === "Approval")
    ?? mine[0]
    ?? data.attention.find((a) => a.projectId === selected.id);
  const modules = moduleStatus(data, selected, detail);
  return (
    <section className="app-panel" aria-label={`Project summary: ${selected.name}`}>
      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_240px]">
        <div className="px-5 py-6 sm:px-7">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">
            Command Centre · stage {String(selected.currentStage + 1).padStart(2, "0")} {STAGES[selected.currentStage]?.name}
          </p>
          <h1 className="mt-2 text-[28px] font-bold leading-[1.12] tracking-tight sm:text-4xl">{selected.name}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
            {selected.type}
            {[selected.location, selected.jurisdiction, selected.country].filter(Boolean).length
              ? ` · ${[selected.location, selected.jurisdiction, selected.country].filter(Boolean).join(", ")}` : ""}
            {profileHeadline(selected.type, selected.profileData, selected.floors)
              ? ` · ${profileHeadline(selected.type, selected.profileData, selected.floors)}` : ""}
            {selected.targetDate ? ` · Target ${fmtDate(selected.targetDate)}` : ""}
          </p>
          <div className="mt-4 max-w-xl">
            <div className="flex justify-between text-xs font-semibold text-[var(--dim)]">
              <span>{selected.doneStages} of 14 stages done</span>
              <span>{selected.openTasks} open{selected.overdueTasks ? ` · ${selected.overdueTasks} overdue` : ""}</span>
            </div>
            <div className="mt-1.5 grid grid-cols-7 gap-1" role="img"
              aria-label={`${selected.doneStages} of 14 lifecycle stages done; current stage ${STAGES[selected.currentStage]?.name}`}>
              {STAGES.map((s, i) => (
                <span key={s.name} title={`${String(i + 1).padStart(2, "0")} ${s.name}`}
                  className={`h-1.5 rounded-full ${i < selected.doneStages ? "bg-[var(--success)]" : i === selected.currentStage ? "bg-[var(--amber)]" : "bg-[var(--surface-3)]"}`} />
              ))}
            </div>
          </div>
          <div className="mt-5 border-t border-[var(--border)] pt-4">
            <p className="text-xs font-semibold text-[var(--dim)]">Next decision</p>
            {next ? (
              <button type="button" onClick={() => open(next.division === "intelligence" && next.kind === "Target completion" ? "overview" : next.division)}
                className="mt-1 block text-left">
                <span className="block text-lg font-bold leading-snug">{next.title}</span>
                <span className="mt-0.5 block text-sm text-[var(--dim)]">
                  {next.kind} · With: {next.owner}
                  {next.date ? ` · ${fmtDate(next.date)}${next.days != null ? ` (${dueLabel(next.days).toLowerCase()})` : ""}` : " · No date set"}
                  {" · Open →"}
                </span>
              </button>
            ) : (
              <p className="mt-1 text-[15px] leading-relaxed text-[var(--dim)]">
                Nothing is waiting on a decision. {selected.health.reasons[0]}
              </p>
            )}
          </div>
          {data.projects.length > 1 && (
            <div className="mt-5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Choose the command centre project">
              <span className="mr-1 text-xs font-semibold text-[var(--dim)]">Project</span>
              {data.projects.slice(0, 8).map((p) => (
                <button key={p.id} type="button" onClick={() => onSelectProject(p.id)} aria-pressed={p.id === selected.id}
                  className={`min-h-9 rounded-full border px-3 text-[13px] font-semibold ${p.id === selected.id
                    ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--text)]"
                    : "border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]"}`}>
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </div>
        <aside className="border-t border-[var(--border)] px-5 py-6 sm:px-7 lg:border-l lg:border-t-0" aria-label="Project health">
          <p className="text-xs font-semibold text-[var(--dim)]">Health</p>
          <p className="mt-1 text-5xl font-extrabold leading-none tracking-tight" style={{ color: RAG[selected.health.rag as Rag].dot }}>
            {selected.health.score}<span className="text-lg font-bold text-[var(--dim)]"> / 100</span>
          </p>
          <div className="mt-3"><HealthChip rag={selected.health.rag as Rag} /></div>
          <div className="mt-3"><ProgressBar pct={selected.health.score} color={RAG[selected.health.rag as Rag].dot}
            label={`Project health ${selected.health.score} out of 100`} /></div>
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">{selected.health.reasons[0]}</p>
          <dl className="mt-4 space-y-1.5 border-t border-[var(--border)] pt-3 text-[13px]">
            <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Budget</dt>
              <dd className="font-semibold">{selected.budget ? compactMoney(selected.currency, selected.budget) : "Not set"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">BOQ</dt>
              <dd className="font-semibold">{selected.boqLines ? compactMoney(selected.currency, selected.boqTotal) : "Not priced"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Programme</dt>
              <dd className="font-semibold">{selected.scheduleProgress != null ? `${selected.scheduleProgress}%` : "No programme"}</dd></div>
          </dl>
          <button type="button" onClick={() => open("overview")}
            className="mt-5 min-h-11 w-full rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
            Open project
          </button>
        </aside>
      </div>
      <nav className="grid grid-cols-2 border-t border-[var(--border)] sm:grid-cols-4 xl:grid-cols-7" aria-label="Seven divisions on this project">
        {modules.map((m) => (
          <button key={m.id} type="button" onClick={() => open(m.id)}
            className="flex min-h-[64px] items-center gap-2.5 border-b border-r border-[var(--border)] px-3.5 py-2.5 text-left last:border-r-0 hover:bg-[var(--surface-2)] xl:border-b-0">
            <span className={m.status === "attention" ? "text-[var(--danger-soft)]" : m.status === "live" ? "text-[var(--accent-soft)]" : "text-[var(--dim)]"}>
              <AppIcon name={divisionIcon(m.id)} className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0">
              <span className="block break-words text-[13px] font-bold leading-tight">{divisionById(m.id).name}</span>
              <span className="block break-words text-[11px] text-[var(--dim)]">{m.headline}</span>
            </span>
            <span className={`ml-auto h-2 w-2 shrink-0 rounded-full ${m.status === "attention" ? "bg-[var(--danger)]" : m.status === "live" ? "bg-[var(--success)]" : "bg-[var(--border-strong)]"}`}
              aria-label={m.status === "attention" ? "needs attention" : m.status} />
          </button>
        ))}
      </nav>
    </section>
  );
}

/** One large model preview — the project's own geometry, fully framed. */
export function ModelPreview({ data, selected, detail, detailLoading, onOpenTab }: Props) {
  const open = (tab: string) => onOpenTab(selected.id, tab);
  const flags = detail?.project ? coordinationFlags(detail) : [];
  const highFlags = flags.filter((f) => f.severity === "high").length;
  const sum = detail?.project ? boqSummary(detail) : null;
  const metrics = detail?.project ? siteMetrics(detail.site, detail.project) : null;
  const gfa = detail ? gfaOf(detail.rooms) : selected.gfa;
  const flow = [
    { id: "site", label: "Site", value: metrics?.plotArea ? fmtArea(metrics.plotArea) : "—", detail: "place & climate" },
    { id: "studio", label: "Studio", value: gfa ? fmtArea(gfa) : "—", detail: `${selected.roomCount} spaces/components` },
    { id: "engineering", label: "Engineering", value: String(flags.length), detail: highFlags ? `${highFlags} high flags` : "flags" },
    { id: "build", label: "Build", value: selected.boqLines ? compactMoney(selected.currency, sum?.total ?? selected.boqTotal) : "—", detail: "priced BOQ" },
    { id: "build", label: "Programme", value: selected.scheduleProgress != null ? `${selected.scheduleProgress}%` : "—", detail: "programme" },
    { id: "twin", label: "Twin", value: String(selected.assetCount), detail: "assets" },
  ];
  return (
    <div className="space-y-3">
      <section className="app-panel" aria-label="Live project model">
        <div className="app-panel-head flex flex-col gap-2 px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--accent-soft)]">Live project model</p>
            <h2 className="text-lg font-bold leading-tight tracking-tight">
              {selected.roomCount ? "The model every division reads" : "Type profile — model it in Studio"}
            </h2>
          </div>
          <button type="button" onClick={() => open("studio")} className="app-tool">
            <AppIcon name="studio" className="h-4 w-4" /> Studio
          </button>
          <button type="button" onClick={() => open("engineering")} className="app-tool">
            <AppIcon name="engineering" className="h-4 w-4" /> Coordinate
          </button>
          <button type="button" onClick={() => open("system")} className="app-tool">
            <AppIcon name="inspector" className="h-4 w-4" /> Impact &amp; Graph
          </button>
        </div>
        <div className="p-2.5 sm:p-3">
          {selected.roomCount ? (
            <Model3D rooms={detail?.rooms ?? []} interactive
              status={detailLoading ? "LOADING PROJECT RECORD" : `${selected.roomCount} SPACES/COMPONENTS · ${gfa ? `${fmtArea(gfa).toUpperCase()} MODELLED` : "NO AREA"}`}
              height="h-[380px] sm:h-[480px] xl:h-[560px]"
              label={`Interactive 3D model of ${selected.name}`}
              onSelect={() => open("studio")} />
          ) : (
            <div className="model-viewport">
              <TypeSchematic project={selected} className="block h-[380px] w-full sm:h-[480px] xl:h-[560px]" />
              <p className="border-t border-[var(--border)] px-4 py-3 text-sm leading-relaxed text-[var(--dim)]">
                {profileHeadline(selected.type, selected.profileData, selected.floors) || "Type profile not recorded yet."}
                {" Model spaces, spans or alignment in Studio and the interactive 3D model appears here, complete and to scale."}
              </p>
            </div>
          )}
          <div className="mt-2.5 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] lg:grid-cols-6"
            aria-label="How a change moves through the ecosystem">
            {flow.map((f, i) => (
              <button key={`${f.label}-${i}`} type="button" onClick={() => open(f.id)}
                className="bg-[var(--surface-2)] px-3 py-2.5 text-left hover:bg-[var(--surface)]">
                <span className="block text-[11px] font-semibold text-[var(--dim)]">{f.label}</span>
                <span className={`mt-0.5 block break-words text-sm font-bold ${f.label === "Engineering" && highFlags ? "text-[var(--danger-soft)]" : ""}`}>{f.value}</span>
                <span className="block break-words text-[11px] text-[var(--dim)]">{f.detail}</span>
              </button>
            ))}
          </div>
        </div>
      </section>
      <LocationWeatherCard projectId={selected.id} onOpenSite={() => open("site")} />
      <p className="sr-only">{data.projects.length} projects in this workspace.</p>
    </div>
  );
}

export function EcosystemHome(props: Props) {
  return (
    <div className="space-y-3">
      <ProjectHero {...props} />
      <ModelPreview {...props} />
    </div>
  );
}
