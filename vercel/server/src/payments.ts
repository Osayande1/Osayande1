import type { Ctx } from "./vercel-shim.js";
import { hostContracts } from "./vercel-privileged.js";
import * as schema from "./schema.js";

/**
 * Real payment-provider checkout: Paystack (primary, NGN first) and
 * Flutterwave (alternative where Paystack does not cover a currency).
 *
 * Honesty and safety rules, enforced here and in the actions:
 * - Only publishable keys are stored (Paystack pk_test_/pk_live_,
 *   Flutterwave FLWPUBK_). A secret-looking key is rejected, never saved.
 * - The founder's secret key is supplied transiently to verify one payment
 *   server-to-server. It is used for that single provider call and is never
 *   persisted, logged or returned.
 * - A browser checkout callback is NOT proof of payment. It only moves an
 *   attempt to awaiting_verification. A plan activates only after the
 *   provider's verify API confirms status, amount, currency and reference.
 * - With no provider connected, nothing here invents a checkout: invoices
 *   are issued first and the founder confirms payment manually.
 * - Sandbox testing only: ARCHSPHERE_PAYSTACK_API_BASE /
 *   ARCHSPHERE_FLUTTERWAVE_API_BASE (see providerApiBase below) let the
 *   verify call point at a local mock provider during a test run. They are
 *   never set in production; unset, verification always goes to the real
 *   provider. No real key is ever used in a test — test keys are
 *   format-valid placeholders that no provider would accept.
 */

export type ProviderKey = "paystack" | "flutterwave";

export const PROVIDERS: Record<ProviderKey, {
  name: string;
  currencies: string[];
  publicKeyHint: string;
  connectSteps: string[];
}> = {
  paystack: {
    name: "Paystack",
    currencies: ["NGN", "GHS", "ZAR", "KES", "USD"],
    publicKeyHint: "pk_test_… or pk_live_…",
    connectSteps: [
      "Create / sign in to your Paystack business account and complete business verification for live payments.",
      "In Paystack Dashboard go to Settings → API Keys & Webhooks.",
      "Copy the Public Key (pk_test_… for testing, pk_live_… for real money) and paste it below. Never paste the Secret Key here — ARCHSPHERE refuses to store it.",
      "Test first in Test mode with a Paystack test card, then switch the key to pk_live_… and mode to Live when you are ready to take real payments.",
      "When a customer pays, the attempt appears below as awaiting verification. Paste your Secret Key into the verify box for that one payment — it is used once, server-to-server, and never stored — and the plan activates only if Paystack confirms the exact amount and currency.",
    ],
  },
  flutterwave: {
    name: "Flutterwave",
    currencies: ["NGN", "GHS", "KES", "ZAR", "USD", "GBP", "EUR", "UGX", "TZS", "RWF", "ZMW", "XAF", "XOF"],
    publicKeyHint: "FLWPUBK_TEST-… or FLWPUBK-…",
    connectSteps: [
      "Create / sign in to your Flutterwave account and complete business verification for live payments.",
      "In Flutterwave Dashboard go to Settings → API Keys (Developers).",
      "Copy the Public Key (FLWPUBK_TEST-… for testing, FLWPUBK-… for real money) and paste it below. Never paste the Secret Key here — ARCHSPHERE refuses to store it.",
      "Test first in Test mode, then switch to the live public key and Live mode for real payments.",
      "When a customer pays, verify that one payment below with your Secret Key supplied once — used server-to-server, never stored. The plan activates only if Flutterwave confirms the exact amount, currency and reference.",
    ],
  },
};

export function validatePublicKey(provider: ProviderKey, key: string): string | null {
  const k = key.trim();
  if (!k) return "Paste the provider public key.";
  if (/^(sk_|FLWSECK)/i.test(k))
    return "That is a SECRET key. Never paste it here — ARCHSPHERE stores only the publishable key. Copy the Public Key from the provider dashboard instead.";
  if (provider === "paystack" && !/^pk_(test|live)_[A-Za-z0-9]+$/.test(k))
    return "A Paystack public key starts with pk_test_ or pk_live_. Check you copied the Public Key, not the Secret Key.";
  if (provider === "flutterwave" && !/^FLWPUBK(_TEST)?-[A-Za-z0-9-]+$/.test(k))
    return "A Flutterwave public key starts with FLWPUBK_TEST- or FLWPUBK-. Check you copied the Public Key, not the Secret Key.";
  return null;
}

export function keyMode(provider: ProviderKey, key: string): "test" | "live" {
  if (provider === "paystack") return key.startsWith("pk_live_") ? "live" : "test";
  return key.startsWith("FLWPUBK_TEST") ? "test" : "live";
}

export async function providerConfigs(ctx: Ctx) {
  return ctx.db<typeof schema>().select().from(schema.paymentProviderConfigs);
}

