/**
 * Master Directive Phase 6 — Intelligence and Ecosystem Integration,
 * surfaced inside Studio where the designing happens:
 *
 *  (a) AI-assisted design alternatives — eight parametric directions
 *      generated from the brief/model/site/BOQ and evaluated against
 *      brief, budget, light and cost, sources and confidence shown;
 *  (b) model intelligence as a visible layer — why a change matters,
 *      in plain words, with the Building Intelligence Graph trail;
 *  (c) design validation as a checklist with professional review gates;
 *  (d) engineering coordination status from Engineering's own record
 *      (clash, preliminary structural, checks, issues) — surfaced,
 *      not duplicated;
 *  (e) cost awareness live while designing — a running BOQ delta that
 *      moves as changes are previewed, proposed, approved and applied.
 *
 * The change preview is the acceptance core: pick a window, change its
 * width, and its cost / drawing / schedule effects show here BEFORE
 * anything is confirmed. Previewing changes nothing; sending for
 * approval creates a proposal a named person decides; applying never
 * edits an approved budget or an issued drawing silently.
 */
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import type { Detail } from "./analysis";
import { money } from "./data";
import type { Element } from "./tools";
import {
  Empty, ErrorLine, FIELDS, Field, Panel, ProgressBar, errMsg,
  ghostBtn, inputCls, primaryBtn,
} from "./ui";
import { jumpTo } from "./DivisionChrome";
import { ProposalReviewers } from "./ChangeImpact";

type Intel = ApiResponse<typeof api, "getStudioIntelligence">;
type Alternative = Intel["alternatives"][number];
type SimReport = ApiResponse<typeof api, "simulateElementChange">;
type Focus = "balanced" | "budget" | "light" | "brief";

