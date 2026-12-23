import { useMemo, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { boqSectionsForType, compactMoney, fmtDate, money } from "./data";
import { boqSummary, type Detail } from "./analysis";
import {
  DeleteBtn, Empty, ErrorLine, Field, Panel, ProgressBar, Stats, errMsg, ghostBtn, inputCls, primaryBtn, FIELDS,
} from "./ui";
import { Bars, OpsHeading, pill, selectCls, useOps, useOpsInvalidate, type Ops } from "./ops";
import { downloadFile, slugName, toCsv, useTools } from "./tools";

/**
 * Commercial control: interim valuations against the contract sum, the
 * actual cost ledger set against the BOQ section by section, a cashflow
 * curve from the programme, and a site report written from the record
 * rather than from memory on a Friday afternoon.
 */
export function BuildCommercial({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const ops = useOps(p.id);
  const tools = useTools(p.id);
  const refresh = useOpsInvalidate(p.id, invalidate);
  const sum = boqSummary(data);
  if (ops.isPending) return <p className="mt-10 text-sm text-[var(--dim)]">Reading the commercial record…</p>;
  if (!ops.data) return null;
  const o = ops.data;
  const contract = sum.total || p.budget || 0;
  const actual = o.costEntries.reduce((s, c) => s + c.amount, 0);
  const latest = [...o.valuations].sort((a, b) => b.number - a.number)[0];
  const certifiedGross = o.valuations.filter((v) => v.status !== "draft")
    .reduce((m, v) => Math.max(m, v.grossValue), 0);
  const retentionHeld = latest && latest.status !== "draft" ? latest.grossValue * latest.retentionPct / 100 : 0;
  return (
    <div>
      <OpsHeading code="05 BUILD · COMMERCIAL CONTROL"
        title="What it's worth, what it cost, what's been paid"
        sub="The BOQ says what the building should cost. Valuations say what the work done is worth, the ledger says what actually left the account, and the gap between the three is where projects are won or lost." />
      <div className="mt-5">
        <Stats items={[
          ["Contract sum", contract ? compactMoney(p.currency, contract) : "No BOQ yet", sum.total ? "BOQ with contingency and tax" : "Budget until a BOQ exists"],
          ["Certified to date", certifiedGross ? compactMoney(p.currency, certifiedGross) : "Nothing certified", contract && certifiedGross ? `${((certifiedGross / contract) * 100).toFixed(0)}% of contract` : undefined],
          ["Actual spend", actual ? compactMoney(p.currency, actual) : "Ledger empty", certifiedGross && actual ? (actual <= certifiedGross ? "Inside certified value" : "Ahead of certified value") : undefined],
          ["Retention held", retentionHeld ? compactMoney(p.currency, retentionHeld) : "—", latest ? `${latest.retentionPct}% on valuation ${latest.number}` : undefined],
        ]} />
      </div>
      {contract > 0 && (
        <div className="mt-3 space-y-2">
          <ProgressBar pct={(certifiedGross / contract) * 100} color="var(--success)" label="Certified against contract sum" />
          <ProgressBar pct={(actual / contract) * 100} color={actual > certifiedGross && certifiedGross ? "var(--danger)" : "var(--bronze)"} label="Actual spend against contract sum" />
          <p className="font-mono text-[11px] text-[var(--dim)]">Green certified · bronze actual spend · both against the contract sum</p>
        </div>
      )}
      <div className="mt-6 space-y-6">
        <Valuations data={data} o={o} contract={contract} refresh={refresh} />
        <Actuals data={data} o={o} refresh={refresh} goTab={goTab} />
        <Cashflow data={data} o={o} contract={contract} />
        <SiteReport data={data} o={o} contract={contract}
          field={tools.data?.fieldRecords ?? []} rfis={tools.data?.rfis ?? []}
          changes={tools.data?.changeEvents ?? []} />
      </div>
    </div>
  );
}

function Valuations({ data, o, contract, refresh }: {
  data: Detail; o: Ops; contract: number; refresh: () => void;
}) {
  const p = data.project!;
  const [periodEnd, setPeriodEnd] = useState(data.today);
  const [gross, setGross] = useState("");
  const [materials, setMaterials] = useState("");
  const [retention, setRetention] = useState("5");
  const [status, setStatus] = useState<"draft" | "certified" | "paid">("draft");
  const [certifiedBy, setCertifiedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: (v: Parameters<typeof api.saveValuation>[0]) => api.saveValuation(v),
    onError: (e) => setError(errMsg(e, "Couldn't save the valuation.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOpsRecord({ table: "valuations", id }),
    onSettled: refresh,
  });
  const ordered = [...o.valuations].sort((a, b) => a.number - b.number);
  const netOf = (v: Ops["valuations"][number]) =>
    v.grossValue + v.materialsOnSite - v.grossValue * v.retentionPct / 100;
  // Suggested gross from programme progress, offered — never imposed.
  const progress = data.schedule.length
    ? data.schedule.reduce((s, x) => s + x.progress, 0) / data.schedule.length : null;
  const suggested = progress != null && contract ? Math.round(contract * progress / 100) : null;

  return (
    <Panel id="build-valuations" title="Interim valuations"
      sub="Gross value of work done, plus materials on site, less retention and what earlier certificates already covered. Certifying one needs a named person — the server insists.">
      <form className="mt-4 grid gap-3 sm:grid-cols-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (gross === "" || !(Number(gross) >= 0)) { setError("Enter the gross value of work done to date."); return; }
          save.mutate({
            projectId: p.id, periodEnd, grossValue: Number(gross),
            materialsOnSite: Number(materials) || 0, retentionPct: Number(retention) || 0,
            status, certifiedBy, notes,
          }, { onSuccess: () => { setGross(""); setMaterials(""); setNotes(""); setError(""); } });
        }}>
        <Field label="Period ending"><input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className={inputCls} /></Field>
        <Field label={`Gross value to date (${p.currency})`}>
          <input type="number" step="any" value={gross} {...FIELDS.saveValuation.grossValue} onChange={(e) => setGross(e.target.value)} className={inputCls} />
          {suggested != null && (
            <button type="button" onClick={() => setGross(String(suggested))} className="mt-1 text-left text-xs font-semibold text-[var(--accent)]">
              Programme is {progress!.toFixed(0)}% done → {money(p.currency, suggested)}. Use it as a starting point
            </button>
          )}
        </Field>
        <Field label="Materials on site"><input type="number" step="any" value={materials} {...FIELDS.saveValuation.materialsOnSite} onChange={(e) => setMaterials(e.target.value)} className={inputCls} /></Field>
        <Field label="Retention %"><input type="number" step="any" value={retention} {...FIELDS.saveValuation.retentionPct} onChange={(e) => setRetention(e.target.value)} className={inputCls} /></Field>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={selectCls}>
            <option value="draft">Draft</option><option value="certified">Certified</option><option value="paid">Paid</option>
          </select>
        </Field>
        <Field label="Certified by"><input value={certifiedBy} {...FIELDS.saveValuation.certifiedBy} onChange={(e) => setCertifiedBy(e.target.value)} className={inputCls} placeholder="Quantity surveyor's name" /></Field>
        <Field label="Notes" className="sm:col-span-2"><input value={notes} {...FIELDS.saveValuation.notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} placeholder="Frame to first floor, roofing materials on site…" /></Field>
        <div className="flex items-end"><button type="submit" disabled={save.isPending} className={primaryBtn}>Record valuation {ordered.length + 1}</button></div>
        <div className="sm:col-span-3"><ErrorLine error={error} /></div>
      </form>

      {ordered.length === 0 ? (
        <Empty title="No valuations yet">Value the work monthly, even on your own projects. It's the only honest answer to "are we ahead or behind the money?"</Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {ordered.map((v, i) => {
            const previous = i > 0 ? netOf(ordered[i - 1]!) : 0;
            const due = netOf(v) - previous;
            return (
              <li key={v.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-[200px] flex-1">
                    <p className="font-bold tracking-tight">
                      Valuation {v.number} <span className="font-normal text-[var(--dim)]">· period to {fmtDate(v.periodEnd)}</span>
                    </p>
                    <p className="text-sm text-[var(--dim)]">
                      Gross {money(p.currency, v.grossValue)}
                      {contract ? ` (${((v.grossValue / contract) * 100).toFixed(1)}% of contract)` : ""}
                      {v.materialsOnSite ? ` + materials ${money(p.currency, v.materialsOnSite)}` : ""}
                      {` − retention ${money(p.currency, v.grossValue * v.retentionPct / 100)}`}
                      {previous ? ` − previously certified ${money(p.currency, previous)}` : ""}
                    </p>
                    {v.notes && <p className="mt-0.5 text-sm text-[var(--dim)]">{v.notes}</p>}
                    {v.certifiedBy && <p className="font-mono text-[11px] text-[var(--dim)]">CERTIFIED BY {v.certifiedBy.toUpperCase()}{v.paidDate ? ` · PAID ${fmtDate(v.paidDate).toUpperCase()}` : ""}</p>}
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">{v.status === "paid" ? "PAID" : "NET DUE THIS PERIOD"}</p>
                    <p className={`font-mono text-lg font-semibold ${due < 0 ? "text-[var(--danger)]" : ""}`}>{money(p.currency, due)}</p>
                  </div>
                  <span className={pill(v.status === "paid" ? "ok" : v.status === "certified" ? "warn" : "dim")}>{v.status.toUpperCase()}</span>
                  <DeleteBtn label={`Delete valuation ${v.number}`} onClick={() => remove.mutate(v.id)} />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(["draft", "certified", "paid"] as const).filter((s) => s !== v.status).map((s) => (
                    <button key={s} type="button" disabled={save.isPending}
                      onClick={() => save.mutate({
                        id: v.id, projectId: p.id, periodEnd: v.periodEnd, grossValue: v.grossValue,
                        materialsOnSite: v.materialsOnSite, retentionPct: v.retentionPct,
                        status: s, certifiedBy: v.certifiedBy || certifiedBy, notes: v.notes,
                        paidDate: v.paidDate,
                      })}
                      className="min-h-10 rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold">
                      Mark {s}
                    </button>
                  ))}
                  <button type="button" className="min-h-10 rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold"
                    onClick={() => downloadFile(`${slugName(p.name)}-valuation-${v.number}.txt`, [
                      `INTERIM VALUATION ${v.number}`, `Project: ${p.name}${p.location ? `, ${p.location}` : ""}`,
                      `Period ending: ${fmtDate(v.periodEnd)}`, `Status: ${v.status}${v.certifiedBy ? ` — certified by ${v.certifiedBy}` : ""}`,
                      ``,
                      `Gross value of work done        ${money(p.currency, v.grossValue)}`,
                      `Materials on site               ${money(p.currency, v.materialsOnSite)}`,
                      `Less retention at ${v.retentionPct}%        (${money(p.currency, v.grossValue * v.retentionPct / 100)})`,
                      `Less previously certified       (${money(p.currency, previous)})`,
                      `NET DUE THIS PERIOD             ${money(p.currency, due)}`,
                      ``, v.notes, ``,
                      `Contract sum ${money(p.currency, contract)}. Prepared from the ARCHSPHERE project record;`,
                      `measurement and certification remain the quantity surveyor's responsibility.`,
                    ].join("\n"))}>
                    Download certificate
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function Actuals({ data, o, refresh, goTab }: {
  data: Detail; o: Ops; refresh: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const [date, setDate] = useState(data.today);
  const [section, setSection] = useState(boqSectionsForType(p.type)[0]!);
  const [description, setDescription] = useState("");
  const [supplier, setSupplier] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);
  const save = useMutation({
    mutationFn: () => api.saveCostEntry({
      projectId: p.id, date, section, description: description.trim(), supplier,
      amount: Number(amount),
    }),
    onSuccess: () => { setDescription(""); setAmount(""); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't record the cost.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOpsRecord({ table: "costEntries", id }),
    onSettled: refresh,
  });
  const sections = useMemo(() => {
    const names = [...new Set([...data.boq.map((b) => b.section), ...o.costEntries.map((c) => c.section)])];
    return names.map((name) => {
      const budget = data.boq.filter((b) => b.section === name).reduce((s, b) => s + b.quantity * b.rate, 0);
      const spent = o.costEntries.filter((c) => c.section === name).reduce((s, c) => s + c.amount, 0);
      return { name, budget, spent, variance: budget - spent };
    }).sort((a, b) => b.budget + b.spent - (a.budget + a.spent));
  }, [data.boq, o.costEntries]);

  return (
    <Panel title="Budget against actual, by section"
      sub="Every payment recorded against the BOQ section it belongs to. A section spending faster than its allowance shows up here while there's still time to do something about it."
      action={o.costEntries.length ? (
        <button type="button" className={ghostBtn} onClick={() => downloadFile(`${slugName(p.name)}-actual-costs.csv`,
          toCsv([["Date", "Section", "Description", "Supplier", `Amount (${p.currency})`],
            ...o.costEntries.map((c) => [c.date, c.section, c.description, c.supplier, c.amount])]), "text/csv")}>
          Export ledger
        </button>
      ) : undefined}>
      <form className="mt-4 grid gap-3 sm:grid-cols-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!description.trim()) { setError("What was this payment for?"); return; }
          if (amount === "" || Number(amount) === 0) { setError("Enter the amount that left the account."); return; }
          save.mutate();
        }}>
        <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
        <Field label="BOQ section">
          <select value={section} onChange={(e) => setSection(e.target.value)} className={selectCls}>
            {[...new Set([...boqSectionsForType(p.type), ...data.boq.map((b) => b.section)])].map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label={`Amount (${p.currency})`}><input type="number" step="any" value={amount} {...FIELDS.saveCostEntry.amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} /></Field>
        <Field label="What it paid for" className="sm:col-span-2">
          <input value={description} {...FIELDS.saveCostEntry.description} onChange={(e) => setDescription(e.target.value)} className={inputCls} placeholder="600 bags of cement, delivered" />
        </Field>
        <Field label="Paid to"><input value={supplier} {...FIELDS.saveCostEntry.supplier} onChange={(e) => setSupplier(e.target.value)} className={inputCls} /></Field>
        <div className="flex items-end"><button type="submit" disabled={save.isPending} className={primaryBtn}>Record the payment</button></div>
        <div className="sm:col-span-3"><ErrorLine error={error} /></div>
      </form>

      {sections.length === 0 ? (
        <Empty title="Nothing to compare yet">
          Price the BOQ above, then record payments here as they happen. The comparison builds itself.
        </Empty>
      ) : (
        <ul className="mt-5 space-y-3">
          {sections.map((s) => {
            const pct = s.budget ? (s.spent / s.budget) * 100 : s.spent ? 100 : 0;
            const over = s.budget > 0 && s.spent > s.budget;
            const unbudgeted = !s.budget && s.spent > 0;
            return (
              <li key={s.name}>
                <div className="flex flex-wrap items-baseline gap-x-3 text-sm">
                  <span className="min-w-[160px] flex-1 font-semibold">{s.name}</span>
                  <span className="font-mono text-xs text-[var(--dim)]">
                    {money(p.currency, s.spent)} OF {s.budget ? money(p.currency, s.budget) : "NO ALLOWANCE"}
                  </span>
                  {over && <span className={pill("bad")}>OVER BY {compactMoney(p.currency, -s.variance)}</span>}
                  {unbudgeted && <span className={pill("warn")}>Not in the BOQ</span>}
                  {!over && !unbudgeted && s.budget > 0 && (
                    <span className={pill(pct > 85 ? "warn" : "ok")}>{pct.toFixed(0)}% SPENT</span>
                  )}
                </div>
                <div className="mt-1.5"><ProgressBar pct={pct} color={over ? "var(--danger)" : pct > 85 ? "var(--amber)" : "var(--success)"} label={`${s.name} spend`} /></div>
              </li>
            );
          })}
        </ul>
      )}
      {sections.some((s) => !s.budget && s.spent > 0) && (
        <p className="mt-3 text-sm text-[var(--dim)]">
          Money is going into sections the BOQ doesn't carry.{" "}
          <button type="button" onClick={() => goTab("build")} className="font-semibold text-[var(--accent)]">Add the missing lines</button>{" "}
          or the forecast will keep flattering you.
        </p>
      )}

      {o.costEntries.length > 0 && (
        <>
          <ul className="mt-5 divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {(showAll ? o.costEntries : o.costEntries.slice(0, 8)).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <span className="font-mono text-xs text-[var(--dim)]">{fmtDate(c.date)}</span>
                <span className="min-w-[160px] flex-1">
                  <span className="font-medium">{c.description}</span>
                  <span className="block text-xs text-[var(--dim)]">{c.section}{c.supplier ? ` · ${c.supplier}` : ""}</span>
                </span>
                <span className="font-mono font-semibold">{money(p.currency, c.amount)}</span>
                <DeleteBtn label={`Delete ${c.description}`} onClick={() => remove.mutate(c.id)} />
              </li>
            ))}
          </ul>
          {o.costEntries.length > 8 && (
            <button type="button" onClick={() => setShowAll((s) => !s)} className="mt-2 font-mono text-xs font-bold text-[var(--accent)]">
              {showAll ? "Show recent only" : `Show all ${o.costEntries.length} payments`}
            </button>
          )}
        </>
      )}
    </Panel>
  );
}

/** Planned spend spread across the programme, against actual and certified. */
function Cashflow({ data, o, contract }: { data: Detail; o: Ops; contract: number }) {
  const p = data.project!;
  const months = useMemo(() => {
    if (!data.schedule.length || !contract) return [];
    const start = data.schedule.map((s) => s.startDate).sort()[0]!;
    const end = data.schedule.map((s) => s.endDate).sort().at(-1)!;
    const keys: string[] = [];
    const cursor = new Date(`${start.slice(0, 7)}-01T00:00:00Z`);
    const last = new Date(`${end.slice(0, 7)}-01T00:00:00Z`);
    while (cursor <= last && keys.length < 60) {
      keys.push(cursor.toISOString().slice(0, 7));
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    // Weight each phase by its duration, then spread that phase's share of
    // the contract evenly across the months it occupies.
    const days = (a: string, b: string) =>
      Math.max(1, (new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86400000);
    const totalDays = data.schedule.reduce((s, x) => s + days(x.startDate, x.endDate), 0);
    const planned = new Map(keys.map((k) => [k, 0]));
    for (const phase of data.schedule) {
      const share = contract * days(phase.startDate, phase.endDate) / totalDays;
      const inPhase = keys.filter((k) => k >= phase.startDate.slice(0, 7) && k <= phase.endDate.slice(0, 7));
      for (const k of inPhase) planned.set(k, (planned.get(k) ?? 0) + share / Math.max(1, inPhase.length));
    }
    let cumPlanned = 0, cumActual = 0;
    return keys.map((k) => {
      cumPlanned += planned.get(k) ?? 0;
      const actual = o.costEntries.filter((c) => c.date.startsWith(k)).reduce((s, c) => s + c.amount, 0);
      cumActual += actual;
      return { key: k, planned: planned.get(k) ?? 0, actual, cumPlanned, cumActual };
    });
  }, [data.schedule, o.costEntries, contract]);

  if (!months.length) {
    return (
      <Panel id="build-cashflow" title="Cashflow forecast" sub="A programme and a priced BOQ turn into the monthly funding picture — the chart a client or a bank actually asks for.">
        <Empty title={contract ? "No programme yet" : "No contract sum yet"}>
          {contract ? "Add the programme above and the forecast appears, weighted by how long each phase runs."
            : "Price the BOQ first. A cashflow without a contract sum would be decoration."}
        </Empty>
      </Panel>
    );
  }
  const peak = months.reduce((m, x) => Math.max(m, x.planned), 0);
  const peakMonth = months.find((x) => x.planned === peak);
  const label = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
  return (
    <Panel id="build-cashflow" title="Cashflow forecast — estimate"
      sub={`Estimate, with assumptions: the contract sum is spread across the programme weighted by phase duration, each phase's share spread evenly across its months. It is a funding picture from recorded programme and BOQ figures, not a promise — actual spend below is the ledger. Peak month is ${peakMonth ? label(peakMonth.key) : "—"} at ${money(p.currency, peak)}.`}
      action={<button type="button" className={ghostBtn} onClick={() => downloadFile(`${slugName(p.name)}-cashflow.csv`,
        toCsv([["Month", "Planned", "Planned cumulative", "Actual", "Actual cumulative"],
          ...months.map((m) => [m.key, Math.round(m.planned), Math.round(m.cumPlanned), Math.round(m.actual), Math.round(m.cumActual)])]), "text/csv")}>
        Export CSV</button>}>
      <div className="mt-4 flex items-end gap-1 overflow-x-auto pb-1" role="img"
        aria-label={`Planned monthly spend from ${label(months[0]!.key)} to ${label(months.at(-1)!.key)}, peaking at ${money(p.currency, peak)}`}>
        {months.map((m) => (
          <div key={m.key} className="flex min-w-[34px] flex-1 flex-col items-center gap-1">
            <span className="font-mono text-[11px] text-[var(--dim)]">{m.planned ? compactMoney(p.currency, m.planned).replace(`${p.currency} `, "") : ""}</span>
            <div className="flex h-32 w-full items-end gap-[2px]">
              <div className="flex-1 rounded-t bg-[var(--bronze)]" style={{ height: `${peak ? Math.max(2, (m.planned / peak) * 100) : 2}%` }} title={`Planned ${money(p.currency, m.planned)}`} />
              <div className="flex-1 rounded-t bg-[var(--success)]" style={{ height: `${peak ? Math.min(100, (m.actual / peak) * 100) : 0}%` }} title={`Actual ${money(p.currency, m.actual)}`} />
            </div>
            <span className="whitespace-nowrap font-mono text-[11px] text-[var(--dim)]">{label(m.key)}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 font-mono text-[11px] text-[var(--dim)]">Bronze planned (estimate) · green actual spend that month</p>
      {(() => {
        const firstKey = months[0]!.key, lastKey = months.at(-1)!.key;
        const outside = o.costEntries.filter((c) => c.date.slice(0, 7) < firstKey || c.date.slice(0, 7) > lastKey);
        const outsideTotal = outside.reduce((sum, c) => sum + c.amount, 0);
        return outside.length ? (
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {outside.length} ledger entr{outside.length === 1 ? "y" : "ies"} totalling {money(p.currency, outsideTotal)} fall
            outside the programme months, so they are not in the monthly bars — they are included in
            “Actually spent” below.
          </p>
        ) : null;
      })()}
      <Bars format={(x) => compactMoney(p.currency, x)} rows={[
        { label: "Planned to today", color: "var(--bronze)",
          value: months.filter((m) => m.key <= data.today.slice(0, 7)).at(-1)?.cumPlanned ?? 0,
          note: "What the programme said would be spent by now" },
        { label: "Actually spent", color: "var(--success)",
          value: o.costEntries.reduce((s, c) => s + c.amount, 0),
          note: "From the ledger, not from optimism" },
        { label: "Still to fund", color: "var(--accent)",
          value: Math.max(0, contract - o.costEntries.reduce((s, c) => s + c.amount, 0)),
          note: "Contract sum less spend to date" },
      ]} />
    </Panel>
  );
}

function SiteReport({ data, o, contract, field, rfis, changes }: {
  data: Detail; o: Ops; contract: number;
  field: { kind: string; title: string; date: string; status: string; detail: string; crew: number | null; weather: string }[];
  rfis: { number: number; subject: string; status: string; dueDate: string | null }[];
  changes: { title: string; status: string; costImpact: number | null; daysImpact: number | null }[];
}) {
  const p = data.project!;
  const [days, setDays] = useState("7");
  const since = useMemo(() => {
    const d = new Date(`${data.today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (Number(days) || 7));
    return d.toISOString().slice(0, 10);
  }, [data.today, days]);
  const recent = field.filter((f) => f.date >= since);
  const late = data.procurement.filter((x) => x.neededBy && x.neededBy < data.today && !["delivered", "installed"].includes(x.status));
  const openTasks = data.tasks.filter((t) => !t.done);
  const overdue = openTasks.filter((t) => t.dueDate && t.dueDate < data.today);
  const report = [
    `SITE REPORT — ${p.name.toUpperCase()}`,
    `${[p.location, p.country].filter(Boolean).join(", ")}${p.client ? ` · Client: ${p.client}` : ""}`,
    `Period ${fmtDate(since)} to ${fmtDate(data.today)}`,
    ``,
    `1. PROGRESS`,
    ...(data.schedule.length
      ? data.schedule.map((s) => `   ${s.name}: ${s.progress}% (${fmtDate(s.startDate)} – ${fmtDate(s.endDate)})${s.progress < 100 && s.endDate < data.today ? "  ← PAST FINISH DATE" : ""}`)
      : ["   No programme recorded."]),
    ``, `2. WORK RECORDED THIS PERIOD`,
    ...(recent.length
      ? recent.map((f) => `   ${fmtDate(f.date)} · ${f.kind.replace("_", " ")} · ${f.title}${f.crew ? ` · ${f.crew} on site` : ""}${f.weather ? ` · ${f.weather}` : ""}${f.detail ? `\n      ${f.detail}` : ""}`)
      : ["   No daily logs, inspections or punch items in this period. That's a reporting gap, not proof nothing happened."]),
    ``, `3. QUALITY AND OUTSTANDING ITEMS`,
    `   Open punch items: ${field.filter((f) => f.kind === "punch" && f.status !== "closed").length}`,
    `   Inspections on record: ${field.filter((f) => f.kind === "inspection").length}`,
    `   Engineering checks: ${data.checks.filter((c) => c.status === "pass").length} passed, ${data.checks.filter((c) => c.status === "fail").length} failed, ${data.checks.filter((c) => c.status === "pending").length} pending`,
    ``, `4. INFORMATION AND CHANGE`,
    ...(rfis.filter((r) => r.status === "open").length
      ? rfis.filter((r) => r.status === "open").map((r) => `   RFI ${r.number} open: ${r.subject}${r.dueDate ? ` (due ${fmtDate(r.dueDate)})` : ""}`)
      : ["   No open RFIs."]),
    ...changes.filter((c) => ["approved", "instructed"].includes(c.status))
      .map((c) => `   Change ${c.status}: ${c.title}${c.costImpact != null ? ` — ${money(p.currency, c.costImpact)}` : ""}${c.daysImpact != null ? `, ${c.daysImpact} days` : ""}`),
    ``, `5. MATERIALS`,
    ...(late.length ? late.map((x) => `   LATE: ${x.item} (${x.status}, needed ${fmtDate(x.neededBy)})`) : ["   Nothing late against its needed date."]),
    `   Procurement: ${data.procurement.length} items, ${data.procurement.filter((x) => ["delivered", "installed"].includes(x.status)).length} delivered or installed`,
    ``, `6. COMMERCIAL`,
    `   Contract sum: ${contract ? money(p.currency, contract) : "not established"}`,
    `   Certified to date: ${money(p.currency, o.valuations.filter((v) => v.status !== "draft").reduce((m, v) => Math.max(m, v.grossValue), 0))}`,
    `   Actual spend: ${money(p.currency, o.costEntries.reduce((s, c) => s + c.amount, 0))}`,
    `   Quotation rounds: ${o.rfqs.length} (${o.rfqs.filter((r) => r.status === "awarded").length} awarded)`,
    ``, `7. NEXT PERIOD`,
    ...(openTasks.slice(0, 12).map((t) => `   [${t.division}] ${t.title}${t.dueDate ? ` — due ${fmtDate(t.dueDate)}` : ""}${t.assignee ? ` (${t.assignee})` : ""}`)),
    overdue.length ? `   ${overdue.length} tasks are already overdue and come first.` : "",
    ``,
    `Written from the ARCHSPHERE project record on ${fmtDate(data.today)}. Sections with no`,
    `records say so rather than filling the space.`,
  ].filter((x) => x !== undefined).join("\n");
  return (
    <Panel title="Site report"
      sub="The weekly or monthly report, assembled from daily logs, programme, RFIs, change, materials and money. Sections with nothing recorded say so — that's the point of keeping the record.">
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <Field label="Cover the last">
          <select value={days} onChange={(e) => setDays(e.target.value)} className={selectCls}>
            <option value="7">7 days</option><option value="14">14 days</option>
            <option value="30">30 days</option><option value="90">90 days</option>
          </select>
        </Field>
        <button type="button" className={primaryBtn}
          onClick={() => downloadFile(`${slugName(p.name)}-site-report-${data.today}.txt`, report)}>
          Download the report
        </button>
        <p className="text-sm text-[var(--dim)]">
          {recent.length} field records in the period · {late.length} late materials · {overdue.length} overdue tasks
        </p>
      </div>
      <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-[var(--surface-3)] px-5 py-4 font-mono text-[13px] leading-relaxed text-[var(--text)]">{report}</pre>
    </Panel>
  );
}
