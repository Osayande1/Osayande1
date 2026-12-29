/**
 * Global Directive Phase 3 — Architectural and Design Intelligence,
 * in Studio where the designing happens.
 *
 * Four things, built on what already exists — nothing rebuilt:
 *
 *  (1) Live Architectural Experience — the client-facing view of the
 *      SAME model, not a copy: the presentation, guided tour, day /
 *      dusk / night and lighting presets, furnished interiors, the
 *      exploded model and the plan/section sheets all drive the one
 *      model above (RenderView / Model3D / StudioDrawings). Labelled
 *      honestly as the browser version: near-live by polling, no
 *      real-time sync, no shared cursor, no voice/video, no VR/AR,
 *      no streaming.
 *  (2) Client comments pinned to viewpoints become TASKS: one task
 *      per comment, with a named owner and status and a link back to
 *      the comment, its viewpoint and its room. Resolving the task is
 *      recorded by a named person, and the comment is marked
 *      addressed by that same resolution. No comment is silently lost.
 *  (3) Design intelligence in Studio — the Phase 2 shared engines
 *      (Director's priorities, Design-to-Cost position, pending
 *      change proposals and cost options) surfaced in context while
 *      designing, plus the Change Impact Engine's staircase report
 *      run from Studio and saved as a proposal. The generative
 *      alternatives and the change preview themselves live in
 *      Intelligence above (Master Phase 6) — this panel does not
 *      duplicate them.
 *  (4) The STYLARC 7-step client journey (Understand, Align,
 *      Explore, Experience, Consider, Connect, Develop) as a guided
 *      workflow over the real project record: each step shows what is
 *      done and what is outstanding from recorded data, never a fake
 *      completed journey.
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { STAGES, fmtDate, money } from "./data";
import type { Detail } from "./analysis";
import {
  Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn,
} from "./ui";
import { jumpTo } from "./DivisionChrome";
import { JOURNEY_STEPS, currentJourneyStep, stepDone } from "./Experience";
import { liveScene } from "./LiveExperience";

type Shared = ApiResponse<typeof api, "getSharedIntelligence">;
type StairReport = ApiResponse<typeof api, "simulateStaircaseMove">;
type CommentTaskLink = ApiResponse<typeof api, "getReviewCommentTasks">["links"][number];

const fmtWhen = (d: string | null | undefined) => {
  if (!d) return "—";
  const dt = new Date(d);
  return Number.isNaN(dt.getTime()) ? "—"
    : dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
const signed = (currency: string, n: number) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(currency, Math.abs(n))}`;

/** The STYLARC 7 steps, each sitting over the app's own 7-step journey. */
const STYLARC_STEPS = [
  { name: "Understand", appStep: 1, what: "Discover the vision together — the brief, the mood board, the plot." },
  { name: "Align", appStep: 2, what: "Agree the concept. Nothing advances without the client's green light." },
  { name: "Explore", appStep: 3, what: "First renders of the design — day, dusk and night, from the real model." },
  { name: "Experience", appStep: 4, what: "Walk through it together and leave comments pinned to rooms and viewpoints." },
  { name: "Consider", appStep: 5, what: "The final approved design, published as drawings the client can hold." },
  { name: "Connect", appStep: 6, what: "The full plan set, approved and ready for permits and construction." },
  { name: "Develop", appStep: 7, what: "Handover — the complete pack, and the twin that lives on after." },
] as const;

