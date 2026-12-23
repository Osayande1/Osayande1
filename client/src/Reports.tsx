import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { STAGES, fmtDate, money } from "./data";
import { boqSummary, coordinationFlags, gfaOf, type Detail } from "./analysis";
import { PdfBuilder } from "./pdf";
import { Panel } from "./ui";
import { slugName } from "./tools";

/**
 * Advanced project reporting: professional PDF reports generated from the
 * project's actual records — summary, cost, progress, risk, site and
 * handover. Every figure traces to a record with its date; anything not
 * recorded is reported as not recorded, never filled in.
 */
type ReportKind = "summary" | "cost" | "progress" | "risk" | "site" | "handover";

const REPORTS: { kind: ReportKind; label: string; what: string }[] = [
  { kind: "summary", label: "Project summary", what: "Identity, stage, health, key figures, team" },
  { kind: "cost", label: "Cost report", what: "BOQ by section, budget position, valuations, actuals" },
  { kind: "progress", label: "Progress report", what: "Programme, tasks, procurement, deadlines" },
  { kind: "risk", label: "Risk report", what: "Risk register, coordination flags, overdue items" },
  { kind: "site", label: "Site report", what: "Plot, constraints, feasibility inputs, weather record" },
  { kind: "handover", label: "Handover report", what: "Checklist, asset register, service position" },
];

export function ReportsPanel({ data }: { data: Detail }) {
  const p = data.project!;
  const connected = useQuery({
    queryKey: ["connected", p.id],
    queryFn: () => api.getConnected({ projectId: p.id }),
  });
  const ops = useQuery({
    queryKey: ["ops", p.id],
    queryFn: () => api.getProjectOps({ projectId: p.id }),
  });
  const [msg, setMsg] = useState("");
  const ready = Boolean(connected.data && ops.data);
  return (
    <Panel title="Project reports"
      sub="Professional PDF reports generated from this project's actual records, with sources and dates. Figures that are not recorded are reported as not recorded — a report never invents progress, cost or risk.">
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map((r) => (
          <button key={r.kind} type="button" disabled={!ready}
            className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-4 py-3 text-left hover:border-[color-mix(in_srgb,var(--bronze)_70%,transparent)] disabled:opacity-50"
            onClick={() => {
              downloadReport(r.kind, data, connected.data!, ops.data!);
              setMsg(`${r.label} downloaded — generated ${fmtDate(data.today)} from the live project record.`);
            }}>
            <span className="block text-sm font-bold">{r.label} (PDF)</span>
            <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--dim)]">{r.what}</span>
          </button>
        ))}
      </div>
      {!ready && <p className="mt-2 text-xs text-[var(--dim)]" role="status">Reading the full project record before reports can be generated…</p>}
      {msg && <p className="mt-2 text-sm text-[var(--success)]" role="status">{msg}</p>}
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
        Engineering content in these reports is preliminary and uncertified unless a named professional
        approval is recorded against it. Conceptual drawings keep their concept status wherever they are cited.
      </p>
    </Panel>
  );
}

type Connected = Awaited<ReturnType<typeof api.getConnected>>;
type Ops = Awaited<ReturnType<typeof api.getProjectOps>>;

class ReportWriter {
  private pdf = new PdfBuilder(false);
  private y = 0;
  constructor(private title: string, private projectName: string, private date: string) {
    this.pdf.frame();
    this.pdf.text(48, 64, "ARCHSPHERE", 12, true, 0.35);
    this.pdf.text(48, 92, title, 20, true, 0.08);
    this.pdf.text(48, 114, `${projectName} · generated ${date} from the project record`, 10.5, false, 0.4);
    this.y = 146;
  }
  private ensure(lines = 1) {
    if (this.y + lines * 15 > 760) {
      this.pdf.newPage(false).frame();
      this.pdf.text(48, 56, `${this.title} — ${this.projectName}`, 10, true, 0.4);
      this.y = 86;
    }
  }
  heading(text: string) {
    this.ensure(3);
    this.y += 10;
    this.pdf.text(48, this.y, text.toUpperCase(), 11, true, 0.15);
    this.pdf.line(48, this.y + 6, 547, this.y + 6, 0.7, 0.55);
    this.y += 24;
  }
  line(text: string, bold = false) {
    this.ensure(1);
    this.pdf.text(48, this.y, text.slice(0, 108), 10.5, bold, bold ? 0.12 : 0.25);
    this.y += 15;
  }
  para(text: string) {
    this.ensure(2);
    this.y = this.pdf.paragraph(48, this.y, text, 96, 10.5, 15, 0.25) + 4;
  }
  finish(filename: string) {
    this.ensure(4);
    this.y += 8;
    this.pdf.paragraph(48, this.y,
      "Source: the ARCHSPHERE project record as it stood on the generation date above. " +
      "Items described as not recorded were absent from the record, not assumed. " +
      "Engineering figures are preliminary unless a named professional approval is recorded.",
      96, 9, 13, 0.45);
    this.pdf.titleBlock([
      ["Project", this.projectName], ["Report", this.title],
      ["Date", this.date], ["Status", "From live record"],
    ], "Project report");
    this.pdf.download(filename);
  }
}

