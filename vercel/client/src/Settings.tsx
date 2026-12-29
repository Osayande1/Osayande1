import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import {
  EmailVerificationPanel, MfaAccountPanel, PROFESSIONS, ProviderLinksPanel, type AppUser,
} from "./Auth";
import type { SettingsCategory, ThemeChoice, ThemePref } from "./App";
import { AppIcon, type AppIconName } from "./AppIcons";
import { blueWhiteVars } from "./brand";
import { COUNTRIES, CURRENCIES, currencyName } from "./global";
import { fmtArea, fmtDate, fmtLength, money } from "./data";
import { LANGUAGES, type NotifPrefs, type UserPrefs } from "./prefs";
import { ErrorLine, FIELDS, errMsg, inputCls, labelCls } from "./ui";

/**
 * Settings — Phase 4: eight categories, each a grouped card with an icon,
 * a clear title and a short explanation, in the Premium Architectural
 * Blue & White identity. Every setting lives in exactly one category:
 *
 *  - My Account: personal information, profile details, email, sign-out.
 *  - Workspace: organisation details, workspace identity, your data export.
 *  - Team and Access: project team, roles and permissions, administration
 *    (authorised users only — sensitive admin settings stay gated).
 *  - Notifications: five toggles enforced on the derived attention feed.
 *  - Security: password, two-factor authentication, email verification,
 *    active session.
 *  - Integrations: Google & Apple sign-in links, the integrations register
 *    and the connected ecosystem, with honest status.
 *  - Billing: the real plan, usage and invoices from getBilling.
 *  - Preferences: appearance (the one saved light/dark/system choice),
 *    language, region, currency, units, and About & support.
 *
 * Every control does something real; anything that cannot work yet is
 * labelled on the roadmap, never shown as a working control.
 */

type CategoryId = SettingsCategory;

const CATEGORIES: { id: CategoryId; label: string; detail: string; icon: AppIconName }[] = [
  { id: "account", label: "My Account", icon: "user",
    detail: "Your name, profession, email address and sign-out." },
  { id: "workspace", label: "Workspace", icon: "building",
    detail: "Your organisation, workspace identity and exporting your data." },
  { id: "team", label: "Team and Access", icon: "connect",
    detail: "Project team members, roles, permissions and administration." },
  { id: "notifications", label: "Notifications", icon: "bell",
    detail: "Choose what reaches you — project updates, approvals, decisions, assignments and billing." },
  { id: "security", label: "Security", icon: "shield",
    detail: "Password, two-factor authentication, email verification and your session." },
  { id: "integrations", label: "Integrations", icon: "layers",
    detail: "Google and Apple sign-in, and the tools ARCHSPHERE connects to — with honest status." },
  { id: "billing", label: "Billing", icon: "money",
    detail: "Your plan, usage, invoices and credits." },
  { id: "preferences", label: "Preferences", icon: "palette",
    detail: "Appearance, accessibility & performance, language, region, currency, units, and help and support." },
];

