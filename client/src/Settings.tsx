import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import {
  EmailVerificationPanel, MfaAccountPanel, PROFESSIONS, ProviderLinksPanel, type AppUser,
} from "./Auth";
import type { ThemeChoice, ThemePref } from "./App";
import { AppIcon } from "./AppIcons";
import { COUNTRIES, CURRENCIES, currencyName } from "./global";
import { fmtArea, fmtDate, fmtLength, money } from "./data";
import { LANGUAGES, type NotifPrefs, type UserPrefs } from "./prefs";
import { ErrorLine, FIELDS, errMsg, inputCls, labelCls } from "./ui";

/**
 * Settings — the complete screen, not just Appearance.
 *
 * Every control here does something real:
 *  - Appearance: the one saved light/dark/system choice.
 *  - Account & profile: name, profession, organisation, email change
 *    (password-verified, new address starts unverified), password
 *    change, sign-out.
 *  - Notifications: five toggles enforced on the derived attention
 *    feed — on the server for accounts, on this device for the founder.
 *  - Language, region, currency, units: dates/numbers reformat at
 *    once; measurements convert; region + currency seed new projects.
 *  - Privacy & security: MFA enrolment, email verification, session,
 *    workspace export (founder), account controls as they exist.
 *  - Billing & plan: the real plan, usage and invoices from
 *    getBilling, linking into the Billing centre.
 *  - About / support: version, help, Privacy, Terms, contact — the
 *    real texts and the real request form action.
 * Anything that cannot work yet is labelled on the roadmap, never
 * shown as a working control.
 */

type SectionId =
  | "appearance" | "account" | "notifications" | "language"
  | "security" | "billing" | "about";

const SECTIONS: { id: SectionId; label: string; detail: string }[] = [
  { id: "appearance", label: "Appearance", detail: "Light, dark or system" },
  { id: "account", label: "Account & profile", detail: "Name, profession, email, password" },
  { id: "notifications", label: "Notifications", detail: "What reaches you, and what doesn't" },
  { id: "language", label: "Language & region", detail: "Dates, currency and units" },
  { id: "security", label: "Privacy & security", detail: "Two-factor, session, your data" },
  { id: "billing", label: "Billing & plan", detail: "Plan, usage and invoices" },
  { id: "about", label: "About & support", detail: "Version, help, Privacy, Terms, contact" },
];

export function SettingsPage({
  choice, resolved, onChoose, prefs, onPrefs, user, isOwner, onNavigate, onSignOut, onUser,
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
}) {
  const [section, setSection] = useState<SectionId>("appearance");
  const [savedNote, setSavedNote] = useState("");

  const savePrefs = async (next: UserPrefs, what: string) => {
    const synced = await onPrefs(next);
    setSavedNote(user
      ? synced
        ? `${what} saved on this device and your account.`
        : `${what} applied on this device. Saving to your account didn't go through — change it again when you're back online.`
      : `${what} saved on this device.`);
  };

  return (
    <div className="mx-auto max-w-6xl px-3 pb-10 pt-3 sm:px-4">
      <div className="px-1 pb-3">
        <h1 className="page-title">Settings</h1>
        <p className="mt-1 max-w-2xl text-[15px] leading-relaxed text-[var(--dim)]">
          {user
            ? `${user.name} · ${user.email} — every setting here takes effect immediately and is saved on your account.`
            : isOwner
              ? "Founder workspace — appearance, notifications, language and units are saved on this device and apply across the whole app."
              : "Every setting here takes effect immediately."}
        </p>
        {savedNote && (
          <p role="status" className="mt-2 text-sm font-semibold text-[var(--success)]">{savedNote}</p>
        )}
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[250px_minmax(0,1fr)]">
        <nav className="app-panel overflow-hidden" aria-label="Settings sections">
          <ul className="grid grid-cols-2 gap-1 p-2 sm:grid-cols-3 lg:flex lg:flex-col">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => setSection(s.id)} aria-pressed={section === s.id}
                  className={`min-h-11 w-full rounded-md px-3.5 py-2 text-left ${
                    section === s.id
                      ? "bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--text)]"
                      : "text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                  }`}>
                  <span className="block text-sm font-bold leading-tight">{s.label}</span>
                  <span className="mt-0.5 hidden text-[12px] leading-snug text-[var(--dim)] lg:block">{s.detail}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0 space-y-3">
          {section === "appearance" && (
            <AppearanceSection choice={choice} resolved={resolved} onChoose={onChoose} user={user} />
          )}
          {section === "account" && (
            <AccountSection user={user} isOwner={isOwner} onUser={onUser}
              onSignOut={onSignOut} onNavigate={onNavigate} />
          )}
          {section === "notifications" && (
            <NotificationsSection prefs={prefs} user={user}
              onChange={(notif) => void savePrefs({ ...prefs, notif }, "Notifications")} />
          )}
          {section === "language" && (
            <LanguageSection prefs={prefs}
              onChange={(next, what) => void savePrefs(next, what)} />
          )}
          {section === "security" && (
            <SecuritySection user={user} isOwner={isOwner} onNavigate={onNavigate} />
          )}
          {section === "billing" && (
            <BillingSection isOwner={isOwner} onNavigate={onNavigate} />
          )}
          {section === "about" && (
            <AboutSection user={user} onNavigate={onNavigate} />
          )}
        </div>
      </div>
    </div>
  );
}

