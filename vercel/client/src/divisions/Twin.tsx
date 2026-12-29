import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api";
import { assetSystemsForType, compactMoney, daysFrom, dueLabel, fmtDate, money } from "../data";
import type { Detail } from "../analysis";
import { DeleteBtn, Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "../ui";
import {
  InspectorPanel, InspectorRows, KpiStrip, RailPanel, RailSection, SegmentedTabs, TreeButton,
  ViewerStatusBar, Workbench, jumpTo,
} from "../DivisionChrome";
import { Model3D, useTools } from "../tools";
import { RenderView } from "../RenderView";
import { BuildingPassportPanel, PerformancePanel } from "../Lifecycle";

type Asset = Detail["assets"][number];
const CONDITION: Record<Asset["condition"], string> = {
  excellent: "bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]",
  good: "bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]",
  fair: "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]",
  poor: "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]",
};

export function TwinDivision({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab?: (t: string) => void;
}) {
  const p = data.project!;
  const assets = data.assets;
  const tools = useTools(p.id);
  const elements = tools.data?.elements ?? [];
  const [editing, setEditing] = useState<Asset | "new" | null>(null);
  const [queryText, setQueryText] = useState("");
  const [system, setSystem] = useState("all");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [focusInstance, setFocusInstance] = useState(false);
  const [asOf, setAsOf] = useState(data.today);
  const [widgets, setWidgets] = useState<Set<string>>(new Set(["tree"]));
  const [section, setSection] = useState("model");

  const overdue = assets.filter((a) => a.nextService && a.nextService < data.today);
  const dueSoon = assets.filter((a) => a.nextService && a.nextService >= data.today && daysFrom(data.today, a.nextService) <= 30);
  const warrantySoon = assets.filter((a) => a.warrantyEnd && daysFrom(data.today, a.warrantyEnd) >= 0 && daysFrom(data.today, a.warrantyEnd) <= 90);
  const spend = data.maintenance.filter((m) => m.status === "done").reduce((s, m) => s + (m.cost ?? 0), 0);
  const scheduled = data.maintenance.filter((m) => m.status === "scheduled");

  const systems = [...new Set(assets.map((a) => a.system))];
  const selected = assets.find((a) => a.id === selectedId) ?? null;
  const visible = assets.filter((a) =>
    (system === "all" || a.system === system) &&
    !hidden.has(a.system) &&
    (!focusInstance || !selected || a.id === selected.id) &&
    (!a.installedDate || a.installedDate <= asOf) &&
    `${a.name} ${a.system} ${a.locationInBuilding}`.toLowerCase().includes(queryText.toLowerCase()));
  const toggleSystem = (sys: string) => setHidden((h) => {
    const next = new Set(h);
    if (next.has(sys)) next.delete(sys); else next.add(sys);
    return next;
  });
  const toggleWidget = (w: string, target?: string) => {
    setWidgets((prev) => {
      const next = new Set(prev);
      if (next.has(w)) next.delete(w); else next.add(w);
      return next;
    });
    if (target) jumpTo(target);
  };
  const timelineDays = (() => {
    const dates = assets.map((a) => a.installedDate).filter(Boolean) as string[];
    const earliest = dates.length ? dates.sort()[0]! : data.today;
    const span = Math.max(1, daysFrom(earliest, data.today));
    return { earliest, span, offset: Math.min(span, Math.max(0, daysFrom(earliest, asOf))) };
  })();

  return (
    <div className="space-y-6">
      <KpiStrip items={[
        { label: "Assets registered", value: String(assets.length), note: systems.length ? `${systems.length} system${systems.length === 1 ? "" : "s"}` : "Register at handover" },
        { label: "Service overdue", value: String(overdue.length), note: dueSoon.length ? `${dueSoon.length} due within 30 days` : "Nothing due soon", tone: overdue.length ? "danger" : undefined },
        { label: "Warranties ending", value: String(warrantySoon.length), note: warrantySoon.length ? "Within 90 days — log defects now" : "None ending soon", tone: warrantySoon.length ? "warning" : undefined },
        { label: "Maintenance spend", value: spend ? compactMoney(p.currency, spend) : "—", note: scheduled.length ? `${scheduled.length} visit${scheduled.length === 1 ? "" : "s"} scheduled` : "Recorded cost to date" },
      ]} />

      {/* Phase 4 — Twin is operations-after-construction, kept separate
          from Build and Engineering: the building as it runs, its assets
          and their service rhythm, then the passport and the performance
          lessons. Secondary panels collapse; nothing here schedules
          construction work. */}
      <SegmentedTabs label="Twin sections" active={section}
        tabs={[
          { id: "model", label: "Building model" },
          { id: "assets", label: "Assets", badge: String(assets.length) },
          { id: "maintenance", label: "Maintenance history" },
          { id: "passport", label: "Building passport" },
          { id: "performance", label: "Performance" },
        ]}
        onPick={(id) => {
          setSection(id);
          jumpTo(id === "model" ? "twin-model" : id === "assets" ? "twin-assets"
            : id === "maintenance" ? "twin-maintenance" : id === "passport" ? "twin-passport" : "twin-performance");
        }} />

      {/* The building model is Twin's central visual: the same real model
          Studio drew, read here as the operating asset. An empty model
          stays honestly empty and points at where to build it. */}
      <Panel id="twin-model" title="Building model — the twin, in real light"
        sub={data.rooms.length
          ? "The twin in day, dusk and night light. Walk through it, play the guided tour, or make a picture."
          : "No model yet — model the building in Studio and the twin stands here."}
        action={goTab ? (
          <button type="button" onClick={() => goTab("studio")} className={ghostBtn}>
            {data.rooms.length ? "Open in Studio →" : "Model it in Studio →"}
          </button>
        ) : undefined}>
        <div className="mt-3">
          {data.rooms.length ? (
            <RenderView data={data} elements={elements} heightClass="h-[min(54dvh,480px)]" />
          ) : (
            <Model3D rooms={data.rooms} height="h-[min(48dvh,420px)] sm:h-[460px]" interactive
              status="DIGITAL TWIN · NO MODEL YET"
              label={`Digital twin model of ${p.name}`}
              emptyAction={goTab ? { label: "Model it in Studio →", onClick: () => goTab("studio") } : undefined} />
          )}
        </div>
      </Panel>

      {/* Dockable widgets: each opens a real panel below. */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Twin widgets">
        <span className="text-xs font-semibold text-[var(--dim)]">Widgets</span>
        {([
          ["tree", "Tree view", undefined],
          ["reality", "Reality data", "twin-handover"],
          ["sensors", "IoT sensors", "twin-monitoring"],
          ["trend", "Sensor trend", "twin-monitoring"],
          ["issues", "Issue resolution", "twin-predictive"],
          ["lifecycle", "Lifecycle", "twin-lifecycle"],
        ] as const).map(([id, label, target]) => (
          <button key={id} type="button" aria-pressed={widgets.has(id)}
            onClick={() => toggleWidget(id, target)}
            className={`min-h-9 rounded-md border px-3 text-xs font-bold ${widgets.has(id)
              ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]"
              : "border-[var(--border)] text-[var(--dim)]"}`}>
            {label}
          </button>
        ))}
        <span className="text-xs text-[var(--dim)]">Readings are manual / historical unless a named sensor source says otherwise — never live by default.</span>
      </div>

      {(overdue.length > 0 || dueSoon.length > 0 || warrantySoon.length > 0) && (
        <div className="rounded-xl border border-[color-mix(in_srgb,var(--amber)_60%,transparent)] bg-[var(--amber)]/[0.07] px-5 py-4" role="alert">
          <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--warning-text)]">
            SERVICE NOTIFICATIONS · {overdue.length} OVERDUE · {dueSoon.length} DUE WITHIN 30 DAYS
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {overdue.map((a) => (
              <li key={`o${a.id}`}>
                <span className="font-semibold">{a.name}</span> — service was due {fmtDate(a.nextService)} ({dueLabel(daysFrom(data.today, a.nextService!)).toLowerCase()}).
                {" "}<button type="button" onClick={() => setEditing(a)} className="font-semibold text-[var(--accent)] underline">Open asset to log service</button>
              </li>
            ))}
            {dueSoon.map((a) => (
              <li key={`d${a.id}`}>
                <span className="font-semibold">{a.name}</span> — service due {fmtDate(a.nextService)} ({dueLabel(daysFrom(data.today, a.nextService!)).toLowerCase()}). Book it now.
                {" "}<button type="button" onClick={() => setEditing(a)} className="font-semibold text-[var(--accent)] underline">Open asset</button>
              </li>
            ))}
            {warrantySoon.map((a) => (
              <li key={`w${a.id}`}><span className="font-semibold">{a.name}</span> — warranty ends {fmtDate(a.warrantyEnd)}. Log any defects before it does.</li>
            ))}
          </ul>
        </div>
      )}

      {assets.length > 0 && <AsBuiltCompleteness assets={assets} onEdit={setEditing} />}

      <Workbench label="Twin viewer"
        left={widgets.has("tree") ? (
          <RailPanel title="Twin tree">
            <div className="px-3 pt-3">
              <input aria-label="Search the twin tree" value={queryText} onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search elements…" className={`${inputCls} w-full`} />
            </div>
            <RailSection label={p.name}>
              <div className="flex flex-wrap gap-1 px-3 pb-1">
                <button type="button" onClick={() => setHidden(new Set())}
                  className="min-h-8 rounded border border-[var(--border)] px-2 font-mono text-[11px] font-bold">Show all</button>
                <button type="button" onClick={() => setHidden(new Set(systems))}
                  className="min-h-8 rounded border border-[var(--border)] px-2 font-mono text-[11px] font-bold">Hide all</button>
                <button type="button" onClick={() => setHidden(new Set(systems.filter((x) => !hidden.has(x))))}
                  className="min-h-8 rounded border border-[var(--border)] px-2 font-mono text-[11px] font-bold">Invert</button>
                <button type="button" aria-pressed={focusInstance} disabled={!selected}
                  onClick={() => setFocusInstance((f) => !f)}
                  className="min-h-8 rounded border border-[var(--accent)] px-2 font-mono text-[11px] font-bold text-[var(--accent-soft)] disabled:opacity-40">
                  {focusInstance ? "EXIT INSTANCE FOCUS" : "INSTANCE FOCUS"}
                </button>
              </div>
              {systems.length === 0 && <p className="px-3 py-1 text-xs text-[var(--dim)]">No systems yet — register the first asset.</p>}
              {systems.map((sys) => (
                <div key={sys}>
                  <div className="flex items-center">
                    <div className="min-w-0 flex-1">
                      <TreeButton label={sys} active={system === sys} meta={`${assets.filter((a) => a.system === sys).length}`}
                        onClick={() => setSystem(system === sys ? "all" : sys)} />
                    </div>
                    <button type="button" aria-pressed={!hidden.has(sys)}
                      aria-label={`${hidden.has(sys) ? "Show" : "Hide"} ${sys}`}
                      onClick={() => toggleSystem(sys)}
                      className="mr-2 min-h-8 min-w-8 rounded border border-[var(--border)] font-mono text-[11px] font-bold">
                      {hidden.has(sys) ? "○" : "●"}
                    </button>
                  </div>
                  {system === sys && assets.filter((a) => a.system === sys).map((a) => (
                    <TreeButton key={a.id} label={`  ${a.name}`} active={selectedId === a.id}
                      meta={a.condition}
                      onClick={() => setSelectedId(a.id)}
                      onDoubleClick={() => setEditing(a)} />
                  ))}
                </div>
              ))}
            </RailSection>
          </RailPanel>
        ) : undefined}
        right={(
          <InspectorPanel title={selected ? selected.name : "Properties"}
            eyebrow={selected ? `${selected.system} · element` : "Select an element"}>
            {selected ? (
              <>
                <InspectorRows rows={[
                  ["System", selected.system],
                  ["Condition", selected.condition],
                  ["Location", selected.locationInBuilding || "Not recorded"],
                  ["Manufacturer", selected.manufacturer || "Not recorded"],
                  ["Model", selected.modelNo || "Not recorded"],
                  ["Serial", selected.serial || "Not recorded"],
                  ["Installed", selected.installedDate ? fmtDate(selected.installedDate) : "Not recorded"],
                  ["Warranty ends", selected.warrantyEnd ? fmtDate(selected.warrantyEnd) : "Not recorded"],
                  ["Service interval", selected.serviceIntervalMonths ? `Every ${selected.serviceIntervalMonths} months` : "Not set"],
                  ["Next service", selected.nextService ? fmtDate(selected.nextService) : "—"],
                  ["Last serviced", selected.lastServiceDate ? fmtDate(selected.lastServiceDate) : "Not recorded"],
                ]} />
                <div className="flex flex-wrap gap-1.5 px-3.5 pb-3">
                  <button type="button" onClick={() => setEditing(selected)}
                    className="min-h-9 rounded-md bg-[var(--accent)] px-3 text-xs font-bold text-[var(--on-accent)]">Edit element</button>
                  <button type="button" aria-pressed={focusInstance} onClick={() => setFocusInstance((f) => !f)}
                    className="min-h-9 rounded-md border border-[var(--border-strong)] px-3 text-xs font-bold">
                    {focusInstance ? "Show whole twin" : "Instance focus"}
                  </button>
                </div>
              </>
            ) : (
              <p className="px-3.5 pb-3 text-sm leading-relaxed text-[var(--dim)]">
                Pick an element in the tree or the register. Its properties, warranty and
                service rhythm appear here; double-click in the tree opens the editor.
              </p>
            )}
          </InspectorPanel>
        )}
        centre={<>
      <Panel id="twin-assets" title="Asset register"
        sub="Every system and piece of equipment worth maintaining, with its warranty, condition and service rhythm. Logging a service resets the clock automatically."
        action={<button type="button" onClick={() => setEditing("new")} className={primaryBtn}>+ Register asset</button>}>
        {editing && (
          <div className="mt-4">
            <AssetForm asset={editing === "new" ? null : editing} data={data} invalidate={invalidate} onDone={() => setEditing(null)} />
          </div>
        )}
        {assets.length === 0 && !editing ? (
          <Empty title="Nothing registered yet">
            Start at handover, or start today with what you know for this {p.type}: structure/deck,
            drainage, plant, lifts, bearings/joints, pavement, lighting or process systems as
            applicable. Each gets an inspection/service interval, and Twin watches the
            calendar so nobody has to remember.
          </Empty>
        ) : assets.length > 0 ? (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              <input aria-label="Search assets" value={queryText} onChange={(e) => setQueryText(e.target.value)}
                placeholder="Search assets…" className={`${inputCls} min-w-44 flex-1`} />
              {systems.length > 1 && (
                <select aria-label="Filter by system" value={system} onChange={(e) => setSystem(e.target.value)}
                  className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
                  <option value="all">All systems</option>
                  {systems.map((s) => <option key={s}>{s}</option>)}
                </select>
              )}
            </div>
            <ul className="mt-4 space-y-3">
              {visible.map((a) => (
                <div key={a.id} onClick={() => setSelectedId(a.id)} role="presentation"
                  className={selectedId === a.id ? "rounded-md outline outline-1 outline-[var(--accent)]" : ""}>
                  <AssetCard asset={a} data={data} invalidate={invalidate} onEdit={() => setEditing(a)} />
                </div>
              ))}
            </ul>
            {visible.length === 0 && <p className="mt-4 text-sm text-[var(--dim)]">No assets match that.</p>}
          </>
        ) : null}
      </Panel>

        <ViewerStatusBar
          prompt={selected ? `Element selected: ${selected.name} — edit it, focus the instance, or log maintenance below.` : "Select an element in the tree to inspect it."}
          scope={`${visible.length} of ${assets.length} elements visible · as of ${fmtDate(asOf)}${focusInstance && selected ? " · instance focus" : ""}`} />
        <div className="app-panel flex flex-wrap items-center gap-3 px-4 py-3">
          <span className="text-xs font-semibold text-[var(--dim)]">Timeline</span>
          <input type="range" min={0} max={timelineDays.span} value={timelineDays.offset}
            aria-label="Scrub the twin timeline"
            onChange={(e) => {
              const d = new Date(`${timelineDays.earliest}T00:00:00`);
              d.setDate(d.getDate() + Number(e.target.value));
              setAsOf(d.toISOString().slice(0, 10));
            }}
            className="min-w-40 flex-1 accent-[var(--accent)]" />
          <input type="date" aria-label="Twin as-of date" value={asOf} max={data.today}
            onChange={(e) => setAsOf(e.target.value || data.today)} className={`${inputCls} w-auto`} />
          <button type="button" onClick={() => setAsOf(data.today)}
            className="min-h-9 rounded-md border border-[var(--border-strong)] px-3 text-xs font-bold">Today</button>
          <span className="text-xs text-[var(--dim)]">Elements installed after this date are hidden — the twin as it stood then.</span>
        </div>
        </>} />

      {data.maintenance.length > 0 && (
        <Panel id="twin-maintenance" title="Maintenance history" sub="Every service, repair and inspection across the building, newest first.">
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {data.maintenance.slice(0, 15).map((m) => (
              <li key={m.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-sm">
                <span className="font-mono text-xs text-[var(--dim)]">{fmtDate(m.date).toUpperCase()}</span>
                <span className="min-w-0 grow basis-full sm:basis-0">
                  <span className="font-semibold">{assets.find((a) => a.id === m.assetId)?.name ?? "Removed asset"}</span>
                  <span className="text-[var(--dim)]"> · {m.kind}{m.status === "scheduled" ? " (scheduled)" : ""}{m.notes ? ` — ${m.notes}` : ""}</span>
                </span>
                {m.cost != null && <span className="font-mono text-[13px]">{money(p.currency, m.cost)}</span>}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* Global Directive Phase 6 — Building Lifecycle Intelligence:
          the Building Passport (the building's secure digital record
          into operation) and Building Performance Intelligence (the
          Design → Occupancy → Performance → Lessons loop), both drawn
          from the same project record. Secondary to the assets above,
          so each collapses without hiding anything. */}
      <div id="twin-passport" className="scroll-mt-3">
        <details className="app-panel px-4 py-3" open aria-label="Building passport">
          <summary className="cursor-pointer text-sm font-bold leading-snug">
            Building passport — the building's digital record into operation
          </summary>
          <div className="mt-3">
            <BuildingPassportPanel projectId={p.id} invalidate={invalidate} />
          </div>
        </details>
      </div>
      <div id="twin-performance" className="scroll-mt-3">
        <details className="app-panel px-4 py-3" open aria-label="Building performance">
          <summary className="cursor-pointer text-sm font-bold leading-snug">
            Building performance — what the occupied building teaches the next design
          </summary>
          <div className="mt-3">
            <PerformancePanel projectId={p.id} invalidate={invalidate} />
          </div>
        </details>
      </div>
    </div>
  );
}

function AssetCard({ asset: a, data, invalidate, onEdit }: {
  asset: Asset; data: Detail; invalidate: () => void; onEdit: () => void;
}) {
  const p = data.project!;
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(data.today);
  const [kind, setKind] = useState<"service" | "repair" | "inspection">("service");
  const [status, setStatus] = useState<"done" | "scheduled">("done");
  const [cost, setCost] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const log = useMutation({
    mutationFn: () => api.addMaintenance({
      assetId: a.id, projectId: p.id, date, kind, status,
      cost: cost === "" ? null : Number(cost), notes: notes.trim(),
    }),
    onSuccess: () => { setCost(""); setNotes(""); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't log that.")),
    onSettled: invalidate,
  });
  const toggleLog = useMutation({
    mutationFn: (m: Detail["maintenance"][number]) =>
      api.updateMaintenance({ id: m.id, status: m.status === "done" ? "scheduled" : "done" }),
    onSettled: invalidate,
  });
  const removeLog = useMutation({ mutationFn: (id: number) => api.deleteMaintenance({ id }), onSettled: invalidate });
  const removeAsset = useMutation({ mutationFn: () => api.deleteAsset({ id: a.id }), onSettled: invalidate });

  const history = data.maintenance.filter((m) => m.assetId === a.id);
  const serviceDays = a.nextService ? daysFrom(data.today, a.nextService) : null;
  const ageYears = a.installedDate ? (daysFrom(a.installedDate, data.today) / 365) : null;

  return (
    <li className={`rounded-xl border px-4 py-3.5 ${serviceDays != null && serviceDays < 0 ? "border-[color-mix(in_srgb,var(--danger)_60%,transparent)] bg-[color-mix(in_srgb,var(--danger)_4%,transparent)]" : "border-[var(--border)]"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[var(--accent)]">{a.system}</span>
        <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${CONDITION[a.condition]}`}>{a.condition.toUpperCase()}</span>
        <span className="min-w-0 grow basis-full font-semibold sm:basis-0">{a.name}</span>
        <button type="button" onClick={onEdit} className="min-h-9 px-2 font-mono text-xs text-[var(--accent)]">Edit</button>
        <DeleteBtn label={`Delete asset ${a.name}`} onClick={() => removeAsset.mutate()} />
      </div>
      <p className="mt-1 font-mono text-[11px] leading-relaxed text-[var(--dim)]">
        {[
          a.locationInBuilding.toUpperCase(),
          ageYears != null ? `INSTALLED ${fmtDate(a.installedDate).toUpperCase()} (${ageYears < 1 ? `${Math.max(0, Math.round(ageYears * 12))} MO` : `${ageYears.toFixed(1)} YRS`})` : "",
          a.warrantyEnd ? `WARRANTY TO ${fmtDate(a.warrantyEnd).toUpperCase()}` : "",
          a.serviceIntervalMonths ? `SERVICE EVERY ${a.serviceIntervalMonths} MO` : "NO SERVICE INTERVAL",
        ].filter(Boolean).join(" · ")}
      </p>
      {a.nextService && serviceDays != null && (
        <p className={`mt-1 text-sm font-semibold ${serviceDays < 0 ? "text-[var(--danger)]" : serviceDays <= 30 ? "text-[var(--warning-text)]" : "text-[var(--dim)]"}`}>
          Next service {fmtDate(a.nextService)} — {dueLabel(serviceDays).toLowerCase()}
          {a.lastServiceDate ? ` · last done ${fmtDate(a.lastServiceDate)}` : ""}
        </p>
      )}
      {a.notes && <p className="mt-1 text-sm text-[var(--dim)]">{a.notes}</p>}

      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="mt-2.5 min-h-9 font-mono text-xs font-bold text-[var(--accent)]">
        {open ? "CLOSE" : `LOG MAINTENANCE${history.length ? ` · ${history.length} RECORD${history.length === 1 ? "" : "S"}` : ""}`}
      </button>

      {open && (
        <div className="mt-2 rounded-lg bg-[var(--bg)] p-3">
          <form className="grid gap-2 sm:grid-cols-[150px_130px_130px_120px_minmax(0,1fr)_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              if (!date) { setError("Pick a date."); return; }
              log.mutate();
            }}>
            <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} /></Field>
            <Field label="Kind">
              <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={inputCls}>
                <option value="service">Service</option><option value="repair">Repair</option><option value="inspection">Inspection</option>
              </select>
            </Field>
            <Field label="Status">
              <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={inputCls}>
                <option value="done">Done</option><option value="scheduled">Scheduled</option>
              </select>
            </Field>
            <Field label={`Cost (${p.currency})`}><input inputMode="decimal" step="any" value={cost} onChange={(e) => setCost(e.target.value)} className={inputCls} {...FIELDS.addMaintenance.cost} /></Field>
            <Field label="Notes"><input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Filters and oil changed" className={inputCls} {...FIELDS.addMaintenance.notes} /></Field>
            <button type="submit" disabled={log.isPending} className={`${primaryBtn} self-end`}>Log</button>
          </form>
          <ErrorLine error={error} />
          {history.length > 0 && (
            <ul className="mt-3 divide-y divide-[var(--border)] text-sm">
              {history.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="font-mono text-xs text-[var(--dim)]">{fmtDate(m.date).toUpperCase()}</span>
                  <span className="min-w-0 grow basis-full sm:basis-0">{m.kind}{m.notes ? ` — ${m.notes}` : ""}</span>
                  {m.cost != null && <span className="shrink-0 whitespace-nowrap font-mono text-xs">{money(p.currency, m.cost)}</span>}
                  <button type="button" onClick={() => toggleLog.mutate(m)}
                    className={`min-h-8 rounded-full px-2.5 font-mono text-[11px] font-bold ${m.status === "done" ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]" : "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"}`}>
                    {m.status.toUpperCase()}
                  </button>
                  <DeleteBtn label="Delete maintenance record" onClick={() => removeLog.mutate(m.id)} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

function AssetForm({ asset, data, invalidate, onDone }: {
  asset: Asset | null; data: Detail; invalidate: () => void; onDone: () => void;
}) {
  const p = data.project!;
  const [f, setF] = useState({
    name: asset?.name ?? "", system: asset?.system ?? assetSystemsForType(data.project!.type)[0]!,
    locationInBuilding: asset?.locationInBuilding ?? "",
    installedDate: asset?.installedDate ?? "", warrantyEnd: asset?.warrantyEnd ?? "",
    condition: (asset?.condition ?? "good") as Asset["condition"],
    serviceIntervalMonths: asset?.serviceIntervalMonths?.toString() ?? "6",
    lastServiceDate: asset?.lastServiceDate ?? "", notes: asset?.notes ?? "",
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveAsset({
      id: asset?.id ?? null, projectId: p.id, name: f.name.trim(), system: f.system,
      locationInBuilding: f.locationInBuilding,
      installedDate: f.installedDate || null, warrantyEnd: f.warrantyEnd || null,
      condition: f.condition,
      serviceIntervalMonths: f.serviceIntervalMonths === "" ? null : Math.round(Number(f.serviceIntervalMonths)),
      lastServiceDate: f.lastServiceDate || null, notes: f.notes,
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the asset.")),
    onSettled: invalidate,
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="rounded-xl bg-[var(--bg)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!f.name.trim()) { setError("Name the asset."); return; }
      save.mutate();
    }}>
      <p className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">{asset ? "EDIT ASSET" : "REGISTER ASSET"}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="Asset"><input value={f.name} onChange={set("name")} placeholder="Asset name / tag" className={inputCls} {...FIELDS.saveAsset.name} /></Field>
        <Field label="System">
          <select value={f.system} onChange={set("system")} className={inputCls}>
            {[...new Set([f.system, ...assetSystemsForType(data.project!.type)])].map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Where in the building"><input value={f.locationInBuilding} onChange={set("locationInBuilding")} placeholder="Generator house, rear" className={inputCls} {...FIELDS.saveAsset.locationInBuilding} /></Field>
        <Field label="Installed"><input type="date" value={f.installedDate} onChange={set("installedDate")} className={inputCls} /></Field>
        <Field label="Warranty ends"><input type="date" value={f.warrantyEnd} onChange={set("warrantyEnd")} className={inputCls} /></Field>
        <Field label="Condition">
          <select value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value as Asset["condition"] })} className={inputCls}>
            <option value="excellent">Excellent</option><option value="good">Good</option>
            <option value="fair">Fair</option><option value="poor">Poor</option>
          </select>
        </Field>
        <Field label="Service every (months)"><input inputMode="numeric" value={f.serviceIntervalMonths} onChange={set("serviceIntervalMonths")} className={inputCls} {...FIELDS.saveAsset.serviceIntervalMonths} /></Field>
        <Field label="Last serviced"><input type="date" value={f.lastServiceDate} onChange={set("lastServiceDate")} className={inputCls} /></Field>
        <Field label="Notes"><input value={f.notes} onChange={set("notes")} placeholder="Model, serial, who services it" className={inputCls} {...FIELDS.saveAsset.notes} /></Field>
      </div>
      <ErrorLine error={error} />
      <div className="mt-3 flex gap-2">
        <button type="submit" disabled={save.isPending} className={primaryBtn}>{asset ? "Save asset" : "Register asset"}</button>
        <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
      </div>
    </form>
  );
}

/** How complete the as-built record actually is: manufacturer, model,
 * serial, warranty, install date and location per asset, with the gaps
 * named so handover can close them. */
function AsBuiltCompleteness({ assets, onEdit }: {
  assets: Asset[]; onEdit: (a: Asset) => void;
}) {
  const fields: [string, (a: Asset) => boolean][] = [
    ["manufacturer", (a) => Boolean(a.manufacturer)],
    ["model", (a) => Boolean(a.modelNo)],
    ["serial number", (a) => Boolean(a.serial)],
    ["warranty end", (a) => Boolean(a.warrantyEnd)],
    ["installed date", (a) => Boolean(a.installedDate)],
    ["location", (a) => Boolean(a.locationInBuilding)],
    ["service interval", (a) => a.serviceIntervalMonths != null],
  ];
  const totalCells = assets.length * fields.length;
  const filled = assets.reduce((s, a) => s + fields.filter(([, f]) => f(a)).length, 0);
  const pct = totalCells ? Math.round((filled / totalCells) * 100) : 0;
  const incomplete = assets
    .map((a) => ({ a, missing: fields.filter(([, f]) => !f(a)).map(([label]) => label) }))
    .filter((x) => x.missing.length > 0);
  return (
    <Panel title="As-built record completeness"
      sub={`${pct}% of the handover record is filled (${filled} of ${totalCells} fields across ${assets.length} assets). A Twin is only as good as this record — serial numbers and warranties are what make claims and replacements possible.`}>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[var(--bg)]" role="img"
        aria-label={`As-built record ${pct} percent complete`}>
        <div className={`h-full rounded-full ${pct >= 85 ? "bg-[var(--success)]" : pct >= 55 ? "bg-[var(--amber)]" : "bg-[var(--danger)]"}`}
          style={{ width: `${pct}%` }} />
      </div>
      {incomplete.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--dim)]">Every asset carries manufacturer, model, serial, warranty, install date, location and a service interval. Handover-grade.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--border)] text-sm">
          {incomplete.slice(0, 10).map(({ a, missing }) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-40 flex-1">
                <span className="font-semibold">{a.name}</span>
                <span className="block text-xs text-[var(--dim)]">Missing: {missing.join(", ")}</span>
              </span>
              <button type="button" onClick={() => onEdit(a)} className={ghostBtn}>Complete record</button>
            </li>
          ))}
          {incomplete.length > 10 && (
            <li className="py-2 text-xs text-[var(--dim)]">…and {incomplete.length - 10} more incomplete assets below.</li>
          )}
        </ul>
      )}
    </Panel>
  );
}
