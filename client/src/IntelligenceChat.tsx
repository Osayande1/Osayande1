import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { AGENT_LIST, AgentAnswer, FirstTakeCard, useAskAgent } from "./Agents";
import { divisionById } from "./data";
import { AppIcon } from "./AppIcons";
import { DeleteBtn, ErrorLine, FIELDS } from "./ui";
import { AiTestSuite } from "./AiTests";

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
  const [message, setMessage] = useState("");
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

  return (
    <div className="mx-auto max-w-6xl px-3 pb-6 pt-3 sm:px-4">
      <div className="app-ribbon mb-3 flex flex-wrap items-center gap-3 px-4 py-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-[#2fb6d9]/14 text-[#7fd4ec]">
          <AppIcon name="intelligence" className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">
            01 / 07 · INTELLIGENCE CHAT
          </p>
          <h1 className="mt-0.5 text-xl font-bold leading-tight tracking-tight sm:text-2xl">
            Talk to your project
          </h1>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-400 sm:text-sm">
            Ask anything, any time — even before a project exists. Say what you want to build
            and get a straight answer first: programme, layout, plot, cost and time drivers.
            Location, plot and budget only sharpen it later. Guidance, never certification.
          </p>
        </div>
        <label className="w-full sm:w-64">
          <span className="sr-only">Project context for this chat</span>
          <select aria-label="Project context for this chat"
            value={projectId ?? ""}
            onChange={(e) => pickProject(e.target.value ? Number(e.target.value) : null)}
            className="min-h-11 w-full truncate rounded-md border border-white/15 bg-[#132235] px-3 text-sm font-semibold text-white outline-none focus:border-[#c19a5b]">
            <option value="">General — whole workspace</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
      </div>

      <div className={`mb-3 rounded-md border px-4 py-3 text-sm leading-relaxed ${
        project ? "border-[#2fb6d9]/35 bg-[#2fb6d9]/[0.06]" : "border-[#c19a5b]/45 bg-[#c19a5b]/[0.07]"}`}>
        {project ? (
          <>
            <span className="font-bold">Context: {project.name}.</span>{" "}
            The agent reads this project's site, model, checks, BOQ with rate provenance,
            programme, procurement, revisions, approvals, documents (titles only), validation
            findings and the impact trail — including which downstream reviews still wait on a
            named person — before answering.{" "}
            <button type="button" onClick={() => onOpenProjectTab(project.id, "intelligence")}
              className="min-h-9 font-bold text-[#7fd4ec]">
              Open briefs & standing warnings →
            </button>
          </>
        ) : projects.length === 0 ? (
          <>
            <span className="font-bold">Start with the idea — no project needed.</span>{" "}
            Tell an agent what you want to build, in any country, and it will talk it through:
            what it involves, the decisions that matter, and the exact next step. When you're
            ready,{" "}
            <button type="button" onClick={onDesignStudio} className="min-h-9 font-bold text-[#dcb87a]">
              describe it in Design Studio
            </button>{" "}
            for a conceptual plan pack, or{" "}
            <button type="button" onClick={onCreateProject} className="min-h-9 font-bold text-[#dcb87a]">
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

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <section className="app-panel" aria-label="Agents and conversations">
          <div className="app-panel-head px-4 py-3">
            <h2 className="font-bold tracking-tight">Specialised agents</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">
              Eleven specialist workflows over one shared record. Each agent has its own
              method and reads its own slice first — Cost reads BOQ and recorded prices,
              Regulations reads standards and jurisdiction, Engineering reads checks, Site
              reads site and weather. Ask the Coordinator and your question is classified by
              discipline and routed to the right specialist.
            </p>
          </div>
          <div className="px-3 py-3">
            <label className="block lg:hidden">
              <span className="sr-only">Choose an agent</span>
              <select aria-label="Choose an agent" value={agentId}
                onChange={(e) => pickAgent(e.target.value)}
                className="min-h-11 w-full rounded-md border border-white/15 bg-[#132235] px-3 text-sm font-semibold text-white outline-none focus:border-[#c19a5b]">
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
                    <button type="button" aria-pressed={on} onClick={() => pickAgent(a.id)}
                      className={`w-full rounded-md border px-3.5 py-2.5 text-left ${
                        on ? "border-[#c19a5b] bg-[#c19a5b]/[0.1]" : "border-white/10 hover:border-[#2fb6d9]/60"}`}>
                      <span className={`font-mono text-[9px] font-bold tracking-[0.14em] ${on ? "text-[#dcb87a]" : "text-[#7fd4ec]"}`}>
                        {a.code} {divisionById(a.division).name.toUpperCase()}
                        {count ? ` · ${count} CONVERSATION${count === 1 ? "" : "S"}` : ""}
                      </span>
                      <span className="block text-sm font-bold leading-snug">{a.name}</span>
                      {on && <span className="mt-0.5 block text-xs leading-relaxed text-slate-400">{a.remit}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>

            <h3 className="mt-4 font-mono text-[10px] font-bold tracking-[0.16em] text-[var(--dim)]">
              CONVERSATIONS WITH THE {agent.name.toUpperCase()}
            </h3>
            <div className="mt-2 space-y-1.5">
              <button type="button" onClick={() => setConversationId(null)}
                aria-pressed={conversationId === null}
                className={`min-h-11 w-full rounded-md px-3.5 text-left text-sm font-bold ${
                  conversationId === null
                    ? "bg-[#c19a5b] text-[#221806]"
                    : "border border-dashed border-[#2fb6d9]/60 text-[#7fd4ec]"}`}>
                + New conversation
              </button>
              {intelligence.isPending && <p className="text-sm text-[var(--dim)]">Reading conversations…</p>}
              {intelligence.isError && (
                <p role="alert" className="text-sm text-red-300">Conversations couldn't be loaded. Reload to try again.</p>
              )}
              {mine.map((c) => (
                <div key={c.id}
                  className={`flex items-start gap-1 rounded-md border px-3 py-2 ${
                    active?.id === c.id ? "border-[#c19a5b] bg-[#c19a5b]/[0.07]" : "border-white/10"}`}>
                  <button type="button" onClick={() => setConversationId(c.id)}
                    className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-semibold">{c.title}</span>
                    <span className="font-mono text-[10px] text-[var(--dim)]">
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
                  className="min-h-11 w-full rounded-md border border-dashed border-[#2fb6d9]/60 px-3.5 text-sm font-bold text-[#7fd4ec]">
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
            <h2 className="truncate font-bold tracking-tight">
              {active ? active.title : agent.name}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--dim)]">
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
                      className="min-h-10 rounded-full border border-dashed border-[#2fb6d9]/60 px-3.5 text-left text-xs font-medium text-[#7fd4ec] hover:bg-[#2fb6d9]/10">
                      {q}
                    </button>
                  ))}
                </div>
                <div className="mt-5 rounded-md border border-[#c19a5b]/45 bg-[#c19a5b]/[0.07] px-4 py-3 text-sm leading-relaxed">
                  <span className="font-bold">How it answers.</span> Answer first, detail right
                  after — no project, plot or budget needed before asking. Typical ranges are
                  labelled typical, assumptions are stated, and nothing is invented: no fake
                  prices, codes or citations. Safety-critical answers arrive flagged for a
                  qualified professional, because AI guidance is never certified engineering,
                  compliance or safety approval.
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
                className="mb-4 min-h-10 rounded-md border border-dashed border-[#2fb6d9]/60 px-3.5 text-xs font-bold text-[#7fd4ec]">
                Load earlier messages ({active.messageTotal} in this conversation)
              </button>
            )}
            <div className="space-y-5">
              {[...(active ? olderMessages[active.id]?.messages ?? [] : []), ...(active?.messages ?? [])].map((m) => m.role === "user" ? (
                <div key={m.id} className="ml-auto max-w-[88%] rounded-lg bg-[#132a44] px-4 py-3 text-white">
                  <p className="font-mono text-[9px] tracking-[0.16em] text-[#dcb87a]">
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

          <form className="border-t border-white/10 px-4 py-3 pb-safe"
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
                className="w-full rounded-md border border-[#31506f] bg-[#0b1624] px-3.5 py-3 text-base text-[var(--text)] outline-none placeholder:text-slate-500 focus:border-[#2fb6d9]"
                {...FIELDS.askAgent.message} />
            </label>
            <ErrorLine error={error} />
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button type="submit" disabled={ask.isPending}
                className="min-h-11 rounded-md bg-[#c19a5b] px-5 text-sm font-bold text-[#221806] hover:bg-[#dcb87a] disabled:opacity-60">
                {ask.isPending ? "Working…" : active ? "Follow up" : "Ask the agent"}
              </button>
              {active && (
                <button type="button" onClick={() => setConversationId(null)}
                  className="min-h-11 rounded-md border border-white/15 px-4 text-sm font-semibold text-slate-200 hover:border-[#2fb6d9]">
                  New conversation
                </button>
              )}
              <span className="ml-auto font-mono text-[10px] text-[var(--dim)]">
                GUIDANCE · NOT CERTIFICATION
              </span>
            </div>
          </form>
        </section>
      </div>

      <AiTestSuite projectId={projectId} onOpenConversation={(id) => { setAgentId("coordinator"); setConversationId(id); refresh(); }} />
    </div>
  );
}
