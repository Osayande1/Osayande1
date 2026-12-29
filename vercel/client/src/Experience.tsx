/**
 * The client-facing experience layer (STYLARC-inspired, 27 Dec 2026):
 * a picture-led project opening, the 7-step client journey over the
 * 14-stage lifecycle, the Step 01 mood board, Step 02 concept approval
 * and Step 04 client review. Everything shown is read from the
 * project record; mood board items, review comments and journey
 * decisions are real saved records, never pre-filled.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { STAGES, fmtDate, placeLabel } from "./data";
import type { Detail } from "./analysis";
import { DeleteBtn, Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { RenderView } from "./RenderView";
import { useTools } from "./tools";
import { ProjectCover } from "./covers";

export const JOURNEY_STEPS = [
  { step: 1, name: "Concept", short: "Concept", tab: "studio", stages: [0, 1, 2, 3, 4],
    what: "Discover the vision together and build a custom mood board — colours, materials and styles for this project." },
  { step: 2, name: "Concept Approval", short: "Approve", tab: "studio", stages: [4, 5],
    what: "The client approves the concept or requests changes. Nothing advances without the green light, and the decision is recorded with a name." },
  { step: 3, name: "First Renders", short: "Renders", tab: "studio", stages: [5],
    what: "First 3D renders of the design — day, dusk and night pictures made from the real model, shown for review." },
  { step: 4, name: "Real-time Collaboration", short: "Review", tab: "connect", stages: [5, 6, 7],
    what: "Walk through the design together in client review and leave comments pinned to rooms. Comments are saved records — open sessions re-read them automatically every few seconds (near-live by polling, not instant real-time sync)." },
  { step: 5, name: "The Big Reveal", short: "Reveal", tab: "documents", stages: [5, 6, 7],
    what: "The final approved design, translated into blueprints and detailed drawings." },
  { step: 6, name: "Plans / Architectural Phase", short: "Plans", tab: "documents", stages: [6, 7, 8],
    what: "The full plan set, ready for permits and construction." },
  { step: 7, name: "Project Handoff", short: "Handoff", tab: "twin", stages: [11, 12, 13],
    what: "The complete handover pack — everything the client needs to build, and the twin that lives on after." },
] as const;

type JourneyRow = Detail["journey"][number];

function latestDecision(journey: JourneyRow[], step: number): JourneyRow | undefined {
  return [...journey].reverse().find((j) => j.step === step);
}

export function stepDone(data: Detail, step: number): boolean {
  const d = latestDecision(data.journey, step);
  if (d && (d.decision === "approved" || d.decision === "complete")) return true;
  // Approving a later step means the earlier steps happened.
  return JOURNEY_STEPS.some((s) => {
    if (s.step <= step) return false;
    const later = latestDecision(data.journey, s.step);
    return later && (later.decision === "approved" || later.decision === "complete");
  });
}

/** Current journey step: recorded decisions first, 14-stage progress underneath. */
export function currentJourneyStep(data: Detail): number {
  const doneSteps = new Set(JOURNEY_STEPS.filter((s) => stepDone(data, s.step)).map((s) => s.step));
  // Nothing advances past Concept Approval without the green light.
  if (!doneSteps.has(2) && (data.moodBoard.length > 0 || data.rooms.length > 0)) return 2;
  for (const s of JOURNEY_STEPS) if (!doneSteps.has(s.step)) {
    const stageDone = s.stages.every((i) => data.stages.find((x) => x.stage === i)?.status === "done");
    if (!stageDone) return s.step;
  }
  return 7;
}

