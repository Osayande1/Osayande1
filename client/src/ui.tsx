import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";
import { daysFrom, dueLabel, fmtDate } from "./data";
import type { Detail } from "./analysis";

export const FIELDS = actionFields<typeof Actions>();

export const inputCls =
  "w-full rounded-md border border-[#31506f] bg-[#0b1624] px-3 py-2.5 text-base text-[var(--text)] outline-none transition-colors placeholder:text-slate-500 focus:border-[#2fb6d9] focus:shadow-[0_0_0_3px_rgba(47,182,217,0.14)] sm:text-sm";
export const labelCls = "block font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--dim)]";
export const primaryBtn =
  "min-h-11 rounded-md bg-[#2fb6d9] px-5 text-sm font-bold text-[#03202b] shadow-[0_8px_22px_rgba(47,182,217,0.18)] transition-colors hover:bg-[#55c7e6] disabled:opacity-60";
export const ghostBtn =
  "min-h-11 rounded-md border border-[#31506f] bg-white/[0.035] px-4 text-sm font-semibold text-slate-100 transition-colors hover:border-[#2fb6d9] hover:bg-[#2fb6d9]/10 disabled:opacity-60";

export function Panel({ id, title, sub, action, children, className = "" }: {
  id?: string; title: string; sub?: string; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section id={id} data-panel className={`app-panel scroll-mt-3 ${className}`}>
      <div className="app-panel-head flex flex-wrap items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold leading-tight tracking-tight">{title}</h3>
          {sub && <p className="mt-0.5 max-w-3xl text-[12.5px] leading-relaxed text-[var(--dim)]">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="px-4 pb-4">{children}</div>
    </section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mt-4 rounded-md border border-dashed border-[#31506f] bg-white/[0.025] px-4 py-5">
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{children}</div>}
    </div>
  );
}

export function Stats({ items }: { items: [string, string, string?][] }) {
  return (
    <dl className="app-panel grid grid-cols-2 gap-px bg-white/10 sm:grid-cols-4">
      {items.map(([k, v, note]) => (
        <div key={k} className="bg-[linear-gradient(180deg,#101d2d,#0c1726)] px-3.5 py-3">
          <dt className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-slate-500">{k}</dt>
          <dd className="mt-1 truncate text-[17px] font-bold leading-tight tracking-tight" title={v}>{v}</dd>
          {note && <dd className="mt-0.5 text-[11px] leading-snug text-[var(--dim)]">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className={labelCls}>{label}</span>
      <span className="mt-1 block">{children}</span>
    </label>
  );
}

export function ErrorLine({ error }: { error: string }) {
  if (!error) return null;
  return <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>;
}

export const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export type Rag = "on_track" | "at_risk" | "critical" | "complete" | "getting_started";
export const RAG: Record<Rag, { label: string; dot: string; chip: string }> = {
  on_track: { label: "On track", dot: "#1d9e75", chip: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300" },
  at_risk: { label: "At risk", dot: "#e8a13a", chip: "bg-[#e8a13a]/15 text-[#8a5a06] dark:text-[#e8a13a]" },
  critical: { label: "Critical", dot: "#d64545", chip: "bg-red-500/12 text-red-700 dark:text-red-300" },
  complete: { label: "Complete", dot: "#2fb6d9", chip: "bg-[#2fb6d9]/15 text-[#0b5a73] dark:text-[#7fd4ec]" },
  getting_started: { label: "Getting started", dot: "#94a3b8", chip: "bg-slate-500/12 text-slate-600 dark:text-slate-300" },
};

export function HealthChip({ rag, score }: { rag: Rag; score?: number }) {
  const r = RAG[rag];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[10px] font-bold tracking-wide ${r.chip}`}>
      <span className="h-2 w-2 rounded-full" style={{ background: r.dot }} aria-hidden />
      {r.label.toUpperCase()}
      {score != null && rag !== "getting_started" && rag !== "complete" ? ` · ${score}` : ""}
    </span>
  );
}

export function SeverityChip({ severity }: { severity: "high" | "medium" | "low" }) {
  const cls = {
    high: "bg-red-500/12 text-red-700 dark:text-red-300",
    medium: "bg-[#e8a13a]/15 text-[#8a5a06] dark:text-[#e8a13a]",
    low: "bg-slate-500/12 text-slate-600 dark:text-slate-300",
  }[severity];
  return <span className={`shrink-0 rounded px-2 py-0.5 font-mono text-[9px] font-bold tracking-wide ${cls}`}>{severity.toUpperCase()}</span>;
}

/**
 * One status language across the whole ecosystem. Every record type maps
 * onto it — revisions, approvals, CDE documents, impact reviews — so
 * "in review" means the same thing in every division. The original domain
 * term stays available as the chip's title where it carries meaning.
 */
export type CanonicalStatus =
  | "draft" | "in_review" | "issued" | "approved" | "superseded"
  | "changes_requested" | "rejected" | "holding" | "needs_review"
  | "updated" | "not_applicable" | "open" | "resolved" | "closed";

export const STATUS_LABEL: Record<CanonicalStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  issued: "Issued",
  approved: "Approved",
  superseded: "Superseded",
  changes_requested: "Changes requested",
  rejected: "Rejected",
  holding: "Holding — needs review",
  needs_review: "Needs review",
  updated: "Updated automatically",
  not_applicable: "Not applicable",
  open: "Open",
  resolved: "Resolved",
  closed: "Closed",
};

const STATUS_CLS: Record<CanonicalStatus, string> = {
  draft: "bg-slate-500/12 text-slate-300",
  in_review: "bg-[#e8a13a]/15 text-[#e8a13a]",
  issued: "bg-[#2fb6d9]/15 text-[#7fd4ec]",
  approved: "bg-emerald-500/15 text-emerald-300",
  superseded: "bg-slate-500/10 text-slate-500 line-through",
  changes_requested: "bg-orange-500/15 text-orange-300",
  rejected: "bg-red-500/12 text-red-300",
  holding: "bg-[#e8a13a]/15 text-[#e8a13a]",
  needs_review: "bg-[#e8a13a]/15 text-[#e8a13a]",
  updated: "bg-emerald-500/12 text-emerald-300",
  not_applicable: "bg-slate-500/10 text-slate-500",
  open: "bg-[#e8a13a]/15 text-[#e8a13a]",
  resolved: "bg-emerald-500/15 text-emerald-300",
  closed: "bg-slate-500/12 text-slate-400",
};

/** Map any stored status onto the canonical language. */
export function canonicalStatus(raw: string): CanonicalStatus {
  switch (raw) {
    case "for_review": case "pending": case "shared": case "in_progress":
      return "in_review";
    case "wip": return "draft";
    case "published": return "approved";
    case "draft": case "issued": case "approved": case "superseded":
    case "changes_requested": case "rejected": case "holding":
    case "needs_review": case "updated": case "not_applicable":
    case "open": case "resolved": case "closed":
      return raw;
    default: return "draft";
  }
}

export function StatusChip({ status, title }: { status: string; title?: string }) {
  const canonical = canonicalStatus(status);
  return (
    <span title={title ?? (status !== canonical ? `Recorded as: ${status.replace(/_/g, " ")}` : undefined)}
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wide ${STATUS_CLS[canonical]}`}>
      {STATUS_LABEL[canonical]}
    </span>
  );
}

export function ProgressBar({ pct, color = "#e8a13a", label }: { pct: number; color?: string; label?: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-white/10" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
    </div>
  );
}

export function DeleteBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="min-h-9 shrink-0 px-2 text-sm text-[var(--dim)] hover:text-red-600">
      ✕
    </button>
  );
}

export const numOrNull = (s: string) => (s.trim() === "" ? null : Number(s));

/* ---------------- Tasks & notes (shared by every division) ---------------- */

type Task = Detail["tasks"][number];
type Note = Detail["notes"][number];

export function Tasks({ divisionId, data, invalidate, starter }: {
  divisionId: string; data: Detail; invalidate: () => void; starter: string[];
}) {
  const projectId = data.project!.id;
  const tasks = data.tasks.filter((t) => t.division === divisionId);
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high">("normal");
  const [due, setDue] = useState("");
  const [assignee, setAssignee] = useState("");
  const [error, setError] = useState("");
  const [showDone, setShowDone] = useState(true);

  const add = useMutation({
    mutationFn: (t: string) =>
      api.addTask({ projectId, division: divisionId, title: t, priority, dueDate: due || null, assignee }),
    onSuccess: () => { setTitle(""); setDue(""); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't add the task.")),
    onSettled: invalidate,
  });
  const toggle = useMutation({
    mutationFn: (t: Task) => api.toggleTask({ id: t.id, done: !t.done }),
    onSettled: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: number) => api.deleteTask({ id }), onSettled: invalidate });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError("Give the task a title first."); return; }
    add.mutate(title.trim());
  };
  const remainingStarter = starter.filter((s) => !tasks.some((t) => t.title === s));
  const visible = showDone ? tasks : tasks.filter((t) => !t.done);
  const doneCount = tasks.filter((t) => t.done).length;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold tracking-tight">Tasks</h3>
        {tasks.length > 0 && (
          <p className="font-mono text-xs text-[var(--dim)]">{doneCount}/{tasks.length} DONE</p>
        )}
      </div>
      <form onSubmit={submit} className="mt-3 space-y-2">
        <input aria-label="New task" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task…" className={inputCls} {...FIELDS.addTask.title} />
        <div className="flex flex-wrap gap-2">
          <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className="min-h-11 rounded-lg border border-[#2a415c] bg-white/[0.03] px-3 text-sm">
            <option value="low">Low priority</option>
            <option value="normal">Normal priority</option>
            <option value="high">High priority</option>
          </select>
          <input aria-label="Due date" type="date" value={due} onChange={(e) => setDue(e.target.value)} className="min-h-11 rounded-lg border border-[#2a415c] bg-white/[0.03] px-3 text-sm" />
          {data.team.length > 0 ? (
            <select aria-label="Assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)} className="min-h-11 rounded-lg border border-[#2a415c] bg-white/[0.03] px-3 text-sm">
              <option value="">Unassigned</option>
              {data.team.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}
            </select>
          ) : null}
          <button type="submit" disabled={add.isPending} className={primaryBtn}>Add task</button>
        </div>
        <ErrorLine error={error} />
      </form>

      {remainingStarter.length > 0 && (
        <div className="mt-4">
          <p className="font-mono text-[11px] uppercase tracking-wide text-[var(--dim)]">Suggested starters</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {remainingStarter.map((s) => (
              <button key={s} type="button" disabled={add.isPending} onClick={() => add.mutate(s)} className="min-h-9 rounded-full border border-dashed border-[var(--accent)] px-3 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent)]/10">
                + {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {tasks.length === 0 ? (
        <p className="mt-5 text-sm text-[var(--dim)]">No tasks in this division yet. Add the next piece of work above, or tap a starter.</p>
      ) : (
        <>
          {doneCount > 0 && (
            <button type="button" onClick={() => setShowDone((s) => !s)} className="mt-4 font-mono text-xs text-[var(--accent)]">
              {showDone ? "HIDE" : "SHOW"} {doneCount} COMPLETED
            </button>
          )}
          <ul className="mt-3 space-y-2">
            {visible.map((t) => {
              const days = t.dueDate ? daysFrom(data.today, t.dueDate) : null;
              const overdue = !t.done && days != null && days < 0;
              return (
                <li key={t.id} className={`flex items-center gap-3 rounded-md border px-3 py-2.5 ${overdue ? "border-red-400/70 bg-red-500/[0.05]" : "border-[#2a415c] bg-white/[0.03]"}`}>
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1">
                    <input type="checkbox" checked={t.done} onChange={() => toggle.mutate(t)} className="h-5 w-5 shrink-0 accent-[#0e7ea3]" />
                    <span className="min-w-0">
                      <span className={`block font-medium leading-tight ${t.done ? "text-[var(--dim)] line-through" : ""}`}>{t.title}</span>
                      {(t.priority !== "normal" || t.dueDate || t.assignee) && (
                        <span className={`font-mono text-[11px] ${overdue ? "font-semibold text-red-600 dark:text-red-400" : "text-[var(--dim)]"}`}>
                          {[
                            t.priority === "high" ? "HIGH PRIORITY" : t.priority === "low" ? "LOW" : "",
                            t.dueDate && days != null ? (t.done ? `DUE ${fmtDate(t.dueDate).toUpperCase()}` : dueLabel(days).toUpperCase()) : "",
                            t.assignee ? t.assignee.toUpperCase() : "",
                          ].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                  </label>
                  <DeleteBtn label={`Delete task ${t.title}`} onClick={() => remove.mutate(t.id)} />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

export function Notes({ divisionId, data, invalidate }: {
  divisionId: string; data: Detail; invalidate: () => void;
}) {
  const projectId = data.project!.id;
  const notes = data.notes.filter((n) => n.division === divisionId);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [query, setQuery] = useState("");

  const add = useMutation({
    mutationFn: () => api.addNote({ projectId, division: divisionId, title: title.trim(), body: body.trim() }),
    onSuccess: () => { setTitle(""); setBody(""); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't save the note.")),
    onSettled: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: number) => api.deleteNote({ id }), onSettled: invalidate });
  const visible = notes.filter((n) => `${n.title} ${n.body}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div>
      <h3 className="text-lg font-bold tracking-tight">{divisionId === "intelligence" ? "Briefs & notes" : "Notes"}</h3>
      <form
        className="mt-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim() || !body.trim()) { setError("A note needs both a title and some text."); return; }
          add.mutate();
        }}
      >
        <input aria-label="Note title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Note title" className={inputCls} {...FIELDS.addNote.title} />
        <textarea aria-label="Note text" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Site observations, decisions, quotations, meeting outcomes…" rows={3} className={inputCls} {...FIELDS.addNote.body} />
        <button type="submit" disabled={add.isPending} className={ghostBtn}>Save note</button>
        <ErrorLine error={error} />
      </form>

      {notes.length > 3 && (
        <input aria-label="Search notes" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search notes…" className={`${inputCls} mt-4`} />
      )}
      {notes.length === 0 ? (
        <p className="mt-5 text-sm text-[var(--dim)]">Nothing written here yet.</p>
      ) : visible.length === 0 ? (
        <p className="mt-5 text-sm text-[var(--dim)]">No notes match “{query}”.</p>
      ) : (
        <ul className="mt-5 space-y-2">
          {visible.map((n: Note) => (
            <li key={n.id} className={`rounded-md border px-4 py-3 ${n.kind === "ai_brief" ? "border-[#2fb6d9]/60 bg-[#2fb6d9]/[0.07]" : "border-[#2a415c] bg-white/[0.03]"}`}>
              <div className="flex items-start gap-2">
                <button type="button" onClick={() => setOpen(open === n.id ? null : n.id)} className="min-w-0 flex-1 text-left" aria-expanded={open === n.id}>
                  <span className="font-mono text-[11px] text-[var(--accent)]">
                    {n.kind === "ai_brief" ? "INTELLIGENCE · " : ""}
                    {new Date(n.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                  <span className="block font-semibold">{n.title}</span>
                  {open !== n.id && <span className="mt-0.5 line-clamp-2 block text-sm text-[var(--dim)]">{n.body}</span>}
                </button>
                <DeleteBtn label={`Delete note ${n.title}`} onClick={() => remove.mutate(n.id)} />
              </div>
              {open === n.id && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{n.body}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
