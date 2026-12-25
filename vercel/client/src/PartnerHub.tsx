import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { PROJECT_TYPE_OPTIONS, fmtDate, money } from "./data";
import { COUNTRIES } from "./countries";
import { Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { Monogram } from "./DivisionChrome";

type Hub = ApiResponse<typeof api, "getPartnerHub">;
type Partner = Hub["partners"][number];
type Collaboration = Hub["collaborations"][number];
type PartnerType = Partner["partnerType"];

export const PARTNER_TYPES: { id: PartnerType; name: string; blurb: string }[] = [
  { id: "technology", name: "Technology partner", blurb: "Software that works with ARCHSPHERE — IFC, CAD, BIM and connected tools." },
  { id: "practice", name: "Practice / firm partner", blurb: "Architecture, engineering and construction firms." },
  { id: "supplier", name: "Supplier / manufacturer partner", blurb: "Materials, products and equipment, with listings in Connect and Market." },
  { id: "academic", name: "Academic partner", blurb: "Schools, universities, students and research." },
];
const typeName = (t: string) => PARTNER_TYPES.find((x) => x.id === t)?.name ?? t;

const PROJECT_GROUPS = [...new Set(PROJECT_TYPE_OPTIONS.map((x) => x.group))];

export function VerifiedPartnerBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] px-2.5 py-1 font-mono text-[11px] font-bold tracking-wide text-[var(--accent-soft)]">
      ✓ VERIFIED PARTNER
    </span>
  );
}

function useHubRefresh() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["partner-hub"] });
    qc.invalidateQueries({ queryKey: ["connect"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
  };
}

/**
 * The Partner Hub inside Connect: companies partner with ARCHSPHERE —
 * and with each other — only after applying from their own account and
 * being approved by the founder. The directory starts empty and stays
 * honest: nobody is listed by association, partnership opens no
 * private project, and payments stay in Billing (invoice-first;
 * Paystack checkout is connected live).
 */
export function PartnerHub({ onBilling }: { onBilling?: () => void }) {
  const hub = useQuery({ queryKey: ["partner-hub"], queryFn: () => api.getPartnerHub({}) });
  const data = hub.data;
  return (
    <div className="mt-7 space-y-6">
      <section className="app-panel px-5 py-5 sm:px-6" aria-label="About the Partner Hub">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Partner Hub</p>
        <h2 className="mt-1 max-w-xl text-2xl font-bold tracking-tight">
          Companies partnering with ARCHSPHERE — and with each other.
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
          A company applies here, the founder approves or declines, and only then is it
          listed with a Verified Partner badge in Connect and Market. Approved partners
          find each other by country, project type and need, post collaborations, and
          invite each other into one shared project at a time.
        </p>
        <ul className="mt-3 max-w-2xl space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
          <li><span className="font-bold text-[var(--text)]">No partnership without founder approval.</span> Nobody is listed as a partner until they apply and the founder says yes.</li>
          <li><span className="font-bold text-[var(--text)]">No automatic access.</span> Partnership never opens another user's private projects — joint work starts with a project owner's invitation and a single-use claim code.</li>
          <li><span className="font-bold text-[var(--text)]">Not ready to apply?</span> Join the partner waitlist below — the founder follows up when the app is out. Joining emails nobody and lists nobody as a partner.</li>
          <li><span className="font-bold text-[var(--text)]">No payments here.</span> Money still goes through Billing — invoice-first, paid by Paystack checkout.
            {onBilling && <> <button type="button" onClick={onBilling} className="font-bold text-[var(--accent-soft)] underline">Open Billing</button></>}
          </li>
        </ul>
      </section>

      {hub.isPending && <p className="text-[var(--dim)]" role="status">Loading the Partner Hub…</p>}
      {hub.isError && (
        <div className="app-panel px-5 py-6" role="alert">
          <p className="font-bold">Couldn't load the Partner Hub.</p>
          <p className="mt-1 text-sm text-[var(--dim)]">The connection or server didn't answer. Nothing was changed.</p>
          <button type="button" disabled={hub.isFetching} onClick={() => void hub.refetch()}
            className="mt-4 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
            {hub.isFetching ? "Retrying…" : "Retry"}
          </button>
        </div>
      )}
      {data && (
        <>
          {data.isFounder && <FounderQueue data={data} />}
          <PartnerWaitlist data={data} />
          <MyPartnership data={data} />
          <PartnerDirectory data={data} />
          <CollaborationBoard data={data} />
        </>
      )}
    </div>
  );
}

/* ---------------- Partner waitlist ---------------- */

type WaitlistEntry = Hub["waitlist"][number];

function PartnerWaitlist({ data }: { data: Hub }) {
  if (data.isFounder) return <FounderWaitlistQueue data={data} />;
  return <JoinWaitlist data={data} />;
}

function FounderWaitlistQueue({ data }: { data: Hub }) {
  const waiting = data.waitlist.filter((w) => w.status === "waiting");
  const contacted = data.waitlist.filter((w) => w.status === "contacted");
  const archived = data.waitlist.filter((w) => w.status === "archived");
  return (
    <Panel title="Partner waitlist — your follow-up queue"
      sub="Companies that want to explore partnering when the app is out. This queue is yours alone: joining sent them no email and listed nobody as a partner. Marking a company contacted only records your follow-up — partnership still needs their full application below and your approval.">
      {data.waitlist.length === 0 ? (
        <Empty title="The partner waitlist is empty">
          No company has joined yet. When an interested company leaves its name,
          company, email and what it wants to explore, it lands here for your
          follow-up — honestly empty until then, with nobody listed by association.
        </Empty>
      ) : (
        <div className="mt-3 space-y-5">
          {waiting.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[var(--warning-text)]">
                {waiting.length} WAITING FOR FOLLOW-UP
              </p>
              <ul className="mt-2 space-y-2">
                {waiting.map((w) => <WaitlistRow key={w.id} w={w} />)}
              </ul>
            </div>
          )}
          {contacted.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[var(--dim)]">CONTACTED</p>
              <ul className="mt-2 space-y-2">
                {contacted.map((w) => <WaitlistRow key={w.id} w={w} />)}
              </ul>
            </div>
          )}
          {archived.length > 0 && (
            <details className="explain">
              <summary>Archived waitlist entries ({archived.length})</summary>
              <ul className="space-y-2 pb-2">
                {archived.map((w) => <WaitlistRow key={w.id} w={w} />)}
              </ul>
            </details>
          )}
        </div>
      )}
    </Panel>
  );
}

