import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, setSessionToken } from "./api";
import { BrandMark } from "./AppIcons";
import { DIVISIONS } from "./data";
import { ErrorLine, FIELDS, errMsg, inputCls, labelCls } from "./ui";

export type AppUser = {
  id: number; name: string; email: string;
  profession: string; organisation: string; createdAt: string;
};

const PROFESSIONS = [
  "Architect", "Structural engineer", "Civil engineer", "MEP engineer",
  "Quantity surveyor", "Construction manager", "Contractor", "Developer",
  "Client / investor", "Student", "Manufacturer / supplier", "Other professional",
];

/**
 * The account front door. Sign-up creates a real account with its own clean,
 * empty workspace — separate from the founder's and from every other user's.
 * Sign-in returns to that same workspace.
 */
export function AuthScreen({ mode, onMode, onDone, onBack }: {
  mode: "signup" | "signin";
  onMode: (mode: "signup" | "signin") => void;
  onDone: (user: AppUser) => void;
  onBack: () => void;
}) {
  const [form, setForm] = useState({
    name: "", email: "", password: "", profession: "Architect", organisation: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [forgot, setForgot] = useState(false);
  const [reset, setReset] = useState({ code: "", newPassword: "" });
  const [resetMessage, setResetMessage] = useState("");
  const [resetError, setResetError] = useState("");
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });

  const submit = useMutation({
    mutationFn: async () => mode === "signup"
      ? await api.signUp({
          name: form.name.trim(), email: form.email.trim(), password: form.password,
          profession: form.profession, organisation: form.organisation.trim(),
        })
      : await api.signIn({ email: form.email.trim(), password: form.password }),
    onSuccess: (r) => { setSessionToken(r.token); setError(""); onDone(r.user); },
    onError: (e) => setError(errMsg(e, "That didn't work. Check your details and try again.")),
  });

  const requestReset = useMutation({
    mutationFn: () => api.requestPasswordReset({ email: form.email.trim() }),
    onSuccess: (r) => { setResetError(""); setResetMessage(r.message); },
    onError: (e) => { setResetMessage(""); setResetError(errMsg(e, "Couldn't record that request. Check your connection and try again.")); },
  });
  const doReset = useMutation({
    mutationFn: () => api.resetPassword({
      email: form.email.trim(), code: reset.code.trim(), newPassword: reset.newPassword,
    }),
    onSuccess: (r) => {
      setResetError(""); setResetMessage(r.message);
      setReset({ code: "", newPassword: "" });
      setForm({ ...form, password: "" });
    },
    onError: (e) => { setResetMessage(""); setResetError(errMsg(e, "That reset code didn't work.")); },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "signup" && !form.name.trim()) { setError("Tell us your name first."); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
      setError("That email doesn't look complete — it's how you'll sign in."); return;
    }
    if (mode === "signup" && form.password.length < 8) {
      setError("Use at least 8 characters for your password."); return;
    }
    if (!form.password) { setError("Enter your password."); return; }
    setError("");
    submit.mutate();
  };

  return (
    <div className="archsphere-app flex min-h-[100dvh] w-full flex-col overflow-x-clip text-[var(--text)]">
      {/* The wide tracked subtitle must shrink on phone: untruncated it
          made the header wider than the screen, which pushed the whole
          sign-in form half off the edge. */}
      <header className="flex min-w-0 items-center gap-2 px-3 py-3 pt-safe sm:gap-3 sm:px-6">
        <button type="button" onClick={onBack} aria-label="Back to the launch page"
          className="flex min-h-11 min-w-0 items-center gap-2.5">
          <BrandMark className="h-9 w-9 shrink-0" />
          <span className="min-w-0 text-left leading-none">
            <span className="block truncate font-mono text-[13px] font-bold tracking-[0.2em]">ARCHSPHERE</span>
            <span className="mt-1 block whitespace-nowrap font-mono text-[8.5px] tracking-[0.16em] text-[#dcb87a] sm:hidden">
              ARCHITECTURE SPHERE
            </span>
            <span className="mt-1 hidden whitespace-nowrap font-mono text-[8.5px] tracking-[0.16em] text-[#dcb87a] sm:block">
              ARCHITECTURE · ENGINEERING · CONSTRUCTION
            </span>
          </span>
        </button>
        <button type="button" onClick={onBack}
          className="ml-auto min-h-11 shrink-0 whitespace-nowrap rounded-md border border-white/15 px-3 text-sm font-semibold text-slate-200 hover:border-[#2fb6d9] sm:px-4">
          ← Launch page
        </button>
      </header>

      <main className="mx-auto grid w-full min-w-0 max-w-6xl flex-1 items-center gap-8 px-3 pb-10 sm:px-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
        <section className="hidden lg:block">
          <p className="font-mono text-[10px] font-bold tracking-[0.24em] text-[#7fd4ec]">
            YOUR OWN WORKSPACE
          </p>
          <h1 className="mt-3 text-4xl font-bold leading-[1.05] tracking-tight">
            One connected record for the whole life of your building.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-[var(--dim)]">
            Create an account and ARCHSPHERE opens a clean workspace that is yours alone —
            your projects, your model, your costs, your Intelligence agents. Nobody else's
            data is in it, and yours is in nobody else's.
          </p>
          <ul className="mt-7 grid max-w-lg grid-cols-2 gap-2">
            {DIVISIONS.map((d) => (
              <li key={d.id} className="rounded-md border border-white/10 bg-white/[0.03] px-3.5 py-3">
                <span className="font-mono text-[9px] font-bold tracking-[0.16em] text-[#dcb87a]">{d.code} / 07</span>
                <span className="block font-bold leading-tight">{d.name}</span>
                <span className="mt-0.5 block text-xs leading-snug text-[var(--dim)]">{d.tagline}</span>
              </li>
            ))}
            <li className="rounded-md border border-[#c19a5b]/40 bg-[#c19a5b]/[0.07] px-3.5 py-3">
              <span className="font-mono text-[9px] font-bold tracking-[0.16em] text-[#dcb87a]">14 STAGES</span>
              <span className="block font-bold leading-tight">Land to maintenance</span>
              <span className="mt-0.5 block text-xs leading-snug text-[var(--dim)]">One lifecycle, tracked end to end.</span>
            </li>
          </ul>
        </section>

        <section className="app-panel w-full min-w-0 max-w-md justify-self-stretch sm:justify-self-center lg:justify-self-end"
          aria-labelledby="auth-title">
          <div className="app-panel-head px-4 py-5 sm:px-5">
            <h2 id="auth-title" className="text-2xl font-bold tracking-tight">
              {mode === "signup" ? "Create your account" : "Welcome back"}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              {mode === "signup"
                ? "Free while ARCHSPHERE is in early access. Your workspace starts empty and stays private to you."
                : "Sign in to your own workspace — your projects are exactly where you left them."}
            </p>
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-md border border-white/12 bg-black/25 p-1"
              role="group" aria-label="Sign up or sign in">
              {(["signup", "signin"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m}
                  onClick={() => { onMode(m); setError(""); }}
                  className={`min-h-11 rounded px-3 text-sm font-bold ${
                    mode === m ? "bg-[#c19a5b] text-[#221806]" : "text-slate-300 hover:text-white"}`}>
                  {m === "signup" ? "Sign up" : "Sign in"}
                </button>
              ))}
            </div>
          </div>

          <form className="space-y-4 px-4 py-5 sm:px-5" onSubmit={onSubmit} noValidate>
            {mode === "signup" && (
              <label className="block">
                <span className={labelCls}>Full name</span>
                <input aria-label="Full name" autoComplete="name" value={form.name}
                  onChange={set("name")} placeholder="Your full name"
                  className={`${inputCls} mt-1.5`} {...FIELDS.signUp.name} />
              </label>
            )}
            <label className="block">
              <span className={labelCls}>Email</span>
              <input aria-label="Email" type="email" autoComplete="email" value={form.email}
                onChange={set("email")} placeholder="you@practice.com"
                className={`${inputCls} mt-1.5`} {...FIELDS.signUp.email} />
            </label>
            <label className="block">
              <span className={labelCls}>Password</span>
              <span className="relative mt-1.5 block">
                <input aria-label="Password" type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={form.password} onChange={set("password")}
                  placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
                  className={`${inputCls} pr-20`} {...FIELDS.signUp.password} />
                <button type="button" onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 min-h-9 -translate-y-1/2 rounded px-2.5 font-mono text-[10px] font-bold text-[#7fd4ec]">
                  {showPassword ? "HIDE" : "SHOW"}
                </button>
              </span>
            </label>
            {mode === "signup" && (
              <>
                <label className="block">
                  <span className={labelCls}>Profession / role</span>
                  <select aria-label="Profession or role" value={form.profession}
                    onChange={set("profession")} className={`${inputCls} mt-1.5`}>
                    {PROFESSIONS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className={labelCls}>Organisation <span className="normal-case tracking-normal">(optional)</span></span>
                  <input aria-label="Organisation (optional)" autoComplete="organization"
                    value={form.organisation} onChange={set("organisation")}
                    placeholder="Practice, firm or company"
                    className={`${inputCls} mt-1.5`} {...FIELDS.signUp.organisation} />
                </label>
              </>
            )}
            <ErrorLine error={error} />
            <button type="submit" disabled={submit.isPending}
              className="min-h-12 w-full rounded-md bg-[#c19a5b] px-5 font-bold text-[#221806] hover:bg-[#dcb87a] disabled:opacity-60">
              {submit.isPending
                ? mode === "signup" ? "Creating your workspace…" : "Signing you in…"
                : mode === "signup" ? "Sign up — open my workspace" : "Sign in"}
            </button>
            <p className="text-center text-sm text-[var(--dim)]">
              {mode === "signup" ? (
                <>Already have an account?{" "}
                  <button type="button" onClick={() => { onMode("signin"); setError(""); }}
                    className="min-h-9 font-bold text-[#7fd4ec]">Sign in</button></>
              ) : (
                <>New to ARCHSPHERE?{" "}
                  <button type="button" onClick={() => { onMode("signup"); setError(""); }}
                    className="min-h-9 font-bold text-[#7fd4ec]">Create an account</button></>
              )}
            </p>
            {mode === "signin" && (
              <div className="border-t border-white/10 pt-3">
                <button type="button" aria-expanded={forgot}
                  onClick={() => { setForgot((v) => !v); setResetError(""); }}
                  className="min-h-11 text-sm font-bold text-[#7fd4ec]">
                  Forgot your password?
                </button>
                {forgot && (
                  <div className="mt-1 space-y-3 rounded-md border border-white/12 bg-black/25 px-3.5 py-3.5">
                    <p className="text-sm leading-relaxed text-[var(--dim)]">
                      ARCHSPHERE has no email service connected yet, so there is no automatic
                      reset email. Request a reset and the founder will pass you a one-time
                      code directly; enter it here with a new password. Codes expire in
                      2 hours and work once.
                    </p>
                    <button type="button" disabled={requestReset.isPending}
                      onClick={() => {
                        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
                          setResetError("Enter your account email above first."); return;
                        }
                        setResetError(""); requestReset.mutate();
                      }}
                      className="min-h-11 w-full rounded-md border border-[#2fb6d9]/60 px-4 text-sm font-bold text-[#7fd4ec] disabled:opacity-60">
                      {requestReset.isPending ? "Recording your request…" : "Request a reset code from the founder"}
                    </button>
                    <label className="block">
                      <span className={labelCls}>Reset code from the founder</span>
                      <input aria-label="Reset code from the founder" autoComplete="one-time-code"
                        value={reset.code} onChange={(e) => setReset({ ...reset, code: e.target.value })}
                        placeholder="Paste the code you were given"
                        className={`${inputCls} mt-1.5`} {...FIELDS.resetPassword.code} />
                    </label>
                    <label className="block">
                      <span className={labelCls}>New password</span>
                      <input aria-label="New password" type="password" autoComplete="new-password"
                        value={reset.newPassword}
                        onChange={(e) => setReset({ ...reset, newPassword: e.target.value })}
                        placeholder="At least 8 characters"
                        className={`${inputCls} mt-1.5`} {...FIELDS.resetPassword.newPassword} />
                    </label>
                    <ErrorLine error={resetError} />
                    {resetMessage && (
                      <p role="status" className="text-sm font-semibold leading-relaxed text-emerald-300">{resetMessage}</p>
                    )}
                    <button type="button" disabled={doReset.isPending}
                      onClick={() => {
                        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
                          setResetError("Enter your account email above first."); return;
                        }
                        if (!reset.code.trim()) { setResetError("Enter the reset code the founder gave you."); return; }
                        if (reset.newPassword.length < 8) {
                          setResetError("Use at least 8 characters for your new password."); return;
                        }
                        setResetError(""); doReset.mutate();
                      }}
                      className="min-h-11 w-full rounded-md bg-[#2fb6d9] px-4 text-sm font-bold text-[#03202b] disabled:opacity-60">
                      {doReset.isPending ? "Resetting…" : "Set new password"}
                    </button>
                  </div>
                )}
              </div>
            )}
            <p className="border-t border-white/10 pt-3 font-mono text-[9.5px] leading-relaxed tracking-wide text-slate-500">
              YOUR WORKSPACE IS PRIVATE ON THE SERVER — OTHER ACCOUNTS CANNOT SEE YOUR PROJECTS.
              AI GUIDANCE IS NOT PROFESSIONAL APPROVAL.
            </p>
          </form>
        </section>
      </main>
    </div>
  );
}

