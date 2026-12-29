/**
 * Global Phase 2 — Shared Intelligence Foundation.
 *
 * One panel, four shared capabilities, reading the one project record:
 *  1. Building Intelligence Engine — land-to-operation lifecycle evidence
 *     and what each of the seven divisions reads from the same record.
 *  2. Design-to-Cost — the priced BOQ, and priced comparison options
 *     from recorded rates only. Unpriced options stay unpriced.
 *  3. Change Impact Engine — the staircase-move report, and the change
 *     proposals awaiting a named approver. Nothing is applied silently.
 *  4. AI Project Director — a complete update, or what to address first,
 *     computed from the record. Not a chatbot; every line cites facts.
 *
 * The public flagship list (five or seven) is NOT decided yet, so this
 * panel builds the capabilities and does not publish a flagship list.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { divisionById, money } from "./data";
import { ErrorLine, FIELDS, Panel, errMsg, ghostBtn, inputCls, labelCls, primaryBtn } from "./ui";
import { ImpactReport, ProposalReviewers } from "./ChangeImpact";

export type SharedIntelligence = ApiResponse<typeof api, "getSharedIntelligence">;
type StairReport = ApiResponse<typeof api, "simulateStaircaseMove">;
type BriefingResult = ApiResponse<typeof api, "generateDirectorBriefing">;

export function useSharedIntelligence(projectId: number | null) {
  return useQuery({
    queryKey: ["shared-intelligence", projectId],
    queryFn: () => api.getSharedIntelligence({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

function useSharedInvalidate(projectId: number, invalidate?: () => void) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["shared-intelligence", projectId] });
    qc.invalidateQueries({ queryKey: ["system", projectId] });
    qc.invalidateQueries({ queryKey: ["connected", projectId] });
    invalidate?.();
  };
}

const KIND_LABELS: Record<string, string> = {
  original: "Original (priced BOQ as it stands)",
  lower_cost_material: "Lower-cost material",
  alternative_structure: "Alternative structure",
  different_facade: "Different façade",
  different_finishes: "Different finishes",
  other: "Other option",
};

const STAGE_DOT: Record<string, string> = {
  done: "bg-[var(--success)]",
  in_progress: "bg-[var(--amber)]",
  not_started: "border border-[var(--border-strong)]",
};

/** Compact strip every division shows: the same four engines, one record. */
export function FoundationStrip({ projectId, goTab }: {
  projectId: number; goTab: (t: string) => void;
}) {
  const shared = useSharedIntelligence(projectId);
  const d = shared.data;
  if (shared.isPending)
    return (
      <section className="app-panel px-4 py-3" aria-label="Shared Intelligence Foundation">
        <p className="text-sm text-[var(--dim)]">Reading the shared intelligence record…</p>
      </section>
    );
  if (shared.isError || !d)
    return (
      <section className="app-panel px-4 py-3" aria-label="Shared Intelligence Foundation">
        <p className="text-sm text-[var(--dim)]">The shared intelligence read didn&apos;t load — open Intelligence to retry.</p>
      </section>
    );
  const doneStages = d.lifecycle.filter((s) => s.status === "done").length;
  const pendingProposals = d.changeProposals.filter((c) => c.status === "pending").length;
  const top = d.topPriorities[0];
  const c = d.designToCost;
  return (
    <section className="app-panel px-4 py-3" aria-label="Shared Intelligence Foundation — one record, four engines">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="text-xs font-semibold text-[var(--accent-soft)]">SHARED INTELLIGENCE</span>
        <button type="button" onClick={() => goTab("intelligence")} className="min-h-9 text-sm font-semibold hover:text-[var(--text)]">
          {c.lines
            ? `${money(c.currency, c.total)} priced${c.budget != null ? ` · ${c.variance != null && c.variance >= 0 ? `${money(c.currency, c.variance)} headroom` : `${money(c.currency, Math.abs(c.variance ?? 0))} over budget`}` : ""}${c.partial ? " · partial — unpriced lines" : ""}`
            : "Nothing priced yet"}
        </button>
        <button type="button" onClick={() => goTab("intelligence")} className="min-h-9 text-sm text-[var(--dim)] hover:text-[var(--text)]">
          {doneStages} / 14 stages done
        </button>
        {pendingProposals > 0 && (
          <button type="button" onClick={() => goTab("intelligence")} className="min-h-9 text-sm font-semibold text-[var(--amber)] hover:text-[var(--text)]">
            {pendingProposals} change{pendingProposals === 1 ? "" : "s"} awaiting approval
          </button>
        )}
        {top && (
          <button type="button" onClick={() => goTab("intelligence")} className="min-h-9 min-w-0 text-left text-sm text-[var(--dim)] hover:text-[var(--text)]">
            First: <span className="font-semibold text-[var(--text)]">{top.title}</span>
          </button>
        )}
        <button type="button" onClick={() => goTab("intelligence")} className="app-tool ml-auto">
          Open Intelligence →
        </button>
      </div>
    </section>
  );
}

