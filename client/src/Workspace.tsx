import { Suspense, lazy, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { DIVISIONS, STAGES, compactMoney, daysFrom, divisionById, dueLabel, fmtDate, money, starterTasksForType } from "./data";
import { boqSummary, coordinationFlags, gfaOf, type Detail } from "./analysis";
import { HealthChip, Notes, Stats, Tasks, errMsg, type Rag } from "./ui";
const ProjectForm = lazy(() => import("./ProjectForm").then((m) => ({ default: m.ProjectForm })));
const IntelligenceDivision = lazy(() => import("./divisions/Intelligence").then((m) => ({ default: m.IntelligenceDivision })));
const SiteDivision = lazy(() => import("./divisions/Site").then((m) => ({ default: m.SiteDivision })));
const StudioDivision = lazy(() => import("./divisions/Studio").then((m) => ({ default: m.StudioDivision })));
const EngineeringDivision = lazy(() => import("./divisions/Engineering").then((m) => ({ default: m.EngineeringDivision })));
const BuildDivision = lazy(() => import("./divisions/Build").then((m) => ({ default: m.BuildDivision })));
const TwinDivision = lazy(() => import("./divisions/Twin").then((m) => ({ default: m.TwinDivision })));
const Documents = lazy(() => import("./divisions/Documents").then((m) => ({ default: m.Documents })));
const ProjectConnect = lazy(() => import("./Connect").then((m) => ({ default: m.ProjectConnect })));
const ProjectRecordTab = lazy(() => import("./ProjectRecord").then((m) => ({ default: m.ProjectRecordTab })));
const Inspector = lazy(() => import("./Inspector").then((m) => ({ default: m.Inspector })));
const ConnectOps = lazy(() => import("./ConnectOps").then((m) => ({ default: m.ConnectOps })));
const EngineeringCalcs = lazy(() => import("./EngineeringCalcs").then((m) => ({ default: m.EngineeringCalcs })));
const BuildCommercial = lazy(() => import("./BuildCommercial").then((m) => ({ default: m.BuildCommercial })));
const TwinOps = lazy(() => import("./TwinOps").then((m) => ({ default: m.TwinOps })));
const ReportsPanel = lazy(() => import("./Reports").then((m) => ({ default: m.ReportsPanel })));
const StudioDrawings = lazy(() => import("./StudioDrawings").then((m) => ({ default: m.StudioDrawings })));
const SiteEnvironment = lazy(() => import("./SiteEnvironment").then((m) => ({ default: m.SiteEnvironment })));
import { Model3D } from "./tools";
import { SystemSummary, SystemTab, useProjectSystem } from "./System";
import { ConnectedTab, SubmittalsPanel } from "./Connected";
import { ProjectCover } from "./covers";
import { AppIcon, divisionIcon, type AppIconName } from "./AppIcons";
import { TypeProfilePanel, TypeSchematic } from "./TypeProfile";
import { LocationWeatherCard, WeatherPanel, WeatherStrip } from "./Weather";
import { profileHeadline } from "./global";

function TabLoading() {
  return <div className="app-panel mt-3 px-5 py-8" role="status"><p className="font-mono text-[10px] tracking-[0.22em] text-[#7fd4ec]">LOADING DIVISION</p><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full w-1/3 animate-pulse rounded-full bg-[#2fb6d9]" /></div></div>;
}

export function Workspace({ projectId, tab, onTabChange, onBack, openConnect }: {
  projectId: number; tab: string; onTabChange: (t: string) => void;
  onBack: () => void; openConnect: () => void;
}) {
  const queryClient = useQueryClient();
  const setTab = onTabChange;
  const [inspector, setInspector] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const detail = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => api.getProject({ id: projectId }),
  });
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["project", projectId] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["system", projectId] });
    queryClient.invalidateQueries({ queryKey: ["record", projectId] });
  };
  const system = useProjectSystem(projectId);
  const [deleteError, setDeleteError] = useState("");
  const deleteProject = useMutation({
    mutationFn: () => api.deleteProject({ id: projectId }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["dashboard"] }); onBack(); },
    onError: (e) => setDeleteError(errMsg(e, "Couldn't delete this project. Check your connection and try again — nothing was deleted.")),
  });

  if (detail.isPending)
    return (
      <div className="mx-auto max-w-6xl px-3 py-10 sm:px-4" role="status">
        <div className="app-panel px-5 py-8">
          <p className="font-mono text-[10px] tracking-[0.22em] text-[#7fd4ec]">PROJECT WORKSPACE</p>
          <p className="mt-2 text-xl font-bold tracking-tight">Loading the model, money and record…</p>
        </div>
      </div>
    );
  if (detail.isError) {
    return (
      <div className="mx-auto max-w-6xl px-3 py-10 sm:px-4">
        <div className="app-panel px-5 py-8" role="alert">
          <p className="font-bold">Couldn't load this project.</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            The project may still be there — the connection or server didn't answer. Nothing was changed.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={detail.isFetching} onClick={() => void detail.refetch()}
              className="min-h-11 rounded-md bg-[#c19a5b] px-5 text-sm font-bold text-[#221806] disabled:opacity-60">
              {detail.isFetching ? "Retrying…" : "Retry"}
            </button>
            <button type="button" onClick={onBack} className="app-tool min-h-11">← Back to projects</button>
          </div>
        </div>
      </div>
    );
  }
  const data = detail.data;
  if (!data?.project) {
    return (
      <div className="mx-auto max-w-6xl px-3 py-10 sm:px-4">
        <div className="app-panel px-5 py-8">
          <p className="font-bold">This project no longer exists.</p>
          <button type="button" onClick={onBack} className="app-tool mt-4">← Back to projects</button>
        </div>
      </div>
    );
  }
  const p = data.project;
  const done = data.stages.filter((s) => s.status === "done").length;
  const current = data.stages.find((s) => s.status === "in_progress") ?? data.stages.find((s) => s.status !== "done");
  const sum = boqSummary(data);
  const openTasks = data.tasks.filter((t) => !t.done);
  const overdue = openTasks.filter((t) => t.dueDate && t.dueDate < data.today).length;
  const flags = coordinationFlags(data);
  const goTab = (t: string) => {
    setTab(t);
    requestAnimationFrame(() => document.getElementById("app-scroll")?.scrollTo({ top: 0, behavior: "smooth" }));
  };

  const badges: Record<string, number> = {
    engineering: flags.filter((f) => f.severity === "high").length,
    twin: data.assets.filter((a) => a.nextService && a.nextService < data.today).length,
  };

  return (
    <div className="mx-auto max-w-6xl px-3 pb-8 pt-3 sm:px-4">
      <header className="app-ribbon px-4 py-3">
        <div className="flex flex-wrap items-start gap-3">
          <button type="button" onClick={onBack} aria-label="Back to projects"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-white/15 text-lg text-slate-200 hover:border-[#2fb6d9]">
            ←
          </button>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 font-mono text-[9px] font-bold tracking-[0.18em] text-slate-500">
              PROJECT {String(p.id).padStart(3, "0")} · {p.type.toUpperCase()} · {p.currency}
              {p.status !== "active" && <span className="text-[#f2c14e]">{p.status.replace("_", " ").toUpperCase()}</span>}
            </p>
            <h1 className="mt-0.5 flex flex-wrap items-center gap-2.5 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
              {p.name}
              {data.health && <HealthChip rag={data.health.rag as Rag} score={data.health.score} />}
            </h1>
            <p className="mt-0.5 truncate text-sm text-slate-400">
              {[p.location, p.jurisdiction, p.country].filter(Boolean).join(", ") || "Location not set"}
              {p.countryCode ? ` (${p.countryCode})` : ""}
              {profileHeadline(p.type, p.profileData, p.floors) ? ` · ${profileHeadline(p.type, p.profileData, p.floors)}` : ""}
              {p.client ? ` · Client: ${p.client}` : ""}
              {p.targetDate ? ` · Target ${fmtDate(p.targetDate)} (${dueLabel(daysFrom(data.today, p.targetDate)).toLowerCase()})` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setInspector(true)}
              className="flex min-h-11 items-center gap-2 rounded-md border border-[#c19a5b]/70 bg-[#c19a5b]/14 px-3.5 text-sm font-bold text-[#f7e3c0] hover:bg-[#c19a5b]/22">
              <AppIcon name="inspector" className="h-4 w-4" /> Inspector
            </button>
            <button type="button" onClick={() => setEditing((e) => !e)} className="app-tool min-h-11">
              {editing ? "Close editor" : "Edit details"}
            </button>
            <button type="button" onClick={() => setConfirmDelete(true)}
              className="min-h-11 rounded-md border border-red-400/45 px-3.5 text-sm font-bold text-red-300 hover:bg-red-500/10">
              Delete
            </button>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-7 gap-1" role="img" aria-label={`${done} of 14 lifecycle stages done`}>
          {STAGES.map((stage, i) => {
            const status = data.stages.find((x) => x.stage === i)?.status ?? "not_started";
            return (
              <span key={stage.name} title={`${String(i + 1).padStart(2, "0")} ${stage.name}`}
                className={`h-1.5 rounded-full ${status === "done" ? "bg-emerald-400" : status === "in_progress" ? "bg-[#e8a13a] shadow-[0_0_10px_rgba(232,161,58,0.55)]" : "bg-white/10"}`} />
            );
          })}
        </div>
      </header>

      <div className="app-panel mt-3 overflow-hidden">
        <ProjectCover project={p} className="h-32 sm:h-40" />
      </div>

      {confirmDelete && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md border border-red-400/50 bg-red-500/10 px-4 py-3 text-sm" role="alert">
          <p className="min-w-0 flex-1 font-medium">Delete “{p.name}” with its model, costs, programme, documents and everything else? This can't be undone.</p>
          <button type="button" disabled={deleteProject.isPending} onClick={() => deleteProject.mutate()} className="min-h-11 rounded-md bg-red-600 px-4 font-bold text-white">
            Yes, delete it
          </button>
          <button type="button" onClick={() => setConfirmDelete(false)} className="app-tool min-h-11">
            Keep it
          </button>
          {deleteError && <p role="alert" className="w-full text-sm font-semibold text-red-300">{deleteError}</p>}
        </div>
      )}

      {editing && (
        <section className="app-panel mt-3">
          <div className="app-panel-head px-4 py-3">
            <p className="font-mono text-[9px] font-bold tracking-[0.2em] text-[#dcb87a]">PROJECT FOUNDATION</p>
            <h2 className="font-bold tracking-tight">Edit project details</h2>
          </div>
          <div className="p-4">
            <Suspense fallback={<TabLoading />}><ProjectForm existing={p} onDone={() => { setEditing(false); invalidate(); }} onCancel={() => setEditing(false)} /></Suspense>
          </div>
        </section>
      )}

      <div className="mt-3">
        <Stats items={[
          ["Current stage", current ? STAGES[current.stage]!.name : "Complete", `${done} / 14 stages done`],
          ["Budget", p.budget != null ? compactMoney(p.currency, p.budget) : "Not set",
            data.boq.length ? `BOQ ${compactMoney(p.currency, sum.total)}${p.budget ? ` · ${((sum.total / p.budget) * 100).toFixed(0)}%` : ""}` : "No BOQ yet"],
          ["Type profile", profileHeadline(p.type, p.profileData, p.floors) || "Not recorded",
            data.rooms.length ? `${data.rooms.length} spaces/components · ${gfaOf(data.rooms).toFixed(0)} m² modelled` : "Model it in Studio"],
          ["Open tasks", String(openTasks.length), overdue ? `${overdue} overdue` : data.schedule.length ? `Programme ${Math.round(data.schedule.reduce((s, i) => s + i.progress, 0) / data.schedule.length)}%` : undefined],
        ]} />
      </div>

      <nav className="app-ribbon mt-3 grid grid-cols-2 gap-1 p-1.5 sm:flex sm:flex-wrap" aria-label="Workspace divisions">
        <TabButton active={tab === "overview"} onClick={() => goTab("overview")} label="Overview" icon="home" />
        <TabButton active={tab === "record"} onClick={() => goTab("record")} label="Record" icon="record" />
        {DIVISIONS.map((d) => (
          <TabButton key={d.id} active={tab === d.id} onClick={() => goTab(d.id)}
            label={d.name} code={d.code} icon={divisionIcon(d.id)}
            badge={badges[d.id] || openTasks.filter((t) => t.division === d.id).length || undefined}
            alert={!!badges[d.id]} />
        ))}
        <TabButton active={tab === "documents"} onClick={() => goTab("documents")} label="Documents" icon="documents"
          badge={data.documents.length || undefined} />
        <TabButton active={tab === "connected"} onClick={() => goTab("connected")} label="Connected" icon="twin" />
        <TabButton active={tab === "system"} onClick={() => goTab("system")} label="Impact & Graph" icon="inspector"
          badge={system.data?.pendingImpacts || undefined} alert={!!system.data?.pendingImpacts} />
      </nav>

      <Suspense fallback={<TabLoading />}>
      {tab === "overview" && <Overview data={data} invalidate={invalidate} goTab={goTab} />}
      {tab === "connected" && <ConnectedTab data={data} invalidate={invalidate} goTab={goTab} />}
      {tab === "system" && <SystemTab projectId={projectId} invalidate={invalidate} goTab={goTab} />}
      {tab === "record" && <ProjectRecordTab data={data} invalidate={invalidate} goTab={goTab} />}
      {inspector && <Inspector data={data} invalidate={invalidate} goTab={goTab} onClose={() => setInspector(false)} />}
      {tab === "documents" && (
        <section className="mt-3"><Documents data={data} invalidate={invalidate} /></section>
      )}
      {DIVISIONS.some((d) => d.id === tab) && (
        <DivisionPanel key={tab} divisionId={tab} data={data} invalidate={invalidate} goTab={goTab} openConnect={openConnect} onInspector={() => setInspector(true)} />
      )}
      </Suspense>
    </div>
  );
}

