/**
 * Host-only behaviour for ARCHSPHERE, exposed to actions through typed
 * privileged functions. Action code itself must stay portable: it cannot
 * read the `process` global (the build rejects it, and the published
 * server fails to load if it slips through — that is what broke sign-in
 * with a generic "app is busy" error). Everything that needs deployment
 * secrets lives here instead:
 *
 * - Email provider configuration and sending (ARCHSPHERE_EMAIL_PROVIDER,
 *   RESEND_API_KEY / SENDGRID_API_KEY, ARCHSPHERE_EMAIL_FROM).
 * - Google sign-in (GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET /
 *   GOOGLE_OAUTH_REDIRECT_URI): authorization URL, code exchange and
 *   ID-token signature/claim verification.
 * - Sign in with Apple (APPLE_SERVICE_ID / APPLE_TEAM_ID / APPLE_KEY_ID /
 *   APPLE_PRIVATE_KEY / APPLE_REDIRECT_URI): authorization URL, ES256
 *   client-secret JWT, code exchange and ID-token verification.
 * - Turso readiness (TURSO_DATABASE_URL / TURSO_AUTH_TOKEN): booleans
 *   and the URL host prefix only, for the database-status surface.
 * - Payment/email/OAuth API base overrides, which exist ONLY so provider
 *   verification can be tested in the sandbox against a local mock.
 *   Never set them in production; unset, every call goes to the real
 *   provider.
 *
 * With nothing configured — the state of every deployment until the
 * founder sets the secrets up — status reports configured/connected:
 * false and sending/exchange refuse plainly. No secret is ever returned
 * to action code, logged, or stored in the database. SMTP and Gmail
 * sending are not implemented and say so rather than pretending.
 */
import { z } from "zod";
import { tursoConfig } from "./turso.js";

// VERCEL PORT ONLY: the Hatch runtime provides privileged contracts/handlers
// through @hatch/space-sdk. On Vercel the same contract shapes and the same
// handler logic run here, reading deployment secrets from process.env and
// calling the providers directly (fetch + WebCrypto). No secret is ever
// returned to action code, logged, or stored in the database.
export type PrivilegedContract<Req extends z.ZodType = z.ZodType, Res extends z.ZodType = z.ZodType> = {
  id: string;
  request: Req;
  response: Res;
};

export const hostContracts = {
  hostEmailStatus: {
    id: "hostEmailStatus" as const,
    request: z.object({}),
    response: z.object({
      provider: z.enum(["resend", "sendgrid", "smtp", "gmail"]).nullable(),
      connected: z.boolean(),
      from: z.string().nullable(),
      missing: z.array(z.string()),
      blockedReason: z.string().nullable(),
    }),
  },
  hostSendEmail: {
    id: "hostSendEmail" as const,
    request: z.object({
      to: z.string().max(320),
      subject: z.string().max(300),
      text: z.string().max(20_000),
      html: z.string().max(40_000).optional(),
    }),
    response: z.object({
      provider: z.enum(["resend", "sendgrid", "smtp", "gmail"]),
      id: z.string().nullable(),
    }),
    timeoutMs: 30_000,
  },
  hostAuthProviderStatus: {
    id: "hostAuthProviderStatus" as const,
    request: z.object({}),
    response: z.object({
      email: z.object({
        provider: z.enum(["resend", "sendgrid", "smtp", "gmail"]).nullable(),
        connected: z.boolean(),
        from: z.string().nullable(),
        missing: z.array(z.string()),
        blockedReason: z.string().nullable(),
      }),
      google: z.object({
        configured: z.boolean(),
        missing: z.array(z.string()),
        redirectUri: z.string().nullable(),
      }),
      apple: z.object({
        configured: z.boolean(),
        missing: z.array(z.string()),
        redirectUri: z.string().nullable(),
      }),
    }),
  },
  hostOAuthAuthorizationUrl: {
    id: "hostOAuthAuthorizationUrl" as const,
    request: z.object({
      provider: z.enum(["google", "apple"]),
      state: z.string().min(16).max(300),
      nonce: z.string().min(16).max(300),
      codeChallenge: z.string().max(300).optional(),
    }),
    response: z.object({
      authorizationUrl: z.string(),
      redirectUri: z.string(),
    }),
  },
  hostOAuthExchange: {
    id: "hostOAuthExchange" as const,
    request: z.object({
      provider: z.enum(["google", "apple"]),
      code: z.string().min(1).max(4000),
      codeVerifier: z.string().max(300).optional(),
    }),
    response: z.object({
      provider: z.enum(["google", "apple"]),
      subject: z.string(),
      email: z.string(),
      emailVerified: z.boolean(),
      name: z.string(),
      nonce: z.string().nullable(),
    }),
    timeoutMs: 30_000,
  },
  hostProviderApiBases: {
    id: "hostProviderApiBases" as const,
    request: z.object({}),
    response: z.object({
      paystack: z.string(),
      flutterwave: z.string(),
    }),
  },
  // Turso readiness: booleans and the URL host prefix only. The
  // TURSO_DATABASE_URL / TURSO_AUTH_TOKEN values never leave this file.
  hostTursoStatus: {
    id: "hostTursoStatus" as const,
    request: z.object({}),
    response: z.object({
      urlConfigured: z.boolean(),
      tokenConfigured: z.boolean(),
      configured: z.boolean(),
      urlHostPrefix: z.string().nullable(),
    }),
  },
} as const;