function WaitlistRow({ w }: { w: WaitlistEntry }) {
  const refresh = useHubRefresh();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const setStatus = useMutation({
    mutationFn: (status: "waiting" | "contacted" | "archived") =>
      api.setPartnerWaitlistStatus({ id: w.id, status }),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't update that waitlist entry.")),
  });
  return (
    <li className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
      <div className="flex flex-wrap items-start gap-3">
        <Monogram name={w.companyName} />
        <div className="min-w-48 flex-1">
          <p className="font-bold leading-snug">{w.companyName}</p>
          <p className="mt-1 text-sm leading-relaxed">
            <span className="font-semibold">Wants to explore:</span>{" "}
            <span className="text-[var(--dim)]">{w.explore}</span>
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {w.contactName} · <span className="select-all">{w.contactEmail}</span>
            {" · "}joined {fmtDate(w.joinedAt.slice(0, 10))}
            {w.status !== "waiting" && w.decidedAt
              ? ` · ${w.status} ${fmtDate(w.decidedAt.slice(0, 10))}` : ""}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${w.status === "waiting" ? "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
          {w.status.toUpperCase()}
        </span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {w.status === "waiting" && (
          <button type="button" disabled={setStatus.isPending}
            onClick={() => setStatus.mutate("contacted")} className={primaryBtn}>
            Mark contacted
          </button>
        )}
        {w.status !== "waiting" && (
          <button type="button" disabled={setStatus.isPending}
            onClick={() => setStatus.mutate("waiting")} className={ghostBtn}>
            Back to waiting
          </button>
        )}
        {w.status !== "archived" && (
          <button type="button" disabled={setStatus.isPending}
            onClick={() => setStatus.mutate("archived")} className={ghostBtn}>
            Archive
          </button>
        )}
      </div>
      {message && <p role="status" className="mt-2 text-sm font-semibold text-[var(--success)]">{message}</p>}
      <ErrorLine error={error} />
    </li>
  );
}

function JoinWaitlist({ data }: { data: Hub }) {
  const refresh = useHubRefresh();
  const mine = data.myWaitlist;
  const [editing, setEditing] = useState(false);
  const [confirmingLeave, setConfirmingLeave] = useState(false);
  const [f, setF] = useState({
    contactName: mine?.contactName ?? data.account?.name ?? "",
    companyName: mine?.companyName ?? data.account?.organisation ?? "",
    contactEmail: mine?.contactEmail ?? data.account?.email ?? "",
    explore: mine?.explore ?? "",
  });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const join = useMutation({
    mutationFn: () => api.joinPartnerWaitlist({
      contactName: f.contactName.trim(), companyName: f.companyName.trim(),
      contactEmail: f.contactEmail.trim(), explore: f.explore.trim(),
    }),
    onSuccess: (r) => { setMessage(r.message); setError(""); setEditing(false); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't join the waitlist. Check the form and try again.")),
  });
  const leave = useMutation({
    mutationFn: () => api.withdrawPartnerWaitlist({}),
    onSuccess: (r) => { setMessage(r.message); setError(""); setConfirmingLeave(false); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't leave the waitlist.")),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  const showForm = !mine || editing;
  return (
    <Panel title="Partner waitlist"
      sub="Interested in partnering, but not ready to apply? Leave your name, company, email and what you want to explore, and the founder will follow up when the app is out. Joining sends no email, lists your company nowhere, and is not a partnership — the full application below is how a company becomes a partner.">
      {mine && !editing && (
        <div className="mt-3">
          <p className="flex flex-wrap items-center gap-2 font-bold">
            {mine.companyName} is on the waitlist
            <span className="rounded-full bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--warning-text)]">
              {mine.status.toUpperCase()}
            </span>
          </p>
          <p className="mt-1 text-sm leading-relaxed">
            <span className="font-semibold">You want to explore:</span>{" "}
            <span className="text-[var(--dim)]">{mine.explore}</span>
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {mine.contactName} · {mine.contactEmail} · joined {fmtDate(mine.joinedAt.slice(0, 10))}.
            Only the founder sees this queue.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className={ghostBtn} onClick={() => {
              setF({
                contactName: mine.contactName, companyName: mine.companyName,
                contactEmail: mine.contactEmail, explore: mine.explore,
              });
              setMessage(""); setEditing(true);
            }}>
              Update waitlist details
            </button>
            {!confirmingLeave ? (
              <button type="button" onClick={() => setConfirmingLeave(true)}
                className="min-h-11 px-2 text-sm font-semibold text-[var(--dim)] hover:text-[var(--danger)]">
                Leave the waitlist
              </button>
            ) : (
              <>
                <span className="text-sm font-semibold">Remove {mine.companyName} from the waitlist?</span>
                <button type="button" disabled={leave.isPending} onClick={() => leave.mutate()}
                  className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-4 text-sm font-bold text-[var(--danger-soft)] disabled:opacity-60">
                  Yes, leave
                </button>
                <button type="button" onClick={() => setConfirmingLeave(false)} className={ghostBtn}>
                  Stay on it
                </button>
              </>
            )}
          </div>
        </div>
      )}
      {showForm && (
        <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
          e.preventDefault();
          if (!f.contactName.trim()) { setError("Name the person ARCHSPHERE should talk to."); return; }
          if (!f.companyName.trim()) { setError("Name the company joining the waitlist."); return; }
          if (!f.contactEmail.trim()) { setError("Add a contact email for the founder's follow-up."); return; }
          if (f.explore.trim().length < 10) {
            setError("Say what you want to explore — a sentence or two is enough.");
            return;
          }
          setError(""); join.mutate();
        }}>
          <Field label="Your name">
            <input value={f.contactName} onChange={set("contactName")}
              placeholder="The person ARCHSPHERE should talk to" className={inputCls}
              {...FIELDS.joinPartnerWaitlist.contactName} />
          </Field>
          <Field label="Company">
            <input value={f.companyName} onChange={set("companyName")}
              placeholder="The company interested in partnering" className={inputCls}
              {...FIELDS.joinPartnerWaitlist.companyName} />
          </Field>
          <Field label="Email" className="sm:col-span-2">
            <input value={f.contactEmail} onChange={set("contactEmail")}
              placeholder="For the founder's follow-up when the app is out" className={inputCls}
              {...FIELDS.joinPartnerWaitlist.contactEmail} />
          </Field>
          <Field label="What you want to explore" className="sm:col-span-2">
            <textarea value={f.explore} onChange={set("explore")} rows={3}
              placeholder="A technology integration, supplying materials, firm collaboration, teaching with ARCHSPHERE…"
              className={inputCls} {...FIELDS.joinPartnerWaitlist.explore} />
          </Field>
          <div className="sm:col-span-2">
            <ErrorLine error={error} />
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="submit" disabled={join.isPending} className={primaryBtn}>
                {mine ? "Save waitlist details" : "Join the partner waitlist"}
              </button>
              {mine && editing && (
                <button type="button" onClick={() => setEditing(false)} className={ghostBtn}>
                  Cancel
                </button>
              )}
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
              No email is sent when you join, and your company is not listed as a
              partner. Only the founder sees the waitlist.
            </p>
          </div>
        </form>
      )}
      {message && <p role="status" className="mt-3 text-sm font-semibold text-[var(--success)]">{message}</p>}
      {!showForm && <ErrorLine error={error} />}
    </Panel>
  );
}

/* ---------------- Founder queue ---------------- */

function FounderQueue({ data }: { data: Hub }) {
  const pending = data.queue.filter((p) => p.status === "pending");
  const suspended = data.queue.filter((p) => p.status === "suspended");
  const declined = data.queue.filter((p) => p.status === "declined");
  return (
    <Panel title="Partner requests — your decision"
      sub="Every partnership needs your approval before it goes live. Approving lists the company in Connect and Market with the Verified Partner badge; it gives them no access to anyone's private projects. Declines and suspensions need a reason the company can act on.">
      {data.queue.length === 0 ? (
        <Empty title="No partner requests yet">
          When a company applies to partner, its request lands here for your approval.
          Until then the partner directory stays empty — nobody is listed by association.
        </Empty>
      ) : (
        <div className="mt-3 space-y-5">
          {pending.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[var(--warning-text)]">
                {pending.length} AWAITING YOUR DECISION
              </p>
              <ul className="mt-2 space-y-2">
                {pending.map((p) => <QueueRow key={p.id} p={p} />)}
              </ul>
            </div>
          )}
          {suspended.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[var(--dim)]">SUSPENDED PARTNERS</p>
              <ul className="mt-2 space-y-2">
                {suspended.map((p) => <QueueRow key={p.id} p={p} />)}
              </ul>
            </div>
          )}
          {declined.length > 0 && (
            <details className="explain">
              <summary>Declined applications ({declined.length})</summary>
              <ul className="space-y-2 pb-2">
                {declined.map((p) => <QueueRow key={p.id} p={p} />)}
              </ul>
            </details>
          )}
        </div>
      )}
    </Panel>
  );
}

function QueueRow({ p }: { p: Partner }) {
  const refresh = useHubRefresh();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const decide = useMutation({
    mutationFn: (decision: "approve" | "decline" | "suspend" | "reinstate") =>
      api.decidePartnerApplication({ id: p.id, decision, reason: reason.trim() }),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that decision.")),
  });
  const act = (decision: "approve" | "decline" | "suspend" | "reinstate") => {
    if ((decision === "decline" || decision === "suspend") && !reason.trim()) {
      setError(decision === "decline"
        ? "Record why this application is declined — the company sees the reason."
        : "Record why this partnership is suspended — the company sees the reason.");
      return;
    }
    setError(""); decide.mutate(decision);
  };
  return (
    <li className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
      <div className="flex flex-wrap items-start gap-3">
        <Monogram name={p.companyName} />
        <div className="min-w-48 flex-1">
          <p className="font-bold leading-snug">
            {p.companyName}
            <span className="font-normal text-[var(--dim)]"> · {typeName(p.partnerType)}
              {[p.city, p.country].filter(Boolean).length ? ` · ${[p.city, p.country].filter(Boolean).join(", ")}` : ""}
            </span>
          </p>
          <p className="mt-1 text-sm leading-relaxed"><span className="font-semibold">What they bring:</span> <span className="text-[var(--dim)]">{p.offer}</span></p>
          {p.lookingFor && <p className="mt-0.5 text-sm leading-relaxed"><span className="font-semibold">Looking for:</span> <span className="text-[var(--dim)]">{p.lookingFor}</span></p>}
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {p.contactName} · {p.contactEmail}
            {p.website ? <> · {p.website}</> : null}
            {p.projectTypes ? <> · {p.projectTypes}</> : null}
            {" · "}applied {fmtDate(p.appliedAt.slice(0, 10))}
            {p.listCatalogueInMarket ? " · wants catalogue prices listed in Market" : ""}
          </p>
          {p.duplicateName && p.status === "pending" && (
            <p className="mt-1 text-[13px] font-semibold leading-relaxed text-[var(--warning-text)]">
              Another application or partner uses this company name — check it is the same company before approving.
            </p>
          )}
          {p.status !== "pending" && p.decisionReason && (
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
              {p.status === "declined" ? "Declined" : "Suspended"} by {p.decidedBy || "the founder"}
              {p.decidedAt ? ` · ${fmtDate(p.decidedAt.slice(0, 10))}` : ""} — {p.decisionReason}
            </p>
          )}
        </div>
        <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${p.status === "pending" ? "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
          {p.status.toUpperCase()}
        </span>
      </div>
      {p.status !== "declined" && (
        <>
          <div className="mt-2.5">
            <input aria-label={`Decision reason for ${p.companyName}`} value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={p.status === "pending"
                ? "Reason (required to decline; optional note when approving)"
                : "Reason (required to suspend; optional note when reinstating)"}
              className={inputCls} {...FIELDS.decidePartnerApplication.reason} />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {p.status === "pending" && (
              <>
                <button type="button" disabled={decide.isPending} onClick={() => act("approve")} className={primaryBtn}>
                  Approve partner
                </button>
                <button type="button" disabled={decide.isPending} onClick={() => act("decline")}
                  className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-4 text-sm font-bold text-[var(--danger-soft)] disabled:opacity-60">
                  Decline
                </button>
              </>
            )}
            {p.status === "suspended" && (
              <button type="button" disabled={decide.isPending} onClick={() => act("reinstate")} className={primaryBtn}>
                Reinstate partner
              </button>
            )}
          </div>
        </>
      )}
      {message && <p role="status" className="mt-2 text-sm font-semibold text-[var(--success)]">{message}</p>}
      <ErrorLine error={error} />
    </li>
  );
}

/* ---------------- My application / profile ---------------- */

function MyPartnership({ data }: { data: Hub }) {
  const [editing, setEditing] = useState(false);
  const mine = data.myPartner;
  if (data.isFounder) {
    return (
      <Panel title="Your role in the Partner Hub"
        sub="You are the founder: companies apply from their own accounts and you approve or decline each one above. Approved partners appear in the directory below, where you can also invite one into your own projects or suspend a partnership.">
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          {data.partners.length === 0
            ? "No approved partners yet — the directory is honestly empty until the first company applies and you approve it."
            : `${data.partners.length} approved partner${data.partners.length === 1 ? "" : "s"} listed below.`}
          {data.pendingCount > 0
            ? ` ${data.pendingCount} request${data.pendingCount === 1 ? " is" : "s are"} waiting for your decision.`
            : ""}
        </p>
      </Panel>
    );
  }
  if (!mine || mine.status === "declined" || mine.status === "withdrawn") {
    return (
      <Panel title="Apply to partner with ARCHSPHERE"
        sub="For companies: technology, practice/firm, supplier/manufacturer or academic. Your application goes to the founder — nothing is listed and no badge is shown until the founder approves it.">
        {mine?.status === "declined" && (
          <p className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--danger)_40%,transparent)] px-3.5 py-3 text-sm leading-relaxed" role="status">
            <span className="font-bold">Your application for {mine.companyName} was declined</span>
            {mine.decidedAt ? ` on ${fmtDate(mine.decidedAt.slice(0, 10))}` : ""}.
            {mine.decisionReason ? <> Reason: {mine.decisionReason}</> : null}
            {" "}You can apply again below with that addressed.
          </p>
        )}
        {mine?.status === "withdrawn" && (
          <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]" role="status">
            Your earlier application/partnership for {mine.companyName} is withdrawn. You can apply again below.
          </p>
        )}
        <PartnerForm data={data} existing={null} onDone={() => undefined} />
      </Panel>
    );
  }
  return (
    <Panel title={mine.status === "approved" ? "Your partner profile" : "Your partner application"}
      sub={mine.status === "approved"
        ? "This is your public partner listing in Connect and Market. Company name, partner type, country and contact email are the identity the founder approved and stay locked; everything else can be edited."
        : mine.status === "suspended"
          ? "Your partnership is suspended by the founder: listings and badge are down and partner actions are paused."
          : "With the founder for a decision. You are not listed as a partner and carry no badge until the founder approves. You can edit the application while it is pending."}>
      <div className="mt-3 flex flex-wrap items-start gap-3">
        <Monogram name={mine.companyName} size="lg" />
        <div className="min-w-48 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-tight">
            {mine.companyName}
            {mine.status === "approved" && <VerifiedPartnerBadge />}
            {mine.status === "pending" && (
              <span className="rounded-full bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--warning-text)]">
                PENDING FOUNDER APPROVAL
              </span>
            )}
            {mine.status === "suspended" && (
              <span className="rounded-full bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--danger-soft)]">
                SUSPENDED
              </span>
            )}
          </p>
          <p className="text-sm text-[var(--dim)]">
            {typeName(mine.partnerType)} · {[mine.city, mine.country].filter(Boolean).join(", ")}
            {mine.status === "approved" && mine.decidedAt
              ? ` · approved ${fmtDate(mine.decidedAt.slice(0, 10))}` : ""}
          </p>
          <p className="mt-1.5 text-sm leading-relaxed"><span className="font-semibold">What you bring:</span> <span className="text-[var(--dim)]">{mine.offer}</span></p>
          {mine.lookingFor && <p className="mt-0.5 text-sm leading-relaxed"><span className="font-semibold">Looking for:</span> <span className="text-[var(--dim)]">{mine.lookingFor}</span></p>}
          {mine.status === "suspended" && mine.decisionReason && (
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--danger-soft)]">
              Suspended{mine.decidedAt ? ` on ${fmtDate(mine.decidedAt.slice(0, 10))}` : ""} — {mine.decisionReason}
            </p>
          )}
        </div>
      </div>
      {mine.status !== "suspended" && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => setEditing((v) => !v)} className={ghostBtn}>
            {editing ? "Close editor" : mine.status === "approved" ? "Edit partner profile" : "Edit application"}
          </button>
          <WithdrawButton status={mine.status} companyName={mine.companyName} />
        </div>
      )}
      {editing && mine.status !== "suspended" && (
        <PartnerForm data={data} existing={mine} onDone={() => setEditing(false)} />
      )}
    </Panel>
  );
}

