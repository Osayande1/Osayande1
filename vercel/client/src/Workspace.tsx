import { Suspense, lazy, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { DIVISIONS, STAGES, compactMoney, daysFrom, divisionById, dueLabel, fmtDate, starterTasksForType } from "./data";
import { boqSummary, coordinationFlags, gfaOf, type Detail } from "./analysis";
import { HealthChip, Notes, Tasks, errMsg, type Rag } from "./ui";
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
const ProjectStructure = lazy(() => import("./ProjectStructure").then((m) => ({ default: m.ProjectStructure })));
import { SystemSummary, SystemTab, useProjectSystem } from "./System";
import { ConnectedTab, SubmittalsPanel } from "./Connected";
import { AppIcon, divisionIcon, type AppIconName } from "./AppIcons";
import { TypeProfilePanel } from "./TypeProfile";
import { LocationWeatherCard, WeatherPanel, WeatherStrip } from "./Weather";
import { profileHeadline } from "./global";
import { DivisionEmpty, DivisionHeader } from "./DivisionHeader";
import { DivisionGuide } from "./Guidance";
import { JourneyPanel, JourneyStrip, ProjectHero } from "./Experience";
import { DivisionControlRoom } from "./FeaturePanels";

function TabLoading() {
  return <div className="app-panel mt-3 px-5 py-8" role="status"><p className="text-xs font-semibold text-[var(--accent-soft)]">Loading division</p><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]"><div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent)]" /></div></div>;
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
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Project workspace</p>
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
              className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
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
  const isFounderTestProject =
    p.name === "Complete Test House — Lagos, Nigeria" && p.description.startsWith("TEST PROJECT");
  const done = data.stages.filter((s) => s.status === "done").length;
  const current = data.stages.find((s) => s.status === "in_progress") ?? data.stages.find((s) => s.status !== "done");
  const openTasks = data.tasks.filter((t) => !t.done);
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
    <div className="workspace-wide mx-auto px-3 pb-8 pt-2 sm:px-4 sm:pt-3">
      <header className="app-ribbon px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-start gap-3">
          <button type="button" onClick={onBack} aria-label="Back to projects"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-[var(--border)] text-lg text-[var(--text)] hover:border-[var(--accent)]">
            ←
          </button>
          <div className="min-w-0 flex-1">
            <p className="section-label flex flex-wrap items-center gap-2">
              <span className="code-label">Project {String(p.id).padStart(3, "0")}</span> · {p.type} · {p.currency}
              {p.status !== "active" && <span className="capitalize text-[var(--warning-text)]">{p.status.replace("_", " ")}</span>}
            </p>
            <h1 className="page-title mt-0.5 flex flex-wrap items-center gap-2.5 text-[20px] leading-tight sm:text-[30px]">
              {p.name}
              {isFounderTestProject && (
                <span className="rounded-full bg-[var(--accent)] px-2.5 py-1 text-xs font-bold text-[var(--on-accent)]">
                  TEST PROJECT
                </span>
              )}
              {data.health && <HealthChip rag={data.health.rag as Rag} score={data.health.score} />}
            </h1>
            <p className="mt-0.5 hidden break-words text-sm leading-snug text-[var(--dim)] sm:block">
              {[p.location, p.jurisdiction, p.country].filter(Boolean).join(", ") || "Location not set"}
              {p.countryCode ? ` (${p.countryCode})` : ""}
              {profileHeadline(p.type, p.profileData, p.floors) ? ` · ${profileHeadline(p.type, p.profileData, p.floors)}` : ""}
              {current ? ` · Stage ${String(current.stage + 1).padStart(2, "0")} ${STAGES[current.stage]?.name}` : " · Complete"}
              {p.client ? ` · Client: ${p.client}` : ""}
              {p.targetDate ? ` · Target ${fmtDate(p.targetDate)} (${dueLabel(daysFrom(data.today, p.targetDate)).toLowerCase()})` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {/* At xl the inspector zone is already on screen — no second
                door to the same panel. */}
            <button type="button" onClick={() => setInspector(true)}
              className="app-tool min-h-11 xl:hidden">
              <AppIcon name="inspector" className="h-4 w-4" /> Inspector
            </button>
            {(!data.access.shared || data.access.accessLevel === "admin") && (
              <button type="button" onClick={() => setEditing((e) => !e)} className="app-tool min-h-11">
                {editing ? "Close details" : "Project details"}
              </button>
            )}
            {!data.access.shared && (
            <button type="button" onClick={() => setConfirmDelete(true)}
              className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] px-3.5 text-sm font-bold text-[var(--danger-soft)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)]">
              Delete
            </button>
            )}
          </div>
        </div>
        {data.access.shared && (
          <p className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-3 py-2 text-sm" role="status">
            <span className="font-bold">Shared with you — {data.access.accessLevel} access ({data.access.matrixRole}).</span>{" "}
            {data.access.accessLevel === "viewer"
              ? "You can read this project; changes need the owner to raise your access in Connect."
              : data.access.accessLevel === "approver"
                ? "You can comment, message, raise issues and record decisions in your own name."
                : data.access.accessLevel === "admin"
                  ? "You can run this project; billing, roles and deletion stay with the owner."
                  : "You can work on this project's record within your role; approvals and deletions need an approver or admin."}
            {" "}Only this project is shared — the owner's other projects and workspace stay private.
          </p>
        )}
        <div className="mt-2 grid grid-cols-7 gap-1 sm:mt-3" role="img" aria-label={`${done} of 14 lifecycle stages done`}>
          {STAGES.map((stage, i) => {
            const status = data.stages.find((x) => x.stage === i)?.status ?? "not_started";
            return (
              <span key={stage.name} title={`${String(i + 1).padStart(2, "0")} ${stage.name}`}
                className={`h-1.5 rounded-full ${status === "done" ? "bg-[var(--success)]" : status === "in_progress" ? "bg-[var(--amber)] shadow-[0_0_10px_color-mix(in_srgb,var(--amber)_55%,transparent)]" : "bg-[var(--surface-3)]"}`} />
            );
          })}
        </div>
      </header>

      <JourneyStrip data={data} onStep={(_step, tab) => goTab(tab)} />

      {isFounderTestProject && (
        <p className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-3 text-sm leading-relaxed" role="status">
          <span className="font-bold">Test project — made for you to test every feature.</span>{" "}
          Site, Studio, Engineering, Build, Connect, Twin, Intelligence and Impact &amp; Graph are all
          filled in. Every price is a labelled test allowance, not a verified quotation, and the drawings
          are conceptual test sheets, not for construction. When you finish testing, tap{" "}
          <span className="font-bold">Delete</span> above — the project and its test records go together,
          and it will not come back.
        </p>
      )}

      {confirmDelete && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-4 py-3 text-sm" role="alert">
          <p className="min-w-0 flex-1 font-medium">Delete “{p.name}” with its model, costs, programme, documents and everything else?{isFounderTestProject ? " Its test suppliers, test price allowances and test parcel go with it, and the test project will not be recreated." : ""} This can't be undone.</p>
          <button type="button" disabled={deleteProject.isPending} onClick={() => deleteProject.mutate()} className="min-h-11 rounded-md bg-[var(--danger)] px-4 font-bold text-white">
            Yes, delete it
          </button>
          <button type="button" onClick={() => setConfirmDelete(false)} className="app-tool min-h-11">
            Keep it
          </button>
          {deleteError && <p role="alert" className="w-full text-sm font-semibold text-[var(--danger-soft)]">{deleteError}</p>}
        </div>
      )}

      {editing && (
        <section className="app-panel mt-3" id="project-details">
          <div className="app-panel-head px-4 py-3">
            <p className="text-xs font-semibold text-[var(--accent-soft)]">Stage Two · Additional project information</p>
            <h2 className="font-bold tracking-tight">Project details</h2>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[var(--dim)]">
              Client, exact place, plot and land area, building specifications,
              budget, floors, timeline and technical requirements — add any of it
              when it is needed. The team, documents and drawings, and the detailed
              programme live in their own places:
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" className="app-tool min-h-11" onClick={() => { setEditing(false); goTab("connect"); }}>Project team · Connect</button>
              <button type="button" className="app-tool min-h-11" onClick={() => { setEditing(false); goTab("documents"); }}>Documents &amp; drawings</button>
              <button type="button" className="app-tool min-h-11" onClick={() => { setEditing(false); goTab("build"); }}>Timeline &amp; programme · Build</button>
              <button type="button" className="app-tool min-h-11" onClick={() => { setEditing(false); goTab("site"); }}>Plot &amp; site analysis · Site</button>
            </div>
          </div>
          <div className="p-4">
            <Suspense fallback={<TabLoading />}><ProjectForm existing={p} onDone={() => { setEditing(false); invalidate(); }} onCancel={() => setEditing(false)} /></Suspense>
          </div>
        </section>
      )}


      <nav className="app-ribbon app-thin-scroll sticky top-2 z-20 mt-2 flex gap-1 overflow-x-auto p-1.5 [mask-image:linear-gradient(90deg,black_92%,transparent)] sm:mt-3 sm:flex-wrap sm:overflow-visible sm:[mask-image:none]" aria-label="Project sections">
        <TabButton active={tab === "overview"} onClick={() => goTab("overview")} label="Structure" icon="model" />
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
      {tab === "overview" && <Overview data={data} invalidate={invalidate} goTab={goTab} onEditDetails={() => { setEditing(true); requestAnimationFrame(() => document.getElementById("project-details")?.scrollIntoView({ block: "start", behavior: "smooth" })); }} />}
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
      className={`relative flex min-h-11 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md px-2.5 text-[13px] font-bold transition-colors sm:justify-start sm:gap-2 sm:px-3 sm:text-sm ${
        active
          ? "bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-[var(--text)] shadow-[inset_0_-2px_0_var(--accent)]"
          : "text-[var(--dim)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"
      }`}>
      <span className={active ? "text-[var(--accent-soft)]" : "text-[var(--dim)]"}>
        <AppIcon name={icon} className="h-[18px] w-[18px]" />
      </span>
      <span className="break-words leading-tight">{label}</span>
      {code && <span className={`hidden font-mono text-[11px] xl:inline ${active ? "text-[var(--accent-soft)]" : "text-[var(--dim)]"}`}>{code}</span>}
      {badge ? (
        <span className={`rounded-full px-1.5 py-px font-mono text-[11px] font-bold ${alert ? "bg-[var(--danger)] text-white" : "bg-[var(--amber)] text-[var(--on-accent)]"}`}>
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

  /* Phase 3 division empty state: shown only when the division's primary
     record is genuinely empty — what is missing, what to do next, one
     working action. The division below still renders its real forms. */
  const empty: { title: string; missing: string; next: string; actionLabel: string; onAction: () => void } | null = (() => {
    switch (divisionId) {
      case "intelligence": {
        const recorded = [!!data.site, data.rooms.length > 0, data.checks.length > 0,
          data.boq.length > 0, data.schedule.length > 0, data.team.length > 0,
          data.documents.length > 0].filter(Boolean).length;
        return recorded === 0 ? {
          title: "Intelligence has nothing recorded to read yet",
          missing: "No site analysis, model, checks, BOQ, programme, team or documents are on this project's record, so briefs can only name the gaps — they will not invent facts to fill them.",
          next: "Record the site first; every other division, and every brief, gets sharper from there. You can still ask the agents general questions any time.",
          actionLabel: "Record the site →", onAction: () => goTab("site"),
        } : null;
      }
      case "site": return !data.site ? {
        title: "No site analysis recorded",
        missing: "Boundaries, dimensions, setbacks, orientation, constraints and feasibility inputs are not on record. Record them below and the map canvas becomes the centre of this division; live weather, climate and the live OpenStreetMap map in this division are real, from the project's coordinates.",
        next: "Analyse the site below — length, width and setbacks turn the map canvas and coverage into real numbers.",
        actionLabel: "Analyse the site ↓", onAction: () => jump("site-analysis"),
      } : null;
      case "studio": return data.rooms.length === 0 ? {
        title: "No model yet — the drawing sheet is empty",
        missing: "No spaces or components are modelled, so there is no plan, 3D model, takeoff or drawing pack to show. Conceptual drawings are never presented as approved construction drawings.",
        next: "Add the first space on the drafting sheet below; the 3D model, quantities and BOQ link build from those real rooms.",
        actionLabel: "Open the floor plan ↓", onAction: () => jump("studio-plan"),
      } : null;
      case "engineering": return data.checks.length === 0 ? {
        title: "No engineering checks recorded",
        missing: "The checks register is empty, so coordination has nothing to verify against. Preliminary calculation sheets below show method, assumptions and units, and are never certified design.",
        next: "Add the checks for this project type in the register, then work them with a named checker.",
        actionLabel: "Open the checks register ↓", onAction: () => jump("engineering-checks"),
      } : null;
      case "build": return data.boq.length === 0 ? {
        title: "No bill of quantities yet",
        missing: "No BOQ lines are recorded, so there is no cost plan, procurement or valuation to control. Prices are never invented — lines price from your recorded rates and quotations.",
        next: "Start the BOQ below, or take quantities off the Studio model and price them here.",
        actionLabel: "Start the BOQ ↓", onAction: () => jump("build-boq"),
      } : null;
      case "connect": return data.team.length === 0 ? {
        title: "Nobody on this project's team yet",
        missing: "No team members, firms or quoted prices are attached to this project. Directory verification labels stay honest — unverified is never shown as verified.",
        next: "Add the architect, engineers, QS and contractor below, or pull firms from your directory.",
        actionLabel: "Add the team ↓", onAction: () => jump("connect-team"),
      } : null;
      case "twin": return data.assets.length === 0 ? {
        title: "No assets registered in the Twin",
        missing: "The asset register is empty, so there is no handover record, maintenance rhythm or meter history to manage. Readings stay source-labelled — manual, bill or named meter — never pretend telemetry.",
        next: "Register the first asset below, or bring the model across at handover.",
        actionLabel: "Open the asset register ↓", onAction: () => jump("twin-assets"),
      } : null;
      default: return null;
    }
  })();

  return (
    <section className="mt-3">
      <DivisionHeader divisionId={divisionId}
        projectLabel={[data.project!.name, data.project!.location, data.project!.country].filter(Boolean).join(" · ")}>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${d.name} tools`}>
          {tools.map((tool) => (
            <button key={tool.label} type="button" onClick={tool.action} className="app-tool">
              <AppIcon name={tool.icon} className="h-4 w-4" /> {tool.label}
            </button>
          ))}
        </div>
      </DivisionHeader>

      <div className="mt-3 space-y-3">
        <DivisionControlRoom divisionId={divisionId} data={data} goTab={goTab} openConnect={openConnect} />
        <DivisionGuide key={divisionId} divisionId={divisionId} />
        {empty && <DivisionEmpty divisionId={divisionId} {...empty} />}
        {divisionId !== "studio" && <TypeProfilePanel project={data.project!} division={divisionId} />}
        {divisionId === "intelligence" && <IntelligenceDivision data={data} invalidate={invalidate} goTab={goTab} />}
        {divisionId === "site" && <><SiteDivision data={data} invalidate={invalidate} goTab={goTab} /><div id="site-weather" className="scroll-mt-3"><WeatherPanel projectId={data.project!.id} /></div><SiteEnvironment data={data} /></>}
        {divisionId === "studio" && <><StudioDivision data={data} invalidate={invalidate} goTab={goTab} /><TypeProfilePanel project={data.project!} division={divisionId} /><StudioDrawings data={data} invalidate={invalidate} /></>}
        {divisionId === "engineering" && <><WeatherStrip projectId={data.project!.id} division="engineering" title="Weather into engineering checks" onOpenSite={() => goTab("site")} /><EngineeringDivision data={data} invalidate={invalidate} goTab={goTab} /><EngineeringCalcs data={data} invalidate={invalidate} /></>}
        {divisionId === "build" && <><WeatherStrip projectId={data.project!.id} division="build" title="Weather into programme & site work" onOpenSite={() => goTab("site")} /><BuildDivision data={data} invalidate={invalidate} goTab={goTab} /><SubmittalsPanel projectId={data.project!.id} refresh={invalidate} /><BuildCommercial data={data} invalidate={invalidate} goTab={goTab} /></>}
        {divisionId === "connect" && <><ProjectConnect data={data} invalidate={invalidate} goTab={goTab} openConnect={openConnect} /><ConnectOps data={data} invalidate={invalidate} goTab={goTab} /></>}
        {divisionId === "twin" && <><WeatherStrip projectId={data.project!.id} division="twin" title="Weather exposure in operations" onOpenSite={() => goTab("site")} /><TwinDivision data={data} invalidate={invalidate} goTab={goTab} /><TwinOps data={data} invalidate={invalidate} /></>}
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

/* Stage Two — Additional Project Information, inside the project.
   Creation asked only for the essentials; everything else is added
   here, when needed, each item one tap from where it is recorded.
   Values shown are the project's real record — "Not added yet" is
   said plainly, never filled in. */
function AdditionalInfo({ data, goTab, onEditDetails }: {
  data: Detail; goTab: (t: string) => void; onEditDetails: () => void;
}) {
  const p = data.project!;
  const site = data.site;
  const plotDims = site?.plotWidth && site?.plotLength
    ? `${site.plotWidth} × ${site.plotLength} m`
    : null;
  const landArea = p.plotArea != null
    ? `${p.plotArea.toLocaleString()} m²`
    : site?.plotWidth && site?.plotLength
      ? `${(site.plotWidth * site.plotLength).toLocaleString()} m² (from plot dimensions)`
      : null;
  const exactPlace = p.latitude != null && p.longitude != null
    ? [p.location, p.country].filter(Boolean).join(", ") + ` · ${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}`
    : null;
  const timeline = p.startDate || p.targetDate
    ? [p.startDate ? `Starts ${fmtDate(p.startDate)}` : null,
       p.targetDate ? `Target ${fmtDate(p.targetDate)}` : null].filter(Boolean).join(" · ")
    : data.schedule.length
      ? `${data.schedule.length} programme item${data.schedule.length === 1 ? "" : "s"} in Build`
      : null;
  const technical = [p.regulatoryContext, p.approvalContext].filter((x) => x.trim()).length
    ? "Regulations / approval context recorded"
    : p.profileData && p.profileData !== "{}"
      ? "Type specifications recorded"
      : null;

  const items: { label: string; value: string | null; actionLabel: string; action: () => void }[] = [
    { label: "Client information", value: p.client || null, actionLabel: p.client ? "Edit" : "Add client", action: onEditDetails },
    { label: "Exact place & coordinates", value: exactPlace, actionLabel: exactPlace ? "Edit place" : "Record exact place", action: onEditDetails },
    { label: "Plot dimensions", value: plotDims, actionLabel: plotDims ? "Site analysis" : "Add in Site", action: () => goTab("site") },
    { label: "Land area", value: landArea, actionLabel: landArea ? "Edit" : "Add land area", action: onEditDetails },
    { label: "Building specifications", value: profileHeadline(p.type, p.profileData, p.floors) || null, actionLabel: "Specifications", action: onEditDetails },
    { label: "Project budget", value: p.budget != null ? compactMoney(p.currency, p.budget) : null, actionLabel: p.budget != null ? "Edit budget" : "Add budget", action: onEditDetails },
    { label: "Number of floors", value: p.floors != null ? `${p.floors} floor${p.floors === 1 ? "" : "s"} / levels` : null, actionLabel: p.floors != null ? "Edit" : "Add floors", action: onEditDetails },
    { label: "Project team", value: data.team.length ? `${data.team.length} on the team` : null, actionLabel: data.team.length ? "Open team" : "Add team", action: () => goTab("connect") },
    { label: "Project timeline", value: timeline, actionLabel: timeline ? "Programme" : "Add timeline", action: () => goTab("build") },
    { label: "Documents & drawings", value: data.documents.length ? `${data.documents.length} file${data.documents.length === 1 ? "" : "s"} on record` : null, actionLabel: data.documents.length ? "Open documents" : "Add documents", action: () => goTab("documents") },
    { label: "Technical requirements", value: technical, actionLabel: technical ? "Edit" : "Add requirements", action: onEditDetails },
  ];
  const recorded = items.filter((i) => i.value).length;

  return (
    <section className="app-panel" aria-label="Additional project information">
      <div className="app-panel-head flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Stage Two · Additional project information</p>
          <h2 className="font-bold tracking-tight">Add the rest when you need it</h2>
          <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
            {recorded} of {items.length} recorded. Nothing here blocks the work —
            each item is added in its own place, in any order.
          </p>
        </div>
        <button type="button" onClick={onEditDetails} className="min-h-11 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
          Project details
        </button>
      </div>
      <ul className="grid gap-px bg-[var(--surface-3)] sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-3 bg-[var(--surface)] px-4 py-3">
            <span
              aria-hidden
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                item.value
                  ? "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success-soft)]"
                  : "border border-[var(--border-strong)] text-[var(--faint)]"
              }`}
            >
              {item.value ? "✓" : "＋"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold leading-tight">{item.label}</span>
              <span className="block break-words text-[13px] leading-snug text-[var(--dim)]">
                {item.value ?? "Not added yet"}
              </span>
            </span>
            <button type="button" onClick={item.action} className="app-tool min-h-11 shrink-0">
              {item.actionLabel}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Overview({ data, invalidate, goTab, onEditDetails }: { data: Detail; invalidate: () => void; goTab: (t: string) => void; onEditDetails: () => void }) {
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

  return (
    <section className="mt-3 space-y-3">
      {/* Creating the project is the only step the user does: the workspace
          opens straight into this automatically created structure — 3D
          model with tree and inspector, material quantity, schedule, BIM
          explorer, documents and site records — all from this record. It
          comes first, before any summary, so the model is what greets you. */}
      <ProjectHero data={data} goTab={goTab} />
      <JourneyPanel data={data} invalidate={invalidate} goTab={goTab} />
      <ProjectStructure data={data} invalidate={invalidate} goTab={goTab} />
      <AdditionalInfo data={data} goTab={goTab} onEditDetails={onEditDetails} />
      <SystemSummary projectId={p.id} goTab={goTab} />

      <section className="app-panel" aria-label="Seven divisions on this project">
        <div className="app-panel-head px-4 py-3">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Project modules</p>
          <h2 className="font-bold tracking-tight">Seven divisions, one record</h2>
        </div>
        <nav className="grid gap-px bg-[var(--surface-3)] sm:grid-cols-2 xl:grid-cols-4">
          {divisionCards.map((c) => {
            const d = divisionById(c.id);
            const attention = (c.id === "engineering" && flags.some((f) => f.severity === "high")) ||
              (c.id === "twin" && data.assets.some((a) => a.nextService && a.nextService < data.today));
            return (
              <button key={c.id} type="button" onClick={() => goTab(c.id)}
                className="flex min-h-[64px] items-center gap-2.5 bg-[var(--surface-2)] px-3.5 py-2.5 text-left hover:bg-[var(--surface)]">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${attention ? "bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] text-[var(--danger-soft)]" : "bg-[color-mix(in_srgb,var(--accent)_13%,transparent)] text-[var(--accent-soft)]"}`}>
                  <AppIcon name={divisionIcon(c.id)} className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="break-words text-sm font-bold">{d.name}</span>
                    <span className="font-mono text-[11px] text-[var(--accent-soft)]">{d.code}</span>
                  </span>
                  <span className="block break-words text-xs font-semibold text-[var(--dim)]">{c.headline}</span>
                  <span className="block break-words text-[11px] text-[var(--dim)]">{c.detail}</span>
                </span>
                <span className={`h-2 w-2 shrink-0 rounded-full ${attention ? "bg-[var(--danger)]" : "bg-[var(--success)]"}`} aria-hidden />
              </button>
            );
          })}
          <button type="button" onClick={() => goTab("documents")}
            className="flex min-h-[64px] items-center gap-2.5 bg-[var(--surface-2)] px-3.5 py-2.5 text-left hover:bg-[var(--surface)]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--surface-3)] text-[var(--accent-soft)]">
              <AppIcon name="documents" className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">Documents</span>
              <span className="block break-words text-xs font-semibold text-[var(--dim)]">
                {data.documents.length ? `${data.documents.length} files on record` : "Register is empty"}
              </span>
              <span className="block break-words text-[11px] text-[var(--dim)]">Surveys, drawings, approvals and site photos</span>
            </span>
          </button>
        </nav>
      </section>

      <LocationWeatherCard projectId={p.id} onOpenSite={() => goTab("site")} />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section className="app-panel" aria-label="Lifecycle">
          <div className="app-panel-head px-4 py-3">
            <p className="text-xs font-semibold text-[var(--accent-soft)]">14-stage lifecycle</p>
            <h2 className="font-bold tracking-tight">Move each stage as the work actually moves</h2>
            <p className="mt-0.5 text-xs text-[var(--dim)]">Each stage shows its evidence from the record. Home, Intelligence and the status bar read from here — a stage marked done without evidence is flagged, not hidden.</p>
          </div>
          <ol className="grid gap-1.5 px-3 py-3 xl:grid-cols-2">
            {STAGES.map((s, i) => {
              const status = data.stages.find((x) => x.stage === i)?.status ?? "not_started";
              return (
                <li key={s.name} className={`flex flex-wrap items-center gap-2.5 rounded-md border px-3 py-2.5 ${
                  status === "in_progress" ? "border-[color-mix(in_srgb,var(--amber)_70%,transparent)] bg-[color-mix(in_srgb,var(--amber)_10%,transparent)]" : "border-[var(--border)] bg-[var(--surface-3)]"
                }`}>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                    status === "done" ? "bg-[var(--success)] text-[var(--on-accent)]"
                    : status === "in_progress" ? "bg-[var(--amber)] text-[var(--on-accent)]"
                    : "border border-[var(--border)] text-[var(--dim)]"
                  }`}>
                    {status === "done" ? "✓" : String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-[130px] flex-1">
                    <p className="text-sm font-bold leading-tight">{s.name}</p>
                    <p className="text-[11px] leading-snug text-[var(--dim)]">
                      {system.data?.lifecycle[i]?.evidence ?? s.what}
                    </p>
                    {system.data?.lifecycle[i]?.blocker && (
                      <p className={`text-[11px] font-semibold leading-snug ${status === "done" ? "text-[var(--danger-soft)]" : "text-[var(--amber)]"}`}>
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
                            ? "bg-[var(--accent)] text-[var(--on-accent)]"
                            : "border border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]"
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
              <p className="text-xs font-semibold text-[var(--accent-soft)]">Programme watch</p>
              <h2 className="font-bold tracking-tight">Dates that matter</h2>
            </div>
            <div className="px-3 py-3">
              {deadlines.length === 0 ? (
                <p className="rounded-md border border-dashed border-[var(--border-strong)] px-4 py-4 text-sm leading-relaxed text-[var(--dim)]">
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
                          className={`w-full rounded-md border px-3.5 py-2.5 text-left ${days < 0 ? "border-[color-mix(in_srgb,var(--danger)_50%,transparent)] bg-[color-mix(in_srgb,var(--danger)_7%,transparent)]" : "border-[var(--border)] bg-[var(--surface-3)] hover:border-[color-mix(in_srgb,var(--accent)_60%,transparent)]"}`}>
                          <span className={`font-mono text-[11px] font-bold ${days < 0 ? "text-[var(--danger-soft)]" : "text-[var(--accent-soft)]"}`}>
                            {d.kind} · {fmtDate(d.date)} · {dueLabel(days)}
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
                <p className="text-xs font-semibold text-[var(--dim)]">Project brief</p>
                <h2 className="font-bold tracking-tight">About this project</h2>
              </div>
              <p className="whitespace-pre-wrap px-4 py-4 text-sm leading-relaxed text-[var(--dim)]">{p.description}</p>
            </section>
          )}
        </div>
      </div>
      <ReportsPanel data={data} />
    </section>
  );
}