export function SharedIntelligencePanel({ projectId, invalidate, goTab }: {
  projectId: number; invalidate: () => void; goTab: (t: string) => void;
}) {
  const shared = useSharedIntelligence(projectId);
  const refresh = useSharedInvalidate(projectId, invalidate);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [briefing, setBriefing] = useState<BriefingResult | null>(null);
  const [stair, setStair] = useState<StairReport | null>(null);
  const [decidedBy, setDecidedBy] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [addedTasks, setAddedTasks] = useState<Set<string>>(new Set());
  // Cost option form
  const [optName, setOptName] = useState("");
  const [optKind, setOptKind] = useState("lower_cost_material");
  const [optBoqId, setOptBoqId] = useState("");
  const [optRate, setOptRate] = useState("");
  const [optSource, setOptSource] = useState("");
  const [optSourceDate, setOptSourceDate] = useState("");
  const [optTradeoffs, setOptTradeoffs] = useState("");

  const fail = (e: unknown, fallback: string) => setError(errMsg(e, fallback));

  const briefingMut = useMutation({
    mutationFn: (kind: "complete_update" | "priorities") =>
      api.generateDirectorBriefing({ projectId, kind }),
    onSuccess: (r) => { setBriefing(r); setError(""); setNotice(""); },
    onError: (e) => fail(e, "The briefing couldn't be generated. Try again."),
    onSettled: refresh,
  });
  const stairMut = useMutation({
    mutationFn: () => api.simulateStaircaseMove({ projectId }),
    onSuccess: (r) => { setStair(r); setError(""); setNotice(""); },
    onError: (e) => fail(e, "The staircase report couldn't be computed. Try again."),
  });
  const saveProposal = useMutation({
    mutationFn: () => api.proposeChange({
      projectId,
      title: stair?.title ?? "Move the staircase",
      description: (stair?.sections ?? []).map((s) => `${s.area}: ${s.lines.join(" ")}`).join("\n"),
      targetKind: "manual",
      impactSummary: JSON.stringify(stair?.sections ?? []),
      requestedFrom: decidedBy.trim(),
    }),
    onSuccess: (r) => {
      setNotice(`Saved as change proposal #${r.proposalId} — awaiting a named approver. The model has not been changed.`);
      setError("");
    },
    onError: (e) => fail(e, "The proposal couldn't be saved. Try again."),
    onSettled: refresh,
  });
  const decideProposal = useMutation({
    mutationFn: (v: { id: number; decision: "approved" | "rejected" }) =>
      api.decideChangeProposal({ id: v.id, decision: v.decision, decidedBy: decidedBy.trim(), decisionNotes: decisionNote.trim() }),
    onSuccess: (r) => { setNotice(r.note); setError(""); },
    onError: (e) => fail(e, "The decision couldn't be recorded. Name the person deciding."),
    onSettled: refresh,
  });
  const createOption = useMutation({
    mutationFn: () => api.createCostOption({
      projectId,
      name: optName.trim(),
      kind: optKind as "original" | "lower_cost_material" | "alternative_structure" | "different_facade" | "different_finishes" | "other",
      boqItemId: optBoqId ? Number(optBoqId) : null,
      alternativeRate: optRate.trim() ? Number(optRate) : null,
      alternativeSource: optSource.trim(),
      alternativeSourceDate: optSourceDate.trim() ? optSourceDate.trim() : null,
      tradeoffs: optTradeoffs.trim(),
    }),
    onSuccess: (r) => {
      setNotice(r.note);
      setError("");
      setOptName(""); setOptRate(""); setOptSource(""); setOptSourceDate(""); setOptTradeoffs(""); setOptBoqId("");
    },
    onError: (e) => fail(e, "The cost option couldn't be saved. Check the rate and its source."),
    onSettled: refresh,
  });
  const decideOption = useMutation({
    mutationFn: (v: { id: number; decision: "approved" | "rejected" }) =>
      api.decideCostOption({ id: v.id, decision: v.decision, decidedBy: decidedBy.trim(), decisionNote: decisionNote.trim() }),
    onSuccess: (r) => { setNotice(r.note); setError(""); },
    onError: (e) => fail(e, "The decision couldn't be recorded. Name the person deciding."),
    onSettled: refresh,
  });
  const addTask = useMutation({
    mutationFn: (t: { title: string; division: string }) =>
      api.addTask({ projectId, division: t.division, title: t.title, priority: "high", dueDate: null, assignee: "" }),
    onSuccess: (_r, t) => setAddedTasks((s) => new Set(s).add(t.title)),
    onError: (e) => fail(e, "The task couldn't be added. Try again."),
    onSettled: refresh,
  });

  if (shared.isPending)
    return (
      <section className="app-panel px-5 py-8" role="status">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Shared Intelligence Foundation</p>
        <p className="mt-2 text-lg font-bold tracking-tight">Reading the one project record…</p>
      </section>
    );
  if (shared.isError || !shared.data)
    return (
      <section className="app-panel px-5 py-8">
        <p className="font-bold">The shared intelligence read didn&apos;t load.</p>
        <p className="mt-1 text-sm text-[var(--dim)]">{errMsg(shared.error, "Try again in a moment.")}</p>
        <button type="button" onClick={() => shared.refetch()} className={`${primaryBtn} mt-4`}>Retry</button>
      </section>
    );
  const d = shared.data;
  const c = d.designToCost;

  return (
    <section id="shared-intelligence" className="space-y-3">
      <header className="app-ribbon px-4 py-4">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Global Phase 2 · Shared Intelligence Foundation</p>
        <h2 className="page-title mt-1">One record, four shared engines</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          Building Intelligence Engine, Design-to-Cost, Change Impact Engine and AI Project
          Director — built once as shared technologies, then read by all seven divisions.
          Every figure below comes from this project&apos;s own record. Missing information
          is named, never invented; consequential changes need a named person&apos;s approval.
        </p>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          The public flagship list (five or seven) is not decided yet — this panel builds
          the capabilities; it does not publish a flagship list.
        </p>
      </header>
      {error && <p role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold text-[var(--danger-soft)]">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text)]">{notice}</p>}

      {/* 1 — Building Intelligence Engine */}
      <Panel id="foundation-engine" title="1 · Building Intelligence Engine"
        sub="One project record from land to building operation — no division works on a copy, and a change flags its effects everywhere.">
        <div className="mt-3">
          <p className="text-xs font-semibold text-[var(--dim)]">LAND → OPERATION · {d.lifecycle.filter((s) => s.status === "done").length} / 14 STAGES DONE</p>
          <ol className="mt-2 grid gap-2 sm:grid-cols-2">
            {d.lifecycle.map((s) => (
              <li key={s.stage}>
                <button type="button" onClick={() => goTab(s.tab)} className="flex w-full items-start gap-2.5 rounded-lg border border-[var(--border)] px-3 py-2.5 text-left hover:border-[var(--accent)]">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${STAGE_DOT[s.status]}`} aria-hidden />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold">{String(s.stage + 1).padStart(2, "0")} · {s.name}</span>
                    <span className="block text-[13px] leading-snug text-[var(--dim)]">{s.evidence}{s.blocker ? ` — ${s.blocker}` : ""}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="mt-4">
          <p className="text-xs font-semibold text-[var(--dim)]">WHAT EACH DIVISION READS FROM THE SAME RECORD</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {d.divisions.map((div) => (
              <li key={div.id}>
                <button type="button" onClick={() => goTab(div.tab)} className="flex w-full items-start gap-3 rounded-lg border border-[var(--border)] px-3 py-2.5 text-left hover:border-[var(--accent)]">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{divisionById(div.id).name}</span>
                    <span className="block text-[13px] leading-snug text-[var(--dim)]">{div.reads}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs font-semibold text-[var(--dim)]">
                    {div.records} record{div.records === 1 ? "" : "s"}
                    {div.pending > 0 && <span className="block text-[var(--amber)]">{div.pending} pending</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Panel>

      {/* 2 — Design-to-Cost */}
      <Panel id="foundation-cost" title="2 · Design-to-Cost"
        sub="Priced cost from the model, in local currency, from recorded rates only. A total with unpriced lines is labelled partial — it is never presented as a verified quotation.">
        <dl className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
          <div className="bg-[var(--surface)] px-3.5 py-3">
            <dt className="text-xs font-semibold text-[var(--dim)]">Priced total</dt>
            <dd className="mt-1 text-[17px] font-bold leading-tight">{c.lines ? money(c.currency, c.total) : "No BOQ yet"}</dd>
            <dd className="mt-0.5 text-xs text-[var(--dim)]">{c.lines} BOQ lines{c.partial ? " · partial — unpriced lines" : ""}</dd>
          </div>
          <div className="bg-[var(--surface)] px-3.5 py-3">
            <dt className="text-xs font-semibold text-[var(--dim)]">Budget</dt>
            <dd className="mt-1 text-[17px] font-bold leading-tight">{c.budget != null ? money(c.currency, c.budget) : "Not set"}</dd>
            <dd className="mt-0.5 text-xs text-[var(--dim)]">{c.variance != null ? (c.variance >= 0 ? `${money(c.currency, c.variance)} headroom` : `${money(c.currency, Math.abs(c.variance))} over budget`) : "Set a budget to compare"}</dd>
          </div>
          <div className="bg-[var(--surface)] px-3.5 py-3">
            <dt className="text-xs font-semibold text-[var(--dim)]">Cost per m²</dt>
            <dd className="mt-1 text-[17px] font-bold leading-tight">{c.perM2 != null ? money(c.currency, c.perM2) : "No floor area"}</dd>
            <dd className="mt-0.5 text-xs text-[var(--dim)]">{c.gfa.toFixed(0)} m² modelled</dd>
          </div>
          <div className="bg-[var(--surface)] px-3.5 py-3">
            <dt className="text-xs font-semibold text-[var(--dim)]">Rates to check</dt>
            <dd className="mt-1 text-[17px] font-bold leading-tight">{c.unpricedLines} unpriced · {c.staleRates} stale</dd>
            <dd className="mt-0.5 text-xs text-[var(--dim)]">{c.unknownConfidence} lines with unknown confidence</dd>
          </div>
        </dl>
        {c.bySection.length > 0 && (
          <div className="overflow-x-auto">
          <table className="mt-3 w-full min-w-[480px] text-sm">
            <thead>
              <tr className="text-left text-xs text-[var(--dim)]">
                <th className="py-1.5 pr-2 font-semibold">BOQ section</th>
                <th className="py-1.5 pr-2 font-semibold">Lines</th>
                <th className="py-1.5 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody>
              {c.bySection.map((s) => (
                <tr key={s.section} className="border-t border-[var(--border)]">
                  <td className="py-1.5 pr-2 font-medium">{s.section}{s.unpriced > 0 && <span className="text-[var(--amber)]"> · {s.unpriced} unpriced</span>}</td>
                  <td className="py-1.5 pr-2">{s.lines}</td>
                  <td className="py-1.5 text-right font-semibold">{money(c.currency, s.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
        <div className="mt-4">
          <h4 className="text-sm font-bold">Compare a cost option</h4>
          <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
            Compare the original against a lower-cost material, an alternative structure, a
            different façade or different finishes. One BOQ line is re-priced at a sourced
            rate — the trade-offs are shown, and a cheaper material is never a silent
            downgrade. Approving an option records the decision; the BOQ moves only through
            a BOQ change proposal by the QS.
          </p>
          <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (!createOption.isPending) createOption.mutate(); }}>
            <label className="block sm:col-span-2">
              <span className={labelCls}>Option name</span>
              <input value={optName} onChange={(e) => setOptName(e.target.value)} {...FIELDS.createCostOption.name}
                placeholder="e.g. Lower-cost façade — rendered block instead of stone cladding" className={inputCls} />
            </label>
            <label className="block">
              <span className={labelCls}>Kind</span>
              <select value={optKind} onChange={(e) => setOptKind(e.target.value)} className={inputCls}>
                {Object.entries(KIND_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <label className="block sm:col-span-2">
              <span className={labelCls}>BOQ line to re-price</span>
              <select value={optBoqId} onChange={(e) => setOptBoqId(e.target.value)} className={inputCls}>
                <option value="">No single line — section-level option (stays unpriced until a line is picked)</option>
                {d.boqLines.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.section} — {b.description} ({b.quantity} {b.unit} at {money(c.currency, b.rate)}{b.source ? ` · ${b.source}` : ""})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className={labelCls}>Alternative rate ({c.currency} per unit)</span>
              <input value={optRate} onChange={(e) => setOptRate(e.target.value)} inputMode="decimal" {...FIELDS.createCostOption.alternativeRate}
                placeholder="Leave blank and the option stays unpriced" className={inputCls} />
            </label>
            <label className="block">
              <span className={labelCls}>Source of the alternative rate</span>
              <input value={optSource} onChange={(e) => setOptSource(e.target.value)} {...FIELDS.createCostOption.alternativeSource}
                placeholder="Supplier / quotation / price list — required with a rate" className={inputCls} />
            </label>
            <label className="block">
              <span className={labelCls}>Source date</span>
              <input type="date" value={optSourceDate} onChange={(e) => setOptSourceDate(e.target.value)} className={inputCls} />
            </label>
            <label className="block">
              <span className={labelCls}>Trade-offs — what changes if this option is chosen</span>
              <input value={optTradeoffs} onChange={(e) => setOptTradeoffs(e.target.value)} {...FIELDS.createCostOption.tradeoffs}
                placeholder="Durability, appearance, maintenance, delivery…" className={inputCls} />
            </label>
            <div className="sm:col-span-2">
              <button type="submit" disabled={createOption.isPending} className={primaryBtn}>
                {createOption.isPending ? "Pricing the option…" : "Price and save this option"}
              </button>
            </div>
          </form>
        </div>
        {d.costOptions.length > 0 && (
          <div className="mt-4">
            <h4 className="text-sm font-bold">Cost options on record</h4>
            <ul className="mt-2 space-y-2">
              {d.costOptions.map((o) => (
                <li key={o.id} className="rounded-lg border border-[var(--border)] px-3.5 py-3">
                  <p className="text-sm font-bold">{o.name}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                    {KIND_LABELS[o.kind]} · {o.status}
                    {o.total != null
                      ? ` · ${money(c.currency, o.total)}${o.deltaVsOriginal != null ? ` (${o.deltaVsOriginal < 0 ? "saves" : "adds"} ${money(c.currency, Math.abs(o.deltaVsOriginal))})` : ""}`
                      : " · unpriced — not a quotation"}
                    {o.decidedBy ? ` · decided by ${o.decidedBy}` : ""}
                  </p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">{o.basis}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">Trade-offs: {o.tradeoffs}</p>
                  {o.status === "proposed" && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input aria-label="Who decides this cost option" value={decidedBy} onChange={(e) => setDecidedBy(e.target.value)} {...FIELDS.decideCostOption.decidedBy}
                        placeholder="Decided by (name)" className={`${inputCls} w-44`} />
                      <button type="button" disabled={decideOption.isPending} onClick={() => decideOption.mutate({ id: o.id, decision: "approved" })} className={`${primaryBtn} min-h-10 px-4`}>Approve</button>
                      <button type="button" disabled={decideOption.isPending} onClick={() => decideOption.mutate({ id: o.id, decision: "rejected" })} className={`${ghostBtn} min-h-10 px-4`}>Reject</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Panel>

      {/* 3 — Change Impact Engine */}
      <Panel id="foundation-change" title="3 · Change Impact Engine"
        sub="When something changes, see what it touches — plans, sections, structure, electrical, plumbing, quantities, costs, sequencing and approvals — before anyone is instructed. A report changes nothing; a named person approves.">
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={stairMut.isPending} onClick={() => stairMut.mutate()} className={primaryBtn}>
            {stairMut.isPending ? "Computing the impact…" : "Simulate moving the staircase"}
          </button>
          {stair && (
            <button type="button" disabled={saveProposal.isPending} onClick={() => saveProposal.mutate()} className={ghostBtn}>
              {saveProposal.isPending ? "Saving…" : "Save this report as a change proposal"}
            </button>
          )}
        </div>
        {stair && (
          <div className="mt-3 rounded-lg border border-[var(--border)] px-3.5 py-3">
            <p className="text-sm font-bold">{stair.title}</p>
            <p className="mt-0.5 text-[13px] text-[var(--dim)]">
              {stair.counts.stairElements} staircase element{stair.counts.stairElements === 1 ? "" : "s"} · {stair.counts.groundRooms} ground-floor spaces · {stair.counts.firstRooms} first-floor spaces · {stair.counts.boqLines} BOQ lines priced for the staircase · {stair.counts.liveRevisions} live revisions · {stair.counts.scheduleItems} programme items
            </p>
            <ul className="mt-2 space-y-2">
              {stair.sections.map((s) => (
                <li key={s.area} className="rounded-lg bg-[var(--surface-3)] px-3 py-2.5">
                  <p className="text-sm font-bold">{s.area} <span className="font-semibold text-[var(--dim)]">· {divisionById(s.division).name} · {s.state === "calculated" ? "calculated from the record" : "needs a named review"}</span></p>
                  <ul className="mt-1 space-y-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                    {s.lines.map((l, i) => <li key={i}>• {l}</li>)}
                  </ul>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">{stair.assumptions.join(" ")}</p>
          </div>
        )}
        <div className="mt-4">
          <h4 className="text-sm font-bold">Change proposals on record</h4>
          {d.changeProposals.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--dim)]">No change proposals yet. Simulate a change above, or propose one in Connected — every proposal waits for a named approver.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {d.changeProposals.slice(0, 8).map((cp) => (
                <li key={cp.id} className="rounded-lg border border-[var(--border)] px-3.5 py-3">
                  <p className="text-sm font-bold">{cp.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                    {cp.status}{cp.costImpact != null ? ` · cost impact ${money(c.currency, cp.costImpact)} from recorded rates` : " · cost impact not priceable yet"}
                    {cp.decidedBy ? ` · decided by ${cp.decidedBy}` : ""}
                    {cp.requestedFrom ? ` · waiting on ${cp.requestedFrom}` : ""}
                  </p>
                  {/* Phase 6 — the full impact report and the named
                      reviewers (Studio, Engineering, Build) sit on the
                      proposal itself, not only in Impact & Graph. */}
                  <ImpactReport impactSummary={cp.impactSummary} />
                  <ProposalReviewers projectId={projectId} proposalId={cp.id} goTab={goTab} />
                  {cp.status === "pending" && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <input aria-label="Who decides this change" value={decidedBy} onChange={(e) => setDecidedBy(e.target.value)} {...FIELDS.decideChangeProposal.decidedBy}
                        placeholder="Decided by (name)" className={`${inputCls} w-44`} />
                      <input aria-label="Decision note" value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} {...FIELDS.decideChangeProposal.decisionNotes}
                        placeholder="Decision note (optional)" className={`${inputCls} w-56`} />
                      <button type="button" disabled={decideProposal.isPending} onClick={() => decideProposal.mutate({ id: cp.id, decision: "approved" })} className={`${primaryBtn} min-h-10 px-4`}>Approve</button>
                      <button type="button" disabled={decideProposal.isPending} onClick={() => decideProposal.mutate({ id: cp.id, decision: "rejected" })} className={`${ghostBtn} min-h-10 px-4`}>Reject</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => goTab("connected")} className="mt-2 min-h-9 font-mono text-xs font-bold text-[var(--accent)]">
            Open the full change register in Connected →
          </button>
        </div>
      </Panel>

      {/* 4 — AI Project Director */}
      <Panel id="foundation-director" title="4 · AI Project Director"
        sub="Project-aware coordination, not a chatbot. It reads the whole record and reports stage, design, drawings, reviews, approvals, budget, procurement, construction, risks, deadlines and decisions — then ranks what to address first, with its reasoning.">
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={briefingMut.isPending} onClick={() => briefingMut.mutate("complete_update")} className={primaryBtn}>
            {briefingMut.isPending ? "Reading the record…" : "Give me a complete update"}
          </button>
          <button type="button" disabled={briefingMut.isPending} onClick={() => briefingMut.mutate("priorities")} className={ghostBtn}>
            What should we address first?
          </button>
        </div>
        {briefing && briefing.kind === "complete_update" && (
          <div className="mt-3">
            <p className="text-sm font-bold">{briefing.headline}</p>
            <div className="mt-2 space-y-2">
              {briefing.sections.map((s) => (
                <div key={s.heading} className="rounded-lg border border-[var(--border)] px-3.5 py-3">
                  <p className="text-sm font-bold">{s.heading}</p>
                  <ul className="mt-1 space-y-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                    {s.lines.map((l, i) => <li key={i}>• {l}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}
        {briefing && briefing.kind === "priorities" && (
          <div className="mt-3">
            <p className="text-sm font-bold">{briefing.headline}</p>
            {briefing.priorities.length === 0 ? (
              <p className="mt-1 text-sm text-[var(--dim)]">Nothing on the record needs attention right now.</p>
            ) : (
              <>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">Urgency 90–100 means fix first, before anything else. 70–89 means fix this week. Start at the top and work down.</p>
                <ol className="mt-2 space-y-2">
                  {briefing.priorities.map((pr, i) => (
                  <li key={pr.title} className="rounded-lg border border-[var(--border)] px-3.5 py-3">
                    <p className="text-sm font-bold">{i + 1}. {pr.title} <span className="font-semibold text-[var(--dim)]">· urgency {pr.urgency}</span></p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                      {divisionById(pr.division).name} · {pr.agent} agent · {pr.reason}
                    </p>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">Do this: {pr.action}</p>
                    {pr.dependency && <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">Depends on: {pr.dependency}</p>}
                    <button type="button" disabled={addTask.isPending || addedTasks.has(pr.title)}
                      onClick={() => addTask.mutate({ title: pr.title, division: pr.division })}
                      className="mt-2 min-h-9 font-mono text-xs font-bold text-[var(--accent)] disabled:opacity-50">
                      {addedTasks.has(pr.title) ? "✓ Added as a task" : "Add as a task →"}
                    </button>
                  </li>
                ))}
                </ol>
              </>
            )}
          </div>
        )}
        {d.briefings.length > 0 && (
          <div className="mt-4">
            <h4 className="text-sm font-bold">Director briefings on record</h4>
            <ul className="mt-2 space-y-1.5 text-sm">
              {d.briefings.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2">
                  <span className="font-semibold">{b.title}</span>
                  <span className="text-[var(--dim)]">{b.kind === "complete_update" ? "Complete update" : "Priorities"} · {new Date(b.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{b.generatedBy ? ` · ${b.generatedBy}` : ""}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <ErrorLine error="" />
      </Panel>
    </section>
  );
}
