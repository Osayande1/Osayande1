import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";
import { daysFrom, dueLabel, fmtDate } from "./data";
import type { Detail } from "./analysis";

export const FIELDS = actionFields<typeof Actions>();

export const inputCls =
  "w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)] outline-none transition-colors placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_14%,transparent)] sm:text-sm";
/* Sentence-case form label (Phase 6) — mono is for codes/figures. */
export const labelCls = "block text-[13px] font-semibold text-[var(--dim)]";
/* Phase 5 — flat primary action: no glow/shadow. Precision Blue is
   the only accent; the button reads by colour and weight alone. */
export const primaryBtn =
  "min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)] transition-colors hover:bg-[var(--accent-strong)] disabled:opacity-60";
export const ghostBtn =
  "min-h-11 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-4 text-sm font-semibold text-[var(--text)] transition-colors hover:border-[var(--accent)] hover:bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] disabled:opacity-60";

export function Panel({ id, title, sub, action, children, className = "", headClassName = "" }: {
  id?: string; title: string; sub?: string; action?: ReactNode; children: ReactNode; className?: string;
  /* Phase 3: one background utility on the panel chrome only
     (BACKGROUND_DESIGN.md §5–6) — never behind the panel body. */
  headClassName?: string;
}) {
  return (
    <section id={id} data-panel className={`app-panel scroll-mt-3 ${className}`}>
      <div className={`app-panel-head flex flex-wrap items-start justify-between gap-3 px-4 py-3 ${headClassName}`}>
        <div className="min-w-0">
          <h3 className="text-lg font-bold leading-tight tracking-tight">{title}</h3>
          {sub && <p className="mt-0.5 max-w-3xl text-[13.5px] leading-relaxed text-[var(--dim)]">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="px-4 pb-4">{children}</div>
    </section>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mt-4 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--surface-3)] px-4 py-5">
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{children}</div>}
    </div>
  );
}

/**
 * Long explanation, folded: one calm summary line, the detail on
 * demand (Phase 6). Safety caveats stay visible outside this — only
 * background explanation goes inside.
 */
export function Explain({ label = "How this works", children }: { label?: string; children: ReactNode }) {
  return (
    <details className="explain mt-1">
      <summary>{label}</summary>
      <div className="max-w-3xl pb-2 text-sm leading-relaxed text-[var(--dim)]">{children}</div>
    </details>
  );
}

