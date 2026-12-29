import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { DIVISIONS, STAGES, compactMoney, divisionById, dueLabel, fmtDate, money, placeLabel } from "./data";
import { HealthChip, Panel, ProgressBar, errMsg, type Rag } from "./ui";
import { AppIcon } from "./AppIcons";
import { ExampleTypeImage, STRUCTURE_TYPES, StructureGallery, StructureModel, startProjectLabel, structureKindForType } from "./Structures";
import { Model3D } from "./tools";
const ProjectStructure = lazy(() => import("./ProjectStructure").then((m) => ({ default: m.ProjectStructure })));
import { divisionIcon } from "./AppIcons";
import { divisionGuide } from "./Guidance";
import { setPendingSection } from "./pendingSection";
import { setPendingQuestion } from "./pendingQuestion";
import { commandCentre, commandCentre as commandCentre1024, commandCentre as commandCentre640 } from "./cover-images";

const FIELDS = actionFields<typeof Actions>();
type Dash = ApiResponse<typeof api, "getDashboard">;
type Project = Dash["projects"][number];
type OpenItem = Dash["openItems"][number];
type DetailSel = {
  title: string; kind: string; projectName: string; projectId: number; tab: string;
  owner?: string; date?: string | null; days?: number | null; detail?: string;
};

