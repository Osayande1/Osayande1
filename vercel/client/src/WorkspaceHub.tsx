import { DIVISIONS, STAGES, fmtDate } from "./data";
import { AppIcon, divisionIcon } from "./AppIcons";
import { DIVISION_ART } from "./DivisionHeader";
import { divisionGuide } from "./Guidance";
// VERCEL PORT ONLY: the workspace-home image travels as a base64 data
// URI from ./cover-images instead of a binary image import, because
// the GitHub snapshot push accepts UTF-8 text only.
import { workspaceHome as workspaceArt } from "./cover-images";

/* The Workspace hub: a real screen of its own, never a redirect.
   Home is the Command Centre, Projects is the browser/list, Workspace is
   the working place — the open project at the top, the seven divisions to
   step into, and recent projects to switch between. Tapping Workspace
   always lands here, with a project open or without one. */

export type HubProject = {
  id: number;
  name: string;
  type: string;
  status: string;
  location?: string;
  country?: string;
  currentStage?: number;
  doneStages?: number;
  openTasks?: number;
  overdueTasks?: number;
  targetDate?: string | null;
  lastActivityAt?: string;
};

const DIVISION_LINE: Record<string, string> = {
  intelligence: "AI assistance, briefs and checks on this project.",
  site: "Land, map, weather, climate and feasibility.",
  studio: "Drawings, floor plans, 3D model and BIM.",
  engineering: "Structural and services calculations and coordination.",
  build: "BOQ, cost, schedule, procurement and site work.",
  connect: "Team, firms, professionals and suppliers.",
  twin: "Assets, handover, maintenance and operations.",
};