const signed = (currency: string, n: number) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${money(currency, Math.abs(n))}`;
const fmtWhen = (d: string | null | undefined) => {
  if (!d) return "—";
  const dt = new Date(d);
  return Number.isNaN(dt.getTime()) ? "—"
    : dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

const GATE_CLS: Record<string, string> = {
  pass: "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]",
  attention: "bg-[color-mix(in_srgb,var(--amber)_16%,transparent)] text-[var(--warning-text)]",
  blocked: "bg-[color-mix(in_srgb,var(--danger)_13%,transparent)] text-[var(--danger)]",
  not_started: "bg-[var(--surface-3)] text-[var(--dim)]",
};
const GATE_LABEL: Record<string, string> = {
  pass: "Pass", attention: "Needs attention",
  blocked: "Blocked", not_started: "Not started",
};

const ELEMENT_FIELDS: [string, string][] = [
  ["widthM", "Width (m)"], ["heightM", "Height (m)"],
  ["material", "Material"], ["quantity", "Quantity"],
  ["thicknessMm", "Thickness (mm)"], ["lengthM", "Length (m)"],
  ["depthM", "Depth (m)"], ["spec", "Specification"],
];
const ROOM_FIELDS: [string, string][] = [
  ["width", "Width (m)"], ["length", "Length (m)"],
  ["wallThicknessMm", "Wall thickness (mm)"], ["heightM", "Ceiling height (m)"],
  ["finish", "Floor finish"],
];

export function StudioIntelligencePanel({ data, elements, invalidate, goTab }: {
  data: Detail; elements: Element[]; invalidate: () => void;
  goTab: (t: string) => void;
}) {
  const p = data.project!;
  const qc = useQueryClient();
  const [focus, setFocus] = useState<Focus>("balanced");
  const [generated, setGenerated] = useState<{
    focus: Focus; basis: string[]; alternatives: Alternative[];
  } | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const intel = useQuery({
    queryKey: ["studio-intelligence", p.id],
    queryFn: () => api.getStudioIntelligence({ projectId: p.id, focus: "balanced" }),
  });
  const d = intel.data;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["studio-intelligence", p.id] });
    qc.invalidateQueries({ queryKey: ["workflow", p.id] });
    qc.invalidateQueries({ queryKey: ["tools", p.id] });
    invalidate();
  };
  const fail = (fallback: string) => (e: unknown) => {
    setError(errMsg(e, fallback)); setDone("");
  };
  const succeed = (msg: string) => () => {
    setDone(msg); setError(""); refresh();
  };

  /* ---- (a) Alternatives ---- */
  const generate = useMutation({
    mutationFn: () => api.generateDesignAlternatives({ projectId: p.id, focus }),
    onSuccess: (r) => {
      setGenerated({ focus: r.focus, basis: r.basis, alternatives: r.alternatives });
      setDone(`Eight alternatives generated and ranked for ${r.focus === "balanced" ? "a balanced brief, light and cost" : r.focus} — every figure names its source, and unpriced stays unpriced.`);
      setError("");
    },
    onError: fail("Alternatives couldn't be generated."),
  });
  const saveConcept = useMutation({
    mutationFn: (a: Alternative) => api.addDesignConcept({
      projectId: p.id,
      name: a.name, form: a.form, style: a.style,
      arrangement: a.arrangement, roof: a.roof, windows: a.windows,
      elevations: a.elevations, finishes: a.finishes,
      notes: `Generated in Studio intelligence (${generated?.focus ?? "balanced"} focus). ` +
        `Scores — brief ${a.scores.brief ?? "not scored"}, light ${a.scores.light ?? "not scored"}, cost ${a.scores.cost ?? "not scored"}, total ${a.scores.total || "not scored"}. ` +
        `Confidence ${a.confidence}. Sources: ${a.sources.join("; ") || "none on record yet"}. ` +
        (a.costEstimate != null
          ? `Comparison estimate ${money(p.currency, a.costEstimate)} from the recorded cost basis — not a quotation.`
          : "Unpriced — no recorded cost basis yet."),
    }),
    onSuccess: (_r, a) => succeed(
      `"${a.name}" saved as a design concept — compare and select it in the workflow concepts below. Nothing in the model changed.`)(),
    onError: fail("That alternative couldn't be saved as a concept."),
  });
  const alternatives = generated?.alternatives ?? d?.alternatives ?? [];
  const basis = generated?.basis ?? d?.basis ?? [];

  /* ---- Change preview (acceptance core) ---- */
  const windows = useMemo(
    () => elements.filter((e) => /window/i.test(e.elementType)), [elements]);
  const [targetKind, setTargetKind] = useState<"element" | "room">("element");
  const [elementId, setElementId] = useState<number | null>(null);
  const [roomId, setRoomId] = useState<number | null>(null);
  const [field, setField] = useState("widthM");
  const [toValue, setToValue] = useState("");
  const [report, setReport] = useState<SimReport | null>(null);
  const [requestedFrom, setRequestedFrom] = useState("");
  const [approverName, setApproverName] = useState("");
  const chosenElement = elements.find((e) => e.id === elementId)
    ?? windows[0] ?? elements[0] ?? null;
  const chosenRoom = data.rooms.find((r) => r.id === roomId) ?? data.rooms[0] ?? null;
  const currentValue = targetKind === "element"
    ? (chosenElement
        ? String((chosenElement as unknown as Record<string, unknown>)[field] ?? "")
        : "")
    : (chosenRoom
        ? String((chosenRoom as unknown as Record<string, unknown>)[field] ?? "")
        : "");
  const preview = useMutation({
    mutationFn: () => api.simulateElementChange({
      projectId: p.id, targetKind,
      targetId: targetKind === "element" ? chosenElement!.id : chosenRoom!.id,
      field, fromValue: "", toValue: toValue.trim(),
    }),
    onSuccess: (r) => {
      setReport(r); setError("");
      setDone("Preview only — nothing has changed. Read the cost, drawing and schedule effects, then send it for a named person's approval if you want it.");
    },
    onError: fail("That change couldn't be previewed."),
  });
  const propose = useMutation({
    mutationFn: () => api.proposeChange({
      projectId: p.id,
      title: report?.title ?? "Design change",
      description: "",
      targetKind,
      targetId: targetKind === "element" ? chosenElement!.id : chosenRoom!.id,
      targetLabel: report?.targetLabel ?? "",
      field, fromValue: "", toValue: toValue.trim(), unit: report?.unit ?? "",
      impactSummary: "[]", costImpact: null, daysImpact: null,
      requestedFrom: requestedFrom.trim(),
    }),
    onSuccess: () => {
      setReport(null); setToValue("");
      succeed("Change sent for approval with its full impact report attached. The model, approved budget and issued drawings have not moved — a named person decides below.")();
    },
    onError: fail("That change couldn't be sent for approval."),
  });
  const decide = useMutation({
    mutationFn: (v: { id: number; decision: "approved" | "rejected" | "applied" }) =>
      api.decideChangeProposal({
        id: v.id, decision: v.decision,
        decidedBy: approverName.trim(), decisionNotes: "",
      }),
    onSuccess: (r) => succeed(r.note)(),
    onError: fail("That decision couldn't be recorded."),
  });
  const resolveImpact = useMutation({
    mutationFn: (id: number) => api.resolveImpactItem({
      id, state: "approved", decidedBy: approverName.trim(), decisionNote: "",
    }),
    onSuccess: () => succeed("Review closed by a named person — it stays on the Graph trail permanently.")(),
    onError: fail("That review couldn't be closed."),
  });
  const runValidation = useMutation({
    mutationFn: () => api.runValidation({ projectId: p.id }),
    onSuccess: (r) => succeed(
      `Validation run: ${r.findings.filter((x) => x.severity === "error").length} errors, ${r.findings.filter((x) => x.severity === "warning").length} warnings. Software check only — not professional or regulatory approval.`)(),
    onError: fail("Validation couldn't run."),
  });
  const runClash = useMutation({
    mutationFn: () => api.runSolidClash({ projectId: p.id }),
    onSuccess: (r) => succeed(
      `Clash check run: ${r.solidsChecked} solids, ${r.clashesFound} clashes, ${r.openingsFound} openings needing lintel details. Full findings live in Engineering.`)(),
    onError: fail("The clash check couldn't run."),
  });

  const previewDelta = report?.costImpact ?? null;
  const projected = d
    ? d.cost.total + d.cost.pendingDelta + d.cost.approvedDelta + (previewDelta ?? 0)
    : null;
  const sectionOf = (prefix: string) =>
    report?.sections.find((s) => s.area.startsWith(prefix)) ?? null;

  return (
    <Panel id="studio-intelligence"
      title="Intelligence — alternatives, change effects & live cost"
      sub="Phase 6 in Studio: generate and compare design alternatives against brief, budget, light and cost; preview any change's cost, drawing and schedule effects before confirming; watch the running BOQ delta; and see validation gates, engineering status and the Graph trail without leaving the design. No invented regulations, calculations, specifications or prices — and approved information is never silently rewritten.">
      {error && <ErrorLine error={error} />}
      {done && (
        <p role="status" className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3 py-2 text-sm font-medium">
          {done}
        </p>
      )}
      {intel.isPending && <p className="mt-3 text-sm text-[var(--dim)]">Reading the project record…</p>}
      {intel.isError && (
        <div className="mt-3">
          <ErrorLine error={errMsg(intel.error, "Studio intelligence couldn't read the project record.")} />
          <button type="button" className={`${ghostBtn} mt-2`} onClick={() => intel.refetch()}>
            Try again
          </button>
        </div>
      )}

      {d && (
        <div className="mt-4 space-y-6">
          {/* ---- (e) Live cost awareness + running BOQ delta ---- */}
          <section aria-label="Live cost awareness">
            <h4 className="text-sm font-bold">Cost while you design — running BOQ delta</h4>
            <dl className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] lg:grid-cols-4">
              {([
                ["BOQ on record", money(p.currency, d.cost.total),
                  `${d.cost.priced} of ${d.cost.lines} lines priced · ${d.cost.sourced} sourced${d.cost.perM2 ? ` · ${money(p.currency, d.cost.perM2)}/m²` : ""}`],
                ["Budget headroom", d.cost.headroom != null ? signed(p.currency, d.cost.headroom) : "No budget recorded",
                  d.budget != null ? `Against ${money(p.currency, d.budget)}` : "Save a budget in Requirements"],
                ["Running change delta",
                  signed(p.currency, d.cost.pendingDelta + d.cost.approvedDelta + (previewDelta ?? 0)),
                  `${d.cost.pendingCount} pending${d.cost.pendingUnpriced ? ` (${d.cost.pendingUnpriced} unpriced)` : ""} · ${d.cost.approvedCount} approved not applied${previewDelta != null ? " · includes your preview" : ""}`],
                ["Projected if all confirmed",
                  projected != null ? money(p.currency, projected) : "—",
                  d.budget != null && projected != null
                    ? projected <= d.budget
                      ? `${money(p.currency, d.budget - projected)} inside budget`
                      : `${money(p.currency, projected - d.budget)} over budget`
                    : "BOQ + pending + approved + preview"],
              ] as [string, string, string][]).map(([k, v, note]) => (
                <div key={k} className="bg-[var(--surface-2)] px-3.5 py-3">
                  <dt className="text-xs font-semibold text-[var(--dim)]">{k}</dt>
                  <dd className="mt-1 break-words text-[17px] font-bold leading-tight">{v}</dd>
                  <dd className="mt-0.5 text-xs leading-snug text-[var(--dim)]">{note}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
              Deltas come only from recorded BOQ rates. An unpriced change shows as unpriced — never as a guessed figure — and the approved budget moves only through a BOQ change proposal the QS approves.
              {d.cost.appliedCount > 0 && <> Already applied through approval: {signed(p.currency, d.cost.appliedDelta)} across {d.cost.appliedCount} change{d.cost.appliedCount === 1 ? "" : "s"}.</>}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={ghostBtn} onClick={() => goTab("build")}>Open BOQ &amp; cost →</button>
              <button type="button" className={ghostBtn} onClick={() => jumpTo("studio-takeoff")}>Quantity takeoff ↓</button>
            </div>
          </section>

          {/* ---- Change preview before confirming ---- */}
          <section aria-label="Preview a change before confirming" className="border-t border-[var(--border)] pt-4">
            <h4 className="text-sm font-bold">Preview a change before you confirm it</h4>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
              Try the window first: widen it and see cost, drawings and programme move — before anything is confirmed.
              Previewing changes nothing. Sending for approval attaches the full impact report for a named person.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Change a">
                <select aria-label="Change a component or a room" value={targetKind}
                  onChange={(e) => {
                    const kind = e.target.value as "element" | "room";
                    setTargetKind(kind);
                    setField(kind === "element" ? "widthM" : "width");
                    setReport(null);
                  }} className={inputCls}>
                  <option value="element">Component (window, door, wall…)</option>
                  <option value="room">Room / space</option>
                </select>
              </Field>
              {targetKind === "element" ? (
                <Field label="Component">
                  <select aria-label="Component to change" value={chosenElement?.id ?? ""}
                    onChange={(e) => { setElementId(Number(e.target.value)); setReport(null); }}
                    className={inputCls}>
                    {elements.length === 0 && <option value="">No components recorded yet</option>}
                    {elements.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.reference ? `${e.reference} · ` : ""}{e.name} ({e.elementType})
                      </option>
                    ))}
                  </select>
                </Field>
              ) : (
                <Field label="Room">
                  <select aria-label="Room to change" value={chosenRoom?.id ?? ""}
                    onChange={(e) => { setRoomId(Number(e.target.value)); setReport(null); }}
                    className={inputCls}>
                    {data.rooms.length === 0 && <option value="">No rooms modelled yet</option>}
                    {data.rooms.map((r) => (
                      <option key={r.id} value={r.id}>{r.name} ({r.kind})</option>
                    ))}
                  </select>
                </Field>
              )}
              <Field label="Property">
                <select aria-label="Property to change" value={field}
                  onChange={(e) => { setField(e.target.value); setReport(null); }}
                  className={inputCls}>
                  {(targetKind === "element" ? ELEMENT_FIELDS : ROOM_FIELDS)
                    .map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
              </Field>
              <Field label={`New value${currentValue ? ` (now ${currentValue})` : " (not recorded yet)"}`}>
                <input aria-label="New value" value={toValue}
                  onChange={(e) => setToValue(e.target.value)}
                  className={inputCls} {...FIELDS.simulateElementChange.toValue}
                  placeholder={field === "material" || field === "finish" || field === "spec"
                    ? "New material / finish" : "e.g. 2.4"} />
              </Field>
            </div>
            {targetKind === "element" && chosenElement && /window|door/i.test(chosenElement.elementType)
              && (field === "widthM" || field === "heightM") && currentValue && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {([-0.3, -0.15, 0.15, 0.3] as const).map((step) => (
                  <button key={step} type="button" className={ghostBtn}
                    onClick={() => setToValue(String(Math.round((Number(currentValue) + step) * 100) / 100))}>
                    {step > 0 ? `+${step * 1000} mm` : `${step * 1000} mm`}
                  </button>
                ))}
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <button type="button" className={primaryBtn}
                disabled={preview.isPending || !toValue.trim()
                  || (targetKind === "element" ? !chosenElement : !chosenRoom)}
                onClick={() => preview.mutate()}>
                {preview.isPending ? "Working out the effects…" : "Preview effects before confirming"}
              </button>
              {report && (
                <>
                  <Field label="Request approval from (named person)">
                    <input value={requestedFrom} onChange={(e) => setRequestedFrom(e.target.value)}
                      className={inputCls} {...FIELDS.proposeChange.requestedFrom}
                      placeholder="e.g. Adaeze Okafor" />
                  </Field>
                  <button type="button" className={ghostBtn} disabled={propose.isPending}
                    onClick={() => propose.mutate()}>
                    {propose.isPending ? "Sending…" : "Send for approval"}
                  </button>
                  <button type="button" className={ghostBtn}
                    onClick={() => { setReport(null); setToValue(""); }}>
                    Discard preview
                  </button>
                </>
              )}
            </div>
            {(targetKind === "element" && elements.length === 0) && (
              <Empty title="No components to change yet">
                Add windows, doors and walls from the component library below — then preview a change here before confirming it.
              </Empty>
            )}
            {report && (
              <div className="mt-4 rounded-md border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] px-3.5 py-3">
                <p className="text-sm font-bold">{report.title}</p>
                <p className="mt-0.5 text-xs text-[var(--dim)]">
                  Preview only — the model has not changed. Cost, drawing and schedule effects first:
                </p>
                <div className="mt-3 grid gap-2 md:grid-cols-3">
                  {([
                    ["Cost effect", report.costImpact != null
                      ? signed(report.currency, report.costImpact) : "Unpriced — no recorded rate",
                      sectionOf("Cost")],
                    ["Drawing effect", sectionOf("Documentation")?.state === "needs_review"
                      ? "Live drawings flagged" : "No issued drawing affected",
                      sectionOf("Documentation")],
                    ["Schedule effect", sectionOf("Programme")?.state === "needs_review"
                      ? "Programme phases to re-check" : "No scoped phase affected",
                      sectionOf("Programme")],
                  ] as [string, string, SimReport["sections"][number] | null][]).map(([label, headline, section]) => (
                    <div key={label} className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
                      <p className="text-xs font-semibold text-[var(--dim)]">{label}</p>
                      <p className="mt-0.5 break-words text-base font-bold leading-tight">{headline}</p>
                      {section?.lines.map((line, i) => (
                        <p key={i} className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{line}</p>
                      ))}
                    </div>
                  ))}
                </div>
                <div className="mt-3 space-y-1.5">
                  {report.sections
                    .filter((s) => !/^(Cost|Documentation|Programme)/.test(s.area))
                    .map((s) => (
                      <details key={s.area} className="rounded-md border border-[var(--border)] px-3 py-2">
                        <summary className="cursor-pointer text-sm font-semibold">
                          {s.area}{" "}
                          <span className="text-xs font-bold text-[var(--dim)]">
                            {s.state === "calculated" ? "· calculated from the record"
                              : s.state === "needs_review" ? "· needs named review"
                              : "· unknown until recorded"}
                          </span>
                        </summary>
                        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-[var(--dim)]">
                          {s.lines.map((line, i) => <li key={i}>{line}</li>)}
                        </ul>
                      </details>
                    ))}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                  Assumptions: {report.assumptions.join(" ")}
                </p>
              </div>
            )}

            {/* Proposals awaiting a named decision */}
            {d.proposals.length > 0 && (
              <div className="mt-4">
                <h5 className="text-sm font-bold">Change proposals — named decisions</h5>
                <div className="mt-2 max-w-sm">
                  <Field label="Your name (the person deciding / reviewing)">
                    <input value={approverName} onChange={(e) => setApproverName(e.target.value)}
                      className={inputCls} {...FIELDS.decideChangeProposal.decidedBy}
                      placeholder="e.g. Fatai Ogianalu" />
                  </Field>
                </div>
                <ul className="mt-2 space-y-2">
                  {d.proposals.map((c) => (
                    <li key={c.id} className="rounded-md border border-[var(--border)] px-3 py-2.5">
                      <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-bold">{c.title}</span>
                        <span className="text-xs font-bold text-[var(--dim)]">{c.status.toUpperCase()}</span>
                        <span className="text-sm font-semibold">
                          {c.costImpact != null ? signed(p.currency, c.costImpact) : "Unpriced"}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs text-[var(--dim)]">
                        Proposed by {c.proposedBy || "—"}{c.requestedFrom ? ` · approval requested from ${c.requestedFrom}` : ""}
                        {c.decidedBy ? ` · decided by ${c.decidedBy}` : ""} · {fmtWhen(c.createdAt)}
                      </span>
                      {/* Phase 6 — the named reviewers from Studio,
                          Engineering and Build sit on the proposal,
                          read from the impact trail. */}
                      <ProposalReviewers projectId={p.id} proposalId={c.id} goTab={goTab} />
                      {(c.status === "pending" || c.status === "approved") && (
                        <span className="mt-2 flex flex-wrap gap-1.5">
                          {c.status === "pending" && (
                            <button type="button" className={ghostBtn}
                              disabled={decide.isPending || !approverName.trim()}
                              onClick={() => decide.mutate({ id: c.id, decision: "approved" })}>
                              Approve
                            </button>
                          )}
                          <button type="button" className={primaryBtn}
                            disabled={decide.isPending || !approverName.trim()}
                            onClick={() => decide.mutate({ id: c.id, decision: "applied" })}>
                            Approve &amp; apply to model
                          </button>
                          {c.status === "pending" && (
                            <button type="button" className={ghostBtn}
                              disabled={decide.isPending || !approverName.trim()}
                              onClick={() => decide.mutate({ id: c.id, decision: "rejected" })}>
                              Reject
                            </button>
                          )}
                          {!approverName.trim() && (
                            <span className="self-center text-xs text-[var(--dim)]">Name the person deciding first.</span>
                          )}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* ---- (a) Design alternatives ---- */}
          <section aria-label="Design alternatives" className="border-t border-[var(--border)] pt-4">
            <h4 className="text-sm font-bold">Design alternatives — generated, evaluated, compared</h4>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
              Eight directions beyond the usual three concepts, generated from your brief, model, site and BOQ —
              scored on brief fit, light and cost, with sources and confidence on every card.
              Saving one makes it a named concept for the client to choose; it never replaces the model by itself.
            </p>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <Field label="Rank alternatives by">
                <select aria-label="Rank alternatives by" value={focus}
                  onChange={(e) => setFocus(e.target.value as Focus)} className={inputCls}>
                  <option value="balanced">Balanced — brief, light &amp; cost</option>
                  <option value="budget">Budget first</option>
                  <option value="light">Light first</option>
                  <option value="brief">Brief fit first</option>
                </select>
              </Field>
              <button type="button" className={primaryBtn} disabled={generate.isPending}
                onClick={() => generate.mutate()}>
                {generate.isPending ? "Generating & evaluating…" : "Generate alternatives"}
              </button>
              <button type="button" className={ghostBtn} onClick={() => jumpTo("workflow-concepts")}>
                Saved concepts ↓
              </button>
              <button type="button" className={ghostBtn} onClick={() => jumpTo("workflow-brief")}>
                Requirements ↓
              </button>
            </div>
            <details className="mt-3 rounded-md border border-[var(--border)] px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold">
                What these alternatives are based on — sources &amp; gaps
              </summary>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-[var(--dim)]">
                {basis.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            </details>
            <ul className="mt-3 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {alternatives.map((a, rank) => (
                <li key={a.key}
                  className={`rounded-md border px-3.5 py-3 ${rank === 0
                    ? "border-[color-mix(in_srgb,var(--accent)_60%,transparent)] bg-[color-mix(in_srgb,var(--accent)_5%,transparent)]"
                    : "border-[var(--border)]"}`}>
                  <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-[var(--surface-3)] font-mono text-base font-bold text-[var(--accent-soft)]">
                      {a.scores.total || "—"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold">#{rank + 1} {a.name}</span>
                      <span className="block text-xs font-semibold text-[var(--dim)]">
                        Confidence {a.confidence}
                        {a.scores.total === 0 ? " · not scored yet — model the brief first" : ""}
                      </span>
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">{a.idea}</p>
                  <dl className="mt-2 space-y-0.5 text-[13px] leading-relaxed">
                    <div><dt className="inline font-semibold text-[var(--dim)]">Area: </dt>
                      <dd className="inline">{a.estGfa != null
                        ? `${a.estGfa.toFixed(0)} m² · footprint ${a.estFootprint?.toFixed(0) ?? "—"} m²${a.coveragePct != null ? ` · ${a.coveragePct.toFixed(0)}% coverage` : ""}${a.envelopeFit === false ? " · exceeds recorded envelope" : a.envelopeFit ? " · fits recorded envelope" : ""}`
                        : "unknown until modelled"}</dd></div>
                    <div><dt className="inline font-semibold text-[var(--dim)]">Glazing: </dt>
                      <dd className="inline">{a.glazedArea != null
                        ? `about ${a.glazedArea.toFixed(1)} m² as scaled from recorded windows`
                        : "no windows recorded yet"}</dd></div>
                    <div><dt className="inline font-semibold text-[var(--dim)]">Cost: </dt>
                      <dd className="inline">{a.costEstimate != null
                        ? <>{money(p.currency, a.costEstimate)} comparison estimate
                            {a.budgetDelta != null && (a.budgetDelta >= 0
                              ? <> · {money(p.currency, a.budgetDelta)} inside budget</>
                              : <> · {money(p.currency, -a.budgetDelta)} over budget</>)}
                          </>
                        : "unpriced — no recorded rate basis yet"}</dd></div>
                  </dl>
                  <div className="mt-2.5 space-y-2">
                    {([
                      ["Brief fit", a.scores.brief],
                      ["Light (proxy)", a.scores.light],
                      ["Cost", a.scores.cost],
                    ] as [string, number | null][]).map(([label, score]) => (
                      <div key={label}>
                        <p className="flex justify-between text-xs font-semibold text-[var(--dim)]">
                          <span>{label}</span>
                          <span>{score != null ? `${score}/100` : "not scored"}</span>
                        </p>
                        <ProgressBar pct={score ?? 0} label={`${label} ${score ?? "not scored"}`} />
                      </div>
                    ))}
                  </div>
                  <details className="mt-2.5">
                    <summary className="cursor-pointer text-[13px] font-semibold text-[var(--accent-soft)]">
                      Sources, assumptions, trade-offs &amp; gates
                    </summary>
                    <div className="mt-1.5 space-y-2 text-[13px] leading-relaxed text-[var(--dim)]">
                      <p><span className="font-semibold text-[var(--text)]">Form:</span> {a.form}. {a.arrangement}.</p>
                      <p><span className="font-semibold text-[var(--text)]">Roof &amp; windows:</span> {a.roof}. {a.windows}.</p>
                      <p><span className="font-semibold text-[var(--text)]">Sources:</span>{" "}
                        {a.sources.length ? a.sources.join("; ") : "none on record yet — save requirements, site and a priced BOQ to raise confidence."}</p>
                      <div>
                        <p className="font-semibold text-[var(--text)]">Assumptions</p>
                        <ul className="list-disc pl-5">
                          {a.assumptions.map((x, i) => <li key={i}>{x}</li>)}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold text-[var(--text)]">Trade-offs</p>
                        <ul className="list-disc pl-5">
                          {a.tradeoffs.map((x, i) => <li key={i}>{x}</li>)}
                        </ul>
                      </div>
                      <div>
                        <p className="font-semibold text-[var(--text)]">Professional gates before this direction is chosen</p>
                        <ul className="list-disc pl-5">
                          {a.gates.map((x, i) => <li key={i}>{x}</li>)}
                        </ul>
                      </div>
                    </div>
                  </details>
                  <button type="button" className={`${ghostBtn} mt-3 w-full`}
                    disabled={saveConcept.isPending}
                    onClick={() => saveConcept.mutate(a)}>
                    Save “{a.name}” as a concept
                  </button>
                </li>
              ))}
            </ul>
            {d.savedConcepts.length > 0 && (
              <div className="mt-4">
                <h5 className="text-sm font-bold">Saved concepts on record ({d.savedConcepts.length})</h5>
                <ul className="mt-2 space-y-1.5">
                  {d.savedConcepts.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-baseline gap-x-2 rounded-md border border-[var(--border)] px-3 py-2 text-sm">
                      <span className="font-bold">{c.name}</span>
                      <span className="text-xs font-bold text-[var(--dim)]">
                        {c.status.replace("_", " ").toUpperCase()}
                        {c.decidedBy ? ` · by ${c.decidedBy}` : ""}
                      </span>
                      <span className="text-xs text-[var(--dim)]">
                        {c.completeness}% described{c.summary ? ` · ${c.summary}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-1.5 text-xs text-[var(--dim)]">
                  Select, reject or request changes on a saved concept in the workflow panel below — with a named person deciding.
                </p>
              </div>
            )}
          </section>

          {/* ---- (c) Validation checklist + gates ---- */}
          <section aria-label="Design validation checklist" className="border-t border-[var(--border)] pt-4">
            <h4 className="text-sm font-bold">Design validation — checklist &amp; professional gates</h4>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
              Software state on each line; the named professional gate that must still happen beside it.
              A green line never signs anything off.
              {d.validation
                ? <> Latest validation run {fmtWhen(d.validation.runAt)}: {d.validation.errors} errors, {d.validation.warnings} warnings.</>
                : <> No validation run yet.</>}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={primaryBtn} disabled={runValidation.isPending}
                onClick={() => runValidation.mutate()}>
                {runValidation.isPending ? "Checking…" : "Run validation"}
              </button>
              <button type="button" className={ghostBtn} onClick={() => jumpTo("workflow-validation")}>
                Full findings ↓
              </button>
            </div>
            {d.validation && d.validation.topFindings.length > 0 && (
              <ul className="mt-2 space-y-1">
                {d.validation.topFindings.map((x, i) => (
                  <li key={i} className="text-[13px] leading-relaxed text-[var(--dim)]">
                    <span className="font-bold text-[var(--text)]">{x.severity.toUpperCase()} · {x.area}:</span> {x.message}
                  </li>
                ))}
              </ul>
            )}
            <ul className="mt-3 grid gap-2 lg:grid-cols-2">
              {d.gates.map((g) => (
                <li key={g.id} className="rounded-md border border-[var(--border)] px-3 py-2.5">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-bold ${GATE_CLS[g.state]}`}>
                      {GATE_LABEL[g.state]}
                    </span>
                    <span className="font-bold">{g.label}</span>
                  </span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">{g.detail}</span>
                  {g.nextStep && (
                    <span className="mt-1 block text-[13px] leading-relaxed"><span className="font-bold text-[var(--text)]">Next step:</span> {g.nextStep}</span>
                  )}
                  <span className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--dim)]">Gate: {g.ownerRole}</span>
                    <button type="button" className={ghostBtn}
                      onClick={() => (g.tab === "studio" ? jumpTo("workflow-validation") : goTab(g.tab))}>
                      {g.tab === "studio" ? "Open in Studio ↓"
                        : g.tab === "system" ? "Open Impact & Graph →"
                        : `Open ${g.tab[0]!.toUpperCase()}${g.tab.slice(1)} →`}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* ---- (d) Engineering coordination, surfaced ---- */}
          <section aria-label="Engineering coordination status" className="border-t border-[var(--border)] pt-4">
            <h4 className="text-sm font-bold">Engineering coordination — status from Engineering</h4>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
              The same record Engineering reads, shown where you design. Preliminary analysis is never certified engineering.
            </p>
            <dl className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] lg:grid-cols-4">
              {([
                ["3D clash check", d.engineering.clash
                  ? `${d.engineering.clash.clashes} clashes · ${d.engineering.clash.openings} openings`
                  : "Not run yet",
                  d.engineering.clash
                    ? `${d.engineering.clash.solids} solids · ${fmtWhen(d.engineering.clash.runAt)}`
                    : "Run it here or in Engineering"],
                ["Structural (preliminary)", d.engineering.structural.runs
                  ? `${d.engineering.structural.runs} run${d.engineering.structural.runs === 1 ? "" : "s"} · ${d.engineering.structural.checked} checked`
                  : "No runs yet",
                  d.engineering.structural.latestTitle
                    ? `${d.engineering.structural.latestTitle} · ${d.engineering.structural.latestStatus}${d.engineering.structural.latestCheckedBy ? ` by ${d.engineering.structural.latestCheckedBy}` : ""}`
                    : "Named checker required"],
                ["Engineering checks",
                  `${d.engineering.checks.pass} pass · ${d.engineering.checks.fail} fail · ${d.engineering.checks.pending} pending`,
                  d.engineering.checks.failedTitles.length
                    ? `Failed: ${d.engineering.checks.failedTitles.join("; ")}`
                    : `${d.engineering.calcSheets} calc sheets (${d.engineering.draftCalcs} unchecked)`],
                ["Coordination issues",
                  `${d.engineering.issues.open} open · ${d.engineering.issues.high} high`,
                  "A named engineer closes these"],
              ] as [string, string, string][]).map(([k, v, note]) => (
                <div key={k} className="bg-[var(--surface-2)] px-3.5 py-3">
                  <dt className="text-xs font-semibold text-[var(--dim)]">{k}</dt>
                  <dd className="mt-1 break-words text-[15px] font-bold leading-tight">{v}</dd>
                  <dd className="mt-0.5 text-xs leading-snug text-[var(--dim)]">{note}</dd>
                </div>
              ))}
            </dl>
            {d.engineering.clash?.coverageNote && (
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
                Clash coverage: {d.engineering.clash.coverageNote}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className={ghostBtn} disabled={runClash.isPending}
                onClick={() => runClash.mutate()}>
                {runClash.isPending ? "Checking solids…" : "Run clash check now"}
              </button>
              <button type="button" className={ghostBtn} onClick={() => goTab("engineering")}>
                Open Engineering →
              </button>
            </div>
          </section>

          {/* ---- (b) Why it matters — Graph trail ---- */}
          <section aria-label="Building Intelligence Graph trail" className="border-t border-[var(--border)] pt-4">
            <h4 className="text-sm font-bold">Why a change matters — Building Intelligence Graph trail</h4>
            {d.graphTrail.length > 0 && (
              <p className="mt-1 text-[13px] font-semibold leading-relaxed">One window got wider. Nothing has changed yet — each area below must be checked by its named person first.</p>
            )}
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
              Every material change writes here in plain words: what already updated by itself,
              and what still waits for a named person's review. {d.pendingImpacts} review{d.pendingImpacts === 1 ? "" : "s"} open.
            </p>
            {d.graphTrail.length === 0 ? (
              <Empty title="No changes on the trail yet">
                Change a window, a wall or a room and the trail appears here — what changed, why it matters, and who must review what.
              </Empty>
            ) : (
              <ul className="mt-3 space-y-2">
                {d.graphTrail.map((e) => (
                  <li key={e.id} className="rounded-md border border-[var(--border)] px-3 py-2.5">
                    <span className="font-bold">{e.title}</span>
                    {e.detail && (
                      <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--dim)]">{e.detail}</span>
                    )}
                    <span className="mt-0.5 block text-xs text-[var(--dim)]">
                      {e.origin} · {e.actor ? `by ${e.actor} · ` : ""}{fmtWhen(e.createdAt)}
                    </span>
                    {e.items.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {e.items.map((i) => (
                          <li key={i.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px] leading-relaxed">
                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              i.state === "needs_review" ? GATE_CLS.attention
                              : i.state === "approved" || i.state === "updated" ? GATE_CLS.pass
                              : GATE_CLS.not_started}`}>
                              {i.state === "needs_review" ? "Needs review"
                                : i.state === "updated" ? "Updated automatically"
                                : i.state === "approved" ? `Reviewed${i.decidedBy ? ` by ${i.decidedBy}` : ""}`
                                : "Not applicable"}
                            </span>
                            <span className="min-w-0 basis-full sm:basis-auto"><span className="font-semibold">{i.area}:</span>{" "}
                              <span className="text-[var(--dim)]">{i.effect}</span>
                              {i.state === "needs_review" && (
                                <span className="text-[var(--dim)]">
                                  {" "}Gate: {i.requiredRole}{i.suggestedOwner ? ` (${i.suggestedOwner})` : ""}.
                                </span>
                              )}
                            </span>
                            {i.state === "needs_review" && (
                              <button type="button" className={ghostBtn}
                                disabled={resolveImpact.isPending || !approverName.trim()}
                                title={approverName.trim() ? undefined : "Name the person reviewing first"}
                                onClick={() => resolveImpact.mutate(i.id)}>
                                Mark reviewed
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {d.pendingImpacts > 0 && d.proposals.length === 0 && (
              <div className="mt-2 max-w-sm">
                <Field label="Your name (the person reviewing)">
                  <input value={approverName} onChange={(e) => setApproverName(e.target.value)}
                    className={inputCls} {...FIELDS.decideChangeProposal.decidedBy}
                    placeholder="e.g. Fatai Ogianalu" />
                </Field>
              </div>
            )}
            {d.pendingImpacts > 0 && !approverName.trim() && (
              <p className="mt-1.5 text-xs text-[var(--dim)]">
                To close a review, name the person reviewing{d.proposals.length > 0 ? " in the change-proposals box above" : ""} — reviews close by name, never anonymously.
              </p>
            )}
            <button type="button" className={`${ghostBtn} mt-3`} onClick={() => goTab("system")}>
              Open full Impact &amp; Graph →
            </button>
          </section>

          {/* ---- Site / construction / twin connections ---- */}
          <section aria-label="Site, construction and twin connections" className="border-t border-[var(--border)] pt-4">
            <h4 className="text-sm font-bold">Connected — site, construction &amp; digital twin</h4>
            <div className="mt-2 grid gap-2 md:grid-cols-3">
              <div className="rounded-md border border-[var(--border)] px-3 py-2.5">
                <p className="font-bold">Site analysis</p>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                  {d.connections.site.present
                    ? <>{d.connections.site.plot} plot
                        {d.connections.site.orientation ? ` · orientation ${d.connections.site.orientation}` : ""}
                        {d.connections.site.zoning ? ` · ${d.connections.site.zoning}` : ""}
                        <br />Flood risk {d.connections.site.floodRisk} · soil {d.connections.site.soil || "not recorded"}
                        <br />Confidence {d.connections.site.confidence}
                        {d.connections.site.sourceName
                          ? ` · source ${d.connections.site.sourceName}${d.connections.site.sourceDate ? `, ${d.connections.site.sourceDate}` : ""}`
                          : " · no source recorded"}
                        {d.connections.site.constraints && <><br />Constraints: {d.connections.site.constraints}</>}
                      </>
                    : "No site record yet — plot, setbacks, orientation and constraints govern the design."}
                </p>
                <button type="button" className={`${ghostBtn} mt-2`} onClick={() => goTab("site")}>
                  Open Site →
                </button>
              </div>
              <div className="rounded-md border border-[var(--border)] px-3 py-2.5">
                <p className="font-bold">Construction</p>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                  {d.connections.construction.scheduleItems} programme items
                  ({d.connections.construction.scheduleScoped} scoped to rooms) ·{" "}
                  {d.connections.construction.procurementItems} procurement items
                  ({d.connections.construction.orderedOrBeyond} ordered or beyond) ·{" "}
                  {d.connections.construction.fieldRecords} field records ·{" "}
                  {d.connections.construction.liveRevisions} live drawing revisions.
                  Design changes flag programme, orders and drawings for named review.
                </p>
                <button type="button" className={`${ghostBtn} mt-2`} onClick={() => goTab("build")}>
                  Open Build →
                </button>
              </div>
              <div className="rounded-md border border-[var(--border)] px-3 py-2.5">
                <p className="font-bold">Digital twin</p>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                  {d.connections.twin.assets} assets registered ·{" "}
                  {d.connections.twin.maintenance} maintenance records ·{" "}
                  handover {d.connections.twin.handoverTotal - d.connections.twin.handoverPending}
                  /{d.connections.twin.handoverTotal} complete.
                  The twin inherits the approved as-built record — updates come from approved changes, never silently.
                </p>
                <button type="button" className={`${ghostBtn} mt-2`} onClick={() => goTab("twin")}>
                  Open Twin →
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </Panel>
  );
}