type EmailProvider = "resend" | "sendgrid" | "smtp" | "gmail";
type OAuthProvider = "google" | "apple";
const PROVIDERS: EmailProvider[] = ["resend", "sendgrid", "smtp", "gmail"];

function env(name: string): string {
  return (process.env[name] ?? "").trim();
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function validSender(from: string): boolean {
  const bracket = from.match(/<([^<>]+)>\s*$/);
  const address = (bracket?.[1] ?? from).trim();
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address);
}

function emailConfig() {
  const raw = env("ARCHSPHERE_EMAIL_PROVIDER").toLowerCase();
  const provider = (PROVIDERS as string[]).includes(raw) ? (raw as EmailProvider) : null;
  const from = env("ARCHSPHERE_EMAIL_FROM") || null;
  if (!provider) {
    return {
      provider: null, connected: false, from,
      missing: [
        "ARCHSPHERE_EMAIL_PROVIDER=resend (recommended) — or sendgrid",
        ...(from ? [] : ["ARCHSPHERE_EMAIL_FROM — the verified sender, e.g. ARCHSPHERE <no-reply@auth.example.com>"]),
        ...(env("RESEND_API_KEY") ? [] : ["RESEND_API_KEY — stored as a deployment secret, never in chat or the app database"]),
      ],
      blockedReason: "No email provider is configured.",
    };
  }
  const missing: string[] = [];
  if (!from) missing.push("ARCHSPHERE_EMAIL_FROM — the verified sender, e.g. ARCHSPHERE <no-reply@auth.example.com>");
  else if (!validSender(from)) missing.push("ARCHSPHERE_EMAIL_FROM must be an email address, optionally as Name <address@example.com>");
  if (provider === "resend" && !env("RESEND_API_KEY"))
    missing.push("RESEND_API_KEY — stored as a deployment secret, never in chat or the app database");
  if (provider === "sendgrid" && !env("SENDGRID_API_KEY"))
    missing.push("SENDGRID_API_KEY — stored as a deployment secret, never in chat or the app database");
  if (provider === "smtp") {
    if (!env("ARCHSPHERE_SMTP_HOST")) missing.push("ARCHSPHERE_SMTP_HOST");
    if (!env("ARCHSPHERE_SMTP_PORT")) missing.push("ARCHSPHERE_SMTP_PORT");
    if (!env("ARCHSPHERE_SMTP_USER")) missing.push("ARCHSPHERE_SMTP_USER");
    if (!env("ARCHSPHERE_SMTP_PASS")) missing.push("ARCHSPHERE_SMTP_PASS");
  }
  if (provider === "gmail")
    missing.push("Gmail send scope (OAuth) — the workspace Gmail connection reads mail only");
  let blockedReason: string | null = null;
  if (provider === "smtp")
    blockedReason = "SMTP is named but not implemented: this runtime ships no SMTP client library, so no SMTP mail can be sent until one is added. Use Resend instead.";
  if (provider === "gmail")
    blockedReason = "Gmail sending is not connected: the workspace Gmail connection reads mail only and has no send scope. Use Resend instead.";
  return {
    provider, connected: missing.length === 0 && blockedReason == null, from, missing, blockedReason,
  };
}

