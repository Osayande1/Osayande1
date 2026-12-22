import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { divisionById, fmtDate } from "./data";
import { FieldLoop } from "./BuildField";
import { useProjectRecord, useRecordInvalidate } from "./ProjectRecord";
import { SystemSummary, useProjectSystem } from "./System";
import { Empty, ErrorLine, FIELDS, Panel, StatusChip, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { AppIcon } from "./AppIcons";

/**
 * Field mode: the phone-first site surface. Photos, inspections, punch
 * items and daily logs (with the offline queue), task updates, approval
 * decisions and pending downstream reviews — all writing to the same
 * project record the office reads. Large touch targets throughout.
 */
export function FieldMode({ projects, currentProjectId, onSelectProject, onCreateProject, onOpenProjectTab }: {
  projects: { id: number; name: string; type: string; location: string; country: string }[];
  currentProjectId: number | null;
  onSelectProject: (id: number) => void;
  onCreateProject: () => void;
  onOpenProjectTab: (id: number, tab: string) => void;
}) {
  const projectId = currentProjectId ?? projects[0]?.id ?? null;
  const qc = useQueryClient();
  const detail = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => api.getProject({ id: projectId! }),
    enabled: projectId != null,
  });
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["project", projectId] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["system", projectId] });
    qc.invalidateQueries({ queryKey: ["record", projectId] });
  };

  if (!projects.length)
    return (
      <div className="mx-auto max-w-3xl px-3 pb-10 pt-3 sm:px-4">
        <section className="app-panel px-5 py-6">
          <p className="font-mono text-[10px] tracking-[0.22em] text-[#7fd4ec]">FIELD MODE</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">Site work needs a project first</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Photos, inspections, punch items and approvals all attach to a real project record.
            Create the first project and Field mode opens on it.
          </p>
          <button type="button" onClick={onCreateProject} className={`${primaryBtn} mt-4 min-h-12 px-6`}>
            Create the first project
          </button>
        </section>
      </div>
    );

  const data = detail.data;
  return (
    <div className="mx-auto max-w-5xl px-3 pb-10 pt-3 sm:px-4">
      <header className="app-ribbon px-4 py-4">
        <div className="flex flex-wrap items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[#2fb6d9]/40 bg-[#2fb6d9]/12 text-[#7fd4ec]">
            <AppIcon name="build" className="h-6 w-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[9px] font-bold tracking-[0.22em] text-[#dcb87a]">FIELD MODE · ON SITE</p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight">Photos, inspections, tasks, approvals</h1>
            <p className="mt-0.5 text-sm text-slate-400">
              Everything here writes to the same record the office, the BOQ and the agents read.
              No signal? Records queue on this phone and sync when you're back.
            </p>
          </div>
        </div>
        <label className="mt-3 block">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500">Project</span>
          <select aria-label="Field mode project" value={projectId ?? ""}
            onChange={(e) => onSelectProject(Number(e.target.value))}
            className={`${inputCls} mt-1 min-h-12 text-base`}>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}{[p.location, p.country].filter(Boolean).length ? ` — ${[p.location, p.country].filter(Boolean).join(", ")}` : ""}
              </option>
            ))}
          </select>
        </label>
      </header>

      {detail.isPending || !data?.project ? (
        <div className="app-panel mt-3 px-5 py-8" role="status">
          <p className="font-bold">Loading the site record…</p>
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <SystemSummary projectId={data.project.id} goTab={(t) => onOpenProjectTab(data.project!.id, t)} />
          <FieldLoop data={data} invalidate={invalidate} />
          <div className="grid items-start gap-3 lg:grid-cols-2">
            <FieldTasks projectId={data.project.id} today={data.today}
              tasks={data.tasks} invalidate={invalidate} />
            <FieldApprovals projectId={data.project.id} invalidate={invalidate} />
          </div>
          <PendingReviews projectId={data.project.id}
            onOpen={() => onOpenProjectTab(data.project!.id, "system")} />
        </div>
      )}
    </div>
  );
}

