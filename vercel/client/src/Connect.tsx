import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { CURRENCIES, DIRECTORY_KINDS, DIVISIONS, PRODUCT_CATEGORIES, TEAM_ROLES, UNITS, compactMoney, fmtDate, money, placeLabel } from "./data";
import type { Detail } from "./analysis";
import { DeleteBtn, Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { DivisionHeader } from "./DivisionHeader";
import { DivisionGuide } from "./Guidance";
import { Monogram, SegmentedTabs, VerificationBadge, jumpTo } from "./DivisionChrome";
import { PartnerHub } from "./PartnerHub";
import { SupplierContactButtons, SupplierMessagesPanel, type SupplierContact } from "./SupplierContact";
import { ClientReviewPanel } from "./Experience";
import { CollaborationPanel } from "./Coordination";

type ConnectData = ApiResponse<typeof api, "getConnect">;
type Entry = ConnectData["directory"][number];
type Product = ConnectData["products"][number];
type Kind = Entry["kind"];

const kindName = (k: string) => DIRECTORY_KINDS.find((d) => d.id === k)?.name ?? k;

/* ================= Global Connect page ================= */

export function ConnectPage({ onOpenProject, onBilling, initialTab }: { onOpenProject: (id: number) => void; onBilling?: () => void; initialTab?: "partners" }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["connect"], queryFn: () => api.getConnect({}) });
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["connect"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };
  const [tab, setTab] = useState<"directory" | "marketplace" | "partners">(initialTab ?? "directory");
  const hub = useQuery({ queryKey: ["partner-hub"], queryFn: () => api.getPartnerHub({}) });
  const data = query.data;

  return (
    <main className="mx-auto max-w-6xl px-3 pb-20 pt-3 sm:px-4">
      <DivisionHeader divisionId="connect" title="Your firms, suppliers, prices and partners"
        tagline="The people and businesses of the built environment — directory, marketplace and the Partner Hub, plugged into your projects." />
      <div className="mt-3">
        <DivisionGuide divisionId="connect" context="standalone" />
      </div>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
        Suppliers, manufacturers, contractors and professionals, with listing tiers and
        verification status — plus the Partner Hub, where companies partner with
        ARCHSPHERE and with each other after founder approval. Featured placements are
        labelled and never certify quality or reliability; quotation requests and
        ordinary enquiries are free.
      </p>
      <details className="explain">
        <summary>How Connect plugs into projects</summary>
        <p className="max-w-2xl pb-1 text-sm leading-relaxed text-[var(--dim)]">
          A supplier becomes a procurement order, a priced material becomes a BOQ line,
          and completed transactions record their commission transparently.
        </p>
      </details>

      <div className="mt-5">
        <SupplierMessagesPanel />
      </div>

      <div className="mt-5">
        <SegmentedTabs label="Connect sections" active={tab}
          tabs={[
            { id: "directory", label: "Directory", badge: data ? String(data.directory.length) : undefined },
            { id: "marketplace", label: "Marketplace", badge: data ? String(data.products.length) : undefined },
            { id: "partners", label: "Partner Hub", badge: hub.data
              ? hub.data.isFounder && hub.data.pendingCount > 0
                ? `${hub.data.pendingCount} to decide`
                : String(hub.data.partners.length)
              : undefined },
          ]}
          onPick={(id) => setTab(id as typeof tab)} />
      </div>

      {tab !== "partners" && query.isPending && <p className="mt-10 text-[var(--dim)]">Loading Connect…</p>}
      {tab !== "partners" && query.isError && (
        <div className="app-panel mt-10 px-5 py-6" role="alert">
          <p className="font-bold">Couldn't load Connect.</p>
          <p className="mt-1 text-sm text-[var(--dim)]">The connection or server didn't answer. Nothing was changed.</p>
          <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}
            className="mt-4 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
            {query.isFetching ? "Retrying…" : "Retry"}
          </button>
        </div>
      )}
      {tab === "partners" && <PartnerHub onBilling={onBilling} />}
      {data && tab === "directory" && <Directory data={data} invalidate={invalidate} onBilling={onBilling} />}
      {data && tab === "marketplace" && <Marketplace data={data} invalidate={invalidate} onOpenProject={onOpenProject} />}
    </main>
  );
}

