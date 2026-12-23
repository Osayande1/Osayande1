import { useMemo, useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { compactMoney, daysFrom, fmtDate, money } from "./data";
import { gfaOf, type Detail } from "./analysis";
import {
  DeleteBtn, Empty, ErrorLine, Field, Panel, ProgressBar, Stats, errMsg, ghostBtn, inputCls, primaryBtn, FIELDS,
} from "./ui";
import { Bars, OpsHeading, pill, selectCls, useOps, useOpsInvalidate, type Ops } from "./ops";
import { downloadFile, slugName, toCsv } from "./tools";

/**
 * The Twin's operating half: handover from the as-built model into the
 * asset register, meter and environmental monitoring from real readings,
 * predictive maintenance scored transparently from age, condition and
 * history, and a lifecycle replacement forecast an owner can budget from.
 */

const HANDOVER_STANDARD: [string, string][] = [
  ["As-built drawings (all disciplines)", "Drawings"],
  ["As-built model with element data", "Drawings"],
  ["Structural calculations as built", "Engineering"],
  ["MEP test and commissioning certificates", "Engineering"],
  ["Electrical installation certificate", "Engineering"],
  ["Operating and maintenance manuals", "Documents"],
  ["Equipment warranties and serial numbers", "Documents"],
  ["Keys, codes and access credentials", "Handover"],
  ["Completion / occupancy certificate", "Approvals"],
  ["Fire safety certificate and alarm logbook", "Approvals"],
  ["Water tank cleaning and chlorination record", "Engineering"],
  ["Defects list agreed at practical completion", "Handover"],
  ["Final account and retention release terms", "Commercial"],
  ["Utility accounts transferred", "Commercial"],
  ["Spare tiles, paint codes and finishes schedule", "Handover"],
  ["Training session for the owner's team", "Handover"],
];

export function TwinOps({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const ops = useOps(p.id);
  const refresh = useOpsInvalidate(p.id, invalidate);
  if (ops.isPending) return <p className="mt-10 text-sm text-[var(--dim)]">Reading handover and monitoring…</p>;
  if (!ops.data) return null;
  const o = ops.data;
  const risks = data.assets.map((a) => ({ a, ...riskOf(a, data) })).sort((x, y) => y.score - x.score);
  return (
    <div>
      <OpsHeading code="07 TWIN · OPERATIONS"
        title="Hand it over properly, then run it on evidence"
        sub="The Twin starts at handover, from the as-built model rather than a blank spreadsheet. After that it runs on readings you record and history you keep — ARCHSPHERE has no sensor feed into this building and won't pretend to." />
      <div className="mt-5">
        <Stats items={[
          ["Handover", o.handover.length ? `${o.handover.filter((h) => h.status === "received").length}/${o.handover.filter((h) => h.status !== "na").length} received` : "Checklist empty", o.handover.some((h) => h.status === "pending") ? "Outstanding items below" : undefined],
          ["Assets from the model", String(data.assets.filter((a) => a.sourceKey).length), `${data.assets.length} in the register altogether`],
          ["At risk", String(risks.filter((r) => r.score >= 55).length), risks[0] && risks[0].score >= 55 ? `Worst: ${risks[0].a.name}` : "Nothing pressing"],
          ["Readings", String(o.readings.length), o.readings.length ? `${new Set(o.readings.map((r) => r.meter)).size} meters tracked` : "No meters yet"],
        ]} />
      </div>
      <div className="mt-6 space-y-6">
        <Handover data={data} o={o} refresh={refresh} />
        <Monitoring data={data} o={o} refresh={refresh} />
        <Predictive data={data} risks={risks} refresh={refresh} />
        <Lifecycle data={data} refresh={refresh} />
      </div>
    </div>
  );
}

type Asset = Detail["assets"][number];

/**
 * Predictive maintenance as transparent arithmetic: age against expected
 * life, condition, repair frequency, service overdue and warranty expiry.
 * The reasons ship with the score, because a black-box risk number is how
 * owners stop trusting the system.
 */
export function riskOf(a: Asset, data: Detail): { score: number; reasons: string[]; replaceYear: number | null } {
  let score = 0;
  const reasons: string[] = [];
  const today = data.today;
  let replaceYear: number | null = null;
  if (a.installedDate && a.expectedLifeYears) {
    const age = daysFrom(a.installedDate, today) / 365.25;
    const used = age / a.expectedLifeYears;
    replaceYear = Number(a.installedDate.slice(0, 4)) + a.expectedLifeYears;
    score += Math.min(45, Math.max(0, used * 45));
    if (used >= 1) reasons.push(`Past its ${a.expectedLifeYears}-year expected life`);
    else if (used >= 0.75) reasons.push(`${Math.round(used * 100)}% through its expected life`);
  } else if (!a.expectedLifeYears) {
    reasons.push("No expected life recorded, so age can't be judged");
  }
  const conditionScore = { excellent: 0, good: 6, fair: 18, poor: 32 }[a.condition];
  score += conditionScore;
  if (a.condition === "poor" || a.condition === "fair") reasons.push(`Condition recorded as ${a.condition}`);
  const history = data.maintenance.filter((m) => m.assetId === a.id);
  const repairs = history.filter((m) => m.kind === "repair" && m.status === "done");
  const recentRepairs = repairs.filter((m) => daysFrom(m.date, today) <= 730);
  if (recentRepairs.length) {
    score += Math.min(20, recentRepairs.length * 7);
    reasons.push(`${recentRepairs.length} repair${recentRepairs.length === 1 ? "" : "s"} in the last two years`);
  }
  const repairCost = repairs.reduce((s, m) => s + (m.cost ?? 0), 0);
  if (a.replacementCost && repairCost > a.replacementCost * 0.4) {
    score += 10;
    reasons.push("Repairs already cost over 40% of replacement");
  }
  if (a.nextService && a.nextService < today) {
    score += 12;
    reasons.push(`Service overdue since ${fmtDate(a.nextService)}`);
  }
  if (a.warrantyEnd && a.warrantyEnd < today) reasons.push("Out of warranty — failures are now your cost");
  if (!history.length) reasons.push("No maintenance history yet");
  return { score: Math.min(100, Math.round(score)), reasons, replaceYear };
}

function Handover({ data, o, refresh }: { data: Detail; o: Ops; refresh: () => void }) {
  const p = data.project!;
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [installed, setInstalled] = useState(data.today);
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const addItems = useMutation({
    mutationFn: (items: { title: string; category: string }[]) => api.saveHandoverItems({ projectId: p.id, items }),
    onError: (e) => setError(errMsg(e, "Couldn't add the checklist.")),
    onSettled: refresh,
  });
  const setStatus = useMutation({
    mutationFn: (v: Parameters<typeof api.setHandoverStatus>[0]) => api.setHandoverStatus(v),
    onSettled: refresh,
  });
  const build = useMutation({
    mutationFn: () => api.handoverFromModel({
      projectId: p.id,
      elementIds: [...picked].filter((k) => k.startsWith("e")).map((k) => Number(k.slice(1))),
      roomIds: [...picked].filter((k) => k.startsWith("r")).map((k) => Number(k.slice(1))),
      installedDate: installed || null,
    }),
    onSuccess: (r) => {
      setMessage(`${r.added} assets registered from the model${r.skipped ? `, ${r.skipped} already there` : ""}. Add warranties, serials and service intervals from the O&M manuals.`);
      setPicked(new Set());
    },
    onError: (e) => setError(errMsg(e, "Couldn't build the register.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOpsRecord({ table: "handover", id }),
    onSettled: refresh,
  });
  const registered = new Set(data.assets.map((a) => a.sourceKey));
  const candidates = [
    ...o.elements.map((e) => ({
      key: `e${e.id}`, sourceKey: `element-${e.id}`, label: e.name,
      note: `${e.discipline} · ${e.elementType} · level ${e.level} · ${e.status}`,
    })),
    ...data.rooms.map((r) => ({
      key: `r${r.id}`, sourceKey: `room-${r.id}`, label: `${r.name} — finishes`,
      note: `Space · ${(r.width * r.length).toFixed(1)} m²${r.finish ? ` · ${r.finish}` : ""}`,
    })),
  ];
  const toggle = (key: string) => setPicked((s) => {
    const next = new Set(s);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const applicable = o.handover.filter((h) => h.status !== "na");
  const received = o.handover.filter((h) => h.status === "received");

  return (
    <Panel id="twin-handover" title="Handover into the Twin"
      sub="Two jobs: collect what the owner needs to run the building, and turn the as-built model into the asset register so nothing is retyped."
      action={o.handover.length === 0 ? (
        <button type="button" disabled={addItems.isPending} className={primaryBtn}
          onClick={() => addItems.mutate(HANDOVER_STANDARD.map(([t, category]) => ({ title: t, category })))}>
          Start with the standard checklist
        </button>
      ) : undefined}>
      {applicable.length > 0 && (
        <div className="mt-4">
          <ProgressBar pct={(received.length / applicable.length) * 100} color="var(--success)" label="Handover received" />
          <p className="mt-1.5 font-mono text-[11px] text-[var(--dim)]">
            {received.length} OF {applicable.length} RECEIVED
            {received.length === applicable.length ? " · HANDOVER COMPLETE" : ` · ${applicable.length - received.length} STILL OUTSTANDING`}
          </p>
        </div>
      )}
      {o.handover.length === 0 ? (
        <Empty title="No checklist yet">
          The standard set covers as-builts, commissioning certificates, manuals, warranties, keys
          and the final account. Edit it freely — it's a starting point, not a contract.
        </Empty>
      ) : (
        <ul className="mt-4 space-y-1.5">
          {o.handover.map((h) => (
            <li key={h.id} className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 ${
              h.status === "received" ? "border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_5%,transparent)]" : "border-[var(--border)]"
            }`}>
              <div className="min-w-[180px] flex-1">
                <p className={`font-medium ${h.status === "na" ? "text-[var(--dim)] line-through" : ""}`}>{h.title}</p>
                <p className="font-mono text-[11px] text-[var(--dim)]">
                  {h.category.toUpperCase()}
                  {h.responsible ? ` · ${h.responsible.toUpperCase()}` : ""}
                  {h.documentId ? ` · ${data.documents.find((d) => d.id === h.documentId)?.name ?? "document linked"}` : ""}
                </p>
              </div>
              {data.documents.length > 0 && h.status !== "na" && (
                <select aria-label={`Document for ${h.title}`} value={h.documentId ?? ""}
                  className="min-h-10 max-w-[190px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-xs"
                  onChange={(e) => setStatus.mutate({
                    id: h.id, status: e.target.value ? "received" : h.status,
                    documentId: e.target.value ? Number(e.target.value) : null,
                  })}>
                  <option value="">Link a document…</option>
                  {data.documents.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              )}
              <div className="flex gap-1" role="group" aria-label={`${h.title} status`}>
                {(["pending", "received", "na"] as const).map((s) => (
                  <button key={s} type="button" aria-pressed={h.status === s} disabled={setStatus.isPending}
                    onClick={() => setStatus.mutate({ id: h.id, status: s, documentId: h.documentId })}
                    className={`min-h-9 rounded-full px-3 text-xs font-semibold ${
                      h.status === s ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)] text-[var(--dim)]"
                    }`}>
                    {s === "na" ? "N/A" : s[0]!.toUpperCase() + s.slice(1)}
                  </button>
                ))}
              </div>
              <DeleteBtn label={`Delete ${h.title}`} onClick={() => remove.mutate(h.id)} />
            </li>
          ))}
        </ul>
      )}
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!title.trim()) { setError("Name the handover item first."); return; }
        addItems.mutate([{ title: title.trim(), category: "Documents" }], { onSuccess: () => setTitle("") });
      }}>
        <input aria-label="New handover item" value={title} {...FIELDS.saveHandoverItems.items.title} onChange={(e) => setTitle(e.target.value)}
          className={`${inputCls} min-w-[220px] flex-1`} placeholder="Add something this building specifically needs…" />
        <button type="submit" className={ghostBtn}>Add item</button>
        {o.handover.length > 0 && (
          <button type="button" className={ghostBtn}
            onClick={() => addItems.mutate(HANDOVER_STANDARD.map(([t, category]) => ({ title: t, category })))}>
            Top up from the standard set
          </button>
        )}
      </form>

      <div className="mt-6 border-t border-[var(--border)] pt-5">
        <h4 className="font-bold tracking-tight">Build the register from the as-built model</h4>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          Tick the elements and spaces worth maintaining. Each becomes an asset carrying its system,
          location and where it came from, and re-running this never duplicates anything.
        </p>
        {candidates.length === 0 ? (
          <Empty title="The model is empty">Draw the plan in Studio and record elements in the BIM Explorer. Handover then takes minutes instead of weeks.</Empty>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <Field label="Handover / installation date">
                <input type="date" value={installed} onChange={(e) => setInstalled(e.target.value)} className={inputCls} />
              </Field>
              <button type="button" className={ghostBtn}
                onClick={() => setPicked(new Set(candidates.filter((c) => !registered.has(c.sourceKey)).map((c) => c.key)))}>
                Tick everything unregistered
              </button>
              <button type="button" className={primaryBtn} disabled={!picked.size || build.isPending} onClick={() => build.mutate()}>
                Register {picked.size || ""} as assets
              </button>
            </div>
            <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {candidates.slice(0, 60).map((c) => {
                const done = registered.has(c.sourceKey);
                return (
                  <li key={c.key}>
                    <label className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm ${done ? "border-[color-mix(in_srgb,var(--success)_40%,transparent)] opacity-70" : "border-[var(--border)]"}`}>
                      <input type="checkbox" disabled={done} checked={done || picked.has(c.key)}
                        onChange={() => toggle(c.key)} className="h-5 w-5 shrink-0 accent-[var(--success)]" />
                      <span className="min-w-0">
                        <span className="block break-words font-medium">{c.label}</span>
                        <span className="block break-words text-xs text-[var(--dim)]">{done ? "Already in the register" : c.note}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {message && <p className="mt-3 text-sm font-medium text-[var(--success)]" role="status">{message}</p>}
        <ErrorLine error={error} />
      </div>
    </Panel>
  );
}

const METERS: [string, string][] = [
  ["Grid electricity", "kWh"], ["Generator diesel", "litres"], ["Water", "m³"],
  ["Solar generation", "kWh"], ["Indoor temperature", "°C"], ["Humidity", "%"],
  ["Generator running hours", "h"], ["Other", "units"],
];

function Monitoring({ data, o, refresh }: { data: Detail; o: Ops; refresh: () => void }) {
  const p = data.project!;
  const [meter, setMeter] = useState(METERS[0]![0]);
  const [custom, setCustom] = useState("");
  const [date, setDate] = useState(data.today);
  const [reading, setReading] = useState("");
  const [cost, setCost] = useState("");
  const [notes, setNotes] = useState("");
  const [source, setSource] = useState("Manual reading");
  const [error, setError] = useState("");
  const unit = METERS.find((m) => m[0] === meter)?.[1] ?? "units";
  const save = useMutation({
    mutationFn: () => api.saveReading({
      projectId: p.id, meter: meter === "Other" ? custom.trim() : meter, date,
      reading: Number(reading), unit, cost: cost ? Number(cost) : null, notes,
      source: source.trim() || "Manual reading",
    }),
    onSuccess: () => { setReading(""); setCost(""); setNotes(""); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't record the reading.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOpsRecord({ table: "readings", id }),
    onSettled: refresh,
  });
  const series = useMemo(() => {
    const names = [...new Set(o.readings.map((r) => r.meter))];
    return names.map((name) => {
      const rows = o.readings.filter((r) => r.meter === name).sort((a, b) => a.date.localeCompare(b.date));
      const first = rows[0]!, last = rows.at(-1)!;
      const span = Math.max(1, daysFrom(first.date, last.date));
      // Cumulative meters rise; spot readings (temperature) don't.
      const cumulative = rows.every((r, i) => i === 0 || r.reading >= rows[i - 1]!.reading) && rows.length > 1
        && !/temperature|humidity/i.test(name);
      const consumption = cumulative ? last.reading - first.reading : null;
      const intervals = rows.slice(1).map((r, i) => ({
        label: fmtDate(r.date),
        days: Math.max(1, daysFrom(rows[i]!.date, r.date)),
        delta: r.reading - rows[i]!.reading,
        reading: r.reading,
      }));
      const spend = rows.reduce((s, r) => s + (r.cost ?? 0), 0);
      return { name, rows, first, last, span, cumulative, consumption, intervals, spend };
    });
  }, [o.readings]);
  const gfa = gfaOf(data.rooms);

  return (
    <Panel id="twin-monitoring" title="Energy & environmental monitoring"
      sub="Recorded readings only — this is building performance from data somebody actually captured, never live sensor telemetry. Name the source of every reading (manual, utility bill, a named meter or sensor you read); ARCHSPHERE has no sensor feed into this building and won't pretend otherwise."
      action={o.readings.length ? (
        <button type="button" className={ghostBtn} onClick={() => downloadFile(`${slugName(p.name)}-readings.csv`,
          toCsv([["Meter", "Date", "Reading", "Unit", "Cost", "Source", "Notes"],
            ...o.readings.map((r) => [r.meter, r.date, r.reading, r.unit, r.cost ?? "", r.source, r.notes])]), "text/csv")}>
          Export readings</button>
      ) : undefined}>
      <form className="mt-4 grid gap-3 sm:grid-cols-3" onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (meter === "Other" && !custom.trim()) { setError("Name the meter."); return; }
        if (reading === "") { setError("Enter the reading exactly as the meter shows it."); return; }
        save.mutate();
      }}>
        <Field label="Meter">
          <select value={meter} onChange={(e) => setMeter(e.target.value)} className={selectCls}>
            {METERS.map(([m]) => <option key={m}>{m}</option>)}
          </select>
          {meter === "Other" && <input aria-label="Meter name" value={custom} {...FIELDS.saveReading.meter} onChange={(e) => setCustom(e.target.value)} className={`${inputCls} mt-2`} />}
        </Field>
        <Field label="Date read"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
        <Field label={`Reading (${unit})`}><input type="number" step="any" value={reading} {...FIELDS.saveReading.reading} onChange={(e) => setReading(e.target.value)} className={inputCls} /></Field>
        <Field label={`Bill or purchase (${p.currency}, optional)`}><input type="number" step="any" value={cost} {...FIELDS.saveReading.cost} onChange={(e) => setCost(e.target.value)} className={inputCls} /></Field>
        <Field label="Source of this reading">
          <input value={source} {...FIELDS.saveReading.source} onChange={(e) => setSource(e.target.value)} className={inputCls}
            placeholder="Manual reading / utility bill / named meter" />
        </Field>
        <Field label="Notes"><input value={notes} {...FIELDS.saveReading.notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} placeholder="Dry season, AC running all day…" /></Field>
        <div className="flex items-end"><button type="submit" disabled={save.isPending} className={primaryBtn}>Record reading</button></div>
        <div className="sm:col-span-3"><ErrorLine error={error} /></div>
      </form>

      {series.length === 0 ? (
        <Empty title="No readings yet">Take the first set today, even before handover. A baseline is what makes every later number mean something.</Empty>
      ) : (
        <div className="mt-5 space-y-5">
          {series.map((s) => (
            <div key={s.name} className="rounded-xl border border-[var(--border)] px-4 py-4">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h4 className="font-bold tracking-tight">{s.name}</h4>
                <p className="font-mono text-xs text-[var(--dim)]">
                  {s.rows.length} READINGS · {fmtDate(s.first.date).toUpperCase()} → {fmtDate(s.last.date).toUpperCase()}
                  {" "}· LAST READ {Math.max(0, daysFrom(s.last.date, data.today))} DAY{daysFrom(s.last.date, data.today) === 1 ? "" : "S"} AGO
                  {" "}· SOURCE: {s.last.source.toUpperCase()} · NOT LIVE
                </p>
              </div>
              {s.consumption != null ? (
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                  <span className="font-bold text-[var(--text)]">{s.consumption.toLocaleString()} {s.last.unit}</span>{" "}
                  over {s.span} days — {(s.consumption / s.span).toFixed(1)} {s.last.unit} a day
                  {gfa && /kwh/i.test(s.last.unit) ? `, ${((s.consumption / s.span * 365) / gfa).toFixed(0)} kWh/m² a year across ${gfa.toFixed(0)} m²` : ""}
                  {s.spend ? `. Recorded cost ${money(p.currency, s.spend)} (${money(p.currency, s.spend / Math.max(1, s.consumption))} per ${s.last.unit})` : ""}.
                </p>
              ) : (
                <p className="mt-1.5 text-sm text-[var(--dim)]">
                  Latest {s.last.reading} {s.last.unit}
                  {s.rows.length > 1 ? ` · range ${Math.min(...s.rows.map((r) => r.reading))}–${Math.max(...s.rows.map((r) => r.reading))} ${s.last.unit}` : " · one more reading turns this into a trend"}
                </p>
              )}
              {s.cumulative && s.intervals.length > 0 && (
                <Bars format={(x) => `${x.toFixed(1)} ${s.last.unit}/day`}
                  rows={s.intervals.slice(-12).map((i) => ({
                    label: i.label, value: i.delta / i.days, color: "var(--accent)",
                    note: `${i.delta.toLocaleString()} ${s.last.unit} in ${i.days} days`,
                  }))} />
              )}
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {s.rows.slice(-10).map((r) => (
                  <li key={r.id} className="flex items-center gap-1 rounded-full border border-[var(--border)] py-0.5 pl-3 pr-1 font-mono text-[11px]">
                    {fmtDate(r.date)} · {r.reading.toLocaleString()} {r.unit} · {r.source}
                    <DeleteBtn label={`Delete ${s.name} reading on ${r.date}`} onClick={() => remove.mutate(r.id)} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function Predictive({ data, risks, refresh }: {
  data: Detail; risks: { a: Asset; score: number; reasons: string[]; replaceYear: number | null }[];
  refresh: () => void;
}) {
  const p = data.project!;
  const schedule = useMutation({
    mutationFn: (a: Asset) => api.addMaintenance({
      assetId: a.id, projectId: p.id,
      date: a.nextService && a.nextService > data.today ? a.nextService : data.today,
      kind: "inspection", status: "scheduled",
      notes: "Raised from the predictive maintenance list — inspect before it fails.",
    }),
    onSettled: refresh,
  });
  return (
    <Panel id="twin-predictive" title="Predictive maintenance"
      sub="Forecast from your recorded history only: age against expected life, condition, repair frequency, repair cost against replacement, and overdue servicing — scored openly, with the reasons, source data and confidence beside every number. No sensor feed is connected, so nothing here is live building data; meter readings you record are shown as recorded readings, never as a live stream.">
      {risks.length === 0 ? (
        <Empty title="Nothing to score yet">Register assets above, give them expected lives, and this list starts telling you what to look at first.</Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {risks.slice(0, 15).map(({ a, score, reasons, replaceYear }) => (
            <li key={a.id} className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--border)] px-4 py-3">
              <div className="w-16 shrink-0 text-center">
                <p className={`font-mono text-2xl font-semibold ${score >= 70 ? "text-[var(--danger)]" : score >= 40 ? "text-[var(--warning-text)]" : "text-[var(--success)]"}`}>{score}</p>
                <p className="font-mono text-[11px] tracking-wide text-[var(--dim)]">Risk</p>
              </div>
              <div className="min-w-[200px] flex-1">
                <p className="font-bold tracking-tight">
                  {a.name}{" "}
                  <span className={pill(score >= 70 ? "bad" : score >= 40 ? "warn" : "ok")}>
                    {score >= 70 ? "ACT NOW" : score >= 40 ? "PLAN IT" : "HEALTHY"}
                  </span>
                </p>
                <p className="text-sm leading-relaxed text-[var(--dim)]">
                  {a.system}{a.locationInBuilding ? ` · ${a.locationInBuilding}` : ""}
                  {replaceYear ? ` · replacement due around ${replaceYear}` : ""}
                  {a.replacementCost ? ` · ${compactMoney(p.currency, a.replacementCost)} to replace` : ""}
                </p>
                <ul className="mt-1 space-y-0.5 text-sm text-[var(--dim)]">
                  {reasons.map((r) => <li key={r}>• {r}</li>)}
                </ul>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--dim)]">
                  {(() => {
                    const facts = [
                      a.installedDate ? `installed ${fmtDate(a.installedDate)}` : null,
                      a.expectedLifeYears ? `${a.expectedLifeYears}-year expected life` : null,
                      a.condition ? `condition ${a.condition}` : null,
                      a.nextService ? `next service ${fmtDate(a.nextService)}` : null,
                      a.replacementCost ? "replacement cost recorded" : null,
                    ].filter(Boolean);
                    const confidence = facts.length >= 4 ? "medium" : facts.length >= 2 ? "low-medium" : "low";
                    return <>Source data: {facts.length ? facts.join(" · ") : "register entry only — no installation date, expected life or service history yet"}.
                      {" "}Assumptions: wear follows the recorded expected life and service pattern; no sensor or manufacturer telemetry is used.
                      {" "}Confidence: <span className="font-bold">{confidence}</span> ({facts.length}/5 key facts recorded).</>;
                  })()}
                </p>
                <div className="mt-2 max-w-sm"><ProgressBar pct={score} color={score >= 70 ? "var(--danger)" : score >= 40 ? "var(--amber)" : "var(--success)"} label={`${a.name} risk`} /></div>
              </div>
              {score >= 40 && (
                <button type="button" disabled={schedule.isPending} onClick={() => schedule.mutate(a)} className={ghostBtn}>
                  Schedule an inspection
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Lifecycle({ data, refresh }: { data: Detail; refresh: () => void }) {
  const p = data.project!;
  const [editing, setEditing] = useState<number | null>(null);
  const [life, setLife] = useState("");
  const [cost, setCost] = useState("");
  const [maker, setMaker] = useState("");
  const [modelNo, setModelNo] = useState("");
  const [serial, setSerial] = useState("");
  const [inflation, setInflation] = useState("8");
  const save = useMutation({
    mutationFn: (id: number) => api.saveAssetLifecycle({
      id, expectedLifeYears: life ? Number(life) : null,
      replacementCost: cost ? Number(cost) : null,
      manufacturer: maker, modelNo, serial,
    }),
    onSuccess: () => setEditing(null),
    onSettled: refresh,
  });
  const thisYear = Number(data.today.slice(0, 4));
  const plan = useMemo(() => {
    const rows = new Map<number, { items: string[]; today: number; inflated: number }>();
    for (const a of data.assets) {
      if (!a.installedDate || !a.expectedLifeYears) continue;
      let year = Number(a.installedDate.slice(0, 4)) + a.expectedLifeYears;
      while (year < thisYear) year += a.expectedLifeYears;
      for (let y = year; y <= thisYear + 25; y += a.expectedLifeYears) {
        const row = rows.get(y) ?? { items: [], today: 0, inflated: 0 };
        row.items.push(a.name);
        row.today += a.replacementCost ?? 0;
        row.inflated += (a.replacementCost ?? 0) * (1 + (Number(inflation) || 0) / 100) ** (y - thisYear);
        rows.set(y, row);
      }
    }
    return [...rows.entries()].sort((a, b) => a[0] - b[0]);
  }, [data.assets, inflation, thisYear]);
  const unplanned = data.assets.filter((a) => !a.expectedLifeYears || !a.replacementCost || !a.installedDate);
  const total25 = plan.reduce((s, [, r]) => s + r.today, 0);

  return (
    <Panel id="twin-lifecycle" title="Lifecycle replacement plan"
      sub="Twenty-five years of renewals from installation dates, expected lives and replacement costs you record. This is the number that turns a building from a purchase into a budget."
      action={plan.length ? (
        <button type="button" className={ghostBtn} onClick={() => downloadFile(`${slugName(p.name)}-lifecycle-plan.csv`,
          toCsv([["Year", "Replacements", "Cost at today's prices", `Cost inflated at ${inflation}%`],
            ...plan.map(([y, r]) => [y, r.items.join("; "), Math.round(r.today), Math.round(r.inflated)])]), "text/csv")}>
          Export plan</button>
      ) : undefined}>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <Field label="Inflation assumption % a year">
          <input type="number" step="any" value={inflation} onChange={(e) => setInflation(e.target.value)} className={`${inputCls} w-32`} />
        </Field>
        {plan.length > 0 && (
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            <span className="font-bold text-[var(--text)]">{money(p.currency, total25)}</span> of renewals
            over 25 years at today's prices — set aside about{" "}
            <span className="font-bold text-[var(--text)]">{money(p.currency, total25 / 25)} a year</span> and
            none of it arrives as a surprise.
          </p>
        )}
      </div>
      {plan.length === 0 ? (
        <Empty title="The plan needs three facts per asset">
          Installation date, expected life and replacement cost. Fill them in below and the forecast
          builds itself, renewals repeating on their own cycles.
        </Empty>
      ) : (
        <Bars format={(x) => compactMoney(p.currency, x)}
          rows={plan.slice(0, 20).map(([y, r]) => ({
            label: String(y), value: r.today, color: y <= thisYear + 2 ? "var(--danger)" : "var(--bronze)",
            note: `${r.items.slice(0, 3).join(", ")}${r.items.length > 3 ? ` +${r.items.length - 3} more` : ""} · inflated ${compactMoney(p.currency, r.inflated)}`,
          }))} />
      )}

      <h4 className="mt-6 font-bold tracking-tight">Lifecycle facts</h4>
      {data.assets.length === 0 ? (
        <p className="mt-1 text-sm text-[var(--dim)]">No assets in the register yet.</p>
      ) : (
        <ul className="mt-2 divide-y divide-[var(--border)]">
          {data.assets.map((a) => (
            <li key={a.id} className="py-2.5">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="min-w-[170px] flex-1">
                  <span className="font-medium">{a.name}</span>
                  <span className="block text-xs text-[var(--dim)]">
                    {[a.manufacturer, a.modelNo, a.serial ? `S/N ${a.serial}` : ""].filter(Boolean).join(" · ") || a.system}
                    {a.installedDate ? ` · installed ${fmtDate(a.installedDate)}` : " · no installation date"}
                  </span>
                </span>
                <span className="font-mono text-xs text-[var(--dim)]">
                  {a.expectedLifeYears ? `${a.expectedLifeYears} YR LIFE` : "LIFE ?"} ·{" "}
                  {a.replacementCost ? compactMoney(p.currency, a.replacementCost) : "COST ?"}
                </span>
                <button type="button" className="min-h-10 rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold"
                  onClick={() => {
                    setEditing(editing === a.id ? null : a.id);
                    setLife(a.expectedLifeYears ? String(a.expectedLifeYears) : "");
                    setCost(a.replacementCost ? String(a.replacementCost) : "");
                    setMaker(a.manufacturer); setModelNo(a.modelNo); setSerial(a.serial);
                  }}>
                  {editing === a.id ? "Close" : "Edit"}
                </button>
              </div>
              {editing === a.id && (
                <form className="mt-3 grid gap-3 rounded-xl border border-[var(--border)] p-4 sm:grid-cols-3"
                  onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(a.id); }}>
                  <Field label="Expected life (years)"><input type="number" value={life} {...FIELDS.saveAssetLifecycle.expectedLifeYears} onChange={(e) => setLife(e.target.value)} className={inputCls} /></Field>
                  <Field label={`Replacement cost (${p.currency})`}><input type="number" step="any" value={cost} {...FIELDS.saveAssetLifecycle.replacementCost} onChange={(e) => setCost(e.target.value)} className={inputCls} /></Field>
                  <Field label="Manufacturer"><input value={maker} {...FIELDS.saveAssetLifecycle.manufacturer} onChange={(e) => setMaker(e.target.value)} className={inputCls} /></Field>
                  <Field label="Model"><input value={modelNo} {...FIELDS.saveAssetLifecycle.modelNo} onChange={(e) => setModelNo(e.target.value)} className={inputCls} /></Field>
                  <Field label="Serial number"><input value={serial} {...FIELDS.saveAssetLifecycle.serial} onChange={(e) => setSerial(e.target.value)} className={inputCls} /></Field>
                  <div className="flex items-end"><button type="submit" disabled={save.isPending} className={primaryBtn}>Save</button></div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {unplanned.length > 0 && data.assets.length > 0 && (
        <p className="mt-3 text-sm text-[var(--dim)]">
          {unplanned.length} of {data.assets.length} assets can't be forecast yet — they're missing an
          installation date, an expected life or a replacement cost. The plan above understates the
          building until they're filled in.
        </p>
      )}
    </Panel>
  );
}
