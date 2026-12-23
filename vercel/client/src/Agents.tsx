import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { divisionById } from "./data";
import type { Detail } from "./analysis";
import { DeleteBtn, Empty, ErrorLine, FIELDS, Panel, errMsg, ghostBtn, primaryBtn } from "./ui";
import { SkeletonRows } from "./DivisionChrome";

export const AGENT_LIST = [
  { id: "coordinator", name: "Project Coordinator", division: "intelligence", code: "01",
    remit: "Where the project stands, what blocks it, and which division owns the next move.",
    asks: ["I want to build a seven bedroom, two parlour bungalow", "I want to build a 3 bedroom flat — where do I start?", "What should I do next, and why that first?"] },
  { id: "architecture", name: "Architecture Agent", division: "studio", code: "03",
    remit: "Brief, massing, room programme, adjacencies and documentation from the Studio model.",
    asks: ["Review the room programme against the brief.", "Which adjacencies in this plan will cause problems?"] },
  { id: "site", name: "Site & Feasibility Agent", division: "site", code: "02",
    remit: "Land, terrain, climate, access, constraints and whether the development stacks up.",
    asks: ["Does this development stack up on the recorded numbers?", "What site information do I still need before designing?"] },
  { id: "regulations", name: "Regulations Research Agent", division: "site", code: "02",
    remit: "Planning limits and approvals for this jurisdiction, with what must be verified locally.",
    asks: ["What approvals will this project need, in what order?", "Which recorded planning limits should I verify with the authority?"] },
  { id: "engineering", name: "Engineering Coordination Agent", division: "engineering", code: "04",
    remit: "Structural and MEP coordination, clashes and checks. Flags only — never certified approval.",
    asks: ["What will the structural engineer push back on?", "Where will services fight the structure in this plan?"] },
  { id: "cost", name: "Cost & Quantity Agent", division: "build", code: "05",
    remit: "BOQ against budget, quantities, the rates you recorded and where cost risk sits.",
    asks: ["Which BOQ rates lack a source or date, and what does that do to cost confidence?", "Where is the money going, and where's the real cost risk?", "What would I have to change to cut 10% without gutting the building?"] },
  { id: "construction", name: "Construction Planning Agent", division: "build", code: "05",
    remit: "Programme, procurement lead times, site sequencing and handover readiness.",
    asks: ["Is this programme realistic, and what drives the finish date?", "What should be ordered now, given the dates?"] },
  { id: "sustainability", name: "Sustainability Agent", division: "studio", code: "03",
    remit: "Orientation, shading, ventilation, water and energy, framed for the recorded climate.",
    asks: ["How should this building handle sun and heat here?", "Where are the cheapest energy and water wins?"] },
  { id: "bim", name: "BIM & Model Agent", division: "engineering", code: "04",
    remit: "Model health, element data quality, federation, naming, levels of information and IFC/BCF exchange readiness.",
    asks: ["How healthy is this model, and what data is missing?", "What would break if we exported this to IFC today?"] },
  { id: "visualisation", name: "Visualisation Agent", division: "studio", code: "03",
    remit: "What to draw, render or walk through for each audience, view and material direction from the recorded model, and the honest limits of concept imagery.",
    asks: ["What views will convince this client, in what order?", "Which material direction suits this site and budget?"] },
  { id: "operations", name: "Building Operations Agent", division: "twin", code: "07",
    remit: "Assets, warranties, maintenance and lifecycle planning after handover.",
    asks: ["What maintenance is coming due, and what happens if I skip it?", "What should handover capture for this building?"] },
] as const;

type Structured = {
  verified?: string[]; facts?: string[]; assumptions?: string[]; estimates?: string[];
  recommendations?: string[]; missing?: string[]; limitations?: string;
  disciplineLabel?: string; routedAgent?: string; requestedAgent?: string;
  classificationReason?: string; contextUsed?: string[];
  sources?: string[]; confidence?: string; uncertainty?: string;
  requiresProfessionalReview?: boolean; reviewReason?: string;
  proposedActions?: { title: string; division: string }[];
  /** Staged (progressive) rendering: true while this message is only the
   * short opening — the full answer with findings replaces it in place. */
  partial?: boolean;
  failed?: boolean;
};


type AskConversation = { id: number; agent: string; messages: { id: number; role: string; body: string; structured?: string }[] };

