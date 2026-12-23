import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { DIVISIONS, STAGES, compactMoney, divisionById, dueLabel, fmtDate, money } from "./data";
import { HealthChip, Panel, ProgressBar, RAG, errMsg, type Rag } from "./ui";
import { ModelPreview, ProjectHero } from "./EcosystemHome";
import { AppIcon } from "./AppIcons";
import { ExampleTypeImage, STRUCTURE_TYPES, StructureGallery, StructureModel, startProjectLabel, structureKindForType } from "./Structures";
import { Model3D } from "./tools";
const ProjectStructure = lazy(() => import("./ProjectStructure").then((m) => ({ default: m.ProjectStructure })));
import { divisionIcon } from "./AppIcons";
import commandCentre from "./assets/command-centre.webp";
import commandCentre1024 from "./assets/command-centre-1024.webp";
import commandCentre640 from "./assets/command-centre-640.webp";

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
const selForItem = (i: OpenItem): DetailSel => ({
  title: i.title, kind: i.kind, projectName: i.projectName, projectId: i.projectId,
  tab: tabForItem(i), owner: i.owner, date: i.date, days: i.days,
});

export function Dashboard({
  data, loading, error, errorMessage, onSignIn, focus, currentProjectId, onOpen, onOpenTab, onSelectProject, onCreate, openConnect, onChat, onDesign, onMarket, onBilling, onRetry,
  onGoProjects, pendingType, onClearPendingType,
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
          <p className="font-bold">Couldn't load the Command Centre.</p>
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

  // Home and Projects are different screens: the capturing Command
  // Centre below is Home only. Projects is the browser, even when empty.
  if (list.length === 0 && focus === "home")
    return (
      <main className="mx-auto max-w-6xl space-y-3 px-3 pb-8 pt-3 sm:px-4">
        <section className="app-panel" aria-label="Command Centre">
          <div className="grid items-stretch lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="order-2 flex flex-col justify-center px-5 py-6 sm:px-8 lg:order-1 lg:py-10">
              <p className="text-xs font-semibold text-[var(--accent-soft)]">
                Command Centre · {fmtDate(data.today)}
              </p>
              <h1 className="mt-2 text-[28px] font-bold leading-[1.12] tracking-tight sm:text-4xl">
                Every layer of your project, connected.
              </h1>
              <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
                Creating the project — name, country, place, type — is the only step
                you do. Its structure (3D model, quantities, schedule, BIM data,
                documents and site records) is then created automatically; you do
                not build the structure yourself.
              </p>
              <button type="button" onClick={() => onCreate()}
                className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-6 text-[15px] font-bold text-[var(--on-accent)] sm:w-auto sm:self-start">
                <AppIcon name="plus" className="h-4 w-4" /> New project
              </button>
              <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Workspace actions">
                {([
                  ["Intelligence", onChat],
                  ["Design", onDesign],
                  ["Directory", openConnect],
                ] as [string, () => void][]).map(([label, action]) => (
                  <button key={label} type="button" onClick={action}
                    className="min-h-11 rounded-md border border-[var(--border)] px-2 text-[13px] font-bold hover:border-[var(--accent)]">
                    {label}
                  </button>
                ))}
              </div>
              <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                <button type="button" onClick={onMarket} className="min-h-11 font-semibold text-[var(--dim)] hover:text-[var(--text)]">Market intelligence</button>
                <button type="button" onClick={onBilling} className="min-h-11 font-semibold text-[var(--dim)] hover:text-[var(--text)]">Billing &amp; plans</button>
              </p>
            </div>
            <figure className="order-1 lg:order-2 lg:border-l lg:border-[var(--border)]">
              <img src={commandCentre1024}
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
          note="Creating the project is the only step you do — its structure (3D model, quantities, schedule, BIM data) is created automatically from its own record."
          onStart={(type) => goProjects(type)} />

        <section className="app-panel px-5 py-6 sm:px-8" aria-label="Getting started">
          <h2 className="text-xl font-bold tracking-tight">Getting started</h2>
          <p className="mt-1 text-[15px] leading-relaxed text-[var(--dim)]">
            Three ways in. Everything you record stays private to your workspace.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {([
              ["New", "New project", "Any country, any type — place and weather first, then the model, cost and team.", () => onCreate()],
              ["Open", "Open Intelligence", "Ask before any project exists. It answers with facts, assumptions and estimates kept apart.", onChat],
              ["Team", "Set up your team", "The firms, professionals and suppliers your projects will quote and build from.", openConnect],
            ] as [string, string, string, () => void][]).map(([kicker, title, body, action], i) => (
              <button key={kicker} type="button" onClick={action}
                className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-5 py-5 text-left hover:border-[var(--accent)]">
                <span className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--bronze-bright)]">{kicker}</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-strong)] text-[13px] font-bold text-[var(--dim)]">{i + 1}</span>
                </span>
                <span className="mt-2 block text-base font-bold leading-tight">{title}</span>
                <span className="mt-1.5 block text-sm leading-relaxed text-[var(--dim)]">{body}</span>
                <span className="mt-3 block text-sm font-bold text-[var(--accent-soft)]">Start →</span>
              </button>
            ))}
          </div>
        </section>

        <div className="grid items-start gap-3 lg:grid-cols-2">
          <section className="app-panel px-5 py-6 sm:px-8" aria-label="The seven divisions">
            <h2 className="text-xl font-bold tracking-tight">Seven divisions, one record</h2>
            <ol className="mt-3 divide-y divide-[var(--border)]">
              {DIVISIONS.map((d) => (
                <li key={d.id} className="flex items-center gap-3 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]">
                    <AppIcon name={divisionIcon(d.id)} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold leading-tight">
                      <span className="mr-2 font-mono text-[11px] font-bold text-[var(--bronze-bright)]">{d.code}</span>{d.name}
                    </span>
                    <span className="block text-sm leading-relaxed text-[var(--dim)]">{d.tagline}</span>
                  </span>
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
        <ClaimAccess onClaimed={(id) => onOpen(id)} />
      </main>
    );

  if (focus === "projects")
    return (
      <main className="workspace-wide mx-auto space-y-3 px-3 pb-8 pt-3 sm:px-4">
        {pendingType && (() => {
          const picked = STRUCTURE_TYPES.find((t) => t.projectType === pendingType);
          const label = picked?.label ?? pendingType;
          return (
          <section className="app-panel overflow-hidden border-[color-mix(in_srgb,var(--accent)_55%,transparent)]"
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
                  Creating the project — name, country, place, type — is the only step
                  you do. Its structure (3D model, material quantities, schedule,
                  BIM explorer, documents &amp; site) is then created automatically
                  from its own record. You do not build the structure yourself.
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
            <h1 className="page-title">No projects yet</h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[var(--dim)]">
              Tap an example type on Home, or tap New project — your structure
              (3D model, quantities, schedule, BIM data) is created automatically
              when your project is created. Creating the project is the only step
              you do; you do not build the structure yourself.
            </p>
            <button type="button" onClick={() => onCreate()}
              className="mt-5 flex min-h-12 items-center gap-2 rounded-md bg-[var(--accent)] px-6 text-[15px] font-bold text-[var(--on-accent)]">
              <AppIcon name="plus" className="h-4 w-4" /> New project
            </button>
          </section>
        )}
        {list.length > 0 && (<>
        <ProjectBrowser data={data} onOpen={onOpen} onOpenTab={onOpenTab} onCreate={onCreate}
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

  const overdue = data.attention.filter((a) => a.severity === "overdue").length;
  const approvalsWaiting = data.overview.pendingApprovals;
  const currencies = [...new Set(list.map((p) => p.currency))];
  const primary = [...currencies].sort((a, b) =>
    list.filter((p) => p.currency === b).length - list.filter((p) => p.currency === a).length)[0] ?? "";

  return (
    <main className="mx-auto max-w-6xl space-y-3 px-3 pb-8 pt-3 sm:px-4">
      {(overdue > 0 || approvalsWaiting > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-2" role="status">
          <span className="flex items-center gap-2 text-sm font-semibold">
            <span className={`h-2 w-2 rounded-full ${overdue ? "bg-[var(--danger)]" : "bg-[var(--amber)]"}`} aria-hidden />
            {overdue > 0 ? `${overdue} overdue` : "Nothing overdue"}
            {approvalsWaiting > 0 ? ` · ${approvalsWaiting} approval${approvalsWaiting === 1 ? "" : "s"} waiting` : ""}
          </span>
          <button type="button" onClick={() => document.getElementById("my-open-items")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="min-h-9 text-sm font-bold text-[var(--accent-soft)]">Review my open items ↓</button>
          <span className="ml-auto hidden text-sm text-[var(--dim)] sm:block">{fmtDate(data.today)}</span>
        </div>
      )}

      {selected && (
        <ProjectHero data={data} selected={selected} detail={detail.data} detailLoading={detail.isPending}
          onOpenTab={onOpenTab} onSelectProject={onSelectProject} />
      )}

      <StructureGallery
        heading="Example types — tap one to start"
        sub="These are example types, not projects — houses to skyscrapers, bridges to hospitals. Tap an example type and Projects opens with that type selected, ready to start a new real project; your existing projects keep their own live models and structure there."
        cta={(label) => `${startProjectLabel(label)} →`}
        note="Creating the project is the only step you do — its structure (3D model, quantities, schedule, BIM data) is created automatically from its own record."
        onStart={(type) => goProjects(type)} />

      <MyOpenItems data={data} onOpenTab={onOpenTab} />

      <div className="grid items-start gap-3 xl:grid-cols-2">
        <DecisionsColumn data={data} onOpenTab={onOpenTab} />
        <div className="space-y-3">
          <BudgetSchedule data={data} primary={primary} currencies={currencies} onOpen={onOpen} onOpenTab={onOpenTab} />
          <AiInsights data={data} onOpenTab={onOpenTab} />
          <RecentActivity data={data} onOpenTab={onOpenTab} />
        </div>
      </div>

      {selected && (
        <ModelPreview data={data} selected={selected} detail={detail.data} detailLoading={detail.isPending}
          onOpenTab={onOpenTab} onSelectProject={onSelectProject} />
      )}

      <ClaimAccess onClaimed={(id) => onOpen(id)} />
    </main>
  );
}

/* ---------------- My Open Items: the centre of gravity ---------------- */

function MyOpenItems({ data, onOpenTab }: { data: Dash; onOpenTab: (id: number, tab: string) => void }) {
  const [sel, setSel] = useState<DetailSel | null>(null);
  const [showAll, setShowAll] = useState(false);
  const mine = data.openItems.filter((i) => i.mine);
  const groups: [string, OpenItem[]][] = [
    ["Overdue", mine.filter((i) => i.days != null && i.days < 0)],
    ["Next 7 days", mine.filter((i) => i.days != null && i.days >= 0 && i.days <= 7)],
    ["Later", mine.filter((i) => i.days == null || i.days > 7)],
  ];
  return (
    <section id="my-open-items" className="app-panel scroll-mt-3" aria-label="My open items">
      <div className="app-panel-head flex flex-wrap items-baseline justify-between gap-2 px-4 py-3 sm:px-5">
        <div>
          <h2 className="text-lg font-bold tracking-tight">My open items</h2>
          <p className="mt-0.5 text-[13px] text-[var(--dim)]">
            Only work assigned to {data.viewerName}. Select a row to see its detail beside the list.
          </p>
        </div>
        <p className="text-xs font-semibold text-[var(--dim)]">
          {mine.length} assigned to you
        </p>
      </div>
      {mine.length === 0 ? (
        <p className="px-4 py-5 text-[15px] leading-relaxed text-[var(--dim)] sm:px-5">
          Nothing is assigned to you right now. Work assigned to other people stays in
          Decisions, approvals and risks below — each with its named owner.
        </p>
      ) : (
        <div className={`grid items-start gap-3 px-4 py-4 sm:px-5 ${sel ? "lg:grid-cols-[minmax(0,1fr)_320px]" : ""}`}>
          <div className="space-y-5">
            {groups.map(([label, items]) => items.length > 0 && (
              <div key={label}>
                <h3 className={`text-xs font-semibold ${label === "Overdue" ? "text-[var(--danger-soft)]" : "text-[var(--dim)]"}`}>
                  {label} · {items.length}
                </h3>
                <ul className="mt-2 divide-y divide-[var(--border)]">
                  {(showAll ? items : items.slice(0, 6)).map((i) => (
                    <li key={i.key}>
                      <button type="button" onClick={() => setSel(selForItem(i))} aria-pressed={sel?.title === i.title && sel?.projectId === i.projectId}
                        className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-left hover:bg-[var(--surface-2)]">
                        <span className={`w-24 shrink-0 font-mono text-[11px] font-bold ${i.days != null && i.days < 0 ? "text-[var(--danger-soft)]" : "text-[var(--dim)]"}`}>
                          {i.days != null ? dueLabel(i.days) : "No date"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold leading-snug">{i.title}</span>
                          <span className="block text-[13px] text-[var(--dim)]">
                            {i.kind} · {i.projectName} · With: {i.owner}
                          </span>
                        </span>
                        <span className="text-[var(--dim)]" aria-hidden>›</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {items.length > 6 && (
                  <button type="button" onClick={() => setShowAll((s) => !s)} className="mt-1 min-h-9 text-sm font-bold text-[var(--accent-soft)]">
                    {showAll ? "Show less" : `Show all ${items.length}`}
                  </button>
                )}
              </div>
            ))}
          </div>
          {sel && <DetailAside sel={sel} onOpen={onOpenTab} onClose={() => setSel(null)} />}
        </div>
      )}
    </section>
  );
}

/* ---------------- Left: decisions, approvals, risks ---------------- */

function DecisionsColumn({ data, onOpenTab }: { data: Dash; onOpenTab: (id: number, tab: string) => void }) {
  const [sel, setSel] = useState<DetailSel | null>(null);
  const decisions = data.openItems.filter((i) => i.kind === "Downstream review" || (i.kind === "Approval" && i.mine));
  const approvals = data.openItems.filter((i) => i.kind === "Approval" || i.kind === "Submittal review");
  const risks = data.openItems.filter((i) => i.kind === "Risk");
  const section = (title: string, sub: string, items: OpenItem[], empty: string) => (
    <Panel title={title} sub={sub}>
      {items.length === 0 ? (
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">{empty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--border)]">
          {items.slice(0, 6).map((i) => (
            <li key={`${title}-${i.key}`}>
              <button type="button" onClick={() => setSel(selForItem(i))}
                className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-left hover:bg-[var(--surface-2)]">
                <span className={`w-24 shrink-0 font-mono text-[11px] font-bold ${i.days != null && i.days < 0 ? "text-[var(--danger-soft)]" : "text-[var(--dim)]"}`}>
                  {i.days != null ? dueLabel(i.days) : "No date"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug">{i.title}</span>
                  <span className="block text-[13px] text-[var(--dim)]">{i.projectName} · With: {i.owner}</span>
                </span>
                <span className="text-[var(--dim)]" aria-hidden>›</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length > 6 && <p className="mt-2 text-[13px] text-[var(--dim)]">And {items.length - 6} more in the project record.</p>}
    </Panel>
  );
  return (
    <div className={`grid items-start gap-3 ${sel ? "lg:grid-cols-[minmax(0,1fr)_300px]" : ""}`}>
      <div className="space-y-3">
        {section("Decisions awaiting you", "Downstream reviews and approvals that name you as the decision owner.",
          decisions, "No decision is waiting on you. Changes that need your review will appear here with the area they affect.")}
        {section("Approvals", "Every approval and submittal review outstanding, whoever owns it.",
          approvals, "No approvals outstanding. Request one in the project Record and it will be tracked here.")}
        {section("Risks", "Open risks with their score and named owner.",
          risks, "No open risks recorded. Risks raised in Connected appear here with an owner and review date.")}
        {data.overview.highRisks > 0 && (
          <p className="px-1 text-sm font-semibold text-[var(--danger-soft)]">
            {data.overview.highRisks} high risk{data.overview.highRisks === 1 ? "" : "s"} open across the portfolio.
          </p>
        )}
      </div>
      {sel && <DetailAside sel={sel} onOpen={onOpenTab} onClose={() => setSel(null)} />}
    </div>
  );
}

/* ---------------- Right: budget & schedule, AI, activity ---------------- */

function BudgetSchedule({ data, primary, currencies, onOpen, onOpenTab }: {
  data: Dash; primary: string; currencies: string[];
  onOpen: (id: number) => void; onOpenTab: (id: number, tab: string) => void;
}) {
  const list = data.projects;
  const inPrimary = list.filter((p) => p.currency === primary);
  const [sel, setSel] = useState<DetailSel | null>(null);
  return (
    <Panel title="Budget and schedule"
      sub={currencies.length > 1 ? `Totals in ${primary} only — currencies are never mixed.` : "What the work may spend, what it is priced at, and when it lands."}>
      <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)]">
        {([
          ["Budget", compactMoney(primary, inPrimary.reduce((s, p) => s + (p.budget ?? 0), 0))],
          ["Priced BOQ", compactMoney(primary, inPrimary.reduce((s, p) => s + p.boqTotal, 0))],
          ["Committed", compactMoney(primary, inPrimary.reduce((s, p) => s + p.committed, 0))],
        ] as [string, string][]).map(([k, v]) => (
          <div key={k} className="bg-[var(--surface-2)] px-3 py-2.5">
            <dt className="text-[11px] font-semibold text-[var(--dim)]">{k}</dt>
            <dd className="mt-0.5 break-words text-base font-bold tracking-tight" title={v}>{v}</dd>
          </div>
        ))}
      </dl>
      <div className={`mt-3 grid items-start gap-3 ${sel ? "lg:grid-cols-[minmax(0,1fr)_280px]" : ""}`}>
        <ul className="divide-y divide-[var(--border)]">
          {[...list].sort((a, b) => (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999")).slice(0, 6).map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setSel({
                title: p.name, kind: "Budget and schedule", projectName: p.name, projectId: p.id, tab: "build",
                date: p.targetDate, detail: `${STAGES[p.currentStage]?.name} · ${p.health.reasons[0]} Budget ${p.budget ? money(p.currency, p.budget) : "not set"}; BOQ ${p.boqLines ? money(p.currency, p.boqTotal) : "not priced"}; programme ${p.scheduleProgress != null ? `${p.scheduleProgress}%` : "not recorded"}.`,
              })} className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-left hover:bg-[var(--surface-2)]">
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{p.name}</span>
                  <span className="block text-[13px] text-[var(--dim)]">
                    {p.budget ? `Budget ${compactMoney(p.currency, p.budget)}` : "No budget"}
                    {p.boqLines ? ` · BOQ ${compactMoney(p.currency, p.boqTotal)}` : " · No BOQ"}
                    {p.scheduleProgress != null ? ` · Programme ${p.scheduleProgress}%` : ""}
                  </span>
                </span>
                <HealthChip rag={p.health.rag as Rag} score={p.health.score} />
              </button>
            </li>
          ))}
        </ul>
        {sel && <DetailAside sel={sel} onOpen={onOpenTab} onClose={() => setSel(null)} />}
      </div>
      <MoneyChart list={list} currencies={currencies} primary={primary} onOpen={onOpen} />
      <Timeline list={list} today={data.today} onOpen={onOpen} />
    </Panel>
  );
}

function AiInsights({ data, onOpenTab }: { data: Dash; onOpenTab: (id: number, tab: string) => void }) {
  const [sel, setSel] = useState<DetailSel | null>(null);
  const sev = { critical: "text-[var(--danger-soft)]", warning: "text-[var(--warning-text)]", insight: "text-[var(--accent-soft)]" } as const;
  return (
    <Panel title="AI insights" sub="Computed from the shared record — never typed by hand, never a professional approval.">
      {data.intelligenceFeed.length === 0 ? (
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          Nothing to flag. No failed checks, high risks, pending reviews or missing foundations right now.
        </p>
      ) : (
        <div className={`grid items-start gap-3 ${sel ? "lg:grid-cols-[minmax(0,1fr)_280px]" : ""}`}>
          <ul className="mt-1 divide-y divide-[var(--border)]">
            {data.intelligenceFeed.slice(0, 6).map((f) => (
              <li key={f.key}>
                <button type="button" onClick={() => setSel({
                  title: f.title, kind: `AI insight · ${f.severity}`, projectName: f.projectName,
                  projectId: f.projectId, tab: f.tab, detail: f.detail,
                })} className="w-full py-2.5 text-left hover:bg-[var(--surface-2)]">
                  <span className={`text-xs font-semibold ${sev[f.severity]}`}>
                    {f.severity} · {f.projectName}
                  </span>
                  <span className="block font-semibold leading-snug">{f.title}</span>
                </button>
              </li>
            ))}
          </ul>
          {sel && <DetailAside sel={sel} onOpen={onOpenTab} onClose={() => setSel(null)} />}
        </div>
      )}
    </Panel>
  );
}

function RecentActivity({ data, onOpenTab }: { data: Dash; onOpenTab: (id: number, tab: string) => void }) {
  const [sel, setSel] = useState<DetailSel | null>(null);
  return (
    <Panel title="Recent activity" sub="Who changed what, and what each change left waiting.">
      {data.activity.length === 0 ? (
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          No recorded changes yet. Edit the model, the site or the BOQ and the stream starts.
        </p>
      ) : (
        <div className={`grid items-start gap-3 ${sel ? "lg:grid-cols-[minmax(0,1fr)_280px]" : ""}`}>
          <ul className="mt-1 divide-y divide-[var(--border)]">
            {data.activity.slice(0, 6).map((a) => (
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
      )}
    </Panel>
  );
}

/* ---------------- Project browser ---------------- */

const FAV_KEY = "archsphere-favourite-projects";
const VIEW_KEY = "archsphere-project-browser-view";
function loadFavourites(): number[] {
  try { const v = JSON.parse(localStorage.getItem(FAV_KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "number") : []; }
  catch { return []; }
}

export function ProjectBrowser({ data, onOpen, onOpenTab, onCreate, currentProjectId, onSelectProject }: {
  data: Dash; onOpen: (id: number) => void; onOpenTab: (id: number, tab: string) => void;
  onCreate: (projectType?: string) => void; currentProjectId: number | null;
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
      className={`flex min-h-11 min-w-11 items-center justify-center rounded-md text-lg ${favourites.includes(p.id) ? "text-[var(--bronze-bright)]" : "text-[var(--dim)]"}`}>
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
        {[p.location, p.country].filter(Boolean).join(", ") || "Location not set"}{p.client ? ` · ${p.client}` : ""}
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
      <div className="flex flex-wrap items-end justify-between gap-3 px-1 pb-3">
        <div>
          <h1 className="page-title">Projects</h1>
          <p className="mt-1 text-[15px] text-[var(--dim)]">
            Recent work first — pick a project and its structure opens below. {visible.length} of {data.projects.length} shown
            {favourites.length ? ` · ${favourites.length} favourite${favourites.length === 1 ? "" : "s"}` : ""}.
          </p>
        </div>
        <button type="button" onClick={() => onCreate()}
          className="flex min-h-11 items-center gap-2 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
          <AppIcon name="plus" className="h-4 w-4" /> New project
        </button>
      </div>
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
          className={`min-h-11 rounded-md border px-4 text-sm font-bold ${favOnly ? "border-[var(--bronze-bright)] text-[var(--bronze-bright)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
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
              Tap an example type on Home, or tap New project — your structure
              (3D model, quantities, schedule, BIM data) is created automatically
              when your project is created.
            </p>
            <button type="button" onClick={() => onCreate()}
              className="mt-4 flex min-h-11 items-center gap-2 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
              <AppIcon name="plus" className="h-4 w-4" /> New project
            </button>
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

/* ---------------- Charts (kept data, calmer framing) ---------------- */

function MoneyChart({ list, currencies, primary, onOpen }: {
  list: Project[]; currencies: string[]; primary: string; onOpen: (id: number) => void;
}) {
  const [currency, setCurrency] = useState(primary);
  const rows = list
    .filter((p) => p.currency === currency && (p.budget || p.boqTotal))
    .map((p) => ({
      id: p.id, name: p.name.length > 22 ? `${p.name.slice(0, 21)}…` : p.name,
      Budget: p.budget ?? 0, BOQ: Math.round(p.boqTotal), Committed: Math.round(p.committed),
    }));
  if (!rows.length) return null;
  return (
    <div className="mt-4 border-t border-[var(--border)] pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold">Budget against reality</h3>
        {currencies.length > 1 && (
          <select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}
            className="min-h-10 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
            {currencies.map((c) => <option key={c}>{c}</option>)}
          </select>
        )}
      </div>
      <div className="mt-2" style={{ height: Math.max(160, rows.length * 56 + 50) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 16, top: 4, bottom: 0 }}
            onClick={(s) => {
              const id = (s as { activePayload?: { payload?: { id?: number } }[] })?.activePayload?.[0]?.payload?.id;
              if (id) onOpen(id);
            }}>
            <CartesianGrid horizontal={false} stroke="var(--border)" />
            <XAxis type="number" domain={[0, "dataMax"]} tickFormatter={(v: number) => compactMoney(currency, v)}
              tick={{ fontSize: 11, fill: "var(--dim)" }} />
            <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12, fill: "var(--text)" }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => money(currency, Number(v))}
              contentStyle={{ background: "var(--surface-2)", border: "1px solid var(--border-strong)", borderRadius: 6, color: "var(--text)" }}
              cursor={{ fill: "color-mix(in srgb, var(--accent) 6%, transparent)" }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Budget" fill="var(--dim)" radius={[0, 4, 4, 0]} className="cursor-pointer" />
            <Bar dataKey="BOQ" fill="var(--accent)" radius={[0, 4, 4, 0]} className="cursor-pointer" />
            <Bar dataKey="Committed" fill="var(--amber)" radius={[0, 4, 4, 0]} className="cursor-pointer" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-1">
        <summary className="cursor-pointer text-xs font-semibold text-[var(--dim)]">Chart figures as text</summary>
        <ul className="mt-1.5 space-y-0.5 text-xs text-[var(--dim)]">
          {rows.map((r) => (
            <li key={r.id}>{r.name}: budget {money(currency, r.Budget)}, BOQ {money(currency, r.BOQ)}, committed {money(currency, r.Committed)}.</li>
          ))}
        </ul>
      </details>
      {list.filter((p) => p.currency === currency && p.budget && p.boqTotal > p.budget).map((p) => (
        <p key={p.id} className="mt-2 text-sm font-semibold text-[var(--danger-soft)]">
          {p.name} is priced {money(currency, p.boqTotal - (p.budget ?? 0))} over its budget.
        </p>
      ))}
    </div>
  );
}

function Timeline({ list, today, onOpen }: { list: Project[]; today: string; onOpen: (id: number) => void }) {
  const rows = list.filter((p) => p.startDate && p.targetDate && p.targetDate > p.startDate);
  if (!rows.length) return null;
  const min = rows.reduce((a, p) => (p.startDate! < a ? p.startDate! : a), rows[0]!.startDate!);
  const max = rows.reduce((a, p) => (p.targetDate! > a ? p.targetDate! : a), rows[0]!.targetDate!);
  const span = Math.max(1, (new Date(`${max}T00:00:00Z`).getTime() - new Date(`${min}T00:00:00Z`).getTime()) / 86400000);
  const pct = (d: string) => ((new Date(`${d}T00:00:00Z`).getTime() - new Date(`${min}T00:00:00Z`).getTime()) / 86400000 / span) * 100;
  return (
    <div className="mt-4 border-t border-[var(--border)] pt-3">
      <h3 className="text-sm font-bold">Portfolio timeline</h3>
      <p className="mt-0.5 text-xs text-[var(--dim)]">{fmtDate(min)} to {fmtDate(max)}. Fill is lifecycle progress; the amber line is today.</p>
      <div className="relative mt-3 space-y-2">
        {today >= min && today <= max && (
          <div className="pointer-events-none absolute inset-y-0 z-10 hidden sm:block"
            style={{ left: `calc(9rem + (100% - 9rem) * ${pct(today) / 100})` }} aria-hidden>
            <div className="h-full w-px bg-[var(--amber)]" />
          </div>
        )}
        {rows.map((p) => (
          <div key={p.id} className="grid items-center gap-1 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-0">
            <button type="button" onClick={() => onOpen(p.id)} className="break-words pr-3 text-left text-sm font-medium" title={p.name}>
              {p.name}
            </button>
            <div className="relative h-7 rounded-md border border-[var(--border)] bg-[var(--surface)]">
              <div className="absolute inset-y-1 overflow-hidden rounded bg-[color-mix(in_srgb,var(--accent)_25%,transparent)]"
                style={{ left: `${pct(p.startDate!)}%`, width: `${Math.max(2, pct(p.targetDate!) - pct(p.startDate!))}%` }}
                role="img" aria-label={`${p.name}: ${fmtDate(p.startDate)} to ${fmtDate(p.targetDate)}, ${p.doneStages} of 14 stages done`}>
                <div className="h-full" style={{ width: `${(p.doneStages / 14) * 100}%`, background: RAG[p.health.rag as Rag].dot }} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Invitation code: a small footer link only, never a panel in the middle. */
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