export function Stats({ items }: { items: [string, string, string?][] }) {
  return (
    <dl className="app-panel grid grid-cols-2 gap-px bg-[var(--surface-3)] sm:grid-cols-4">
      {items.map(([k, v, note]) => (
        <div key={k} className="bg-[var(--surface-2)] px-3.5 py-3">
          <dt className="text-xs font-semibold text-[var(--dim)]">{k}</dt>
          <dd className="mt-1 break-words text-[17px] font-bold leading-tight tracking-tight" title={v}>{v}</dd>
          {note && <dd className="mt-0.5 text-xs leading-snug text-[var(--dim)]">{note}</dd>}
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
  return <p role="alert" className="mt-2 text-sm text-[var(--danger)]">{error}</p>;
}

export const errMsg = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export type Rag = "on_track" | "at_risk" | "critical" | "complete" | "getting_started";
export const RAG: Record<Rag, { label: string; dot: string; chip: string }> = {
  on_track: { label: "On track", dot: "var(--success)", chip: "bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]" },
  at_risk: { label: "At risk", dot: "var(--amber)", chip: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]" },
  critical: { label: "Critical", dot: "var(--danger)", chip: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]" },
  complete: { label: "Complete", dot: "var(--accent)", chip: "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent-soft)]" },
  getting_started: { label: "Getting started", dot: "var(--dim)", chip: "bg-[var(--surface-3)] text-[var(--dim)]" },
};

export function HealthChip({ rag, score }: { rag: Rag; score?: number }) {
  const r = RAG[rag];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-bold ${r.chip}`}>
      <span className="h-2 w-2 rounded-full" style={{ background: r.dot }} aria-hidden />
      {r.label}
      {score != null && rag !== "getting_started" && rag !== "complete" ? ` · ${score}` : ""}
    </span>
  );
}

export function SeverityChip({ severity }: { severity: "high" | "medium" | "low" }) {
  const cls = {
    high: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]",
    medium: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]",
    low: "bg-[var(--surface-3)] text-[var(--dim)]",
  }[severity];
  return <span className={`shrink-0 rounded px-2 py-0.5 text-[11.5px] font-bold ${cls}`}>{severity[0]!.toUpperCase() + severity.slice(1)}</span>;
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
  draft: "bg-[var(--surface-3)] text-[var(--dim)]",
  in_review: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--amber)]",
  issued: "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent-soft)]",
  approved: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]",
  superseded: "bg-[var(--surface-3)] text-[var(--dim)] line-through",
  changes_requested: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]",
  rejected: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger-soft)]",
  holding: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--amber)]",
  needs_review: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--amber)]",
  updated: "bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]",
  not_applicable: "bg-[var(--surface-3)] text-[var(--dim)]",
  open: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--amber)]",
  resolved: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]",
  closed: "bg-[var(--surface-3)] text-[var(--dim)]",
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
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11.5px] font-bold ${STATUS_CLS[canonical]}`}>
      {STATUS_LABEL[canonical]}
    </span>
  );
}

export function ProgressBar({ pct, color = "var(--accent)", label }: { pct: number; color?: string; label?: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
    </div>
  );
}

export function DeleteBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="min-h-9 shrink-0 px-2 text-sm text-[var(--dim)] hover:text-[var(--danger)]">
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
  // Permissions hide, not disable: a view-only collaborator never sees
  // write tools the server would refuse; deletes are admin-only.
  const canWrite = !data.access.shared || data.access.accessLevel !== "viewer";
  const canDelete = !data.access.shared || data.access.accessLevel === "admin";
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
    <div id={`tasks-${divisionId}`}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold tracking-tight">Tasks</h3>
        {tasks.length > 0 && (
          <p className="font-mono text-xs text-[var(--dim)]">{doneCount}/{tasks.length} DONE</p>
        )}
      </div>
      {canWrite && (
      <form onSubmit={submit} className="mt-3 space-y-2">
        <input aria-label="New task" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task…" className={inputCls} {...FIELDS.addTask.title} />
        <div className="flex flex-wrap gap-2">
          <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className="min-h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 text-sm">
            <option value="low">Low priority</option>
            <option value="normal">Normal priority</option>
            <option value="high">High priority</option>
          </select>
          <input aria-label="Due date" type="date" value={due} onChange={(e) => setDue(e.target.value)} className="min-h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 text-sm" />
          {data.team.length > 0 ? (
            <select aria-label="Assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)} className="min-h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 text-sm">
              <option value="">Unassigned</option>
              {data.team.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}
            </select>
          ) : null}
          <button type="submit" disabled={add.isPending} className={primaryBtn}>Add task</button>
        </div>
        <ErrorLine error={error} />
      </form>
      )}

      {canWrite && remainingStarter.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-[var(--dim)]">Suggested starters</p>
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
        <p className="mt-5 text-sm text-[var(--dim)]">{canWrite ? "No tasks in this division yet. Add the next piece of work above, or tap a starter." : "No tasks in this division yet."}</p>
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
                <li key={t.id} className={`flex items-center gap-3 rounded-md border px-3 py-2.5 ${overdue ? "border-[color-mix(in_srgb,var(--danger)_70%,transparent)] bg-[color-mix(in_srgb,var(--danger)_5%,transparent)]" : "border-[var(--border-strong)] bg-[var(--surface-3)]"}`}>
                  <label className={`flex min-w-0 flex-1 items-center gap-3 py-1 ${canWrite ? "cursor-pointer" : ""}`}>
                    {canWrite ? (
                      <input type="checkbox" checked={t.done} onChange={() => toggle.mutate(t)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                    ) : (
                      <span aria-hidden className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs ${t.done ? "border-[var(--success)] text-[var(--success)]" : "border-[var(--border-strong)] text-transparent"}`}>✓</span>
                    )}
                    <span className="min-w-0">
                      <span className={`block font-medium leading-tight ${t.done ? "text-[var(--dim)] line-through" : ""}`}>{t.title}</span>
                      {(t.priority !== "normal" || t.dueDate || t.assignee) && (
                        <span className={`font-mono text-[11px] ${overdue ? "font-semibold text-[var(--danger)]" : "text-[var(--dim)]"}`}>
                          {[
                            t.priority === "high" ? "HIGH PRIORITY" : t.priority === "low" ? "LOW" : "",
                            t.dueDate && days != null ? (t.done ? `DUE ${fmtDate(t.dueDate).toUpperCase()}` : dueLabel(days).toUpperCase()) : "",
                            t.assignee ? t.assignee.toUpperCase() : "",
                          ].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                  </label>
                  {canDelete && <DeleteBtn label={`Delete task ${t.title}`} onClick={() => remove.mutate(t.id)} />}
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
  const canWrite = !data.access.shared || data.access.accessLevel !== "viewer";
  const canDelete = !data.access.shared || data.access.accessLevel === "admin";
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
      {canWrite && (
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
      )}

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
            <li key={n.id} className={`rounded-md border px-4 py-3 ${n.kind === "ai_brief" ? "border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[var(--accent)]/[0.07]" : "border-[var(--border-strong)] bg-[var(--surface-3)]"}`}>
              <div className="flex items-start gap-2">
                <button type="button" onClick={() => setOpen(open === n.id ? null : n.id)} className="min-w-0 flex-1 text-left" aria-expanded={open === n.id}>
                  <span className="font-mono text-[11px] text-[var(--accent)]">
                    {n.kind === "ai_brief" ? "INTELLIGENCE · " : ""}
                    {new Date(n.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                  <span className="block font-semibold">{n.title}</span>
                  {open !== n.id && <span className="mt-0.5 line-clamp-2 block text-sm text-[var(--dim)]">{n.body}</span>}
                </button>
                {canDelete && <DeleteBtn label={`Delete note ${n.title}`} onClick={() => remove.mutate(n.id)} />}
              </div>
              {open === n.id && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{n.body}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