export type FirstTake = { title: string; lines: string[] };

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
function countBefore(text: string, nouns: string): number | null {
  const m = text.match(new RegExp(`(\\d+|${Object.keys(NUMBER_WORDS).join("|")})[\\s-]*(?:${nouns})\\b`));
  if (!m?.[1]) return null;
  return NUMBER_WORDS[m[1]] ?? Number(m[1]);
}

/**
 * Instant first take, shown within a second of asking while the agent's
 * answer generates: a real programme sketch read straight from the
 * question (bedrooms, parlours, building type), clearly labelled as the
 * quick sketch. The full answer follows and supersedes it. This is what
 * makes the chat feel alive on a phone instead of a 30-second spinner.
 */
/**
 * The one shared first-take floor-area formula. The deterministic fallback
 * on the Vercel deployment must use these same numbers — if they ever
 * change, change them here and mirror them there, so the sketch a user
 * sees never depends on which deployment answered.
 */
export const FIRST_TAKE_AREA = {
  flat: { perBedLow: 28, baseLow: 30, perBedHigh: 38, baseHigh: 45 },
  house: { perBedLow: 38, baseLow: 60, perBedHigh: 55, baseHigh: 90 },
} as const;

export function firstTakeArea(beds: number, type: string): { low: number; high: number } {
  const f = type === "flat" ? FIRST_TAKE_AREA.flat : FIRST_TAKE_AREA.house;
  return { low: beds * f.perBedLow + f.baseLow, high: beds * f.perBedHigh + f.baseHigh };
}

export function firstTakeFor(question: string): FirstTake {
  const t = question.toLowerCase();
  const beds = countBefore(t, "bedrooms?|beds?");
  const parlours = countBefore(t, "parlours?|parlors?|living rooms?|sitting rooms?");
  const type = /bungalow/.test(t) ? "bungalow"
    : /duplex/.test(t) ? "duplex"
    : /flat|apartment/.test(t) ? "flat"
    : /storey|story|floor/.test(t) ? "storey building"
    : /house|home/.test(t) ? "house" : null;
  if (beds && type) {
    const baths = beds <= 2 ? "1–2 bathrooms" : beds === 3 ? "2–3 bathrooms"
      : beds === 4 ? "3 bathrooms" : beds === 5 ? "3–4 bathrooms" : "4–5 bathrooms";
    const { low, high } = firstTakeArea(beds, type);
    const lines = [
      `Master bedroom with ensuite, plus ${beds - 1} more bedroom${beds - 1 === 1 ? "" : "s"} — family bedrooms grouped away from the parlour${parlours && parlours > 1 ? "s" : ""} for privacy and quiet.`,
      parlours
        ? `${parlours} parlour${parlours === 1 ? "" : "s"}${parlours > 1 ? " — a main parlour for guests near the entrance, a family parlour deeper inside" : " near the entrance"}, plus dining next to the kitchen.`
        : "Parlour near the entrance, dining next to the kitchen.",
      `Kitchen with store, laundry/utility, and ${baths} plus a guest WC is a sensible start — not every room needs its own bathroom; grouping wet areas keeps plumbing and drainage costs down.`,
      type === "bungalow"
        ? `As a bungalow everything sits on one floor, so the footprint is wide (typically about ${low}–${high} m² of floor area for this size) — plan on a generous plot with room for setbacks, parking, drainage and outdoor space. Roof span over that wide footprint is a key cost driver.`
        : `Typical floor area for this size is roughly ${low}–${high} m²; exact size depends on room dimensions and local rules.`,
      "Full answer is coming now — no project, plot or budget needed first. Those only sharpen it later, if you want.",
    ];
    return {
      title: `A ${beds}-bedroom${parlours ? `, ${parlours}-parlour` : ""} ${type} — a well-understood building type to plan. Quick sketch:`,
      lines,
    };
  }
  return {
    title: "On it — answering directly.",
    lines: ["No project, plot or budget needed first. A short answer lands in seconds, with more detail right after it."],
  };
}

