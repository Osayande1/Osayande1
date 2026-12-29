import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { ThemeChoice, ThemePref } from "./App";
import { DIVISIONS, STAGES, compactMoney, divisionById, dueLabel, fmtDate, placeLabel } from "./data";
import { FIELDS } from "./ui";
import { AppIcon, BrandMark, divisionIcon, type AppIconName } from "./AppIcons";
import { blueWhiteVars } from "./brand";
import type { AppUser } from "./Auth";

export type ShellProject = {
  id: number;
  name: string;
  type: string;
  status: string;
  location?: string;
  country?: string;
  currency?: string;
  budget?: number | null;
  currentStage?: number;
  doneStages?: number;
  openTasks?: number;
  overdueTasks?: number;
  boqTotal?: number;
  roomCount?: number;
  gfa?: number;
  documentCount?: number;
  assetCount?: number;
  health?: { score: number; rag: string };
  pendingImpacts?: number;
  validationErrors?: number;
  validationWarnings?: number;
};
export type Attention = {
  key: string; projectId: number; projectName: string; division: string;
  kind: string; title: string; date: string | null; days: number | null;
  severity: "overdue" | "soon" | "upcoming";
  /** True when the item belongs to the labelled TEST PROJECT. */
  test?: boolean;
};

export type ShellCommand = { label: string; detail: string; run: () => void };

/**
 * One-line plain description of what each division is for (Restructuring
 * Directive Phase 2). Shown in navigation — the desktop rail tooltip, the
 * command palette and the More sheet — never as a change to what the
 * division does. Route hashes and division ids are unchanged.
 */
const DIVISION_RESPONSIBILITY: Record<string, string> = {
  intelligence: "Project-wide AI and coordination.",
  site: "Land, location and conditions.",
  studio: "Architectural design, modelling and drawings.",
  engineering: "Structural, civil and MEP systems and checks.",
  build: "Cost, quantities, procurement and construction.",
  connect: "People, suppliers and marketplace.",
  twin: "The built building, assets and maintenance.",
};

/**
 * ARCHSPHERE's native application frame: slim module rail, project browser,
 * command bar, internal scrolling workspace, permanent status bar and a
 * phone tab bar. The public launch page remains a separate front door.
 */
