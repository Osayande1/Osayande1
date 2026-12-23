import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { ThemeChoice, ThemePref } from "./App";
import { DIVISIONS, STAGES, compactMoney, divisionById, dueLabel, fmtDate } from "./data";
import { FIELDS } from "./ui";
import { AppIcon, BrandMark, divisionIcon, type AppIconName } from "./AppIcons";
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
  kind: string; title: string; date: string; days: number;
  severity: "overdue" | "soon" | "upcoming";
};

export type ShellCommand = { label: string; detail: string; run: () => void };

/**
 * ARCHSPHERE's native application frame: slim module rail, project browser,
 * command bar, internal scrolling workspace, permanent status bar and a
 * phone tab bar. The public launch page remains a separate front door.
 */
export function Shell({
  active, viewLabel, theme, themeChoice, onToggleTheme, onThemeChoice, projects, currentProjectId, attention, children,
  onNavigate, onSwitchProject, onCreate, onLanding, onOpenProjectTab,
  user, isOwner, onAuth, onSignOut,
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
  onAuth: (mode: "signup" | "signin") => void;
  onSignOut: () => void;
}) {
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState<"none" | "notifications" | "help" | "profile" | "search">("none");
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
    { label: "Home", detail: "Command Centre and project health", run: () => go("dashboard") },
    { label: "Projects", detail: "Browse and switch projects", run: () => go("projects") },
    ...DIVISIONS.map((d) => ({
      label: d.name, detail: d.tagline, run: () => go(d.id),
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
    { label: "Settings", detail: "Appearance, account, notifications, language, security, billing", run: () => go("settings") },
    { label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", detail: "Same saved choice as Settings", run: () => { setMenu("none"); onToggleTheme(); } },
    { label: "Launch page", detail: "The public ARCHSPHERE front door", run: () => { setMenu("none"); onLanding(); } },
  ];

  /* Phone/tablet: Ctrl/⌘K opens the search sheet (the bar search is
     desktop-only); on desktop the bar input handles the shortcut. */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" &&
          !window.matchMedia("(min-width: 1024px)").matches) {
        e.preventDefault();
        setMenu("search");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="archsphere-app flex h-[100dvh] overflow-hidden text-[15px] leading-normal text-[var(--text)]" data-theme={theme}>
      {/* Desktop module rail */}
      {!focusMode && (
      <aside className="relative z-20 hidden w-[76px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface-2)] pt-safe lg:flex xl:w-20"
        aria-label="ARCHSPHERE modules">
        <button type="button" onClick={() => go("dashboard")} aria-label="ARCHSPHERE home"
          className="flex h-14 shrink-0 items-center justify-center border-b border-[var(--border)]">
          <BrandMark className="h-8 w-8" />
        </button>
        <nav className="app-thin-scroll flex-1 overflow-y-auto px-0.5 py-2" aria-label="Personal, project, organisation and platform">
          <span className="sr-only">Personal</span>
          <RailItem active={active === "dashboard"} icon="home" label="Home" onClick={() => go("dashboard")} badge={overdue || undefined} />
          <RailItem active={active === "projects"} icon="projects" label="Projects" onClick={() => go("projects")} />
          <div className="mt-4" aria-hidden />
          <span className="sr-only">Project divisions</span>
          {DIVISIONS.map((d) => (
            <RailItem key={d.id} active={active === d.id} icon={divisionIcon(d.id)} label={d.name}
              onClick={() => go(d.id)}
              badge={attention.filter((a) => a.division === d.id && a.severity === "overdue").length || undefined} />
          ))}
          <div className="mt-4" aria-hidden />
          <RailItem active={active === "connected"} icon="twin" label="Connected" onClick={() => go("connected")} />
          <RailItem active={active === "system"} icon="inspector" label="Impact" onClick={() => go("system")}
            badge={current?.pendingImpacts || undefined} badgeTone="amber" />
          <RailItem active={active === "field"} icon="build" label="Field" onClick={() => go("field")} />
          <div className="mt-4" aria-hidden />
          <span className="sr-only">Your workspace and organisation</span>
          <RailItem active={active === "design"} icon="model" label="Design" onClick={() => go("design")} />
          <RailItem active={active === "market"} icon="inspector" label="Market" onClick={() => go("market")} />
          <RailItem active={active === "billing"} icon="money" label="Billing" onClick={() => go("billing")} />
          <div className="mt-4" aria-hidden />
          <span className="sr-only">Platform</span>
          <RailItem active={active === "standards"} icon="record" label="Standards" onClick={() => go("standards")} />
          <RailItem active={active === "integrations"} icon="layers" label="Integrate" onClick={() => go("integrations")} />
          <RailItem active={active === "roadmap"} icon="roadmap" label="Roadmap" onClick={() => go("roadmap")} />
          <RailItem active={active === "settings"} icon="admin" label="Settings" onClick={() => go("settings")} />
          <RailItem active={active === "admin"} icon="connect" label={isOwner ? "Admin" : "Account"} fullLabel={isOwner ? "Administration" : "Your account"} onClick={() => go("admin")} />
          <RailItem active={false} icon="external" label="Launch" onClick={onLanding} />
        </nav>
      </aside>
      )}

      {/* Project browser / model tree */}
      {!focusMode && (
        <aside className="relative z-10 hidden w-[254px] shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface-2)] pt-safe 2xl:flex"
          aria-label="Project browser">
          <ProjectBrowser
            projects={projects}
            current={current}
            active={active}
            attention={attention}
            onNavigate={go}
            onOpenTab={openTab}
            onSwitchProject={onSwitchProject}
            onCreate={onCreate}
          />
        </aside>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* No backdrop-blur/filter here: either would become the containing
            block for the fixed phone sheets below and anchor them to the
            header instead of the viewport — the half-off-screen bug.
            z-40 keeps an open sheet above the phone tab bar. */}
        <header className="relative z-40 shrink-0 border-b border-[var(--border)] bg-[var(--surface)] pt-safe text-[var(--text)]">
          {/* One 56px row at every width. Phone: wordmark, current
              project (opens the switcher + search sheet), bell, avatar.
              Desktop: brand, breadcrumb, switcher, search, focus, the
              one teal New project action, bell, help, profile. */}
          <div className="flex h-14 flex-nowrap items-center gap-1.5 px-2 sm:gap-2 sm:px-3 lg:px-4">
            <button type="button" onClick={() => go("dashboard")} aria-label="ARCHSPHERE home"
              className="flex min-h-12 shrink-0 items-center gap-2 lg:hidden">
              <BrandMark className="h-8 w-8" />
              <span className="hidden text-[13px] font-extrabold tracking-[0.14em] min-[560px]:block">ARCHSPHERE</span>
            </button>

            <button type="button" onClick={() => setMenu("search")}
              aria-label={current ? `Current project ${current.name}. Switch project or search` : "Switch project or search"}
              className="flex min-h-12 min-w-0 flex-1 items-center gap-1 rounded-md px-2 text-left lg:hidden">
              <span className="min-w-0">
                <span className="block break-words text-[14px] font-semibold leading-tight">
                  {current ? current.name : projects.length ? "Switch project" : viewLabel}
                </span>
                <span className="block break-words text-xs leading-tight text-[var(--dim)]">
                  {current ? viewLabel : projects.length ? viewLabel : "No project yet"}
                </span>
              </span>
              <AppIcon name="chevron" className="h-4 w-4 shrink-0 rotate-90 text-[var(--dim)]" />
            </button>

            <div className="hidden min-w-0 shrink items-center gap-2 lg:flex">
              <span className="text-[13px] font-extrabold tracking-[0.14em]">ARCHSPHERE</span>
              <span className="text-[var(--dim)]" aria-hidden>/</span>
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

            <label className="hidden shrink-0 lg:block">
              <span className="sr-only">Switch project</span>
              <select
                aria-label="Switch project"
                value={currentProjectId ?? ""}
                onChange={(e) => { if (e.target.value) onSwitchProject(Number(e.target.value)); }}
                className="min-h-12 w-48 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 text-[15px] font-semibold text-[var(--text)] outline-none focus:border-[var(--accent)] xl:w-56"
              >
                <option value="">{projects.length ? "Switch project…" : "No projects yet"}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}{p.status !== "active" ? ` (${p.status.replace("_", " ")})` : ""}
                  </option>
                ))}
              </select>
            </label>

            <UniversalSearch
              variant="bar"
              commands={commands}
              onPick={(projectId, tab) => {
                setMenu("none");
                if (projectId != null) onOpenProjectTab(projectId, tab);
                else go("connect");
              }}
            />

            <div className="relative ml-auto flex shrink-0 items-center gap-1.5">
              <button type="button" onClick={() => setFocusMode((v) => !v)} aria-pressed={focusMode}
                aria-label={focusMode ? "Exit focus mode: show module rail and project browser" : "Focus mode: hide module rail and project browser"}
                title={focusMode ? "Exit focus mode" : "Focus mode"}
                className={`hidden min-h-12 min-w-12 items-center justify-center rounded-md border xl:flex ${focusMode ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--text)]"}`}>
                <AppIcon name="focus" />
              </button>
              <button type="button" onClick={onCreate}
                className="hidden min-h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-md bg-[var(--accent)] px-3.5 text-[15px] font-bold text-[var(--on-accent)] lg:flex xl:px-4">
                <AppIcon name="plus" className="h-4 w-4" /> New project
              </button>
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
              <span className="hidden xl:block">
                <IconButton label="Help and professional trust" active={menu === "help"}
                  onClick={() => setMenu(menu === "help" ? "none" : "help")}>
                  <AppIcon name="help" />
                </IconButton>
              </span>
              <button type="button" aria-label="Your profile and workspace" aria-pressed={menu === "profile"}
                onClick={() => setMenu(menu === "profile" ? "none" : "profile")}
                className={`flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-md border px-1.5 ${menu === "profile" ? "border-[var(--accent)]" : "border-[var(--border)]"}`}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-[12px] font-bold text-[var(--accent-soft)]" aria-hidden>
                  {/* Only the verified founder wears the founder's name.
                      A guest must never look signed in (2026-12-23). */}
                  {initials(user?.name ?? (isOwner ? "Fatai Ogianalu" : "Guest"))}
                </span>
                <span className="hidden text-left leading-tight xl:block">
                  <span className="block max-w-36 break-words text-[13px] font-semibold">{user?.name ?? (isOwner ? "Fatai Ogianalu" : "Guest")}</span>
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
                    aria-label={menu === "notifications" ? "Notifications" : menu === "help" ? "Help and professional trust" : menu === "search" ? "Switch project and search" : "Your profile and workspace"}
                    className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--surface)] px-4 pb-safe pt-3 text-[var(--text)] shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-[calc(100%+8px)] sm:max-h-[76dvh] sm:w-[min(92vw,24rem)] sm:rounded-lg sm:border sm:p-4">
                    <div className="mx-auto mb-2 h-1 w-12 rounded-full bg-[var(--surface-3)] sm:hidden" aria-hidden />
                    <button type="button" onClick={() => setMenu("none")}
                      aria-label={menu === "notifications" ? "Close notifications" : menu === "help" ? "Close help" : menu === "search" ? "Close switch project and search" : "Close profile menu"}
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
                      {menu === "notifications" && (
                        <Notifications attention={attention}
                          onOpen={(id, tab) => { setMenu("none"); onOpenProjectTab(id, tab); }} />
                      )}
                      {menu === "help" && <Help onNavigate={go} />}
                      {menu === "profile" && (
                        <Profile projects={projects.length} user={user} isOwner={isOwner}
                          theme={theme} themeChoice={themeChoice} onThemeChoice={onThemeChoice}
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

        <main id="app-scroll" className="app-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {children}
        </main>

        <StatusBar current={current} attention={attention} active={active} viewLabel={viewLabel} />

        {/* Phone tab bar */}
        <nav className="z-30 grid shrink-0 grid-cols-5 border-t border-[var(--border)] bg-[var(--surface)] px-1 pb-safe lg:hidden"
          aria-label="Primary">
          <TabItem active={active === "dashboard"} icon="home" label="Home" onClick={() => go("dashboard")} badge={overdue || undefined} />
          <TabItem active={active === "projects"} icon="projects" label="Projects" onClick={() => go("projects")} />
          <TabItem active={active === "studio"} icon="model" label="Model" onClick={() => go("studio")} />
          <TabItem active={active === "build"} icon="build" label="Build" onClick={() => go("build")} />
          <TabItem active={!["dashboard", "projects", "studio", "build"].includes(active)} icon="more" label="More"
            onClick={() => setDrawer(true)} />
        </nav>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="All ARCHSPHERE modules">
          <button type="button" aria-label="Dismiss modules" onClick={() => setDrawer(false)} className="absolute inset-0 bg-black/68" />
          <div className="absolute inset-x-0 bottom-0 max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border-t border-[var(--border-strong)] bg-[var(--surface)] px-4 pb-safe pt-3 shadow-2xl">
            <div className="mx-auto h-1 w-12 rounded-full bg-[var(--surface-3)]" aria-hidden />
            <div className="mt-3 flex items-start justify-between gap-3">
              <div className="min-w-0 break-words">
                <p className="text-xs font-semibold text-[var(--dim)]">ARCHSPHERE ecosystem</p>
                <h2 className="mt-1 text-xl font-bold tracking-tight">All modules</h2>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  {current ? `Working inside ${current.name}.` : "Pick a project and every division opens inside it."}
                </p>
              </div>
              <button type="button" onClick={() => setDrawer(false)} aria-label="Close modules"
                className="flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-md border border-[var(--border)]">
                <AppIcon name="close" />
              </button>
            </div>

                        <button type="button" onClick={onToggleTheme}
              aria-label={theme === "dark" ? "Theme: dark. Switch to light theme" : "Theme: light. Switch to dark theme"}
              className="mt-3 flex min-h-12 w-full items-center justify-between rounded-lg border border-[var(--border)] px-4 text-[15px] font-semibold">
              <span>Theme</span>
              <span className="font-bold text-[var(--accent-soft)]">
                {themeChoice === "system"
                  ? `System (${theme === "dark" ? "☾ Dark" : "☀ Light"}) — tap for ${theme === "dark" ? "Light" : "Dark"}`
                  : theme === "dark" ? "☾ Dark — tap for Light" : "☀ Light — tap for Dark"}
              </span>
            </button>
            <button type="button" onClick={() => go("settings")}
              className="mt-2 flex min-h-12 w-full items-center justify-between rounded-lg border border-[var(--border)] px-4 text-[15px] font-semibold">
              <span>Settings</span>
              <span className="font-bold text-[var(--accent-soft)]">All settings →</span>
            </button>
<p className="mt-4 text-xs font-bold text-[var(--dim)]">Project divisions</p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {DIVISIONS.map((d) => {
                const count = attention.filter((a) => a.division === d.id && a.severity === "overdue").length;
                return (
                  <button key={d.id} type="button" onClick={() => go(d.id)} aria-pressed={active === d.id}
                    className={`flex min-h-16 min-w-0 items-start gap-3 rounded-lg border p-3 text-left ${active === d.id ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]" : "border-[var(--border)] bg-[var(--surface-2)]"}`}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]">
                      <AppIcon name={divisionIcon(d.id)} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-bold leading-tight">{d.name}</span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-[var(--dim)]">
                        {count ? `${count} overdue` : d.tagline}
                      </span>
                    </span>
                  </button>
                );
              })}
              <SheetLink icon="search" title="Search and switch project" detail="Projects, BOQ lines, documents and actions" onClick={() => { setDrawer(false); setMenu("search"); }} />
              <SheetLink icon="help" title="Help and professional trust" detail="How ARCHSPHERE is organised" onClick={() => { setDrawer(false); setMenu("help"); }} />
              <SheetLink icon="build" title="Field mode" detail="Site photos, inspections, tasks and approvals" onClick={() => go("field")} />
              <SheetLink icon="twin" title="Connected ecosystem"
                detail="Impact engine, timeline, decisions, risks, standards"
                onClick={() => openTab("connected")} />
              <SheetLink icon="inspector" title="Impact & Graph"
                detail={current?.pendingImpacts ? `${current.pendingImpacts} downstream reviews pending` : "Trail, validation and the live graph"}
                onClick={() => openTab("system")} />
              <SheetLink icon="record" title="Project record" detail="Files, revisions, approvals and audit" onClick={() => openTab("record")} />
              <SheetLink icon="documents" title="Documents" detail="Drawings, surveys and site files" onClick={() => openTab("documents")} />
              <SheetLink icon="model" title="Design Studio" detail="Describe a building, download a conceptual PDF pack" onClick={() => go("design")} />
              <SheetLink icon="inspector" title="Market intelligence" detail="Material prices & economic indicators, sourced and dated" onClick={() => go("market")} />
              <SheetLink icon="money" title="Billing & plans" detail="Subscriptions, seats, invoices, credits and organisation" onClick={() => go("billing")} />
              <SheetLink icon="record" title="Global Standards Library" detail="Regulations by jurisdiction — recorded or unknown" onClick={() => go("standards")} />
              <SheetLink icon="layers" title="Integrations" detail="IFC/BCF, Revit, Procore, Trimble, Esri — honest status" onClick={() => go("integrations")} />
              <SheetLink icon="roadmap" title="Roadmap" detail="Built, proposed and integrations" onClick={() => go("roadmap")} />
              <SheetLink icon="admin" title={isOwner ? "Administration" : "Your account"}
                detail={isOwner ? "Accounts, access, billing records and export" : "Profile, password and session"}
                onClick={() => go("admin")} />
            </div>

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

function SheetLink({ icon, title, detail, onClick }: {
  icon: AppIconName; title: string; detail: string; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick}
      className="flex min-h-16 min-w-0 items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 text-left">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]">
        <AppIcon name={icon} />
      </span>
      <span className="min-w-0">
        <span className="block font-bold leading-tight">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-[var(--dim)]">{detail}</span>
      </span>
    </button>
  );
}

