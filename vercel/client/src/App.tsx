import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, setSessionToken } from "./api";
import type { AppUser, InitialMfaStep } from "./Auth";
import { oauthCallbackParams } from "./Auth";
import { Shell } from "./Shell";
import { DIVISIONS, STAGES, divisionById, placeLabel } from "./data";
import { AppIcon, BrandMark, divisionIcon } from "./AppIcons";
import { DIVISION_ART, DIVISION_ENV } from "./DivisionHeader";
import { DivisionSignature, divisionGuide } from "./Guidance";
import {
  filterAttention, loadDevicePrefs, saveDevicePrefs, type UserPrefs,
} from "./prefs";
import { setFormatPrefs } from "./data";

/* Code-split views: the public launch page, the workspace shell and each
   heavy division load only when opened, so first paint carries the shell
   and the view actually requested — not the whole platform. */
const Landing = lazy(() => import("./Landing").then((m) => ({ default: m.Landing })));
const AuthScreen = lazy(() => import("./Auth").then((m) => ({ default: m.AuthScreen })));
const AccountPage = lazy(() => import("./Auth").then((m) => ({ default: m.AccountPage })));
const OAuthCallbackHandler = lazy(() => import("./Auth").then((m) => ({ default: m.OAuthCallbackHandler })));
const IntelligenceChat = lazy(() => import("./IntelligenceChat").then((m) => ({ default: m.IntelligenceChat })));
const FieldMode = lazy(() => import("./FieldMode").then((m) => ({ default: m.FieldMode })));
const Workspace = lazy(() => import("./Workspace").then((m) => ({ default: m.Workspace })));
const WorkspaceHub = lazy(() => import("./WorkspaceHub").then((m) => ({ default: m.WorkspaceHub })));
const Dashboard = lazy(() => import("./Dashboard").then((m) => ({ default: m.Dashboard })));
const ConnectPage = lazy(() => import("./Connect").then((m) => ({ default: m.ConnectPage })));
const AdminPage = lazy(() => import("./Admin").then((m) => ({ default: m.AdminPage })));
const RoadmapPage = lazy(() => import("./Roadmap").then((m) => ({ default: m.RoadmapPage })));
const ProjectForm = lazy(() => import("./ProjectForm").then((m) => ({ default: m.ProjectForm })));
const BillingPage = lazy(() => import("./Billing").then((m) => ({ default: m.BillingPage })));
const MarketPage = lazy(() => import("./Market").then((m) => ({ default: m.MarketPage })));
const DesignStudio = lazy(() => import("./DesignStudio").then((m) => ({ default: m.DesignStudio })));
const StandardsPage = lazy(() => import("./Production").then((m) => ({ default: m.StandardsPage })));
const GuidedTour = lazy(() => import("./Tour").then((m) => ({ default: m.GuidedTour })));
const SettingsPage = lazy(() => import("./Settings").then((m) => ({ default: m.SettingsPage })));
const IntegrationsPage = lazy(() => import("./Production").then((m) => ({ default: m.IntegrationsPage })));

function ViewLoading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="mx-auto max-w-6xl px-3 pb-8 pt-3 sm:px-4" role="status" aria-label={`${label} loading`}>
      <section className="app-panel px-5 py-8">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">ARCHSPHERE</p>
        <p className="mt-2 text-lg font-bold tracking-tight">{label}…</p>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
          <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent)]" />
        </div>
      </section>
    </div>
  );
}

/**
 * A blank white page must be impossible. Any screen that throws while
 * rendering (or whose code chunk fails to load) lands here instead:
 * a named screen, what happened in plain words, Retry, and two working
 * ways out. Keyed by route in App, so navigating away always recovers.
 */
class ScreenBoundary extends Component<
  { label: string; onHome: () => void; onProjects: () => void; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto max-w-3xl px-3 pb-8 pt-3 sm:px-4">
        <section className="app-panel px-5 py-7 sm:px-7" role="alert" aria-label={`${this.props.label} could not open`}>
          <p className="text-xs font-semibold text-[var(--accent-soft)]">ARCHSPHERE · {this.props.label}</p>
          <h1 className="page-title mt-1.5">This screen couldn't open</h1>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-[var(--dim)]">
            Something interrupted {this.props.label} while it was loading. Your projects
            and records are unchanged. Retry the screen, or step back to Home or
            Projects — every route leads to a real screen, never a blank page.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" onClick={() => this.setState({ failed: false })}
              className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
              Retry {this.props.label}
            </button>
            <button type="button" onClick={this.props.onHome} className="app-tool min-h-11">Go to Home</button>
            <button type="button" onClick={this.props.onProjects} className="app-tool min-h-11">Go to Projects</button>
          </div>
        </section>
      </div>
    );
  }
}

export type SettingsCategory =
  | "account" | "workspace" | "team" | "notifications"
  | "security" | "integrations" | "billing" | "preferences";
export const SETTINGS_CATEGORY_LABELS: Record<SettingsCategory, string> = {
  account: "My Account", workspace: "Workspace", team: "Team and Access",
  notifications: "Notifications", security: "Security",
  integrations: "Integrations", billing: "Billing", preferences: "Preferences",
};
const isSettingsCategory = (v: string | undefined): v is SettingsCategory =>
  v != null && v in SETTINGS_CATEGORY_LABELS;

type View =
  | { kind: "boot" }
  | { kind: "landing" }
  | { kind: "auth"; mode: "signup" | "signin" }
  | { kind: "chat" }
  | { kind: "field" }
  | { kind: "account" }
  | { kind: "dashboard"; focus?: "home" | "projects" }
  | { kind: "connect"; tab?: "partners" }
  | { kind: "admin" }
  | { kind: "roadmap" }
  | { kind: "billing" }
  | { kind: "market" }
  | { kind: "design" }
  | { kind: "standards" }
  | { kind: "integrations" }
  | { kind: "settings"; category?: SettingsCategory | null }
  | { kind: "create" }
  | { kind: "workspace" }
  | { kind: "needsProject"; division: string }
  | { kind: "project"; id: number; tab: string };

const STORAGE_KEY = "archsphere-current-project";

