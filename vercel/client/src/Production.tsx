import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { COUNTRIES } from "./countries";
import { fmtDate } from "./data";
import { DeleteBtn, Empty, ErrorLine, FIELDS, Field, Panel, Stats, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";

/**
 * Phase 6 — production and global expansion surfaces.
 * Payment status with the test-checkout checklist, the supplier
 * submission/verification workflow, the Global Standards Library and
 * the honest Integrations view. Nothing here claims a connection,
 * price, supplier or regulation that is not on record.
 */

export function reportClientTiming(
  category: "page_load" | "dashboard" | "ai_request",
  view: string,
  startedAt: number,
) {
  const durationMs = Math.round(performance.now() - startedAt);
  if (durationMs < 0 || durationMs > 600_000) return;
  void api.recordClientTiming({ category, view, durationMs }).catch(() => undefined);
}

const chip = (cls: string) =>
  `inline-flex shrink-0 items-center rounded-md px-2.5 py-1 font-mono text-[11px] font-bold tracking-wide ${cls}`;

export const STATUS_CHIP: Record<string, { label: string; cls: string }> = {
  working: { label: "WORKING", cls: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]" },
  partially_working: { label: "PARTIALLY WORKING", cls: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]" },
  broken: { label: "BROKEN", cls: "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger-soft)]" },
  not_implemented: { label: "NOT IMPLEMENTED", cls: "bg-[var(--surface-3)] text-[var(--dim)]" },
  implemented_not_verified: { label: "IMPLEMENTED — NOT VERIFIED", cls: "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent-soft)]" },
  roadmap: { label: "ROADMAP", cls: "bg-[var(--surface-3)] text-[var(--dim)]" },
  not_connected: { label: "NOT CONNECTED", cls: "bg-[color-mix(in_srgb,var(--warning-text)_12%,transparent)] text-[var(--warning-text)]" },
};

export function StatusChip6({ status }: { status: string }) {
  const s = STATUS_CHIP[status] ?? { label: status.replace(/_/g, " ").toUpperCase(), cls: "bg-[var(--surface-3)] text-[var(--dim)]" };
  return <span className={chip(s.cls)}>{s.label}</span>;
}

/* ------------------------------------------------------------------ */
/* 1. Payment status panel + test-checkout checklist                   */
/* ------------------------------------------------------------------ */

type PaymentStatus = ApiResponse<typeof api, "getPaymentStatus">;

export function PaymentStatusPanel() {
  const status = useQuery({
    queryKey: ["payment-status"],
    queryFn: () => api.getPaymentStatus({}),
  });
  const d: PaymentStatus | undefined = status.data;
  return (
    <Panel
      title="Payment status — provider, mode, verification"
      sub="Paystack is primary for NGN; Flutterwave is the alternative. A provider is NOT CONNECTED until the founder saves a real publishable key. With a live key saved and checkout enabled, invoices are payable online; billing stays invoice-first — an invoice is issued, the provider confirms payment server-to-server, then the plan activates. No payment is ever simulated."
    >
      {status.isPending && <p className="mt-3 text-sm text-[var(--dim)]" role="status">Reading payment status…</p>}
      {status.isError && (
        <>
          <ErrorLine error={errMsg(status.error, "Payment status couldn't load.")} />
          <button type="button" onClick={() => void status.refetch()} className={`${ghostBtn} mt-2`}>Retry</button>
        </>
      )}
      {d && (
        <>
          <p role="status" className={`mt-3 rounded-md border px-4 py-3 text-sm leading-relaxed ${
            d.anyPayableOnline
              ? "border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] text-[var(--success)]"
              : "border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-[var(--accent-soft)]"}`}>
            {d.anyPayableOnline
              ? <><strong>Payable online.</strong> A provider is connected in live mode with checkout on; a plan still activates only after server-to-server verification of amount, currency and reference.</>
              : d.anyConnected
                ? <><strong>Key saved — test mode.</strong> Checkout is enabled in test mode below and takes no real money; save the live publishable key to take real payments.</>
                : <><strong>NOT CONNECTED — invoice-first.</strong> No payment provider is connected, so choosing a paid plan issues an invoice showing the exact amount; the plan activates when payment is confirmed. ARCHSPHERE never pretends a card was charged.</>}
          </p>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {d.providers.map((p) => (
              <section key={p.provider} aria-label={`${p.name} payment status`}
                className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="min-w-0 flex-1 font-bold tracking-tight">{p.name}</h4>
                  <span className={chip(p.payableOnline
                    ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"
                    : p.connected
                      ? "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"
                      : "bg-[color-mix(in_srgb,var(--warning-text)_12%,transparent)] text-[var(--warning-text)]")}>
                    {p.payableOnline ? "● PAYABLE ONLINE · LIVE"
                      : p.connected ? `● KEY SAVED · ${p.mode.toUpperCase()} · NOT YET VERIFIED FOR LIVE`
                      : "○ NOT CONNECTED"}
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                  {([
                    ["Mode", p.keySaved ? (p.mode === "test" ? "Test — no real money" : "Live") : "— (no key)"],
                    ["Publishable key saved", p.keySaved ? `Yes · ${p.publicKeyMasked}` : "No"],
                    ["Checkout enabled", p.connected ? "Yes" : "No"],
                    ["Currencies", p.currencies.join(", ")],
                    ["Last verification", p.lastVerification ? fmtDate(p.lastVerification.slice(0, 10)) : "Never verified"],
                    ["Attempts", `${p.attempts} total · ${p.verifiedAttempts} verified · ${p.awaitingVerification} awaiting · ${p.failedAttempts} failed`],
                  ] as [string, string][]).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs font-semibold text-[var(--dim)]">{k}</dt>
                      <dd className="mt-0.5 font-semibold leading-snug">{v}</dd>
                    </div>
                  ))}
                </dl>
                <h5 className="mt-4 text-xs font-semibold text-[var(--accent-soft)]">
                  TEST-CHECKOUT CHECKLIST — MUST PASS BEFORE LIVE PAYMENT
                </h5>
                <ol className="mt-2 space-y-1.5 text-sm leading-relaxed">
                  {p.checklist.map((item) => (
                    <li key={item.key} className="flex gap-2">
                      <span aria-hidden className={item.done ? "text-[var(--success)]" : "text-[var(--dim)]"}>
                        {item.done ? "✓" : "○"}
                      </span>
                      <span className={item.done ? "" : "text-[var(--dim)]"}>
                        {item.label}
                        <span className="sr-only">{item.done ? " — done" : " — not done"}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
            Secret keys are never stored: the founder supplies one transiently to verify a single
            payment server-to-server. A browser checkout callback is not proof of payment — the
            attempt waits as “awaiting verification” until the provider confirms it.
          </p>
        </>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Supplier submission & verification workflow                      */
/* ------------------------------------------------------------------ */

type Submission = ApiResponse<typeof api, "getSupplierSubmissions">["submissions"][number];

const SUBMISSION_STATUS: Record<string, { label: string; cls: string }> = {
  submitted: { label: "SUBMITTED — AWAITING VERIFIER", cls: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]" },
  under_review: { label: "UNDER REVIEW", cls: "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent-soft)]" },
  verified: { label: "VERIFIED — IN THE LEDGER", cls: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]" },
  rejected: { label: "REJECTED", cls: "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger-soft)]" },
  needs_info: { label: "MORE INFORMATION NEEDED", cls: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]" },
};

const today = () => new Date().toISOString().slice(0, 10);

export function SupplierWorkflow() {
  const qc = useQueryClient();
  const queue = useQuery({
    queryKey: ["supplier-submissions"],
    queryFn: () => api.getSupplierSubmissions({}),
  });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Submission | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [f, setF] = useState({
    kind: "price" as "price" | "product", supplierName: "", submittedBy: "",
    material: "", productName: "", brand: "", specification: "", unit: "bag",
    price: "", currency: "NGN", country: "", countryCode: "", region: "", city: "",
    availability: "", delivery: "", supplierLocation: "", deliveryCharge: "",
    source: "", sourceDate: today(), notes: "",
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["supplier-submissions"] });
    qc.invalidateQueries({ queryKey: ["market"] });
    qc.invalidateQueries({ queryKey: ["connect"] });
  };
  const submit = useMutation({
    mutationFn: () => api.submitSupplierSubmission({
      id: editing?.id ?? null, kind: f.kind, supplierName: f.supplierName.trim(),
      submittedBy: f.submittedBy.trim(), material: f.material.trim(),
      productName: f.productName.trim(), brand: f.brand.trim(),
      specification: f.specification.trim(), unit: f.unit.trim() || "item",
      price: Number(f.price), currency: f.currency.trim().toUpperCase() || "NGN",
      country: f.country.trim(), countryCode: f.countryCode, region: f.region.trim(),
      city: f.city.trim(), availability: f.availability.trim(), delivery: f.delivery.trim(),
      supplierLocation: f.supplierLocation.trim(),
      deliveryCharge: f.deliveryCharge.trim() ? Number(f.deliveryCharge) : null,
      source: f.source.trim(), sourceDate: f.sourceDate, notes: f.notes.trim(),
    }),
    onSuccess: (r) => { setMessage(r.message); setError(""); setOpen(false); setEditing(null); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't submit that.")),
  });
  const rows = queue.data?.submissions ?? [];
  const pending = rows.filter((r) => ["submitted", "under_review", "needs_info"].includes(r.status));
  const startEdit = (s: Submission) => {
    setEditing(s);
    setF({
      kind: s.kind as "price" | "product", supplierName: s.supplierName, submittedBy: s.submittedBy,
      material: s.material, productName: s.productName, brand: s.brand,
      specification: s.specification, unit: s.unit, price: String(s.price),
      currency: s.currency, country: s.country, countryCode: s.countryCode,
      region: s.region, city: s.city, availability: s.availability, delivery: s.delivery,
      supplierLocation: s.supplierLocation,
      deliveryCharge: s.deliveryCharge != null ? String(s.deliveryCharge) : "",
      source: s.source, sourceDate: s.sourceDate, notes: s.notes,
    });
    setOpen(true);
  };
  return (
    <Panel
      title="Supplier submissions & verification"
      sub="A supplier submits a price or product with its source and date; a named verifier — never the submitter — checks it before anything enters the price ledger or catalogue. Verification status, verifier and date stay on the record. No live supplier feed is connected: submissions are manual, and this panel says so rather than pretending a feed exists."
      action={!open
        ? <button type="button" className={primaryBtn} onClick={() => { setEditing(null); setOpen(true); }}>
            Submit a supplier price / product
          </button>
        : undefined}
    >
      <p role="status" className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[var(--accent)]/[0.07] px-4 py-2.5 text-sm text-[var(--dim)]">
        <span className="text-xs font-semibold text-[var(--accent-soft)]">Live supplier feed: not connected ·</span>
        {pending.length} submission{pending.length === 1 ? "" : "s"} awaiting verification ·{" "}
        {rows.filter((r) => r.status === "verified").length} verified
        {queue.data?.isFounder ? " · you see the platform queue as founder" : ""}
      </p>
      {message && <p role="status" className="mt-2 text-sm text-[var(--success)]">{message}</p>}
      {queue.isPending && <p className="mt-3 text-sm text-[var(--dim)]" role="status">Reading the verification queue…</p>}
      {queue.isError && <ErrorLine error={errMsg(queue.error, "The queue couldn't load.")} />}
      {open && (
        <form className="mt-4 grid gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] p-3.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!f.supplierName.trim() || !f.submittedBy.trim()) { setError("Name the supplier and who is submitting."); return; }
            if (f.kind === "price" && !f.material.trim()) { setError("A price submission needs the material it prices."); return; }
            if (f.kind === "product" && !f.productName.trim()) { setError("A product submission needs the product name."); return; }
            if (!f.price.trim() || Number.isNaN(Number(f.price)) || Number(f.price) < 0) { setError("Enter the submitted price."); return; }
            if (!f.country.trim()) { setError("Select the country this price applies to — prices are location-specific."); return; }
            if (!f.source.trim() || !f.sourceDate) { setError("Name the source and its date — an unsourced submission cannot be verified."); return; }
            setError(""); submit.mutate();
          }}>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Submission kind">
            {(["price", "product"] as const).map((k) => (
              <button key={k} type="button" aria-pressed={f.kind === k}
                onClick={() => setF({ ...f, kind: k })}
                className={`min-h-11 rounded-md px-4 text-sm font-bold ${f.kind === k ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--text)]"}`}>
                {k === "price" ? "Material price" : "Product"}
              </button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Supplier name">
              <input {...FIELDS.submitSupplierSubmission.supplierName} value={f.supplierName}
                onChange={(e) => setF({ ...f, supplierName: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Submitted by (your name)">
              <input {...FIELDS.submitSupplierSubmission.submittedBy} value={f.submittedBy}
                onChange={(e) => setF({ ...f, submittedBy: e.target.value })} className={inputCls} />
            </Field>
            {f.kind === "price" ? (
              <Field label="Material">
                <input {...FIELDS.submitSupplierSubmission.material} value={f.material}
                  onChange={(e) => setF({ ...f, material: e.target.value })} className={inputCls} placeholder="e.g. Cement" />
              </Field>
            ) : (
              <Field label="Product name">
                <input {...FIELDS.submitSupplierSubmission.productName} value={f.productName}
                  onChange={(e) => setF({ ...f, productName: e.target.value })} className={inputCls} />
              </Field>
            )}
            <Field label="Brand">
              <input {...FIELDS.submitSupplierSubmission.brand} value={f.brand}
                onChange={(e) => setF({ ...f, brand: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Specification">
              <input {...FIELDS.submitSupplierSubmission.specification} value={f.specification}
                onChange={(e) => setF({ ...f, specification: e.target.value })} className={inputCls} placeholder="Grade, size, standard" />
            </Field>
            <Field label="Price">
              <input {...FIELDS.submitSupplierSubmission.price} value={f.price} inputMode="decimal"
                onChange={(e) => setF({ ...f, price: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Currency">
              <input {...FIELDS.submitSupplierSubmission.currency} value={f.currency}
                onChange={(e) => setF({ ...f, currency: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Unit">
              <input {...FIELDS.submitSupplierSubmission.unit} value={f.unit}
                onChange={(e) => setF({ ...f, unit: e.target.value })} className={inputCls} placeholder="bag, m³, tonne…" />
            </Field>
            <Field label="Country (required)">
              <select aria-label="Submission country" value={f.countryCode}
                onChange={(e) => {
                  const c = COUNTRIES.find((x) => x.code === e.target.value);
                  setF({ ...f, countryCode: e.target.value, country: c?.name ?? "", currency: c?.currency || f.currency });
                }} className={inputCls}>
                <option value="">Select country…</option>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="State / region">
              <input {...FIELDS.submitSupplierSubmission.region} value={f.region}
                onChange={(e) => setF({ ...f, region: e.target.value })} className={inputCls} />
            </Field>
            <Field label="City / market">
              <input {...FIELDS.submitSupplierSubmission.city} value={f.city}
                onChange={(e) => setF({ ...f, city: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Availability">
              <input {...FIELDS.submitSupplierSubmission.availability} value={f.availability}
                onChange={(e) => setF({ ...f, availability: e.target.value })} className={inputCls} placeholder="In stock, lead time…" />
            </Field>
            <Field label="Delivery">
              <input {...FIELDS.submitSupplierSubmission.delivery} value={f.delivery}
                onChange={(e) => setF({ ...f, delivery: e.target.value })} className={inputCls} placeholder="Delivery area / charge basis" />
            </Field>
            <Field label="Supplier location">
              <input {...FIELDS.submitSupplierSubmission.supplierLocation} value={f.supplierLocation}
                onChange={(e) => setF({ ...f, supplierLocation: e.target.value })} className={inputCls} placeholder="Where the supplier is" />
            </Field>
            <Field label="Delivery charge (optional)">
              <input {...FIELDS.submitSupplierSubmission.deliveryCharge} value={f.deliveryCharge} inputMode="decimal"
                onChange={(e) => setF({ ...f, deliveryCharge: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Source (quotation / price list / survey)">
              <input {...FIELDS.submitSupplierSubmission.source} value={f.source}
                onChange={(e) => setF({ ...f, source: e.target.value })} className={inputCls} />
            </Field>
            <Field label="Source date">
              <input {...FIELDS.submitSupplierSubmission.sourceDate} type="date" value={f.sourceDate}
                onChange={(e) => setF({ ...f, sourceDate: e.target.value })} className={inputCls} />
            </Field>
          </div>
          <Field label="Notes">
            <textarea {...FIELDS.submitSupplierSubmission.notes} rows={2} value={f.notes}
              onChange={(e) => setF({ ...f, notes: e.target.value })} className={inputCls} />
          </Field>
          <ErrorLine error={error} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={submit.isPending} className={primaryBtn}>
              {submit.isPending ? "Submitting…" : editing ? "Resubmit for verification" : "Submit for verification"}
            </button>
            <button type="button" className={ghostBtn} onClick={() => { setOpen(false); setEditing(null); }}>Cancel</button>
          </div>
        </form>
      )}
      {!open && <ErrorLine error={error} />}
      {rows.length === 0 && !queue.isPending ? (
        <Empty title="No supplier submissions yet">
          The first submission — supplier, price or product, source and date — starts the queue.
          Nothing reaches the ledger until a named verifier approves it.
        </Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {rows.map((s) => (
            <SubmissionRow key={s.id} s={s} refresh={refresh}
              onEdit={s.ownWorkspace && ["submitted", "needs_info"].includes(s.status) ? () => startEdit(s) : undefined} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function SubmissionRow({ s, refresh, onEdit }: {
  s: Submission; refresh: () => void; onEdit?: () => void;
}) {
  const [verifier, setVerifier] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const decide = useMutation({
    mutationFn: (decision: "under_review" | "verified" | "rejected" | "needs_info") =>
      api.decideSupplierSubmission({ id: s.id, decision, verifierName: verifier.trim(), verificationNotes: notes.trim() }),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that decision.")),
  });
  const remove = useMutation({
    mutationFn: () => api.deleteSupplierSubmission({ id: s.id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't delete that submission.")),
  });
  const st = SUBMISSION_STATUS[s.status] ?? SUBMISSION_STATUS.submitted!;
  const decideWith = (decision: "under_review" | "verified" | "rejected" | "needs_info") => {
    if (!verifier.trim()) { setError("Name the verifier — an unnamed check is not verification."); return; }
    if (verifier.trim().toLowerCase() === s.submittedBy.trim().toLowerCase()) {
      setError("The verifier cannot be the person who submitted it. Name an independent checker."); return;
    }
    setError(""); decide.mutate(decision);
  };
  return (
    <li className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 font-bold leading-snug">
          {s.kind === "price" ? s.material : s.productName}
          {s.brand ? ` · ${s.brand}` : ""} — {s.currency} {s.price.toLocaleString()}/{s.unit}
        </p>
        <span className={chip(st.cls)}>{st.label}</span>
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
        {s.supplierName} · submitted by {s.submittedBy}
        {[s.city, s.region, s.country].filter(Boolean).length
          ? ` · ${[s.city, s.region, s.country].filter(Boolean).join(", ")}` : ""}
        {s.specification ? ` · ${s.specification}` : ""}
        {s.availability ? ` · ${s.availability}` : ""}
        {s.supplierLocation ? ` · supplier at ${s.supplierLocation}` : ""}
        {s.delivery ? ` · delivery: ${s.delivery}` : ""}
        {s.deliveryCharge != null ? ` · delivery charge ${s.currency} ${s.deliveryCharge.toLocaleString()}` : ""}
        <br />
        Source: {s.source} · {fmtDate(s.sourceDate)}
        {s.notes ? ` — ${s.notes}` : ""}
        {s.verifierName
          ? <><br />Verifier: {s.verifierName}
              {s.decidedAt ? ` · decided ${fmtDate(s.decidedAt.slice(0, 10))}` : ""}
              {s.verificationNotes ? ` — ${s.verificationNotes}` : ""}</>
          : null}
        {!s.ownWorkspace ? <><br />Submitted from another workspace — verifying writes into that workspace's ledger.</> : null}
      </p>
      {s.status !== "verified" && (
        <div className="mt-2.5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <input aria-label={`Verifier name for ${s.supplierName} submission`} value={verifier}
            onChange={(e) => setVerifier(e.target.value)} placeholder="Verifier name (not the submitter)"
            className={inputCls} {...FIELDS.decideSupplierSubmission.verifierName} />
          <input aria-label="Verification notes" value={notes}
            onChange={(e) => setNotes(e.target.value)} placeholder="What was checked (quotation seen, called supplier…)"
            className={inputCls} {...FIELDS.decideSupplierSubmission.verificationNotes} />
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {s.status !== "verified" && (
          <>
            <button type="button" disabled={decide.isPending} onClick={() => decideWith("verified")}
              className="min-h-11 rounded-md bg-[color-mix(in_srgb,var(--success)_85%,transparent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
              Verify & publish to ledger
            </button>
            <button type="button" disabled={decide.isPending} onClick={() => decideWith("under_review")} className={ghostBtn}>
              Mark under review
            </button>
            <button type="button" disabled={decide.isPending} onClick={() => decideWith("needs_info")} className={ghostBtn}>
              Request more information
            </button>
            <button type="button" disabled={decide.isPending} onClick={() => decideWith("rejected")}
              className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-4 text-sm font-bold text-[var(--danger-soft)] disabled:opacity-60">
              Reject
            </button>
          </>
        )}
        {onEdit && (
          <button type="button" onClick={onEdit} className={ghostBtn}>Edit & resubmit</button>
        )}
        {s.ownWorkspace && s.status !== "verified" && (
          <DeleteBtn label={`Delete submission from ${s.supplierName}`} onClick={() => remove.mutate()} />
        )}
      </div>
      {message && <p role="status" className="mt-2 text-sm text-[var(--success)]">{message}</p>}
      <ErrorLine error={error} />
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Global Standards Library                                         */
/* ------------------------------------------------------------------ */

type StandardRow = ApiResponse<typeof api, "getStandardsLibrary">["standards"][number];

export function StandardsPage() {
  const qc = useQueryClient();
  const library = useQuery({
    queryKey: ["standards-library"],
    queryFn: () => api.getStandardsLibrary({}),
  });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<StandardRow | null>(null);
  const [checkCode, setCheckCode] = useState("");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [f, setF] = useState({
    country: "", countryCode: "", jurisdiction: "", title: "", reference: "",
    version: "", source: "", sourceDate: "", sourceUrl: "", notes: "",
    status: "needs_check" as "verified" | "needs_check" | "superseded",
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["standards-library"] });
  const save = useMutation({
    mutationFn: () => api.saveStandard({
      id: editing?.id ?? null, country: f.country.trim(), countryCode: f.countryCode,
      jurisdiction: f.jurisdiction.trim(), title: f.title.trim(), reference: f.reference.trim(),
      version: f.version.trim(), source: f.source.trim(),
      sourceDate: f.sourceDate || null, sourceUrl: f.sourceUrl.trim(),
      notes: f.notes.trim(), status: f.status,
    }),
    onSuccess: () => { setOpen(false); setEditing(null); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't save the standard.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteStandard({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't remove the entry.")),
  });
  const d = library.data;
  const grouped = useMemo(() => {
    const rows = (d?.standards ?? []).filter((s) =>
      `${s.country} ${s.jurisdiction} ${s.title} ${s.reference}`.toLowerCase().includes(query.toLowerCase()));
    const map = new Map<string, StandardRow[]>();
    for (const s of rows) {
      const key = s.jurisdiction ? `${s.country} — ${s.jurisdiction}` : s.country;
      map.set(key, [...(map.get(key) ?? []), s]);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [d, query]);
  const checkedCountry = COUNTRIES.find((c) => c.code === checkCode);
  const checkedStandards = checkedCountry
    ? (d?.standards ?? []).filter((s) =>
        s.countryCode === checkedCountry.code
        || s.country.toLowerCase() === checkedCountry.name.toLowerCase())
    : [];
  const startEdit = (s: StandardRow | null) => {
    setEditing(s);
    setF(s ? {
      country: s.country, countryCode: s.countryCode, jurisdiction: s.jurisdiction,
      title: s.title, reference: s.reference, version: s.version, source: s.source,
      sourceDate: s.sourceDate ?? "", sourceUrl: s.sourceUrl, notes: s.notes,
      status: s.status as typeof f.status,
    } : {
      country: "", countryCode: "", jurisdiction: "", title: "", reference: "",
      version: "", source: "", sourceDate: "", sourceUrl: "", notes: "", status: "needs_check",
    });
    setOpen(true);
  };
  return (
    <main className="mx-auto max-w-6xl space-y-3 px-3 pb-8 pt-3 sm:px-4">
      <div className="app-ribbon px-4 py-4">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Global standards library</p>
        <h1 className="mt-0.5 page-title">
          Regulations by jurisdiction — recorded, sourced, or unknown
        </h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          Project creation covers {COUNTRIES.length} countries/territories, each with its own
          jurisdiction, currency, units and timezone, and Site loads real Open-Meteo weather for the
          project coordinates. Regulations are different: ARCHSPHERE ships no regulation text and
          invents none. A standard appears here only when you record it from a named, dated source;
          everywhere else is marked <strong className="text-[var(--text)]">unknown — not yet recorded</strong>,
          and agents keep regulatory answers general until it is.
        </p>
      </div>
      {library.isPending && <p className="text-[var(--dim)]" role="status">Reading the standards library…</p>}
      {library.isError && (
        <div className="app-panel px-5 py-6" role="alert">
          <p className="font-bold">Couldn't load the library.</p>
          <button type="button" onClick={() => void library.refetch()} className={`${primaryBtn} mt-3`}>Retry</button>
        </div>
      )}
      {d && (
        <>
          <Stats items={[
            ["Recorded standards", String(d.totals.recorded), d.totals.recorded ? `${d.totals.countriesCovered} countr${d.totals.countriesCovered === 1 ? "y" : "ies"} covered` : "Library starts empty, honestly"],
            ["Verified (source + date)", String(d.totals.verified)],
            ["Needs check", String(d.totals.needsCheck)],
            ["Countries with nothing recorded", String(Math.max(0, COUNTRIES.length - d.totals.countriesCovered)), "Unknown — never invented"],
          ]} />
          <Panel title="Your project jurisdictions"
            sub="Where your projects actually sit, and whether standards or regulatory context are recorded for that place.">
            {d.projectJurisdictions.length === 0 ? (
              <Empty title="No projects yet">
                Create a project in any country and its jurisdiction appears here, with what is
                recorded for it — or an honest unknown.
              </Empty>
            ) : (
              <ul className="mt-3 space-y-2">
                {d.projectJurisdictions.map((j) => (
                  <li key={`${j.country}|${j.jurisdiction}`}
                    className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold leading-tight">
                        {j.jurisdiction ? `${j.jurisdiction}, ` : ""}{j.country}
                      </span>
                      <span className="block text-sm text-[var(--dim)]">
                        {j.projects} project{j.projects === 1 ? "" : "s"} · regulatory context{" "}
                        {j.regulatoryContextRecorded ? "recorded on the project" : "not recorded"}
                      </span>
                    </span>
                    {j.standardsRecorded > 0
                      ? <span className={chip("bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]")}>{j.standardsRecorded} STANDARD{j.standardsRecorded === 1 ? "" : "S"} RECORDED</span>
                      : <span className={chip("bg-[color-mix(in_srgb,var(--warning-text)_12%,transparent)] text-[var(--warning-text)]")}>Unknown — not yet recorded</span>}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <Field label="Check any country">
                <select aria-label="Check a country for recorded standards" value={checkCode}
                  onChange={(e) => setCheckCode(e.target.value)} className={inputCls}>
                  <option value="">Select a country…</option>
                  {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
              </Field>
              {checkedCountry && (
                <p role="status" className="text-sm leading-relaxed text-[var(--dim)]">
                  {checkedStandards.length
                    ? <><strong>{checkedCountry.name}:</strong> {checkedStandards.length} recorded standard{checkedStandards.length === 1 ? "" : "s"} ({checkedStandards.filter((s) => s.status === "verified").length} verified). See the library below.</>
                    : <><strong>{checkedCountry.name}:</strong> <span className="text-[var(--warning-text)]">unknown — nothing recorded yet.</span> Record the applicable standard from its official publication and it appears here with source and date.</>}
                </p>
              )}
            </div>
          </Panel>
          <Panel title="Recorded standards by jurisdiction"
            sub="Each entry shows its source and date. “Verified” requires both, enforced on the server; a library entry is a recorded reference, not a compliance claim."
            action={!open
              ? <button type="button" className={primaryBtn} onClick={() => startEdit(null)}>Record a standard</button>
              : undefined}>
            <input aria-label="Search recorded standards" value={query}
              onChange={(e) => setQuery(e.target.value)} placeholder="Search country, jurisdiction, title, reference…"
              className={`${inputCls} mt-3`} />
            {open && (
              <form className="mt-4 grid gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] p-3.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!f.title.trim() || !f.country.trim()) { setError("A standard needs a title and a country."); return; }
                  if (f.status === "verified" && (!f.source.trim() || !f.sourceDate)) {
                    setError("Verified needs a named source and its date — otherwise leave it as needs check, honestly."); return;
                  }
                  setError(""); save.mutate();
                }}>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Title (as named by the authority)">
                    <input {...FIELDS.saveStandard.title} value={f.title}
                      onChange={(e) => setF({ ...f, title: e.target.value })} className={inputCls} />
                  </Field>
                  <Field label="Country">
                    <select aria-label="Standard country" value={f.countryCode}
                      onChange={(e) => {
                        const c = COUNTRIES.find((x) => x.code === e.target.value);
                        setF({ ...f, countryCode: e.target.value, country: c?.name ?? f.country });
                      }} className={inputCls}>
                      <option value="">Select country…</option>
                      {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                    </select>
                  </Field>
                  <Field label="Jurisdiction (state / city / authority)">
                    <input {...FIELDS.saveStandard.jurisdiction} value={f.jurisdiction}
                      onChange={(e) => setF({ ...f, jurisdiction: e.target.value })} className={inputCls} />
                  </Field>
                  <Field label="Reference">
                    <input {...FIELDS.saveStandard.reference} value={f.reference}
                      onChange={(e) => setF({ ...f, reference: e.target.value })} className={inputCls} />
                  </Field>
                  <Field label="Version / edition">
                    <input {...FIELDS.saveStandard.version} value={f.version}
                      onChange={(e) => setF({ ...f, version: e.target.value })} className={inputCls} />
                  </Field>
                  <Field label="Status">
                    <select aria-label="Standard status" value={f.status}
                      onChange={(e) => setF({ ...f, status: e.target.value as typeof f.status })} className={inputCls}>
                      <option value="needs_check">Needs check</option>
                      <option value="verified">Verified (source + date required)</option>
                      <option value="superseded">Superseded</option>
                    </select>
                  </Field>
                  <Field label="Source (authority / publication)">
                    <input {...FIELDS.saveStandard.source} value={f.source}
                      onChange={(e) => setF({ ...f, source: e.target.value })} className={inputCls} />
                  </Field>
                  <Field label="Source date">
                    <input {...FIELDS.saveStandard.sourceDate} type="date" value={f.sourceDate}
                      onChange={(e) => setF({ ...f, sourceDate: e.target.value })} className={inputCls} />
                  </Field>
                  <Field label="Source link (copied from the source)">
                    <input {...FIELDS.saveStandard.sourceUrl} value={f.sourceUrl}
                      onChange={(e) => setF({ ...f, sourceUrl: e.target.value })} className={inputCls} placeholder="https://…" />
                  </Field>
                </div>
                <Field label="Notes — scope and uncertainty">
                  <textarea {...FIELDS.saveStandard.notes} rows={2} value={f.notes}
                    onChange={(e) => setF({ ...f, notes: e.target.value })} className={inputCls} />
                </Field>
                <ErrorLine error={error} />
                <div className="flex flex-wrap gap-2">
                  <button type="submit" disabled={save.isPending} className={primaryBtn}>
                    {save.isPending ? "Saving…" : "Save to library"}
                  </button>
                  <button type="button" className={ghostBtn} onClick={() => { setOpen(false); setEditing(null); }}>Cancel</button>
                </div>
              </form>
            )}
            {!open && <ErrorLine error={error} />}
            {d.standards.length === 0 ? (
              <Empty title="The library is empty — honestly">
                No regulation has been recorded with a dated source yet, so every jurisdiction is
                unknown and agents keep regulatory answers general, naming what to verify with the
                authority. Record the first standard from its official publication.
              </Empty>
            ) : grouped.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--dim)]">Nothing recorded matches “{query}”.</p>
            ) : grouped.map(([place, rows]) => (
              <section key={place} aria-label={`Standards for ${place}`} className="mt-4">
                <h4 className="text-xs font-semibold text-[var(--accent-soft)]">
                  {place.toUpperCase()} · {rows.length}
                </h4>
                <ul className="mt-1 divide-y divide-[var(--border)]">
                  {rows.map((s) => (
                    <li key={s.id} className="py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 flex-1 font-bold leading-snug">{s.title}</p>
                        <span className={chip(s.status === "verified"
                          ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"
                          : s.status === "superseded"
                            ? "bg-[var(--surface-3)] text-[var(--dim)]"
                            : "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]")}>
                          {s.status.replace("_", " ").toUpperCase()}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
                        {[s.country, s.jurisdiction, s.reference, s.version ? `version ${s.version}` : ""].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                        Source: {s.source || "not recorded"}
                        {s.sourceDate ? ` · ${fmtDate(s.sourceDate)}` : " · no date — treat as unverified"}
                        {s.notes ? ` — ${s.notes}` : ""}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        {s.sourceUrl && (
                          <a href={s.sourceUrl} target="_blank" rel="noreferrer"
                            className="flex min-h-9 items-center font-mono text-[11px] font-bold text-[var(--accent-soft)]">Open source ↗</a>
                        )}
                        <button type="button" className="min-h-9 px-2 text-xs font-bold text-[var(--accent-soft)]"
                          onClick={() => startEdit(s)}>Edit</button>
                        <DeleteBtn label={`Remove ${s.title}`} onClick={() => remove.mutate(s.id)} />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </Panel>
        </>
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Integrations view                                                */
/* ------------------------------------------------------------------ */

const RECORDED_STATUS: Record<string, string> = {
  not_started: "Not started", evaluating: "Evaluating",
  planned: "Planned", manual_exchange: "Manual file exchange",
};

export function IntegrationsPage() {
  const qc = useQueryClient();
  const integrations = useQuery({
    queryKey: ["integrations"],
    queryFn: () => api.getIntegrations({}),
  });
  const [error, setError] = useState("");
  const set = useMutation({
    mutationFn: (v: { key: string; status: "not_started" | "evaluating" | "planned" | "manual_exchange"; notes: string }) =>
      api.setIntegration(v),
    onSuccess: () => { setError(""); qc.invalidateQueries({ queryKey: ["integrations"] }); qc.invalidateQueries({ queryKey: ["admin"] }); },
    onError: (e) => setError(errMsg(e, "Couldn't record that status.")),
  });
  const d = integrations.data;
  return (
    <main className="mx-auto max-w-6xl space-y-3 px-3 pb-8 pt-3 sm:px-4">
      <div className="app-ribbon px-4 py-4">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Professional software integrations</p>
        <h1 className="mt-0.5 page-title">
          What connects today, what is proposed — nothing overstated
        </h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          IFC4 export with solids for walls and placed elements, IFC import of the same subset, and
          packaged BCF 3.0 topic exchange work today within stated limits;
          Open-Meteo weather and OpenStreetMap GIS are live. Revit/Archicad native, Procore, Trimble Connect and Esri GIS
          are <strong className="text-[var(--text)]">not connected</strong> — exchange is by file until a
          real integration is built and tested. Status below is proven where the platform can prove
          it; the founder's recorded intention never upgrades it.
        </p>
      </div>
      {integrations.isPending && <p className="text-[var(--dim)]" role="status">Reading integration status…</p>}
      {integrations.isError && (
        <div className="app-panel px-5 py-6" role="alert">
          <p className="font-bold">Couldn't load integrations.</p>
          <button type="button" onClick={() => void integrations.refetch()} className={`${primaryBtn} mt-3`}>Retry</button>
        </div>
      )}
      {d && (
        <>
          <Stats items={[
            ["Working", String(d.integrations.filter((i) => i.status === "working").length)],
            ["Partially working", String(d.integrations.filter((i) => i.status === "partially_working").length)],
            ["Roadmap", String(d.integrations.filter((i) => i.status === "roadmap").length)],
            ["Not connected", String(d.integrations.filter((i) => i.status === "not_connected").length)],
          ]} />
          <ErrorLine error={error} />
          <div className="grid gap-3 xl:grid-cols-2">
            {d.integrations.map((i) => (
              <section key={i.key} aria-label={i.name} className="app-panel">
                <div className="app-panel-head flex flex-wrap items-start gap-2 px-4 py-3">
                  <h3 className="min-w-0 flex-1 text-[15px] font-bold leading-tight tracking-tight">{i.name}</h3>
                  <StatusChip6 status={i.status} />
                </div>
                <div className="space-y-2.5 px-4 py-3 text-sm leading-relaxed">
                  <p><span className="font-bold text-[var(--success)]">Supported today:</span>{" "}
                    <span className="text-[var(--dim)]">{i.supportedToday}</span></p>
                  <p><span className="font-bold text-[var(--accent-soft)]">Proposed:</span>{" "}
                    <span className="text-[var(--dim)]">{i.proposed}</span></p>
                  {i.evidence && (
                    <p className="rounded-md bg-[var(--surface-3)] px-3 py-2 text-[13px] text-[var(--dim)]">
                      <span className="text-xs font-semibold text-[var(--dim)]">Evidence ·</span>
                      {i.evidence}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2.5">
                    <span className="text-xs font-semibold text-[var(--dim)]">
                      FOUNDER'S RECORDED INTENTION
                      {i.recordedAt ? ` · ${fmtDate(i.recordedAt.slice(0, 10))}` : ""}
                    </span>
                    {d.isFounder ? (
                      <select aria-label={`Recorded intention for ${i.name}`}
                        value={i.recordedStatus} disabled={set.isPending}
                        onChange={(e) => set.mutate({
                          key: i.key,
                          status: e.target.value as "not_started" | "evaluating" | "planned" | "manual_exchange",
                          notes: i.recordedNotes,
                        })}
                        className="min-h-10 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 text-sm text-[var(--text)]">
                        {Object.entries(RECORDED_STATUS).map(([id, label]) => (
                          <option key={id} value={id}>{label}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-sm font-semibold">{RECORDED_STATUS[i.recordedStatus] ?? i.recordedStatus}</span>
                    )}
                  </div>
                </div>
              </section>
            ))}
          </div>
          <p className="text-[13px] leading-relaxed text-[var(--dim)]">
            Vendor APIs, licences and export rights change. Review current terms before promising
            any integration to a customer; an integration is only marked Working after it is built
            and tested end-to-end.
          </p>
        </>
      )}
    </main>
  );
}