export function FirstTakeCard({ take, recovering, agentName }: {
  take: FirstTake; recovering: boolean; agentName: string;
}) {
  return (
    <div className="rounded-xl border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[var(--accent)]/[0.06] px-4 py-4" role="status">
      <p className="text-xs font-semibold text-[var(--accent-soft)]">
        QUICK SKETCH FROM YOUR QUESTION — NOT {agentName.toUpperCase()}'S ANSWER YET
      </p>
      <p className="mt-1.5 font-bold leading-snug">{take.title}</p>
      <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[var(--text)]">
        {take.lines.map((l) => <li key={l}>• {l}</li>)}
      </ul>
      <p className="mt-3 flex items-center gap-2 text-xs text-[var(--dim)]">
        <span className="app-live-dot inline-block h-2 w-2 rounded-full bg-[var(--success)]" aria-hidden />
        {recovering
          ? "Connection hiccup — still working on the full answer and checking for it automatically. Nothing is lost."
          : "Writing the full answer now…"}
      </p>
    </div>
  );
}

/**
 * Fast, phone-proof asking:
 * 1. The instant first take renders immediately (see above).
 * 2. startAgentQuestion saves the question; generateAgentAnswer produces a
 *    SHORT answer that lands in seconds — works before any project exists.
 * 3. A parallel poller catches the saved answer the moment it lands, even
 *    if the generate connection itself is still hanging or dropped.
 * 4. expandAgentAnswer then appends detail in the background.
 * No red error is ever shown while an answer may still be coming.
 */
export function useAskAgent({ projectId, agentId, conversations: _conversations, queryKey, refresh, onOpen, onClearMessage, setError }: {
  projectId: number | null;
  agentId: string;
  conversations: AskConversation[];
  queryKey: unknown[];
  refresh: () => void;
  onOpen: (conversationId: number) => void;
  onClearMessage: () => void;
  setError: (error: string) => void;
}) {
  const qc = useQueryClient();
  const [pending, setPendingState] = useState(false);
  // Ref guard, not just state: rapid Enter presses in the same tick must
  // not double-fire before React re-renders with pending=true.
  const pendingRef = useRef(false);
  const setPending = (v: boolean) => { pendingRef.current = v; setPendingState(v); };
  const [recovering, setRecovering] = useState(false);
  const [expanding, setExpanding] = useState(false);
  const [expandNote, setExpandNote] = useState("");
  const [firstTake, setFirstTake] = useState<FirstTake | null>(null);
  const runRef = useRef(0);
  const openRef = useRef(onOpen); openRef.current = onOpen;
  const clearRef = useRef(onClearMessage); clearRef.current = onClearMessage;
  const errorRef = useRef(setError); errorRef.current = setError;
  const refreshRef = useRef(refresh); refreshRef.current = refresh;

  const submit = (text: string, conversationId: number | null) => {
    const trimmed = text.trim();
    if (!trimmed) { setError("Ask the agent something first."); return; }
    if (pendingRef.current) return;
    const run = ++runRef.current;
    const alive = () => runRef.current === run;
    setError("");
    setPending(true);
    setRecovering(false);
    setFirstTake(firstTakeFor(trimmed));
    void (async () => {
      let started: { conversationId: number; questionId: number };
      try {
        started = await api.startAgentQuestion({
          projectId, agent: agentId, conversationId, message: trimmed,
          idempotencyKey: typeof crypto !== "undefined" && "randomUUID" in crypto
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        });
      } catch (e) {
        if (!alive()) return;
        setPending(false);
        setFirstTake(null);
        errorRef.current(errMsg(e, "Your question couldn't be saved. Check your connection and ask again — nothing was charged."));
        return;
      }
      if (!alive()) return;
      openRef.current(started.conversationId);
      clearRef.current();
      refreshRef.current();

      let finished = false;
      const expand = (messageId: number) => {
        setExpanding(true);
        setExpandNote("");
        void (async () => {
          let note = "";
          for (let i = 0; i < 2; i++) {
            try {
              const r = await api.expandAgentAnswer({ conversationId: started.conversationId, messageId });
              note = r.expanded ? "" : r.note;
              break;
            } catch {
              note = "More detail couldn't be added just now — the answer above stands on its own. Ask a follow-up if you want that detail.";
              await new Promise((res) => window.setTimeout(res, 3000));
            }
          }
          if (!alive()) return;
          setExpanding(false);
          // Expand failure is surfaced as a quiet note, never silence.
          setExpandNote(note);
          refreshRef.current();
        })();
      };
      const finish = (messageId: number | null, answered: boolean, partial = false) => {
        if (finished || !alive()) return;
        finished = true;
        setPending(false);
        setRecovering(false);
        setFirstTake(null);
        openRef.current(started.conversationId);
        errorRef.current(answered ? "" :
          partial
            ? "The short answer above stands, but the full answer couldn't be generated that time — no credit was charged. Ask again and the agent will pick it up."
            : "The agent couldn't generate an answer that time — the notice in the conversation explains, and no credit was charged. Please ask again.");
        refreshRef.current();
        if (answered && messageId != null) expand(messageId);
      };

      // Parallel poller: the saved answer renders the moment it lands,
      // without waiting for the generate connection to close. A staged
      // partial opening renders too — but it is not the finish: polling
      // continues until the full answer replaces it in place.
      const poller = window.setInterval(() => {
        if (!alive() || finished) { window.clearInterval(poller); return; }
        void qc.fetchQuery({
          queryKey, queryFn: () => api.getIntelligence({ projectId }), staleTime: 0,
        }).then((data) => {
          const conv = data.conversations.find((c) => c.id === started.conversationId);
          const landed = conv?.messages.find((m) => m.role === "assistant" && m.id > started.questionId);
          if (landed) {
            let parsed: { failed?: boolean; partial?: boolean } = {};
            try { parsed = JSON.parse(landed.structured || "{}") as typeof parsed; } catch { parsed = {}; }
            if (parsed.partial === true && parsed.failed !== true) {
              refreshRef.current();
              return;
            }
            window.clearInterval(poller);
            finish(landed.id, parsed.failed !== true, parsed.partial === true);
          }
        }).catch(() => { /* a failed poll is not a failed answer */ });
      }, 4000);

      const deadline = Date.now() + 150_000;
      let attempts = 0;
      while (alive() && !finished && Date.now() < deadline) {
        attempts += 1;
        try {
          const r = await api.generateAgentAnswer({
            conversationId: started.conversationId, questionId: started.questionId,
          });
          window.clearInterval(poller);
          finish(r.messageId, r.answered, r.partial);
          return;
        } catch (e) {
          if (!alive() || finished) return;
          const msg = errMsg(e, "");
          if (!/could not confirm|failed to fetch|network|timed out|timeout|aborted/i.test(msg)) {
            window.clearInterval(poller);
            setPending(false);
            setRecovering(false);
            setFirstTake(null);
            errorRef.current(msg || "The agent couldn't answer just now. Your question is saved above — ask again.");
            refreshRef.current();
            return;
          }
          // Connection dropped mid-generation: calm status only, never a
          // red error — the poller above is already watching for the
          // saved answer, and generate is idempotent on retry.
          setRecovering(true);
          await new Promise((res) => window.setTimeout(res, 4000));
          if (attempts >= 4) break;
        }
      }
      window.clearInterval(poller);
      if (!alive() || finished) return;
      setPending(false);
      setRecovering(false);
      setFirstTake(null);
      openRef.current(started.conversationId);
      errorRef.current("The answer still hasn't arrived after retrying. Your question is saved in this conversation and no credit was charged — tap Ask again and the agent will pick it up.");
      refreshRef.current();
    })();
  };

  // Shape kept for existing callers: ask.isPending drives buttons/chips.
  const ask = { isPending: pending };
  return { ask, submit, recovering, expanding, expandNote, firstTake };
}

