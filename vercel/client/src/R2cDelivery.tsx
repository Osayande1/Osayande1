import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "./api";
import { Empty, ErrorLine, FIELDS, Field, Panel, STATUS_LABEL, Stats, StatusChip, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";

/* CLIENT UI for the ARCHSPHERE Reference-to-Construction Complete Building
 * Development Engine — coordination, documentation, costs, approvals and
 * package (workflow steps 6–11, Sections 8–10 and 12). Workspace app only.
 *
 * CONTRACT NOTE: the server data layer (r2c* actions) and the shared
 * ./r2cTypes module are being built by a sibling subagent in parallel and
 * did not exist when this file was written. The types below are defined
 * locally here, copied from the API contract in the task, and `api` is cast
 * to the contract-shaped `R2cApi` interface so this file typechecks and
 * calls exactly the contracted action names and arguments. Once the sibling
 * lands the server actions and ./r2cTypes, the local types can be replaced
 * with imports from ./r2cTypes and the cast dropped — no call site changes.
 *
 * Standing rule, shown in the panels below: AI preliminary design is NEVER
 * approved construction documentation. Nothing here may be built from until
 * a qualified professional has reviewed and approved it. */

export type R2cSeverity = "critical" | "high" | "medium" | "low";
export type R2cIssueStatus = "open" | "in_review" | "resolved";
export type R2cIssueSource = "coordination" | "model_check" | "drawing_check" | "spec_check" | "manual";

export interface R2cIssue {
  id: number;
  projectId: number;
  title: string;
  location: string;
  severity: R2cSeverity;
  affected: string;
  source: string;
  status: R2cIssueStatus;
  resolution: string;
  createdAt: string;
}

export type R2cDocKind =
  | "drawing_set" | "detail" | "schedule" | "specification" | "boq" | "calculation" | "report";
export type R2cReviewStatus = "draft" | "in_review" | "approved" | "superseded";

export interface R2cDocument {
  id: number;
  projectId: number;
  kind: R2cDocKind;
  title: string;
  discipline: string;
  revision: string;
  reviewStatus: R2cReviewStatus;
  statusLabel: string;
  source: string;
  assumptions: string;
  standards: string;
  methodology: string;
  responsibleDiscipline: string;
  createdAt: string;
}

export type R2cApprovalDecision = "approved" | "rejected" | "changes_requested";

export interface R2cApproval {
  id: number;
  projectId: number;
  stage: string;
  approverName: string;
  approverRole: string;
  decision: R2cApprovalDecision;
  note: string;
  createdAt: string;
}

export interface R2cCoordination {
  failedChecks: number;
  roomsWithoutDoors: number;
  elementsMissingDimensions: number;
  boqLinesWithoutRate: number;
  openCriticalIssues: number;
  summary: string;
}

export interface R2cPackageReadiness {
  documentsTotal: number;
  approved: number;
  blockers: string[];
}

export interface R2cEngine {
  workflow: unknown;
  references: unknown;
  brief: unknown;
  siteReport: unknown;
  stages: unknown;
  issues: R2cIssue[];
  documents: R2cDocument[];
  approvals: R2cApproval[];
  coordination: R2cCoordination;
  packageReadiness: R2cPackageReadiness;
}

export interface R2cPackageSummary {
  documentsTotal: number;
  approved: number;
  inReview: number;
  draft: number;
  openCriticalIssues: number;
  openIssues: number;
  blockers: string[];
  ready: boolean;
}

/** The r2c contract, exactly as specified. See the CONTRACT NOTE above. */
export interface R2cApi {
  r2cGetEngine(args: { projectId: number }): Promise<R2cEngine>;
  r2cAddIssue(args: {
    projectId: number; title: string; location: string; severity: R2cSeverity;
    affected?: string; source: R2cIssueSource;
  }): Promise<{ issue: R2cIssue }>;
  r2cUpdateIssue(args: { id: number; status: R2cIssueStatus; resolution?: string }): Promise<{ issue: R2cIssue }>;
  r2cAddDocument(args: {
    projectId: number; kind: R2cDocKind; title: string; discipline: string;
    revision?: string; statusLabel?: string; source?: string; assumptions?: string;
    standards?: string; methodology?: string; responsibleDiscipline?: string;
  }): Promise<{ document: R2cDocument }>;
  r2cUpdateDocument(args: { id: number; reviewStatus: R2cReviewStatus; revision?: string }): Promise<{ document: R2cDocument }>;
  r2cRecordApproval(args: {
    projectId: number; stage: string; approverName: string; approverRole: string;
    decision: R2cApprovalDecision; note?: string;
  }): Promise<{ approval: R2cApproval }>;
  r2cPackageSummary(args: { projectId: number }): Promise<R2cPackageSummary>;
  r2cAdvanceStep(args: { projectId: number; step: number }): Promise<{ workflow: unknown; blocked: string[] }>;
}

const r2c = api as unknown as R2cApi;

export interface R2cPanelProps {
  projectId: number;
  onChanged: () => void;
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const todayLabel = () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

const SEVERITY_CLS: Record<R2cSeverity, string> = {
  critical: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]",
  high: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]",
  medium: "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent-soft)]",
  low: "bg-[var(--surface-3)] text-[var(--dim)]",
};

