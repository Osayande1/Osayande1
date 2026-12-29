import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";

const FIELDS = actionFields<typeof Actions>();
import { fmtDate } from "./data";
import { DatabaseStatusPanel } from "./DatabaseStatus";
import { Empty, ErrorLine, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";

export type ProviderInfo = ApiResponse<typeof api, "getPaymentProviders">["providers"][number];
export type PaymentAttempt = ApiResponse<typeof api, "getBilling">["paymentAttempts"][number];

/**
 * Paystack (primary, NGN) + Flutterwave (alternative) checkout.
 * The founder connects a provider with its publishable key only; secret
 * keys are refused by the server and never stored. A checkout callback
 * never activates a plan — provider verification does.
 */

declare global {
  interface Window {
    PaystackPop?: {
      setup: (opts: Record<string, unknown>) => { openIframe: () => void };
    };
    FlutterwaveCheckout?: (opts: Record<string, unknown>) => void;
  }
}

const SCRIPT_URLS: Record<string, string> = {
  paystack: "https://js.paystack.co/v1/inline.js",
  flutterwave: "https://checkout.flutterwave.com/v3.js",
};

function loadProviderScript(provider: string): Promise<void> {
  const url = SCRIPT_URLS[provider];
  if (!url) return Promise.reject(new Error("Unknown payment provider."));
  if (provider === "paystack" && window.PaystackPop) return Promise.resolve();
  if (provider === "flutterwave" && window.FlutterwaveCheckout) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${url}"]`);
    const script = existing ?? document.createElement("script");
    const timer = window.setTimeout(
      () => reject(new Error("The provider checkout could not load. Check your connection and try again — the invoice remains open and nothing was charged.")),
      20_000,
    );
    script.addEventListener("load", () => { window.clearTimeout(timer); resolve(); }, { once: true });
    script.addEventListener("error", () => {
      window.clearTimeout(timer);
      reject(new Error("The provider checkout could not load. The invoice remains open and nothing was charged."));
    }, { once: true });
    if (!existing) {
      script.src = url;
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

export function usePaymentProviders() {
  return useQuery({
    queryKey: ["payment-providers"],
    queryFn: () => api.getPaymentProviders({}),
  });
}

/** True on the live app (Vercel). Any other host is a workspace copy
    with its own database — payment keys saved in one copy never appear
    in the other, so a workspace copy honestly shows NOT CONNECTED while
    the live app is connected. */
export function isLiveAppHost(): boolean {
  try {
    return window.location.hostname.endsWith("vercel.app");
  } catch {
    return false;
  }
}

export function WorkspaceCopyPaymentsNote() {
  if (isLiveAppHost()) return null;
  return (
    <p role="note" className="rounded-md border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--accent-soft)]">
      <strong>Workspace copy — payment keys live in the live app, not here.</strong>{" "}
      This copy has its own fresh database, so it shows NOT CONNECTED below even though Paystack
      is connected in the live app (live key saved 25 Dec 2026). Do not paste a live key into
      this copy — keys saved here stay here, and keys saved in the live app stay there.
    </p>
  );
}

export function ProviderStatusBanner({ providers, isOwner }: { providers: ProviderInfo[]; isOwner: boolean }) {
  const connected = providers.filter((p) => p.connected);
  if (connected.length) {
    return (
      <p role="status" className="rounded-md border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--success)]">
        <strong>Provider key saved — checkout enabled, not yet verified:</strong>{" "}
        {connected.map((p) => `${p.name} (${p.mode} mode, ${p.currencies.join(", ")})`).join(" · ")}.
        Pay an invoice below by checkout — the exact amount is shown first, and the plan activates
        only after the provider verifies the payment server-to-server.
        {connected.some((p) => p.mode === "test") && (
          <> Test mode takes no real money; switch to the live publishable key when ready.</>
        )}
      </p>
    );
  }
  return (
    <p role="status" className="rounded-md border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-3 text-sm leading-relaxed text-[var(--accent-soft)]">
      <strong>NOT CONNECTED — no payment provider is connected yet.</strong> Paystack is not
      connected until the founder saves a pk_test_… or pk_live_… publishable key
      {isOwner ? " below" : ""}. Choosing a paid plan issues an invoice
      showing the exact amount first, and the plan activates when payment is confirmed — ARCHSPHERE
      never pretends a card was charged.{" "}
      {isOwner
        ? "Connect Paystack (primary for NGN) or Flutterwave below with the provider publishable key from your provider dashboard; it takes about two minutes once your provider account is verified."
        : "Once the founder connects Paystack or Flutterwave, a Pay button appears on each unpaid invoice here."}
    </p>
  );
}

export function ConnectProviderPanel() {
  const queryClient = useQueryClient();
  const providers = usePaymentProviders();
  const [provider, setProvider] = useState<"paystack" | "flutterwave">("paystack");
  const [publicKey, setPublicKey] = useState("");
  const [businessName, setBusinessName] = useState("ARCHSPHERE");
  const [currencies, setCurrencies] = useState("NGN");
  const [enabled, setEnabled] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.savePaymentProvider({ provider, publicKey: publicKey.trim(), businessName, currencies, enabled }),
    onSuccess: (r) => {
      setMessage(r.message); setError(""); setPublicKey("");
      queryClient.invalidateQueries({ queryKey: ["payment-providers"] });
      queryClient.invalidateQueries({ queryKey: ["billing"] });
    },
    onError: (e) => setError(errMsg(e, "Couldn't connect that provider.")),
  });
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const disconnect = useMutation({
    mutationFn: () => api.disconnectPaymentProvider({ provider }),
    onSuccess: (r) => {
      setMessage(r.message); setError(""); setPublicKey(""); setConfirmDisconnect(false);
      queryClient.invalidateQueries({ queryKey: ["payment-providers"] });
      queryClient.invalidateQueries({ queryKey: ["billing"] });
    },
    onError: (e) => setError(errMsg(e, "Couldn't disconnect that provider.")),
  });
  const current = providers.data?.providers.find((p) => p.provider === provider);
  const keyLooksValid = provider === "paystack"
    ? /^pk_(test|live)_[A-Za-z0-9]+$/.test(publicKey.trim())
    : /^FLWPUBK(_TEST)?-[A-Za-z0-9-]+$/.test(publicKey.trim());
  const keyIsSecret = /^(sk_|FLWSECK)/.test(publicKey.trim());
  return (
    <Panel
      title="Connect a payment provider"
      sub="Paystack is the primary provider for NGN payments; Flutterwave is the supported alternative where Paystack does not cover a currency. Only the publishable key is stored — a secret key pasted here is rejected, never saved."
    >
      <div className="mt-3"><WorkspaceCopyPaymentsNote /></div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {(providers.data?.providers ?? []).map((p) => (
          <button key={p.provider} type="button" aria-pressed={provider === p.provider}
            onClick={() => { setProvider(p.provider as "paystack" | "flutterwave"); setCurrencies(p.currencies.join(", ") || "NGN"); setBusinessName(p.businessName || "ARCHSPHERE"); setEnabled(p.publicKeyMasked ? p.enabled : true); setConfirmDisconnect(false); setError(""); }}
            className={`rounded-md border px-3.5 py-3 text-left ${provider === p.provider ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]" : "border-[var(--border)] bg-[var(--surface-3)]"}`}>
            <span className="flex items-center justify-between gap-2">
              <span className="font-bold">{p.name}</span>
              <span className={`rounded-full border px-2.5 py-1 font-mono text-[11px] font-extrabold tracking-wide ${p.connected ? "border-[color-mix(in_srgb,var(--success)_50%,transparent)] text-[var(--success)]" : "border-[color-mix(in_srgb,var(--warning-text)_60%,transparent)] bg-[color-mix(in_srgb,var(--warning-text)_10%,transparent)] text-[var(--warning-text)]"}`}>
                {p.connected
                  ? `● KEY SAVED · CHECKOUT ON · ${p.mode.toUpperCase()}${p.mode === "test" ? " · NO REAL MONEY" : ""} · NOT YET VERIFIED`
                  : p.publicKeyMasked
                    ? `○ SAVED · CHECKOUT OFF · ${p.mode.toUpperCase()}`
                    : "○ NOT CONNECTED"}
              </span>
            </span>
            <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">
              {p.publicKeyMasked
                ? `${p.businessName || "ARCHSPHERE"} · ${p.currencies.join(", ")} · key ${p.publicKeyMasked}${p.connected ? "" : " · checkout is off until you enable it below"}`
                : `Supports ${p.supportedCurrencies.join(", ")}. Connect with your ${p.publicKeyHint} publishable key.`}
            </span>
          </button>
        ))}
      </div>
      {providers.isError && <ErrorLine error={errMsg(providers.error, "Provider status couldn't load.")} />}

      <div className="mt-3"><DatabaseStatusPanel /></div>

      {current && (
        <ol className="mt-4 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-[var(--dim)]">
          {current.connectSteps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      )}

      <form className="mt-4 grid gap-2 sm:grid-cols-2" onSubmit={(e) => {
        e.preventDefault();
        if (!publicKey.trim()) { setError(`Paste the ${current?.name ?? "provider"} publishable key (${current?.publicKeyHint ?? ""}).`); return; }
        setError(""); save.mutate();
      }}>
        <Field label={`${current?.name ?? "Provider"} publishable key`}>
          <input value={publicKey} onChange={(e) => setPublicKey(e.target.value)} className={inputCls}
            placeholder={current?.publicKeyHint} autoComplete="off" aria-label="Provider publishable key" {...FIELDS.savePaymentProvider.publicKey} />
        </Field>
        <Field label="Business name shown at checkout">
          <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} className={inputCls}
            placeholder="ARCHSPHERE" aria-label="Business name shown at checkout" {...FIELDS.savePaymentProvider.businessName} />
        </Field>
        <Field label="Billing currencies (comma list)">
          <input value={currencies} onChange={(e) => setCurrencies(e.target.value)} className={inputCls}
            placeholder="NGN" aria-label="Billing currencies" {...FIELDS.savePaymentProvider.currencies} />
        </Field>
        <label className="flex min-h-11 items-end gap-2 pb-1 text-sm font-semibold">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-5 w-5" />
          Enable checkout for customers
        </label>
        <div className="sm:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={save.isPending || !keyLooksValid}
              aria-disabled={save.isPending || !keyLooksValid}
              className={`${primaryBtn} disabled:cursor-not-allowed disabled:opacity-50`}>
              {save.isPending ? "Connecting…"
                : !publicKey.trim() ? `Paste your ${current?.name ?? "provider"} publishable key first`
                : keyIsSecret ? "That's a secret key — paste the publishable key"
                : !keyLooksValid ? `Key must start with ${provider === "paystack" ? "pk_test_ or pk_live_" : "FLWPUBK"}`
                : current?.publicKeyMasked ? `Update ${current.name} connection`
                : `Connect ${current?.name ?? "provider"} with this key`}
            </button>
            {current?.publicKeyMasked && (
              <button type="button" disabled={disconnect.isPending}
                onClick={() => { if (confirmDisconnect) disconnect.mutate(); else setConfirmDisconnect(true); }}
                className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-4 text-sm font-bold text-[var(--danger-soft)] disabled:opacity-50">
                {disconnect.isPending ? "Disconnecting…"
                  : confirmDisconnect ? `Tap again to disconnect ${current.name} & delete its key`
                  : `Disconnect ${current.name}`}
              </button>
            )}
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--dim)]">
            {current?.connected
              ? `${current.name} key is SAVED and checkout is on (${current.mode} mode), but it is not verified until a real checkout payment is confirmed by ${current.name} server-to-server. Pasting a new publishable key replaces the saved one.`
              : `${current?.name ?? "This provider"} is NOT CONNECTED. Nothing is connected, and no checkout can run, until a real publishable key (${provider === "paystack" ? "pk_test_… or pk_live_…" : "FLWPUBK_TEST-… or FLWPUBK-…"}) from your own provider account is pasted above and saved.`}{" "}
            Test keys connect in test mode and take no real money. Live keys switch checkout to
            live mode automatically. Secret keys (sk_… / FLWSECK…) are rejected and never stored.
          </p>
        </div>
      </form>
      {message && <p role="status" className="mt-2 text-sm text-[var(--success)]">{message}</p>}
      <ErrorLine error={error} />
      <div className="mt-4 rounded-md border border-[var(--border)] px-3 py-2">
        <p className="text-sm font-bold">To go live — what you must provide (nothing else will do it)</p>
        <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-[var(--dim)]">
          <li><strong className="text-[var(--text)]">Your own Paystack account</strong> (primary for NGN) or Flutterwave account, created and business-verified by you in the provider's own dashboard. ARCHSPHERE cannot create it for you and has no provider account of its own.</li>
          <li><strong className="text-[var(--text)]">Your publishable key only</strong> — Paystack pk_test_… to test, pk_live_… for real money; Flutterwave FLWPUBK_TEST-… / FLWPUBK-…. Paste it in the box above. That is the only key ARCHSPHERE ever stores.</li>
          <li><strong className="text-[var(--text)]">A test payment is recommended first.</strong> In test mode, pay a test invoice with the provider's published test card (Paystack: 4084084084084081, CVV 408, any future expiry), then switch to the live publishable key. A live key saved directly also opens live checkout — either way, the plan activates only after the provider confirms the exact amount, currency and reference server-to-server.</li>
          <li><strong className="text-[var(--text)]">Your secret key, once, for verification only.</strong> When a customer pays, the founder pastes the secret key (sk_… / FLWSECK…) into the verify box for that one payment. It is used once, server-to-server, and never stored, logged or shown.</li>
        </ol>
        <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
          Never send any key in chat, email or a screenshot — paste the publishable key only in the box
          above, inside this app. Until you do, billing stays invoice-first: a paid plan issues an
          invoice showing the exact amount, and you confirm payment yourself.
        </p>
      </div>
    </Panel>
  );
}