function ProjectBrowser({ projects, current, active, attention, onNavigate, onOpenTab, onSwitchProject, onCreate }: {
  projects: ShellProject[];
  current: ShellProject | null;
  active: string;
  attention: Attention[];
  onNavigate: (target: string) => void;
  onOpenTab: (tab: string) => void;
  onSwitchProject: (id: number) => void;
  onCreate: () => void;
}) {
  const stage = current?.currentStage != null ? STAGES[current.currentStage] : null;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-[var(--border)] px-4 py-4">
        <p className="text-xs font-semibold text-[var(--dim)]">Project browser</p>
        {current ? (
          <>
            <button type="button" onClick={() => onOpenTab("overview")} className="mt-1.5 block text-left">
              <span className="block text-[17px] font-bold leading-tight tracking-tight text-[var(--text)]">{current.name}</span>
              <span className="mt-1 block text-xs leading-snug text-[var(--dim)]">
                {current.type}
                {[current.location, current.country].filter(Boolean).length
                  ? ` · ${[current.location, current.country].filter(Boolean).join(", ")}` : ""}
              </span>
            </button>
            <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--border)]">
              <BrowserStat label="Stage" value={stage ? `${String((current.currentStage ?? 0) + 1).padStart(2, "0")} ${stage.name}` : "—"} />
              <BrowserStat label="Health" value={current.health ? `${current.health.score} / 100` : "—"} />
              <BrowserStat label="Model" value={current.roomCount ? `${current.roomCount} rooms` : "No rooms"} />
              <BrowserStat label="BOQ" value={current.boqTotal ? compactMoney(current.currency ?? "USD", current.boqTotal) : "Not priced"} />
            </dl>
          </>
        ) : (
          <>
            <p className="mt-1.5 font-bold leading-tight">No project selected</p>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
              Create or pick one real project. Every division then works on the same record.
            </p>
            <button type="button" onClick={onCreate}
              className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[var(--accent)] px-3 text-[15px] font-bold text-[var(--on-accent)]">
              <AppIcon name="plus" className="h-4 w-4" /> New project
            </button>
          </>
        )}
      </div>

      <nav className="app-thin-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-3" aria-label="Project tree">
        <p className="px-2 text-xs font-semibold text-[var(--dim)]">Model tree</p>
        <TreeItem active={active === "dashboard"} icon="home" label="Overview" meta={current ? `${current.doneStages ?? 0}/14 stages` : undefined}
          onClick={() => current ? onOpenTab("overview") : onNavigate("dashboard")} />
        <TreeItem active={false} icon="record" label="Project record" meta="Revisions · approvals"
          onClick={() => onOpenTab("record")} />
        <TreeItem active={false} icon="documents" label="Documents" meta={current?.documentCount ? `${current.documentCount} files` : "CDE"}
          onClick={() => onOpenTab("documents")} />
        <TreeItem active={active === "connected"} icon="twin" label="Connected"
          meta="Timeline · decisions · risks"
          onClick={() => onOpenTab("connected")} />
        <TreeItem active={active === "system"} icon="inspector" label="Impact & Graph"
          meta={current?.pendingImpacts ? `${current.pendingImpacts} pending` : "Trail · graph"}
          alert={!!current?.pendingImpacts}
          onClick={() => onOpenTab("system")} />
        <TreeItem active={active === "field"} icon="build" label="Field mode" meta="Photos · approvals"
          onClick={() => onNavigate("field")} />
        <TreeItem active={active === "design"} icon="model" label="Design Studio" meta="Concept packs · PDF"
          onClick={() => onNavigate("design")} />
        <TreeItem active={active === "market"} icon="inspector" label="Market intelligence" meta="Prices · indicators"
          onClick={() => onNavigate("market")} />
        <TreeItem active={active === "billing"} icon="money" label="Billing & plans" meta="Seats · invoices · credits"
          onClick={() => onNavigate("billing")} />
        <TreeItem active={active === "standards"} icon="record" label="Standards Library" meta="By jurisdiction · sourced"
          onClick={() => onNavigate("standards")} />
        <TreeItem active={active === "integrations"} icon="layers" label="Integrations" meta="Honest status"
          onClick={() => onNavigate("integrations")} />

        <p className="mb-1 mt-4 px-2 text-xs font-semibold text-[var(--dim)]">Seven divisions</p>
        {DIVISIONS.map((d) => {
          const overdue = attention.filter((a) => a.division === d.id && a.severity === "overdue").length;
          return (
            <TreeItem key={d.id} active={active === d.id} icon={divisionIcon(d.id)} label={d.name}
              meta={overdue ? `${overdue} overdue` : d.code} alert={overdue > 0}
              onClick={() => onNavigate(d.id)} />
          );
        })}

        <p className="mb-1 mt-4 px-2 text-xs font-semibold text-[var(--dim)]">Projects</p>
        {projects.length === 0 ? (
          <p className="px-2 py-1 text-xs text-[var(--dim)]">Nothing recorded yet.</p>
        ) : [...projects].sort((a, b) => Number(b.id === current?.id) - Number(a.id === current?.id)).map((p) => (
          <button key={p.id} type="button" onClick={() => onSwitchProject(p.id)} aria-pressed={p.id === current?.id}
            className={`flex min-h-10 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] ${p.id === current?.id ? "bg-[var(--surface-3)] font-bold text-[var(--text)]" : "text-[var(--dim)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"}`}>
            <span className={`h-2 w-2 shrink-0 rounded-full ${p.id === current?.id ? "bg-[var(--accent)]" : "bg-[var(--dim)]"}`} aria-hidden />
            <span className="min-w-0 flex-1 break-words">{p.name}</span>
            <span className="text-[11px] capitalize text-[var(--dim)]">{p.status.replace("_", " ")}</span>
          </button>
        ))}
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

function BrowserStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[var(--surface)] px-2.5 py-2">
      <dt className="text-[11px] font-semibold text-[var(--dim)]">{label}</dt>
      <dd className="mt-0.5 break-words text-[13px] font-bold text-[var(--text)]" title={value}>{value}</dd>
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
      <span className="min-w-0 flex-1 break-words">{label}</span>
      {meta && <span className={`shrink-0 text-[11px] ${alert ? "font-bold text-[var(--danger-soft)]" : "text-[var(--dim)]"}`}>{meta}</span>}
    </button>
  );
}

function StatusBar({ current, attention, active, viewLabel }: {
  current: ShellProject | null; attention: Attention[]; active: string; viewLabel: string;
}) {
  const overdue = attention.filter((a) => a.severity === "overdue").length;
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
      <span className={`shrink-0 ${overdue ? "font-bold text-[var(--danger-soft)]" : ""}`}>
        {overdue ? `${overdue} overdue` : "No overdue work"}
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
          window.matchMedia("(min-width: 1024px)").matches) {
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
    <div className={variant === "bar" ? "relative hidden min-w-0 flex-1 lg:block lg:max-w-md" : "relative min-w-0"}>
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
        is dated or pending.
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
                  {a.kind} · {fmtDate(a.date)} · {dueLabel(a.days)}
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

function Profile({ projects, user, isOwner, theme, themeChoice, onThemeChoice, onNavigate, onLanding, onAuth, onSignOut }: {
  projects: number; user: AppUser | null; isOwner: boolean;
  theme: ThemePref; themeChoice: ThemeChoice; onThemeChoice: (choice: ThemeChoice) => void;
  onNavigate: (t: string) => void; onLanding: () => void;
  onAuth: (mode: "signup" | "signin") => void; onSignOut: () => void;
}) {
  const name = user?.name ?? (isOwner ? "Fatai Ogianalu" : "Guest");
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-sm font-bold text-[var(--accent-soft)]" aria-hidden>
          {initials(name)}
        </span>
        <div className="min-w-0">
          <h2 className="break-words font-bold leading-tight tracking-tight">{name}</h2>
          <p className="text-xs font-semibold text-[var(--dim)]">
            {user
              ? `${user.profession} · ${projects} project${projects === 1 ? "" : "s"}`
              : isOwner
                ? `Founder · full access · ${projects} project${projects === 1 ? "" : "s"}`
                : "Not signed in"}
          </p>
          {user && <p className="break-words text-xs text-[var(--dim)]">{user.email}</p>}
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
        {user
          ? "This workspace is yours alone — separated on the server from the founder's workspace and from every other account. Your projects, directory and Intelligence conversations stay private to you."
          : isOwner
            ? "You're in the founder workspace. Signed-up users each get their own clean workspace, separated on the server from yours — Administration shows the account register as people join."
            : "You are not signed in, so no workspace is open. Sign in to reach your projects and Intelligence conversations."}
      </p>
      {/* Appearance: light is the default and stays until an explicit
          tap here or in Settings — the same saved choice either way. */}
      <div className="mt-4 rounded-md border border-[var(--border)] px-3.5 py-3">
        <p className="text-sm font-bold">Appearance</p>
        <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
          Light is the default. Your choice is saved{user ? " on this device and your account" : " on this device"} and never changes on its own.
        </p>
        <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-md border border-[var(--border)] p-0.5" role="group" aria-label="Appearance">
          {(["light", "dark", "system"] as const).map((t) => (
            <button key={t} type="button" aria-pressed={themeChoice === t}
              aria-label={t === "system" ? `System appearance, currently ${theme}` : `${t === "light" ? "Light" : "Dark"} mode`}
              onClick={() => { if (themeChoice !== t) onThemeChoice(t); }}
              className={`min-h-11 rounded px-2 text-[13px] font-bold ${themeChoice === t ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--dim)] hover:text-[var(--text)]"}`}>
              {t === "light" ? "☀ Light" : t === "dark" ? "☾ Dark" : "System"}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 grid gap-1.5">
        {([
          ["settings", "Settings — appearance, account, notifications, language, billing"],
          ["intelligence", "Intelligence chat — ask the agents"],
          ["billing", "Billing & plans — subscriptions, invoices, credits"],
          ["design", "Design Studio — concept packs and PDF downloads"],
          ["market", "Market intelligence — prices and economic indicators"],
          ...(isOwner
            ? []
            : [["admin", "Your account — profile, password, session"] as [string, string]]),
          ["roadmap", "Roadmap — eight directive phases, honestly staged"],
          ["dashboard", "Command Centre"],
          ["projects", "Projects"],
        ] as [string, string][]).map(([t, label]) => (
          <button key={t} type="button" onClick={() => onNavigate(t)}
            className="min-h-12 rounded-md border border-[var(--border)] px-3.5 text-left text-[15px] font-semibold hover:border-[var(--accent)]">
            {label}
          </button>
        ))}
        <button type="button" onClick={onLanding}
          className="min-h-12 rounded-md border border-[var(--border)] px-3.5 text-left text-[15px] font-semibold hover:border-[var(--accent)]">
          View the public launch page ↗
        </button>
        {user ? (
          <button type="button" onClick={onSignOut}
            className="min-h-12 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-3.5 text-left text-[15px] font-bold text-[var(--danger-soft)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)]">
            Sign out
          </button>
        ) : (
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