function Directory({ data, invalidate, onBilling }: { data: ConnectData; invalidate: () => void; onBilling?: () => void }) {
  const [queryText, setQueryText] = useState("");
  const [kind, setKind] = useState<string>("all");
  const [editing, setEditing] = useState<Entry | "new" | null>(null);
  const remove = useMutation({ mutationFn: (id: number) => api.deleteDirectoryEntry({ id }), onSettled: invalidate });

  const visible = data.directory.filter((d) =>
    (kind === "all" || d.kind === kind) &&
    `${d.name} ${d.discipline} ${d.location} ${d.country} ${d.notes} ${d.categories} ${d.serviceArea} ${d.services} ${d.qualifications} ${d.listingTier} ${d.verificationStatus}`.toLowerCase().includes(queryText.toLowerCase()));

  return (
    <div className="mt-7 space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search the directory" value={queryText} onChange={(e) => setQueryText(e.target.value)}
          placeholder="Search by name, discipline or place…" className={`${inputCls} min-w-52 flex-1`} />
        <button type="button" onClick={() => setEditing("new")} className={primaryBtn}>+ Add to directory</button>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by kind">
        {[{ id: "all", name: "Everyone" }, ...DIRECTORY_KINDS].map((k) => (
          <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}
            className={`min-h-9 rounded-full px-3.5 text-xs font-bold ${kind === k.id ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
            {k.name}{k.id !== "all" ? `s ${data.directory.filter((d) => d.kind === k.id).length}` : ""}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[var(--accent)]/[0.06] px-4 py-3">
        <p className="min-w-56 flex-1 text-sm leading-relaxed text-[var(--dim)]">
          <span className="font-bold text-[var(--text)]">Supplier listings:</span> Basic free ·
          Professional ₦10,000/month · Premium ₦30,000/month · annual −15%.
          A paid tier applies to a directory entry only after payment is confirmed in Billing.
        </p>
        {onBilling && <button type="button" onClick={onBilling} className={ghostBtn}>Supplier plans in Billing</button>}
      </div>
      {data.canVerifyDirectory
        ? <DirectoryVerificationQueue invalidate={invalidate} isFounder={data.isFounder} />
        : (
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm leading-relaxed text-[var(--dim)]">
            <span className="font-bold text-[var(--text)]">How verification works:</span> an entry's
            owner can never verify or feature their own entry. Verification is done by the founder,
            or by an independent verifier the founder appoints in the founder organisation
            (Organisation admin or Project lead) — with the verifier's name, date and reason recorded
            on the entry. Featured placement additionally needs an active Premium Supplier listing
            and a verified entry. Set an entry to “pending” to ask for verification.
          </p>
        )}
      {(() => {
        const seen = new Map<string, Entry>();
        const duplicates: Entry[] = [];
        for (const d of data.directory) {
          const key = d.name.trim().toLowerCase();
          if (seen.has(key)) duplicates.push(d); else seen.set(key, d);
        }
        const triage = [
          ...data.directory.filter((d) => d.verificationStatus === "pending")
            .map((d) => ({ d, why: "Awaiting verification — accept by completing verification, or decline back to unverified" })),
          ...duplicates.map((d) => ({ d, why: "Possible duplicate of an earlier entry with the same name" })),
          ...data.directory.filter((d) => !d.location && !d.country)
            .map((d) => ({ d, why: "No location recorded — a supplier without a place can't be priced for delivery" })),
        ];
        if (!triage.length) return null;
        return (
          <section className="app-panel" aria-label="Triage inbox">
            <div className="app-panel-head px-4 py-3">
              <p className="text-xs font-semibold text-[var(--accent-soft)]">Triage inbox</p>
              <h3 className="text-[15px] font-bold tracking-tight">{triage.length} item{triage.length === 1 ? "" : "s"} to decide before they enter a workflow</h3>
              <p className="text-xs text-[var(--dim)]">Accept into the directory properly, decline it, or mark it a duplicate — nothing drifts in undecided.</p>
            </div>
            <ul className="divide-y divide-[var(--border)]">
              {triage.slice(0, 10).map(({ d, why }, i) => (
                <li key={`${d.id}-${i}`} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <Monogram name={d.name} />
                  <div className="min-w-40 flex-1">
                    <p className="font-bold leading-snug">{d.name} <VerificationBadge status={d.verificationStatus} /></p>
                    <p className="text-[13px] leading-relaxed text-[var(--dim)]">{why}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => setEditing(d)}
                      className="min-h-10 rounded-md bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--on-accent)]">
                      Accept — complete entry
                    </button>
                    <button type="button" onClick={() => remove.mutate(d.id)}
                      className="min-h-10 rounded-md border border-[var(--border-strong)] px-3.5 text-xs font-bold hover:border-[var(--danger)]">
                      {why.startsWith("Possible duplicate") ? "Duplicate — remove" : "Decline — remove"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })()}
      {editing && (
        <EntryForm entry={editing === "new" ? null : editing} invalidate={invalidate} onDone={() => setEditing(null)} />
      )}

      {data.directory.length === 0 && !editing ? (
        <div className="app-panel p-6 text-[var(--text)] sm:p-10">
          <h2 className="max-w-md text-2xl font-bold tracking-tight">Start with the people you already call.</h2>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-[var(--dim)]">
            Your cement supplier, the structural engineer you trust, the contractor from the last
            job. Once they're here, procurement knows them by name and their prices live in the
            marketplace next door.
          </p>
          <button type="button" onClick={() => setEditing("new")} className="mt-6 min-h-12 rounded-lg bg-[var(--accent)] px-6 font-semibold text-[var(--on-accent)]">
            Add the first entry
          </button>
        </div>
      ) : visible.length === 0 ? (
        <p className="text-[var(--dim)]">Nobody matches that. Clear the search or the filter.</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {visible.map((d) => (
            <li key={d.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--accent)]">
                    {kindName(d.kind).toUpperCase()}{d.discipline ? ` · ${d.discipline.toUpperCase()}` : ""}
                  </p>
                  <h3 className="mt-1 text-lg font-bold tracking-tight">{d.name}</h3>
                  <p className="text-sm text-[var(--dim)]">{placeLabel(d.location, d.country) || "Location not recorded"}</p>
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--accent-soft)]">
                      {d.listingTier.toUpperCase()} LISTING
                    </span>
                    <VerificationBadge status={d.verificationStatus} />
                    {d.featured && (
                      <span className="rounded-full border border-[var(--border-strong)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--dim)]">Featured listing · paid placement</span>
                    )}
                  </p>
                  {(d.categories || d.serviceArea) && (
                    <p className="mt-2 text-sm text-[var(--dim)]">
                      {[d.categories, d.serviceArea ? `Serves ${d.serviceArea}` : ""].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {d.services && <p className="mt-1.5 text-sm"><span className="font-semibold">Services:</span> <span className="text-[var(--dim)]">{d.services}</span></p>}
                  {d.qualifications && (
                    <p className="mt-1 text-sm">
                      <span className="font-semibold">Qualifications:</span>{" "}
                      <span className="text-[var(--dim)]">{d.qualifications}</span>{" "}
                      <span className="font-mono text-[11px] font-bold text-[var(--warning-text)]">
                        {d.verificationStatus === "verified" ? "VERIFIED" : "SELF-DECLARED — NOT VERIFIED"}
                      </span>
                    </p>
                  )}
                  {(d.verifiedBy || d.featuredBy || d.submittedByName) && (
                    <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--dim)]">
                      {d.verificationStatus === "verified" && d.verifiedBy
                        ? <>Verified by <span className="font-semibold text-[var(--text)]">{d.verifiedBy}</span>
                            {d.verifiedAt ? ` · ${fmtDate(d.verifiedAt.slice(0, 10))}` : ""}
                            {d.verificationReason ? ` — ${d.verificationReason}` : ""}</>
                        : d.verificationReason
                          ? <>Verification: {d.verificationReason}</>
                          : null}
                      {d.featured && d.featuredBy
                        ? <><br />Featured by {d.featuredBy}
                            {d.featuredAt ? ` · ${fmtDate(d.featuredAt.slice(0, 10))}` : ""}
                            {d.featuredReason ? ` — ${d.featuredReason}` : ""} (paid Premium placement)</>
                        : null}
                      {d.submittedByName ? <><br />Submitted by {d.submittedByName}</> : null}
                    </p>
                  )}
                  {d.portfolioUrl && (
                    <p className="mt-1 text-sm">
                      <a href={d.portfolioUrl.startsWith("http") ? d.portfolioUrl : `https://${d.portfolioUrl}`}
                        target="_blank" rel="noreferrer" className="font-semibold text-[var(--accent)] underline">
                        Portfolio / past work ↗
                      </a>
                    </p>
                  )}
                </div>
                <Monogram name={d.name} size="lg" />
              </div>
              {d.notes && <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{d.notes}</p>}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] text-[var(--dim)]">
                {d.productCount > 0 && <span>{d.productCount} PRICED LINE{d.productCount === 1 ? "" : "S"}</span>}
                {d.orderCount > 0 && <span>{d.orderCount} ORDER{d.orderCount === 1 ? "" : "S"} · {compactMoney("", d.orderValue).trim()}</span>}
                {d.phoneVisibility === "show" && d.contact && <span>{d.contact}</span>}
                {d.phoneVisibility === "hide" && d.hasContact && <span>NUMBER HIDDEN — REQUEST A CALL BACK</span>}
              </div>
              <SupplierContactButtons entry={d} />
              <div className="mt-3 flex flex-wrap gap-2">
                {d.email && (
                  <a href={`mailto:${d.email}`} className="inline-flex min-h-10 items-center rounded-lg border border-[var(--border)] px-3.5 text-xs font-bold">Email</a>
                )}
                <button type="button" onClick={() => setEditing(d)} className="min-h-10 rounded-lg border border-[var(--border)] px-3.5 text-xs font-bold">Edit</button>
                <button type="button" onClick={() => remove.mutate(d.id)} className="min-h-10 px-2 text-xs font-semibold text-[var(--dim)] hover:text-[var(--danger)]">Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Founder / independent-verifier queue (Phase 6 trust control). Only
 * rendered when the server says this actor may verify: the founder, or a
 * user the founder appointed in the founder organisation. Entries the
 * actor's own workspace submitted are shown but cannot be decided here —
 * the server refuses them too.
 */
function DirectoryVerificationQueue({ invalidate, isFounder }: { invalidate: () => void; isFounder: boolean }) {
  const qc = useQueryClient();
  const queue = useQuery({
    queryKey: ["directory-verification-queue"],
    queryFn: () => api.getDirectoryVerificationQueue({}),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["directory-verification-queue"] });
    invalidate();
  };
  const rows = queue.data?.entries ?? [];
  const pending = rows.filter((r) => r.verificationStatus !== "verified");
  return (
    <Panel
      title="Directory verification queue"
      sub={isFounder
        ? "You are the founder: verify entries other workspaces submitted, and feature verified Premium Supplier listings. Your own workspace's entries cannot be verified by you — an appointed independent verifier decides those. Every decision records verifier, date and reason, plus a billing/audit event."
        : "You are a founder-appointed independent verifier: verify entries you did not submit, and feature verified Premium Supplier listings. Every decision records verifier, date and reason, plus a billing/audit event."}
    >
      {queue.isPending && <p className="mt-3 text-sm text-[var(--dim)]" role="status">Reading the verification queue…</p>}
      {queue.isError && <ErrorLine error={errMsg(queue.error, "The queue couldn't load.")} />}
      {queue.data && rows.length === 0 && (
        <Empty title="No directory entries yet">
          Entries submitted by any workspace appear here for verification. Nothing is verified
          automatically, and an owner can never verify their own entry.
        </Empty>
      )}
      {queue.data && rows.length > 0 && (
        <>
          <p className="mt-3 text-xs font-semibold text-[var(--dim)]">
            {pending.length} AWAITING VERIFICATION · {rows.length - pending.length} VERIFIED · {rows.filter((r) => r.featured).length} FEATURED
          </p>
          <ul className="mt-3 space-y-2">
            {rows.map((r) => <VerificationRow key={r.id} r={r} refresh={refresh} />)}
          </ul>
        </>
      )}
    </Panel>
  );
}

type QueueEntry = ApiResponse<typeof api, "getDirectoryVerificationQueue">["entries"][number];

function VerificationRow({ r, refresh }: { r: QueueEntry; refresh: () => void }) {
  const [verifier, setVerifier] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const decide = useMutation({
    mutationFn: (decision: "verify" | "reject" | "unverify" | "feature" | "unfeature") =>
      api.verifyDirectoryEntry({ id: r.id, decision, verifierName: verifier.trim(), reason: reason.trim() }),
    onSuccess: (res) => { setMessage(res.message); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that decision.")),
  });
  const act = (decision: "verify" | "reject" | "unverify" | "feature" | "unfeature") => {
    if (!verifier.trim()) { setError("Name the verifier — an unnamed check is not verification."); return; }
    if (!reason.trim()) { setError("Record the reason — what was checked."); return; }
    setError(""); decide.mutate(decision);
  };
  return (
    <li className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 grow basis-full font-bold leading-snug sm:basis-0">
          {r.name}
          <span className="font-normal text-[var(--dim)]"> · {kindName(r.kind)}
            {r.discipline ? ` · ${r.discipline}` : ""}
            {placeLabel(r.location, r.country) ? ` · ${placeLabel(r.location, r.country)}` : ""}
          </span>
        </p>
        <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--accent-soft)]">
          {r.listingTier.toUpperCase()} LISTING
        </span>
        <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${r.verificationStatus === "verified" ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]" : "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"}`}>
          {r.verificationStatus.toUpperCase()}
        </span>
        {r.featured && (
          <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] px-2.5 py-1 font-mono text-[11px] font-bold text-[var(--accent-soft)]">Featured — paid placement</span>
        )}
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
        Submitted by {r.submittedByName || "the owning workspace"}
        {r.email ? ` · ${r.email}` : ""}{r.contact ? ` · ${r.contact}` : ""}
        {r.qualifications ? <><br />Qualifications (self-declared until verified): {r.qualifications}</> : null}
        {r.verifiedBy ? <><br />Last decision by {r.verifiedBy}
          {r.verifiedAt ? ` · ${fmtDate(r.verifiedAt.slice(0, 10))}` : ""}
          {r.verificationReason ? ` — ${r.verificationReason}` : ""}</> : null}
        {r.featuredBy ? <><br />Featured decision by {r.featuredBy}
          {r.featuredAt ? ` · ${fmtDate(r.featuredAt.slice(0, 10))}` : ""}
          {r.featuredReason ? ` — ${r.featuredReason}` : ""}</> : null}
      </p>
      {r.ownSubmission ? (
        <p className="mt-2 text-sm leading-relaxed text-[var(--warning-text)]">
          Submitted by your own workspace — you cannot verify or feature it.
          {r.verificationStatus !== "verified"
            ? " An appointed independent verifier must decide this entry."
            : ""}
        </p>
      ) : (
        <>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <input aria-label={`Verifier name for ${r.name}`} value={verifier}
              onChange={(e) => setVerifier(e.target.value)}
              placeholder="Verifier name (not the submitter)" className={inputCls}
              {...FIELDS.verifyDirectoryEntry.verifierName} />
            <input aria-label={`Verification reason for ${r.name}`} value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="What was checked (documents seen, called, visited…)" className={inputCls}
              {...FIELDS.verifyDirectoryEntry.reason} />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {r.verificationStatus !== "verified" && (
              <button type="button" disabled={decide.isPending} onClick={() => act("verify")}
                className="min-h-11 rounded-md bg-[color-mix(in_srgb,var(--success)_85%,transparent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
                Verify entry
              </button>
            )}
            {r.verificationStatus === "verified" && !r.featured && (
              <button type="button" disabled={decide.isPending} onClick={() => act("feature")} className={primaryBtn}>
                Feature (Premium only)
              </button>
            )}
            {r.featured && (
              <button type="button" disabled={decide.isPending} onClick={() => act("unfeature")} className={ghostBtn}>
                Remove featured
              </button>
            )}
            {r.verificationStatus === "verified" && (
              <button type="button" disabled={decide.isPending} onClick={() => act("unverify")} className={ghostBtn}>
                Return to pending
              </button>
            )}
            {r.verificationStatus !== "verified" && (
              <button type="button" disabled={decide.isPending} onClick={() => act("reject")}
                className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-4 text-sm font-bold text-[var(--danger-soft)] disabled:opacity-60">
                Reject verification
              </button>
            )}
          </div>
        </>
      )}
      {message && <p role="status" className="mt-2 text-sm text-[var(--success)]">{message}</p>}
      <ErrorLine error={error} />
    </li>
  );
}

