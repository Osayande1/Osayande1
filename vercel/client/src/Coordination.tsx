/**
 * Global Phase 5 — Project Coordination and Collaboration.
 *
 * Three panels, one per home division, all reading the one record:
 *  1. AI Project Director in full (Intelligence) — the complete update
 *     (11 sections, live from the record), the full ranked list of what
 *     to address first, and priorities becoming named tasks. The
 *     Director proposes; it never approves engineering work, issues
 *     construction instructions, or makes a consequential change.
 *  2. Professional collaboration (Connect) — team roles as recorded,
 *     invitations with their real access grants, approvals with a
 *     named decision trail, decisions, review-comment tasks, the
 *     roles-and-permissions matrix, and the coordination feed. A
 *     person appears only when a real record exists.
 *  3. Offline-first field work (Build) — offline packs, the server
 *     queue for offline changes, sync with explicit conflict
 *     resolution (both versions shown, a named person chooses), and
 *     an honest statement of what works offline in this browser
 *     version and what does not.
 *
 * No flagship list is published here — Fatai has not decided five or
 * seven. No supplier, price, person or project information is shown
 * unless recorded.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { divisionById } from "./data";
import { ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, labelCls, primaryBtn } from "./ui";
import type { Detail } from "./analysis";

export type DirectorFull = ApiResponse<typeof api, "getDirectorFull">;
export type Coordination = ApiResponse<typeof api, "getCoordination">;
export type OfflineWork = ApiResponse<typeof api, "getOfflineWork">;
type Priority = DirectorFull["priorities"][number];

export function useDirectorFull(projectId: number | null) {
  return useQuery({
    queryKey: ["director-full", projectId],
    queryFn: () => api.getDirectorFull({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

export function useCoordination(projectId: number | null) {
  return useQuery({
    queryKey: ["coordination", projectId],
    queryFn: () => api.getCoordination({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

export function useOfflineWork(projectId: number | null) {
  return useQuery({
    queryKey: ["offline-work", projectId],
    queryFn: () => api.getOfflineWork({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

function useCoordinationRefresh(projectId: number, invalidate?: () => void) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["director-full", projectId] });
    qc.invalidateQueries({ queryKey: ["coordination", projectId] });
    qc.invalidateQueries({ queryKey: ["offline-work", projectId] });
    qc.invalidateQueries({ queryKey: ["shared-intelligence", projectId] });
    qc.invalidateQueries({ queryKey: ["system", projectId] });
    invalidate?.();
  };
}

const fmtWhen = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
};
const fmtDate = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

function StatusChip({ status }: { status: string }) {
  const cls: Record<string, string> = {
    pending: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--amber)]",
    approved: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]",
    rejected: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]",
    changes_requested: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--amber)]",
    queued: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--amber)]",
    synced: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]",
    conflict: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]",
    resolved: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]",
    sent: "bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]",
    accepted: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]",
    draft: "border border-[var(--border)] text-[var(--dim)]",
    declined: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]",
    revoked: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]",
    active: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]",
    none: "border border-[var(--border)] text-[var(--dim)]",
    proposed: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--amber)]",
    superseded: "border border-[var(--border)] text-[var(--dim)]",
  };
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${cls[status] ?? "border border-[var(--border)] text-[var(--dim)]"}`}>
      {status.replace(/_/g, " ").toUpperCase()}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* 1. AI Project Director in full — Intelligence.                      */
/* ------------------------------------------------------------------ */

