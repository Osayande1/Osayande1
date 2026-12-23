import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { money } from "./data";
import { takeoff, type Detail } from "./analysis";
import { ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { useOps, useOpsInvalidate } from "./ops";
import { PdfBuilder } from "./pdf";
import { slugName } from "./tools";

/**
 * BOQ control: change proposals that need a named approver before the
 * budget moves, frozen numbered revisions, and model-drift detection
 * comparing the Studio takeoff with BOQ lines priced from it.
 */

export function BoqControlPanel({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const ops = useOps(p.id);
  const refresh = useOpsInvalidate(p.id, invalidate);
  const proposals = ops.data?.boqProposals ?? [];
  const revisions = ops.data?.boqRevisions ?? [];
  const pending = proposals.filter((x) => x.status === "pending");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [decider, setDecider] = useState("");
  const [revNote, setRevNote] = useState("");
  const [proposeLineId, setProposeLineId] = useState("");
  const [newQty, setNewQty] = useState("");
  const [newRate, setNewRate] = useState("");
  const [reason, setReason] = useState("");
  const [varTitle, setVarTitle] = useState("");
  const [varSection, setVarSection] = useState("Variations");
  const [varUnit, setVarUnit] = useState("sum");

  const propose = useMutation({
    mutationFn: (args: Parameters<typeof api.proposeBoqChange>[0]) => api.proposeBoqChange(args),
    onSuccess: () => {
      setMessage("Proposal recorded. The budget does not move until a named person approves it below.");
      setNewQty(""); setNewRate(""); setReason(""); setError("");
    },
    onError: (e) => setError(errMsg(e, "Couldn't record the proposal.")),
    onSettled: refresh,
  });
  const decide = useMutation({
    mutationFn: (args: { id: number; decision: "approved" | "rejected" }) =>
      api.decideBoqProposal({ ...args, decidedBy: decider.trim() }),
    onSuccess: (_r, args) => {
      setMessage(args.decision === "approved"
        ? `Approved by ${decider.trim()} — the BOQ and every money view now carry the change. Freeze a revision to issue it.`
        : `Rejected by ${decider.trim()} — the BOQ is untouched.`);
      setError("");
    },
    onError: (e) => setError(errMsg(e, "Couldn't record that decision.")),
    onSettled: refresh,
  });
  const freeze = useMutation({
    mutationFn: () => api.saveBoqRevision({ projectId: p.id, note: revNote.trim() }),
    onSuccess: (r) => {
      setMessage(`BOQ revision ${r.revision} frozen at ${money(p.currency, r.total)}. Later changes never rewrite it.`);
      setRevNote(""); setError("");
    },
    onError: (e) => setError(errMsg(e, "Couldn't freeze the revision.")),
    onSettled: refresh,
  });

  /* Model drift: BOQ lines sourced from the Studio takeoff whose
   * quantity no longer matches what the model measures. Wall height
   * comes from the recorded room clear heights where they exist; only
   * when none is recorded does the check assume 3 m, and it says so. */
  const recordedHeights = data.rooms.map((r) => r.heightM).filter((h): h is number => h != null && h > 0);
  const driftWallHeight = recordedHeights.length
    ? recordedHeights.reduce((sum, h) => sum + h, 0) / recordedHeights.length
    : 3;
  const drift = (() => {
    if (!data.rooms.length) return [];
    const lines = takeoff(data, driftWallHeight);
    const out: { boqId: number; description: string; unit: string; boqQty: number; modelQty: number; rate: number }[] = [];
    for (const b of data.boq) {
      if (!/studio takeoff/i.test(b.source)) continue;
      const match = lines.find((l) => l.description === b.description && l.unit === b.unit);
      if (!match) continue;
      if (Math.abs(match.quantity - b.quantity) > Math.max(0.05, b.quantity * 0.01))
        out.push({ boqId: b.id, description: b.description, unit: b.unit,
          boqQty: b.quantity, modelQty: match.quantity, rate: b.rate });
    }
    return out;
  })();

  const decideWithName = (id: number, decision: "approved" | "rejected") => {
    if (!decider.trim()) {
      setError("Name the person deciding first — approvals are never anonymous.");
      return;
    }
    decide.mutate({ id, decision });
  };

  return (
    <Panel id="build-boq-control" title="BOQ control — proposals, revisions & model drift"
      sub="Model changes, awarded prices and market moves never rewrite the approved budget silently. They arrive here as proposals; a named person approves or rejects, and frozen revisions keep every issued total exactly as it was.">
      {message && <p className="mt-3 rounded-md border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-3.5 py-2.5 text-sm" role="status">{message}</p>}
      <ErrorLine error={error} />

      {drift.length > 0 && (
        <div className="mt-4 rounded-xl border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] bg-[var(--amber)]/[0.07] px-4 py-3">
          <p className="text-xs font-semibold text-[var(--warning-text)]">
            MODEL DRIFT · {drift.length} LINE{drift.length === 1 ? "" : "S"} NO LONGER MATCH THE STUDIO MODEL
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            Measured at {recordedHeights.length
              ? `the recorded room clear height (average ${driftWallHeight.toFixed(2)} m)`
              : "an assumed 3 m wall height — no room clear height is recorded"}.
            Approving a drift proposal changes quantity only; the rate and the rest of the
            approved budget stay exactly as they are.
          </p>
          <ul className="mt-2 space-y-2 text-sm">
            {drift.map((d) => (
              <li key={d.boqId} className="flex flex-wrap items-center gap-2">
                <span className="min-w-40 flex-1">
                  <span className="font-medium">{d.description}</span>
                  <span className="block text-xs text-[var(--dim)]">
                    BOQ {d.boqQty.toLocaleString()} {d.unit} → model now measures {d.modelQty.toLocaleString()} {d.unit}
                    {" "}· effect {money(p.currency, (d.modelQty - d.boqQty) * d.rate)}
                  </span>
                </span>
                <button type="button" disabled={propose.isPending} className={ghostBtn}
                  onClick={() => propose.mutate({
                    projectId: p.id, boqItemId: d.boqId,
                    title: `Model drift: ${d.description}`,
                    reason: `Studio takeoff now measures ${d.modelQty} ${d.unit} against ${d.boqQty} ${d.unit} in the BOQ.`,
                    newQuantity: d.modelQty, newRate: null,
                    source: "Studio takeoff (model drift check)", proposedBy: "",
                  })}>
                  Propose update
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5 grid items-start gap-6 lg:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold text-[var(--dim)]">
            CHANGE PROPOSALS · {pending.length} AWAITING DECISION
          </h3>
          {proposals.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--dim)]">
              None yet. Award a quotation in Connect, detect model drift above, or propose a
              variation manually — each one waits here for a named approver.
            </p>
          ) : (
            <>
              <Field label="Decided by (named person)" className="mt-3">
                <input value={decider} onChange={(e) => setDecider(e.target.value)} className={inputCls}
                  {...FIELDS.decideBoqProposal.decidedBy} placeholder="e.g. Fatai Ogianalu, QS / client rep" />
              </Field>
              <ul className="mt-3 space-y-2">
                {proposals.slice(0, 12).map((x) => {
                  const oldAmt = (x.oldQuantity ?? 0) * (x.oldRate ?? 0);
                  const newAmt = (x.newQuantity ?? x.oldQuantity ?? 0) * (x.newRate ?? x.oldRate ?? 0);
                  return (
                    <li key={x.id} className={`rounded-xl border px-3.5 py-3 ${x.status === "pending" ? "border-[color-mix(in_srgb,var(--bronze)_60%,transparent)]" : "border-[var(--border)] opacity-80"}`}>
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="min-w-0 flex-1 font-semibold">{x.title}</span>
                        <span className={`font-mono text-[11px] font-bold ${x.status === "pending" ? "text-[var(--bronze-bright)]" : x.status === "approved" ? "text-[var(--success)]" : "text-[var(--danger)]"}`}>
                          {x.status.toUpperCase()}{x.decidedBy ? ` · ${x.decidedBy.toUpperCase()}` : ""}
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-[var(--dim)]">
                        {money(p.currency, oldAmt)} → <span className="font-semibold text-[var(--text)]">{money(p.currency, newAmt)}</span>
                        {" "}({newAmt - oldAmt >= 0 ? "+" : "−"}{money(p.currency, Math.abs(newAmt - oldAmt))})
                        {x.oldQuantity != null && x.newQuantity != null && x.oldQuantity !== x.newQuantity
                          ? ` · qty ${x.oldQuantity.toLocaleString()} → ${x.newQuantity.toLocaleString()}` : ""}
                        {x.oldRate != null && x.newRate != null && x.oldRate !== x.newRate
                          ? ` · rate ${money(p.currency, x.oldRate)} → ${money(p.currency, x.newRate)}` : ""}
                      </p>
                      {x.reason && <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">{x.reason}</p>}
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--dim)]">
                        {x.source ? `${x.source.toUpperCase()} · ` : ""}PROPOSED BY {x.proposedBy.toUpperCase()} · {x.createdAt.slice(0, 10)}
                        {x.decidedAt ? ` · DECIDED ${x.decidedAt}` : ""}
                      </p>
                      {x.status === "pending" && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button type="button" disabled={decide.isPending}
                            onClick={() => decideWithName(x.id, "approved")} className={primaryBtn}>
                            Approve & apply
                          </button>
                          <button type="button" disabled={decide.isPending}
                            onClick={() => decideWithName(x.id, "rejected")} className={ghostBtn}>
                            Reject
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <form className="mt-4 rounded-xl bg-[var(--bg)] p-3.5" onSubmit={(e) => {
            e.preventDefault();
            if (proposeLineId === "new") {
              if (!varTitle.trim()) { setError("Describe the new variation line."); return; }
              if (!newQty || !newRate) { setError("A new variation line needs both a quantity and a rate."); return; }
              propose.mutate({
                projectId: p.id, boqItemId: null,
                title: varTitle.trim(), reason: reason.trim(),
                newQuantity: Number(newQty), newRate: Number(newRate),
                source: "Manual variation proposal in Build", proposedBy: "",
                section: varSection.trim() || "Variations", unit: varUnit.trim() || "sum",
              });
              return;
            }
            const line = data.boq.find((b) => b.id === Number(proposeLineId));
            if (!line) { setError("Pick the BOQ line the proposal prices, or choose a new variation line."); return; }
            if (!newQty && !newRate) { setError("Give a new quantity, a new rate, or both."); return; }
            propose.mutate({
              projectId: p.id, boqItemId: line.id,
              title: `Variation: ${line.description}`,
              reason: reason.trim(),
              newQuantity: newQty ? Number(newQty) : null,
              newRate: newRate ? Number(newRate) : null,
              source: "Manual proposal in Build", proposedBy: "",
              section: "", unit: "",
            });
          }}>
            <p className="text-xs font-semibold text-[var(--dim)]">Propose a variation</p>
            {revisions.length > 0 && (
              <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--dim)]">
                A BOQ revision is frozen, so the bill is the approved budget: direct line edits are
                refused. Propose the change here — approval applies it, then freeze a new revision.
              </p>
            )}
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <Field label="BOQ line">
                <select value={proposeLineId} onChange={(e) => setProposeLineId(e.target.value)} className={inputCls} aria-label="BOQ line for proposal">
                  <option value="">Pick a line…</option>
                  <option value="new">New variation line (not in the BOQ yet)</option>
                  {data.boq.map((b) => (
                    <option key={b.id} value={b.id}>{b.description} ({b.quantity} {b.unit} × {money(p.currency, b.rate)})</option>
                  ))}
                </select>
              </Field>
              <Field label="Reason">
                <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls}
                  {...FIELDS.proposeBoqChange.reason} placeholder="Client instruction, ground conditions…" />
              </Field>
              {proposeLineId === "new" && (
                <>
                  <Field label="New line description">
                    <input value={varTitle} onChange={(e) => setVarTitle(e.target.value)} className={inputCls}
                      {...FIELDS.proposeBoqChange.title} placeholder="e.g. Additional soakaway and drainage run" />
                  </Field>
                  <Field label="Section">
                    <input value={varSection} onChange={(e) => setVarSection(e.target.value)} className={inputCls}
                      {...FIELDS.proposeBoqChange.section} />
                  </Field>
                  <Field label="Unit">
                    <input value={varUnit} onChange={(e) => setVarUnit(e.target.value)} className={inputCls}
                      {...FIELDS.proposeBoqChange.unit} placeholder="sum, m, m², nr…" />
                  </Field>
                </>
              )}
              <Field label={proposeLineId === "new" ? "Quantity" : "New quantity (optional)"}>
                <input inputMode="decimal" step="any" value={newQty} onChange={(e) => setNewQty(e.target.value)} className={inputCls} {...FIELDS.proposeBoqChange.newQuantity} />
              </Field>
              <Field label={proposeLineId === "new" ? `Rate ${p.currency}` : `New rate ${p.currency} (optional)`}>
                <input inputMode="decimal" step="any" value={newRate} onChange={(e) => setNewRate(e.target.value)} className={inputCls} {...FIELDS.proposeBoqChange.newRate} />
              </Field>
            </div>
            <button type="submit" disabled={propose.isPending} className={`${ghostBtn} mt-2`}>
              Record proposal for approval
            </button>
          </form>
        </div>

        <div>
          <h3 className="text-xs font-semibold text-[var(--dim)]">
            FROZEN BOQ REVISIONS · {revisions.length}
          </h3>
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); freeze.mutate(); }}>
            <Field label="Revision note" className="min-w-48 flex-1">
              <input value={revNote} onChange={(e) => setRevNote(e.target.value)} className={inputCls}
                {...FIELDS.saveBoqRevision.note} placeholder="Issued for tender, post-award…" />
            </Field>
            <button type="submit" disabled={freeze.isPending || data.boq.length === 0} className={primaryBtn}>
              {freeze.isPending ? "Freezing…" : `Freeze revision ${revisions.length ? Math.max(...revisions.map((r) => r.revision)) + 1 : 1}`}
            </button>
          </form>
          {revisions.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--dim)]">
              No frozen revisions yet. Freeze one before tender or award — every line, rate build-up
              and the total are kept exactly as issued, whatever changes later.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {revisions.map((r) => (
                <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 py-2.5 text-sm">
                  <span className="font-mono font-bold">REV {r.revision}</span>
                  <span className="min-w-0 flex-1">
                    {r.note || "No note"}
                    <span className="block text-xs text-[var(--dim)]">
                      {r.createdBy} · {r.createdAt.slice(0, 10)}
                    </span>
                  </span>
                  <span className="font-mono font-semibold">{money(p.currency, r.total)}</span>
                  <button type="button" className="min-h-9 px-2 font-mono text-xs text-[var(--accent)]"
                    onClick={() => downloadRevisionCsv(p.name, p.currency, r)}>
                    CSV
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
            Rate build-ups (labour / material / equipment) are recorded per line in the BOQ editor
            and frozen into each revision, so a later rate argument can be settled from the record.
          </p>
        </div>
      </div>
    </Panel>
  );
}

function downloadRevisionCsv(name: string, currency: string, r: { revision: number; total: number; snapshot: string }) {
  let lines: Record<string, unknown>[] = [];
  try { lines = JSON.parse(r.snapshot) as Record<string, unknown>[]; } catch { lines = []; }
  const rows = [["Section", "Description", "Unit", "Quantity", `Rate (${currency})`, "Labour", "Material", "Equipment", `Amount (${currency})`, "Source", "Rate date", "Confidence"],
    ...lines.map((l) => [l.section, l.description, l.unit, l.quantity, l.rate, l.labourRate, l.materialRate, l.equipmentRate, l.amount, l.source, l.sourceDate ?? "", l.confidence]),
    [], ["", `TOTAL (revision ${r.revision})`, "", "", "", "", "", "", Math.round(r.total)]];
  const csv = rows.map((row) => row.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${slugName(name)}-boq-revision-${r.revision}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** BOQ as a titled PDF: sections, subtotals, rate build-up, provenance. */
export function downloadBoqPdf(data: Detail) {
  const p = data.project!;
  const pdf = new PdfBuilder(false);
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  pdf.frame();
  pdf.text(48, 70, "ARCHSPHERE — BILL OF QUANTITIES", 10, true, 0.4);
  pdf.text(48, 98, p.name.slice(0, 52), 20, true, 0.08);
  pdf.text(48, 120, `${p.type} · ${[p.location, p.country].filter(Boolean).join(", ") || "place not recorded"} · ${p.currency} · ${date}`, 11, false, 0.35);
  let y = 152;
  const sections = [...new Set(data.boq.map((b) => b.section))];
  let subtotal = 0;
  for (const section of sections) {
    const lines = data.boq.filter((b) => b.section === section);
    const sectionTotal = lines.reduce((s, b) => s + b.quantity * b.rate, 0);
    subtotal += sectionTotal;
    if (y > 700) { pdf.newPage(false).frame(); y = 70; }
    pdf.text(48, y, section, 13, true, 0.12);
    pdf.text(450, y, money(p.currency, sectionTotal), 11, true, 0.12);
    y += 8; pdf.line(48, y, 547, y, 0.8, 0.5); y += 18;
    for (const b of lines) {
      if (y > 745) { pdf.newPage(false).frame(); y = 70; }
      y = pdf.paragraph(48, y, b.description, 52, 10, 13, 0.15);
      const split = b.labourRate + b.materialRate + b.equipmentRate > 0
        ? ` · L ${money(p.currency, b.labourRate)} / M ${money(p.currency, b.materialRate)} / E ${money(p.currency, b.equipmentRate)}`
        : "";
      pdf.text(48, y, `${b.quantity.toLocaleString()} ${b.unit} x ${money(p.currency, b.rate)}${split}`, 9, false, 0.4);
      pdf.text(450, y, money(p.currency, b.quantity * b.rate), 10, false, 0.15);
      y += 14;
      pdf.text(48, y, `${b.source || "Rate source not recorded"}${b.sourceDate ? ` · ${b.sourceDate}` : ""} · confidence ${b.confidence}`, 8.5, false, 0.5);
      y += 18;
    }
    y += 10;
  }
  const contingency = subtotal * p.contingencyPct / 100;
  const tax = (subtotal + contingency) * p.taxPct / 100;
  if (y > 680) { pdf.newPage(false).frame(); y = 70; }
  const totalRow = (label: string, value: number, bold = false) => {
    pdf.text(320, y, label, bold ? 12 : 10.5, bold, 0.15);
    pdf.text(450, y, money(p.currency, value), bold ? 12 : 10.5, bold, 0.1);
    y += bold ? 22 : 17;
  };
  totalRow("Subtotal", subtotal);
  totalRow(`Contingency ${p.contingencyPct}%`, contingency);
  totalRow(`Tax / VAT ${p.taxPct}%`, tax);
  totalRow("TOTAL", subtotal + contingency + tax, true);
  y = pdf.paragraph(48, y + 8,
    "Rates carry their source, date and confidence. Quantities measured from the Studio model are " +
    "labelled as such; verify against detailed drawings before ordering. Changes to this bill go " +
    "through BOQ change proposals with a named approver — this PDF is a snapshot, not an approval.",
    100, 9.5, 13, 0.35);
  pdf.titleBlock([
    ["Project", p.name], ["Document", "Bill of quantities"],
    ["Date", date], ["Status", "Working bill — changes by approved proposal"],
  ], "BOQ");
  pdf.download(`${slugName(p.name)}-boq-${data.today}.pdf`);
}
