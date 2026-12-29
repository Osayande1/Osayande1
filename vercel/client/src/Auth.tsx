import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, setSessionToken } from "./api";
import { BrandMark } from "./AppIcons";
import { blueWhiteVars } from "./brand";
import type { UserPrefs } from "./prefs";
import { ErrorLine, FIELDS, errMsg, inputCls, labelCls } from "./ui";

export type AppUser = {
  id: number; name: string; email: string;
  profession: string; organisation: string; createdAt: string;
  /** Saved appearance choice; light unless explicitly changed. */
  themePreference: "light" | "dark" | "system";
  /** First-minute guided tour finished/skipped, saved on the account. */
  tourDone: boolean;
  /** Saved Settings choices (language, region, currency, units,
   * notifications) — see prefs.ts. */
  prefs: UserPrefs;
};

export const PROFESSIONS = [
  "Architect", "Structural engineer", "Civil engineer", "MEP engineer",
  "Quantity surveyor", "Construction manager", "Contractor", "Developer",
  "Client / investor", "Student", "Manufacturer / supplier", "Other professional",
];


export type OAuthProviderName = "google" | "apple";
export type InitialMfaStep =
  | { kind: "challenge"; challengeId: number; user: AppUser }
  | { kind: "setup"; user: AppUser };

const OAUTH_PENDING_KEY = "archsphere-oauth-pending";

type OAuthPending = {
  provider: OAuthProviderName;
  state: string;
  codeVerifier: string;
  intent: "signin" | "link";
};

function saveOAuthPending(pending: OAuthPending) {
  try { sessionStorage.setItem(OAUTH_PENDING_KEY, JSON.stringify(pending)); }
  catch { /* private mode: the callback will ask the user to start again */ }
}
function loadOAuthPending(): OAuthPending | null {
  try {
    const raw = sessionStorage.getItem(OAUTH_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OAuthPending>;
    if ((parsed.provider !== "google" && parsed.provider !== "apple")
      || typeof parsed.state !== "string") return null;
    return {
      provider: parsed.provider,
      state: parsed.state,
      codeVerifier: typeof parsed.codeVerifier === "string" ? parsed.codeVerifier : "",
      intent: parsed.intent === "link" ? "link" : "signin",
    };
  } catch { return null; }
}
function clearOAuthPending() {
  try { sessionStorage.removeItem(OAUTH_PENDING_KEY); } catch { /* private mode */ }
}

/** Provider callback parameters, wherever the deployment handed them
 * back: query string (Google GET, Apple form_post forwarded by the
 * callback endpoint), or a hash route carrying them. */
export function oauthCallbackParams(): {
  code: string; state: string; provider: OAuthProviderName | null;
  providerName: string; error: string;
} | null {
  try {
    const search = new URLSearchParams(window.location.search);
    const hash = window.location.hash;
    const hashQuery = hash.includes("?") ? hash.slice(hash.indexOf("?") + 1) : "";
    const fromHash = new URLSearchParams(hashQuery);
    const get = (key: string) => search.get(key) ?? fromHash.get(key) ?? "";
    const code = get("code");
    const state = get("state");
    const error = get("error");
    if (!state || (!code && !error)) return null;
    const named = get("provider") || get("auth_provider");
    const provider = named === "google" || named === "apple"
      ? named
      : state.startsWith("google.") ? "google"
      : state.startsWith("apple.") ? "apple"
      : null;
    let providerName = get("provider_name") || get("name");
    const userJson = get("user");
    if (!providerName && userJson) {
      try {
        const parsed = JSON.parse(userJson) as { name?: { firstName?: string; lastName?: string } };
        providerName = [parsed.name?.firstName, parsed.name?.lastName].filter(Boolean).join(" ");
      } catch { providerName = ""; }
    }
    return { code, state, provider, providerName, error };
  } catch { return null; }
}

function cleanOAuthUrl(hash: string) {
  try {
    window.history.replaceState(null, "", `${window.location.pathname}${hash}`);
  } catch { /* the app still routes by state */ }
}

function GoogleMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0">
      <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.1 3.7-8.8z"/>
      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5L1.3 17.3C3.3 21.3 7.3 24 12 24z"/>
      <path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4L1.3 6.7C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l3.9-2.9z"/>
      <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.7l3.9 2.9c.9-2.8 3.6-4.9 6.8-4.9z"/>
    </svg>
  );
}

function AppleMark() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0 fill-current">
      <path d="M17.05 12.54c-.03-2.9 2.37-4.29 2.48-4.36-1.35-1.98-3.46-2.25-4.21-2.28-1.79-.18-3.5 1.06-4.4 1.06-.91 0-2.31-1.03-3.8-1-1.95.03-3.75 1.14-4.76 2.88-2.03 3.52-.52 8.74 1.46 11.6.97 1.4 2.12 2.97 3.63 2.91 1.46-.06 2.01-.94 3.77-.94s2.26.94 3.8.91c1.57-.02 2.57-1.42 3.53-2.83 1.11-1.63 1.57-3.2 1.6-3.28-.04-.02-3.07-1.18-3.1-4.67zM14.16 4.06c.8-.97 1.34-2.32 1.19-3.66-1.15.05-2.55.77-3.38 1.74-.74.86-1.39 2.23-1.22 3.55 1.29.1 2.6-.65 3.41-1.63z"/>
    </svg>
  );
}