export function PayInvoiceButtons({ invoiceId, amount, currency, providers, onDone }: {
  invoiceId: number; amount: number; currency: string;
  providers: ProviderInfo[]; onDone: (message: string) => void;
}) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  // A saved key with checkout enabled is payable: test mode for test
  // payments, live mode for real ones. The plan activates only after
  // the provider verifies the payment server-to-server.
  const usable = providers.filter((p) =>
    p.connected && p.currencies.includes(currency));
  if (!usable.length) return null;

  const pay = async (provider: ProviderInfo) => {
    setBusy(provider.provider); setError("");
    try {
      const checkout = await api.startCheckout({
        invoiceId, provider: provider.provider as "paystack" | "flutterwave", email: email.trim(),
      });
      await loadProviderScript(checkout.provider);
      const record = async (outcome: "returned" | "abandoned", txId = "") => {
        try {
          const r = await api.recordCheckoutReturn({ reference: checkout.reference, providerTransactionId: txId, outcome });
          onDone(r.message);
        } catch (e) {
          onDone(`Checkout returned with reference ${checkout.reference}, but recording it failed: ${errMsg(e, "unknown error")}. Keep the reference — verification can still confirm it.`);
        } finally {
          setBusy("");
          queryClient.invalidateQueries({ queryKey: ["billing"] });
          queryClient.invalidateQueries({ queryKey: ["payment-attempts"] });
        }
      };
      if (checkout.provider === "paystack") {
        if (!window.PaystackPop) throw new Error("Paystack checkout did not initialise. The invoice remains open.");
        window.PaystackPop.setup({
          key: checkout.publicKey,
          email: checkout.email,
          amount: checkout.amountMinor,
          currency: checkout.currency,
          ref: checkout.reference,
          metadata: { invoice: checkout.invoiceNumber, custom_fields: [
            { display_name: "Invoice", variable_name: "invoice", value: checkout.invoiceNumber },
          ] },
          callback: () => { void record("returned"); },
          onClose: () => { void record("abandoned"); },
        }).openIframe();
      } else {
        if (!window.FlutterwaveCheckout) throw new Error("Flutterwave checkout did not initialise. The invoice remains open.");
        window.FlutterwaveCheckout({
          public_key: checkout.publicKey,
          tx_ref: checkout.reference,
          amount: checkout.amount,
          currency: checkout.currency,
          customer: { email: checkout.email },
          customizations: {
            title: checkout.businessName || "ARCHSPHERE",
            description: `Invoice ${checkout.invoiceNumber}`,
          },
          callback: (response: { transaction_id?: number | string; status?: string }) => {
            void record("returned", response?.transaction_id != null ? String(response.transaction_id) : "");
          },
          onclose: () => { void record("abandoned"); },
        });
      }
    } catch (e) {
      setBusy("");
      setError(errMsg(e, "Checkout could not start. The invoice remains open and nothing was charged."));
    }
  };

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <input value={email} onChange={(e) => setEmail(e.target.value)} type="email"
        aria-label="Payer email for provider receipt" placeholder="Payer email (receipt)"
        className="min-h-10 w-48 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
        {...FIELDS.startCheckout.email} />
      {usable.map((p) => (
        <button key={p.provider} type="button" disabled={!!busy} onClick={() => void pay(p)}
          className="min-h-10 rounded-md bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--on-accent)] disabled:opacity-50">
          {busy === p.provider ? `Opening ${p.name}…` : `Pay ${currency} ${amount.toLocaleString()} with ${p.name}${p.mode === "test" ? " (test)" : ""}`}
        </button>
      ))}
      {error && <span role="alert" className="w-full text-xs text-[var(--danger-soft)]">{error}</span>}
    </span>
  );
}

