import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { floorName } from "./data";
import type { Detail, Room } from "./analysis";
import { ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { useTools, useToolsInvalidate, type Element } from "./tools";

/* Placed plan elements — doors, windows, stairs, sanitaryware, kitchen
 * units and furniture — modelled on the same true-scale plan as the
 * rooms, so schedules, clash checks and drawings all read one model. */

export type ElementPreset = {
  type: string; discipline: Element["discipline"];
  widthM: number; depthM: number; heightM: number; hint: string;
};

export const ELEMENT_PRESETS: ElementPreset[] = [
  { type: "Door", discipline: "Architecture", widthM: 0.9, depthM: 0.15, heightM: 2.1, hint: "900 × 2100 leaf" },
  { type: "Window", discipline: "Architecture", widthM: 1.2, depthM: 0.15, heightM: 1.5, hint: "1200 × 1500" },
  { type: "Stair flight", discipline: "Architecture", widthM: 1.0, depthM: 3.6, heightM: 3.0, hint: "1 m wide flight" },
  { type: "Corridor marker", discipline: "Architecture", widthM: 1.2, depthM: 4.0, heightM: 0, hint: "circulation zone" },
  { type: "Note", discipline: "Architecture", widthM: 0.4, depthM: 0.4, heightM: 0, hint: "annotation — edit its specification text" },
  { type: "WC", discipline: "Plumbing", widthM: 0.45, depthM: 0.7, heightM: 0.8, hint: "close-coupled" },
  { type: "Basin", discipline: "Plumbing", widthM: 0.55, depthM: 0.45, heightM: 0.85, hint: "pedestal/vanity" },
  { type: "Bath", discipline: "Plumbing", widthM: 1.7, depthM: 0.75, heightM: 0.6, hint: "1700 × 750" },
  { type: "Shower", discipline: "Plumbing", widthM: 0.9, depthM: 0.9, heightM: 2.1, hint: "900 × 900 tray" },
  { type: "Kitchen counter", discipline: "Architecture", widthM: 2.4, depthM: 0.6, heightM: 0.9, hint: "base units run" },
  { type: "Bed", discipline: "Architecture", widthM: 1.5, depthM: 2.0, heightM: 0.6, hint: "double" },
  { type: "Sofa", discipline: "Architecture", widthM: 2.1, depthM: 0.95, heightM: 0.85, hint: "three-seat" },
  { type: "Table", discipline: "Architecture", widthM: 1.6, depthM: 0.9, heightM: 0.75, hint: "dining/work" },
  { type: "Wardrobe", discipline: "Architecture", widthM: 1.8, depthM: 0.6, heightM: 2.4, hint: "fitted run" },
  { type: "Column", discipline: "Structure", widthM: 0.3, depthM: 0.3, heightM: 3.0, hint: "300 × 300" },
  { type: "Distribution board", discipline: "Electrical", widthM: 0.6, depthM: 0.2, heightM: 1.2, hint: "consumer unit" },
  { type: "AC indoor unit", discipline: "Mechanical", widthM: 0.9, depthM: 0.25, heightM: 0.3, hint: "wall split" },
];

export const elementFill = (e: Element): string => {
  if (e.elementType === "Door") return "var(--accent)";
  if (e.elementType === "Window") return "var(--accent-soft)";
  switch (e.discipline) {
    case "Structure": return "var(--accent)";
    case "Electrical": return "var(--warning-text)";
    case "Mechanical": return "var(--success)";
    case "Plumbing": return "var(--accent)";
    case "Fire": return "var(--danger)";
    default: return "var(--dim)";
  }
};

export function PlanElementsPanel({ data, floor, elements, selectedId, onSelect, invalidate, recordHistory }: {
  data: Detail; floor: number; elements: Element[];
  selectedId: number | null; onSelect: (id: number | null) => void;
  invalidate: () => void;
  recordHistory: (label: string, undo: () => Promise<void>, redo: () => Promise<void>) => void;
}) {
  const p = data.project!;
  const refresh = useToolsInvalidate(p.id, invalidate);
  const [error, setError] = useState("");
  const floorElements = elements.filter((e) => e.level === floor && e.xM != null);
  const unplaced = elements.filter((e) => e.xM == null);
  const selected = elements.find((e) => e.id === selectedId) ?? null;

  const save = useMutation({
    mutationFn: (args: Parameters<typeof api.saveElement>[0]) => api.saveElement(args),
    onError: (e) => setError(errMsg(e, "Couldn't save that element.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteElement({ id }),
    onError: (e) => setError(errMsg(e, "Couldn't delete that element.")),
    onSettled: refresh,
  });

  const place = async (preset: ElementPreset) => {
    setError("");
    const room = data.rooms.find((r) => r.floor === floor);
    const x = room ? room.x + Math.max(0.1, room.width / 2 - preset.widthM / 2) : 1;
    const y = room ? room.y + Math.max(0.1, room.length / 2 - preset.depthM / 2) : 1;
    const count = elements.filter((e) => e.elementType === preset.type).length + 1;
    const payload = {
      projectId: p.id, discipline: preset.discipline, elementType: preset.type,
      name: `${preset.type} ${count}`, level: floor, material: "", quantity: 1,
      unit: "no.", status: "modelled" as const, roomId: room?.id ?? null,
      reference: "", thicknessMm: null, heightM: preset.heightM || null,
      lengthM: preset.widthM, spec: "",
      xM: Math.round(x * 20) / 20, yM: Math.round(y * 20) / 20,
      widthM: preset.widthM, depthM: preset.depthM, rotationDeg: 0,
      sourceModel: "Studio plan", notes: "",
    };
    try {
      const created = await api.saveElement(payload);
      onSelect(created.id);
      refresh();
      recordHistory(`Place ${payload.name}`,
        async () => { await api.deleteElement({ id: created.id }); },
        async () => { await api.saveElement(payload); });
    } catch (e) { setError(errMsg(e, "Couldn't place that element.")); }
  };

  const byType = new Map<string, Element[]>();
  for (const e of elements) byType.set(e.elementType, [...(byType.get(e.elementType) ?? []), e]);

  return (
    <Panel title="Doors, windows, stairs & fixtures"
      sub={`Placed on the ${floorName(floor).toLowerCase()} floor at true size — drag them on the plan above. Schedules, clash checks and the drawing pack read these same elements.`}>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Place an element">
        {ELEMENT_PRESETS.map((preset) => (
          <button key={preset.type} type="button" onClick={() => void place(preset)}
            className="min-h-10 rounded-full border border-[var(--border)] px-3 text-xs font-semibold hover:border-[var(--accent)]"
            aria-label={`Place ${preset.type} (${preset.hint}) on this floor`}>
            + {preset.type}
          </button>
        ))}
      </div>
      <ErrorLine error={error} />

      {elements.length > 0 && (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold text-[var(--dim)]">Element schedule · all levels</p>
            <ul className="mt-2 divide-y divide-[var(--border)] text-sm">
              {[...byType.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([type, list]) => (
                <li key={type} className="flex items-center gap-2 py-1.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: elementFill(list[0]!) }} aria-hidden />
                  <span className="min-w-0 flex-1 break-words">{type}</span>
                  <span className="font-mono text-xs text-[var(--dim)]">
                    {list[0]?.widthM ? `${Math.round((list[0].widthM) * 1000)}×${Math.round((list[0].depthM ?? 0) * 1000)} mm` : "size not recorded"}
                  </span>
                  <span className="w-10 text-right font-mono font-bold">{list.length} no.</span>
                </li>
              ))}
            </ul>
            {unplaced.length > 0 && (
              <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
                {unplaced.length} element{unplaced.length === 1 ? "" : "s"} in the register {unplaced.length === 1 ? "has" : "have"} no
                plan position yet (from BIM Explorer or imports) — they still count in schedules and coordination.
              </p>
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-[var(--dim)]">
              ON THIS FLOOR · {floorElements.length}
            </p>
            {floorElements.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--dim)]">Nothing placed here yet — use the palette above, then drag into position.</p>
            ) : (
              <ul className="mt-2 max-h-56 divide-y divide-[var(--border)] overflow-y-auto text-sm">
                {floorElements.map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => onSelect(e.id)} aria-pressed={selectedId === e.id}
                      className={`flex min-h-9 w-full items-center gap-2 py-1 text-left ${selectedId === e.id ? "font-bold" : ""}`}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: elementFill(e) }} aria-hidden />
                      <span className="min-w-0 flex-1 break-words">{e.name}</span>
                      <span className="font-mono text-xs text-[var(--dim)]">{e.discipline}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {selected && (
        <ElementEditor key={selected.id} element={selected} rooms={data.rooms}
          saving={save.isPending}
          onSave={(next) => {
            const before = selected;
            save.mutate(next, {
              onSuccess: () => recordHistory(`Edit ${before.name}`,
                async () => { await api.saveElement({ ...before }); },
                async () => { await api.saveElement(next); }),
            });
          }}
          onDuplicate={() => {
            const { id: _id, ...rest } = selected;
            save.mutate({ ...rest, name: `${selected.name} copy`,
              xM: (selected.xM ?? 0) + 0.5, yM: (selected.yM ?? 0) + 0.5 });
          }}
          onDelete={() => {
            const before = selected;
            remove.mutate(before.id, {
              onSuccess: () => {
                onSelect(null);
                const { id: _id, ...rest } = before;
                recordHistory(`Delete ${before.name}`,
                  async () => { await api.saveElement(rest); },
                  async () => { /* recreated copy has a new id; redo is a no-op guard */ });
              },
            });
          }} />
      )}
    </Panel>
  );
}

function ElementEditor({ element, rooms, saving, onSave, onDuplicate, onDelete }: {
  element: Element; rooms: Room[]; saving: boolean;
  onSave: (next: Parameters<typeof api.saveElement>[0]) => void;
  onDuplicate: () => void; onDelete: () => void;
}) {
  const [f, setF] = useState({
    name: element.name, material: element.material, spec: element.spec,
    widthM: String(element.widthM ?? ""), depthM: String(element.depthM ?? ""),
    heightM: String(element.heightM ?? ""), rotationDeg: String(element.rotationDeg),
    xM: String(element.xM ?? ""), yM: String(element.yM ?? ""),
    roomId: element.roomId == null ? "" : String(element.roomId),
  });
  const [error, setError] = useState("");
  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  return (
    <form className="mt-4 rounded-xl bg-[var(--bg)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!f.name.trim()) { setError("The element needs a name."); return; }
      setError("");
      onSave({
        ...element, name: f.name.trim(), material: f.material, spec: f.spec,
        widthM: num(f.widthM), depthM: num(f.depthM), heightM: num(f.heightM),
        lengthM: num(f.widthM), rotationDeg: Number(f.rotationDeg) || 0,
        xM: num(f.xM), yM: num(f.yM),
        roomId: f.roomId === "" ? null : Number(f.roomId),
      });
    }}>
      <p className="font-mono text-xs font-bold tracking-wide text-[var(--accent)]">
        SELECTED ELEMENT · {element.elementType.toUpperCase()} · {element.discipline.toUpperCase()} · {floorName(element.level).toUpperCase()} FLOOR
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <Field label="Name"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} {...FIELDS.saveElement.name} /></Field>
        <Field label="Material / finish"><input value={f.material} onChange={(e) => setF({ ...f, material: e.target.value })} placeholder="e.g. Hardwood, aluminium" className={inputCls} {...FIELDS.saveElement.material} /></Field>
        <Field label="In room">
          <select value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })} className={inputCls}>
            <option value="">Not assigned</option>
            {rooms.filter((r) => r.floor === element.level).map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Width m"><input inputMode="decimal" step="any" value={f.widthM} onChange={(e) => setF({ ...f, widthM: e.target.value })} className={inputCls} /></Field>
        <Field label="Depth m"><input inputMode="decimal" step="any" value={f.depthM} onChange={(e) => setF({ ...f, depthM: e.target.value })} className={inputCls} /></Field>
        <Field label="Height m"><input inputMode="decimal" step="any" value={f.heightM} onChange={(e) => setF({ ...f, heightM: e.target.value })} className={inputCls} /></Field>
        <Field label="Position X m"><input inputMode="decimal" step="any" value={f.xM} onChange={(e) => setF({ ...f, xM: e.target.value })} className={inputCls} /></Field>
        <Field label="Position Y m"><input inputMode="decimal" step="any" value={f.yM} onChange={(e) => setF({ ...f, yM: e.target.value })} className={inputCls} /></Field>
        <Field label="Rotation °"><input inputMode="decimal" step="any" value={f.rotationDeg} onChange={(e) => setF({ ...f, rotationDeg: e.target.value })} className={inputCls} {...FIELDS.saveElement.rotationDeg} /></Field>
        <Field label="Specification" className="sm:col-span-3">
          <input value={f.spec} onChange={(e) => setF({ ...f, spec: e.target.value })}
            placeholder="Fire rating, glazing, hardware, manufacturer…" className={inputCls} {...FIELDS.saveElement.spec} />
        </Field>
      </div>
      <ErrorLine error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className={primaryBtn}>Save element</button>
        <button type="button" onClick={onDuplicate} className={ghostBtn}>Duplicate</button>
        <button type="button" onClick={onDelete}
          className="min-h-11 rounded-lg border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] px-4 text-sm font-semibold text-[var(--danger)]">
          Delete element
        </button>
      </div>
    </form>
  );
}