export function SettingsPage({
  choice, resolved, onChoose, prefs, onPrefs, user, isOwner, onNavigate, onSignOut, onUser,
  initialCategory = null, onCategoryChange,
}: {
  choice: ThemeChoice;
  resolved: ThemePref;
  onChoose: (choice: ThemeChoice) => Promise<boolean>;
  prefs: UserPrefs;
  onPrefs: (next: UserPrefs) => Promise<boolean>;
  user: AppUser | null;
  isOwner: boolean;
  onNavigate: (target: string) => void;
  onSignOut: () => void;
  onUser: (user: AppUser) => void;
  /** Deep link / direct tap target (e.g. Security from the profile menu
      or More sheet): that category opens as its own screen at once. */
  initialCategory?: CategoryId | null;
  onCategoryChange?: (category: CategoryId | null) => void;
}) {
  const [category, setCategory] = useState<CategoryId>(initialCategory ?? "account");
  /* Phone/tablet (<lg): Settings is a list first; tapping an item opens
     that item as its OWN screen (list hidden, its own heading, Back to
     the list). It never leaves the list on top with the content buried
     below the fold — the 2026-12-29 report. Desktop keeps list + panel. */
  const [open, setOpen] = useState<boolean>(initialCategory != null);
  useEffect(() => {
    if (initialCategory) { setCategory(initialCategory); setOpen(true); }
    else setOpen(false);
  }, [initialCategory]);
  const [savedNote, setSavedNote] = useState("");

  const savePrefs = async (next: UserPrefs, what: string) => {
    const synced = await onPrefs(next);
    setSavedNote(user
      ? synced
        ? `${what} saved on this device and your account.`
        : `${what} applied on this device. Saving to your account didn't go through — change it again when you're back online.`
      : `${what} saved on this device.`);
  };

  const pick = (id: CategoryId) => {
    setCategory(id);
    setOpen(true);
    onCategoryChange?.(id);
    document.getElementById("app-scroll")?.scrollTo({ top: 0 });
  };
  const backToList = () => {
    setOpen(false);
    onCategoryChange?.(null);
    document.getElementById("app-scroll")?.scrollTo({ top: 0 });
  };
  const current = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0]!;

  return (
    <div style={blueWhiteVars(resolved)} className="min-h-full bg-[var(--bg)] text-[var(--text)]">
      <div className="mx-auto max-w-6xl px-3 pb-10 pt-3 sm:px-4">
        {/* Phase 5 — flat Deep Architectural Blue header: no gradient,
            no heavy shadow. The colour itself is the brand surface. */}
        <header className={`overflow-hidden rounded-xl bg-[#102A56] px-5 py-5 text-[#F7FAFF] sm:px-6 ${open ? "hidden lg:block" : ""}`}>
          <p className="text-xs font-bold tracking-[0.14em] text-[#8FB6FF]">ARCHSPHERE</p>
          <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-tight sm:text-3xl">Settings</h1>
          <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-[#F7FAFF]/85">
            {user
              ? `${user.name} · ${user.email} — every setting here takes effect immediately and is saved on your account.`
              : isOwner
                ? "Founder workspace — appearance, notifications, language and units are saved on this device and apply across the whole app."
                : "Every setting here takes effect immediately."}
          </p>
          {savedNote && (
            <p role="status" className="mt-2 text-sm font-semibold text-[#A7F3D0]">{savedNote}</p>
          )}
        </header>

        <div className="mt-3 grid items-start gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
          <nav aria-label="Settings categories" className={open ? "hidden lg:block" : ""}>
            <ul className="flex flex-col gap-2">
              {CATEGORIES.map((c) => {
                const selected = category === c.id;
                return (
                  <li key={c.id}>
                    <button type="button" onClick={() => pick(c.id)} aria-pressed={selected}
                      aria-label={`${c.label}. ${c.detail}`}
                      className={`flex min-h-16 w-full flex-row items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                        selected
                          ? "border-[#2563EB] bg-[var(--surface-2)]"
                          : "border-[var(--border)] bg-[var(--surface)] hover:border-[#2563EB]"
                      }`}>
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                        selected ? "bg-[#2563EB] text-white" : "bg-[var(--surface-2)] text-[var(--accent-soft)]"
                      }`} aria-hidden>
                        <AppIcon name={c.icon} className="h-5 w-5" />
                      </span>
                      <span className="min-w-0 flex-1 whitespace-normal">
                        <span className="block text-sm font-bold leading-tight">{c.label}</span>
                        <span className="mt-0.5 block whitespace-normal break-words text-[12.5px] leading-snug text-[var(--dim)]">{c.detail}</span>
                      </span>
                      <AppIcon name="chevron" className={`ml-auto mt-1 h-4 w-4 shrink-0 ${selected ? "text-[#2563EB]" : "text-[var(--faint)]"}`} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div id="settings-category-content" className={`min-w-0 scroll-mt-3 space-y-3 ${open ? "" : "hidden lg:block"}`}>
            <div className="app-panel px-4 py-4 sm:px-5">
              <button type="button" onClick={backToList} aria-label="Back to Settings list"
                className="mb-3 flex min-h-11 items-center gap-1.5 rounded-md border border-[var(--border)] px-3.5 text-sm font-bold text-[var(--accent-soft)] lg:hidden">
                <AppIcon name="chevron" className="h-4 w-4 rotate-180" /> Back to Settings
              </button>
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-white" aria-hidden>
                  <AppIcon name={current.icon} className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold tracking-[0.12em] text-[var(--accent-soft)]">SETTINGS</p>
                  <h2 className="page-title">{current.label}</h2>
                  <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">{current.detail}</p>
                </div>
              </div>
            </div>
            {category === "account" && (
              <MyAccountSection user={user} isOwner={isOwner} onUser={onUser}
                onSignOut={onSignOut} onNavigate={onNavigate} />
            )}
            {category === "workspace" && (
              <WorkspaceSection user={user} isOwner={isOwner} onUser={onUser}
                onNavigate={onNavigate} />
            )}
            {category === "team" && (
              <TeamSection user={user} isOwner={isOwner} onNavigate={onNavigate} />
            )}
            {category === "notifications" && (
              <NotificationsSection prefs={prefs} user={user}
                onChange={(notif) => void savePrefs({ ...prefs, notif }, "Notifications")} />
            )}
            {category === "security" && (
              <SecuritySection user={user} isOwner={isOwner} />
            )}
            {category === "integrations" && (
              <IntegrationsSection user={user} isOwner={isOwner} onNavigate={onNavigate} />
            )}
            {category === "billing" && (
              <BillingSection isOwner={isOwner} onNavigate={onNavigate} />
            )}
            {category === "preferences" && (
              <div className="space-y-3">
                <AppearanceSection choice={choice} resolved={resolved} onChoose={onChoose} user={user} />
                <AccessibilitySection />
                <LanguageSection prefs={prefs}
                  onChange={(next, what) => void savePrefs(next, what)} />
                <AboutSection user={user} onNavigate={onNavigate} />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ title, sub, icon, children }: {
  title: string; sub: string; icon?: AppIconName; children: ReactNode;
}) {
  return (
    <section className="app-panel" aria-label={title}>
      <div className="app-panel-head flex items-start gap-3 px-4 py-4 sm:px-5">
        {icon && (
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--accent-soft)]" aria-hidden>
            <AppIcon name={icon} className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="section-title">{title}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">{sub}</p>
        </div>
      </div>
      <div className="px-4 py-5 sm:px-5">{children}</div>
    </section>
  );
}

/** A link card inside a category: icon, title, explanation, one tap to the
 *  real screen where that work lives — never a duplicate control. */
function LinkCard({ icon, title, detail, action, onClick }: {
  icon: AppIconName; title: string; detail: string; action: string; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick}
      className="flex min-h-16 w-full items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-left hover:border-[#2563EB]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--accent-soft)]" aria-hidden>
        <AppIcon name={icon} className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold leading-tight">{title}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-[var(--dim)]">{detail}</span>
        <span className="mt-1.5 block text-[13px] font-bold text-[var(--accent-soft)]">{action} →</span>
      </span>
    </button>
  );
}

/* ---------------- Appearance ---------------- */

function AppearanceSection({ choice, resolved, onChoose, user }: {
  choice: ThemeChoice; resolved: ThemePref;
  onChoose: (c: ThemeChoice) => Promise<boolean>; user: AppUser | null;
}) {
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState<ThemeChoice | null>(null);
  const label = (c: ThemeChoice) => c === "light" ? "Light mode" : c === "dark" ? "Dark mode" : "System";
  const pick = async (next: ThemeChoice) => {
    if (saving) return;
    setSaving(next); setStatus("");
    const synced = await onChoose(next);
    setSaving(null);
    setStatus(user
      ? synced
        ? `Saved — ${label(next)} is now your appearance on this device and your account.`
        : `Applied on this device. Saving to your account didn't go through — tap ${label(next)} again when you're back online.`
      : `Saved on this device — ${label(next)} stays until you change it here.`);
  };
  const options: { id: ThemeChoice; title: string; detail: string }[] = [
    { id: "light", title: "Light mode", detail: "Architectural White everywhere, with Precision Blue actions. This is the default — it never changes on its own." },
    { id: "dark", title: "Dark mode", detail: "Deep Architectural Blue everywhere, for low-light rooms and long modelling sessions." },
    { id: "system", title: "System", detail: `Follows your phone or computer setting. Right now that means ${resolved === "dark" ? "dark" : "light"}.` },
  ];
  return (
    <Section title="Appearance" icon="palette"
      sub="Your appearance stays exactly where you put it. Scrolling, dragging or pull-to-refresh never changes it — only a tap here, or on a Light / Dark switch, does.">
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        Currently <strong className="text-[var(--text)]">{label(choice)}</strong>
        {choice === "system" ? ` (showing ${resolved})` : ""}. Applies at once to the
        launch page, sign-in, Home, Projects and every division.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Appearance">
        {options.map((o) => {
          const selected = choice === o.id;
          return (
            <button key={o.id} type="button" role="radio" aria-checked={selected}
              aria-label={`${o.title}${selected ? ", selected" : ""}`}
              disabled={saving != null} onClick={() => void pick(o.id)}
              className={`min-h-12 rounded-lg border p-3 text-left transition-colors ${
                selected
                  ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_10%,var(--surface))]"
                  : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]"
              }`}>
              <ThemeSwatch choice={o.id} />
              <span className="mt-3 flex items-center gap-2">
                <span className="font-bold leading-tight">{o.title}</span>
                {selected && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]" aria-hidden>
                    <AppIcon name="check" className="h-3 w-3" />
                  </span>
                )}
                {saving === o.id && <span className="text-xs font-semibold text-[var(--dim)]">Saving…</span>}
              </span>
              <span className="mt-1 block text-[13px] leading-snug text-[var(--dim)]">{o.detail}</span>
            </button>
          );
        })}
      </div>
      {status && <p role="status" className="mt-3 text-sm font-semibold text-[var(--success)]">{status}</p>}
      <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
        {user
          ? "Saved on this device and on your account, so it is the same after refresh, sign-out and sign-in, and on another device."
          : "Saved on this device, so it is the same after refresh and reopening the app."}
      </p>
    </Section>
  );
}

function ThemeSwatch({ choice }: { choice: ThemeChoice }) {
  const frame = (bg: string, bar: string, line: string) => (
    <span className="block h-full w-full p-1.5" style={{ background: bg }} aria-hidden>
      <span className="block h-1.5 w-2/3 rounded-full" style={{ background: bar }} />
      <span className="mt-1.5 block h-1 w-full rounded-full" style={{ background: line }} />
      <span className="mt-1 block h-1 w-4/5 rounded-full" style={{ background: line }} />
    </span>
  );
  const light = frame("#F7FAFF", "#2563EB", "#DCE6F2");
  const dark = frame("#102A56", "#2563EB", "#27497A");
  return (
    <span className="block h-16 overflow-hidden rounded-md border border-[var(--border)]" aria-hidden>
      {choice === "light" ? light : choice === "dark" ? dark : (
        <span className="grid h-full grid-cols-2">
          <span className="block h-full">{light}</span>
          <span className="block h-full">{dark}</span>
        </span>
      )}
    </span>
  );
}

/* ---------------- Accessibility & performance (Section 17) ----------------
 * Device choices applied at once and before first paint on reopen
 * (index.html reads the same key). They sit alongside — never instead
 * of — the system settings: reduced motion from the phone is always
 * honoured, and these toggles add to it. */

type A11yChoices = { contrast: boolean; reading: boolean; motion: boolean; effects: boolean };
const A11Y_KEY = "archsphere-a11y";

function loadA11y(): A11yChoices {
  try {
    const raw = JSON.parse(localStorage.getItem(A11Y_KEY) || "{}") as Partial<A11yChoices>;
    return {
      contrast: Boolean(raw.contrast), reading: Boolean(raw.reading),
      motion: Boolean(raw.motion), effects: Boolean(raw.effects),
    };
  } catch {
    return { contrast: false, reading: false, motion: false, effects: false };
  }
}

function applyA11y(choices: A11yChoices) {
  const root = document.documentElement;
  if (choices.contrast) root.dataset.contrast = "strong"; else delete root.dataset.contrast;
  if (choices.reading) root.dataset.reading = "comfortable"; else delete root.dataset.reading;
  if (choices.motion) root.dataset.motion = "reduced"; else delete root.dataset.motion;
  if (choices.effects) root.dataset.effects = "reduced"; else delete root.dataset.effects;
  try { localStorage.setItem(A11Y_KEY, JSON.stringify(choices)); } catch { /* private mode */ }
}

function AccessibilitySection() {
  const [choices, setChoices] = useState<A11yChoices>(() => loadA11y());
  const [note, setNote] = useState("");
  const systemReduced = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const toggle = (key: keyof A11yChoices, label: string) => {
    const next = { ...choices, [key]: !choices[key] };
    setChoices(next);
    applyA11y(next);
    setNote(`${label} ${next[key] ? "on" : "off"} — applied across the app and saved on this device.`);
  };
  const rows: { key: keyof A11yChoices; title: string; detail: string }[] = [
    { key: "contrast", title: "Stronger contrast",
      detail: "Secondary text and borders step up in light and dark, so nothing important sits in faint grey or pale blue." },
    { key: "reading", title: "Comfortable reading",
      detail: "Larger body text with looser line spacing for descriptions, lists and explanations. Tables and figures keep their measure." },
    { key: "motion", title: "Reduce motion",
      detail: systemReduced
        ? "Your device already asks for reduced motion, and ARCHSPHERE honours it. This keeps it reduced even if the device setting changes."
        : "Stops animation and smooth scrolling across the app, including the splash and panel transitions." },
    { key: "effects", title: "Reduce visual effects",
      detail: "Decorative blueprint, drafting and contour backgrounds step aside so content renders first on slower phones. Project images and 3D models are content and stay." },
  ];
  return (
    <Section title="Accessibility & performance" icon="focus"
      sub="Readable contrast, keyboard navigation, reduced motion and fast loading are built in — these choices let you push them further on this device. They apply at once and survive refresh and reopening.">
      <ul className="divide-y divide-[var(--border)]">
        {rows.map((row) => (
          <li key={row.key} className="flex flex-wrap items-center gap-3 py-3">
            <span className="min-w-0 flex-1 basis-56">
              <span className="block font-bold leading-tight">{row.title}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-[var(--dim)]">{row.detail}</span>
            </span>
            <button type="button" role="switch" aria-checked={choices[row.key]}
              aria-label={`${row.title}: ${choices[row.key] ? "on" : "off"}`}
              onClick={() => toggle(row.key, row.title)}
              className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${choices[row.key]
                ? "bg-[var(--accent)]" : "bg-[var(--surface-3)]"}`}>
              <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${choices[row.key] ? "left-7" : "left-1"}`} aria-hidden />
              <span className="sr-only">{choices[row.key] ? "On" : "Off"}</span>
            </button>
          </li>
        ))}
      </ul>
      {note && <p role="status" className="mt-2 text-sm font-semibold text-[var(--success)]">{note}</p>}
      <div className="mt-4 rounded-md bg-[var(--surface-2)] px-4 py-3">
        <p className="text-sm font-bold">Keyboard and loading, as built</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] leading-relaxed text-[var(--dim)]">
          <li>Every control is reachable by keyboard with a visible focus ring; the 3D model orbits with arrow keys, zooms with + and −, and resets with 0.</li>
          <li>Screens load on demand, images are compressed and delivered at phone, tablet and desktop sizes, and below-fold imagery loads lazily.</li>
          <li>The 3D model animates only while it is moving — no background rendering when it sits still or the tab is hidden.</li>
          <li>Loading and error states say what is happening and what to do next, in place, never as a blank page.</li>
        </ul>
      </div>
    </Section>
  );
}

/* ---------------- My Account ---------------- */

function MyAccountSection({ user, isOwner, onUser, onSignOut, onNavigate }: {
  user: AppUser | null; isOwner: boolean;
  onUser: (u: AppUser) => void; onSignOut: () => void; onNavigate: (t: string) => void;
}) {
  const [form, setForm] = useState({
    name: user?.name ?? "", profession: user?.profession ?? "",
  });
  const [emailForm, setEmailForm] = useState({ newEmail: "", password: "" });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const saveProfile = useMutation({
    mutationFn: () => api.updateProfile({
      name: form.name.trim(), profession: form.profession,
      organisation: user?.organisation ?? "",
    }),
    onSuccess: () => {
      setError(""); setSaved("Profile saved.");
      if (user) onUser({ ...user, name: form.name.trim(), profession: form.profession });
    },
    onError: (e) => { setSaved(""); setError(errMsg(e, "Couldn't save your profile.")); },
  });
  const changeEmail = useMutation({
    mutationFn: () => api.changeEmail({
      newEmail: emailForm.newEmail.trim(), currentPassword: emailForm.password,
    }),
    onSuccess: (r) => {
      setError(""); setSaved(r.message);
      setEmailForm({ newEmail: "", password: "" });
      if (user) onUser({ ...user, email: r.email });
    },
    onError: (e) => { setSaved(""); setError(errMsg(e, "Couldn't change your email.")); },
  });

  if (!user) {
    return (
      <Section title="My Account" icon="user"
        sub={isOwner
          ? "You're in the founder workspace — full access, no plan limits, verified by the platform rather than a password. Personal information, email and password settings belong to signed-up accounts."
          : "Sign in to manage your personal information and profile."}>
        <div className="grid gap-2 sm:grid-cols-2">
          <LinkCard icon="user" title="See what a new account gets"
            detail="The account page a signed-up professional sees — profile, password and session."
            action="Open account page" onClick={() => onNavigate("account")} />
        </div>
      </Section>
    );
  }

  const submit = (fn: () => void) => (e: FormEvent) => { e.preventDefault(); fn(); };

  return (
    <div className="space-y-3">
      <Section title="Personal information" icon="user"
        sub={`${user.email} · member since ${fmtDate(user.createdAt.slice(0, 10))}. This workspace is yours alone, separated on the server from every other account.`}>
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit(() => {
          if (!form.name.trim()) { setError("Tell us your name first."); return; }
          setError(""); saveProfile.mutate();
        })}>
          <label className="block">
            <span className={labelCls}>Full name</span>
            <input aria-label="Full name" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={`${inputCls} mt-1.5`} {...FIELDS.updateProfile.name} />
          </label>
          <label className="block">
            <span className={labelCls}>Profession / role</span>
            <select aria-label="Profession or role" value={form.profession}
              onChange={(e) => setForm({ ...form, profession: e.target.value })}
              className={`${inputCls} mt-1.5`}>
              {[...new Set([form.profession, ...PROFESSIONS])].map((prof) => (
                <option key={prof} value={prof}>{prof}</option>
              ))}
            </select>
          </label>
          <div>
            <button type="submit" disabled={saveProfile.isPending}
              className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              {saveProfile.isPending ? "Saving…" : "Save profile"}
            </button>
          </div>
        </form>
      </Section>

      <Section title="Email address" icon="record"
        sub="Changing your email needs your current password. The new address starts unverified — when email delivery is connected, a verification code is emailed to it; otherwise the founder issues the code. ARCHSPHERE never claims an email was sent unless the provider accepted it.">
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit(() => {
          if (!emailForm.newEmail.trim()) { setError("Enter the new email address."); return; }
          if (!emailForm.password) { setError("Enter your current password to change your email."); return; }
          setError(""); changeEmail.mutate();
        })}>
          <label className="block">
            <span className={labelCls}>Current email</span>
            <input aria-label="Current email" value={user.email} readOnly
              className={`${inputCls} mt-1.5 opacity-70`} {...FIELDS.submitAccessRequest.email} />
          </label>
          <label className="block">
            <span className={labelCls}>New email</span>
            <input aria-label="New email" type="email" autoComplete="email" value={emailForm.newEmail}
              onChange={(e) => setEmailForm({ ...emailForm, newEmail: e.target.value })}
              className={`${inputCls} mt-1.5`} {...FIELDS.changeEmail.newEmail} />
          </label>
          <label className="block">
            <span className={labelCls}>Current password</span>
            <input aria-label="Current password for email change" type="password" autoComplete="current-password"
              value={emailForm.password}
              onChange={(e) => setEmailForm({ ...emailForm, password: e.target.value })}
              className={`${inputCls} mt-1.5`} {...FIELDS.changeEmail.currentPassword} />
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={changeEmail.isPending}
              className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] px-5 text-sm font-bold text-[var(--accent-soft)] disabled:opacity-60">
              {changeEmail.isPending ? "Changing…" : "Change email"}
            </button>
          </div>
        </form>
      </Section>

      <Section title="Sign out" icon="lock"
        sub="Sign out of this device. Your projects and settings stay exactly where you left them.">
        <button type="button" onClick={onSignOut}
          className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-5 text-sm font-bold text-[var(--danger-soft)]">
          Sign out
        </button>
        <ErrorLine error={error} />
        {saved && <p role="status" className="mt-3 text-sm font-semibold leading-relaxed text-[var(--success)]">{saved}</p>}
      </Section>
    </div>
  );
}

/* ---------------- Workspace ---------------- */

function WorkspaceSection({ user, isOwner, onUser, onNavigate }: {
  user: AppUser | null; isOwner: boolean;
  onUser: (u: AppUser) => void; onNavigate: (t: string) => void;
}) {
  const [organisation, setOrganisation] = useState(user?.organisation ?? "");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [exportNote, setExportNote] = useState("");

  const saveOrganisation = useMutation({
    mutationFn: () => api.updateProfile({
      name: user?.name ?? "", profession: user?.profession ?? "",
      organisation: organisation.trim(),
    }),
    onSuccess: () => {
      setError(""); setSaved("Organisation saved.");
      if (user) onUser({ ...user, organisation: organisation.trim() });
    },
    onError: (e) => { setSaved(""); setError(errMsg(e, "Couldn't save your organisation.")); },
  });
  const exportWs = useMutation({
    mutationFn: () => api.exportWorkspace({}),
    onSuccess: (r) => {
      const blob = new Blob([r.json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = r.filename; a.click();
      URL.revokeObjectURL(url);
      setExportNote(`Export downloaded — ${r.filename}. Your data is never locked in.`);
    },
    onError: (e) => setExportNote(errMsg(e, "Couldn't export the workspace.")),
  });

  return (
    <div className="space-y-3">
      <Section title="Workspace identity" icon="building"
        sub={user
          ? "Your workspace is separated on the server from every other account — projects, directory and Intelligence conversations stay private to you."
          : isOwner
            ? "The founder workspace: full access, no plan limits. Signed-up users each get their own clean workspace, separated on the server from yours."
            : "Sign in to see your workspace identity."}>
        <dl className="grid gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] sm:grid-cols-2">
          {([
            ["Workspace", user ? (user.organisation || user.name) : isOwner ? "ARCHSPHERE founder workspace" : "—"],
            ["Owner", user ? `${user.name} · ${user.email}` : isOwner ? "Founder — verified by the platform" : "—"],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="bg-[var(--surface-2)] px-3.5 py-3">
              <dt className="text-[11px] font-semibold text-[var(--dim)]">{k}</dt>
              <dd className="mt-0.5 font-bold leading-snug">{v}</dd>
            </div>
          ))}
        </dl>
        {user && (
          <form className="mt-4" onSubmit={(e) => { e.preventDefault(); setError(""); saveOrganisation.mutate(); }}>
            <label className="block max-w-xl">
              <span className={labelCls}>Organisation</span>
              <input aria-label="Organisation" value={organisation}
                onChange={(e) => setOrganisation(e.target.value)}
                placeholder="Your firm, practice or company"
                className={`${inputCls} mt-1.5`} {...FIELDS.updateProfile.organisation} />
              <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">
                Shown as your workspace identity and on your professional profile in Connect.
              </span>
            </label>
            <button type="submit" disabled={saveOrganisation.isPending}
              className="mt-3 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              {saveOrganisation.isPending ? "Saving…" : "Save organisation"}
            </button>
          </form>
        )}
        <ErrorLine error={error} />
        {saved && <p role="status" className="mt-3 text-sm font-semibold text-[var(--success)]">{saved}</p>}
      </Section>

      <Section title="Your data" icon="documents"
        sub="Your records belong to you. Nothing of yours is used to price another practice's work or train public models.">
        {isOwner && !user ? (
          <>
            <p className="text-sm leading-relaxed text-[var(--dim)]">
              Export the whole founder workspace as JSON; uploaded files stay
              downloadable from Documents. Deleting a project deletes
              everything recorded under it.
            </p>
            <button type="button" disabled={exportWs.isPending} onClick={() => exportWs.mutate()}
              className="mt-3 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              {exportWs.isPending ? "Preparing export…" : "Export workspace (JSON)"}
            </button>
          </>
        ) : (
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            Deleting a project deletes everything recorded under it. Self-serve
            account export and deletion are on the roadmap — today, ask through
            Contact support under Preferences and it is handled personally.
          </p>
        )}
        {exportNote && <p role="status" className="mt-3 text-sm font-semibold text-[var(--success)]">{exportNote}</p>}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <LinkCard icon="grid" title="Open Workspace"
            detail="Where your projects live and where you work in them, across the seven divisions."
            action="Go to Workspace" onClick={() => onNavigate("workspace")} />
        </div>
      </Section>
    </div>
  );
}

/* ---------------- Team and Access ---------------- */

function TeamSection({ user, isOwner, onNavigate }: {
  user: AppUser | null; isOwner: boolean; onNavigate: (t: string) => void;
}) {
  return (
    <div className="space-y-3">
      <Section title="Team and Access" icon="connect"
        sub="Who works with you, and what each person may do. Team members, invitations and roles live where the work is — in Connect inside each project — so this category points there rather than repeating those controls.">
        <div className="grid gap-2 sm:grid-cols-2">
          <LinkCard icon="connect" title="Project team & roles"
            detail="Add the architect, engineers, QS and contractor to a project, with a role for each: viewer (read), contributor (edit records), approver (approve BOQ proposals and sign-offs), admin (manage the team)."
            action="Open Connect" onClick={() => onNavigate("division:connect")} />
          <LinkCard icon="building" title="Directory — firms & professionals"
            detail="The firms, professionals and suppliers your projects quote and build from; pull them straight onto a project team."
            action="Open directory" onClick={() => onNavigate("connect")} />
        </div>
        <ul className="mt-4 space-y-2 text-sm leading-relaxed text-[var(--dim)]">
          <li><strong className="text-[var(--text)]">Invitations & shared access</strong> — a person joins a project team in Connect and becomes an assignee on tasks in every division; shared projects show their access level in Projects.</li>
          <li><strong className="text-[var(--text)]">Workspace separation</strong> — every account's projects, directory and conversations are separated on the server, not just hidden in the interface.</li>
        </ul>
      </Section>

      {isOwner ? (
        <Section title="Administration" icon="admin"
          sub="Authorised users only. The account register, roles, audit and export for the whole platform.">
          <div className="grid gap-2 sm:grid-cols-2">
            <LinkCard icon="admin" title="Administration — accounts & access"
              detail="Accounts, access, billing records, the security register and workspace export."
              action="Open Administration" onClick={() => onNavigate("admin")} />
          </div>
        </Section>
      ) : (
        <Section title="Your access" icon="shield"
          sub={user
            ? "You have full access to your own workspace. Sensitive administrative settings for the platform are accessible only to authorised users."
            : "Sign in to see your access. Sensitive administrative settings are accessible only to authorised users."}>
          {user && (
            <div className="grid gap-2 sm:grid-cols-2">
              <LinkCard icon="user" title="Your account"
                detail="Your profile, password and session, in one place."
                action="Open your account" onClick={() => onNavigate("account")} />
            </div>
          )}
        </Section>
      )}
    </div>
  );
}

/* ---------------- Notifications ---------------- */

const NOTIF_ROWS: { key: keyof NotifPrefs; title: string; detail: string }[] = [
  {
    key: "updates", title: "Project updates",
    detail: "Tasks due, programme finishes, materials needed, servicing, warranties, quotation rounds and target dates across your projects.",
  },
  {
    key: "approvals", title: "Approvals",
    detail: "Approvals outstanding and submittal reviews waiting on a named person.",
  },
  {
    key: "decisions", title: "Decisions",
    detail: "Downstream reviews — areas a change flagged that still need a named person to decide.",
  },
  {
    key: "mentions", title: "Mentions & assignments",
    detail: "Work assigned to you by name. @mentions inside comments are on the roadmap — assignments are what exists today, and this toggle controls them.",
  },
  {
    key: "billing", title: "Billing",
    detail: "Issued invoices coming due or overdue in your workspace.",
  },
];

function NotificationsSection({ prefs, user, onChange }: {
  prefs: UserPrefs; user: AppUser | null; onChange: (notif: NotifPrefs) => void;
}) {
  const dashboard = useQuery({ queryKey: ["dashboard"], queryFn: () => api.getDashboard({}) });
  const counts = dashboard.data?.attention ?? [];
  return (
    <Section title="Notifications" icon="bell"
      sub={`Notifications are derived from your real records — dated work, approvals, decisions and invoices. Each toggle removes exactly its own kind from the bell and the Command Centre${user ? ", enforced on the server for your account" : " on this device"}. Nothing is invented to fill the list.`}>
      <ul className="divide-y divide-[var(--border)]">
        {NOTIF_ROWS.map((row) => {
          const on = prefs.notif[row.key];
          return (
            <li key={row.key} className="flex items-start justify-between gap-4 py-4">
              <div className="min-w-0">
                <p className="font-bold leading-tight">{row.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{row.detail}</p>
                <p className="mt-1 text-[13px] font-semibold text-[var(--dim)]">
                  {on ? "On — these reach your notifications." : "Off — these are held back."}
                </p>
              </div>
              <button type="button" role="switch" aria-checked={on}
                aria-label={`${row.title} notifications`}
                onClick={() => onChange({ ...prefs.notif, [row.key]: !on })}
                className={`relative mt-0.5 h-8 w-14 shrink-0 rounded-full transition-colors ${
                  on ? "bg-[var(--accent)]" : "bg-[var(--surface-3)] ring-1 ring-[var(--border-strong)]"
                }`}>
                <span aria-hidden className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-7" : "left-1"}`} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
        {dashboard.isPending
          ? "Reading your current notifications…"
          : counts.length
            ? `${counts.length} notification${counts.length === 1 ? "" : "s"} currently reach you in the next 30 days with these settings. Turn a kind off and its items leave the bell immediately.`
            : "Nothing currently reaches you in the next 30 days with these settings — an empty list means nothing dated or pending, never a hidden backlog."}
      </p>
      {!dashboard.isPending && counts.length > 0 && (
        <div className="mt-4">
          <h3 className="font-bold">Your notifications now</h3>
          <ul className="mt-2 divide-y divide-[var(--border)]">
            {counts.slice(0, 10).map((n) => (
              <li key={n.key} className="py-2.5">
                <p className="font-semibold leading-snug">{n.title}</p>
                <p className="mt-0.5 text-[13px] leading-snug text-[var(--dim)]">
                  {n.projectName}{n.date ? ` · ${fmtDate(n.date)}` : ""}
                  {n.severity === "overdue" ? " · overdue" : n.severity === "soon" ? " · due soon" : ""}
                  {n.test ? " · TEST PROJECT" : ""}
                </p>
              </li>
            ))}
          </ul>
          {counts.length > 10 && (
            <p className="mt-1 text-[13px] text-[var(--dim)]">Showing the first 10 of {counts.length} — the bell holds the full list.</p>
          )}
        </div>
      )}
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
        These toggles govern in-app notifications. Email is used for
        verification and password-reset codes when a provider is connected;
        push notifications are not connected, and ARCHSPHERE never claims
        a notification was sent when it was not.
      </p>
    </Section>
  );
}