function redirectProblem(provider: OAuthProvider, value: string): string | null {
  let url: URL;
  try { url = new URL(value); } catch { return "must be a complete URL"; }
  if (url.username || url.password) return "must not contain a username or password";
  if (url.hash) return "must not contain a # fragment";
  if (url.search) return "must not contain a query string — ARCHSPHERE identifies the provider from the OAuth state";
  const host = url.hostname.toLowerCase();
  const loopback = host === "localhost" || host === "127.0.0.1" || host === "::1";
  if (provider === "google") {
    if (url.protocol !== "https:" && !(url.protocol === "http:" && loopback))
      return "must use HTTPS (plain HTTP is accepted only for localhost)";
    return null;
  }
  if (url.protocol !== "https:") return "must use HTTPS";
  if (loopback || !host.includes(".") || /^\d+\.\d+\.\d+\.\d+$/.test(host))
    return "must use a public domain name (Apple does not accept localhost or an IP address)";
  return null;
}

function googleConfig() {
  const clientId = env("GOOGLE_OAUTH_CLIENT_ID");
  const clientSecret = env("GOOGLE_OAUTH_CLIENT_SECRET");
  const redirectUri = env("GOOGLE_OAUTH_REDIRECT_URI") || null;
  const missing: string[] = [];
  if (!clientId) missing.push("GOOGLE_OAUTH_CLIENT_ID — from the Google Cloud OAuth web client");
  else if (!clientId.endsWith(".apps.googleusercontent.com"))
    missing.push("GOOGLE_OAUTH_CLIENT_ID does not look like a Google OAuth client ID (it should end .apps.googleusercontent.com)");
  if (!clientSecret) missing.push("GOOGLE_OAUTH_CLIENT_SECRET — stored as a deployment secret, never in chat, client code or the app database");
  if (!redirectUri) missing.push("GOOGLE_OAUTH_REDIRECT_URI — the exact authorised redirect URI registered in Google Cloud");
  else {
    const problem = redirectProblem("google", redirectUri);
    if (problem) missing.push(`GOOGLE_OAUTH_REDIRECT_URI ${problem}`);
  }
  return { clientId, clientSecret, redirectUri, missing, configured: missing.length === 0 };
}

function applePrivateKey(): string {
  return env("APPLE_PRIVATE_KEY").replace(/\\n/g, "\n");
}

function appleConfig() {
  const serviceId = env("APPLE_SERVICE_ID");
  const teamId = env("APPLE_TEAM_ID");
  const keyId = env("APPLE_KEY_ID");
  const privateKey = applePrivateKey();
  const redirectUri = env("APPLE_REDIRECT_URI") || null;
  const missing: string[] = [];
  if (!serviceId) missing.push("APPLE_SERVICE_ID — the Sign in with Apple Services ID (used as client_id)");
  if (!teamId) missing.push("APPLE_TEAM_ID — the 10-character Apple Developer Team ID");
  else if (!/^[A-Z0-9]{10}$/.test(teamId)) missing.push("APPLE_TEAM_ID should be the 10-character Apple Developer Team ID");
  if (!keyId) missing.push("APPLE_KEY_ID — the 10-character Key ID of the Sign in with Apple private key");
  else if (!/^[A-Z0-9]{10}$/.test(keyId)) missing.push("APPLE_KEY_ID should be the 10-character Key ID shown beside the .p8 key");
  if (!privateKey) missing.push("APPLE_PRIVATE_KEY — the full contents of the downloaded .p8 key, stored as a deployment secret (literal \\n line breaks are accepted)");
  else if (!privateKey.includes("BEGIN PRIVATE KEY") || !privateKey.includes("END PRIVATE KEY"))
    missing.push("APPLE_PRIVATE_KEY must contain the full .p8 PEM text, including BEGIN PRIVATE KEY and END PRIVATE KEY");
  if (!redirectUri) missing.push("APPLE_REDIRECT_URI — the exact Return URL registered on the Services ID; its endpoint must accept Apple's form_post");
  else {
    const problem = redirectProblem("apple", redirectUri);
    if (problem) missing.push(`APPLE_REDIRECT_URI ${problem}`);
  }
  return { serviceId, teamId, keyId, privateKey, redirectUri, missing, configured: missing.length === 0 };
}