function TabButton({ active, onClick, label, code, icon, badge, alert }: {
  active: boolean; onClick: () => void; label: string; code?: string; icon: AppIconName;
  badge?: number; alert?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`relative flex min-h-11 items-center justify-center gap-2 rounded-md px-3 text-sm font-bold transition-colors sm:justify-start ${
        active
          ? "bg-[#2fb6d9]/18 text-white shadow-[inset_0_-2px_0_#dcb87a]"
          : "text-slate-400 hover:bg-white/[0.055] hover:text-white"
      }`}>
      <span className={active ? "text-[#7fd4ec]" : "text-slate-500"}>
        <AppIcon name={icon} className="h-[18px] w-[18px]" />
      </span>
      <span className="truncate">{label}</span>
      {code && <span className={`hidden font-mono text-[8px] xl:inline ${active ? "text-[#dcb87a]" : "text-slate-600"}`}>{code}</span>}
      {badge ? (
        <span className={`rounded-full px-1.5 py-px font-mono text-[10px] font-bold ${alert ? "bg-red-500 text-white" : "bg-[#e8a13a] text-[#2a1a02]"}`}>
          {badge}
        </span>
      ) : null}
    </button>
  );
}

type RibbonTool = {
  label: string;
  icon: AppIconName;
  action: () => void;
};