export function Shell({
  active, viewLabel, theme, onToggleTheme, projects, currentProjectId, attention, children,
  onNavigate, onSwitchProject, onCreate, onLanding, onOpenProjectTab,
  user, isOwner, ownerAccount, onAuth, onSignOut, inWorkspace,
}: {
  active: string;
  viewLabel: string;
  theme: ThemePref;
  themeChoice: ThemeChoice;
  onToggleTheme: () => void;
  onThemeChoice: (choice: ThemeChoice) => void;
  projects: ShellProject[];
  currentProjectId: number | null;
  attention: Attention[];
  children: ReactNode;
  onNavigate: (target: string) => void;
  onSwitchProject: (id: number) => void;
  onCreate: () => void;
  onLanding: () => void;
  onOpenProjectTab: (projectId: number, tab: string) => void;
  user: AppUser | null;
  isOwner: boolean;
  /** The founder's own account record (name/email) when the owner
      identity is signed in and that account exists on this host. */
  ownerAccount: { name: string; email: string } | null;
  onAuth: (mode: "signup" | "signin") => void;
  onSignOut: () => void;
  /** True while the user is inside a project's workspace (Structure,
      Record, a division, Documents, Connected, Impact & Graph) or on the
      Workspace hub screen, so the Workspace tab — not Home — is the
      active one there. */
  inWorkspace: boolean;
}) {
  const [drawer, setDrawer] = useState(false);
  /* More sheet groups (Restructuring Directive Phase 2): WORKSPACES open
     by default, PROJECT RESOURCES and ACCOUNT AND ADMINISTRATION
     collapsed, so the sheet is no longer a 92 dvh ungrouped list. */
  const [moreOpen, setMoreOpen] = useState({ workspaces: true, resources: false, account: false });
  const toggleMore = (key: "workspaces" | "resources" | "account") =>
    setMoreOpen((v) => ({ ...v, [key]: !v[key] }));
  const [menu, setMenu] = useState<"none" | "notifications" | "help" | "profile" | "search" | "inspector">("none");
  const [focusMode, setFocusMode] = useState(false);
  const current = projects.find((p) => p.id === currentProjectId) ?? null;
  const overdue = attention.filter((a) => a.severity === "overdue").length;

  // Escape closes any open sheet/menu and returns to the screen underneath,
  // whose scroll position is untouched because overlays never move it.
  useEffect(() => {
    if (menu === "none" && !drawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setMenu("none"); setDrawer(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu, drawer]);

  const go = (target: string) => { setDrawer(false); setMenu("none"); onNavigate(target); };
  const openTab = (tab: string) => {
    setDrawer(false);
    setMenu("none");
    if (current) onOpenProjectTab(current.id, tab);
    else if (tab === "connect") go("connect");
    else go(tab);
  };

  /* Command-palette actions: searchable by name alongside records. */
  const commands: ShellCommand[] = [
    { label: "New project", detail: "Create a project in any country", run: () => { setMenu("none"); onCreate(); } },
    { label: "Home", detail: "Workspace overview, attention and next actions", run: () => go("dashboard") },
    { label: "Projects", detail: "Browse and switch projects", run: () => go("projects") },
    { label: "Workspace", detail: "Where your projects live and where you work in them", run: () => go("workspace") },
    ...DIVISIONS.map((d) => ({
      label: d.name, detail: DIVISION_RESPONSIBILITY[d.id] ?? d.tagline, run: () => go(`division:${d.id}`),
    })),
    { label: "Connected ecosystem", detail: "Timeline, decisions and risks", run: () => openTab("connected") },
    { label: "Impact & Graph", detail: "Downstream reviews and the live graph", run: () => openTab("system") },
    { label: "Field mode", detail: "Site photos, inspections and approvals", run: () => go("field") },
    { label: "Design Studio", detail: "Concept packs and PDF downloads", run: () => go("design") },
    { label: "Market intelligence", detail: "Sourced material prices and indicators", run: () => go("market") },
    { label: "Billing & plans", detail: "Subscriptions, seats, invoices and credits", run: () => go("billing") },
    { label: "Global Standards Library", detail: "Regulations by jurisdiction", run: () => go("standards") },
    { label: "Integrations", detail: "IFC/BCF and partner status", run: () => go("integrations") },
    { label: "Roadmap", detail: "What is built and what is proposed", run: () => go("roadmap") },
    { label: isOwner ? "Administration" : "Your account", detail: isOwner ? "Accounts, roles, audit and export" : "Profile, password and session", run: () => go("admin") },
    { label: "Settings", detail: "My Account, Workspace, Team and Access, Notifications, Security, Integrations, Billing, Preferences", run: () => go("settings") },
    { label: "Settings — My Account", detail: "Your name, profession, email address and sign-out", run: () => go("settings:account") },
    { label: "Settings — Workspace", detail: "Organisation, workspace identity and exporting your data", run: () => go("settings:workspace") },
    { label: "Settings — Team and Access", detail: "Project team, roles, permissions and administration", run: () => go("settings:team") },
    { label: "Settings — Notifications", detail: "Choose what reaches you, and your current notifications", run: () => go("settings:notifications") },
    { label: "Settings — Security", detail: "Password, two-factor authentication, email verification and session", run: () => go("settings:security") },
    { label: "Settings — Preferences", detail: "Appearance, accessibility, language, region, currency and units", run: () => go("settings:preferences") },
    { label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", detail: "Same saved choice as Settings", run: () => { setMenu("none"); onToggleTheme(); } },
    { label: "Launch page", detail: "The public ARCHSPHERE front door", run: () => { setMenu("none"); onLanding(); } },
  ];

  /* Phone: Ctrl/⌘K opens the search sheet; from tablet up the header
     bar search handles the shortcut itself. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" &&
          !window.matchMedia("(min-width: 768px)").matches) {
        e.preventDefault();
        setMenu("search");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="archsphere-app flex h-[100dvh] overflow-hidden text-[15px] leading-normal text-[var(--text)]" data-theme={theme}>
      <a href="#app-scroll"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-[var(--accent)] focus:px-4 focus:py-2.5 focus:font-bold focus:text-[var(--on-accent)]">
        Skip to main content
      </a>
      {/* Desktop module rail */}
      {!focusMode && (
      <aside className="on-dark relative z-20 hidden w-[68px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--ink)] pt-safe md:flex lg:w-[76px] xl:w-20"
        aria-label="ARCHSPHERE modules">
        <div className="h-[104px] shrink-0 border-b border-[var(--border)]" aria-hidden />
        <nav className="app-thin-scroll flex-1 overflow-y-auto px-0.5 py-2" aria-label="Main destinations, project resources, account and administration">
          {/* Main destinations, in the directive's order: Home,
              Projects, then the seven divisions (Intelligence first).
              Nothing removed — Workspace, resources and platform links
              follow below in their own groups. */}
          <span className="sr-only">Main destinations</span>
          <RailItem active={active === "dashboard" && !inWorkspace} icon="home" label="Home"
            fullLabel="Home — workspace overview, attention and next actions"
            onClick={() => go("dashboard")} badge={overdue || undefined} />
          <RailItem active={active === "projects"} icon="projects" label="Projects"
            fullLabel="Projects — browse and switch projects" onClick={() => go("projects")} />
          {DIVISIONS.map((d) => (
            <RailItem key={d.id} active={active === d.id} icon={divisionIcon(d.id)} label={d.name}
              fullLabel={`${d.name} — ${DIVISION_RESPONSIBILITY[d.id] ?? d.tagline}`}
              onClick={() => go(`division:${d.id}`)}
              badge={attention.filter((a) => a.division === d.id && a.severity === "overdue").length || undefined} />
          ))}
          <RailItem active={inWorkspace} icon="grid" label="Workspace"
            fullLabel="Workspace — the open project's working place" onClick={() => go("workspace")} />
          <div className="mt-4" aria-hidden />
          <span className="sr-only">Project resources</span>
          <RailItem active={active === "connected"} icon="twin" label="Connected"
            fullLabel="Connected ecosystem — timeline, decisions and risks" onClick={() => go("connected")} />
          <RailItem active={active === "system"} icon="inspector" label="Impact"
            fullLabel="Impact & Graph — downstream reviews and the live graph" onClick={() => go("system")}
            badge={current?.pendingImpacts || undefined} badgeTone="amber" />
          <RailItem active={active === "field"} icon="build" label="Field"
            fullLabel="Field mode — site photos, inspections and approvals" onClick={() => go("field")} />
          <RailItem active={active === "design"} icon="model" label="Design"
            fullLabel="Design Studio — concept packs and PDF downloads" onClick={() => go("design")} />
          <RailItem active={active === "market"} icon="inspector" label="Market"
            fullLabel="Market intelligence — sourced material prices and indicators" onClick={() => go("market")} />
          <div className="mt-4" aria-hidden />
          <span className="sr-only">Account and administration</span>
          <RailItem active={active === "settings"} icon="admin" label="Settings"
            fullLabel="Settings — My Account, Workspace, Team and Access, Notifications, Security, Integrations, Billing, Preferences"
            onClick={() => go("settings")} />
          <RailItem active={active === "billing"} icon="money" label="Billing"
            fullLabel="Billing & plans — subscriptions, seats, invoices and credits" onClick={() => go("billing")} />
          <RailItem active={active === "admin"} icon="connect" label={isOwner ? "Admin" : "Account"}
            fullLabel={isOwner ? "Administration — accounts, roles, audit and export" : "Your account — profile, password and session"}
            onClick={() => go("admin")} />
          <RailItem active={active === "standards"} icon="record" label="Standards"
            fullLabel="Global Standards Library — regulations by jurisdiction" onClick={() => go("standards")} />
          <RailItem active={active === "integrations"} icon="layers" label="Integrate"
            fullLabel="Integrations — IFC/BCF and partner status" onClick={() => go("integrations")} />
          <RailItem active={active === "roadmap"} icon="roadmap" label="Roadmap"
            fullLabel="Roadmap — what is built and what is proposed" onClick={() => go("roadmap")} />
          <RailItem active={false} icon="external" label="Launch"
            fullLabel="Launch page — the public ARCHSPHERE front door" onClick={onLanding} />
        </nav>
      </aside>
      )}

      {/* Project browser / model tree */}
      {!focusMode && (
        <aside className="relative z-10 hidden w-[238px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface-2)] pt-safe xl:flex"
          aria-label="Project browser">
          <ProjectBrowser
            current={current}
            active={active}
            onNavigate={go}
            onOpenTab={openTab}
          />
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* No backdrop-blur/filter here: either would become the containing
            block for the fixed phone sheets below and anchor them to the
            header instead of the viewport — the half-off-screen bug.
            z-40 keeps an open sheet above the phone tab bar. */}
        <header className="relative z-40 shrink-0 border-b border-[var(--border)] bg-[var(--surface)] pt-safe text-[var(--text)]">
          {/* The official logo, whole and readable, leads the header at
              every width. Phone: logo, current project (opens the
              switcher + search sheet), bell, avatar. Desktop: logo,
              breadcrumb, switcher, search, focus, the one New project
              action, bell, help, profile. */}
          <div className="flex min-h-[76px] flex-nowrap items-center gap-1.5 px-2 py-2 sm:gap-2 sm:px-3 lg:min-h-[104px] lg:px-4">
            <button type="button" onClick={() => go("dashboard")} aria-label="ARCHSPHERE home"
              className="flex shrink-0 items-center">
              <BrandMark decorative variant="compact" className="w-[104px] min-[560px]:w-[124px] md:w-[112px] lg:w-[128px] 2xl:w-[140px]" />
            </button>

            <button type="button" onClick={() => setMenu("search")}
              aria-label={current ? `Current project ${current.name}. Switch project or search` : "Switch project or search"}
              className="flex min-h-12 min-w-0 flex-1 items-center gap-1 rounded-md px-2 text-left md:hidden">
              <span className="min-w-0">
                <span className="block break-words text-[15px] font-semibold leading-tight">
                  {current ? current.name : projects.length ? "Switch project" : viewLabel}
                </span>
                <span className="hidden break-words text-xs leading-tight text-[var(--dim)] min-[480px]:block">
                  {current ? viewLabel : projects.length ? viewLabel : "No project yet"}
                </span>
              </span>
              <AppIcon name="chevron" className="h-4 w-4 shrink-0 rotate-90 text-[var(--dim)]" />
            </button>

            <div className="hidden min-w-0 shrink items-center gap-2 2xl:flex">
              <span className="break-words text-[15px] font-semibold">{viewLabel}</span>
              {current && (
                <span className="hidden items-center gap-2 xl:flex">
                  <span className="text-[var(--dim)]" aria-hidden>/</span>
                  <button type="button" onClick={() => openTab("overview")}
                    className="max-w-60 break-words text-left text-[15px] font-semibold leading-tight text-[var(--accent-soft)] hover:text-[var(--text)]">
                    {current.name}
                  </button>
                </span>
              )}
            </div>

            <label className="hidden shrink-0 md:block">
              <span className="sr-only">Switch project</span>
              <select
                aria-label="Switch project"
                value={currentProjectId ?? ""}
                onChange={(e) => { if (e.target.value) onSwitchProject(Number(e.target.value)); }}
                className="min-h-12 w-36 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 text-[15px] font-semibold text-[var(--text)] outline-none focus:border-[var(--accent)] 2xl:w-56"
              >
                <option value="">{projects.length ? "Switch project…" : "No projects yet"}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}{p.status !== "active" ? ` (${p.status.replace("_", " ")})` : ""}
                  </option>
                ))}
              </select>
            </label>

            {/* Phone search lives inside the switcher sheet above, so
                the header keeps room for the logo and project name. */}
            <span className="hidden min-[560px]:contents">
            <UniversalSearch
              variant="bar"
              commands={commands}
              onPick={(projectId, tab) => {
                setMenu("none");
                if (projectId != null) onOpenProjectTab(projectId, tab);
                else go("connect");
              }}
            />
            </span>

            <div className="relative ml-auto flex shrink-0 items-center gap-1.5">
              {/* Section 24 — tablet and desktop: the rail is collapsible
                  through focus mode from lg up (it was 2xl-only, so a
                  tablet or laptop could never reclaim the rail width).
                  Phone keeps the five-item bottom nav instead. */}
              <button type="button" onClick={() => setFocusMode((v) => !v)} aria-pressed={focusMode}
                aria-label={focusMode ? "Exit focus mode: show module rail and project browser" : "Focus mode: hide module rail and project browser"}
                title={focusMode ? "Exit focus mode" : "Focus mode"}
                className={`hidden min-h-12 min-w-12 items-center justify-center rounded-md border lg:flex ${focusMode ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--text)]"}`}>
                <AppIcon name="focus" />
              </button>
              <button type="button" onClick={onCreate} aria-label="New project" title="New project"
                className="hidden min-h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-[var(--accent)] px-3.5 text-[15px] font-bold text-[var(--on-accent)] md:flex xl:px-4">
                <AppIcon name="plus" className="h-4 w-4" />
                <span className="hidden xl:inline">New project</span>
              </button>
              <span className="hidden min-[560px]:block xl:hidden">
                <IconButton label="Inspector: details of the open project and what needs attention" active={menu === "inspector"}
                  onClick={() => setMenu(menu === "inspector" ? "none" : "inspector")}>
                  <AppIcon name="inspector" />
                </IconButton>
              </span>
              <IconButton label={`Notifications${overdue ? `, ${overdue} overdue` : ""}`}
                active={menu === "notifications"}
                onClick={() => setMenu(menu === "notifications" ? "none" : "notifications")}>
                <AppIcon name="bell" />
                {overdue > 0 && (
                  <span className="absolute -right-1 -top-1 rounded-full bg-[var(--danger)] px-1.5 py-px text-[11px] font-bold text-white">{overdue}</span>
                )}
              </IconButton>
              <span className="hidden lg:block">
                <IconButton label={theme === "dark" ? "Theme: dark. Switch to light theme" : "Theme: light. Switch to dark theme"} active={false}
                  onClick={onToggleTheme}>
                  <span aria-hidden className="text-base">{theme === "dark" ? "☾" : "☀"}</span>
                </IconButton>
              </span>
              <span className="hidden 2xl:block">
                <IconButton label="Help and professional trust" active={menu === "help"}
                  onClick={() => setMenu(menu === "help" ? "none" : "help")}>
                  <AppIcon name="help" />
                </IconButton>
              </span>
              <button type="button"
                aria-label={user || isOwner
                  ? `Signed in as ${user?.name ?? ownerAccount?.name ?? "Founder"}. Your profile and workspace`
                  : "Not signed in. Your profile and workspace"}
                aria-pressed={menu === "profile"}
                onClick={() => setMenu(menu === "profile" ? "none" : "profile")}
                className={`flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-md border-2 px-1.5 ${user || isOwner ? "border-[var(--accent)] bg-[var(--surface-2)]" : "border-[var(--border)]"}`}>
                {/* Bold, full-colour avatar with a green signed-in dot, so
                    it reads at a glance that you are signed in — the pale
                    tinted circle was too easy to miss (2026-12-28). A
                    guest gets a muted avatar and must never look signed
                    in (2026-12-23). Name and initials come from the
                    signed-in account record (the founder's own account
                    for the owner identity), never hard-coded. */}
                <span className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold tracking-wide ${user || isOwner ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-3)] text-[var(--dim)]"}`} aria-hidden>
                  {initials(user?.name ?? ownerAccount?.name ?? (isOwner ? "Founder" : "Guest"))}
                  {(user || isOwner) && (
                    <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[var(--surface)] bg-[var(--success)]" />
                  )}
                </span>
                <span className="hidden text-left leading-tight min-[1600px]:block">
                  <span className="block max-w-36 break-words text-[13px] font-semibold">{user?.name ?? ownerAccount?.name ?? (isOwner ? "Founder" : "Guest")}</span>
                  <span className="block text-[11px] text-[var(--dim)]">
                    {user ? user.profession : isOwner ? "Founder · full access" : "Not signed in"}
                  </span>
                </span>
              </button>

              {menu !== "none" && (
                <>
                  <button type="button" aria-label="Close menu" onClick={() => setMenu("none")}
                    className="fixed inset-0 z-40 cursor-default bg-black/60 sm:bg-transparent" />
                  {/* Phone: a full-width bottom sheet anchored to the
                      viewport (fixed inset-x-0), never to the header row.
                      sm and up: the usual dropdown under the buttons. */}
                  <div role="dialog" aria-modal="true"
                    style={menu === "profile" ? blueWhiteVars(theme) : undefined}
                    aria-label={menu === "notifications" ? "Notifications" : menu === "help" ? "Help and professional trust" : menu === "search" ? "Switch project and search" : menu === "inspector" ? "Inspector" : "Your profile and workspace"}
                    className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--surface)] px-4 pb-safe pt-3 text-[var(--text)] shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-[calc(100%+8px)] sm:max-h-[76dvh] sm:w-[min(92vw,24rem)] sm:rounded-lg sm:border sm:p-4">
                    <div className="mx-auto mb-2 h-1 w-12 rounded-full bg-[var(--surface-3)] sm:hidden" aria-hidden />
                    <button type="button" onClick={() => setMenu("none")}
                      aria-label={menu === "notifications" ? "Close notifications" : menu === "help" ? "Close help" : menu === "search" ? "Close switch project and search" : menu === "inspector" ? "Close inspector" : "Close profile menu"}
                      className="absolute right-3 top-3 flex min-h-12 min-w-12 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]">
                      <AppIcon name="close" />
                    </button>
                    <div className="min-w-0 break-words pb-4 sm:pb-0">
                      {menu === "search" && (
                        <SearchSheet
                          projects={projects}
                          currentProjectId={currentProjectId}
                          commands={commands}
                          onSwitchProject={(id) => { setMenu("none"); onSwitchProject(id); }}
                          onCreate={() => { setMenu("none"); onCreate(); }}
                          onPick={(projectId, tab) => {
                            setMenu("none");
                            if (projectId != null) onOpenProjectTab(projectId, tab);
                            else go("connect");
                          }}
                        />
                      )}
                      {menu === "inspector" && (
                        <InspectorPanel current={current} projects={projects} attention={attention}
                          viewLabel={viewLabel} onNavigate={go} onOpenProjectTab={onOpenProjectTab}
                          onCreate={() => { setMenu("none"); onCreate(); }} />
                      )}
                      {menu === "notifications" && (
                        <Notifications attention={attention}
                          onOpen={(id, tab) => { setMenu("none"); onOpenProjectTab(id, tab); }} />
                      )}
                      {menu === "help" && <Help onNavigate={go} />}
                      {menu === "profile" && (
                        <Profile projects={projects.length} user={user} isOwner={isOwner} ownerAccount={ownerAccount}
                          onNavigate={go} onLanding={() => { setMenu("none"); onLanding(); }}
                          onAuth={(mode) => { setMenu("none"); onAuth(mode); }}
                          onSignOut={() => { setMenu("none"); onSignOut(); }} />
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main id="app-scroll" tabIndex={-1} className="app-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {children}
        </main>

        {/* Record Live strip (Phase 4): it is hidden on workspace Home,
            where it adds nothing — Home already shows the project, and
            with no project it only says "No project selected". It stays
            on every project screen, the Projects browser, Intelligence,
            the Workspace hub and account screens, where the current
            project and stage are live information. The same status is
            always reachable from the header (project switcher) and, on
            wide screens, the inspector. */}
        {!(active === "dashboard" && !inWorkspace) && (
          <StatusBar current={current} active={active} viewLabel={viewLabel} />
        )}

        {/* Phone tab bar: exactly five — Home, Projects, Intelligence,
            Workspace, More. The seven divisions are never squeezed in
            here; they live in the project workspace and under More. */}
        <nav className="z-30 grid shrink-0 grid-cols-5 border-t border-[var(--border)] bg-[var(--surface)] px-1 pb-safe md:hidden"
          aria-label="Primary">
          <TabItem active={active === "dashboard" && !inWorkspace} icon="home" label="Home" onClick={() => go("dashboard")} badge={overdue || undefined} />
          <TabItem active={active === "projects"} icon="projects" label="Projects" onClick={() => go("projects")} />
          <TabItem active={active === "intelligence" && !inWorkspace} icon="intelligence" label="Intelligence" onClick={() => go("intelligence")} />
          <TabItem active={inWorkspace} icon="grid" label="Workspace" onClick={() => go("workspace")} />
          <TabItem active={!["dashboard", "projects", "intelligence"].includes(active) && !inWorkspace} icon="more" label="More"
            onClick={() => setDrawer(true)} />
        </nav>
      </div>

      {/* Right zone: the inspector is always present on wide screens —
          the data of the open project and what needs attention, never
          a white void. Below xl the same panel opens from the header. */}
      {!focusMode && (
        <aside className="relative z-10 hidden w-[272px] shrink-0 flex-col overflow-y-auto border-l border-[var(--border)] bg-[var(--surface-2)] px-4 pb-6 pt-safe xl:flex"
          aria-label="Inspector">
          <InspectorPanel current={current} projects={projects} attention={attention}
            viewLabel={viewLabel} onNavigate={go} onOpenProjectTab={onOpenProjectTab} onCreate={onCreate} />
        </aside>
      )}

      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="More: workspaces, project resources, account and administration">
          <button type="button" aria-label="Dismiss modules" onClick={() => setDrawer(false)} className="absolute inset-0 bg-black/68" />
          <div style={blueWhiteVars(theme)} className="absolute inset-x-0 bottom-0 max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--bg)] px-4 pb-safe pt-3 text-[var(--text)] shadow-2xl">
            <div className="mx-auto h-1 w-12 rounded-full bg-[var(--surface-3)]" aria-hidden />
            <div className="mt-3 flex items-start justify-between gap-3">
              <div className="min-w-0 break-words">
                <p className="text-xs font-semibold text-[var(--accent-soft)]">ARCHSPHERE ecosystem</p>
                <h2 className="mt-1 text-xl font-bold tracking-tight">More</h2>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  {current ? `Workspaces open inside ${current.name}. Intelligence stays on the bottom tab.` : "Workspaces, project resources, and account settings. Intelligence stays on the bottom tab."}
                </p>
              </div>
              <button type="button" onClick={() => setDrawer(false)} aria-label="Close modules"
                className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-md border border-[var(--border)]">
                <AppIcon name="close" />
              </button>
            </div>

            {/* The signed-in block stays at the top of the sheet — added
                in the 2026-12-28 Google/sign-in build, never removed. */}
            <div className="mt-4">
              <SignedInBlock user={user} isOwner={isOwner} ownerAccount={ownerAccount} projects={projects.length}
                onSignOut={() => { setDrawer(false); onSignOut(); }}
                onAuth={(mode) => { setDrawer(false); onAuth(mode); }} />
            </div>

            {/* Three collapsible groups, in the directive's order. Every
                Settings row below deep-links straight to its own Settings
                screen (settings:security etc.) — never to the generic
                Settings list (the 2026-12-29 report). Billing and
                Integrations keep their full working pages. */}
            <MoreGroup title="WORKSPACES" count={6} open={moreOpen.workspaces}
              onToggle={() => toggleMore("workspaces")}
              intro="The six working divisions — each one reads the same project record.">
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {DIVISIONS.filter((d) => d.id !== "intelligence").map((d) => {
                  const count = attention.filter((a) => a.division === d.id && a.severity === "overdue").length;
                  return (
                    <button key={d.id} type="button" onClick={() => go(`division:${d.id}`)} aria-pressed={active === d.id}
                      className={`flex min-h-16 min-w-0 items-start gap-3 rounded-lg border p-3 text-left ${active === d.id ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]" : "border-[var(--border)] bg-[var(--surface-2)]"}`}>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]">
                        <AppIcon name={divisionIcon(d.id)} />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold leading-tight"><span className="mr-1.5 font-mono text-[11px] font-bold text-[var(--accent-soft)]">{d.code}</span>{d.name}</span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-[var(--dim)]">
                          {count ? `${count} overdue` : DIVISION_RESPONSIBILITY[d.id] ?? d.tagline}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </MoreGroup>

            <MoreGroup title="PROJECT RESOURCES" count={12} open={moreOpen.resources}
              onToggle={() => toggleMore("resources")}
              intro="Everything recorded about the project — files, decisions and the live graph.">
              <div className="mt-2 grid grid-cols-1 gap-2">
                <SheetLink icon="documents" title="Documents" detail="Drawings, surveys and site files" onClick={() => openTab("documents")} />
                <SheetLink icon="studio" title="Drawings" detail="Plans, sections and the 3D model, in Studio" onClick={() => openTab("studio")} />
                <SheetLink icon="record" title="Project records" detail="Files, revisions, approvals and audit" onClick={() => openTab("record")} />
                <SheetLink icon="record" title="Revisions" detail="Every superseded version, in the project record" onClick={() => openTab("record")} />
                <SheetLink icon="record" title="Approvals" detail="Named decisions, in the project record" onClick={() => openTab("record")} />
                <SheetLink icon="twin" title="Activity" detail="Timeline, decisions and risks" onClick={() => openTab("connected")} />
                <SheetLink icon="inspector" title="Building Intelligence Graph" detail="Trail, validation and the live graph" onClick={() => openTab("system")} />
                <SheetLink icon="build" title="Field mode" detail="Site photos, inspections, tasks and approvals" onClick={() => go("field")} />
                <SheetLink icon="search" title="Search and switch project" detail="Projects, BOQ lines, documents and actions" onClick={() => { setDrawer(false); setMenu("search"); }} />
                <SheetLink icon="model" title="Design Studio" detail="Concept packs and PDF downloads" onClick={() => go("design")} />
                <SheetLink icon="inspector" title="Market intelligence" detail="Material prices & economic indicators, sourced and dated" onClick={() => go("market")} />
                <SheetLink icon="record" title="Global Standards Library" detail="Regulations by jurisdiction — recorded or unknown" onClick={() => go("standards")} />
              </div>
            </MoreGroup>

            <MoreGroup title="ACCOUNT AND ADMINISTRATION" count={isOwner ? 11 : 10} open={moreOpen.account}
              onToggle={() => toggleMore("account")}
              intro="Your account, this workspace, and the platform — shown by permission where the app gates them.">
              <div className="mt-2 grid grid-cols-1 gap-2">
                <SheetLink icon="user" title="My Account"
                  detail="Your name, profession, email address and sign-out"
                  onClick={() => go("settings:account")} />
                <SheetLink icon="building" title="Workspace" detail="Organisation, workspace identity and exporting your data" onClick={() => go("settings:workspace")} />
                <SheetLink icon="connect" title="Team and Access" detail="Project team members, roles, permissions and administration" onClick={() => go("settings:team")} />
                <SheetLink icon="layers" title="Integrations" detail="IFC/BCF, Revit, Procore, Trimble, Esri — honest status" onClick={() => go("integrations")} />
                <SheetLink icon="money" title="Billing" detail="Subscriptions, seats, invoices, credits and organisation" onClick={() => go("billing")} />
                <SheetLink icon="shield" title="Security" detail="Password, two-factor authentication, email verification and your session" onClick={() => go("settings:security")} />
                <SheetLink icon="bell" title="Notifications" detail="Choose what reaches you — and see your current notifications" onClick={() => go("settings:notifications")} />
                <SheetLink icon="palette" title="Preferences" detail="Appearance, accessibility, language, region, currency and units" onClick={() => go("settings:preferences")} />
                {isOwner && (
                  <SheetLink icon="admin" title="Administration" detail="Accounts register, access, billing records, audit and export" onClick={() => go("admin")} />
                )}
                <SheetLink icon="help" title="Help and professional trust" detail="How ARCHSPHERE is organised" onClick={() => { setDrawer(false); setMenu("help"); }} />
                <SheetLink icon="roadmap" title="Roadmap" detail="Built, proposed and integrations" onClick={() => go("roadmap")} />
              </div>
            </MoreGroup>

            <div className="mt-3 grid grid-cols-1 gap-2 pb-4 sm:grid-cols-2">
              <button type="button" onClick={() => { setDrawer(false); onCreate(); }}
                className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-[15px] font-bold text-[var(--on-accent)]">
                <AppIcon name="plus" className="h-4 w-4" /> New project
              </button>
              <button type="button" onClick={() => { setDrawer(false); onLanding(); }}
                className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-4 text-[15px] font-bold">
                <AppIcon name="external" className="h-4 w-4" /> Launch page
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RailItem({ active, icon, label, fullLabel, badge, badgeTone = "red", onClick }: {
  active: boolean; icon: AppIconName; label: string; fullLabel?: string;
  badge?: number; badgeTone?: "red" | "amber"; onClick: () => void;
}) {
  const name = fullLabel ?? label;
  return (
    <button type="button" onClick={onClick} aria-pressed={active} title={name}
      aria-label={badge ? `${name}, ${badge} ${badgeTone === "amber" ? "pending" : "overdue"}` : name}
      className={`relative flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-md px-0 py-1 text-center transition-colors ${
        active ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--text)]" : "text-[var(--dim)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"
      }`}>
      {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-[var(--accent)]" aria-hidden />}
      <span className={active ? "text-[var(--accent-soft)]" : ""}><AppIcon name={icon} className="h-5 w-5" /></span>
      <span className="max-w-full break-words px-0.5 text-center text-[11px] font-semibold leading-[1.15] tracking-[-0.01em]">{label}</span>
      {badge ? (
        <span className={`absolute right-0.5 top-0.5 rounded-full px-1.5 py-px text-[11px] font-bold leading-tight ${badgeTone === "amber" ? "bg-[color-mix(in_srgb,var(--amber)_28%,transparent)] text-[var(--warning-text)]" : "bg-[var(--danger)] text-white"}`}>{badge}</span>
      ) : null}
    </button>
  );
}

function TabItem({ active, icon, label, badge, onClick }: {
  active: boolean; icon: AppIconName; label: string; badge?: number; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1 ${active ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--text)]" : "text-[var(--dim)]"}`}>
      <span className={active ? "text-[var(--accent-soft)]" : ""}><AppIcon name={icon} className="h-6 w-6" /></span>
      <span className="text-xs font-semibold leading-tight">{label}</span>
      {active && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-[var(--accent)]" aria-hidden />}
      {badge ? <span className="absolute right-[18%] top-0.5 rounded-full bg-[var(--danger)] px-1.5 py-px text-[11px] font-bold leading-tight text-white">{badge}</span> : null}
    </button>
  );
}

/**
 * One collapsible group inside the phone More sheet (Restructuring
 * Directive Phase 2): a heading row with an item count and a chevron,
 * expanding to its links. The sheet's three groups are WORKSPACES,
 * PROJECT RESOURCES and ACCOUNT AND ADMINISTRATION, in that order.
 */
function MoreGroup({ title, count, open, onToggle, intro, children }: {
  title: string; count: number; open: boolean; onToggle: () => void; intro?: string; children: ReactNode;
}) {
  return (
    <section className="mt-4">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="flex min-h-12 w-full items-center gap-2 rounded-md px-1 text-left">
        <span className="text-xs font-bold tracking-wide text-[var(--dim)]">{title}</span>
        <span className="rounded-full bg-[var(--surface-3)] px-2 py-0.5 text-[11px] font-bold text-[var(--dim)]">{count}</span>
        <AppIcon name="chevron" className={`ml-auto h-4 w-4 shrink-0 text-[var(--dim)] transition-transform ${open ? "rotate-90" : ""}`} />
      </button>
      {open && (
        <>
          {intro && <p className="mt-1 px-1 text-[13px] leading-snug text-[var(--dim)]">{intro}</p>}
          {children}
        </>
      )}
    </section>
  );
}

function SheetLink({ icon, title, detail, onClick }: {
  icon: AppIconName; title: string; detail: string; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick}
      className="flex min-h-16 w-full min-w-0 items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-left hover:border-[var(--accent)]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]">
        <AppIcon name={icon} />
      </span>
      <span className="min-w-0 flex-1 whitespace-normal">
        <span className="block font-bold leading-tight">{title}</span>
        <span className="mt-0.5 block whitespace-normal break-words text-[13px] leading-snug text-[var(--dim)]">{detail}</span>
      </span>
    </button>
  );
}

/**
 * The left-zone project tree (xl and up): the open project's own views
 * only. Phase 7 — no repetition across the three fixed zones: the rail
 * carries the seven divisions and platform modules, the header carries
 * project switching, and the inspector carries the project's numbers.
 * This tree therefore lists neither divisions, nor projects, nor stats.
 */
function ProjectBrowser({ current, active, onNavigate, onOpenTab }: {
  current: ShellProject | null;
  active: string;
  onNavigate: (target: string) => void;
  onOpenTab: (tab: string) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-[var(--border)] px-4 py-4">
        <p className="text-xs font-semibold text-[var(--dim)]">Project browser</p>
        {current ? (
          <button type="button" onClick={() => onOpenTab("overview")} className="mt-1.5 block text-left">
            <span className="block break-words text-[17px] font-bold leading-tight tracking-tight text-[var(--text)]">{current.name}</span>
            <span className="mt-1 block text-xs leading-snug text-[var(--dim)]">
              {current.type}
              {placeLabel(current.location, current.country)
                ? ` · ${placeLabel(current.location, current.country)}` : ""}
            </span>
          </button>
        ) : (
          <>
            <p className="mt-1.5 font-bold leading-tight">No project selected</p>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
              Pick a project in the header switcher, or create one with New project.
              Every division then works on the same record.
            </p>
          </>
        )}
      </div>

      <nav className="app-thin-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-3" aria-label="Navigator: project tree">
        <p className="px-2 text-xs font-semibold text-[var(--dim)]">Navigator</p>
        <TreeItem active={active === "workspace"} icon="grid" label="Workspace" meta="Working place"
          onClick={() => onNavigate("workspace")} />
        <p className="mb-1 mt-3 px-2 text-xs font-semibold text-[var(--dim)]">Views</p>
        <TreeItem active={active === "dashboard"} icon="home" label="Structure view" meta={current ? `${current.doneStages ?? 0}/14 stages` : undefined}
          onClick={() => current ? onOpenTab("overview") : onNavigate("dashboard")} />
        <TreeItem active={active === "connected"} icon="twin" label="Connected view"
          meta="Timeline"
          onClick={() => onOpenTab("connected")} />
        <TreeItem active={active === "system"} icon="inspector" label="Impact & Graph"
          meta={current?.pendingImpacts ? `${current.pendingImpacts} pending` : "Trail"}
          alert={!!current?.pendingImpacts}
          onClick={() => onOpenTab("system")} />
        <p className="mb-1 mt-3 px-2 text-xs font-semibold text-[var(--dim)]">Drawings & model</p>
        <TreeItem active={active === "studio"} icon="studio" label="Plans & 3D model" meta={current?.roomCount ? `${current.roomCount} rooms` : "Sheets"}
          onClick={() => onNavigate("division:studio")} />
        <p className="mb-1 mt-3 px-2 text-xs font-semibold text-[var(--dim)]">Schedules & cost</p>
        <TreeItem active={active === "build"} icon="schedule" label="Programme & BOQ"
          meta={current?.boqTotal ? compactMoney(current.currency ?? "USD", current.boqTotal) : "Not priced"}
          onClick={() => onNavigate("division:build")} />
        <p className="mb-1 mt-3 px-2 text-xs font-semibold text-[var(--dim)]">Documents</p>
        <TreeItem active={false} icon="documents" label="Documents" meta={current?.documentCount ? `${current.documentCount} files` : "CDE"}
          onClick={() => onOpenTab("documents")} />
        <TreeItem active={false} icon="record" label="Project record" meta="Revisions"
          onClick={() => onOpenTab("record")} />
      </nav>

      <div className="border-t border-[var(--border)] px-4 py-3 pb-safe">
        <p className="flex items-center gap-2 text-[11px] font-semibold text-[var(--dim)]">
          <span className="app-live-dot h-2 w-2 rounded-full bg-[var(--success)]" aria-hidden />
          One record · metric · {current?.currency ?? "project currency"}
        </p>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--dim)]">
          AI guidance is not professional approval.
        </p>
      </div>
    </div>
  );
}

function TreeItem({ active, icon, label, meta, alert, onClick }: {
  active: boolean; icon: AppIconName; label: string; meta?: string; alert?: boolean; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`relative flex min-h-10 w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] ${active ? "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] font-bold text-[var(--text)]" : "text-[var(--dim)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"}`}>
      {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-[var(--accent)]" aria-hidden />}
      <span className={active ? "text-[var(--accent-soft)]" : "text-[var(--dim)]"}><AppIcon name={icon} className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0 flex-1 whitespace-normal break-words leading-tight">{label}</span>
      {meta && <span className={`max-w-[42%] shrink-0 break-words text-right text-[11px] leading-tight ${alert ? "font-bold text-[var(--danger-soft)]" : "text-[var(--dim)]"}`}>{meta}</span>}
    </button>
  );
}

/**
 * The right-zone inspector: always shows the data of what is open —
 * the current project's stage, health, model, money and what needs
 * attention — or, with no project, exactly what to do next. It is the
 * same panel in the wide-screen aside and the phone header sheet.
 */
function InspectorPanel({ current, projects, attention, viewLabel, onNavigate, onOpenProjectTab, onCreate }: {
  current: ShellProject | null;
  projects: ShellProject[];
  attention: Attention[];
  viewLabel: string;
  onNavigate: (target: string) => void;
  onOpenProjectTab: (projectId: number, tab: string) => void;
  onCreate: () => void;
}) {
  const stage = current?.currentStage != null ? STAGES[current.currentStage] : null;
  const mine = current ? attention.filter((a) => a.projectId === current.id) : attention;
  const rows: [string, string][] = current ? [
    ["Stage", stage ? `${String((current.currentStage ?? 0) + 1).padStart(2, "0")} ${stage.name}` : "—"],
    ["Health", current.health ? `${current.health.score} / 100` : "—"],
    ["Open tasks", String(current.openTasks ?? 0)],
    ["Overdue", String(current.overdueTasks ?? 0)],
    ["Model", current.roomCount ? `${current.roomCount} rooms${current.gfa ? ` · ${Math.round(current.gfa)} m²` : ""}` : "No rooms yet"],
    ["BOQ", current.boqTotal ? compactMoney(current.currency ?? "USD", current.boqTotal) : "Not priced"],
    ["Budget", current.budget ? compactMoney(current.currency ?? "USD", current.budget) : "Not set"],
    ["Documents", String(current.documentCount ?? 0)],
    ["Assets", String(current.assetCount ?? 0)],
    ["Pending reviews", String(current.pendingImpacts ?? 0)],
  ] : [];
  return (
    <div className="pt-3">
      <p className="text-xs font-semibold text-[var(--dim)]">Inspector</p>
      <h2 className="mt-1 break-words text-[17px] font-bold leading-tight tracking-tight">
        {current ? current.name : "No project open"}
      </h2>
      <p className="mt-0.5 text-[13px] leading-snug text-[var(--dim)]">
        {current
          ? `${current.type}${placeLabel(current.location, current.country) ? ` · ${placeLabel(current.location, current.country)}` : ""} · viewing ${viewLabel}`
          : `Viewing ${viewLabel}. Open a project and its live data sits here — stage, health, model, money and what needs you.`}
      </p>
      {current ? (
        <>
          <dl className="mt-3 divide-y divide-[var(--border)] rounded-md border border-[var(--border)] bg-[var(--surface)] px-3">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-[13px] text-[var(--dim)]">{label}</dt>
                <dd className={`text-right text-[13px] font-bold tabular-nums ${label === "Overdue" && (current.overdueTasks ?? 0) > 0 ? "text-[var(--danger-soft)]" : ""}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <div className="mt-3 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-4">
          <p className="text-sm font-bold">{projects.length ? "Pick a project to inspect it here" : "No projects yet — create your first project"}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {projects.length
              ? "Switch project above, or open Workspace — the inspector then follows that project everywhere."
              : "Name, type and location only — under a minute. Its structure, divisions and inspector data are created automatically."}
          </p>
          <button type="button" onClick={projects.length ? () => onNavigate("workspace") : onCreate}
            className="mt-3 flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
            {projects.length ? "Open Workspace →" : "Create your first project →"}
          </button>
        </div>
      )}

      <p className="mb-1 mt-5 text-xs font-semibold text-[var(--dim)]">
        {current ? "Needs attention in this project" : "Needs attention"}
      </p>
      {mine.length === 0 ? (
        <p className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-[13px] leading-relaxed text-[var(--dim)]">
          Nothing overdue or due soon{current ? " in this project" : ""}. New deadlines and approvals will appear here with their owner.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)] bg-[var(--surface)] px-3">
          {mine.slice(0, 5).map((a) => (
            <li key={a.key}>
              <button type="button" onClick={() => a.projectId > 0 ? onOpenProjectTab(a.projectId, a.division) : onNavigate("billing")}
                className="flex w-full flex-wrap items-baseline gap-x-2 py-2.5 text-left">
                <span className={`font-mono text-[11px] font-bold ${a.severity === "overdue" ? "text-[var(--danger-soft)]" : "text-[var(--warning-text)]"}`}>
                  {a.days != null ? dueLabel(a.days) : "Waiting for review"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[13px] font-semibold leading-snug">{a.title}</span>
                  <span className="block text-xs text-[var(--dim)]">{a.projectName} · {DIVISIONS.some((d) => d.id === a.division) ? divisionById(a.division).name : a.division}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-[11px] leading-relaxed text-[var(--dim)]">
        One shared record across every division. AI guidance is not professional approval.
      </p>
    </div>
  );
}

function StatusBar({ current, active, viewLabel }: {
  current: ShellProject | null; active: string; viewLabel: string;
}) {
  const stage = current?.currentStage != null ? STAGES[current.currentStage] : null;
  const moduleName = DIVISIONS.some((d) => d.id === active) ? divisionById(active).name : viewLabel;
  return (
    <footer className="z-20 flex min-h-7 shrink-0 flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 text-xs leading-tight text-[var(--dim)] sm:gap-x-3 sm:px-4"
      aria-label="Workspace status">
      <span className="flex shrink-0 items-center gap-1.5 font-bold tracking-wide text-[var(--success)]">
        <span className="app-live-dot h-1.5 w-1.5 rounded-full bg-[var(--success)]" aria-hidden />Record live</span>
      <span className="hidden shrink-0 font-semibold text-[var(--text)] sm:inline">{moduleName}</span>
      <span className="min-w-0 flex-1 break-words">
        {current
          ? `${current.name}${stage ? ` · ${String((current.currentStage ?? 0) + 1).padStart(2, "0")} ${stage.name}` : ""}`
          : "No project selected"}
      </span>
      <span className="hidden shrink-0 md:inline">AI guidance is not professional approval</span>
    </footer>
  );
}

function IconButton({ label, active, onClick, children }: {
  label: string; active: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <button type="button" aria-label={label} aria-pressed={active} onClick={onClick}
      className={`relative flex min-h-12 min-w-12 items-center justify-center rounded-md border ${active ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--text)]"}`}>
      {children}
    </button>
  );
}

function SearchSheet({ projects, currentProjectId, commands, onSwitchProject, onCreate, onPick }: {
  projects: ShellProject[];
  currentProjectId: number | null;
  commands: ShellCommand[];
  onSwitchProject: (id: number) => void;
  onCreate: () => void;
  onPick: (projectId: number | null, tab: string) => void;
}) {
  return (
    <div>
      <h2 className="pr-14 text-lg font-bold tracking-tight">Switch project & search</h2>
      <label className="mt-3 block">
        <span className="text-sm font-semibold">Project</span>
        <select
          aria-label="Switch project"
          value={currentProjectId ?? ""}
          onChange={(e) => { if (e.target.value) onSwitchProject(Number(e.target.value)); }}
          className="mt-1.5 min-h-12 w-full break-words rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 text-base font-semibold text-[var(--text)] outline-none focus:border-[var(--accent)]"
        >
          <option value="">{projects.length ? "Switch project…" : "No projects yet"}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}{p.status !== "active" ? ` (${p.status.replace("_", " ")})` : ""}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={onCreate}
        className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-4 text-[15px] font-bold text-[var(--on-accent)]">
        <AppIcon name="plus" className="h-4 w-4" /> New project
      </button>
      <div className="mt-4">
        <UniversalSearch variant="sheet" commands={commands} onPick={onPick} />
      </div>
    </div>
  );
}

/**
 * Command palette (Ctrl/⌘K on desktop, search sheet on phone): records
 * from the server — projects, BOQ lines, documents and the rest of the
 * workspace — plus shell actions, all searchable by name.
 */
function UniversalSearch({ variant, commands, onPick }: {
  variant: "bar" | "sheet";
  commands: ShellCommand[];
  onPick: (projectId: number | null, tab: string) => void;
}) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(variant === "sheet");
  const [kind, setKind] = useState("All");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 220);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    if (variant !== "bar") return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" &&
          window.matchMedia("(min-width: 768px)").matches) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setOpen(true);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [variant]);

  const results = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api.searchWorkspace({ query: debounced }),
    enabled: debounced.length >= 2,
  });

  const needle = q.trim().toLowerCase();
  const matchedCommands = commands
    .filter((c) => !needle || c.label.toLowerCase().includes(needle) || c.detail.toLowerCase().includes(needle))
    .slice(0, needle ? 8 : 6);
  const showPanel = open && (variant === "sheet" || needle.length >= 1);
  const recordResults = results.data?.results ?? [];
  const kinds = ["All", ...new Set(recordResults.map((r) => r.kind.split(" · ")[0]!))];

  const panelBody = (
    <>
      {matchedCommands.length > 0 && (
        <>
          <p className="px-3 pb-1 pt-2 text-xs font-semibold text-[var(--dim)]">Actions</p>
          <ul>
            {matchedCommands.map((c) => (
              <li key={c.label}>
                <button type="button"
                  onClick={() => { setOpen(false); setQ(""); c.run(); }}
                  className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-[var(--surface-3)]">
                  <span className="w-20 shrink-0 text-xs font-bold text-[var(--accent-soft)] sm:w-24">Action</span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[15px] font-semibold leading-snug">{c.label}</span>
                    <span className="block break-words text-[13px] leading-snug text-[var(--dim)]">{c.detail}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {debounced.length >= 2 && (
        <>
          <p className="px-3 pb-1 pt-3 text-xs font-semibold text-[var(--dim)]">
            Projects, BOQ lines, documents & records
          </p>
          {results.isPending && <p className="px-3 py-3 text-[15px] text-[var(--dim)]">Searching the workspace…</p>}
          {results.isError && <p className="px-3 py-3 text-[15px] text-[var(--danger-soft)]">Search couldn't run. Try again in a moment.</p>}
          {results.data && recordResults.length === 0 && (
            <p className="px-3 py-3 text-[15px] leading-relaxed text-[var(--dim)]">
              No records match “{debounced}”. Search covers what's actually recorded — projects,
              BOQ lines, documents, tasks, notes, revisions, approvals, issues, rooms, elements,
              assets, quotations, firms and priced materials.
            </p>
          )}
          {recordResults.length > 0 && (
            <div className="flex flex-wrap gap-1.5 px-2 pb-2" role="group" aria-label="Filter results by kind">
              {kinds.map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
                  className={`min-h-11 rounded-full px-3.5 text-[13px] font-bold ${kind === k
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border border-[var(--border)] text-[var(--dim)] hover:border-[var(--accent)]"}`}>
                  {k}
                </button>
              ))}
            </div>
          )}
          {recordResults.length > 0 && kind !== "All" &&
            !recordResults.some((r) => r.kind.split(" · ")[0] === kind) && (
            <p className="px-3 py-3 text-[15px] text-[var(--dim)]">
              No {kind.toLowerCase()} results for “{debounced}” — tap All to see everything.
            </p>
          )}
          <ul>
            {recordResults
              .filter((r) => kind === "All" || r.kind.split(" · ")[0] === kind)
              .map((r) => (
              <li key={r.key}>
                <button type="button"
                  onClick={() => { setOpen(false); setQ(""); onPick(r.projectId, r.tab); }}
                  className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 py-2 text-left hover:bg-[var(--surface-3)]">
                  <span className="w-20 shrink-0 break-words text-xs font-bold text-[var(--accent-soft)] sm:w-24">{r.kind}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[15px] font-medium leading-snug">{r.title}</span>
                    <span className="block break-words text-[13px] leading-snug text-[var(--dim)]">{r.detail}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {needle.length === 1 && (
        <p className="px-3 py-3 text-[15px] text-[var(--dim)]">Keep typing to search projects, BOQ lines and documents.</p>
      )}
    </>
  );

  return (
    <div className={variant === "bar" ? "relative hidden min-w-[140px] flex-1 md:block lg:max-w-md" : "relative min-w-0"}>
      <span className="pointer-events-none absolute left-3 top-6 -translate-y-1/2 text-[var(--dim)]">
        <AppIcon name="search" className="h-[18px] w-[18px]" />
      </span>
      <input
        ref={inputRef}
        aria-label="Search projects, BOQ lines, documents and actions"
        value={q}
        onChange={(e) => { setQ(e.target.value); setKind("All"); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder="Search…"
        title="Search the whole ecosystem (Ctrl K)"
        className="min-h-12 w-full rounded-md border border-[var(--border)] bg-[var(--surface-2)] pl-10 pr-14 text-base text-[var(--text)] placeholder:text-[var(--dim)] outline-none focus:border-[var(--accent)] lg:text-[15px]"
        {...FIELDS.searchWorkspace.query} required={false}
      />
      {variant === "bar" && (
        <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--dim)]" aria-hidden>⌘K</kbd>
      )}
      {showPanel && variant === "sheet" && (
        <div role="dialog" aria-label="Search results" className="mt-2 min-w-0 break-words">
          {panelBody}
        </div>
      )}
      {showPanel && variant === "bar" && (
        <>
          <button type="button" aria-label="Dismiss search results" onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 cursor-default bg-transparent" />
          <div role="dialog" aria-label="Search results"
            className="absolute right-0 top-[calc(100%+8px)] z-50 max-h-[70dvh] w-[min(430px,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] p-2 text-[var(--text)] shadow-2xl">
            <div className="min-w-0 break-words">{panelBody}</div>
          </div>
        </>
      )}
    </div>
  );
}

function Notifications({ attention, onOpen }: {
  attention: Attention[]; onOpen: (id: number, tab: string) => void;
}) {
  return (
    <div>
      <h2 className="pr-14 text-lg font-bold tracking-tight">Notifications</h2>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
        Dated work across every project — tasks, programme finishes, materials needed, servicing,
        warranties, downstream reviews and invoices coming due. Control each kind in
        Settings → Notifications. Nothing here is invented; an empty list means nothing
        is dated or pending. A downstream review waits for a named person, it is
        never &quot;overdue&quot;.
      </p>
      {attention.length === 0 ? (
        <p className="mt-4 rounded-md bg-[var(--surface-3)] px-4 py-3 text-sm text-[var(--dim)]">
          Nothing needs attention in the next 30 days.
        </p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {attention.slice(0, 15).map((a) => (
            <li key={a.key}>
              <button type="button" onClick={() => onOpen(a.projectId, a.kind === "Downstream review pending" ? "system" : a.division)}
                className={`w-full rounded-md border px-3 py-2.5 text-left ${a.severity === "overdue" ? "border-[color-mix(in_srgb,var(--danger)_50%,transparent)] bg-[color-mix(in_srgb,var(--danger)_7%,transparent)]" : "border-[var(--border)] bg-[var(--surface-3)]"}`}>
                <span className={`text-xs font-bold ${a.severity === "overdue" ? "text-[var(--danger-soft)]" : "text-[var(--accent-soft)]"}`}>
                  {a.kind}{a.test ? " · TEST" : ""} · {a.date ? `${fmtDate(a.date)} · ${dueLabel(a.days ?? 0)}` : "waiting for review — no due date"}
                </span>
                <span className="block break-words text-sm font-medium leading-snug">{a.title}</span>
                <span className="block break-words text-xs text-[var(--dim)]">{a.projectName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Help({ onNavigate }: { onNavigate: (t: string) => void }) {
  const principles: [string, string][] = [
    ["AI proposes, people approve", "Agents separate facts, assumptions and estimates, cite the records they used, and state their uncertainty. Safety-critical answers are flagged for a qualified professional, and no AI output is ever certified engineering or regulatory approval."],
    ["Your data stays yours", "The workspace is private on the server, not just hidden in the interface — other accounts cannot reach your projects, documents or billing."],
    ["Everything important is traced", "Revisions supersede rather than overwrite, approvals name the person who decided, and the audit log records who did what, when."],
    ["Country-aware, never assumed", "Setbacks, codes, costs and materials belong to a jurisdiction, a source and a date. Where data is missing, ARCHSPHERE says so instead of fabricating it."],
  ];
  return (
    <div>
      <h2 className="pr-14 text-lg font-bold tracking-tight">How ARCHSPHERE is organised</h2>
      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
        One project foundation, seven divisions. Pick a project in the command bar, then move
        through Intelligence, Site, Studio, Engineering, Build, Connect and Twin — each one reads
        what the others recorded, so the model prices the BOQ and the site checks the plan.
      </p>
      <h3 className="mt-5 text-sm font-bold">Professional trust</h3>
      <dl className="mt-2 space-y-3">
        {principles.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm font-bold">{k}</dt>
            <dd className="text-sm leading-relaxed text-[var(--dim)]">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={() => onNavigate("roadmap")} className="min-h-12 rounded-md border border-[var(--border)] px-3.5 text-[15px] font-semibold">
          What's built, what's proposed
        </button>
      </div>
    </div>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "A";
}

/**
 * The signed-in identity, shown boldly at the top of the Account &
 * settings sheet and the More menu: full-colour avatar with a green
 * signed-in dot, "Signed in as [name]" in bold, the account's own email
 * underneath, and a working Sign out. Name and email come from the
 * signed-in account record; the verified founder (no password account)
 * is named as the founder, as elsewhere in the shell. A guest is told
 * plainly they are not signed in, with Sign in / Sign up actions.
 */
function SignedInBlock({ user, isOwner, ownerAccount, projects, onSignOut, onAuth }: {
  user: AppUser | null; isOwner: boolean;
  ownerAccount: { name: string; email: string } | null; projects: number;
  onSignOut: () => void; onAuth: (mode: "signup" | "signin") => void;
}) {
  const signedIn = Boolean(user) || isOwner;
  /* Name, email and initials from the signed-in account record — the
     account holder's own record, or the founder's own account record
     for the owner identity. With no account record on this host the
     owner is simply "Founder"; no name or email is hard-coded. */
  const name = user?.name ?? ownerAccount?.name ?? (isOwner ? "Founder" : "Guest");
  const email = user?.email ?? ownerAccount?.email ?? null;
  return (
    <section aria-label={signedIn ? `Signed in as ${name}` : "Not signed in"}
      className="rounded-lg border-2 border-[var(--accent)] bg-[var(--surface-2)] p-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-base font-extrabold tracking-wide ${signedIn ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-3)] text-[var(--dim)]"}`} aria-hidden>
          {initials(name)}
          {signedIn && (
            <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-2 border-[var(--surface-2)] bg-[var(--success)]" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-[13px] font-extrabold leading-tight ${signedIn ? "text-[var(--success)]" : "text-[var(--danger-soft)]"}`}>
            {signedIn ? "● Signed in" : "Not signed in"}
          </p>
          <h2 className="mt-0.5 break-words text-lg font-extrabold leading-tight tracking-tight text-[var(--text)]">
            {signedIn ? `Signed in as ${name}` : "You are not signed in"}
          </h2>
          {email && (
            <p className="mt-0.5 break-all text-sm font-semibold leading-snug text-[var(--dim)]">{email}</p>
          )}
          <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--dim)]">
            {user
              ? `${user.profession} · ${projects} project${projects === 1 ? "" : "s"}`
              : isOwner
                ? `Founder · full access · ${projects} project${projects === 1 ? "" : "s"}`
                : "Sign in to reach your projects."}
          </p>
        </div>
      </div>
      {signedIn ? (
        <button type="button" onClick={onSignOut}
          className="mt-3 flex min-h-12 w-full items-center justify-center rounded-md border border-[color-mix(in_srgb,var(--danger)_55%,transparent)] bg-[var(--surface)] px-4 text-[15px] font-extrabold text-[var(--danger-soft)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)]">
          Sign out
        </button>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onAuth("signin")}
            className="flex min-h-12 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-[15px] font-bold text-[var(--text)]">
            Sign in
          </button>
          <button type="button" onClick={() => onAuth("signup")}
            className="flex min-h-12 items-center justify-center rounded-md bg-[var(--accent)] px-4 text-[15px] font-extrabold text-[var(--on-accent)]">
            Sign up
          </button>
        </div>
      )}
    </section>
  );
}

function Profile({ projects, user, isOwner, ownerAccount, onNavigate, onLanding, onAuth, onSignOut }: {
  projects: number; user: AppUser | null; isOwner: boolean;
  ownerAccount: { name: string; email: string } | null;
  onNavigate: (t: string) => void; onLanding: () => void;
  onAuth: (mode: "signup" | "signin") => void; onSignOut: () => void;
}) {
  return (
    <div>
      {/* Bold signed-in block at the very top of the sheet: full-colour
          avatar, "Signed in as …" and the account email, with Sign out
          right there — never buried at the bottom (2026-12-28). */}
      <SignedInBlock user={user} isOwner={isOwner} ownerAccount={ownerAccount} projects={projects}
        onSignOut={onSignOut} onAuth={onAuth} />
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
        {user
          ? "This workspace is yours alone — separated on the server from the founder's workspace and from every other account. Your projects, directory and Intelligence conversations stay private to you."
          : isOwner
            ? "You're in the founder workspace. Signed-up users each get their own clean workspace, separated on the server from yours — Administration shows the account register as people join."
            : "You are not signed in, so no workspace is open. Sign in to reach your projects and Intelligence conversations."}
      </p>
      <p className="mt-4 text-xs font-bold text-[var(--dim)]">Account &amp; settings</p>
      <div className="mt-2 grid gap-1.5">
        {([
          ["admin", "Settings — all categories", "Every setting, in one list", "settings"],
          ["user", "My Account", "Your name, profession, email address and sign-out", "settings:account"],
          ["building", "Workspace", "Organisation, workspace identity and exporting your data", "settings:workspace"],
          ["connect", "Team and Access", "Project team members, roles, permissions and administration", "settings:team"],
          ["bell", "Notifications", "Choose what reaches you — and see your current notifications", "settings:notifications"],
          ["shield", "Security", "Password, two-factor authentication, email verification and your session", "settings:security"],
          ["layers", "Integrations", "Google and Apple sign-in, and the tools ARCHSPHERE connects to", "integrations"],
          ["money", "Billing", "Your plan, usage, invoices and credits", "billing"],
          ["palette", "Preferences", "Appearance, accessibility, language, region, currency and units", "settings:preferences"],
          ...(isOwner
            ? [["admin", "Administration", "Accounts register, access, billing records, audit and export", "admin"] as [AppIconName, string, string, string]]
            : []),
        ] as [AppIconName, string, string, string][]).map(([icon, title, detail, target]) => (
          <SheetLink key={target} icon={icon} title={title} detail={detail}
            onClick={() => onNavigate(target)} />
        ))}
      </div>
      <p className="mt-4 text-xs font-bold text-[var(--dim)]">Platform</p>
      <div className="mt-2 grid gap-1.5">
        {([
          ["intelligence", "Intelligence chat", "Ask the agents, with or without a project", "intelligence"],
          ["model", "Design Studio", "Concept packs and PDF downloads", "design"],
          ["inspector", "Market intelligence", "Prices and economic indicators, sourced and dated", "market"],
          ["roadmap", "Roadmap", "What is built and what is proposed, honestly staged", "roadmap"],
        ] as [AppIconName, string, string, string][]).map(([icon, title, detail, target]) => (
          <SheetLink key={target} icon={icon} title={title} detail={detail}
            onClick={() => onNavigate(target)} />
        ))}
        <button type="button" onClick={onLanding}
          className="min-h-12 rounded-md border border-[var(--border)] px-3.5 text-left text-[15px] font-semibold hover:border-[var(--accent)]">
          View the public launch page ↗
        </button>
        {/* Sign out lives in the signed-in block at the top of this
            sheet. A guest gets Sign in / Sign up here instead. */}
        {!user && !isOwner && (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            <button type="button" onClick={() => onAuth("signin")}
              className="min-h-12 rounded-md border border-[var(--border)] px-3.5 text-[15px] font-semibold hover:border-[var(--accent)]">
              Sign in
            </button>
            <button type="button" onClick={() => onAuth("signup")}
              className="min-h-12 rounded-md bg-[var(--accent)] px-3.5 text-[15px] font-bold text-[var(--on-accent)] hover:bg-[var(--accent)]">
              Sign up
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