export function OAuthProviderButton({ provider, label, disabled, onClick }: {
  provider: OAuthProviderName;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      aria-label={label}
      className={provider === "apple"
        ? "flex min-h-12 w-full items-center justify-center gap-2.5 rounded-md bg-black px-5 font-bold text-white disabled:opacity-60"
        : "flex min-h-12 w-full items-center justify-center gap-2.5 rounded-md border border-[var(--border-strong)] bg-white px-5 font-bold text-[#1f1f1f] disabled:opacity-60"}>
      {provider === "google" ? <GoogleMark /> : <AppleMark />}
      <span>{label}</span>
    </button>
  );
}

/**
 * The account front door. Sign-up creates a real account with its own clean,
 * empty workspace — separate from the founder's and from every other user's.
 * Sign-in returns to that same workspace.
 */
export function AuthScreen({ mode, theme, themeChoice, onToggleTheme, onMode, onDone, onBack, initialError = "", initialMfaStep = null }: {
  mode: "signup" | "signin";
  theme: "dark" | "light";
  themeChoice: "light" | "dark" | "system";
  onToggleTheme: () => void;
  onMode: (mode: "signup" | "signin") => void;
  onDone: (user: AppUser) => void;
  onBack: () => void;
  initialError?: string;
  initialMfaStep?: InitialMfaStep | null;
}) {
  const [form, setForm] = useState({
    name: "", email: "", password: "", profession: "Architect", organisation: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(initialError);
  const [forgot, setForgot] = useState(false);
  const [reset, setReset] = useState({ code: "", newPassword: "" });
  const [resetMessage, setResetMessage] = useState("");
  const [resetError, setResetError] = useState("");
  // Second-factor step after the password checks out: either a challenge
  // (account already uses MFA) or enrolment (account must use MFA but
  // hasn't set it up yet — the limited session can only enrol).
  const [mfaStep, setMfaStep] = useState<InitialMfaStep | null>(initialMfaStep);
  const [signupNotice, setSignupNotice] = useState<{ user: AppUser; message: string } | null>(null);
  const authProviders = useQuery({
    queryKey: ["auth-provider-status"],
    queryFn: () => api.getAuthProviderStatus({}),
  });
  const emailConnected = authProviders.data?.emailConnected === true;
  const [mfaCode, setMfaCode] = useState("");
  const [mfaError, setMfaError] = useState("");
  const [mfaMessage, setMfaMessage] = useState("");
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });

  const submit = useMutation({
    mutationFn: async () => mode === "signup"
      ? await api.signUp({
          name: form.name.trim(), email: form.email.trim(), password: form.password,
          profession: form.profession, organisation: form.organisation.trim(),
          themePreference: themeChoice,
        })
      : await api.signIn({ email: form.email.trim(), password: form.password }),
    onSuccess: (r) => {
      // The sign-in response carries the MFA fields; the sign-up one
      // does not — the `in` check is the discriminant, not the mode.
      if (!("mfaRequired" in r)) {
        setSessionToken(r.token); setError("");
        if (r.emailVerificationMessage) {
          setSignupNotice({ user: r.user, message: r.emailVerificationMessage });
          return;
        }
        onDone(r.user); return;
      }
      if (r.mfaRequired && r.challengeId != null) {
        setMfaCode(""); setMfaError(""); setMfaMessage("");
        setMfaStep({ kind: "challenge", challengeId: r.challengeId, user: r.user });
        return;
      }
      if (r.mfaSetupRequired && r.token) {
        // Limited session: it can only enrol in MFA. Hold the token so
        // the enrolment calls authenticate, but don't open the workspace
        // until enrolment completes.
        setSessionToken(r.token);
        setMfaStep({ kind: "setup", user: r.user });
        return;
      }
      if (!r.token) { setError("Sign-in didn't return a session. Try again."); return; }
      setSessionToken(r.token); setError(""); onDone(r.user);
    },
    onError: (e) => setError(errMsg(e, "That didn't work. Check your details and try again.")),
  });

  const verifyMfa = useMutation({
    mutationFn: () => {
      if (mfaStep?.kind !== "challenge") throw new Error("No two-factor step is waiting.");
      return api.verifyMfaSignIn({ challengeId: mfaStep.challengeId, code: mfaCode.trim() });
    },
    onSuccess: (r) => { setSessionToken(r.token); setMfaError(""); onDone(r.user); },
    onError: (e) => setMfaError(errMsg(e, "That code didn't work.")),
  });
  const requestMfaRecovery = useMutation({
    mutationFn: () => api.requestMfaRecovery({ email: form.email.trim() }),
    onSuccess: (r) => { setMfaError(""); setMfaMessage(r.message); },
    onError: (e) => { setMfaMessage(""); setMfaError(errMsg(e, "Couldn't record that request.")); },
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

  const startOAuth = useMutation({
    mutationFn: (provider: OAuthProviderName) => api.startOAuthSignIn({
      provider,
      intent: "signin",
      mode,
      profession: mode === "signup" ? form.profession : "",
      organisation: mode === "signup" ? form.organisation.trim() : "",
      themePreference: themeChoice,
    }),
    onSuccess: (r) => {
      saveOAuthPending({
        provider: r.provider, state: r.state,
        codeVerifier: r.codeVerifier, intent: "signin",
      });
      window.location.assign(r.authorizationUrl);
    },
    onError: (e) => setError(errMsg(e, "That sign-in could not be started.")),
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
    <div style={blueWhiteVars(theme)} className="archsphere-app flex min-h-[100dvh] w-full flex-col overflow-x-clip bg-[var(--bg)] text-[var(--text)]" data-theme={theme}>
      {/* The wide tracked subtitle must shrink on phone: unshrunk it
          made the header wider than the screen, which pushed the whole
          sign-in form half off the edge. */}
      <header className="flex min-w-0 items-center gap-2 px-3 py-2 pt-safe sm:gap-3 sm:px-6">
        <button type="button" onClick={onBack} aria-label="ARCHSPHERE — back to the launch page"
          className="flex min-w-0 shrink-0 items-center">
          <BrandMark decorative variant="compact" className="w-[124px] min-[440px]:w-[148px] sm:w-[172px]" />
        </button>
        <button type="button" onClick={onToggleTheme}
          aria-label={theme === "dark" ? "Theme: dark. Switch to light theme" : "Theme: light. Switch to dark theme"}
          title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          className="ml-auto flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-md border border-[var(--border)] px-2 text-sm font-semibold text-[var(--text)] hover:border-[var(--accent)]">
          <span aria-hidden>{theme === "dark" ? "☾" : "☀"}</span>
          <span className="hidden sm:inline">{theme === "dark" ? "Dark" : "Light"}</span>
        </button>
        <button type="button" onClick={onBack}
          className="min-h-11 shrink-0 whitespace-nowrap rounded-md border border-[var(--border)] px-3 text-sm font-semibold text-[var(--text)] hover:border-[var(--accent)] sm:px-4">
          ← Launch page
        </button>
      </header>

      <main className="mx-auto flex w-full min-w-0 max-w-md flex-1 flex-col justify-center px-3 pb-10 pt-4 sm:px-0">
        <section className="app-panel w-full min-w-0"
          aria-labelledby="auth-title">
          <div className="app-panel-head px-4 py-5 sm:px-5">
            <h2 id="auth-title" className="text-2xl font-bold tracking-tight">
              {signupNotice ? "Check your email"
                : mfaStep?.kind === "challenge" ? "Two-factor authentication"
                : mfaStep?.kind === "setup" ? "Set up two-factor authentication"
                : forgot ? "Recover your password"
                : mode === "signup" ? "Create your account" : "Sign in"}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
              {signupNotice
                ? "Your account is ready."
                : mfaStep
                ? "One clear step before your workspace opens."
                : forgot
                  ? "Request a one-time code, then set a new password."
                  : mode === "signup"
                    ? "Explorer is free. Your workspace starts clean and stays private to you."
                    : "Your projects are exactly where you left them."}
            </p>
            {!forgot && !mfaStep && !signupNotice && (
            <div className="mt-4 grid grid-cols-2 gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] p-1"
              role="group" aria-label="Sign up or sign in">
              {(["signup", "signin"] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m}
                  onClick={() => { onMode(m); setError(""); }}
                  className={`min-h-11 rounded px-3 text-sm font-bold ${
                    mode === m ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--dim)] hover:text-[var(--text)]"}`}>
                  {m === "signup" ? "Sign up" : "Sign in"}
                </button>
              ))}
            </div>
            )}
            {/* No Google/Apple button here means neither provider is set
                up on this host — say so plainly, with the live app where
                Google sign-in works, instead of leaving the user hunting
                for a button that cannot work in this workspace copy.
                Only once the provider status has actually loaded, so the
                live app never flashes this note. */}
            {!forgot && !mfaStep && !signupNotice && authProviders.data
              && !authProviders.data.googleConfigured
              && !authProviders.data.appleConfigured && (
              <p role="note"
                className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[var(--surface-2)] px-3.5 py-3 text-sm font-semibold leading-relaxed text-[var(--text)]">
                Google sign-in is not set up in this workspace copy. It works on
                the live app:
                <a href="https://archsphere-odj2.vercel.app" target="_blank" rel="noreferrer"
                  className="my-0.5 block break-all font-bold text-[var(--accent-soft)] underline underline-offset-2">
                  https://archsphere-odj2.vercel.app
                </a>
                — sign in there with Google. Here, sign in with your email and password.
              </p>
            )}
          </div>

          <form className="space-y-4 px-4 py-5 sm:px-5" onSubmit={onSubmit} noValidate>
            {signupNotice && (
              <div className="space-y-4" role="status">
                <p className="text-sm leading-relaxed text-[var(--dim)]">{signupNotice.message}</p>
                <button type="button" onClick={() => onDone(signupNotice.user)}
                  className="min-h-12 w-full rounded-md bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)]">
                  Continue to my workspace
                </button>
              </div>
            )}
            {!signupNotice && mfaStep?.kind === "challenge" && (
              <div className="space-y-4" role="status">
                <p className="text-sm leading-relaxed text-[var(--dim)]">
                  Your password checked out, {mfaStep.user.name}. This account uses
                  two-factor authentication — enter the 6-digit code from your
                  authenticator app, or one of your backup codes.
                </p>
                <label className="block">
                  <span className={labelCls}>Authenticator code or backup code</span>
                  <input aria-label="Authenticator code or backup code" inputMode="numeric"
                    autoComplete="one-time-code" value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456 or XXXXX-XXXXX"
                    className={`${inputCls} mt-1.5`} {...FIELDS.verifyMfaSignIn.code} />
                </label>
                <ErrorLine error={mfaError} />
                {mfaMessage && (
                  <p role="status" className="text-sm font-semibold leading-relaxed text-[var(--success)]">{mfaMessage}</p>
                )}
                <button type="button" disabled={verifyMfa.isPending || !mfaCode.trim()}
                  onClick={() => { setMfaError(""); verifyMfa.mutate(); }}
                  className="min-h-12 w-full rounded-md bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)] disabled:opacity-60">
                  {verifyMfa.isPending ? "Checking code…" : "Verify and sign in"}
                </button>
                <p className="text-sm leading-relaxed text-[var(--dim)]">
                  Lost your authenticator and your backup codes?{" "}
                  <button type="button" disabled={requestMfaRecovery.isPending}
                    onClick={() => { setMfaError(""); requestMfaRecovery.mutate(); }}
                    className="min-h-9 font-bold text-[var(--accent-soft)]">
                    Ask the founder for a recovery code
                  </button>
                  {" "}— using it switches two-factor authentication off and signs out every session.
                </p>
                <button type="button" onClick={() => { setMfaStep(null); setMfaCode(""); setMfaError(""); setMfaMessage(""); }}
                  className="min-h-11 text-sm font-bold text-[var(--accent-soft)]">
                  ← Back to sign in
                </button>
              </div>
            )}
            {!signupNotice && mfaStep?.kind === "setup" && (
              <MfaSetupPanel user={mfaStep.user}
                reason="This account must use two-factor authentication — either the founder marked it required, or it holds admin access on a shared project. Set it up now; your workspace opens once it's on."
                onDone={() => onDone(mfaStep.user)}
                onCancel={() => { setMfaStep(null); setSessionToken(null); }} />
            )}
            {!signupNotice && mfaStep == null && forgot && (
              <div className="space-y-4">
                <p className="text-sm leading-relaxed text-[var(--dim)]">
                  {emailConnected
                    ? "Enter your account email and we will email you a one-time reset code. Codes expire in 2 hours and work once."
                    : "No email provider is connected yet, so there is no automatic reset email. Request a reset and the founder will pass you a one-time code directly. Codes expire in 2 hours and work once."}
                </p>
                <label className="block">
                  <span className={labelCls}>Account email</span>
                  <input aria-label="Account email" type="email" autoComplete="email" value={form.email}
                    onChange={set("email")} placeholder="you@practice.com"
                    className={`${inputCls} mt-1.5`} {...FIELDS.signUp.email} />
                </label>
                <button type="button" disabled={requestReset.isPending}
                  onClick={() => {
                    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
                      setResetError("Enter your account email first."); return;
                    }
                    setResetError(""); requestReset.mutate();
                  }}
                  className="min-h-11 w-full rounded-md border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] px-4 text-sm font-bold text-[var(--accent-soft)] disabled:opacity-60">
                  {requestReset.isPending ? (emailConnected ? "Emailing your code…" : "Recording your request…") : emailConnected ? "Email me a reset code" : "Request a reset code from the founder"}
                </button>
                <label className="block">
                  <span className={labelCls}>{emailConnected ? "Reset code from your email" : "Reset code from the founder"}</span>
                  <input aria-label={emailConnected ? "Reset code from your email" : "Reset code from the founder"} autoComplete="one-time-code"
                    value={reset.code} onChange={(e) => setReset({ ...reset, code: e.target.value })}
                    placeholder={emailConnected ? "Paste the code from your email" : "Paste the code you were given"}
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
                  <p role="status" className="text-sm font-semibold leading-relaxed text-[var(--success)]">{resetMessage}</p>
                )}
                <button type="button" disabled={doReset.isPending}
                  onClick={() => {
                    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) {
                      setResetError("Enter your account email first."); return;
                    }
                    if (!reset.code.trim()) { setResetError(emailConnected ? "Enter the reset code from your email." : "Enter the reset code the founder gave you."); return; }
                    if (reset.newPassword.length < 8) {
                      setResetError("Use at least 8 characters for your new password."); return;
                    }
                    setResetError(""); doReset.mutate();
                  }}
                  className="min-h-12 w-full rounded-md bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)] disabled:opacity-60">
                  {doReset.isPending ? "Resetting…" : "Set new password"}
                </button>
                <button type="button"
                  onClick={() => { setForgot(false); setResetError(""); setResetMessage(""); }}
                  className="min-h-11 text-sm font-bold text-[var(--accent-soft)]">
                  ← Back to sign in
                </button>
              </div>
            )}
            {!signupNotice && mfaStep == null && !forgot && (<>
            {(authProviders.data?.googleConfigured || authProviders.data?.appleConfigured) && (
              <div className="space-y-2.5">
                {authProviders.data.googleConfigured && (
                  <OAuthProviderButton provider="google"
                    label={mode === "signup" ? "Sign up with Google" : "Sign in with Google"}
                    disabled={startOAuth.isPending}
                    onClick={() => { setError(""); startOAuth.mutate("google"); }} />
                )}
                {authProviders.data.appleConfigured && (
                  <OAuthProviderButton provider="apple"
                    label={mode === "signup" ? "Sign up with Apple" : "Sign in with Apple"}
                    disabled={startOAuth.isPending}
                    onClick={() => { setError(""); startOAuth.mutate("apple"); }} />
                )}
                <div className="flex items-center gap-3 pt-1" aria-hidden>
                  <span className="h-px flex-1 bg-[var(--border)]" />
                  <span className="text-xs font-semibold text-[var(--dim)]">or continue with email</span>
                  <span className="h-px flex-1 bg-[var(--border)]" />
                </div>
              </div>
            )}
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
                  className="absolute right-1 top-1/2 min-h-9 -translate-y-1/2 rounded px-2.5 font-mono text-[11px] font-bold text-[var(--accent-soft)]">
                  {showPassword ? "Hide" : "Show"}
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
            {mode === "signin" && (
              <p className="-mt-1 text-right">
                <button type="button"
                  onClick={() => { setForgot(true); setError(""); setResetError(""); setResetMessage(""); }}
                  className="min-h-11 text-sm font-bold text-[var(--accent-soft)]">
                  Forgot your password?
                </button>
              </p>
            )}
            <ErrorLine error={error} />
            <button type="submit" disabled={submit.isPending}
              className="min-h-12 w-full rounded-md bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)] disabled:opacity-60">
              {submit.isPending
                ? mode === "signup" ? "Creating your workspace…" : "Signing you in…"
                : mode === "signup" ? "Sign up — open my workspace" : "Sign in"}
            </button>
            <p className="text-center text-sm text-[var(--dim)]">
              {mode === "signup" ? (
                <>Already have an account?{" "}
                  <button type="button" onClick={() => { onMode("signin"); setError(""); }}
                    className="min-h-9 font-bold text-[var(--accent-soft)]">Sign in</button></>
              ) : (
                <>New to ARCHSPHERE?{" "}
                  <button type="button" onClick={() => { onMode("signup"); setError(""); }}
                    className="min-h-9 font-bold text-[var(--accent-soft)]">Create an account</button></>
              )}
            </p>
            <p className="border-t border-[var(--border)] pt-3 text-[13px] leading-relaxed text-[var(--dim)]">
              Your workspace is private on the server — other accounts cannot see your
              projects. AI guidance is not professional approval.
            </p>
            </>)}
          </form>
        </section>
      </main>
    </div>
  );
}