function EntryForm({ entry, invalidate, onDone }: { entry: Entry | null; invalidate: () => void; onDone: () => void }) {
  const [f, setF] = useState({
    kind: (entry?.kind ?? "supplier") as Kind, name: entry?.name ?? "",
    discipline: entry?.discipline ?? "", location: entry?.location ?? "",
    country: entry?.country ?? "", contact: entry?.contact ?? "",
    email: entry?.email ?? "", notes: entry?.notes ?? "",
    phoneVisibility: entry?.phoneVisibility ?? "show",
    contactPreference: entry?.contactPreference ?? "message_or_call",
    categories: entry?.categories ?? "", serviceArea: entry?.serviceArea ?? "",
    services: entry?.services ?? "", qualifications: entry?.qualifications ?? "",
    portfolioUrl: entry?.portfolioUrl ?? "",
    verificationStatus: entry?.verificationStatus ?? "unverified",
    featured: entry?.featured ?? false, countryCode: entry?.countryCode ?? "",
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveDirectoryEntry({ id: entry?.id ?? null, ...f, name: f.name.trim() }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the entry.")),
    onSettled: invalidate,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Panel title={entry ? `Edit ${entry.name}` : "Add to the directory"}>
      <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
        e.preventDefault();
        if (!f.name.trim()) { setError("A name is the one thing this needs."); return; }
        save.mutate();
      }}>
        <Field label="Kind">
          <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Kind })} className={inputCls}>
            {DIRECTORY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
          </select>
        </Field>
        <Field label="Name"><input value={f.name} onChange={set("name")} placeholder="Firm / supplier name" className={inputCls} {...FIELDS.saveDirectoryEntry.name} /></Field>
        <Field label="Discipline / what they do"><input value={f.discipline} onChange={set("discipline")} placeholder="Cement, blocks, aggregates" className={inputCls} {...FIELDS.saveDirectoryEntry.discipline} /></Field>
        <Field label="Location"><input value={f.location} onChange={set("location")} placeholder="City / region" className={inputCls} {...FIELDS.saveDirectoryEntry.location} /></Field>
        <Field label="Country"><input value={f.country} onChange={set("country")} className={inputCls} {...FIELDS.saveDirectoryEntry.country} /></Field>
        <Field label="Phone / WhatsApp">
          <input value={f.contact} onChange={set("contact")}
            placeholder={entry?.phoneVisibility === "hide" && entry?.hasContact
              ? "Hidden number on record — leave blank to keep it, or type a new one"
              : "International format, e.g. +49…"}
            className={inputCls} {...FIELDS.saveDirectoryEntry.contact} />
        </Field>
        <Field label="Email"><input value={f.email} onChange={set("email")} className={inputCls} {...FIELDS.saveDirectoryEntry.email} /></Field>
        <Field label="Phone number: show it, or hide it?">
          <select value={f.phoneVisibility} onChange={(e) => setF({ ...f, phoneVisibility: e.target.value as "show" | "hide" })} className={inputCls}>
            <option value="show">Show my number — buyers tap Call and dial directly</option>
            <option value="hide">Hide my number — buyers ask for a call back instead</option>
          </select>
        </Field>
        <Field label="How do you prefer to be reached?">
          <select value={f.contactPreference} onChange={(e) => setF({ ...f, contactPreference: e.target.value as typeof f.contactPreference })} className={inputCls}>
            <option value="message_or_call">Message or call — either is fine</option>
            <option value="message_only">Messages only — no calls</option>
            <option value="call_only">Calls only — no messages</option>
          </select>
        </Field>
        <p className="text-[13px] leading-relaxed text-[var(--dim)] sm:col-span-2">
          Call is tap-to-call on the buyer's phone — there is no voice calling inside ARCHSPHERE.
          A hidden number is never shown to a buyer: they leave their own number and the supplier calls them back.
        </p>
        <Field label="Categories"><input value={f.categories} onChange={set("categories")} placeholder="Cement, steel, roofing, equipment rental…" className={inputCls} {...FIELDS.saveDirectoryEntry.categories} /></Field>
        <Field label="Service area"><input value={f.serviceArea} onChange={set("serviceArea")} placeholder="Cities / regions served" className={inputCls} {...FIELDS.saveDirectoryEntry.serviceArea} /></Field>
        <Field label="Services offered"><input value={f.services} onChange={set("services")} placeholder="Structural design, site supervision, BOQ preparation…" className={inputCls} {...FIELDS.saveDirectoryEntry.services} /></Field>
        <Field label="Qualifications (self-declared until verified)"><input value={f.qualifications} onChange={set("qualifications")} placeholder="BSc, MNIA, COREN reg. no.…" className={inputCls} {...FIELDS.saveDirectoryEntry.qualifications} /></Field>
        <Field label="Portfolio URL"><input value={f.portfolioUrl} onChange={set("portfolioUrl")} placeholder="Website or portfolio link" className={inputCls} {...FIELDS.saveDirectoryEntry.portfolioUrl} /></Field>
        {/* Trust control (Phase 1): verification and featured placement
            are never self-granted — a new entry starts unverified and
            unfeatured, and an already-verified/featured entry keeps its
            stored status (the server ignores these fields on edit). */}
        {entry?.verificationStatus === "verified" ? (
          <p className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm">
            <span className="font-bold">Verification status: Verified</span>
            <span className="block text-[13px] leading-relaxed text-[var(--dim)]">Set by {entry.verifiedBy || "independent verification"}{entry.verifiedAt ? ` · ${fmtDate(entry.verifiedAt.slice(0, 10))}` : ""}. It cannot be changed here — and changing the name, kind or email returns the entry to pending for re-verification.</span>
          </p>
        ) : (
          <Field label="Verification status">
            <select aria-label="Verification status" value={f.verificationStatus}
              onChange={(e) => setF({ ...f, verificationStatus: e.target.value as typeof f.verificationStatus })} className={inputCls}>
              <option value="unverified">Unverified</option>
              <option value="pending">Pending verification</option>
            </select>
          </Field>
        )}
        {entry?.featured ? (
          <p className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-sm">
            <span className="font-bold">Featured placement</span>
            <span className="block text-[13px] leading-relaxed text-[var(--dim)]">Set by {entry.featuredBy || "the founder / independent verifier"} for a verified Premium listing (always labelled as paid promotion). It cannot be changed here.</span>
          </p>
        ) : null}
        <Field label="Notes"><input value={f.notes} onChange={set("notes")} placeholder="Lead time, contact person…" className={inputCls} {...FIELDS.saveDirectoryEntry.notes} /></Field>
        <p className="text-[13px] leading-relaxed text-[var(--dim)] sm:col-span-2">
          Listing tier is not self-granted here: Basic is free, and Professional/Premium apply through
          Billing after payment confirmation. Verification and featured placement are never self-granted
          either — they come from independent verification or a founder action.
        </p>
        <div className="sm:col-span-2">
          <ErrorLine error={error} />
          <div className="mt-2 flex gap-2">
            <button type="submit" disabled={save.isPending} className={primaryBtn}>{entry ? "Save changes" : "Add entry"}</button>
            <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
          </div>
        </div>
      </form>
    </Panel>
  );
}