export function PlanSnapshotsPanel({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const tools = useTools(p.id);
  const refresh = useToolsInvalidate(p.id, invalidate);
  const [name, setName] = useState("");
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [compareA, setCompareA] = useState("");
  const [compareB, setCompareB] = useState("current");
  const [comparison, setComparison] = useState<Awaited<ReturnType<typeof api.compareModelRevisions>> | null>(null);
  const compare = useMutation({
    mutationFn: () => api.compareModelRevisions({
      projectId: p.id, snapshotAId: Number(compareA),
      snapshotBId: compareB === "current" ? null : Number(compareB),
    }),
    onSuccess: (r) => { setComparison(r); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't compare those model revisions.")),
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const snapshots = tools.data?.planSnapshots ?? [];

  const save = useMutation({
    mutationFn: () => api.savePlanSnapshot({ projectId: p.id, name: name.trim() }),
    onSuccess: (r) => {
      setName("");
      setMessage(`Saved — ${r.roomCount} spaces and ${r.elementCount} elements frozen exactly as modelled.`);
    },
    onError: (e) => setError(errMsg(e, "Couldn't save the snapshot.")),
    onSettled: refresh,
  });
  const restore = useMutation({
    mutationFn: (id: number) => api.restorePlanSnapshot({ id }),
    onSuccess: (r) => {
      setConfirmId(null);
      setMessage(`Plan restored — ${r.roomCount} spaces, ${r.elementCount} elements. The restore is in the impact trail for Engineering and Build to review.`);
    },
    onError: (e) => setError(errMsg(e, "Couldn't restore that snapshot.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deletePlanSnapshot({ id }),
    onError: (e) => setError(errMsg(e, "Couldn't delete that snapshot.")),
    onSettled: refresh,
  });

  return (
    <Panel title="Plan snapshots — save & restore"
      sub="Freeze the whole plan (rooms and placed elements) under a name before a big change, and restore it later. Restoring replaces the current plan and is recorded in the impact trail.">
      <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) { setError("Give the snapshot a name first — e.g. “Option B, wider parlour”."); return; }
        setError(""); setMessage("");
        save.mutate();
      }}>
        <Field label="Snapshot name" className="min-w-56 flex-1">
          <input value={name} onChange={(e) => setName(e.target.value)} {...FIELDS.savePlanSnapshot.name}
            placeholder="e.g. Before client review" className={inputCls} />
        </Field>
        <button type="submit" disabled={save.isPending} className={primaryBtn}>
          {save.isPending ? "Saving…" : "Save current plan"}
        </button>
      </form>
      {message && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{message}</p>}
      <ErrorLine error={error} />
      {snapshots.length > 0 && (
        <div className="mt-4 rounded-xl border border-[var(--border)] px-4 py-3">
          <p className="text-xs font-semibold text-[var(--dim)]">Compare model revisions</p>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Field label="From snapshot" className="min-w-44 flex-1">
              <select aria-label="Compare from snapshot" value={compareA} onChange={(e) => setCompareA(e.target.value)} className={inputCls}>
                <option value="">Choose a snapshot…</option>
                {snapshots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="To" className="min-w-44 flex-1">
              <select aria-label="Compare to" value={compareB} onChange={(e) => setCompareB(e.target.value)} className={inputCls}>
                <option value="current">Current live plan</option>
                {snapshots.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <button type="button" disabled={!compareA || compare.isPending} onClick={() => compare.mutate()} className={ghostBtn}>
              {compare.isPending ? "Comparing…" : "Compare"}
            </button>
          </div>
          {comparison && (
            <div className="mt-3 text-sm leading-relaxed" role="status">
              <p className="font-bold">{comparison.aLabel} → {comparison.bLabel}</p>
              <p className="text-[var(--dim)]">
                Spaces {comparison.aRooms} → {comparison.bRooms} · elements {comparison.aElements} → {comparison.bElements} ·
                modelled area {comparison.aArea.toFixed(1)} → {comparison.bArea.toFixed(1)} m²
                ({comparison.bArea - comparison.aArea >= 0 ? "+" : ""}{(comparison.bArea - comparison.aArea).toFixed(1)} m²)
              </p>
              {([
                ["Spaces added", comparison.addedRooms], ["Spaces removed", comparison.removedRooms],
                ["Spaces moved / resized", comparison.changedRooms],
                ["Elements added", comparison.addedElements], ["Elements removed", comparison.removedElements],
              ] as [string, string[]][]).map(([label, list]) => list.length ? (
                <p key={label} className="mt-1"><span className="font-semibold">{label}:</span> <span className="text-[var(--dim)]">{list.join("; ")}</span></p>
              ) : null)}
              {!comparison.addedRooms.length && !comparison.removedRooms.length && !comparison.changedRooms.length &&
                !comparison.addedElements.length && !comparison.removedElements.length && (
                <p className="mt-1 text-[var(--dim)]">No differences — the two model revisions match space for space and element for element.</p>
              )}
            </div>
          )}
        </div>
      )}
      {snapshots.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--dim)]">No snapshots yet. Save one before rearranging the plan and you can always come back.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[var(--border)]">
          {snapshots.map((s) => (
            <li key={s.id} className="py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold">{s.name}</span>
                  <span className="block text-xs text-[var(--dim)]">
                    {s.roomCount} spaces · {s.elementCount} elements · {s.createdBy} · {new Date(s.createdAt).toLocaleDateString()}
                  </span>
                </span>
                {confirmId === s.id ? (
                  <>
                    <span className="text-xs font-semibold text-[var(--danger)]">Replace the current plan?</span>
                    <button type="button" disabled={restore.isPending} onClick={() => restore.mutate(s.id)}
                      className="min-h-10 rounded-lg bg-[var(--danger)] px-3.5 text-xs font-bold text-white disabled:opacity-50">
                      {restore.isPending ? "Restoring…" : "Yes, restore"}
                    </button>
                    <button type="button" onClick={() => setConfirmId(null)} className={ghostBtn}>Keep current</button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => setConfirmId(s.id)} className={ghostBtn}>Restore</button>
                    <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(s.id)}
                      aria-label={`Delete snapshot ${s.name}`}
                      className="min-h-10 rounded-lg border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] px-3 text-xs font-semibold text-[var(--danger)]">
                      Delete
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