export function JourneyStrip({ data, onStep }: { data: Detail; onStep: (step: number, tab: string) => void }) {
  const current = currentJourneyStep(data);
  return (
    <nav aria-label="Client journey, 7 steps" className="app-ribbon mt-2 px-1 py-2 sm:px-3">
      <ol className="grid grid-cols-7 gap-0.5 sm:gap-1">
        {JOURNEY_STEPS.map((s) => {
          const done = stepDone(data, s.step);
          const isCurrent = s.step === current;
          return (
            <li key={s.step} className="min-w-0">
              <button type="button" onClick={() => onStep(s.step, s.tab)}
                aria-current={isCurrent ? "step" : undefined}
                aria-label={`Step ${s.step}, ${s.name}${done ? ", approved" : isCurrent ? ", current step" : ""}`}
                style={{ minHeight: "4.25rem" }}
                className={`flex w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 py-1.5 text-center ${
                  isCurrent
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : done
                      ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]"
                      : "bg-[var(--surface)] text-[var(--dim)] hover:text-[var(--text)]"}`}>
                <span className="font-mono text-[11px] font-bold">{done ? "✓" : `0${s.step}`}</span>
                <span className="hidden w-full min-w-0 whitespace-normal break-words text-[10.5px] font-bold leading-tight sm:block">{s.name}</span>
                <span className="w-full min-w-0 whitespace-normal break-words text-[9px] font-bold leading-[1.15] sm:hidden">{s.short}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-1.5 px-1 text-xs text-[var(--dim)]">
        Client journey — Step 0{current} of 7: <span className="font-bold text-[var(--text)]">{JOURNEY_STEPS[current - 1]?.name}</span>.
        Tap a step to open its workbench. The 14 professional stages run underneath.
      </p>
      <p className="mt-1 px-1 text-xs leading-relaxed text-[var(--dim)]">
        One journey, not two: the professional stages sit under the same steps — Understand + Align under Concept, Explore under First Renders, Experience under Real-time Collaboration, Consider under The Big Reveal, Connect under Plans, Develop under Handoff. See the full mapping in Studio → Workflow.
      </p>
    </nav>
  );
}

export function JourneyPanel({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const current = currentJourneyStep(data);
  const [open, setOpen] = useState<number>(current);
  const [decidedBy, setDecidedBy] = useState(p.client || "");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const decide = useMutation({
    mutationFn: async (v: { step: number; decision: "in_progress" | "approved" | "changes_requested" | "complete" }) => {
      if (v.step === 2 && (v.decision === "approved" || v.decision === "changes_requested")) {
        await api.saveApproval({
          projectId: p.id, division: "studio", title: "Concept approval",
          requestedFrom: decidedBy.trim(), status: v.decision,
          decisionNotes: notes.trim(), decidedBy: decidedBy.trim(),
        });
      }
      return api.recordJourneyDecision({
        projectId: p.id, step: v.step, decision: v.decision,
        decidedBy: decidedBy.trim(), notes: notes.trim(),
      });
    },
    onSuccess: (_r, v) => {
      setError(""); setNotes("");
      setDone(v.step === 2 && v.decision === "approved"
        ? `Concept approved by ${decidedBy.trim()} — recorded as a real approval. The journey can move to First Renders.`
        : `Step ${v.step} recorded as ${v.decision.replace("_", " ")}${decidedBy.trim() ? ` by ${decidedBy.trim()}` : ""}.`);
    },
    onError: (e) => { setDone(""); setError(errMsg(e, "That decision couldn't be recorded.")); },
    onSettled: invalidate,
  });

  const submitDecision = (step: number, decision: "in_progress" | "approved" | "changes_requested" | "complete") => {
    if ((decision === "approved" || decision === "changes_requested") && !decidedBy.trim()) {
      setError("Who decided this? Type the client's name first — a green light needs a named person.");
      return;
    }
    decide.mutate({ step, decision });
  };

  return (
    <Panel id="client-journey" title="Client journey — 7 simple steps"
      sub="Concept → Concept Approval → First Renders → Real-time Collaboration → The Big Reveal → Plans / Architectural Phase → Project Handoff. The 14-stage professional lifecycle stays underneath; this is the path the client follows.">
      <div className="mt-3">
        <JourneyStrip data={data} onStep={(step) => setOpen(step)} />
      </div>
      <ol className="mt-3 space-y-1.5">
        {JOURNEY_STEPS.map((s) => {
          const d = latestDecision(data.journey, s.step);
          const isOpen = open === s.step;
          return (
            <li key={s.step} className={`rounded-md border ${s.step === current ? "border-[var(--accent)]" : "border-[var(--border)]"}`}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? 0 : s.step)}
                className="flex min-h-12 w-full flex-wrap items-center gap-2.5 px-3.5 py-2 text-left">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                  stepDone(data, s.step)
                    ? "bg-[var(--success)] text-[var(--on-accent)]"
                    : s.step === current ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>
                  {stepDone(data, s.step) ? "✓" : `0${s.step}`}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold leading-tight">
                    Step 0{s.step} · {s.name}
                    {s.step === current && <span className="ml-2 whitespace-nowrap rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-bold text-[var(--on-accent)]">YOU ARE HERE</span>}
                  </span>
                  <span className="block text-xs leading-snug text-[var(--dim)]">
                    {d
                      ? `${d.decision.replace("_", " ")}${d.decidedBy ? ` by ${d.decidedBy}` : ""} · ${fmtDate(d.createdAt.slice(0, 10))}${d.notes ? ` — ${d.notes}` : ""}`
                      : "No decision recorded yet"}
                  </span>
                </span>
                <span aria-hidden className="text-[var(--dim)]">{isOpen ? "▾" : "›"}</span>
              </button>
              {isOpen && (
                <div className="border-t border-[var(--border)] px-3.5 py-3">
                  <p className="max-w-3xl text-sm leading-relaxed text-[var(--dim)]">{s.what}</p>
                  <p className="mt-1.5 text-xs text-[var(--dim)]">
                    Professional stages underneath: {s.stages.map((i) => `${String(i + 1).padStart(2, "0")} ${STAGES[i]?.name}`).join(" · ")}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <button type="button" onClick={() => goTab(s.tab)} className={primaryBtn}>
                      Open {s.step === 4 ? "client review" : s.step === 1 ? "Studio & mood board" : s.step === 3 ? "Studio renders" : "workbench"} →
                    </button>
                    {s.step === 4 && (
                      <button type="button" onClick={() => goTab("twin")} className={ghostBtn}>Walk through in Twin →</button>
                    )}
                    {s.step === 7 && (
                      <button type="button" onClick={() => goTab("documents")} className={ghostBtn}>Handover documents →</button>
                    )}
                  </div>
                  {s.step === 1 && <MoodBoard data={data} invalidate={invalidate} />}
                  {s.step === 4 && <ReviewComments data={data} invalidate={invalidate} compact />}
                  <form className="mt-4 grid gap-2 border-t border-[var(--border)] pt-3 sm:grid-cols-2"
                    onSubmit={(e) => e.preventDefault()}>
                    <Field label={s.step === 2 ? "Decided by (the client)" : "Decided by"}>
                      <input value={decidedBy} onChange={(e) => setDecidedBy(e.target.value)}
                        placeholder="Name of the person deciding" className={inputCls}
                        {...FIELDS.recordJourneyDecision.decidedBy} />
                    </Field>
                    <Field label="Notes (optional)">
                      <input value={notes} onChange={(e) => setNotes(e.target.value)}
                        placeholder={s.step === 2 ? "e.g. Loved the open kitchen, keep the big windows" : "What was agreed"}
                        className={inputCls} {...FIELDS.recordJourneyDecision.notes} />
                    </Field>
                    <div className="flex flex-wrap gap-1.5 sm:col-span-2">
                      {s.step === 2 ? (
                        <>
                          <button type="button" disabled={decide.isPending}
                            onClick={() => submitDecision(2, "approved")}
                            className="min-h-11 rounded-md bg-[var(--success)] px-5 text-sm font-bold text-white disabled:opacity-50">
                            ✓ Client approves — green light
                          </button>
                          <button type="button" disabled={decide.isPending}
                            onClick={() => submitDecision(2, "changes_requested")}
                            className="min-h-11 rounded-md border border-[var(--amber)] px-5 text-sm font-bold text-[var(--warning-text)] disabled:opacity-50">
                            Client requests changes
                          </button>
                        </>
                      ) : (
                        <>
                          <button type="button" disabled={decide.isPending}
                            onClick={() => submitDecision(s.step, "in_progress")} className={ghostBtn}>
                            Mark in progress
                          </button>
                          <button type="button" disabled={decide.isPending}
                            onClick={() => submitDecision(s.step, "complete")} className={primaryBtn}>
                            Mark complete
                          </button>
                        </>
                      )}
                    </div>
                  </form>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <ErrorLine error={error} />
      {done && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{done}</p>}
    </Panel>
  );
}

const MOOD_SUGGESTIONS: { kind: "colour" | "material" | "style"; title: string; detail: string; swatch: string }[] = [
  { kind: "colour", title: "Architectural white walls", detail: "Bright, calm everyday background", swatch: "#F7FAFF" },
  { kind: "colour", title: "Deep architectural blue accents", detail: "Doors, joinery or a feature wall", swatch: "#102A56" },
  { kind: "material", title: "Warm walnut wood", detail: "Floors and doors with visible grain", swatch: "" },
  { kind: "material", title: "Marble-look tile", detail: "Kitchen and bathrooms, veined stone finish", swatch: "" },
  { kind: "material", title: "Full-height glass", detail: "Open the living space to the garden", swatch: "" },
  { kind: "style", title: "Open-plan living", detail: "Kitchen, dining and living as one space", swatch: "" },
];

export function MoodBoard({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const [kind, setKind] = useState<"colour" | "material" | "style" | "note">("style");
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [swatch, setSwatch] = useState("#2563EB");
  const [addedBy, setAddedBy] = useState(p.client || "");
  const [error, setError] = useState("");

  const add = useMutation({
    mutationFn: () => api.addMoodBoardItem({
      projectId: p.id, kind, title: title.trim(), detail: detail.trim(),
      swatch: kind === "colour" ? swatch : "", addedBy: addedBy.trim(),
    }),
    onSuccess: () => { setTitle(""); setDetail(""); setError(""); },
    onError: (e) => setError(errMsg(e, "That couldn't be added to the mood board.")),
    onSettled: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteMoodBoardItem({ id }),
    onError: (e) => setError(errMsg(e, "That item couldn't be removed.")),
    onSettled: invalidate,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError("Give the mood board item a name first — a colour, a material or a style."); return; }
    add.mutate();
  };

  return (
    <div className="mt-4">
      <h4 className="text-sm font-bold">Mood board — colours, materials, styles</h4>
      {data.moodBoard.length === 0 ? (
        <div className="mt-2">
          <Empty title="No mood board yet">
            Add the colours, materials and styles the client loves. Tap a suggestion to fill the
            form, or write your own — nothing is saved until you tap Add.
          </Empty>
        </div>
      ) : (
        <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {data.moodBoard.map((m) => (
            <li key={m.id} className="flex items-start gap-2.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
              {m.swatch
                ? <span className="mt-0.5 h-9 w-9 shrink-0 rounded-md border border-[var(--border-strong)]" style={{ background: m.swatch }} aria-hidden />
                : <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--surface-3)] font-mono text-[10px] font-bold uppercase text-[var(--accent-soft)]" aria-hidden>{m.kind.slice(0, 3)}</span>}
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-bold leading-tight">{m.title}</span>
                <span className="block break-words text-xs leading-snug text-[var(--dim)]">
                  {m.kind}{m.swatch ? ` · ${m.swatch}` : ""}{m.detail ? ` — ${m.detail}` : ""}
                  {m.addedBy ? ` · by ${m.addedBy}` : ""}
                </span>
              </span>
              <DeleteBtn label={`Remove ${m.title} from the mood board`} onClick={() => remove.mutate(m.id)} />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Mood board suggestions">
        {MOOD_SUGGESTIONS.map((s) => (
          <button key={s.title} type="button"
            onClick={() => { setKind(s.kind); setTitle(s.title); setDetail(s.detail); if (s.swatch) setSwatch(s.swatch); }}
            className="min-h-10 rounded-full border border-dashed border-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--accent-soft)]">
            + {s.title}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,0.7fr)_minmax(0,1.2fr)_minmax(0,1.2fr)_auto]">
        <Field label="Kind">
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={`${inputCls} min-h-11`} aria-label="Mood board kind">
            <option value="colour">Colour</option>
            <option value="material">Material</option>
            <option value="style">Style</option>
            <option value="note">Note</option>
          </select>
        </Field>
        <Field label="Name">
          <input value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Warm white walls" className={inputCls} {...FIELDS.addMoodBoardItem.title} />
        </Field>
        <Field label="Detail (optional)">
          <input value={detail} onChange={(e) => setDetail(e.target.value)}
            placeholder="Where it goes, why it was chosen" className={inputCls} {...FIELDS.addMoodBoardItem.detail} />
        </Field>
        {kind === "colour" && (
          <Field label="Swatch">
            <input type="color" value={swatch} onChange={(e) => setSwatch(e.target.value)}
              aria-label="Swatch colour" className="min-h-11 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-1" />
          </Field>
        )}
        <Field label="Added by">
          <input value={addedBy} onChange={(e) => setAddedBy(e.target.value)}
            placeholder="Your name or the client's" className={inputCls} {...FIELDS.addMoodBoardItem.addedBy} />
        </Field>
        <button type="submit" disabled={add.isPending} className={`${primaryBtn} self-end`}>
          {add.isPending ? "Adding…" : "Add to mood board"}
        </button>
      </form>
      <ErrorLine error={error} />
    </div>
  );
}

export function ReviewComments({ data, invalidate, compact = false }: {
  data: Detail; invalidate: () => void; compact?: boolean;
}) {
  const [error, setError] = useState("");
  const setStatus = useMutation({
    mutationFn: (v: { id: number; status: "open" | "addressed" | "closed" }) => api.setReviewCommentStatus(v),
    onError: (e) => setError(errMsg(e, "That comment couldn't be updated.")),
    onSettled: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteReviewComment({ id }),
    onError: (e) => setError(errMsg(e, "That comment couldn't be deleted.")),
    onSettled: invalidate,
  });
  const comments = compact ? data.reviewComments.slice(0, 5) : data.reviewComments;
  const open = data.reviewComments.filter((c) => c.status === "open").length;
  return (
    <div className="mt-4">
      <h4 className="text-sm font-bold">
        Client review comments{data.reviewComments.length ? ` (${data.reviewComments.length}${open ? ` · ${open} open` : ""})` : ""}
      </h4>
      {comments.length === 0 ? (
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
          No comments yet. In client review the client walks through the design and taps a
          room to say “I like this kitchen” or “Change this window” — the comment is saved
          here for the team — open sessions pick it up automatically within a few seconds, near-live by polling rather than instant real-time sync.
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {comments.map((c) => (
            <li key={c.id} className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3.5 py-2.5">
              <p className="break-words text-sm leading-relaxed">
                <span className="font-bold">{c.authorName}</span>
                {c.roomName ? <> on <span className="font-bold text-[var(--accent-soft)]">{c.roomName}</span></> : null}
                {c.viewLabel ? <span className="text-[var(--dim)]"> · {c.viewLabel}</span> : null}
                <span className="text-[var(--dim)]"> · {fmtDate(c.createdAt.slice(0, 10))}</span>
              </p>
              <p className="mt-0.5 break-words text-sm leading-relaxed">“{c.body}”</p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${
                  c.status === "open" ? "bg-[color-mix(in_srgb,var(--amber)_18%,transparent)] text-[var(--warning-text)]"
                  : c.status === "addressed" ? "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]"
                  : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>{c.status}</span>
                {c.status !== "addressed" && (
                  <button type="button" disabled={setStatus.isPending}
                    onClick={() => setStatus.mutate({ id: c.id, status: "addressed" })}
                    className="min-h-10 rounded-md border border-[var(--border)] px-3 text-[13px] font-semibold">Mark addressed</button>
                )}
                {c.status !== "open" && (
                  <button type="button" disabled={setStatus.isPending}
                    onClick={() => setStatus.mutate({ id: c.id, status: "open" })}
                    className="min-h-10 rounded-md border border-[var(--border)] px-3 text-[13px] font-semibold">Reopen</button>
                )}
                {c.status !== "closed" && (
                  <button type="button" disabled={setStatus.isPending}
                    onClick={() => setStatus.mutate({ id: c.id, status: "closed" })}
                    className="min-h-10 rounded-md border border-[var(--border)] px-3 text-[13px] font-semibold">Close</button>
                )}
                <DeleteBtn label={`Delete comment by ${c.authorName}`} onClick={() => remove.mutate(c.id)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <ErrorLine error={error} />
    </div>
  );
}

/** Client review: walk the real model, pin a saved comment to a room. */
export function ClientReviewPanel({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  /* Phase 5 near-live: re-read the LIVE state every few seconds and
     refresh this panel when a new comment lands, so Connect shows
     session comments automatically — polling, not instant sync. */
  const livePoll = useQuery({
    queryKey: ["live-state", p.id],
    queryFn: () => api.getLiveState({ projectId: p.id }),
    refetchInterval: 5000,
  });
  const knownCommentIds = useRef<Set<number> | null>(null);
  useEffect(() => {
    const ids = new Set((livePoll.data?.comments ?? []).map((c) => c.id));
    if (knownCommentIds.current === null) {
      knownCommentIds.current = new Set(data.reviewComments.map((c) => c.id));
      return;
    }
    const hasNew = [...ids].some((id) => !knownCommentIds.current!.has(id));
    knownCommentIds.current = new Set([...knownCommentIds.current, ...ids]);
    if (hasNew) invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [livePoll.data]);
  const tools = useTools(p.id);
  const elements = tools.data?.elements ?? [];
  const [roomId, setRoomId] = useState<string>("");
  const [viewLabel, setViewLabel] = useState("Walkthrough");
  const [author, setAuthor] = useState(p.client || "");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const add = useMutation({
    mutationFn: () => {
      const room = data.rooms.find((r) => r.id === Number(roomId));
      return api.addReviewComment({
        projectId: p.id, roomId: room ? room.id : null,
        roomName: room ? room.name : "Whole project",
        viewLabel, authorName: author.trim(), body: body.trim(),
      });
    },
    onSuccess: () => { setBody(""); setError(""); setDone("Comment saved as a record — open sessions see it within a few seconds by automatic refresh (near-live by polling, not instant real-time sync)."); },
    onError: (e) => { setDone(""); setError(errMsg(e, "That comment couldn't be saved.")); },
    onSettled: invalidate,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!author.trim()) { setError("Who is commenting? Type the client's name."); return; }
    if (!body.trim()) { setError("Write the comment first — e.g. “I like this kitchen” or “Change this window”."); return; }
    add.mutate();
  };

  return (
    <Panel id="connect-client-review" title="Client review"
      sub="The client opens the project, walks through it in day, dusk or night light, plays the guided in-app tour (interactive — not a video file), and leaves comments pinned to rooms. Comments are saved records — open sessions re-read them automatically every few seconds, near-live by polling rather than instant real-time sync.">
      <div className="mt-3">
        {data.rooms.length ? (
          <RenderView data={data} elements={elements} heightClass="h-[min(52dvh,440px)]" />
        ) : (
          <Empty title="No model to walk through yet">
            Model the spaces in Studio first — then the client can walk through them here and
            comment room by room.
          </Empty>
        )}
      </div>
      <form onSubmit={submit} className="mt-4 grid gap-2 sm:grid-cols-2">
        <Field label="Pin the comment to">
          <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className={`${inputCls} min-h-11`} aria-label="Room for this comment">
            <option value="">Whole project / this view</option>
            {data.rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </Field>
        <Field label="View">
          <select value={viewLabel} onChange={(e) => setViewLabel(e.target.value)} className={`${inputCls} min-h-11`} aria-label="View for this comment">
            <option>Walkthrough</option>
            <option>Guided tour (interactive, in-app)</option>
            <option>Day picture</option>
            <option>Dusk picture</option>
            <option>Night picture</option>
            <option>Orbit view</option>
          </select>
        </Field>
        <Field label="Your name (the client)">
          <input value={author} onChange={(e) => setAuthor(e.target.value)}
            placeholder="e.g. Adaeze Okafor" className={inputCls} {...FIELDS.addReviewComment.authorName} />
        </Field>
        <Field label="Comment">
          <input value={body} onChange={(e) => setBody(e.target.value)}
            placeholder="I like this kitchen / Change this window" className={inputCls} {...FIELDS.addReviewComment.body} />
        </Field>
        <div className="flex flex-wrap gap-1.5 sm:col-span-2">
          {["I like this kitchen", "Change this window", "Make this room bigger", "Love the light here"].map((t) => (
            <button key={t} type="button" onClick={() => setBody(t)}
              className="min-h-10 rounded-full border border-dashed border-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--accent-soft)]">
              {t}
            </button>
          ))}
          <button type="submit" disabled={add.isPending} className={`${primaryBtn} ml-auto`}>
            {add.isPending ? "Saving…" : "Leave comment"}
          </button>
        </div>
      </form>
      <ErrorLine error={error} />
      {done && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{done}</p>}
      <ReviewComments data={data} invalidate={invalidate} />
    </Panel>
  );
}

/** Picture-led project opening: hero visual, gallery, short story first. */
export function ProjectHero({ data, goTab }: { data: Detail; goTab: (t: string) => void }) {
  const p = data.project!;
  const tools = useTools(p.id);
  const elements = tools.data?.elements ?? [];
  const place = placeLabel(p.location, p.country);
  const story = [
    `A ${p.type.toLowerCase()}${place ? ` in ${place}` : ""}${p.client ? `, for ${p.client}` : ""}.`,
    p.description && !p.description.startsWith("TEST PROJECT") ? p.description : "",
    data.rooms.length
      ? `The design is modelled with ${data.rooms.length} spaces${p.floors ? ` over ${p.floors} floor${p.floors === 1 ? "" : "s"}` : ""} — walk through it below, see it at dusk and at night, or play the guided tour.`
      : "The design has not been modelled yet — open Studio to draw the first spaces, and this page becomes its picture-led home.",
  ].filter(Boolean).join(" ");

  return (
    <section className="app-panel overflow-hidden" aria-label="Project story and best views">
      <div className="px-4 pt-4 sm:px-5">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">
          {p.type}{place ? ` · ${place}` : ""}{p.client ? ` · For ${p.client}` : ""}
        </p>
        <h2 className="mt-1 text-xl font-bold leading-tight tracking-tight sm:text-2xl">{p.name}</h2>
        <p className="mt-1.5 max-w-3xl text-[15px] leading-relaxed text-[var(--dim)]">{story}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button type="button" onClick={() => goTab("twin")} className={primaryBtn}>Walk through it in Twin →</button>
          <button type="button" onClick={() => goTab("connect")} className={ghostBtn}>Client review →</button>
          <button type="button" onClick={() => goTab("studio")} className={ghostBtn}>Make a beautiful picture in Studio →</button>
        </div>
      </div>
      <div className="px-4 pb-4 pt-3 sm:px-5">
        {data.rooms.length ? (
          <>
            <RenderView data={data} elements={elements} initialLight="dusk" heightClass="h-[min(54dvh,480px)]" />
            <div className="mt-3 grid gap-3 sm:grid-cols-3" aria-label="Gallery of best views">
              {(["day", "dusk", "night"] as const).map((l) => (
                <figure key={l}>
                  <RenderView data={data} elements={elements} compact initialLight={l} heightClass="h-40" />
                  <figcaption className="mt-1 text-center text-xs font-semibold capitalize text-[var(--dim)]">
                    {l} view · visualisation
                  </figcaption>
                </figure>
              ))}
            </div>
          </>
        ) : (
          <>
            <ProjectCover project={p} className="h-56 sm:h-72" rounded="rounded-xl" />
            <p className="mt-2 text-[13px] text-[var(--dim)]">
              Concept visual for this project type — an illustration, not a photograph. Model the
              design in Studio and the real 3D hero, gallery and guided in-app tour appear here.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
