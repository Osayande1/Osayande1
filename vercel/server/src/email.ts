/**
 * Portable facade for ARCHSPHERE's host-only identity providers.
 *
 * Provider configuration, secrets, sending, OAuth code exchange and
 * ID-token verification live in server/src/privileged.ts because they
 * read deployment secrets from the host environment. Action code must
 * stay portable — reading `process` here fails the build and broke the
 * published server before. Actions declare the host contracts they use
 * and pass their ctx through these helpers.
 *
 * Nothing here pretends a provider is connected. With no secrets set,
 * status reports connected/configured: false, email sending refuses,
 * Google/Apple buttons stay hidden, and founder-issued codes remain the
 * fallback. No provider key is stored in the database or returned to
 * the client.
 */
import type { Ctx } from "./vercel-shim.js";
import { hostContracts } from "./vercel-privileged.js";

export type EmailProvider = "resend" | "sendgrid" | "smtp" | "gmail";
export type OAuthProvider = "google" | "apple";

export type EmailConfig = {
  provider: EmailProvider | null;
  connected: boolean;
  from: string | null;
  missing: string[];
  blockedReason: string | null;
};

export type OAuthProviderStatus = {
  configured: boolean;
  missing: string[];
  redirectUri: string | null;
};

export type AuthProviderStatus = {
  email: EmailConfig;
  google: OAuthProviderStatus;
  apple: OAuthProviderStatus;
};

const NOT_CONNECTED: EmailConfig = {
  provider: null,
  connected: false,
  from: null,
  missing: ["ARCHSPHERE_EMAIL_PROVIDER=resend (recommended) — or sendgrid"],
  blockedReason: "No email provider is configured.",
};

const NOT_CONFIGURED: AuthProviderStatus = {
  email: NOT_CONNECTED,
  google: { configured: false, missing: ["Google OAuth is not configured."], redirectUri: null },
  apple: { configured: false, missing: ["Apple sign-in is not configured."], redirectUri: null },
};

/** Reads the mailer configuration from the host. The calling action
 * must declare hostContracts.hostEmailStatus. */
export async function getEmailConfig(ctx: Ctx): Promise<EmailConfig> {
  try {
    return await ctx.executePrivileged(hostContracts.hostEmailStatus, {});
  } catch {
    return NOT_CONNECTED;
  }
}

/** Reads email + Google + Apple configuration from the host. The
 * calling action must declare hostContracts.hostAuthProviderStatus. */
export async function getAuthProviderConfig(ctx: Ctx): Promise<AuthProviderStatus> {
  try {
    return await ctx.executePrivileged(hostContracts.hostAuthProviderStatus, {});
  } catch {
    return NOT_CONFIGURED;
  }
}

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

/**
 * Sends one email through the configured provider, host-side. Throws
 * when no provider is configured or the provider refuses the message.
 * A send failure never consumes a code — callers keep the code valid
 * and fall back to founder hand-delivery. The calling action must
 * declare hostContracts.hostSendEmail.
 */
export async function sendEmail(
  ctx: Ctx,
  email: OutgoingEmail,
): Promise<{ provider: EmailProvider; id: string | null }> {
  return ctx.executePrivileged(hostContracts.hostSendEmail, email);
}

export function verificationEmail(to: string, code: string): OutgoingEmail {
  return {
    to,
    subject: "Your ARCHSPHERE verification code",
    text: [
      "Your ARCHSPHERE verification code is:",
      "",
      code,
      "",
      "Enter it in Account settings → Email verification. The code expires in 24 hours and works once.",
      "If you did not ask for this, you can ignore it — no account change is made until the code is entered.",
    ].join("\n"),
  };
}

export async function sendVerificationEmail(
  ctx: Ctx,
  to: string,
  code: string,
): Promise<{ provider: EmailProvider; id: string | null }> {
  return sendEmail(ctx, verificationEmail(to, code));
}

export function passwordResetEmail(to: string, code: string): OutgoingEmail {
  return {
    to,
    subject: "Your ARCHSPHERE password reset code",
    text: [
      "Your ARCHSPHERE password reset code is:",
      "",
      code,
      "",
      "Enter it on the sign-in screen under “Forgot your password?”, together with your new password. The code expires in 2 hours and works once. Setting a new password signs out every existing session.",
      "If you did not ask for this, you can ignore it — your password does not change until the code is entered.",
    ].join("\n"),
  };
}

export async function sendPasswordResetEmail(
  ctx: Ctx,
  to: string,
  code: string,
): Promise<{ provider: EmailProvider; id: string | null }> {
  return sendEmail(ctx, passwordResetEmail(to, code));
}

export function emailDeliveryTestEmail(to: string): OutgoingEmail {
  return {
    to,
    subject: "ARCHSPHERE email delivery test",
    text: [
      "This is a test email from ARCHSPHERE.",
      "",
      "If you received it, the configured email provider accepted and delivered mail from ARCHSPHERE. Verification and password-reset codes use this same sending path.",
    ].join("\n"),
  };
}

/** Builds the provider authorization URL host-side. The calling action
 * must declare hostContracts.hostOAuthAuthorizationUrl. */
export async function oauthAuthorizationUrl(
  ctx: Ctx,
  args: {
    provider: OAuthProvider;
    state: string;
    nonce: string;
    codeChallenge?: string;
  },
): Promise<{ authorizationUrl: string; redirectUri: string }> {
  return ctx.executePrivileged(hostContracts.hostOAuthAuthorizationUrl, args);
}

/** Exchanges an authorization code and verifies the ID token host-side.
 * The calling action must declare hostContracts.hostOAuthExchange. */
export async function exchangeOAuthCode(
  ctx: Ctx,
  args: { provider: OAuthProvider; code: string; codeVerifier?: string },
): Promise<{
  provider: OAuthProvider;
  subject: string;
  email: string;
  emailVerified: boolean;
  name: string;
  nonce: string | null;
}> {
  return ctx.executePrivileged(hostContracts.hostOAuthExchange, args);
}