export function shapeProvider(row: typeof schema.paymentProviderConfigs.$inferSelect | undefined, provider: ProviderKey) {
  const meta = PROVIDERS[provider];
  return {
    provider,
    name: meta.name,
    connected: !!row && row.enabled && !!row.publicKey,
    enabled: row?.enabled ?? false,
    mode: row?.mode ?? "test",
    businessName: row?.businessName ?? "",
    currencies: (row?.currencies || "NGN").split(",").map((c) => c.trim()).filter(Boolean),
    supportedCurrencies: meta.currencies,
    publicKeyHint: meta.publicKeyHint,
    // Publishable keys are safe to send to the browser for checkout.
    publicKey: row?.publicKey ?? "",
    publicKeyMasked: row?.publicKey
      ? `${row.publicKey.slice(0, 12)}…${row.publicKey.slice(-4)}`
      : "",
    connectSteps: meta.connectSteps,
    updatedBy: row?.updatedBy ?? "",
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : "",
  };
}

export type VerifyResult = {
  ok: boolean;
  providerStatus: string;
  amount: number | null;
  currency: string;
  reference: string;
  channel: string;
  message: string;
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/**
 * Provider API base URL. The real hosts are the default. The sandbox-test
 * overrides (ARCHSPHERE_PAYSTACK_API_BASE /
 * ARCHSPHERE_FLUTTERWAVE_API_BASE) exist ONLY so the checkout flow can be
 * tested end to end against a local mock provider (no real key, no real
 * money); they are read host-side in server/src/privileged.ts, because
 * action code cannot read the environment. They are never set in
 * production — unset, every verification goes to the real provider. If
 * the privileged host function is unavailable, the real hosts are used.
 * The calling action must declare hostContracts.hostProviderApiBases.
 */
export async function providerApiBase(ctx: Ctx, provider: ProviderKey): Promise<string> {
  try {
    const bases = await ctx.executePrivileged(hostContracts.hostProviderApiBases, {});
    return provider === "paystack" ? bases.paystack : bases.flutterwave;
  } catch {
    return provider === "paystack" ? "https://api.paystack.co" : "https://api.flutterwave.com";
  }
}

async function providerGet(url: string, secretKey: string): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: "application/json", authorization: `Bearer ${secretKey}` },
    });
    const data = (await response.json().catch(() => null)) as unknown;
    if (!isRecord(data))
      throw new Error(`The provider returned an unreadable response (HTTP ${response.status}). Nothing was activated.`);
    return data;
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError")
      throw new Error("The provider did not answer in time. Nothing was activated — try verification again.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Server-to-server verification with the founder's transient secret key.
 * Paystack: GET https://api.paystack.co/transaction/verify/{reference}
 *   data.status === "success", data.amount in kobo, data.currency.
 * Flutterwave: GET https://api.flutterwave.com/v3/transactions/{id}/verify
 *   (or verify_by_reference?tx_ref=), data.status === "successful",
 *   data.amount in major units, data.currency, data.tx_ref.
 */
export async function verifyWithProvider(ctx: Ctx, args: {
  provider: ProviderKey;
  secretKey: string;
  reference: string;
  providerTransactionId: string;
}): Promise<VerifyResult> {
  const secret = args.secretKey.trim();
  if (!secret) throw new Error("Paste the provider secret key for this one verification. It is used once and never stored.");
  if (args.provider === "paystack") {
    if (!/^sk_(test|live)_/.test(secret))
      throw new Error("That does not look like a Paystack secret key (sk_test_… / sk_live_…). Nothing was activated.");
    const body = await providerGet(
      `${await providerApiBase(ctx, "paystack")}/transaction/verify/${encodeURIComponent(args.reference)}`,
      secret,
    );
    const data = isRecord(body.data) ? body.data : {};
    const status = typeof data.status === "string" ? data.status : "";
    const amountKobo = typeof data.amount === "number" ? data.amount : null;
    return {
      ok: body.status === true && status === "success",
      providerStatus: status || (typeof body.message === "string" ? body.message : "unknown"),
      amount: amountKobo == null ? null : amountKobo / 100,
      currency: typeof data.currency === "string" ? data.currency : "",
      reference: typeof data.reference === "string" ? data.reference : "",
      channel: typeof data.channel === "string" ? data.channel : "",
      message: typeof body.message === "string" ? body.message : "",
    };
  }
  if (!/^FLWSECK(_TEST)?-/.test(secret))
    throw new Error("That does not look like a Flutterwave secret key (FLWSECK_TEST-… / FLWSECK-…). Nothing was activated.");
  const flutterwaveBase = await providerApiBase(ctx, "flutterwave");
  const url = args.providerTransactionId
    ? `${flutterwaveBase}/v3/transactions/${encodeURIComponent(args.providerTransactionId)}/verify`
    : `${flutterwaveBase}/v3/transactions/verify_by_reference?tx_ref=${encodeURIComponent(args.reference)}`;
  const body = await providerGet(url, secret);
  const data = isRecord(body.data) ? body.data : {};
  const status = typeof data.status === "string" ? data.status : "";
  return {
    ok: body.status === "success" && status === "successful",
    providerStatus: status || (typeof body.message === "string" ? body.message : "unknown"),
    amount: typeof data.amount === "number" ? data.amount : null,
    currency: typeof data.currency === "string" ? data.currency : "",
    reference: typeof data.tx_ref === "string" ? data.tx_ref : "",
    channel: typeof data.payment_type === "string" ? data.payment_type : "",
    message: typeof body.message === "string" ? body.message : "",
  };
}