const ATTEMPT_LABEL: Record<string, string> = {
  initiated: "Checkout opened",
  awaiting_verification: "Paid at provider — awaiting verification",
  verified: "Verified — plan active",
  failed: "Verification failed — not activated",
  abandoned: "Checkout closed — unpaid",
};

export function PaymentAttemptsPanel({ attempts, founder }: { attempts: PaymentAttempt[]; founder: boolean }) {
  const queryClient = useQueryClient();
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const verify = useMutation({
    mutationFn: (reference: string) => api.verifyPaymentAttempt({ reference, secretKey: secrets[reference] ?? "" }),
    onSuccess: (r, reference) => {
      setMessage(r.message); setError("");
      setSecrets((s) => ({ ...s, [reference]: "" }));
      queryClient.invalidateQueries({ queryKey: ["billing"] });
      queryClient.invalidateQueries({ queryKey: ["payment-attempts"] });
      queryClient.invalidateQueries({ queryKey: ["admin-ops"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => setError(errMsg(e, "Verification failed. Nothing was activated.")),
  });
  return (
    <Panel
      title="Provider payments & verification"
      sub={founder
        ? "Every checkout attempt. Verify an awaiting payment with the provider secret key supplied once — used server-to-server for that payment only, never stored. Activation happens only when the provider confirms the exact amount, currency and reference."
        : "Your checkout attempts. A plan activates only after the provider confirms payment server-to-server; an awaiting attempt needs founder verification."}
    >
      {attempts.length === 0 ? (
        <Empty title="No provider payments yet">
          When a customer pays an invoice by Paystack or Flutterwave checkout, the attempt, reference
          and verification status appear here. Manual bank-transfer confirmations stay in the invoice record.
        </Empty>
      ) : (
        <ul className="mt-3 space-y-2">
          {attempts.map((a) => (
            <li key={a.id} className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-bold">{a.providerName} · {a.currency} {a.amount.toLocaleString()}</span>
                <span className={`font-mono text-[11px] font-bold tracking-wide ${a.status === "verified" ? "text-[var(--success)]" : a.status === "failed" ? "text-[var(--danger-soft)]" : "text-[var(--accent-soft)]"}`}>
                  {(ATTEMPT_LABEL[a.status] ?? a.status).toUpperCase()}
                </span>
                <span className="ml-auto font-mono text-[11px] text-[var(--dim)]">{fmtDate(a.createdAt.slice(0, 10))}</span>
              </div>
              <p className="mt-0.5 break-all text-[13px] leading-relaxed text-[var(--dim)]">
                Invoice {a.invoiceNumber || a.invoiceId}{a.organisation ? ` · ${a.organisation}` : ""} · reference {a.reference}
                {a.providerTransactionId ? ` · provider transaction ${a.providerTransactionId}` : ""}
                {a.channel ? ` · ${a.channel}` : ""}{a.email ? ` · ${a.email}` : ""}
                {a.detail ? <><br />{a.detail}</> : null}
              </p>
              {founder && a.status !== "verified" && (
                <form className="mt-2 flex flex-wrap gap-1.5" onSubmit={(e) => {
                  e.preventDefault();
                  if (!(secrets[a.reference] ?? "").trim()) {
                    setError(`Paste the ${a.providerName} secret key for this one verification. It is never stored.`);
                    return;
                  }
                  setError(""); verify.mutate(a.reference);
                }}>
                  <input type="password" value={secrets[a.reference] ?? ""} autoComplete="off"
                    aria-label={`${a.providerName} secret key for one verification`}
                    placeholder={`${a.providerName} secret key — used once, never stored`}
                    onChange={(e) => setSecrets({ ...secrets, [a.reference]: e.target.value })}
                    className="min-h-10 min-w-64 flex-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                    {...FIELDS.verifyPaymentAttempt.secretKey} />
                  <button type="submit" disabled={verify.isPending} className={ghostBtn}>
                    {verify.isPending ? "Verifying with provider…" : `Verify with ${a.providerName} & activate`}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {message && <p role="status" className="mt-2 text-sm text-[var(--success)]">{message}</p>}
      <ErrorLine error={error} />
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
        Paystack charges NGN in kobo and Flutterwave in major units; verification compares the
        provider-confirmed amount against the invoice before anything activates.
      </p>
    </Panel>
  );
}

export function FounderPaymentAttempts() {
  const attempts = useQuery({
    queryKey: ["payment-attempts"],
    queryFn: () => api.listPaymentAttempts({}),
  });
  if (attempts.isPending) return <p className="text-sm text-[var(--dim)]">Reading provider payments…</p>;
  if (attempts.isError)
    return <ErrorLine error={errMsg(attempts.error, "Provider payments couldn't load.")} />;
  return <PaymentAttemptsPanel attempts={attempts.data.attempts} founder />;
}
