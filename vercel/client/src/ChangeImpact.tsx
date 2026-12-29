/**
 * Phase 6 (Restructuring Directive) — Shared Intelligence and Workflow
 * Integration, surfaced where the change happens.
 *
 * The Change Impact Engine itself (simulateElementChange / proposeChange /
 * decideChangeProposal / the six impact-trail reviews) already existed
 * server-side and was reachable only from Studio (StudioIntelligencePanel),
 * Connected (its own ChangeImpact panel) and the collapsed Shared
 * Intelligence strip. Engineering and Build — the divisions that must
 * review a change — had no way in. This file is the one shared surface:
 *
 *  - ImpactReport: the full simulated impact report attached to a
 *    proposal (sections from the server re-simulation, never client
 *    text), collapsible.
 *  - ProposalReviewers: the named reviewers for one proposal, read
 *    from the impact trail (getProjectSystem, joined by entityId):
 *    Studio, Engineering, Build, Connect and Twin — required role,
 *    named suggested owner where the team records one, and the named
 *    person who decided, when resolved. Each row opens its division.
 *  - ChangeImpactPanel: simulate + propose + decide, division-neutral,
 *    rendered in Engineering and Build (and reachable from Studio's
 *    own panel). Nothing here changes the model, the approved budget
 *    or an issued drawing — a proposal waits for a named approver.
 *
 * FIELD_OPTIONS / kindOf intentionally mirror Connected.tsx's copy
 * (same server-accepted fields, same classification): importing them
 * from Connected would make Connected and this file import each other,
 * since Connected imports ImpactReport / ProposalReviewers from here.
 * Keep the two lists in step when the server accepts a new field.
 */
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import type { Detail } from "./analysis";
import { divisionById, money } from "./data";
import { useTools } from "./tools";
import {
  Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn,
} from "./ui";
import { useProjectSystem } from "./System";

type SimReport = ApiResponse<typeof api, "simulateElementChange">;
type SystemImpact = ApiResponse<typeof api, "getProjectSystem">["impacts"][number];

/* ---- Field list per component kind (shared with Connected) ---- */