function DetailAside({ sel, onOpen, onClose }: {
  sel: DetailSel; onOpen: (id: number, tab: string) => void; onClose: () => void;
}) {
  return (
    <aside className="app-panel h-fit px-4 py-4 lg:sticky lg:top-3" aria-label={`Detail: ${sel.title}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">{sel.kind}</p>
        <button type="button" onClick={onClose} aria-label="Close detail" className="min-h-9 px-2 text-[var(--dim)]">✕</button>
      </div>
      <h3 className="mt-1 text-lg font-bold leading-snug tracking-tight">{sel.title}</h3>
      <dl className="mt-3 space-y-1.5 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Project</dt><dd className="text-right font-semibold">{sel.projectName}</dd></div>
        {sel.owner && <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">With</dt><dd className="text-right font-semibold">{sel.owner}</dd></div>}
        <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Division</dt>
          <dd className="font-semibold">{DIVISIONS.some((d) => d.id === sel.tab) ? divisionById(sel.tab).name : sel.tab}</dd></div>
        {sel.date !== undefined && (
          <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Date</dt>
            <dd className="font-semibold">{sel.date ? `${fmtDate(sel.date)}${sel.days != null ? ` · ${dueLabel(sel.days)}` : ""}` : "Not set"}</dd></div>
        )}
      </dl>
      {sel.detail && <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">{sel.detail}</p>}
      <button type="button" onClick={() => onOpen(sel.projectId, sel.tab)}
        className="mt-4 min-h-11 w-full rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
        Open in workspace →
      </button>
    </aside>
  );
}

const tabForItem = (i: OpenItem) => (i.kind === "Downstream review" ? "system" : i.division);

export function Dashboard({
  data, loading, error, errorMessage, onSignIn, focus, currentProjectId, onOpen, onOpenTab, onSelectProject, onCreate, onChat, onMarket, onBilling, onRetry,
  onGoProjects, pendingType, onClearPendingType, workspaceName, onOpenDivision,
}: {
  data: Dash | undefined; loading: boolean; error: boolean;
  /** The server's own words for the failure — never a guessed cause. */
  errorMessage?: string;
  onSignIn?: () => void;
  focus: "home" | "projects";
  currentProjectId: number | null;
  onOpen: (id: number) => void;
  onOpenTab: (id: number, tab: string) => void;
  onSelectProject: (id: number) => void;
  onCreate: (projectType?: string) => void; openConnect: () => void;
  isOwner: boolean; onChat: () => void;
  onDesign: () => void; onMarket: () => void; onBilling: () => void;
  onRetry?: () => void;
  /** Home's example gallery sends its tap to Projects, carrying the type. */
  onGoProjects?: (projectType?: string) => void;
  pendingType?: string;
  onClearPendingType?: () => void;
  /** Organisation / workspace name where one exists; the welcome line
      falls back to the person's name when there is none. */
  workspaceName?: string;
  /** Open a division (its preview first when no project exists yet). */
  onOpenDivision?: (division: string) => void;
}) {
  const queryClient = useQueryClient();
  const goProjects = onGoProjects ?? (() => undefined);
  const list = data?.projects ?? [];
  const selected = list.find((p) => p.id === currentProjectId) ?? list[0] ?? null;
  const detail = useQuery({
    queryKey: ["project", selected?.id ?? 0],
    queryFn: () => api.getProject({ id: selected!.id }),
    enabled: selected != null,
  });

  if (loading)
    return (
      <div className="mx-auto max-w-6xl px-3 py-10 sm:px-4" role="status">
        <div className="app-panel px-5 py-8">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">ARCHSPHERE</p>
          <p className="mt-2 text-xl font-bold tracking-tight">Opening your project record…</p>
          <div className="mt-5 grid grid-cols-7 gap-1.5" aria-hidden>
            {DIVISIONS.map((d, i) => (
              <span key={d.id} className="h-1.5 animate-pulse rounded-full bg-[var(--accent)]" style={{ animationDelay: `${i * 100}ms` }} />
            ))}
          </div>
        </div>
      </div>
    );
  if (error || !data) {
    // Say what the server actually said. A sign-in refusal is not a
    // connection failure, and calling it one sends the user hunting
    // for a network problem that does not exist (2026-12-23 live bug:
    // a lost session showed as "the connection didn't answer").
    const needsSignIn = /sign in to open your workspace/i.test(errorMessage ?? "");
    return (
      <div className="mx-auto max-w-6xl px-3 py-10 sm:px-4">
        <div className="app-panel px-5 py-8" role="alert">
          <p className="font-bold">Couldn&apos;t load Home.</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            {errorMessage || "The connection or server didn't answer."} Your projects are unchanged.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {needsSignIn && onSignIn && (
              <button type="button" onClick={onSignIn}
                className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">Sign in</button>
            )}
            {onRetry && (
              <button type="button" onClick={onRetry}
                className={`min-h-11 rounded-md px-5 text-sm font-bold ${needsSignIn && onSignIn
                  ? "border border-[var(--border)] hover:border-[var(--accent)]"
                  : "bg-[var(--accent)] text-[var(--on-accent)]"}`}>Retry</button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Workspace identity for the Home welcome line: the
  // organisation / workspace name where one exists, falling back to
  // the person's name. The same label serves the empty Home and the
  // with-projects Home, so a user always knows which workspace
  // they are in.
  const workspaceLabel = workspaceName?.trim() ? workspaceName.trim() : data.viewerName;

  if (focus === "projects")
    return (
      <main className="workspace-wide mx-auto space-y-3 px-3 pb-8 pt-3 sm:px-4">
        <header className="app-panel px-4 py-4 sm:px-5" aria-label="Projects">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--accent-soft)]">ARCHSPHERE · PROJECT BROWSER</p>
              <h1 className="page-title mt-0.5">Projects</h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
                {list.length === 0
                  ? "No projects yet — create your first project below and it opens into its own workspace."
                  : `${list.length} project${list.length === 1 ? "" : "s"} · ${list.filter((p) => p.status === "active").length} active. Pick one to see its structure, or open it into Workspace and its seven divisions.`}
              </p>
            </div>
            {list.length > 0 && !pendingType && (
              <button type="button" onClick={() => onCreate()}
                className="flex min-h-11 shrink-0 items-center gap-2 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
                <AppIcon name="plus" className="h-4 w-4" /> New project
              </button>
            )}
          </div>
        </header>
        {pendingType && (() => {
          const picked = STRUCTURE_TYPES.find((t) => t.projectType === pendingType);
          const label = picked?.label ?? pendingType;
          return (
          <section className="app-panel overflow-hidden"
            aria-label={startProjectLabel(label)}>
            <div className="grid sm:grid-cols-[minmax(0,1fr)_260px]">
              <div className="px-4 py-5 sm:px-5">
                <p className="text-xs font-semibold text-[var(--accent-soft)]">
                  Example type picked on Home · {pendingType}
                </p>
                <h1 className="mt-1 text-2xl font-bold leading-tight tracking-tight">
                  {startProjectLabel(label)}
                </h1>
                <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-[var(--dim)]">
                  {list.length === 0 ? "No projects yet — this is where your first one starts. " : ""}
                  Creating a project takes under a minute — name, type and location only.
                  Its structure (3D model, material quantities, schedule, BIM
                  explorer, documents &amp; site) is then created automatically from
                  its own record; client, budget, floors and the rest are added
                  inside the project, when you need them.
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => onCreate(pendingType)}
                    className="flex min-h-12 items-center gap-2 rounded-md bg-[var(--accent)] px-6 text-[15px] font-bold text-[var(--on-accent)]">
                    <AppIcon name="plus" className="h-4 w-4" /> {startProjectLabel(label)}
                  </button>
                  {onClearPendingType && (
                    <button type="button" onClick={onClearPendingType} className="app-tool min-h-12">
                      Not now
                    </button>
                  )}
                </div>
              </div>
              <div className="relative order-first sm:order-none" aria-hidden>
                <ExampleTypeImage kind={picked?.kind ?? structureKindForType(pendingType)}
                  className="h-36 sm:h-full sm:min-h-44" />
                <span className="absolute left-2.5 top-2.5 rounded bg-black/55 px-2 py-1 text-[11px] font-bold tracking-wide text-white">
                  EXAMPLE TYPE · {label.toUpperCase()}
                </span>
                <span className="absolute bottom-2.5 right-2.5 rounded bg-black/55 px-2 py-1 font-mono text-[10px] font-bold tracking-[0.14em] text-white/90">
                  CONCEPT VISUAL
                </span>
              </div>
            </div>
          </section>
          );
        })()}
        {list.length === 0 && !pendingType && (
          <section className="app-panel px-5 py-8 sm:px-8" aria-label="No projects yet">
            <h2 className="page-title">No projects yet — create your first project</h2>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[var(--dim)]">
              Tap an example type on Home, or start here — your structure
              (3D model, quantities, schedule, BIM data) is created automatically
              when your project is created. Creating takes under a minute — name, type
              and location only; you do not build the structure yourself.
            </p>
            <button type="button" onClick={() => onCreate()}
              className="mt-5 flex min-h-12 items-center gap-2 rounded-md bg-[var(--accent)] px-6 text-[15px] font-bold text-[var(--on-accent)]">
              <AppIcon name="plus" className="h-4 w-4" /> New project
            </button>
          </section>
        )}
        {list.length > 0 && (<>
        <ProjectBrowser data={data} onOpen={onOpen} onOpenTab={onOpenTab}
          currentProjectId={currentProjectId} onSelectProject={onSelectProject} />
        {selected ? (
          detail.data?.project ? (
            <Suspense fallback={
              <div className="app-panel px-5 py-8" role="status">
                <p className="text-xs font-semibold text-[var(--accent-soft)]">Project structure</p>
                <p className="mt-2 font-bold tracking-tight">Loading {selected.name}…</p>
              </div>
            }>
              <ProjectStructure
                key={selected.id}
                data={detail.data}
                invalidate={() => {
                  void queryClient.invalidateQueries({ queryKey: ["project", selected.id] });
                  void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
                }}
                goTab={(tab) => onOpenTab(selected.id, tab)}
              />
            </Suspense>
          ) : detail.isError ? (
            <section className="app-panel px-5 py-6" role="alert">
              <p className="font-bold">Couldn't load the structure for {selected.name}.</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                The project is unchanged — the connection or server didn't answer.
              </p>
              <button type="button" onClick={() => void detail.refetch()}
                className="mt-4 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
                Retry
              </button>
            </section>
          ) : (
            <div className="app-panel px-5 py-8" role="status">
              <p className="text-xs font-semibold text-[var(--accent-soft)]">Project structure</p>
              <p className="mt-2 font-bold tracking-tight">Loading {selected.name}…</p>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
                <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent)]" />
              </div>
            </div>
          )
        ) : null}
        </>)}
        <ClaimAccess onClaimed={(id) => onOpen(id)} />
      </main>
    );

  // One next action only, in priority order, from the real record:
  // most urgent overdue item assigned to you, then the first pending
  // approval, then your next open item by date, then continue the
  // selected project. Never more than one.
  type NextAction = { sentence: string; button: string; run: () => void };
  const byDays = (a: { days: number | null }, b: { days: number | null }) =>
    (a.days ?? 9999) - (b.days ?? 9999);
  const overdueMine: { title: string; projectName: string; projectId: number; tab: string; days: number }[] = [
    ...data.openItems
      .filter((i) => i.mine && i.days != null && i.days < 0)
      .map((i) => ({ title: i.title, projectName: i.projectName, projectId: i.projectId, tab: tabForItem(i), days: i.days as number })),
    ...data.attention
      .filter((a) => a.mine && a.severity === "overdue" && a.projectId > 0)
      .map((a) => ({ title: a.title, projectName: a.projectName, projectId: a.projectId, tab: a.division, days: a.days ?? 0 })),
  ].sort((a, b) => a.days - b.days);
  const firstApproval = [...data.openItems.filter((i) => i.kind === "Approval")].sort(byDays)[0];
  const nextMine = [...data.openItems.filter((i) => i.mine)].sort(byDays)[0];
  const itemSentence = (title: string, projectName: string, days: number | null) =>
    `${title} — ${projectName}${days != null ? ` · ${dueLabel(days).toLowerCase()}` : ""}.`;
  const topOverdue = overdueMine[0];
  const nextAction: NextAction = topOverdue
    ? {
        sentence: itemSentence(topOverdue.title, topOverdue.projectName, topOverdue.days),
        button: "Open this item",
        run: () => onOpenTab(topOverdue.projectId, topOverdue.tab),
      }
    : firstApproval
      ? {
          sentence: `Approval waiting: ${itemSentence(firstApproval.title, firstApproval.projectName, firstApproval.days)}`,
          button: "Open this approval",
          run: () => onOpenTab(firstApproval.projectId, tabForItem(firstApproval)),
        }
      : nextMine
        ? {
            sentence: itemSentence(nextMine.title, nextMine.projectName, nextMine.days),
            button: "Open this item",
            run: () => onOpenTab(nextMine.projectId, tabForItem(nextMine)),
          }
        : selected
          ? {
              sentence: `Continue ${selected.name} — ${STAGES[selected.currentStage]?.name ?? "in progress"} stage, ${placeLabel(selected.location, selected.country) || selected.type}.`,
              button: "Continue project",
              run: () => { onSelectProject(selected.id); onOpen(selected.id); },
            }
          : { sentence: "Start your first project.", button: "New project", run: () => onCreate() };

  const recentProjects = [...list]
    .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
    .slice(0, 4);
  const recent = recentProjects[0] ?? null;
  const portfolioHealth = [...list].sort((a, b) => a.health.score - b.health.score).slice(0, 4);

  // Phase 3 — Home is workspace-wide only, in the directive's §5 order
  // (§1 welcome, §2 quick actions, §3 Intelligence, §4 attention,
  // §5 projects, §6 overview, §7 health, §8 activity, §9 insights,
  // §10 additional information). Project-level panels — weather, hero,
  // model preview, summed budget/BOQ — live in the Project Command
  // Centre now, never here.
  return (
    <main className="mx-auto max-w-6xl space-y-3 px-3 pb-8 pt-3 sm:px-4">
      <HomeWelcome data={data} workspaceLabel={workspaceLabel} nextAction={nextAction} />
      <QuickActions
        data={data} selected={selected} recent={recent}
        onCreate={onCreate} onOpenTab={onOpenTab} onOpen={onOpen}
        onChat={onChat} goProjects={goProjects} />
      <IntelligenceEntry data={data} onChat={onChat} />
      <NeedsAttention data={data} onOpenTab={onOpenTab} onBilling={onBilling} />
      <MyProjects data={data} recent={recentProjects} onOpen={onOpen}
        onSelectProject={onSelectProject} onCreate={onCreate} goProjects={goProjects} />
      <WorkspaceOverview data={data} selected={selected} onOpenTab={onOpenTab} goProjects={goProjects} />
      <ProjectHealth data={data} health={portfolioHealth} onOpen={onOpen} />
      {/* Phase 5 — §8 and §9 sit side by side from tablet up (two
          readable columns, same order, same content); they stack on
          phone, where one column is the right hierarchy. */}
      <div className="grid items-start gap-3 md:grid-cols-2">
        <RecentActivity data={data} onOpenTab={onOpenTab} />
        <IntelligenceInsights data={data} onOpenTab={onOpenTab} />
      </div>
      <AdditionalInfo data={data} />

      {list.length === 0 && (
        <FirstTimeGuide data={data} onOpenDivision={onOpenDivision} goProjects={goProjects} onCreate={onCreate} />
      )}

      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 px-1 text-sm">
        <button type="button" onClick={onMarket} className="min-h-11 font-semibold text-[var(--dim)] hover:text-[var(--text)]">Market intelligence</button>
        <button type="button" onClick={onBilling} className="min-h-11 font-semibold text-[var(--dim)] hover:text-[var(--text)]">Billing &amp; plans</button>
      </p>
      <ClaimAccess onClaimed={(id) => onOpen(id)} />
    </main>
  );
}
/* ---------------- Phase 3 — Home, directive §5 sections 1–10 ----------------
   Home is workspace-wide only. Project-level content (weather, hero,
   model preview, a single project's budget/BOQ) lives in the Project
   Command Centre (Workspace Overview tab). Nothing here is invented:
   every figure, item and insight comes from getDashboard, and every
   figure links to its source. */

function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

type Persona = "owner" | "architect" | "engineer" | "qs" | "contractor" | "developer" | "student";

/** The viewer's working role, from their recorded profession where
    one exists, else their matrix role. Ordering only — never a
    permission: the server still enforces every capability. */
function personaFor(profession: string, role: string): Persona {
  const p = profession.toLowerCase();
  if (/student/.test(p)) return "student";
  if (/quantity surveyor|\bqs\b/.test(p)) return "qs";
  if (/contractor|site supervisor|project manager|builder/.test(p)) return "contractor";
  if (/structural|civil|mechanical|electrical|\bmep\b|engineer/.test(p)) return "engineer";
  if (/architect/.test(p)) return "architect";
  if (/client|investor|developer|owner/.test(p)) return "developer";
  // No profession recorded: fall back to the matrix role in force
  // (a shared project's grant role, else Owner).
  const r = role.toLowerCase();
  if (/quantity surveyor/.test(r)) return "qs";
  if (/contractor/.test(r)) return "contractor";
  if (/architect/.test(r)) return "architect";
  if (/engineer/.test(r)) return "engineer";
  if (/client|investor/.test(r)) return "developer";
  return "owner";
}

const PERSONA_LABEL: Record<Persona, string> = {
  owner: "Founder workspace", architect: "Architect", engineer: "Engineer",
  qs: "Quantity surveyor", contractor: "Contractor",
  developer: "Developer / owner", student: "Student",
};

/** Quick-action order per role. The six actions never change, only
    their order. */
const QUICK_ORDER: Record<Persona, string[]> = {
  owner: ["create-project", "upload-documents", "create-task", "invite", "ask", "open-recent"],
  architect: ["ask", "create-project", "upload-documents", "open-recent", "create-task", "invite"],
  engineer: ["create-task", "upload-documents", "ask", "open-recent", "create-project", "invite"],
  qs: ["upload-documents", "create-task", "open-recent", "ask", "create-project", "invite"],
  contractor: ["create-task", "open-recent", "upload-documents", "ask", "create-project", "invite"],
  developer: ["open-recent", "ask", "create-project", "create-task", "upload-documents", "invite"],
  student: ["ask", "open-recent", "create-project", "create-task", "upload-documents", "invite"],
};

/* ---------------- §1 + §2 — compact header and personal welcome ----------------
   Small identity line, greeting, date, workspace, one-line summary and
   the one next action. No banner, no branding repetition, no division
   list — those live in navigation. */

function HomeWelcome({ data, workspaceLabel, nextAction }: {
  data: Dash; workspaceLabel: string;
  nextAction: { sentence: string; button: string; run: () => void };
}) {
  const active = data.projects.filter((p) => p.status === "active").length;
  const overdue = data.attention.filter((a) => a.severity === "overdue").length;
  const summary = data.projects.length === 0
    ? "No projects yet — create your first project to begin. Its structure is created automatically."
    : `${active} active project${active === 1 ? "" : "s"} · ${data.attention.length} item${data.attention.length === 1 ? "" : "s"} needing attention${overdue ? ` · ${overdue} overdue` : ""}${data.overview.pendingApprovals ? ` · ${data.overview.pendingApprovals} approval${data.overview.pendingApprovals === 1 ? "" : "s"} waiting` : ""}.`;
  return (
    <section className="app-panel px-5 py-4 sm:px-6" aria-label="Welcome">
      <p className="text-xs font-semibold text-[var(--accent-soft)]">ARCHSPHERE · HOME</p>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Welcome back, {data.viewerName}</h1>
        <p className="text-[13px] text-[var(--dim)]">
          {fmtDate(data.today)} · {workspaceLabel} · {data.projects.length} project{data.projects.length === 1 ? "" : "s"}
        </p>
      </div>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{summary}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="text-xs font-bold text-[var(--accent-soft)]">Next action</p>
          <p className="mt-0.5 text-[15px] font-semibold leading-snug">{nextAction.sentence}</p>
        </div>
        <button type="button" onClick={nextAction.run}
          className="min-h-11 shrink-0 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
          {nextAction.button} →
        </button>
      </div>
    </section>
  );
}

/* ---------------- §7 quick actions — compact, role-prioritised ----------------
   The six named actions. Actions that need a project open the most
   recent one; with no project they open the project browser so one can
   be picked or created first — never a dead button. "Invite Team
   Member" is shown only when the server says this viewer may invite;
   the invite actions re-check on the server in any case. */

type QuickActionDef = {
  id: string; icon: "plus" | "documents" | "record" | "connect" | "intelligence" | "projects";
  title: string; sub: string; run: () => void;
};

function QuickActions({ data, selected, recent, onCreate, onOpenTab, onOpen, onChat, goProjects }: {
  data: Dash; selected: Project | null; recent: Project | null;
  onCreate: () => void; onOpenTab: (id: number, tab: string) => void;
  onOpen: (id: number) => void; onChat: () => void; goProjects: () => void;
}) {
  const persona = personaFor(data.viewerProfession, data.viewerRole);
  const all: QuickActionDef[] = [
    { id: "create-project", icon: "plus", title: "Create Project", sub: "Name, type, location", run: () => onCreate() },
    {
      id: "upload-documents", icon: "documents", title: "Upload Documents",
      sub: selected ? `In ${selected.name}` : "Choose a project first",
      run: () => { if (selected) onOpenTab(selected.id, "documents"); else goProjects(); },
    },
    {
      id: "create-task", icon: "record", title: "Create Task",
      sub: selected ? `In ${selected.name}` : "Choose a project first",
      run: () => { if (selected) onOpenTab(selected.id, "record"); else goProjects(); },
    },
    {
      id: "invite", icon: "connect", title: "Invite Team Member",
      sub: selected ? `To ${selected.name}` : "Choose a project first",
      run: () => {
        if (selected) {
          setPendingSection({ projectId: selected.id, tab: "connect", sectionId: "connect-team" });
          onOpenTab(selected.id, "connect");
        } else goProjects();
      },
    },
    { id: "ask", icon: "intelligence", title: "Ask ARCHSPHERE Intelligence", sub: "Agents, project-aware", run: onChat },
    {
      id: "open-recent", icon: "projects", title: "Open Recent Project",
      sub: recent ? recent.name : "No project yet",
      run: () => { if (recent) onOpen(recent.id); else goProjects(); },
    },
  ];
  const ordered = QUICK_ORDER[persona]
    .map((id) => all.find((a) => a.id === id)!)
    .filter((a) => a.id !== "invite" || data.canInvite);
  return (
    <section aria-label="Quick actions">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1 pb-2">
        <h2 className="section-title">Quick actions</h2>
        <p className="text-[13px] text-[var(--dim)]">Ordered for your role — {PERSONA_LABEL[persona]}.</p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-3">
        {ordered.map((action) => (
          <button key={action.id} type="button" onClick={action.run}
            className="flex min-h-11 flex-col items-start gap-2 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-left hover:border-[var(--accent)]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]">
              <AppIcon name={action.icon} className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold leading-tight">{action.title}</span>
              <span className="mt-0.5 block break-words text-[13px] leading-snug text-[var(--dim)]">{action.sub}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ---------------- §3 — ARCHSPHERE Intelligence entry ----------------
   A prompt area, the assistant, context-aware suggestions and recent
   conversations. The whole chat stays on the Intelligence screen — the
   question is handed over, never pasted here. */

function IntelligenceEntry({ data, onChat }: { data: Dash; onChat: () => void }) {
  const [question, setQuestion] = useState("");
  const ask = (text: string) => {
    const q = text.trim();
    if (!q) return;
    setPendingQuestion(q);
    onChat();
  };
  const suggestions = useMemo(() => {
    const out: string[] = [];
    const overBudget = data.projects.find((p) => p.budget && p.boqTotal > p.budget);
    if (overBudget) out.push(`Why is ${overBudget.name} over budget, and where is the money?`);
    if (data.openItems.some((i) => i.mine && i.days != null && i.days < 0))
      out.push("What is overdue, and who owns it?");
    const noModel = data.projects.find((p) => p.status === "active" && !p.roomCount);
    if (noModel) out.push(`What should I model first in ${noModel.name}?`);
    if (data.overview.pendingApprovals) out.push("Which approvals are waiting, and what do they need?");
    if (data.projects.length === 0) out.push("What do I need to start my first project?");
    return out.slice(0, 3);
  }, [data]);
  const recent = useQuery({
    queryKey: ["intelligence", "general", 3],
    queryFn: () => api.getIntelligence({ projectId: null, conversationLimit: 3, messageLimit: 1 }),
  });
  const conversations = recent.data?.conversations ?? [];
  return (
    <section id="intelligence-entry" className="app-panel scroll-mt-3 px-4 py-4 sm:px-5" aria-label="ARCHSPHERE Intelligence">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold tracking-tight">ARCHSPHERE Intelligence</h2>
        <button type="button" onClick={onChat} className="min-h-9 text-sm font-bold text-[var(--accent-soft)]">Open Intelligence →</button>
      </div>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
        Ask about a project or a decision — answers keep facts, assumptions and estimates apart, and never certify engineering.
      </p>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(question); setQuestion(""); }}>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Ask ARCHSPHERE Intelligence</span>
          <input value={question} onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about a project, a cost, a deadline…"
            className="min-h-11 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-base outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] sm:text-sm" />
        </label>
        <button type="submit" disabled={!question.trim()}
          className="min-h-11 shrink-0 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">
          Ask →
        </button>
      </form>
      {suggestions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Suggested questions">
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => ask(s)}
              className="min-h-9 rounded-full border border-[var(--border)] px-3.5 text-[13px] font-semibold text-[var(--dim)] hover:border-[var(--accent)] hover:text-[var(--text)]">
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 border-t border-[var(--border)] pt-3">
        <p className="text-xs font-bold text-[var(--dim)]">Recent conversations</p>
        {recent.isPending ? (
          <p className="mt-1.5 text-sm text-[var(--dim)]">Reading recent conversations…</p>
        ) : recent.isError ? (
          <p className="mt-1.5 text-sm text-[var(--dim)]">Recent conversations couldn&apos;t be loaded — open Intelligence to see them.</p>
        ) : conversations.length === 0 ? (
          <p className="mt-1.5 text-sm text-[var(--dim)]">No conversations yet — ask your first question above.</p>
        ) : (
          <ul className="mt-1 divide-y divide-[var(--border)]">
            {conversations.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={onChat}
                  className="flex w-full flex-wrap items-baseline gap-x-3 py-2 text-left hover:bg-[var(--surface-2)]">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-snug">{c.title}</span>
                    <span className="block text-[12px] text-[var(--dim)]">
                      {c.agent} · {fmtDate(c.createdAt.slice(0, 10))} · {c.messageTotal} message{c.messageTotal === 1 ? "" : "s"}
                    </span>
                  </span>
                  <span className="text-[var(--dim)]" aria-hidden>›</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/* ---------------- §4 — Needs Your Attention ----------------
   Named exactly that. The most important first: role relevance, then
   severity (overdue, soon, upcoming), then date. Capped at 5 with a
   "View full list" affordance; a Mine-only filter keeps the old
   my-items view one tap away. Billing items (projectId 0) open Billing. */

type AttentionItem = Dash["attention"][number];
const SEVERITY_RANK = { overdue: 0, soon: 1, upcoming: 2 } as const;

function attentionTab(a: AttentionItem) {
  return a.kind === "Downstream review pending" ? "system" : a.division;
}

function attentionRelevance(a: AttentionItem, persona: Persona): number {
  const text = `${a.kind} ${a.title}`.toLowerCase();
  switch (persona) {
    case "qs": return /quote|valuation|invoice|boq|budget|material|price/.test(text) ? 0 : 1;
    case "engineer": return /downstream|review|risk|check|coordination/.test(text) ? 0 : 1;
    case "contractor": return /task|programme|material|service|maintenance/.test(text) ? 0 : 1;
    case "architect": return /approval|downstream|submittal|design/.test(text) ? 0 : 1;
    case "developer": return /approval|invoice|target|valuation/.test(text) ? 0 : 1;
    default: return 0;
  }
}

function NeedsAttention({ data, onOpenTab, onBilling }: {
  data: Dash; onOpenTab: (id: number, tab: string) => void; onBilling: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);
  const persona = personaFor(data.viewerProfession, data.viewerRole);
  const items = useMemo(() => {
    const rows = mineOnly ? data.attention.filter((a) => a.mine) : data.attention;
    return [...rows].sort((a, b) =>
      attentionRelevance(a, persona) - attentionRelevance(b, persona) ||
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      (a.days ?? 9999) - (b.days ?? 9999));
  }, [data.attention, mineOnly, persona]);
  const shown = showAll ? items : items.slice(0, 5);
  const open = (a: AttentionItem) => {
    if (a.projectId === 0) { onBilling(); return; }
    onOpenTab(a.projectId, attentionTab(a));
  };
  return (
    <section id="needs-attention" className="app-panel scroll-mt-3" aria-label="Needs your attention">
      <div className="app-panel-head flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 sm:px-5">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Needs Your Attention</h2>
          <p className="mt-0.5 text-[13px] text-[var(--dim)]">
            The most important first — overdue, then soon, then upcoming. Only real items from the record; nothing is invented to fill this list.
          </p>
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Filter attention">
          {(["all", "mine"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={(f === "mine") === mineOnly}
              onClick={() => setMineOnly(f === "mine")}
              className={`min-h-9 min-w-11 rounded-full px-3.5 text-[13px] font-bold ${(f === "mine") === mineOnly
                ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--text)]"
                : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {f === "mine" ? "Mine only" : "All"}
            </button>
          ))}
        </div>
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-5 text-[15px] leading-relaxed text-[var(--dim)] sm:px-5">
          Nothing needs your attention — no overdue work, approvals, risks or invoices on record. When dated work lands, the most important items appear here first.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-[var(--border)] px-4 sm:px-5">
            {shown.map((a) => (
              <li key={a.key}>
                <button type="button" onClick={() => open(a)}
                  className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-left hover:bg-[var(--surface-2)]">
                  <span className={`w-24 shrink-0 font-mono text-[11px] font-bold ${a.severity === "overdue" ? "text-[var(--danger-soft)]" : a.severity === "soon" ? "text-[var(--warning-text)]" : "text-[var(--dim)]"}`}>
                    {a.days != null ? dueLabel(a.days) : "Waiting"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{a.title}</span>
                    <span className="block text-[13px] text-[var(--dim)]">
                      {a.kind}{a.test ? " · TEST" : ""} · {a.projectName} · With: {a.owner}
                    </span>
                  </span>
                  <span className="text-[var(--dim)]" aria-hidden>›</span>
                </button>
              </li>
            ))}
          </ul>
          {items.length > 5 && (
            <div className="px-4 pb-4 sm:px-5">
              <button type="button" onClick={() => setShowAll((s) => !s)}
                className="min-h-11 text-sm font-bold text-[var(--accent-soft)]">
                {showAll ? "Show less" : `View full list (${items.length})`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ---------------- §5 — My Projects ----------------
   Genuine projects only, most recently active first, 4 on Home with
   "View all projects". Each card shows its image/model preview, name,
   location, type, stage, status, progress and last-updated date. */

function MyProjects({ recent, onOpen, onSelectProject, onCreate, goProjects }: {
  data: Dash; recent: Project[];
  onOpen: (id: number) => void; onSelectProject: (id: number) => void;
  onCreate: () => void; goProjects: () => void;
}) {
  return (
    <section id="my-projects" className="scroll-mt-3" aria-label="My projects">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-1 pb-2">
        <h2 className="section-title">My Projects</h2>
        <button type="button" onClick={goProjects}
          className="min-h-9 text-sm font-bold text-[var(--accent-soft)]">View all projects →</button>
      </div>
      {recent.length === 0 ? (
        <div className="app-panel px-5 py-6 sm:px-6">
          <p className="font-bold">No projects yet — create your first project to see it here.</p>
          <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-[var(--dim)]">
            Your projects will appear here, most recently active first, with their stage, health and
            last-updated date — tap one to continue where you left off.
          </p>
          <button type="button" onClick={() => onCreate()}
            className="mt-4 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
            Create Project →
          </button>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {recent.map((p) => (
            <li key={p.id} className="app-panel flex flex-col overflow-hidden">
              <div className="relative" aria-hidden>
                {p.modelRooms.length ? (
                  <div className="model-viewport h-32 rounded-none border-0">
                    <Model3D rooms={p.modelRooms} interactive={false} minimal height="h-32"
                      label={`Live 3D preview of ${p.name}`} />
                  </div>
                ) : (
                  <ExampleTypeImage kind={structureKindForType(p.type)} className="h-32" />
                )}
                <span className="absolute left-2.5 top-2.5 rounded bg-[#102A56]/80 px-2 py-1 font-mono text-[10px] font-bold tracking-[0.12em] text-white">
                  {p.modelRooms.length ? `LIVE 3D · ${p.roomCount} SPACES` : `${p.type.toUpperCase()} · TYPE IMAGE`}
                </span>
                {/* Health is shown once, in the card body (HealthChip next
                    to the stage) — not repeated as a second overlay chip. */}
              </div>
              <div className="flex flex-1 flex-col px-4 py-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]">
                    <AppIcon name="projects" className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="break-words font-bold leading-tight">{p.name}</h3>
                    <p className="mt-0.5 text-[13px] leading-snug text-[var(--dim)]">
                      {p.type} · {placeLabel(p.location, p.country) || "Location not set"}
                    </p>
                  </div>
                </div>
                <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] font-semibold">
                  <span>{String(p.currentStage + 1).padStart(2, "0")} {STAGES[p.currentStage]?.name}</span>
                  <HealthChip rag={p.health.rag as Rag} score={p.health.score} />
                </p>
                <div className="mt-3" aria-label={`Progress: ${p.doneStages} of 14 stages complete`}>
                  <div className="flex items-baseline justify-between text-[12px] font-semibold text-[var(--dim)]">
                    <span>Progress</span>
                    <span className="tabular-nums text-[var(--text)]">{Math.round((p.doneStages / 14) * 100)}% · {p.doneStages}/14 stages</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
                    <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.round((p.doneStages / 14) * 100)}%` }} />
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[var(--border)] pt-3 text-[12.5px]">
                  <div>
                    <dt className="font-semibold text-[var(--dim)]">Budget / BOQ</dt>
                    <dd className="font-bold tabular-nums">
                      {p.budget ? compactMoney(p.currency, p.budget) : "Not set"}
                      {p.boqLines ? ` · ${compactMoney(p.currency, p.boqTotal)}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[var(--dim)]">Schedule</dt>
                    <dd className="font-bold tabular-nums">
                      {p.scheduleProgress != null ? `${p.scheduleProgress}% complete` : "No programme"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[var(--dim)]">Open / overdue</dt>
                    <dd className={`font-bold tabular-nums ${p.overdueTasks ? "text-[var(--danger-soft)]" : ""}`}>
                      {p.openTasks} open{p.overdueTasks ? ` · ${p.overdueTasks} overdue` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[var(--dim)]">Risks to clear</dt>
                    <dd className={`font-bold tabular-nums ${p.failedChecks || p.pendingImpacts ? "text-[var(--warning-text)]" : ""}`}>
                      {p.failedChecks} failed checks · {p.pendingImpacts} impacts
                    </dd>
                  </div>
                </dl>
                {p.nextDeadline && (
                  <p className="mt-2 text-[13px] leading-snug text-[var(--dim)]">
                    Next: {p.nextDeadline.title} · {fmtDate(p.nextDeadline.date)}
                  </p>
                )}
                <p className="mt-2 text-[13px] leading-snug text-[var(--dim)]">
                  Last updated {fmtDate(p.lastActivityAt.slice(0, 10))} · {p.status === "active" ? "Active" : p.status.replace("_", " ")}
                </p>
                <button type="button" onClick={() => { onSelectProject(p.id); onOpen(p.id); }}
                  aria-label={`Open ${p.name}`}
                  className="mt-auto min-h-11 pt-3 text-left text-sm font-bold text-[var(--accent-soft)]">
                  Open →
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------- §6 — Workspace Overview ----------------
   One concise section from getDashboard.overview + divisionStats:
   active projects, pending actions, team, recent documents, tasks,
   activity. Every figure is a button to its source. */

function WorkspaceOverview({ data, selected, onOpenTab, goProjects }: {
  data: Dash; selected: Project | null;
  onOpenTab: (id: number, tab: string) => void; goProjects: () => void;
}) {
  const openTasks = data.divisionStats.reduce((s, d) => s + d.open, 0);
  const activeDivisions = data.divisionStats.filter((d) => d.open > 0);
  const figures: { label: string; value: number; sub: string; run: () => void }[] = [
    {
      label: "Active projects", value: data.projects.filter((p) => p.status === "active").length,
      sub: `${data.projects.length} total`, run: goProjects,
    },
    {
      label: "Pending actions", value: data.attention.length,
      sub: "Dated work, next 30 days", run: () => scrollToId("needs-attention"),
    },
    {
      label: "Team", value: data.overview.teamCount, sub: "People on your projects",
      run: () => {
        if (selected) {
          setPendingSection({ projectId: selected.id, tab: "connect", sectionId: "connect-team" });
          onOpenTab(selected.id, "connect");
        } else goProjects();
      },
    },
    {
      label: "Recent documents", value: data.overview.documentCount, sub: "Files on record",
      run: () => { if (selected) onOpenTab(selected.id, "documents"); else goProjects(); },
    },
    {
      label: "Open tasks", value: openTasks, sub: "Across every division",
      run: () => { if (selected) onOpenTab(selected.id, "record"); else goProjects(); },
    },
    {
      label: "Recent activity", value: data.activity.length, sub: "Latest recorded changes",
      run: () => scrollToId("recent-activity"),
    },
  ];
  return (
    <section id="workspace-overview" className="app-panel scroll-mt-3" aria-label="Workspace overview">
      <div className="app-panel-head px-4 py-3 sm:px-5">
        <h2 className="text-lg font-bold tracking-tight">Workspace Overview</h2>
        <p className="mt-0.5 text-[13px] text-[var(--dim)]">
          Your whole workspace in six figures — every one from the live record. Tap a figure to see its source.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-px bg-[var(--border)] md:grid-cols-3">
        {figures.map((f) => (
          <button key={f.label} type="button" onClick={f.run}
            className="bg-[var(--surface)] px-4 py-4 text-left hover:bg-[var(--surface-2)]">
            <span className="block text-[28px] font-bold leading-none tracking-tight tabular-nums">{f.value}</span>
            <span className="mt-1.5 block text-[13px] font-bold">{f.label}</span>
            <span className="block text-[12px] text-[var(--dim)]">{f.sub}</span>
          </button>
        ))}
      </div>
      <p className="px-4 py-3 text-[13px] leading-relaxed text-[var(--dim)] sm:px-5">
        {activeDivisions.length
          ? `Open tasks by division: ${activeDivisions.map((d) => `${divisionById(d.division).name} ${d.open} open${d.overdue ? ` (${d.overdue} overdue)` : ""}`).join(" · ")}.`
          : "No open tasks in any division."}
        {` ${data.overview.decisionCount} decision${data.overview.decisionCount === 1 ? "" : "s"} on record${data.overview.proposedDecisions ? `, ${data.overview.proposedDecisions} awaiting approval` : ""} · ${data.overview.openRisks} open risk${data.overview.openRisks === 1 ? "" : "s"}${data.overview.highRisks ? ` (${data.overview.highRisks} high)` : ""}.`}
      </p>
    </section>
  );
}

/* ---------------- §7 — Project Health and Performance ----------------
   Workspace figures and individual-project figures are labelled apart.
   Workspace figures are counts only — money is never summed across
   projects. Each project's budget, BOQ and programme sit on its own
   line, in its own currency. */

function ProjectHealth({ data, health, onOpen }: {
  data: Dash; health: Project[]; onOpen: (id: number) => void;
}) {
  const overdueTasks = data.projects.reduce((s, p) => s + p.overdueTasks, 0);
  const openTasks = data.projects.reduce((s, p) => s + p.openTasks, 0);
  return (
    <section id="project-health" className="app-panel scroll-mt-3" aria-label="Project health and performance">
      <div className="app-panel-head px-4 py-3 sm:px-5">
        <h2 className="text-lg font-bold tracking-tight">Project Health and Performance</h2>
        <p className="mt-0.5 text-[13px] text-[var(--dim)]">
          Workspace figures are counts only — money is never summed across projects. Each project&apos;s budget, BOQ and programme are shown on its own line, in its own currency.
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-px border-b border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
        {([
          ["Active projects", data.projects.filter((p) => p.status === "active").length],
          ["Open tasks", openTasks],
          ["Overdue tasks", overdueTasks],
          ["Open risks", data.overview.openRisks],
        ] as [string, number][]).map(([label, value]) => (
          <div key={label} className="bg-[var(--surface)] px-4 py-3">
            <dt className="text-[12px] font-semibold text-[var(--dim)]">{label}</dt>
            <dd className="mt-0.5 text-xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {health.length === 0 ? (
        <p className="px-4 py-5 text-[15px] leading-relaxed text-[var(--dim)] sm:px-5">
          No projects yet — health, budget and programme appear here per project once the first one exists.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {health.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onOpen(p.id)}
                className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 px-4 py-3 text-left hover:bg-[var(--surface-2)] sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{p.name}</span>
                  <span className="block text-[13px] text-[var(--dim)]">
                    {STAGES[p.currentStage]?.name} · {p.doneStages}/14 stages · {p.budget ? `Budget ${compactMoney(p.currency, p.budget)}` : "No budget"}
                    {p.boqLines ? ` · BOQ ${compactMoney(p.currency, p.boqTotal)}` : " · No BOQ"}
                    {p.scheduleProgress != null ? ` · Programme ${p.scheduleProgress}%` : ""}
                    {` · ${p.failedChecks} failed checks · ${p.pendingImpacts} impacts`}
                  </span>
                </span>
                <HealthChip rag={p.health.rag as Rag} score={p.health.score} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ---------------- §8 — Recent Activity ----------------
   A concise timeline, most useful first, with a "View full history"
   affordance. The feed holds the latest 14 recorded changes; older
   ones live in each project's Record → History & audit. */

function RecentActivity({ data, onOpenTab }: { data: Dash; onOpenTab: (id: number, tab: string) => void }) {
  const [showAll, setShowAll] = useState(false);
  const [sel, setSel] = useState<DetailSel | null>(null);
  const shown = showAll ? data.activity : data.activity.slice(0, 6);
  return (
    <section id="recent-activity" className="scroll-mt-3" aria-label="Recent activity">
      <Panel title="Recent Activity" sub="Who changed what, and what each change left waiting.">
        {data.activity.length === 0 ? (
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
            No recorded changes yet. Edit the model, the site or the BOQ and the stream starts.
          </p>
        ) : (
          <>
            <div className={`grid items-start gap-3 ${sel ? "lg:grid-cols-[minmax(0,1fr)_280px]" : ""}`}>
              <ul className="mt-1 divide-y divide-[var(--border)]">
                {shown.map((a) => (
                  <li key={a.id}>
                    <button type="button" onClick={() => setSel({
                      title: a.title, kind: "Change", projectName: a.projectName, projectId: a.projectId, tab: "system",
                      owner: a.actor, date: a.createdAt.slice(0, 10),
                      detail: a.pendingReviews ? `${a.pendingReviews} downstream review${a.pendingReviews === 1 ? "" : "s"} still pending.` : "Fully propagated — no reviews pending.",
                    })} className="flex w-full gap-2.5 py-2.5 text-left hover:bg-[var(--surface-2)]">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.pendingReviews ? "bg-[var(--amber)]" : "bg-[var(--success)]"}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[13.5px] font-semibold leading-snug">{a.title}</span>
                        <span className="block text-[12px] text-[var(--dim)]">
                          {a.projectName} · {a.actor} · {fmtDate(a.createdAt.slice(0, 10))}
                          {a.pendingReviews ? ` · ${a.pendingReviews} pending` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {sel && <DetailAside sel={sel} onOpen={onOpenTab} onClose={() => setSel(null)} />}
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
              Showing the latest {shown.length} of {data.activity.length} recorded changes. Older changes live in each project&apos;s Record → History &amp; audit.
            </p>
            {data.activity.length > 6 && (
              <button type="button" onClick={() => setShowAll((s) => !s)}
                className="mt-1 min-h-11 text-sm font-bold text-[var(--accent-soft)]">
                {showAll ? "Show less" : "View full history"}
              </button>
            )}
          </>
        )}
      </Panel>
    </section>
  );
}

/* ---------------- §9 — Intelligence Insights ----------------
   Named section. Every insight names its project, its source area, the
   date the record last changed, and whether it is verified, an
   estimate, an assumption or AI-generated — with confidence. The feed
   is computed from the record, so every item here is verified; AI
   never silently changes approved information. */

function IntelligenceInsights({ data, onOpenTab }: { data: Dash; onOpenTab: (id: number, tab: string) => void }) {
  const sev = { critical: "text-[var(--danger-soft)]", warning: "text-[var(--warning-text)]", insight: "text-[var(--accent-soft)]" } as const;
  const critical = data.intelligenceFeed.filter((f) => f.severity === "critical").length;
  const warnings = data.intelligenceFeed.filter((f) => f.severity === "warning").length;
  const first = data.intelligenceFeed[0];
  return (
    <section id="intelligence-insights" className="scroll-mt-3" aria-label="Intelligence insights">
      <Panel title="Intelligence Insights" sub="Computed from the shared record — never typed by hand, never a professional approval. AI never silently changes approved information.">
        <p className="mt-3 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3 text-sm leading-relaxed" role="status">
          {first
            ? <>The record is flagging {data.intelligenceFeed.length} thing{data.intelligenceFeed.length === 1 ? "" : "s"}
                {critical ? ` — ${critical} critical` : ""}{warnings ? `${critical ? "," : " —"} ${warnings} warning${warnings === 1 ? "" : "s"}` : ""}.
                {" "}Start with “{first.title}” in {first.projectName}.</>
            : "Nothing needs attention right now — the record is raising no failed checks, high risks, pending reviews or missing foundations."}
        </p>
        {data.intelligenceFeed.length === 0 ? null : (
          <ul className="mt-1 divide-y divide-[var(--border)]">
            {data.intelligenceFeed.slice(0, 6).map((f) => (
              <li key={f.key}>
                <button type="button" onClick={() => onOpenTab(f.projectId, f.tab)}
                  className="w-full py-2.5 text-left hover:bg-[var(--surface-2)]">
                  <span className={`text-xs font-semibold ${sev[f.severity]}`}>
                    {f.severity} · {f.projectName}
                  </span>
                  <span className="block font-semibold leading-snug">{f.title}</span>
                  <span className="block text-[13px] leading-relaxed text-[var(--dim)]">{f.detail}</span>
                  <span className="mt-0.5 block text-[12px] text-[var(--dim)]">
                    Source: {f.source}{f.date ? ` · Record last changed ${fmtDate(f.date)}` : ""}
                    {` · ${f.basis === "verified" ? "Verified from the record" : f.basis === "estimate" ? "Estimate" : f.basis === "assumption" ? "Assumption" : "AI-generated"} · Confidence: ${f.confidence}`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </section>
  );
}

/* ---------------- §10 — Additional Information ----------------
   Collapsed / expandable only, progressive disclosure: notifications,
   team updates, announcements, upcoming activities. No feature
   shortcuts here — these are summaries, not navigation. */

function AdditionalInfo({ data }: { data: Dash }) {
  const teamUpdates = data.activity.filter((a) => a.actor !== data.viewerName).slice(0, 3);
  const upcoming = [...data.attention]
    .filter((a) => a.severity !== "overdue")
    .sort((a, b) => (a.days ?? 9999) - (b.days ?? 9999))
    .slice(0, 3);
  return (
    <section id="additional-information" className="scroll-mt-3" aria-label="Additional information">
      <details className="app-panel px-4 py-3 sm:px-5">
        <summary className="cursor-pointer text-base font-bold leading-snug">Additional information</summary>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
          Notifications, team updates, announcements and upcoming activities — kept collapsed so Home stays short. Nothing here is a feature shortcut.
        </p>
        <div className="mt-3 space-y-4">
          <div>
            <h3 className="text-sm font-bold">Notifications</h3>
            <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">
              {data.attention.length === 0
                ? "Nothing is dated or pending in the next 30 days — the bell in the top bar is empty too."
                : `${data.attention.length} dated item${data.attention.length === 1 ? "" : "s"} in the next 30 days — open the bell in the top bar to see each one. Control each kind in Settings → Notifications.`}
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold">Team updates</h3>
            {teamUpdates.length === 0 ? (
              <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">No changes by other people yet.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {teamUpdates.map((a) => (
                  <li key={a.id} className="text-sm leading-relaxed text-[var(--dim)]">
                    <span className="font-semibold text-[var(--text)]">{a.title}</span>
                    {` — ${a.projectName} · ${a.actor} · ${fmtDate(a.createdAt.slice(0, 10))}`}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="text-sm font-bold">Announcements</h3>
            <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">No announcements recorded.</p>
          </div>
          <div>
            <h3 className="text-sm font-bold">Upcoming activities</h3>
            {upcoming.length === 0 ? (
              <p className="mt-0.5 text-sm leading-relaxed text-[var(--dim)]">Nothing upcoming.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {upcoming.map((a) => (
                  <li key={a.key} className="text-sm leading-relaxed text-[var(--dim)]">
                    <span className="font-semibold text-[var(--text)]">{a.title}</span>
                    {` — ${a.projectName}${a.date ? ` · ${fmtDate(a.date)}` : ""}`}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </details>
    </section>
  );
}

/* ---------------- First-time guide (empty workspace only) ----------------
   Not part of the §1–10 hierarchy: what ARCHSPHERE does, the example
   types, the seven divisions and how a project comes together. Shown
   only until the first project exists. */

function FirstTimeGuide({ data, onOpenDivision, goProjects, onCreate }: {
  data: Dash;
  onOpenDivision?: (division: string) => void;
  goProjects: (projectType?: string) => void;
  onCreate: () => void;
}) {
  return (
    <div className="space-y-3">
      <section className="app-panel" aria-label="What ARCHSPHERE does">
        <div className="grid items-stretch lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="order-2 flex flex-col justify-center px-5 py-6 sm:px-8 lg:order-1 lg:py-8">
            <p className="text-xs font-semibold text-[var(--accent-soft)]">
              Home · {fmtDate(data.today)}
            </p>
            <h2 className="mt-2 text-2xl font-bold leading-[1.15] tracking-tight sm:text-3xl">
              Every layer of your project, connected.
            </h2>
            <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
              Creating a project takes under a minute — name, type and location only.
              Its structure (3D model, quantities, schedule, BIM data, documents
              and site records) is then created automatically, and every other
              detail is added inside the project when you need it.
            </p>
            <div className="mt-4">
              <button type="button" onClick={() => onCreate()}
                className="flex min-h-12 items-center gap-2 rounded-md bg-[var(--accent)] px-6 text-[15px] font-bold text-[var(--on-accent)]">
                <AppIcon name="plus" className="h-4 w-4" /> Create Your First Project →
              </button>
            </div>
            {/* The example types sit directly below this panel — no second
                button is needed to reach them. */}
          </div>
          <figure className="order-1 lg:order-2 lg:border-l lg:border-[var(--border)]">
            <img decoding="async" src={commandCentre1024}
              srcSet={`${commandCentre640} 640w, ${commandCentre1024} 1024w, ${commandCentre} 2048w`}
              sizes="(max-width: 1024px) 100vw, 760px"
              alt="Exploded architectural model showing site, structure, services, interiors, facade and landscape as connected layers"
              className="aspect-video w-full object-cover" />
            <figcaption className="px-5 py-3 text-sm leading-relaxed text-[var(--dim)]">
              Concept illustration — your first project replaces it with its own live model.
            </figcaption>
          </figure>
        </div>
      </section>

      <StructureGallery
        heading="Example types — tap one to start"
        sub="These are example types, not projects: houses, apartments, offices, skyscrapers, bridges, roads, hospitals, schools, hotels and industrial buildings. Tap an example type and Projects opens with that type selected, ready to start your real project."
        cta={(label) => `${startProjectLabel(label)} →`}
        note="Creating takes under a minute — name, type and location only. Its structure (3D model, quantities, schedule, BIM data) is created automatically, and every other detail is added inside the project."
        onStart={(type) => goProjects(type)} />

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <section className="app-panel px-5 py-6 sm:px-8" aria-label="The seven divisions">
          <h2 className="text-xl font-bold tracking-tight">Seven divisions, one record</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Tap a division to see its own workbench — what it does, and what it
            needs from your first project.
          </p>
          <ol className="mt-3 divide-y divide-[var(--border)]">
            {DIVISIONS.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => onOpenDivision?.(d.id)}
                  aria-label={`${d.code} ${d.name} — see what it does`}
                  className="flex min-h-11 w-full items-center gap-3 py-3 text-left hover:bg-[var(--surface-2)]">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]">
                    <AppIcon name={divisionIcon(d.id)} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold leading-tight">
                      <span className="mr-2 font-mono text-[11px] font-bold text-[var(--accent-soft)]">{d.code}</span>{d.name}
                    </span>
                    <span className="block text-sm leading-relaxed text-[var(--dim)]">{divisionGuide(d.id).plain}</span>
                  </span>
                  <span aria-hidden className="shrink-0 font-bold text-[var(--accent-soft)]">→</span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section className="app-panel px-5 py-6 sm:px-8" aria-label="How a project comes together">
          <h2 className="text-xl font-bold tracking-tight">How a project comes together</h2>
          <ol className="mt-3 divide-y divide-[var(--border)]">
            {([
              ["Create the project", "House, tower, bridge, road, hospital or infrastructure — with its jurisdiction, currency, units and approval context."],
              ["Record place and weather", "Coordinates and timezone bring sourced forecast and typical climate into feasibility, engineering and programme."],
              ["Model the type", "Spaces, spans, alignment or systems at true scale become the model quantities, coordination and cost all read."],
              ["Price from real quotes", "Send the takeoff to the BOQ and rate each line from a quotation, with source, date and confidence."],
            ] as [string, string][]).map(([title, body], i) => (
              <li key={title} className="flex gap-4 py-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-sm font-bold text-[var(--dim)]">{i + 1}</span>
                <span>
                  <span className="block font-bold leading-tight">{title}</span>
                  <span className="mt-1 block text-[15px] leading-relaxed text-[var(--dim)]">{body}</span>
                </span>
              </li>
            ))}
          </ol>
          <details className="explain mt-2">
            <summary>The fourteen stages, land to maintenance</summary>
            <ol className="flex flex-wrap gap-1.5 pb-2" aria-label="Fourteen lifecycle stages">
              {STAGES.map((stage, i) => (
                <li key={stage.name} className="rounded-md border border-[var(--border)] px-2.5 py-1.5 text-[12px] font-semibold">
                  <span className="mr-1.5 font-mono text-[11px] text-[var(--dim)]">{String(i + 1).padStart(2, "0")}</span>{stage.name}
                </li>
              ))}
            </ol>
          </details>
        </section>
      </div>
    </div>
  );
}
/* ---------------- Project browser ---------------- */

const FAV_KEY = "archsphere-favourite-projects";
const VIEW_KEY = "archsphere-project-browser-view";
function loadFavourites(): number[] {
  try { const v = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "number") : []; }
  catch { return []; }
}

export function ProjectBrowser({ data, onOpen, onOpenTab, currentProjectId, onSelectProject }: {
  data: Dash; onOpen: (id: number) => void; onOpenTab: (id: number, tab: string) => void;
  currentProjectId: number | null;
  onSelectProject?: (id: number) => void;
}) {
  const [find, setFind] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState<"recent" | "health" | "budget" | "target">("recent");
  const [favOnly, setFavOnly] = useState(false);
  const [favourites, setFavourites] = useState<number[]>(loadFavourites);
  const [view, setView] = useState<"grid" | "list">(() => {
    try { return localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid"; } catch { return "grid"; }
  });
  const [selId, setSelId] = useState<number | null>(null);
  useEffect(() => { try { localStorage.setItem(FAV_KEY, JSON.stringify(favourites)); } catch { /* session only */ } }, [favourites]);
  useEffect(() => { try { localStorage.setItem(VIEW_KEY, view); } catch { /* session only */ } }, [view]);
  const toggleFav = (id: number) => setFavourites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));

  const visible = useMemo(() => {
    const rows = data.projects.filter((p) =>
      (!favOnly || favourites.includes(p.id)) &&
      (statusFilter === "all" || p.status === statusFilter || p.health.rag === statusFilter) &&
      `${p.name} ${p.type} ${p.location} ${p.country} ${p.client}`.toLowerCase().includes(find.toLowerCase()));
    return [...rows].sort((a, b) => {
      const fav = Number(favourites.includes(b.id)) - Number(favourites.includes(a.id));
      if (fav) return fav;
      return sort === "health" ? a.health.score - b.health.score
        : sort === "budget" ? (b.budget ?? 0) - (a.budget ?? 0)
        : sort === "target" ? (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999")
        : b.lastActivityAt.localeCompare(a.lastActivityAt);
    });
  }, [data.projects, find, statusFilter, sort, favOnly, favourites]);
  const sel = visible.find((p) => p.id === selId) ?? null;

  const star = (p: Project) => (
    <button type="button" onClick={() => toggleFav(p.id)} aria-pressed={favourites.includes(p.id)}
      aria-label={`${favourites.includes(p.id) ? "Remove" : "Add"} ${p.name} ${favourites.includes(p.id) ? "from" : "to"} favourites`}
      className={`flex min-h-11 min-w-11 items-center justify-center rounded-md text-lg ${favourites.includes(p.id) ? "text-[var(--accent-soft)]" : "text-[var(--dim)]"}`}>
      {favourites.includes(p.id) ? "★" : "☆"}
    </button>
  );
  const meta = (p: Project) => (
    <>
      <span className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[var(--dim)]">
          {p.type}{p.shared ? ` · Shared · ${p.accessLevel}` : ""}
          {p.id === currentProjectId ? " · CURRENT" : ""}
        </span>
        <HealthChip rag={p.health.rag as Rag} score={p.health.score} />
      </span>
      <span className="mt-1.5 block text-lg font-bold leading-tight tracking-tight">{p.name}</span>
      <span className="mt-0.5 block text-sm text-[var(--dim)]">
        {placeLabel(p.location, p.country) || "Location not set"}{p.client ? ` · ${p.client}` : ""}
      </span>
      <span className="mt-2 block text-[13px] font-semibold">
        {String(p.currentStage + 1).padStart(2, "0")} {STAGES[p.currentStage]?.name}
        {p.status !== "active" ? ` · ${p.status.replace("_", " ")}` : ""}
        <span className="font-normal text-[var(--dim)]">
          {` · ${p.doneStages}/14 stages · ${p.openTasks} open${p.overdueTasks ? ` · ${p.overdueTasks} overdue` : ""}`}
          {p.nextDeadline ? ` · Next: ${p.nextDeadline.title} (${fmtDate(p.nextDeadline.date)})` : ""}
        </span>
      </span>
    </>
  );

  return (
    <section aria-label="Projects">
      <p className="px-1 pb-3 text-[15px] text-[var(--dim)]">
        Recent work first — pick a project and its structure opens below. {visible.length} of {data.projects.length} shown
        {favourites.length ? ` · ${favourites.length} favourite${favourites.length === 1 ? "" : "s"}` : ""}.
      </p>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Find a project" value={find} onChange={(e) => setFind(e.target.value)}
          placeholder="Find by name, type, place or client…"
          className="min-h-11 min-w-52 flex-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-base outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] sm:text-sm" />
        <select aria-label="Filter projects" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="min-h-11 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm">
          <option value="all">All projects</option>
          <option value="active">Active</option>
          <option value="on_hold">On hold</option>
          <option value="complete">Complete</option>
          <option value="critical">Critical health</option>
          <option value="at_risk">At risk</option>
          <option value="on_track">On track</option>
        </select>
        <select aria-label="Sort projects" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}
          className="min-h-11 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm">
          <option value="recent">Recent work first</option>
          <option value="health">Worst health first</option>
          <option value="budget">Largest budget</option>
          <option value="target">Target date</option>
        </select>
        <button type="button" onClick={() => setFavOnly((f) => !f)} aria-pressed={favOnly}
          className={`min-h-11 rounded-md border px-4 text-sm font-bold ${favOnly ? "border-[var(--accent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
          ★ Favourites
        </button>
        <div className="flex overflow-hidden rounded-md border border-[var(--border)]" role="group" aria-label="Project browser view">
          {(["grid", "list"] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
              className={`min-h-11 px-4 text-sm font-bold capitalize ${view === v ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--text)]" : "text-[var(--dim)]"}`}>
              {v}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        data.projects.length === 0 ? (
          <div className="mt-5 rounded-md border border-dashed border-[var(--border-strong)] px-4 py-6">
            <p className="font-bold">No projects yet</p>
            <p className="mt-1 max-w-xl text-[15px] leading-relaxed text-[var(--dim)]">
              Tap an example type on Home, or start from the top of this screen —
              your structure (3D model, quantities, schedule, BIM data) is created
              automatically when your project is created.
            </p>
          </div>
        ) : (
        <p className="mt-5 rounded-md border border-dashed border-[var(--border-strong)] px-4 py-5 text-[var(--dim)]">
          No projects match that.{" "}
          <button type="button" className="min-h-11 font-bold text-[var(--accent-soft)]"
            onClick={() => { setFind(""); setStatusFilter("all"); setFavOnly(false); }}>
            Clear the filters
          </button>
        </p>
        )
      ) : (
        <div className={`mt-3 grid items-start gap-3 ${sel ? "lg:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
          {view === "grid" ? (
            <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {visible.map((p) => (
                <li key={p.id} className={`app-panel overflow-hidden ${selId === p.id ? "border-[var(--accent)]" : ""}`}>
                  <div className="relative">
                    <button type="button" onClick={() => { onSelectProject?.(p.id); onOpen(p.id); }}
                      aria-label={p.modelRooms.length
                        ? `Open the project structure of ${p.name} — its live 3D model`
                        : `Open the project structure of ${p.name}`}
                      className="block w-full text-left">
                      {p.modelRooms.length ? (
                        <Model3D rooms={p.modelRooms} interactive={false} minimal
                          height="h-44" label={`3D model of ${p.name} from its recorded spaces`} />
                      ) : (
                        <StructureModel kind={structureKindForType(p.type)} className="h-44"
                          label={`Example ${p.type} structure — ${p.name} has no modelled spaces yet`} />
                      )}
                      <span className="absolute bottom-2 left-2.5 rounded bg-black/55 px-2 py-1 text-[11px] font-bold tracking-wide text-white">
                        {p.modelRooms.length
                          ? `LIVE 3D MODEL · ${p.roomCount} SPACE${p.roomCount === 1 ? "" : "S"}`
                          : "EXAMPLE STRUCTURE · OPEN PROJECT"}
                      </span>
                    </button>
                    <span className="absolute right-1 top-1 rounded-md bg-[var(--surface)]/90">{star(p)}</span>
                  </div>
                  <div className="p-4">
                    <button type="button" onClick={() => { setSelId(p.id); onSelectProject?.(p.id); }} className="block w-full text-left"
                      aria-label={`Show the structure of ${p.name} below`}>
                      {meta(p)}
                      <span className="mt-3 block"><ProgressBar pct={(p.doneStages / 14) * 100} label={`${p.doneStages} of 14 stages done`} /></span>
                      {(p.budget != null || p.boqTotal > 0) && (
                        <span className="mt-3 flex flex-wrap justify-between gap-2 border-t border-[var(--border)] pt-3 font-mono text-[12px]">
                          <span className="text-[var(--dim)]">{p.budget != null ? `BUDGET ${compactMoney(p.currency, p.budget)}` : "NO BUDGET"}</span>
                          {p.boqTotal > 0 && <span className={p.budget != null && p.boqTotal > p.budget ? "font-bold text-[var(--danger-soft)]" : "font-semibold"}>
                            BOQ {compactMoney(p.currency, p.boqTotal)}{p.budget ? ` · ${((p.boqTotal / p.budget) * 100).toFixed(0)}%` : ""}
                          </span>}
                        </span>
                      )}
                    </button>
                    <button type="button" onClick={() => onOpen(p.id)}
                      className="mt-4 min-h-11 w-full rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
                      Open {p.name}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="app-panel divide-y divide-[var(--border)] px-4">
              {visible.map((p) => (
                <li key={p.id} className="flex items-center gap-2 py-2">
                  <button type="button" onClick={() => { onSelectProject?.(p.id); onOpen(p.id); }}
                    aria-label={`Open the project structure of ${p.name}`}
                    className="hidden w-32 shrink-0 overflow-hidden rounded-md border border-[var(--border)] sm:block">
                    {p.modelRooms.length ? (
                      <Model3D rooms={p.modelRooms} interactive={false} minimal
                        height="h-20" label={`3D model of ${p.name}`} />
                    ) : (
                      <StructureModel kind={structureKindForType(p.type)} className="h-20"
                        label={`Example ${p.type} structure`} />
                    )}
                  </button>
                  {star(p)}
                  <button type="button" onClick={() => { setSelId(p.id); onSelectProject?.(p.id); }} className="min-w-0 flex-1 py-1.5 text-left"
                    aria-label={`Show the structure of ${p.name} below`}>
                    {meta(p)}
                  </button>
                  <button type="button" onClick={() => onOpen(p.id)} className="app-tool shrink-0">Open</button>
                </li>
              ))}
            </ul>
          )}
          {sel && (
            <DetailAside sel={{
              title: sel.name, kind: `${sel.type} · ${STAGES[sel.currentStage]?.name}`,
              projectName: sel.name, projectId: sel.id, tab: "overview", date: sel.targetDate,
              detail: `${sel.health.reasons[0]} ${sel.doneStages} of 14 stages done; ${sel.openTasks} open tasks${sel.overdueTasks ? `, ${sel.overdueTasks} overdue` : ""}; budget ${sel.budget ? money(sel.currency, sel.budget) : "not set"}; BOQ ${sel.boqLines ? money(sel.currency, sel.boqTotal) : "not priced"}; last activity ${fmtDate(sel.lastActivityAt.slice(0, 10))}.`,
            }} onOpen={onOpenTab} onClose={() => setSelId(null)} />
          )}
        </div>
      )}
    </section>
  );
}

function ClaimAccess({ onClaimed }: { onClaimed: (projectId: number) => void }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const queryClient = useQueryClient();
  const claim = useMutation({
    mutationFn: () => api.claimProjectAccess({ code: code.trim() }),
    onSuccess: (r) => {
      setMsg(`Access claimed: ${r.projects.map((p) => p.name).join(", ")}.`);
      setCode("");
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      void queryClient.invalidateQueries({ queryKey: ["access"] });
      if (r.projects[0]) onClaimed(r.projects[0].id);
    },
    onError: (e) => setMsg(errMsg(e, "That code didn't work.")),
  });
  if (!open)
    return (
      <p className="px-1 pt-1 text-[13px] text-[var(--dim)]">
        Shared a project with you?{" "}
        <button type="button" onClick={() => setOpen(true)} className="min-h-11 font-semibold text-[var(--accent-soft)]">
          Claim it with an invitation code
        </button>
      </p>
    );
  return (
    <section className="app-panel px-4 py-3" aria-label="Claim shared project access">
      <form className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => { e.preventDefault(); if (code.trim()) claim.mutate(); }}>
        <label className="min-w-[220px] flex-1">
          <span className="mb-1 block text-xs font-bold text-[var(--dim)]">
            Invitation code (sent to your email, expires in 14 days)
          </span>
          <input {...FIELDS.claimProjectAccess.code} value={code} onChange={(e) => setCode(e.target.value)}
            aria-label="Invitation code" placeholder="XXXX-XXXX-XXXX" autoComplete="off"
            className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-sm uppercase" />
        </label>
        <button type="submit" disabled={claim.isPending || !code.trim()}
          className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50">
          Claim project access
        </button>
        <button type="button" onClick={() => setOpen(false)} className="app-tool min-h-11">Close</button>
      </form>
      {msg && <p role="status" className="mt-2 text-sm font-semibold">{msg}</p>}
    </section>
  );
}