/* ---------------- Language, region, currency, units ---------------- */

function LanguageSection({ prefs, onChange }: {
  prefs: UserPrefs; onChange: (next: UserPrefs, what: string) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <Section title="Language, region, currency & units" icon="globe"
      sub="These change how the app displays dates, numbers and measurements right away, and seed every new project. Recorded amounts always stay in their project's currency — ARCHSPHERE never converts a record silently.">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={labelCls}>Language — dates & numbers</span>
          <select aria-label="Language for dates and numbers" value={prefs.language}
            onChange={(e) => onChange({ ...prefs, language: e.target.value }, "Language")}
            className={`${inputCls} mt-1.5`}>
            {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
          <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">
            Full interface translation is on the roadmap; dates and numbers follow
            your language today.
          </span>
        </label>
        <label className="block">
          <span className={labelCls}>Region / country</span>
          <select aria-label="Region or country" value={prefs.regionCountry}
            onChange={(e) => {
              const country = COUNTRIES.find((c) => c.name === e.target.value);
              onChange({
                ...prefs,
                regionCountry: e.target.value,
                displayCurrency: country?.currency || prefs.displayCurrency,
              }, "Region");
            }}
            className={`${inputCls} mt-1.5`}>
            <option value="">No default — choose per project</option>
            {COUNTRIES.map((c) => <option key={c.code} value={c.name}>{c.name}</option>)}
          </select>
          <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">
            New projects start in this country, with its currency. Every project
            can still override country, jurisdiction and currency.
          </span>
        </label>
        <label className="block">
          <span className={labelCls}>Preferred currency</span>
          <select aria-label="Preferred currency" value={prefs.displayCurrency}
            onChange={(e) => onChange({ ...prefs, displayCurrency: e.target.value }, "Preferred currency")}
            className={`${inputCls} mt-1.5`}>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>{c} — {currencyName(c)}</option>
            ))}
          </select>
          <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">
            New projects and billing start in this currency. Existing projects
            keep the currency they were recorded in.
          </span>
        </label>
        <div>
          <span className={labelCls}>Measurement units</span>
          <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-md border border-[var(--border)] p-0.5" role="group" aria-label="Measurement units">
            {(["metric", "imperial"] as const).map((u) => (
              <button key={u} type="button" aria-pressed={prefs.units === u}
                aria-label={u === "metric" ? "Metric units — metres and square metres" : "Imperial units — feet and square feet"}
                onClick={() => { if (prefs.units !== u) onChange({ ...prefs, units: u }, "Units"); }}
                className={`min-h-11 rounded px-2 text-sm font-bold capitalize ${
                  prefs.units === u ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--dim)]"
                }`}>
                {u === "metric" ? "Metric · m, m²" : "Imperial · ft, ft²"}
              </button>
            ))}
          </div>
          <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">
            Model dimensions, areas and heights convert across Home, Projects
            and Studio. The record itself stays in metres.
          </span>
        </div>
      </div>
      <div className="mt-5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3.5" aria-label="Preview of your formatting">
        <p className="text-xs font-semibold text-[var(--dim)]">Preview — how your settings read</p>
        <p className="mt-1.5 text-[15px] leading-relaxed">
          {fmtDate(today)} · {money(prefs.displayCurrency, 150000)} · {fmtLength(12.5)} × {fmtLength(8)} · {fmtArea(240)}
          {prefs.regionCountry ? ` · ${prefs.regionCountry}` : ""}
        </p>
      </div>
    </Section>
  );
}

