import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, setSessionToken } from "./api";
import type { AppUser } from "./Auth";
import { Shell } from "./Shell";
import { DIVISIONS, divisionById } from "./data";
import { AppIcon, BrandMark, divisionIcon } from "./AppIcons";

/* Code-split views: the public launch page, the workspace shell and each
   heavy division load only when opened, so first paint carries the shell
   and the view actually requested — not the whole platform. */
const Landing = lazy(() => import("./Landing").then((m) => ({ default: m.Landing })));
const AuthScreen = lazy(() => import("./Auth").then((m) => ({ default: m.AuthScreen })));
const AccountPage = lazy(() => import("./Auth").then((m) => ({ default: m.AccountPage })));
const IntelligenceChat = lazy(() => import("./IntelligenceChat").then((m) => ({ default: m.IntelligenceChat })));
const FieldMode = lazy(() => import("./FieldMode").then((m) => ({ default: m.FieldMode })));
const Workspace = lazy(() => import("./Workspace").then((m) => ({ default: m.Workspace })));
const Dashboard = lazy(() => import("./Dashboard").then((m) => ({ default: m.Dashboard })));
const ConnectPage = lazy(() => import("./Connect").then((m) => ({ default: m.ConnectPage })));
const AdminPage = lazy(() => import("./Admin").then((m) => ({ default: m.AdminPage })));
const RoadmapPage = lazy(() => import("./Roadmap").then((m) => ({ default: m.RoadmapPage })));
const ProjectForm = lazy(() => import("./ProjectForm").then((m) => ({ default: m.ProjectForm })));
const BillingPage = lazy(() => import("./Billing").then((m) => ({ default: m.BillingPage })));
const MarketPage = lazy(() => import("./Market").then((m) => ({ default: m.MarketPage })));
const DesignStudio = lazy(() => import("./DesignStudio").then((m) => ({ default: m.DesignStudio })));
const StandardsPage = lazy(() => import("./Production").then((m) => ({ default: m.StandardsPage })));
const IntegrationsPage = lazy(() => import("./Production").then((m) => ({ default: m.IntegrationsPage })));

function ViewLoading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="mx-auto max-w-6xl px-3 pb-8 pt-3 sm:px-4" role="status" aria-label={`${label} loading`}>
      <section className="app-panel px-5 py-8">
        <p className="font-mono text-[10px] tracking-[0.22em] text-[#7fd4ec]">ARCHSPHERE</p>
        <p className="mt-2 text-lg font-bold tracking-tight">{label}…</p>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden>
          <div className="h-full w-1/3 animate-pulse rounded-full bg-[#2fb6d9]" />
        </div>
      </section>
    </div>
  );
}

type View =
  | { kind: "boot" }
  | { kind: "landing" }
  | { kind: "auth"; mode: "signup" | "signin" }
  | { kind: "chat" }
  | { kind: "field" }
  | { kind: "account" }
  | { kind: "dashboard"; focus?: "home" | "projects" }
  | { kind: "connect" }
  | { kind: "admin" }
  | { kind: "roadmap" }
  | { kind: "billing" }
  | { kind: "market" }
  | { kind: "design" }
  | { kind: "standards" }
  | { kind: "integrations" }
  | { kind: "create" }
  | { kind: "needsProject"; division: string }
  | { kind: "project"; id: number; tab: string };

const STORAGE_KEY = "archsphere-current-project";

/* Hash routing: every view has a stable deep link (#/project/12/studio),
   so refresh restores the exact view, browser back/forward walk the
   history the user actually made, and a link can be shared or bookmarked.
   Hashes without the leading slash belong to in-page anchors and are
   left alone. */
const PROJECT_TABS = new Set([
  "overview", "record", "documents", "connected", "system",
  ...DIVISIONS.map((d) => d.id),
]);