function WithdrawButton({ status, companyName }: { status: Partner["status"]; companyName: string }) {
  const refresh = useHubRefresh();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const withdraw = useMutation({
    mutationFn: () => api.withdrawPartnerApplication({}),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't withdraw.")),
  });
  if (message) return <p role="status" className="text-sm font-semibold text-[var(--success)]">{message}</p>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {!confirming ? (
        <button type="button" onClick={() => setConfirming(true)}
          className="min-h-11 px-2 text-sm font-semibold text-[var(--dim)] hover:text-[var(--danger)]">
          {status === "approved" ? "End partnership" : "Withdraw application"}
        </button>
      ) : (
        <>
          <span className="text-sm font-semibold">
            {status === "approved"
              ? `End ${companyName}'s partnership? Listings and badge come down now.`
              : `Withdraw the application for ${companyName}?`}
          </span>
          <button type="button" disabled={withdraw.isPending} onClick={() => withdraw.mutate()}
            className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-4 text-sm font-bold text-[var(--danger-soft)] disabled:opacity-60">
            Yes, {status === "approved" ? "end it" : "withdraw"}
          </button>
          <button type="button" onClick={() => setConfirming(false)} className={ghostBtn}>Keep it</button>
        </>
      )}
      <ErrorLine error={error} />
    </span>
  );
}