function authProviderStatus() {
  const google = googleConfig();
  const apple = appleConfig();
  return {
    email: emailConfig(),
    google: { configured: google.configured, missing: google.missing, redirectUri: google.redirectUri },
    apple: { configured: apple.configured, missing: apple.missing, redirectUri: apple.redirectUri },
  };
}

function emailApiBase(provider: "resend" | "sendgrid"): string {
  const override = provider === "resend"
    ? process.env.ARCHSPHERE_RESEND_API_BASE
    : process.env.ARCHSPHERE_SENDGRID_API_BASE;
  const base = (override ?? "").trim().replace(/\/+$/, "");
  if (base) return base;
  return provider === "resend" ? "https://api.resend.com" : "https://api.sendgrid.com";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function postEmailJson(
  url: string, apiKey: string, body: unknown,
): Promise<{ data: Record<string, unknown> | null; messageId: string | null }> {
  let response: Response;
  try {
    response = await fetchWithTimeout(url, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError")
      throw new Error("The email provider did not answer in time. No email was sent — the code is still valid; ask the founder to pass it to you directly.");
    throw new Error("The email provider could not be reached. No email was sent — the code is still valid; ask the founder to pass it to you directly.");
  }
  const text = await response.text().catch(() => "");
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (isRecord(parsed)) data = parsed;
    } catch { data = null; }
  }
  if (!response.ok) {
    const errors = data && Array.isArray(data.errors) ? data.errors : [];
    const first = errors.find(isRecord);
    const detail = String(data?.message ?? data?.error ?? first?.message ?? "").slice(0, 240);
    throw new Error(
      `The email provider refused the message (HTTP ${response.status}${detail ? `: ${detail}` : ""}). No email was sent — the code is still valid; ask the founder to pass it to you directly.`,
    );
  }
  // SendGrid answers 202 with an empty body and the id in a header;
  // Resend answers JSON with `id`. Both are success.
  return {
    data,
    messageId: response.headers.get("x-message-id")
      ?? (typeof data?.id === "string" ? data.id : null),
  };
}

/* ---------------- OAuth / OIDC ---------------- */

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/")
    + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function decodeJwtPart(value: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(new TextDecoder().decode(base64UrlDecode(value)));
  if (!isRecord(parsed)) throw new Error("The provider returned an unreadable identity token.");
  return parsed;
}

function oauthApiBase(provider: OAuthProvider): string {
  const override = provider === "google"
    ? process.env.ARCHSPHERE_GOOGLE_API_BASE
    : process.env.ARCHSPHERE_APPLE_API_BASE;
  const base = (override ?? "").trim().replace(/\/+$/, "");
  if (base) return base;
  return provider === "google" ? "https://oauth2.googleapis.com" : "https://appleid.apple.com";
}

async function verifyIdToken(args: {
  provider: OAuthProvider;
  idToken: string;
  audience: string;
}): Promise<Record<string, unknown>> {
  const parts = args.idToken.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2])
    throw new Error("The provider returned an unreadable identity token. Sign-in was not completed.");
  const header = decodeJwtPart(parts[0]);
  const claims = decodeJwtPart(parts[1]);
  if (header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid)
    throw new Error("The provider identity token uses an unexpected signing method. Sign-in was not completed.");

  const jwksUrl = args.provider === "google"
    ? (env("ARCHSPHERE_GOOGLE_API_BASE")
        ? `${oauthApiBase("google")}/certs`
        : "https://www.googleapis.com/oauth2/v3/certs")
    : `${oauthApiBase("apple")}/auth/keys`;
  let jwksResponse: Response;
  try {
    jwksResponse = await fetchWithTimeout(jwksUrl, { headers: { accept: "application/json" } });
  } catch {
    throw new Error("The provider's signing keys could not be reached, so the identity token could not be verified. Sign-in was not completed.");
  }
  if (!jwksResponse.ok)
    throw new Error("The provider's signing keys could not be read, so the identity token could not be verified. Sign-in was not completed.");
  const jwks: unknown = await jwksResponse.json().catch(() => null);
  const keys = isRecord(jwks) && Array.isArray(jwks.keys) ? jwks.keys.filter(isRecord) : [];
  const jwk = keys.find((k) => k.kid === header.kid && k.kty === "RSA");
  if (!jwk)
    throw new Error("The provider identity token was signed with an unknown key. Sign-in was not completed.");
  const key = await crypto.subtle.importKey(
    "jwk",
    { kty: "RSA", n: String(jwk.n ?? ""), e: String(jwk.e ?? ""), alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  ).catch(() => null);
  if (!key) throw new Error("The provider signing key could not be used. Sign-in was not completed.");
  const verified = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64UrlDecode(parts[2]).buffer as ArrayBuffer,
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  ).catch(() => false);
  if (!verified)
    throw new Error("The provider identity token signature did not verify. Sign-in was not completed.");

  const issuers = args.provider === "google"
    ? ["https://accounts.google.com", "accounts.google.com"]
    : ["https://appleid.apple.com"];
  if (typeof claims.iss !== "string" || !issuers.includes(claims.iss))
    throw new Error("The provider identity token came from an unexpected issuer. Sign-in was not completed.");
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(args.audience))
    throw new Error("The provider identity token was issued for a different application. Sign-in was not completed.");
  const now = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== "number" || claims.exp < now - 60)
    throw new Error("The provider identity token has expired. Start sign-in again.");
  if (typeof claims.iat === "number" && claims.iat > now + 300)
    throw new Error("The provider identity token is dated in the future. Sign-in was not completed.");
  if (typeof claims.sub !== "string" || !claims.sub)
    throw new Error("The provider identity token carries no account identifier. Sign-in was not completed.");
  return claims;
}