function SeverityBadge({ severity }: { severity: R2cSeverity }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded px-2 py-0.5 text-[11.5px] font-bold ${SEVERITY_CLS[severity]}`}>
      {severity[0]!.toUpperCase() + severity.slice(1)}
    </span>
  );
}

function IssueStatusChip({ status }: { status: R2cIssueStatus }) {
  return <StatusChip status={status} />;
}

/** Shared loader for every panel: each panel loads its own engine data. */
function useR2cEngine(projectId: number) {
  const [data, setData] = useState<R2cEngine | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await r2c.r2cGetEngine({ projectId }));
    } catch (e) {
      setError(errMsg(e, "Couldn't load the delivery data."));
    } finally {
      setLoading(false);
    }
  }, [projectId]);
  useEffect(() => { void refresh(); }, [refresh]);
  return { data, loading, error, refresh };
}

function LoadingLine({ loading, error }: { loading: boolean; error: string }) {
  if (loading) return <p className="mt-3 text-sm text-[var(--dim)]">Loading…</p>;
  if (error) return <ErrorLine error={error} />;
  return null;
}

const ISSUE_SOURCES: { value: R2cIssueSource; label: string }[] = [
  { value: "coordination", label: "Coordination check" },
  { value: "model_check", label: "Model check" },
  { value: "drawing_check", label: "Drawing check" },
  { value: "spec_check", label: "Specification check" },
  { value: "manual", label: "Manual — raised by a person" },
];

/* ------------------------------------------------------------------ */
/* 1. Coordination — workflow steps 6/7 support (Section 8)            */
/* ------------------------------------------------------------------ */

export function R2cCoordinationPanel({ projectId, onChanged }: R2cPanelProps) {
  const { data, loading, error, refresh } = useR2cEngine(projectId);
  const [statusFilter, setStatusFilter] = useState<"all" | R2cIssueStatus>("all");
  const [severityFilter, setSeverityFilter] = useState<"all" | R2cSeverity>("all");
  const [checking, setChecking] = useState(false);
  const [checkNote, setCheckNote] = useState("");
  const [checkError, setCheckError] = useState("");
  const [findings, setFindings] = useState<{ key: string; title: string; location: string; severity: R2cSeverity; affected: string; source: R2cIssueSource }[]>([]);
  const [raisedFinding, setRaisedFinding] = useState<string[]>([]);

  // Raise-an-issue form
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [severity, setSeverity] = useState<R2cSeverity>("medium");
  const [affected, setAffected] = useState("");
  const [source, setSource] = useState<R2cIssueSource>("manual");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Per-issue resolution note (required to mark resolved)
  const [resolvingId, setResolvingId] = useState<number | null>(null);
  const [resolution, setResolution] = useState("");
  const [actionError, setActionError] = useState("");
  const [actingId, setActingId] = useState<number | null>(null);

  const coord = data?.coordination;
  const issues = (data?.issues ?? []).filter(
    (i) => (statusFilter === "all" || i.status === statusFilter) && (severityFilter === "all" || i.severity === severityFilter),
  );

  const runCheck = async () => {
    setChecking(true);
    setCheckError("");
    setCheckNote("");
    try {
      const fresh = await r2c.r2cGetEngine({ projectId });
      // Re-fetch only ever reports what the server's own coordination
      // numbers show — no clash is invented here.
      const c = fresh.coordination;
      const found: typeof findings = [];
      if (c.failedChecks > 0) found.push({ key: "failedChecks", title: `${c.failedChecks} coordination check${c.failedChecks === 1 ? "" : "s"} failed`, location: "Model coordination", severity: "high", affected: "Model elements failing coordination checks", source: "coordination" });
      if (c.roomsWithoutDoors > 0) found.push({ key: "roomsWithoutDoors", title: `${c.roomsWithoutDoors} room${c.roomsWithoutDoors === 1 ? "" : "s"} without a door`, location: "Model — rooms", severity: "medium", affected: "Rooms with no door element", source: "model_check" });
      if (c.elementsMissingDimensions > 0) found.push({ key: "elementsMissingDimensions", title: `${c.elementsMissingDimensions} element${c.elementsMissingDimensions === 1 ? "" : "s"} missing dimensions`, location: "Model — elements", severity: "medium", affected: "Elements with no dimensions recorded", source: "model_check" });
      if (c.boqLinesWithoutRate > 0) found.push({ key: "boqLinesWithoutRate", title: `${c.boqLinesWithoutRate} BOQ line${c.boqLinesWithoutRate === 1 ? "" : "s"} without a rate`, location: "Build — BOQ", severity: "high", affected: "BOQ lines with no rate", source: "coordination" });
      if (c.openCriticalIssues > 0) found.push({ key: "openCriticalIssues", title: `${c.openCriticalIssues} open critical issue${c.openCriticalIssues === 1 ? "" : "s"}`, location: "Issue tracker", severity: "critical", affected: "Open critical issues", source: "coordination" });
      setFindings(found);
      setRaisedFinding([]);
      setCheckNote(found.length === 0
        ? "No coordination problems found in the current model data."
        : `${found.length} coordination problem${found.length === 1 ? "" : "s"} found in the current model data.`);
      await refresh();
    } catch (e) {
      setCheckError(errMsg(e, "The coordination check couldn't run."));
    } finally {
      setChecking(false);
    }
  };

  const raiseFromFinding = async (f: (typeof findings)[number]) => {
    setActionError("");
    try {
      await r2c.r2cAddIssue({ projectId, title: f.title, location: f.location, severity: f.severity, affected: f.affected, source: f.source });
      setRaisedFinding((prev) => [...prev, f.key]);
      await refresh();
      onChanged();
    } catch (e) {
      setActionError(errMsg(e, "Couldn't raise that issue."));
    }
  };

  const submitIssue = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setFormError("Give the issue a title first."); return; }
    if (!location.trim()) { setFormError("Say where the issue is — a room, drawing or element."); return; }
    setFormError("");
    setSaving(true);
    try {
      await r2c.r2cAddIssue({ projectId, title: title.trim(), location: location.trim(), severity, affected: affected.trim() || undefined, source });
      setTitle(""); setLocation(""); setAffected(""); setSeverity("medium"); setSource("manual");
      await refresh();
      onChanged();
    } catch (err) {
      setFormError(errMsg(err, "Couldn't raise the issue."));
    } finally {
      setSaving(false);
    }
  };

  const updateIssue = async (id: number, status: R2cIssueStatus, res?: string) => {
    setActionError("");
    setActingId(id);
    try {
      await r2c.r2cUpdateIssue({ id, status, resolution: res });
      setResolvingId(null);
      setResolution("");
      await refresh();
      onChanged();
    } catch (e) {
      setActionError(errMsg(e, "Couldn't update the issue."));
    } finally {
      setActingId(null);
    }
  };

  return (
    <Panel id="r2c-coordination" title="Coordination"
      sub="Workflow steps 6–7. Model checks, clashes and gaps — tracked until they are resolved, not just noted.">
      <LoadingLine loading={loading} error={error} />
      {coord && (
        <div className="mt-3">
          <Stats items={[
            ["Failed checks", String(coord.failedChecks)],
            ["Rooms without doors", String(coord.roomsWithoutDoors)],
            ["Elements missing dimensions", String(coord.elementsMissingDimensions)],
            ["BOQ lines without rate", String(coord.boqLinesWithoutRate)],
            ["Open critical issues", String(coord.openCriticalIssues)],
          ]} />
          {coord.summary && <p className="mt-3 text-sm leading-relaxed">{coord.summary}</p>}
          <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">Source: computed from this project's model, checks and BOQ.</p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void runCheck()} disabled={checking || loading} className={primaryBtn}>
          {checking ? "Running check…" : "Run coordination check"}
        </button>
        {checkNote && <p className="text-sm text-[var(--dim)]">{checkNote}</p>}
      </div>
      <ErrorLine error={checkError} />
      {findings.length > 0 && (
        <ul className="mt-3 space-y-2">
          {findings.map((f) => (
            <li key={f.key} className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{f.title}</span>
                <span className="block text-xs text-[var(--dim)]">{f.location} · {f.affected}</span>
              </span>
              <SeverityBadge severity={f.severity} />
              {raisedFinding.includes(f.key) ? (
                <span className="text-xs font-bold text-[var(--success)]">Issue raised ✓</span>
              ) : (
                <button type="button" onClick={() => void raiseFromFinding(f)} className={ghostBtn}>Raise issue</button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ErrorLine error={actionError} />

      <h4 className="mt-6 text-base font-bold">Issue tracker</h4>
      <div className="mt-2 flex flex-wrap gap-2">
        <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="min-h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 text-sm">
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="in_review">In review</option>
          <option value="resolved">Resolved</option>
        </select>
        <select aria-label="Filter by severity" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value as typeof severityFilter)} className="min-h-11 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 text-sm">
          <option value="all">All severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>
      {data && issues.length === 0 ? (
        <Empty title="No issues match this filter.">{data.issues.length === 0 ? "No issues have been raised for this project yet." : "Try a different filter."}</Empty>
      ) : (
        <ul className="mt-3 space-y-2">
          {issues.map((issue) => (
            <li key={issue.id} className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3.5 py-3">
              <div className="flex flex-wrap items-start gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-tight">{issue.title}</span>
                  <span className="mt-0.5 block text-[13px] text-[var(--dim)]">{issue.location}{issue.affected ? ` · Affects: ${issue.affected}` : ""}</span>
                  <span className="mt-0.5 block text-xs text-[var(--dim)]">Source: {issue.source} · Raised {fmtDate(issue.createdAt)}</span>
                  {issue.resolution && <span className="mt-1 block text-[13px] leading-relaxed">Resolution: {issue.resolution}</span>}
                </span>
                <SeverityBadge severity={issue.severity} />
                <IssueStatusChip status={issue.status} />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {issue.status === "open" && (
                  <button type="button" disabled={actingId === issue.id} onClick={() => void updateIssue(issue.id, "in_review")} className={ghostBtn}>Mark in review</button>
                )}
                {issue.status !== "resolved" && (
                  <button type="button" disabled={actingId === issue.id} onClick={() => { setResolvingId(issue.id); setResolution(""); setActionError(""); }} className={ghostBtn}>Mark resolved</button>
                )}
                {issue.status === "resolved" && (
                  <button type="button" disabled={actingId === issue.id} onClick={() => void updateIssue(issue.id, "open")} className={ghostBtn}>Reopen</button>
                )}
              </div>
              {resolvingId === issue.id && (
                <form className="mt-3 space-y-2" onSubmit={(e) => {
                  e.preventDefault();
                  if (!resolution.trim()) { setActionError("A resolution note is required before an issue can be marked resolved."); return; }
                  void updateIssue(issue.id, "resolved", resolution.trim());
                }}>
                  <Field label="Resolution note (required)">
                    <textarea {...FIELDS.r2cUpdateIssue.resolution} value={resolution} onChange={(e) => setResolution(e.target.value)} rows={2}
                      placeholder="What was done to fix this?" className={inputCls} />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={actingId === issue.id} className={primaryBtn}>{actingId === issue.id ? "Saving…" : "Confirm resolved"}</button>
                    <button type="button" onClick={() => { setResolvingId(null); setResolution(""); }} className={ghostBtn}>Cancel</button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      <h4 className="mt-6 text-base font-bold">Raise an issue</h4>
      <form onSubmit={submitIssue} className="mt-2 space-y-2">
        <Field label="Title">
          <input {...FIELDS.r2cAddIssue.title} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Beam clashes with duct in corridor" className={inputCls} />
        </Field>
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Location">
            <input {...FIELDS.r2cAddIssue.location} value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Room, drawing or element" className={inputCls} />
          </Field>
          <Field label="Severity">
            <select value={severity} onChange={(e) => setSeverity(e.target.value as R2cSeverity)} className={inputCls}>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </Field>
        </div>
        <Field label="Affected elements">
          <input value={affected} onChange={(e) => setAffected(e.target.value)} placeholder="e.g. B-12, duct D-04" className={inputCls} />
        </Field>
        <Field label="Source">
          <select value={source} onChange={(e) => setSource(e.target.value as R2cIssueSource)} className={inputCls}>
            {ISSUE_SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </Field>
        <button type="submit" disabled={saving} className={primaryBtn}>{saving ? "Raising…" : "Raise issue"}</button>
        <ErrorLine error={formError} />
      </form>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Documents — workflow step 8 (Section 9)                          */
/* ------------------------------------------------------------------ */

const DOC_KIND_LABELS: Record<R2cDocKind, string> = {
  drawing_set: "Drawing sets",
  detail: "Details",
  schedule: "Schedules",
  specification: "Specifications",
  boq: "BOQ",
  calculation: "Calculations",
  report: "Reports",
};
const DOC_KINDS = Object.keys(DOC_KIND_LABELS) as R2cDocKind[];

const NEXT_REVIEW: Record<R2cReviewStatus, R2cReviewStatus | null> = {
  draft: "in_review",
  in_review: "approved",
  approved: null,
  superseded: null,
};

function orNotRecorded(value: string) {
  return value.trim() ? value : "Not recorded";
}

export function R2cDocumentsPanel({ projectId, onChanged }: R2cPanelProps) {
  const { data, loading, error, refresh } = useR2cEngine(projectId);
  const [kind, setKind] = useState<R2cDocKind>("drawing_set");
  const [title, setTitle] = useState("");
  const [discipline, setDiscipline] = useState("Architecture");
  const [revision, setRevision] = useState("P01");
  const [source, setSource] = useState("");
  const [assumptions, setAssumptions] = useState("");
  const [standards, setStandards] = useState("");
  const [methodology, setMethodology] = useState("");
  const [responsible, setResponsible] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actingId, setActingId] = useState<number | null>(null);
  const [newRevision, setNewRevision] = useState<Record<number, string>>({});

  const documents = data?.documents ?? [];

  const submitDocument = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setFormError("Give the document a title first."); return; }
    if (!discipline.trim()) { setFormError("Say which discipline this document belongs to."); return; }
    setFormError("");
    setSaving(true);
    try {
      await r2c.r2cAddDocument({
        projectId, kind, title: title.trim(), discipline: discipline.trim(),
        revision: revision.trim() || "P01",
        source: source.trim() || undefined, assumptions: assumptions.trim() || undefined,
        standards: standards.trim() || undefined, methodology: methodology.trim() || undefined,
        responsibleDiscipline: responsible.trim() || undefined,
      });
      setTitle(""); setSource(""); setAssumptions(""); setStandards(""); setMethodology(""); setResponsible(""); setRevision("P01");
      await refresh();
      onChanged();
    } catch (err) {
      setFormError(errMsg(err, "Couldn't add the document."));
    } finally {
      setSaving(false);
    }
  };

  const updateDocument = async (id: number, reviewStatus: R2cReviewStatus, rev?: string) => {
    setActionError("");
    setActingId(id);
    try {
      await r2c.r2cUpdateDocument({ id, reviewStatus, revision: rev });
      await refresh();
      onChanged();
    } catch (e) {
      setActionError(errMsg(e, "Couldn't update the document."));
    } finally {
      setActingId(null);
    }
  };

  return (
    <Panel id="r2c-documents" title="Documentation"
      sub="Workflow step 8. The document register for this project — every drawing, schedule, specification and calculation, with its review state.">
      <div className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--danger)_55%,transparent)] bg-[color-mix(in_srgb,var(--danger)_7%,transparent)] px-3.5 py-3 text-sm font-semibold leading-relaxed">
        AI preliminary design is NEVER approved construction documentation. Nothing here may be built from until a qualified professional has reviewed and approved it.
      </div>
      <LoadingLine loading={loading} error={error} />
      <ErrorLine error={actionError} />

      {data && documents.length === 0 ? (
        <Empty title="No documents yet.">Add the first document below — a drawing set, schedule, specification, BOQ, calculation or report.</Empty>
      ) : (
        DOC_KINDS.map((k) => {
          const group = documents.filter((d) => d.kind === k);
          if (group.length === 0) return null;
          return (
            <div key={k} className="mt-5">
              <h4 className="text-base font-bold">{DOC_KIND_LABELS[k]} <span className="text-sm font-semibold text-[var(--dim)]">({group.length})</span></h4>
              <ul className="mt-2 space-y-2">
                {group.map((doc) => {
                  const next = NEXT_REVIEW[doc.reviewStatus];
                  return (
                    <li key={doc.id} className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3.5 py-3">
                      <div className="flex flex-wrap items-start gap-2">
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold leading-tight">{doc.title}</span>
                          <span className="mt-0.5 block text-[13px] text-[var(--dim)]">
                            {doc.statusLabel || "Not recorded"} · Rev {doc.revision || "Not recorded"} · {doc.discipline} · Source: {orNotRecorded(doc.source)}
                          </span>
                          <span className="mt-0.5 block text-xs text-[var(--dim)]">Last updated {fmtDateTime(doc.createdAt)}</span>
                        </span>
                        <StatusChip status={doc.reviewStatus} />
                      </div>
                      <dl className="mt-2 grid gap-x-4 gap-y-1 text-[13px] leading-relaxed sm:grid-cols-2">
                        <div><dt className="inline font-semibold text-[var(--dim)]">Assumptions: </dt><dd className="inline">{orNotRecorded(doc.assumptions)}</dd></div>
                        <div><dt className="inline font-semibold text-[var(--dim)]">Standards: </dt><dd className="inline">{orNotRecorded(doc.standards)}</dd></div>
                        <div><dt className="inline font-semibold text-[var(--dim)]">Methodology: </dt><dd className="inline">{orNotRecorded(doc.methodology)}</dd></div>
                        <div><dt className="inline font-semibold text-[var(--dim)]">Responsible discipline: </dt><dd className="inline">{orNotRecorded(doc.responsibleDiscipline)}</dd></div>
                      </dl>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {next && (
                          <button type="button" disabled={actingId === doc.id}
                            onClick={() => void updateDocument(doc.id, next)} className={primaryBtn}>
                            {next === "in_review" ? "Send for review" : "Mark approved"}
                          </button>
                        )}
                        {doc.reviewStatus !== "superseded" && (
                          <button type="button" disabled={actingId === doc.id}
                            onClick={() => void updateDocument(doc.id, "superseded")} className={ghostBtn}>Mark superseded</button>
                        )}
                        <span className="flex min-w-0 flex-1 items-center gap-2">
                          <input {...FIELDS.r2cUpdateDocument.revision} aria-label={`New revision for ${doc.title}`} value={newRevision[doc.id] ?? ""}
                            onChange={(e) => setNewRevision((prev) => ({ ...prev, [doc.id]: e.target.value }))}
                            placeholder="New revision, e.g. P02" className={`${inputCls} max-w-44`} />
                          <button type="button" disabled={actingId === doc.id || !(newRevision[doc.id] ?? "").trim()}
                            onClick={() => void updateDocument(doc.id, doc.reviewStatus, (newRevision[doc.id] ?? "").trim())} className={ghostBtn}>
                            Record revision
                          </button>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })
      )}
      <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">The register keeps the latest revision of each document. Recording a new revision replaces the old revision value — earlier revisions are not kept in this register.</p>

      <h4 className="mt-6 text-base font-bold">Add document</h4>
      <form onSubmit={submitDocument} className="mt-2 space-y-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Kind">
            <select value={kind} onChange={(e) => setKind(e.target.value as R2cDocKind)} className={inputCls}>
              {DOC_KINDS.map((k) => <option key={k} value={k}>{DOC_KIND_LABELS[k].replace(/s$/, "")}</option>)}
            </select>
          </Field>
          <Field label="Revision">
            <input {...FIELDS.r2cAddDocument.revision} value={revision} onChange={(e) => setRevision(e.target.value)} placeholder="P01" className={inputCls} />
          </Field>
        </div>
        <Field label="Title">
          <input {...FIELDS.r2cAddDocument.title} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. GA plans — ground and first floor" className={inputCls} />
        </Field>
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Discipline">
            <input {...FIELDS.r2cAddDocument.discipline} value={discipline} onChange={(e) => setDiscipline(e.target.value)} placeholder="Architecture" className={inputCls} />
          </Field>
          <Field label="Responsible discipline">
            <input {...FIELDS.r2cAddDocument.responsibleDiscipline} value={responsible} onChange={(e) => setResponsible(e.target.value)} placeholder="Who owns this document" className={inputCls} />
          </Field>
        </div>
        <Field label="Source">
          <input {...FIELDS.r2cAddDocument.source} value={source} onChange={(e) => setSource(e.target.value)} placeholder="Model, survey, supplier data…" className={inputCls} />
        </Field>
        <Field label="Assumptions">
          <textarea value={assumptions} onChange={(e) => setAssumptions(e.target.value)} rows={2} className={inputCls} />
        </Field>
        <Field label="Standards">
          <input value={standards} onChange={(e) => setStandards(e.target.value)} placeholder="e.g. BS 1192, local building code" className={inputCls} />
        </Field>
        <Field label="Methodology">
          <input {...FIELDS.r2cAddDocument.methodology} value={methodology} onChange={(e) => setMethodology(e.target.value)} placeholder="How this document was produced" className={inputCls} />
        </Field>
        <button type="submit" disabled={saving} className={primaryBtn}>{saving ? "Adding…" : "Add document"}</button>
        <ErrorLine error={formError} />
      </form>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Costs — workflow step 9 (Section 10)                             */
/* ------------------------------------------------------------------ */

const COST_CHECKLIST = [
  "Quantities reviewed",
  "Rates verified",
  "Labour and equipment included",
  "Procurement linked",
  "Supplier quotations attached",
] as const;

export function R2cCostsPanel({ projectId, onChanged }: R2cPanelProps) {
  const { data, loading, error, refresh } = useR2cEngine(projectId);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [checklistNote, setChecklistNote] = useState("");
  const [checklistError, setChecklistError] = useState("");
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [approverName, setApproverName] = useState("");
  const [approverRole, setApproverRole] = useState("");
  const [signoffError, setSignoffError] = useState("");
  const [signoffNote, setSignoffNote] = useState("");
  const [signingOff, setSigningOff] = useState(false);

  const coord = data?.coordination;
  const readiness = data?.packageReadiness;
  const boqBlockers = (readiness?.blockers ?? []).filter((b) => /boq|rate|cost/i.test(b));

  const toggleItem = (item: string) => setChecked((prev) => ({ ...prev, [item]: !prev[item] }));

  const saveChecklist = async () => {
    setChecklistError("");
    setChecklistNote("");
    setSavingChecklist(true);
    try {
      const lines = COST_CHECKLIST.map((item) => `${checked[item] ? "Checked" : "Not checked"}: ${item}`);
      await r2c.r2cAddDocument({
        projectId, kind: "report", title: "Cost review checklist", discipline: "Quantity surveying",
        revision: "P01", source: "Cost review in this project",
        assumptions: lines.join("\n"),
      });
      setChecklistNote("Checklist saved as a report document — it now persists in the document register.");
      await refresh();
      onChanged();
    } catch (e) {
      setChecklistError(errMsg(e, "Couldn't save the checklist."));
    } finally {
      setSavingChecklist(false);
    }
  };

  const signOff = async (e: FormEvent) => {
    e.preventDefault();
    if (!approverName.trim()) { setSignoffError("Approver name is required — a costs sign-off cannot be anonymous."); return; }
    if (!approverRole.trim()) { setSignoffError("Approver role is required — say what role is signing off."); return; }
    setSignoffError("");
    setSigningOff(true);
    try {
      const checkedItems = COST_CHECKLIST.filter((item) => checked[item]);
      await r2c.r2cRecordApproval({
        projectId, stage: "costs", approverName: approverName.trim(), approverRole: approverRole.trim(),
        decision: "approved",
        note: `Quantities & costs reviewed. Checklist: ${checkedItems.length}/${COST_CHECKLIST.length} items checked${checkedItems.length ? ` (${checkedItems.join("; ")})` : ""}.`,
      });
      setSignoffNote("Costs sign-off recorded in the approval ledger.");
      setApproverName(""); setApproverRole("");
      await refresh();
      onChanged();
    } catch (err) {
      setSignoffError(errMsg(err, "Couldn't record the sign-off."));
    } finally {
      setSigningOff(false);
    }
  };

  return (
    <Panel id="r2c-costs" title="Costs"
      sub="Workflow step 9. The BOQ itself lives in Build — this panel checks that its quantities and rates are ready to stand behind the package.">
      <LoadingLine loading={loading} error={error} />
      {coord && (
        <div className="mt-3">
          <Stats items={[
            ["BOQ lines without a rate", String(coord.boqLinesWithoutRate)],
            ["Documents in register", String(readiness?.documentsTotal ?? 0)],
            ["Documents approved", String(readiness?.approved ?? 0)],
          ]} />
          <p className="mt-3 text-sm leading-relaxed">
            {coord.boqLinesWithoutRate > 0
              ? `${coord.boqLinesWithoutRate} BOQ line${coord.boqLinesWithoutRate === 1 ? "" : "s"} still ${coord.boqLinesWithoutRate === 1 ? "has" : "have"} no rate. A line without a rate cannot be costed.`
              : "Every BOQ line has a rate recorded."}
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">Resolve in Build → BOQ.</p>
          {boqBlockers.length > 0 && (
            <ul className="mt-2 space-y-1">
              {boqBlockers.map((b) => <li key={b} className="text-sm leading-relaxed text-[var(--danger)]">Blocker: {b}</li>)}
            </ul>
          )}
        </div>
      )}

      <h4 className="mt-6 text-base font-bold">Cost review checklist</h4>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">Checklist state is kept in this session until you save it — saving writes it as a report document in the register, so it persists.</p>
      <ul className="mt-2 space-y-2">
        {COST_CHECKLIST.map((item) => (
          <li key={item}>
            <label className="flex cursor-pointer items-center gap-3 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 py-2.5">
              <input type="checkbox" checked={!!checked[item]} onChange={() => toggleItem(item)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
              <span className="text-sm font-medium leading-tight">{item}</span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void saveChecklist()} disabled={savingChecklist} className={ghostBtn}>
          {savingChecklist ? "Saving…" : "Save checklist to the document register"}
        </button>
        {checklistNote && <p className="text-sm text-[var(--success)]">{checklistNote}</p>}
      </div>
      <ErrorLine error={checklistError} />

      <h4 className="mt-6 text-base font-bold">Quantities &amp; costs reviewed — sign-off</h4>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">Records an approval for the costs stage. The person signing off must be named — anonymous sign-offs are refused.</p>
      <form onSubmit={signOff} className="mt-2 space-y-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Approver name (required)">
            <input {...FIELDS.r2cRecordApproval.approverName} value={approverName} onChange={(e) => setApproverName(e.target.value)} placeholder="Full name" className={inputCls} />
          </Field>
          <Field label="Approver role (required)">
            <input {...FIELDS.r2cRecordApproval.approverRole} value={approverRole} onChange={(e) => setApproverRole(e.target.value)} placeholder="e.g. Quantity surveyor" className={inputCls} />
          </Field>
        </div>
        <button type="submit" disabled={signingOff} className={primaryBtn}>{signingOff ? "Recording…" : "Record costs sign-off"}</button>
        {signoffNote && <p className="text-sm text-[var(--success)]">{signoffNote}</p>}
        <ErrorLine error={signoffError} />
      </form>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Governance — workflow step 10 (Section 12)                       */
/* ------------------------------------------------------------------ */

const GOVERNANCE_STAGES = [
  { value: "architectural", label: "Architectural" },
  { value: "structural", label: "Structural" },
  { value: "services", label: "Services" },
  { value: "model", label: "Model" },
  { value: "costs", label: "Costs" },
  { value: "package", label: "Package" },
];

const DECISION_LABEL: Record<R2cApprovalDecision, string> = {
  approved: "Approved",
  rejected: "Rejected",
  changes_requested: "Changes requested",
};

export function R2cGovernancePanel({ projectId, onChanged }: R2cPanelProps) {
  const { data, loading, error, refresh } = useR2cEngine(projectId);
  const [stage, setStage] = useState("architectural");
  const [approverName, setApproverName] = useState("");
  const [approverRole, setApproverRole] = useState("");
  const [decision, setDecision] = useState<R2cApprovalDecision>("approved");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState("");
  const [formNote, setFormNote] = useState("");
  const [saving, setSaving] = useState(false);

  const approvals = data?.approvals ?? [];
  const documents = data?.documents ?? [];

  const submitApproval = async (e: FormEvent) => {
    e.preventDefault();
    if (!approverName.trim()) { setFormError("Approver name is required — anonymous approvals are refused."); return; }
    if (!approverRole.trim()) { setFormError("Approver role is required — say what role is reviewing."); return; }
    setFormError("");
    setFormNote("");
    setSaving(true);
    try {
      await r2c.r2cRecordApproval({
        projectId, stage, approverName: approverName.trim(), approverRole: approverRole.trim(),
        decision, note: note.trim() || undefined,
      });
      setFormNote("Review recorded in the approval ledger.");
      setApproverName(""); setApproverRole(""); setNote(""); setDecision("approved");
      await refresh();
      onChanged();
    } catch (err) {
      setFormError(errMsg(err, "Couldn't record the review."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel id="r2c-governance" title="Governance"
      sub="Workflow step 10. Professional governance centre — who reviewed what, and what they decided.">
      <div className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--danger)_55%,transparent)] bg-[color-mix(in_srgb,var(--danger)_7%,transparent)] px-3.5 py-3 text-sm font-semibold leading-relaxed">
        AI preliminary design is never presented as approved construction documentation. Qualified professionals must review and approve before construction use.
      </div>
      <LoadingLine loading={loading} error={error} />

      <h4 className="mt-5 text-base font-bold">Approval ledger</h4>
      {data && approvals.length === 0 ? (
        <Empty title="No reviews recorded yet.">Nothing has been approved, rejected or sent back for changes on this project.</Empty>
      ) : (
        <ul className="mt-2 space-y-2">
          {approvals.map((a) => (
            <li key={a.id} className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3.5 py-3">
              <div className="flex flex-wrap items-start gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-tight">{a.stage} — {DECISION_LABEL[a.decision]}</span>
                  <span className="mt-0.5 block text-[13px] text-[var(--dim)]">{a.approverName} · {a.approverRole} · {fmtDate(a.createdAt)}</span>
                  {a.note && <span className="mt-1 block text-[13px] leading-relaxed">Note: {a.note}</span>}
                </span>
                <StatusChip status={a.decision === "approved" ? "approved" : a.decision === "rejected" ? "rejected" : "changes_requested"} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <h4 className="mt-6 text-base font-bold">Record a review / approval</h4>
      <form onSubmit={submitApproval} className="mt-2 space-y-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Stage">
            <select value={stage} onChange={(e) => setStage(e.target.value)} className={inputCls}>
              {GOVERNANCE_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
          <Field label="Decision">
            <select value={decision} onChange={(e) => setDecision(e.target.value as R2cApprovalDecision)} className={inputCls}>
              <option value="approved">Approved</option>
              <option value="changes_requested">Changes requested</option>
              <option value="rejected">Rejected</option>
            </select>
          </Field>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label="Approver name (required)">
            <input {...FIELDS.r2cRecordApproval.approverName} value={approverName} onChange={(e) => setApproverName(e.target.value)} placeholder="Full name" className={inputCls} />
          </Field>
          <Field label="Approver role (required)">
            <input {...FIELDS.r2cRecordApproval.approverRole} value={approverRole} onChange={(e) => setApproverRole(e.target.value)} placeholder="e.g. Structural engineer" className={inputCls} />
          </Field>
        </div>
        <Field label="Note">
          <textarea {...FIELDS.r2cRecordApproval.note} value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="What was checked, and any conditions" className={inputCls} />
        </Field>
        <button type="submit" disabled={saving} className={primaryBtn}>{saving ? "Recording…" : "Record review"}</button>
        {formNote && <p className="text-sm text-[var(--success)]">{formNote}</p>}
        <ErrorLine error={formError} />
      </form>

      <h4 className="mt-6 text-base font-bold">Governance checklist — technical outputs</h4>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">One status line per document, read from the real records. Anything not recorded is shown as “Not recorded” — never filled in.</p>
      {data && documents.length === 0 ? (
        <Empty title="No technical outputs yet.">Add documents in the Documentation panel first; their governance lines appear here.</Empty>
      ) : (
        <ul className="mt-2 space-y-2">
          {documents.map((doc) => (
            <li key={doc.id} className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3.5 py-3">
              <div className="flex flex-wrap items-start gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-tight">{doc.title}</span>
                  <span className="mt-0.5 block text-[13px] text-[var(--dim)]">{DOC_KIND_LABELS[doc.kind]} · {doc.discipline}</span>
                </span>
                <StatusChip status={doc.reviewStatus} />
              </div>
              <dl className="mt-2 grid gap-x-4 gap-y-1 text-[13px] leading-relaxed sm:grid-cols-2">
                <div><dt className="inline font-semibold text-[var(--dim)]">Design status: </dt><dd className="inline">{orNotRecorded(doc.statusLabel)}</dd></div>
                <div><dt className="inline font-semibold text-[var(--dim)]">Source: </dt><dd className="inline">{orNotRecorded(doc.source)}</dd></div>
                <div><dt className="inline font-semibold text-[var(--dim)]">Assumptions: </dt><dd className="inline">{orNotRecorded(doc.assumptions)}</dd></div>
                <div><dt className="inline font-semibold text-[var(--dim)]">Standards: </dt><dd className="inline">{orNotRecorded(doc.standards)}</dd></div>
                <div><dt className="inline font-semibold text-[var(--dim)]">Methodology: </dt><dd className="inline">{orNotRecorded(doc.methodology)}</dd></div>
                <div><dt className="inline font-semibold text-[var(--dim)]">Responsible discipline: </dt><dd className="inline">{orNotRecorded(doc.responsibleDiscipline)}</dd></div>
                <div><dt className="inline font-semibold text-[var(--dim)]">Review / approval status: </dt><dd className="inline">{STATUS_LABEL[doc.reviewStatus] ?? doc.reviewStatus}</dd></div>
                <div><dt className="inline font-semibold text-[var(--dim)]">Revision: </dt><dd className="inline">{orNotRecorded(doc.revision)}</dd></div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Package — workflow step 11 (Sections 9/10 close-out)             */
/* ------------------------------------------------------------------ */

const PACKAGE_STAGES = ["architectural", "structural", "services", "model", "costs", "package"];

function blockerFix(blocker: string): string {
  const b = blocker.toLowerCase();
  if (b.includes("critical") || b.includes("issue")) return "Fix: resolve the open issues in the Coordination panel.";
  if (b.includes("approv")) return "Fix: record the missing professional approval in the Governance panel.";
  if (b.includes("document") || b.includes("drawing") || b.includes("boq")) return "Fix: add or approve the missing documents in the Documentation panel.";
  if (b.includes("rate") || b.includes("cost")) return "Fix: resolve the unrated BOQ lines in Build → BOQ, then review costs.";
  return "Fix: resolve this in the relevant panel above.";
}

export function R2cPackagePanel({ projectId, onChanged }: R2cPanelProps) {
  const { data, loading, error, refresh } = useR2cEngine(projectId);
  const [summary, setSummary] = useState<R2cPackageSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [approverName, setApproverName] = useState("");
  const [approverRole, setApproverRole] = useState("");
  const [packageNote, setPackageNote] = useState("");
  const [packageError, setPackageError] = useState("");
  const [prepared, setPrepared] = useState(false);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    setSummaryError("");
    try {
      setSummary(await r2c.r2cPackageSummary({ projectId }));
    } catch (e) {
      setSummaryError(errMsg(e, "Couldn't load the package summary."));
    } finally {
      setSummaryLoading(false);
    }
  }, [projectId]);

  useEffect(() => { void loadSummary(); }, [loadSummary]);

  const approvals = data?.approvals ?? [];
  const documents = data?.documents ?? [];
  const approvedStages = new Set(approvals.filter((a) => a.decision === "approved").map((a) => a.stage));
  const stagesCovered = PACKAGE_STAGES.every((s) => approvedStages.has(s));
  const latestRevision = documents.length > 0
    ? documents.map((d) => d.revision).filter(Boolean).sort().at(-1) ?? "Not recorded"
    : "Not recorded";

  const preparePackage = async () => {
    setPackageError("");
    setPackageNote("");
    setPrepared(false);
    if (!summary?.ready) {
      // Re-check first; the button's job is to re-check the summary.
      setPreparing(true);
      await loadSummary();
      await refresh();
      setPreparing(false);
      return;
    }
    if (!approverName.trim()) { setPackageError("Approver name is required — a package cannot be prepared anonymously."); return; }
    if (!approverRole.trim()) { setPackageError("Approver role is required."); return; }
    setPreparing(true);
    try {
      await r2c.r2cRecordApproval({
        projectId, stage: "package", approverName: approverName.trim(), approverRole: approverRole.trim(),
        decision: "approved",
        note: `Documentation package prepared on ${todayLabel()}. ${stagesCovered ? "Approvals cover every stage." : "PRELIMINARY — subject to professional approval."}`,
      });
      setPrepared(true);
      setPackageNote("Package prepared and recorded in the approval ledger.");
      setApproverName(""); setApproverRole("");
      await loadSummary();
      await refresh();
      onChanged();
    } catch (e) {
      setPackageError(errMsg(e, "Couldn't record the package preparation."));
    } finally {
      setPreparing(false);
    }
  };

  return (
    <Panel id="r2c-package" title="Documentation package"
      sub="Workflow step 11. Close-out: everything the project has produced, checked against what a package needs before it leaves the office.">
      <LoadingLine loading={loading} error={error} />
      {summaryLoading ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Checking package readiness…</p>
      ) : summaryError ? (
        <ErrorLine error={summaryError} />
      ) : summary && (
        <div className="mt-3">
          <Stats items={[
            ["Documents total", String(summary.documentsTotal)],
            ["Approved", String(summary.approved)],
            ["In review", String(summary.inReview)],
            ["Draft", String(summary.draft)],
            ["Open issues", String(summary.openIssues)],
            ["Open critical issues", String(summary.openCriticalIssues)],
          ]} />
          <p className="mt-3 text-base font-bold">
            Package ready:{" "}
            <span className={summary.ready ? "text-[var(--success)]" : "text-[var(--danger)]"}>
              {summary.ready ? "Yes" : "No"}
            </span>
          </p>
          {!summary.ready && (
            <div className="mt-2">
              <p className="text-sm font-semibold">Blockers — what is stopping this package:</p>
              {summary.blockers.length === 0 ? (
                <p className="mt-1 text-sm text-[var(--dim)]">No blockers listed, but the package is not ready — check the counts above.</p>
              ) : (
                <ul className="mt-1 space-y-2">
                  {summary.blockers.map((b) => (
                    <li key={b} className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-3 py-2.5">
                      <span className="block text-sm font-semibold leading-tight">{b}</span>
                      <span className="mt-0.5 block text-[13px] text-[var(--dim)]">{blockerFix(b)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      <div className="mt-4 space-y-2">
        <button type="button" onClick={() => void preparePackage()} disabled={preparing || summaryLoading} className={primaryBtn}>
          {preparing ? "Checking…" : "Prepare documentation package"}
        </button>
        <p className="text-[13px] leading-relaxed text-[var(--dim)]">This re-checks the package summary first. It never claims the package is approved for construction.</p>
        {summary?.ready && (
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Prepared by — name (required)">
              <input {...FIELDS.r2cRecordApproval.approverName} value={approverName} onChange={(e) => setApproverName(e.target.value)} placeholder="Full name" className={inputCls} />
            </Field>
            <Field label="Prepared by — role (required)">
              <input {...FIELDS.r2cRecordApproval.approverRole} value={approverRole} onChange={(e) => setApproverRole(e.target.value)} placeholder="e.g. Project architect" className={inputCls} />
            </Field>
          </div>
        )}
        {packageNote && <p className="text-sm text-[var(--success)]">{packageNote}</p>}
        <ErrorLine error={packageError} />
      </div>

      {summary?.ready && prepared && (
        <div className="mt-4 rounded-md border border-[var(--border-strong)] bg-[var(--surface-3)] px-4 py-3.5">
          <h4 className="text-base font-bold">Documentation package — summary</h4>
          <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm leading-relaxed sm:grid-cols-2">
            <div><dt className="inline font-semibold text-[var(--dim)]">Project: </dt><dd className="inline">Project #{projectId}</dd></div>
            <div><dt className="inline font-semibold text-[var(--dim)]">Building type: </dt><dd className="inline">Not recorded</dd></div>
            <div><dt className="inline font-semibold text-[var(--dim)]">Documents: </dt><dd className="inline">{summary.documentsTotal} total — {summary.approved} approved, {summary.inReview} in review, {summary.draft} draft</dd></div>
            <div><dt className="inline font-semibold text-[var(--dim)]">Approvals recorded: </dt><dd className="inline">{approvals.length}</dd></div>
            <div><dt className="inline font-semibold text-[var(--dim)]">Latest revision: </dt><dd className="inline">{latestRevision}</dd></div>
            <div><dt className="inline font-semibold text-[var(--dim)]">Prepared: </dt><dd className="inline">{todayLabel()}</dd></div>
          </dl>
          <p className="mt-2.5 rounded-md border border-[color-mix(in_srgb,var(--amber)_55%,transparent)] bg-[color-mix(in_srgb,var(--amber)_8%,transparent)] px-3 py-2 text-sm font-semibold leading-relaxed">
            {stagesCovered
              ? "Approvals cover every stage (architectural, structural, services, model, costs, package)."
              : "PRELIMINARY — subject to professional approval. Approvals do not yet cover every stage."}
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">This package is not approved for construction. AI preliminary design is never approved construction documentation.</p>
        </div>
      )}
    </Panel>
  );
}