function PartnerForm({ data, existing, onDone }: {
  data: Hub; existing: Partner | null; onDone: () => void;
}) {
  const refresh = useHubRefresh();
  const locked = existing?.status === "approved";
  const [f, setF] = useState({
    companyName: existing?.companyName ?? data.account?.organisation ?? "",
    partnerType: (existing?.partnerType ?? "practice") as PartnerType,
    contactName: existing?.contactName ?? data.account?.name ?? "",
    contactEmail: existing?.contactEmail ?? data.account?.email ?? "",
    country: existing?.country ?? "",
    countryCode: existing?.countryCode ?? "",
    city: existing?.city ?? "",
    website: existing?.website ?? "",
    offer: existing?.offer ?? "",
    lookingFor: existing?.lookingFor ?? "",
    projectTypes: existing?.projectTypes ?? "",
    listCatalogueInMarket: existing?.listCatalogueInMarket ?? false,
  });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const save = useMutation({
    mutationFn: async () => existing
      ? await api.updatePartnerProfile(f)
      : await api.applyToPartner(f),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); if (existing) onDone(); },
    onError: (e) => setError(errMsg(e, "Couldn't save. Check the form and try again.")),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  const groups = f.projectTypes.split(",").map((x) => x.trim()).filter(Boolean);
  const toggleGroup = (g: string) => {
    const next = groups.includes(g) ? groups.filter((x) => x !== g) : [...groups, g];
    setF({ ...f, projectTypes: next.join(", ") });
  };
  return (
    <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault();
      if (!f.companyName.trim()) { setError("Name the company applying."); return; }
      if (!f.contactName.trim()) { setError("Name the person ARCHSPHERE should talk to."); return; }
      if (!f.contactEmail.trim()) { setError("Add a contact email."); return; }
      if (!f.country) { setError("Choose the country the company is based in."); return; }
      if (f.offer.trim().length < 10) {
        setError("Say what you bring — software, services, materials or teaching — in a sentence or two.");
        return;
      }
      setError(""); save.mutate();
    }}>
      <Field label="Partner type">
        <select aria-label="Partner type" value={f.partnerType} disabled={locked}
          onChange={(e) => setF({ ...f, partnerType: e.target.value as PartnerType })} className={inputCls}>
          {PARTNER_TYPES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">
          {PARTNER_TYPES.find((t) => t.id === f.partnerType)?.blurb}
        </span>
      </Field>
      <Field label="Company name">
        <input value={f.companyName} onChange={set("companyName")} disabled={locked}
          placeholder="The company applying" className={inputCls} {...FIELDS.applyToPartner.companyName} />
      </Field>
      <Field label="Contact person">
        <input value={f.contactName} onChange={set("contactName")} className={inputCls} {...FIELDS.applyToPartner.contactName} />
      </Field>
      <Field label="Contact email">
        <input value={f.contactEmail} onChange={set("contactEmail")} disabled={locked}
          className={inputCls} {...FIELDS.applyToPartner.contactEmail} />
      </Field>
      <Field label="Country">
        <select aria-label="Country" value={f.countryCode || f.country} disabled={locked}
          onChange={(e) => {
            const c = COUNTRIES.find((x) => x.code === e.target.value);
            setF({ ...f, country: c?.name ?? "", countryCode: c?.code ?? "" });
          }} className={inputCls}>
          <option value="">Choose a country…</option>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </Field>
      <Field label="City / region">
        <input value={f.city} onChange={set("city")} className={inputCls} {...FIELDS.applyToPartner.city} />
      </Field>
      <Field label="Website (optional)">
        <input value={f.website} onChange={set("website")} placeholder="Company website"
          className={inputCls} {...FIELDS.applyToPartner.website} />
      </Field>
      <Field label="What you bring" className="sm:col-span-2">
        <textarea value={f.offer} onChange={set("offer")} rows={3}
          placeholder="Software, services, materials, equipment or teaching you bring to ARCHSPHERE and other partners…"
          className={inputCls} {...FIELDS.applyToPartner.offer} />
      </Field>
      <Field label="What you are looking for (optional)" className="sm:col-span-2">
        <textarea value={f.lookingFor} onChange={set("lookingFor")} rows={2}
          placeholder="Partners, suppliers, firms, projects or markets you want to find here…"
          className={inputCls} {...FIELDS.applyToPartner.lookingFor} />
      </Field>
      <div className="sm:col-span-2">
        <p className="text-[13px] font-semibold text-[var(--dim)]">Project types you work on</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Project types you work on">
          {PROJECT_GROUPS.map((g) => (
            <button key={g} type="button" aria-pressed={groups.includes(g)}
              onClick={() => toggleGroup(g)}
              className={`min-h-9 rounded-full px-3.5 text-xs font-bold ${groups.includes(g)
                ? "bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-[var(--accent-soft)]"
                : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {g}
            </button>
          ))}
        </div>
      </div>
      <label className="flex min-h-11 items-start gap-2.5 text-sm leading-relaxed sm:col-span-2">
        <input type="checkbox" checked={f.listCatalogueInMarket}
          onChange={(e) => setF({ ...f, listCatalogueInMarket: e.target.checked })}
          className="mt-1 h-5 w-5 shrink-0" />
        <span>
          <span className="font-semibold">List my catalogue prices in Market.</span>{" "}
          <span className="text-[var(--dim)]">
            If approved, the priced lines in your own Connect marketplace are shown under
            your partner listing in Market, with their source and date. Leave this off and
            only your profile is listed.
          </span>
        </span>
      </label>
      <div className="sm:col-span-2">
        <ErrorLine error={error} />
        {message && <p role="status" className="mt-2 text-sm font-semibold text-[var(--success)]">{message}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="submit" disabled={save.isPending} className={primaryBtn}>
            {existing ? "Save changes" : "Send application to the founder"}
          </button>
          {existing && <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>}
        </div>
        {!existing && (
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
            Sending this does not make you a partner. The founder approves or declines
            every application, and only approved companies are listed.
          </p>
        )}
      </div>
    </form>
  );
}

/* ---------------- Partner directory ---------------- */

function PartnerDirectory({ data }: { data: Hub }) {
  const [queryText, setQueryText] = useState("");
  const [type, setType] = useState<string>("all");
  const [country, setCountry] = useState<string>("all");
  const [group, setGroup] = useState<string>("all");
  const countries = [...new Set(data.partners.map((p) => p.country).filter(Boolean))].sort();
  const visible = data.partners.filter((p) =>
    (type === "all" || p.partnerType === type) &&
    (country === "all" || p.country === country) &&
    (group === "all" || p.projectTypes.split(",").map((x) => x.trim()).includes(group)) &&
    `${p.companyName} ${p.offer} ${p.lookingFor} ${p.city} ${p.country} ${p.projectTypes}`
      .toLowerCase().includes(queryText.toLowerCase()));
  return (
    <Panel title="Partner directory"
      sub="Approved partners only, each with the Verified Partner badge. Find each other by country, project type and need — then invite a partner into one shared project, or answer their collaboration below.">
      {data.partners.length === 0 ? (
        <Empty title="No approved partners yet">
          The Partner Hub starts empty, honestly. No company is listed here until it
          applies above and the founder approves it — being a well-known name in the
          industry earns nobody a listing by association. The first approved partner
          will appear here with its profile, badge and listings.
        </Empty>
      ) : (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Search name, offer or need">
              <input aria-label="Search partners by name, offer or need" value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="e.g. steel, structural, IFC…" className={inputCls} />
            </Field>
            <Field label="Partner type">
              <select aria-label="Filter partners by type" value={type}
                onChange={(e) => setType(e.target.value)} className={inputCls}>
                <option value="all">All partner types</option>
                {PARTNER_TYPES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
            <Field label="Country">
              <select aria-label="Filter partners by country" value={country}
                onChange={(e) => setCountry(e.target.value)} className={inputCls}>
                <option value="all">All countries</option>
                {countries.map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Project type">
              <select aria-label="Filter partners by project type" value={group}
                onChange={(e) => setGroup(e.target.value)} className={inputCls}>
                <option value="all">All project types</option>
                {PROJECT_GROUPS.map((g) => <option key={g}>{g}</option>)}
              </select>
            </Field>
          </div>
          {visible.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--dim)]">
              No approved partner matches that yet. Clear a filter — or post what you
              need as a collaboration below and let partners come to you.
            </p>
          ) : (
            <ul className="mt-4 grid gap-4 md:grid-cols-2">
              {visible.map((p) => <PartnerCard key={p.id} data={data} p={p} />)}
            </ul>
          )}
        </>
      )}
    </Panel>
  );
}

function PartnerCard({ data, p }: { data: Hub; p: Partner }) {
  const canInvite = !p.mine && (data.isFounder || data.myPartner?.status === "approved");
  return (
    <li className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--accent)]">
            {typeName(p.partnerType).toUpperCase()}
          </p>
          <h3 className="mt-1 text-lg font-bold tracking-tight">{p.companyName}</h3>
          <p className="mt-1.5 flex flex-wrap gap-1.5">
            <VerifiedPartnerBadge />
            {p.mine && (
              <span className="rounded-full bg-[var(--surface-3)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--dim)]">YOUR COMPANY</span>
            )}
          </p>
          <p className="mt-1.5 text-sm text-[var(--dim)]">
            {[p.city, p.country].filter(Boolean).join(", ")}
            {p.decidedAt ? ` · partner since ${fmtDate(p.decidedAt.slice(0, 10))}` : ""}
          </p>
        </div>
        <Monogram name={p.companyName} size="lg" />
      </div>
      <p className="mt-2 text-sm leading-relaxed"><span className="font-semibold">Brings:</span> <span className="text-[var(--dim)]">{p.offer}</span></p>
      {p.lookingFor && (
        <p className="mt-1 text-sm leading-relaxed"><span className="font-semibold">Looking for:</span> <span className="text-[var(--dim)]">{p.lookingFor}</span></p>
      )}
      {p.projectTypes && (
        <p className="mt-2 flex flex-wrap gap-1.5">
          {p.projectTypes.split(",").map((x) => x.trim()).filter(Boolean).map((g) => (
            <span key={g} className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[11px] font-bold text-[var(--dim)]">{g}</span>
          ))}
        </p>
      )}
      {p.catalogue.length > 0 && (
        <div className="mt-3 rounded-md bg-[var(--surface-3)] px-3.5 py-3">
          <p className="text-xs font-semibold text-[var(--dim)]">Catalogue listed in Market</p>
          <ul className="mt-1.5 space-y-1 text-sm">
            {p.catalogue.map((x) => (
              <li key={x.id} className="flex flex-wrap justify-between gap-2">
                <span>{x.name} <span className="text-[var(--dim)]">· {x.category}</span></span>
                <span className="font-mono font-bold tabular-nums">{money(x.currency, x.price)}<span className="font-normal text-[var(--dim)]"> / {x.unit}</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {p.contactEmail && (
          <a href={`mailto:${p.contactEmail}`}
            className="inline-flex min-h-10 items-center rounded-lg border border-[var(--border)] px-3.5 text-xs font-bold">
            Email {p.contactName || "contact"}
          </a>
        )}
        {p.website && (
          <a href={p.website.startsWith("http") ? p.website : `https://${p.website}`}
            target="_blank" rel="noreferrer"
            className="inline-flex min-h-10 items-center rounded-lg border border-[var(--border)] px-3.5 text-xs font-bold">
            Website ↗
          </a>
        )}
      </div>
      {canInvite && <InvitePartner data={data} p={p} />}
      {data.isFounder && <SuspendPartner p={p} />}
    </li>
  );
}

function SuspendPartner({ p }: { p: Partner }) {
  const refresh = useHubRefresh();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const suspend = useMutation({
    mutationFn: () => api.decidePartnerApplication({ id: p.id, decision: "suspend", reason: reason.trim() }),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't suspend that partner.")),
  });
  if (message) return <p role="status" className="mt-3 text-sm font-semibold text-[var(--success)]">{message}</p>;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className="mt-3 min-h-10 px-1 text-xs font-semibold text-[var(--dim)] hover:text-[var(--danger)]">
        Suspend partnership (founder)
      </button>
    );
  }
  return (
    <div className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--danger)_40%,transparent)] px-3.5 py-3">
      <p className="text-sm font-bold">Suspend {p.companyName}?</p>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
        Listings and badge come down and partner actions stop until you reinstate it.
        Projects it was invited into are unchanged — their owners control that access.
      </p>
      <input aria-label={`Suspension reason for ${p.companyName}`} value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason the company will see" className={`${inputCls} mt-2`}
        {...FIELDS.decidePartnerApplication.reason} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={suspend.isPending} onClick={() => {
          if (!reason.trim()) { setError("Record why this partnership is suspended — the company sees the reason."); return; }
          setError(""); suspend.mutate();
        }} className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-4 text-sm font-bold text-[var(--danger-soft)] disabled:opacity-60">
          Suspend partner
        </button>
        <button type="button" onClick={() => setOpen(false)} className={ghostBtn}>Cancel</button>
      </div>
      <ErrorLine error={error} />
    </div>
  );
}