/* ---------------- Security ---------------- */

function SecuritySection({ user, isOwner }: {
  user: AppUser | null; isOwner: boolean;
}) {
  const [passwords, setPasswords] = useState({ current: "", next: "" });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const changePassword = useMutation({
    mutationFn: () => api.changePassword({
      currentPassword: passwords.current, newPassword: passwords.next,
    }),
    onSuccess: () => {
      setError(""); setSaved("Password changed. Your other sessions were signed out.");
      setPasswords({ current: "", next: "" });
    },
    onError: (e) => { setSaved(""); setError(errMsg(e, "Couldn't change your password.")); },
  });

  if (!user) {
    return (
      <Section title="Security" icon="shield"
        sub={isOwner
          ? "The founder workspace is verified by the platform, not a password, so there is no password or authenticator to manage here. Signed-up accounts get password controls, two-factor authentication, email verification and session controls in this category."
          : "Sign in to manage your password, two-factor authentication, email verification and your session."}>
        <ul className="space-y-2 text-sm leading-relaxed text-[var(--dim)]">
          <li><strong className="text-[var(--text)]">Sessions</strong> — signed-up accounts stay signed in for 30 days, rotating while in use; changing a password or email signs out other sessions.</li>
          <li><strong className="text-[var(--text)]">Account deletion</strong> — on the roadmap as a self-serve control; today it is handled personally through Contact support under Preferences.</li>
        </ul>
      </Section>
    );
  }

  return (
    <div className="space-y-3">
      <Section title="Password" icon="lock"
        sub="Sessions last 30 days and rotate while in use. Changing your password signs out your other sessions.">
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => {
          e.preventDefault();
          if (!passwords.current) { setError("Enter your current password."); return; }
          if (passwords.next.length < 8) { setError("Use at least 8 characters for your new password."); return; }
          setError(""); changePassword.mutate();
        }}>
          <label className="block">
            <span className={labelCls}>Current password</span>
            <input aria-label="Current password" type="password" autoComplete="current-password"
              value={passwords.current}
              onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
              className={`${inputCls} mt-1.5`} {...FIELDS.changePassword.currentPassword} />
          </label>
          <label className="block">
            <span className={labelCls}>New password</span>
            <input aria-label="New password" type="password" autoComplete="new-password"
              value={passwords.next} placeholder="At least 8 characters"
              onChange={(e) => setPasswords({ ...passwords, next: e.target.value })}
              className={`${inputCls} mt-1.5`} {...FIELDS.changePassword.newPassword} />
          </label>
          <div>
            <button type="submit" disabled={changePassword.isPending}
              className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              {changePassword.isPending ? "Changing…" : "Change password"}
            </button>
          </div>
        </form>
        <ErrorLine error={error} />
        {saved && <p role="status" className="mt-3 text-sm font-semibold leading-relaxed text-[var(--success)]">{saved}</p>}
      </Section>

      <Section title="Two-factor authentication" icon="shield"
        sub="A 6-digit code from your authenticator app (or a backup code) after your password. Set it up here — it takes three steps.">
        <MfaAccountPanel user={user} />
      </Section>

      <Section title="Email verification & session" icon="record"
        sub="Verification is recorded and shown honestly; no workspace feature is blocked by it today. Sessions rotate while in use, and changing your password or email signs out your other sessions.">
        <EmailVerificationPanel />
      </Section>
    </div>
  );
}

