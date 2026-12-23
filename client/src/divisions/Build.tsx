import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { PROC_STATUSES, UNITS, boqSectionsForType, compactMoney, daysFrom, dueLabel, fmtDate, money, scheduleTemplateForType } from "../data";
import { boqSummary, costPerM2, gfaOf, type Detail } from "../analysis";
import { DeleteBtn, Empty, ErrorLine, FIELDS, Field, Panel, ProgressBar, errMsg, ghostBtn, inputCls, primaryBtn } from "../ui";
import { MaterialQuantity } from "../Materials";
import { CommonDataEnvironment, FourDProgramme } from "../BuildCde";
import { FieldLoop, RfiChain } from "../BuildField";
import { BoqControlPanel, downloadBoqPdf } from "../BuildBoqTools";

export function BuildDivision({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const sum = boqSummary(data);
  const perM2 = costPerM2(data);
  const cards: { label: string; value: string; note?: string; warn?: boolean }[] = [
    { label: "Budget", value: p.budget != null ? compactMoney(p.currency, p.budget) : "Not set", note: p.budget != null ? money(p.currency, p.budget) : "Edit project details" },
    { label: "BOQ total", value: data.boq.length ? compactMoney(p.currency, sum.total) : "No lines",
      note: p.budget && data.boq.length ? `${((sum.total / p.budget) * 100).toFixed(0)}% of budget` : perM2 ?? undefined,
      warn: !!(p.budget && sum.total > p.budget) },
    { label: "Committed", value: sum.committed ? compactMoney(p.currency, sum.committed) : "—",
      note: sum.total && sum.committed ? `${((sum.committed / sum.total) * 100).toFixed(0)}% of BOQ ordered` : "Orders placed" },
    { label: "Delivered", value: sum.delivered ? compactMoney(p.currency, sum.delivered) : "—", note: "On site or installed" },
  ];
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] sm:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className={`px-4 py-3 ${c.warn ? "bg-red-500/[0.07]" : "bg-[var(--surface)]"}`}>
            <dt className="font-mono text-[11px] uppercase tracking-wide text-[var(--dim)]">{c.label}</dt>
            <dd className={`mt-0.5 text-xl font-bold ${c.warn ? "text-red-600 dark:text-red-400" : ""}`}>{c.value}</dd>
            {c.note && <dd className="truncate text-xs text-[var(--dim)]" title={c.note}>{c.note}</dd>}
          </div>
        ))}
      </dl>
      {p.budget != null && data.boq.length > 0 && (
        <div>
          <div className="flex flex-wrap justify-between gap-2 font-mono text-xs text-[var(--dim)]">
            <span>BOQ AGAINST BUDGET{perM2 ? ` · ${perM2} OF FLOOR AREA` : ""}</span>
            <span className={sum.total > p.budget ? "font-bold text-red-600 dark:text-red-400" : ""}>
              {sum.total > p.budget
                ? `${money(p.currency, sum.total - p.budget)} OVER`
                : `${money(p.currency, p.budget - sum.total)} HEADROOM`}
            </span>
          </div>
          <div className="relative mt-1.5">
            <ProgressBar pct={(sum.total / p.budget) * 100} color={sum.total > p.budget ? "#d64545" : "#2fb6d9"}
              label={`Bill of quantities is ${((sum.total / p.budget) * 100).toFixed(0)} percent of budget`} />
            {sum.committed > 0 && (
              <div className="absolute inset-y-0 left-0 rounded-full bg-[#0c1a2e] dark:bg-white"
                style={{ width: `${Math.min(100, (sum.committed / p.budget) * 100)}%`, height: 4, top: 2 }} aria-hidden />
            )}
          </div>
          {sum.committed > 0 && <p className="mt-1 text-xs text-[var(--dim)]">Dark line: value already committed in procurement.</p>}
          {sum.total <= p.budget && sum.total >= p.budget * 0.9 && (
            <p className="mt-2 rounded-md border border-[#e8a13a]/60 bg-[#e8a13a]/[0.08] px-3 py-2 text-sm" role="alert">
              <span className="font-bold">Budget alert:</span> the BOQ is at {((sum.total / p.budget) * 100).toFixed(0)}% of
              budget with {money(p.currency, p.budget - sum.total)} headroom. Any further change should
              arrive as a BOQ proposal for a named approver, not a quiet edit.
            </p>
          )}
          {sum.total > p.budget && (
            <p className="mt-2 rounded-md border border-red-400/60 bg-red-500/[0.06] px-3 py-2 text-sm" role="alert">
              <span className="font-bold">Over budget by {money(p.currency, sum.total - p.budget)}.</span>{" "}
              Freeze a BOQ revision so the position is on record, then work the proposals below.
            </p>
          )}
        </div>
      )}
      <MaterialQuantity data={data} invalidate={invalidate} goTab={goTab} />
      <Boq data={data} invalidate={invalidate} goTab={goTab} />
      <BoqControlPanel data={data} invalidate={invalidate} />
      <FourDProgramme data={data} invalidate={invalidate} goTab={goTab} />
      <Programme data={data} invalidate={invalidate} />
      <CommonDataEnvironment data={data} invalidate={invalidate} />
      <RfiChain data={data} invalidate={invalidate} />
      <FieldLoop data={data} invalidate={invalidate} />
      <Procurement data={data} invalidate={invalidate} goTab={goTab} />
    </div>
  );
}

/* ---------------- BOQ ---------------- */