function InvitePartner({ data, p }: { data: Hub; p: Partner }) {
  const refresh = useHubRefresh();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState(data.projects[0]?.id?.toString() ?? "");
  const [accessLevel, setAccessLevel] = useState<"viewer" | "contributor" | "approver">("contributor");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ inviteCode: string | null; message: string } | null>(null);
  const invite = useMutation({
    mutationFn: () => api.invitePartnerToProject({
      partnerId: p.id, projectId: Number(projectId), accessLevel,
      message: message.trim(),
    }),
    onSuccess: (r) => { setResult(r); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't send that invitation.")),
  });
  if (result) {
    return (
      <div className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--success)_45%,transparent)] px-3.5 py-3" role="status">
        <p className="text-sm leading-relaxed">{result.message}</p>
        {result.inviteCode && (
          <p className="mt-2 text-sm">
            Single-use invitation code:{" "}
            <span className="rounded bg-[var(--surface-3)] px-2 py-1 font-mono text-base font-bold tracking-widest">
              {result.inviteCode}
            </span>
          </p>
        )}
        <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--dim)]">
          Shown once here — send it to {p.companyName} directly. It expires in 14 days
          and opens only that one project, at the access level you chose.
        </p>
      </div>
    );
  }
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${primaryBtn} mt-3`}>
        Invite into a shared project
      </button>
    );
  }
  if (data.projects.length === 0) {
    return (
      <p className="mt-3 rounded-md bg-[var(--surface-3)] px-3.5 py-3 text-sm leading-relaxed text-[var(--dim)]">
        Create a project first — joint work with {p.companyName} happens inside one
        shared project you own, never across your whole workspace.
      </p>
    );
  }
  return (
    <form className="mt-3 space-y-2.5 rounded-md bg-[var(--surface-3)] px-3.5 py-3" onSubmit={(e) => {
      e.preventDefault();
      if (!projectId) { setError("Choose the project to invite them into."); return; }
      setError(""); invite.mutate();
    }}>
      <p className="text-sm font-bold">Invite {p.companyName} into one shared project</p>
      <Field label="Project">
        <select aria-label={`Project to invite ${p.companyName} into`} value={projectId}
          onChange={(e) => setProjectId(e.target.value)} className={inputCls}>
          {data.projects.map((x) => (
            <option key={x.id} value={x.id}>{x.name}{x.country ? ` · ${x.country}` : ""}</option>
          ))}
        </select>
      </Field>
      <Field label="Access level on that project">
        <select aria-label="Partner access level" value={accessLevel}
          onChange={(e) => setAccessLevel(e.target.value as typeof accessLevel)} className={inputCls}>
          <option value="viewer">Viewer — can see the project, cannot change it</option>
          <option value="contributor">Contributor — can work in the project</option>
          <option value="approver">Approver — can review and decide, not author</option>
        </select>
      </Field>
      <Field label="Message (optional)">
        <input value={message} onChange={(e) => setMessage(e.target.value)}
          placeholder="What you want to work on together…" className={inputCls}
          {...FIELDS.invitePartnerToProject.message} />
      </Field>
      <p className="text-[13px] leading-relaxed text-[var(--dim)]">
        They claim this one project with a single-use code, signed in with their
        partner account. No other project, directory or billing opens.
      </p>
      <ErrorLine error={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={invite.isPending} className={primaryBtn}>
          Send invitation
        </button>
        <button type="button" onClick={() => setOpen(false)} className={ghostBtn}>Cancel</button>
      </div>
    </form>
  );
}

/* ---------------- Collaboration board ---------------- */

function CollaborationBoard({ data }: { data: Hub }) {
  const approved = data.myPartner?.status === "approved";
  const [posting, setPosting] = useState(false);
  return (
    <Panel title="Partner collaborations"
      sub="Partners partnering with each other: post what you need or offer — a structural firm for a bridge, steel supply in a city, a technology integration — and other approved partners answer. Accepting an answer opens nothing by itself; joint work starts with an invitation into one shared project.">
      {approved ? (
        <div className="mt-3">
          {!posting ? (
            <button type="button" onClick={() => setPosting(true)} className={primaryBtn}>
              Post a collaboration
            </button>
          ) : (
            <CollaborationForm data={data} onDone={() => setPosting(false)} />
          )}
        </div>
      ) : (
        <p className="mt-3 rounded-md bg-[var(--surface-3)] px-3.5 py-3 text-sm leading-relaxed text-[var(--dim)]">
          {data.isFounder
            ? "Approved partners post and answer collaborations here. As founder you can close any collaboration as moderation."
            : data.myPartner?.status === "pending"
              ? "Once the founder approves your partnership, you can post collaborations and answer other partners here."
              : "Approved partners post and answer collaborations here. Apply to partner above to join the board."}
        </p>
      )}
      {data.collaborations.length === 0 ? (
        <Empty title="No collaborations posted yet">
          The board is empty until an approved partner posts the first one — what they
          need, where, and for what kind of project.
        </Empty>
      ) : (
        <ul className="mt-4 space-y-3">
          {data.collaborations.map((c) => (
            <CollaborationCard key={c.id} data={data} c={c} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function CollaborationForm({ data, onDone }: { data: Hub; onDone: () => void }) {
  const refresh = useHubRefresh();
  const mine = data.myPartner;
  const [f, setF] = useState({
    title: "", body: "",
    country: mine?.country ?? "", countryCode: mine?.countryCode ?? "",
    city: mine?.city ?? "", projectType: "",
    seekingType: "any" as "any" | PartnerType,
  });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const post = useMutation({
    mutationFn: () => api.postPartnerCollaboration({ ...f, title: f.title.trim(), body: f.body.trim() }),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); onDone(); },
    onError: (e) => setError(errMsg(e, "Couldn't post the collaboration.")),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF({ ...f, [k]: e.target.value });
  return (
    <form className="grid gap-3 rounded-md bg-[var(--surface-3)] px-4 py-4 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault();
      if (f.title.trim().length < 3) { setError("Give the collaboration a clear title."); return; }
      if (f.body.trim().length < 10) { setError("Say what you need or offer, in a sentence or two."); return; }
      setError(""); post.mutate();
    }}>
      <Field label="Title" className="sm:col-span-2">
        <input value={f.title} onChange={set("title")}
          placeholder="e.g. Structural firm needed for a bridge in Kenya"
          className={inputCls} {...FIELDS.postPartnerCollaboration.title} />
      </Field>
      <Field label="What you need or offer" className="sm:col-span-2">
        <textarea value={f.body} onChange={set("body")} rows={3}
          placeholder="Scope, timing, what a good partner brings…"
          className={inputCls} {...FIELDS.postPartnerCollaboration.body} />
      </Field>
      <Field label="Country">
        <select aria-label="Collaboration country" value={f.countryCode || f.country}
          onChange={(e) => {
            const c = COUNTRIES.find((x) => x.code === e.target.value);
            setF({ ...f, country: c?.name ?? "", countryCode: c?.code ?? "" });
          }} className={inputCls}>
          <option value="">Any country</option>
          {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </select>
      </Field>
      <Field label="City / region">
        <input value={f.city} onChange={set("city")} className={inputCls}
          {...FIELDS.postPartnerCollaboration.city} />
      </Field>
      <Field label="Project type">
        <select aria-label="Collaboration project type" value={f.projectType}
          onChange={set("projectType")} className={inputCls}>
          <option value="">Any project type</option>
          {PROJECT_TYPE_OPTIONS.map((x) => <option key={x.value} value={x.value}>{x.value}</option>)}
        </select>
      </Field>
      <Field label="Partner type sought">
        <select aria-label="Partner type sought" value={f.seekingType}
          onChange={(e) => setF({ ...f, seekingType: e.target.value as typeof f.seekingType })}
          className={inputCls}>
          <option value="any">Any partner type</option>
          {PARTNER_TYPES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <ErrorLine error={error} />
        {message && <p role="status" className="mt-2 text-sm font-semibold text-[var(--success)]">{message}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="submit" disabled={post.isPending} className={primaryBtn}>Post collaboration</button>
          <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
        </div>
      </div>
    </form>
  );
}

function CollaborationCard({ data, c }: { data: Hub; c: Collaboration }) {
  const refresh = useHubRefresh();
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const approved = data.myPartner?.status === "approved";
  const myType = data.myPartner?.partnerType;
  const canAnswer = approved && !c.mine && c.status === "open" &&
    c.poster.status === "approved" &&
    (c.seekingType === "any" || c.seekingType === myType);
  const respond = useMutation({
    mutationFn: () => api.respondToPartnerCollaboration({
      collaborationId: c.id, message: answer.trim(),
    }),
    onSuccess: (r) => { setMessage(r.message); setError(""); setAnswer(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't send that answer.")),
  });
  const setStatus = useMutation({
    mutationFn: (status: "open" | "closed") =>
      api.setPartnerCollaborationStatus({ id: c.id, status }),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't change that collaboration.")),
  });
  const decide = useMutation({
    mutationFn: (v: { responseId: number; decision: "accept" | "decline" }) =>
      api.decidePartnerCollaborationResponse(v),
    onSuccess: (r) => { setMessage(r.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that decision.")),
  });
  return (
    <li className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="flex flex-wrap items-start gap-3">
        <Monogram name={c.poster.companyName} />
        <div className="min-w-48 flex-1">
          <h3 className="font-bold leading-snug tracking-tight">{c.title}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-[var(--dim)]">
            <span className="font-semibold text-[var(--text)]">{c.poster.companyName}</span>
            {c.poster.status === "approved" && <VerifiedPartnerBadge />}
            <span>{typeName(c.poster.partnerType)}</span>
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {[c.city, c.country].filter(Boolean).join(", ") || "Any country"}
            {c.projectType ? ` · ${c.projectType}` : " · any project type"}
            {c.seekingType !== "any" ? ` · seeking ${typeName(c.seekingType).toLowerCase()}` : ""}
            {` · posted ${fmtDate(c.createdAt.slice(0, 10))}`}
            {` · ${c.responseCount} answer${c.responseCount === 1 ? "" : "s"}`}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${c.status === "open"
          ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]"
          : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>
          {c.status.toUpperCase()}
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{c.body}</p>
      {c.poster.status !== "approved" && (
        <p className="mt-1.5 text-[13px] font-semibold text-[var(--warning-text)]">
          The posting partner is no longer approved, so answers are paused.
        </p>
      )}

      {c.responses.length > 0 && (
        <ul className="mt-3 space-y-2">
          {c.responses.map((r) => (
            <li key={r.id} className="rounded-md bg-[var(--surface-3)] px-3.5 py-3">
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-bold">{r.partner.companyName}</span>
                <span className="text-[var(--dim)]">
                  {typeName(r.partner.partnerType)}
                  {[r.partner.city, r.partner.country].filter(Boolean).length
                    ? ` · ${[r.partner.city, r.partner.country].filter(Boolean).join(", ")}` : ""}
                </span>
                <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${r.status === "accepted"
                  ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]"
                  : r.status === "declined" || r.status === "withdrawn"
                    ? "bg-[var(--surface)] text-[var(--dim)]"
                    : "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"}`}>
                  {r.status.toUpperCase()}
                </span>
                {r.mine && <span className="text-xs font-bold text-[var(--dim)]">YOUR ANSWER</span>}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{r.message}</p>
              {c.mine && r.status === "interested" && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" disabled={decide.isPending}
                    onClick={() => decide.mutate({ responseId: r.id, decision: "accept" })}
                    className="min-h-10 rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
                    Accept answer
                  </button>
                  <button type="button" disabled={decide.isPending}
                    onClick={() => decide.mutate({ responseId: r.id, decision: "decline" })}
                    className="min-h-10 rounded-md border border-[var(--border-strong)] px-4 text-sm font-bold disabled:opacity-60">
                    Decline
                  </button>
                  {r.partner.contactEmail && (
                    <a href={`mailto:${r.partner.contactEmail}`}
                      className="inline-flex min-h-10 items-center rounded-md border border-[var(--border)] px-3.5 text-xs font-bold">
                      Email them
                    </a>
                  )}
                </div>
              )}
              {c.mine && r.status === "accepted" && (
                <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--dim)]">
                  Accepted. Invite {r.partner.companyName} into a shared project from
                  their card in the partner directory above when you are ready to work together.
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {canAnswer && (
        <form className="mt-3" onSubmit={(e) => {
          e.preventDefault();
          if (answer.trim().length < 3) {
            setError("Write a short answer — what you can bring to this collaboration.");
            return;
          }
          setError(""); respond.mutate();
        }}>
          <Field label={`Answer ${c.poster.companyName}`}>
            <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} rows={2}
              placeholder="What your company can bring to this…"
              className={inputCls} {...FIELDS.respondToPartnerCollaboration.message} />
          </Field>
          <button type="submit" disabled={respond.isPending} className={`${primaryBtn} mt-2`}>
            Send answer
          </button>
        </form>
      )}
      {approved && !c.mine && c.status === "open" && c.seekingType !== "any" &&
        c.seekingType !== myType && (
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
            This collaboration is seeking a {typeName(c.seekingType).toLowerCase()},
            so your company cannot answer this one.
          </p>
        )}
      <div className="mt-3 flex flex-wrap gap-2">
        {c.mine && c.status === "open" && (
          <button type="button" disabled={setStatus.isPending}
            onClick={() => setStatus.mutate("closed")} className={ghostBtn}>
            Close collaboration
          </button>
        )}
        {c.mine && c.status === "closed" && approved && (
          <button type="button" disabled={setStatus.isPending}
            onClick={() => setStatus.mutate("open")} className={ghostBtn}>
            Reopen collaboration
          </button>
        )}
        {data.isFounder && c.status === "open" && (
          <button type="button" disabled={setStatus.isPending}
            onClick={() => setStatus.mutate("closed")}
            className="min-h-11 px-2 text-sm font-semibold text-[var(--dim)] hover:text-[var(--danger)]">
            Close (founder moderation)
          </button>
        )}
      </div>
      {message && <p role="status" className="mt-2 text-sm font-semibold text-[var(--success)]">{message}</p>}
      <ErrorLine error={error} />
    </li>
  );
}