export function WorkspaceHub({
  projects, currentProjectId, loading, error, errorMessage, onRetry,
  onOpenTab, onSelectProject, onOpenDivision, onCreate, onGoProjects, onGoHome,
}: {
  projects: HubProject[];
  currentProjectId: number | null;
  loading: boolean;
  error?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  /** Open a division (or Structure) inside a project. */
  onOpenTab: (id: number, tab: string) => void;
  /** Make a project the open one, staying on this screen. */
  onSelectProject: (id: number) => void;
  /** No project open: show that division's own preview/gate. */
  onOpenDivision: (division: string) => void;
  onCreate: () => void;
  onGoProjects: () => void;
  onGoHome: () => void;
}) {
  const current = projects.find((p) => p.id === currentProjectId) ?? null;
  const recent = [...projects]
    .sort((a, b) => (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? ""))
    .slice(0, 5);
  const openDivision = (division: string) => {
    if (current) onOpenTab(current.id, division);
    else onOpenDivision(division);
  };
  const place = (p: HubProject) => [p.location, p.country].filter(Boolean).join(", ") || "Place not set";
  const stageName = (p: HubProject) =>
    p.currentStage != null && STAGES[p.currentStage] ? STAGES[p.currentStage]!.name : null;

  return (
    <div className="mx-auto max-w-6xl px-3 pb-8 pt-3 sm:px-4">
      <header>
        <div className="on-dark relative overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--ink)] px-4 py-5 sm:px-6">
          <img decoding="async" src={workspaceArt} alt="" aria-hidden
            className="pointer-events-none absolute inset-y-0 right-0 h-full w-full object-cover opacity-50 sm:w-[60%]" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#102A56] via-[#102A56]/90 to-[#102A56]/25" aria-hidden />
          <div className="relative">
            <p className="text-xs font-semibold text-[var(--accent-soft)]">ARCHSPHERE · YOUR WORKING PLACE</p>
            <h1 className="page-title mt-1 max-w-2xl text-[var(--text)]">Workspace — where your projects live and where you work in them.</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
              Home is your Command Centre and Projects is the full list — Workspace
              is where the work happens. Pick a project below, then step into one
              of its seven divisions; every division works on the same shared
              record of that project.
            </p>
            <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] font-bold tracking-[0.14em] text-[var(--accent-soft)]" aria-label="The seven divisions, 01 to 07">
              {DIVISIONS.map((d) => <span key={d.id}>{d.code} {d.name.toUpperCase()}</span>)}
            </p>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-[var(--accent)] via-[var(--accent)] to-transparent" aria-hidden />
        </div>
      </header>

      {error ? (
        <section className="app-panel mt-4 px-5 py-7" role="alert" aria-label="Workspace could not load">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">WORKSPACE</p>
          <h2 className="mt-1 text-xl font-bold tracking-tight">Couldn't load your workspace.</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
            {errorMessage || "The connection or server didn't answer."} Your projects are
            unchanged. Retry, or step back to Home — this screen never sits blank.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {onRetry && (
              <button type="button" onClick={onRetry}
                className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">Retry</button>
            )}
            <button type="button" onClick={onGoHome} className="app-tool min-h-11">Go to Home</button>
            <button type="button" onClick={onCreate} className="app-tool min-h-11 md:hidden">New project</button>
          </div>
        </section>
      ) : loading ? (
        <section className="app-panel mt-4 px-5 py-8" role="status" aria-label="Workspace loading">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Opening your workspace…</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent)]" />
          </div>
        </section>
      ) : current ? (
        <section className="app-panel mt-4" aria-label="Open project">
          <div className="app-panel-head px-4 py-3 sm:px-5">
            <p className="text-xs font-semibold text-[var(--accent-soft)]">OPEN PROJECT</p>
            <h2 className="mt-0.5 text-xl font-bold tracking-tight">{current.name}</h2>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              {current.type} · {place(current)}
              {current.status !== "active" ? ` · ${current.status.replace("_", " ")}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 pb-1 text-sm sm:px-5">
            <span><strong className="text-lg font-extrabold tracking-tight">{current.doneStages ?? 0}</strong>
              <span className="text-[var(--dim)]"> / 14 stages done</span></span>
            {stageName(current) && (
              <span className="text-[var(--dim)]">Now: <strong className="text-[var(--text)]">{stageName(current)}</strong></span>
            )}
            <span className="text-[var(--dim)]"><strong className="text-[var(--text)]">{current.openTasks ?? 0}</strong> open tasks</span>
            {(current.overdueTasks ?? 0) > 0 && (
              <span className="font-semibold text-[var(--danger-soft)]">{current.overdueTasks} overdue</span>
            )}
            {current.targetDate && (
              <span className="text-[var(--dim)]">Target {fmtDate(current.targetDate)}</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2 px-4 py-4 sm:px-5">
            <button type="button" onClick={() => onOpenTab(current.id, "overview")}
              className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
              Open Structure →
            </button>
            <button type="button"
              onClick={() => document.getElementById("workspace-recent-projects")?.scrollIntoView({ behavior: "smooth", block: "start" })}
              className="app-tool min-h-11 md:hidden">
              Switch project
            </button>
            <button type="button" onClick={onCreate} className="app-tool min-h-11 md:hidden">
              <AppIcon name="plus" className="h-4 w-4" /> New project
            </button>
          </div>
        </section>
      ) : (
        <section className="mt-4 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-5 py-6 sm:px-6" aria-label="No project open yet">
          <h2 className="text-lg font-bold tracking-tight">No project open yet</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
            Nothing is open to work in. The seven divisions below still show
            you what each one does — tap one to see its own workbench preview —
            and you can open or create a project to start working in it.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={onCreate}
              className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
              {projects.length ? "New project" : "Create your first project"}
            </button>
            <button type="button"
              onClick={() => projects.length
                ? document.getElementById("workspace-recent-projects")?.scrollIntoView({ behavior: "smooth", block: "start" })
                : onGoProjects()}
              className="min-h-11 rounded-md border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-bold">
              Open a project
            </button>
          </div>
        </section>
      )}

      <section className="mt-6" aria-label="Seven divisions">
        <h2 className="section-title">Seven divisions</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          {current
            ? `Each one opens inside ${current.name} — same project, same record, a different working environment.`
            : "Each one opens its own preview first — what it does, and what it needs from a project — then opens inside the project you pick."}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {DIVISIONS.map((d) => {
            const art = DIVISION_ART[d.id];
            return (
            <button key={d.id} type="button" onClick={() => openDivision(d.id)}
              aria-label={`${d.code} ${d.name}: ${DIVISION_LINE[d.id] ?? d.tagline}`}
              className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)] text-left hover:border-[var(--accent)]">
              <span className="relative block h-24 overflow-hidden bg-[var(--ink)]">
                {art && <img decoding="async" src={art.src} srcSet={art.srcSet} sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 640px" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" loading="lazy" />}
                <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" aria-hidden />
                <span className="absolute bottom-2 left-3 flex items-baseline gap-2 text-white">
                  <span className="font-mono text-sm font-bold text-[#8FB6FF]">{d.code}</span>
                  <span className="text-base font-bold leading-tight">{d.name}</span>
                </span>
                <span className="absolute right-2.5 top-2 flex h-8 w-8 items-center justify-center rounded-md bg-black/45 text-white">
                  <AppIcon name={divisionIcon(d.id)} className="h-[18px] w-[18px]" />
                </span>
              </span>
              <span className="block p-3.5">
                <span className="block text-[13px] font-semibold leading-snug">{DIVISION_LINE[d.id] ?? d.tagline}</span>
                <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">{divisionGuide(d.id).plain}</span>
                <span className="mt-1.5 block text-[13px] font-bold text-[var(--accent-soft)]">
                  {current ? `Open in ${current.name} →` : "See what it does →"}
                </span>
              </span>
            </button>
            );
          })}
        </div>
      </section>

      {(
        <section id="workspace-recent-projects" className="mt-6 scroll-mt-4" aria-label="Recent projects">
          <h2 className="section-title">Recent projects</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Tap a project to make it the open one — the card at the top changes
            to it — then open it, or step straight into a division.
          </p>
          {projects.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-4 py-4 text-sm leading-relaxed text-[var(--dim)]">
              No projects yet. Create your first project above and it will appear
              here, ready to open and work in.
            </p>
          ) : (
          <ul className="mt-3 space-y-2">
            {recent.map((p) => {
              const isOpen = current?.id === p.id;
              return (
                <li key={p.id} className={`flex flex-wrap items-center gap-2 rounded-lg border px-4 py-3 ${isOpen ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_7%,transparent)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
                  <button type="button" onClick={() => onSelectProject(p.id)} aria-pressed={isOpen}
                    className="min-w-0 flex-1 text-left">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-bold tracking-tight">{p.name}</span>
                      {isOpen && <span className="rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">Open now</span>}
                    </span>
                    <span className="mt-0.5 block text-sm text-[var(--dim)]">
                      {p.type} · {place(p)}
                      {stageName(p) ? ` · ${stageName(p)}` : ""}
                      {` · ${p.openTasks ?? 0} open tasks`}
                      {(p.overdueTasks ?? 0) > 0 ? ` · ${p.overdueTasks} overdue` : ""}
                    </span>
                  </button>
                  {!isOpen && (
                    <button type="button" onClick={() => onOpenTab(p.id, "overview")}
                      className="min-h-11 shrink-0 rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
                      Open →
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          )}
          {projects.length > 0 && (
          <button type="button" onClick={onGoProjects}
            className="app-tool mt-3 min-h-11">
            Browse all projects →
          </button>
          )}
        </section>
      )}

    </div>
  );
}