export const FIELD_OPTIONS: Record<string, { field: string; label: string; unit: string }[]> = {
  Wall: [
    { field: "thicknessMm", label: "Thickness", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
    { field: "fireRating", label: "Fire rating", unit: "" },
  ],
  Slab: [
    { field: "thicknessMm", label: "Thickness", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
  ],
  Column: [
    { field: "thicknessMm", label: "Section size", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
  ],
  Beam: [
    { field: "thicknessMm", label: "Section depth", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
  ],
  Foundation: [
    { field: "thicknessMm", label: "Thickness", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
  ],
  Roof: [
    { field: "thicknessMm", label: "Build-up thickness", unit: "mm" },
    { field: "material", label: "Material", unit: "" },
  ],
  Door: [
    { field: "widthM", label: "Width", unit: "m" },
    { field: "heightM", label: "Height", unit: "m" },
    { field: "material", label: "Material / door set", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
    { field: "fireRating", label: "Fire rating", unit: "" },
  ],
  Window: [
    { field: "widthM", label: "Width", unit: "m" },
    { field: "heightM", label: "Height", unit: "m" },
    { field: "material", label: "Material / glazing", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
  ],
  Service: [
    { field: "quantity", label: "Quantity / count", unit: "" },
    { field: "material", label: "Material / equipment", unit: "" },
    { field: "spec", label: "Specification", unit: "" },
  ],
  Circulation: [
    { field: "widthM", label: "Width", unit: "m" },
    { field: "material", label: "Material", unit: "" },
    { field: "quantity", label: "Quantity", unit: "" },
  ],
  Element: [
    { field: "quantity", label: "Quantity", unit: "" },
    { field: "material", label: "Material", unit: "" },
    { field: "thicknessMm", label: "Thickness", unit: "mm" },
    { field: "lengthM", label: "Length", unit: "m" },
    { field: "heightM", label: "Height", unit: "m" },
  ],
  Space: [
    { field: "width", label: "Width", unit: "m" },
    { field: "length", label: "Length", unit: "m" },
    { field: "wallThicknessMm", label: "Wall thickness", unit: "mm" },
    { field: "heightM", label: "Clear height", unit: "m" },
    { field: "finish", label: "Floor finish", unit: "" },
  ],
};

export function kindOf(elementType: string, discipline: string): string {
  const t = elementType.toLowerCase();
  if (/wall|partition/.test(t)) return "Wall";
  if (/door/.test(t)) return "Door";
  if (/window|glazing|curtain/.test(t)) return "Window";
  if (/slab|floor plate|deck/.test(t)) return "Slab";
  if (/column|pier/.test(t)) return "Column";
  if (/beam/.test(t)) return "Beam";
  if (/stair|ramp|lift|escalator/.test(t)) return "Circulation";
  if (/foundation|footing|pile|raft/.test(t)) return "Foundation";
  if (/roof/.test(t)) return "Roof";
  if (["Electrical", "Mechanical", "Plumbing", "Fire"].includes(discipline)) return "Service";
  return "Element";
}

const REVIEW_ORDER = ["studio", "engineering", "build", "connect", "twin"];

export function parseImpactSections(impactSummary: string): SimReport["sections"] {
  try {
    const v: unknown = JSON.parse(impactSummary);
    return Array.isArray(v) ? (v as SimReport["sections"]) : [];
  } catch {
    return [];
  }
}

/** The full simulated impact report attached to a proposal, collapsible. */
export function ImpactReport({ impactSummary }: { impactSummary: string }) {
  const [show, setShow] = useState(false);
  const sections = parseImpactSections(impactSummary);
  if (sections.length === 0) return null;
  return (
    <>
      <button type="button" onClick={() => setShow(!show)}
        className="mt-2 min-h-8 font-mono text-[11px] font-bold tracking-wide text-[var(--accent-soft)]">
        {show ? "Hide impact report" : `View impact report (${sections.length} areas)`}
      </button>
      {show && (
        <div className="mt-2 grid items-start gap-2 lg:grid-cols-2">
          {sections.map((s) => (
            <article key={s.area} className="rounded-md bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] px-3.5 py-2.5">
              <h5 className="text-[13px] font-bold">
                {s.area}{" "}
                <span className="text-xs font-bold text-[var(--dim)]">
                  {s.state === "calculated" ? "· calculated from the record"
                    : s.state === "needs_review" ? "· needs named review"
                    : "· unknown until recorded"}
                </span>
              </h5>
              <ul className="mt-1 space-y-1">
                {s.lines.map((line) => (
                  <li key={line} className="text-[13px] leading-relaxed text-[var(--dim)]">{line}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      )}
    </>
  );
}

const REVIEW_STATE: Record<string, { label: string; cls: string }> = {
  needs_review: { label: "Needs review", cls: "bg-[color-mix(in_srgb,var(--amber)_16%,transparent)] text-[var(--warning-text)]" },
  approved: { label: "Reviewed", cls: "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]" },
  updated: { label: "Updated automatically", cls: "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]" },
  not_applicable: { label: "Not applicable", cls: "bg-[var(--surface-3)] text-[var(--dim)]" },
};

/**
 * The named reviewers for one change proposal, from the impact trail:
 * the six reviews proposeChange records (Studio, Engineering, Build ×2,
 * Connect, Twin), each with its required role, the named person holding
 * it where the team records one, and the named decider once resolved.
 * A proposal's approver (requestedFrom / decidedBy) is shown where the
 * proposal itself is rendered; this strip is the per-division reviewers.
 */
export function ProposalReviewers({ projectId, proposalId, goTab }: {
  projectId: number; proposalId: number; goTab: (t: string) => void;
}) {
  const system = useProjectSystem(projectId);
  if (system.isPending) return null;
  const event: SystemImpact | undefined = system.data?.impacts.find(
    (e) => e.entityType === "change-proposal" && e.entityId === proposalId);
  if (!event) {
    return (
      <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
        No impact-trail reviews recorded for this proposal yet — open{" "}
        <button type="button" onClick={() => goTab("system")} className="font-bold text-[var(--accent-soft)]">
          Impact &amp; Graph
        </button>{" "}
        to see the trail.
      </p>
    );
  }
  const items = [...event.items].sort(
    (a, b) => REVIEW_ORDER.indexOf(a.division) - REVIEW_ORDER.indexOf(b.division));
  return (
    <div className="mt-2.5">
      <p className="text-xs font-semibold text-[var(--dim)]">
        NAMED REVIEWERS · {items.filter((i) => i.state === "needs_review").length} STILL TO REVIEW
      </p>
      <ul className="mt-1.5 space-y-1.5">
        {items.map((item) => {
          const state = REVIEW_STATE[item.state] ?? REVIEW_STATE.needs_review!;
          return (
            <li key={item.id}>
              <button type="button" onClick={() => goTab(item.division)}
                className="flex w-full flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-md border border-[var(--border)] px-3 py-2 text-left hover:border-[var(--accent)]">
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${state.cls}`}>
                  {item.state === "approved" && item.decidedBy
                    ? `Reviewed by ${item.decidedBy}` : state.label}
                </span>
                <span className="min-w-0 flex-1 text-[13px] font-semibold leading-snug">
                  {divisionById(item.division).name} — {item.area}
                </span>
                <span className="text-xs text-[var(--dim)]">
                  {item.state === "needs_review"
                    ? `Gate: ${item.requiredRole}${item.suggestedOwner ? ` — ${item.suggestedOwner}` : " — name the reviewer"}`
                    : item.decidedBy ? `Decided by ${item.decidedBy}` : item.requiredRole}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * Division-neutral change-impact panel: simulate a change to a recorded
 * component or room, see its full impact report, send it for a named
 * person's approval, and decide proposals with their reviewers beside
 * them. Rendered in Engineering and Build; Studio has its own panel
 * (StudioIntelligencePanel) and Connected has the full register.
 */
export function ChangeImpactPanel({ id, data, invalidate, goTab }: {
  id: string; data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const qc = useQueryClient();
  const tools = useTools(p.id);
  const elements = tools.data?.elements ?? [];
  const system = useProjectSystem(p.id);
  const proposals = useMemo(() => {
    const list = system.data?.changeProposals ?? [];
    return [...list].sort((a, b) =>
      (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1)
      || b.id - a.id).slice(0, 8);
  }, [system.data]);
  const [target, setTarget] = useState("");
  const [field, setField] = useState("widthM");
  const [toValue, setToValue] = useState("");
  const [report, setReport] = useState<SimReport | null>(null);
  const [requestedFrom, setRequestedFrom] = useState("");
  const [daysImpact, setDaysImpact] = useState("");
  const [decidedBy, setDecidedBy] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["system", p.id] });
    qc.invalidateQueries({ queryKey: ["shared-intelligence", p.id] });
    qc.invalidateQueries({ queryKey: ["connected", p.id] });
    qc.invalidateQueries({ queryKey: ["studio-intelligence", p.id] });
    invalidate();
  };

  const [targetKind, targetIdRaw] = target.split(":");
  const targetId = Number(targetIdRaw);
  const element = targetKind === "element" ? elements.find((e) => e.id === targetId) : undefined;
  const room = targetKind === "room" ? data.rooms.find((r) => r.id === targetId) : undefined;
  const kind = element ? kindOf(element.elementType, element.discipline) : "Space";
  const options = FIELD_OPTIONS[kind] ?? FIELD_OPTIONS.Element!;
  const option = options.find((o) => o.field === field) ?? options[0]!;
  const currentValue = useMemo(() => {
    const source = (element ?? room) as unknown as Record<string, unknown> | undefined;
    const v = source?.[field];
    return v == null ? "" : String(v);
  }, [element, room, field]);

  const pickTarget = (value: string) => {
    setTarget(value); setReport(null); setError(""); setDone("");
    const [k, idRaw] = value.split(":");
    const id = Number(idRaw);
    const el = k === "element" ? elements.find((e) => e.id === id) : undefined;
    const kd = el ? kindOf(el.elementType, el.discipline) : "Space";
    const first = (FIELD_OPTIONS[kd] ?? FIELD_OPTIONS.Element!)[0]!;
    setField(first.field); setToValue("");
  };
  const pickField = (f: string) => { setField(f); setReport(null); setToValue(""); };

  const simulate = useMutation({
    mutationFn: () => api.simulateElementChange({
      projectId: p.id, targetKind: targetKind as "element" | "room",
      targetId, field, fromValue: "", toValue: toValue.trim(),
    }),
    onSuccess: (r) => { setReport(r); setError(""); setDone("Preview only — nothing has changed."); },
    onError: (e) => setError(errMsg(e, "That change couldn't be previewed.")),
  });
  const propose = useMutation({
    mutationFn: () => api.proposeChange({
      projectId: p.id, title: report!.title,
      description: report!.sections.map((s) => `${s.area}: ${s.lines.join(" ")}`).join("\n").slice(0, 4000),
      targetKind: targetKind as "element" | "room", targetId,
      targetLabel: report!.targetLabel, field, fromValue: "", toValue: toValue.trim(),
      unit: report!.unit, impactSummary: "[]", costImpact: null,
      daysImpact: daysImpact.trim() ? Number(daysImpact) : null,
      requestedFrom: requestedFrom.trim(),
    }),
    onSuccess: () => {
      setReport(null); setToValue(""); setRequestedFrom(""); setDaysImpact("");
      setDone("Change sent for approval with its full impact report attached. The model, approved budget and issued drawings have not moved — a named person decides below.");
      setError(""); refresh();
    },
    onError: (e) => setError(errMsg(e, "That change couldn't be sent for approval.")),
  });
  const decide = useMutation({
    mutationFn: (v: { id: number; decision: "approved" | "rejected" | "applied" }) =>
      api.decideChangeProposal({
        id: v.id, decision: v.decision,
        decidedBy: decidedBy.trim(), decisionNotes: decisionNote.trim(),
      }),
    onSuccess: (r) => { setDone(r.note); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That decision couldn't be recorded.")),
  });

  return (
    <Panel id={id} title="Design change impact — simulate, propose, review"
      sub="A change proposed here is simulated against the recorded model first — cost from recorded BOQ rates only, drawings, programme and performance — then waits for a named approver, with Studio, Engineering and Build each holding a named review. Previewing changes nothing; approving never rewrites approved information silently.">
      {error && <ErrorLine error={error} />}
      {done && (
        <p role="status" className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3 py-2 text-sm font-medium">
          {done}
        </p>
      )}
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Change a">
          <select aria-label="Change a component or a room" value={target}
            onChange={(e) => pickTarget(e.target.value)} className={inputCls}>
            <option value="">Pick a component or room…</option>
            <optgroup label="Components">
              {elements.map((e) => (
                <option key={e.id} value={`element:${e.id}`}>
                  {e.reference ? `${e.reference} · ` : ""}{e.name} ({e.elementType})
                </option>
              ))}
            </optgroup>
            <optgroup label="Rooms / spaces">
              {data.rooms.map((r) => (
                <option key={r.id} value={`room:${r.id}`}>{r.name} ({r.kind})</option>
              ))}
            </optgroup>
          </select>
        </Field>
        <Field label="Property">
          <select aria-label="Property to change" value={field}
            onChange={(e) => pickField(e.target.value)} className={inputCls}>
            {options.map((o) => <option key={o.field} value={o.field}>{o.label}{o.unit ? ` (${o.unit})` : ""}</option>)}
          </select>
        </Field>
        <Field label={`New value${currentValue ? ` (now ${currentValue}${option.unit ? ` ${option.unit}` : ""})` : " (not recorded yet)"}`}>
          <input aria-label="New value" value={toValue} onChange={(e) => setToValue(e.target.value)}
            className={inputCls} {...FIELDS.simulateElementChange.toValue}
            placeholder={field === "material" || field === "finish" || field === "spec" ? "New material / finish" : "e.g. 2.4"} />
        </Field>
        <div className="flex items-end">
          <button type="button" className={primaryBtn}
            disabled={simulate.isPending || !toValue.trim() || !target}
            onClick={() => simulate.mutate()}>
            {simulate.isPending ? "Working out the effects…" : "Preview effects"}
          </button>
        </div>
      </div>
      {elements.length === 0 && data.rooms.length === 0 && (
        <Empty title="Nothing to change yet">
          Model the project in Studio first — components and rooms appear here, and any change can be previewed before it is proposed.
        </Empty>
      )}
      {report && (
        <div className="mt-4 rounded-md border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] px-3.5 py-3">
          <p className="text-sm font-bold">{report.title}</p>
          <p className="mt-0.5 text-[13px] text-[var(--dim)]">
            Preview only — the model has not changed.{" "}
            {report.costImpact != null
              ? `Cost effect ${money(p.currency, report.costImpact)} from recorded rates.`
              : "Cost effect unpriced — no recorded rate prices this change."}
          </p>
          <ImpactReport impactSummary={JSON.stringify(report.sections)} />
          <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
            Assumptions: {report.assumptions.join(" ")}
          </p>
          <div className="mt-3 grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_140px_auto]">
            <Field label="Request approval from (named person)">
              <input value={requestedFrom} onChange={(e) => setRequestedFrom(e.target.value)}
                className={inputCls} {...FIELDS.proposeChange.requestedFrom}
                placeholder="e.g. Adaeze Okafor" />
            </Field>
            <Field label="Days impact (if known)">
              <input value={daysImpact} onChange={(e) => setDaysImpact(e.target.value)}
                inputMode="numeric" className={inputCls} {...FIELDS.proposeChange.daysImpact} placeholder="—" />
            </Field>
            <button type="button" className={primaryBtn} disabled={propose.isPending}
              onClick={() => propose.mutate()}>
              {propose.isPending ? "Sending…" : "Send for approval"}
            </button>
          </div>
        </div>
      )}

      <div className="mt-5">
        <h4 className="text-sm font-bold">
          Change proposals — named decisions · {proposals.filter((c) => c.status === "pending").length} pending
        </h4>
        {system.isPending ? (
          <p className="mt-1 text-sm text-[var(--dim)]">Reading the change register…</p>
        ) : proposals.length === 0 ? (
          <p className="mt-1 text-sm text-[var(--dim)]">
            No change proposals yet. Preview a change above and send it for approval — it lands here
            with its impact report and its named reviewers, waiting for a named approver.
          </p>
        ) : (
          <>
            <div className="mt-2 grid max-w-2xl gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <Field label="Your name (the person deciding)">
                <input value={decidedBy} onChange={(e) => setDecidedBy(e.target.value)}
                  className={inputCls} {...FIELDS.decideChangeProposal.decidedBy}
                  placeholder="e.g. Fatai Ogianalu" />
              </Field>
              <Field label="Decision note (optional)">
                <input value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)}
                  className={inputCls} {...FIELDS.decideChangeProposal.decisionNotes}
                  placeholder="Why, and any conditions" />
              </Field>
            </div>
            <ul className="mt-2 space-y-2.5">
              {proposals.map((c) => (
                <li key={c.id} className="rounded-md border border-[var(--border)] px-3.5 py-3">
                  <p className="font-bold leading-snug">{c.title}</p>
                  <p className="mt-0.5 font-mono text-[11px] tracking-wide text-[var(--dim)]">
                    {c.status.toUpperCase()} · PROPOSED BY {(c.proposedBy || "—").toUpperCase()}
                    {c.requestedFrom ? ` · WAITING ON ${c.requestedFrom.toUpperCase()}` : ""}
                    {c.costImpact != null ? ` · ${money(p.currency, c.costImpact)}` : " · UNPRICED"}
                    {c.decidedBy ? ` · DECIDED BY ${c.decidedBy.toUpperCase()}` : ""}
                  </p>
                  <ImpactReport impactSummary={c.impactSummary} />
                  <ProposalReviewers projectId={p.id} proposalId={c.id} goTab={goTab} />
                  {(c.status === "pending" || c.status === "approved") && (
                    <span className="mt-2.5 flex flex-wrap gap-1.5">
                      {c.status === "pending" && (
                        <button type="button" className={ghostBtn}
                          disabled={decide.isPending || !decidedBy.trim()}
                          onClick={() => decide.mutate({ id: c.id, decision: "approved" })}>
                          Approve
                        </button>
                      )}
                      <button type="button" className={primaryBtn}
                        disabled={decide.isPending || !decidedBy.trim()}
                        onClick={() => decide.mutate({ id: c.id, decision: "applied" })}>
                        Approve &amp; apply to model
                      </button>
                      {c.status === "pending" && (
                        <button type="button" className={ghostBtn}
                          disabled={decide.isPending || !decidedBy.trim()}
                          onClick={() => decide.mutate({ id: c.id, decision: "rejected" })}>
                          Reject
                        </button>
                      )}
                      {!decidedBy.trim() && (
                        <span className="self-center text-xs text-[var(--dim)]">Name the person deciding first.</span>
                      )}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
        <button type="button" onClick={() => goTab("system")} className="mt-2 min-h-9 font-mono text-xs font-bold text-[var(--accent)]">
          Open the full impact trail in Impact &amp; Graph →
        </button>
      </div>
    </Panel>
  );
}
