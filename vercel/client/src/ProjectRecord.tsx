import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { DIVISIONS, divisionById, fmtDate } from "./data";
import type { Detail } from "./analysis";
import {
  DeleteBtn, Empty, ErrorLine, FIELDS, Field, Panel, SeverityChip,
  errMsg, ghostBtn, inputCls, primaryBtn,
} from "./ui";
import { useConnected } from "./Connected";
import { useTools } from "./tools";

export type Record_ = ApiResponse<typeof api, "getProjectRecord">;
export type Revision = Record_["revisions"][number];
export type Approval = Record_["approvals"][number];
export type Issue = Record_["issues"][number];

export function useProjectRecord(projectId: number) {
  return useQuery({
    queryKey: ["record", projectId],
    queryFn: () => api.getProjectRecord({ projectId }),
  });
}
export function useRecordInvalidate(projectId: number, invalidate: () => void) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["record", projectId] });
    qc.invalidateQueries({ queryKey: ["admin"] });
    invalidate();
  };
}

export const REV_STATUS: Record<Revision["status"], [string, string]> = {
  draft: ["Draft", "bg-[var(--surface-3)] text-[var(--dim)]"],
  for_review: ["In review", "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"],
  issued: ["Issued", "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent-soft)]"],
  approved: ["Approved", "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"],
  superseded: ["Superseded", "bg-[var(--surface-3)] text-[var(--dim)] line-through"],
};
export const APPR_STATUS: Record<Approval["status"], [string, string]> = {
  pending: ["In review", "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"],
  approved: ["Approved", "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"],
  changes_requested: ["Changes requested", "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"],
  rejected: ["Rejected", "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]"],
};

export function StatusPill({ label, cls }: { label: string; cls: string }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{label}</span>;
}

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/* ---------------- The shared project record ---------------- */

const SECTIONS = [
  ["record", "Record"],
  ["files", "Files, drawings & models"],
  ["tasks", "Tasks"],
  ["team", "Team"],
  ["history", "History & audit"],
] as const;