export function hashForView(view: View): string {
  switch (view.kind) {
    case "boot": return "#/";
    case "landing": return "#/";
    case "auth": return view.mode === "signup" ? "#/signup" : "#/signin";
    case "chat": return "#/intelligence";
    case "field": return "#/field";
    case "account": return "#/account";
    case "dashboard": return view.focus === "projects" ? "#/projects" : "#/home";
    case "connect": return "#/connect";
    case "admin": return "#/admin";
    case "roadmap": return "#/roadmap";
    case "billing": return "#/billing";
    case "market": return "#/market";
    case "design": return "#/design-studio";
    case "standards": return "#/standards";
    case "integrations": return "#/integrations";
    case "create": return "#/projects/new";
    case "needsProject": return `#/division/${view.division}`;
    case "project": return `#/project/${view.id}/${view.tab}`;
  }
}

export function viewFromHash(hash: string): View | null {
  if (!hash.startsWith("#/")) return null;
  const parts = hash.slice(2).split("/").filter(Boolean).map((s) => {
    try { return decodeURIComponent(s); } catch { return s; }
  });
  const [head, a, b] = parts;
  if (!head) return { kind: "landing" };
  switch (head) {
    case "signup": return { kind: "auth", mode: "signup" };
    case "signin": return { kind: "auth", mode: "signin" };
    case "intelligence": case "chat": return { kind: "chat" };
    case "field": return { kind: "field" };
    case "account": return { kind: "account" };
    case "home": case "dashboard": return { kind: "dashboard", focus: "home" };
    case "projects":
      return a === "new" ? { kind: "create" } : { kind: "dashboard", focus: "projects" };
    case "connect": return { kind: "connect" };
    case "admin": return { kind: "admin" };
    case "roadmap": return { kind: "roadmap" };
    case "billing": return { kind: "billing" };
    case "market": return { kind: "market" };
    case "design-studio": case "design": return { kind: "design" };
    case "standards": return { kind: "standards" };
    case "integrations": return { kind: "integrations" };
    case "division":
      return a && DIVISIONS.some((d) => d.id === a) ? { kind: "needsProject", division: a } : null;
    case "project": {
      const id = Number(a);
      if (!Number.isInteger(id) || id <= 0) return null;
      return { kind: "project", id, tab: b && PROJECT_TABS.has(b) ? b : "overview" };
    }
    default: return null;
  }
}

const isPublicView = (v: View) => v.kind === "landing" || v.kind === "auth";