async function appleClientSecret(): Promise<string> {
  const config = appleConfig();
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "ES256", kid: config.keyId, typ: "JWT" };
  const payload = {
    iss: config.teamId,
    iat: now,
    exp: now + 600,
    aud: "https://appleid.apple.com",
    sub: config.serviceId,
  };
  const signingInput = `${base64UrlEncode(new TextEncoder().encode(JSON.stringify(header)))}.${base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)))}`;
  const pemBody = config.privateKey
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      "pkcs8",
      base64UrlDecode(pemBody.replace(/\+/g, "-").replace(/\//g, "_")).buffer as ArrayBuffer,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign"],
    );
  } catch {
    throw new Error("APPLE_PRIVATE_KEY could not be read as an Apple .p8 private key. Sign-in was not completed.");
  }
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function exchangeOAuthCode(args: {
  provider: OAuthProvider;
  code: string;
  codeVerifier?: string;
}) {
  const isGoogle = args.provider === "google";
  const google = googleConfig();
  const apple = appleConfig();
  const configured = isGoogle ? google.configured : apple.configured;
  if (!configured) {
    const missing = isGoogle ? google.missing : apple.missing;
    throw new Error(`${isGoogle ? "Google" : "Apple"} sign-in is not configured (${missing.join("; ")}).`);
  }
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: args.code,
    redirect_uri: (isGoogle ? google.redirectUri : apple.redirectUri) ?? "",
    client_id: isGoogle ? google.clientId : apple.serviceId,
    client_secret: isGoogle ? google.clientSecret : await appleClientSecret(),
  });
  if (isGoogle && args.codeVerifier) body.set("code_verifier", args.codeVerifier);
  const tokenUrl = isGoogle
    ? `${oauthApiBase("google")}/token`
    : `${oauthApiBase("apple")}/auth/token`;
  let response: Response;
  try {
    response = await fetchWithTimeout(tokenUrl, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/x-www-form-urlencoded",
        // Apple's token endpoint expects a User-Agent.
        "user-agent": "ARCHSPHERE/1.0",
      },
      body,
    });
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError")
      throw new Error(`The ${isGoogle ? "Google" : "Apple"} token service did not answer in time. Start sign-in again.`);
    throw new Error(`The ${isGoogle ? "Google" : "Apple"} token service could not be reached. Start sign-in again.`);
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok || !isRecord(data) || typeof data.id_token !== "string") {
    const providerError = isRecord(data) && typeof data.error === "string"
      ? data.error.slice(0, 80)
      : `HTTP ${response.status}`;
    throw new Error(`${isGoogle ? "Google" : "Apple"} refused the sign-in code (${providerError}). Start sign-in again — codes work once and expire quickly.`);
  }
  const claims = await verifyIdToken({
    provider: args.provider,
    idToken: data.id_token,
    audience: isGoogle ? google.clientId : apple.serviceId,
  });
  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  return {
    provider: args.provider,
    subject: String(claims.sub),
    email,
    emailVerified: claims.email_verified === true || claims.email_verified === "true",
    name: typeof claims.name === "string" ? claims.name.trim().slice(0, 120) : "",
    nonce: typeof claims.nonce === "string" ? claims.nonce : null,
  };
}