function PriorityTaskForm({ projectId, briefingId, priority, link, refresh }: {
  projectId: number; briefingId: number; priority: Priority;
  link?: DirectorFull["priorityTasks"][number];
  refresh: () => void;
}) {
  const [owner, setOwner] = useState("");
  const [due, setDue] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const make = useMutation({
    mutationFn: () => api.createTaskFromDirectorPriority({
      briefingId, priorityTitle: priority.title, assignee: owner.trim(),
      dueDate: due || null, createdBy: owner.trim(),
    }),
    onSuccess: (r) => { setNote(r.note); setError(""); setOwner(""); setDue(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't make that task.")),
  });
  if (link) {
    return (
      <p className="mt-2 text-sm">
        <span className="font-semibold text-[var(--success)]">✓ Task: {link.taskTitle}</span>
        <span className="text-[var(--dim)]"> — {link.assignee || "unassigned"}{link.taskDone ? " · done" : " · open"} · made by {link.createdBy} · {fmtDate(link.createdAt)}</span>
      </p>
    );
  }
  return (
    <form className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end"
      onSubmit={(e) => { e.preventDefault(); if (!owner.trim()) { setError("Name the task owner — who is going to do this?"); return; } make.mutate(); }}>
      <div className="min-w-0 flex-1">
        <label className={labelCls} htmlFor={`owner-${briefingId}-${priority.title}`}>Task owner (named person)</label>
        <input id={`owner-${briefingId}-${priority.title}`} value={owner} onChange={(e) => setOwner(e.target.value)}
          placeholder="e.g. Fatai Ogianalu" className={inputCls} {...FIELDS.createTaskFromDirectorPriority.assignee} />
      </div>
      <div>
        <label className={labelCls} htmlFor={`due-${briefingId}-${priority.title}`}>Due date</label>
        <input id={`due-${briefingId}-${priority.title}`} type="date" value={due} onChange={(e) => setDue(e.target.value)} className={inputCls} />
      </div>
      <button type="submit" disabled={make.isPending} className={`${primaryBtn} shrink-0`}>
        {make.isPending ? "Adding…" : "Add as a task"}
      </button>
      <span className="hidden">{projectId}</span>
      {error && <p role="alert" className="text-sm text-[var(--danger-soft)]">{error}</p>}
      {note && <p className="text-sm text-[var(--accent-soft)]">{note}</p>}
    </form>
  );
}

export function DirectorFullPanel({ projectId, invalidate, goTab }: {
  projectId: number; invalidate: () => void; goTab: (t: string) => void;
}) {
  const full = useDirectorFull(projectId);
  const refresh = useCoordinationRefresh(projectId, invalidate);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const d = full.data;
  const store = useMutation({
    mutationFn: (kind: "complete_update" | "priorities") =>
      api.generateDirectorBriefing({ projectId, kind }),
    onSuccess: (r) => { setNotice(`Briefing stored: ${r.title}.`); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "The briefing couldn't be stored.")),
  });
  return (
    <Panel id="director-full" title="AI Project Director — the full picture"
      sub="The complete update and the ranked list of what to address first, computed live from the project record. Every line cites a recorded fact; missing information is named, never invented.">
      <div className="rounded-lg border border-[color-mix(in_srgb,var(--amber)_55%,transparent)] bg-[color-mix(in_srgb,var(--amber)_8%,transparent)] px-4 py-3 text-sm leading-relaxed">
        <span className="font-bold">The Director proposes. It never decides.</span>{" "}
        It never approves engineering work, never issues construction instructions, and never makes a
        consequential project change. A priority becomes a task with a named owner — and anything
        engineering or construction still needs a named person to approve it, with the decision recorded.
      </div>
      {full.isPending && <p className="mt-4 text-sm text-[var(--dim)]">Reading the Director's full picture…</p>}
      {full.isError && <p className="mt-4 text-sm text-[var(--dim)]">The Director's read didn't load — retry from Intelligence.</p>}
      {d && (
        <div className="mt-4 space-y-6">
          <div>
            <p className="text-sm leading-relaxed"><span className="font-bold">Complete update: </span>{d.headline}</p>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              {d.sections.map((s) => (
                <div key={s.heading} className="rounded-xl border border-[var(--border)] px-4 py-3">
                  <p className="text-sm font-bold">{s.heading}</p>
                  <ul className="mt-1.5 space-y-1 text-sm leading-relaxed text-[var(--dim)]">
                    {s.lines.map((line, i) => <li key={i}>• {line}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-base font-bold">What should we address first?</h4>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              Ranked by urgency, dependencies and consequences. Each priority names its reason, its
              proposed action and the specialist agent that owns it.
            </p>
            {d.priorities.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--dim)]">Nothing on the record needs attention right now.</p>
            ) : (
              <ol className="mt-3 space-y-3">
                {d.priorities.map((prio, i) => {
                  const link = d.priorityTasks.find((l) => l.priorityTitle === prio.title);
                  const briefingId = d.briefings.find((b) => b.kind === "priorities")?.id
                    ?? d.briefings[0]?.id;
                  return (
                    <li key={prio.title} className="rounded-xl border border-[var(--border)] px-4 py-3">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="font-mono text-xs font-bold text-[var(--accent)]">#{i + 1}</span>
                        <span className="min-w-0 flex-1 font-semibold leading-tight">{prio.title}</span>
                        <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${prio.urgency >= 85 ? "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]" : prio.urgency >= 70 ? "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--amber)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                          URGENCY {prio.urgency}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                        <span className="font-semibold text-[var(--text)]">{prio.agent} agent · {divisionById(prio.division).name}.</span>{" "}
                        {prio.reason}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed"><span className="font-semibold">Proposed action: </span>{prio.action}</p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]"><span className="font-semibold">If ignored: </span>{prio.dependency}</p>
                      {briefingId != null ? (
                        <PriorityTaskForm projectId={projectId} briefingId={briefingId} priority={prio} link={link} refresh={refresh} />
                      ) : (
                        <p className="mt-2 text-sm text-[var(--dim)]">Store a briefing below first — a priority becomes a task from a stored briefing, so the proposal stays on record.</p>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          <div>
            <h4 className="text-base font-bold">Stored briefings</h4>
            <p className="mt-0.5 text-sm text-[var(--dim)]">Store this live picture so it can be re-read later — the record at that moment, with who asked for it.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" disabled={store.isPending} onClick={() => store.mutate("complete_update")} className={primaryBtn}>
                {store.isPending ? "Storing…" : "Store a complete update"}
              </button>
              <button type="button" disabled={store.isPending} onClick={() => store.mutate("priorities")} className={ghostBtn}>
                Store the ranked priorities
              </button>
              <button type="button" onClick={() => goTab("build")} className={ghostBtn}>Open Build — cost &amp; programme →</button>
            </div>
            <ErrorLine error={error} />
            {notice && <p className="mt-2 text-sm text-[var(--accent-soft)]">{notice}</p>}
            {d.briefings.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--dim)]">No briefings stored yet — the live picture above is always current, and storing one freezes it on the record.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {d.briefings.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-baseline gap-x-3 py-2 text-sm">
                    <span className="w-full min-w-0 font-medium sm:w-auto sm:flex-1">{b.title}</span>
                    <span className="font-mono text-xs text-[var(--dim)]">{b.kind === "complete_update" ? "COMPLETE UPDATE" : "PRIORITIES"} · by {b.generatedBy} · {fmtDate(b.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
            {d.priorityTasks.length > 0 && (
              <p className="mt-3 text-sm text-[var(--dim)]">
                {d.priorityTasks.length} priorit{d.priorityTasks.length === 1 ? "y" : "ies"} turned into tasks so far — {d.priorityTasks.filter((l) => l.taskDone).length} done.
              </p>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Professional collaboration — Connect.                            */
/* ------------------------------------------------------------------ */

function DecideApprovalForm({ projectId, approval, refresh }: {
  projectId: number;
  approval: Coordination["approvals"][number];
  refresh: () => void;
}) {
  const [decidedBy, setDecidedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const decide = useMutation({
    mutationFn: (status: "approved" | "rejected" | "changes_requested") =>
      api.saveApproval({
        id: approval.id, projectId, division: approval.division, title: approval.title,
        requestedFrom: approval.requestedFrom, status, dueDate: approval.dueDate,
        decisionNotes: notes.trim(), decidedBy: decidedBy.trim(),
      }),
    onSuccess: () => { setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That decision wasn't recorded.")),
  });
  return (
    <form className="mt-2 flex flex-col gap-2"
      onSubmit={(e) => { e.preventDefault(); }}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input value={decidedBy} onChange={(e) => setDecidedBy(e.target.value)}
          placeholder="Decided by — named person" aria-label="Decided by — named person" className={`${inputCls} min-w-0 flex-1`} {...FIELDS.saveApproval.decidedBy} />
        <input value={notes} onChange={(e) => setNotes(e.target.value)}
          placeholder="Decision notes (why)" aria-label="Decision notes" className={`${inputCls} min-w-0 flex-1`} {...FIELDS.saveApproval.decisionNotes} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={decide.isPending || !decidedBy.trim()}
          onClick={() => decide.mutate("approved")} className={primaryBtn}>Approve</button>
        <button type="button" disabled={decide.isPending || !decidedBy.trim()}
          onClick={() => decide.mutate("changes_requested")} className={ghostBtn}>Changes requested</button>
        <button type="button" disabled={decide.isPending || !decidedBy.trim()}
          onClick={() => decide.mutate("rejected")} className={ghostBtn}>Reject</button>
      </div>
      {error && <p role="alert" className="text-sm text-[var(--danger-soft)]">{error}</p>}
      <span className="hidden">{projectId}</span>
    </form>
  );
}

export function CollaborationPanel({ projectId, invalidate, goTab }: {
  projectId: number; invalidate: () => void; goTab: (t: string) => void;
}) {
  const coord = useCoordination(projectId);
  const refresh = useCoordinationRefresh(projectId, invalidate);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [invName, setInvName] = useState("");
  const [invEmail, setInvEmail] = useState("");
  const [invRole, setInvRole] = useState("Viewer");
  const [invLevel, setInvLevel] = useState<"viewer" | "contributor" | "approver" | "admin">("viewer");
  const [invType, setInvType] = useState<"external" | "internal">("external");
  const d = coord.data;
  const invite = useMutation({
    mutationFn: () => api.saveInvitation({
      id: null, projectId, name: invName.trim(), email: invEmail.trim(),
      organisation: "", role: invRole, division: "connect", status: "sent",
      message: "", sentDate: new Date().toISOString().slice(0, 10),
      collaboratorType: invType, permissions: "", accessLevel: invLevel,
    }),
    onSuccess: (r) => {
      setNotice(r.inviteCode
        ? `Invitation sent to ${invEmail.trim()}. Single-use code: ${r.inviteCode} — send it to them; they sign in with that email and enter the code to claim this one project.`
        : `Invitation recorded for ${invEmail.trim()}.`);
      setError(""); setInvName(""); setInvEmail(""); refresh();
    },
    onError: (e) => setError(errMsg(e, "The invitation wasn't sent.")),
  });
  return (
    <Panel id="coordination" title="Coordination & collaboration"
      sub="Who is on this project, what each person may do, who was invited and what they can actually open, and every approval with who decided it — plus the feed of who did what, when. A person appears here only when a real record exists.">
      {coord.isPending && <p className="mt-4 text-sm text-[var(--dim)]">Reading the coordination record…</p>}
      {coord.isError && <p className="mt-4 text-sm text-[var(--dim)]">The coordination read didn't load — retry from Connect.</p>}
      {d && (
        <div className="mt-4 space-y-6">
          <div>
            <h4 className="text-base font-bold">Roles &amp; permissions</h4>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              Viewer reads only · Contributor edits records · Approver decides approvals and BOQ proposals ·
              Admin manages the team. {d.team.length === 0 ? "Nobody is on the team yet — add people in the Project team panel above." : `${d.team.length} person${d.team.length === 1 ? "" : "s"} on the team.`}{" "}
              {d.counts.pendingApprovals > 0 && `${d.counts.pendingApprovals} approval${d.counts.pendingApprovals === 1 ? "" : "s"} still pending.`}
            </p>
            <ul className="mt-3 space-y-2">
              {d.capabilities.map((c) => (
                <li key={c.capability} className="flex flex-wrap items-baseline gap-x-3 rounded-lg border border-[var(--border)] px-3 py-2 text-sm">
                  <span className="min-w-40 font-semibold">{c.label}</span>
                  <span className="text-[var(--dim)]">{c.roles.join(" · ")}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-base font-bold">Invitations &amp; access</h4>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              A sent or accepted invitation creates a real access grant for <em>this project only</em>. The
              invited person signs in with the invited email and enters the single-use code to claim it —
              registering the email alone opens nothing. Draft, declined and revoked invitations grant
              nothing. {d.counts.grantsActive > 0 ? `${d.counts.grantsActive} grant${d.counts.grantsActive === 1 ? "" : "s"} active.` : "No access grant is active yet."}
            </p>
            {d.invitations.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--dim)]">Nobody has been invited to this project yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {d.invitations.map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                    <span className="w-full min-w-0 font-semibold sm:w-auto sm:flex-1">{inv.name}</span>
                    <span className="text-[var(--dim)]">{inv.email || "no email recorded"}{inv.organisation ? ` · ${inv.organisation}` : ""}</span>
                    <span className="font-mono text-xs text-[var(--dim)]">{inv.role} · {inv.collaboratorType} · {inv.accessLevel}</span>
                    <StatusChip status={inv.status} />
                    <span className="font-mono text-xs text-[var(--dim)]">GRANT: {inv.grantStatus.toUpperCase()}</span>
                  </li>
                ))}
              </ul>
            )}
            <form className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.9fr)_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                if (!invName.trim() || !invEmail.trim()) { setError("Name and email — the code goes to that email."); return; }
                invite.mutate();
              }}>
              <Field label="Name"><input value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="Person's name" className={inputCls} {...FIELDS.saveInvitation.name} /></Field>
              <Field label="Email"><input value={invEmail} onChange={(e) => setInvEmail(e.target.value)} placeholder="Email for the invite code" className={inputCls} {...FIELDS.saveInvitation.email} /></Field>
              <Field label="Role">
                <select value={invRole} onChange={(e) => setInvRole(e.target.value)} className={inputCls}>
                  {["Viewer", "Architect", "Structural engineer", "MEP engineer", "Quantity surveyor", "Contractor", "Client"].map((r) => <option key={r}>{r}</option>)}
                </select>
              </Field>
              <Field label="Access">
                <select value={invLevel} onChange={(e) => setInvLevel(e.target.value as typeof invLevel)} className={inputCls}>
                  <option value="viewer">Viewer — read only</option>
                  <option value="contributor">Contributor — edit records</option>
                  <option value="approver">Approver — decide approvals</option>
                  <option value="admin">Admin — manage team</option>
                </select>
              </Field>
              <Field label="Type">
                <select value={invType} onChange={(e) => setInvType(e.target.value as typeof invType)} className={inputCls}>
                  <option value="external">External — free, this project</option>
                  <option value="internal">Internal — paid seat</option>
                </select>
              </Field>
              <button type="submit" disabled={invite.isPending} className={`${primaryBtn} self-end`}>
                {invite.isPending ? "Sending…" : "Send invitation"}
              </button>
            </form>
            <ErrorLine error={error} />
            {notice && <p className="mt-2 break-words text-sm text-[var(--accent-soft)]">{notice}</p>}
          </div>

          <div>
            <h4 className="text-base font-bold">Approvals — the decision trail</h4>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              Every approval names who requested it, who decided it, when, and why. A decision needs a
              named person — and a viewer or contributor on the team cannot be recorded as the approver.
            </p>
            {d.approvals.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--dim)]">No approvals requested yet.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {d.approvals.map((a) => (
                  <li key={a.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="w-full min-w-0 font-semibold sm:w-auto sm:flex-1">{a.title}</span>
                      <StatusChip status={a.status} />
                    </div>
                    <p className="mt-1 text-sm text-[var(--dim)]">
                      {a.division} · requested from {a.requestedFrom || "not named"}
                      {a.dueDate ? ` · due ${a.dueDate}` : ""}
                      {a.decidedBy ? ` · decided by ${a.decidedBy}${a.decidedAt ? ` on ${fmtDate(a.decidedAt)}` : ""}` : " · not decided yet"}
                    </p>
                    {a.decisionNotes && <p className="mt-1 text-sm leading-relaxed">“{a.decisionNotes}”</p>}
                    {a.status === "pending" && <DecideApprovalForm projectId={projectId} approval={a} refresh={refresh} />}
                  </li>
                ))}
              </ul>
            )}
            {d.decisions.length > 0 && (
              <div className="mt-4">
                <h5 className="text-sm font-bold">Decisions on record</h5>
                <ul className="mt-2 divide-y divide-[var(--border)]">
                  {d.decisions.map((dec) => (
                    <li key={dec.id} className="flex flex-wrap items-baseline gap-x-3 py-2 text-sm">
                      <span className="w-full min-w-0 font-medium sm:w-auto sm:flex-1">{dec.title}</span>
                      <StatusChip status={dec.status} />
                      <span className="text-[var(--dim)]">
                        {dec.decidedBy ? `by ${dec.decidedBy}` : "undecided"}
                        {dec.responsiblePerson ? ` · owner: ${dec.responsiblePerson}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {d.reviewCommentTasks.length > 0 && (
              <div className="mt-4">
                <h5 className="text-sm font-bold">Client review comments that became tasks</h5>
                <ul className="mt-2 divide-y divide-[var(--border)]">
                  {d.reviewCommentTasks.map((l) => (
                    <li key={l.taskId} className="flex flex-wrap items-baseline gap-x-3 py-2 text-sm">
                      <span className="w-full min-w-0 font-medium sm:w-auto sm:flex-1">{l.taskTitle}</span>
                      <span className="text-[var(--dim)]">owner: {l.assignee || "not named"} · {l.taskDone ? `done${l.resolvedBy ? `, resolved by ${l.resolvedBy}` : " — resolver not recorded"}` : "open"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div>
            <h4 className="text-base font-bold">Coordination feed — who did what, when</h4>
            {d.feed.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--dim)]">Nothing on the feed yet — the first recorded action on this project will appear here, with who did it.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {d.feed.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-baseline gap-x-3 rounded-lg border border-[var(--border)] px-3 py-2 text-sm">
                    <span className="font-semibold">{f.actor}</span>
                    <span className="min-w-0 flex-1">{f.action}{f.entity ? ` — ${f.entity}` : ""}</span>
                    <span className="font-mono text-xs text-[var(--dim)]">{f.division || "project"} · {fmtWhen(f.createdAt)}</span>
                    {f.detail && <span className="w-full text-[13px] leading-relaxed text-[var(--dim)]">{f.detail}</span>}
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={() => goTab("intelligence")} className={`${ghostBtn} mt-3`}>Open the Director in Intelligence →</button>
          </div>
        </div>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Offline-first field work — Build.                                */
/* ------------------------------------------------------------------ */

type PhoneQueued =
  | { type: "record"; record: { kind: string; title: string; date: string; status: string; location: string; assignee: string; weather: string; crew: number | null; detail: string; documentId: number | null; roomId: number | null } }
  | { type: "task"; id: number; title: string };

function readPhoneQueue(projectId: number): PhoneQueued[] {
  try {
    return JSON.parse(localStorage.getItem(`archsphere-field-${projectId}`) ?? "[]") as PhoneQueued[];
  } catch { return []; }
}

function storePhoneQueue(projectId: number, q: PhoneQueued[]) {
  try { localStorage.setItem(`archsphere-field-${projectId}`, JSON.stringify(q)); } catch { /* private mode */ }
}

function VersionCard({ label, json, tone }: { label: string; json: string; tone: "offline" | "online" }) {
  let obj: Record<string, unknown> | null = null;
  try { obj = JSON.parse(json) as Record<string, unknown>; } catch { obj = null; }
  if (!obj) {
    return (
      <div className={`rounded-lg border px-3 py-2 text-sm ${tone === "offline" ? "border-[color-mix(in_srgb,var(--accent)_45%,transparent)]" : "border-[var(--border)]"}`}>
        <p className="font-bold">{label}</p>
        <p className="text-[var(--dim)]">The record was deleted online — there is no online version to show.</p>
      </div>
    );
  }
  return (
    <div className={`rounded-lg border px-3 py-2 text-sm ${tone === "offline" ? "border-[color-mix(in_srgb,var(--accent)_45%,transparent)]" : "border-[var(--border)]"}`}>
      <p className="font-bold">{label}</p>
      <dl className="mt-1 space-y-0.5">
        {Object.entries(obj).filter(([k]) => !["id"].includes(k)).map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="w-20 shrink-0 font-mono text-xs text-[var(--dim)]">{k}</dt>
            <dd className="min-w-0 break-words">{String(v ?? "—")}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ConflictCard({ change, refresh }: {
  change: OfflineWork["changes"][number]; refresh: () => void;
}) {
  const [resolvedBy, setResolvedBy] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const resolve = useMutation({
    mutationFn: (resolution: "kept_offline" | "kept_online") =>
      api.resolveOfflineConflict({ id: change.id, resolution, resolvedBy: resolvedBy.trim(), note: note.trim() }),
    onSuccess: (r) => { setDone(r.note); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That conflict wasn't resolved.")),
  });
  return (
    <div className="rounded-xl border border-[color-mix(in_srgb,var(--danger)_50%,transparent)] px-4 py-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="min-w-0 flex-1 font-semibold">
          Conflict — {change.recordKind === "task" ? "task" : "field record"} #{change.recordId ?? "new"} ({change.action})
        </span>
        <StatusChip status="conflict" />
      </div>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Changed offline by {change.offlineBy} ({fmtWhen(change.offlineAt)}) and changed online
        {change.onlineBy ? ` by ${change.onlineBy}` : " — the audit trail does not say who changed it online"}
        {change.onlineAt ? ` (${fmtWhen(change.onlineAt)})` : ""}. Nothing has been overwritten — choose which version stands.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <VersionCard label="Offline version — as it was changed on site" json={change.payload} tone="offline" />
        <VersionCard label="Online version — as it stands now" json={change.onlineVersion} tone="online" />
      </div>
      {done ? (
        <p className="mt-3 text-sm text-[var(--accent-soft)]">{done}</p>
      ) : (
        <form className="mt-3 flex flex-col gap-2" onSubmit={(e) => e.preventDefault()}>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={resolvedBy} onChange={(e) => setResolvedBy(e.target.value)}
              placeholder="Resolved by — named person" aria-label="Resolved by — named person" className={`${inputCls} min-w-0 flex-1`} {...FIELDS.resolveOfflineConflict.resolvedBy} />
            <input value={note} onChange={(e) => setNote(e.target.value)}
              placeholder="Why this version? (optional)" aria-label="Resolution note" className={`${inputCls} min-w-0 flex-1`} {...FIELDS.resolveOfflineConflict.note} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={resolve.isPending || !resolvedBy.trim()}
              onClick={() => resolve.mutate("kept_offline")} className={primaryBtn}>
              Keep the offline version
            </button>
            <button type="button" disabled={resolve.isPending || !resolvedBy.trim()}
              onClick={() => resolve.mutate("kept_online")} className={ghostBtn}>
              Keep the online version
            </button>
          </div>
          {error && <p role="alert" className="text-sm text-[var(--danger-soft)]">{error}</p>}
        </form>
      )}
    </div>
  );
}

export function OfflinePanel({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const off = useOfflineWork(p.id);
  const refresh = useCoordinationRefresh(p.id, invalidate);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [packBy, setPackBy] = useState("");
  const [packNote, setPackNote] = useState("");
  const [syncBy, setSyncBy] = useState("");
  const [phoneQueue, setPhoneQueue] = useState<PhoneQueued[]>(() => readPhoneQueue(p.id));
  const [queueTaskId, setQueueTaskId] = useState("");
  const [queueDone, setQueueDone] = useState(true);
  const [queueAssignee, setQueueAssignee] = useState("");
  const [queueBy, setQueueBy] = useState("");
  const [fieldKind, setFieldKind] = useState("daily_log");
  const [fieldTitle, setFieldTitle] = useState("");
  const [fieldDate, setFieldDate] = useState(new Date().toISOString().slice(0, 10));
  const [fieldDetail, setFieldDetail] = useState("");
  const d = off.data;
  const openTasks = data.tasks.filter((t) => !t.done);

  const pack = useMutation({
    mutationFn: () => api.createOfflinePack({ projectId: p.id, createdBy: packBy.trim(), note: packNote.trim() }),
    onSuccess: (r) => { setNotice(r.note); setError(""); setPackBy(""); setPackNote(""); refresh(); },
    onError: (e) => setError(errMsg(e, "The pack wasn't saved.")),
  });
  const queue = useMutation({
    mutationFn: (args: { recordKind: "task" | "field_record"; recordId: number | null; action: "create" | "update"; payload: string; baseVersion: string; offlineBy: string; offlineAt: string }) =>
      api.queueOfflineChange({ projectId: p.id, ...args }),
    onSuccess: () => { setNotice("Queued on the server — tap Sync when you are back online, or sync it now."); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That change wasn't queued.")),
  });
  const sync = useMutation({
    mutationFn: (id: number) => api.syncOfflineChange({ id, syncedBy: syncBy.trim() }),
    onSuccess: (r) => { setNotice(r.note); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Sync didn't go through — the change is still queued.")),
  });
  const moveFromPhone = useMutation({
    mutationFn: async (item: PhoneQueued) => {
      const now = new Date().toISOString();
      if (item.type === "record") {
        await api.queueOfflineChange({
          projectId: p.id, recordKind: "field_record", recordId: null, action: "create",
          payload: JSON.stringify(item.record), baseVersion: "null",
          offlineBy: queueBy.trim() || "Site team", offlineAt: now,
        });
      } else {
        const task = data.tasks.find((t) => t.id === item.id);
        if (!task) throw new Error("That task is no longer on the project — its queued update has nowhere to go.");
        await api.queueOfflineChange({
          projectId: p.id, recordKind: "task", recordId: task.id, action: "update",
          payload: JSON.stringify({ done: true, assignee: task.assignee }),
          baseVersion: JSON.stringify({ id: task.id, title: task.title, done: task.done, assignee: task.assignee, division: task.division }),
          offlineBy: queueBy.trim() || "Site team", offlineAt: now,
        });
      }
      return item;
    },
    onSuccess: (item) => {
      const rest = phoneQueue.filter((q) => q !== item);
      setPhoneQueue(rest);
      storePhoneQueue(p.id, rest);
      setNotice("Moved to the server queue — it now has a conflict check when it syncs.");
      refresh();
    },
    onError: (e) => setError(errMsg(e, "That queued item wasn't moved.")),
  });

  return (
    <Panel id="offline-work" title="Offline-first field work"
      sub="Site work with poor signal: what the site team took offline, what changed while offline, and what happens when it syncs. A record that moved online becomes a conflict with both versions shown — never a silent overwrite.">
      {off.isPending && <p className="mt-4 text-sm text-[var(--dim)]">Reading the offline record…</p>}
      {off.isError && <p className="mt-4 text-sm text-[var(--dim)]">The offline read didn't load — retry from Build.</p>}
      {d && (
        <div className="mt-4 space-y-6">
          <div className="grid gap-3 lg:grid-cols-3">
            <div className="rounded-xl border border-[color-mix(in_srgb,var(--success)_45%,transparent)] px-4 py-3">
              <p className="text-sm font-bold text-[var(--success)]">Works offline on the phone</p>
              <ul className="mt-1.5 space-y-1 text-sm leading-relaxed text-[var(--dim)]">
                {d.scope.worksOffline.map((s) => <li key={s}>• {s}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-[var(--border)] px-4 py-3">
              <p className="text-sm font-bold">Needs a connection</p>
              <ul className="mt-1.5 space-y-1 text-sm leading-relaxed text-[var(--dim)]">
                {d.scope.needsConnection.map((s) => <li key={s}>• {s}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-[var(--border)] px-4 py-3">
              <p className="text-sm font-bold">Needs the native app (not this browser version)</p>
              <ul className="mt-1.5 space-y-1 text-sm leading-relaxed text-[var(--dim)]">
                {d.scope.needsNativeApp.map((s) => <li key={s}>• {s}</li>)}
              </ul>
            </div>
          </div>

          <div>
            <h4 className="text-base font-bold">Offline pack — what went to site</h4>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              Available to pack right now: {d.available.documents} document{d.available.documents === 1 ? "" : "s"}, {d.available.openTasks} open task{d.available.openTasks === 1 ? "" : "s"}, {d.available.fieldRecords} field record{d.available.fieldRecords === 1 ? "" : "s"}.
              The pack is a manifest — the list of what the site team was working from. In this browser
              version the files themselves still need a connection to open.
            </p>
            <form className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                if (!packBy.trim()) { setError("Who is taking this pack to site? Name the person."); return; }
                pack.mutate();
              }}>
              <div className="min-w-0 flex-1">
                <label className={labelCls} htmlFor="pack-by">Packed by (named person)</label>
                <input id="pack-by" value={packBy} onChange={(e) => setPackBy(e.target.value)} placeholder="e.g. Fatai Ogianalu" className={inputCls} {...FIELDS.createOfflinePack.createdBy} />
              </div>
              <div className="min-w-0 flex-1">
                <label className={labelCls} htmlFor="pack-note">Note (optional)</label>
                <input id="pack-note" value={packNote} onChange={(e) => setPackNote(e.target.value)} placeholder="e.g. Tuesday site visit, Block A" className={inputCls} {...FIELDS.createOfflinePack.note} />
              </div>
              <button type="submit" disabled={pack.isPending} className={`${primaryBtn} shrink-0`}>
                {pack.isPending ? "Saving…" : "Save an offline pack"}
              </button>
            </form>
            {d.packs.length > 0 && (
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {d.packs.map((pk) => (
                  <li key={pk.id} className="flex flex-wrap items-baseline gap-x-3 py-2 text-sm">
                    <span className="w-full min-w-0 font-medium sm:w-auto sm:flex-1">
                      Pack #{pk.id} — {pk.documents} documents · {pk.openTasks} open tasks · {pk.fieldRecords} field records
                    </span>
                    <span className="text-[var(--dim)]">by {pk.createdBy} · {fmtWhen(pk.createdAt)}{pk.note ? ` · ${pk.note}` : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {phoneQueue.length > 0 && (
            <div>
              <h4 className="text-base font-bold">On this phone — waiting to sync</h4>
              <p className="mt-0.5 text-sm text-[var(--dim)]">
                {phoneQueue.length} item{phoneQueue.length === 1 ? "" : "s"} queued on this phone by the field loop below.
                Move one to the server queue and it gains a conflict check at sync; or sync it straight from the field loop.
              </p>
              <ul className="mt-3 space-y-2">
                {phoneQueue.map((q, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-3 rounded-xl border border-[color-mix(in_srgb,var(--amber)_50%,transparent)] px-4 py-3">
                    <span className="min-w-0 flex-1 text-sm">
                      {q.type === "record" ? `${q.record.title} (${q.record.kind.replace(/_/g, " ")}, ${q.record.date})` : `Task: ${q.title} — mark done`}
                    </span>
                    <button type="button" disabled={moveFromPhone.isPending}
                      onClick={() => moveFromPhone.mutate(q)} className={ghostBtn}>
                      Move to server queue
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-[var(--dim)]">Queued as: {queueBy.trim() || "Site team"} — set your name in “Record an offline change” below and it is used here too.</p>
            </div>
          )}

          <div>
            <h4 className="text-base font-bold">Record an offline change</h4>
            <p className="mt-0.5 text-sm text-[var(--dim)]">
              For a change made with no signal: queue it with the record as it was seen offline, then sync it.
              If the record moved online meanwhile, sync holds it as a conflict instead of overwriting.
            </p>
            <div className="mt-3 grid gap-4 lg:grid-cols-2">
              <form className="rounded-xl border border-[var(--border)] px-4 py-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const task = openTasks.find((t) => t.id === Number(queueTaskId));
                  if (!task) { setError("Pick an open task first."); return; }
                  if (!queueBy.trim()) { setError("Who made this change offline? Name the person."); return; }
                  queue.mutate({
                    recordKind: "task", recordId: task.id, action: "update",
                    payload: JSON.stringify({ done: queueDone, assignee: queueAssignee.trim() || task.assignee }),
                    baseVersion: JSON.stringify({ id: task.id, title: task.title, done: task.done, assignee: task.assignee, division: task.division }),
                    offlineBy: queueBy.trim(), offlineAt: new Date().toISOString(),
                  });
                }}>
                <p className="text-sm font-bold">Task update</p>
                <div className="mt-2 space-y-2">
                  <Field label="Task">
                    <select value={queueTaskId} onChange={(e) => setQueueTaskId(e.target.value)} className={inputCls}>
                      <option value="">Pick an open task…</option>
                      {openTasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                    </select>
                  </Field>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={queueDone} onChange={(e) => setQueueDone(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
                    Mark done offline
                  </label>
                  <Field label="Owner after the change">
                    <input value={queueAssignee} onChange={(e) => setQueueAssignee(e.target.value)} placeholder="Leave blank to keep the current owner" className={inputCls} />
                  </Field>
                  <Field label="Changed offline by (named person)">
                    <input value={queueBy} onChange={(e) => setQueueBy(e.target.value)} placeholder="e.g. Site engineer" className={inputCls} {...FIELDS.queueOfflineChange.offlineBy} />
                  </Field>
                  <button type="submit" disabled={queue.isPending} className={primaryBtn}>Queue task update</button>
                </div>
              </form>
              <form className="rounded-xl border border-[var(--border)] px-4 py-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!fieldTitle.trim() || !fieldDate) { setError("A field record needs a title and a date."); return; }
                  if (!queueBy.trim()) { setError("Who made this change offline? Name the person."); return; }
                  queue.mutate({
                    recordKind: "field_record", recordId: null, action: "create",
                    payload: JSON.stringify({
                      kind: fieldKind, title: fieldTitle.trim(), date: fieldDate,
                      status: "filed", location: "", assignee: queueBy.trim(),
                      weather: "", crew: null, detail: fieldDetail.trim(),
                      documentId: null, roomId: null,
                    }),
                    baseVersion: "null", offlineBy: queueBy.trim(), offlineAt: new Date().toISOString(),
                  });
                  setFieldTitle(""); setFieldDetail("");
                }}>
                <p className="text-sm font-bold">New field record</p>
                <div className="mt-2 space-y-2">
                  <Field label="Kind">
                    <select value={fieldKind} onChange={(e) => setFieldKind(e.target.value)} className={inputCls}>
                      <option value="daily_log">Daily log</option>
                      <option value="inspection">Inspection</option>
                      <option value="punch">Punch item</option>
                      <option value="submittal">Submittal</option>
                    </select>
                  </Field>
                  <Field label="Title">
                    <input value={fieldTitle} onChange={(e) => setFieldTitle(e.target.value)} placeholder="e.g. Block A — slab pour, day 2" className={inputCls} />
                  </Field>
                  <Field label="Date">
                    <input type="date" value={fieldDate} onChange={(e) => setFieldDate(e.target.value)} className={inputCls} />
                  </Field>
                  <Field label="What happened">
                    <textarea value={fieldDetail} onChange={(e) => setFieldDetail(e.target.value)} rows={2} placeholder="Weather, crew, what actually happened" className={inputCls} />
                  </Field>
                  <Field label="Recorded offline by (named person)">
                    <input value={queueBy} onChange={(e) => setQueueBy(e.target.value)} placeholder="e.g. Site engineer" className={inputCls} {...FIELDS.queueOfflineChange.offlineBy} />
                  </Field>
                  <button type="submit" disabled={queue.isPending} className={primaryBtn}>Queue field record</button>
                </div>
              </form>
            </div>
            <ErrorLine error={error} />
            {notice && <p className="mt-2 text-sm text-[var(--accent-soft)]">{notice}</p>}
          </div>

          <div>
            <h4 className="text-base font-bold">Server queue — sync &amp; conflicts</h4>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <label className={labelCls} htmlFor="sync-by">Syncing as (named person)</label>
                <input id="sync-by" value={syncBy} onChange={(e) => setSyncBy(e.target.value)} placeholder="e.g. Fatai Ogianalu" className={inputCls} {...FIELDS.syncOfflineChange.syncedBy} />
              </div>
              <button type="button" onClick={() => goTab("connect")} className={ghostBtn}>Open Connect — team &amp; approvals →</button>
            </div>
            {d.changes.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--dim)]">Nothing queued on the server yet — queue a task update or a field record above, or move one from this phone's queue.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {d.changes.map((c) => (
                  <li key={c.id}>
                    {c.status === "conflict" ? (
                      <ConflictCard change={c} refresh={refresh} />
                    ) : (
                      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
                        <span className="min-w-0 flex-1 text-sm">
                          <span className="font-semibold">
                            {c.recordKind === "task" ? "Task" : "Field record"} #{c.recordId ?? "new"} ({c.action})
                          </span>
                          <span className="text-[var(--dim)]"> — offline by {c.offlineBy} · {fmtWhen(c.offlineAt)}
                            {c.status === "resolved" ? ` · resolved by ${c.resolvedBy} — ${c.resolution === "kept_offline" ? "offline version kept" : "online version kept"}` : ""}
                            {c.resolutionNote ? ` · ${c.resolutionNote}` : ""}
                          </span>
                        </span>
                        <StatusChip status={c.status} />
                        {c.status === "queued" && (
                          <button type="button" disabled={sync.isPending || !syncBy.trim()}
                            onClick={() => sync.mutate(c.id)} className={primaryBtn}>
                            {sync.isPending ? "Syncing…" : "Sync now"}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}