export function ProjectRecordTab({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const [section, setSection] = useState<string>("record");
  const record = useProjectRecord(p.id);
  const rec = record.data;
  const openTasks = data.tasks.filter((t) => !t.done).length;
  const pending = rec?.approvals.filter((a) => a.status === "pending").length ?? 0;

  return (
    <section className="mt-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-1">
        <h2 className="text-2xl font-bold tracking-tight">Collaboration &amp; project information</h2>
        <p className="text-sm text-[var(--dim)]">
          Files, drawings, models, team, tasks, approvals, decisions, RFIs, changes,
          history and audit — each tied to the people responsible for it.
          {pending ? ` ${pending} approval${pending === 1 ? "" : "s"} pending.` : ""}
        </p>
      </div>

      <CollaborationCentre data={data} rec={rec} loading={record.isPending}
        goTab={goTab} onSection={setSection} />

      <nav className="mt-4 flex flex-wrap gap-1.5" aria-label="Project record sections">
        {SECTIONS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={section === id} onClick={() => setSection(id)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${
              section === id
                ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--text)] shadow-[inset_0_-2px_0_var(--accent)]"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
            }`}>
            {label}
            {id === "tasks" && openTasks > 0 ? ` (${openTasks})` : ""}
            {id === "record" && pending > 0 ? ` (${pending} pending)` : ""}
          </button>
        ))}
      </nav>

      <div className="mt-4">
        {section === "record" && (
          <div className="space-y-3">
            <UnifiedRecord data={data} rec={rec} loading={record.isPending} goTab={goTab} />
            <div className="grid items-start gap-3 xl:grid-cols-2">
              <RevisionsPanel data={data} invalidate={invalidate} />
              <ApprovalsPanel data={data} invalidate={invalidate} />
            </div>
          </div>
        )}
        {section === "files" && <FilesSection data={data} rec={rec} goTab={goTab} onRevisions={() => setSection("record")} />}
        {section === "tasks" && <AllTasks data={data} invalidate={invalidate} goTab={goTab} />}
        {section === "team" && <TeamSection data={data} rec={rec} goTab={goTab} />}
        {section === "history" && <ActivityPanel data={data} rec={rec} loading={record.isPending} />}
      </div>
    </section>
  );
}

/* ---------------- Section 15: collaboration centre ----------------
 * One responsibility map over the whole project record. Every category
 * the directive names — files, drawings, models, team members, tasks,
 * approvals, decisions, RFIs, changes, project history and audit
 * records — shows its real count, what is still open, and the named
 * people responsible. Below it, "who is waiting on whom" merges every
 * open item that needs a person, overdue first, filterable by person.
 * Everything reads the same records the divisions write; nothing here
 * is a second copy. */

const peopleOf = (names: (string | null | undefined)[]): string => {
  const unique = [...new Set(names.map((n) => (n ?? "").trim()).filter(Boolean))];
  if (!unique.length) return "No named person yet";
  return unique.slice(0, 3).join(", ") + (unique.length > 3 ? ` +${unique.length - 3} more` : "");
};

type WaitingItem = {
  key: string; kind: string; title: string; person: string;
  due: string | null; overdue: boolean; go: () => void; goLabel: string;
};

function CollaborationCentre({ data, rec, loading, goTab, onSection }: {
  data: Detail; rec: Record_ | undefined; loading: boolean;
  goTab: (t: string) => void; onSection: (s: string) => void;
}) {
  const p = data.project!;
  const connected = useConnected(p.id);
  const tools = useTools(p.id);
  const [person, setPerson] = useState<string>("Everyone");
  const decisions = connected.data?.decisions ?? [];
  const rfis = tools.data?.rfis ?? [];
  const changes = tools.data?.changeEvents ?? [];
  const revisions = rec?.revisions ?? [];
  const approvals = rec?.approvals ?? [];
  const issues = rec?.issues ?? [];
  const activity = rec?.activity ?? [];
  const drawings = revisions.filter((r) => r.kind === "drawing");
  const models = revisions.filter((r) => r.kind === "model");
  const openTasks = data.tasks.filter((t) => !t.done);
  const pendingApprovals = approvals.filter((a) => a.status === "pending");
  const proposedDecisions = decisions.filter((d) => d.status === "proposed");
  const openRfis = rfis.filter((r) => r.status === "open");
  const openChanges = changes.filter((c) => c.status === "potential" || c.status === "priced");
  const floors = [...new Set(data.rooms.map((r) => r.floor))].length;

  const tiles: {
    label: string; count: string; open: string; people: string; go: () => void; goLabel: string;
  }[] = [
    { label: "Project files", count: String(data.documents.length),
      open: data.documents.length ? `${data.documents.filter((d) => d.reviewStatus === "in_review").length} in review · ${data.documents.filter((d) => d.status === "published").length} published` : "Nothing uploaded yet",
      people: peopleOf(data.documents.map((d) => d.uploadedBy)),
      go: () => onSection("files"), goLabel: "Open files" },
    { label: "Drawings", count: String(drawings.length),
      open: drawings.length ? `${drawings.filter((r) => r.status === "approved").length} approved · ${drawings.filter((r) => r.status === "issued").length} issued · ${drawings.filter((r) => r.status === "superseded").length} superseded` : "No drawing revision recorded",
      people: peopleOf(drawings.flatMap((r) => [r.checkedBy, r.approvedBy])),
      go: () => goTab("studio"), goLabel: "Open Studio sheets" },
    { label: "Models", count: String(data.rooms.length),
      open: data.rooms.length ? `${data.rooms.length} space${data.rooms.length === 1 ? "" : "s"} · ${floors} floor${floors === 1 ? "" : "s"} modelled · ${models.length} model revision${models.length === 1 ? "" : "s"} recorded` : "Nothing modelled yet",
      people: peopleOf(models.flatMap((r) => [r.checkedBy, r.approvedBy])),
      go: () => goTab("studio"), goLabel: "Open the model" },
    { label: "Team members", count: String(data.team.length),
      open: data.team.length ? [...new Set(data.team.map((m) => m.role || "Role not set"))].slice(0, 3).join(" · ") : "No team recorded yet",
      people: peopleOf(data.team.map((m) => m.name)),
      go: () => onSection("team"), goLabel: "Open team" },
    { label: "Tasks", count: String(data.tasks.length),
      open: `${openTasks.length} open · ${openTasks.filter((t) => t.dueDate && t.dueDate < data.today).length} overdue`,
      people: peopleOf(openTasks.map((t) => t.assignee)),
      go: () => onSection("tasks"), goLabel: "Open tasks" },
    { label: "Approvals", count: String(approvals.length),
      open: `${pendingApprovals.length} waiting · ${approvals.filter((a) => a.status === "approved").length} approved`,
      people: peopleOf(pendingApprovals.map((a) => a.requestedFrom)),
      go: () => onSection("record"), goLabel: "Open approvals" },
    { label: "Decisions", count: connected.isPending ? "…" : String(decisions.length),
      open: connected.isPending ? "Reading the decision register…" : `${proposedDecisions.length} proposed · ${decisions.filter((d) => d.status === "approved").length} approved`,
      people: peopleOf(proposedDecisions.map((d) => d.responsiblePerson || d.decidedBy)),
      go: () => goTab("connected"), goLabel: "Open decisions" },
    { label: "RFIs", count: tools.isPending ? "…" : String(rfis.length),
      open: tools.isPending ? "Reading the RFI register…" : `${openRfis.length} open · ${openRfis.filter((r) => r.dueDate && r.dueDate < data.today).length} overdue`,
      people: peopleOf(openRfis.map((r) => r.assignedTo)),
      go: () => goTab("build"), goLabel: "Open RFIs in Build" },
    { label: "Changes", count: tools.isPending ? "…" : String(changes.length),
      open: tools.isPending ? "Reading change events…" : `${openChanges.length} awaiting a decision · ${changes.filter((c) => c.status === "instructed").length} instructed`,
      people: peopleOf(changes.map((c) => c.decidedBy)),
      go: () => goTab("build"), goLabel: "Open changes in Build" },
    { label: "History & audit", count: loading ? "…" : String(activity.length),
      open: loading ? "Reading the audit trail…" : activity.length ? `Latest: ${activity[0]!.action} · ${when(activity[0]!.createdAt)}` : "Starts with your next important action",
      people: peopleOf(activity.map((a) => a.actor)),
      go: () => onSection("history"), goLabel: "Open history & audit" },
  ];

  const waiting: WaitingItem[] = [
    ...pendingApprovals.map((a): WaitingItem => ({
      key: `appr-${a.id}`, kind: "Approval", title: a.title,
      person: a.requestedFrom || "Unassigned", due: a.dueDate,
      overdue: Boolean(a.dueDate && a.dueDate < data.today),
      go: () => onSection("record"), goLabel: "Record the decision",
    })),
    ...openTasks.map((t): WaitingItem => ({
      key: `task-${t.id}`, kind: "Task", title: t.title,
      person: t.assignee || "Unassigned", due: t.dueDate,
      overdue: Boolean(t.dueDate && t.dueDate < data.today),
      go: () => onSection("tasks"), goLabel: "Open task",
    })),
    ...openRfis.map((r): WaitingItem => ({
      key: `rfi-${r.id}`, kind: `RFI-${String(r.number).padStart(3, "0")}`, title: r.subject,
      person: r.assignedTo || "Unassigned", due: r.dueDate,
      overdue: Boolean(r.dueDate && r.dueDate < data.today),
      go: () => goTab("build"), goLabel: "Answer in Build",
    })),
    ...proposedDecisions.map((d): WaitingItem => ({
      key: `dec-${d.id}`, kind: "Decision", title: d.title,
      person: d.responsiblePerson || d.decidedBy || "Unassigned", due: null, overdue: false,
      go: () => goTab("connected"), goLabel: "Decide in Connected",
    })),
    ...issues.filter((i) => i.status === "open" || i.status === "in_review").map((i): WaitingItem => ({
      key: `issue-${i.id}`, kind: "Issue", title: i.title,
      person: i.assignee || "Unassigned", due: null, overdue: i.severity === "high",
      go: () => goTab("engineering"), goLabel: "Resolve in Engineering",
    })),
  ].sort((a, b) =>
    Number(b.overdue) - Number(a.overdue)
    || (a.due ?? "9999").localeCompare(b.due ?? "9999")
    || a.title.localeCompare(b.title));
  const people = ["Everyone", ...new Set(waiting.map((w) => w.person))];
  const visibleWaiting = person === "Everyone" ? waiting : waiting.filter((w) => w.person === person);
  const unassigned = waiting.filter((w) => w.person === "Unassigned").length;

  return (
    <div className="mt-4 space-y-3">
      <section className="app-panel" aria-label="Collaboration and project information">
        <div className="app-panel-head px-4 py-4 sm:px-5">
          <p className="text-xs font-bold text-[var(--accent-soft)]">Who is responsible for what</p>
          <h3 className="section-title mt-1">Every kind of project information, with its people</h3>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
            Tap any tile to go straight to that register. Counts and names come from the
            live project record — an empty tile means nothing is recorded there yet, and
            “no named person yet” means nobody has been made responsible.
          </p>
        </div>
        <ul className="grid gap-2 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-3 xl:grid-cols-5">
          {tiles.map((t) => (
            <li key={t.label}>
              <button type="button" onClick={t.go} aria-label={`${t.label}: ${t.count}. ${t.open}. Responsible: ${t.people}. ${t.goLabel}`}
                className="flex min-h-11 w-full flex-col items-start rounded-md border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-left hover:border-[var(--accent)]">
                <span className="flex w-full items-baseline justify-between gap-2">
                  <span className="text-sm font-bold leading-tight">{t.label}</span>
                  <span className="shrink-0 text-lg font-extrabold tabular-nums text-[var(--accent-soft)]">{t.count}</span>
                </span>
                <span className="mt-1 text-[12.5px] leading-snug text-[var(--dim)]">{t.open}</span>
                <span className="mt-2 text-[12.5px] leading-snug">
                  <span className="font-semibold text-[var(--dim)]">With: </span>
                  <span className="font-semibold">{t.people}</span>
                </span>
                <span className="mt-2 text-[12.5px] font-bold text-[var(--accent-soft)]">{t.goLabel} →</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="app-panel" aria-label="Who is waiting on whom">
        <div className="app-panel-head px-4 py-4 sm:px-5">
          <p className="text-xs font-bold text-[var(--accent-soft)]">Who is waiting on whom</p>
          <h3 className="section-title mt-1">
            {waiting.length
              ? `${waiting.length} open item${waiting.length === 1 ? "" : "s"} need${waiting.length === 1 ? "s" : ""} a person`
              : "Nothing is waiting on anybody"}
          </h3>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
            Approvals, tasks, RFIs, proposed decisions and coordination issues in one list,
            overdue first. Filter by person to see one person’s load.
            {unassigned ? ` ${unassigned} item${unassigned === 1 ? " has" : "s have"} no named owner yet.` : ""}
          </p>
          {people.length > 2 && (
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filter waiting items by person">
              {people.map((name) => (
                <button key={name} type="button" aria-pressed={person === name} onClick={() => setPerson(name)}
                  className={`min-h-10 rounded-full px-3.5 text-[13px] font-bold ${person === name
                    ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--text)]"
                    : "border border-[var(--border)] text-[var(--dim)]"}`}>
                  {name}{name === "Everyone" ? ` (${waiting.length})` : ` (${waiting.filter((w) => w.person === name).length})`}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="px-4 py-3 sm:px-5">
          {loading || connected.isPending || tools.isPending ? (
            <p className="py-2 text-sm text-[var(--dim)]" role="status">Reading approvals, decisions, RFIs and changes…</p>
          ) : visibleWaiting.length === 0 ? (
            <Empty title={waiting.length ? `Nothing waiting on ${person}` : "All clear"}>
              {waiting.length
                ? "Choose Everyone to see the full list again."
                : "When an approval, task, RFI, decision or issue is raised, it appears here with the named person who owns it."}
            </Empty>
          ) : (
            <ol className="divide-y divide-[var(--border)]">
              {visibleWaiting.slice(0, 20).map((w) => (
                <li key={w.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${w.overdue
                    ? "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]"
                    : "bg-[var(--surface-2)] text-[var(--accent-soft)]"}`}>
                    {w.kind}{w.overdue ? " · overdue" : ""}
                  </span>
                  <span className="min-w-0 flex-1 basis-48">
                    <span className="block break-words font-semibold leading-snug">{w.title}</span>
                    <span className="block text-[13px] text-[var(--dim)]">
                      With {w.person}{w.due ? ` · due ${fmtDate(w.due)}` : ""}
                    </span>
                  </span>
                  <button type="button" onClick={w.go}
                    className="min-h-11 shrink-0 rounded-md border border-[var(--border)] px-3.5 text-sm font-bold text-[var(--accent-soft)] hover:border-[var(--accent)]">
                    {w.goLabel} →
                  </button>
                </li>
              ))}
            </ol>
          )}
          {visibleWaiting.length > 20 && (
            <p className="py-2 text-[13px] text-[var(--dim)]">
              Showing the 20 most urgent of {visibleWaiting.length}. Filter by person, or open the
              register from its tile above, to see the rest.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

type RecordEntry = {
  key: string; kind: "Revision" | "Approval" | "Timeline"; at: string; title: string;
  status: string; owner: string; detail: string; tab: string;
};

/** One chronological record: revisions, approvals and audit timeline
 * merged, filterable, with detail beside the list — not three lists. */
function UnifiedRecord({ data: _data, rec, loading, goTab }: {
  data: Detail; rec: Record_ | undefined; loading: boolean; goTab: (t: string) => void;
}) {
  const [filter, setFilter] = useState<"All" | RecordEntry["kind"]>("All");
  const [sel, setSel] = useState<RecordEntry | null>(null);
  const entries: RecordEntry[] = [
    ...(rec?.revisions ?? []).map((r): RecordEntry => ({
      key: `rev-${r.id}`, kind: "Revision", at: r.createdAt,
      title: `${r.reference ? `${r.reference} · ` : ""}${r.title} (rev ${r.revision})`,
      status: REV_STATUS[r.status][0],
      owner: r.approvedBy || r.checkedBy || "Unassigned",
      detail: [r.kind, divisionById(r.division).name, r.notes].filter(Boolean).join(" · "),
      tab: r.division,
    })),
    ...(rec?.approvals ?? []).map((a): RecordEntry => ({
      key: `appr-${a.id}`, kind: "Approval", at: a.decidedAt ?? a.createdAt,
      title: a.title, status: APPR_STATUS[a.status][0],
      owner: a.status === "pending" ? (a.requestedFrom || "Unassigned") : (a.decidedBy || "Unassigned"),
      detail: [divisionById(a.division).name, a.dueDate && a.status === "pending" ? `due ${fmtDate(a.dueDate)}` : "", a.decisionNotes].filter(Boolean).join(" · "),
      tab: a.division,
    })),
    ...(rec?.activity ?? []).map((a): RecordEntry => ({
      key: `act-${a.id}`, kind: "Timeline", at: a.createdAt,
      title: a.entity ? `${a.action} — ${a.entity}` : a.action,
      status: "Recorded", owner: a.actor, detail: a.detail, tab: "record",
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const visible = filter === "All" ? entries : entries.filter((e) => e.kind === filter);
  return (
    <Panel title="Revisions, approvals & timeline"
      sub="One chronological record. Select an entry to see its detail beside the list; recording and deciding happen in the panels below.">
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Record filter">
        {(["All", "Revision", "Approval", "Timeline"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`min-h-10 rounded-full px-3.5 text-[13px] font-bold ${filter === f
              ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--text)]"
              : "border border-[var(--border)] text-[var(--dim)]"}`}>
            {f === "All" ? "All" : `${f}s`} ({f === "All" ? entries.length : entries.filter((e) => e.kind === f).length})
          </button>
        ))}
      </div>
      {loading ? <p className="mt-4 text-sm text-[var(--dim)]">Reading the record…</p>
      : visible.length === 0 ? (
        <Empty title="Nothing on the record yet">
          Record the first revision or request the first approval below. Every important
          action is then logged here in order, with the named person responsible.
        </Empty>
      ) : (
        <div className={`mt-3 grid items-start gap-3 ${sel ? "lg:grid-cols-[minmax(0,1fr)_320px]" : ""}`}>
          <ol className="divide-y divide-[var(--border)]">
            {visible.slice(0, 30).map((e) => (
              <li key={e.key}>
                <button type="button" onClick={() => setSel(e)} aria-pressed={sel?.key === e.key}
                  className="flex w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-left hover:bg-[var(--surface-2)]">
                  <span className="w-28 shrink-0 font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">
                    {e.kind.toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">{e.title}</span>
                    <span className="block text-[13px] text-[var(--dim)]">
                      {e.status} · With: {e.owner} · {when(e.at)}
                    </span>
                  </span>
                  <span className="text-[var(--dim)]" aria-hidden>›</span>
                </button>
              </li>
            ))}
          </ol>
          {sel && (
            <aside className="app-panel h-fit px-4 py-4 lg:sticky lg:top-3" aria-label={`Record detail: ${sel.title}`}>
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold text-[var(--accent-soft)]">{sel.kind.toUpperCase()} · {sel.status.toUpperCase()}</p>
                <button type="button" onClick={() => setSel(null)} aria-label="Close record detail" className="min-h-9 px-2 text-[var(--dim)]">✕</button>
              </div>
              <h3 className="mt-1 text-lg font-bold leading-snug tracking-tight">{sel.title}</h3>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">With</dt><dd className="text-right font-semibold">{sel.owner}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-[var(--dim)]">Date</dt><dd className="font-semibold">{when(sel.at)}</dd></div>
              </dl>
              {sel.detail && <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">{sel.detail}</p>}
              {sel.tab !== "record" && (
                <button type="button" onClick={() => goTab(sel.tab)}
                  className="mt-4 min-h-11 w-full rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
                  Open in {divisionById(sel.tab).name} →
                </button>
              )}
            </aside>
          )}
        </div>
      )}
    </Panel>
  );
}

function FilesSection({ data, rec, goTab, onRevisions }: {
  data: Detail; rec: Record_ | undefined; goTab: (t: string) => void; onRevisions: () => void;
}) {
  const drawings = (rec?.revisions ?? []).filter((r) => r.kind === "drawing" || r.kind === "model");
  const floors = [...new Set(data.rooms.map((r) => r.floor))].sort((a, b) => a - b);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <Panel title="Drawings & models"
        sub="The live Studio model, plus every drawing and model revision on record."
        action={<button type="button" onClick={() => goTab("studio")} className={ghostBtn}>Open Studio</button>}>
        <div className="mt-4 rounded-lg bg-[var(--ink)] px-4 py-3.5 text-[var(--text)]">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Live model · studio</p>
          <p className="mt-1 font-semibold">
            {data.rooms.length
              ? `${data.rooms.length} rooms · ${data.rooms.reduce((s, r) => s + r.width * r.length, 0).toFixed(0)} m² · ${floors.length} floor${floors.length === 1 ? "" : "s"}`
              : "Nothing modelled yet"}
          </p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
            {data.rooms.length
              ? "This is the model Engineering checks and the takeoff measures. Record a revision whenever you issue it, so the team knows which state they're pricing."
              : "Draw rooms in Studio and the model appears here, checked by Engineering and measured into the BOQ."}
          </p>
        </div>
        {drawings.length === 0 ? (
          <Empty title="No drawing revisions yet">
            <p>When a drawing goes out — to a client, an engineer or an authority — record its reference and revision. Issuing a newer one supersedes the old automatically.</p>
            <button type="button" onClick={onRevisions} className={`${ghostBtn} mt-3`}>Record the first revision</button>
          </Empty>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--border)]">
            {drawings.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2.5 py-2.5">
                <span className="font-mono text-xs font-bold text-[var(--accent)]">{r.reference || r.kind.toUpperCase()}</span>
                <span className={`min-w-0 flex-1 font-medium ${r.status === "superseded" ? "text-[var(--dim)]" : ""}`}>{r.title}</span>
                <span className="font-mono text-xs text-[var(--dim)]">rev {r.revision}</span>
                <StatusPill label={REV_STATUS[r.status][0]} cls={REV_STATUS[r.status][1]} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Files"
        sub="Surveys, approvals, quotations, photos — the document register, shared by every division."
        action={<button type="button" onClick={() => goTab("documents")} className={ghostBtn}>Upload & manage</button>}>
        {data.documents.length === 0 ? (
          <Empty title="No files yet">Upload the survey plan or title document first. Agents can cite that a file exists and when it arrived — they never pretend to have read what's inside it.</Empty>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--border)]">
            {data.documents.map((d) => {
              const rev = rec?.revisions.find((r) => r.documentId === d.id);
              return (
                <li key={d.id} className="py-2.5">
                  <a href={d.url} target="_blank" rel="noreferrer" className="font-medium text-[var(--accent)] underline-offset-4 hover:underline">
                    {d.name}
                  </a>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--dim)]">
                    {d.category.toUpperCase()} · {divisionById(d.division).name.toUpperCase()} · {(d.sizeBytes / 1024).toFixed(0)} KB · {when(d.createdAt).toUpperCase()}
                    {rev ? ` · REV ${rev.revision} (${REV_STATUS[rev.status][0].toUpperCase()})` : ""}
                  </p>
                  <p className="mt-0.5 text-[13px] text-[var(--dim)]">
                    {d.docNumber ? `${d.docNumber} · ` : ""}Version {d.version} · {d.status} · review: {d.reviewStatus.replace("_", " ")}
                    {d.uploadedBy ? ` · uploaded by ${d.uploadedBy}` : " · uploader not recorded"}
                    {rev?.checkedBy ? ` · checked by ${rev.checkedBy}` : ""}
                    {rev?.approvedBy ? ` · approved by ${rev.approvedBy}` : ""}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function AllTasks({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const [filter, setFilter] = useState("open");
  const toggle = useMutation({
    mutationFn: (t: Detail["tasks"][number]) => api.toggleTask({ id: t.id, done: !t.done }),
    onSettled: invalidate,
  });
  const tasks = data.tasks.filter((t) =>
    filter === "all" ? true : filter === "open" ? !t.done
    : filter === "overdue" ? !t.done && t.dueDate && t.dueDate < data.today
    : t.division === filter);
  return (
    <Panel title="Every task on this project"
      sub="The same tasks each division shows, gathered into one list. Ticking one here ticks it everywhere.">
      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Task filter">
        {([["open", "Open"], ["overdue", "Overdue"], ["all", "All"], ...DIVISIONS.map((d) => [d.id, d.name] as [string, string])] as [string, string][]).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
            className={`min-h-9 rounded-full px-3 text-xs font-semibold ${filter === id ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
            {label}
          </button>
        ))}
      </div>
      {tasks.length === 0 ? (
        <Empty title="Nothing here">No tasks match this filter. Add work inside the division that owns it, or accept a proposed action from an Intelligence agent.</Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {tasks.map((t) => {
            const overdue = !t.done && t.dueDate && t.dueDate < data.today;
            return (
              <li key={t.id} className={`flex flex-wrap items-center gap-3 rounded-xl border px-3.5 py-2.5 ${overdue ? "border-[color-mix(in_srgb,var(--danger)_70%,transparent)] bg-[color-mix(in_srgb,var(--danger)_5%,transparent)]" : "border-[var(--border)]"}`}>
                <input type="checkbox" checked={t.done} onChange={() => toggle.mutate(t)}
                  aria-label={`Mark “${t.title}” ${t.done ? "open" : "done"}`} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                <button type="button" onClick={() => goTab(t.division)} className="shrink-0 font-mono text-[11px] font-bold text-[var(--accent)]">
                  {divisionById(t.division).code} {divisionById(t.division).name.toUpperCase()}
                </button>
                <span className={`min-w-0 flex-1 font-medium ${t.done ? "text-[var(--dim)] line-through" : ""}`}>{t.title}</span>
                <span className={`font-mono text-[11px] ${overdue ? "font-bold text-[var(--danger)]" : "text-[var(--dim)]"}`}>
                  {[t.priority === "high" ? "HIGH" : "", t.assignee, t.dueDate ? fmtDate(t.dueDate) : ""].filter(Boolean).join(" · ").toUpperCase()}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function TeamSection({ data, rec, goTab }: {
  data: Detail; rec: Record_ | undefined; goTab: (t: string) => void;
}) {
  return (
    <Panel title="Project team"
      sub="Who's responsible for what. Team members become assignees on tasks and issues, and the named people on approval decisions."
      action={<button type="button" onClick={() => goTab("connect")} className={ghostBtn}>Manage in Connect</button>}>
      {data.team.length === 0 ? (
        <Empty title="No team recorded yet">Add the architect, engineers and client in Connect. Approvals need a named person, and this is where those names come from.</Empty>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {data.team.map((m) => (
            <li key={m.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
              <p className="text-xs font-semibold text-[var(--accent)]">
                {m.role || "Role not set"} · {divisionById(m.division).name}
              </p>
              <p className="mt-0.5 font-bold">{m.name}</p>
              <p className="text-sm text-[var(--dim)]">{[m.firm, m.contact].filter(Boolean).join(" · ") || "No firm or contact recorded"}</p>
              <p className="mt-1.5 font-mono text-[11px] text-[var(--dim)]">
                {data.tasks.filter((t) => t.assignee === m.name && !t.done).length} OPEN TASKS
                {" · "}{(rec?.approvals ?? []).filter((a) => a.status === "pending"
                  && (a.requestedFrom === m.name || a.requestedFrom.startsWith(`${m.name} (`))).length} APPROVALS WAITING
                {" · "}{(rec?.issues ?? []).filter((i) => i.assignee === m.name
                  && (i.status === "open" || i.status === "in_review")).length} OPEN ISSUES
                {" · "}ACCESS: {m.accessRole.toUpperCase()}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-[13px] leading-relaxed text-[var(--dim)]">
        Recording a team doesn't give anyone sign-in access — the workspace is owner-private until
        invitations and role-based permissions ship. The access register in Administration is
        where you'll stage who gets which role.
      </p>
    </Panel>
  );
}

export function ActivityPanel({ data, rec, loading }: {
  data: Detail; rec: Record_ | undefined; loading?: boolean;
}) {
  const p = data.project!;
  const derived = [
    { key: "created", at: p.createdAt, action: "Project created", entity: p.name, detail: p.type },
    ...data.documents.map((d) => ({ key: `d${d.id}`, at: d.createdAt, action: "Document on record", entity: d.name, detail: d.category })),
    ...data.notes.filter((n) => n.kind === "ai_brief").map((n) => ({
      key: `n${n.id}`, at: n.createdAt, action: "Intelligence brief written", entity: n.title,
      detail: "AI guidance — not professional approval",
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const audit = rec?.activity ?? [];
  return (
    <Panel title="Activity & audit trail"
      sub="Important actions on this project, in order. Revisions, approvals, issues, AI questions and reviews are logged as they happen; earlier milestones are read back from the records themselves.">
      {loading && <p className="mt-4 text-sm text-[var(--dim)]">Reading the trail…</p>}
      {audit.length > 0 && (
        <ol className="mt-4 space-y-0">
          {audit.map((a) => (
            <li key={a.id} className="relative border-l border-[var(--border)] pb-4 pl-5 last:pb-1">
              <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rotate-45 border border-[var(--accent)] bg-[var(--surface)]" aria-hidden />
              <p className="text-xs font-semibold text-[var(--dim)]">
                {new Date(a.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {a.actor}
              </p>
              <p className="text-sm"><span className="font-bold">{a.action}</span>{a.entity ? <> — {a.entity}</> : null}</p>
              {a.detail && <p className="text-sm text-[var(--dim)]">{a.detail}</p>}
            </li>
          ))}
        </ol>
      )}
      <h3 className="mt-6 text-xs font-semibold text-[var(--dim)]">
        {audit.length ? "EARLIER MILESTONES, FROM THE RECORDS" : "MILESTONES SO FAR, FROM THE RECORDS"}
      </h3>
      <ul className="mt-2 divide-y divide-[var(--border)] text-sm">
        {derived.map((d) => (
          <li key={d.key} className="flex flex-wrap gap-x-3 gap-y-0.5 py-2">
            <span className="w-28 shrink-0 font-mono text-[11px] text-[var(--dim)]">{when(d.at).toUpperCase()}</span>
            <span className="font-semibold">{d.action}</span>
            <span className="min-w-0 text-[var(--dim)]">{d.entity}{d.detail ? ` · ${d.detail}` : ""}</span>
          </li>
        ))}
      </ul>
      {audit.length === 0 && (
        <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
          The live audit trail starts with your next important action — a revision, an approval
          decision, an issue, an AI question or a review.
        </p>
      )}
    </Panel>
  );
}

/* ---------------- Revisions ---------------- */

export function RevisionsPanel({ data, invalidate, division, title = "Revision register" }: {
  data: Detail; invalidate: () => void; division?: string; title?: string;
}) {
  const p = data.project!;
  const record = useProjectRecord(p.id);
  const refresh = useRecordInvalidate(p.id, invalidate);
  const [editing, setEditing] = useState<Revision | "new" | null>(null);
  const all = record.data?.revisions ?? [];
  const revs = division ? all.filter((r) => r.division === division) : all;
  const remove = useMutation({ mutationFn: (id: number) => api.deleteRevision({ id }), onSettled: refresh });

  return (
    <Panel title={title}
      sub="Drawings, models, reports and specifications with a real issue status. Issuing needs a named checker, approval needs a named authorised professional, and issuing a newer revision of the same reference supersedes the old one — issued history is preserved, never edited or deleted."
      action={editing === null ? (
        <button type="button" onClick={() => setEditing("new")} className={primaryBtn}>Record a revision</button>
      ) : undefined}>
      {editing !== null && (
        <RevisionForm data={data} existing={editing === "new" ? null : editing}
          defaultDivision={division ?? "studio"}
          onDone={() => { setEditing(null); refresh(); }} onCancel={() => setEditing(null)} />
      )}
      {record.isPending ? <p className="mt-4 text-sm text-[var(--dim)]">Reading revisions…</p>
      : revs.length === 0 ? (
        <Empty title="Nothing issued yet">
          Record the first drawing or model revision when it leaves your desk — reference, revision
          code, status, and the file it came from. That's what lets an engineer say exactly which
          state of the design they reviewed.
        </Empty>
      ) : (
        <>
        {(() => {
          const current = revs.filter((r) => r.status === "approved" || r.status === "issued");
          return current.length ? (
            <p className="mt-4 rounded-lg border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3.5 py-2.5 text-sm" role="status">
              <span className="font-bold">Current issued / approved:</span>{" "}
              {current.map((r) => `${r.reference || r.title} rev ${r.revision}${r.approvedBy ? ` (approved by ${r.approvedBy})` : r.checkedBy ? ` (checked by ${r.checkedBy})` : ""}`).join(" · ")}
            </p>
          ) : null;
        })()}
        <ol className="mt-5 space-y-0">
          {revs.map((r) => {
            const doc = data.documents.find((d) => d.id === r.documentId);
            return (
              <li key={r.id} className="relative border-l border-[var(--border)] pb-5 pl-5 last:pb-1">
                <span className={`absolute -left-[6px] top-1 h-3 w-3 rotate-45 ${r.status === "superseded" ? "border border-[var(--border)] bg-[var(--surface)]" : "bg-[var(--accent)]"}`} aria-hidden />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[var(--accent)]">{r.reference || "NO REF"}</span>
                  <span className="rounded bg-[var(--bg)] px-2 py-0.5 font-mono text-xs font-bold">rev {r.revision}</span>
                  <StatusPill label={REV_STATUS[r.status][0]} cls={REV_STATUS[r.status][1]} />
                  <span className="text-xs font-semibold text-[var(--dim)]">
                    {r.kind} · {divisionById(r.division).name} · {when(r.createdAt)}
                  </span>
                  <span className="ml-auto flex items-center">
                    {["issued", "approved", "superseded"].includes(r.status) ? (
                      <span className="font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">Preserved history</span>
                    ) : (<>
                      <button type="button" onClick={() => setEditing(r)} className="min-h-9 px-2 font-mono text-xs font-bold text-[var(--accent)]">Edit</button>
                      <DeleteBtn label={`Delete revision ${r.reference || r.title} ${r.revision}`} onClick={() => remove.mutate(r.id)} />
                    </>)}
                  </span>
                </div>
                <p className={`mt-0.5 font-semibold ${r.status === "superseded" ? "text-[var(--dim)]" : ""}`}>{r.title}</p>
                {(r.checkedBy || r.approvedBy) && (
                  <p className="text-xs text-[var(--dim)]">
                    {r.checkedBy ? `Checked by ${r.checkedBy}` : ""}{r.checkedBy && r.approvedBy ? " · " : ""}
                    {r.approvedBy ? `Approved by ${r.approvedBy} (authorised professional)` : ""}
                  </p>
                )}
                {r.notes && <p className="text-sm leading-relaxed text-[var(--dim)]">{r.notes}</p>}
                {doc && (
                  <a href={doc.url} target="_blank" rel="noreferrer" className="text-sm font-medium text-[var(--accent)] underline-offset-4 hover:underline">
                    {doc.name} ↗
                  </a>
                )}
              </li>
            );
          })}
        </ol>
        </>
      )}
    </Panel>
  );
}

function RevisionForm({ data, existing, defaultDivision, onDone, onCancel }: {
  data: Detail; existing: Revision | null; defaultDivision: string;
  onDone: () => void; onCancel: () => void;
}) {
  const p = data.project!;
  const [f, setF] = useState({
    division: existing?.division ?? defaultDivision,
    kind: existing?.kind ?? ("drawing" as Revision["kind"]),
    title: existing?.title ?? "", reference: existing?.reference ?? "",
    revision: existing?.revision ?? "P01",
    status: existing?.status ?? ("draft" as Revision["status"]),
    documentId: existing?.documentId?.toString() ?? "", notes: existing?.notes ?? "",
    checkedBy: existing?.checkedBy ?? "", approvedBy: existing?.approvedBy ?? "",
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveRevision({
      id: existing?.id ?? null, projectId: p.id, division: f.division, kind: f.kind,
      title: f.title.trim(), reference: f.reference.trim(), revision: f.revision.trim() || "P01",
      status: f.status, documentId: f.documentId ? Number(f.documentId) : null, notes: f.notes,
      checkedBy: f.checkedBy.trim(), approvedBy: f.approvedBy.trim(),
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the revision.")),
  });
  return (
    <form className="mt-5 rounded-xl bg-[var(--bg)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!f.title.trim()) { setError("Give the revision a title — what is this drawing or model?"); return; }
      if ((f.status === "issued" || f.status === "approved") && !f.checkedBy.trim()) {
        setError("Issuing needs a named checker. Who checked this revision?"); return;
      }
      if (f.status === "approved" && !f.approvedBy.trim()) {
        setError("Approval needs a named authorised professional. Who approved this revision?"); return;
      }
      setError(""); save.mutate();
    }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Reference"><input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="A-101" className={inputCls} {...FIELDS.saveRevision.reference} /></Field>
        <Field label="Title" className="sm:col-span-2"><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ground floor plan" className={inputCls} {...FIELDS.saveRevision.title} /></Field>
        <Field label="Revision"><input value={f.revision} onChange={(e) => setF({ ...f, revision: e.target.value })} placeholder="P01" className={inputCls} {...FIELDS.saveRevision.revision} /></Field>
        <Field label="Kind">
          <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Revision["kind"] })} className={inputCls}>
            {["drawing", "model", "document", "report", "specification"].map((k) => <option key={k} value={k}>{k[0]!.toUpperCase() + k.slice(1)}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Revision["status"] })} className={inputCls}>
            {(Object.keys(REV_STATUS) as Revision["status"][]).map((s) => <option key={s} value={s}>{REV_STATUS[s][0]}</option>)}
          </select>
        </Field>
        <Field label="Division">
          <select value={f.division} onChange={(e) => setF({ ...f, division: e.target.value })} className={inputCls}>
            {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.code} {d.name}</option>)}
          </select>
        </Field>
        <Field label="Linked file" className="sm:col-span-2">
          <select value={f.documentId} onChange={(e) => setF({ ...f, documentId: e.target.value })} className={inputCls}>
            <option value="">No file linked{data.documents.length ? "" : " — upload one in Documents"}</option>
            {data.documents.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        <Field label={f.status === "issued" || f.status === "approved" ? "Checked by (named checker, required)" : "Checked by (named checker)"}>
          <input value={f.checkedBy} onChange={(e) => setF({ ...f, checkedBy: e.target.value })} placeholder="Name of the person who checked it" className={inputCls} {...FIELDS.saveRevision.checkedBy} />
        </Field>
        <Field label={f.status === "approved" ? "Approved by (authorised professional, required)" : "Approved by (authorised professional)"} className="sm:col-span-2">
          <input value={f.approvedBy} onChange={(e) => setF({ ...f, approvedBy: e.target.value })} placeholder="Only a named authorised professional can approve — never the generator" className={inputCls} {...FIELDS.saveRevision.approvedBy} />
        </Field>
        <Field label="What changed" className="sm:col-span-3">
          <input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="Stair moved, kitchen enlarged, issued to the structural engineer…" className={inputCls} {...FIELDS.saveRevision.notes} />
        </Field>
      </div>
      <ErrorLine error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? "Saving…" : "Save revision"}</button>
        <button type="button" onClick={onCancel} className={ghostBtn}>Cancel</button>
      </div>
    </form>
  );
}

/* ---------------- Approvals ---------------- */

export function ApprovalsPanel({ data, invalidate, division, title = "Approval records" }: {
  data: Detail; invalidate: () => void; division?: string; title?: string;
}) {
  const p = data.project!;
  const record = useProjectRecord(p.id);
  const refresh = useRecordInvalidate(p.id, invalidate);
  const [editing, setEditing] = useState<Approval | "new" | null>(null);
  const all = record.data?.approvals ?? [];
  const items = division ? all.filter((a) => a.division === division) : all;
  const remove = useMutation({ mutationFn: (id: number) => api.deleteApproval({ id }), onSettled: refresh });

  return (
    <Panel title={title}
      sub="Decisions by named people — a client sign-off, an engineer's review, a planning authority's answer. ARCHSPHERE Intelligence can propose and flag, but it can never create an approval."
      action={editing === null ? (
        <button type="button" onClick={() => setEditing("new")} className={primaryBtn}>Request an approval</button>
      ) : undefined}>
      {editing !== null && (
        <ApprovalForm data={data} existing={editing === "new" ? null : editing}
          defaultDivision={division ?? "engineering"}
          onDone={() => { setEditing(null); refresh(); }} onCancel={() => setEditing(null)} />
      )}
      {record.isPending ? <p className="mt-4 text-sm text-[var(--dim)]">Reading approvals…</p>
      : items.length === 0 ? (
        <Empty title="No approval records yet">
          Request the first one — say what needs deciding and who owns the decision. When they
          answer, record who decided and why; that named decision is what makes the trail worth
          anything later.
        </Empty>
      ) : (
        <ul className="mt-5 space-y-2">
          {items.map((a) => (
            <li key={a.id} className={`rounded-xl border px-4 py-3 ${a.status === "pending" && a.dueDate && a.dueDate < data.today ? "border-[color-mix(in_srgb,var(--danger)_70%,transparent)] bg-[color-mix(in_srgb,var(--danger)_4%,transparent)]" : "border-[var(--border)]"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill label={APPR_STATUS[a.status][0]} cls={APPR_STATUS[a.status][1]} />
                <span className="text-xs font-semibold text-[var(--dim)]">
                  {divisionById(a.division).name}
                  {a.dueDate && a.status === "pending" ? ` · due ${fmtDate(a.dueDate)}` : ""}
                </span>
                <span className="ml-auto flex items-center">
                  <button type="button" onClick={() => setEditing(a)} className="min-h-9 px-2 font-mono text-xs font-bold text-[var(--accent)]">
                    {a.status === "pending" ? "RECORD DECISION" : "EDIT"}
                  </button>
                  <DeleteBtn label={`Delete approval ${a.title}`} onClick={() => remove.mutate(a.id)} />
                </span>
              </div>
              <p className="mt-1 font-semibold">{a.title}</p>
              <p className="text-sm text-[var(--dim)]">
                {a.status === "pending"
                  ? a.requestedFrom ? `Waiting on ${a.requestedFrom}.` : "No decision owner named yet."
                  : `Decided by ${a.decidedBy}${a.decidedAt ? ` on ${when(a.decidedAt)}` : ""}.`}
                {a.decisionNotes ? ` ${a.decisionNotes}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ApprovalForm({ data, existing, defaultDivision, onDone, onCancel }: {
  data: Detail; existing: Approval | null; defaultDivision: string;
  onDone: () => void; onCancel: () => void;
}) {
  const p = data.project!;
  const [f, setF] = useState({
    division: existing?.division ?? defaultDivision,
    title: existing?.title ?? "", requestedFrom: existing?.requestedFrom ?? "",
    status: existing?.status ?? ("pending" as Approval["status"]),
    dueDate: existing?.dueDate ?? "", decisionNotes: existing?.decisionNotes ?? "",
    decidedBy: existing?.decidedBy ?? "",
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveApproval({
      id: existing?.id ?? null, projectId: p.id, division: f.division, title: f.title.trim(),
      requestedFrom: f.requestedFrom.trim(), status: f.status, dueDate: f.dueDate || null,
      decisionNotes: f.decisionNotes, decidedBy: f.decidedBy.trim(),
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the approval.")),
  });
  const people = [...data.team.map((m) => `${m.name}${m.role ? ` (${m.role})` : ""}`), "Local planning authority", "Client"];
  return (
    <form className="mt-5 rounded-xl bg-[var(--bg)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!f.title.trim()) { setError("What needs deciding? Give the approval a title."); return; }
      if (f.status !== "pending" && !f.decidedBy.trim()) { setError("A decision needs a named person. Who decided this?"); return; }
      setError(""); save.mutate();
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What needs deciding" className="sm:col-span-2">
          <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Structural review of A-101 rev P02" className={inputCls} {...FIELDS.saveApproval.title} />
        </Field>
        <Field label="Decision owner">
          <input value={f.requestedFrom} onChange={(e) => setF({ ...f, requestedFrom: e.target.value })} list="approval-people" placeholder="Who owns this decision?" className={inputCls} {...FIELDS.saveApproval.requestedFrom} />
          <datalist id="approval-people">{people.map((x) => <option key={x} value={x} />)}</datalist>
        </Field>
        <Field label="Division">
          <select value={f.division} onChange={(e) => setF({ ...f, division: e.target.value })} className={inputCls}>
            {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.code} {d.name}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Approval["status"] })} className={inputCls}>
            {(Object.keys(APPR_STATUS) as Approval["status"][]).map((s) => <option key={s} value={s}>{APPR_STATUS[s][0]}</option>)}
          </select>
        </Field>
        {f.status === "pending" ? (
          <Field label="Needed by"><input type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} className={inputCls} /></Field>
        ) : (
          <Field label="Decided by (a named person)">
            <input value={f.decidedBy} onChange={(e) => setF({ ...f, decidedBy: e.target.value })} list="approval-people" placeholder="Name and role" className={inputCls} {...FIELDS.saveApproval.decidedBy} />
          </Field>
        )}
        <Field label="Decision notes" className="sm:col-span-2">
          <input value={f.decisionNotes} onChange={(e) => setF({ ...f, decisionNotes: e.target.value })} placeholder="Conditions, comments, drawing reference…" className={inputCls} {...FIELDS.saveApproval.decisionNotes} />
        </Field>
      </div>
      <ErrorLine error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? "Saving…" : "Save approval record"}</button>
        <button type="button" onClick={onCancel} className={ghostBtn}>Cancel</button>
      </div>
    </form>
  );
}

/* ---------------- Coordination issues ---------------- */

export const ISSUE_STATUS: Record<Issue["status"], string> = {
  open: "Open", in_review: "In review", resolved: "Resolved", closed: "Closed",
};

export function IssuesPanel({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const record = useProjectRecord(p.id);
  const refresh = useRecordInvalidate(p.id, invalidate);
  const [editing, setEditing] = useState<Issue | "new" | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const issues = record.data?.issues ?? [];
  const visible = showClosed ? issues : issues.filter((i) => i.status !== "closed");
  const remove = useMutation({ mutationFn: (id: number) => api.deleteIssue({ id }), onSettled: refresh });
  const setStatus = useMutation({
    mutationFn: ({ i, status }: { i: Issue; status: Issue["status"] }) => api.saveIssue({
      id: i.id, projectId: p.id, title: i.title, discipline: i.discipline, severity: i.severity,
      status, assignee: i.assignee, description: i.description, sourceKey: i.sourceKey,
    }),
    onSettled: refresh,
  });

  return (
    <Panel title="Coordination issues"
      sub="Clashes and conflicts that need a person to resolve them, each with a discipline, an owner and a status. Promote a flag from the automated run above, or raise one yourself."
      action={editing === null ? (
        <button type="button" onClick={() => setEditing("new")} className={primaryBtn}>Raise an issue</button>
      ) : undefined}>
      {editing !== null && (
        <IssueForm data={data} existing={editing === "new" ? null : editing}
          onDone={() => { setEditing(null); refresh(); }} onCancel={() => setEditing(null)} />
      )}
      {issues.some((i) => i.status === "closed") && (
        <button type="button" onClick={() => setShowClosed((s) => !s)} className="mt-4 font-mono text-xs font-bold text-[var(--accent)]">
          {showClosed ? "HIDE" : "SHOW"} {issues.filter((i) => i.status === "closed").length} CLOSED
        </button>
      )}
      {record.isPending ? <p className="mt-4 text-sm text-[var(--dim)]">Reading issues…</p>
      : visible.length === 0 ? (
        <Empty title="No open issues">
          When the coordination run flags a clash you can't fix on the spot, promote it to an issue
          and give it an owner. It stays here — visible, dated and audited — until someone closes it.
        </Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {visible.map((i) => (
            <li key={i.id} className={`rounded-xl border px-4 py-3 ${i.severity === "high" && i.status !== "resolved" && i.status !== "closed" ? "border-[color-mix(in_srgb,var(--danger)_60%,transparent)] bg-[color-mix(in_srgb,var(--danger)_4%,transparent)]" : "border-[var(--border)]"}`}>
              <div className="flex flex-wrap items-center gap-2">
                <SeverityChip severity={i.severity} />
                <span className="text-xs font-semibold text-[var(--accent)]">{i.discipline}</span>
                {i.sourceKey && <span className="font-mono text-[11px] text-[var(--dim)]">From the clash run</span>}
                <span className="ml-auto flex items-center">
                  <button type="button" onClick={() => setEditing(i)} className="min-h-9 px-2 font-mono text-xs font-bold text-[var(--accent)]">Edit</button>
                  <DeleteBtn label={`Delete issue ${i.title}`} onClick={() => remove.mutate(i.id)} />
                </span>
              </div>
              <p className="mt-1 font-semibold">{i.title}</p>
              {i.description && <p className="text-sm leading-relaxed text-[var(--dim)]">{i.description}</p>}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <div className="flex gap-1" role="group" aria-label={`Status of ${i.title}`}>
                  {(Object.keys(ISSUE_STATUS) as Issue["status"][]).map((s) => (
                    <button key={s} type="button" aria-pressed={i.status === s} disabled={setStatus.isPending}
                      onClick={() => setStatus.mutate({ i, status: s })}
                      className={`min-h-9 rounded-full px-3 text-xs font-bold ${i.status === s ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                      {ISSUE_STATUS[s]}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[11px] text-[var(--dim)]">
                  {[i.assignee ? `OWNER ${i.assignee.toUpperCase()}` : "NO OWNER YET", when(i.createdAt).toUpperCase()].join(" · ")}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function IssueForm({ data, existing, onDone, onCancel }: {
  data: Detail; existing: Issue | null; onDone: () => void; onCancel: () => void;
}) {
  const p = data.project!;
  const [f, setF] = useState({
    title: existing?.title ?? "", discipline: existing?.discipline ?? "Coordination",
    severity: existing?.severity ?? ("medium" as Issue["severity"]),
    status: existing?.status ?? ("open" as Issue["status"]),
    assignee: existing?.assignee ?? "", description: existing?.description ?? "",
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveIssue({
      id: existing?.id ?? null, projectId: p.id, title: f.title.trim(), discipline: f.discipline,
      severity: f.severity, status: f.status, assignee: f.assignee,
      description: f.description, sourceKey: existing?.sourceKey ?? "",
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the issue.")),
  });
  return (
    <form className="mt-5 rounded-xl bg-[var(--bg)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!f.title.trim()) { setError("Name the conflict — what clashes with what?"); return; }
      setError(""); save.mutate();
    }}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Issue" className="sm:col-span-2">
          <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Soil stack lands on a column" className={inputCls} {...FIELDS.saveIssue.title} />
        </Field>
        <Field label="Discipline">
          <select value={f.discipline} onChange={(e) => setF({ ...f, discipline: e.target.value })} className={inputCls}>
            {["Coordination", "Structural", "Civil & drainage", "Electrical", "Mechanical / HVAC", "Plumbing", "Fire protection", "Regulations", "Site"].map((d) => <option key={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="Severity">
          <select value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value as Issue["severity"] })} className={inputCls}>
            <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
          </select>
        </Field>
        <Field label="Owner">
          <input value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })} list="issue-people" placeholder="Who resolves it?" className={inputCls} {...FIELDS.saveIssue.assignee} />
          <datalist id="issue-people">{data.team.map((m) => <option key={m.id} value={m.name} />)}</datalist>
        </Field>
        <Field label="Status">
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as Issue["status"] })} className={inputCls}>
            {(Object.keys(ISSUE_STATUS) as Issue["status"][]).map((s) => <option key={s} value={s}>{ISSUE_STATUS[s]}</option>)}
          </select>
        </Field>
        <Field label="What a resolution looks like" className="sm:col-span-3">
          <textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={2} className={inputCls} {...FIELDS.saveIssue.description}
            placeholder="Affected elements, drawings, and the decision needed…" />
        </Field>
      </div>
      <ErrorLine error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={save.isPending} className={primaryBtn}>{save.isPending ? "Saving…" : "Save issue"}</button>
        <button type="button" onClick={onCancel} className={ghostBtn}>Cancel</button>
      </div>
    </form>
  );
}