function DivisionPanel({ divisionId, data, invalidate, goTab, openConnect, onInspector }: {
  divisionId: string; data: Detail; invalidate: () => void;
  goTab: (t: string) => void; openConnect: () => void; onInspector: () => void;
}) {
  const d = divisionById(divisionId);
  const jump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" });
  };
  const tools: RibbonTool[] = (() => {
    switch (divisionId) {
      case "intelligence": return [
        { label: "Agents", icon: "intelligence", action: () => jump("intelligence-agents") },
        { label: "Site facts", icon: "site", action: () => goTab("site") },
        { label: "Model", icon: "studio", action: () => goTab("studio") },
        { label: "Costs", icon: "money", action: () => goTab("build") },
        { label: "Inspector", icon: "inspector", action: onInspector },
      ];
      case "site": return [
        { label: "Weather & climate", icon: "site", action: () => jump("site-weather") },
        { label: "Map layers", icon: "layers", action: () => jump("site-map") },
        { label: "Feasibility", icon: "money", action: () => jump("site-feasibility") },
        { label: "Studio boundary", icon: "studio", action: () => goTab("studio") },
        { label: "Engineering", icon: "engineering", action: () => goTab("engineering") },
        { label: "Documents", icon: "documents", action: () => goTab("documents") },
      ];
      case "studio": return [
        { label: "Model / alignment", icon: "grid", action: () => jump("studio-plan") },
        { label: "Takeoff", icon: "money", action: () => jump("studio-takeoff") },
        { label: "Coordinate", icon: "engineering", action: () => goTab("engineering") },
        { label: "Price in Build", icon: "build", action: () => goTab("build") },
        { label: "Inspector", icon: "inspector", action: onInspector },
      ];
      case "engineering": return [
        { label: "BIM Explorer", icon: "grid", action: () => jump("bim-explorer") },
        { label: "Topics", icon: "alert", action: () => jump("coordination-topics") },
        { label: "Fix in Studio", icon: "studio", action: () => goTab("studio") },
        { label: "Site limits", icon: "site", action: () => goTab("site") },
        { label: "Inspector", icon: "inspector", action: onInspector },
      ];
      case "build": return [
        { label: "BOQ", icon: "money", action: () => jump("build-boq") },
        { label: "Materials", icon: "layers", action: () => jump("material-quantity") },
        { label: "Programme", icon: "schedule", action: () => jump("build-programme") },
        { label: "Procurement", icon: "connect", action: () => jump("build-procurement") },
        { label: "CDE", icon: "documents", action: () => jump("build-cde") },
      ];
      case "connect": return [
        { label: "Team", icon: "connect", action: () => jump("connect-team") },
        { label: "Quoted prices", icon: "money", action: () => jump("connect-prices") },
        { label: "Directory", icon: "projects", action: openConnect },
        { label: "Procurement", icon: "build", action: () => goTab("build") },
        { label: "Record", icon: "record", action: () => goTab("record") },
      ];
      case "twin": return [
        { label: "Assets", icon: "twin", action: () => jump("twin-assets") },
        { label: "Model", icon: "studio", action: () => goTab("studio") },
        { label: "Documents", icon: "documents", action: () => goTab("documents") },
        { label: "Inspector", icon: "inspector", action: onInspector },
        { label: "Record", icon: "record", action: () => goTab("record") },
      ];
      default: return [];
    }
  })();

  return (
    <section className="mt-3">
      <div className="app-ribbon flex flex-wrap items-center gap-3 px-4 py-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[#2fb6d9]/40 bg-[#2fb6d9]/13 text-[#7fd4ec]">
          <AppIcon name={divisionIcon(d.id)} className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#dcb87a]">{d.code} / 07 · ARCHSPHERE {d.name.toUpperCase()}</p>
          <h2 className="text-xl font-bold leading-tight tracking-tight">{d.name}</h2>
          <p className="truncate text-xs text-slate-400 sm:text-sm">{d.tagline}</p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${d.name} tools`}>
          {tools.map((tool) => (
            <button key={tool.label} type="button" onClick={tool.action} className="app-tool">
              <AppIcon name={tool.icon} className="h-4 w-4" /> {tool.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 space-y-3">
        <TypeProfilePanel project={data.project!} division={divisionId} />
        {divisionId === "intelligence" && <IntelligenceDivision data={data} invalidate={invalidate} goTab={goTab} />}
        {divisionId === "site" && <><div id="site-weather" className="scroll-mt-3"><WeatherPanel projectId={data.project!.id} /></div><SiteDivision data={data} invalidate={invalidate} goTab={goTab} /><SiteEnvironment data={data} /></>}
        {divisionId === "studio" && <><StudioDivision data={data} invalidate={invalidate} goTab={goTab} /><StudioDrawings data={data} invalidate={invalidate} /></>}
        {divisionId === "engineering" && <><WeatherStrip projectId={data.project!.id} division="engineering" title="Weather into engineering checks" onOpenSite={() => goTab("site")} /><EngineeringDivision data={data} invalidate={invalidate} goTab={goTab} /><EngineeringCalcs data={data} invalidate={invalidate} /></>}
        {divisionId === "build" && <><WeatherStrip projectId={data.project!.id} division="build" title="Weather into programme & site work" onOpenSite={() => goTab("site")} /><BuildDivision data={data} invalidate={invalidate} goTab={goTab} /><SubmittalsPanel projectId={data.project!.id} refresh={invalidate} /><BuildCommercial data={data} invalidate={invalidate} goTab={goTab} /></>}
        {divisionId === "connect" && <><ProjectConnect data={data} invalidate={invalidate} goTab={goTab} openConnect={openConnect} /><ConnectOps data={data} invalidate={invalidate} goTab={goTab} /></>}
        {divisionId === "twin" && <><WeatherStrip projectId={data.project!.id} division="twin" title="Weather exposure in operations" onOpenSite={() => goTab("site")} /><TwinDivision data={data} invalidate={invalidate} /><TwinOps data={data} invalidate={invalidate} /></>}
      </div>

      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <section className="app-panel p-4">
          <Tasks divisionId={divisionId} data={data} invalidate={invalidate} starter={starterTasksForType(data.project!.type, divisionId)} />
        </section>
        <section className="app-panel p-4">
          <Notes divisionId={divisionId} data={data} invalidate={invalidate} />
        </section>
      </div>
    </section>
  );
}

/* ---------------- Overview ---------------- */

function Overview({ data, invalidate, goTab }: { data: Detail; invalidate: () => void; goTab: (t: string) => void }) {
  const p = data.project!;
  const system = useProjectSystem(p.id);
  const setStage = useMutation({
    mutationFn: (v: { stage: number; status: "not_started" | "in_progress" | "done" }) =>
      api.setStageStatus({ projectId: p.id, ...v }),
    onSettled: invalidate,
  });
  const sum = boqSummary(data);
  const flags = coordinationFlags(data);
  const openTasks = data.tasks.filter((t) => !t.done);

  const divisionCards: { id: string; headline: string; detail: string }[] = [
    { id: "intelligence",
      headline: data.notes.filter((n) => n.kind === "ai_brief").length ? `${data.notes.filter((n) => n.kind === "ai_brief").length} brief${data.notes.filter((n) => n.kind === "ai_brief").length === 1 ? "" : "s"} written` : "No brief yet",
      detail: "Project, feasibility, cost and risk reviews from the workspace itself." },
    { id: "site",
      headline: data.site ? (data.site.plotLength && data.site.plotWidth ? `${data.site.plotWidth} × ${data.site.plotLength} m place/corridor` : "Analysis started") : "Not analysed",
      detail: data.site ? "Constraints, weather/climate and feasibility are live." : "Place, coordinates and constraints unlock half the platform." },
    { id: "studio",
      headline: data.rooms.length ? `${gfaOf(data.rooms).toFixed(0)} m² modelled` : "No project model",
      detail: data.rooms.length ? `${data.rooms.length} spaces/components, with a takeoff ready to price.` : "Model spaces, spans or alignment at true scale." },
    { id: "engineering",
      headline: flags.length ? `${flags.length} coordination flag${flags.length === 1 ? "" : "s"}` : "Clean coordination run",
      detail: data.checks.length ? `${data.checks.filter((c) => c.status === "pass").length}/${data.checks.filter((c) => c.status !== "na").length} checks passed.` : "Checks register is empty." },
    { id: "build",
      headline: data.boq.length ? compactMoney(p.currency, sum.total) + " BOQ" : "No costs yet",
      detail: [data.schedule.length ? `Programme ${Math.round(data.schedule.reduce((s, i) => s + i.progress, 0) / data.schedule.length)}%` : "No programme",
               data.procurement.length ? `${data.procurement.length} procurement items` : "nothing ordered"].join(" · ") + "." },
    { id: "connect",
      headline: data.team.length ? `${data.team.length} on the team` : "No team yet",
      detail: "Authority, people, specialists, suppliers and quoted prices for this project." },
    { id: "twin",
      headline: data.assets.length ? `${data.assets.length} assets tracked` : "No assets yet",
      detail: data.assets.some((a) => a.nextService && a.nextService < data.today)
        ? "Something is overdue for service/inspection." : "Inspections, warranties and service dates, watched for you." },
  ];

  const deadlines = [
    ...openTasks.filter((t) => t.dueDate).map((t) => ({ date: t.dueDate!, title: t.title, kind: "Task", tab: t.division })),
    ...data.schedule.filter((s) => s.progress < 100).map((s) => ({ date: s.endDate, title: `${s.name} finishes (${s.progress}%)`, kind: "Programme", tab: "build" })),
    ...data.procurement.filter((o) => o.neededBy && !["delivered", "installed"].includes(o.status))
      .map((o) => ({ date: o.neededBy!, title: `${o.item} needed on site`, kind: "Procurement", tab: "build" })),
    ...data.assets.filter((a) => a.nextService).map((a) => ({ date: a.nextService!, title: `${a.name} service`, kind: "Twin", tab: "twin" })),
    ...(p.targetDate ? [{ date: p.targetDate, title: "Target completion", kind: "Project", tab: "overview" }] : []),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);

  const programme = data.schedule.length
    ? Math.round(data.schedule.reduce((total, item) => total + item.progress, 0) / data.schedule.length)
    : null;
  const flow = [
    { tab: "site", label: "Site", value: data.site?.plotLength && data.site.plotWidth ? `${(data.site.plotLength * data.site.plotWidth).toFixed(0)} m²` : "—", detail: "place/corridor" },
    { tab: "studio", label: "Studio", value: data.rooms.length ? `${gfaOf(data.rooms).toFixed(0)} m²` : "—", detail: `${data.rooms.length} spaces/components` },
    { tab: "engineering", label: "Engineering", value: String(flags.length), detail: "flags" },
    { tab: "build", label: "Build", value: data.boq.length ? compactMoney(p.currency, sum.total) : "—", detail: "BOQ" },
    { tab: "build", label: "Programme", value: programme != null ? `${programme}%` : "—", detail: "progress" },
    { tab: "twin", label: "Twin", value: String(data.assets.length), detail: "assets" },
  ];

  return (
    <section className="mt-3 space-y-3">
      <SystemSummary projectId={p.id} goTab={goTab} />
      <div className="grid items-stretch gap-3 xl:grid-cols-[292px_minmax(0,1fr)_318px]">
        {/* Module tree */}
        <aside className="app-panel order-2 flex flex-col xl:order-1" aria-label="Seven divisions on this project">
          <div className="app-panel-head px-4 py-3">
            <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">PROJECT MODULES</p>
            <h2 className="font-bold tracking-tight">Seven divisions, one record</h2>
          </div>
          <nav className="flex-1 px-2 py-2">
            {divisionCards.map((c) => {
              const d = divisionById(c.id);
              const attention = (c.id === "engineering" && flags.some((f) => f.severity === "high")) ||
                (c.id === "twin" && data.assets.some((a) => a.nextService && a.nextService < data.today));
              return (
                <button key={c.id} type="button" onClick={() => goTab(c.id)}
                  className="flex min-h-[58px] w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-white/[0.045]">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${attention ? "bg-red-500/14 text-red-300" : "bg-[#2fb6d9]/13 text-[#7fd4ec]"}`}>
                    <AppIcon name={divisionIcon(c.id)} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate text-sm font-bold">{d.name}</span>
                      <span className="font-mono text-[8px] text-[#dcb87a]">{d.code}</span>
                    </span>
                    <span className="block truncate text-xs font-semibold text-slate-300">{c.headline}</span>
                    <span className="block truncate text-[11px] text-slate-500">{c.detail}</span>
                  </span>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${attention ? "bg-red-400" : "bg-emerald-400"}`} aria-hidden />
                </button>
              );
            })}
            <button type="button" onClick={() => goTab("documents")}
              className="flex min-h-[58px] w-full items-center gap-2.5 rounded-md px-2 py-2 text-left hover:bg-white/[0.045]">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/[0.06] text-[#dcb87a]">
                <AppIcon name="documents" className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold">Documents</span>
                <span className="block truncate text-xs font-semibold text-slate-300">
                  {data.documents.length ? `${data.documents.length} files on record` : "Register is empty"}
                </span>
                <span className="block truncate text-[11px] text-slate-500">Surveys, drawings, approvals and site photos</span>
              </span>
            </button>
          </nav>
          <p className="border-t border-white/10 px-4 py-3 font-mono text-[9px] leading-relaxed tracking-wide text-slate-500">
            CHANGE THE MODEL AND COORDINATION, QUANTITIES, COST AND PROGRAMME READ THE NEW GEOMETRY.
          </p>
        </aside>

        {/* Central model */}
        <section className="app-panel order-1 xl:order-2" aria-label="Project model">
          <div className="app-panel-head flex flex-wrap items-center gap-2 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">PROJECT INTELLIGENCE MODEL · {p.type.toUpperCase()}</p>
              <h2 className="truncate text-lg font-bold leading-tight tracking-tight">{p.name}</h2>
            </div>
            <button type="button" onClick={() => goTab("studio")} className="app-tool">
              <AppIcon name="studio" className="h-4 w-4" /> Edit model
            </button>
            <button type="button" onClick={() => goTab("engineering")} className="app-tool">
              <AppIcon name="engineering" className="h-4 w-4" /> Coordinate
            </button>
            <button type="button" onClick={() => goTab("build")} className="app-tool">
              <AppIcon name="money" className="h-4 w-4" /> Price it
            </button>
          </div>
          <div className="p-2.5 sm:p-3">
            {data.rooms.length ? (
              <Model3D
                rooms={data.rooms}
                interactive
                status={`${data.rooms.length} SPACES/COMPONENTS · ${gfaOf(data.rooms).toFixed(0)} M² MODELLED`}
                height="h-[400px] sm:h-[500px] xl:h-[560px]"
                label={`Interactive 3D model of ${p.name}`}
                onSelect={() => goTab("studio")}
              />
            ) : (
              <div className="model-viewport">
                <TypeSchematic project={p} className="block h-[400px] w-full sm:h-[500px] xl:h-[560px]" />
                <p className="border-t border-white/10 px-3 py-2 text-xs leading-relaxed text-slate-400">
                  {profileHeadline(p.type, p.profileData, p.floors) || "Type profile not recorded yet — edit project details to add the measurable facts."}
                  {data.rooms.length ? ` · ${data.rooms.length} modelled spaces/components in Studio.` : " · Model spaces, spans or alignment in Studio."}
                </p>
              </div>
            )}
            <div className="mt-2.5 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-white/10 bg-white/10 lg:grid-cols-6">
              {flow.map((f, i) => (
                <button key={`${f.label}-${i}`} type="button" onClick={() => goTab(f.tab)}
                  className="relative bg-[#0c1726] px-2.5 py-2.5 text-left hover:bg-[#12233a]">
                  <span className="block font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] text-slate-500">{f.label}</span>
                  <span className={`mt-0.5 block truncate text-sm font-bold ${f.label === "Build" ? "text-[#dcb87a]" : f.label === "Engineering" && flags.length ? "text-red-300" : ""}`}>{f.value}</span>
                  <span className="block truncate text-[10px] text-slate-500">{f.detail}</span>
                  {i < flow.length - 1 && <span className="absolute right-1 top-1/2 hidden -translate-y-1/2 text-[#2fb6d9]/70 lg:block" aria-hidden>›</span>}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Properties inspector summary */}
        <aside className="app-panel order-3 flex flex-col" aria-label="Project properties">
          <div className="app-panel-head px-4 py-3">
            <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#dcb87a]">PROPERTIES</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <h2 className="font-bold tracking-tight">Project inspector</h2>
              {data.health && <HealthChip rag={data.health.rag as Rag} score={data.health.score} />}
            </div>
          </div>
          <dl className="divide-y divide-white/8 px-4 text-sm">
            {([
              ["Type", p.type],
              ["Location", [p.location, p.jurisdiction, p.country].filter(Boolean).join(", ") || "Not set"],
              ["Country / units", `${p.countryCode || "—"} · ${p.unitSystem}`],
              ["Coordinates", p.latitude != null && p.longitude != null ? `${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}` : "Not recorded"],
              ["Timezone", p.timezone || "Not recorded"],
              ["Type profile", profileHeadline(p.type, p.profileData, p.floors) || "Not recorded"],
              ["Client", p.client || "Not set"],
              ["Currency", p.currency],
              ["Budget", p.budget != null ? money(p.currency, p.budget) : "Not set"],
              ["BOQ total", data.boq.length ? money(p.currency, sum.total) : "No lines yet"],
              ["Committed", sum.committed ? money(p.currency, sum.committed) : "—"],
              ["Site / corridor", p.plotArea != null ? `${p.plotArea.toLocaleString()} m²` : data.site?.plotLength && data.site.plotWidth ? `${(data.site.plotLength * data.site.plotWidth).toFixed(0)} m²` : "Not set"],
              ["Floors / levels", p.floors != null ? String(p.floors) : "Not set"],
              ["Model", data.rooms.length ? `${data.rooms.length} spaces/components · ${gfaOf(data.rooms).toFixed(0)} m²` : "No model units"],
              ["Team / assets", `${data.team.length} people · ${data.assets.length} assets`],
            ] as [string, string][]).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2">
                <dt className="shrink-0 text-slate-500">{k}</dt>
                <dd className="min-w-0 truncate text-right font-mono text-[12px] font-semibold text-slate-100" title={v}>{v}</dd>
              </div>
            ))}
          </dl>
          {data.health && (
            <div className="mt-auto border-t border-white/10 px-4 py-3">
              <p className="font-mono text-[9px] font-bold tracking-[0.18em] text-slate-500">HEALTH EVIDENCE</p>
              <ul className="mt-2 space-y-1.5 text-[13px] leading-snug text-slate-400">
                {data.health.reasons.map((r) => <li key={r}>• {r}</li>)}
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
                Scored from overdue work, budget, failed checks, late programme/procurement and servicing.
              </p>
            </div>
          )}
        </aside>
      </div>

      <LocationWeatherCard projectId={p.id} onOpenSite={() => goTab("site")} />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section className="app-panel" aria-label="Lifecycle">
          <div className="app-panel-head px-4 py-3">
            <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">14-STAGE LIFECYCLE</p>
            <h2 className="font-bold tracking-tight">Move each stage as the work actually moves</h2>
            <p className="mt-0.5 text-xs text-slate-500">Each stage shows its evidence from the record. Home, Intelligence and the status bar read from here — a stage marked done without evidence is flagged, not hidden.</p>
          </div>
          <ol className="grid gap-1.5 px-3 py-3 xl:grid-cols-2">
            {STAGES.map((s, i) => {
              const status = data.stages.find((x) => x.stage === i)?.status ?? "not_started";
              return (
                <li key={s.name} className={`flex flex-wrap items-center gap-2.5 rounded-md border px-3 py-2.5 ${
                  status === "in_progress" ? "border-[#e8a13a]/70 bg-[#e8a13a]/10" : "border-white/10 bg-white/[0.025]"
                }`}>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                    status === "done" ? "bg-emerald-400 text-[#052e22]"
                    : status === "in_progress" ? "bg-[#e8a13a] text-[#2a1a02]"
                    : "border border-white/15 text-slate-500"
                  }`}>
                    {status === "done" ? "✓" : String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-[130px] flex-1">
                    <p className="text-sm font-bold leading-tight">{s.name}</p>
                    <p className="text-[11px] leading-snug text-slate-500">
                      {system.data?.lifecycle[i]?.evidence ?? s.what}
                    </p>
                    {system.data?.lifecycle[i]?.blocker && (
                      <p className={`text-[11px] font-semibold leading-snug ${status === "done" ? "text-red-300" : "text-[#e8a13a]"}`}>
                        {status === "done" ? "⚠ Done without evidence: " : "Blocked by: "}
                        {system.data.lifecycle[i]!.blocker}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-1" role="group" aria-label={`${s.name} status`}>
                    {(["not_started", "in_progress", "done"] as const).map((st) => (
                      <button key={st} type="button" disabled={setStage.isPending}
                        onClick={() => setStage.mutate({ stage: i, status: st })}
                        aria-pressed={status === st}
                        className={`min-h-9 rounded px-2.5 text-[11px] font-bold ${
                          status === st
                            ? "bg-[#2fb6d9] text-[#03202b]"
                            : "border border-white/14 text-slate-400 hover:text-white"
                        }`}>
                        {st === "not_started" ? "To do" : st === "in_progress" ? "Active" : "Done"}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="space-y-3">
          <section className="app-panel" aria-label="Dates that matter">
            <div className="app-panel-head px-4 py-3">
              <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#dcb87a]">PROGRAMME WATCH</p>
              <h2 className="font-bold tracking-tight">Dates that matter</h2>
            </div>
            <div className="px-3 py-3">
              {deadlines.length === 0 ? (
                <p className="rounded-md border border-dashed border-[#31506f] px-4 py-4 text-sm leading-relaxed text-slate-400">
                  No dated work yet. Due dates on tasks, a programme in Build, or a target completion
                  date will start filling this in.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {deadlines.map((d, i) => {
                    const days = daysFrom(data.today, d.date);
                    return (
                      <li key={`${d.title}-${i}`}>
                        <button type="button" onClick={() => goTab(d.tab)}
                          className={`w-full rounded-md border px-3.5 py-2.5 text-left ${days < 0 ? "border-red-400/50 bg-red-500/[0.07]" : "border-white/12 bg-white/[0.03] hover:border-[#2fb6d9]/60"}`}>
                          <span className={`font-mono text-[10px] font-bold ${days < 0 ? "text-red-300" : "text-[#7fd4ec]"}`}>
                            {d.kind.toUpperCase()} · {fmtDate(d.date).toUpperCase()} · {dueLabel(days).toUpperCase()}
                          </span>
                          <span className="block font-semibold leading-snug">{d.title}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          {p.description && (
            <section className="app-panel">
              <div className="app-panel-head px-4 py-3">
                <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-slate-500">PROJECT BRIEF</p>
                <h2 className="font-bold tracking-tight">About this project</h2>
              </div>
              <p className="whitespace-pre-wrap px-4 py-4 text-sm leading-relaxed text-slate-400">{p.description}</p>
            </section>
          )}
        </div>
      </div>
      <ReportsPanel data={data} />
    </section>
  );
}
