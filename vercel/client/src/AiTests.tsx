import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { ErrorLine, errMsg } from "./ui";

/**
 * Structured AI test suite: realistic AEC questions, expected behaviour,
 * and the recorded result of the last run. Deterministic runs check the
 * orchestration layer itself (routing, safety flagging, missing-info
 * naming, invented-price guard) with no model call and no credit. A live
 * run puts one question through real generation — charged like a normal
 * question — in a clearly titled test conversation.
 */
export function AiTestSuite({ projectId, onOpenConversation }: {
  projectId: number | null;
  onOpenConversation: (conversationId: number) => void;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [liveNote, setLiveNote] = useState("");
  const suite = useQuery({
    queryKey: ["ai-tests"],
    queryFn: () => api.getAiTests({}),
    enabled: open,
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["ai-tests"] });
    qc.invalidateQueries({ queryKey: ["intelligence"] });
  };
  const runAll = useMutation({
    mutationFn: () => api.runAiTests({}),
    onSuccess: (r) => {
      setError("");
      setLiveNote(`Deterministic run complete: ${r.passed}/${r.total} passed${r.failed ? `, ${r.failed} failed — see the failing tests below` : ""}.`);
    },
    onError: (e) => setError(errMsg(e, "The test run couldn't be recorded. Try again.")),
    onSettled: refresh,
  });
  const runLive = useMutation({
    mutationFn: (testId: string) => api.runAiTestLive({ testId, projectId }),
    onSuccess: (r) => {
      setError("");
      setLiveNote(`Live test ${r.testId}: ${r.status.toUpperCase()}. The full answer is saved as a test conversation.`);
      onOpenConversation(r.conversationId);
    },
    onError: (e) => setError(errMsg(e, "That live test couldn't run. Nothing was recorded.")),
    onSettled: refresh,
  });

  const summary = suite.data?.summary;
  const categories = [...new Set((suite.data?.tests ?? []).map((t) => t.category))];

  return (
    <section className="app-panel mt-3" aria-label="AI test suite">
      <div className="app-panel-head flex flex-wrap items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#7fd4ec]">
            INTELLIGENCE QUALITY
          </p>
          <h2 className="mt-0.5 font-bold tracking-tight">AI test suite</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
            Realistic AEC questions with expected behaviour — programme generation, project-aware
            answers, BOQ and cost honesty, site and engineering assistance, follow-ups, error
            recovery, missing information and unsupported requests. Results are recorded, not claimed.
          </p>
        </div>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}
          className="min-h-11 rounded-md border border-white/20 px-4 text-sm font-bold hover:border-[#2fb6d9]">
          {open ? "Hide tests" : "Show tests"}
        </button>
      </div>

      {open && (
        <div className="px-4 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={runAll.isPending} onClick={() => runAll.mutate()}
              className="min-h-11 rounded-md bg-[#c19a5b] px-5 text-sm font-bold text-[#221806] hover:bg-[#dcb87a] disabled:opacity-60">
              {runAll.isPending ? "Running…" : "Run all checks (no credit)"}
            </button>
            {summary && (
              <span className="font-mono text-[11px] text-slate-300" role="status">
                {summary.passed}/{summary.total} PASSING
                {summary.failed ? ` · ${summary.failed} FAILING` : ""}
                {summary.notRun ? ` · ${summary.notRun} NOT RUN YET` : ""}
                {summary.lastRunAt ? ` · LAST RUN ${summary.lastRunAt.slice(0, 10)}` : ""}
              </span>
            )}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            “Run all checks” tests the orchestration layer itself — discipline classification,
            agent routing, safety flagging, missing-information naming and the invented-price
            guard — instantly, with no AI credit. “Run live” on a single test asks the real
            question through generation (1 AI credit, like any question) and checks the actual
            answer. Project-context tests use the project selected above when one is chosen.
          </p>
          <ErrorLine error={error} />
          {liveNote && <p className="mt-2 text-sm text-emerald-300" role="status">{liveNote}</p>}
          {suite.isPending && <p className="mt-4 text-sm text-slate-400">Reading the test suite…</p>}
          {suite.isError && (
            <p role="alert" className="mt-4 text-sm text-red-300">
              The test suite couldn't be loaded. Reload to try again.
            </p>
          )}

          {categories.map((category) => (
            <div key={category} className="mt-5">
              <h3 className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#dcb87a]">
                {category.toUpperCase()}
              </h3>
              <ul className="mt-2 space-y-2">
                {(suite.data?.tests ?? []).filter((t) => t.category === category).map((t) => (
                  <li key={t.id} className="rounded-md border border-white/10 px-3.5 py-3">
                    <div className="flex flex-wrap items-start gap-2">
                      <span className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                        !t.latest ? "bg-white/10 text-slate-300"
                        : t.latest.status === "pass" ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-red-500/15 text-red-300"}`}>
                        {!t.latest ? "NOT RUN" : t.latest.status.toUpperCase()}
                        {t.latest ? ` · ${t.latest.mode.toUpperCase()}` : ""}
                      </span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {t.id} · {t.context === "none" ? "NO PROJECT" : t.context === "project" ? "PROJECT RECORD" : "SPARSE PROJECT"}
                      </span>
                      <button type="button" disabled={runLive.isPending}
                        onClick={() => runLive.mutate(t.id)}
                        aria-label={`Run live test ${t.id}: ${t.question}`}
                        className="ml-auto min-h-9 rounded-md border border-[#2fb6d9]/60 px-3 text-xs font-bold text-[#7fd4ec] hover:bg-[#2fb6d9]/10 disabled:opacity-50">
                        {runLive.isPending && runLive.variables === t.id ? "Running live…" : "Run live"}
                      </button>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold leading-snug">{t.question}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      <span className="font-bold text-slate-300">Expected:</span> {t.expected}
                    </p>
                    {t.latest && (
                      <p className="mt-1.5 break-words text-xs leading-relaxed text-slate-400">
                        <span className="font-bold text-slate-300">Result ({t.latest.createdAt.slice(0, 10)}):</span>{" "}
                        {t.latest.result}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