function FieldTasks({ projectId, today, tasks, invalidate }: {
  projectId: number; today: string;
  tasks: { id: number; division: string; title: string; dueDate: string | null; assignee: string; done: boolean }[];
  invalidate: () => void;
}) {
  const [error, setError] = useState("");
  const toggle = useMutation({
    mutationFn: (t: { id: number; done: boolean }) => api.toggleTask(t),
    onSuccess: () => { setError(""); invalidate(); },
    onError: (e) => setError(errMsg(e, "Couldn't update that task.")),
  });
  const open = tasks.filter((t) => !t.done)
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const doneToday = tasks.filter((t) => t.done).length;
  return (
    <Panel title="Task updates" sub={`${open.length} open · ${doneToday} done. Tap to close work out where it happened.`}>
      <ErrorLine error={error} />
      {open.length === 0 ? (
        <Empty title="No open tasks">Everything recorded is done. New tasks from any division appear here.</Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {open.slice(0, 12).map((t) => {
            const overdue = t.dueDate && t.dueDate < today;
            return (
              <li key={t.id}>
                <button type="button" disabled={toggle.isPending}
                  onClick={() => toggle.mutate({ id: t.id, done: true })}
                  aria-label={`Mark done: ${t.title}`}
                  className={`flex min-h-14 w-full items-center gap-3 rounded-md border px-3.5 py-3 text-left ${
                    overdue ? "border-red-400/50 bg-red-500/[0.06]" : "border-white/10 bg-white/[0.03] hover:border-emerald-400/60"}`}>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 border-slate-500 text-transparent" aria-hidden>✓</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{t.title}</span>
                    <span className="block text-xs text-slate-500">
                      {divisionById(t.division).name}
                      {t.assignee ? ` · ${t.assignee}` : ""}
                      {t.dueDate ? ` · due ${fmtDate(t.dueDate)}${overdue ? " — overdue" : ""}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-500">Project {String(projectId).padStart(3, "0")} · closing a task updates health, the attention feed and every agent immediately.</p>
    </Panel>
  );
}

function FieldApprovals({ projectId, invalidate }: { projectId: number; invalidate: () => void }) {
  const record = useProjectRecord(projectId);
  const refresh = useRecordInvalidate(projectId, invalidate);
  const pending = record.data?.approvals.filter((a) => a.status === "pending") ?? [];
  return (
    <Panel title="Approvals waiting" sub="Decide here, with your name on it. The decision, who made it and when go on the permanent record.">
      {record.isPending ? (
        <p className="mt-4 text-sm text-slate-400">Reading approvals…</p>
      ) : pending.length === 0 ? (
        <Empty title="Nothing waiting on a decision">Approval requests from any division land here and in the record.</Empty>
      ) : (
        <ul className="mt-4 space-y-3">
          {pending.map((a) => (
            <ApprovalDecision key={a.id} approval={a} refresh={refresh} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ApprovalDecision({ approval, refresh }: {
  approval: {
    id: number; projectId: number; division: string; title: string;
    requestedFrom: string; dueDate: string | null;
  };
  refresh: () => void;
}) {
  const [decidedBy, setDecidedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const decide = useMutation({
    mutationFn: (status: "approved" | "changes_requested" | "rejected") => api.saveApproval({
      id: approval.id,
      projectId: approval.projectId,
      division: approval.division, title: approval.title,
      requestedFrom: approval.requestedFrom, status,
      dueDate: approval.dueDate, decisionNotes: notes.trim(), decidedBy: decidedBy.trim(),
    }),
    onSuccess: () => { setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that decision.")),
  });
  const submit = (status: "approved" | "changes_requested" | "rejected") => {
    if (!decidedBy.trim()) { setError("Name the person deciding — anonymous approvals don't count."); return; }
    decide.mutate(status);
  };
  return (
    <li className="rounded-md border border-[#e8a13a]/40 bg-[#e8a13a]/[0.05] px-4 py-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip status="pending" />
        <span className="font-mono text-[10px] tracking-wide text-slate-500">
          {divisionById(approval.division).name.toUpperCase()}
          {approval.dueDate ? ` · DUE ${fmtDate(approval.dueDate).toUpperCase()}` : ""}
        </span>
      </div>
      <p className="mt-1.5 font-bold leading-snug">{approval.title}</p>
      {approval.requestedFrom && (
        <p className="mt-0.5 text-xs text-slate-400">Waiting on {approval.requestedFrom}</p>
      )}
      <div className="mt-3 grid gap-2">
        <input value={decidedBy} onChange={(e) => setDecidedBy(e.target.value)}
          placeholder="Your full name (the decider)" className={`${inputCls} min-h-12`}
          aria-label={`Who is deciding: ${approval.title}`} {...FIELDS.saveApproval.decidedBy} />
        <input value={notes} onChange={(e) => setNotes(e.target.value)}
          placeholder="Decision note (optional)" className={`${inputCls} min-h-12`}
          aria-label={`Decision note: ${approval.title}`} {...FIELDS.saveApproval.decisionNotes} />
      </div>
      <div className="mt-2.5 grid grid-cols-3 gap-2">
        <button type="button" disabled={decide.isPending} onClick={() => submit("approved")}
          className="min-h-12 rounded-md bg-emerald-500 px-2 text-sm font-bold text-[#052e22] disabled:opacity-60">
          Approve
        </button>
        <button type="button" disabled={decide.isPending} onClick={() => submit("changes_requested")}
          className={`${ghostBtn} min-h-12 px-2`}>
          Changes
        </button>
        <button type="button" disabled={decide.isPending} onClick={() => submit("rejected")}
          className="min-h-12 rounded-md border border-red-400/50 px-2 text-sm font-bold text-red-300 disabled:opacity-60">
          Reject
        </button>
      </div>
      <ErrorLine error={error} />
    </li>
  );
}

function PendingReviews({ projectId, onOpen }: { projectId: number; onOpen: () => void }) {
  const system = useProjectSystem(projectId);
  const pending = (system.data?.impacts ?? [])
    .flatMap((e) => e.items.filter((i) => i.state === "needs_review")
      .map((i) => ({ ...i, eventTitle: e.title })));
  if (!pending.length) return null;
  return (
    <Panel title="Downstream reviews pending"
      sub="Recent changes flagged these areas. They stay flagged until a named person approves them in the impact trail — nothing was silently updated.">
      <ul className="mt-4 space-y-2">
        {pending.slice(0, 6).map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-2.5 rounded-md border border-white/10 bg-white/[0.03] px-3.5 py-3">
            <StatusChip status={item.state} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold leading-tight">{item.area}</span>
              <span className="block truncate text-xs text-slate-500">{item.eventTitle}</span>
            </span>
            <span className="text-xs font-semibold text-[#e8a13a]">
              Needs {item.suggestedOwner || item.requiredRole || "a named reviewer"}
            </span>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onOpen} className={`${primaryBtn} mt-4 min-h-12`}>
        Review in Impact &amp; Graph →
      </button>
    </Panel>
  );
}