export function App() {
  const [view, setView] = useState<View>({ kind: "boot" });
  const [currentProjectId, setCurrentProjectId] = useState<number | null>(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEY));
      return saved > 0 ? saved : null;
    } catch { return null; }
  });
  const queryClient = useQueryClient();
  const intendedRef = useRef<View | null>(null);
  const viewRef = useRef<View>({ kind: "boot" });
  // ARCHSPHERE opens as an app: the owner boots straight into the native
  // workspace, while a public visitor gets the launch page as the front
  // door. The server decides which — the client never guesses.
  const access = useQuery({ queryKey: ["access"], queryFn: () => api.getAccess({}) });
  const [userOverride, setUserOverride] = useState<AppUser | null | undefined>(undefined);
  const user = userOverride !== undefined ? userOverride : (access.data?.user ?? null);
  const isOwner = access.data?.isOwner === true && !user;
  /* Session rotation: a signed-in account's token rotates once a day while
     in use (14-day lifetime). Failure never signs anyone out by itself. */
  const rotatedRef = useRef(false);
  useEffect(() => {
    if (rotatedRef.current || !access.data?.user) return;
    rotatedRef.current = true;
    api.refreshSession({})
      .then((r) => { if (r.rotated && r.token) setSessionToken(r.token); })
      .catch(() => { /* the existing session still stands */ });
  }, [access.data?.user]);
  useEffect(() => { viewRef.current = view; }, [view]);
  useEffect(() => {
    if (view.kind !== "boot") return;
    if (access.data) {
      const intended = viewFromHash(window.location.hash);
      const signedIn = access.data.isOwner || Boolean(access.data.user);
      if (signedIn) {
        // Refresh / deep link: restore the exact view the hash names.
        const target = intended && intended.kind !== "auth" ? intended : { kind: "dashboard" } as View;
        if (target.kind === "project") setCurrentProjectId(target.id);
        setView(target);
        window.history.replaceState(null, "", hashForView(target));
      } else if (intended && isPublicView(intended)) {
        setView(intended);
      } else {
        // A workspace deep link opened signed-out: remember it, show the
        // front door, and land there after sign-in.
        if (intended) intendedRef.current = intended;
        setView({ kind: "landing" });
        window.history.replaceState(null, "", "#/");
      }
    } else if (access.isError) setView({ kind: "landing" });
  }, [view.kind, access.data, access.isError]);

  /* Browser back / forward and pasted deep links. */
  useEffect(() => {
    const onHash = () => {
      if (viewRef.current.kind === "boot") return;
      const target = viewFromHash(window.location.hash);
      if (!target) return;
      if (hashForView(viewRef.current) === hashForView(target)) return;
      if (target.kind === "project") setCurrentProjectId(target.id);
      setView(target);
      requestAnimationFrame(() => document.getElementById("app-scroll")?.scrollTo({ top: 0 }));
    };
    window.addEventListener("hashchange", onHash);
    window.addEventListener("popstate", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("popstate", onHash);
    };
  }, []);
  // The public launch page never loads workspace data.
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
    enabled: view.kind !== "landing" && view.kind !== "boot" && view.kind !== "auth",
  });
  const projects = dashboard.data?.projects ?? [];

  /* Phase 6 measured timings: one page-load and one dashboard-load
     sample per session, reported for the founder performance view.
     Only category, view and duration leave the browser. */
  const timingRef = useRef<{ page: boolean; dashboard: number | null }>({ page: false, dashboard: null });
  useEffect(() => {
    if (timingRef.current.page || view.kind === "boot" || view.kind === "landing" || view.kind === "auth") return;
    timingRef.current.page = true;
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const durationMs = nav ? Math.round(nav.domContentLoadedEventEnd || nav.duration) : 0;
    if (durationMs > 0 && durationMs <= 600_000)
      void api.recordClientTiming({ category: "page_load", view: view.kind, durationMs }).catch(() => undefined);
  }, [view.kind]);
  useEffect(() => {
    if (dashboard.isPending && timingRef.current.dashboard == null)
      timingRef.current.dashboard = performance.now();
    if (dashboard.data && timingRef.current.dashboard != null) {
      const durationMs = Math.round(performance.now() - timingRef.current.dashboard);
      timingRef.current.dashboard = null;
      if (durationMs > 0 && durationMs <= 600_000)
        void api.recordClientTiming({ category: "dashboard", view: "dashboard", durationMs }).catch(() => undefined);
    }
  }, [dashboard.isPending, dashboard.data]);

  // Keep the current project real: a deleted or unknown id falls back cleanly.
  useEffect(() => {
    if (!dashboard.data) return;
    const list = dashboard.data.projects;
    if (currentProjectId != null && !list.some((p) => p.id === currentProjectId)) {
      setCurrentProjectId(list[0]?.id ?? null);
    } else if (currentProjectId == null && list.length === 1) {
      setCurrentProjectId(list[0]!.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboard.data]);

  useEffect(() => {
    try {
      if (currentProjectId != null) localStorage.setItem(STORAGE_KEY, String(currentProjectId));
      else localStorage.removeItem(STORAGE_KEY);
    } catch { /* private mode; the shell still works for the session */ }
  }, [currentProjectId]);

  const go = (v: View) => {
    setView(v);
    const hash = hashForView(v);
    if (window.location.hash !== hash) window.history.pushState(null, "", hash);
    requestAnimationFrame(() => {
      document.getElementById("app-scroll")?.scrollTo({ top: 0 });
    });
  };
  const openProjectTab = (id: number, tab: string) => {
    setCurrentProjectId(id);
    go({ kind: "project", id, tab });
  };
  const onAuthDone = (signedInUser: AppUser) => {
    setUserOverride(signedInUser);
    queryClient.clear();
    const intended = intendedRef.current;
    intendedRef.current = null;
    if (intended && !isPublicView(intended)) {
      if (intended.kind === "project") setCurrentProjectId(intended.id);
      else setCurrentProjectId(null);
      go(intended);
    } else {
      setCurrentProjectId(null);
      go({ kind: "dashboard" });
    }
  };
  const onSignOut = async () => {
    try { await api.signOut({}); } catch { /* session already gone */ }
    setSessionToken(null);
    setUserOverride(null);
    intendedRef.current = null;
    setCurrentProjectId(null);
    queryClient.clear();
    go({ kind: "landing" });
  };

  useEffect(() => {
    document.title = view.kind === "landing" || view.kind === "boot"
      ? "ARCHSPHERE — The whole life of a building, in one connected platform"
      : view.kind === "project" ? `${DIVISIONS.some((d) => d.id === view.tab) ? divisionById(view.tab).name : view.tab[0]!.toUpperCase() + view.tab.slice(1)} · ARCHSPHERE`
      : `${view.kind[0]!.toUpperCase()}${view.kind.slice(1)} · ARCHSPHERE`;
  }, [view]);

  if (view.kind === "boot") return <BootSplash />;

  if (view.kind === "landing") {
    return (
      <Suspense fallback={<BootSplash />}>
      <Landing
        onEnter={() => go({ kind: "dashboard" })}
        onAuth={(mode) => go({ kind: "auth", mode })}
        user={user}
        onSignOut={onSignOut}
      />
      </Suspense>
    );
  }

  if (view.kind === "auth") {
    return (
      <Suspense fallback={<BootSplash />}>
      <AuthScreen
        mode={view.mode}
        onMode={(mode) => go({ kind: "auth", mode })}
        onDone={onAuthDone}
        onBack={() => go({ kind: "landing" })}
      />
      </Suspense>
    );
  }

  const active =
    view.kind === "chat" ? "intelligence"
    : view.kind === "field" ? "field"
    : view.kind === "account" ? "admin"
    : view.kind === "project" ? (DIVISIONS.some((d) => d.id === view.tab) || view.tab === "system" || view.tab === "connected" ? view.tab : "dashboard")
    : view.kind === "needsProject" ? view.division
    : view.kind === "dashboard" && view.focus === "projects" ? "projects"
    : view.kind;

  const viewLabel =
    view.kind === "dashboard" ? (view.focus === "projects" ? "Projects" : "Ecosystem home")
    : view.kind === "project"
      ? view.tab === "overview" ? "Project overview"
        : view.tab === "record" ? "Project record"
        : view.tab === "documents" ? "Documents"
        : view.tab === "system" ? "Impact & Graph"
        : view.tab === "connected" ? "Connected ecosystem"
        : divisionById(view.tab).name
    : view.kind === "needsProject" ? divisionById(view.division).name
    : view.kind === "chat" ? "Intelligence chat"
    : view.kind === "field" ? "Field mode"
    : view.kind === "account" ? "Your account"
    : view.kind === "billing" ? "Billing & plans"
    : view.kind === "market" ? "Market intelligence"
    : view.kind === "design" ? "Design Studio"
    : view.kind === "standards" ? "Global Standards Library"
    : view.kind === "integrations" ? "Integrations"
    : view.kind === "create" ? "New project"
    : view.kind === "connect" ? "Connect"
    : view.kind === "admin" ? "Administration"
    : "Roadmap";

  const navigate = (target: string) => {
    if (target === "dashboard") return go({ kind: "dashboard", focus: "home" });
    if (target === "projects") return go({ kind: "dashboard", focus: "projects" });
    if (target === "admin") return go(isOwner ? { kind: "admin" } : { kind: "account" });
    if (target === "account") return go({ kind: "account" });
    if (target === "chat" || target === "intelligence") return go({ kind: "chat" });
    if (target === "field") return go({ kind: "field" });
    if (target === "system" || target === "connected") {
      if (currentProjectId != null) return go({ kind: "project", id: currentProjectId, tab: target });
      return go({ kind: "dashboard", focus: "projects" });
    }
    if (target === "roadmap") return go({ kind: "roadmap" });
    if (target === "billing") return go({ kind: "billing" });
    if (target === "market") return go({ kind: "market" });
    if (target === "design") return go({ kind: "design" });
    if (target === "standards") return go({ kind: "standards" });
    if (target === "integrations") return go({ kind: "integrations" });
    // Connect is both a division and the platform-wide directory; inside a
    // project it opens that project's team and suppliers.
    if (DIVISIONS.some((d) => d.id === target)) {
      if (currentProjectId != null) return go({ kind: "project", id: currentProjectId, tab: target });
      if (target === "connect") return go({ kind: "connect" });
      return go({ kind: "needsProject", division: target });
    }
  };

  return (
    <Shell
      active={active}
      viewLabel={viewLabel}
      projects={projects}
      currentProjectId={currentProjectId}
      attention={dashboard.data?.attention ?? []}
      onNavigate={navigate}
      onSwitchProject={(id) => openProjectTab(id, view.kind === "project" ? view.tab : "overview")}
      onCreate={() => go({ kind: "create" })}
      onLanding={() => go({ kind: "landing" })}
      user={user}
      isOwner={isOwner}
      onAuth={(mode) => go({ kind: "auth", mode })}
      onSignOut={onSignOut}
      onOpenProjectTab={openProjectTab}
    >
      <Suspense fallback={<ViewLoading label={viewLabel} />}>
      {view.kind === "create" && (
        <div className="mx-auto grid max-w-6xl gap-3 px-3 pb-8 pt-3 sm:px-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section className="app-panel">
            <div className="app-panel-head px-4 py-4 sm:px-5">
              <p className="font-mono text-[10px] tracking-[0.22em] text-[#dcb87a]">NEW PROJECT · ANY COUNTRY · ANY PROJECT TYPE</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Put any project, anywhere, into the ecosystem</h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
                A house, skyscraper, bridge, road, hospital, school, hotel, industrial plant or
                infrastructure scheme — in any country. Jurisdiction, currency, units, coordinates,
                weather/climate, regulations context and professional approval route travel with the
                project instead of borrowing another place's assumptions.
              </p>
            </div>
            <div className="p-4 sm:p-5">
              <ProjectForm
                onDone={(id) => {
                  queryClient.invalidateQueries({ queryKey: ["dashboard"] });
                  openProjectTab(id, "overview");
                }}
                onCancel={() => go({ kind: "dashboard", focus: "projects" })}
              />
            </div>
          </section>
          <aside className="app-panel h-fit">
            <div className="app-panel-head px-4 py-3">
              <p className="font-mono text-[10px] tracking-[0.2em] text-[#7fd4ec]">WHAT OPENS NEXT</p>
              <h2 className="mt-0.5 font-bold tracking-tight">Seven connected modules</h2>
            </div>
            <ul className="divide-y divide-white/8">
              {DIVISIONS.map((d) => (
                <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[#2fb6d9]/12 text-[#7fd4ec]">
                    <AppIcon name={divisionIcon(d.id)} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-tight">{d.name}</span>
                    <span className="block truncate text-xs text-[var(--dim)]">{d.tagline}</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#dcb87a]">{d.code}</span>
                </li>
              ))}
            </ul>
            <p className="border-t border-white/10 px-4 py-3 font-mono text-[9px] leading-relaxed tracking-wide text-slate-500">
              ALL COUNTRIES · ALL PROJECT TYPES · 14 STAGES · ONE RECORD
            </p>
          </aside>
        </div>
      )}

      {view.kind === "dashboard" && (
        <Dashboard
          data={dashboard.data}
          loading={dashboard.isPending}
          error={dashboard.isError}
          focus={view.focus ?? "home"}
          currentProjectId={currentProjectId}
          onOpen={(id) => openProjectTab(id, "overview")}
          onOpenTab={openProjectTab}
          onSelectProject={setCurrentProjectId}
          onCreate={() => go({ kind: "create" })}
          openConnect={() => go({ kind: "connect" })}
          isOwner={isOwner}
          onChat={() => go({ kind: "chat" })}
          onDesign={() => go({ kind: "design" })}
          onMarket={() => go({ kind: "market" })}
          onBilling={() => go({ kind: "billing" })}
          onRetry={() => void dashboard.refetch()}
        />
      )}

      {view.kind === "chat" && (
        <IntelligenceChat
          projects={projects}
          currentProjectId={currentProjectId}
          onSelectProject={setCurrentProjectId}
          onCreateProject={() => go({ kind: "create" })}
          onDesignStudio={() => go({ kind: "design" })}
          onOpenProjectTab={openProjectTab}
        />
      )}

      {view.kind === "account" && user && (
        <AccountPage user={user} onUser={setUserOverride} onSignOut={onSignOut} onBilling={() => go({ kind: "billing" })} />
      )}
      {view.kind === "account" && !user && (
        <div className="mx-auto max-w-2xl px-4 py-10">
          <section className="app-panel px-5 py-6">
            <h1 className="text-xl font-bold tracking-tight">You're in the founder workspace</h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
              Account settings belong to signed-up users. Create an account to see exactly what
              a new user gets — their own clean workspace — then sign out to return here.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => go({ kind: "billing" })}
                className="min-h-11 rounded-md bg-[#c19a5b] px-5 text-sm font-bold text-[#221806]">
                Founder billing & commercial model
              </button>
              <button type="button" onClick={() => go({ kind: "admin" })}
                className="min-h-11 rounded-md border border-white/20 px-5 text-sm font-bold">
                Administration
              </button>
              <button type="button" onClick={() => go({ kind: "auth", mode: "signup" })}
                className="min-h-11 rounded-md border border-white/20 px-5 text-sm font-bold">
                Sign up as a new user
              </button>
            </div>
          </section>
        </div>
      )}

      {view.kind === "field" && (
        <FieldMode
          projects={projects}
          currentProjectId={currentProjectId}
          onSelectProject={setCurrentProjectId}
          onCreateProject={() => go({ kind: "create" })}
          onOpenProjectTab={openProjectTab}
        />
      )}

      {view.kind === "connect" && <ConnectPage onOpenProject={(id) => openProjectTab(id, "connect")} onBilling={() => go({ kind: "billing" })} />}

      {view.kind === "admin" && (
        <AdminPage onOpenProject={(id) => openProjectTab(id, "record")} onRoadmap={() => go({ kind: "roadmap" })} />
      )}

      {view.kind === "roadmap" && <RoadmapPage onAdmin={() => go(isOwner ? { kind: "admin" } : { kind: "account" })} />}

      {view.kind === "billing" && <BillingPage isOwner={isOwner} />}
      {view.kind === "market" && <MarketPage onOpenProjectTab={openProjectTab} />}
      {view.kind === "design" && (
        <DesignStudio onOpenProject={(id) => openProjectTab(id, "studio")} />
      )}
      {view.kind === "standards" && <StandardsPage />}
      {view.kind === "integrations" && <IntegrationsPage />}

      {view.kind === "needsProject" && (
        <NeedsProject
          division={view.division}
          projects={projects}
          loading={dashboard.isPending}
          onPick={(id) => openProjectTab(id, view.division)}
          onCreate={() => go({ kind: "create" })}
        />
      )}

      {view.kind === "project" && (
        <Workspace
          key={view.id}
          projectId={view.id}
          tab={view.tab}
          onTabChange={(tab) => go({ kind: "project", id: view.id, tab })}
          onBack={() => go({ kind: "dashboard", focus: "projects" })}
          openConnect={() => go({ kind: "connect" })}
        />
      )}
      </Suspense>
    </Shell>
  );
}

/**
 * Divisions aren't free-floating tools; they work on a project's record.
 * When nothing is selected, the shell asks rather than opening an empty
 * imitation of the division.
 */
function NeedsProject({ division, projects, loading, onPick, onCreate }: {
  division: string;
  projects: { id: number; name: string; type: string; location: string; country: string }[];
  loading: boolean;
  onPick: (id: number) => void;
  onCreate: () => void;
}) {
  const d = divisionById(division);
  return (
    <div className="mx-auto max-w-4xl px-3 pb-8 pt-3 sm:px-4">
      <section className="app-panel">
        <div className="app-panel-head flex items-start gap-4 px-4 py-5 sm:px-5">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-[#2fb6d9]/40 bg-[#2fb6d9]/12 text-[#7fd4ec]">
            <AppIcon name={divisionIcon(d.id)} className="h-7 w-7" />
          </span>
          <div className="min-w-0">
            <p className="font-mono text-[10px] tracking-[0.22em] text-[#dcb87a]">{d.code} / 07 · {d.name.toUpperCase()}</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{d.name} works on a project</h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
              {d.blurb} Pick the project it should open inside — after that, every division stays
              with that project until you switch.
            </p>
          </div>
        </div>
        <div className="px-4 pb-5 sm:px-5">
      {loading ? (
        <p className="mt-8 text-[var(--dim)]">Reading your projects…</p>
      ) : projects.length === 0 ? (
        <div className="mt-8 rounded-xl border border-dashed border-[var(--border)] px-6 py-8">
          <p className="font-bold">There's no project yet</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Create one real project and every division gets something to work on — the site checks
            the plan, the model prices the BOQ, and the agents cite what's actually recorded.
          </p>
          <button type="button" onClick={onCreate}
            className="mt-4 min-h-11 rounded-lg bg-[#c19a5b] px-5 text-sm font-bold text-[#221806]">
            Create the first project
          </button>
        </div>
      ) : (
        <ul className="mt-8 space-y-2">
          {projects.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p.id)}
                className="flex w-full flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 text-left hover:border-[#c19a5b]">
                <span className="min-w-0 flex-1">
                  <span className="block font-bold tracking-tight">{p.name}</span>
                  <span className="block text-sm text-[var(--dim)]">
                    {p.type}{[p.location, p.country].filter(Boolean).length ? ` · ${[p.location, p.country].filter(Boolean).join(", ")}` : ""}
                  </span>
                </span>
                <span className="font-mono text-xs font-bold text-[#8a6a35] dark:text-[#dcb87a]">OPEN {d.name.toUpperCase()} →</span>
              </button>
            </li>
          ))}
        </ul>
      )}
        </div>
      </section>
    </div>
  );
}


/** First paint is the app itself, never a website: brand, modules, status. */
function BootSplash() {
  return (
    <div className="archsphere-app flex h-[100dvh] flex-col items-center justify-center px-6 text-center text-[var(--text)]" role="status" aria-label="Opening ARCHSPHERE">
      <div className="app-splash flex flex-col items-center">
        <BrandMark className="h-20 w-20" />
        <p className="mt-5 text-2xl font-extrabold tracking-[0.28em]">ARCHSPHERE</p>
        <p className="mt-1.5 font-mono text-[10px] tracking-[0.3em] text-[#7fd4ec]">ARCHITECTURE · ENGINEERING · CONSTRUCTION</p>
        <div className="mt-7 flex gap-1.5" aria-hidden>
          {DIVISIONS.map((d) => (
            <span key={d.id} className="h-1.5 w-8 rounded-full bg-[#2fb6d9]/70" title={d.name} />
          ))}
        </div>
        <p className="mt-4 font-mono text-[10px] tracking-[0.22em] text-slate-500">OPENING WORKSPACE…</p>
      </div>
    </div>
  );
}
