/**
 * Global Phase 4 — Cost and Construction Intelligence.
 *
 * One panel, in Build, reading the one project record:
 *  1. Design-to-Procurement-to-Construction — a chain per item across
 *     ten stages (Model element → Quantity → Specification → Supplier
 *     search → Quotation → Approval → Purchase order → Delivery →
 *     Installation → Inspection). A stage with no record shows as not
 *     done, never as done; a skipped stage carries its reason; a
 *     specification change marks the quotation and purchase order
 *     affected and lapses an approval given on the old specification.
 *  2. Regional prices — recorded observations only, per region. A
 *     region with no recorded prices says so; nothing is estimated.
 *  3. Learning from procurement outcomes — aggregated, anonymised
 *     observations from permissioned records only, never a quotation,
 *     never a supplier or project name.
 *  4. The same record — priced cost, pending cost options and change
 *     proposals, and the Director's procurement priorities are the
 *     same rows Intelligence shows; a procurement decision shows its
 *     cost effect before a named person approves it.
 *
 * No flagship list is published here — Fatai has not decided five or
 * seven. No supplier, price or quotation is shown unless recorded.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { money } from "./data";
import { Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import type { Detail } from "./analysis";

export type ProcurementIntelligence = ApiResponse<typeof api, "getProcurementIntelligence">;
type Chain = ProcurementIntelligence["chains"][number];
type Preview = ApiResponse<typeof api, "previewProcurementDecision">;

const STAGE_ORDER = [
  "model_element", "quantity", "specification", "supplier_search", "quotation",
  "approval", "purchase_order", "delivery", "installation", "inspection",
] as const;
const STAGE_LABELS: Record<string, string> = {
  model_element: "Model element", quantity: "Quantity", specification: "Specification",
  supplier_search: "Supplier search", quotation: "Quotation", approval: "Approval",
  purchase_order: "Purchase order", delivery: "Delivery",
  installation: "Installation", inspection: "Inspection",
};
const STAGE_STATUS_LABEL: Record<string, string> = {
  not_done: "Not done", done: "Done", skipped: "Skipped", affected: "Affected — re-check",
};

export function useProcurementIntelligence(projectId: number | null) {
  return useQuery({
    queryKey: ["procurement-intelligence", projectId],
    queryFn: () => api.getProcurementIntelligence({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

function useProcurementRefresh(projectId: number, invalidate?: () => void) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["procurement-intelligence", projectId] });
    invalidate?.();
  };
}

export function ProcurementIntelligencePanel({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const intel = useProcurementIntelligence(p.id);
  const refresh = useProcurementRefresh(p.id, invalidate);
  const d = intel.data;
  const [region, setRegion] = useState("");
  const regionQ = useQuery({
    queryKey: ["regional-prices", p.id, region || d?.projectRegion],
    queryFn: () => api.getRegionalPrices({ projectId: p.id, region: region || d?.projectRegion || "" }),
    enabled: d != null,
  });

  if (intel.isPending) {
    return (
      <Panel id="build-cost-intelligence" title="Cost & construction intelligence"
        sub="Reading the procurement record…">
        <p className="py-3 text-sm text-[var(--dim)]">Reading the procurement record…</p>
      </Panel>
    );
  }
  if (intel.isError || !d) {
    return (
      <Panel id="build-cost-intelligence" title="Cost & construction intelligence"
        sub="Design-to-Procurement-to-Construction, regional prices and learning from procurement outcomes.">
        <p className="py-3 text-sm text-[var(--dim)]">
          The cost and construction read didn&apos;t load — try the tab again, or open Intelligence to retry.
        </p>
      </Panel>
    );
  }

  const cost = d.designToCost;
  const regionData = regionQ.data;
  const regionList = regionData?.regions ?? d.regionalPrices.regions;
  const regionValue = region || d.projectRegion;
  const openingsLine = d.boqLines.find((b) => b.section === "Openings");
  const doors = d.doorElements;

  return (
    <Panel id="build-cost-intelligence" title="Cost & construction intelligence"
      sub="Design-to-Procurement-to-Construction: one tracked chain per item, from the model element to inspection. Regional prices from recorded observations only. Learning from permissioned, anonymised procurement outcomes only — never a quotation, never a supplier or project name.">
      {/* The same record Phase 2 reads — priced cost, pending decisions, Director priorities. */}
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-[var(--bg)] px-4 py-3">
          <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">PRICED COST VS BUDGET</p>
          <p className="mt-1 font-mono text-base font-bold">{money(cost.currency, cost.total)}</p>
          <p className="text-xs text-[var(--dim)]">
            {cost.budget != null
              ? cost.variance != null && cost.variance >= 0
                ? `${money(cost.currency, cost.variance)} headroom of ${money(cost.currency, cost.budget)} budget`
                : `${money(cost.currency, Math.abs(cost.variance ?? 0))} over a ${money(cost.currency, cost.budget)} budget`
              : "No budget set"}
            {cost.unpricedLines ? ` · ${cost.unpricedLines} unpriced line${cost.unpricedLines === 1 ? "" : "s"}` : ""}
            {cost.staleRates ? ` · ${cost.staleRates} stale rate${cost.staleRates === 1 ? "" : "s"}` : ""}
          </p>
          <button type="button" onClick={() => goTab("intelligence")}
            className="mt-1 min-h-9 font-mono text-xs font-bold text-[var(--accent)]">Open Design-to-Cost in Intelligence →</button>
        </div>
        <div className="rounded-xl bg-[var(--bg)] px-4 py-3">
          <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">PENDING COST OPTIONS</p>
          <p className="mt-1 font-mono text-base font-bold">{d.pendingCostOptions.count}</p>
          <p className="text-xs text-[var(--dim)]">
            {d.pendingCostOptions.titles.length ? d.pendingCostOptions.titles.join("; ") : "No cost option awaiting a decision."}
          </p>
          <button type="button" onClick={() => goTab("intelligence")}
            className="mt-1 min-h-9 font-mono text-xs font-bold text-[var(--accent)]">Decide in Intelligence →</button>
        </div>
        <div className="rounded-xl bg-[var(--bg)] px-4 py-3">
          <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">PENDING CHANGE PROPOSALS</p>
          <p className="mt-1 font-mono text-base font-bold">{d.pendingChangeProposals.count}</p>
          <p className="text-xs text-[var(--dim)]">
            {d.pendingChangeProposals.titles.length ? d.pendingChangeProposals.titles.join("; ") : "No change proposal awaiting a decision."}
          </p>
          <button type="button" onClick={() => goTab("intelligence")}
            className="mt-1 min-h-9 font-mono text-xs font-bold text-[var(--accent)]">Decide in Intelligence →</button>
        </div>
        <div className="rounded-xl bg-[var(--bg)] px-4 py-3">
          <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">DIRECTOR — PROCUREMENT FIRST</p>
          {d.directorProcurementPriorities.length ? (
            <>
              <p className="mt-1 text-sm font-bold leading-snug">{d.directorProcurementPriorities[0]!.title}</p>
              <p className="text-xs text-[var(--dim)]">
                {d.directorProcurementPriorities[0]!.agent} · urgency {d.directorProcurementPriorities[0]!.urgency}
                {d.directorProcurementPriorities.length > 1 ? ` · +${d.directorProcurementPriorities.length - 1} more` : ""}
              </p>
            </>
          ) : (
            <p className="mt-1 text-sm text-[var(--dim)]">Nothing on the record needs procurement attention right now.</p>
          )}
          <button type="button" onClick={() => goTab("intelligence")}
            className="mt-1 min-h-9 font-mono text-xs font-bold text-[var(--accent)]">Open the Director in Intelligence →</button>
        </div>
      </div>

      <StartChainForm data={data} intel={d} onDone={refresh} />

      {d.chains.length === 0 ? (
        <Empty title="No procurement chains yet">
          {openingsLine || doors.length ? (
            <>
              Worked example — the doors: start a chain from the <strong>Openings</strong> BOQ line
              {doors.length ? <> with the model door {doors.map((x) => `${x.reference || x.name}`).join(", ")}</> : null}.
              The model element, its measured quantity and its specification are recorded at the start;
              the other seven stages stay not done until each one is recorded.
            </>
          ) : (
            <>Start a chain from a BOQ line — the model element, quantity and specification are recorded at the start, and the other seven stages stay not done until each one is recorded.</>
          )}
        </Empty>
      ) : (
        <div className="mt-4 space-y-3">
          {d.chains.map((c) => (
            <ChainCard key={c.id} chain={c} currency={p.currency} onDone={refresh} />
          ))}
        </div>
      )}

      {/* Regional prices — recorded observations only. */}
      <div className="mt-6 border-t border-[var(--border)] pt-5">
        <h4 className="text-[15px] font-bold tracking-tight">Regional prices &amp; suppliers</h4>
        <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
          {d.projectRegion} sees {d.projectRegion} — prices and suppliers are shown per region from recorded
          observations only, each with its source and date. A region with no recorded prices shows that, never invented figures.
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Region">
            <select value={regionValue} onChange={(e) => setRegion(e.target.value)} className={inputCls}>
              {regionList.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          {regionQ.isPending && <p className="pb-2 text-xs text-[var(--dim)]">Reading recorded prices…</p>}
        </div>
        {regionData ? (
          regionData.prices.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-sm leading-relaxed text-[var(--dim)]">
              {regionData.message}
            </p>
          ) : (
            <>
              <p className="mt-3 text-xs text-[var(--dim)]">{regionData.message}</p>
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {regionData.prices.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5">
                    <span className="min-w-40 flex-1">
                      <span className="font-medium">{x.material}{x.productName ? ` — ${x.productName}` : ""}</span>
                      {x.brand && <span className="text-sm text-[var(--dim)]"> · {x.brand}</span>}
                      <span className="block text-[11px] leading-snug text-[var(--dim)]">
                        {x.source} · {x.priceDate}
                        {` · ${x.sourceType.replace(/_/g, " ")} · ${x.verificationStatus}`}
                        {x.supplier ? ` · supplier: ${x.supplier}` : ""}
                        {x.city ? ` · ${x.city}` : ""}
                      </span>
                    </span>
                    <span className="font-mono text-[12px] text-[var(--dim)]">
                      {x.priceLow != null && x.priceHigh != null ? `${money(x.currency, x.priceLow)} – ${money(x.currency, x.priceHigh)}` : ""}
                    </span>
                    <span className="font-mono text-sm font-bold">{money(x.currency, x.price)} / {x.unit}</span>
                  </li>
                ))}
              </ul>
            </>
          )
        ) : (
          <p className="mt-3 text-sm text-[var(--dim)]">{d.regionalPrices.message}</p>
        )}
      </div>

      {/* Learning — aggregated, anonymised, permissioned only. */}
      <div className="mt-6 border-t border-[var(--border)] pt-5">
        <h4 className="text-[15px] font-bold tracking-tight">Learning from procurement outcomes</h4>
        <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
          Aggregated, anonymised observations from permissioned procurement records only — actual vs quoted price,
          delivery time vs promised, and inspection outcome. This is learning, never a quotation, and no supplier
          or project name ever appears here.
        </p>
        {d.learning.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-[var(--border)] px-4 py-4 text-sm leading-relaxed text-[var(--dim)]">
            No permissioned procurement outcomes on record yet — record an outcome on a delivered chain, with
            permission to share it anonymised, and learning will appear here. Nothing is shown from records that
            were not shared.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {d.learning.map((g) => (
              <li key={`${g.material}-${g.region}`} className="py-3">
                <p className="font-semibold">{g.material} <span className="font-normal text-[var(--dim)]">· {g.region}</span></p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                  {g.records} permissioned record{g.records === 1 ? "" : "s"}
                  {g.medianActualVsQuotedPct != null
                    ? ` · actual price typically ${g.medianActualVsQuotedPct > 0 ? `${g.medianActualVsQuotedPct.toFixed(1)}% above` : g.medianActualVsQuotedPct < 0 ? `${Math.abs(g.medianActualVsQuotedPct).toFixed(1)}% below` : "equal to"} the quoted price (median)`
                    : " · actual vs quoted price not recorded"}
                  {g.onTimeShare != null ? ` · delivered on time ${(g.onTimeShare * 100).toFixed(0)}% of the time` : ""}
                  {g.inspectionPassShare != null ? ` · inspection passed ${(g.inspectionPassShare * 100).toFixed(0)}% (${g.inspectionRecords} inspected)` : ""}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[var(--dim)]">
                  AGGREGATED ANONYMISED OBSERVATION — NOT A QUOTATION
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

function StartChainForm({ data, intel, onDone }: {
  data: Detail; intel: ProcurementIntelligence; onDone: () => void;
}) {
  const p = data.project!;
  const [boqId, setBoqId] = useState("");
  const [elementId, setElementId] = useState("");
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("no.");
  const [specification, setSpecification] = useState("");
  const [createdBy, setCreatedBy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const start = useMutation({
    mutationFn: () => api.startProcurementChain({
      projectId: p.id,
      boqItemId: boqId ? Number(boqId) : null,
      modelElementId: elementId ? Number(elementId) : null,
      requirementId: null,
      itemName: itemName.trim(), quantity: Number(quantity), unit,
      specification: specification.trim(), createdBy: createdBy.trim(),
    }),
    onSuccess: (r) => {
      setItemName(""); setQuantity(""); setSpecification(""); setBoqId(""); setElementId("");
      setError(""); setNote(r.note);
    },
    onError: (e) => { setError(errMsg(e, "Couldn't start the chain.")); setNote(""); },
    onSettled: onDone,
  });

  const pickBoq = (id: string) => {
    setBoqId(id);
    const line = intel.boqLines.find((b) => b.id === Number(id));
    if (line) { setQuantity(String(line.quantity)); setUnit(line.unit); }
  };
  const pickElement = (id: string) => {
    setElementId(id);
    const el = intel.doorElements.find((e) => e.id === Number(id));
    if (el) {
      setItemName(el.name);
      if (el.quantity != null) { setQuantity(String(el.quantity)); setUnit(el.unit); }
      if (el.spec) setSpecification(el.spec);
    }
  };

  return (
    <form className="mt-5 rounded-xl bg-[var(--bg)] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!itemName.trim()) { setError("Name the item first — e.g. Internal doors D-02 set."); return; }
        if (!(Number(quantity) > 0)) { setError("Quantity must be above zero."); return; }
        if (!specification.trim()) { setError("Record the specification the item is procured to."); return; }
        if (!createdBy.trim()) { setError("Name the person starting this chain."); return; }
        start.mutate();
      }}>
      <p className="font-bold">Start a procurement chain</p>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
        From a BOQ line and a model element — the 150-doors pattern. The model element, quantity and specification
        are recorded at the start; supplier search, quotation, approval, purchase order, delivery, installation and
        inspection stay not done until each one is recorded.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="BOQ line">
          <select value={boqId} onChange={(e) => pickBoq(e.target.value)} className={inputCls}>
            <option value="">No BOQ line — manual item</option>
            {intel.boqLines.map((b) => (
              <option key={b.id} value={b.id}>{b.section} — {b.description.slice(0, 80)}{b.description.length > 80 ? "…" : ""} ({b.quantity} {b.unit} × {money(p.currency, b.rate)})</option>
            ))}
          </select>
        </Field>
        <Field label="Model element (doors)">
          <select value={elementId} onChange={(e) => pickElement(e.target.value)} className={inputCls}>
            <option value="">No model element linked</option>
            {intel.doorElements.map((el) => (
              <option key={el.id} value={el.id}>{el.reference || el.name} — {el.name}{el.quantity != null ? ` (${el.quantity} ${el.unit})` : ""}</option>
            ))}
          </select>
        </Field>
        <Field label="Item name">
          <input value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder="Internal doors D-02 set" className={inputCls} {...FIELDS.startProcurementChain.itemName} />
        </Field>
        <Field label="Quantity">
          <input inputMode="decimal" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="12" className={inputCls} {...FIELDS.startProcurementChain.quantity} />
        </Field>
        <Field label="Unit">
          <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="no." className={inputCls} {...FIELDS.startProcurementChain.unit} />
        </Field>
        <Field label="Started by (your name)">
          <input value={createdBy} onChange={(e) => setCreatedBy(e.target.value)} placeholder="Fatai Ogianalu" className={inputCls} {...FIELDS.startProcurementChain.createdBy} />
        </Field>
        <Field label="Specification" className="sm:col-span-2 lg:col-span-3">
          <input value={specification} onChange={(e) => setSpecification(e.target.value)}
            placeholder="Flush timber doors, 2.1 m × 0.9 m, with ironmongery — as specified" className={inputCls} {...FIELDS.startProcurementChain.specification} />
        </Field>
      </div>
      <div className="mt-3">
        <button type="submit" disabled={start.isPending} className={primaryBtn}>
          {start.isPending ? "Starting…" : "Start the chain"}
        </button>
      </div>
      <ErrorLine error={error} />
      {note && <p className="mt-2 text-sm font-semibold text-[var(--success)]">{note}</p>}
    </form>
  );
}

function ChainCard({ chain, currency, onDone }: {
  chain: Chain; currency: string; onDone: () => void;
}) {
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [stage, setStage] = useState("supplier_search");
  const [recordedBy, setRecordedBy] = useState("");
  const [source, setSource] = useState("");
  const [stageNote, setStageNote] = useState("");
  const [supplier, setSupplier] = useState("");
  const [amount, setAmount] = useState("");
  const [amountDate, setAmountDate] = useState("");
  const [allowSkip, setAllowSkip] = useState(false);
  const [skipReason, setSkipReason] = useState("");
  const [newSpec, setNewSpec] = useState("");
  const [specReason, setSpecReason] = useState("");
  const [specBy, setSpecBy] = useState("");
  const [decidedBy, setDecidedBy] = useState("");
  const [decisionNote, setDecisionNote] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [outcome, setOutcome] = useState({
    quoted: "", actual: "", promised: "", actualDays: "",
    inspection: "not_recorded", inspectionNote: "", permission: "", share: false, createdBy: "",
  });

  const record = useMutation({
    mutationFn: () => api.recordChainStage({
      chainId: chain.id, stage: stage as (typeof STAGE_ORDER)[number],
      recordedBy: recordedBy.trim(), source: source.trim(), documentId: null,
      note: stageNote.trim(), supplier: supplier.trim(),
      amount: amount ? Number(amount) : null, currency,
      amountDate: amountDate || null, linkedQuoteId: null, linkedProcurementId: null,
      allowSkip, skipReason: skipReason.trim(),
    }),
    onSuccess: (r) => {
      setNote(r.note); setError(""); setSource(""); setStageNote(""); setSupplier("");
      setAmount(""); setAmountDate(""); setAllowSkip(false); setSkipReason("");
    },
    onError: (e) => { setError(errMsg(e, "Couldn't record the stage.")); setNote(""); },
    onSettled: onDone,
  });
  const specChange = useMutation({
    mutationFn: () => api.recordSpecChange({
      chainId: chain.id, newSpecification: newSpec.trim(),
      changedBy: specBy.trim(), reason: specReason.trim(),
    }),
    onSuccess: (r) => { setNote(r.note); setError(""); setNewSpec(""); setSpecReason(""); },
    onError: (e) => { setError(errMsg(e, "Couldn't record the specification change.")); setNote(""); },
    onSettled: onDone,
  });
  const showPreview = useMutation({
    mutationFn: () => api.previewProcurementDecision({ chainId: chain.id }),
    onSuccess: (r) => { setPreview(r); setError(""); },
    onError: (e) => { setError(errMsg(e, "Couldn't preview the cost effect.")); setPreview(null); },
  });
  const decide = useMutation({
    mutationFn: (decision: "approved" | "rejected") => api.decideProcurementChain({
      chainId: chain.id, decision, decidedBy: decidedBy.trim(), decisionNote: decisionNote.trim(),
    }),
    onSuccess: (r) => { setNote(r.note); setError(""); setPreview(null); },
    onError: (e) => { setError(errMsg(e, "Couldn't record the decision.")); setNote(""); },
    onSettled: onDone,
  });
  const recordOutcome = useMutation({
    mutationFn: () => api.recordProcurementOutcome({
      chainId: chain.id,
      quotedAmount: outcome.quoted ? Number(outcome.quoted) : null,
      actualAmount: outcome.actual ? Number(outcome.actual) : null,
      promisedDeliveryDays: outcome.promised ? Number(outcome.promised) : null,
      actualDeliveryDays: outcome.actualDays ? Number(outcome.actualDays) : null,
      inspectionOutcome: outcome.inspection as "pass" | "fail" | "partial" | "not_recorded",
      inspectionNote: outcome.inspectionNote.trim(),
      permissionGrantedBy: outcome.permission.trim(),
      shareAnonymised: outcome.share,
      createdBy: outcome.createdBy.trim(),
    }),
    onSuccess: (r) => { setNote(r.note); setError(""); },
    onError: (e) => { setError(errMsg(e, "Couldn't record the outcome.")); setNote(""); },
    onSettled: onDone,
  });

  const stageById = new Map(chain.stages.map((s) => [s.stage, s]));
  const stageIdx = STAGE_ORDER.indexOf(stage as (typeof STAGE_ORDER)[number]);
  const earlierMissing = STAGE_ORDER.slice(0, stageIdx)
    .filter((s) => stageById.get(s)?.status === "not_done");
  const nextOpen = chain.stages.find((s) => s.status === "not_done" || s.status === "affected");
  const quotation = stageById.get("quotation");
  const delivery = stageById.get("delivery");
  const inspection = stageById.get("inspection");
  const isQuotation = stage === "quotation";

  return (
    <article className="rounded-xl border border-[var(--border)] px-4 py-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h4 className="min-w-0 flex-1 text-[15px] font-bold">{chain.itemName}</h4>
        <span className="font-mono text-[12px] text-[var(--dim)]">
          {chain.quantity.toLocaleString()} {chain.unit}
        </span>
        <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
          chain.status === "complete" ? "bg-[var(--success)] text-white"
          : chain.status === "cancelled" ? "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger-soft)]"
          : "bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]"}`}>
          {chain.status.replace(/_/g, " ").toUpperCase()}
        </span>
        <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
          chain.decision === "approved" ? "bg-[var(--success)] text-white"
          : chain.decision === "rejected" ? "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger-soft)]"
          : "border border-[var(--border)] text-[var(--dim)]"}`}>
          DECISION: {chain.decision.toUpperCase()}
          {chain.decidedBy ? ` · ${chain.decidedBy}` : ""}
        </span>
      </div>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
        Specification: {chain.specification}
        {chain.boqDescription ? <><br />BOQ: {chain.boqDescription}</> : null}
        {chain.elementReference ? <><br />Model element: {chain.elementReference}</> : null}
      </p>
      {chain.affectedStages.length > 0 && (
        <p className="mt-2 rounded-md border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] bg-[var(--amber)]/[0.08] px-3 py-2 text-sm" role="alert">
          <span className="font-bold">Specification changed — re-check:</span>{" "}
          {chain.affectedStages.map((s) => STAGE_LABELS[s]).join(", ")}.{" "}
          The quotation or purchase order recorded before the change no longer stands as it was.
        </p>
      )}

      {/* Ten stages — a stage with no record shows as not done. */}
      <ol className="mt-3 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
        {chain.stages.map((s) => (
          <li key={s.stage} className={`rounded-lg border px-3 py-2 ${
            s.status === "done" ? "border-[color-mix(in_srgb,var(--success)_50%,transparent)]"
            : s.status === "affected" ? "border-[color-mix(in_srgb,var(--amber)_60%,transparent)] bg-[var(--amber)]/[0.06]"
            : s.status === "skipped" ? "border-dashed border-[var(--border-strong)]"
            : "border-[var(--border)]"}`}>
            <p className="flex items-center gap-1.5 text-[13px] font-bold">
              <span aria-hidden className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
                s.status === "done" ? "bg-[var(--success)]"
                : s.status === "affected" ? "bg-[var(--amber)]"
                : s.status === "skipped" ? "bg-[var(--dim)]" : "border border-[var(--border-strong)]"}`} />
              {STAGE_LABELS[s.stage]}
            </p>
            <p className={`font-mono text-[11px] font-bold ${
              s.status === "affected" ? "text-[var(--warning-text)]" : "text-[var(--dim)]"}`}>
              {STAGE_STATUS_LABEL[s.status]?.toUpperCase()}
            </p>
            {s.status === "done" && (
              <p className="mt-0.5 text-[11px] leading-snug text-[var(--dim)]">
                {s.recordedBy}{s.recordedAt ? ` · ${new Date(s.recordedAt).toLocaleDateString("en-GB")}` : ""}
                <br />{s.source}
                {s.stage === "quotation" && s.amount != null
                  ? <><br />{s.supplier} · {money(s.currency || currency, s.amount)}{s.amountDate ? ` · ${s.amountDate}` : ""}</> : null}
              </p>
            )}
            {s.note && <p className="mt-0.5 text-[11px] leading-snug text-[var(--dim)]">{s.note}</p>}
          </li>
        ))}
      </ol>

      {/* Record the next stage. */}
      <form className="mt-4 grid gap-2 rounded-lg bg-[var(--bg)] p-3 sm:grid-cols-2 lg:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!recordedBy.trim()) { setError("Name the person recording this stage."); return; }
          if (!source.trim()) { setError("Name the source or document for this stage."); return; }
          if (isQuotation && (!supplier.trim() || !amount || !amountDate)) {
            setError("A quotation needs a supplier, an amount and a date — a price without all three is not a quotation.");
            return;
          }
          if (earlierMissing.length && allowSkip && !skipReason.trim()) {
            setError("Skipping a stage needs a reason, recorded on the skipped stage."); return;
          }
          record.mutate();
        }}>
        <p className="font-bold sm:col-span-2 lg:col-span-3">Record a stage</p>
        <Field label="Stage">
          <select value={stage} onChange={(e) => setStage(e.target.value)} className={inputCls}>
            {chain.stages.map((s) => (
              <option key={s.stage} value={s.stage} disabled={s.status === "done"}>
                {STAGE_LABELS[s.stage]} — {STAGE_STATUS_LABEL[s.status]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Recorded by (your name)">
          <input value={recordedBy} onChange={(e) => setRecordedBy(e.target.value)} placeholder="Fatai Ogianalu" className={inputCls} {...FIELDS.recordChainStage.recordedBy} />
        </Field>
        <Field label="Source / document">
          <input value={source} onChange={(e) => setSource(e.target.value)}
            placeholder={isQuotation ? "Quotation ref, e.g. MW-Q-118" : "RFQ ref, PO number, delivery note…"} className={inputCls} {...FIELDS.recordChainStage.source} />
        </Field>
        {isQuotation && (
          <>
            <Field label="Supplier">
              <input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Supplier name, as quoted" className={inputCls} {...FIELDS.recordChainStage.supplier} />
            </Field>
            <Field label={`Quoted amount per ${chain.unit} (${currency})`}>
              <input inputMode="decimal" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="185000" className={inputCls} {...FIELDS.recordChainStage.amount} />
            </Field>
            <Field label="Quotation date">
              <input type="date" value={amountDate} onChange={(e) => setAmountDate(e.target.value)} className={inputCls} {...FIELDS.recordChainStage.amountDate} />
            </Field>
          </>
        )}
        <Field label="Note" className={isQuotation ? "sm:col-span-2 lg:col-span-3" : "sm:col-span-2"}>
          <input value={stageNote} onChange={(e) => setStageNote(e.target.value)} placeholder="What was recorded, and where the document lives" className={inputCls} {...FIELDS.recordChainStage.note} />
        </Field>
        {earlierMissing.length > 0 && (
          <div className="rounded-lg border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] px-3 py-2 sm:col-span-2 lg:col-span-3">
            <label className="flex min-h-9 cursor-pointer items-start gap-2 text-sm">
              <input type="checkbox" checked={allowSkip} onChange={(e) => setAllowSkip(e.target.checked)} className="mt-1" />
              <span>
                Record this stage before {earlierMissing.map((s) => STAGE_LABELS[s]).join(", ")} — and mark
                {earlierMissing.length === 1 ? " it" : " them"} skipped, with a reason (stages are never skipped silently).
              </span>
            </label>
            {allowSkip && (
              <input value={skipReason} onChange={(e) => setSkipReason(e.target.value)}
                placeholder="Why was this stage skipped?" className={`${inputCls} mt-2`} {...FIELDS.recordChainStage.skipReason} />
            )}
          </div>
        )}
        <div className="sm:col-span-2 lg:col-span-3">
          <button type="submit" disabled={record.isPending} className={primaryBtn}>
            {record.isPending ? "Recording…" : `Record ${STAGE_LABELS[stage] ?? "stage"}`}
          </button>
          {nextOpen && stage !== nextOpen.stage && (
            <span className="ml-3 text-xs text-[var(--dim)]">Next open stage: {STAGE_LABELS[nextOpen.stage]}</span>
          )}
        </div>
      </form>

      {/* Specification change — identifies affected quotation / PO. */}
      <form className="mt-3 grid gap-2 rounded-lg bg-[var(--bg)] p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newSpec.trim() || !specReason.trim() || !specBy.trim()) {
            setError("A specification change needs the new specification, the reason, and who changed it."); return;
          }
          specChange.mutate();
        }}>
        <p className="font-bold sm:col-span-2 lg:col-span-4">Change the specification</p>
        <Field label="New specification">
          <input value={newSpec} onChange={(e) => setNewSpec(e.target.value)} placeholder="New specification, as specified" className={inputCls} {...FIELDS.recordSpecChange.newSpecification} />
        </Field>
        <Field label="Why did it change?">
          <input value={specReason} onChange={(e) => setSpecReason(e.target.value)} placeholder="Client asked for solid-core doors" className={inputCls} {...FIELDS.recordSpecChange.reason} />
        </Field>
        <Field label="Changed by">
          <input value={specBy} onChange={(e) => setSpecBy(e.target.value)} placeholder="Fatai Ogianalu" className={inputCls} {...FIELDS.recordSpecChange.changedBy} />
        </Field>
        <button type="submit" disabled={specChange.isPending} className={`${ghostBtn} self-end`}>
          {specChange.isPending ? "Recording…" : "Record change"}
        </button>
        <p className="text-xs leading-relaxed text-[var(--dim)] sm:col-span-2 lg:col-span-4">
          The recorded quotation and purchase order are marked affected and must be re-checked, and an approval
          given on the old specification lapses.
        </p>
      </form>

      {/* Cost effect before approval, then the named decision. */}
      {quotation?.status === "done" && quotation.amount != null && chain.decision === "pending" && (
        <div className="mt-3 rounded-lg bg-[var(--bg)] p-3">
          <p className="font-bold">Cost effect — before approval</p>
          {preview ? (
            <div className="mt-2 space-y-1 text-sm">
              <p>
                Quotation: <strong>{preview.supplier} · {money(currency, preview.quotedTotal ?? 0)}</strong>
                {` for ${chain.quantity} ${chain.unit}`}
              </p>
              {preview.baselineValue != null && (
                <p>
                  {preview.baselineLabel === "BOQ line" ? "BOQ-priced value" : "Model element recorded cost"} of the same quantity:{" "}
                  <strong>{money(currency, preview.baselineValue)}</strong>
                </p>
              )}
              {preview.delta != null && (
                <p>
                  Difference: <strong>{preview.delta < 0 ? "−" : preview.delta > 0 ? "+" : ""}{money(currency, Math.abs(preview.delta))}</strong>
                  {preview.delta < 0 ? " below the baseline" : preview.delta > 0 ? " above the baseline" : " — matches the baseline"}
                </p>
              )}
              {preview.projectTotalWithDecision != null ? (
                <>
                  <p>
                    Priced project total: <strong>{money(currency, preview.projectTotal)}</strong>
                    {" → "}<strong>{money(currency, preview.projectTotalWithDecision)}</strong> if this quotation replaces the BOQ value
                  </p>
                  {preview.budget != null && preview.headroomAfter != null && (
                    <p>
                      Budget headroom after: <strong className={preview.headroomAfter < 0 ? "text-[var(--danger)]" : ""}>
                        {money(currency, preview.headroomAfter)}
                      </strong> of {money(currency, preview.budget)} budget
                    </p>
                  )}
                </>
              ) : (
                <p>
                  Priced project total: <strong>{money(currency, preview.projectTotal)}</strong> (unchanged here — the baseline is not a priced BOQ line)
                </p>
              )}
              <p className="text-[13px] text-[var(--dim)]">{preview.note}</p>
            </div>
          ) : (
            <p className="mt-1 text-[13px] text-[var(--dim)]">
              Show the cost effect first — the decision is made on the numbers, not on the quotation alone.
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <button type="button" disabled={showPreview.isPending} onClick={() => showPreview.mutate()} className={ghostBtn}>
              {showPreview.isPending ? "Working it out…" : "Show cost effect"}
            </button>
            {preview?.hasQuotation && (
              <>
                <Field label="Decided by (your name)">
                  <input value={decidedBy} onChange={(e) => setDecidedBy(e.target.value)} placeholder="Fatai Ogianalu" className={inputCls} {...FIELDS.decideProcurementChain.decidedBy} />
                </Field>
                <Field label="Decision note">
                  <input value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} placeholder="Why approve or reject?" className={inputCls} {...FIELDS.decideProcurementChain.decisionNote} />
                </Field>
                <button type="button" disabled={decide.isPending || !decidedBy.trim()} onClick={() => decide.mutate("approved")} className={primaryBtn}>
                  Approve
                </button>
                <button type="button" disabled={decide.isPending || !decidedBy.trim()} onClick={() => decide.mutate("rejected")} className={ghostBtn}>
                  Reject
                </button>
              </>
            )}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
            Approving records the decision only — the BOQ moves only through a BOQ change proposal by the QS.
          </p>
        </div>
      )}
      {chain.decision !== "pending" && (
        <p className="mt-3 text-sm">
          Decision: <strong>{chain.decision}</strong> by {chain.decidedBy || "—"}.
          The register keeps the first decision.
        </p>
      )}

      {/* Outcome — after delivery, for learning. */}
      {delivery?.status === "done" && (
        <form className="mt-3 grid gap-2 rounded-lg bg-[var(--bg)] p-3 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!outcome.createdBy.trim()) { setError("Name the person recording this outcome."); return; }
            if (outcome.share && !outcome.permission.trim()) {
              setError("Sharing anonymised learning needs the name of the person who gave permission — name them, or leave sharing off."); return;
            }
            recordOutcome.mutate();
          }}>
          <p className="font-bold sm:col-span-2 lg:col-span-3">Record the outcome — what actually happened</p>
          <p className="text-[13px] leading-relaxed text-[var(--dim)] sm:col-span-2 lg:col-span-3">
            Quoted vs actual price, promised vs actual delivery, and the inspection outcome. It feeds learning only
            when permission is recorded and sharing anonymised is on — and then only as one anonymised record.
          </p>
          <Field label={`Quoted amount (${currency})`}>
            <input inputMode="decimal" step="any" value={outcome.quoted} onChange={(e) => setOutcome({ ...outcome, quoted: e.target.value })} placeholder={quotation?.amount != null ? String(quotation.amount * chain.quantity) : ""} className={inputCls} {...FIELDS.recordProcurementOutcome.quotedAmount} />
          </Field>
          <Field label={`Actual amount paid (${currency})`}>
            <input inputMode="decimal" step="any" value={outcome.actual} onChange={(e) => setOutcome({ ...outcome, actual: e.target.value })} placeholder="" className={inputCls} {...FIELDS.recordProcurementOutcome.actualAmount} />
          </Field>
          <Field label="Promised delivery (days)">
            <input inputMode="numeric" value={outcome.promised} onChange={(e) => setOutcome({ ...outcome, promised: e.target.value })} placeholder="" className={inputCls} {...FIELDS.recordProcurementOutcome.promisedDeliveryDays} />
          </Field>
          <Field label="Actual delivery (days)">
            <input inputMode="numeric" value={outcome.actualDays} onChange={(e) => setOutcome({ ...outcome, actualDays: e.target.value })} placeholder="" className={inputCls} {...FIELDS.recordProcurementOutcome.actualDeliveryDays} />
          </Field>
          <Field label="Inspection outcome">
            <select value={outcome.inspection} onChange={(e) => setOutcome({ ...outcome, inspection: e.target.value })} className={inputCls}>
              <option value="not_recorded">Not recorded</option>
              <option value="pass">Pass</option>
              <option value="partial">Partial — snags noted</option>
              <option value="fail">Fail</option>
            </select>
          </Field>
          <Field label="Recorded by (your name)">
            <input value={outcome.createdBy} onChange={(e) => setOutcome({ ...outcome, createdBy: e.target.value })} placeholder="Fatai Ogianalu" className={inputCls} {...FIELDS.recordProcurementOutcome.createdBy} />
          </Field>
          <Field label="Inspection note" className="sm:col-span-2 lg:col-span-3">
            <input value={outcome.inspectionNote} onChange={(e) => setOutcome({ ...outcome, inspectionNote: e.target.value })} placeholder="What the inspection found" className={inputCls} {...FIELDS.recordProcurementOutcome.inspectionNote} />
          </Field>
          <label className="flex min-h-9 cursor-pointer items-start gap-2 text-sm sm:col-span-2 lg:col-span-3">
            <input type="checkbox" checked={outcome.share} onChange={(e) => setOutcome({ ...outcome, share: e.target.checked })} className="mt-1" />
            <span>Share this outcome anonymised into learning (no supplier or project name travels with it).</span>
          </label>
          {outcome.share && (
            <Field label="Permission given by (name)">
              <input value={outcome.permission} onChange={(e) => setOutcome({ ...outcome, permission: e.target.value })} placeholder="Who agreed this outcome may be shared anonymised?" className={inputCls} {...FIELDS.recordProcurementOutcome.permissionGrantedBy} />
            </Field>
          )}
          <div className="sm:col-span-2 lg:col-span-3">
            <button type="submit" disabled={recordOutcome.isPending} className={primaryBtn}>
              {recordOutcome.isPending ? "Recording…" : "Record outcome"}
            </button>
            {inspection?.status === "done" && (
              <span className="ml-3 text-xs text-[var(--dim)]">Inspection recorded — this chain is complete.</span>
            )}
          </div>
        </form>
      )}

      <ErrorLine error={error} />
      {note && <p className="mt-2 text-sm font-semibold text-[var(--success)]">{note}</p>}
    </article>
  );
}
