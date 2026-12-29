import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { AGENT_LIST, AgentAnswer, FirstTakeCard, useAskAgent } from "./Agents";
import { divisionById } from "./data";
import { DeleteBtn, ErrorLine, FIELDS } from "./ui";
import { takePendingQuestion } from "./pendingQuestion";
import { AiTestSuite } from "./AiTests";
import { DivisionHeader } from "./DivisionHeader";
import { DivisionGuide } from "./Guidance";
import { SkeletonRows } from "./DivisionChrome";

export type ChatProject = { id: number; name: string; type: string };

/**
 * The Intelligence chat room: eleven specialised agents and a real
 * conversation history. Answers work BEFORE any project exists — ask about
 * a building idea and get programme, layout and cost/time drivers straight
 * away; with a project selected, answers ground in its record instead.
 */
export function IntelligenceChat({ projects, currentProjectId, onSelectProject, onCreateProject, onDesignStudio, onOpenProjectTab }: {
  projects: ChatProject[];
  currentProjectId: number | null;
  onSelectProject: (id: number | null) => void;
  onCreateProject: () => void;
  onDesignStudio: () => void;
  onOpenProjectTab: (id: number, tab: string) => void;
}) {
  const qc = useQueryClient();
  const [agentId, setAgentId] = useState<string>("coordinator");
  const [conversationId, setConversationId] = useState<number | null>(null);
  // A question tapped on Home arrives here as a draft in the input —
  // prefilled, never sent automatically.
  const [message, setMessage] = useState(() => takePendingQuestion() ?? "");
  const [error, setError] = useState("");
  const agent = AGENT_LIST.find((a) => a.id === agentId) ?? AGENT_LIST[0]!;
  const project = projects.find((p) => p.id === currentProjectId) ?? null;
  const projectId = project?.id ?? null;

  // Paginated: latest 20 conversations, each with its latest 60
  // messages. Load-more widens the page; older messages load per
  // conversation. The server never ships the whole history at once.
  const [conversationLimit, setConversationLimit] = useState(20);
  const [olderMessages, setOlderMessages] = useState<Record<number, { messages: { id: number; role: "user" | "assistant"; body: string; structured: string; reviewStatus: "pending" | "accepted" | "rejected" | "needs_professional"; createdAt: string }[]; hasOlder: boolean }>>({});
  const intelligence = useQuery({
    queryKey: ["intelligence", projectId ?? "general", conversationLimit],
    queryFn: () => api.getIntelligence({ projectId, conversationLimit }),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["intelligence"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    if (projectId != null) qc.invalidateQueries({ queryKey: ["project", projectId] });
  };
  const conversations = intelligence.data?.conversations ?? [];
  const mine = conversations.filter((c) => c.agent === agentId);
  const active = conversations.find((c) => c.id === conversationId) ?? null;

  const removeConversation = useMutation({
    mutationFn: (id: number) => api.deleteConversation({ id }),
    onSuccess: () => setConversationId(null),
    onSettled: refresh,
  });
  const { ask, submit: submitAsk, recovering, expanding, expandNote, firstTake } = useAskAgent({
    projectId, agentId, conversations,
    queryKey: ["intelligence", projectId ?? "general", conversationLimit], refresh,
    onOpen: setConversationId, onClearMessage: () => setMessage(""), setError,
  });
  const submit = (text: string) => submitAsk(text, active?.id ?? null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const messageCount = active?.messages.length ?? 0;
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messageCount, ask.isPending, active?.id, firstTake, expanding]);

  const pickAgent = (id: string) => { setAgentId(id); setConversationId(null); setError(""); };
  const pickProject = (id: number | null) => {
    onSelectProject(id); setConversationId(null); setError("");
  };

  /* Building brief → structured requirements (six-phase workflow, Phase 1):
     a plain-language brief is read into the editable requirements record
     on the selected project. The chat also answers about it, but the
     record is what the design is built from — and the owner corrects it
     in Studio → Workflow before anything is designed from it. */
  const [briefText, setBriefText] = useState("");
  const [briefDone, setBriefDone] = useState("");
  const [briefError, setBriefError] = useState("");
  const sendBrief = useMutation({
    mutationFn: async (text: string) => {
      const draft = await api.parseBrief({ text });
      if (!projectId) throw new Error("Choose a project first — the requirements belong to a project.");
      await api.saveRequirements({
        projectId, briefText: text, buildingType: draft.buildingType, location: draft.location,
        plot: draft.plot, bedrooms: draft.bedrooms, bathrooms: draft.bathrooms,
        livingRooms: draft.livingRooms, diningRooms: draft.diningRooms, kitchens: draft.kitchens,
        studies: draft.studies, storageRooms: draft.storageRooms, utilityRooms: draft.utilityRooms,
        parkingSpaces: draft.parkingSpaces, outdoor: draft.outdoor, floors: draft.floors,
        style: draft.style, accessibility: draft.accessibility, lifestyle: draft.lifestyle,
        budget: draft.budget, budgetText: draft.budgetText,
        detailsJson: JSON.stringify({ extras: draft.extras }),
      });
      return draft;
    },
    onSuccess: () => {
      setBriefDone("Brief saved as structured requirements on this project — open Studio → Workflow to check and correct every line.");
      setBriefError(""); setBriefText(""); refresh();
    },
    onError: (e) => { setBriefError(e instanceof Error ? e.message : "That brief couldn't be saved."); setBriefDone(""); },
  });

  return (
    <div className="mx-auto max-w-6xl px-3 pb-6 pt-3 sm:px-4">
      <div className="mb-3">
      <DivisionHeader divisionId="intelligence" title="Talk to your project"
        tagline="Ask anything, any time — even before a project exists. Say what you want to build and get a straight answer first: programme, layout, plot, cost and time drivers. Location, plot and budget only sharpen it later. Guidance, never certification.">
        <label className="w-full sm:w-64">
          <span className="sr-only">Project context for this chat</span>
          <select aria-label="Project context for this chat"
            value={projectId ?? ""}
            onChange={(e) => pickProject(e.target.value ? Number(e.target.value) : null)}
            className="min-h-11 w-full break-words rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3 text-sm font-semibold text-[var(--text)] outline-none focus:border-[var(--accent)]">
            <option value="">General — whole workspace</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
      </DivisionHeader>
      </div>

      <div className="mb-3">
        <DivisionGuide divisionId="intelligence" context="standalone" />
      </div>

      <div className="mb-3 rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
        <p className="text-sm font-bold">Start from a building brief</p>
        <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
          Say what you want to build in plain words — “a modern seven-bedroom duplex with two living rooms…” — and ARCHSPHERE reads it into structured requirements on {project ? "this project" : "the project you choose above"}. Check and correct them in Studio → Workflow before designing from them.
        </p>
        <form className="mt-2 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (briefText.trim()) sendBrief.mutate(briefText); }}>
          <textarea value={briefText} onChange={(e) => setBriefText(e.target.value)} rows={2} {...FIELDS.parseBrief.text}
            className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
            placeholder="I want a modern seven-bedroom duplex with two living rooms…" />
          <span className="flex flex-wrap gap-2">
            <button type="submit" disabled={!briefText.trim() || sendBrief.isPending || !projectId}
              className="min-h-11 rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-40">
              {sendBrief.isPending ? "Reading the brief…" : "Save brief as requirements"}
            </button>
            {projectId && briefDone && (
              <button type="button" onClick={() => onOpenProjectTab(projectId, "studio")}
                className="min-h-11 rounded-md border border-[var(--border)] px-4 text-sm font-bold">
                Open requirements in Studio
              </button>
            )}
          </span>
        </form>
        {!projectId && <p className="mt-2 text-xs text-[var(--dim)]">Choose a project above first — requirements belong to a project.</p>}
        {briefDone && <p role="status" className="mt-2 text-sm font-medium">{briefDone}</p>}
        {briefError && <ErrorLine error={briefError} />}
      </div>

      <button type="button"
        onClick={() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }))}
        className="mb-3 flex min-h-12 w-full items-center gap-3 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-4 text-left transition-colors hover:border-[var(--accent)]"
        aria-label="Open command palette — search projects, BOQ lines, documents and actions">
        <span className="min-w-0 flex-1 break-words text-sm text-[var(--dim)]">
          Search projects, BOQ lines, documents, actions — or jump anywhere
        </span>
        <kbd className="shrink-0 rounded border border-[var(--border-strong)] bg-[var(--surface-3)] px-2 py-1 font-mono text-[11px] font-bold">Ctrl/⌘ K</kbd>
      </button>

      <div className={`mb-3 rounded-md border px-4 py-3 text-sm leading-relaxed ${
        project ? "border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent)]/[0.06]" : "border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[var(--accent)]/[0.07]"}`}>
        {project ? (
          <>
            <span className="font-bold">Context: {project.name}.</span>{" "}
            The agent reads this project's site, model, checks, BOQ with rate provenance,
            programme, procurement, revisions, approvals, documents (titles only), validation
            findings and the impact trail — including which downstream reviews still wait on a
            named person — before answering.{" "}
            <button type="button" onClick={() => onOpenProjectTab(project.id, "intelligence")}
              className="min-h-9 font-bold text-[var(--accent-soft)]">
              Open briefs & standing warnings →
            </button>
          </>
        ) : projects.length === 0 ? (
          <>
            <span className="font-bold">Start with the idea — no project needed.</span>{" "}
            Tell an agent what you want to build, in any country, and it will talk it through:
            what it involves, the decisions that matter, and the exact next step. When you're
            ready,{" "}
            <button type="button" onClick={onDesignStudio} className="min-h-9 font-bold text-[var(--accent-soft)]">
              describe it in Design Studio
            </button>{" "}
            for a conceptual plan pack, or{" "}
            <button type="button" onClick={onCreateProject} className="min-h-9 font-bold text-[var(--accent-soft)]">
              create the project
            </button>{" "}
            with its real location so weather, feasibility and costs switch on.
          </>
        ) : (
          <>
            <span className="font-bold">General chat.</span>{" "}
            Agents see your project list and registers, not one project's detail. Pick a project
            above for answers grounded in its full record.
          </>
        )}
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-[264px_minmax(0,1fr)]">
        <section className="app-panel" aria-label="Agents and conversations">
          <div className="app-panel-head px-4 py-3">
            <h2 className="font-bold tracking-tight">Agents — pick a lens</h2>
            <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
              Eleven specialists over one shared record. Ask the Coordinator and your
              question is routed to the right one.
            </p>
            <details className="explain">
              <summary>What each agent reads first</summary>
              <p className="pb-1 text-[13px] leading-relaxed text-[var(--dim)]">
                Cost reads BOQ and recorded prices, Regulations reads standards and
                jurisdiction, Engineering reads checks, Site reads site and weather.
              </p>
            </details>
          </div>
          <div className="px-3 py-3">
            <label className="block lg:hidden">
              <span className="sr-only">Choose an agent</span>
              <select aria-label="Choose an agent" value={agentId}
                onChange={(e) => pickAgent(e.target.value)}
                className="min-h-11 w-full rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3 text-sm font-semibold text-[var(--text)] outline-none focus:border-[var(--accent)]">
                {AGENT_LIST.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
            <ul className="hidden gap-1.5 lg:grid">
              {AGENT_LIST.map((a) => {
                const count = conversations.filter((c) => c.agent === a.id).length;
                const on = a.id === agentId;
                return (
                  <li key={a.id}>
                    <button type="button" aria-pressed={on} onClick={() => pickAgent(a.id)} title={a.remit}
                      className={`flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-[13px] transition-colors ${
                        on ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] font-bold shadow-[inset_2px_0_0_var(--accent)]"
                           : "font-medium text-[var(--dim)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"}`}>
                      <span className="text-xs font-semibold text-[var(--accent-soft)]">{a.code}</span>
                      <span className="min-w-0 flex-1 break-words">{a.name}</span>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--dim)]">
                        {divisionById(a.division).name.toUpperCase()}{count ? ` · ${count}` : ""}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <h3 className="mt-4 text-xs font-semibold text-[var(--dim)]">
              CONVERSATIONS WITH THE {agent.name.toUpperCase()}
            </h3>
            <div className="mt-2 space-y-1.5">
              <button type="button" onClick={() => setConversationId(null)}
                aria-pressed={conversationId === null}
                className={`min-h-11 w-full rounded-md px-3.5 text-left text-sm font-bold ${
                  conversationId === null
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border border-dashed border-[color-mix(in_srgb,var(--accent)_60%,transparent)] text-[var(--accent-soft)]"}`}>
                + New conversation
              </button>
              {intelligence.isPending && <SkeletonRows rows={3} label="Reading conversations" />}
              {intelligence.isError && (
                <p role="alert" className="text-sm text-[var(--danger-soft)]">Conversations couldn't be loaded. Reload to try again.</p>
              )}
              {mine.map((c) => (
                <div key={c.id}
                  className={`flex items-start gap-1 rounded-md border px-3 py-2 ${
                    active?.id === c.id ? "border-[var(--accent)] bg-[var(--accent)]/[0.07]" : "border-[var(--border)]"}`}>
                  <button type="button" onClick={() => setConversationId(c.id)}
                    className="min-w-0 flex-1 text-left">
                    <span className="block break-words text-sm font-semibold">{c.title}</span>
                    <span className="font-mono text-[11px] text-[var(--dim)]">
                      {c.messageTotal} MESSAGES · {c.createdAt.slice(0, 10)}
                      {c.messages.some((m) => m.reviewStatus === "needs_professional") ? " · REVIEW FLAGGED" : ""}
                    </span>
                  </button>
                  <DeleteBtn label={`Delete conversation ${c.title}`}
                    onClick={() => removeConversation.mutate(c.id)} />
                </div>
              ))}
              {intelligence.data?.hasMoreConversations && (
                <button type="button" onClick={() => setConversationLimit((n) => n + 20)}
                  className="min-h-11 w-full rounded-md border border-dashed border-[color-mix(in_srgb,var(--accent)_60%,transparent)] px-3.5 text-sm font-bold text-[var(--accent-soft)]">
                  Load older conversations ({intelligence.data.totalConversations} total)
                </button>
              )}
              {mine.length === 0 && !intelligence.isPending && (
                <p className="text-sm leading-relaxed text-[var(--dim)]">
                  No conversations with this agent yet{project ? ` about ${project.name}` : ""}.
                  Ask something real — it answers from the record and names what isn't recorded
                  instead of guessing.
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="app-panel flex min-h-[60dvh] flex-col" aria-label={`Chat with the ${agent.name}`}>
          <div className="app-panel-head px-4 py-3">
            <h2 className="break-words font-bold tracking-tight">
              {active ? active.title : agent.name}
            </h2>
            <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
              {agent.remit} Answers are stored with their sources, confidence, uncertainty and
              your review decision.
            </p>
          </div>

          <div ref={scrollRef} className="app-thin-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">
            {!active && (
              <div>
                <p className="text-sm leading-relaxed text-[var(--dim)]">
                  Start with a real question, or tap one of these:
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {agent.asks.map((q) => (
                    <button key={q} type="button" disabled={ask.isPending} onClick={() => submit(q)}
                      className="min-h-10 rounded-full border border-dashed border-[color-mix(in_srgb,var(--accent)_60%,transparent)] px-3.5 text-left text-xs font-medium text-[var(--accent-soft)] hover:bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]">
                      {q}
                    </button>
                  ))}
                </div>
                <div className="mt-5 rounded-md border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[var(--accent)]/[0.07] px-4 py-3 text-sm leading-relaxed">
                  <span className="font-bold">How it answers.</span> Answer first, detail right
                  after — no project, plot or budget needed before asking. Typical ranges are
                  labelled typical, assumptions are stated, and nothing is invented: no fake
                  prices, codes or citations. Safety-critical answers arrive flagged for a
                  qualified professional, because AI guidance is never certified engineering,
                  compliance or safety approval.
                  <details className="explain">
                    <summary>Why answers arrive in stages</summary>
                    <p className="pb-1 text-sm leading-relaxed text-[var(--dim)]">
                      A short answer first, then the full answer with findings, then more
                      detail. That is staged delivery, not live token streaming: this
                      runtime answers in whole calls, so the short answer is saved first
                      and the full answer replaces it in place.
                    </p>
                  </details>
                </div>
              </div>
            )}

            {active?.hasOlderMessages && (
              <button type="button"
                onClick={async () => {
                  const loaded = olderMessages[active.id]?.messages ?? [];
                  const beforeId = loaded[0]?.id ?? active.messages[0]?.id ?? null;
                  const r = await api.getConversationMessages({ conversationId: active.id, beforeId });
                  setOlderMessages((prev) => ({
                    ...prev,
                    [active.id]: { messages: [...r.messages, ...loaded], hasOlder: r.hasOlderMessages },
                  }));
                }}
                className="mb-4 min-h-10 rounded-md border border-dashed border-[color-mix(in_srgb,var(--accent)_60%,transparent)] px-3.5 text-xs font-bold text-[var(--accent-soft)]">
                Load earlier messages ({active.messageTotal} in this conversation)
              </button>
            )}
            <div className="space-y-5">
              {[...(active ? olderMessages[active.id]?.messages ?? [] : []), ...(active?.messages ?? [])].map((m) => m.role === "user" ? (
                <div key={m.id} className="ml-auto max-w-[88%] rounded-lg bg-[var(--surface-3)] px-4 py-3 text-[var(--text)]">
                  <p className="text-xs font-semibold text-[var(--accent-soft)]">
                    YOU · {m.createdAt.slice(0, 10)}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap leading-relaxed">{m.body}</p>
                </div>
              ) : (
                <AgentAnswer key={m.id} message={m} agentName={agent.name}
                  projectId={projectId} refresh={refresh}
                  onDesignStudio={onDesignStudio} onCreateProject={onCreateProject} />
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
          </div>

          <form className="border-t border-[var(--border)] px-4 py-3 pb-safe"
            onSubmit={(e) => { e.preventDefault(); submit(message); }}>
            <label className="block">
              <span className="sr-only">Your question for the {agent.name}</span>
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(message); }
                }}
                placeholder={project
                  ? `Ask about ${project.name}…  (Enter to send, Shift+Enter for a new line)`
                  : "e.g. I want to build a seven bedroom, two parlour bungalow…"}
                className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                {...FIELDS.askAgent.message} />
            </label>
            <ErrorLine error={error} />
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button type="submit" disabled={ask.isPending}
                className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-60">
                {ask.isPending ? "Working…" : active ? "Follow up" : "Ask the agent"}
              </button>
              {active && (
                <button type="button" onClick={() => setConversationId(null)}
                  className="min-h-11 rounded-md border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text)] hover:border-[var(--accent)]">
                  New conversation
                </button>
              )}
              <span className="ml-auto font-mono text-[11px] text-[var(--dim)]">Guidance · not certification</span>
            </div>
          </form>
        </section>
      </div>

      <AiTestSuite projectId={projectId} onOpenConversation={(id) => { setAgentId("coordinator"); setConversationId(id); refresh(); }} />
    </div>
  );
}