function Marketplace({ data, invalidate, onOpenProject }: {
  data: ConnectData; invalidate: () => void; onOpenProject: (id: number) => void;
}) {
  const [queryText, setQueryText] = useState("");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<"recent" | "price">("recent");
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const remove = useMutation({ mutationFn: (id: number) => api.deleteProduct({ id }), onSettled: invalidate });

  const visible = data.products
    .filter((x) => (category === "all" || x.category === category) &&
      `${x.name} ${x.category} ${x.supplierName} ${x.notes} ${x.brand} ${x.specification}`.toLowerCase().includes(queryText.toLowerCase()))
    .sort((a, b) => (sort === "price" ? a.price - b.price : b.id - a.id));
  const categories = [...new Set(data.products.map((x) => x.category))];

  return (
    <div className="mt-7 space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search the marketplace" value={queryText} onChange={(e) => setQueryText(e.target.value)}
          placeholder="Search materials, suppliers…" className={`${inputCls} min-w-52 flex-1`} />
        <select aria-label="Sort products" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}
          className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
          <option value="recent">Newest first</option>
          <option value="price">Lowest price</option>
        </select>
        <button type="button" onClick={() => setEditing("new")} className={primaryBtn}>+ Record a price</button>
      </div>
      {categories.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
          {["all", ...categories].map((c) => (
            <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}
              className={`min-h-9 rounded-full px-3.5 text-xs font-bold ${category === c ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {c === "all" ? "Everything" : c}
            </button>
          ))}
        </div>
      )}

      {editing && (
        <ProductForm product={editing === "new" ? null : editing} data={data} invalidate={invalidate} onDone={() => setEditing(null)} />
      )}

      {data.products.length === 0 && !editing ? (
        <div className="app-panel p-6 text-[var(--text)] sm:p-10">
          <h2 className="max-w-md text-2xl font-bold tracking-tight">Prices you were actually quoted.</h2>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-[var(--dim)]">
            Record a quotation once — material, supplier, price, lead time — and it's ready to drop
            into any project's bill of quantities or procurement list. No invented market prices,
            ever: this catalogue is only as real as what you put in it.
          </p>
          <button type="button" onClick={() => setEditing("new")} className="mt-6 min-h-12 rounded-lg bg-[var(--accent)] px-6 font-semibold text-[var(--on-accent)]">
            Record the first price
          </button>
        </div>
      ) : visible.length === 0 ? (
        <p className="text-[var(--dim)]">Nothing matches that search.</p>
      ) : (
        <ul className="app-panel divide-y divide-[var(--border)]" aria-label="Supplier catalogue">
          {visible.map((x) => (
            <li key={x.id} className="px-4 py-3.5">
              <div className="flex flex-wrap items-start gap-3">
                <Monogram name={x.supplierName || x.name} />
                <div className="min-w-48 flex-1">
                  <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--accent-soft)]">{x.category.toUpperCase()}</p>
                  <h3 className="font-bold leading-snug tracking-tight">{x.name}</h3>
                  <p className="text-sm text-[var(--dim)]">
                    {x.supplierName || "Supplier not linked"}
                    {[x.brand, x.specification].filter(Boolean).length ? ` · ${[x.brand, x.specification].filter(Boolean).join(" · ")}` : ""}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                    {x.source ? `Source: ${x.source}` : "No price source recorded — add the quotation it came from."}
                    {" · "}
                    {x.sourceDate
                      ? `Priced ${new Date(`${x.sourceDate}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`
                      : `Recorded ${new Date(x.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`}
                    {x.confidence !== "unknown" ? ` · ${x.confidence} confidence` : " · confidence not stated"}
                    {x.leadTimeDays != null ? ` · ${x.leadTimeDays} day lead` : ""}
                    {x.availability ? ` · ${x.availability}` : ""}
                    {x.delivery ? ` · Delivery: ${x.delivery}` : ""}
                  </p>
                  {x.notes && <p className="mt-0.5 text-xs text-[var(--dim)]">{x.notes}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-lg font-extrabold tabular-nums">{money(x.currency, x.price)}</p>
                  <p className="font-mono text-[11px] text-[var(--dim)]">per {x.unit}</p>
                </div>
              </div>
              <UseProduct product={x} data={data} onOpenProject={onOpenProject} />
              {(() => {
                const supplier = x.supplierId != null ? data.directory.find((d) => d.id === x.supplierId) : undefined;
                return supplier
                  ? <SupplierContactButtons entry={supplier} productId={x.id} productName={x.name} />
                  : <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">No supplier linked — link a supplier to message or call them about this product.</p>;
              })()}
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => setEditing(x)} className="min-h-9 font-mono text-xs font-bold text-[var(--accent-soft)]">Edit price</button>
                <button type="button" onClick={() => remove.mutate(x.id)} className="min-h-9 font-mono text-xs text-[var(--dim)] hover:text-[var(--danger)]">Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Transactions data={data} />
    </div>
  );
}

function Transactions({ data }: { data: ConnectData }) {
  const queryClient = useQueryClient();
  const market = useQuery({ queryKey: ["marketplace"], queryFn: () => api.getMarketplace({}) });
  const [f, setF] = useState({
    projectId: "", category: "materials" as "materials" | "equipment_rental" | "professional_services",
    item: "", supplier: "", buyer: "", quantity: "1", unit: "bag", unitPrice: "",
    deliveryCharge: "0", deliveryInCommission: false, taxPct: "0", commissionPct: "2",
    commissionPayer: "supplier" as "supplier" | "buyer", currency: "NGN",
    status: "quoted" as "quoted" | "ordered" | "completed" | "cancelled" | "refunded" | "disputed",
    notes: "",
  });
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["marketplace"] });
    queryClient.invalidateQueries({ queryKey: ["adminOps"] });
  };
  const save = useMutation({
    mutationFn: () => api.saveMarketplaceTransaction({
      projectId: f.projectId ? Number(f.projectId) : null, category: f.category,
      item: f.item.trim(), supplier: f.supplier, buyer: f.buyer,
      quantity: Number(f.quantity), unit: f.unit, unitPrice: Number(f.unitPrice),
      deliveryCharge: Number(f.deliveryCharge) || 0, deliveryInCommission: f.deliveryInCommission,
      taxPct: Number(f.taxPct) || 0, commissionPct: Number(f.commissionPct),
      commissionPayer: f.commissionPayer, currency: f.currency, status: f.status, notes: f.notes,
    }),
    onSuccess: (r) => {
      setMessage(`Transaction recorded. Subtotal ${money(f.currency, r.subtotal)}; commission ${money(f.currency, r.commissionAmount)} paid by the ${f.commissionPayer}.`);
      setError(""); refresh();
    },
    onError: (e) => setError(errMsg(e, "Couldn't record that transaction.")),
  });
  const setStatus = useMutation({
    mutationFn: (v: { id: number; status: typeof f.status }) => api.setTransactionStatus(v),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't update that transaction.")),
  });
  const range = market.data?.policy.find((p) => p.key === f.category);
  const subtotal = (Number(f.quantity) || 0) * (Number(f.unitPrice) || 0);
  const commissionBase = subtotal + (f.deliveryInCommission ? Number(f.deliveryCharge) || 0 : 0);
  const commission = commissionBase * (Number(f.commissionPct) || 0) / 100;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Panel title="Marketplace transactions & commission"
      sub="Quotation requests and ordinary enquiries are free. Commission applies only to a recorded transaction, inside the published range, with payer, delivery inclusion and tax disclosed. A completed transaction is one marked completed after delivery/service; cancellations, refunds and disputes keep their own status and do not count as earned commission. Buyer and seller are never both charged without a transparent agreed arrangement recorded in the notes.">
      <div className="mt-3 flex flex-wrap gap-2">
        {(market.data?.policy ?? []).map((p) => (
          <span key={p.key} className="rounded-full bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-3 py-1.5 font-mono text-[11px] font-bold text-[var(--accent-soft)]">
            {p.label.toUpperCase()} {p.min}–{p.max}%
          </span>
        ))}
        {(market.data?.commissionEarned ?? []).map((e) => (
          <span key={e.currency} className="rounded-full bg-[color-mix(in_srgb,var(--success)_12%,transparent)] px-3 py-1.5 font-mono text-[11px] font-bold text-[var(--success)]">
            EARNED {money(e.currency, e.amount)} · {e.completed} COMPLETED
          </span>
        ))}
      </div>
      <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={(e) => {
        e.preventDefault();
        if (!f.item.trim()) { setError("What was bought, rented or commissioned?"); return; }
        if (!(Number(f.quantity) > 0) || !(Number(f.unitPrice) >= 0)) { setError("Enter quantity and unit price."); return; }
        if (range && (Number(f.commissionPct) < range.min || Number(f.commissionPct) > range.max)) {
          setError(`${range.label} commission must be ${range.min}–${range.max}%.`); return;
        }
        save.mutate();
      }}>
        <Field label="Category">
          <select aria-label="Transaction category" value={f.category}
            onChange={(e) => {
              const category = e.target.value as typeof f.category;
              const next = market.data?.policy.find((p) => p.key === category);
              setF({ ...f, category, commissionPct: String(next?.min ?? 1) });
            }} className={inputCls}>
            <option value="materials">Building materials (1–3%)</option>
            <option value="equipment_rental">Equipment rental (2–4%)</option>
            <option value="professional_services">Professional services (3–5%)</option>
          </select>
        </Field>
        <Field label="Item / service"><input value={f.item} onChange={set("item")} className={inputCls} placeholder="e.g. Cement, 50 kg bags" {...FIELDS.saveMarketplaceTransaction.item} /></Field>
        <Field label="Project (optional)">
          <select aria-label="Transaction project" value={f.projectId} onChange={set("projectId")} className={inputCls}>
            <option value="">No project</option>
            {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Supplier / provider"><input value={f.supplier} onChange={set("supplier")} className={inputCls} {...FIELDS.saveMarketplaceTransaction.supplier} /></Field>
        <Field label="Buyer"><input value={f.buyer} onChange={set("buyer")} className={inputCls} {...FIELDS.saveMarketplaceTransaction.buyer} /></Field>
        <Field label="Quantity"><input type="number" value={f.quantity} onChange={set("quantity")} className={inputCls} {...FIELDS.saveMarketplaceTransaction.quantity} /></Field>
        <Field label="Unit"><input value={f.unit} onChange={set("unit")} className={inputCls} {...FIELDS.saveMarketplaceTransaction.unit} /></Field>
        <Field label="Unit price"><input type="number" value={f.unitPrice} onChange={set("unitPrice")} className={inputCls} {...FIELDS.saveMarketplaceTransaction.unitPrice} /></Field>
        <Field label="Currency">
          <select aria-label="Transaction currency" value={f.currency} onChange={set("currency")} className={inputCls}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Delivery charge"><input type="number" value={f.deliveryCharge} onChange={set("deliveryCharge")} className={inputCls} {...FIELDS.saveMarketplaceTransaction.deliveryCharge} /></Field>
        <label className="flex min-h-11 items-center gap-2.5 text-sm font-semibold">
          <input type="checkbox" checked={f.deliveryInCommission}
            onChange={(e) => setF({ ...f, deliveryInCommission: e.target.checked })} className="h-5 w-5" />
          Delivery included in commission base
        </label>
        <Field label="Tax % (disclosed, not in commission unless agreed)"><input type="number" value={f.taxPct} onChange={set("taxPct")} className={inputCls} {...FIELDS.saveMarketplaceTransaction.taxPct} /></Field>
        <Field label={`Commission %${range ? ` (${range.min}–${range.max})` : ""}`}><input type="number" value={f.commissionPct} onChange={set("commissionPct")} className={inputCls} {...FIELDS.saveMarketplaceTransaction.commissionPct} /></Field>
        <Field label="Commission paid by">
          <select aria-label="Commission payer" value={f.commissionPayer}
            onChange={(e) => setF({ ...f, commissionPayer: e.target.value as typeof f.commissionPayer })} className={inputCls}>
            <option value="supplier">Supplier / provider</option>
            <option value="buyer">Buyer</option>
          </select>
        </Field>
        <Field label="Status">
          <select aria-label="Transaction status" value={f.status}
            onChange={(e) => setF({ ...f, status: e.target.value as typeof f.status })} className={inputCls}>
            {["quoted", "ordered", "completed", "cancelled", "refunded", "disputed"].map((x) => (
              <option key={x} value={x}>{x[0]!.toUpperCase() + x.slice(1)}</option>
            ))}
          </select>
        </Field>
        <Field label="Terms / notes"><input value={f.notes} onChange={set("notes")} className={inputCls} placeholder="Cancellation, refund and dispute terms agreed" {...FIELDS.saveMarketplaceTransaction.notes} /></Field>
        <div className="rounded-lg bg-[var(--bg)] px-3.5 py-3 text-sm sm:col-span-2 lg:col-span-3">
          Before saving: subtotal <strong>{money(f.currency, subtotal)}</strong>
          {f.deliveryInCommission ? <> + delivery {money(f.currency, Number(f.deliveryCharge) || 0)}</> : <> · delivery excluded from commission</>}
          {" "}· commission <strong>{money(f.currency, commission)}</strong> at {f.commissionPct || 0}%,
          paid by the <strong>{f.commissionPayer}</strong> · tax {f.taxPct || 0}% disclosed separately.
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <button type="submit" disabled={save.isPending} className={primaryBtn}>Record transaction</button>
          {message && <p role="status" className="mt-2 text-sm font-semibold text-[var(--success)]">{message}</p>}
          <ErrorLine error={error} />
        </div>
      </form>
      {(market.data?.transactions ?? []).length === 0 ? (
        <Empty title="No transactions recorded">Enquiries and quotation requests stay free. Record the first completed order here and its commission will be calculated in the open.</Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {market.data!.transactions.map((t) => (
            <li key={t.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-56 flex-1">
                  <p className="font-bold">{t.item}</p>
                  <p className="text-sm text-[var(--dim)]">
                    {t.category.replaceAll("_", " ")} · {t.quantity} {t.unit} × {money(t.currency, t.unitPrice)}
                    {t.supplier ? ` · ${t.supplier}` : ""}{t.buyer ? ` → ${t.buyer}` : ""}
                  </p>
                  <p className="text-xs text-[var(--dim)]">
                    Subtotal {money(t.currency, t.subtotal)} · delivery {money(t.currency, t.deliveryCharge)}
                    {t.deliveryInCommission ? " (in commission base)" : " (excluded)"} · tax {t.taxPct}% ·
                    commission {t.commissionPct}% = {money(t.currency, t.commissionAmount)}, paid by {t.commissionPayer}
                    {t.notes ? ` · ${t.notes}` : ""}
                  </p>
                </div>
                <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] px-3 py-1 font-mono text-[11px] font-bold">{t.status.toUpperCase()}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(["quoted", "ordered", "completed", "cancelled", "refunded", "disputed"] as const)
                  .filter((x) => x !== t.status).map((x) => (
                    <button key={x} type="button" disabled={setStatus.isPending}
                      onClick={() => setStatus.mutate({ id: t.id, status: x })}
                      className="min-h-9 rounded-full border border-[var(--border)] px-3 text-xs font-semibold">
                      Mark {x}
                    </button>
                  ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function UseProduct({ product, data, onOpenProject }: {
  product: Product; data: ConnectData; onOpenProject: (id: number) => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState(data.projects[0]?.id?.toString() ?? "");
  const [quantity, setQuantity] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  const act = useMutation({
    mutationFn: async (where: "boq" | "order") => {
      const pid = Number(projectId);
      if (where === "boq")
        await api.addBoqItem({
          projectId: pid, section: "General", description: product.name, unit: product.unit,
          quantity: Number(quantity), rate: product.price,
          source: product.source || "Connect marketplace",
          sourceDate: product.sourceDate, confidence: product.confidence,
        });
      else
        await api.addProcurement({
          projectId: pid, item: product.name, supplier: product.supplierName,
          directoryId: product.supplierId, quantity: Number(quantity), unit: product.unit,
          unitCost: product.price, status: "quoted", neededBy: null,
        });
      return where;
    },
    onSuccess: (where) => {
      setDone(where === "boq" ? "Added to the bill of quantities." : "Added to procurement as a quotation.");
      queryClient.invalidateQueries({ queryKey: ["project", Number(projectId)] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => setError(errMsg(e, "That didn't go through.")),
  });

  if (data.projects.length === 0)
    return <p className="mt-4 text-xs text-[var(--dim)]">Create a project and this price can flow straight into its BOQ.</p>;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-4 min-h-10 rounded-lg border border-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent)]">
        Use in a project
      </button>
    );
  return (
    <div className="mt-4 rounded-lg bg-[var(--bg)] p-3">
      <div className="grid grid-cols-2 gap-2">
        <select aria-label="Project" value={projectId} onChange={(e) => setProjectId(e.target.value)}
          className="min-h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-sm">
          {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input aria-label={`Quantity in ${product.unit}`} inputMode="decimal" value={quantity}
          onChange={(e) => setQuantity(e.target.value)} placeholder={`Qty (${product.unit})`}
          step="any" className="min-h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none" {...FIELDS.addBoqItem.quantity} />
      </div>
      {Number(quantity) > 0 && (
        <p className="mt-1.5 font-mono text-[11px] text-[var(--dim)]">= {money(product.currency, Number(quantity) * product.price)}</p>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {(["boq", "order"] as const).map((where) => (
          <button key={where} type="button" disabled={act.isPending}
            onClick={() => {
              if (!(Number(quantity) > 0)) { setError("Enter a quantity first."); return; }
              setError(""); setDone(""); act.mutate(where);
            }}
            className="min-h-10 flex-1 rounded-lg bg-[var(--accent)] px-2 text-xs font-bold text-[var(--on-accent)] disabled:opacity-60">
            {where === "boq" ? "Add to BOQ" : "Add as order"}
          </button>
        ))}
      </div>
      <ErrorLine error={error} />
      {done && (
        <p className="mt-2 text-xs font-semibold text-[var(--success)]">
          {done}{" "}
          <button type="button" onClick={() => onOpenProject(Number(projectId))} className="text-[var(--accent)] underline">Open project</button>
        </p>
      )}
    </div>
  );
}

function ProductForm({ product, data, invalidate, onDone }: {
  product: Product | null; data: ConnectData; invalidate: () => void; onDone: () => void;
}) {
  const [f, setF] = useState({
    supplierId: product?.supplierId?.toString() ?? "", name: product?.name ?? "",
    category: product?.category ?? PRODUCT_CATEGORIES[0]!, unit: product?.unit ?? "bag",
    price: product?.price?.toString() ?? "", currency: product?.currency ?? "USD",
    leadTimeDays: product?.leadTimeDays?.toString() ?? "", notes: product?.notes ?? "",
    source: product?.source ?? "", sourceDate: product?.sourceDate ?? "",
    confidence: product?.confidence ?? "unknown",
    brand: product?.brand ?? "", specification: product?.specification ?? "",
    availability: product?.availability ?? "", delivery: product?.delivery ?? "",
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveProduct({
      id: product?.id ?? null, supplierId: f.supplierId ? Number(f.supplierId) : null,
      name: f.name.trim(), category: f.category, unit: f.unit, price: Number(f.price),
      currency: f.currency, leadTimeDays: f.leadTimeDays === "" ? null : Math.round(Number(f.leadTimeDays)),
      source: f.source.trim(), sourceDate: f.sourceDate || null,
      confidence: f.confidence as "unknown" | "low" | "medium" | "high",
      brand: f.brand, specification: f.specification,
      availability: f.availability, delivery: f.delivery,
      notes: f.notes,
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the price.")),
    onSettled: invalidate,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const suppliers = data.directory.filter((d) => ["supplier", "manufacturer", "contractor"].includes(d.kind));
  return (
    <Panel title={product ? `Edit ${product.name}` : "Record a quoted price"}
      sub="From a real quotation, with its source, date and confidence — so you'll always know how old a price is and how far to trust it.">
      <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(e) => {
        e.preventDefault();
        if (!f.name.trim()) { setError("Name the material or product."); return; }
        if (f.price === "" || Number(f.price) < 0) { setError("Enter the quoted price."); return; }
        if (!f.source.trim()) { setError("Name the source of this price — the quotation it came from."); return; }
        save.mutate();
      }}>
        <Field label="Material / product"><input value={f.name} onChange={set("name")} placeholder="Material / product name" className={inputCls} {...FIELDS.saveProduct.name} /></Field>
        <Field label="Supplier">
          <select value={f.supplierId} onChange={set("supplierId")} className={inputCls}>
            <option value="">{suppliers.length ? "Not linked" : "Add suppliers in the directory first"}</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <Field label="Category">
          <select value={f.category} onChange={set("category")} className={inputCls}>
            {[...new Set([f.category, ...PRODUCT_CATEGORIES])].map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        {/* Phase 5 — price, currency and unit stack on a phone: the
            three-across row squeezed the price input to ~150 px and
            the selects to their 90 px minimums. Three columns only
            from sm up, where they fit. */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_90px_90px]">
          <Field label="Price"><input inputMode="decimal" step="any" value={f.price} onChange={set("price")} placeholder="650" className={inputCls} {...FIELDS.saveProduct.price} /></Field>
          <Field label="Currency">
            <select value={f.currency} onChange={set("currency")} className={inputCls}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Per">
            <select value={f.unit} onChange={set("unit")} className={inputCls}>
              {[...new Set([f.unit, ...UNITS])].map((u) => <option key={u}>{u}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Lead time (days)"><input inputMode="numeric" value={f.leadTimeDays} onChange={set("leadTimeDays")} placeholder="3" className={inputCls} {...FIELDS.saveProduct.leadTimeDays} /></Field>
        <Field label="Price source (quotation, required)"><input value={f.source} onChange={set("source")} placeholder="Supplier quote ref / phone quote" className={inputCls} {...FIELDS.saveProduct.source} /></Field>
        <Field label="Price date (required if priced)"><input type="date" value={f.sourceDate} onChange={set("sourceDate")} className={inputCls} aria-label="Date the price was quoted" /></Field>
        <Field label="Confidence">
          <select value={f.confidence} onChange={set("confidence")} className={inputCls} aria-label="Price confidence">
            <option value="unknown">Unknown</option>
            <option value="low">Low — indicative</option>
            <option value="medium">Medium — written quote</option>
            <option value="high">High — firm / awarded</option>
          </select>
        </Field>
        <Field label="Brand / manufacturer"><input value={f.brand} onChange={set("brand")} className={inputCls} {...FIELDS.saveProduct.brand} /></Field>
        <Field label="Specification"><input value={f.specification} onChange={set("specification")} placeholder="Grade, size, standard…" className={inputCls} {...FIELDS.saveProduct.specification} /></Field>
        <Field label="Availability"><input value={f.availability} onChange={set("availability")} placeholder="In stock, lead time…" className={inputCls} {...FIELDS.saveProduct.availability} /></Field>
        <Field label="Delivery"><input value={f.delivery} onChange={set("delivery")} placeholder="Delivery area and charge basis" className={inputCls} {...FIELDS.saveProduct.delivery} /></Field>
        <Field label="Notes"><input value={f.notes} onChange={set("notes")} placeholder="Validity and quotation terms…" className={inputCls} {...FIELDS.saveProduct.notes} /></Field>
        <div className="sm:col-span-2">
          <ErrorLine error={error} />
          <div className="mt-2 flex gap-2">
            <button type="submit" disabled={save.isPending} className={primaryBtn}>{product ? "Save price" : "Record price"}</button>
            <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
          </div>
        </div>
      </form>
    </Panel>
  );
}

/* ================= Connect inside a project ================= */

export function ProjectConnect({ data, invalidate, goTab, openConnect }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void; openConnect: () => void;
}) {
  const p = data.project!;
  const connect = useQuery({ queryKey: ["connect"], queryFn: () => api.getConnect({}) });
  const [name, setName] = useState("");
  const [role, setRole] = useState(TEAM_ROLES[0]!);
  const [firm, setFirm] = useState("");
  const [contact, setContact] = useState("");
  const [accessRole, setAccessRole] = useState<"viewer" | "contributor" | "approver" | "admin">("contributor");
  const [error, setError] = useState("");
  const [section, setSection] = useState("team");
  const [queryText, setQueryText] = useState("");

  const addMember = useMutation({
    mutationFn: (m: { name: string; role: string; firm: string; contact: string; accessRole?: "viewer" | "contributor" | "approver" | "admin" }) =>
      api.addTeamMember({ projectId: p.id, division: "connect", accessRole: "contributor", ...m }),
    onSuccess: () => { setName(""); setFirm(""); setContact(""); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't add them.")),
    onSettled: invalidate,
  });
  const removeMember = useMutation({ mutationFn: (id: number) => api.deleteTeamMember({ id }), onSettled: invalidate });

  const products = (connect.data?.products ?? []).filter((x) =>
    `${x.name} ${x.category} ${x.supplierName}`.toLowerCase().includes(queryText.toLowerCase()));
  const usedSupplierIds = new Set(data.procurement.map((o) => o.directoryId).filter(Boolean));
  const suppliersHere = (connect.data?.directory ?? []).filter((d) => usedSupplierIds.has(d.id));

  return (
    <div className="space-y-6">
      {/* Phase 4 — Connect split into its four jobs: the team (network),
          suppliers, marketplace prices, and collaboration (client review,
          quotations, invitations, discussion). One shared record underneath;
          Message & Call stays on every supplier row. */}
      <SegmentedTabs label="Connect sections" active={section}
        tabs={[
          { id: "team", label: "Team & network" },
          { id: "suppliers", label: "Suppliers" },
          { id: "prices", label: "Marketplace prices", badge: String((connect.data?.products ?? []).length) },
          { id: "collaboration", label: "Collaboration" },
          { id: "quotes", label: "Quotation rounds" },
          { id: "discussion", label: "Discussion" },
        ]}
        onPick={(id) => {
          setSection(id);
          jumpTo(id === "team" ? "connect-team" : id === "suppliers" ? "connect-suppliers"
            : id === "prices" ? "connect-prices" : id === "collaboration" ? "connect-collaboration"
            : id === "quotes" ? "connect-quotes" : "connect-discussion");
        }} />
      <ClientReviewPanel data={data} invalidate={invalidate} />
      <Panel id="connect-team" title="Project team" sub="Who's responsible for what, and what each person may do: viewer (read), contributor (edit records), approver (approve BOQ proposals and sign-offs), admin (manage the team). Team members become assignees on tasks in every division.">
        {data.team.length === 0 ? (
          <Empty title="Nobody on the team yet">Add the architect, engineers, QS and contractor — or pull firms straight from your directory below.</Empty>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {data.team.map((m) => {
              const mine = data.tasks.filter((t) => t.assignee === m.name);
              return (
                <li key={m.id} className="flex items-start gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--ink)] font-mono text-sm font-bold text-[var(--accent)]" aria-hidden>
                    {m.name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-tight">{m.name}</p>
                    <p className="text-sm text-[var(--dim)]">
                      {[m.role, m.firm].filter(Boolean).join(" · ")}{" "}
                      <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--accent-soft)]">
                        {m.accessRole.toUpperCase()}
                      </span>
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--dim)]">
                      {mine.length ? `${mine.filter((t) => !t.done).length} OPEN TASK${mine.filter((t) => !t.done).length === 1 ? "" : "S"} · ${mine.filter((t) => t.done).length} DONE` : "NO TASKS ASSIGNED"}
                      {m.contact ? ` · ${m.contact}` : ""}
                    </p>
                  </div>
                  <DeleteBtn label={`Remove ${m.name} from the team`} onClick={() => removeMember.mutate(m.id)} />
                </li>
              );
            })}
          </ul>
        )}
        <form className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) { setError("Who are you adding?"); return; }
            addMember.mutate({ name: name.trim(), role, firm: firm.trim(), contact: contact.trim(), accessRole });
          }}>
          <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Team member name" className={inputCls} {...FIELDS.addTeamMember.name} /></Field>
          <Field label="Role">
            <select value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
              {TEAM_ROLES.map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <Field label="Firm"><input value={firm} onChange={(e) => setFirm(e.target.value)} className={inputCls} {...FIELDS.addTeamMember.firm} /></Field>
          <Field label="Contact"><input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Phone or email" className={inputCls} {...FIELDS.addTeamMember.contact} /></Field>
          <Field label="Access role">
            <select value={accessRole} onChange={(e) => setAccessRole(e.target.value as typeof accessRole)} className={inputCls} aria-label="Access role">
              <option value="viewer">Viewer — read only</option>
              <option value="contributor">Contributor — edit records</option>
              <option value="approver">Approver — approve changes</option>
              <option value="admin">Admin — manage team</option>
            </select>
          </Field>
          <button type="submit" disabled={addMember.isPending} className={`${primaryBtn} self-end`}>Add</button>
        </form>
        <ErrorLine error={error} />
        {(connect.data?.directory ?? []).filter((d) => ["firm", "professional", "contractor"].includes(d.kind)).length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-semibold text-[var(--dim)]">From your directory</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(connect.data?.directory ?? [])
                .filter((d) => ["firm", "professional", "contractor"].includes(d.kind))
                .filter((d) => !data.team.some((m) => m.name === d.name))
                .map((d) => (
                  <button key={d.id} type="button" disabled={addMember.isPending}
                    onClick={() => addMember.mutate({ name: d.name, role: d.discipline || kindName(d.kind), firm: d.kind === "firm" ? d.name : "", contact: d.contact || d.email })}
                    className="min-h-9 rounded-full border border-dashed border-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent)]">
                    + {d.name}
                  </button>
                ))}
            </div>
          </div>
        )}
      </Panel>

      <div id="connect-collaboration" className="scroll-mt-3">
        <CollaborationPanel projectId={p.id} invalidate={invalidate} goTab={goTab} />
      </div>

      <Panel id="connect-suppliers" title="Suppliers on this project — Message & Call"
        sub="Message a supplier here, call them if they show their number, or request a call back if they hide it.">
        {suppliersHere.length === 0 ? (
          <div className="mt-3">
            <Empty title="No suppliers on this project yet">
              Suppliers appear here once they are on a procurement order for this project.
              Every supplier in the directory already has Message and Call — open Connect to reach them.
            </Empty>
            <button type="button" onClick={openConnect} className={`${primaryBtn} mt-3`}>
              Open Connect directory →
            </button>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {suppliersHere.map((s) => {
              const orders = data.procurement.filter((o) => o.directoryId === s.id);
              return (
                <li key={s.id} className="py-2.5">
                  <span className="flex flex-wrap items-baseline gap-x-3">
                    <span className="min-w-0 grow basis-full font-semibold sm:basis-0">{s.name}</span>
                    <span className="font-mono text-xs text-[var(--dim)]">
                      {orders.length} ORDER{orders.length === 1 ? "" : "S"} · {money(p.currency, orders.reduce((x, o) => x + o.quantity * o.unitCost, 0))}
                    </span>
                  </span>
                  <SupplierContactButtons entry={s} />
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel id="connect-prices" title="Marketplace prices"
        sub="Your recorded quotations, ready to use here. Prices in another currency are flagged — ARCHSPHERE won't silently convert money."
        action={<button type="button" onClick={openConnect} className={ghostBtn}>Open Connect</button>}>
        {(connect.data?.products ?? []).length === 0 ? (
          <Empty title="No prices recorded yet">
            Record quotations in Connect and they'll be waiting here for every project, with the
            supplier and the date you were quoted.
          </Empty>
        ) : (
          <>
            <input aria-label="Search marketplace prices" value={queryText} onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search materials…" className={`${inputCls} mt-4`} />
            <ul className="mt-4 divide-y divide-[var(--border)]">
              {products.slice(0, 12).map((x) => (
                <ProjectPrice key={x.id} product={x} data={data} invalidate={invalidate} goTab={goTab}
                  supplier={x.supplierId != null ? (connect.data?.directory.find((d) => d.id === x.supplierId) ?? null) : null} />
              ))}
            </ul>
            {products.length === 0 && <p className="mt-3 text-sm text-[var(--dim)]">Nothing matches that.</p>}
          </>
        )}
      </Panel>
      <p className="text-xs text-[var(--dim)]">
        Divisions: {DIVISIONS.map((d) => d.name).join(" · ")}. Connect is where the people behind them live.
      </p>
    </div>
  );
}

function ProjectPrice({ product, data, invalidate, goTab, supplier }: {
  product: Product; data: Detail; invalidate: () => void; goTab: (t: string) => void;
  supplier: SupplierContact | null;
}) {
  const p = data.project!;
  const [quantity, setQuantity] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const act = useMutation({
    mutationFn: async (where: "boq" | "order") => {
      if (where === "boq")
        await api.addBoqItem({ projectId: p.id, section: "General", description: product.name, unit: product.unit, quantity: Number(quantity), rate: product.price, source: product.source || "Connect marketplace", sourceDate: product.sourceDate, confidence: product.confidence });
      else
        await api.addProcurement({ projectId: p.id, item: product.name, supplier: product.supplierName, directoryId: product.supplierId, quantity: Number(quantity), unit: product.unit, unitCost: product.price, status: "quoted", neededBy: null });
      return where;
    },
    onSuccess: (where) => setDone(where === "boq" ? "In the BOQ" : "In procurement"),
    onError: (e) => setError(errMsg(e, "That didn't go through.")),
    onSettled: invalidate,
  });
  const foreign = product.currency !== p.currency;
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="min-w-0 grow basis-full sm:basis-0">
          <span className="font-semibold">{product.name}</span>
          <span className="text-sm text-[var(--dim)]"> · {product.supplierName || product.category}</span>
          {foreign && <span className="ml-2 rounded-full bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--warning-text)]">{product.currency}, PROJECT IS {p.currency}</span>}
        </span>
        <span className="font-mono text-sm font-bold">{money(product.currency, product.price)} / {product.unit}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input aria-label={`Quantity of ${product.name}`} inputMode="decimal" value={quantity}
          onChange={(e) => setQuantity(e.target.value)} placeholder={`Qty (${product.unit})`}
          step="any" className="min-h-10 w-32 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none" {...FIELDS.addBoqItem.quantity} />
        {(["boq", "order"] as const).map((where) => (
          <button key={where} type="button" disabled={act.isPending}
            onClick={() => {
              if (!(Number(quantity) > 0)) { setError("Enter a quantity first."); return; }
              setError(""); act.mutate(where);
            }}
            className="min-h-10 rounded-lg border border-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent)] disabled:opacity-60">
            {where === "boq" ? "Add to BOQ" : "Add as order"}
          </button>
        ))}
        {done && (
          <button type="button" onClick={() => goTab("build")} className="text-xs font-semibold text-[var(--success)] underline">
            ✓ {done} — view in Build
          </button>
        )}
      </div>
      <ErrorLine error={error} />
      {supplier
        ? <SupplierContactButtons entry={supplier} productId={product.id} productName={product.name} />
        : <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">No supplier linked — link a supplier to message or call them about this product.</p>}
    </li>
  );
}
