import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { api, type ApiResponse } from "./api";
import { DIVISIONS, STAGES, compactMoney, divisionById, dueLabel, fmtDate, money } from "./data";
import { HealthChip, Panel, ProgressBar, RAG, type Rag } from "./ui";
import { LaunchRequests } from "./LaunchRequests";
import { EcosystemHome } from "./EcosystemHome";
import { AppIcon, divisionIcon } from "./AppIcons";
import { ProjectCover } from "./covers";
import { TypeSchematic } from "./TypeProfile";

type Dash = ApiResponse<typeof api, "getDashboard">;
type Project = Dash["projects"][number];

export function Dashboard({
  data, loading, error, focus, currentProjectId, onOpen, onOpenTab, onSelectProject, onCreate, openConnect, isOwner, onChat, onDesign, onMarket, onBilling, onRetry,
}: {
  data: Dash | undefined; loading: boolean; error: boolean;
  focus: "home" | "projects";
  currentProjectId: number | null;
  onOpen: (id: number) => void;
  onOpenTab: (id: number, tab: string) => void;
  onSelectProject: (id: number) => void;
  onCreate: () => void; openConnect: () => void;
  isOwner: boolean; onChat: () => void;
  onDesign: () => void; onMarket: () => void; onBilling: () => void;
  onRetry?: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [stageFilter, setStageFilter] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sort, setSort] = useState<"recent" | "health" | "budget" | "target">("recent");
  const list = data?.projects ?? [];

  const visible = useMemo(() => {
    const rows = list.filter((p) =>
      (stageFilter == null || p.currentStage === stageFilter) &&
      (statusFilter === "all" || p.status === statusFilter || p.health.rag === statusFilter) &&
      `${p.name} ${p.type} ${p.location} ${p.country} ${p.client}`.toLowerCase().includes(filter.toLowerCase()));
    return [...rows].sort((a, b) =>
      sort === "health" ? a.health.score - b.health.score
      : sort === "budget" ? (b.budget ?? 0) - (a.budget ?? 0)
      : sort === "target" ? (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999")
      : b.id - a.id);
  }, [list, filter, stageFilter, statusFilter, sort]);

  const selected = list.find((p) => p.id === currentProjectId) ?? list[0] ?? null;
  const detail = useQuery({
    queryKey: ["project", selected?.id ?? 0],
    queryFn: () => api.getProject({ id: selected!.id }),
    enabled: selected != null,
  });


  useEffect(() => {
    if (focus !== "projects" || !data) return;
    const t = window.setTimeout(() => {
      document.getElementById("projects")?.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 60);
    return () => window.clearTimeout(t);
  }, [focus, data]);

  if (loading)
    return (
      <div className="mx-auto max-w-6xl px-3 py-10 sm:px-4" role="status">
        <div className="app-panel px-5 py-8">
          <p className="font-mono text-[10px] tracking-[0.22em] text-[#7fd4ec]">ARCHSPHERE ECOSYSTEM</p>
          <p className="mt-2 text-xl font-bold tracking-tight">Opening your project record…</p>
          <div className="mt-5 grid grid-cols-7 gap-1.5" aria-hidden>
            {DIVISIONS.map((d, i) => (
              <span key={d.id} className="h-1.5 animate-pulse rounded-full bg-[#2fb6d9]" style={{ animationDelay: `${i * 100}ms` }} />
            ))}
          </div>
        </div>
      </div>
    );
  if (error || !data)
    return (
      <div className="mx-auto max-w-6xl px-3 py-10 sm:px-4">
        <div className="app-panel px-5 py-8" role="alert">
          <p className="font-bold">Couldn't load the ecosystem home.</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">The connection or server didn't answer. Your projects are unchanged.</p>
          {onRetry && (
            <button type="button" onClick={onRetry}
              className="mt-4 min-h-11 rounded-md bg-[#c19a5b] px-5 text-sm font-bold text-[#221806]">Retry</button>
          )}
        </div>
      </div>
    );

  const currencies = [...new Set(list.map((p) => p.currency))];
  const primary = currencies.sort((a, b) =>
    list.filter((p) => p.currency === b).length - list.filter((p) => p.currency === a).length)[0] ?? "";
  const inPrimary = list.filter((p) => p.currency === primary);
  const overdueTasks = list.reduce((s, p) => s + p.overdueTasks, 0);
  const openTasks = list.reduce((s, p) => s + p.openTasks, 0);
  const atRisk = list.filter((p) => ["at_risk", "critical"].includes(p.health.rag)).length;
  const overdueAttention = data.attention.filter((a) => a.severity === "overdue").length;

  return (
    <main className="mx-auto max-w-6xl px-3 pb-8 pt-3 sm:px-4">
      <div className="app-ribbon mb-3 flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">
            ARCHSPHERE COMMAND CENTRE · {fmtDate(data.today).toUpperCase()}
          </p>
          <h1 className="mt-0.5 text-xl font-bold leading-tight tracking-tight sm:text-2xl">
            {list.length === 0 ? "Your entire built-environment operation, in one workspace"
              : overdueAttention > 0 ? `${overdueAttention} thing${overdueAttention === 1 ? "" : "s"} need${overdueAttention === 1 ? "s" : ""} you today`
              : selected ? `${selected.name} is connected` : "Everything is holding"}
          </h1>
          {list.length > 0 && (
            <p className="mt-0.5 text-xs text-slate-400 sm:text-sm">
              {list.length} project{list.length === 1 ? "" : "s"} · {new Set(list.map((p) => p.country).filter(Boolean)).size} countr{new Set(list.map((p) => p.country).filter(Boolean)).size === 1 ? "y" : "ies"} · {new Set(list.map((p) => p.type)).size} types · {list.filter((p) => p.status === "active").length} active
              {atRisk ? ` · ${atRisk} at risk or critical` : " · none at risk"}
              {overdueTasks ? ` · ${overdueTasks} overdue task${overdueTasks === 1 ? "" : "s"}` : " · no overdue tasks"}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={onChat} className="app-tool">
            <AppIcon name="intelligence" className="h-4 w-4" /> Ask Intelligence
          </button>
          <button type="button" onClick={openConnect} className="app-tool">
            <AppIcon name="connect" className="h-4 w-4" /> Directory
          </button>
          <button type="button" onClick={onDesign} className="app-tool min-h-11">
            <AppIcon name="model" className="h-4 w-4" /> Design a building
          </button>
          <button type="button" onClick={onMarket} className="app-tool min-h-11">
            <AppIcon name="inspector" className="h-4 w-4" /> Market intelligence
          </button>
          <button type="button" onClick={onBilling} className="app-tool min-h-11">
            <AppIcon name="money" className="h-4 w-4" /> Billing & plans
          </button>
          <button type="button" onClick={onCreate}
            className="flex min-h-11 items-center gap-2 rounded-md bg-[#c19a5b] px-4 text-sm font-bold text-[#221806] hover:bg-[#dcb87a]">
            <AppIcon name="plus" className="h-4 w-4" /> New project
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <section className="app-panel">
          <div className="grid grid-cols-3" aria-label="ARCHSPHERE project types: tower, bridge and road">
            <TypeSchematic project={{ name: "Skyscraper", type: "Skyscraper / high-rise tower", floors: 42, profileData: "{\"heightM\":186,\"cores\":2,\"lifts\":12}" }} className="block h-36 w-full sm:h-52" />
            <TypeSchematic project={{ name: "Bridge", type: "Bridge", profileData: "{\"totalLengthM\":420,\"spanCount\":5,\"longestSpanM\":120,\"clearanceM\":18}" }} className="block h-36 w-full sm:h-52" />
            <TypeSchematic project={{ name: "Road", type: "Road / highway", profileData: "{\"lengthKm\":18.5,\"lanes\":6,\"designSpeedKmh\":100}" }} className="block h-36 w-full sm:h-52" />
          </div>
          <div className="blueprint-grid px-5 py-8 text-white sm:px-8 sm:py-10">
            <p className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#dcb87a]">GLOBAL · ALL COUNTRIES · ALL PROJECT TYPES</p>
            <h2 className="mt-2 max-w-2xl text-3xl font-bold leading-tight tracking-tight">Start with one real project, anywhere in the world.</h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
              A house, apartment block, office, skyscraper, bridge, road, hospital, school, hotel,
              industrial plant or infrastructure scheme — in any country and jurisdiction. Record the
              place and its weather/climate, model the spaces, spans or alignment, and quantities,
              coordination, cost, programme and operations start reading the same record.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button type="button" onClick={onCreate} className="min-h-12 rounded-md bg-[#c19a5b] px-6 font-bold text-[#221806] hover:bg-[#dcb87a]">
                Create the first project
              </button>
              <button type="button" onClick={onChat} className="min-h-12 rounded-md bg-[#2fb6d9] px-6 font-bold text-[#03202b] hover:bg-[#55c7e6]">
                Chat with Intelligence first
              </button>
              <button type="button" onClick={openConnect} className="min-h-12 rounded-md border border-white/35 px-6 font-bold text-white hover:bg-white/10">
                Build your global directory
              </button>
              <button type="button" onClick={onDesign}
                className="min-h-12 rounded-md border border-[#dcb87a]/70 bg-[#c19a5b]/15 px-6 font-bold text-[#f7e3c0] hover:bg-[#c19a5b]/25">
                Design a building & download the concept pack
              </button>
              <button type="button" onClick={onMarket}
                className="min-h-12 rounded-md border border-white/35 px-6 font-bold text-white hover:bg-white/10">
                Material & economic intelligence
              </button>
              <button type="button" onClick={onBilling}
                className="min-h-12 rounded-md border border-white/35 px-6 font-bold text-white hover:bg-white/10">
                Plans & billing
              </button>
            </div>
          </div>
          <div className="border-t border-white/10 px-5 py-5 sm:px-8">
            <p className="font-mono text-[10px] font-bold tracking-[0.22em] text-[#7fd4ec]">
              FROM ACCOUNT TO FIRST REAL PROJECT — ABOUT FIVE MINUTES
            </p>
            <ol className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {([
                ["1", "Create any project", "House, tower, bridge, road, hospital or infrastructure — in any country, with its jurisdiction, currency, units and approval context.", onCreate, "Create it"],
                ["2", "Record place & weather", "Pick the place, coordinates and timezone; sourced forecast and typical climate feed feasibility, engineering, programme and Twin.", onCreate, "Start with the project"],
                ["3", "Model the type", "Spaces, spans, alignment or systems at true scale become the model: quantities, coordination, cost and the graph all read it.", onCreate, "Then Studio"],
                ["4", "Price it from real quotes", "Send the takeoff to the BOQ and rate each line from a quotation, with source, date and confidence. Ask Intelligence anything — it answers from your record.", onChat, "Meet the agents"],
              ] as [string, string, string, () => void, string][]).map(([n, title, detail, action, cta]) => (
                <li key={n}>
                  <button type="button" onClick={action}
                    className="flex min-h-[132px] w-full flex-col rounded-md border border-white/12 bg-white/[0.03] px-4 py-3.5 text-left hover:border-[#2fb6d9]/60">
                    <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#c19a5b] font-mono text-sm font-bold text-[#221806]">{n}</span>
                    <span className="mt-2.5 font-bold leading-tight">{title}</span>
                    <span className="mt-1 flex-1 text-xs leading-relaxed text-slate-400">{detail}</span>
                    <span className="mt-2 font-mono text-[10px] font-bold tracking-wide text-[#7fd4ec]">{cta.toUpperCase()} →</span>
                  </button>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Every change you make then shows its impact trail — what updated automatically,
              what waits for a named person's review. This is a real workspace: it starts clean,
              and becomes busy with the projects, designs, prices, suppliers and decisions you record.
              No demonstration data is loaded into it.
            </p>
          </div>
          <div className="grid gap-px bg-white/10 md:grid-cols-3">
            {([
              ["LOCATION & LIVE WEATHER", "Every project carries its real place",
               "Country, city/place, coordinates and timezone are required at creation. Site and the Command Centre then show live Open-Meteo weather, 7-day forecast, rainfall, humidity, wind, solar, seasons and climate zone for that exact place — with a plain verdict on whether the weather is favourable for building there, feeding feasibility, engineering, programme and Twin.",
               onCreate, "Create a project with its place"],
              ["INTERACTIVE 3D MODEL", "The building itself, orbitable",
               "Rooms, floors, walls and finishes modelled in Studio become a large realistic 3D representation on the Command Centre and in Studio — drag to orbit, zoom, switch layers (envelope, interiors, roof, structure) and tap material tags. Material Quantity shows the same model beside quantities and charts.",
               onDesign, "Design a building"],
              ["PAYMENTS & SUBSCRIPTIONS", "Paystack & Flutterwave checkout",
               "Explorer is free; paid plans show the exact amount on an invoice first (annual saves 15%). The founder connects Paystack (primary for NGN) or Flutterwave with a publishable key in Billing — plans activate only after the provider verifies payment. Founder access is unlimited.",
               onBilling, "Plans, billing & provider"],
            ] as [string, string, string, () => void, string][]).map(([kicker, title, detail, action, cta]) => (
              <div key={kicker} className="bg-[#0c1726] px-5 py-5">
                <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#dcb87a]">{kicker}</p>
                <h3 className="mt-1.5 font-bold tracking-tight">{title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">{detail}</p>
                <button type="button" onClick={action}
                  className="mt-3 min-h-10 rounded-md border border-[#2fb6d9]/50 px-3.5 text-xs font-bold text-[#7fd4ec] hover:bg-[#2fb6d9]/10">
                  {cta} →
                </button>
              </div>
            ))}
          </div>
          <ol className="grid grid-cols-2 gap-px bg-white/10 md:grid-cols-4 xl:grid-cols-7">
            {DIVISIONS.map((d) => (
              <li key={d.id} className="bg-[#0c1726] px-4 py-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-md bg-[#2fb6d9]/13 text-[#7fd4ec]">
                  <AppIcon name={divisionIcon(d.id)} />
                </span>
                <span className="mt-3 block font-mono text-[9px] font-bold tracking-[0.18em] text-[#dcb87a]">{d.code} / 07</span>
                <span className="block font-bold">{d.name}</span>
                <span className="mt-0.5 block text-xs leading-snug text-slate-500">{d.tagline}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <div className="space-y-3">
          {selected && (
            <EcosystemHome
              data={data}
              selected={selected}
              detail={detail.data}
              detailLoading={detail.isPending}
              onOpenTab={onOpenTab}
              onSelectProject={onSelectProject}
            />
          )}
          <dl className="app-panel grid grid-cols-2 gap-px bg-white/10 lg:grid-cols-5">
            {([
              ["Portfolio budget", compactMoney(primary, inPrimary.reduce((s, p) => s + (p.budget ?? 0), 0)),
                currencies.length > 1 ? `${primary} projects only — currencies aren't mixed` : `${inPrimary.filter((p) => p.budget).length} of ${list.length} projects budgeted`],
              ["Priced in BOQs", compactMoney(primary, inPrimary.reduce((s, p) => s + p.boqTotal, 0)),
                `${list.reduce((s, p) => s + p.boqLines, 0)} lines · ${compactMoney(primary, inPrimary.reduce((s, p) => s + p.committed, 0))} committed`],
              ["Open tasks", String(openTasks), overdueTasks ? `${overdueTasks} overdue` : "None overdue"],
              ["Countries & types", `${new Set(list.map((p) => p.country).filter(Boolean)).size} countries`, `${new Set(list.map((p) => p.type)).size} project types · ${list.reduce((s, p) => s + p.roomCount, 0)} modelled units`],
              ["Connect", `${data.directoryCount} in directory`, `${data.productCount} priced material${data.productCount === 1 ? "" : "s"}`],
            ] as [string, string, string][]).map(([k, v, note]) => (
              <div key={k} className="bg-[linear-gradient(180deg,#101d2d,#0c1726)] px-3.5 py-3">
                <dt className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-slate-500">{k}</dt>
                <dd className={`mt-1 truncate text-xl font-bold tracking-tight ${k.includes("budget") || k.includes("BOQ") ? "text-[#dcb87a]" : ""}`} title={v}>{v}</dd>
                <dd className="text-[11px] leading-snug text-slate-500">{note}</dd>
              </div>
            ))}
          </dl>

          <CommandCentre data={data} onOpenTab={onOpenTab} />
          <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
            <Attention data={data} onOpen={onOpenTab} />
            <div className="space-y-3">
              <HealthBoard list={list} onFilter={(rag) => setStatusFilter(rag)} />
              <TaskChart data={data} />
            </div>
          </div>

          <MoneyChart list={list} currencies={currencies} primary={primary} onOpen={onOpen} />
          <Timeline list={list} today={data.today} onOpen={onOpen} />

          <section className="app-panel" aria-label="Projects by lifecycle stage">
            <div className="app-panel-head flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
              <div>
                <p className="font-mono text-[9px] font-bold tracking-[0.2em] text-[#7fd4ec]">14-STAGE LIFECYCLE</p>
                <h2 className="font-bold tracking-tight">Where everything stands</h2>
              </div>
              {stageFilter != null && (
                <button type="button" onClick={() => setStageFilter(null)} className="min-h-9 font-mono text-xs font-bold text-[#7fd4ec]">
                  CLEAR STAGE FILTER ✕
                </button>
              )}
            </div>
            <ol className="grid grid-cols-2 gap-1.5 px-4 py-4 sm:grid-cols-7">
              {STAGES.map((s, i) => {
                const count = list.filter((p) => p.currentStage === i).length;
                const active = stageFilter === i;
                return (
                  <li key={s.name}>
                    <button type="button" disabled={count === 0}
                      onClick={() => setStageFilter(active ? null : i)} aria-pressed={active}
                      className={`min-h-[58px] w-full rounded-md border px-2.5 py-2 text-left ${
                        active ? "border-[#e8a13a] bg-[#e8a13a]/16"
                        : count ? "border-[#2fb6d9]/50 bg-[#2fb6d9]/[0.06] hover:bg-[#2fb6d9]/12"
                        : "border-white/10 opacity-45"
                      }`}>
                      <span className="font-mono text-[10px] text-[var(--dim)]">{String(i + 1).padStart(2, "0")}</span>
                      <span className="block truncate text-xs font-semibold">{s.name}</span>
                      <span className={`font-mono text-xs ${count ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"}`}>
                        {count ? `${count} project${count === 1 ? "" : "s"}` : "—"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>

          <section id="projects" className="scroll-mt-3" aria-label="Projects">
            <div className="mb-2 flex flex-wrap items-end justify-between gap-2 px-1">
              <div>
                <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">PROJECT BROWSER</p>
                <h2 className="text-lg font-bold tracking-tight">Projects</h2>
              </div>
              <p className="font-mono text-[9px] tracking-wide text-slate-500">
                {visible.length} OF {list.length} SHOWN
              </p>
            </div>
            <div className="app-ribbon flex flex-wrap gap-2 p-2">
              <input aria-label="Search projects" value={filter} onChange={(e) => setFilter(e.target.value)}
                placeholder="Search by name, type, location or client…"
                className="min-h-11 min-w-52 flex-1 rounded-md border border-[#31506f] bg-[#0b1624] px-3.5 text-base outline-none placeholder:text-slate-500 focus:border-[#2fb6d9] sm:text-sm" />
              <select aria-label="Filter projects" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
                className="min-h-11 rounded-md border border-[#31506f] bg-[#0b1624] px-3 text-sm">
                <option value="all">All projects</option>
                <option value="active">Active</option>
                <option value="on_hold">On hold</option>
                <option value="complete">Complete</option>
                <option value="critical">Critical health</option>
                <option value="at_risk">At risk</option>
                <option value="on_track">On track</option>
              </select>
              <select aria-label="Sort projects" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}
                className="min-h-11 rounded-md border border-[#31506f] bg-[#0b1624] px-3 text-sm">
                <option value="recent">Newest first</option>
                <option value="health">Worst health first</option>
                <option value="budget">Largest budget</option>
                <option value="target">Target date</option>
              </select>
            </div>

            {visible.length === 0 ? (
              <p className="mt-5 rounded-md border border-dashed border-[#31506f] px-4 py-5 text-slate-400">
                No projects match that.{" "}
                <button type="button" className="font-bold text-[#7fd4ec]"
                  onClick={() => { setFilter(""); setStageFilter(null); setStatusFilter("all"); }}>
                  Clear the filters
                </button>
              </p>
            ) : (
              <ul className="mt-3 grid gap-2.5 md:grid-cols-2 2xl:grid-cols-3">
                {visible.map((p) => <ProjectCard key={p.id} p={p} today={data.today} onOpen={onOpen} />)}
              </ul>
            )}
          </section>
        </div>
      )}
      {isOwner && <LaunchRequests />}
    </main>
  );
}

function Attention({ data, onOpen }: { data: Dash; onOpen: (id: number, tab: string) => void }) {
  const [showAll, setShowAll] = useState(false);
  const items = showAll ? data.attention : data.attention.slice(0, 8);
  return (
    <Panel title="Upcoming actions"
      sub="Upcoming actions: reviews, deadlines, RFIs, procurement decisions, submittals, approvals and outstanding tasks across every project.">
      {data.attention.length === 0 ? (
        <p className="mt-4 rounded-md border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-sm leading-relaxed">
          <span className="font-bold text-emerald-700 dark:text-emerald-300">Nothing due in the next 30 days.</span>{" "}
          <span className="text-[var(--dim)]">Dates appear here on their own once tasks, programmes and orders carry them.</span>
        </p>
      ) : (
        <>
          <ul className="mt-4 space-y-2">
            {items.map((a) => (
              <li key={a.key}>
                <button type="button" onClick={() => onOpen(a.projectId, a.kind === "Downstream review pending" ? "system" : a.division)}
                  className={`flex w-full flex-col gap-1 rounded-md border px-3.5 py-2.5 text-left sm:flex-row sm:items-center sm:gap-3 ${
                    a.severity === "overdue" ? "border-red-400/50 bg-red-500/[0.07]"
                    : a.severity === "soon" ? "border-[#e8a13a]/50 bg-[#e8a13a]/[0.07]"
                    : "border-white/12 bg-white/[0.03]"
                  }`}>
                  <span className={`shrink-0 font-mono text-[11px] font-bold sm:w-24 ${
                    a.severity === "overdue" ? "text-red-600 dark:text-red-400"
                    : a.severity === "soon" ? "text-[#8a5a06] dark:text-[#e8a13a]" : "text-[var(--dim)]"
                  }`}>
                    {dueLabel(a.days).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{a.title}</span>
                    <span className="font-mono text-[9px] font-bold tracking-[0.14em] text-slate-500">
                      {a.kind.toUpperCase()} · {a.projectName.toUpperCase()} · {divisionById(a.division).name.toUpperCase()} · {fmtDate(a.date).toUpperCase()}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {data.attention.length > 8 && (
            <button type="button" onClick={() => setShowAll((s) => !s)} className="mt-3 min-h-9 font-mono text-xs font-bold text-[var(--accent)]">
              {showAll ? "SHOW LESS" : `SHOW ALL ${data.attention.length}`}
            </button>
          )}
        </>
      )}
    </Panel>
  );
}

function HealthBoard({ list, onFilter }: { list: Project[]; onFilter: (rag: string) => void }) {
  const rags = (Object.keys(RAG) as Rag[]).filter((r) => list.some((p) => p.health.rag === r));
  return (
    <Panel title="Portfolio health" sub="Scored from overdue work, budget position, failed checks and late orders — tap a band to filter.">
      <div className="mt-4 flex h-4 overflow-hidden rounded-full" role="img"
        aria-label={rags.map((r) => `${list.filter((p) => p.health.rag === r).length} ${RAG[r].label}`).join(", ")}>
        {rags.map((r) => (
          <div key={r} style={{ background: RAG[r].dot, width: `${(list.filter((p) => p.health.rag === r).length / list.length) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-3 space-y-1">
        {rags.map((r) => (
          <li key={r}>
            <button type="button" onClick={() => onFilter(r)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/[0.045]">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: RAG[r].dot }} aria-hidden />
              <span className="flex-1 font-medium">{RAG[r].label}</span>
              <span className="font-mono text-xs text-[var(--dim)]">
                {list.filter((p) => p.health.rag === r).length} project{list.filter((p) => p.health.rag === r).length === 1 ? "" : "s"}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {list.some((p) => p.failedChecks > 0) && (
        <p className="mt-3 text-sm font-semibold text-red-600 dark:text-red-400">
          {list.reduce((s, p) => s + p.failedChecks, 0)} engineering check{list.reduce((s, p) => s + p.failedChecks, 0) === 1 ? "" : "s"} failing across the portfolio.
        </p>
      )}
    </Panel>
  );
}

function TaskChart({ data }: { data: Dash }) {
  const rows = data.divisionStats
    .filter((d) => d.open + d.done > 0)
    .map((d) => ({ name: divisionById(d.division).name, Done: d.done, Open: d.open - d.overdue, Overdue: d.overdue }));
  if (!rows.length) return null;
  return (
    <Panel title="Work by division" sub="Every task on the platform, where it sits and how it's doing.">
      <div className="mt-3" style={{ height: Math.max(150, rows.length * 38 + 50) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 16, top: 4, bottom: 0 }}>
            <CartesianGrid horizontal={false} stroke="rgba(145,166,188,0.16)" />
            <XAxis type="number" domain={[0, "dataMax"]} allowDecimals={false} tick={{ fontSize: 11, fill: "var(--dim)" }} />
            <YAxis type="category" dataKey="name" width={86} tick={{ fontSize: 12, fill: "var(--text)" }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ background: "#0e1a29", border: "1px solid #31506f", borderRadius: 6, color: "var(--text)" }} cursor={{ fill: "rgba(47,182,217,0.06)" }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Done" stackId="t" fill="#1d9e75" radius={[0, 0, 0, 0]} />
            <Bar dataKey="Open" stackId="t" fill="#2fb6d9" />
            <Bar dataKey="Overdue" stackId="t" fill="#d64545" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function MoneyChart({ list, currencies, primary, onOpen }: {
  list: Project[]; currencies: string[]; primary: string; onOpen: (id: number) => void;
}) {
  const [currency, setCurrency] = useState(primary);
  const rows = list
    .filter((p) => p.currency === currency && (p.budget || p.boqTotal))
    .map((p) => ({
      id: p.id,
      name: p.name.length > 22 ? `${p.name.slice(0, 21)}…` : p.name,
      Budget: p.budget ?? 0, BOQ: Math.round(p.boqTotal), Committed: Math.round(p.committed),
    }));
  if (!rows.length) return null;
  return (
    <Panel title="Budget against reality"
      sub="What each project may spend, what its bill of quantities says, and what's already committed to suppliers. Tap a bar to open the project."
      action={currencies.length > 1 ? (
        <select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}
          className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
          {currencies.map((c) => <option key={c}>{c}</option>)}
        </select>
      ) : undefined}>
      <div className="mt-3" style={{ height: Math.max(180, rows.length * 64 + 60) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ left: 4, right: 20, top: 4, bottom: 0 }}
            onClick={(s) => {
              const id = (s as { activePayload?: { payload?: { id?: number } }[] })?.activePayload?.[0]?.payload?.id;
              if (id) onOpen(id);
            }}>
            <CartesianGrid horizontal={false} stroke="rgba(145,166,188,0.16)" />
            <XAxis type="number" domain={[0, "dataMax"]} tickFormatter={(v: number) => compactMoney(currency, v)}
              tick={{ fontSize: 11, fill: "var(--dim)" }} />
            <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: "var(--text)" }} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => money(currency, Number(v))}
              contentStyle={{ background: "#0e1a29", border: "1px solid #31506f", borderRadius: 6, color: "var(--text)" }}
              cursor={{ fill: "rgba(47,182,217,0.06)" }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="Budget" fill="#94a3b8" radius={[0, 4, 4, 0]} className="cursor-pointer" />
            <Bar dataKey="BOQ" fill="#2fb6d9" radius={[0, 4, 4, 0]} className="cursor-pointer" />
            <Bar dataKey="Committed" fill="#e8a13a" radius={[0, 4, 4, 0]} className="cursor-pointer" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {list.filter((p) => p.currency === currency && p.budget && p.boqTotal > p.budget).map((p) => (
        <p key={p.id} className="mt-2 text-sm font-semibold text-red-600 dark:text-red-400">
          {p.name} is priced {money(currency, p.boqTotal - (p.budget ?? 0))} over its budget.
        </p>
      ))}
    </Panel>
  );
}

function Timeline({ list, today, onOpen }: { list: Project[]; today: string; onOpen: (id: number) => void }) {
  const rows = list.filter((p) => p.startDate && p.targetDate && p.targetDate > p.startDate);
  if (rows.length < 1) return null;
  const min = rows.reduce((a, p) => (p.startDate! < a ? p.startDate! : a), rows[0]!.startDate!);
  const max = rows.reduce((a, p) => (p.targetDate! > a ? p.targetDate! : a), rows[0]!.targetDate!);
  const span = Math.max(1, (new Date(`${max}T00:00:00Z`).getTime() - new Date(`${min}T00:00:00Z`).getTime()) / 86400000);
  const pct = (d: string) => ((new Date(`${d}T00:00:00Z`).getTime() - new Date(`${min}T00:00:00Z`).getTime()) / 86400000 / span) * 100;
  return (
    <Panel title="Portfolio timeline" sub={`${fmtDate(min)} to ${fmtDate(max)}. The fill is lifecycle progress; the amber line is today.`}>
      <div className="relative mt-4 space-y-2">
        {today >= min && today <= max && (
          <div className="pointer-events-none absolute inset-y-0 z-10 hidden sm:block"
            style={{ left: `calc(11rem + (100% - 11rem) * ${pct(today) / 100})` }} aria-hidden>
            <div className="h-full w-px bg-[#e8a13a]" />
          </div>
        )}
        {rows.map((p) => (
          <div key={p.id} className="grid items-center gap-1 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-0">
            <button type="button" onClick={() => onOpen(p.id)} className="pr-3 text-left text-sm font-medium leading-tight" title={p.name}>
              {p.name}
            </button>
            <div className="relative h-7 rounded-md border border-white/8 bg-[#08111d]">
              <div className="absolute inset-y-1 overflow-hidden rounded bg-[#2fb6d9]/25"
                style={{ left: `${pct(p.startDate!)}%`, width: `${Math.max(2, pct(p.targetDate!) - pct(p.startDate!))}%` }}
                role="img" aria-label={`${p.name}: ${fmtDate(p.startDate)} to ${fmtDate(p.targetDate)}, ${p.doneStages} of 14 stages done`}>
                <div className="h-full" style={{ width: `${(p.doneStages / 14) * 100}%`, background: RAG[p.health.rag as Rag].dot }} />
              </div>
            </div>
          </div>
        ))}
      </div>
      {list.some((p) => !p.startDate || !p.targetDate) && (
        <p className="mt-3 text-xs text-[var(--dim)]">
          {list.filter((p) => !p.startDate || !p.targetDate).length} project{list.filter((p) => !p.startDate || !p.targetDate).length === 1 ? " isn't" : "s aren't"} here
          yet — add start and target dates in the project editor.
        </p>
      )}
    </Panel>
  );
}

function ProjectCard({ p, today, onOpen }: { p: Project; today: string; onOpen: (id: number) => void }) {
  const overBudget = p.budget != null && p.boqTotal > p.budget;
  return (
    <li>
      <button type="button" onClick={() => onOpen(p.id)}
        className="app-panel h-full w-full overflow-hidden text-left transition-colors hover:border-[#2fb6d9]/70">
        <ProjectCover project={p} className="h-40" />
        <span className="block p-4">
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[9px] font-bold tracking-[0.14em] text-slate-500">
            PROJECT {String(p.id).padStart(3, "0")} · {p.type.toUpperCase()}
          </span>
          <HealthChip rag={p.health.rag as Rag} score={p.health.score} />
        </span>
        <span className="mt-2 block text-xl font-bold leading-tight tracking-tight">{p.name}</span>
        <span className="mt-0.5 block text-sm text-[var(--dim)]">
          {[p.location, p.country].filter(Boolean).join(", ") || "Location not set"}
          {p.client ? ` · ${p.client}` : ""}
        </span>
        <span className="mt-3 inline-block rounded bg-[#e8a13a]/15 px-2.5 py-1 font-mono text-[10px] font-bold tracking-wide text-[#f2c14e]">
          {String(p.currentStage + 1).padStart(2, "0")} · {STAGES[p.currentStage]!.name.toUpperCase()}
          {p.status !== "active" ? ` · ${p.status.replace("_", " ").toUpperCase()}` : ""}
        </span>
        <span className="mt-3 block"><ProgressBar pct={(p.doneStages / 14) * 100} label={`${p.doneStages} of 14 stages done`} /></span>
        <span className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[9px] font-bold tracking-[0.14em] text-slate-500">
          <span>{p.doneStages}/14 STAGES</span>
          <span className={p.overdueTasks ? "font-bold text-red-600 dark:text-red-400" : ""}>
            {p.openTasks} OPEN{p.overdueTasks ? ` · ${p.overdueTasks} OVERDUE` : ""}
          </span>
          {p.gfa > 0 && <span>{p.gfa.toFixed(0)} m²</span>}
          {p.scheduleProgress != null && <span>PROGRAMME {p.scheduleProgress}%</span>}
          {p.documentCount > 0 && <span>{p.documentCount} DOCS</span>}
          {p.assetCount > 0 && <span>{p.assetCount} ASSETS</span>}
          {p.pendingImpacts > 0 && (
            <span className="font-bold text-[#e8a13a]">{p.pendingImpacts} REVIEW{p.pendingImpacts === 1 ? "" : "S"} PENDING</span>
          )}
          {p.validationErrors > 0 && (
            <span className="font-bold text-red-400">{p.validationErrors} VALIDATION ERROR{p.validationErrors === 1 ? "" : "S"}</span>
          )}
        </span>
        {(p.budget != null || p.boqTotal > 0) && (
          <span className="mt-3 block border-t border-white/10 pt-3">
            <span className="flex flex-wrap justify-between gap-2 font-mono text-[12px]">
              <span className="text-[var(--dim)]">{p.budget != null ? `BUDGET ${compactMoney(p.currency, p.budget)}` : "NO BUDGET"}</span>
              {p.boqTotal > 0 && (
                <span className={overBudget ? "font-bold text-red-600 dark:text-red-400" : "font-semibold"}>
                  BOQ {compactMoney(p.currency, p.boqTotal)}{p.budget ? ` · ${((p.boqTotal / p.budget) * 100).toFixed(0)}%` : ""}
                </span>
              )}
            </span>
            {p.budget != null && p.boqTotal > 0 && (
              <span className="mt-1.5 block">
                <ProgressBar pct={(p.boqTotal / p.budget) * 100} color={overBudget ? "#d64545" : "#2fb6d9"}
                  label={`Bill of quantities is ${((p.boqTotal / p.budget) * 100).toFixed(0)} percent of budget`} />
              </span>
            )}
          </span>
        )}
        <span className="mt-3 block text-xs leading-relaxed text-[var(--dim)]">
          {p.health.reasons[0]}
          {p.nextDeadline ? ` · Next: ${p.nextDeadline.title} (${fmtDate(p.nextDeadline.date)}${p.nextDeadline.date < today ? ", overdue" : ""})` : ""}
        </span>
        </span>
      </button>
    </li>
  );
}

/* ---------------- Command Centre: feed, activity, workspace ---------------- */

function CommandCentre({ data, onOpenTab }: {
  data: Dash; onOpenTab: (id: number, tab: string) => void;
}) {
  const o = data.overview;
  const sev = {
    critical: "border-red-400/50 bg-red-500/[0.07] text-red-300",
    warning: "border-[#e8a13a]/50 bg-[#e8a13a]/[0.07] text-[#f2c14e]",
    insight: "border-[#2fb6d9]/40 bg-[#2fb6d9]/[0.06] text-[#7fd4ec]",
  } as const;
  return (
    <div className="grid items-start gap-3 xl:grid-cols-3">
      <Panel title="AI Intelligence Feed"
        sub="Discoveries, problems and recommendations computed from the shared record — never typed by hand.">
        {data.intelligenceFeed.length === 0 ? (
          <p className="mt-4 rounded-md border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-sm leading-relaxed">
            <span className="font-bold text-emerald-300">Nothing to flag.</span>{" "}
            <span className="text-slate-400">The record raises no failed checks, high risks, pending reviews or missing foundations right now.</span>
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {data.intelligenceFeed.slice(0, 7).map((f) => (
              <li key={f.key}>
                <button type="button" onClick={() => onOpenTab(f.projectId, f.tab)}
                  className={`w-full rounded-md border px-3.5 py-2.5 text-left ${sev[f.severity]}`}>
                  <span className="font-mono text-[9px] font-bold tracking-[0.16em]">
                    {f.severity.toUpperCase()} · {f.projectName.toUpperCase()}
                  </span>
                  <span className="block font-bold leading-snug text-slate-100">{f.title}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-relaxed text-slate-400">{f.detail}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Activity Stream"
        sub="Who changed what, when — and how many downstream reviews each change left waiting.">
        {data.activity.length === 0 ? (
          <p className="mt-4 text-sm leading-relaxed text-slate-400">
            No recorded changes yet. Edit the model, the site or the BOQ and the stream starts —
            every material change writes its impact trail here.
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-white/8">
            {data.activity.slice(0, 8).map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => onOpenTab(a.projectId, "system")}
                  className="flex w-full gap-2.5 py-2.5 text-left">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.pendingReviews ? "bg-[#e8a13a]" : "bg-emerald-400"}`} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold leading-snug">{a.title}</span>
                    <span className="block font-mono text-[9px] uppercase tracking-wide text-slate-500">
                      {a.projectName} · {a.actor} · {fmtDate(a.createdAt.slice(0, 10))}
                      {a.pendingReviews ? ` · ${a.pendingReviews} review${a.pendingReviews === 1 ? "" : "s"} pending` : " · fully propagated"}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Workspace Overview"
        sub="Teams, files, models, decisions and risk across the whole operation.">
        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-white/10 bg-white/10">
          {([
            ["Projects", String(data.projects.length), "overview"],
            ["Team members", String(o.teamCount), "connect"],
            ["Documents", String(o.documentCount), "documents"],
            ["Model elements", String(o.elementCount), "engineering"],
            ["Decisions", `${o.decisionCount}${o.proposedDecisions ? ` · ${o.proposedDecisions} proposed` : ""}`, "connected"],
            ["Open risks", `${o.openRisks}${o.highRisks ? ` · ${o.highRisks} high` : ""}`, "connected"],
            ["Standards library", String(o.standardsCount), "connected"],
            ["Approvals pending", String(o.pendingApprovals), "record"],
            ["Submittals awaiting", String(o.submittalsAwaiting), "build"],
            ["Directory", `${data.directoryCount} firms`, "connect"],
          ] as [string, string, string][]).map(([k, v, tab]) => {
            const first = data.projects[0];
            return (
              <button key={k} type="button" disabled={!first}
                onClick={() => first && onOpenTab(first.id, tab)}
                className="bg-[#0c1726] px-3 py-2.5 text-left hover:bg-[#12233a] disabled:cursor-default">
                <dt className="font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] text-slate-500">{k}</dt>
                <dd className="mt-0.5 truncate text-[15px] font-bold tracking-tight text-slate-100" title={v}>{v}</dd>
              </button>
            );
          })}
        </dl>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">
          One workspace, one record per project. A wall changed in Studio is the same wall
          Engineering coordinates, Build prices and Twin inherits.
        </p>
      </Panel>
    </div>
  );
}
