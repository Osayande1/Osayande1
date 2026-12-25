import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { CURRENCIES, compactMoney, daysFrom, fmtDate, money } from "./data";
import { DeleteBtn, Empty, ErrorLine, Field, Panel, Stats, errMsg, ghostBtn, inputCls, primaryBtn, FIELDS } from "./ui";
import { pill, selectCls } from "./ops";
import { downloadFile, slugName } from "./tools";
import { ILLUSTRATIVE, ngn, planByKey } from "./plans";
import { ConnectProviderPanel, FounderPaymentAttempts } from "./Payments";

/**
 * Administration's working half: permission matrix plus the founder's
 * commercial register. The published launch catalogue is primary; legacy
 * owner-set plans remain for custom/enterprise arrangements. Paystack and
 * Flutterwave checkout connect with publishable keys only; a paid plan
 * activates after provider verification or founder confirmation against its
 * invoice — never by a pretend checkout.
 */

type AdminOps = ApiResponse<typeof api, "getAdminOps">;

export function useAdminOps() {
  return useQuery({ queryKey: ["adminOps"], queryFn: () => api.getAdminOps({}) });
}
function useRefresh() {
  const qc = useQueryClient();
  return () => { qc.invalidateQueries({ queryKey: ["adminOps"] }); qc.invalidateQueries({ queryKey: ["admin"] }); };
}

export const MATRIX_ROLES = [
  "Owner", "Organisation admin", "Project lead", "Architect / engineer",
  "Quantity surveyor / contractor", "Client / investor", "Supplier", "Viewer",
] as const;
export type MatrixRole = (typeof MATRIX_ROLES)[number];

const CAPABILITIES: { id: string; name: string; group: string; defaults: readonly string[] }[] = [
  { id: "view_projects", name: "See assigned projects", group: "Access", defaults: MATRIX_ROLES },
  { id: "view_all", name: "See every project in the organisation", group: "Access", defaults: ["Owner", "Organisation admin"] },
  { id: "invite", name: "Invite people to a project", group: "Access", defaults: ["Owner", "Organisation admin", "Project lead"] },
  { id: "manage_roles", name: "Change roles and permissions", group: "Access", defaults: ["Owner", "Organisation admin"] },
  { id: "author_model", name: "Author the model and drawings", group: "Work", defaults: ["Owner", "Project lead", "Architect / engineer"] },
  { id: "author_cost", name: "Edit BOQ, programme and procurement", group: "Work", defaults: ["Owner", "Project lead", "Quantity surveyor / contractor"] },
  { id: "see_rates", name: "See internal rates and margins", group: "Work", defaults: ["Owner", "Organisation admin", "Project lead", "Quantity surveyor / contractor"] },
  { id: "field_records", name: "File daily logs, punch items and inspections", group: "Work", defaults: ["Owner", "Project lead", "Architect / engineer", "Quantity surveyor / contractor"] },
  { id: "manage_documents", name: "Upload and file controlled documents", group: "Work", defaults: ["Owner", "Organisation admin", "Project lead", "Architect / engineer", "Quantity surveyor / contractor"] },
  { id: "issue_revisions", name: "Issue revisions and transmittals", group: "Control", defaults: ["Owner", "Project lead", "Architect / engineer"] },
  { id: "approve", name: "Decide approval records", group: "Control", defaults: ["Owner", "Project lead", "Client / investor"] },
  { id: "certify", name: "Certify valuations", group: "Control", defaults: ["Owner", "Quantity surveyor / contractor"] },
  { id: "award_quotes", name: "Award quotation rounds", group: "Control", defaults: ["Owner", "Project lead", "Quantity surveyor / contractor"] },
  { id: "ask_agents", name: "Use the Intelligence agents", group: "AI", defaults: MATRIX_ROLES.slice(0, 6) },
  { id: "accept_ai", name: "Accept AI-proposed actions", group: "AI", defaults: ["Owner", "Project lead", "Architect / engineer", "Quantity surveyor / contractor"] },
  { id: "supplier_catalogue", name: "Maintain their own catalogue and quotes", group: "Marketplace", defaults: ["Owner", "Supplier"] },
  { id: "export", name: "Export workspace data", group: "Data", defaults: ["Owner", "Organisation admin"] },
  { id: "audit", name: "Read the audit log", group: "Data", defaults: ["Owner", "Organisation admin", "Project lead"] },
  { id: "billing", name: "See and change billing", group: "Data", defaults: ["Owner"] },
  { id: "delete_project", name: "Delete a project", group: "Data", defaults: ["Owner"] },
];

