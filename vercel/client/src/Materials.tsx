import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { compactMoney, money } from "./data";
import { coordinationFlags, footprintOf, gfaOf, type Detail } from "./analysis";
import { ErrorLine, errMsg } from "./ui";
import {
  Bars, CHART_COLORS, DarkEmpty, DarkField, DarkPanel, Donut, LineChart, MeterBar, Model3D,
  toolPrimaryBtn, darkBtn, darkInput, useToolsInvalidate,
} from "./tools";

/**
 * The Material Quantity dashboard from the reference: a material table on the
 * left, the solid 3D building carrying material tags in the middle, charts on the
 * right. The difference that matters is underneath — no quantity here is
 * typed in. Every number is measured from the Studio model through
 * assumptions you can see and change, and syncing rewrites the BOQ's material
 * lines from the model as it stands now.
 */

type Material = {
  key: string; name: string; section: string; quantity: number; unit: string;
  basis: string; confidence: number; confidenceNote: string;
  rooms: number[]; tagRoom?: number; color: string; match: RegExp;
};

export function MaterialQuantity({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const refresh = useToolsInvalidate(p.id, invalidate);
  const [a, setA] = useState({ wallHeight: "3.0", slabMm: "150", framePct: "25", rebarKg: "90", roofPitch: "1.15", wastage: "5" });
  const [picked, setPicked] = useState<string | null>(null);
  const [rates, setRates] = useState<Record<string, string>>(() => {
    const seed: Record<string, string> = {};
    for (const b of data.boq.filter((x) => x.source === "Material model")) {
      const name = b.description.split(" — ")[0]!;
      const key = { Concrete: "concrete", Rebar: "rebar", "Blockwork / drywall": "walls",
        Flooring: "flooring", Insulation: "insulation", "Roof covering": "roofing",
        "Plaster & paint": "plaster-paint", Cement: "cement" }[name];
      if (key) seed[key] = String(b.rate);
    }
    return seed;
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [showAssumptions, setShowAssumptions] = useState(false);

  const num = (s: string, fallback: number) => (Number(s) > 0 ? Number(s) : fallback);
  const materials: Material[] = useMemo(() => {
    const rooms = data.rooms;
    if (!rooms.length) return [];
    const wallHeight = num(a.wallHeight, 3);
    const slab = num(a.slabMm, 150) / 1000;
    const framePct = Number(a.framePct) || 0;
    const rebarKg = num(a.rebarKg, 90);
    const pitch = num(a.roofPitch, 1.15);
    const waste = 1 + (Number(a.wastage) || 0) / 100;
    const gfa = gfaOf(rooms);
    const footprint = footprintOf(rooms);
    const floors = [...new Set(rooms.map((r) => r.floor))].sort((x, y) => x - y);
    const top = floors[floors.length - 1] ?? 0;
    let wallLength = 0, externalLength = 0;
    for (const f of floors) {
      const fr = rooms.filter((r) => r.floor === f);
      const perimeters = fr.reduce((s, r) => s + 2 * (r.width + r.length), 0);
      const ext = 2 * (Math.max(...fr.map((r) => r.x + r.width)) - Math.min(...fr.map((r) => r.x))
        + (Math.max(...fr.map((r) => r.y + r.length)) - Math.min(...fr.map((r) => r.y))));
      externalLength += ext;
      wallLength += (perimeters + ext) / 2;
    }
    const wallArea = wallLength * wallHeight;
    const roofPlan = rooms.filter((r) => r.floor === top).reduce((s, r) => s + r.width * r.length, 0);
    const slabConcrete = gfa * slab;
    const concrete = slabConcrete * (1 + framePct / 100);
    const flags = coordinationFlags(data);
    const modelClean = !flags.some((f) => f.key.startsWith("clash-") || f.key.startsWith("setback-"));
    const base = modelClean ? 88 : 68;
    const ground = rooms.find((r) => r.floor === 0) ?? rooms[0]!;
    const topRoom = rooms.find((r) => r.floor === top) ?? rooms[0]!;
    const living = rooms.find((r) => /living|retail|office/i.test(`${r.kind} ${r.name}`)) ?? rooms[0]!;
    const all = rooms.map((r) => r.id);
    const soilKnown = !!data.site?.soil;

    return [
      { key: "concrete", name: "Concrete", section: "Frame & structure", unit: "m³",
        quantity: Math.round(concrete * waste * 10) / 10, color: CHART_COLORS[0]!, match: /concrete|cement/i,
        basis: `${gfa.toFixed(0)} m² of slab × ${a.slabMm} mm = ${slabConcrete.toFixed(1)} m³, plus ${framePct}% for beams, columns and foundations, plus ${a.wastage}% wastage.`,
        confidence: base - (soilKnown ? 8 : 22),
        confidenceNote: soilKnown ? "Slabs are measured; the frame allowance waits on structural design." : "No soil information, so foundations are an allowance, not a design.",
        rooms: all, tagRoom: ground.id },
      { key: "rebar", name: "Rebar", section: "Frame & structure", unit: "tonne",
        quantity: Math.round((concrete * rebarKg * waste) / 100) / 10, color: CHART_COLORS[1]!, match: /rebar|reinforc|steel/i,
        basis: `${rebarKg} kg of reinforcement per m³ of concrete — your assumption, editable above. A bending schedule replaces this number entirely.`,
        confidence: base - 30,
        confidenceNote: "A ratio, not a design. Treat it as a budget line until the engineer issues reinforcement drawings.",
        rooms: all, tagRoom: ground.id },
      { key: "walls", name: "Blockwork / drywall", section: "Blockwork & walls", unit: "m²",
        quantity: Math.round(wallArea * waste), color: CHART_COLORS[2]!, match: /block|drywall|wall/i,
        basis: `${wallLength.toFixed(0)} m of wall × ${wallHeight} m high, shared walls counted once. Doors and windows aren't deducted, which roughly covers cutting waste.`,
        confidence: base - 4,
        confidenceNote: "Measured from the plan. Openings and wall build-ups will move it a few percent.",
        rooms: all, tagRoom: living.id },
      { key: "flooring", name: "Flooring", section: "Finishes", unit: "m²",
        quantity: Math.round(gfa * waste), color: CHART_COLORS[3]!, match: /floor|tile|screed/i,
        basis: `Gross floor area of ${rooms.length} rooms across ${floors.length} floor${floors.length === 1 ? "" : "s"}, plus ${a.wastage}% for cuts and breakage. Finishes per room are itemised in Studio's takeoff.`,
        confidence: Math.min(96, base + 6),
        confidenceNote: "Room areas are exact for the model you drew.",
        rooms: all, tagRoom: living.id },
      { key: "insulation", name: "Insulation", section: "Roofing", unit: "m²",
        quantity: Math.round((roofPlan * pitch + externalLength * wallHeight * 0.5) * waste),
        color: CHART_COLORS[4]!, match: /insulat/i,
        basis: `The pitched roof (${(roofPlan * pitch).toFixed(0)} m²) plus half the external wall area, where the sun actually lands.${data.site?.climate ? ` Climate recorded: ${data.site.climate}.` : ""}`,
        confidence: base - (data.site?.climate ? 14 : 26),
        confidenceNote: data.site?.climate ? "Areas are measured; thickness and type need the climate detail worked through." : "No climate recorded in Site, so this is area only — not a specification.",
        rooms: rooms.filter((r) => r.floor === top).map((r) => r.id), tagRoom: topRoom.id },
      { key: "roofing", name: "Roof covering", section: "Roofing", unit: "m²",
        quantity: Math.round(roofPlan * pitch * waste), color: CHART_COLORS[5]!, match: /roof/i,
        basis: `${roofPlan.toFixed(0)} m² of top floor × ${pitch} pitch factor, plus wastage. Eaves, ridges and flashings come with the roof design.`,
        confidence: base - 10,
        confidenceNote: "Solid until the roof form is designed; a complex roof adds waste fast.",
        rooms: rooms.filter((r) => r.floor === top).map((r) => r.id), tagRoom: topRoom.id },
      { key: "plaster-paint", name: "Plaster & paint", section: "Finishes", unit: "m²",
        quantity: Math.round(wallArea * 2), color: CHART_COLORS[6]!, match: /plaster|paint|render/i,
        basis: "Both faces of every wall, before deducting tiled wet rooms.",
        confidence: base - 6,
        confidenceNote: "Follows the wall measure, so it inherits its accuracy.",
        rooms: all, tagRoom: living.id },
      ...(footprint ? [{ key: "cement", name: "Cement", section: "Substructure", unit: "bag",
        quantity: Math.round((concrete * 7 + wallArea * 0.22) * waste), color: CHART_COLORS[7]!, match: /cement/i,
        basis: `Roughly 7 bags per m³ of concrete plus mortar and plaster at 0.22 bags per m² of wall. Site mixing practice moves this more than arithmetic does.`,
        confidence: base - 24,
        confidenceNote: "Useful for ordering rhythm, not for a fixed-price promise.",
        rooms: rooms.filter((r) => r.floor === 0).map((r) => r.id), tagRoom: ground.id } as Material] : []),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, a]);

  const statusOf = (m: Material) => {
    const orders = data.procurement.filter((o) => m.match.test(o.item));
    if (orders.some((o) => o.status === "installed" || o.status === "delivered")) return ["On site", "bg-[color-mix(in_srgb,var(--success)_20%,transparent)] text-[var(--success)]"] as const;
    if (orders.some((o) => o.status === "ordered" || o.status === "in_transit")) return ["Ordered", "bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-[var(--accent-soft)]"] as const;
    if (orders.length) return ["Quoted", "bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-[var(--accent-soft)]"] as const;
    if (data.boq.some((b) => b.source === "Material model" && b.description.toLowerCase().startsWith(m.name.toLowerCase())))
      return ["In the BOQ", "bg-[var(--surface-3)] text-[var(--text)]"] as const;
    return ["Not priced", "bg-[var(--surface-3)] text-[var(--dim)]"] as const;
  };

  const rateOf = (m: Material) => Number(rates[m.key] ?? 0) || 0;
  const priced = materials.filter((m) => rateOf(m) > 0);
  const materialCost = priced.reduce((s, m) => s + m.quantity * rateOf(m), 0);
  const selected = materials.find((m) => m.key === picked) ?? null;

  const sync = useMutation({
    mutationFn: () => api.syncMaterialBoq({
      projectId: p.id,
      lines: priced.map((m) => ({
        section: m.section, description: `${m.name} — measured from the model (${data.today})`,
        unit: m.unit, quantity: m.quantity, rate: rateOf(m),
      })),
    }),
    onSuccess: (r) => setMessage(
      `${r.written} material lines written to the BOQ at ${money(p.currency, materialCost)}${r.replaced ? `, replacing ${r.replaced} from the last sync` : ""}. Hand-entered and variation lines weren't touched. Change the plan, come back, and the quantities will have moved with it.`),
    onError: (e) => setError(errMsg(e, "The BOQ sync didn't go through.")),
    onSettled: refresh,
  });

  // Cost over time: cumulative procurement value by needed-by date, falling
  // back to the programme's own dates. Same records, different question.
  const dated = data.procurement.filter((o) => o.neededBy).sort((x, y) => x.neededBy!.localeCompare(y.neededBy!));
  let running = 0;
  const costLine = dated.map((o) => { running += o.quantity * o.unitCost; return { date: o.neededBy!, value: running }; });
  const progress = data.schedule.length
    ? Math.round(data.schedule.reduce((s, i) => s + i.progress, 0) / data.schedule.length) : 0;
  const flags = coordinationFlags(data);
  const analysis = materials.length
    ? Math.round(materials.reduce((s, m) => s + m.confidence, 0) / materials.length) : 0;

  return (
    <DarkPanel id="material-quantity" kicker="Material quantity · measured, never typed"
      title="What the building is made of"
      sub="Quantities measured from the Studio model through assumptions you can inspect. Pick a material and the building shows where it goes; price the lines you trust and sync them into the BOQ."
      action={(
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setShowAssumptions((s) => !s)} aria-expanded={showAssumptions} className={darkBtn}>
            {showAssumptions ? "Hide assumptions" : "Assumptions"}
          </button>
          <button type="button" disabled={!priced.length || sync.isPending} onClick={() => sync.mutate()} className={toolPrimaryBtn}>
            {sync.isPending ? "Syncing…" : `Sync ${priced.length || ""} priced lines to the BOQ`}
          </button>
        </div>
      )}>
      {showAssumptions && (
        <div className="mb-4 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-4 py-4">
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            These six numbers are the whole distance between a floor plan and a material list.
            They're starting points for a quantity surveyor to argue with, not ARCHSPHERE pretending
            to know your structure — change one and every quantity, chart and confidence moves.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {([
              ["wallHeight", "Wall height (m)"], ["slabMm", "Slab (mm)"], ["framePct", "Frame allowance %"],
              ["rebarKg", "Rebar kg/m³"], ["roofPitch", "Roof pitch factor"], ["wastage", "Wastage %"],
            ] as [keyof typeof a, string][]).map(([k, label]) => (
              <DarkField key={k} label={label}>
                <input inputMode="decimal" value={a[k]} onChange={(e) => setA({ ...a, [k]: e.target.value })} className={darkInput} />
              </DarkField>
            ))}
          </div>
        </div>
      )}
      {message && <p className="mb-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]">{message}</p>}
      <ErrorLine error={error} />

      {materials.length === 0 ? (
        <DarkEmpty title="No model, no materials — that's the point">
          <p>
            A dashboard that shows concrete and rebar for a building nobody has drawn is decoration.
            Draw the rooms in Studio and this panel measures the real thing, with its working shown.
          </p>
          <button type="button" onClick={() => goTab("studio")} className={`${toolPrimaryBtn} mt-3`}>Draw the model</button>
        </DarkEmpty>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_minmax(0,4fr)]">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold text-[var(--dim)]">
                  <th className="py-2 pr-2">Material</th><th className="py-2 pr-2 text-right">Total</th>
                  <th className="py-2 pr-2">Status</th><th className="py-2 text-right">AI conf.</th>
                </tr>
              </thead>
              <tbody>
                {materials.map((m) => {
                  const [status, cls] = statusOf(m);
                  const active = picked === m.key;
                  return (
                    <tr key={m.key} onClick={() => setPicked(active ? null : m.key)}
                      className={`cursor-pointer border-t border-[var(--border)] ${active ? "bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]" : "hover:bg-[var(--surface-3)]"}`}>
                      <td className="py-2.5 pr-2">
                        <span className="flex items-center gap-2 font-semibold">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: m.color }} aria-hidden />
                          {m.name}
                        </span>
                        {rateOf(m) > 0 && (
                          <span className="ml-[18px] block font-mono text-[11px] text-[var(--dim)]">
                            {money(p.currency, m.quantity * rateOf(m)).toUpperCase()}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-2 text-right font-mono text-[13px] text-[var(--accent-soft)]">
                        {m.quantity.toLocaleString()} <span className="text-[var(--dim)]">{m.unit}</span>
                      </td>
                      <td className="py-2.5 pr-2">
                        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${cls}`}>
                          {status.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <span className={`font-mono text-[13px] font-bold ${m.confidence >= 80 ? "text-[var(--success)]" : m.confidence >= 65 ? "text-[var(--warning-text)]" : "text-[var(--danger-soft)]"}`}>
                          {m.confidence}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {selected ? (
              <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-4 py-3.5">
                <p className="text-xs font-semibold" style={{ color: selected.color }}>
                  {selected.name.toUpperCase()} · {selected.quantity.toLocaleString()} {selected.unit.toUpperCase()}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{selected.basis}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
                  <span className="font-semibold text-[var(--text)]">Why {selected.confidence}%:</span> {selected.confidenceNote}
                </p>
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <DarkField label={`Your rate · ${p.currency}/${selected.unit}`} className="min-w-44 flex-1">
                    <input inputMode="decimal" value={rates[selected.key] ?? ""}
                      onChange={(e) => setRates({ ...rates, [selected.key]: e.target.value })}
                      placeholder="From a real quotation" className={darkInput} />
                  </DarkField>
                  {rateOf(selected) > 0 && (
                    <p className="pb-2.5 font-mono text-sm font-bold text-[var(--accent-soft)]">
                      = {money(p.currency, selected.quantity * rateOf(selected))}
                    </p>
                  )}
                </div>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--dim)]">
                  ARCHSPHERE holds no market price database, so the rate is yours — from Connect
                  quotations or your last project. The quantity is the model's.
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
                Pick a material to see its basis, why its confidence is what it is, and to price it.
                {priced.length ? ` ${priced.length} of ${materials.length} priced, ${compactMoney(p.currency, materialCost)} in materials.` : ""}
              </p>
            )}
          </div>

          <div className="min-w-0">
            <Model3D rooms={data.rooms} height="h-[420px] sm:h-[480px]" interactive status="MATERIAL MODEL · MEASURED"
              highlight={selected ? new Set(selected.rooms) : null}
              label={selected ? `Interactive 3D model showing where ${selected.name} goes` : "Interactive 3D model with material tags"}
              onSelect={(room) => {
                const here = materials.find((m) => m.tagRoom === room.id);
                if (here) setPicked(here.key);
              }}
              tags={materials.slice(0, 6).map((m) => ({
                key: m.key, label: m.name.split(" / ")[0]!, color: m.color,
                roomId: m.tagRoom, active: picked === m.key,
                onClick: () => setPicked(picked === m.key ? null : m.key),
              }))} />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[var(--border)] px-4 py-3">
                <MeterBar label="AI analysis status" pct={analysis} color="var(--accent)"
                  note={flags.length
                    ? `Average material confidence. ${flags.length} coordination finding${flags.length === 1 ? "" : "s"} still open against the model — fix them and this rises, because quantities from a clashing plan deserve less trust.`
                    : "Average material confidence, with a clean coordination run behind it."} />
              </div>
              <div className="rounded-lg border border-[var(--border)] px-4 py-3">
                <MeterBar label="Project progress" pct={progress} color="var(--accent)"
                  note={data.schedule.length
                    ? `Mean of ${data.schedule.length} programme phases. The 4D view in Build shows which rooms each phase is building.`
                    : "No programme yet — phases in Build will drive this."} />
              </div>
            </div>
          </div>

          <div className="min-w-0 space-y-5">
            <div>
              <p className="text-xs font-semibold text-[var(--dim)]">
                {priced.length >= 2 ? "COST BY MATERIAL" : "QUANTITY BY MATERIAL"}
              </p>
              <div className="mt-2.5">
                {priced.length >= 2 ? (
                  <Bars active={picked} onPick={(k) => setPicked(picked === k ? null : k)}
                    format={(n) => compactMoney(p.currency, n)}
                    items={priced.map((m) => ({ key: m.key, label: m.name, value: m.quantity * rateOf(m), color: m.color }))} />
                ) : (
                  <Bars active={picked} onPick={(k) => setPicked(picked === k ? null : k)}
                    format={(n) => n.toLocaleString()}
                    items={materials.map((m) => ({ key: m.key, label: `${m.name} (${m.unit})`, value: m.quantity, color: m.color }))} />
                )}
              </div>
              {priced.length < 2 && (
                <p className="mt-1.5 text-xs text-[var(--dim)]">Units differ, so read the numbers, not the bar lengths. Price two lines and this becomes a cost chart.</p>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold text-[var(--dim)]">Committed cost over time</p>
              <div className="mt-2">
                <LineChart points={costLine} format={(n) => compactMoney(p.currency, n)}
                  label="Cumulative procurement value by needed-by date" />
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-[var(--dim)]">Cost split</p>
              <div className="mt-2.5">
                {priced.length ? (
                  <Donut center={compactMoney(p.currency, materialCost).replace(`${p.currency} `, "")}
                    label="Material cost split"
                    slices={priced.map((m) => ({ label: m.name, value: m.quantity * rateOf(m), color: m.color }))} />
                ) : (
                  <p className="text-sm leading-relaxed text-[var(--dim)]">Price a material and the split appears — from your rates, never invented ones.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </DarkPanel>
  );
}