/** Account settings for a signed-in user: profile, password, sign out. */
export function AccountPage({ user, onUser, onSignOut, onBilling }: {
  user: AppUser;
  onUser: (user: AppUser) => void;
  onSignOut: () => void;
  onBilling?: () => void;
}) {
  const [form, setForm] = useState({
    name: user.name, profession: user.profession, organisation: user.organisation,
  });
  const [passwords, setPasswords] = useState({ current: "", next: "" });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const saveProfile = useMutation({
    mutationFn: () => api.updateProfile({
      name: form.name.trim(), profession: form.profession, organisation: form.organisation.trim(),
    }),
    onSuccess: () => {
      setError(""); setSaved("Profile saved.");
      onUser({ ...user, name: form.name.trim(), profession: form.profession, organisation: form.organisation.trim() });
    },
    onError: (e) => { setSaved(""); setError(errMsg(e, "Couldn't save your profile.")); },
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

  return (
    <div className="mx-auto grid w-full min-w-0 max-w-6xl gap-3 px-3 pb-8 pt-3 sm:px-4 lg:grid-cols-2">
      <section className="app-panel min-w-0 break-words">
        <div className="app-panel-head px-5 py-4">
          <p className="font-mono text-[10px] tracking-[0.22em] text-[#dcb87a]">YOUR ACCOUNT</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{user.name}</h1>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {user.email} · {user.profession}
            {user.organisation ? ` · ${user.organisation}` : ""} · member since {user.createdAt.slice(0, 10)}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            This workspace is yours alone. Your projects, directory, parcels and Intelligence
            conversations are separated on the server from the founder's workspace and from
            every other account.
          </p>
          {onBilling && (
            <button type="button" onClick={onBilling}
              className="mt-3 min-h-11 rounded-md bg-[#c19a5b] px-5 text-sm font-bold text-[#221806] hover:bg-[#dcb87a]">
              Billing, plans, seats & credits
            </button>
          )}
        </div>
        <form className="space-y-4 px-5 py-5" onSubmit={(e) => {
          e.preventDefault();
          if (!form.name.trim()) { setError("Tell us your name first."); return; }
          setError(""); saveProfile.mutate();
        }}>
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
          <label className="block">
            <span className={labelCls}>Organisation</span>
            <input aria-label="Organisation" value={form.organisation}
              onChange={(e) => setForm({ ...form, organisation: e.target.value })}
              className={`${inputCls} mt-1.5`} {...FIELDS.updateProfile.organisation} />
          </label>
          <button type="submit" disabled={saveProfile.isPending}
            className="min-h-11 rounded-md bg-[#c19a5b] px-5 text-sm font-bold text-[#221806] hover:bg-[#dcb87a] disabled:opacity-60">
            {saveProfile.isPending ? "Saving…" : "Save profile"}
          </button>
        </form>
      </section>

      <section className="app-panel h-fit min-w-0 break-words">
        <div className="app-panel-head px-5 py-4">
          <p className="font-mono text-[10px] tracking-[0.22em] text-[#7fd4ec]">SECURITY</p>
          <h2 className="mt-1 text-xl font-bold tracking-tight">Password & session</h2>
        </div>
        <form className="space-y-4 px-5 py-5" onSubmit={(e) => {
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
          <ErrorLine error={error} />
          {saved && <p role="status" className="text-sm font-semibold text-emerald-300">{saved}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={changePassword.isPending}
              className="min-h-11 rounded-md bg-[#2fb6d9] px-5 text-sm font-bold text-[#03202b] disabled:opacity-60">
              {changePassword.isPending ? "Changing…" : "Change password"}
            </button>
            <button type="button" onClick={onSignOut}
              className="min-h-11 rounded-md border border-red-400/50 px-5 text-sm font-bold text-red-300 hover:bg-red-500/10">
              Sign out
            </button>
          </div>
          <p className="font-mono text-[9.5px] leading-relaxed tracking-wide text-slate-500">
            SESSIONS LAST 30 DAYS. CHANGING YOUR PASSWORD SIGNS OUT YOUR OTHER SESSIONS.
          </p>
        </form>
      </section>
    </div>
  );
}
