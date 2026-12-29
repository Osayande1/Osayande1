import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { fmtDate } from "./data";
import { PLANS, planAmount, planByKey, ngn, type PlanInfo } from "./plans";
import { PdfBuilder } from "./pdf";
import { Empty, ErrorLine, FIELDS, Field, Panel, Stats, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { ConnectProviderPanel, PayInvoiceButtons, PaymentAttemptsPanel, ProviderStatusBanner, WorkspaceCopyPaymentsNote } from "./Payments";
import { PaymentStatusPanel } from "./Production";

type Billing = ApiResponse<typeof api, "getBilling">;
type Invoice = Billing["invoices"][number];

const selectCls = inputCls;

/**
 * Billing & Subscription Management Centre. Prices are the founder's
 * proposed launch prices; annual billing carries a 15% discount. The
 * exact amount is always shown before payment, invoices/receipts are
 * downloadable PDFs, and every change lands in the billing history.
 */
export function BillingPage({ isOwner }: { isOwner: boolean }) {
  const queryClient = useQueryClient();
  const billing = useQuery({ queryKey: ["billing"], queryFn: () => api.getBilling({}) });
  const connect = useQuery({ queryKey: ["connect"], queryFn: () => api.getConnect({}) });
  const [category, setCategory] = useState<"individual" | "company" | "supplier">("individual");
  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
  const [seats, setSeats] = useState<Record<string, number>>({ team: 5, business: 10 });
  const [directoryId, setDirectoryId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["billing"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["connect"] });
  };
  const choose = useMutation({
    mutationFn: (plan: PlanInfo) => api.choosePlan({
      planKey: plan.key, billingCycle: cycle,
      seats: seats[plan.key] ?? plan.minSeats,
      organisation: "",
      directoryId: plan.category === "supplier" && directoryId ? Number(directoryId) : null,
    }),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't choose that plan.")),
  });
  const manage = useMutation({
    mutationFn: (v: { subscriptionId: number; action: "cancel" | "reactivate" | "set_cycle" | "set_seats"; billingCycle?: "monthly" | "annual"; seats?: number }) =>
      api.manageSubscription({ subscriptionId: v.subscriptionId, action: v.action, billingCycle: v.billingCycle ?? "monthly", seats: v.seats ?? 1 }),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't update that subscription.")),
  });

  if (billing.isPending) return <p className="mx-auto max-w-6xl px-4 py-10 text-[var(--dim)]" role="status">Reading your billing centre…</p>;
  if (billing.isError || !billing.data)
    return <p role="alert" className="mx-auto max-w-6xl px-4 py-10 text-[var(--danger-soft)]">Billing couldn't be loaded. Reload to try again.</p>;
  const b = billing.data;
  const activeSub = b.subscriptions.find((s) => s.status === "active" && s.category === category);
  const pendingSub = b.subscriptions.find((s) => s.status === "pending_payment");

  return (
    <main className="mx-auto max-w-6xl space-y-3 px-3 pb-8 pt-3 sm:px-4">
      <div className="app-ribbon px-4 py-4">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Billing & subscription management centre</p>
        <h1 className="mt-0.5 page-title">
          {b.isFounder ? "Founder — full access to everything" : `You're on ${b.planName}`}
        </h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          Proposed launch prices in Nigerian naira; annual billing saves 15%. The exact amount
          is always shown before payment, and paid plans issue an invoice first — a plan
          activates only after the provider verifies payment. ARCHSPHERE never pretends a
          card was charged.
        </p>
        <details className="explain">
          <summary>How billing works</summary>
          <p className="max-w-3xl pb-1 text-sm leading-relaxed text-[var(--dim)]">
            Six revenue streams, one transparent centre: individual, company and supplier
            subscriptions, marketplace commissions, AI/resource credits and enterprise
            services. Pay an invoice by Paystack (primary for NGN) or Flutterwave checkout
            once connected.
          </p>
        </details>
      </div>

      {message && <p role="status" className="rounded-md border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-4 py-3 text-sm text-[var(--success)]">{message}</p>}
      <ErrorLine error={error} />
      {pendingSub && (
        <p role="status" className="rounded-md border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-3 text-sm text-[var(--accent-soft)]">
          {planByKey(pendingSub.planKey).name} is waiting on payment confirmation — invoice below for{" "}
          {ngn(pendingSub.amount)}. Your current access continues meanwhile.
        </p>
      )}

      <WorkspaceCopyPaymentsNote />
      <ProviderStatusBanner providers={b.paymentProviders} isOwner={isOwner} />
      <PaymentStatusPanel />
      {isOwner && <ConnectProviderPanel />}

      <Stats items={[
        ["Current plan", b.planName, b.isFounder ? "No limits, ever" : activeSub ? `Renews ${fmtDate(activeSub.renewalDate)}` : "Free plan"],
        ["Projects", b.projectLimit == null ? `${b.projectCount} · unlimited` : `${b.projectCount} of ${b.projectLimit}`, "Plan allowance"],
        ["AI credits", b.isFounder ? "Unlimited" : `${b.aiAvailable.toLocaleString()} available`, b.isFounder ? "Founder access" : `${b.aiUsedThisMonth} used of ${b.aiAllowance.toLocaleString()} this month${b.aiPurchasedBalance ? ` · ${b.aiPurchasedBalance} purchased` : ""}`],
        ["Storage", b.isFounder ? `${b.storageUsedMb} MB used` : `${b.storageUsedMb} of ${b.storageLimitMb} MB`, "Documents across projects"],
      ]} />

      <Panel title="Compare plans" sub="Affordable for individuals, students and growing businesses; premium for established firms, contractors, developers and major organisations. Regional pricing applies per market — until a regional price is published for your country, billing stays in NGN rather than converting at an invented rate.">
        <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Plan category">
          {([["individual", "Individual"], ["company", "Company & teams"], ["supplier", "Supplier listings"]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={category === k} onClick={() => setCategory(k)}
              className={`min-h-11 rounded-md px-4 text-sm font-bold ${category === k ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--text)]"}`}>
              {label}
            </button>
          ))}
          <div className="ml-auto flex overflow-hidden rounded-md border border-[var(--border)]" role="group" aria-label="Billing cycle">
            {(["monthly", "annual"] as const).map((c) => (
              <button key={c} type="button" aria-pressed={cycle === c} onClick={() => setCycle(c)}
                className={`min-h-11 px-4 text-sm font-bold ${cycle === c ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--text)]"}`}>
                {c === "monthly" ? "Monthly" : "Annual −15%"}
              </button>
            ))}
          </div>
        </div>
        {category === "supplier" && (
          <div className="mt-3 max-w-md">
            <Field label="Apply listing to directory entry">
              <select aria-label="Apply listing to directory entry" value={directoryId} onChange={(e) => setDirectoryId(e.target.value)} className={selectCls}>
                <option value="">Choose later in Connect</option>
                {(connect.data?.directory ?? []).map((d) => (
                  <option key={d.id} value={d.id}>{d.name} — currently {d.listingTier}</option>
                ))}
              </select>
            </Field>
            <p className="mt-1 text-xs text-[var(--dim)]">Featured placements are always labelled. Paid promotion never misrepresents quality, reliability or search relevance.</p>
          </div>
        )}
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {PLANS.filter((p) => p.category === category).map((plan) => {
            const seatCount = seats[plan.key] ?? plan.minSeats;
            const amount = planAmount(plan, cycle, seatCount);
            const isCurrent = !b.isFounder && b.subscriptions.some(
              (s) => s.planKey === plan.key && s.status === "active");
            return (
              <article key={plan.key} className={`flex flex-col rounded-lg border p-4 ${isCurrent ? "border-[var(--accent)] bg-[var(--accent)]/[0.07]" : "border-[var(--border)] bg-[var(--surface-3)]"}`}>
                <p className="text-xs font-semibold text-[var(--accent-soft)]">
                  {plan.category.toUpperCase()}{isCurrent ? " · CURRENT PLAN" : ""}
                </p>
                <h3 className="mt-1 text-lg font-bold tracking-tight">{plan.name}</h3>
                <p className="text-xs leading-snug text-[var(--dim)]">{plan.audience}</p>
                {plan.monthlyPrice == null ? (
                  <p className="mt-3 text-2xl font-extrabold tracking-tight">Custom quotation</p>
                ) : (
                  <>
                    <p className="mt-3 text-2xl font-extrabold tracking-tight">
                      {amount === 0 ? "Free" : ngn(amount)}
                      <span className="text-sm font-semibold text-[var(--dim)]">
                        {amount === 0 ? "" : cycle === "annual" ? " / year" : " / month"}
                      </span>
                    </p>
                    <p className="font-mono text-[11px] leading-relaxed text-[var(--dim)]">
                      {plan.perSeat
                        ? `${ngn(plan.monthlyPrice)} per paid seat/month · minimum ${plan.minSeats} seats · minimum ${ngn(plan.monthlyPrice * plan.minSeats)}/month`
                        : plan.monthlyPrice === 0 ? "₦0 — genuine value, not a teaser"
                        : `${ngn(plan.monthlyPrice)} per user/month`}
                      {cycle === "annual" && amount > 0
                        ? ` · normally ${ngn(planAmount(plan, "monthly", seatCount) * 12)}/year, 15% annual discount applied`
                        : ""}
                    </p>
                  </>
                )}
                {plan.perSeat && plan.monthlyPrice != null && (
                  <div className="mt-3">
                    <Field label={`Paid seats (minimum ${plan.minSeats})`}>
                      <input type="number" value={seatCount} {...FIELDS.choosePlan.seats}
                        aria-label={`Paid seats for ${plan.name}`}
                        onChange={(e) => setSeats({ ...seats, [plan.key]: Math.max(plan.minSeats, Number(e.target.value) || plan.minSeats) })}
                        className={inputCls} />
                    </Field>
                    <p className="mt-1 font-mono text-[11px] text-[var(--dim)]">
                      {seatCount} seats = {ngn(planAmount(plan, "monthly", seatCount))}/month
                      {cycle === "annual" ? ` · ${ngn(amount)}/year after 15% discount` : ""}
                    </p>
                  </div>
                )}
                <ul className="mt-3 flex-1 space-y-1.5">
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-2 text-[13px] leading-snug text-[var(--dim)]">
                      <span className="text-[var(--accent)]" aria-hidden>✓</span>{f}
                    </li>
                  ))}
                </ul>
                {plan.monthlyPrice == null ? (
                  <EnterpriseRequest />
                ) : (
                  <button type="button" disabled={choose.isPending || isCurrent}
                    onClick={() => choose.mutate(plan)}
                    className={`mt-4 min-h-11 rounded-md px-4 text-sm font-bold disabled:opacity-50 ${isCurrent ? "border border-[var(--accent)] text-[var(--accent-soft)]" : "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent-strong)]"}`}>
                    {isCurrent ? "Current plan"
                      : amount === 0 ? `Switch to ${plan.name} — free`
                      : `Choose ${plan.name} — ${ngn(amount)}${cycle === "annual" ? "/year" : "/month"}`}
                  </button>
                )}
                {plan.monthlyPrice != null && plan.monthlyPrice > 0 && (
                  <p className="mt-1.5 text-center text-[11px] text-[var(--dim)]">
                    Invoice first, then Paystack/Flutterwave checkout. Plan activates after provider verification. No surprise charges.
                  </p>
                )}
              </article>
            );
          })}
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
          Prices are proposed launch prices, to be validated against operating costs, customer demand and
          actual capabilities at launch. The 15% annual discount applies to eligible annual subscriptions
          paid upfront; AI/rendering credits, marketplace commissions and separately billed services are not
          included. Enterprise annual contracts are negotiated separately.
        </p>
      </Panel>

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Your subscriptions" sub="Upgrade, downgrade, change cycle or seats, cancel or reactivate. Company administrators manage organisation billing and paid seats here.">
          {b.subscriptions.length === 0 ? (
            <Empty title={b.isFounder ? "Founder workspace — no subscription needed" : "On the free Explorer plan"}>
              {b.isFounder
                ? "You have access to everything. Customer subscriptions appear in Administration as people join."
                : "Choose a plan above whenever you're ready. Explorer keeps genuine value in the meantime."}
            </Empty>
          ) : (
            <ul className="mt-3 space-y-2">
              {b.subscriptions.map((s) => (
                <li key={s.id} className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-bold">{planByKey(s.planKey).name}</span>
                    <span className="font-mono text-[11px] font-bold tracking-wide text-[var(--accent-soft)]">
                      {s.status.replace("_", " ").toUpperCase()}{s.cancelAtPeriodEnd ? " · CANCELS AT PERIOD END" : ""}
                    </span>
                    <span className="ml-auto font-mono text-sm">{ngn(s.amount)} / {s.billingCycle === "annual" ? "year" : "month"}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--dim)]">
                    {s.organisation} · {s.seats} seat{s.seats === 1 ? "" : "s"} · started {fmtDate(s.startDate)} · renews {fmtDate(s.renewalDate)}
                    {s.autoRenew && !s.cancelAtPeriodEnd ? " · auto-renews" : ""}
                  </p>
                  {["active", "pending_payment"].includes(s.status) && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {s.cancelAtPeriodEnd ? (
                        <button type="button" className={ghostBtn} onClick={() => manage.mutate({ subscriptionId: s.id, action: "reactivate" })}>Reactivate</button>
                      ) : (
                        <button type="button" className={ghostBtn} onClick={() => manage.mutate({ subscriptionId: s.id, action: "cancel" })}>Cancel at period end</button>
                      )}
                      <button type="button" className={ghostBtn}
                        onClick={() => manage.mutate({ subscriptionId: s.id, action: "set_cycle", billingCycle: s.billingCycle === "annual" ? "monthly" : "annual" })}>
                        Switch to {s.billingCycle === "annual" ? "monthly" : "annual (−15%)"}
                      </button>
                      {planByKey(s.planKey).perSeat && (
                        <>
                          <button type="button" className={ghostBtn}
                            onClick={() => manage.mutate({ subscriptionId: s.id, action: "set_seats", seats: s.seats + 1 })}>Add a seat</button>
                          {s.seats > planByKey(s.planKey).minSeats && (
                          <button type="button" className={ghostBtn}
                            onClick={() => manage.mutate({ subscriptionId: s.id, action: "set_seats", seats: s.seats - 1 })}>Remove a seat</button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Invoices & receipts — controlled documents" sub="Each invoice is a controlled document: stable document number, version, review status and an append-only audit history. The PDF is a rendering of that record, not the record itself. Paid invoices carry a receipt number and payment method.">
          {b.invoices.length === 0 ? (
            <Empty title="No invoices yet">Choosing a paid plan issues the first one — amount shown before payment, always.</Empty>
          ) : (
            <ul className="mt-3 space-y-2">
              {b.invoices.map((inv) => (
                <li key={inv.id} className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{inv.docNumber || inv.number} · {ngn(inv.amount)}</p>
                    <p className="text-xs text-[var(--dim)]">
                      Controlled document v{inv.version} · review status {inv.reviewStatus} ·{" "}
                      {inv.organisation} · issued {fmtDate(inv.issuedDate)} · due {fmtDate(inv.dueDate)} ·{" "}
                      <span className={inv.status === "paid" ? "font-bold text-[var(--success)]" : "font-bold text-[var(--accent-soft)]"}>
                        {inv.status.toUpperCase()}
                      </span>
                      {inv.receiptNumber ? ` · receipt ${inv.receiptNumber}` : ""}
                      {inv.paymentMethod ? ` · ${inv.paymentMethod}` : ""}
                    </p>
                    <InvoiceAudit inv={inv} />
                  </div>
                  <button type="button" className={ghostBtn} onClick={() => downloadInvoice(inv)}>
                    Download {inv.status === "paid" ? "receipt" : "invoice"} PDF
                  </button>
                  {inv.status !== "paid" && inv.status !== "void" && (
                    <PayInvoiceButtons invoiceId={inv.id} amount={inv.amount} currency={inv.currency}
                      providers={b.paymentProviders}
                      onDone={(m) => { setMessage(m); refresh(); }} />
                  )}
                </li>
              ))}
            </ul>
          )}
          <Credits b={b} refresh={refresh} />
        </Panel>
      </div>

      <PaymentAttemptsPanel attempts={b.paymentAttempts} founder={isOwner} />

      <Organisation b={b} refresh={refresh} />

      <div className="grid gap-3 xl:grid-cols-2">
        <RegionalPricingPanel isOwner={isOwner} />
        <Panel title="Billing history" sub="Every subscription change, invoice, payment and credit movement — kept, not overwritten.">
          {b.events.length === 0 ? (
            <Empty title="Nothing yet">Plan choices, invoices, payments and credit grants will be recorded here.</Empty>
          ) : (
            <ul className="mt-3 space-y-2">
              {b.events.map((e) => (
                <li key={e.id} className="border-b border-[var(--border)] pb-2 text-sm">
                  <span className="font-bold">{e.kind}</span>
                  {e.amount != null && e.amount > 0 ? <span className="font-mono text-[var(--accent-soft)]"> · {ngn(e.amount)}</span> : null}
                  <span className="block text-[13px] leading-relaxed text-[var(--dim)]">
                    {e.detail} · {e.actor} · {fmtDate(e.createdAt.slice(0, 10))}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
            Cancellation stops renewal at the end of the paid period — access continues until then.
            Refunds for unused periods and disputed charges are handled case by case from the invoice
            record; marketplace cancellations, refunds and disputes follow the transaction terms in Connect.
            Payment details are never stored in ARCHSPHERE.
          </p>
        </Panel>
      </div>
    </main>
  );
}

function InvoiceAudit({ inv }: { inv: Invoice }) {
  const [open, setOpen] = useState(false);
  let rows: { event: string; actor: string; date: string; detail: string }[] = [];
  try { rows = JSON.parse(inv.auditHistory) as typeof rows; } catch { rows = []; }
  if (!Array.isArray(rows) || rows.length === 0)
    return <p className="mt-1 text-xs text-[var(--dim)]">Audit history starts with the next controlled event on this document.</p>;
  return (
    <div className="mt-1">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="min-h-8 text-xs font-bold text-[var(--accent-soft)]">
        {open ? "Hide" : "Show"} audit history ({rows.length} event{rows.length === 1 ? "" : "s"})
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
          {rows.map((r, i) => (
            <li key={i}>
              <span className="font-bold text-[var(--text)]">{r.event}</span> · {fmtDate(r.date)} · {r.actor}
              {r.detail ? ` — ${r.detail}` : ""}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function downloadInvoice(inv: Invoice) {
  const pdf = new PdfBuilder(false);
  pdf.frame();
  pdf.text(48, 70, "ARCHSPHERE", 22, true, 0.08);
  pdf.text(48, 90, inv.status === "paid" ? "Receipt" : "Invoice", 13, true, 0.35);
  pdf.text(380, 70, inv.docNumber || inv.number, 13, true, 0.08);
  pdf.text(380, 90, `${inv.status.toUpperCase()} · v${inv.version} · ${inv.reviewStatus}`, 11, true, 0.45);
  pdf.line(48, 108, 547, 108, 1, 0.3);
  pdf.text(48, 132, "Billed to", 9, false, 0.5);
  pdf.text(48, 150, inv.organisation, 13, true, 0.1);
  pdf.text(48, 176, `Issued ${fmtDate(inv.issuedDate)}`, 10, false, 0.3);
  pdf.text(48, 194, `Due ${fmtDate(inv.dueDate)}`, 10, false, 0.3);
  if (inv.paidDate) pdf.text(48, 212, `Paid ${fmtDate(inv.paidDate)}${inv.paymentMethod ? ` by ${inv.paymentMethod}` : ""}`, 10, false, 0.3);
  if (inv.receiptNumber) pdf.text(48, 230, `Receipt ${inv.receiptNumber}`, 10, false, 0.3);
  let y = 268;
  pdf.text(48, y, "Description", 9, true, 0.5);
  pdf.text(470, y, "Amount", 9, true, 0.5);
  pdf.line(48, y + 8, 547, y + 8, 0.7, 0.4);
  y += 30;
  let lines: { label: string; amount: number }[] = [];
  try { lines = JSON.parse(inv.lines) as { label: string; amount: number }[]; } catch { lines = []; }
  if (!lines.length) lines = [{ label: inv.notes || "ARCHSPHERE subscription", amount: inv.amount }];
  for (const line of lines) {
    y = pdf.paragraph(48, y, line.label, 62, 10.5, 15, 0.15);
    pdf.text(470, y - 15, `NGN ${line.amount.toLocaleString()}`, 10.5, false, 0.15);
    y += 6;
  }
  pdf.line(48, y + 4, 547, y + 4, 0.7, 0.4);
  pdf.text(380, y + 28, "Total", 12, true, 0.1);
  pdf.text(470, y + 28, `NGN ${inv.amount.toLocaleString()}`, 12, true, 0.1);
  y += 70;
  y = pdf.paragraph(48, y, inv.notes, 88, 9.5, 14, 0.4);
  let audit: { event: string; actor: string; date: string; detail: string }[] = [];
  try { audit = JSON.parse(inv.auditHistory) as typeof audit; } catch { audit = []; }
  if (Array.isArray(audit) && audit.length) {
    y = pdf.paragraph(48, y + 10,
      `Controlled document ${inv.docNumber || inv.number} version ${inv.version} (${inv.reviewStatus}). Audit: ${audit.map((a) => `${a.event} ${a.date} by ${a.actor}`).join("; ")}. This PDF renders the controlled record held in ARCHSPHERE.`,
      88, 9.5, 14, 0.4);
  }
  y = pdf.paragraph(48, y + 10,
    "ARCHSPHERE — one connected ecosystem for the entire built environment. Prices shown before payment; annual subscriptions include the 15% annual discount where stated. Keep this document for your records.",
    88, 9.5, 14, 0.4);
  pdf.download(`${inv.number}-${inv.status === "paid" ? "receipt" : "invoice"}.pdf`);
}

function Credits({ b, refresh }: { b: Billing; refresh: () => void }) {
  const [kind, setKind] = useState<"ai" | "rendering" | "processing">("ai");
  const [credits, setCredits] = useState("500");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const request = useMutation({
    mutationFn: () => api.requestCredits({ kind, credits: Number(credits) || 0, note }),
    onSuccess: (r) => { setMsg(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that request.")),
  });
  const pct = b.aiAllowance > 0 ? Math.min(100, Math.round((b.aiUsedThisMonth / b.aiAllowance) * 100)) : 0;
  return (
    <div className="mt-5 border-t border-[var(--border)] pt-4">
      <h3 className="font-bold tracking-tight">AI & resource credits</h3>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
        Included monthly allowances rise with your plan. Extra credits would cover advanced AI analysis,
        large model work, high-resolution rendering, animation and heavy processing — but extra credits
        are <span className="font-bold text-[var(--text)]">not yet priced</span>: no top-up price is
        published, so none is charged or invoiced. A request below is recorded and answered when credit
        pricing is published. Normal viewing, ordinary collaboration and basic navigation never need
        credits, and unlimited AI is never promised.
      </p>
      {!b.isFounder && (
        <div className="mt-3">
          <div className="flex justify-between font-mono text-[11px] text-[var(--dim)]">
            <span>AI allowance this month</span>
            <span>{b.aiUsedThisMonth.toLocaleString()} / {b.aiAllowance.toLocaleString()} USED · {b.aiAvailable.toLocaleString()} AVAILABLE</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface-3)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="AI allowance used">
            <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
      <form className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!(Number(credits) >= 10)) { setError("Request at least 10 credits."); return; }
        request.mutate();
      }}>
        <Field label="Credit type">
          <select aria-label="Credit type" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={selectCls}>
            <option value="ai">AI credits</option>
            <option value="rendering">Rendering credits</option>
            <option value="processing">Processing credits</option>
          </select>
        </Field>
        <Field label="How many">
          <input type="number" value={credits} aria-label="How many credits" {...FIELDS.requestCredits.credits}
            onChange={(e) => setCredits(e.target.value)} className={inputCls} />
        </Field>
        <div className="flex items-end">
          <button type="submit" disabled={request.isPending} className={primaryBtn}>Record credit request (not yet priced)</button>
        </div>
        <Field label="What for (optional)" className="sm:col-span-3">
          <input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} {...FIELDS.requestCredits.note}
            placeholder="e.g. large BIM model analysis for the tower project" />
        </Field>
      </form>
      {msg && <p role="status" className="mt-2 text-sm text-[var(--success)]">{msg}</p>}
      <ErrorLine error={error} />
    </div>
  );
}

function Organisation({ b, refresh }: { b: Billing; refresh: () => void }) {
  const [name, setName] = useState(b.organisation?.name ?? "");
  const [country, setCountry] = useState(b.organisation?.country ?? "");
  const [member, setMember] = useState({ name: "", email: "", role: "Project lead", memberType: "internal" as "internal" | "external", permissions: "", status: "invited" as "invited" | "active", projectId: "" });
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const saveOrg = useMutation({
    mutationFn: () => api.saveOrganisation({ name: name.trim(), country, currency: "NGN" }),
    onSuccess: () => { setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't save the organisation.")),
  });
  const saveMember = useMutation({
    mutationFn: () => api.saveOrgMember({
      id: null, name: member.name.trim(), email: member.email, role: member.role,
      memberType: member.memberType,
      projectId: member.memberType === "external" && member.projectId ? Number(member.projectId) : null,
      permissions: member.permissions, status: member.status,
    }),
    onSuccess: (r) => {
      setWarning(r.seatWarning); setError("");
      setMember({ name: "", email: "", role: "Project lead", memberType: "internal", permissions: "", status: "invited", projectId: "" });
      refresh();
    },
    onError: (e) => setError(errMsg(e, "Couldn't add that member.")),
  });
  const toggleMember = useMutation({
    mutationFn: (m: NonNullable<typeof org>["members"][number]) => api.saveOrgMember({
      id: m.id, name: m.name, email: m.email, role: m.role,
      memberType: m.memberType as "internal" | "external",
      projectId: m.projectId, permissions: m.permissions,
      status: m.status === "active" ? "invited" : "active",
    }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't change that member's status.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOrgMember({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't remove that member.")),
  });
  const org = b.organisation;
  const internal = org?.members.filter((m) => m.memberType === "internal") ?? [];
  const internalReserved = internal.filter((m) => m.status !== "removed").length;
  const companySub = b.subscriptions.find((x) => x.category === "company" && x.status === "active");
  const paidSeats = companySub?.seats ?? 0;
  const external = org?.members.filter((m) => m.memberType === "external") ?? [];
  return (
    <Panel title="Company workspace, seats & collaborators"
      sub="Type A — internal company teamwork: employees and permanent members hold paid seats and, once active, open the organisation's projects at their permission role. Type B — external project collaboration: clients, consultants, suppliers, contractors and reviewers get free access to the one project you choose, linked to the account with their email — never the whole company workspace.">
      <form className="mt-3 grid gap-2 sm:grid-cols-[2fr_1fr_auto]" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) { setError("Name your company workspace."); return; }
        saveOrg.mutate();
      }}>
        <Field label="Company / organisation name">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="e.g. Studio name or firm" {...FIELDS.saveOrganisation.name} />
        </Field>
        <Field label="Country">
          <input value={country} onChange={(e) => setCountry(e.target.value)} className={inputCls} placeholder="Any country" {...FIELDS.saveOrganisation.country} />
        </Field>
        <div className="flex items-end">
          <button type="submit" disabled={saveOrg.isPending} className={primaryBtn}>{org ? "Save company" : "Create company workspace"}</button>
        </div>
      </form>
      {org && (
        <>
          <form className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!member.name.trim()) { setError("Name the member."); return; }
            saveMember.mutate();
          }}>
            <Field label="Member name"><input value={member.name} onChange={(e) => setMember({ ...member, name: e.target.value })} className={inputCls} {...FIELDS.saveOrgMember.name} /></Field>
            <Field label="Email"><input type="email" value={member.email} onChange={(e) => setMember({ ...member, email: e.target.value })} className={inputCls} {...FIELDS.saveOrgMember.email} /></Field>
            <Field label="Permission role">
              <select aria-label="Permission role" value={member.role}
                onChange={(e) => setMember({ ...member, role: e.target.value })} className={selectCls}>
                {["Organisation admin", "Project lead", "Architect / engineer", "Quantity surveyor / contractor", "Client / investor", "Supplier", "Viewer"].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label="Collaboration type">
              <select aria-label="Collaboration type" value={member.memberType}
                onChange={(e) => setMember({ ...member, memberType: e.target.value as "internal" | "external" })} className={selectCls}>
                <option value="internal">Internal — paid seat</option>
                <option value="external">External — free, project-scoped</option>
              </select>
            </Field>
            {member.memberType === "external" && (
              <Field label="Project they may open (only this one)">
                <select aria-label="Project for external collaborator" value={member.projectId}
                  onChange={(e) => setMember({ ...member, projectId: e.target.value })} className={selectCls}>
                  <option value="">Choose a project…</option>
                  {b.ownProjects.map((pr) => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="Permissions">
              <input value={member.permissions} onChange={(e) => setMember({ ...member, permissions: e.target.value })} className={inputCls} {...FIELDS.saveOrgMember.permissions}
                placeholder={member.memberType === "external" ? "e.g. view drawings, approve design" : "e.g. project lead"} />
            </Field>
            <Field label="Status">
              <select aria-label="Member status" value={member.status}
                onChange={(e) => setMember({ ...member, status: e.target.value as "invited" | "active" })} className={selectCls}>
                <option value="invited">Invited — no access yet</option>
                <option value="active">Active — role enforced</option>
              </select>
            </Field>
            <div className="flex items-end">
              <button type="submit" disabled={saveMember.isPending} className={primaryBtn}>Add member</button>
            </div>
            <p className="text-[13px] leading-relaxed text-[var(--dim)] sm:col-span-2 lg:col-span-3">
              <span className="font-bold text-[var(--text)]">
                {b.isFounder
                  ? "Founder workspace — seat limits do not apply."
                  : `${internalReserved} of ${paidSeats} paid seats reserved.`}
              </span>{" "}
              {b.isFounder ? "" : "Seat limits are a hard block: an internal member beyond the active company plan's seats is refused, not warned about. External collaborators never consume a seat. "}
              When a member signs up or signs in with this email, access opens server-side: an
              active internal member reaches the organisation's projects at their permission role,
              an external collaborator reaches only their chosen project. A Viewer can look, an
              Architect / engineer can author the model, only approvers approve. Invited internal
              members hold no access until activated.
            </p>
          </form>
          {warning && <p role="status" className="mt-2 rounded-md border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-3 py-2 text-sm text-[var(--accent-soft)]">{warning}</p>}
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {([["Internal team — paid seats", internal], ["External collaborators — limited access", external]] as const).map(([title, rows]) => (
              <div key={title}>
                <h3 className="text-xs font-semibold text-[var(--accent-soft)]">{title.toUpperCase()} · {rows.length}</h3>
                {rows.length === 0
                  ? <p className="mt-1.5 text-sm text-[var(--dim)]">Nobody yet.</p>
                  : (
                    <ul className="mt-1.5 space-y-1.5">
                      {rows.map((m) => (
                        <li key={m.id} className="flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3 py-2 text-sm">
                          <span className="min-w-0 flex-1">
                            <span className="block break-words font-semibold">{m.name}</span>
                            <span className="block break-words text-xs text-[var(--dim)]">
                              {[m.role, m.email,
                                m.memberType === "external"
                                  ? (b.ownProjects.find((pr) => pr.id === m.projectId)?.name ?? "no project chosen")
                                  : "",
                                m.permissions, m.status].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                          {m.memberType === "internal" && (
                            <button type="button" aria-label={`${m.status === "active" ? "Deactivate" : "Activate"} ${m.name}`}
                              onClick={() => toggleMember.mutate(m)}
                              className="min-h-9 rounded-md border border-[color-mix(in_srgb,var(--accent)_50%,transparent)] px-2.5 text-xs font-bold text-[var(--accent-soft)]">
                              {m.status === "active" ? "Deactivate" : "Activate"}
                            </button>
                          )}
                          <button type="button" aria-label={`Remove ${m.name}`} onClick={() => remove.mutate(m.id)}
                            className="min-h-9 rounded-md border border-[var(--border)] px-2.5 text-xs font-bold text-[var(--dim)]">Remove</button>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
            ))}
          </div>
          {b.externalCollaborators.length > 0 && (
            <div className="mt-4">
              <h3 className="text-xs font-semibold text-[var(--accent-soft)]">Project invitations — external</h3>
              <ul className="mt-1.5 space-y-1.5">
                {b.externalCollaborators.map((c) => (
                  <li key={c.id} className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3 py-2 text-sm">
                    <span className="font-semibold">{c.name}</span>
                    <span className="text-[var(--dim)]"> · {c.role} · {c.projectName} · {c.status} · access {c.accessLevel} ({c.accessStatus}){c.permissions ? ` · ${c.permissions}` : ""}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      <ErrorLine error={error} />
    </Panel>
  );
}

function EnterpriseRequest() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const submit = useMutation({
    mutationFn: () => api.submitAccessRequest({
      kind: "pricing", name: name.trim(), email: email.trim(), role: "Enterprise",
      organisation: "", country: "", teamSize: "",
      interests: ["Enterprise plan"], message, consent: true,
    }),
    onSuccess: () => setSent(true),
    onError: (e) => setError(errMsg(e, "Couldn't send that request.")),
  });
  if (sent) return <p role="status" className="mt-4 rounded-md border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-3 py-2.5 text-sm text-[var(--success)]">Enterprise request received. ARCHSPHERE will scope seats, integrations, support and contract terms with you.</p>;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="mt-4 min-h-11 rounded-md border border-[var(--accent)] px-4 text-sm font-bold text-[var(--accent-soft)]">
        Request an enterprise quotation
      </button>
    );
  return (
    <form className="mt-4 space-y-2" onSubmit={(e: FormEvent) => {
      e.preventDefault();
      if (!name.trim() || !email.trim()) { setError("Your name and work email, please."); return; }
      submit.mutate();
    }}>
      <Field label="Your name"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} {...FIELDS.submitAccessRequest.name} /></Field>
      <Field label="Work email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} {...FIELDS.submitAccessRequest.email} /></Field>
      <Field label="Requirements">
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} className={inputCls} {...FIELDS.submitAccessRequest.message}
          placeholder="Users, countries, integrations, security, support…" />
      </Field>
      <button type="submit" disabled={submit.isPending} className={primaryBtn}>Send enterprise request</button>
      <ErrorLine error={error} />
    </form>
  );
}

/**
 * Regional pricing & currencies (item 8). The catalogue price is always
 * NGN. A price in another currency is shown only from a fresh, dated,
 * real exchange rate — and is labelled indicative, because billing stays
 * in NGN. With no fresh rate the currency reads "Not yet published":
 * no conversion is ever invented.
 */
function RegionalPricingPanel({ isOwner }: { isOwner: boolean }) {
  const queryClient = useQueryClient();
  const regional = useQuery({ queryKey: ["regional-pricing"], queryFn: () => api.getRegionalPricing({}) });
  const [currency, setCurrency] = useState("USD");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const refreshRates = useMutation({
    mutationFn: () => api.refreshExchangeRates({}),
    onSuccess: (r) => {
      setMessage(r.message); setError("");
      queryClient.invalidateQueries({ queryKey: ["regional-pricing"] });
    },
    onError: (e) => setError(errMsg(e, "Exchange rates couldn't be refreshed.")),
  });
  const fmtConverted = (v: number | null) =>
    v == null ? "—" : `${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const selected = regional.data?.currencies.find((c) => c.currency === currency);

  return (
    <Panel title="Regional pricing & currencies" sub="No regional price list is published yet. Billing stays in NGN at the launch catalogue prices above. Converted figures below are indicative only — from a real, dated exchange rate — and are never charged.">
      <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[var(--dim)]">
        <li><span className="font-bold text-[var(--text)]">Nigeria — NGN (published).</span> Launch market. The catalogue above is billed in Nigerian naira, invoice-first.</li>
        <li><span className="font-bold text-[var(--text)]">Other markets — not yet published.</span> A local price will be set per market (purchasing power, local payment providers, local tax) before it is ever charged. Until then billing stays NGN, and your agreed amount never changes because of short-term exchange-rate moves.</li>
      </ul>
      {regional.isPending && <p className="mt-3 text-sm text-[var(--dim)]" role="status">Reading exchange rates…</p>}
      {regional.isError && <ErrorLine error="Exchange rates couldn't be loaded. Billing stays in NGN." />}
      {regional.data && (
        <div className="mt-3">
          {regional.data.currencies.some((c) => c.published) ? (
            <>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Currency">
                {regional.data.currencies.filter((c) => c.published).map((c) => (
                  <button key={c.currency} type="button" onClick={() => setCurrency(c.currency)}
                    className={`min-h-9 rounded-full border px-3 text-sm font-bold ${currency === c.currency ? "border-[var(--accent)] bg-[var(--accent)]/[0.12] text-[var(--accent-soft)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                    {c.currency}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
                Other currencies are not published yet — billing stays in NGN until a fresh rate exists for them.
              </p>
            </>
          ) : (
            <p className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3 text-sm leading-relaxed">
              <span className="font-bold">Billing stays in NGN.</span>{" "}
              No other currency is published yet — a price in USD or any other currency appears
              only when a fresh exchange rate exists. Nothing is converted at an invented rate.
            </p>
          )}
          {selected && selected.published && (
            <div className="mt-3">
              <p className="text-[13px] leading-relaxed text-[var(--dim)]">{selected.note}</p>
              <div className="overflow-x-auto">
              <table className="mt-2 w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-[var(--dim)]">
                    <th className="py-1 pr-2 font-semibold">Plan</th>
                    <th className="py-1 pr-2 font-semibold">Monthly (indicative)</th>
                    <th className="py-1 font-semibold">Annual, 15% off (indicative)</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.plans.map((p) => (
                    <tr key={p.key} className="border-t border-[var(--border)]">
                      <td className="py-1.5 pr-2 font-bold">{p.name}</td>
                      <td className="py-1.5 pr-2">{p.monthly == null ? "Custom quotation" : `${selected.currency} ${fmtConverted(p.monthly)}`}</td>
                      <td className="py-1.5">{p.annual == null ? "Custom quotation" : `${selected.currency} ${fmtConverted(p.annual)}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
                Indicative only: the NGN catalogue price is the price. You are billed in NGN; a converted
                figure is shown so you can see roughly what it means in {selected.currency}.
              </p>
            </div>
          )}
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
            {regional.data.ratesAvailable
              ? `Latest rates from ${regional.data.rateSource}, rates of ${regional.data.rateSourceDate ? fmtDate(regional.data.rateSourceDate) : "—"}, fetched ${regional.data.rateFetchedAt ? fmtDate(regional.data.rateFetchedAt.slice(0, 10)) : "—"}. Rates count as fresh for 24 hours.`
              : "No exchange rate has been fetched yet — nothing is converted until a real rate arrives."}
          </p>
          {isOwner && (
            <div className="mt-2">
              <button type="button" disabled={refreshRates.isPending} onClick={() => refreshRates.mutate()} className={ghostBtn}>
                {refreshRates.isPending ? "Fetching live rates…" : "Refresh exchange rates"}
              </button>
              {message && <p role="status" className="mt-2 text-sm text-[var(--success)]">{message}</p>}
              <ErrorLine error={error} />
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