/* ---------------- Integrations ---------------- */

function IntegrationsSection({ user, isOwner, onNavigate }: {
  user: AppUser | null; isOwner: boolean; onNavigate: (t: string) => void;
}) {
  return (
    <div className="space-y-3">
      <Section title="Sign-in providers" icon="lock"
        sub="Link Google or Apple to sign in with it as well as your email and password. A provider is only offered when it is actually configured — never as a pretend button.">
        {user ? (
          <ProviderLinksPanel />
        ) : (
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            {isOwner
              ? "The founder workspace is verified by the platform. Google and Apple sign-in links belong to signed-up accounts; whether each provider is configured is shown honestly on the sign-in page and in Administration."
              : "Sign in to link Google or Apple to your account."}
          </p>
        )}
      </Section>

      <Section title="Connected tools" icon="layers"
        sub="The integrations register carries the proven status of each connection — Working, Partially working, Roadmap or Not connected — so nothing is claimed before it is real.">
        <div className="grid gap-2 sm:grid-cols-2">
          <LinkCard icon="layers" title="Integrations register"
            detail="IFC/BCF, Revit, Procore, Trimble, Esri and the rest — each with its honest status and what it would take to connect."
            action="Open Integrations" onClick={() => onNavigate("integrations")} />
          <LinkCard icon="twin" title="Connected ecosystem"
            detail="Impact engine, timeline, decisions, risks and standards inside the open project."
            action="Open Connected" onClick={() => onNavigate("connected")} />
          <LinkCard icon="record" title="Global Standards Library"
            detail="Regulations by jurisdiction — recorded with a source, or honestly unknown."
            action="Open Standards" onClick={() => onNavigate("standards")} />
          <LinkCard icon="inspector" title="Market intelligence"
            detail="Material prices and economic indicators, sourced and dated — never an AI guess dressed as a quote."
            action="Open Market" onClick={() => onNavigate("market")} />
        </div>
      </Section>
    </div>
  );
}