export function DesignIntelligencePanel({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const qc = useQueryClient();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["review-comment-tasks", p.id] });
    qc.invalidateQueries({ queryKey: ["shared-intelligence", p.id] });
    qc.invalidateQueries({ queryKey: ["live-state", p.id] });
    invalidate();
  };
  const fail = (fallback: string) => (e: unknown) => { setError(errMsg(e, fallback)); setDone(""); };
  const succeed = (msg: string) => () => { setDone(msg); setError(""); refresh(); };

  /* ---- (2) Comment → task links ---- */
  const commentTasks = useQuery({
    queryKey: ["review-comment-tasks", p.id],
    queryFn: () => api.getReviewCommentTasks({ projectId: p.id }),
  });
  const linkOf = (commentId: number) =>
    (commentTasks.data?.links ?? []).find((l) => l.commentId === commentId) ?? null;
  const [madeBy, setMadeBy] = useState("");
  const [assignees, setAssignees] = useState<Record<number, string>>({});
  const [priorities, setPriorities] = useState<Record<number, "low" | "normal" | "high">>({});
  const [resolvedBy, setResolvedBy] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState<Record<number, string>>({});

  const makeTask = useMutation({
    mutationFn: (commentId: number) => api.createTaskFromReviewComment({
      reviewCommentId: commentId,
      assignee: (assignees[commentId] ?? "").trim(),
      priority: priorities[commentId] ?? "normal",
      createdBy: madeBy.trim(),
    }),
    onSuccess: (r) => succeed(`Task created for ${r.title.slice(0, 80)}… — the comment stays open until the task is resolved by a named person.`)(),
    onError: fail("That comment couldn't become a task."),
  });
  const resolveTask = useMutation({
    mutationFn: (link: CommentTaskLink) => api.resolveReviewCommentTask({
      taskId: link.taskId, resolvedBy: resolvedBy.trim(),
      note: (resolutionNotes[link.taskId] ?? "").trim(),
    }),
    onSuccess: (r) => { setResolvedBy(""); succeed(r.note)(); },
    onError: fail("That task couldn't be resolved."),
  });
  const reopenTask = useMutation({
    mutationFn: (link: CommentTaskLink) => api.reopenReviewCommentTask({
      taskId: link.taskId, reopenedBy: resolvedBy.trim(),
    }),
    onSuccess: (r) => { setResolvedBy(""); succeed(r.note)(); },
    onError: fail("That task couldn't be reopened."),
  });

  /* ---- (3) Phase 2 shared engines, in Studio ---- */
  const shared = useQuery({
    queryKey: ["shared-intelligence", p.id],
    queryFn: () => api.getSharedIntelligence({ projectId: p.id }),
  });
  const s: Shared | undefined = shared.data;
  const [stairReport, setStairReport] = useState<StairReport | null>(null);
  const [requestedFrom, setRequestedFrom] = useState("");
  const runStaircase = useMutation({
    mutationFn: () => api.simulateStaircaseMove({ projectId: p.id }),
    onSuccess: (r) => {
      setStairReport(r); setError("");
      setDone("Change impact report — nothing has changed. Read the nine areas, then save it as a proposal for a named approver if the move should go ahead.");
    },
    onError: fail("The staircase report couldn't run."),
  });
  const saveStairProposal = useMutation({
    mutationFn: () => api.proposeChange({
      projectId: p.id,
      title: stairReport?.title ?? "Move the staircase — change impact report",
      description: (stairReport?.sections ?? [])
        .map((x) => `${x.area}: ${x.lines.join(" ")}`).join("\n"),
      targetKind: "manual", targetId: null, targetLabel: "",
      field: "", fromValue: "", toValue: "", unit: "",
      impactSummary: JSON.stringify(stairReport?.sections ?? []),
      costImpact: null, daysImpact: null,
      requestedFrom: requestedFrom.trim(),
    }),
    onSuccess: (r) => {
      setStairReport(null); setRequestedFrom("");
      succeed(`Saved as change proposal #${r.proposalId} with the full report in its description. The model has not moved — a named person decides in Intelligence.`)();
    },
    onError: fail("That report couldn't be saved as a proposal."),
  });

  /* ---- (1) Live Architectural Experience: views of the same model ---- */
  const findRoom = (re: RegExp) => data.rooms.find((r) => re.test(`${r.name} ${r.kind}`));
  const living = findRoom(/living|lounge|family/i);
  const kitchen = findRoom(/kitchen/i);
  const bedroom = findRoom(/primary bedroom|bedroom 1/i) ?? findRoom(/bedroom/i);
  const live = useQuery({
    queryKey: ["live-state", p.id],
    queryFn: () => api.getLiveState({ projectId: p.id }),
  });
  const openSessions = (live.data?.sessions ?? []).filter((x) => x.status === "open");

  /* ---- (4) STYLARC journey over the real record ---- */
  const current = currentJourneyStep(data);
  const journeyOf = (step: number) =>
    [...data.journey].reverse().find((j) => j.step === step);
  const stageDone = (i: number) =>
    data.stages.find((x) => x.stage === i)?.status === "done";
  const publishedDocs = data.documents.filter((d) => d.status === "published");
  const approvedDocs = data.documents.filter((d) => d.reviewStatus === "approved");
  const journeyRows = useMemo(() => STYLARC_STEPS.map((s) => {
    const app = JOURNEY_STEPS[s.appStep - 1]!;
    const decision = journeyOf(s.appStep);
    const doneLines: string[] = [];
    const outstanding: string[] = [];
    if (s.appStep === 1) {
      if (data.moodBoard.length) doneLines.push(`${data.moodBoard.length} mood-board item${data.moodBoard.length === 1 ? "" : "s"} record what the client loves.`);
      else outstanding.push("No mood board yet — add the colours, materials and styles the client loves.");
      if (data.rooms.length) doneLines.push(`${data.rooms.length} space${data.rooms.length === 1 ? "" : "s"} modelled from the brief.`);
      else outstanding.push("Nothing modelled yet.");
    } else if (s.appStep === 2) {
      if (decision?.decision === "approved") doneLines.push(`Concept approved${decision.decidedBy ? ` by ${decision.decidedBy}` : ""}${decision.notes ? ` — ${decision.notes}` : ""}.`);
      else if (decision?.decision === "changes_requested") outstanding.push(`Client requested changes${decision.decidedBy ? ` — ${decision.decidedBy}` : ""}: ${decision.notes || "no note recorded"}.`);
      else outstanding.push("Concept not approved yet — the green light is still outstanding.");
    } else if (s.appStep === 3) {
      if (data.rooms.length) doneLines.push(`${data.rooms.length} space${data.rooms.length === 1 ? "" : "s"} modelled — first renders (day, dusk, night) are available in Studio from the real model.`);
      else outstanding.push("Nothing modelled yet — no first renders to show.");
    } else if (s.appStep === 4) {
      if (data.reviewComments.length) doneLines.push(`${data.reviewComments.length} client comment${data.reviewComments.length === 1 ? "" : "s"} on record, pinned to rooms and viewpoints.`);
      else outstanding.push("No client comments yet — walk through it together in client review.");
      if (openSessions.length) doneLines.push(`${openSessions.length} review session${openSessions.length === 1 ? "" : "s"} open (code${openSessions.length === 1 ? "" : "s"} ${openSessions.map((x) => x.code).join(", ")}).`);
      else outstanding.push("No review session open — open one in Workflow → ARCHSPHERE LIVE.");
    } else if (s.appStep === 5) {
      if (publishedDocs.length) doneLines.push(`${publishedDocs.length} drawing${publishedDocs.length === 1 ? "" : "s"} published.`);
      else outstanding.push("Nothing published yet — the reveal waits on a published drawing.");
    } else if (s.appStep === 6) {
      if (approvedDocs.length) doneLines.push(`${approvedDocs.length} drawing${approvedDocs.length === 1 ? "" : "s"} approved.`);
      else outstanding.push("No drawing approved yet — the plan set is not ready for permits.");
    } else {
      const doneStages = [11, 12, 13].filter(stageDone);
      if (doneStages.length) doneLines.push(`${doneStages.length} of 3 handover / operations stages done (${doneStages.map((i) => STAGES[i]?.name).join(", ")}).`);
      const openStages = [11, 12, 13].filter((i) => !stageDone(i));
      if (openStages.length) outstanding.push(`Still open: ${openStages.map((i) => STAGES[i]?.name).join(", ")}.`);
      else if (!doneStages.length) outstanding.push("Handover, Operations and Maintenance are all still open.");
    }
    return {
      ...s, tab: app.tab, appName: app.name,
      status: stepDone(data, s.appStep) ? "Done" as const
        : s.appStep === current ? "Current" as const : "Outstanding" as const,
      decision, doneLines, outstanding,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [data, openSessions.length]);

  const openComments = data.reviewComments.filter((c) => c.status === "open").length;

  return (
    <Panel id="studio-design-intelligence"
      title="Design intelligence — Live Architectural Experience, comment tasks & the client journey"
      sub="Global Phase 3 in Studio: the client-facing view of the same model (not a copy), every client comment turned into a named task, the Director's priorities and the cost position while you design, and the STYLARC 7-step journey over the real project record. Design alternatives and change previews live in Intelligence above (Master Phase 6) — this panel does not duplicate them.">
      {error && <ErrorLine error={error} />}
      {done && (
        <p role="status" className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3 py-2 text-sm font-medium">
          {done}
        </p>
      )}

      {/* ---- (1) Live Architectural Experience ---- */}
      <section aria-label="Live Architectural Experience" className="mt-4">
        <h4 className="text-sm font-bold">Live Architectural Experience — one model, every view the client sees</h4>
        <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-[var(--dim)]">
          Every button below drives the same model in the 3D view above — exterior, furnished
          interiors, exploded model, plans and sections. Change the model and every view
          follows, because there is only one record. This is the browser version: what the
          client sees here is live in their browser, and comments arrive near-live by
          automatic refresh — not instant real-time sync, no shared cursor, no voice or
          video, no VR/AR, no streamed experience.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Client views of the same model">
          <button type="button" className={primaryBtn} onClick={() => liveScene({ scene: "exterior", scenario: "midday" })}>☀ Exterior — midday</button>
          <button type="button" className={ghostBtn} onClick={() => liveScene({ scene: "exterior", scenario: "dusk" })}>◐ Exterior — dusk</button>
          <button type="button" className={ghostBtn} onClick={() => liveScene({ scenario: "night" })}>☾ Night</button>
          <button type="button" className={ghostBtn} disabled={!living}
            title={living ? `Walk into ${living.name}` : "No living room modelled yet"}
            onClick={() => living && liveScene({ scene: "room", roomId: living.id, scenario: "midday" })}>
            Furnished {living ? living.name : "living room"}
          </button>
          <button type="button" className={ghostBtn} disabled={!kitchen}
            title={kitchen ? `Walk into ${kitchen.name}` : "No kitchen modelled yet"}
            onClick={() => kitchen && liveScene({ scene: "room", roomId: kitchen.id, scenario: "midday" })}>
            Furnished {kitchen ? kitchen.name : "kitchen"}
          </button>
          <button type="button" className={ghostBtn} disabled={!bedroom}
            title={bedroom ? `Walk into ${bedroom.name}` : "No bedroom modelled yet"}
            onClick={() => bedroom && liveScene({ scene: "room", roomId: bedroom.id, scenario: "dusk" })}>
            Upstairs — {bedroom ? bedroom.name : "bedroom"}
          </button>
          <button type="button" className={ghostBtn} onClick={() => liveScene({ scene: "exploded", scenario: "midday" })}>Exploded model — how it is put together</button>
          <button type="button" className={ghostBtn} onClick={() => jumpTo("studio-sheets")}>Floor plans &amp; section ↓</button>
          <button type="button" className={ghostBtn} onClick={() => liveScene({ scene: "tour", scenario: "golden" })}>▶ Guided tour</button>
          <button type="button" className={ghostBtn} onClick={() => jumpTo("studio-live")}>Start client presentation ↓</button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
          {data.rooms.length === 0
            ? "No model to show the client yet — model the spaces in Studio first, and every view above comes alive from the same record."
            : `${data.rooms.length} spaces modelled · ${openSessions.length} review session${openSessions.length === 1 ? "" : "s"} open · ${data.reviewComments.length} client comment${data.reviewComments.length === 1 ? "" : "s"} on record (${openComments} open).`}
        </p>
      </section>

      {/* ---- (2) Client comments become tasks ---- */}
      <section aria-label="Client comments become tasks" className="mt-6 border-t border-[var(--border)] pt-4" id="studio-review-tasks">
        <h4 className="text-sm font-bold">Client comments become tasks — none lost, none anonymous</h4>
        <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-[var(--dim)]">
          A comment pinned to a viewpoint or a room becomes one task: a named owner, a
          priority, a status, and a link back to the comment, its viewpoint and its room.
          Resolving the task is recorded by a named person, and the comment is marked
          addressed by that same resolution. A comment with a task can never be worked
          twice by accident — a second task is refused.
        </p>
        {commentTasks.isPending && <p className="mt-2 text-sm text-[var(--dim)]">Reading comment tasks…</p>}
        {commentTasks.isError && (
          <div className="mt-2">
            <ErrorLine error={errMsg(commentTasks.error, "Comment tasks couldn't be read.")} />
            <button type="button" className={`${ghostBtn} mt-2`} onClick={() => commentTasks.refetch()}>Try again</button>
          </div>
        )}
        <div className="mt-3 grid max-w-xl gap-2 sm:grid-cols-2">
          <Field label="Your name (the person making the task)">
            <input value={madeBy} onChange={(e) => setMadeBy(e.target.value)}
              placeholder="e.g. Fatai Ogianalu" className={inputCls}
              {...FIELDS.createTaskFromReviewComment.createdBy} />
          </Field>
          <Field label="Resolved / reopened by (named person)">
            <input value={resolvedBy} onChange={(e) => setResolvedBy(e.target.value)}
              placeholder="e.g. Fatai Ogianalu" className={inputCls}
              {...FIELDS.resolveReviewCommentTask.resolvedBy} />
          </Field>
        </div>
        {data.reviewComments.length === 0 ? (
          <Empty title="No client comments yet">
            Comments left in client review — in Connect, or in ARCHSPHERE LIVE above — appear
            here, pinned to their room and viewpoint. Each one becomes a named task below;
            until then, nothing is outstanding.
          </Empty>
        ) : (
          <ul className="mt-3 space-y-2">
            {data.reviewComments.map((c) => {
              const link = linkOf(c.id);
              const pinned = c.viewpointJson && c.viewpointJson !== "{}";
              return (
                <li key={c.id} className="rounded-md border border-[var(--border)] px-3.5 py-3">
                  <p className="break-words text-sm leading-relaxed">
                    <span className="font-bold">{c.authorName}</span>
                    {c.roomName ? <> on <span className="font-bold text-[var(--accent-soft)]">{c.roomName}</span></> : null}
                    {c.viewLabel ? <span className="text-[var(--dim)]"> · {c.viewLabel}</span> : null}
                    {pinned && <span className="text-[var(--dim)]"> · pinned to a saved viewpoint</span>}
                    <span className="text-[var(--dim)]"> · {fmtDate(c.createdAt.slice(0, 10))}</span>
                  </p>
                  <p className="mt-0.5 break-words text-sm leading-relaxed">“{c.body}”</p>
                  <p className="mt-1">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${
                      c.status === "open" ? "bg-[color-mix(in_srgb,var(--amber)_18%,transparent)] text-[var(--warning-text)]"
                      : c.status === "addressed" ? "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]"
                      : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>{c.status}</span>
                  </p>
                  {!link ? (
                    <div className="mt-2.5 flex flex-wrap items-end gap-2">
                      <Field label="Task owner">
                        <input value={assignees[c.id] ?? ""} placeholder="Who fixes this?"
                          onChange={(e) => setAssignees({ ...assignees, [c.id]: e.target.value })}
                          className={inputCls} {...FIELDS.createTaskFromReviewComment.assignee} />
                      </Field>
                      <Field label="Priority">
                        <select value={priorities[c.id] ?? "normal"}
                          onChange={(e) => setPriorities({ ...setPriorities, [c.id]: e.target.value as "low" | "normal" | "high" })} className={inputCls}
                          aria-label={`Priority for the task from ${c.authorName}'s comment`}>
                          <option value="low">Low</option>
                          <option value="normal">Normal</option>
                          <option value="high">High</option>
                        </select>
                      </Field>
                      <button type="button" className={primaryBtn}
                        disabled={makeTask.isPending || !(assignees[c.id] ?? "").trim() || !madeBy.trim()}
                        title={!madeBy.trim() ? "Type your name above first" : (assignees[c.id] ?? "").trim() ? undefined : "Name the task owner first"}
                        onClick={() => makeTask.mutate(c.id)}>
                        {makeTask.isPending ? "Making task…" : "Make it a task"}
                      </button>
                      {(!madeBy.trim() || !(assignees[c.id] ?? "").trim()) && (
                        <span className="self-center text-xs text-[var(--dim)]">Name yourself and the task owner first.</span>
                      )}
                    </div>
                  ) : (
                    <div className="mt-2.5 rounded-md bg-[var(--surface-2)] px-3 py-2.5">
                      <p className="text-sm leading-relaxed">
                        <span className="font-bold">Task:</span> {link.taskTitle}
                      </p>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                        Owner {link.assignee || "—"} · {link.priority} priority ·{" "}
                        {link.taskDone ? "done" : "open"}
                        {link.taskDone && !link.resolvedBy
                          ? " — marked done outside the review flow, resolver not recorded"
                          : link.resolvedBy
                            ? ` · resolved by ${link.resolvedBy} on ${fmtWhen(link.resolvedAt)}${link.resolutionNote ? ` — ${link.resolutionNote}` : ""}`
                            : ""}
                        {` · made by ${link.createdBy} on ${fmtWhen(link.createdAt)}`}
                      </p>
                      <div className="mt-2 flex flex-wrap items-end gap-2">
                        {!link.taskDone && (
                          <>
                            <Field label="Resolution note (optional)">
                              <input value={resolutionNotes[link.taskId] ?? ""}
                                onChange={(e) => setResolutionNotes({ ...resolutionNotes, [link.taskId]: e.target.value })}
                                placeholder="What was done about it" className={inputCls}
                                {...FIELDS.resolveReviewCommentTask.note} />
                            </Field>
                            <button type="button" className={primaryBtn}
                              disabled={resolveTask.isPending || !resolvedBy.trim()}
                              title={resolvedBy.trim() ? undefined : "Name the person resolving first"}
                              onClick={() => resolveTask.mutate(link)}>
                              {resolveTask.isPending ? "Resolving…" : "Mark resolved"}
                            </button>
                          </>
                        )}
                        {link.taskDone && link.resolvedBy && (
                          <button type="button" className={ghostBtn}
                            disabled={reopenTask.isPending || !resolvedBy.trim()}
                            title={resolvedBy.trim() ? undefined : "Name the person reopening first"}
                            onClick={() => reopenTask.mutate(link)}>
                            {reopenTask.isPending ? "Reopening…" : "Reopen task"}
                          </button>
                        )}
                        {!resolvedBy.trim() && (
                          <span className="self-center text-xs text-[var(--dim)]">Name the person resolving / reopening above first.</span>
                        )}
                        <button type="button" className={ghostBtn} onClick={() => jumpTo("tasks-studio")}>Open Studio tasks ↓</button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ---- (3) Phase 2 shared engines, in Studio ---- */}
      <section aria-label="Shared intelligence while you design" className="mt-6 border-t border-[var(--border)] pt-4" id="studio-shared-engines">
        <h4 className="text-sm font-bold">While you design — the Director, the cost, the pending decisions</h4>
        <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-[var(--dim)]">
          The Phase 2 shared engines, in Studio where the designing happens — the same record
          every division reads. Nothing here is a second copy: the priorities, the priced
          cost and the proposals below are the Intelligence record, shown in context.
        </p>
        {shared.isPending && <p className="mt-2 text-sm text-[var(--dim)]">Reading the shared record…</p>}
        {shared.isError && (
          <div className="mt-2">
            <ErrorLine error={errMsg(shared.error, "The shared record couldn't be read.")} />
            <button type="button" className={`${ghostBtn} mt-2`} onClick={() => shared.refetch()}>Try again</button>
          </div>
        )}
        {s && (
          <div className="mt-3 space-y-4">
            <div>
              <p className="text-[13px] font-bold">Director's priorities — what to address first</p>
              {s.topPriorities.length === 0 ? (
                <p className="mt-1 text-[13px] text-[var(--dim)]">Nothing on the record needs attention right now.</p>
              ) : (
                <ul className="mt-1.5 space-y-1.5">
                  {s.topPriorities.map((x) => (
                    <li key={x.title} className="rounded-md border border-[var(--border)] px-3 py-2.5 text-sm">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-bold">{x.title}</span>
                        <span className="rounded-full bg-[color-mix(in_srgb,var(--amber)_18%,transparent)] px-2 py-0.5 text-[11px] font-bold text-[var(--warning-text)]">URGENCY {x.urgency}</span>
                        <span className="text-xs font-semibold text-[var(--dim)]">{x.agent}</span>
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--dim)]">{x.reason} {x.action}</span>
                    </li>
                  ))}
                </ul>
              )}
              <button type="button" className={`${ghostBtn} mt-2`} onClick={() => goTab("intelligence")}>Open the Director in Intelligence →</button>
            </div>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] lg:grid-cols-4">
              {([
                ["Priced cost", money(p.currency, s.designToCost.total),
                  `${s.designToCost.lines} BOQ lines · ${s.designToCost.unpricedLines} unpriced${s.designToCost.staleRates ? ` · ${s.designToCost.staleRates} stale rate${s.designToCost.staleRates === 1 ? "" : "s"}` : ""}`],
                ["Budget position", s.designToCost.budget != null
                  ? signed(p.currency, s.designToCost.variance ?? 0) : "No budget recorded",
                  s.designToCost.budget != null
                    ? `Against ${money(p.currency, s.designToCost.budget)}${s.designToCost.perM2 != null ? ` · ${money(p.currency, s.designToCost.perM2)}/m²` : ""}`
                    : "Save a budget in Requirements"],
                ["Change proposals pending",
                  String(s.changeProposals.filter((c) => c.status === "pending").length),
                  s.changeProposals.filter((c) => c.status === "pending").slice(0, 2).map((c) => c.title).join("; ") || "Nothing awaiting a decision"],
                ["Cost options on record",
                  String(s.costOptions.filter((c) => c.status === "proposed").length),
                  s.costOptions.filter((c) => c.status === "proposed").slice(0, 2).map((c) => c.name).join("; ") || "No priced option awaiting a decision"],
              ] as [string, string, string][]).map(([k, v, note]) => (
                <div key={k} className="bg-[var(--surface-2)] px-3.5 py-3">
                  <dt className="text-xs font-semibold text-[var(--dim)]">{k}</dt>
                  <dd className="mt-1 break-words text-[15px] font-bold leading-tight">{v}</dd>
                  <dd className="mt-0.5 text-xs leading-snug text-[var(--dim)]">{note}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={ghostBtn} onClick={() => goTab("intelligence")}>Open Design-to-Cost →</button>
              <button type="button" className={ghostBtn} onClick={() => goTab("intelligence")}>Change proposals →</button>
              <button type="button" className={ghostBtn} onClick={() => goTab("build")}>Open BOQ →</button>
            </div>
            <div className="rounded-md border border-[var(--border)] px-3.5 py-3">
              <p className="text-sm font-bold">Change impact before you commit — move the staircase</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                The Phase 2 Change Impact Engine, run from Studio: nine areas counted from this
                project's own record. The report changes nothing — save it as a proposal and a
                named person decides.
              </p>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <button type="button" className={primaryBtn} disabled={runStaircase.isPending}
                  onClick={() => runStaircase.mutate()}>
                  {runStaircase.isPending ? "Working out the effects…" : "Run the staircase change report"}
                </button>
                {stairReport && (
                  <>
                    <Field label="Request approval from (named person)">
                      <input value={requestedFrom} onChange={(e) => setRequestedFrom(e.target.value)}
                        placeholder="e.g. Adaeze Okafor" className={inputCls}
                        {...FIELDS.proposeChange.requestedFrom} />
                    </Field>
                    <button type="button" className={ghostBtn} disabled={saveStairProposal.isPending}
                      onClick={() => saveStairProposal.mutate()}>
                      {saveStairProposal.isPending ? "Saving…" : "Save as a change proposal"}
                    </button>
                    <button type="button" className={ghostBtn} onClick={() => setStairReport(null)}>Discard report</button>
                  </>
                )}
              </div>
              {stairReport && (
                <div className="mt-3">
                  <p className="text-sm font-bold">{stairReport.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--dim)]">
                    {stairReport.counts.stairElements} staircase element{stairReport.counts.stairElements === 1 ? "" : "s"} ·{" "}
                    {stairReport.counts.groundRooms} ground-floor / {stairReport.counts.firstRooms} first-floor spaces ·{" "}
                    {stairReport.counts.boqLines} BOQ line{stairReport.counts.boqLines === 1 ? "" : "s"} priced for the staircase.
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {stairReport.sections.map((x) => (
                      <li key={x.area} className="rounded-md border border-[var(--border)] px-3 py-2">
                        <p className="text-sm font-bold">{x.area}
                          <span className="ml-2 text-xs font-bold text-[var(--dim)]">
                            {x.state === "calculated" ? "· calculated from the record" : x.state === "needs_review" ? "· needs named review" : "· unknown until recorded"}
                          </span>
                        </p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px] leading-relaxed text-[var(--dim)]">
                          {x.lines.map((line, i) => <li key={i}>{line}</li>)}
                        </ul>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                    Assumptions: {stairReport.assumptions.join(" ")}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ---- (4) STYLARC 7-step client journey ---- */}
      <section aria-label="Client journey, Understand to Develop" className="mt-6 border-t border-[var(--border)] pt-4" id="studio-client-journey">
        <h4 className="text-sm font-bold">Client journey — Understand → Develop, over the real record</h4>
        <p className="mt-1 max-w-3xl text-[13px] leading-relaxed text-[var(--dim)]">
          The STYLARC 7-step journey, one step at a time, each showing what is done and what is
          still outstanding from this project's own record — mood board, approvals, comments,
          published drawings, lifecycle stages. Nothing is marked done until the record says so.
          The full journey with its decisions lives in the project home; this is the same journey,
          shown where the designing happens.
        </p>
        <ol className="mt-3 space-y-1.5">
          {journeyRows.map((s) => (
            <li key={s.name} className={`rounded-md border ${s.status === "Current" ? "border-[var(--accent)]" : "border-[var(--border)]"}`}>
              <div className="flex min-h-12 flex-wrap items-center gap-2.5 px-3.5 py-2">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                  s.status === "Done" ? "bg-[var(--success)] text-[var(--on-accent)]"
                  : s.status === "Current" ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>
                  {s.status === "Done" ? "✓" : `0${s.appStep}`}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold leading-tight">
                    {s.name} <span className="font-normal text-[var(--dim)]">· {s.appName}</span>
                    {s.status === "Current" && <span className="ml-2 whitespace-nowrap rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">YOU ARE HERE</span>}
                  </span>
                  <span className="block text-xs leading-snug text-[var(--dim)]">{s.what}</span>
                </span>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${
                  s.status === "Done" ? "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]"
                  : s.status === "Current" ? "bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]"
                  : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>{s.status}</span>
                <button type="button" className={ghostBtn} onClick={() => goTab(s.tab)}>
                  Open {s.appStep === 4 ? "client review" : s.appStep === 1 ? "Studio & mood board" : "workbench"} →
                </button>
              </div>
              <div className="border-t border-[var(--border)] px-3.5 py-2.5">
                {s.doneLines.map((line) => (
                  <p key={line} className="text-[13px] leading-relaxed"><span className="font-bold text-[var(--success)]">Done:</span> {line}</p>
                ))}
                {s.outstanding.map((line) => (
                  <p key={line} className="text-[13px] leading-relaxed text-[var(--dim)]"><span className="font-bold text-[var(--text)]">Outstanding:</span> {line}</p>
                ))}
                {s.decision && (
                  <p className="mt-0.5 text-xs text-[var(--dim)]">
                    Last decision: {s.decision.decision.replace("_", " ")}{s.decision.decidedBy ? ` by ${s.decision.decidedBy}` : ""} · {fmtDate(s.decision.createdAt.slice(0, 10))}{s.decision.notes ? ` — ${s.decision.notes}` : ""}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
        <button type="button" className={`${ghostBtn} mt-3`} onClick={() => goTab("overview")}>
          Open the full journey on the project home →
        </button>
      </section>
    </Panel>
  );
}