function Section({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <section className="app-panel" aria-label={title}>
      <div className="app-panel-head px-4 py-4 sm:px-5">
        <h2 className="section-title">{title}</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">{sub}</p>
      </div>
      <div className="px-4 py-5 sm:px-5">{children}</div>
    </section>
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
    { id: "light", title: "Light mode", detail: "Warm white background everywhere. This is the default — it never changes on its own." },
    { id: "dark", title: "Dark mode", detail: "Deep graphite everywhere, for low-light rooms and long modelling sessions." },
    { id: "system", title: "System", detail: `Follows your phone or computer setting. Right now that means ${resolved === "dark" ? "dark" : "light"}.` },
  ];
  return (
    <Section title="Appearance"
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
  const light = frame("#faf8f4", "#14606e", "#e3ddd2");
  const dark = frame("#17191d", "#2a7d8c", "#33373d");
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

/* ---------------- Account & profile ---------------- */

function AccountSection({ user, isOwner, onUser, onSignOut, onNavigate }: {
  user: AppUser | null; isOwner: boolean;
  onUser: (u: AppUser) => void; onSignOut: () => void; onNavigate: (t: string) => void;
}) {
  const [form, setForm] = useState({
    name: user?.name ?? "", profession: user?.profession ?? "", organisation: user?.organisation ?? "",
  });
  const [emailForm, setEmailForm] = useState({ newEmail: "", password: "" });
  const [passwords, setPasswords] = useState({ current: "", next: "" });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const saveProfile = useMutation({
    mutationFn: () => api.updateProfile({
      name: form.name.trim(), profession: form.profession, organisation: form.organisation.trim(),
    }),
    onSuccess: () => {
      setError(""); setSaved("Profile saved.");
      if (user) onUser({ ...user, name: form.name.trim(), profession: form.profession, organisation: form.organisation.trim() });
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
      <Section title="Account & profile"
        sub={isOwner
          ? "You're in the founder workspace — full access, no plan limits, verified by the platform rather than a password. Profile, email and password settings belong to signed-up accounts."
          : "Sign in to manage your profile."}>
        <div className="flex flex-wrap gap-2">
          {isOwner && (
            <button type="button" onClick={() => onNavigate("admin")}
              className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
              Administration — accounts & access
            </button>
          )}
          <button type="button" onClick={() => onNavigate("account")}
            className="min-h-11 rounded-md border border-[var(--border)] px-5 text-sm font-bold">
            {isOwner ? "See what a new account gets" : "Your account"}
          </button>
        </div>
      </Section>
    );
  }

  const submit = (fn: () => void) => (e: FormEvent) => { e.preventDefault(); fn(); };

  return (
    <div className="space-y-3">
      <Section title="Account & profile"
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
              {[...new Set([form.profession, ...PROFESSIONS])].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="block sm:col-span-2">
            <span className={labelCls}>Organisation</span>
            <input aria-label="Organisation" value={form.organisation}
              onChange={(e) => setForm({ ...form, organisation: e.target.value })}
              className={`${inputCls} mt-1.5`} {...FIELDS.updateProfile.organisation} />
          </label>
          <div>
            <button type="submit" disabled={saveProfile.isPending}
              className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              {saveProfile.isPending ? "Saving…" : "Save profile"}
            </button>
          </div>
        </form>
      </Section>

      <Section title="Email address"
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

      <Section title="Password & sign-out"
        sub="Sessions last 30 days and rotate while in use. Changing your password signs out your other sessions.">
        <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit(() => {
          if (!passwords.current) { setError("Enter your current password."); return; }
          if (passwords.next.length < 8) { setError("Use at least 8 characters for your new password."); return; }
          setError(""); changePassword.mutate();
        })}>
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
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <button type="submit" disabled={changePassword.isPending}
              className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              {changePassword.isPending ? "Changing…" : "Change password"}
            </button>
            <button type="button" onClick={onSignOut}
              className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-5 text-sm font-bold text-[var(--danger-soft)]">
              Sign out
            </button>
          </div>
        </form>
        <ErrorLine error={error} />
        {saved && <p role="status" className="mt-3 text-sm font-semibold leading-relaxed text-[var(--success)]">{saved}</p>}
      </Section>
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
    <Section title="Notifications"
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
    <Section title="Language, region, currency & units"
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

/* ---------------- Privacy & security ---------------- */

function SecuritySection({ user, isOwner, onNavigate }: {
  user: AppUser | null; isOwner: boolean; onNavigate: (t: string) => void;
}) {
  const [exportNote, setExportNote] = useState("");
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

  if (!user) {
    return (
      <div className="space-y-3">
        <Section title="Privacy & security"
          sub={isOwner
            ? "The founder workspace is verified by the platform, not a password, so there is no authenticator to set up here. Signed-up accounts get two-factor authentication, email verification and session controls in this section."
            : "Sign in to manage two-factor authentication, email verification and your session."}>
          <ul className="space-y-2 text-sm leading-relaxed text-[var(--dim)]">
            <li><strong className="text-[var(--text)]">Workspace separation</strong> — every account's projects, directory and conversations are separated on the server, not just hidden in the interface.</li>
            <li><strong className="text-[var(--text)]">Your data</strong> — export the whole founder workspace as JSON below; uploaded files stay downloadable from Documents.</li>
            <li><strong className="text-[var(--text)]">Account deletion</strong> — on the roadmap as a self-serve control; today it is handled personally through Contact in About & support, and deleting a project deletes everything recorded under it.</li>
          </ul>
          {isOwner && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={exportWs.isPending} onClick={() => exportWs.mutate()}
                className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
                {exportWs.isPending ? "Preparing export…" : "Export workspace (JSON)"}
              </button>
              <button type="button" onClick={() => onNavigate("admin")}
                className="min-h-11 rounded-md border border-[var(--border)] px-5 text-sm font-bold">
                Administration — access & security register
              </button>
            </div>
          )}
          {exportNote && <p role="status" className="mt-3 text-sm font-semibold text-[var(--success)]">{exportNote}</p>}
        </Section>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Section title="Two-factor authentication"
        sub="A 6-digit code from your authenticator app (or a backup code) after your password. Set it up here — it takes three steps.">
        <MfaAccountPanel user={user} />
      </Section>
      <Section title="Email verification, providers & session"
        sub="Verification is recorded and shown honestly; no workspace feature is blocked by it today. Sessions rotate while in use, and changing your password or email signs out your other sessions.">
        <EmailVerificationPanel />
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <ProviderLinksPanel />
        </div>
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          <p className="font-bold">Your data</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Deleting a project deletes everything recorded under it. Self-serve
            account export and deletion are on the roadmap — today, ask through
            Contact in About & support and it is handled personally. Nothing of
            yours is used to price another practice's work or train public models.
          </p>
          <button type="button" onClick={() => onNavigate("account")}
            className="mt-3 min-h-11 rounded-md border border-[var(--border)] px-5 text-sm font-bold">
            Open your account page
          </button>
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
    <Section title="Billing & plan"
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
      <Section title="About ARCHSPHERE"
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

      <Section title="Contact support"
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