function downloadReport(kind: ReportKind, data: Detail, connected: Connected, ops: Ops) {
  const p = data.project!;
  const label = REPORTS.find((r) => r.kind === kind)!.label;
  const w = new ReportWriter(label, p.name, fmtDate(data.today));
  const sum = boqSummary(data);
  const m = (v: number) => money(p.currency, v);

  if (kind === "summary") {
    w.heading("Project identity");
    w.line(`${p.name} — ${p.type}`, true);
    w.line(`Location: ${[p.location, p.country].filter(Boolean).join(", ") || "not recorded"} · Jurisdiction: ${p.jurisdiction || "not recorded"}`);
    w.line(`Client: ${p.client || "not recorded"} · Status: ${p.status} · Currency: ${p.currency}`);
    w.line(`Budget: ${p.budget ? m(p.budget) : "not recorded"} · Start: ${p.startDate ? fmtDate(p.startDate) : "not recorded"} · Target: ${p.targetDate ? fmtDate(p.targetDate) : "not recorded"}`);
    if (p.description) w.para(p.description);
    w.heading("Lifecycle position");
    for (const stage of data.stages) {
      const def = STAGES[stage.stage - 1];
      if (def) w.line(`${stage.stage}. ${def.name} — ${stage.status.replace("_", " ")}`);
    }
    w.heading("Key figures from the record");
    w.line(`Modelled area: ${data.rooms.length ? `${gfaOf(data.rooms).toFixed(0)} m2 across ${data.rooms.length} spaces` : "no model recorded"}`);
    w.line(`BOQ total (incl. contingency and tax as set): ${data.boq.length ? m(sum.total) : "no BOQ recorded"}`);
    w.line(`Programme: ${data.schedule.length ? `${Math.round(data.schedule.reduce((s, i) => s + i.progress, 0) / data.schedule.length)}% average progress across ${data.schedule.length} activities` : "no programme recorded"}`);
    w.line(`Open tasks: ${data.tasks.filter((t) => !t.done).length} of ${data.tasks.length} · Documents: ${data.documents.length} · Assets: ${data.assets.length}`);
    w.line(`Coordination flags open: ${coordinationFlags(data).length} · Risks open: ${connected.risks.filter((r) => r.status === "open").length}`);
    w.heading("Team");
    if (!data.team.length) w.line("No team recorded.");
    for (const t of data.team) w.line(`${t.name} — ${t.role}${t.firm ? `, ${t.firm}` : ""}`);
  }

  if (kind === "cost") {
    w.heading("Budget position");
    w.line(`Budget: ${p.budget ? m(p.budget) : "not recorded"}`);
    w.line(`BOQ subtotal: ${m(sum.subtotal)} · Contingency ${p.contingencyPct}%: ${m(sum.contingency)} · Tax ${p.taxPct}%: ${m(sum.tax)}`);
    w.line(`BOQ total: ${m(sum.total)}`, true);
    if (p.budget) w.line(`Against budget: ${sum.total <= p.budget ? `${m(p.budget - sum.total)} headroom` : `${m(sum.total - p.budget)} over budget`}`);
    w.line(`Committed procurement: ${m(sum.committed)} · Delivered/installed: ${m(sum.delivered)} · Quoted not yet committed: ${m(sum.quoted)}`);
    w.heading("BOQ by section");
    const sections = new Map<string, number>();
    for (const b of data.boq) sections.set(b.section, (sections.get(b.section) ?? 0) + b.quantity * b.rate);
    if (!sections.size) w.line("No BOQ lines recorded.");
    for (const [section, value] of [...sections.entries()].sort((a, b) => b[1] - a[1]))
      w.line(`${section}: ${m(value)}`);
    w.heading("Rate provenance");
    const sourced = data.boq.filter((b) => b.source).length;
    w.line(`${sourced} of ${data.boq.length} lines carry a named rate source; ${data.boq.filter((b) => b.sourceDate).length} carry a rate date.`);
    for (const b of data.boq.filter((x) => x.source).slice(0, 12))
      w.line(`- ${b.description.slice(0, 60)}: ${m(b.rate)}/${b.unit} — ${b.source}${b.sourceDate ? `, ${fmtDate(b.sourceDate)}` : ""} (confidence ${b.confidence})`);
    w.heading("Valuations and actual cost");
    if (!ops.valuations.length) w.line("No valuations recorded.");
    for (const v of ops.valuations)
      w.line(`Valuation ${v.number} to ${fmtDate(v.periodEnd)}: gross ${m(v.grossValue)}, retention ${v.retentionPct}%, status ${v.status}${v.certifiedBy ? `, certified by ${v.certifiedBy}` : ""}`);
    const actuals = ops.costEntries.reduce((s, c) => s + c.amount, 0);
    w.line(`Recorded actual cost entries: ${ops.costEntries.length} totalling ${m(actuals)}`);
    const pending = ops.boqProposals.filter((x) => x.status === "pending");
    w.line(`BOQ change proposals awaiting approval: ${pending.length} — the approved budget does not move until a named person decides.`);
  }

  if (kind === "progress") {
    const programme = data.schedule.length
      ? Math.round(data.schedule.reduce((s, i) => s + i.progress, 0) / data.schedule.length) : null;
    w.heading("Programme");
    w.line(programme == null ? "No programme recorded." : `Average progress ${programme}% across ${data.schedule.length} activities.`, true);
    for (const s of data.schedule)
      w.line(`${s.name}: ${s.progress}% · ${fmtDate(s.startDate)} to ${fmtDate(s.endDate)}${s.progress < 100 && s.endDate < data.today ? " · OVERDUE" : ""}`);
    w.heading("Tasks");
    const open = data.tasks.filter((t) => !t.done);
    w.line(`${open.length} open, ${data.tasks.length - open.length} done.`);
    for (const t of open.slice(0, 25))
      w.line(`- [${t.division}] ${t.title}${t.assignee ? ` — ${t.assignee}` : ""}${t.dueDate ? `, due ${fmtDate(t.dueDate)}${t.dueDate < data.today ? " (overdue)" : ""}` : ""}`);
    w.heading("Procurement");
    if (!data.procurement.length) w.line("No procurement recorded.");
    for (const o of data.procurement)
      w.line(`${o.item}: ${o.quantity} ${o.unit} at ${m(o.unitCost)} — ${o.status}${o.supplier ? `, ${o.supplier}` : ""}${o.neededBy ? `, needed by ${fmtDate(o.neededBy)}` : ""}`);
    w.heading("Stage position");
    for (const stage of data.stages) {
      const def = STAGES[stage.stage - 1];
      if (def && stage.status !== "not_started") w.line(`${def.name}: ${stage.status.replace("_", " ")}`);
    }
  }

  if (kind === "risk") {
    w.heading("Risk register");
    if (!connected.risks.length) w.line("No risks recorded in the register.");
    for (const r of [...connected.risks].sort((a, b) => b.likelihood * b.impact - a.likelihood * a.impact)) {
      w.line(`${r.title} — exposure ${r.likelihood}x${r.impact} (${r.status})`, true);
      w.line(`  Category ${r.category} · Owner ${r.owner || "not recorded"}${r.reviewDate ? ` · Review ${fmtDate(r.reviewDate)}` : ""}`);
      if (r.mitigation) w.para(`  Mitigation: ${r.mitigation}`);
    }
    w.heading("Coordination flags from the model");
    const flags = coordinationFlags(data);
    if (!flags.length) w.line("Clean coordination run against the recorded model.");
    for (const f of flags) w.line(`[${f.severity.toUpperCase()}] ${f.title} — ${f.detail}`);
    w.heading("Overdue and attention items");
    const overdueTasks = data.tasks.filter((t) => !t.done && t.dueDate && t.dueDate < data.today);
    const overdueSchedule = data.schedule.filter((s) => s.progress < 100 && s.endDate < data.today);
    const overdueService = data.assets.filter((a) => a.nextService && a.nextService < data.today);
    w.line(`Overdue tasks: ${overdueTasks.length} · Overdue programme activities: ${overdueSchedule.length} · Assets overdue for service: ${overdueService.length}`);
    for (const t of overdueTasks.slice(0, 10)) w.line(`- Task: ${t.title} (due ${fmtDate(t.dueDate!)})`);
    for (const s of overdueSchedule.slice(0, 10)) w.line(`- Programme: ${s.name} at ${s.progress}% (due ${fmtDate(s.endDate)})`);
    for (const a of overdueService.slice(0, 10)) w.line(`- Asset: ${a.name} service due ${fmtDate(a.nextService!)}`);
    w.heading("Checks");
    w.line(data.checks.length
      ? `${data.checks.filter((c) => c.status === "pass").length} passed, ${data.checks.filter((c) => c.status === "fail").length} failed, ${data.checks.filter((c) => c.status === "pending").length} pending of ${data.checks.length} recorded checks.`
      : "No engineering checks recorded.");
    for (const c of data.checks.filter((x) => x.status === "fail"))
      w.line(`- FAILED: ${c.title}${c.notes ? ` — ${c.notes}` : ""}`);
  }

  if (kind === "site") {
    const site = data.site;
    w.heading("Place");
    w.line(`Location: ${[p.location, p.country].filter(Boolean).join(", ") || "not recorded"}`);
    w.line(`Coordinates: ${p.latitude != null && p.longitude != null ? `${p.latitude}, ${p.longitude}` : "not recorded — weather and climate cannot load without them"}`);
    w.line(`Jurisdiction: ${p.jurisdiction || "not recorded"} · Regulatory context: ${p.regulatoryContext || "not recorded"}`);
    w.heading("Plot and constraints");
    if (!site) {
      w.line("No site analysis recorded yet.");
    } else {
      w.line(`Plot: ${site.plotWidth && site.plotLength ? `${site.plotWidth} x ${site.plotLength} m (${(site.plotWidth * site.plotLength).toFixed(0)} m2)` : p.plotArea ? `${p.plotArea} m2` : "dimensions not recorded"}`);
      w.line(`Orientation: ${site.orientation || "not recorded"} · Terrain: ${site.terrain || "not recorded"} · Soil: ${site.soil || "not recorded"}`);
      w.line(`Flood risk: ${site.floodRisk} · Access: ${site.accessRoad || "not recorded"} · Zoning: ${site.zoning || "not recorded"}`);
      w.line(`Setbacks (front/side/rear): ${site.setbackFront ?? "?"} / ${site.setbackSide ?? "?"} / ${site.setbackRear ?? "?"} m · Max coverage: ${site.maxCoveragePct != null ? `${site.maxCoveragePct}%` : "not recorded"} · Max floors: ${site.maxFloors ?? "not recorded"}`);
      w.line(`Utilities: ${site.utilities || "not recorded"}`);
      if (site.constraints) w.para(`Constraints: ${site.constraints}`);
      w.heading("Feasibility inputs (as recorded)");
      w.line(`Land cost: ${site.landCost != null ? m(site.landCost) : "not recorded"} · Build cost per m2: ${site.buildCostPerM2 != null ? m(site.buildCostPerM2) : "not recorded"} · Expected value: ${site.expectedValue != null ? m(site.expectedValue) : "not recorded"}`);
      w.para("Feasibility arithmetic is computed live in Site from these inputs. This report records the inputs and their presence; it does not certify viability, planning compliance or ground conditions.");
    }
    w.heading("Model against site");
    w.line(`Modelled area: ${data.rooms.length ? `${gfaOf(data.rooms).toFixed(0)} m2 across ${data.rooms.length} spaces` : "no model recorded"}`);
  }

  if (kind === "handover") {
    w.heading("Handover checklist");
    const applicable = ops.handover.filter((h) => h.status !== "na");
    w.line(ops.handover.length
      ? `${applicable.filter((h) => h.status === "received").length} of ${applicable.length} applicable items received.`
      : "Handover checklist is empty — generate it from the model in Twin.");
    for (const h of ops.handover)
      w.line(`[${h.status.toUpperCase()}] ${h.title} (${h.category})${h.responsible ? ` — ${h.responsible}` : ""}${h.notes ? ` · ${h.notes}` : ""}`);
    w.heading("Asset register");
    if (!data.assets.length) w.line("No assets registered.");
    for (const a of data.assets)
      w.line(`${a.name} — ${a.system}${a.locationInBuilding ? `, ${a.locationInBuilding}` : ""} · condition ${a.condition || "not recorded"}${a.installedDate ? ` · installed ${fmtDate(a.installedDate)}` : ""}${a.warrantyEnd ? ` · warranty to ${fmtDate(a.warrantyEnd)}` : ""}${a.nextService ? ` · next service ${fmtDate(a.nextService)}` : ""}`);
    w.heading("Maintenance position");
    const overdue = data.assets.filter((a) => a.nextService && a.nextService < data.today);
    w.line(`Assets overdue for service: ${overdue.length}. Maintenance records: ${data.maintenance.length}. Meter readings recorded: ${ops.readings.length} (recorded readings only — no live sensor feed is connected).`);
    for (const a of overdue) w.line(`- ${a.name}: service due ${fmtDate(a.nextService!)}`);
  }

  w.finish(`${slugName(p.name)}-${kind}-report-${data.today}.pdf`);
}