/* ---------------- Market listings ---------------- */

/**
 * Approved partners as listed in Market: profile, badge and — only
 * where the partner opted in — their own catalogue prices with source
 * and date. Empty until the founder approves the first partner.
 */
export function PartnerMarketListings({ onOpenConnect }: { onOpenConnect?: () => void }) {
  const hub = useQuery({ queryKey: ["partner-hub"], queryFn: () => api.getPartnerHub({}) });
  const partners = hub.data?.partners ?? [];
  return (
    <Panel title="Verified Partners in Market"
      sub="Companies the founder has approved as ARCHSPHERE partners. Catalogue prices appear only where a partner chose to list its own priced lines, always with source and date — partnership itself moves no money; payments go through Billing.">
      {hub.isPending && <p className="mt-3 text-sm text-[var(--dim)]" role="status">Reading partner listings…</p>}
      {hub.isError && <ErrorLine error={errMsg(hub.error, "Partner listings couldn't load.")} />}
      {hub.data && partners.length === 0 && (
        <Empty title="No approved partners listed yet">
          Nobody is listed as a partner until they apply in Connect and the founder
          approves them. The first approved supplier, firm, technology or academic
          partner will appear here.
          {onOpenConnect && (
            <> <button type="button" onClick={onOpenConnect}
              className="font-bold text-[var(--accent-soft)] underline">
              Open the Partner Hub in Connect
            </button></>
          )}
        </Empty>
      )}
      {partners.length > 0 && (
        <ul className="mt-3 grid gap-3 md:grid-cols-2">
          {partners.map((p) => (
            <li key={p.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="flex flex-wrap items-start gap-3">
                <Monogram name={p.companyName} />
                <div className="min-w-40 flex-1">
                  <p className="font-bold leading-snug">{p.companyName}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-1.5">
                    <VerifiedPartnerBadge />
                    <span className="text-xs font-semibold text-[var(--dim)]">
                      {typeName(p.partnerType)} · {[p.city, p.country].filter(Boolean).join(", ")}
                    </span>
                  </p>
                </div>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{p.offer}</p>
              {p.catalogue.length > 0 ? (
                <ul className="mt-2.5 space-y-1.5 text-sm">
                  {p.catalogue.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--border)] pt-1.5">
                      <span>{x.name} <span className="text-[var(--dim)]">· {x.category}</span>
                        <span className="block text-xs text-[var(--dim)]">
                          Source: {x.source || "not recorded"}
                          {x.sourceDate ? ` · priced ${fmtDate(x.sourceDate)}` : ""}
                        </span>
                      </span>
                      <span className="font-mono font-bold tabular-nums">
                        {money(x.currency, x.price)}<span className="font-normal text-[var(--dim)]"> / {x.unit}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
                  No catalogue prices listed by this partner.
                </p>
              )}
              {onOpenConnect && (
                <button type="button" onClick={onOpenConnect}
                  className="mt-3 min-h-10 rounded-md border border-[var(--border)] px-3.5 text-xs font-bold">
                  Partner profile in Connect
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