/* One theme rule everywhere (landing, sign-in, workspace): LIGHT is
   the default for every new visitor and every new account. The theme
   changes only on an explicit tap — in Settings (Light / Dark /
   System) or on a quick Light/Dark switch, which writes the same
   saved choice. It never follows the phone's dark setting by default
   and never flips on drag, swipe, scroll or pull-to-refresh: a
   refresh simply re-reads the saved choice. The choice is kept on
   this device and, for a signed-in account, on the account itself
   (app_users.theme_preference), so it survives refresh, sign-out /
   sign-in and reopening the app. */
export type ThemePref = "dark" | "light";
export type ThemeChoice = "light" | "dark" | "system";
const THEME_KEY = "archsphere-theme-choice";
/* The pre-Settings key held only light/dark from the old toggle, whose
   dark could arrive by accident (system-dark default after a drag
   refresh). It is retired, not migrated: everyone starts light and
   chooses again deliberately. */
const LEGACY_THEME_KEY = "archsphere-theme";
function loadThemeChoice(): ThemeChoice {
  try {
    localStorage.removeItem(LEGACY_THEME_KEY);
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch { /* private mode; the session still starts light */ }
  return "light";
}
function saveThemeChoice(choice: ThemeChoice) {
  try { localStorage.setItem(THEME_KEY, choice); } catch { /* private mode */ }
}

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
    case "connect": return view.tab === "partners" ? "#/connect/partners" : "#/connect";
    case "admin": return "#/admin";
    case "roadmap": return "#/roadmap";
    case "billing": return "#/billing";
    case "market": return "#/market";
    case "design": return "#/design-studio";
    case "standards": return "#/standards";
    case "integrations": return "#/integrations";
    case "settings": return view.category ? `#/settings/${view.category}` : "#/settings";
    case "create": return "#/projects/new";
    case "workspace": return "#/workspace";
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
    case "connect": return a === "partners" ? { kind: "connect", tab: "partners" } : { kind: "connect" };
    case "admin": return { kind: "admin" };
    case "roadmap": return { kind: "roadmap" };
    case "billing": return { kind: "billing" };
    case "market": return { kind: "market" };
    case "design-studio": case "design": return { kind: "design" };
    case "standards": return { kind: "standards" };
    case "integrations": return { kind: "integrations" };
    case "settings": return { kind: "settings", category: isSettingsCategory(a) ? a : null };
    case "workspace": return { kind: "workspace" };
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
  /* The opening splash: the ARCHSPHERE logo first, briefly, before the
     landing / sign-up page or the workspace — every open, then it gets
     out of the way on its own (or on a tap). Data loads behind it. */
  const [splashDone, setSplashDone] = useState(false);
  useEffect(() => {
    let reduced = false;
    try { reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { /* keep the brief splash */ }
    const t = window.setTimeout(() => setSplashDone(true), reduced ? 500 : 1700);
    return () => window.clearTimeout(t);
  }, []);
  const [oauthCallback, setOauthCallback] = useState(() => oauthCallbackParams() !== null);
  const [authInitialError, setAuthInitialError] = useState("");
  const [authInitialMfa, setAuthInitialMfa] = useState<InitialMfaStep | null>(null);
  const [accountNotice, setAccountNotice] = useState("");
  const [currentProjectId, setCurrentProjectId] = useState<number | null>(() => {
    try {
      const saved = Number(localStorage.getItem(STORAGE_KEY));
      return saved > 0 ? saved : null;
    } catch { return null; }
  });
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>(loadThemeChoice);
  const [systemDark, setSystemDark] = useState<boolean>(() => {
    try { return window.matchMedia("(prefers-color-scheme: dark)").matches; }
    catch { return false; }
  });
  /* "System" is the only choice that listens to the phone setting, and
     only because the user explicitly picked it in Settings. */
  useEffect(() => {
    let mq: MediaQueryList;
    try { mq = window.matchMedia("(prefers-color-scheme: dark)"); }
    catch { return; }
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const theme: ThemePref =
    themeChoice === "system" ? (systemDark ? "dark" : "light") : themeChoice;
  /* Browser chrome follows the same resolved theme, so a refresh can
     never paint a black frame around a light app (or the reverse). */
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#102A56" : "#F7FAFF");
    const scheme = document.querySelector('meta[name="color-scheme"]');
    if (scheme) scheme.setAttribute("content", theme);
  }, [theme]);
  const queryClient = useQueryClient();
  const intendedRef = useRef<View | null>(null);
  const viewRef = useRef<View>({ kind: "boot" });
  // ARCHSPHERE opens as an app: the owner boots straight into the native
  // workspace, while a public visitor gets the launch page as the front
  // door. The server decides which — the client never guesses.
  const access = useQuery({ queryKey: ["access"], queryFn: () => api.getAccess({}) });
  const [userOverride, setUserOverride] = useState<AppUser | null | undefined>(undefined);
  /* The example type tapped on Home, carried into Projects (banner) and
     then into New project (type pre-filled). Kept in sessionStorage so a
     refresh on Projects keeps the "Start a … project" banner. */
  const [initialProjectType, setInitialProjectTypeState] = useState<string | undefined>(() => {
    try { return sessionStorage.getItem("archsphere-pending-type") ?? undefined; }
    catch { return undefined; }
  });
  const setInitialProjectType = (type: string | undefined) => {
    setInitialProjectTypeState(type);
    try {
      if (type) sessionStorage.setItem("archsphere-pending-type", type);
      else sessionStorage.removeItem("archsphere-pending-type");
    } catch { /* private mode; the in-memory value still carries the flow */ }
  };
  /* The division the user came from when they tapped Create on a division
     gate. Carried through New project so creation lands directly on that
     division's tab — the project model stays one shared record; only the
     landing tab remembers where the user started. Kept in sessionStorage
     so a refresh on New project keeps the destination. */
  const [pendingDivision, setPendingDivisionState] = useState<string | undefined>(() => {
    try {
      const saved = sessionStorage.getItem("archsphere-pending-division") ?? undefined;
      return saved && DIVISIONS.some((d) => d.id === saved) ? saved : undefined;
    } catch { return undefined; }
  });
  const setPendingDivision = (division: string | undefined) => {
    setPendingDivisionState(division);
    try {
      if (division) sessionStorage.setItem("archsphere-pending-division", division);
      else sessionStorage.removeItem("archsphere-pending-division");
    } catch { /* private mode; the in-memory value still carries the flow */ }
  };
  const user = userOverride !== undefined ? userOverride : (access.data?.user ?? null);
  const isOwner = access.data?.isOwner === true && !user;
  /* The one writer of the theme choice: Settings and every quick
     Light/Dark switch go through here, so they can never disagree.
     Applies immediately, saves on this device, and for a signed-in
     account saves on the account too. Resolves true when there is no
     account copy to save or it saved. */
  const applyThemeChoice = async (choice: ThemeChoice): Promise<boolean> => {
    setThemeChoice(choice);
    saveThemeChoice(choice);
    if (!user) return true;
    try {
      await api.setThemePreference({ themePreference: choice });
      return true;
    } catch { return false; }
  };
  const toggleTheme = () => {
    void applyThemeChoice(theme === "dark" ? "light" : "dark");
  };
  /* Settings choices beyond appearance (language/region, currency,
     units, notifications): same one-writer rule as the theme. Device
     copy always; account copy when signed in, so they follow sign-in.
     The founder's choices live on the device. */
  const [prefs, setPrefs] = useState<UserPrefs>(loadDevicePrefs);
  useEffect(() => { setFormatPrefs(prefs); }, [prefs]);
  const applyPrefs = async (next: UserPrefs): Promise<boolean> => {
    setPrefs(next);
    saveDevicePrefs(next);
    if (!user) return true;
    try {
      const r = await api.updateSettings({
        language: next.language as "en-GB" | "en-US" | "fr-FR" | "es-ES" | "pt-PT" | "ar-EG",
        regionCountry: next.regionCountry,
        displayCurrency: next.displayCurrency,
        units: next.units,
        notif: next.notif,
      });
      setPrefs(r.prefs);
      saveDevicePrefs(r.prefs);
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      return true;
    } catch { return false; }
  };
  const appliedAccountPrefsRef = useRef<number | null>(null);
  useEffect(() => {
    const accountUser = access.data?.user;
    if (!accountUser || appliedAccountPrefsRef.current === accountUser.id) return;
    appliedAccountPrefsRef.current = accountUser.id;
    setPrefs(accountUser.prefs);
    saveDevicePrefs(accountUser.prefs);
  }, [access.data?.user]);
  /* Sign-in / reopening with a session: the account's saved choice is
     the truth (it may have been set on another device) and is mirrored
     onto this device. Applied once per account per session so a later
     refetch can never undo a fresh tap. */
  const appliedAccountThemeRef = useRef<number | null>(null);
  useEffect(() => {
    const accountUser = access.data?.user;
    if (!accountUser || appliedAccountThemeRef.current === accountUser.id) return;
    appliedAccountThemeRef.current = accountUser.id;
    setThemeChoice(accountUser.themePreference);
    saveThemeChoice(accountUser.themePreference);
  }, [access.data?.user]);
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
    if (oauthCallback) return;
    if (view.kind !== "boot") return;
    if (access.data) {
      // A limited MFA-setup session (password passed, enrolment owed)
      // must not land in the workspace: send it to sign in again, and
      // the password step returns the enrolment screen instead.
      if (access.data.mfaSetupRequired) {
        setView({ kind: "auth", mode: "signin" });
        window.history.replaceState(null, "", "#/signin");
        return;
      }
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
  }, [view.kind, access.data, access.isError, oauthCallback]);

  /* Browser back / forward and pasted deep links. */
  useEffect(() => {
    const onHash = () => {
      if (viewRef.current.kind === "boot") return;
      const target = viewFromHash(window.location.hash);
      if (!target) {
        // An unknown or mistyped link still lands on a real screen.
        if (window.location.hash.startsWith("#/")) {
          setView({ kind: "dashboard", focus: "home" });
          window.history.replaceState(null, "", "#/home");
        }
        return;
      }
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

  /* Session-lost guard. The boot effect only runs once, so a session
     that stops resolving mid-visit (expired, revoked, or — the
     2026-12-23 live bug — lost by the hosting layer) used to leave the
     user inside a workspace shell where every screen refused them as a
     guest while the header still showed their initials. When the
     server says "guest" and the view needs a workspace, say so plainly
     and go to sign-in, remembering where they were. A network error is
     not a guest verdict: access.data is undefined then, and nothing
     moves. */
  useEffect(() => {
    if (oauthCallback || view.kind === "boot" || isPublicView(view)) return;
    const a = access.data;
    if (!a || a.isOwner || a.user || a.mfaSetupRequired) return;
    intendedRef.current = view;
    setUserOverride(null);
    setSessionToken(null);
    setAuthInitialError(
      "Your session couldn't be verified, so the workspace closed to protect your projects. Sign in again to continue — if sign-in says the email and password don't match, create the account again with the same email.",
    );
    setView({ kind: "auth", mode: "signin" });
    window.history.replaceState(null, "", "#/signin");
  }, [access.data, view, oauthCallback]);

  // The public launch page never loads workspace data.
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
    enabled: view.kind !== "landing" && view.kind !== "boot" && view.kind !== "auth",
  });
  const projects = dashboard.data?.projects ?? [];

  /* Guided-tour state lives with the other hooks, above every early
     return — hook order must never depend on the current view. */
  const [tourOpen, setTourOpen] = useState(false);
  const tourDecidedRef = useRef(false);
  useEffect(() => {
    /* Wait for the account read as well as the dashboard: deciding on
       dashboard alone races sign-in and re-shows the tour to an account
       that already finished it on another device. */
    if (tourDecidedRef.current || !dashboard.data || !access.data) return;
    tourDecidedRef.current = true;
    let deviceDone = false;
    try { deviceDone = localStorage.getItem("archsphere-tour-done") === "1"; } catch { /* private mode */ }
    if (!deviceDone && !(access.data.user?.tourDone)) setTourOpen(true);
  }, [dashboard.data, access.data]);
  useEffect(() => {
    const replay = () => setTourOpen(true);
    window.addEventListener("archsphere:replay-tour", replay);
    return () => window.removeEventListener("archsphere:replay-tour", replay);
  }, []);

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
    // Billing notifications carry projectId 0: they open Billing, not a project.
    if (id === 0 || tab === "billing") return go({ kind: "billing" });
    setCurrentProjectId(id);
    go({ kind: "project", id, tab });
  };
  const startProject = (projectType?: string, division?: string) => {
    setInitialProjectType(projectType);
    /* Only a division gate sets a landing division; every other Create
       entry point clears it, so a stale division can never hijack a
       later, unrelated project creation. */
    setPendingDivision(division);
    go({ kind: "create" });
  };
  /* Home's example structures take the user to Projects, carrying the
     type — Projects is the working structure, not the gallery again. */
  const goProjects = (projectType?: string) => {
    setInitialProjectType(projectType);
    go({ kind: "dashboard", focus: "projects" });
  };
  /* Founder test project: ensure the one-time seed has run, then open
     Complete Test House immediately on first sign-in/open — once per
     identity on this device, only from Home, never over a deep link,
     and never again after he deletes it (the server tombstones it). */
  const founderTestRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isOwner && !user) return;
    if (view.kind === "boot" || view.kind === "landing" || view.kind === "auth") return;
    const identityKey = isOwner ? "owner" : `user:${user!.id}`;
    if (founderTestRef.current === identityKey) return;
    founderTestRef.current = identityKey;
    let cancelled = false;
    api.ensureFounderTestProject({})
      .then(async (r) => {
        if (cancelled) return;
        await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
        if (r.projectId == null) return;
        const flagKey = `archsphere-founder-test-opened-${identityKey}`;
        let opened = false;
        try { opened = localStorage.getItem(flagKey) === "1"; } catch { /* private mode */ }
        if (opened || viewRef.current.kind !== "dashboard") return;
        try { localStorage.setItem(flagKey, "1"); } catch { /* private mode */ }
        setCurrentProjectId(r.projectId);
        go({ kind: "project", id: r.projectId, tab: "overview" });
      })
      .catch(() => { /* the workspace still opens; the seed retries next sign-in */ });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner, user?.id, view.kind]);

  const onAuthDone = (signedInUser: AppUser) => {
    appliedAccountPrefsRef.current = signedInUser.id;
    setPrefs(signedInUser.prefs);
    saveDevicePrefs(signedInUser.prefs);
    appliedAccountThemeRef.current = signedInUser.id;
    setThemeChoice(signedInUser.themePreference);
    saveThemeChoice(signedInUser.themePreference);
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
    appliedAccountThemeRef.current = null;
    appliedAccountPrefsRef.current = null;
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

  if (!splashDone) return <SplashScreen onSkip={() => setSplashDone(true)} />;

  if (oauthCallback) {
    return (
      <Suspense fallback={<BootSplash theme={theme} />}>
        <OAuthCallbackHandler
          theme={theme}
          onDone={(signedInUser) => { setOauthCallback(false); onAuthDone(signedInUser); }}
          onLinked={(linkedUser, message) => {
            setOauthCallback(false);
            setUserOverride(linkedUser);
            setAccountNotice(message);
            queryClient.clear();
            go({ kind: "account" });
          }}
          onMfa={(step) => {
            setOauthCallback(false);
            setAuthInitialMfa(step);
            setAuthInitialError("");
            go({ kind: "auth", mode: "signin" });
          }}
          onError={(message) => {
            setOauthCallback(false);
            setAuthInitialError(message);
            setAuthInitialMfa(null);
            go({ kind: "auth", mode: "signin" });
          }}
        />
      </Suspense>
    );
  }

  if (view.kind === "boot") return <BootSplash theme={theme} />;

  if (view.kind === "landing") {
    return (
      <Suspense fallback={<BootSplash theme={theme} />}>
      <Landing
        onEnter={() => go({ kind: "dashboard" })}
        onAuth={(mode) => go({ kind: "auth", mode })}
        user={user}
        onSignOut={onSignOut}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
      </Suspense>
    );
  }

  if (view.kind === "auth") {
    return (
      <Suspense fallback={<BootSplash theme={theme} />}>
      <AuthScreen
        mode={view.mode}
        theme={theme}
        themeChoice={themeChoice}
        onToggleTheme={toggleTheme}
        onMode={(mode) => go({ kind: "auth", mode })}
        onDone={onAuthDone}
        onBack={() => go({ kind: "landing" })}
        initialError={authInitialError}
        initialMfaStep={authInitialMfa}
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
    view.kind === "dashboard" ? (view.focus === "projects" ? "Projects" : "Home")
    : view.kind === "project"
      ? view.tab === "overview" ? "Project structure"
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
    : view.kind === "settings" ? (view.category ? `Settings — ${SETTINGS_CATEGORY_LABELS[view.category]}` : "Settings")
    : view.kind === "create" ? "New project"
    : view.kind === "workspace" ? "Workspace"
    : view.kind === "connect" ? "Connect"
    : view.kind === "admin" ? (isOwner ? "Administration" : "Your account")
    : "Roadmap";

  /* First-minute guided tour: shown once to a first-time user — recorded
     on the account for signed-up users and on this device for the founder,
     so it never reappears on every sign-in or phone. Settings can replay
     it. It walks the real app: the user's first project when they have
     one, the labelled examples on Home when they do not. */
  const finishTour = () => {
    setTourOpen(false);
    try { localStorage.setItem("archsphere-tour-done", "1"); } catch { /* private mode */ }
    if (user) {
      setUserOverride({ ...user, tourDone: true });
      void api.completeTour({}).catch(() => undefined);
    }
  };
  const tourShowView = (structureView: "structure" | "materials" | "schedule") => {
    try { sessionStorage.setItem("archsphere-structure-view", structureView); } catch { /* private mode */ }
    const first = projects[0];
    if (first) {
      if (!(view.kind === "project" && view.id === first.id && view.tab === "overview"))
        openProjectTab(first.id, "overview");
      window.setTimeout(() =>
        window.dispatchEvent(new CustomEvent("archsphere:structure-view", { detail: structureView })), 450);
    } else if (view.kind !== "dashboard") {
      go({ kind: "dashboard", focus: "home" });
    }
  };

  const navigate = (target: string) => {
    if (target === "dashboard") return go({ kind: "dashboard", focus: "home" });
    if (target === "projects") return go({ kind: "dashboard", focus: "projects" });
    /* Workspace is a real screen of its own — the hub — never a redirect
       to Projects or to the current project's Structure. With no project
       it shows the no-project state and the seven divisions' previews;
       with one it shows that project and its divisions. */
    if (target === "workspace") {
      return go({ kind: "workspace" });
    }
    if (target === "admin") return go(isOwner ? { kind: "admin" } : { kind: "account" });
    if (target === "account") return go({ kind: "account" });
    if (target === "chat" || target === "intelligence") return go({ kind: "chat" });
    if (target === "field") return go({ kind: "field" });
    if (target === "system" || target === "connected" || target === "record" || target === "documents" || target === "overview") {
      if (currentProjectId != null) return go({ kind: "project", id: currentProjectId, tab: target });
      // No project open: Workspace is the real screen that picks one —
      // a tab is never a dead tap or a silent redirect to Projects.
      return go({ kind: "workspace" });
    }
    if (target === "roadmap") return go({ kind: "roadmap" });
    if (target === "billing") return go({ kind: "billing" });
    if (target === "market") return go({ kind: "market" });
    if (target === "design") return go({ kind: "design" });
    if (target === "standards") return go({ kind: "standards" });
    if (target === "integrations") return go({ kind: "integrations" });
    if (target === "settings") return go({ kind: "settings", category: null });
    if (target.startsWith("settings:")) {
      const category = target.slice("settings:".length);
      return go({ kind: "settings", category: isSettingsCategory(category) ? category : null });
    }
    // Division targets ("division:site" from the rail, the More drawer
    // and the project tree) open that division inside the current
    // project — including Intelligence, whose plain "intelligence"
    // target is the AI chat (bottom tab, Ask Intelligence). Connect is
    // both a division and the platform-wide directory; inside a project
    // it opens that project's team and suppliers.
    const division = target.startsWith("division:") ? target.slice("division:".length) : target;
    if (DIVISIONS.some((d) => d.id === division)) {
      if (currentProjectId != null) return go({ kind: "project", id: currentProjectId, tab: division });
      if (division === "connect") return go({ kind: "connect" });
      return go({ kind: "needsProject", division });
    }
  };

  return (
    <Shell
      active={active}
      viewLabel={viewLabel}
      theme={theme}
      themeChoice={themeChoice}
      onToggleTheme={toggleTheme}
      onThemeChoice={(choice) => { void applyThemeChoice(choice); }}
      projects={projects}
      currentProjectId={currentProjectId}
      attention={filterAttention(dashboard.data?.attention ?? [], prefs)}
      onNavigate={navigate}
      onSwitchProject={(id) => openProjectTab(id, view.kind === "project" ? view.tab : "overview")}
      onCreate={() => startProject()}
      onLanding={() => go({ kind: "landing" })}
      user={user}
      isOwner={isOwner}
      ownerAccount={access.data?.ownerAccount ?? null}
      onAuth={(mode) => go({ kind: "auth", mode })}
      onSignOut={onSignOut}
      onOpenProjectTab={openProjectTab}
      inWorkspace={view.kind === "project" || view.kind === "workspace"}
    >
      <ScreenBoundary key={view.kind === "settings" ? "settings" : hashForView(view)} label={viewLabel}
        onHome={() => go({ kind: "dashboard", focus: "home" })}
        onProjects={() => go({ kind: "dashboard", focus: "projects" })}>
      <Suspense fallback={<ViewLoading label={viewLabel} />}>
      {view.kind === "create" && (
        <div className="mx-auto grid max-w-6xl gap-3 px-3 pb-8 pt-3 sm:px-4 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section className="app-panel">
            <div className="app-panel-head px-4 py-4 sm:px-5">
              <p className="text-xs font-semibold text-[var(--accent-soft)]">New project · Stage One · essentials only</p>
              <h1 className="mt-1 page-title">Create a project in under a minute</h1>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
                A house, skyscraper, bridge, road, hospital, school, hotel, industrial plant or
                infrastructure scheme — in any country. Just the name, the type and the
                location, with a short description if you want one. The project opens
                straight into its Workspace, with the 3D structure ready. Everything
                else is added inside the project, when you need it.
              </p>
              {pendingDivision && (
                <p className="mt-3 max-w-2xl rounded-md border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color-mix(in_srgb,var(--accent)_8%,transparent)] px-3.5 py-2.5 text-sm leading-relaxed">
                  You came from <strong>{divisionById(pendingDivision).name}</strong> — create
                  the project and it opens straight into {divisionById(pendingDivision).name},
                  on the same shared record every division uses.
                  {pendingDivision === "site" && (
                    <> Finding the exact place below records the coordinates the weather
                    and live map inside Site run on — or add it inside the project later.</>
                  )}
                </p>
              )}
              <details className="explain">
                <summary>What comes after — Stage Two, inside the project</summary>
                <p className="max-w-2xl pb-1 text-sm leading-relaxed text-[var(--dim)]">
                  Client information, plot dimensions, land area, building specifications,
                  budget, number of floors, project team, timeline, documents and drawings,
                  and technical requirements — each added when it is needed, none of it
                  blocking creation. Nothing is removed; it simply waits inside the project.
                </p>
              </details>
            </div>
            <div className="p-4 sm:p-5">
              <ProjectForm
                initialType={initialProjectType}
                prefs={prefs}
                onDone={(id) => {
                  setInitialProjectType(undefined);
                  const landingTab = pendingDivision ?? "overview";
                  setPendingDivision(undefined);
                  queryClient.invalidateQueries({ queryKey: ["dashboard"] });
                  openProjectTab(id, landingTab);
                }}
                onCancel={() => {
                  if (pendingDivision) {
                    const division = pendingDivision;
                    setPendingDivision(undefined);
                    go({ kind: "needsProject", division });
                  } else {
                    go({ kind: "dashboard", focus: "projects" });
                  }
                }}
              />
            </div>
          </section>
          <aside className="app-panel h-fit">
            <div className="app-panel-head px-4 py-3">
              <p className="text-xs font-semibold text-[var(--accent-soft)]">Created automatically for you</p>
              <h2 className="mt-0.5 font-bold tracking-tight">Your Workspace opens straight away</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                The moment the project is created, its Workspace opens into this
                structure — 3D model first — all from the project's real record.
                Stage Two details are added from there, whenever you are ready.
              </p>
            </div>
            <ul className="divide-y divide-[var(--border)]">
              {([
                ["model", "3D structure", "Model tree, large 3D model and properties inspector"],
                ["layers", "Material quantity", "Measured materials and the BOQ register"],
                ["schedule", "Schedule Gantt", "Programme phases and dated tasks"],
                ["grid", "BIM explorer", "The model data as a queryable grid"],
                ["documents", "Documents & site", "Files, site photos and field records"],
              ] as const).map(([icon, name, tagline]) => (
                <li key={name} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]">
                    <AppIcon name={icon} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold leading-tight">{name}</span>
                    <span className="block text-xs leading-relaxed text-[var(--dim)]">{tagline}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="border-t border-[var(--border)] px-4 py-3 text-[13px] leading-relaxed text-[var(--dim)]">
              Plus the seven divisions, 14 stages and one shared record — all
              countries, all project types.
            </p>
          </aside>
        </div>
      )}

      {view.kind === "dashboard" && (
        <Dashboard
          data={dashboard.data
            ? { ...dashboard.data, attention: filterAttention(dashboard.data.attention, prefs) }
            : dashboard.data}
          loading={dashboard.isPending}
          error={dashboard.isError}
          errorMessage={dashboard.error instanceof Error ? dashboard.error.message : undefined}
          onSignIn={() => go({ kind: "auth", mode: "signin" })}
          focus={view.focus ?? "home"}
          currentProjectId={currentProjectId}
          onOpen={(id) => openProjectTab(id, "overview")}
          onOpenTab={openProjectTab}
          onSelectProject={setCurrentProjectId}
          onCreate={startProject}
          openConnect={() => go({ kind: "connect" })}
          isOwner={isOwner}
          onChat={() => go({ kind: "chat" })}
          onDesign={() => go({ kind: "design" })}
          onMarket={() => go({ kind: "market" })}
          onBilling={() => go({ kind: "billing" })}
          onRetry={() => void dashboard.refetch()}
          onGoProjects={goProjects}
          pendingType={initialProjectType}
          onClearPendingType={() => setInitialProjectType(undefined)}
          workspaceName={user?.organisation?.trim() || (isOwner ? "Founder workspace" : undefined)}
          onOpenDivision={(division) => navigate(`division:${division}`)}
        />
      )}

      {view.kind === "chat" && (
        <IntelligenceChat
          projects={projects}
          currentProjectId={currentProjectId}
          onSelectProject={setCurrentProjectId}
          onCreateProject={() => startProject()}
          onDesignStudio={() => go({ kind: "design" })}
          onOpenProjectTab={openProjectTab}
        />
      )}

      {view.kind === "account" && user && (
        <>
          {accountNotice && (
            <p role="status" className="mx-auto mt-3 w-full max-w-6xl rounded-md border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-4 py-3 text-sm font-semibold text-[var(--success)]">
              {accountNotice}
            </p>
          )}
          <AccountPage user={user} onUser={setUserOverride} onSignOut={onSignOut} onBilling={() => go({ kind: "billing" })} />
        </>
      )}
      {view.kind === "account" && !user && (
        <div className="mx-auto max-w-2xl px-4 py-10">
          <section className="app-panel px-5 py-6">
            <h1 className="page-title">You're in the founder workspace</h1>
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
              Account settings belong to signed-up users. Create an account to see exactly what
              a new user gets — their own clean workspace — then sign out to return here.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => go({ kind: "billing" })}
                className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
                Founder billing & commercial model
              </button>
              <button type="button" onClick={() => go({ kind: "auth", mode: "signup" })}
                className="min-h-11 rounded-md border border-[var(--border)] px-5 text-sm font-bold">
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
          onCreateProject={() => startProject()}
          onOpenProjectTab={openProjectTab}
        />
      )}

      {view.kind === "connect" && <ConnectPage key={view.tab ?? "directory"} initialTab={view.tab} onOpenProject={(id) => openProjectTab(id, "connect")} onBilling={() => go({ kind: "billing" })} />}

      {view.kind === "admin" && isOwner && (
        <AdminPage onOpenProject={(id) => openProjectTab(id, "record")} onRoadmap={() => go({ kind: "roadmap" })} />
      )}
      {view.kind === "admin" && !isOwner && user && (
        <AccountPage user={user} onUser={setUserOverride} onSignOut={onSignOut} onBilling={() => go({ kind: "billing" })} />
      )}

      {view.kind === "roadmap" && <RoadmapPage />}

      {view.kind === "billing" && <BillingPage isOwner={isOwner} />}
      {view.kind === "market" && <MarketPage onOpenProjectTab={openProjectTab} onOpenConnect={() => go({ kind: "connect", tab: "partners" })} />}
      {view.kind === "design" && (
        <DesignStudio onOpenProject={(id) => openProjectTab(id, "studio")} />
      )}
      {view.kind === "standards" && <StandardsPage />}
      {view.kind === "integrations" && <IntegrationsPage />}
      {view.kind === "settings" && (
        <SettingsPage
          choice={themeChoice}
          resolved={theme}
          onChoose={applyThemeChoice}
          prefs={prefs}
          onPrefs={applyPrefs}
          user={user}
          isOwner={isOwner}
          onNavigate={navigate}
          onSignOut={onSignOut}
          onUser={setUserOverride}
          initialCategory={view.category ?? null}
          onCategoryChange={(category) => go({ kind: "settings", category })}
        />
      )}

      {view.kind === "workspace" && (
        <WorkspaceHub
          projects={projects}
          currentProjectId={currentProjectId}
          loading={dashboard.isPending}
          error={dashboard.isError}
          errorMessage={dashboard.error instanceof Error ? dashboard.error.message : undefined}
          onRetry={() => void dashboard.refetch()}
          onOpenTab={openProjectTab}
          onSelectProject={setCurrentProjectId}
          onOpenDivision={(division) => go({ kind: "needsProject", division })}
          onCreate={() => startProject()}
          onGoProjects={goProjects}
          onGoHome={() => go({ kind: "dashboard", focus: "home" })}
        />
      )}

      {view.kind === "needsProject" && (
        <NeedsProject
          division={view.division}
          projects={projects}
          loading={dashboard.isPending}
          error={dashboard.isError}
          onRetry={() => void dashboard.refetch()}
          onPick={(id) => openProjectTab(id, view.division)}
          onCreate={() => startProject(undefined, view.division)}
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
      </ScreenBoundary>
      {tourOpen && (
        <Suspense fallback={null}>
          <GuidedTour
            hasProject={projects.length > 0}
            onShowView={tourShowView}
            onCreateProject={() => startProject()}
            onExploreDivisions={() => go({ kind: "workspace" })}
            onDone={finishTour}
          />
        </Suspense>
      )}
    </Shell>
  );
}

/**
 * What each division will actually contain once a project exists — shown
 * on the gate so Site, Engineering, Studio and the rest never look like
 * the same screen wearing a different name. Every item names a panel or
 * register that really ships inside that division's tab; nothing here is
 * a mock-up of a tool that does not exist.
 */
const DIVISION_PREVIEW: Record<string, { title: string; detail: string }[]> = {
  intelligence: [
    { title: "Shared Intelligence Foundation", detail: "Building Intelligence Engine, Design-to-Cost, Change Impact Engine and AI Project Director — one record read by all seven divisions, with a strip in every division." },
    { title: "Specialised agents", detail: "Architecture, engineering, site, regulations, cost and construction agents reading the same project record — not one generic chatbot." },
    { title: "Intelligence brief", detail: "Facts, assumptions and estimates kept apart, with sources, confidence and what still needs human review." },
    { title: "Suggested next tasks", detail: "Next actions drawn from what is actually recorded on this project, not generic advice." },
    { title: "Standing warnings", detail: "Gaps and risks Intelligence can see across the other divisions, named plainly." },
  ],
  site: [
    { title: "Weather & climate for building here", detail: "At the top of Site: live current weather, 7-day forecast and typical climate for the project's coordinates, with a plain-language building verdict." },
    { title: "Map canvas", detail: "Boundaries, dimensions, setbacks, orientation and coverage turned into real numbers." },
    { title: "Live GIS", detail: "Further down Site: the live OpenStreetMap place, map and nearby features within 500 m of the recorded coordinates." },
    { title: "Feasibility report", detail: "An appraisal from your own numbers, read with the place's weather and climate." },
  ],
  studio: [
    { title: "Floor plan & drafting sheet", detail: "Spaces modelled on the plan become the project's real rooms." },
    { title: "3D model viewport", detail: "Model tree, large 3D model and properties inspector, built from those rooms." },
    { title: "Areas, takeoff & revisions", detail: "Schedule of areas, quantity takeoff and the revision timeline for drawings and model." },
    { title: "Shaded render", detail: "The model's real volumes in a material palette, for decisions and client conversations." },
  ],
  engineering: [
    { title: "Disciplines", detail: "Structural, civil, electrical, mechanical / HVAC, plumbing, fire and more — coordinated on one record." },
    { title: "Clash review", detail: "An automated coordination run across disciplines, with issues and reviews to work through." },
    { title: "Engineering checks register", detail: "Checks worked with a named checker; preliminary calculation sheets show method and assumptions, and are never certified design." },
    { title: "Approval records", detail: "Engineering approvals recorded against the project, not buried in email." },
  ],
  build: [
    { title: "Bill of quantities", detail: "Measured lines priced from your recorded rates and quotations — prices are never invented." },
    { title: "Construction programme", detail: "A schedule Gantt built from the project's real dated phases and tasks." },
    { title: "Procurement", detail: "Supplier quotations and orders tracked through delivery to installation." },
    { title: "Valuations & progress", detail: "Valuations, cashflow and progress measured against the budget." },
  ],
  connect: [
    { title: "Project team", detail: "The architect, engineers, QS and contractor attached to this project." },
    { title: "Firms & professionals", detail: "The directory of profiles and firms, with verification labels that stay honest." },
    { title: "Suppliers & quotations", detail: "Quoted prices from suppliers that can become a real BOQ rate in Build." },
    { title: "Marketplace", detail: "Materials, equipment and services from the businesses of the built environment." },
  ],
  twin: [
    { title: "Asset register", detail: "Assets, warranties and the handover record for the finished building." },
    { title: "Maintenance history", detail: "Inspection and maintenance rhythm kept per asset, across the building's life." },
    { title: "As-built completeness", detail: "How complete the handover record really is, shown honestly." },
    { title: "Meter readings", detail: "Source-labelled readings — manual, bill or named meter — never pretend telemetry." },
  ],
};

/**
 * Divisions aren't free-floating tools; they work on a project's record.
 * When nothing is selected, the shell asks rather than opening an empty
 * imitation of the division — but the gate is division-aware: each
 * division previews its own contents, and creating from here lands
 * directly on that division's tab.
 */
function NeedsProject({ division, projects, loading, error, onRetry, onPick, onCreate }: {
  division: string;
  projects: { id: number; name: string; type: string; location: string; country: string }[];
  loading: boolean;
  error?: boolean;
  onRetry?: () => void;
  onPick: (id: number) => void;
  onCreate: () => void;
}) {
  const d = divisionById(division);
  const art = DIVISION_ART[d.id];
  return (
    <div className="mx-auto max-w-4xl px-3 pb-8 pt-3 sm:px-4">
      <section className="app-panel">
        <div className="on-dark relative flex items-start gap-4 overflow-hidden bg-[var(--ink)] px-4 py-5 sm:px-5">
          {art && <img decoding="async" src={art.src} srcSet={art.srcSet} sizes="(max-width: 640px) 100vw, 62vw" alt="" aria-hidden className="pointer-events-none absolute inset-y-0 right-0 h-full w-full object-cover opacity-45 sm:w-[62%]" />}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#102A56] via-[#102A56]/90 to-[#102A56]/25" aria-hidden />
          <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-black/35 text-[var(--accent-soft)]">
            <AppIcon name={divisionIcon(d.id)} className="h-7 w-7" />
          </span>
          <div className="relative min-w-0">
            <p className="section-label"><span className="code-label text-[var(--accent-soft)]">{d.code} / 07</span> · {DIVISION_ENV[d.id]?.environment}</p>
            <h1 className="mt-1 page-title text-[var(--text)]">{d.name} works on a project</h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
              {divisionGuide(d.id).plain}
            </p>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
              Pick the project it should open inside — after that, every division stays
              with that project until you switch.
            </p>
            <DivisionSignature divisionId={d.id} />
            <p className="mt-2 flex flex-wrap items-center gap-1" aria-label={`Lifecycle stages ${d.name} serves`}>
              <span className="text-xs font-semibold text-[var(--dim)]">Serves</span>
              {d.stages.map((s) => (
                <span key={s} className="rounded border border-[var(--border)] bg-black/30 px-2 py-0.5 text-xs font-semibold text-[var(--dim)]">
                  <span className="code-label text-[var(--accent-soft)]">{String(s + 1).padStart(2, "0")}</span> {STAGES[s]?.name}
                </span>
              ))}
            </p>
          </div>
        </div>
        <div className="px-4 pb-5 sm:px-5">
        <section aria-label={`${d.name} preview`} className="mt-5">
          <h2 className="section-title">Inside {d.name}, once a project exists</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            This is {d.name}'s own workbench — every division has a different one,
            all reading the same shared project record.
          </p>
          <ul className="mt-3 grid gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--border)] sm:grid-cols-2">
            {(DIVISION_PREVIEW[d.id] ?? []).map((item) => (
              <li key={item.title} className="bg-[var(--surface)] px-4 py-3.5">
                <p className="flex items-baseline gap-2 text-sm font-bold leading-snug">
                  <span aria-hidden className="text-[var(--accent-soft)]">✓</span>
                  {item.title}
                </p>
                <p className="mt-1 pl-5 text-sm leading-relaxed text-[var(--dim)]">{item.detail}</p>
              </li>
            ))}
          </ul>
          {d.id === "site" && (
            <div className="mt-3 rounded-lg border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color-mix(in_srgb,var(--accent)_8%,transparent)] px-4 py-3.5">
              <p className="text-sm font-bold leading-snug">
                Weather &amp; live map live inside Site once a project with coordinates exists
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                There is no weather or map to show before then — both run on the
                project's real place. Once the project exists: open its{" "}
                <strong className="text-[var(--text)]">Site</strong> tab for{" "}
                <strong className="text-[var(--text)]">“Weather &amp; climate for building here”</strong>{" "}
                at the top, then scroll down to{" "}
                <strong className="text-[var(--text)]">Live GIS</strong> for the live map.
                The project's Structure overview also carries a{" "}
                <strong className="text-[var(--text)]">“Location &amp; live weather”</strong> card.
              </p>
            </div>
          )}
        </section>
      {error ? (
        <div className="mt-6 rounded-xl border border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[var(--surface)] px-6 py-8" role="alert">
          <p className="font-bold">Couldn't load your projects for {d.name}.</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            The connection or server didn't answer. Your projects are unchanged —
            retry, or create a project and {d.name} opens on it straight away.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {onRetry && (
              <button type="button" onClick={onRetry}
                className="min-h-11 rounded-lg bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">Retry</button>
            )}
            <button type="button" onClick={onCreate} className="app-tool min-h-11">Create a project</button>
          </div>
        </div>
      ) : loading ? (
        <div className="mt-8" role="status" aria-label={`Loading projects for ${d.name}`}>
          <p className="font-semibold">Reading your projects…</p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
            <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent)]" />
          </div>
        </div>
      ) : projects.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-[var(--border)] px-6 py-8">
          <p className="font-bold">There's no project yet</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Create one real project and {d.name} opens on it straight away — and every
            other division gets something to work on too: the site checks the plan, the
            model prices the BOQ, and the agents cite what's actually recorded.
          </p>
          <button type="button" onClick={onCreate}
            className="mt-4 min-h-11 rounded-lg bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
            Create the first project — then open {d.name}
          </button>
        </div>
      ) : (
        <>
        <h2 className="mt-6 section-title">Open {d.name} inside a project</h2>
        <ul className="mt-3 space-y-2">
          {projects.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onPick(p.id)}
                className="flex w-full flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 text-left hover:border-[var(--accent)]">
                <span className="min-w-0 flex-1">
                  <span className="block font-bold tracking-tight">{p.name}</span>
                  <span className="block text-sm text-[var(--dim)]">
                    {p.type}{placeLabel(p.location, p.country) ? ` · ${placeLabel(p.location, p.country)}` : ""}
                  </span>
                </span>
                <span className="text-sm font-bold text-[var(--accent-soft)]">Open {d.name} →</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={onCreate}
          className="mt-4 min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-bold hover:border-[var(--accent)]">
          Create a new project — then open {d.name}
        </button>
        </>
      )}
        </div>
      </section>
    </div>
  );
}


/**
 * Opening splash: the official ARCHSPHERE logo first, large and whole on
 * Deep Architectural Blue — the first thing a partner or a new user sees —
 * then the landing / sign-up page or the workspace, exactly as normal.
 * Brief, skippable, never a gate.
 */
function SplashScreen({ onSkip }: { onSkip: () => void }) {
  return (
    <button type="button" onClick={onSkip} aria-label="ARCHSPHERE — opening. Tap to continue"
      className="relative flex h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-[linear-gradient(160deg,#102A56_0%,#0A1F42_55%,#061633_100%)] px-4 text-center text-[#F7FAFF] sm:px-6">
      <span className="app-splash relative flex w-full flex-col items-center">
        <BrandMark decorative className="w-[min(94vw,860px)]" />
        <span className="mt-6 block text-sm font-semibold tracking-wide text-[#F7FAFF]/85 sm:text-base">
          Design. Engineer. Build. Operate. All in one platform.
        </span>
        <span className="mt-7 block h-1 w-44 overflow-hidden rounded-full bg-white/15" aria-hidden>
          <span className="app-splash-bar block h-full rounded-full bg-[#2563EB]" />
        </span>
        <span className="mt-3 block text-xs font-semibold text-[#F7FAFF]/70">Opening workspace…</span>
      </span>
    </button>
  );
}

/** First paint is the app itself, never a website: the official logo on
 *  Deep Architectural Blue, then the workspace. */
function BootSplash({ theme }: { theme: ThemePref }) {
  void theme;
  return (
    <div className="flex h-[100dvh] flex-col items-center justify-center bg-[linear-gradient(160deg,#102A56_0%,#0A1F42_55%,#061633_100%)] px-4 text-center text-[#F7FAFF] sm:px-6" role="status" aria-label="Opening ARCHSPHERE">
      <div className="app-splash flex w-full flex-col items-center">
        <BrandMark className="w-[min(88vw,540px)]" />
        <div className="mt-7 flex gap-1.5" aria-hidden>
          {DIVISIONS.map((d) => (
            <span key={d.id} className="h-1.5 w-8 rounded-full bg-[#2563EB]/80" title={d.name} />
          ))}
        </div>
        <p className="mt-4 text-xs font-semibold text-[#F7FAFF]/70">Opening workspace…</p>
      </div>
    </div>
  );
}