/** Two-factor enrolment: authenticator set-up, then backup codes shown once.
 * Used both on the sign-in screen (when an account must enrol before its
 * workspace opens) and in Account settings (optional enrolment). */
export function MfaSetupPanel({ user, reason, onDone, onCancel }: {
  user: AppUser;
  reason?: string;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [started, setStarted] = useState<{ otpauthUrl: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const start = useMutation({
    mutationFn: () => api.startMfaEnrolment({}),
    onSuccess: (r) => { setError(""); setStarted(r); },
    onError: (e) => setError(errMsg(e, "Couldn't start the set-up.")),
  });
  const confirm = useMutation({
    mutationFn: () => api.confirmMfaEnrolment({ code: code.trim() }),
    onSuccess: (r) => { setError(""); setBackupCodes(r.backupCodes); },
    onError: (e) => setError(errMsg(e, "That code didn't work.")),
  });

  if (backupCodes) {
    return (
      <div className="space-y-4" role="status">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Step 3 of 3 · save your backup codes</p>
        <p className="font-bold">Two-factor authentication is on.</p>
        <p className="text-sm leading-relaxed text-[var(--dim)]">
          Save these 10 backup codes somewhere safe — each works once, in place of
          the authenticator code, if you lose your phone. They are shown once and
          never again.
        </p>
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {backupCodes.map((c) => (
            <li key={c} className="select-all break-all rounded-md bg-[var(--surface-2)] px-3 py-2 font-mono text-sm font-bold tracking-wider">{c}</li>
          ))}
        </ul>
        <button type="button" onClick={onDone}
          className="min-h-12 w-full rounded-md bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)]">
          I've saved my backup codes — continue
        </button>
      </div>
    );
  }
  if (started) {
    return (
      <div className="space-y-4">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Step 1 of 3 · add ARCHSPHERE to your authenticator</p>
        <p className="text-sm leading-relaxed text-[var(--dim)]">
          Open your authenticator app (Google Authenticator, Microsoft Authenticator
          or any TOTP app) and add ARCHSPHERE for {user.email} — tap the link below
          on your phone, or type the secret in by hand.
        </p>
        <p>
          <a href={started.otpauthUrl}
            className="inline-block min-h-11 rounded-md border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] px-4 py-2.5 text-sm font-bold text-[var(--accent-soft)]">
            Open in authenticator app →
          </a>
        </p>
        <p className="text-sm leading-relaxed text-[var(--dim)]">
          Secret (type it in by hand if the link doesn't open your app):
        </p>
        <p className="select-all break-all rounded-md bg-[var(--surface-2)] px-3 py-2 font-mono text-sm font-bold tracking-wider">{started.secret}</p>
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Step 2 of 3 · confirm with a code</p>
        <label className="block">
          <span className={labelCls}>6-digit code from your authenticator app</span>
          <input aria-label="6-digit code from your authenticator app" inputMode="numeric"
            autoComplete="one-time-code" value={code}
            onChange={(e) => setCode(e.target.value)} placeholder="123456"
            className={`${inputCls} mt-1.5`} {...FIELDS.confirmMfaEnrolment.code} />
        </label>
        <ErrorLine error={error} />
        <button type="button" disabled={confirm.isPending || !code.trim()}
          onClick={() => { setError(""); confirm.mutate(); }}
          className="min-h-12 w-full rounded-md bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)] disabled:opacity-60">
          {confirm.isPending ? "Checking code…" : "Turn on two-factor authentication"}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel}
            className="min-h-11 text-sm font-bold text-[var(--accent-soft)]">
            Cancel — I'll do this later
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        {reason ?? "Two-factor authentication adds a 6-digit code from your authenticator app (or a backup code) after your password. Even if someone learns your password, they can't sign in without your phone."}
      </p>
      <ErrorLine error={error} />
      <button type="button" disabled={start.isPending}
        onClick={() => { setError(""); start.mutate(); }}
        className="min-h-12 w-full rounded-md bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)] disabled:opacity-60">
        {start.isPending ? "Starting set-up…" : "Start set-up"}
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel}
          className="min-h-11 text-sm font-bold text-[var(--accent-soft)]">
          Cancel
        </button>
      )}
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
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Your account</p>
          <h1 className="mt-1 page-title">{user.name}</h1>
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
              className="mt-3 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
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
            className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
            {saveProfile.isPending ? "Saving…" : "Save profile"}
          </button>
        </form>
      </section>

      <section className="app-panel h-fit min-w-0 break-words">
        <div className="app-panel-head px-5 py-4">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Security</p>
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
          {saved && <p role="status" className="text-sm font-semibold text-[var(--success)]">{saved}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={changePassword.isPending}
              className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              {changePassword.isPending ? "Changing…" : "Change password"}
            </button>
            <button type="button" onClick={onSignOut}
              className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-5 text-sm font-bold text-[var(--danger-soft)] hover:bg-[color-mix(in_srgb,var(--danger)_10%,transparent)]">
              Sign out
            </button>
          </div>
          <p className="font-mono text-[11px] leading-relaxed tracking-wide text-[var(--dim)]">
            SESSIONS LAST 30 DAYS. CHANGING YOUR PASSWORD SIGNS OUT YOUR OTHER SESSIONS.
          </p>
        </form>
      </section>

      <section className="app-panel h-fit min-w-0 break-words lg:col-span-2">
        <div className="app-panel-head px-5 py-4">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Security</p>
          <h2 className="mt-1 text-xl font-bold tracking-tight">Two-factor authentication & email verification</h2>
        </div>
        <div className="grid gap-6 px-5 py-5 lg:grid-cols-2">
          <MfaAccountPanel user={user} />
          <EmailVerificationPanel />
          <div className="border-t border-[var(--border)] pt-5 lg:col-span-2">
            <ProviderLinksPanel />
          </div>
        </div>
      </section>
    </div>
  );
}

export function MfaAccountPanel({ user }: { user: AppUser }) {
  const qc = useQueryClient();
  const [showSetup, setShowSetup] = useState(false);
  const [disableForm, setDisableForm] = useState({ password: "", code: "" });
  const [regenCode, setRegenCode] = useState("");
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const security = useQuery({
    queryKey: ["account-security"],
    queryFn: () => api.getAccountSecurity({}),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["account-security"] });
  const disable = useMutation({
    mutationFn: () => api.disableMfa({ password: disableForm.password, code: disableForm.code.trim() }),
    onSuccess: () => {
      setError(""); setSaved("Two-factor authentication is off. Your other sessions were signed out.");
      setDisableForm({ password: "", code: "" }); refresh();
    },
    onError: (e) => { setSaved(""); setError(errMsg(e, "Couldn't switch it off.")); },
  });
  const regenerate = useMutation({
    mutationFn: () => api.regenerateBackupCodes({ code: regenCode.trim() }),
    onSuccess: (r) => { setError(""); setSaved("New backup codes issued — the old ones no longer work."); setNewCodes(r.backupCodes); setRegenCode(""); refresh(); },
    onError: (e) => { setSaved(""); setError(errMsg(e, "That code didn't work.")); },
  });
  const d = security.data;
  if (security.isPending) return <p className="text-sm text-[var(--dim)]">Reading your security settings…</p>;
  if (security.isError || !d) return <p className="text-sm text-[var(--danger-soft)]">Security settings couldn't be loaded. Reload to try again.</p>;
  if (showSetup) {
    return (
      <div>
        <h3 className="font-bold">Set up two-factor authentication</h3>
        <div className="mt-3">
          <MfaSetupPanel user={user}
            reason={d.mfaRequired ? d.mfaRequiredReason : undefined}
            onDone={() => { setShowSetup(false); refresh(); }}
            onCancel={() => setShowSetup(false)} />
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <h3 className="font-bold">Two-factor authentication</h3>
      <p className="text-sm leading-relaxed text-[var(--dim)]">
        {d.mfaEnabled
          ? `On — sign-in needs a 6-digit code from your authenticator app (or a backup code) after your password. ${d.backupCodesRemaining} unused backup code${d.backupCodesRemaining === 1 ? "" : "s"} left.`
          : d.mfaRequired
            ? `Off, but required for this account. ${d.mfaRequiredReason} Set it up now — your next sign-in will ask for it before your workspace opens.`
            : "Off — optional for this account. Turn it on and sign-in will need a 6-digit code from your authenticator app after your password."}
      </p>
      {d.mfaEnabled && (
        <p className="text-sm leading-relaxed text-[var(--dim)]">
          Your authenticator secret is stored on the server so codes can be verified —
          this runtime has no secrets store to encrypt it in, so the database file
          itself is the boundary, as it is for password hashes. Backup codes are
          stored only as hashes and work once.
        </p>
      )}
      <ErrorLine error={error} />
      {saved && <p role="status" className="text-sm font-semibold text-[var(--success)]">{saved}</p>}
      {!d.mfaEnabled ? (
        <button type="button" onClick={() => { setError(""); setSaved(""); setShowSetup(true); }}
          className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
          Set up two-factor authentication
        </button>
      ) : (
        <>
          {newCodes && (
            <div role="status">
              <p className="text-sm font-bold">Your new backup codes — shown once:</p>
              <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {newCodes.map((c) => (
                  <li key={c} className="select-all break-all rounded-md bg-[var(--surface-2)] px-3 py-2 font-mono text-sm font-bold tracking-wider">{c}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="space-y-3 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3.5">
            <p className="text-sm font-bold">Replace backup codes</p>
            <label className="block">
              <span className={labelCls}>Current authenticator code</span>
              <input aria-label="Current authenticator code" inputMode="numeric" autoComplete="one-time-code"
                value={regenCode} onChange={(e) => setRegenCode(e.target.value)} placeholder="123456"
                className={`${inputCls} mt-1.5`} {...FIELDS.regenerateBackupCodes.code} />
            </label>
            <button type="button" disabled={regenerate.isPending || !regenCode.trim()}
              onClick={() => { setError(""); regenerate.mutate(); }}
              className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] px-4 text-sm font-bold text-[var(--accent-soft)] disabled:opacity-60">
              {regenerate.isPending ? "Issuing…" : "Issue 10 new backup codes"}
            </button>
          </div>
          <div className="space-y-3 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-3.5">
            <p className="text-sm font-bold">Switch it off</p>
            {d.mfaRequired && (
              <p className="text-sm leading-relaxed text-[var(--dim)]">
                This account is required to use two-factor authentication, so it can't be
                switched off here. If you lost your authenticator and your backup codes,
                ask the founder for a recovery code from the sign-in screen.
              </p>
            )}
            <label className="block">
              <span className={labelCls}>Current password</span>
              <input aria-label="Current password for switching off two-factor authentication" type="password"
                autoComplete="current-password" value={disableForm.password}
                onChange={(e) => setDisableForm({ ...disableForm, password: e.target.value })}
                className={`${inputCls} mt-1.5`} {...FIELDS.disableMfa.password} />
            </label>
            <label className="block">
              <span className={labelCls}>Authenticator code or backup code</span>
              <input aria-label="Authenticator code or backup code for switching off" inputMode="numeric"
                autoComplete="one-time-code" value={disableForm.code}
                onChange={(e) => setDisableForm({ ...disableForm, code: e.target.value })}
                placeholder="123456 or XXXXX-XXXXX"
                className={`${inputCls} mt-1.5`} {...FIELDS.disableMfa.code} />
            </label>
            <button type="button" disabled={disable.isPending || d.mfaRequired || !disableForm.password || !disableForm.code.trim()}
              onClick={() => { setError(""); disable.mutate(); }}
              className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-4 text-sm font-bold text-[var(--danger-soft)] disabled:opacity-60">
              {disable.isPending ? "Switching off…" : "Switch off two-factor authentication"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function EmailVerificationPanel() {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const security = useQuery({
    queryKey: ["account-security"],
    queryFn: () => api.getAccountSecurity({}),
  });
  const delivery = useQuery({
    queryKey: ["email-delivery-status"],
    queryFn: () => api.getEmailDeliveryStatus({}),
  });
  const request = useMutation({
    mutationFn: () => api.requestEmailVerification({}),
    onSuccess: (r) => { setError(""); setMessage(r.message); qc.invalidateQueries({ queryKey: ["account-security"] }); },
    onError: (e) => { setMessage(""); setError(errMsg(e, "Couldn't record that request.")); },
  });
  const verify = useMutation({
    mutationFn: () => api.verifyEmail({ code: code.trim() }),
    onSuccess: (r) => {
      setError(""); setMessage(r.message); setCode("");
      qc.invalidateQueries({ queryKey: ["account-security"] });
    },
    onError: (e) => { setMessage(""); setError(errMsg(e, "That code didn't work.")); },
  });
  const d = security.data;
  return (
    <div className="space-y-4">
      <h3 className="font-bold">Email verification</h3>
      {security.isPending && <p className="text-sm text-[var(--dim)]">Reading verification status…</p>}
      {d?.emailVerified ? (
        <p className="text-sm leading-relaxed text-[var(--dim)]">
          Verified{d.emailVerifiedAt ? ` on ${d.emailVerifiedAt.slice(0, 10)}` : ""}. This address is
          confirmed for your account.
        </p>
      ) : (
        <>
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            Not verified yet. {delivery.data?.connected
              ? "Request a code and it will be emailed to this address."
              : "No email provider is connected yet, so the founder issues your 6-digit code from Administration and passes it to you directly."}
          </p>
          {delivery.data && (
            <p className="text-sm leading-relaxed text-[var(--dim)]">
              {delivery.data.connected
                ? `Email is connected through ${delivery.data.provider}. Verification and password-reset codes are emailed automatically.`
                : `Still missing: ${delivery.data.missing.join("; ")}. The provider key belongs in deployment secrets, never in the app. Until then, codes stay founder-issued and no email is ever claimed sent.`}
            </p>
          )}
          <ErrorLine error={error} />
          {message && <p role="status" className="text-sm font-semibold leading-relaxed text-[var(--success)]">{message}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={request.isPending}
              onClick={() => { setError(""); request.mutate(); }}
              className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] px-4 text-sm font-bold text-[var(--accent-soft)] disabled:opacity-60">
              {request.isPending ? "Recording…" : delivery.data?.connected ? "Send me a verification code" : "Request a verification code"}
            </button>
          </div>
          <label className="block">
            <span className={labelCls}>{delivery.data?.connected ? "6-digit verification code from your email" : "6-digit verification code from the founder"}</span>
            <input aria-label={delivery.data?.connected ? "6-digit verification code from your email" : "6-digit verification code from the founder"} inputMode="numeric"
              autoComplete="one-time-code" value={code}
              onChange={(e) => setCode(e.target.value)} placeholder="123456"
              className={`${inputCls} mt-1.5`} {...FIELDS.verifyEmail.code} />
          </label>
          <button type="button" disabled={verify.isPending || !code.trim()}
            onClick={() => { setError(""); verify.mutate(); }}
            className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
            {verify.isPending ? "Verifying…" : "Verify my email"}
          </button>
        </>
      )}
    </div>
  );
}

/** Completes a Google/Apple callback in the browser that started it.
 * The authorization code and state arrive in the URL; the PKCE verifier
 * never left this browser's session storage. */
export function OAuthCallbackHandler({ theme, onDone, onLinked, onMfa, onError }: {
  theme: "dark" | "light";
  onDone: (user: AppUser) => void;
  onLinked: (user: AppUser, message: string) => void;
  onMfa: (step: InitialMfaStep) => void;
  onError: (message: string) => void;
}) {
  const [params] = useState(oauthCallbackParams);
  const [error, setError] = useState("");
  const startedRef = useRef(false);
  const providerLabel = params?.provider === "apple" ? "Apple" : "Google";

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const fail = (message: string) => {
      clearOAuthPending();
      cleanOAuthUrl("#/signin");
      setError(message);
    };
    if (!params || !params.provider) {
      fail("That sign-in return could not be read. Start again from the sign-in screen.");
      return;
    }
    if (params.error || !params.code) {
      fail(params.error === "access_denied" || params.error === "user_cancelled_authorize"
        ? `${providerLabel} sign-in was cancelled.`
        : `${providerLabel} sign-in did not complete. Start again from the sign-in screen.`);
      return;
    }
    const pending = loadOAuthPending();
    if (!pending || pending.provider !== params.provider || pending.state !== params.state) {
      fail(`That ${providerLabel} sign-in was not started in this browser, or it has already been used. Start again from the sign-in screen.`);
      return;
    }
    api.completeOAuthSignIn({
      provider: params.provider,
      code: params.code,
      state: params.state,
      codeVerifier: pending.codeVerifier,
      providerName: params.providerName,
    }).then((r) => {
      clearOAuthPending();
      if (r.accountLinked && !r.token) {
        cleanOAuthUrl("#/account");
        onLinked(r.user, r.message);
        return;
      }
      if (r.mfaRequired && r.challengeId != null) {
        cleanOAuthUrl("#/signin");
        onMfa({ kind: "challenge", challengeId: r.challengeId, user: r.user });
        return;
      }
      if (r.mfaSetupRequired && r.token) {
        setSessionToken(r.token);
        cleanOAuthUrl("#/signin");
        onMfa({ kind: "setup", user: r.user });
        return;
      }
      if (!r.token) {
        fail(`${providerLabel} sign-in didn't return a session. Start again from the sign-in screen.`);
        return;
      }
      setSessionToken(r.token);
      cleanOAuthUrl("#/home");
      onDone(r.user);
    }).catch((e: unknown) => {
      fail(errMsg(e, `${providerLabel} sign-in did not complete. Start again from the sign-in screen.`));
    });
    // Runs once for this callback URL; callbacks are stable app handlers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={blueWhiteVars(theme)} className="archsphere-app flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[var(--bg)] px-4 text-[var(--text)]" data-theme={theme}>
      <section className="app-panel w-full max-w-md px-5 py-6" aria-labelledby="oauth-callback-title">
        <BrandMark className="w-[196px] max-w-full" />
        <h2 id="oauth-callback-title" className="mt-5 text-2xl font-bold tracking-tight">
          {error ? `${providerLabel} sign-in` : `Completing ${providerLabel} sign-in…`}
        </h2>
        {error ? (
          <>
            <p role="alert" className="mt-2 text-sm leading-relaxed text-[var(--danger-soft)]">{error}</p>
            <button type="button" onClick={() => onError(error)}
              className="mt-5 min-h-12 w-full rounded-md bg-[var(--accent)] px-5 font-bold text-[var(--on-accent)]">
              Back to sign in
            </button>
          </>
        ) : (
          <p role="status" className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            Verifying your {providerLabel} account securely. This takes a moment.
          </p>
        )}
      </section>
    </div>
  );
}

/** Linked sign-in providers for a signed-in account. Link buttons
 * appear only when that provider is actually configured. */
export function ProviderLinksPanel() {
  const [error, setError] = useState("");
  const status = useQuery({
    queryKey: ["auth-provider-status"],
    queryFn: () => api.getAuthProviderStatus({}),
  });
  const security = useQuery({
    queryKey: ["account-security"],
    queryFn: () => api.getAccountSecurity({}),
  });
  const start = useMutation({
    mutationFn: (provider: OAuthProviderName) => api.startOAuthSignIn({
      provider, intent: "link", mode: "signin",
      profession: "", organisation: "", themePreference: "light",
    }),
    onSuccess: (r) => {
      saveOAuthPending({
        provider: r.provider, state: r.state,
        codeVerifier: r.codeVerifier, intent: "link",
      });
      window.location.assign(r.authorizationUrl);
    },
    onError: (e) => setError(errMsg(e, "That provider could not be linked.")),
  });
  const d = security.data;
  const googleConfigured = status.data?.googleConfigured === true;
  const appleConfigured = status.data?.appleConfigured === true;
  return (
    <div className="space-y-4">
      <h3 className="font-bold">Google & Apple sign-in</h3>
      {security.isPending || status.isPending ? (
        <p className="text-sm text-[var(--dim)]">Reading linked sign-in providers…</p>
      ) : (
        <>
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            {d?.googleLinked || d?.appleLinked
              ? `Linked: ${[d.googleLinked ? "Google" : "", d.appleLinked ? "Apple" : ""].filter(Boolean).join(" and ")}. You can sign in with a linked provider or your email and password; two-factor authentication still applies.`
              : googleConfigured || appleConfigured
                ? "Link Google or Apple and you will be able to sign in with it as well as your email and password. Two-factor authentication still applies."
                : "Google and Apple sign-in are not configured yet, so no buttons are shown. Email and password sign-in works as normal."}
          </p>
          <ErrorLine error={error} />
          <div className="space-y-2.5">
            {googleConfigured && !d?.googleLinked && (
              <OAuthProviderButton provider="google" label="Link Google account"
                disabled={start.isPending}
                onClick={() => { setError(""); start.mutate("google"); }} />
            )}
            {appleConfigured && !d?.appleLinked && (
              <OAuthProviderButton provider="apple" label="Link Apple account"
                disabled={start.isPending}
                onClick={() => { setError(""); start.mutate("apple"); }} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