/* ---------------- Billing & plan ---------------- */

function BillingSection({ isOwner, onNavigate }: {
  isOwner: boolean; onNavigate: (t: string) => void;
}) {
  const billing = useQuery({ queryKey: ["billing"], queryFn: () => api.getBilling({}) });
  const b = billing.data;
  const openInvoices = b?.invoices.filter((i) => i.status === "sent") ?? [];
  return (
    <Section title="Billing & plan" icon="money"
      sub="Your real plan, usage and invoices — the same record the Billing centre manages. No plan data is invented here.">
      {billing.isPending ? (
        <p className="text-sm text-[var(--dim)]">Reading your billing record…</p>
      ) : billing.isError || !b ? (
        <p className="text-sm text-[var(--danger-soft)]">
          Billing couldn't be loaded.{" "}
          <button type="button" className="min-h-11 font-bold text-[var(--accent-soft)]"
            onClick={() => void billing.refetch()}>Retry</button>
        </p>
      ) : (
        <>
          <dl className="grid gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] sm:grid-cols-2 lg:grid-cols-4">
            {([
              ["Current plan", b.planName],
              ["Projects", b.projectLimit == null ? `${b.projectCount} · no limit` : `${b.projectCount} of ${b.projectLimit}`],
              ["AI credits", `${b.aiAvailable} available · ${b.aiUsedThisMonth} used this month`],
              ["Open invoices", openInvoices.length
                ? `${openInvoices.length} awaiting payment`
                : "None awaiting payment"],
            ] as [string, string][]).map(([k, v]) => (
              <div key={k} className="bg-[var(--surface-2)] px-3.5 py-3">
                <dt className="text-[11px] font-semibold text-[var(--dim)]">{k}</dt>
                <dd className="mt-0.5 font-bold leading-snug">{v}</dd>
              </div>
            ))}
          </dl>
          {openInvoices.length > 0 && (
            <ul className="mt-4 divide-y divide-[var(--border)]">
              {openInvoices.slice(0, 5).map((inv) => (
                <li key={inv.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                  <span className="font-semibold">Invoice {inv.number}</span>
                  <span className="text-sm text-[var(--dim)]">
                    {money(inv.currency, inv.amount)}
                    {inv.dueDate ? ` · due ${fmtDate(inv.dueDate)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
            {isOwner
              ? "Founder access: everything is open, with no plan limits. The commercial catalogue, commissions and provider status live in the Billing centre."
              : "Paid plans issue an invoice first and activate when payment is confirmed — nobody is billed by surprise. Annual billing carries the 15% discount."}
          </p>
        </>
      )}
      <button type="button" onClick={() => onNavigate("billing")}
        className="mt-4 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
        Open Billing & plans →
      </button>
    </Section>
  );
}

/* ---------------- About & support ---------------- */

function AboutSection({ user, onNavigate }: {
  user: AppUser | null; onNavigate: (t: string) => void;
}) {
  const [legal, setLegal] = useState<"privacy" | "terms" | null>(null);
  const [message, setMessage] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactNote, setContactNote] = useState("");
  const [contactError, setContactError] = useState("");
  const contact = useMutation({
    mutationFn: () => api.submitAccessRequest({
      kind: "contact",
      name: user?.name ?? contactName.trim(),
      email: user?.email ?? contactEmail.trim(),
      role: user?.profession ?? "",
      organisation: user?.organisation ?? "",
      country: "", teamSize: "", interests: [],
      message: message.trim(), consent: true,
    }),
    onSuccess: (r) => {
      setContactError("");
      setContactNote(r.alreadyRequested
        ? "We already have an open message from you, so this wasn't duplicated — a person will reply to the first one."
        : "Message recorded. Expect a personal reply, not a drip campaign.");
      setMessage("");
    },
    onError: (e) => { setContactNote(""); setContactError(errMsg(e, "Couldn't send that. Please try again.")); },
  });

  return (
    <div className="space-y-3">
      <Section title="About ARCHSPHERE" icon="info"
        sub="The whole life of a building — land, site, design, engineering, cost, procurement, construction and operations — in one connected platform, for any country and any project type.">
        <dl className="grid gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] sm:grid-cols-3">
          {([
            ["Version", "Early access build"],
            ["Divisions", "7 — Intelligence to Twin"],
            ["Lifecycle", "14 stages, land to maintenance"],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="bg-[var(--surface-2)] px-3.5 py-3">
              <dt className="text-[11px] font-semibold text-[var(--dim)]">{k}</dt>
              <dd className="mt-0.5 font-bold leading-snug">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => onNavigate("roadmap")}
            className="min-h-11 rounded-md border border-[var(--border)] px-5 text-sm font-bold">
            Help — what's built, what's proposed
          </button>
          <button type="button" onClick={() => onNavigate("intelligence")}
            className="min-h-11 rounded-md border border-[var(--border)] px-5 text-sm font-bold">
            Ask Intelligence
          </button>
          <button type="button"
            onClick={() => window.dispatchEvent(new CustomEvent("archsphere:replay-tour"))}
            className="min-h-11 rounded-md border border-[var(--border)] px-5 text-sm font-bold">
            Replay the guided tour
          </button>
          <button type="button" onClick={() => setLegal(legal === "privacy" ? null : "privacy")} aria-pressed={legal === "privacy"}
            className="min-h-11 rounded-md border border-[var(--border)] px-5 text-sm font-bold">
            Privacy
          </button>
          <button type="button" onClick={() => setLegal(legal === "terms" ? null : "terms")} aria-pressed={legal === "terms"}
            className="min-h-11 rounded-md border border-[var(--border)] px-5 text-sm font-bold">
            Terms
          </button>
        </div>
        {legal && <LegalText which={legal} />}
      </Section>

      <Section title="Contact support" icon="help"
        sub="Send a message and a person replies. This records a real contact request — the same route as the launch page form.">
        <form onSubmit={(e) => {
          e.preventDefault();
          if (!user && !contactName.trim()) { setContactError("Tell us your name first."); return; }
          if (!user && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
            setContactError("That email doesn't look complete — it's where the reply goes."); return;
          }
          if (!message.trim()) { setContactError("Write your message first."); return; }
          setContactError(""); contact.mutate();
        }}>
          {!user && (
            <div className="mb-4 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={labelCls}>Your name</span>
                <input aria-label="Your name" value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className={`${inputCls} mt-1.5`} {...FIELDS.submitAccessRequest.name} />
              </label>
              <label className="block">
                <span className={labelCls}>Email for the reply</span>
                <input aria-label="Email for the reply" type="email" value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className={`${inputCls} mt-1.5`} {...FIELDS.submitAccessRequest.email} />
              </label>
            </div>
          )}
          <label className="block">
            <span className={labelCls}>Your message</span>
            <textarea aria-label="Your message to ARCHSPHERE support" value={message}
              onChange={(e) => setMessage(e.target.value)} rows={4}
              placeholder="What do you need help with?"
              className={`${inputCls} mt-1.5`} {...FIELDS.submitAccessRequest.message} />
          </label>
          <ErrorLine error={contactError} />
          {contactNote && <p role="status" className="mt-2 text-sm font-semibold text-[var(--success)]">{contactNote}</p>}
          <button type="submit" disabled={contact.isPending}
            className="mt-3 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
            {contact.isPending ? "Sending…" : "Send message"}
          </button>
        </form>
      </Section>
    </div>
  );
}

function LegalText({ which }: { which: "privacy" | "terms" }) {
  const [doc, setDoc] = useState<{ title: string; intro: string; sections: [string, string][] } | null>(null);
  useEffect(() => {
    let live = true;
    setDoc(null);
    void import("./Landing").then((m) => { if (live) setDoc(m.LEGAL[which]); });
    return () => { live = false; };
  }, [which]);
  if (!doc) return <p className="mt-4 text-sm text-[var(--dim)]">Loading {which}…</p>;
  return (
    <article className="mt-5 border-t border-[var(--border)] pt-4" aria-label={doc.title}>
      <h3 className="text-lg font-bold tracking-tight">{doc.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{doc.intro}</p>
      <div className="mt-4 space-y-4">
        {doc.sections.map(([t, b]) => (
          <section key={t}>
            <h4 className="font-bold leading-tight">{t}</h4>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{b}</p>
          </section>
        ))}
      </div>
    </article>
  );
}