function Boq({ data, invalidate, goTab }: { data: Detail; invalidate: () => void; goTab: (t: string) => void }) {
  const p = data.project!;
  const sum = boqSummary(data);
  const boqSections = boqSectionsForType(data.project!.type);
  const [section, setSection] = useState(boqSections[3] ?? boqSections[0]!);
  const [description, setDescription] = useState("");
  const [unit, setUnit] = useState("m²");
  const [quantity, setQuantity] = useState("");
  const [rate, setRate] = useState("");
  const [source, setSource] = useState("");
  const [sourceDate, setSourceDate] = useState("");
  const [confidence, setConfidence] = useState<"unknown" | "low" | "medium" | "high">("unknown");
  const [labour, setLabour] = useState("");
  const [material, setMaterial] = useState("");
  const [equipment, setEquipment] = useState("");
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [contingency, setContingency] = useState(String(p.contingencyPct));
  const [tax, setTax] = useState(String(p.taxPct));

  const add = useMutation({
    mutationFn: () => api.addBoqItem({
      projectId: p.id, section, description: description.trim(), unit,
      quantity: Number(quantity), rate: Number(rate),
      source: source.trim(), sourceDate: sourceDate || null, confidence,
      labourRate: Number(labour) || 0, materialRate: Number(material) || 0,
      equipmentRate: Number(equipment) || 0,
    }),
    onSuccess: () => { setDescription(""); setQuantity(""); setRate(""); setSource(""); setSourceDate(""); setConfidence("unknown"); setLabour(""); setMaterial(""); setEquipment(""); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't add the line.")),
    onSettled: invalidate,
  });
  const settings = useMutation({
    mutationFn: () => api.setCostSettings({ id: p.id, contingencyPct: Number(contingency) || 0, taxPct: Number(tax) || 0 }),
    onError: (e) => setError(errMsg(e, "Couldn't save those percentages.")),
    onSettled: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: number) => api.deleteBoqItem({ id }), onSettled: invalidate });

  const visible = data.boq.filter((b) => `${b.description} ${b.section}`.toLowerCase().includes(query.toLowerCase()));
  const sections = boqSections.filter((s) => visible.some((b) => b.section === s))
    .concat([...new Set(visible.map((b) => b.section))].filter((s) => !boqSections.includes(s)));

  const exportCsv = () => {
    const rows = [["Section", "Description", "Unit", "Quantity", `Rate (${p.currency})`, "Labour", "Material", "Equipment", `Amount (${p.currency})`, "Rate source", "Rate date", "Confidence"]];
    for (const b of data.boq) rows.push([b.section, b.description, b.unit, String(b.quantity), String(b.rate), String(b.labourRate), String(b.materialRate), String(b.equipmentRate), String(b.quantity * b.rate), b.source, b.sourceDate ?? "", b.confidence]);
    rows.push([], ["", "Subtotal", "", "", "", String(Math.round(sum.subtotal))],
      ["", `Contingency ${p.contingencyPct}%`, "", "", "", String(Math.round(sum.contingency))],
      ["", `Tax ${p.taxPct}%`, "", "", "", String(Math.round(sum.tax))],
      ["", "TOTAL", "", "", "", String(Math.round(sum.total))]);
    const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `${p.name.replace(/[^\w]+/g, "-")}-BOQ.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Panel id="build-boq" title="Bill of quantities"
      sub={gfaOf(data.rooms) ? "Sectioned for this project type, totalled against budget, and fed by the Studio takeoff. Every rate carries source, date and confidence." : "Sectioned for this project type and totalled against budget. Model it in Studio and measured quantities can flow in, priced from your own quotations."}
      action={data.boq.length ? (
        <span className="flex flex-wrap gap-2">
          <button type="button" onClick={() => downloadBoqPdf(data)} className={ghostBtn}>Export PDF</button>
          <button type="button" onClick={exportCsv} className={ghostBtn}>Export CSV</button>
        </span>
      ) : undefined}>
      <form className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_84px_100px_130px_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!description.trim()) { setError("Describe the work or material first."); return; }
          if (!(Number(quantity) > 0) || rate === "" || Number(rate) < 0) { setError("Quantity must be above zero, and the rate can't be blank."); return; }
          add.mutate();
        }}>
        <Field label="Section">
          <select value={section} onChange={(e) => setSection(e.target.value)} className={inputCls}>
            {boqSections.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Description">
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Measured item for this project type" className={inputCls} {...FIELDS.addBoqItem.description} />
        </Field>
        <Field label="Unit">
          <select value={unit} onChange={(e) => setUnit(e.target.value)} className={inputCls}>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </select>
        </Field>
        <Field label="Quantity"><input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} step="any" placeholder="420" className={inputCls} {...FIELDS.addBoqItem.quantity} /></Field>
        <Field label={`Rate (${p.currency})`}><input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} step="any" placeholder="18500" className={inputCls} {...FIELDS.addBoqItem.rate} /></Field>
        <button type="submit" disabled={add.isPending} className={`${primaryBtn} self-end`}>Add line</button>
        <Field label="Rate source (quotation / supplier)">
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Dangote depot quote, QS estimate…" className={inputCls} {...FIELDS.addBoqItem.source} />
        </Field>
        <Field label="Rate date">
          <input type="date" value={sourceDate} onChange={(e) => setSourceDate(e.target.value)} className={inputCls} aria-label="Date the rate was quoted" />
        </Field>
        <Field label="Confidence">
          <select value={confidence} onChange={(e) => setConfidence(e.target.value as typeof confidence)} className={inputCls} aria-label="Rate confidence">
            <option value="unknown">Unknown</option>
            <option value="low">Low — allowance</option>
            <option value="medium">Medium — recent quote</option>
            <option value="high">High — firm / awarded</option>
          </select>
        </Field>
        <Field label={`Labour rate (${p.currency})`}>
          <input inputMode="decimal" step="any" value={labour} onChange={(e) => setLabour(e.target.value)} placeholder="Optional" className={inputCls} {...FIELDS.addBoqItem.labourRate} />
        </Field>
        <Field label={`Material rate (${p.currency})`}>
          <input inputMode="decimal" step="any" value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Optional" className={inputCls} {...FIELDS.addBoqItem.materialRate} />
        </Field>
        <Field label={`Equipment rate (${p.currency})`}>
          <input inputMode="decimal" step="any" value={equipment} onChange={(e) => setEquipment(e.target.value)} placeholder="Optional" className={inputCls} {...FIELDS.addBoqItem.equipmentRate} />
        </Field>
        <p className="self-end text-xs leading-relaxed text-slate-500 sm:col-span-3">
          Source, date and confidence travel with the rate into validation, the agents and the
          exports. The labour/material/equipment build-up is optional, but if recorded it must
          add up to the rate — ARCHSPHERE checks the arithmetic.
        </p>
      </form>
      <ErrorLine error={error} />

      {data.boq.length === 0 ? (
        <Empty title="No lines yet">
          Add quantities by hand, or open <button type="button" onClick={() => goTab("studio")} className="font-semibold text-[var(--accent)]">Studio</button> and
          send measured lines across from the model. Prices can come from your{" "}
          <button type="button" onClick={() => goTab("connect")} className="font-semibold text-[var(--accent)]">Connect marketplace</button>.
        </Empty>
      ) : (
        <>
          {data.boq.length > 6 && (
            <input aria-label="Search the bill of quantities" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search lines…" className={`${inputCls} mt-5`} />
          )}
          <div className="mt-5 space-y-6">
            {sections.map((s) => {
              const lines = visible.filter((b) => b.section === s);
              const subtotal = lines.reduce((x, b) => x + b.quantity * b.rate, 0);
              return (
                <div key={s}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[var(--ink)] pb-1.5 dark:border-[#2fb6d9]">
                    <h4 className="font-bold tracking-tight">{s}</h4>
                    <p className="font-mono text-sm">
                      {money(p.currency, subtotal)}
                      {sum.subtotal > 0 && <span className="text-[var(--dim)]"> · {((subtotal / sum.subtotal) * 100).toFixed(0)}%</span>}
                    </p>
                  </div>
                  <div className="divide-y divide-[var(--border)]">
                    {lines.map((b) => editingId === b.id ? (
                      <BoqEditor key={b.id} line={b} currency={p.currency} projectType={p.type} invalidate={invalidate} onDone={() => setEditingId(null)} />
                    ) : (
                      <div key={b.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5">
                        <span className="min-w-0 flex-1">
                          <span className="font-medium">{b.description}</span>
                          {b.source && <span className="ml-2 rounded-full bg-[#2fb6d9]/12 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0b5a73] dark:text-[#7fd4ec]">{b.source.toUpperCase()}</span>}
                          {b.rate === 0 && <span className="ml-2 font-mono text-[10px] font-bold text-[#8a5a06] dark:text-[#e8a13a]">UNPRICED</span>}
                          {b.rate > 0 && !b.source && <span className="ml-2 font-mono text-[10px] font-bold text-[#e8a13a]">NO RATE SOURCE</span>}
                          <span className="block text-[11px] leading-snug text-slate-500">
                            {b.labourRate + b.materialRate + b.equipmentRate > 0
                              ? `Build-up L ${money(p.currency, b.labourRate)} · M ${money(p.currency, b.materialRate)} · E ${money(p.currency, b.equipmentRate)} · `
                              : ""}
                            {b.sourceDate ? `Rate dated ${b.sourceDate}` : "Rate date not recorded"}
                            {b.confidence !== "unknown" ? ` · ${b.confidence} confidence` : " · confidence unknown"}
                            {b.updatedAt ? ` · last changed ${b.updatedAt.slice(0, 10)}` : ""}
                          </span>
                        </span>
                        <span className="font-mono text-[12px] text-[var(--dim)]">
                          {b.quantity.toLocaleString()} {b.unit} × {money(p.currency, b.rate)}
                        </span>
                        <span className="w-36 text-right font-mono text-sm font-semibold">{money(p.currency, b.quantity * b.rate)}</span>
                        <button type="button" onClick={() => setEditingId(b.id)} className="min-h-9 px-2 font-mono text-xs text-[var(--accent)]">EDIT</button>
                        <DeleteBtn label={`Delete BOQ line ${b.description}`} onClick={() => remove.mutate(b.id)} />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-6 rounded-xl bg-[var(--bg)] p-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between"><span className="text-[var(--dim)]">Subtotal</span><span className="font-mono">{money(p.currency, sum.subtotal)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--dim)]">Contingency {p.contingencyPct}%</span><span className="font-mono">{money(p.currency, sum.contingency)}</span></div>
              <div className="flex justify-between"><span className="text-[var(--dim)]">Tax / VAT {p.taxPct}%</span><span className="font-mono">{money(p.currency, sum.tax)}</span></div>
              <div className="flex justify-between border-t border-[var(--border)] pt-2 text-base font-bold">
                <span>Total</span><span className="font-mono">{money(p.currency, sum.total)}</span>
              </div>
            </div>
            <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); settings.mutate(); }}>
              <Field label="Contingency %"><input inputMode="decimal" step="any" value={contingency} onChange={(e) => setContingency(e.target.value)} className={`${inputCls} w-28`} {...FIELDS.setCostSettings.contingencyPct} /></Field>
              <Field label="Tax / VAT %"><input inputMode="decimal" step="any" value={tax} onChange={(e) => setTax(e.target.value)} className={`${inputCls} w-28`} {...FIELDS.setCostSettings.taxPct} /></Field>
              <button type="submit" disabled={settings.isPending} className={ghostBtn}>Apply</button>
            </form>
          </div>
        </>
      )}
    </Panel>
  );
}

function BoqEditor({ line, currency, projectType, invalidate, onDone }: {
  line: Detail["boq"][number]; currency: string; projectType: string; invalidate: () => void; onDone: () => void;
}) {
  const [f, setF] = useState({
    ...line, quantity: String(line.quantity), rate: String(line.rate),
    sourceDate: line.sourceDate ?? "",
    labourRate: String(line.labourRate || ""), materialRate: String(line.materialRate || ""),
    equipmentRate: String(line.equipmentRate || ""),
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.updateBoqItem({
      id: line.id, section: f.section, description: f.description.trim(), unit: f.unit,
      quantity: Number(f.quantity), rate: Number(f.rate),
      source: f.source.trim(), sourceDate: f.sourceDate || null, confidence: f.confidence,
      labourRate: Number(f.labourRate) || 0, materialRate: Number(f.materialRate) || 0,
      equipmentRate: Number(f.equipmentRate) || 0,
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the line.")),
    onSettled: invalidate,
  });
  return (
    <form className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_80px_96px_120px_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!f.description.trim() || !(Number(f.quantity) > 0) || f.rate === "") { setError("Description, quantity and rate are all needed."); return; }
        save.mutate();
      }}>
      <Field label="Section">
        <select value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} className={inputCls}>
          {[...new Set([f.section, ...boqSectionsForType(projectType)])].map((s) => <option key={s}>{s}</option>)}
        </select>
      </Field>
      <Field label="Description"><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={inputCls} {...FIELDS.updateBoqItem.description} /></Field>
      <Field label="Unit">
        <select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} className={inputCls}>
          {[...new Set([f.unit, ...UNITS])].map((u) => <option key={u}>{u}</option>)}
        </select>
      </Field>
      <Field label="Quantity"><input inputMode="decimal" step="any" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} className={inputCls} {...FIELDS.updateBoqItem.quantity} /></Field>
      <Field label={`Rate (${currency})`}><input inputMode="decimal" step="any" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} className={inputCls} {...FIELDS.updateBoqItem.rate} /></Field>
      <Field label="Rate source">
        <input value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="Quotation / supplier" className={inputCls} {...FIELDS.updateBoqItem.source} />
      </Field>
      <Field label="Rate date">
        <input type="date" value={f.sourceDate} onChange={(e) => setF({ ...f, sourceDate: e.target.value })} className={inputCls} aria-label="Date the rate was quoted" />
      </Field>
      <Field label="Confidence">
        <select value={f.confidence} onChange={(e) => setF({ ...f, confidence: e.target.value as typeof f.confidence })} className={inputCls} aria-label="Rate confidence">
          <option value="unknown">Unknown</option>
          <option value="low">Low — allowance</option>
          <option value="medium">Medium — recent quote</option>
          <option value="high">High — firm / awarded</option>
        </select>
      </Field>
      <Field label={`Labour (${currency})`}><input inputMode="decimal" step="any" value={f.labourRate} onChange={(e) => setF({ ...f, labourRate: e.target.value })} placeholder="Optional" className={inputCls} {...FIELDS.updateBoqItem.labourRate} /></Field>
      <Field label={`Material (${currency})`}><input inputMode="decimal" step="any" value={f.materialRate} onChange={(e) => setF({ ...f, materialRate: e.target.value })} placeholder="Optional" className={inputCls} {...FIELDS.updateBoqItem.materialRate} /></Field>
      <Field label={`Equipment (${currency})`}><input inputMode="decimal" step="any" value={f.equipmentRate} onChange={(e) => setF({ ...f, equipmentRate: e.target.value })} placeholder="Optional" className={inputCls} {...FIELDS.updateBoqItem.equipmentRate} /></Field>
      <div className="flex gap-1.5 self-end">
        <button type="submit" disabled={save.isPending} className={primaryBtn}>Save</button>
        <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
      </div>
      <div className="sm:col-span-6"><ErrorLine error={error} /></div>
    </form>
  );
}

/* ---------------- Programme (Gantt) ---------------- */

const addDays = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

function Programme({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const items = data.schedule;
  const [name, setName] = useState("");
  const [start, setStart] = useState(data.today);
  const [end, setEnd] = useState(addDays(data.today, 28));
  const [error, setError] = useState("");
  const [templateStart, setTemplateStart] = useState(p.startDate ?? data.today);
  const [editingId, setEditingId] = useState<number | null>(null);

  const add = useMutation({
    mutationFn: (batch: { name: string; startDate: string; endDate: string; progress: number }[]) =>
      api.addScheduleItems({ projectId: p.id, items: batch }),
    onSuccess: () => { setName(""); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't add the programme item.")),
    onSettled: invalidate,
  });
  const remove = useMutation({ mutationFn: (id: number) => api.deleteScheduleItem({ id }), onSettled: invalidate });
  const update = useMutation({
    mutationFn: (i: Detail["schedule"][number]) => api.updateScheduleItem(i),
    onError: (e) => setError(errMsg(e, "Couldn't save that item.")),
    onSettled: invalidate,
  });

  const loadTemplate = () => {
    let cursor = templateStart;
    const batch = scheduleTemplateForType(data.project!.type).map((phase) => {
      const item = { name: phase.name, startDate: cursor, endDate: addDays(cursor, phase.weeks * 7 - 1), progress: 0 };
      cursor = addDays(cursor, phase.weeks * 7);
      return item;
    });
    add.mutate(batch);
  };

  const min = items.length ? items.reduce((a, i) => (i.startDate < a ? i.startDate : a), items[0]!.startDate) : data.today;
  const max = items.length ? items.reduce((a, i) => (i.endDate > a ? i.endDate : a), items[0]!.endDate) : data.today;
  const span = Math.max(1, daysFrom(min, max) + 1);
  const pct = (date: string) => (daysFrom(min, date) / span) * 100;
  const todayInRange = data.today >= min && data.today <= max;
  const months: { label: string; left: number }[] = [];
  if (items.length) {
    let cursor = `${min.slice(0, 7)}-01`;
    while (cursor <= max) {
      if (cursor >= min || months.length === 0)
        months.push({
          label: new Date(`${cursor}T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" }),
          left: Math.max(0, pct(cursor)),
        });
      const d = new Date(`${cursor}T00:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + 1);
      cursor = d.toISOString().slice(0, 10);
    }
  }
  const overall = items.length ? Math.round(items.reduce((s, i) => s + i.progress, 0) / items.length) : 0;
  const late = items.filter((i) => i.progress < 100 && i.endDate < data.today).length;

  return (
    <Panel id="build-programme" title="Construction programme"
      sub={items.length
        ? `${fmtDate(min)} to ${fmtDate(max)} · ${overall}% complete overall${late ? ` · ${late} item${late === 1 ? "" : "s"} past finish date` : ""}. Slide progress as work happens on site.`
        : "Phases with real dates, drawn as a Gantt. Late work turns red and lands on the dashboard's attention list."}>
      {items.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[var(--border)] px-5 py-5">
          <p className="font-semibold">Start from a standard sequence</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Nine phases from approvals to handover, laid end to end from the date you choose.
            Every date stays editable — the template is a first draft, not a promise.
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <Field label="Programme starts">
              <input type="date" value={templateStart} onChange={(e) => setTemplateStart(e.target.value)} className={inputCls} />
            </Field>
            <button type="button" disabled={add.isPending || !templateStart} onClick={loadTemplate} className={primaryBtn}>
              Build the programme
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-5">
          <div className="relative ml-0 h-5 sm:ml-44">
            {months.filter((_, i) => months.length <= 8 || i % 2 === 0).map((m) => (
              <span key={m.label + m.left} className="absolute -translate-x-1/2 font-mono text-[10px] text-[var(--dim)]" style={{ left: `${m.left}%` }}>
                {m.label}
              </span>
            ))}
          </div>
          <div className="relative space-y-1.5">
            {todayInRange && (
              <div className="pointer-events-none absolute inset-y-0 z-10 hidden sm:block" style={{ left: `calc(11rem + (100% - 11rem) * ${pct(data.today) / 100})` }} aria-hidden>
                <div className="h-full w-px bg-[#e8a13a]" />
                <span className="absolute -top-1 left-1 font-mono text-[9px] font-bold text-[#8a5a06] dark:text-[#e8a13a]">TODAY</span>
              </div>
            )}
            {items.map((i) => {
              const isLate = i.progress < 100 && i.endDate < data.today;
              const left = pct(i.startDate);
              const width = Math.max(1.5, ((daysFrom(i.startDate, i.endDate) + 1) / span) * 100);
              return (
                <div key={i.id}>
                  <div className="grid items-center gap-1 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-0">
                    <button type="button" onClick={() => setEditingId(editingId === i.id ? null : i.id)}
                      className="pr-3 text-left text-sm font-medium leading-tight" title={`${i.name} — tap to edit`}>
                      {i.milestone ? "◆ " : ""}{i.name}
                      <span className={`ml-1.5 font-mono text-[11px] ${isLate ? "font-bold text-red-600 dark:text-red-400" : "text-[var(--dim)]"}`}>
                        {i.progress}%{isLate ? " LATE" : ""}
                        {i.baselineEnd && daysFrom(i.baselineEnd, i.endDate) > 0
                          ? ` · +${daysFrom(i.baselineEnd, i.endDate)}d vs baseline` : ""}
                        {i.assignee ? ` · ${i.assignee}` : ""}
                      </span>
                    </button>
                    <div className="relative h-7 rounded-md bg-[var(--bg)]">
                      {i.milestone && (
                        <span className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 text-[#dcb87a]"
                          style={{ left: `${left + width}%` }} aria-hidden>◆</span>
                      )}
                      <div className={`absolute inset-y-1 overflow-hidden rounded ${isLate ? "bg-red-500/25" : "bg-[#2fb6d9]/25"}`}
                        style={{ left: `${left}%`, width: `${width}%` }}
                        role="img" aria-label={`${i.name}: ${fmtDate(i.startDate)} to ${fmtDate(i.endDate)}, ${i.progress} percent complete${isLate ? ", late" : ""}`}>
                        <div className={`h-full ${i.progress === 100 ? "bg-emerald-500" : isLate ? "bg-red-500" : "bg-[#2fb6d9]"}`} style={{ width: `${i.progress}%` }} />
                      </div>
                    </div>
                  </div>
                  {editingId === i.id && (
                    <ScheduleEditor item={i} today={data.today}
                      onSave={(v) => { update.mutate(v); setEditingId(null); }}
                      onDelete={() => { remove.mutate(i.id); setEditingId(null); }}
                      onProgress={(progress) => update.mutate({ ...i, progress })} />
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-[var(--dim)]">Tap a phase name to change its dates or progress. The amber line is today.</p>
        </div>
      )}

      <form className="mt-6 grid gap-2 sm:grid-cols-[minmax(0,1.6fr)_160px_160px_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) { setError("Name the phase first."); return; }
          if (!start || !end) { setError("Both dates are needed."); return; }
          add.mutate([{ name: name.trim(), startDate: start, endDate: end, progress: 0 }]);
        }}>
        <Field label="Add a phase"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Borehole & water storage" className={inputCls} {...FIELDS.addScheduleItems.items.name} /></Field>
        <Field label="Starts"><input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} /></Field>
        <Field label="Finishes"><input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={inputCls} /></Field>
        <button type="submit" disabled={add.isPending} className={`${primaryBtn} self-end`}>Add phase</button>
      </form>
      <ErrorLine error={error} />
    </Panel>
  );
}

function ScheduleEditor({ item, today, onSave, onDelete, onProgress }: {
  item: Detail["schedule"][number]; today: string;
  onSave: (i: Detail["schedule"][number]) => void; onDelete: () => void; onProgress: (n: number) => void;
}) {
  const [f, setF] = useState(item);
  const days = daysFrom(today, item.endDate);
  return (
    <div className="mb-2 mt-1 rounded-xl bg-[var(--bg)] p-4 sm:ml-44">
      <p className="font-mono text-xs text-[var(--dim)]">
        {fmtDate(item.startDate).toUpperCase()} → {fmtDate(item.endDate).toUpperCase()} · {daysFrom(item.startDate, item.endDate) + 1} DAYS
        {item.progress < 100 ? ` · ${dueLabel(days).toUpperCase()}` : " · COMPLETE"}
      </p>
      <label className="mt-3 block">
        <span className="text-xs font-semibold uppercase tracking-wide text-[var(--dim)]">Progress — {f.progress}%</span>
        <input type="range" min={0} max={100} step={5} value={f.progress}
          onChange={(e) => setF({ ...f, progress: Number(e.target.value) })}
          onPointerUp={() => onProgress(f.progress)} onKeyUp={() => onProgress(f.progress)}
          className="mt-1 w-full accent-[#0e7ea3]" aria-label={`Progress of ${item.name}`} />
      </label>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} {...FIELDS.updateScheduleItem.name} /></Field>
        <Field label="Starts"><input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} className={inputCls} /></Field>
        <Field label="Finishes"><input type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} className={inputCls} /></Field>
        <Field label="Baseline start"><input type="date" value={f.baselineStart ?? ""} onChange={(e) => setF({ ...f, baselineStart: e.target.value || null })} className={inputCls} aria-label="Baseline start date" /></Field>
        <Field label="Baseline finish"><input type="date" value={f.baselineEnd ?? ""} onChange={(e) => setF({ ...f, baselineEnd: e.target.value || null })} className={inputCls} aria-label="Baseline finish date" /></Field>
        <Field label="Assignee"><input value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })} placeholder="Person or firm responsible" className={inputCls} {...FIELDS.updateScheduleItem.assignee} /></Field>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={f.milestone} onClick={() => setF({ ...f, milestone: !f.milestone })}
          className={`min-h-10 rounded-full px-3.5 text-xs font-bold ${f.milestone ? "bg-[#c19a5b] text-[#221806]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
          ◆ Milestone
        </button>
        <button type="button" className={ghostBtn}
          onClick={() => setF({ ...f, baselineStart: f.startDate, baselineEnd: f.endDate })}>
          Set baseline = current dates
        </button>
        {f.baselineEnd && (
          <span className={`font-mono text-xs ${daysFrom(f.baselineEnd, f.endDate) > 0 ? "font-bold text-red-600 dark:text-red-400" : "text-[var(--dim)]"}`}>
            {daysFrom(f.baselineEnd, f.endDate) > 0
              ? `${daysFrom(f.baselineEnd, f.endDate)} days behind baseline`
              : daysFrom(f.baselineEnd, f.endDate) < 0
                ? `${-daysFrom(f.baselineEnd, f.endDate)} days ahead of baseline`
                : "On baseline"}
          </span>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => onSave(f)} className={primaryBtn}>Save phase</button>
        <button type="button" onClick={() => onProgress(100)} className={ghostBtn}>Mark complete</button>
        <button type="button" onClick={onDelete} className="min-h-11 rounded-lg border border-red-300 px-4 text-sm font-semibold text-red-600 dark:border-red-900 dark:text-red-400">Delete</button>
      </div>
    </div>
  );
}

/* ---------------- Procurement ---------------- */

function Procurement({ data, invalidate, goTab }: { data: Detail; invalidate: () => void; goTab: (t: string) => void }) {
  const p = data.project!;
  const connect = useQuery({ queryKey: ["connect"], queryFn: () => api.getConnect({}) });
  const suppliers = (connect.data?.directory ?? []).filter((d) => ["supplier", "manufacturer", "contractor"].includes(d.kind));
  const [item, setItem] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [supplierText, setSupplierText] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("bag");
  const [unitCost, setUnitCost] = useState("");
  const [neededBy, setNeededBy] = useState("");
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<string>("all");

  const add = useMutation({
    mutationFn: () => {
      const chosen = suppliers.find((s) => s.id === Number(supplierId));
      return api.addProcurement({
        projectId: p.id, item: item.trim(),
        supplier: chosen?.name ?? supplierText.trim(),
        directoryId: chosen?.id ?? null,
        quantity: Number(quantity), unit, unitCost: Number(unitCost) || 0,
        status: "quoted", neededBy: neededBy || null,
      });
    },
    onSuccess: () => { setItem(""); setQuantity(""); setUnitCost(""); setNeededBy(""); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't record the order.")),
    onSettled: invalidate,
  });
  const update = useMutation({
    mutationFn: (o: Detail["procurement"][number]) => api.updateProcurement({
      id: o.id, item: o.item, supplier: o.supplier, quantity: o.quantity, unit: o.unit,
      unitCost: o.unitCost, status: o.status, neededBy: o.neededBy,
      poNumber: o.poNumber, expectedDelivery: o.expectedDelivery,
      deliveredDate: o.deliveredDate, deliveryNote: o.deliveryNote,
    }),
    onSettled: invalidate,
  });
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const remove = useMutation({ mutationFn: (id: number) => api.deleteProcurement({ id }), onSettled: invalidate });

  const orders = data.procurement.filter((o) => filter === "all" || o.status === filter);
  const late = data.procurement.filter((o) => o.neededBy && o.neededBy < data.today && !["delivered", "installed"].includes(o.status));
  const lateDelivery = data.procurement.filter((o) =>
    o.expectedDelivery && o.expectedDelivery < data.today && !["delivered", "installed"].includes(o.status));

  return (
    <Panel id="build-procurement" title="Procurement"
      sub={`Quoted to installed, purchase orders and delivery tracking included.${late.length ? ` ${late.length} item${late.length === 1 ? " is" : "s are"} past needed-by.` : ""}${lateDelivery.length ? ` ${lateDelivery.length} deliver${lateDelivery.length === 1 ? "y is" : "ies are"} overdue against the promised date.` : ""}`}>
      <form className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_90px_84px_120px_150px_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (!item.trim()) { setError("What are you ordering?"); return; }
          if (!(Number(quantity) > 0)) { setError("Quantity must be above zero."); return; }
          add.mutate();
        }}>
        <Field label="Material / item"><input value={item} onChange={(e) => setItem(e.target.value)} placeholder="Dangote cement 42.5R" className={inputCls} {...FIELDS.addProcurement.item} /></Field>
        {suppliers.length > 0 ? (
          <Field label="Supplier">
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={inputCls}>
              <option value="">Not chosen yet</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
        ) : (
          <Field label="Supplier"><input value={supplierText} onChange={(e) => setSupplierText(e.target.value)} placeholder="Add suppliers in Connect" className={inputCls} {...FIELDS.addProcurement.supplier} /></Field>
        )}
        <Field label="Quantity"><input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} step="any" placeholder="300" className={inputCls} {...FIELDS.addProcurement.quantity} /></Field>
        <Field label="Unit">
          <select value={unit} onChange={(e) => setUnit(e.target.value)} className={inputCls}>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </select>
        </Field>
        <Field label={`Unit cost (${p.currency})`}><input inputMode="decimal" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} step="any" placeholder="10500" className={inputCls} {...FIELDS.addProcurement.unitCost} /></Field>
        <Field label="Needed by"><input type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} className={inputCls} /></Field>
        <button type="submit" disabled={add.isPending} className={`${primaryBtn} self-end`}>Record</button>
      </form>
      <ErrorLine error={error} />

      {data.procurement.length === 0 ? (
        <Empty title="Nothing ordered yet">
          Record quotations as they come in, then move each item along as it's ordered and delivered.
          Priced materials in the <button type="button" onClick={() => goTab("connect")} className="font-semibold text-[var(--accent)]">Connect marketplace</button> can
          become orders in one tap.
        </Empty>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap gap-1.5" role="group" aria-label="Filter orders by status">
            {[{ id: "all", name: "All" }, ...PROC_STATUSES].map((s) => {
              const n = s.id === "all" ? data.procurement.length : data.procurement.filter((o) => o.status === s.id).length;
              return (
                <button key={s.id} type="button" aria-pressed={filter === s.id} onClick={() => setFilter(s.id)}
                  className={`min-h-9 rounded-full px-3.5 text-xs font-bold ${filter === s.id ? "bg-[var(--ink)] text-white dark:bg-[#2fb6d9] dark:text-[#06222e]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                  {s.name} {n}
                </button>
              );
            })}
          </div>
          <ul className="mt-4 space-y-2">
            {orders.map((o) => {
              const isLate = o.neededBy && o.neededBy < data.today && !["delivered", "installed"].includes(o.status);
              const step = PROC_STATUSES.findIndex((s) => s.id === o.status);
              return (
                <li key={o.id} className={`rounded-xl border px-4 py-3 ${isLate ? "border-red-400/60 bg-red-500/[0.04]" : "border-[var(--border)]"}`}>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">{o.item}</span>
                      {o.supplier && <span className="text-sm text-[var(--dim)]"> · {o.supplier}</span>}
                    </span>
                    <span className="font-mono text-[12px] text-[var(--dim)]">
                      {o.quantity.toLocaleString()} {o.unit} × {money(p.currency, o.unitCost)}
                    </span>
                    <span className="font-mono text-sm font-bold">{money(p.currency, o.quantity * o.unitCost)}</span>
                    <DeleteBtn label={`Delete order ${o.item}`} onClick={() => remove.mutate(o.id)} />
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--dim)]">
                    {o.poNumber ? `${o.poNumber} · ` : ""}
                    {o.neededBy ? (
                      <span className={isLate ? "font-bold text-red-600 dark:text-red-400" : ""}>
                        NEEDED {fmtDate(o.neededBy).toUpperCase()}
                        {!["delivered", "installed"].includes(o.status) ? ` · ${dueLabel(daysFrom(data.today, o.neededBy)).toUpperCase()}` : ""}
                      </span>
                    ) : "NEEDED-BY NOT SET"}
                    {o.expectedDelivery ? ` · EXPECTED ${fmtDate(o.expectedDelivery).toUpperCase()}` : ""}
                    {o.deliveredDate ? ` · DELIVERED ${fmtDate(o.deliveredDate).toUpperCase()}` : ""}
                    {o.expectedDelivery && o.expectedDelivery < data.today && !["delivered", "installed"].includes(o.status)
                      ? <span className="font-bold text-red-600 dark:text-red-400"> · DELIVERY OVERDUE</span> : null}
                  </p>
                  {o.deliveryNote && <p className="mt-0.5 text-xs text-[var(--dim)]">{o.deliveryNote}</p>}
                  <button type="button" onClick={() => setEditingOrderId(editingOrderId === o.id ? null : o.id)}
                    className="mt-1 min-h-9 px-1 font-mono text-xs text-[var(--accent)]">
                    {editingOrderId === o.id ? "CLOSE ORDER DETAILS" : "PO & DELIVERY DETAILS"}
                  </button>
                  {editingOrderId === o.id && (
                    <OrderEditor order={o} saving={update.isPending}
                      onSave={(next) => { update.mutate(next); setEditingOrderId(null); }} />
                  )}
                  <div className="mt-2.5 flex gap-1" role="group" aria-label={`Status of ${o.item}`}>
                    {PROC_STATUSES.map((s, i) => (
                      <button key={s.id} type="button" aria-pressed={o.status === s.id} disabled={update.isPending}
                        onClick={() => update.mutate({ ...o, status: s.id })}
                        className={`min-h-9 flex-1 rounded-md px-1 text-[11px] font-bold ${
                          i < step ? "bg-[#2fb6d9]/30 text-[#0b5a73] dark:text-[#7fd4ec]"
                          : i === step ? (s.id === "installed" ? "bg-emerald-500 text-white" : "bg-[#2fb6d9] text-[#06222e]")
                          : "border border-[var(--border)] text-[var(--dim)]"
                        }`}>
                        {s.name}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          {orders.length === 0 && <p className="mt-4 text-sm text-[var(--dim)]">No items at this status.</p>}
        </>
      )}
    </Panel>
  );
}

function OrderEditor({ order, saving, onSave }: {
  order: Detail["procurement"][number]; saving: boolean;
  onSave: (o: Detail["procurement"][number]) => void;
}) {
  const [f, setF] = useState({
    poNumber: order.poNumber,
    expectedDelivery: order.expectedDelivery ?? "",
    deliveredDate: order.deliveredDate ?? "",
    deliveryNote: order.deliveryNote,
    neededBy: order.neededBy ?? "",
  });
  return (
    <form className="mt-2 grid gap-2 rounded-lg bg-[var(--bg)] p-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...order, poNumber: f.poNumber.trim(),
          expectedDelivery: f.expectedDelivery || null,
          deliveredDate: f.deliveredDate || null,
          deliveryNote: f.deliveryNote.trim(),
          neededBy: f.neededBy || null });
      }}>
      <Field label="Purchase order number">
        <input value={f.poNumber} onChange={(e) => setF({ ...f, poNumber: e.target.value })}
          placeholder="PO-0001 (awarded quotes get one automatically)" className={inputCls} {...FIELDS.updateProcurement.poNumber} />
      </Field>
      <Field label="Needed by">
        <input type="date" value={f.neededBy} onChange={(e) => setF({ ...f, neededBy: e.target.value })} className={inputCls} aria-label="Needed by date" />
      </Field>
      <Field label="Expected delivery">
        <input type="date" value={f.expectedDelivery} onChange={(e) => setF({ ...f, expectedDelivery: e.target.value })} className={inputCls} aria-label="Expected delivery date" />
      </Field>
      <Field label="Delivered date">
        <input type="date" value={f.deliveredDate} onChange={(e) => setF({ ...f, deliveredDate: e.target.value })} className={inputCls} aria-label="Delivered date" />
      </Field>
      <Field label="Delivery note" className="sm:col-span-2">
        <input value={f.deliveryNote} onChange={(e) => setF({ ...f, deliveryNote: e.target.value })}
          placeholder="Delivery note no., receiver, shortages, damage…" className={inputCls} {...FIELDS.updateProcurement.deliveryNote} />
      </Field>
      <div>
        <button type="submit" disabled={saving} className={primaryBtn}>Save order details</button>
      </div>
    </form>
  );
}