export function AgentDirectory({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const qc = useQueryClient();
  const [agentId, setAgentId] = useState<string>("coordinator");
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const agent = AGENT_LIST.find((a) => a.id === agentId) ?? AGENT_LIST[0]!;

  const intelligence = useQuery({
    queryKey: ["intelligence", p.id],
    queryFn: () => api.getIntelligence({ projectId: p.id }),
  });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["intelligence", p.id] }); qc.invalidateQueries({ queryKey: ["record", p.id] }); invalidate(); };
  const conversations = intelligence.data?.conversations ?? [];
  const mine = conversations.filter((c) => c.agent === agentId);
  const active = conversations.find((c) => c.id === conversationId) ?? null;

  const removeConversation = useMutation({
    mutationFn: (id: number) => api.deleteConversation({ id }),
    onSuccess: () => setConversationId(null),
    onSettled: refresh,
  });
  const { ask, submit: submitAsk, recovering, expanding, expandNote, firstTake } = useAskAgent({
    projectId: p.id, agentId, conversations, queryKey: ["intelligence", p.id], refresh,
    onOpen: setConversationId, onClearMessage: () => setMessage(""), setError,
  });
  const submit = (text: string) => submitAsk(text, active?.id ?? null);

  return (
    <div className="space-y-3">
      <Panel id="intelligence-agents" title="Agents — pick a lens"
        sub="Eleven specialist workflows over one shared record. Switching agent changes the lens, not the page: Cost reads BOQ and recorded prices, Regulations reads standards and jurisdiction, Engineering reads checks, Site reads site and weather. The Coordinator classifies your question by discipline and routes it to the right specialist.">
        <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Choose an agent lens">
          {AGENT_LIST.map((a) => {
            const count = conversations.filter((c) => c.agent === a.id).length;
            const on = a.id === agentId;
            return (
              <li key={a.id}>
                <button type="button" aria-pressed={on} title={`${a.name} — ${a.remit}`}
                  onClick={() => { setAgentId(a.id); setConversationId(null); }}
                  className={`min-h-10 rounded-full border px-3.5 text-[13px] font-bold transition-colors ${
                    on ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--text)]"
                       : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--accent)] hover:text-[var(--text)]"
                  }`}>
                  <span className="text-xs font-semibold text-[var(--accent-soft)]">{a.code}</span>{" "}
                  {a.name}{count ? <span className="ml-1 font-mono text-[11px] text-[var(--dim)]">· {count}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 rounded-lg border border-[color-mix(in_srgb,var(--bronze)_50%,transparent)] bg-[var(--bronze)]/[0.08] px-4 py-3 text-sm leading-relaxed">
          <span className="font-bold">How to read an answer.</span> Facts come from your records.
          Assumptions are what the agent had to suppose, and estimates show their arithmetic.
          Sources can only be records this workspace holds — a citation it doesn't hold gets
          stripped on the server. Safety-critical answers arrive flagged for a qualified
          professional, because AI guidance is never certified engineering or regulatory approval.
        </p>
      </Panel>

      <div className="grid items-start gap-3 lg:grid-cols-[264px_minmax(0,1fr)]">
        <Panel title={`${agent.name}`}
          sub={agent.remit}>
          <div className="mt-4 space-y-2">
            <button type="button" onClick={() => setConversationId(null)} aria-pressed={conversationId === null}
              className={`min-h-11 w-full rounded-lg px-3.5 text-left text-sm font-bold ${conversationId === null ? "bg-[var(--ink)] text-[var(--text)]" : "border border-dashed border-[var(--accent)] text-[var(--accent)]"}`}>
              + New conversation
            </button>
            {intelligence.isPending && <SkeletonRows rows={3} label="Reading conversations" />}
            {mine.map((c) => (
              <div key={c.id} className={`flex items-start gap-1 rounded-lg border px-3 py-2 ${active?.id === c.id ? "border-[var(--bronze)] bg-[var(--bronze)]/[0.07]" : "border-[var(--border)]"}`}>
                <button type="button" onClick={() => setConversationId(c.id)} className="min-w-0 flex-1 text-left">
                  <span className="block break-words text-sm font-semibold">{c.title}</span>
                  <span className="font-mono text-[11px] text-[var(--dim)]">
                    {c.messageTotal} MESSAGES · {c.createdAt.slice(0, 10)}
                    {c.messages.some((m) => m.reviewStatus === "needs_professional") ? " · REVIEW FLAGGED" : ""}
                  </span>
                </button>
                <DeleteBtn label={`Delete conversation ${c.title}`} onClick={() => removeConversation.mutate(c.id)} />
              </div>
            ))}
            {mine.length === 0 && !intelligence.isPending && (
              <p className="text-sm leading-relaxed text-[var(--dim)]">
                No conversations with this agent yet. Ask something real about {p.name} — it answers
                from the project record, and names what isn't recorded instead of guessing.
              </p>
            )}
          </div>
          <h3 className="mt-5 text-xs font-semibold text-[var(--dim)]">Project context it can see</h3>
          <ul className="mt-2 space-y-1 text-sm text-[var(--dim)]">
            {[
              [!!data.site, "Site analysis and planning limits", "site"],
              [data.rooms.length > 0, `Studio model (${data.rooms.length} rooms)`, "studio"],
              [data.checks.length > 0, `Engineering checks (${data.checks.length})`, "engineering"],
              [data.boq.length > 0, `BOQ (${data.boq.length} lines)`, "build"],
              [data.schedule.length > 0, "Programme and procurement", "build"],
              [data.documents.length > 0, `Document titles (${data.documents.length}) — never contents`, "documents"],
              [data.team.length > 0, "Team and responsibilities", "connect"],
            ].map(([has, label, tab]) => (
              <li key={label as string}>
                <button type="button" onClick={() => goTab(tab as string)} className="flex w-full items-center gap-2 py-1 text-left">
                  <span className={has ? "text-[var(--success)]" : "text-[var(--dim)]"} aria-hidden>{has ? "✓" : "—"}</span>
                  <span className={has ? "" : "opacity-70"}>{label as string}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title={active ? active.title : `Ask the ${agent.name}`}
          sub={active ? undefined : "Answers are stored with their sources, uncertainty and your review decision."}>
          {!active && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {agent.asks.map((q) => (
                <button key={q} type="button" disabled={ask.isPending} onClick={() => submit(q)}
                  className="min-h-10 rounded-full border border-dashed border-[var(--accent)] px-3.5 text-left text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent)]/10">
                  {q}
                </button>
              ))}
            </div>
          )}
          {active && active.messages.length === 0 && <Empty title="Empty conversation">Ask the first question below.</Empty>}
          <div className="mt-4 space-y-5">
            {active?.messages.map((m) => m.role === "user" ? (
              <div key={m.id} className="ml-auto max-w-[88%] rounded-xl bg-[var(--ink)] px-4 py-3 text-[var(--text)]">
                <p className="text-xs font-semibold text-[var(--bronze-bright)]">YOU · {m.createdAt.slice(0, 10)}</p>
                <p className="mt-1 whitespace-pre-wrap leading-relaxed">{m.body}</p>
              </div>
            ) : (
              <AgentAnswer key={m.id} message={m} agentName={agent.name} projectId={p.id} refresh={refresh} />
            ))}
            {ask.isPending && firstTake && (
              <FirstTakeCard take={firstTake} recovering={recovering} agentName={agent.name} />
            )}
            {expanding && !ask.isPending && (
              <p className="text-xs text-[var(--dim)]" role="status">Adding more detail to that answer…</p>
            )}
            {expandNote && !expanding && (
              <p className="text-xs text-[var(--dim)]" role="status">{expandNote}</p>
            )}
          </div>

          <form className="mt-5" onSubmit={(e) => { e.preventDefault(); submit(message); }}>
            <label className="block">
              <span className="sr-only">Your question for the {agent.name}</span>
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3}
                placeholder={`Ask about ${p.name}…`}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base outline-none focus:border-[var(--bronze)]"
                {...FIELDS.askAgent.message} />
            </label>
            <ErrorLine error={error} />
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button type="submit" disabled={ask.isPending} className={primaryBtn}>
                {ask.isPending ? "Working…" : active ? "Follow up" : "Ask the agent"}
              </button>
              {active && (
                <button type="button" onClick={() => setConversationId(null)} className={ghostBtn}>Start a new conversation</button>
              )}
              <span className="font-mono text-[11px] text-[var(--dim)]">Guidance · not certification</span>
            </div>
          </form>
        </Panel>
      </div>
    </div>
  );
}

export function AgentAnswer({ message, agentName, projectId, refresh, onDesignStudio, onCreateProject }: {
  message: { id: number; body: string; structured: string; reviewStatus: string; createdAt: string };
  agentName: string; projectId: number | null; refresh: () => void;
  onDesignStudio?: () => void; onCreateProject?: () => void;
}) {
  let s: Structured = {};
  try { s = JSON.parse(message.structured || "{}") as Structured; } catch { s = {}; }
  const [added, setAdded] = useState<Set<string>>(new Set());
  const isPartial = s.partial === true;
  const partialFailed = isPartial && s.failed === true;
  const review = useMutation({
    mutationFn: (reviewStatus: "accepted" | "rejected" | "needs_professional" | "pending") =>
      api.setMessageReview({ id: message.id, reviewStatus }),
    onSettled: refresh,
  });
  const addTask = useMutation({
    mutationFn: (t: { title: string; division: string }) => api.addTask({
      projectId: projectId!, division: t.division, title: t.title.slice(0, 200),
      priority: "normal", dueDate: null, assignee: "",
    }),
    onSuccess: (_r, t) => setAdded((x) => new Set(x).add(t.title)),
    onSettled: refresh,
  });

  const reviewLabel: Record<string, string> = {
    pending: "Awaiting your review", accepted: "Accepted by you",
    rejected: "Rejected by you", needs_professional: "Needs qualified professional review",
  };

  return (
    <article className={`rounded-xl border px-4 py-4 sm:px-5 ${
      message.reviewStatus === "needs_professional" ? "border-[color-mix(in_srgb,var(--amber)_70%,transparent)] bg-[var(--amber)]/[0.05]"
      : message.reviewStatus === "rejected" ? "border-[var(--border)] opacity-70"
      : "border-[var(--border)] bg-[var(--surface)]"
    }`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[var(--accent)]">
          {agentName.toUpperCase()} · {message.createdAt.slice(0, 10)}
        </span>
        {isPartial && (
          <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--accent-soft)]" role="status">
            {partialFailed ? "SHORT ANSWER — FULL ANSWER DIDN'T ARRIVE" : "SHORT ANSWER — FULL ANSWER COMING"}
          </span>
        )}
        {s.confidence && !isPartial && (
          <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
            s.confidence === "high" ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"
            : s.confidence === "medium" ? "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"
            : "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]"
          }`}>
            {s.confidence.toUpperCase()} CONFIDENCE
          </span>
        )}
        <span className="ml-auto font-mono text-[11px] text-[var(--dim)]">{(reviewLabel[message.reviewStatus] ?? message.reviewStatus).toUpperCase()}</span>
      </div>

      <section aria-label="Answer" className="mt-3">
        <h4 className="text-xs font-semibold text-[var(--accent-soft)]">Answer</h4>
        <div className="mt-1.5 space-y-3 leading-relaxed">
          {message.body.split(/\n{2,}/).map((para, i) => <p key={i} className="whitespace-pre-wrap">{para}</p>)}
        </div>
      </section>

      {s.requiresProfessionalReview && (
        <p className="mt-4 rounded-lg border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] bg-[color-mix(in_srgb,var(--amber)_10%,transparent)] px-4 py-3 text-sm leading-relaxed">
          <span className="font-bold">A qualified professional must decide this.</span>{" "}
          {s.reviewReason || "This touches safety-critical design or compliance, where AI guidance isn't certification."}
        </p>
      )}

      {(s.disciplineLabel || s.contextUsed?.length) && (
        <p className="mt-3 font-mono text-[11px] leading-relaxed tracking-wide text-[var(--dim)]">
          {s.disciplineLabel ? `DISCIPLINE: ${s.disciplineLabel.toUpperCase()}` : ""}
          {s.routedAgent && s.requestedAgent && s.routedAgent !== s.requestedAgent
            ? ` · ROUTED TO ${(AGENT_LIST.find((a) => a.id === s.routedAgent)?.name ?? s.routedAgent).toUpperCase()}`
            : ""}
          {s.contextUsed?.length ? ` · READ FIRST: ${s.contextUsed.join(", ").toUpperCase()}` : ""}
        </p>
      )}

      {!isPartial && (
        <div className="mt-4 space-y-4 border-t border-[var(--border)] pt-4">
          <section aria-label="What is verified">
            <h4 className="text-xs font-semibold text-[var(--success)]">What is verified</h4>
            <div className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <FindingList title="Verified information" items={s.verified} tone="text-[var(--success)]"
                empty="Nothing independently verified for this answer." />
              <FindingList title="From your project records" items={s.facts} tone="text-[var(--success)]"
                empty="No project record was needed — or none is recorded yet." />
            </div>
          </section>
          <section aria-label="Assumptions">
            <h4 className="text-xs font-semibold text-[var(--warning-text)]">Assumptions</h4>
            <div className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <FindingList title="Assumed, stated plainly" items={s.assumptions} tone="text-[var(--warning-text)]"
                empty="No assumptions were needed." />
              <FindingList title="Estimates, with the working" items={s.estimates} tone="text-[var(--accent-soft)]"
                empty="No estimates in this answer." />
            </div>
          </section>
          <section aria-label="What to check next">
            <h4 className="text-xs font-semibold text-[var(--accent-soft)]">What to check next</h4>
            <div className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <FindingList title="Recommendations" items={s.recommendations} tone="text-[var(--accent-soft)]"
                empty="No recommendation beyond the answer above." />
              <FindingList title="Missing — named exactly" items={s.missing} tone="text-[var(--danger)]"
                empty="Nothing material is missing." />
            </div>
          </section>
        </div>
      )}
      {isPartial && !partialFailed && (
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          <SkeletonRows rows={4} label="Full answer generating — verified facts, assumptions and checks" />
        </div>
      )}
      {isPartial && !partialFailed && (
        <p className="mt-3 flex items-center gap-2 text-xs text-[var(--dim)]" role="status">
          <span className="app-live-dot inline-block h-2 w-2 rounded-full bg-[var(--success)]" aria-hidden />
          The full answer with its findings is generating now and replaces this short answer in place.
        </p>
      )}

      {s.limitations && (
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          <span className="text-xs font-semibold">Limitations ·</span>
          {s.limitations}
        </p>
      )}
      {s.uncertainty && (
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          <span className="text-xs font-semibold">Uncertainty ·</span>
          {s.uncertainty}
        </p>
      )}
      <div className="mt-3">
        <p className="text-xs font-semibold text-[var(--dim)]">SOURCES CITED · ANSWER DATED {message.createdAt.slice(0, 10)}</p>
        {s.sources?.length ? (
          <ul className="mt-1 space-y-1 text-sm text-[var(--dim)]">
            {s.sources.map((x) => <li key={x}>• {x}</li>)}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-[var(--dim)]">
            General professional guidance — no project record was needed for this answer, and no
            citation was invented for it.
          </p>
        )}
      </div>

      {!!s.proposedActions?.length && (
        <div className="mt-4 border-t border-[var(--border)] pt-3.5">
          <p className="text-xs font-semibold text-[var(--dim)]">Optional next steps — only when you're ready</p>
          <ul className="mt-2 space-y-1.5">
            {s.proposedActions.map((t) => (
              <li key={t.title} className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[var(--border)] px-3 py-2">
                <span className="font-mono text-[11px] font-bold text-[var(--accent)]">
                  {divisionById(t.division).code} {divisionById(t.division).name.toUpperCase()}
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium">{t.title}</span>
                {projectId != null ? (
                  <button type="button" disabled={addTask.isPending || added.has(t.title)} onClick={() => addTask.mutate(t)}
                    className="min-h-9 rounded-lg border border-[var(--accent)] px-3 text-xs font-bold text-[var(--accent)] disabled:opacity-50">
                    {added.has(t.title) ? "✓ Task added" : "Accept as task"}
                  </button>
                ) : t.division === "studio" && onDesignStudio ? (
                  <button type="button" onClick={onDesignStudio}
                    className="min-h-9 rounded-lg border border-[var(--accent)] px-3 text-xs font-bold text-[var(--accent)]">
                    Open Design Studio
                  </button>
                ) : onCreateProject ? (
                  <button type="button" onClick={onCreateProject}
                    className="min-h-9 rounded-lg border border-[var(--accent)] px-3 text-xs font-bold text-[var(--accent)]">
                    Create project
                  </button>
                ) : (
                  <span className="font-mono text-[11px] text-[var(--dim)]">Optional next step</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-3.5" role="group" aria-label="Your review of this answer">
        {([
          ["accepted", "✓ Accept"],
          ["needs_professional", "Send for professional review"],
          ["rejected", "Reject"],
          ...(message.reviewStatus !== "pending" ? [["pending", "Reopen"] as const] : []),
        ] as ["accepted" | "rejected" | "needs_professional" | "pending", string][]).map(([id, label]) => (
          <button key={id} type="button" disabled={review.isPending} aria-pressed={message.reviewStatus === id}
            onClick={() => review.mutate(id)}
            className={`min-h-10 rounded-lg px-3.5 text-xs font-bold ${
              message.reviewStatus === id
                ? "bg-[var(--ink)] text-[var(--text)]"
                : "border border-[var(--border)] text-[var(--dim)] hover:text-[var(--text)]"
            }`}>
            {label}
          </button>
        ))}
        <span className="ml-auto self-center font-mono text-[11px] text-[var(--dim)]">Logged in the audit trail</span>
      </div>
    </article>
  );
}

function FindingList({ title, items, tone, empty }: {
  title: string; items?: string[]; tone: string; empty?: string;
}) {
  if (!items?.length && !empty) return null;
  return (
    <div>
      <p className={`text-xs font-semibold ${tone}`}>{title.toUpperCase()}</p>
      {items?.length ? (
        <ul className="mt-1.5 space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
          {items.map((x) => <li key={x}>• {x}</li>)}
        </ul>
      ) : <p className="mt-1.5 text-sm text-[var(--dim)]">{empty}</p>}
    </div>
  );
}