export function PermissionMatrix() {
  const ops = useAdminOps();
  const refresh = useRefresh();
  const [role, setRole] = useState<MatrixRole>("Project lead");
  const set = useMutation({
    mutationFn: (v: { role: MatrixRole; capability: string; allowed: boolean }) => api.setRolePermission(v),
    onSettled: refresh,
  });
  const overrides = ops.data?.permissions ?? [];
  const allowed = (r: string, cap: typeof CAPABILITIES[number]) => {
    if (r === "Owner") return true;
    const o = overrides.find((x) => x.role === r && x.capability === cap.id);
    return o ? o.allowed : cap.defaults.includes(r);
  };
  const groups = [...new Set(CAPABILITIES.map((c) => c.group))];
  return (
    <Panel title="Permission matrix — enforced on the server"
      sub="Defaults come from section 08 of the overview; every change you make here is stored, audit-logged and enforced on gated writes from the next request. On a shared project an account holds its grant's access level and matrix role; in its own workspace it is Owner. External collaborators reach only their invited project — never billing, roles, export or another project.">
      <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Roles">
        {MATRIX_ROLES.map((r) => (
          <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}
            className={`min-h-10 rounded-full px-4 text-sm font-semibold ${
              role === r ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)] bg-[var(--surface)]"
            }`}>
            {r}
          </button>
        ))}
      </nav>
      <p className="mt-3 text-sm text-[var(--dim)]">
        {role === "Owner"
          ? "The owner holds everything and can't be locked out of their own workspace, so there are no switches to change here."
          : `${role} can do ${CAPABILITIES.filter((c) => allowed(role, c)).length} of ${CAPABILITIES.length} things${overrides.some((o) => o.role === role) ? `, with ${overrides.filter((o) => o.role === role).length} of your own overrides` : " on the defaults"}.`}
      </p>
      <div className="mt-4 space-y-5">
        {groups.map((g) => (
          <div key={g}>
            <p className="text-xs font-semibold text-[var(--accent-soft)]">{g}</p>
            <ul className="mt-2 divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] px-4">
              {CAPABILITIES.filter((c) => c.group === g).map((c) => {
                const on = allowed(role, c);
                const overridden = overrides.some((o) => o.role === role && o.capability === c.id);
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5">
                    <span className="min-w-[200px] flex-1 text-sm font-medium">
                      {c.name}
                      {overridden && <span className="ml-2 text-xs font-semibold text-[var(--accent-soft)]">Your override</span>}
                    </span>
                    <span className="hidden font-mono text-[11px] text-[var(--dim)] sm:block">
                      {MATRIX_ROLES.filter((r) => allowed(r, c)).length}/{MATRIX_ROLES.length} roles
                    </span>
                    {role === "Owner" ? (
                      <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--success)_16%,transparent)] px-3 py-1 text-xs font-bold text-[var(--success)]">Always</span>
                    ) : (
                    <button type="button" role="switch" aria-checked={on} disabled={set.isPending}
                      aria-label={`${role}: ${c.name}`}
                      onClick={() => set.mutate({ role, capability: c.id, allowed: !on })}
                      className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? "bg-[var(--success)]" : "bg-[var(--border)]"}`}>
                      <span className={`absolute top-1 h-6 w-6 rounded-full bg-[var(--surface)] shadow transition-all ${on ? "left-7" : "left-1"}`} />
                    </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
        Two rules aren't switches. AI never approves anything — an approval record requires a named
        person, enforced on the server. And hidden isn't protected: workspace separation and these
        capability checks run in the server actions themselves, not in the interface. Read-side
        switches (see rates, see every project, audit) apply where those surfaces exist —
        Administration and export are founder/owner-gated today.
      </p>
    </Panel>
  );
}

export function BillingRegister() {
  const ops = useAdminOps();
  const refresh = useRefresh();
  if (ops.isPending) return <p className="text-sm text-[var(--dim)]">Reading plans and invoices…</p>;
  if (!ops.data) return null;
  const o = ops.data;
  const active = o.subscriptions.filter((s) => s.status === "active");
  const pending = o.subscriptions.filter((s) => s.status === "pending_payment");
  const mrr = new Map<string, number>();
  for (const s of active) {
    if (s.planKey) {
      const monthly = s.billingCycle === "annual" ? s.amount / 12 : s.amount;
      mrr.set(s.currency, (mrr.get(s.currency) ?? 0) + monthly);
      continue;
    }
    const plan = o.plans.find((p) => p.id === s.planId);
    if (!plan || plan.period === "one_off") continue;
    const monthly = plan.period === "year" ? plan.price / 12 : plan.price;
    mrr.set(plan.currency, (mrr.get(plan.currency) ?? 0) + monthly);
  }
  const outstanding = o.invoices.filter((i) => i.status === "sent");
  const overdue = outstanding.filter((i) => i.dueDate && i.dueDate < o.today);
  return (
    <div className="space-y-6">
      <Stats items={[
        ["Active subscriptions", String(active.length), pending.length ? `${pending.length} pending payment` : "Catalogue + custom, real records only"],
        ["Actual MRR", mrr.size ? [...mrr.entries()].map(([c, v]) => compactMoney(c, Math.round(v))).join(" · ") : "—", mrr.size ? "Monthly-normalised; annual ÷ 12; currencies never mixed" : "No active paid subscriptions yet"],
        ["Outstanding", outstanding.length ? String(outstanding.length) + " invoices" : "Nothing outstanding", overdue.length ? `${overdue.length} overdue` : "Confirm payment below to activate"],
        ["Marketplace commission", o.transactions.filter((t) => t.status === "completed").length ? [...o.transactions.filter((t) => t.status === "completed").reduce((m, t) => m.set(t.currency, (m.get(t.currency) ?? 0) + t.commissionAmount), new Map<string, number>()).entries()].map(([c, v]) => compactMoney(c, v)).join(" · ") : "—", "Completed transactions only"],
      ]} />
      <ConnectProviderPanel />
      <FounderPaymentAttempts />
      <CommercialOverview o={o} refresh={refresh} />
      <Plans o={o} refresh={refresh} />
      <Subscriptions o={o} refresh={refresh} />
      <Invoices o={o} refresh={refresh} />
    </div>
  );
}

function CommercialOverview({ o, refresh }: { o: AdminOps; refresh: () => void }) {
  const [methods, setMethods] = useState<Record<number, string>>({});
  const [workspaceKey, setWorkspaceKey] = useState("");
  const [creditKind, setCreditKind] = useState<"ai" | "rendering" | "processing">("ai");
  const [credits, setCredits] = useState("100");
  const [reason, setReason] = useState("Credit purchase — payment confirmed");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const confirm = useMutation({
    mutationFn: (invoiceId: number) => api.confirmSubscriptionPayment({
      invoiceId, paymentMethod: methods[invoiceId] || "Bank transfer",
    }),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't confirm that payment.")),
  });
  const grant = useMutation({
    mutationFn: () => api.grantCredits({
      workspaceKey, kind: creditKind, credits: Number(credits), reason,
    }),
    onSuccess: () => { setMessage(`${Number(credits).toLocaleString()} ${creditKind} credits granted.`); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't grant credits.")),
  });
  const pendingInvoices = o.invoices.filter((i) => i.status === "sent");
  const creditRequests = o.events.filter((e) => /credit/i.test(e.kind));
  const workspaces = [...new Set([
    ...o.subscriptions.map((s) => s.workspaceKey),
    ...o.events.map((e) => e.workspaceKey),
  ].filter(Boolean))];
  const byCategory = ["individual", "company", "supplier"].map((category) => ({
    category,
    active: o.subscriptions.filter((s) => s.category === category && s.status === "active").length,
    pending: o.subscriptions.filter((s) => s.category === category && s.status === "pending_payment").length,
  }));
  return (
    <Panel title="Commercial model — actuals, pending payments & credits"
      sub="Founder full access is never plan-limited. Other users choose a published plan, receive an invoice showing the exact amount first, then pay by Paystack/Flutterwave checkout (connected above) or another method you confirm here. Activation follows provider verification or your confirmation — nothing pretends a card was charged.">
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {byCategory.map((row) => (
          <div key={row.category} className="rounded-xl border border-[var(--border)] px-4 py-3">
            <p className="text-xs font-semibold text-[var(--dim)]">{row.category}</p>
            <p className="mt-1 text-2xl font-extrabold">{row.active} active</p>
            <p className="text-xs text-[var(--dim)]">{row.pending} pending payment</p>
          </div>
        ))}
      </div>
      {message && <p role="status" className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--success)_50%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-3 py-2 text-sm text-[var(--success)]">{message}</p>}
      <ErrorLine error={error} />

      <h3 className="mt-6 font-bold">Pending invoices — confirm payment to activate</h3>
      {pendingInvoices.length === 0 ? (
        <p className="mt-1 text-sm text-[var(--dim)]">No sent invoices waiting. When a user chooses a paid plan, their invoice appears here with workspace, plan and exact amount.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {pendingInvoices.map((i) => {
            const sub = o.subscriptions.find((s) => s.id === i.subscriptionId);
            return (
              <li key={i.id} className="rounded-xl border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[var(--accent)]/[0.05] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-[220px] flex-1">
                    <p className="font-mono text-[11px] text-[var(--accent-soft)]">{i.number} · {fmtDate(i.issuedDate)}</p>
                    <p className="font-bold">{i.organisation} — {money(i.currency, i.amount)}</p>
                    <p className="text-sm text-[var(--dim)]">
                      {sub?.planKey ? `${planByKey(sub.planKey).name} · ${sub.billingCycle} · ${sub.seats} seat${sub.seats === 1 ? "" : "s"} · ` : ""}
                      workspace {i.workspaceKey || sub?.workspaceKey || "custom"}
                      {i.dueDate ? ` · due ${fmtDate(i.dueDate)}` : ""}
                    </p>
                    <p className="text-xs text-[var(--dim)]">{i.notes}</p>
                  </div>
                  <label className="min-w-44">
                    <span className="sr-only">Payment method for {i.number}</span>
                    <input value={methods[i.id] ?? "Bank transfer"} aria-label={`Payment method for ${i.number}`}
                      onChange={(e) => setMethods({ ...methods, [i.id]: e.target.value })}
                      className={inputCls} {...FIELDS.confirmSubscriptionPayment.paymentMethod} />
                  </label>
                  <button type="button" disabled={confirm.isPending} onClick={() => confirm.mutate(i.id)} className={primaryBtn}>
                    Confirm payment & activate
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div>
          <h3 className="font-bold">Extra-credit requests (not yet priced) & grants</h3>
          {creditRequests.length === 0
            ? <p className="mt-1 text-sm text-[var(--dim)]">No credit requests recorded yet.</p>
            : (
              <ul className="mt-2 space-y-1.5 text-sm">
                {creditRequests.slice(0, 8).map((e) => (
                  <li key={e.id} className="rounded-md border border-[var(--border)] px-3 py-2">
                    <span className="font-bold">{e.kind}</span>
                    <span className="block text-xs text-[var(--dim)]">{e.detail} · workspace {e.workspaceKey} · {fmtDate(e.createdAt.slice(0, 10))}</span>
                  </li>
                ))}
              </ul>
            )}
          <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!workspaceKey) { setError("Choose the workspace to grant credits to."); return; }
            if (!(Number(credits) > 0)) { setError("Enter how many credits."); return; }
            grant.mutate();
          }}>
            <Field label="Workspace">
              <select aria-label="Workspace for credit grant" value={workspaceKey} onChange={(e) => setWorkspaceKey(e.target.value)} className={selectCls}>
                <option value="">Choose workspace…</option>
                {workspaces.map((w) => <option key={w} value={w}>{w}</option>)}
              </select>
            </Field>
            <Field label="Credit type">
              <select aria-label="Credit type to grant" value={creditKind} onChange={(e) => setCreditKind(e.target.value as typeof creditKind)} className={selectCls}>
                <option value="ai">AI</option><option value="rendering">Rendering</option><option value="processing">Processing</option>
              </select>
            </Field>
            <Field label="Credits"><input type="number" value={credits} aria-label="Credits to grant" onChange={(e) => setCredits(e.target.value)} className={inputCls} {...FIELDS.grantCredits.credits} /></Field>
            <Field label="Reason"><input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} {...FIELDS.grantCredits.reason} /></Field>
            <button type="submit" disabled={grant.isPending} className={primaryBtn}>Grant after payment</button>
          </form>
        </div>
        <div className="rounded-xl border border-dashed border-[color-mix(in_srgb,var(--accent)_70%,transparent)] px-4 py-3">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Illustrative only — not actual revenue</p>
          <ul className="mt-2 space-y-1 text-sm text-[var(--dim)]">
            {ILLUSTRATIVE.map((row) => (
              <li key={row.label} className="flex justify-between gap-3"><span>{row.label}</span><span className="font-mono">{ngn(row.monthly)}/mo</span></li>
            ))}
            <li className="flex justify-between gap-3 border-t border-[var(--border)] pt-2 font-bold text-[var(--text)]">
              <span>Hypothetical total</span><span className="font-mono">₦7,350,000/mo · ₦88,200,000/yr</span>
            </li>
          </ul>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
            A customer scenario for planning, never a forecast or guaranteed income. Actual MRR above
            comes only from active paid subscriptions.
          </p>
          <h3 className="mt-4 font-bold">Recent billing history</h3>
          {o.events.length === 0
            ? <p className="mt-1 text-sm text-[var(--dim)]">No billing events yet.</p>
            : (
              <ul className="mt-1.5 space-y-1 text-xs text-[var(--dim)]">
                {o.events.slice(0, 6).map((e) => (
                  <li key={e.id}><span className="font-bold text-[var(--text)]">{e.kind}</span> — {e.detail} · {e.workspaceKey}</li>
                ))}
              </ul>
            )}
        </div>
      </div>
    </Panel>
  );
}


function Plans({ o, refresh }: { o: AdminOps; refresh: () => void }) {
  const [name, setName] = useState("");
  const [audience, setAudience] = useState("");
  const [price, setPrice] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [period, setPeriod] = useState<"month" | "year" | "one_off">("month");
  const [seats, setSeats] = useState("");
  const [features, setFeatures] = useState("");
  const [status, setStatus] = useState<"draft" | "active" | "archived">("draft");
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.savePlan({
      id: editing, name: name.trim(), audience, price: Number(price) || 0, currency, period,
      seatsIncluded: seats ? Number(seats) : null, features, status,
    }),
    onSuccess: () => { setName(""); setAudience(""); setPrice(""); setSeats(""); setFeatures(""); setEditing(null); setStatus("draft"); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't save the plan.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOpsRecord({ table: "plans", id }),
    onSettled: refresh,
  });
  return (
    <Panel title="Custom / enterprise plans — secondary to the launch catalogue"
      sub="The published catalogue (Explorer, Student, Professional, Team, Business, Enterprise, supplier listings; annual −15%) is what users choose in Billing. Use these owner-set records only for negotiated custom or enterprise arrangements.">
      <form className="mt-4 grid gap-3 sm:grid-cols-3" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!name.trim()) { setError("Name the plan."); return; }
        save.mutate();
      }}>
        <Field label="Plan name"><input value={name} {...FIELDS.savePlan.name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Practice" /></Field>
        <Field label="Who it's for"><input value={audience} {...FIELDS.savePlan.audience} onChange={(e) => setAudience(e.target.value)} className={inputCls} placeholder="Firms of 2–20" /></Field>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectCls}>
            <option value="draft">Draft — private</option><option value="active">Active</option><option value="archived">Archived</option>
          </select>
        </Field>
        <Field label="Price"><input type="number" step="any" value={price} {...FIELDS.savePlan.price} onChange={(e) => setPrice(e.target.value)} className={inputCls} placeholder="0 for a free plan" /></Field>
        <Field label="Currency">
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={selectCls}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Period">
          <select value={period} onChange={(e) => setPeriod(e.target.value as typeof period)} className={selectCls}>
            <option value="month">Per month</option><option value="year">Per year</option><option value="one_off">One-off</option>
          </select>
        </Field>
        <Field label="Seats included"><input type="number" value={seats} {...FIELDS.savePlan.seatsIncluded} onChange={(e) => setSeats(e.target.value)} className={inputCls} /></Field>
        <Field label="What's in it (one per line)" className="sm:col-span-2">
          <textarea value={features} {...FIELDS.savePlan.features} onChange={(e) => setFeatures(e.target.value)} rows={3} className={inputCls}
            placeholder={"All seven divisions\nIntelligence agents\nUnlimited projects"} />
        </Field>
        <div className="flex items-end gap-2">
          <button type="submit" disabled={save.isPending} className={primaryBtn}>{editing ? "Save changes" : "Add plan"}</button>
          {editing && <button type="button" className={ghostBtn} onClick={() => setEditing(null)}>Cancel</button>}
        </div>
        <div className="sm:col-span-3"><ErrorLine error={error} /></div>
      </form>

      {o.plans.length === 0 ? (
        <Empty title="No custom plans recorded">
          Section 10 lists the candidates — entry, individual professional, firm, enterprise, AI
          usage, marketplace, digital twin, education. Draft the two you'd actually sell first.
        </Empty>
      ) : (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {o.plans.map((p) => (
            <li key={p.id} className={`rounded-xl border p-4 ${p.status === "active" ? "border-[var(--accent)]" : "border-[var(--border)]"}`}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[var(--dim)]">{p.audience || "Plan"}</p>
                  <h4 className="text-lg font-bold tracking-tight">{p.name}</h4>
                </div>
                <span className={pill(p.status === "active" ? "ok" : p.status === "draft" ? "warn" : "dim")}><span className="capitalize">{p.status}</span></span>
                <DeleteBtn label={`Delete plan ${p.name}`} onClick={() => remove.mutate(p.id)} />
              </div>
              <p className="mt-2 font-mono text-2xl font-semibold">
                {p.price ? money(p.currency, p.price) : "Free"}
                <span className="text-sm font-normal text-[var(--dim)]">{p.price ? (p.period === "month" ? " /month" : p.period === "year" ? " /year" : " one-off") : ""}</span>
              </p>
              {p.seatsIncluded && <p className="text-sm text-[var(--dim)]">{p.seatsIncluded} seats included</p>}
              {p.features && (
                <ul className="mt-3 space-y-1 text-sm text-[var(--dim)]">
                  {p.features.split("\n").filter(Boolean).map((f) => <li key={f}>✓ {f}</li>)}
                </ul>
              )}
              <p className="mt-3 font-mono text-[11px] text-[var(--dim)]">
                {o.subscriptions.filter((s) => s.planId === p.id && s.status === "active").length} PAYING ·{" "}
                {o.subscriptions.filter((s) => s.planId === p.id && s.status === "trial").length} ON TRIAL
              </p>
              <button type="button" className={`${ghostBtn} mt-3`} onClick={() => {
                setEditing(p.id); setName(p.name); setAudience(p.audience); setPrice(String(p.price));
                setCurrency(p.currency); setPeriod(p.period); setSeats(p.seatsIncluded ? String(p.seatsIncluded) : "");
                setFeatures(p.features); setStatus(p.status);
              }}>Edit</button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Subscriptions({ o, refresh }: { o: AdminOps; refresh: () => void }) {
  const [org, setOrg] = useState("");
  const [contact, setContact] = useState("");
  const [email, setEmail] = useState("");
  const [planId, setPlanId] = useState("");
  const [seats, setSeats] = useState("1");
  const [status, setStatus] = useState<"trial" | "active" | "paused" | "cancelled">("trial");
  const [start, setStart] = useState(o.today);
  const [renewal, setRenewal] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (v: Parameters<typeof api.saveSubscription>[0]) => api.saveSubscription(v),
    onError: (e) => setError(errMsg(e, "Couldn't save the subscription.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOpsRecord({ table: "subscriptions", id }),
    onSettled: refresh,
  });
  return (
    <Panel title="Customers and trials"
      sub="Real organisations only. A trial with a renewal date is a follow-up you won't forget; a made-up customer list would only fool you.">
      <form className="mt-4 grid gap-3 sm:grid-cols-3" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!org.trim()) { setError("Which organisation?"); return; }
        save.mutate({
          organisation: org.trim(), contactName: contact, contactEmail: email,
          planId: planId ? Number(planId) : null, seats: Number(seats) || 1, status,
          startDate: start || null, renewalDate: renewal || null,
        }, { onSuccess: () => { setOrg(""); setContact(""); setEmail(""); setError(""); } });
      }}>
        <Field label="Organisation"><input value={org} {...FIELDS.saveSubscription.organisation} onChange={(e) => setOrg(e.target.value)} className={inputCls} /></Field>
        <Field label="Contact"><input value={contact} {...FIELDS.saveSubscription.contactName} onChange={(e) => setContact(e.target.value)} className={inputCls} /></Field>
        <Field label="Email"><input type="email" value={email} {...FIELDS.saveSubscription.contactEmail} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></Field>
        <Field label="Plan">
          <select value={planId} onChange={(e) => setPlanId(e.target.value)} className={selectCls}>
            <option value="">No plan yet</option>
            {o.plans.map((p) => <option key={p.id} value={p.id}>{p.name} — {p.price ? money(p.currency, p.price) : "free"}{p.period === "month" ? "/month" : p.period === "year" ? "/year" : ""}</option>)}
          </select>
        </Field>
        <Field label="Seats"><input type="number" value={seats} {...FIELDS.saveSubscription.seats} onChange={(e) => setSeats(e.target.value)} className={inputCls} /></Field>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectCls}>
            <option value="trial">Trial</option><option value="active">Paying</option>
            <option value="paused">Paused</option><option value="cancelled">Cancelled</option>
          </select>
        </Field>
        <Field label="Started"><input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} /></Field>
        <Field label="Renews / trial ends"><input type="date" value={renewal} onChange={(e) => setRenewal(e.target.value)} className={inputCls} /></Field>
        <div className="flex items-end"><button type="submit" disabled={save.isPending} className={primaryBtn}>Add customer</button></div>
        <div className="sm:col-span-3"><ErrorLine error={error} /></div>
      </form>

      {o.subscriptions.length === 0 ? (
        <Empty title="No customers recorded">
          Early-access requests from the launch page are where the first ones come from. When a
          conversation turns into a trial, record it here with the date it ends.
        </Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {o.subscriptions.map((s) => {
            const plan = o.plans.find((p) => p.id === s.planId);
            const days = s.renewalDate ? daysFrom(o.today, s.renewalDate) : null;
            return (
              <li key={s.id} className={`rounded-xl border px-4 py-3 ${days != null && days < 0 && s.status !== "cancelled" ? "border-[color-mix(in_srgb,var(--danger)_70%,transparent)] bg-[color-mix(in_srgb,var(--danger)_4%,transparent)]" : "border-[var(--border)]"}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-[190px] flex-1">
                    <p className="font-bold tracking-tight">{s.organisation}</p>
                    <p className="text-sm text-[var(--dim)]">
                      {s.planKey
                        ? `${planByKey(s.planKey).name} · ${money(s.currency, s.amount)}/${s.billingCycle === "annual" ? "year" : "month"} · ${s.category}`
                        : plan ? `${plan.name} · ${plan.price ? money(plan.currency, plan.price) : "free"}${plan.period === "month" ? "/month" : plan.period === "year" ? "/year" : ""}` : "No plan"}
                      {` · ${s.seats} seats${s.workspaceKey ? ` · workspace ${s.workspaceKey}` : ""}${s.cancelAtPeriodEnd ? " · cancels at period end" : ""}`}
                      {s.contactName ? ` · ${s.contactName}` : ""}{s.contactEmail ? ` · ${s.contactEmail}` : ""}
                    </p>
                    {s.renewalDate && (
                      <p className={`font-mono text-[11px] ${days! < 0 ? "font-bold text-[var(--danger)]" : days! <= 14 ? "text-[var(--warning-text)]" : "text-[var(--dim)]"}`}>
                        {s.status === "trial" ? "Trial ends" : "Renews"} {fmtDate(s.renewalDate)}
                        {days! < 0 ? ` · ${-days!} DAYS AGO` : ` · IN ${days} DAYS`}
                      </p>
                    )}
                  </div>
                  <span className={pill(s.status === "active" ? "ok" : s.status === "trial" ? "info" : "dim")}>
                    {s.status === "active" ? "Paying" : s.status.replaceAll("_", " ")}
                  </span>
                  <DeleteBtn label={`Delete ${s.organisation}`} onClick={() => remove.mutate(s.id)} />
                </div>
                {s.planKey && s.status === "pending_payment" && (
                  <p className="mt-2 text-xs font-semibold text-[var(--accent-soft)]">
                    Pending payment — confirm its invoice above to activate. Manual status changes are disabled for catalogue plans.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {!s.planKey && (["trial", "active", "paused", "cancelled"] as const).filter((x) => x !== s.status).map((x) => (
                    <button key={x} type="button" disabled={save.isPending}
                      onClick={() => save.mutate({ ...s, status: x })}
                      className="min-h-10 rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold">
                      Mark {x === "active" ? "paying" : x}
                    </button>
                  ))}
                  {s.contactEmail && (
                    <a className="inline-flex min-h-10 items-center rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold"
                      href={`mailto:${s.contactEmail}?subject=${encodeURIComponent(`ARCHSPHERE — ${s.organisation}`)}`}>
                      Email {s.contactName.split(" ")[0] || "them"}
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function Invoices({ o, refresh }: { o: AdminOps; refresh: () => void }) {
  const [subId, setSubId] = useState("");
  const [org, setOrg] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [issued, setIssued] = useState(o.today);
  const [due, setDue] = useState("");
  const [status, setStatus] = useState<"draft" | "sent" | "paid" | "void">("sent");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (v: Parameters<typeof api.saveInvoice>[0]) => api.saveInvoice(v),
    onError: (e) => setError(errMsg(e, "Couldn't save the invoice.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOpsRecord({ table: "invoices", id }),
    onSettled: refresh,
  });
  const pickSub = (id: string) => {
    setSubId(id);
    const s = o.subscriptions.find((x) => x.id === Number(id));
    if (!s) return;
    setOrg(s.organisation);
    const plan = o.plans.find((p) => p.id === s.planId);
    if (plan) {
      setAmount(String(plan.price)); setCurrency(plan.currency);
      setNotes(`${plan.name} plan, ${s.seats} seats${plan.period === "month" ? ", monthly" : plan.period === "year" ? ", annual" : ""}`);
    }
  };
  return (
    <Panel title="Invoices"
      sub="Numbered automatically, downloadable, and chased from here. Paid means provider-verified Paystack/Flutterwave checkout or money you confirmed arrived — never assumed.">
      <form className="mt-4 grid gap-3 sm:grid-cols-3" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!org.trim()) { setError("Who is this invoice for?"); return; }
        if (amount === "" || !(Number(amount) >= 0)) { setError("Enter the amount."); return; }
        save.mutate({
          subscriptionId: subId ? Number(subId) : null, organisation: org.trim(),
          amount: Number(amount), currency, issuedDate: issued, dueDate: due || null, status, notes,
        }, { onSuccess: () => { setOrg(""); setAmount(""); setNotes(""); setSubId(""); setError(""); } });
      }}>
        {o.subscriptions.length > 0 && (
          <Field label="Customer">
            <select value={subId} onChange={(e) => pickSub(e.target.value)} className={selectCls}>
              <option value="">Type an organisation instead…</option>
              {o.subscriptions.map((s) => <option key={s.id} value={s.id}>{s.organisation}</option>)}
            </select>
          </Field>
        )}
        <Field label="Organisation"><input value={org} {...FIELDS.saveInvoice.organisation} onChange={(e) => setOrg(e.target.value)} className={inputCls} /></Field>
        <Field label="Amount"><input type="number" step="any" value={amount} {...FIELDS.saveInvoice.amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} /></Field>
        <Field label="Currency">
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={selectCls}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Issued"><input type="date" value={issued} onChange={(e) => setIssued(e.target.value)} className={inputCls} /></Field>
        <Field label="Due"><input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={inputCls} /></Field>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectCls}>
            <option value="draft">Draft</option><option value="sent">Sent</option>
            <option value="paid">Paid</option><option value="void">Void</option>
          </select>
        </Field>
        <Field label="What it covers" className="sm:col-span-2"><input value={notes} {...FIELDS.saveInvoice.notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} /></Field>
        <div className="flex items-end"><button type="submit" disabled={save.isPending} className={primaryBtn}>Issue invoice</button></div>
        <div className="sm:col-span-3"><ErrorLine error={error} /></div>
      </form>

      {o.invoices.length === 0 ? (
        <Empty title="No invoices yet">The first one is a good day. It'll be numbered, dated and downloadable from here.</Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {o.invoices.map((i) => {
            const overdue = i.status === "sent" && i.dueDate && i.dueDate < o.today;
            const sub = o.subscriptions.find((s) => s.id === i.subscriptionId);
            const text = [
              `ARCHSPHERE`, `Invoice ${i.number}`, ``,
              `Billed to: ${i.organisation}${sub?.contactName ? ` (${sub.contactName})` : ""}`,
              `Issued: ${fmtDate(i.issuedDate)}${i.dueDate ? ` · Due: ${fmtDate(i.dueDate)}` : ""}`,
              ``, i.notes || "ARCHSPHERE subscription", ``,
              `Amount due: ${money(i.currency, i.amount)}`,
              i.status === "paid" ? `Paid ${fmtDate(i.paidDate)} — thank you.` : `Please quote ${i.number} with your payment.`,
            ].join("\n");
            return (
              <li key={i.id} className={`rounded-xl border px-4 py-3 ${overdue ? "border-[color-mix(in_srgb,var(--danger)_70%,transparent)] bg-[color-mix(in_srgb,var(--danger)_4%,transparent)]" : "border-[var(--border)]"}`}>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-[190px] flex-1">
                    <p className="font-mono text-[11px] text-[var(--accent-soft)]">{i.number} · {fmtDate(i.issuedDate)}</p>
                    <p className="font-bold tracking-tight">{i.organisation}</p>
                    <p className="text-sm text-[var(--dim)]">
                      {i.notes || "Subscription"}
                      {i.dueDate && i.status === "sent" ? ` · due ${fmtDate(i.dueDate)}${overdue ? ` (${-daysFrom(o.today, i.dueDate)} days overdue)` : ""}` : ""}
                      {i.paidDate ? ` · paid ${fmtDate(i.paidDate)}` : ""}
                      {i.receiptNumber ? ` · receipt ${i.receiptNumber}` : ""}
                      {i.paymentMethod ? ` · ${i.paymentMethod}` : ""}
                      {i.workspaceKey ? ` · workspace ${i.workspaceKey}` : ""}
                    </p>
                  </div>
                  <p className="font-mono text-lg font-semibold">{money(i.currency, i.amount)}</p>
                  <span className={pill(i.status === "paid" ? "ok" : overdue ? "bad" : i.status === "sent" ? "warn" : "dim")}>
                    {overdue ? "Overdue" : i.status}
                  </span>
                  <DeleteBtn label={`Delete ${i.number}`} onClick={() => remove.mutate(i.id)} />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(["draft", "sent", "paid", "void"] as const).filter((s) => s !== i.status && !(s === "paid" && sub?.planKey)).map((s) => (
                    <button key={s} type="button" disabled={save.isPending}
                      onClick={() => save.mutate({ ...i, status: s })}
                      className="min-h-10 rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold">
                      Mark {s}
                    </button>
                  ))}
                  <button type="button" className="min-h-10 rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold"
                    onClick={() => downloadFile(`${i.number}-${slugName(i.organisation)}.txt`, text)}>
                    Download invoice
                  </button>
                  {sub?.contactEmail && i.status === "sent" && (
                    <a className="inline-flex min-h-10 items-center rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold"
                      href={`mailto:${sub.contactEmail}?subject=${encodeURIComponent(`ARCHSPHERE invoice ${i.number}${overdue ? " — friendly reminder" : ""}`)}&body=${encodeURIComponent(text)}`}>
                      {overdue ? "Chase by email" : "Email it"}
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
