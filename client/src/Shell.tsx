import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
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

/**
 * ARCHSPHERE's native application frame: slim module rail, project browser,
 * command bar, internal scrolling workspace, permanent status bar and a
 * phone tab bar. The public launch page remains a separate front door.
 */
export function Shell({
  active, viewLabel, projects, currentProjectId, attention, children,
  onNavigate, onSwitchProject, onCreate, onLanding, onOpenProjectTab,
  user, isOwner, onAuth, onSignOut,
}: {
  active: string;
  viewLabel: string;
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
  const [menu, setMenu] = useState<"none" | "notifications" | "help" | "profile">("none");
  const [focusMode, setFocusMode] = useState(false);
  const [splash, setSplash] = useState(() => {
    try { return sessionStorage.getItem("archsphere-splash-seen") !== "1"; }
    catch { return true; }
  });
  const current = projects.find((p) => p.id === currentProjectId) ?? null;
  const overdue = attention.filter((a) => a.severity === "overdue").length;

  useEffect(() => {
    if (!splash) return;
    const t = window.setTimeout(() => {
      setSplash(false);
      try { sessionStorage.setItem("archsphere-splash-seen", "1"); } catch { /* session only */ }
    }, 1250);
    return () => window.clearTimeout(t);
  }, [splash]);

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

  return (
    <div className="archsphere-app flex h-[100dvh] overflow-hidden text-[var(--text)]">
      {splash && (
        <button type="button" aria-label="Enter ARCHSPHERE workspace"
          onClick={() => setSplash(false)}
          className="app-splash fixed inset-0 z-[70] flex items-center justify-center overflow-hidden bg-[#050b13] px-6 text-center text-white">
          <span className="blueprint-grid absolute inset-0 opacity-80" aria-hidden />
          <span className="absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#2fb6d9]/15" aria-hidden />
          <span className="absolute left-1/2 top-1/2 h-[24rem] w-[24rem] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#c19a5b]/25 app-splash-ring" aria-hidden />
          <span className="relative flex max-w-md flex-col items-center">
            <BrandMark className="h-24 w-24" />
            <span className="mt-6 font-mono text-2xl font-semibold tracking-[0.34em] sm:text-3xl">ARCHSPHERE</span>
            <span className="mt-2 font-mono text-[10px] tracking-[0.24em] text-[#dcb87a]">
              DESIGN · ENGINEER · BUILD · OPERATE
            </span>
            <span className="mt-7 text-sm leading-relaxed text-slate-300">
              {current ? `Opening ${current.name} and its connected project record…` : "Opening your connected building ecosystem…"}
            </span>
            <span className="mt-6 flex gap-1.5" aria-hidden>
              {DIVISIONS.map((d, i) => (
                <span key={d.id} className="h-1.5 w-7 rounded-full bg-[#2fb6d9] opacity-30 animate-pulse"
                  style={{ animationDelay: `${i * 110}ms` }} />
              ))}
            </span>
            <span className="mt-4 font-mono text-[10px] tracking-[0.18em] text-slate-500">TAP TO ENTER</span>
          </span>
        </button>
      )}

      {/* Desktop module rail */}
      <aside className="relative z-20 hidden w-[78px] shrink-0 flex-col border-r border-white/10 bg-[#08111d]/96 pt-safe lg:flex"
        aria-label="ARCHSPHERE modules">
        <button type="button" onClick={() => go("dashboard")} aria-label="ARCHSPHERE home"
          className="flex min-h-[72px] flex-col items-center justify-center gap-1 border-b border-white/10 px-1">
          <BrandMark className="h-10 w-10" />
          <span className="font-mono text-[8px] font-bold tracking-[0.18em] text-[#dcb87a]">ARCHSPHERE</span>
        </button>
        <nav className="app-thin-scroll flex-1 overflow-y-auto px-1.5 py-2">
          <RailItem active={active === "dashboard"} icon="home" label="Home" onClick={() => go("dashboard")} badge={overdue || undefined} alert />
          <RailItem active={active === "projects"} icon="projects" label="Projects" onClick={() => go("projects")} />
          <p className="mb-1 mt-3 text-center font-mono text-[8px] tracking-[0.16em] text-slate-600">DIVISIONS</p>
          {DIVISIONS.map((d) => (
            <RailItem key={d.id} active={active === d.id} icon={divisionIcon(d.id)} label={d.name}
              code={d.code} onClick={() => go(d.id)}
              badge={attention.filter((a) => a.division === d.id && a.severity === "overdue").length || undefined} alert />
          ))}
          <p className="mb-1 mt-3 text-center font-mono text-[8px] tracking-[0.16em] text-slate-600">ONE SYSTEM</p>
          <RailItem active={active === "connected"} icon="twin" label="Connected" onClick={() => go("connected")} />
          <RailItem active={active === "system"} icon="inspector" label="Impact" onClick={() => go("system")}
            badge={current?.pendingImpacts || undefined} alert={!!current?.pendingImpacts} />
          <RailItem active={active === "field"} icon="build" label="Field" onClick={() => go("field")} />
          <p className="mb-1 mt-3 text-center font-mono text-[8px] tracking-[0.16em] text-slate-600">COMMERCIAL</p>
          <RailItem active={active === "design"} icon="model" label="Design" onClick={() => go("design")} />
          <RailItem active={active === "market"} icon="inspector" label="Market" onClick={() => go("market")} />
          <RailItem active={active === "billing"} icon="money" label="Billing" onClick={() => go("billing")} />
          <p className="mb-1 mt-3 text-center font-mono text-[8px] tracking-[0.16em] text-slate-600">PLATFORM</p>
          <RailItem active={active === "roadmap"} icon="roadmap" label="Roadmap" onClick={() => go("roadmap")} />
          <RailItem active={active === "admin"} icon="admin" label={isOwner ? "Admin" : "Account"} onClick={() => go("admin")} />
          <RailItem active={false} icon="external" label="Launch" onClick={onLanding} />
        </nav>
        <div className="border-t border-white/10 p-2 pb-safe">
          <button type="button" onClick={onCreate} aria-label="Create a new project"
            className="flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-lg bg-[#c19a5b] text-[#221806] hover:bg-[#dcb87a]">
            <AppIcon name="plus" className="h-5 w-5" />
            <span className="text-[9px] font-bold">New</span>
          </button>
        </div>
      </aside>

      {/* Project browser / model tree */}
      {!focusMode && (
        <aside className="relative z-10 hidden w-[254px] shrink-0 flex-col border-r border-white/10 bg-[#0a1421]/94 pt-safe 2xl:flex"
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
        <header className="relative z-40 shrink-0 border-b border-white/10 bg-[#0b1624] pt-safe text-white shadow-[0_10px_30px_rgba(0,0,0,0.22)]">
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 sm:px-4">
            <button type="button" onClick={() => go("dashboard")} aria-label="ARCHSPHERE home"
              className="flex min-h-11 items-center gap-2.5 lg:hidden">
              <BrandMark className="h-9 w-9" />
              <span className="text-left leading-none">
                <span className="block font-mono text-[12px] font-bold tracking-[0.2em]">ARCHSPHERE</span>
                <span className="mt-1 block max-w-[34vw] truncate font-mono text-[8.5px] tracking-[0.14em] text-[#dcb87a]">
                  {viewLabel.toUpperCase()}
                </span>
              </span>
            </button>

            <div className="hidden min-w-0 items-center gap-2 lg:flex">
              <span className="font-mono text-[10px] tracking-[0.18em] text-slate-500">ARCHSPHERE</span>
              <span className="text-slate-600" aria-hidden>/</span>
              <span className="truncate text-sm font-bold tracking-tight">{viewLabel}</span>
              {current && (
                <>
                  <span className="text-slate-600" aria-hidden>/</span>
                  <button type="button" onClick={() => openTab("overview")}
                    className="max-w-52 truncate text-sm font-semibold text-[#aee6f5] hover:text-white">
                    {current.name}
                  </button>
                </>
              )}
            </div>

            {/* Phone: switcher and search share their own full row, half
                each, so neither is squeezed beside the action buttons. */}
            <label className="order-3 flex min-w-0 flex-1 basis-[calc(58%-4px)] items-center sm:order-none sm:flex-none sm:basis-auto">
              <span className="sr-only">Switch project</span>
              <select
                aria-label="Switch project"
                value={currentProjectId ?? ""}
                onChange={(e) => { if (e.target.value) onSwitchProject(Number(e.target.value)); }}
                className="min-h-11 w-full min-w-0 truncate rounded-md border border-white/15 bg-[#132235] px-3 text-sm font-semibold text-white outline-none focus:border-[#c19a5b] sm:w-56"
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
              onPick={(projectId, tab) => {
                setMenu("none");
                if (projectId != null) onOpenProjectTab(projectId, tab);
                else go("connect");
              }}
            />

            <div className="relative ml-auto flex items-center gap-1.5">
              <button type="button" onClick={() => setFocusMode((v) => !v)} aria-pressed={focusMode}
                aria-label={focusMode ? "Show project browser" : "Focus mode: hide project browser"}
                title={focusMode ? "Show project browser" : "Focus mode"}
                className={`hidden min-h-11 min-w-11 items-center justify-center rounded-md border 2xl:flex ${focusMode ? "border-[#c19a5b] text-[#dcb87a]" : "border-white/15 text-slate-200"}`}>
                <AppIcon name="focus" />
              </button>
              <button type="button" onClick={onCreate}
                className="hidden min-h-11 items-center gap-2 rounded-md bg-[#c19a5b] px-3.5 text-sm font-bold text-[#221806] hover:bg-[#dcb87a] md:flex">
                <AppIcon name="plus" className="h-4 w-4" /> New project
              </button>
              {!user && (
                <>
                  <button type="button" onClick={() => onAuth("signin")}
                    className="hidden min-h-11 items-center rounded-md border border-white/15 px-3.5 text-sm font-semibold text-slate-200 hover:border-[#2fb6d9] sm:flex">
                    Sign in
                  </button>
                  <button type="button" onClick={() => onAuth("signup")}
                    className="flex min-h-11 items-center rounded-md bg-[#2fb6d9] px-3.5 text-sm font-bold text-[#03202b] hover:bg-[#55c7e6]">
                    Sign up
                  </button>
                </>
              )}
              <IconButton label={`Notifications${overdue ? `, ${overdue} overdue` : ""}`}
                active={menu === "notifications"}
                onClick={() => setMenu(menu === "notifications" ? "none" : "notifications")}>
                <AppIcon name="bell" />
                {overdue > 0 && (
                  <span className="absolute -right-1 -top-1 rounded-full bg-red-500 px-1.5 py-px font-mono text-[10px] font-bold text-white">{overdue}</span>
                )}
              </IconButton>
              <IconButton label="Help and professional trust" active={menu === "help"}
                onClick={() => setMenu(menu === "help" ? "none" : "help")}>
                <AppIcon name="help" />
              </IconButton>
              <button type="button" aria-label="Your profile and workspace" aria-pressed={menu === "profile"}
                onClick={() => setMenu(menu === "profile" ? "none" : "profile")}
                className={`flex min-h-11 items-center gap-2 rounded-md border px-2 ${menu === "profile" ? "border-[#c19a5b]" : "border-white/15"}`}>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#c19a5b] font-mono text-[11px] font-bold text-[#221806]" aria-hidden>
                  {initials(user?.name ?? "Fatai Ogianalu")}
                </span>
                <span className="hidden text-left leading-tight xl:block">
                  <span className="block max-w-36 truncate text-xs font-semibold">{user?.name ?? "Fatai Ogianalu"}</span>
                  <span className="block font-mono text-[8.5px] tracking-wider text-[#dcb87a]">
                    {user ? user.profession.toUpperCase() : "FOUNDER · FULL ACCESS"}
                  </span>
                </span>
              </button>

              {menu !== "none" && (
                <>
                  <button type="button" aria-label="Close menu" onClick={() => setMenu("none")}
                    className="fixed inset-0 z-40 cursor-default bg-black/60 sm:bg-transparent" />
                  {/* Phone: a full-width bottom sheet anchored to the
                      viewport (fixed inset-x-0), never to this wrapped
                      header row — anchoring to the row is what pushed the
                      panel half off the left edge. It scrolls inside
                      itself and closes back to the exact screen beneath.
                      sm and up: the usual dropdown under the buttons. */}
                  <div role="dialog" aria-modal="true"
                    aria-label={menu === "notifications" ? "Notifications" : menu === "help" ? "Help and professional trust" : "Your profile and workspace"}
                    className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border-t border-[#31506f] bg-[#0e1a29] px-4 pb-safe pt-3 text-slate-100 shadow-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-[calc(100%+8px)] sm:max-h-[76dvh] sm:w-[min(92vw,24rem)] sm:rounded-lg sm:border sm:p-4">
                    <div className="mx-auto mb-2 h-1 w-12 rounded-full bg-white/25 sm:hidden" aria-hidden />
                    <button type="button" onClick={() => setMenu("none")}
                      aria-label={menu === "notifications" ? "Close notifications" : menu === "help" ? "Close help" : "Close profile menu"}
                      className="absolute right-3 top-3 flex min-h-11 min-w-11 items-center justify-center rounded-md border border-white/15 bg-[#0e1a29] text-slate-200 hover:border-[#2fb6d9]">
                      <AppIcon name="close" />
                    </button>
                    <div className="min-w-0 break-words pb-4 pr-12 sm:pb-0">
                      {menu === "notifications" && (
                        <Notifications attention={attention}
                          onOpen={(id, tab) => { setMenu("none"); onOpenProjectTab(id, tab); }} />
                      )}
                      {menu === "help" && <Help onNavigate={go} />}
                      {menu === "profile" && (
                        <Profile projects={projects.length} user={user} isOwner={isOwner}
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
        <nav className="z-30 grid shrink-0 grid-cols-5 border-t border-white/12 bg-[#08111d]/98 px-1 pb-safe pt-1 lg:hidden"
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
          <div className="absolute inset-x-0 bottom-0 max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border-t border-[#31506f] bg-[#0a1421] px-4 pb-safe pt-3 shadow-2xl">
            <div className="mx-auto h-1 w-12 rounded-full bg-white/25" aria-hidden />
            <div className="mt-3 flex items-start justify-between gap-3">
              <div className="min-w-0 break-words">
                <p className="font-mono text-[10px] tracking-[0.2em] text-[#dcb87a]">ARCHSPHERE ECOSYSTEM</p>
                <h2 className="mt-1 text-xl font-bold tracking-tight">All modules</h2>
                <p className="mt-0.5 text-sm text-slate-400">
                  {current ? `Working inside ${current.name}.` : "Pick a project and every division opens inside it."}
                </p>
              </div>
              <button type="button" onClick={() => setDrawer(false)} aria-label="Close modules"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-white/15">
                <AppIcon name="close" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {DIVISIONS.map((d) => {
                const count = attention.filter((a) => a.division === d.id && a.severity === "overdue").length;
                return (
                  <button key={d.id} type="button" onClick={() => go(d.id)} aria-pressed={active === d.id}
                    className={`flex min-h-[74px] min-w-0 items-start gap-3 rounded-lg border p-3 text-left ${active === d.id ? "border-[#c19a5b] bg-[#c19a5b]/14" : "border-white/12 bg-white/[0.035]"}`}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#2fb6d9]/14 text-[#7fd4ec]">
                      <AppIcon name={divisionIcon(d.id)} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-mono text-[9px] tracking-[0.16em] text-[#dcb87a]">{d.code} / 07</span>
                      <span className="block font-bold leading-tight">{d.name}</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">
                        {count ? `${count} overdue` : d.tagline}
                      </span>
                    </span>
                  </button>
                );
              })}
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
              <SheetLink icon="roadmap" title="Roadmap" detail="Built, proposed and integrations" onClick={() => go("roadmap")} />
              <SheetLink icon="admin" title={isOwner ? "Administration" : "Your account"}
                detail={isOwner ? "Accounts, access, billing records and export" : "Profile, password and session"}
                onClick={() => go("admin")} />
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 pb-4">
              <button type="button" onClick={() => { setDrawer(false); onCreate(); }}
                className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#c19a5b] px-4 font-bold text-[#221806]">
                <AppIcon name="plus" className="h-4 w-4" /> New project
              </button>
              <button type="button" onClick={() => { setDrawer(false); onLanding(); }}
                className="flex min-h-12 items-center justify-center gap-2 rounded-lg border border-white/18 px-4 font-bold">
                <AppIcon name="external" className="h-4 w-4" /> Launch page
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RailItem({ active, icon, label, code, badge, alert, onClick }: {
  active: boolean; icon: AppIconName; label: string; code?: string;
  badge?: number; alert?: boolean; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} title={label}
      className={`relative flex min-h-[58px] w-full flex-col items-center justify-center gap-1 rounded-lg px-0.5 py-1.5 text-center transition-colors ${
        active ? "bg-[#2fb6d9]/16 text-white" : "text-slate-400 hover:bg-white/[0.055] hover:text-white"
      }`}>
      {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-[#dcb87a]" aria-hidden />}
      <span className={active ? "text-[#7fd4ec]" : ""}><AppIcon name={icon} className="h-[21px] w-[21px]" /></span>
      <span className="max-w-full truncate text-[9px] font-bold leading-none">{label}</span>
      {code && <span className={`font-mono text-[7.5px] leading-none ${active ? "text-[#dcb87a]" : "text-slate-600"}`}>{code}</span>}
      {badge ? (
        <span className={`absolute right-1 top-1 rounded-full px-1.5 py-px font-mono text-[9px] font-bold ${alert ? "bg-red-500 text-white" : "bg-[#c19a5b] text-[#221806]"}`}>{badge}</span>
      ) : null}
    </button>
  );
}

function TabItem({ active, icon, label, badge, onClick }: {
  active: boolean; icon: AppIconName; label: string; badge?: number; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`relative flex min-h-[58px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 ${active ? "bg-[#2fb6d9]/16 text-white" : "text-slate-400"}`}>
      <span className={active ? "text-[#7fd4ec]" : ""}><AppIcon name={icon} className="h-6 w-6" /></span>
      <span className="text-[10px] font-bold leading-none">{label}</span>
      {active && <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-[#dcb87a]" aria-hidden />}
      {badge ? <span className="absolute right-[18%] top-1 rounded-full bg-red-500 px-1.5 py-px font-mono text-[9px] font-bold text-white">{badge}</span> : null}
    </button>
  );
}

function SheetLink({ icon, title, detail, onClick }: {
  icon: AppIconName; title: string; detail: string; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick}
      className="flex min-h-[74px] min-w-0 items-start gap-3 rounded-lg border border-white/12 bg-white/[0.035] p-3 text-left">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-white/[0.06] text-[#dcb87a]">
        <AppIcon name={icon} />
      </span>
      <span className="min-w-0">
        <span className="block font-bold leading-tight">{title}</span>
        <span className="mt-0.5 block text-[11px] leading-snug text-slate-400">{detail}</span>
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
      <div className="border-b border-white/10 px-4 py-4">
        <p className="font-mono text-[9px] tracking-[0.2em] text-slate-500">PROJECT BROWSER</p>
        {current ? (
          <>
            <button type="button" onClick={() => onOpenTab("overview")} className="mt-1.5 block text-left">
              <span className="block text-[17px] font-bold leading-tight tracking-tight text-white">{current.name}</span>
              <span className="mt-1 block text-xs leading-snug text-slate-400">
                {current.type}
                {[current.location, current.country].filter(Boolean).length
                  ? ` · ${[current.location, current.country].filter(Boolean).join(", ")}` : ""}
              </span>
            </button>
            <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-white/10 bg-white/10 font-mono">
              <BrowserStat label="Stage" value={stage ? `${String((current.currentStage ?? 0) + 1).padStart(2, "0")} ${stage.name}` : "—"} />
              <BrowserStat label="Health" value={current.health ? `${current.health.score} / 100` : "—"} />
              <BrowserStat label="Model" value={current.roomCount ? `${current.roomCount} rooms` : "No rooms"} />
              <BrowserStat label="BOQ" value={current.boqTotal ? compactMoney(current.currency ?? "USD", current.boqTotal) : "Not priced"} />
            </dl>
          </>
        ) : (
          <>
            <p className="mt-1.5 font-bold leading-tight">No project selected</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Create or pick one real project. Every division then works on the same record.
            </p>
            <button type="button" onClick={onCreate}
              className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-[#c19a5b] px-3 text-sm font-bold text-[#221806]">
              <AppIcon name="plus" className="h-4 w-4" /> New project
            </button>
          </>
        )}
      </div>

      <nav className="app-thin-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-3" aria-label="Project tree">
        <p className="px-2 font-mono text-[9px] tracking-[0.18em] text-slate-500">MODEL TREE</p>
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

        <p className="mb-1 mt-4 px-2 font-mono text-[9px] tracking-[0.18em] text-slate-500">SEVEN DIVISIONS</p>
        {DIVISIONS.map((d) => {
          const overdue = attention.filter((a) => a.division === d.id && a.severity === "overdue").length;
          return (
            <TreeItem key={d.id} active={active === d.id} icon={divisionIcon(d.id)} label={d.name}
              meta={overdue ? `${overdue} overdue` : d.code} alert={overdue > 0}
              onClick={() => onNavigate(d.id)} />
          );
        })}

        <p className="mb-1 mt-4 px-2 font-mono text-[9px] tracking-[0.18em] text-slate-500">PROJECTS</p>
        {projects.length === 0 ? (
          <p className="px-2 py-1 text-xs text-slate-500">Nothing recorded yet.</p>
        ) : projects.map((p) => (
          <button key={p.id} type="button" onClick={() => onSwitchProject(p.id)} aria-pressed={p.id === current?.id}
            className={`flex min-h-10 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] ${p.id === current?.id ? "bg-white/[0.07] font-bold text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-white"}`}>
            <span className={`h-2 w-2 shrink-0 rounded-full ${p.id === current?.id ? "bg-[#dcb87a]" : "bg-slate-600"}`} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{p.name}</span>
            <span className="font-mono text-[9px] text-slate-500">{p.status.replace("_", " ").toUpperCase()}</span>
          </button>
        ))}
      </nav>

      <div className="border-t border-white/10 px-4 py-3 pb-safe">
        <p className="flex items-center gap-2 font-mono text-[9px] tracking-[0.14em] text-slate-400">
          <span className="app-live-dot h-2 w-2 rounded-full bg-emerald-400" aria-hidden />
          ONE RECORD · METRIC · {current?.currency ?? "PROJECT CURRENCY"}
        </p>
        <p className="mt-1.5 font-mono text-[8.5px] leading-relaxed tracking-wide text-slate-600">
          AI GUIDANCE IS NOT PROFESSIONAL APPROVAL
        </p>
      </div>
    </div>
  );
}

function BrowserStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#0d1929] px-2.5 py-2">
      <dt className="text-[8px] uppercase tracking-[0.14em] text-slate-500">{label}</dt>
      <dd className="mt-0.5 truncate text-[11px] font-bold text-slate-100" title={value}>{value}</dd>
    </div>
  );
}

function TreeItem({ active, icon, label, meta, alert, onClick }: {
  active: boolean; icon: AppIconName; label: string; meta?: string; alert?: boolean; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={`relative flex min-h-10 w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px] ${active ? "bg-[#2fb6d9]/15 font-bold text-white" : "text-slate-300 hover:bg-white/[0.045] hover:text-white"}`}>
      {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-[#dcb87a]" aria-hidden />}
      <span className={active ? "text-[#7fd4ec]" : "text-slate-500"}><AppIcon name={icon} className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {meta && <span className={`shrink-0 font-mono text-[9px] ${alert ? "font-bold text-red-300" : "text-slate-500"}`}>{meta}</span>}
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
    <footer className="z-20 flex min-h-8 shrink-0 items-center gap-3 overflow-hidden border-t border-white/10 bg-[#07101b] px-3 font-mono text-[9.5px] tracking-wide text-slate-400 sm:px-4"
      aria-label="Workspace status">
      <span className="flex shrink-0 items-center gap-1.5 text-emerald-300">
        <span className="app-live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden />
        RECORD LIVE
      </span>
      <span className="hidden shrink-0 text-[#dcb87a] sm:inline">{moduleName.toUpperCase()}</span>
      <span className="min-w-0 flex-1 truncate">
        {current
          ? `${current.name}${stage ? ` · ${String((current.currentStage ?? 0) + 1).padStart(2, "0")} ${stage.name}` : ""}${current.roomCount ? ` · MODEL ${current.roomCount} ROOMS${current.gfa ? ` / ${current.gfa.toFixed(0)} M²` : ""}` : " · MODEL EMPTY"}${current.budget ? ` · BUDGET ${compactMoney(current.currency ?? "USD", current.budget)}` : ""}`
          : "NO PROJECT SELECTED · CREATE ONE TO OPEN THE ECOSYSTEM"}
      </span>
      <span className={`hidden shrink-0 md:inline ${overdue ? "font-bold text-red-300" : ""}`}>
        {overdue ? `${overdue} OVERDUE` : "NO OVERDUE WORK"}
      </span>
      {current?.pendingImpacts ? (
        <span className="hidden shrink-0 font-bold text-[#e8a13a] sm:inline">
          {current.pendingImpacts} REVIEW{current.pendingImpacts === 1 ? "" : "S"} PENDING
        </span>
      ) : current ? (
        <span className="hidden shrink-0 text-emerald-300 sm:inline">ALL DIVISIONS IN SYNC</span>
      ) : null}
      <span className="hidden shrink-0 lg:inline">UNITS M · M² · {current?.currency ?? "—"}</span>
      <span className="hidden shrink-0 xl:inline">AI ≠ APPROVAL</span>
    </footer>
  );
}

function IconButton({ label, active, onClick, children }: {
  label: string; active: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <button type="button" aria-label={label} aria-pressed={active} onClick={onClick}
      className={`relative flex min-h-11 min-w-11 items-center justify-center rounded-md border ${active ? "border-[#c19a5b] text-[#dcb87a]" : "border-white/15 text-slate-200"}`}>
      {children}
    </button>
  );
}

function UniversalSearch({ onPick }: { onPick: (projectId: number | null, tab: string) => void }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState("All");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 220);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const results = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api.searchWorkspace({ query: debounced }),
    enabled: debounced.length >= 2,
  });

  return (
    <div className="relative order-4 min-w-0 flex-1 basis-[calc(42%-4px)] sm:order-none sm:min-w-52 sm:basis-auto sm:max-w-xl">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">
        <AppIcon name="search" className="h-[18px] w-[18px]" />
      </span>
      <input
        ref={inputRef}
        aria-label="Search projects, tasks, documents, costs and people"
        value={q}
        onChange={(e) => { setQ(e.target.value); setKind("All"); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder="Search…" title="Search the whole ecosystem (Ctrl K)"
        className="min-h-11 w-full rounded-md border border-white/15 bg-white/[0.055] pl-10 pr-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-[#2fb6d9]"
        {...FIELDS.searchWorkspace.query} required={false}
      />
      {open && debounced.length >= 2 && (
        <>
          <button type="button" aria-label="Dismiss search results" onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 cursor-default bg-black/60 lg:bg-transparent" />
          {/* Phone/tablet: full-width bottom sheet anchored to the
              viewport, capped so the search box stays visible above it.
              Desktop: dropdown right-anchored to the search box, width
              capped to the viewport so it can never run off the edge. */}
          <div role="dialog" aria-label="Search results"
            className="fixed inset-x-0 bottom-0 z-50 max-h-[62dvh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border-t border-[#31506f] bg-[#0e1a29] px-3 pb-safe pt-3 text-slate-100 shadow-2xl lg:absolute lg:inset-x-auto lg:bottom-auto lg:right-0 lg:top-[calc(100%+8px)] lg:max-h-[70dvh] lg:w-[min(430px,calc(100vw-2rem))] lg:rounded-lg lg:border lg:p-2">
            <div className="mb-1 flex items-center justify-between gap-3 px-1 pb-1 lg:hidden">
              <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-[#dcb87a]">SEARCH RESULTS</span>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close search results"
                className="flex min-h-11 min-w-11 items-center justify-center rounded-md border border-white/15 text-slate-200">
                <AppIcon name="close" />
              </button>
            </div>
            <div className="min-w-0 break-words pb-3 lg:pb-0">
            {results.isPending && <p className="px-3 py-4 text-sm text-slate-400">Searching the workspace…</p>}
            {results.isError && <p className="px-3 py-4 text-sm text-red-300">Search couldn't run. Try again in a moment.</p>}
            {results.data && results.data.results.length === 0 && (
              <p className="px-3 py-4 text-sm leading-relaxed text-slate-400">
                Nothing matches “{debounced}”. Search covers what's actually recorded — projects,
                tasks, notes and briefs, documents, revisions, approvals, issues, RFIs, change
                events, field records, BOQ lines, rooms, elements, assets, parcels, calculations,
                quotations, the impact trail, firms and priced materials.
              </p>
            )}
            {results.data && results.data.results.length > 0 && (
              <div className="flex flex-wrap gap-1.5 px-2 pb-2" role="group" aria-label="Filter results by kind">
                {["All", ...new Set(results.data.results.map((r) => r.kind.split(" · ")[0]!))].map((k) => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
                    className={`min-h-9 rounded-full px-3 text-xs font-bold ${kind === k
                      ? "bg-[#2fb6d9] text-[#03202b]"
                      : "border border-white/16 text-slate-300 hover:border-[#2fb6d9]"}`}>
                    {k}
                  </button>
                ))}
              </div>
            )}
            {results.data && results.data.results.length > 0 && kind !== "All" &&
              !results.data.results.some((r) => r.kind.split(" · ")[0] === kind) && (
              <p className="px-3 py-4 text-sm text-slate-400">
                No {kind.toLowerCase()} results for “{debounced}” — tap All to see everything.
              </p>
            )}
            <ul>
              {results.data?.results
                .filter((r) => kind === "All" || r.kind.split(" · ")[0] === kind)
                .map((r) => (
                <li key={r.key}>
                  <button type="button"
                    onClick={() => { setOpen(false); setQ(""); onPick(r.projectId, r.tab); }}
                    className="flex w-full items-baseline gap-3 rounded-md px-3 py-2.5 text-left hover:bg-white/[0.055]">
                    <span className="w-20 shrink-0 break-words font-mono text-[10px] font-bold uppercase tracking-wide text-[#7fd4ec] sm:w-24">{r.kind}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-medium leading-snug">{r.title}</span>
                      <span className="block break-words text-xs leading-snug text-slate-400">{r.detail}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            </div>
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
      <h2 className="font-bold tracking-tight">Notifications</h2>
      <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
        Dated work across every project — tasks, programme finishes, materials needed, servicing,
        warranties and downstream reviews waiting on a named person. Nothing here is invented;
        an empty list means nothing is dated or pending.
      </p>
      {attention.length === 0 ? (
        <p className="mt-4 rounded-md bg-white/[0.045] px-4 py-3 text-sm text-slate-300">
          Nothing needs attention in the next 30 days.
        </p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {attention.slice(0, 15).map((a) => (
            <li key={a.key}>
              <button type="button" onClick={() => onOpen(a.projectId, a.kind === "Downstream review pending" ? "system" : a.division)}
                className={`w-full rounded-md border px-3 py-2.5 text-left ${a.severity === "overdue" ? "border-red-400/50 bg-red-500/[0.07]" : "border-white/12 bg-white/[0.03]"}`}>
                <span className={`font-mono text-[10px] font-bold uppercase tracking-wide ${a.severity === "overdue" ? "text-red-300" : "text-[#7fd4ec]"}`}>
                  {a.kind} · {fmtDate(a.date)} · {dueLabel(a.days)}
                </span>
                <span className="block break-words text-sm font-medium leading-snug">{a.title}</span>
                <span className="block break-words text-xs text-slate-400">{a.projectName}</span>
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
    ["Your data stays yours", "The workspace is private on the server, not just hidden in the interface. Administration exports every record as JSON whenever you want it."],
    ["Everything important is traced", "Revisions supersede rather than overwrite, approvals name the person who decided, and the audit log records who did what, when."],
    ["Country-aware, never assumed", "Setbacks, codes, costs and materials belong to a jurisdiction, a source and a date. Where data is missing, ARCHSPHERE says so instead of fabricating it."],
  ];
  return (
    <div>
      <h2 className="font-bold tracking-tight">How ARCHSPHERE is organised</h2>
      <p className="mt-1 text-sm leading-relaxed text-slate-400">
        One project foundation, seven divisions. Pick a project in the command bar, then move
        through Intelligence, Site, Studio, Engineering, Build, Connect and Twin — each one reads
        what the others recorded, so the model prices the BOQ and the site checks the plan.
      </p>
      <h3 className="mt-5 font-mono text-[11px] font-bold tracking-[0.16em] text-[#dcb87a]">PROFESSIONAL TRUST</h3>
      <dl className="mt-2 space-y-3">
        {principles.map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm font-bold">{k}</dt>
            <dd className="text-sm leading-relaxed text-slate-400">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" onClick={() => onNavigate("roadmap")} className="min-h-10 rounded-md border border-white/15 px-3.5 text-sm font-semibold">
          What's built, what's proposed
        </button>
        <button type="button" onClick={() => onNavigate("admin")} className="min-h-10 rounded-md border border-white/15 px-3.5 text-sm font-semibold">
          Roles, audit & export
        </button>
      </div>
    </div>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "A";
}

function Profile({ projects, user, isOwner, onNavigate, onLanding, onAuth, onSignOut }: {
  projects: number; user: AppUser | null; isOwner: boolean;
  onNavigate: (t: string) => void; onLanding: () => void;
  onAuth: (mode: "signup" | "signin") => void; onSignOut: () => void;
}) {
  const name = user?.name ?? "Fatai Ogianalu";
  return (
    <div>
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#c19a5b] font-mono text-sm font-bold text-[#221806]" aria-hidden>
          {initials(name)}
        </span>
        <div className="min-w-0">
          <h2 className="truncate font-bold leading-tight tracking-tight">{name}</h2>
          <p className="font-mono text-[10px] tracking-wider text-[#dcb87a]">
            {user
              ? `${user.profession.toUpperCase()} · ${projects} PROJECT${projects === 1 ? "" : "S"}`
              : `FOUNDER · FULL ACCESS · ${projects} PROJECT${projects === 1 ? "" : "S"}`}
          </p>
          {user && <p className="truncate text-xs text-slate-400">{user.email}</p>}
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-slate-400">
        {user
          ? "This workspace is yours alone — separated on the server from the founder's workspace and from every other account. Your projects, directory and Intelligence conversations stay private to you."
          : "You're in the founder workspace. Signed-up users each get their own clean workspace, separated on the server from yours — Administration shows the account register as people join."}
      </p>
      <div className="mt-4 grid gap-1.5">
        {([
          ["intelligence", "Intelligence chat — ask the agents"],
          ["billing", "Billing & plans — subscriptions, invoices, credits"],
          ["design", "Design Studio — concept packs and PDF downloads"],
          ["market", "Market intelligence — prices and economic indicators"],
          ...(isOwner
            ? [["admin", "Administration — accounts, roles, audit, export"] as [string, string]]
            : [["admin", "Your account — profile, password, session"] as [string, string]]),
          ["roadmap", "Roadmap — phases 1 to 7, honestly staged"],
          ["dashboard", "Ecosystem home"],
          ["projects", "Projects"],
        ] as [string, string][]).map(([t, label]) => (
          <button key={t} type="button" onClick={() => onNavigate(t)}
            className="min-h-11 rounded-md border border-white/15 px-3.5 text-left text-sm font-semibold hover:border-[#2fb6d9]">
            {label}
          </button>
        ))}
        <button type="button" onClick={onLanding}
          className="min-h-11 rounded-md border border-white/15 px-3.5 text-left text-sm font-semibold hover:border-[#2fb6d9]">
          View the public launch page ↗
        </button>
        {user ? (
          <button type="button" onClick={onSignOut}
            className="min-h-11 rounded-md border border-red-400/50 px-3.5 text-left text-sm font-bold text-red-300 hover:bg-red-500/10">
            Sign out
          </button>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => onAuth("signin")}
              className="min-h-11 rounded-md border border-white/15 px-3.5 text-sm font-semibold hover:border-[#2fb6d9]">
              Sign in
            </button>
            <button type="button" onClick={() => onAuth("signup")}
              className="min-h-11 rounded-md bg-[#2fb6d9] px-3.5 text-sm font-bold text-[#03202b] hover:bg-[#55c7e6]">
              Sign up
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