export const hostHandlers: Record<string, (args: any) => unknown | Promise<unknown>> = {
  hostEmailStatus: () => emailConfig(),

  hostSendEmail: async (email) => {
    const config = emailConfig();
    if (!config.connected || !config.provider || !config.from) {
      if (config.blockedReason && config.provider) throw new Error(config.blockedReason);
      throw new Error(
        `No email service is connected (${config.missing.join("; ")}). No email was sent.`,
      );
    }
    const from = config.from;
    const html = email.html ?? `<p>${escapeHtml(email.text).replace(/\n/g, "<br>")}</p>`;
    if (config.provider === "resend") {
      const { messageId } = await postEmailJson(
        `${emailApiBase("resend")}/emails`, env("RESEND_API_KEY"),
        { from, to: [email.to], subject: email.subject, text: email.text, html },
      );
      return { provider: "resend" as const, id: messageId };
    }
    if (config.provider === "sendgrid") {
      const sender = from.match(/^(.*?)\s*<([^<>]+)>\s*$/);
      const { messageId } = await postEmailJson(
        `${emailApiBase("sendgrid")}/v3/mail/send`, env("SENDGRID_API_KEY"),
        {
          personalizations: [{ to: [{ email: email.to }] }],
          from: sender
            ? { email: sender[2]!.trim(), name: sender[1]!.trim() || undefined }
            : { email: from },
          subject: email.subject,
          content: [
            { type: "text/plain", value: email.text },
            { type: "text/html", value: html },
          ],
        },
      );
      return { provider: "sendgrid" as const, id: messageId };
    }
    throw new Error("This email provider cannot send from ARCHSPHERE yet — see getEmailDeliveryStatus.");
  },

  hostAuthProviderStatus: () => authProviderStatus(),

  hostOAuthAuthorizationUrl: (args) => {
    if (args.provider === "google") {
      const config = googleConfig();
      if (!config.configured || !config.redirectUri)
        throw new Error(`Google sign-in is not configured (${config.missing.join("; ")}).`);
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.searchParams.set("client_id", config.clientId);
      url.searchParams.set("redirect_uri", config.redirectUri);
      url.searchParams.set("response_type", "code");
      url.searchParams.set("scope", "openid email profile");
      url.searchParams.set("state", args.state);
      url.searchParams.set("nonce", args.nonce);
      url.searchParams.set("prompt", "select_account");
      if (args.codeChallenge) {
        url.searchParams.set("code_challenge", args.codeChallenge);
        url.searchParams.set("code_challenge_method", "S256");
      }
      return { authorizationUrl: url.toString(), redirectUri: config.redirectUri };
    }
    const config = appleConfig();
    if (!config.configured || !config.redirectUri)
      throw new Error(`Apple sign-in is not configured (${config.missing.join("; ")}).`);
    const url = new URL("https://appleid.apple.com/auth/authorize");
    url.searchParams.set("client_id", config.serviceId);
    url.searchParams.set("redirect_uri", config.redirectUri);
    url.searchParams.set("response_type", "code");
    // Apple requires form_post whenever name/email scope is requested.
    // The registered Return URL endpoint must accept that POST and hand
    // code/state (and the first-time user name) back to the app.
    url.searchParams.set("scope", "name email");
    url.searchParams.set("response_mode", "form_post");
    url.searchParams.set("state", args.state);
    url.searchParams.set("nonce", args.nonce);
    return { authorizationUrl: url.toString(), redirectUri: config.redirectUri };
  },

  hostOAuthExchange: (args) => exchangeOAuthCode(args),

  hostProviderApiBases: () => {
    const clean = (v: string | undefined, fallback: string) => {
      const base = (v ?? "").trim().replace(/\/+$/, "");
      return base || fallback;
    };
    return {
      paystack: clean(process.env.ARCHSPHERE_PAYSTACK_API_BASE, "https://api.paystack.co"),
      flutterwave: clean(process.env.ARCHSPHERE_FLUTTERWAVE_API_BASE, "https://api.flutterwave.com"),
    };
  },

  hostTursoStatus: () => tursoConfig(process.env),
};
