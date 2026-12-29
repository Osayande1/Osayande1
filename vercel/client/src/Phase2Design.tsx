/**
 * Master Directive Phase 2 — Complete Architectural Design panels.
 *
 * Four working surfaces in Studio, all on the real project record:
 *  - Furnished rooms: every room with its ceiling height, finish,
 *    windows (natural light) and placed furniture; one tap walks
 *    into that furnished room in the 3D view above.
 *  - Landscape modelling: pool, pond, pergola, planting, path lights
 *    and outdoor kitchen/dining as optional modelled elements. Adding
 *    one writes the element AND its BOQ line (unpriced until a sourced
 *    rate is recorded — ARCHSPHERE invents no prices). Leaving a pool
 *    out is a stated choice, never a forced feature.
 *  - Roof system: pitched / flat / mono-pitch as a modelled choice
 *    with eaves overhang and parapet height, stored on the roof
 *    element and drawn by the renderer.
 *  - Material library: visual previews with the renderer's own
 *    roughness / reflection / transparency values; applying a material
 *    writes it to the chosen element and re-shades the 3D view.
 */
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { money } from "./data";
import type { Detail } from "./analysis";
import { ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { useTools, useToolsInvalidate, type Element } from "./tools";
import { LANDSCAPE_TYPES, ceilingHeightM, furnitureInRoom } from "./RenderView";
import { jumpTo } from "./DivisionChrome";

const payloadOf = (el: Element) => ({
  id: el.id, projectId: el.projectId, discipline: el.discipline, elementType: el.elementType,
  name: el.name, level: el.level, material: el.material, quantity: el.quantity, unit: el.unit,
  status: el.status, roomId: el.roomId, sourceModel: el.sourceModel, notes: el.notes,
  reference: el.reference, thicknessMm: el.thicknessMm, heightM: el.heightM, lengthM: el.lengthM,
  spec: el.spec, xM: el.xM, yM: el.yM, widthM: el.widthM, depthM: el.depthM,
  rotationDeg: el.rotationDeg, fireRating: el.fireRating, thermalValue: el.thermalValue,
  acousticValue: el.acousticValue, unitCost: el.unitCost,
});

/* ------------------------------------------------------------------ */
/* Furnished rooms                                                     */
/* ------------------------------------------------------------------ */

export function FurnishedRoomsPanel({ data }: { data: Detail }) {
  const p = data.project!;
  const tools = useTools(p.id);
  const elements = tools.data?.elements ?? [];
  const rooms = [...data.rooms].sort((a, b) => a.floor - b.floor || a.name.localeCompare(b.name));
  const furnished = rooms.filter((r) => furnitureInRoom(data, elements, r).length > 0);
  const walkInto = (roomId: number) => {
    window.dispatchEvent(new CustomEvent("archsphere-walk-room", { detail: { roomId } }));
    jumpTo("studio-render");
  };
  return (
    <Panel id="studio-furnished-rooms" title="Furnished rooms — interior architecture"
      sub="Every room with its ceiling height, floor finish, windows for natural light and the furniture placed in it. Walk into a room and the 3D view stands you inside it, furnished — beds, sofas, tables, wardrobes and kitchen units modelled from the placed elements.">
      {rooms.length === 0 ? (
        <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
          No rooms yet. Draw spaces on the Studio plan and place furniture elements in them;
          furnished rooms appear here with their ceiling heights.
        </p>
      ) : (
        <>
          <p className="mt-3 text-sm text-[var(--dim)]" role="status">
            {furnished.length} of {rooms.length} rooms furnished ·{" "}
            {rooms.reduce((s, r) => s + furnitureInRoom(data, elements, r).length, 0)} furniture pieces placed
          </p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {rooms.map((r) => {
              const furn = furnitureInRoom(data, elements, r);
              const windows = elements.filter((e) => e.elementType === "Window" && e.level === r.floor &&
                (e.roomId === r.id || (e.xM != null && e.yM != null &&
                  e.xM >= r.x - 0.6 && e.xM <= r.x + r.width + 0.6 &&
                  e.yM >= r.y - 0.6 && e.yM <= r.y + r.length + 0.6)));
              return (
                <li key={r.id} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-bold">{r.name}</p>
                    <p className="code-label text-[var(--dim)]">
                      {r.floor === 0 ? "GROUND" : `FLOOR ${r.floor}`} · {ceilingHeightM(r).toFixed(1)} M CEILING
                    </p>
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                    {(r.width * r.length).toFixed(1)} m² · {r.finish || "finish not recorded"} ·{" "}
                    {windows.length ? `${windows.length} window${windows.length === 1 ? "" : "s"} — natural light` : "no window recorded"}
                  </p>
                  {furn.length ? (
                    <p className="mt-1.5 flex flex-wrap gap-1">
                      {furn.map((e) => (
                        <span key={e.id} className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--text)]">
                          {e.elementType}
                        </span>
                      ))}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[13px] text-[var(--dim)]">Unfurnished — place furniture elements in this room on the plan.</p>
                  )}
                  <button type="button" onClick={() => walkInto(r.id)}
                    aria-label={`Walk into ${r.name}`}
                    className="mt-2.5 min-h-10 rounded-lg border border-[var(--border)] px-3.5 text-sm font-bold text-[var(--accent-soft)]">
                    Walk into this room ↑
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Landscape modelling                                                 */
/* ------------------------------------------------------------------ */

type LandscapeKind = {
  type: string; label: string; w: number; d: number; h: number | null;
  material: string; unit: "m²" | "no."; blurb: string;
};
const LANDSCAPE_CATALOGUE: LandscapeKind[] = [
  { type: "Pool", label: "Swimming pool", w: 8, d: 4, h: null, material: "Tiled pool shell, stone coping", unit: "m²", blurb: "Water, coping, deck surround and entry steps in 3D." },
  { type: "Pond", label: "Pond / water feature", w: 3, d: 2, h: null, material: "Stone edge, lined pond", unit: "m²", blurb: "Still water with a stone edge and planting clump." },
  { type: "Pergola", label: "Pergola", w: 4, d: 3, h: 2.4, material: "Timber", unit: "m²", blurb: "Posts, beams and rafters over a terrace or dining area." },
  { type: "Planting", label: "Planting bed", w: 5, d: 1.5, h: null, material: "Soil bed, shrubs", unit: "m²", blurb: "Soil bed with modelled shrubs — species stay your record." },
  { type: "Path light", label: "Path light", w: 0.3, d: 0.3, h: 0.65, material: "Metal post, glass head", unit: "no.", blurb: "One modelled light; add as many as the path needs." },
  { type: "Outdoor kitchen", label: "Outdoor kitchen", w: 3, d: 0.7, h: 0.9, material: "Stone worktop, weatherproof units", unit: "no.", blurb: "Counter run with worktop and sink, outside the house." },
  { type: "Outdoor dining", label: "Outdoor dining", w: 2.2, d: 1.6, h: null, material: "Timber", unit: "no.", blurb: "Table and benches for eating outside." },
];

export function LandscapePanel({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const tools = useTools(p.id);
  const refresh = useToolsInvalidate(p.id, invalidate);
  const elements = tools.data?.elements ?? [];
  const landscape = elements.filter((e) => LANDSCAPE_TYPES.has(e.elementType));
  const hasPool = landscape.some((e) => e.elementType === "Pool");
  const [kind, setKind] = useState<LandscapeKind>(LANDSCAPE_CATALOGUE[0]!);
  const [form, setForm] = useState({ name: "", w: "8", d: "4", x: "2", y: "-9", rate: "", source: "", sourceDate: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const pick = (k: LandscapeKind) => {
    setKind(k);
    setForm((f) => ({ ...f, w: String(k.w), d: String(k.d), name: "" }));
    setMessage(""); setError("");
  };

  const add = useMutation({
    mutationFn: async () => {
      const w = Number(form.w), d = Number(form.d), x = Number(form.x), y = Number(form.y);
      if (!(w > 0 && d > 0)) throw new Error("Give the element a width and depth in metres.");
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error("Give its position on the plot (x, y in metres from the house corner).");
      const rate = Number(form.rate) || 0;
      if (rate > 0 && (!form.source.trim() || !form.sourceDate))
        throw new Error("A priced BOQ line needs the rate source and its date — or leave the rate blank and the line is written unpriced.");
      const name = form.name.trim() || kind.label;
      const quantity = kind.unit === "m²" ? Math.round(w * d * 10) / 10 : 1;
      /* Cost first, model second: if the BOQ is a frozen approved
         budget, the line is proposed for named approval instead of
         written — and the element is never left modelled-but-uncosted
         by a half-finished add. */
      let boqState: "line" | "proposal" = "line";
      try {
        await api.addBoqItem({
          projectId: p.id, section: "Landscape",
          description: `${name} — ${kind.type.toLowerCase()}, ${w} m × ${d} m (modelled element)`,
          unit: kind.unit, quantity, rate,
          source: rate > 0 ? form.source.trim() : "",
          sourceDate: rate > 0 ? form.sourceDate : null,
          confidence: rate > 0 ? "medium" : "unknown",
          labourRate: 0, materialRate: 0, equipmentRate: 0,
        });
      } catch (e) {
        if (!/frozen/i.test(e instanceof Error ? e.message : "")) throw e;
        await api.proposeBoqChange({
          projectId: p.id, boqItemId: null,
          title: `Landscape variation — ${name} (${kind.type.toLowerCase()}, ${w} m × ${d} m)`,
          reason: "Modelled landscape element added in Studio. The frozen BOQ is the approved budget, so this line awaits a named approver in Build → BOQ control.",
          newQuantity: quantity, newRate: rate,
          source: rate > 0 ? form.source.trim() : "Unpriced — sourced rate to be recorded before approval",
          proposedBy: "", section: "Landscape", unit: kind.unit,
        });
        boqState = "proposal";
      }
      const el = await api.saveElement({
        id: null, projectId: p.id, discipline: "Civil", elementType: kind.type,
        name, level: 0, material: kind.material, quantity, unit: kind.unit,
        status: "modelled", roomId: null, sourceModel: "", notes: "Landscape element added in Studio (Master Directive Phase 2). Optional — delete it and it leaves the model.",
        reference: "", thicknessMm: null, heightM: kind.h, lengthM: null,
        spec: `${w} m × ${d} m landscape element`, xM: x, yM: y, widthM: w, depthM: d,
        rotationDeg: 0, fireRating: "", thermalValue: "", acousticValue: "",
        unitCost: rate > 0 ? rate : null,
      });
      return { el, boqState, name, quantity, rate };
    },
    onSuccess: (r) => {
      setError("");
      setMessage(r.boqState === "proposal"
        ? `${r.name} is in the model — see it in the 3D view. The BOQ is frozen as the approved budget, so its Landscape line (${r.quantity} ${kind.unit}${r.rate > 0 ? ` at ${money(p.currency, r.rate)}` : ", unpriced"}) was proposed for named approval in Build → BOQ control instead of written over the budget.`
        : `${r.name} is in the model — see it in the 3D view — with a Landscape BOQ line of ${r.quantity} ${kind.unit}${r.rate > 0 ? ` at ${money(p.currency, r.rate)}` : ", unpriced until a sourced rate is recorded in Build"}.`);
    },
    onError: (e) => { setMessage(""); setError(errMsg(e, "That landscape element couldn't be added.")); },
    onSettled: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: number) => api.deleteElement({ id }),
    onSuccess: () => setMessage("Landscape element removed from the model. Its BOQ line stays in Build until you delete it there — money is never removed silently."),
    onError: (e) => setError(errMsg(e, "That element couldn't be removed.")),
    onSettled: refresh,
  });

  const boqFor = (el: Element) =>
    data.boq.find((b) => b.section === "Landscape" && b.description.toLowerCase().includes(el.name.toLowerCase()));

  return (
    <Panel id="studio-landscape" title="Landscape modelling"
      sub="Pool, pond, pergola, planting, path lights and outdoor kitchen/dining as modelled, costed elements — optional, never forced. Add one and it appears in 3D with a BOQ line; leave it out and the project simply has none.">
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]" role="status">
        {hasPool
          ? "A pool is modelled in this project."
          : "No pool in this project — left out, by choice. Nothing here adds one unless you do."}
        {landscape.length ? ` ${landscape.length} landscape element${landscape.length === 1 ? "" : "s"} modelled.` : ""}
      </p>

      {landscape.length > 0 && (
        <ul className="mt-3 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
          {landscape.map((el) => {
            const line = boqFor(el);
            return (
              <li key={el.id} className="flex flex-wrap items-center gap-2 px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold">{el.name} <span className="font-semibold text-[var(--dim)]">· {el.elementType}</span></p>
                  <p className="text-[13px] text-[var(--dim)]">
                    {el.widthM ?? "—"} m × {el.depthM ?? "—"} m at ({el.xM ?? "—"}, {el.yM ?? "—"}) · {el.material || "no material recorded"} ·{" "}
                    {line
                      ? `BOQ: ${line.quantity} ${line.unit}${line.rate > 0 ? ` × ${money(p.currency, line.rate)}` : " · unpriced"}`
                      : "BOQ line proposed for approval, or not yet priced — see Build → BOQ control"}
                  </p>
                </div>
                <button type="button" disabled={remove.isPending} onClick={() => remove.mutate(el.id)}
                  aria-label={`Remove ${el.name} from the model`}
                  className="min-h-10 rounded-lg border border-[var(--border)] px-3 text-sm font-semibold text-[var(--danger-soft)] disabled:opacity-40">
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Landscape element type">
        {LANDSCAPE_CATALOGUE.map((k) => (
          <button key={k.type} type="button" aria-pressed={kind.type === k.type} onClick={() => pick(k)}
            className={`min-h-10 rounded-full border px-3.5 text-[13px] font-bold ${kind.type === k.type
              ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]"
              : "border-[var(--border)] text-[var(--dim)]"}`}>
            {k.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">{kind.blurb} Position is metres from the house corner — negative y is the garden side.</p>

      <form className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <Field label="Name (optional)">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={kind.label} className={inputCls} aria-label="Landscape element name" {...FIELDS.saveElement.name} required={false} />
        </Field>
        <Field label="Width (m)">
          <input inputMode="decimal" value={form.w} onChange={(e) => setForm({ ...form, w: e.target.value })} className={inputCls} aria-label="Width in metres" {...FIELDS.saveElement.widthM} />
        </Field>
        <Field label="Depth (m)">
          <input inputMode="decimal" value={form.d} onChange={(e) => setForm({ ...form, d: e.target.value })} className={inputCls} aria-label="Depth in metres" {...FIELDS.saveElement.depthM} />
        </Field>
        <Field label="Position x, y (m)">
          <span className="flex gap-2">
            <input inputMode="decimal" value={form.x} onChange={(e) => setForm({ ...form, x: e.target.value })} className={inputCls} aria-label="Position x in metres" {...FIELDS.saveElement.xM} />
            <input inputMode="decimal" value={form.y} onChange={(e) => setForm({ ...form, y: e.target.value })} className={inputCls} aria-label="Position y in metres" {...FIELDS.saveElement.yM} />
          </span>
        </Field>
        <Field label={`Rate · ${p.currency}/${kind.unit} (optional)`}>
          <input inputMode="decimal" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })}
            placeholder="Blank = unpriced BOQ line" className={inputCls} aria-label="Rate from a real quotation" {...FIELDS.addBoqItem.rate} required={false} />
        </Field>
        <Field label="Rate source (if priced)">
          <input value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}
            placeholder="Quotation / estimate it came from" className={inputCls} aria-label="Rate source" {...FIELDS.addBoqItem.source} />
        </Field>
        <Field label="Rate date (if priced)">
          <input type="date" value={form.sourceDate} onChange={(e) => setForm({ ...form, sourceDate: e.target.value })} className={inputCls} aria-label="Rate effective date" />
        </Field>
        <div className="flex items-end">
          <button type="submit" disabled={add.isPending} className={`${primaryBtn} w-full disabled:opacity-50`}>
            {add.isPending ? "Adding…" : `Add ${kind.label.toLowerCase()} to model + BOQ`}
          </button>
        </div>
      </form>
      {message && <p className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]" role="status">{message}</p>}
      <ErrorLine error={error} />
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Roof system                                                         */
/* ------------------------------------------------------------------ */

type RoofForm = "pitched" | "flat" | "mono";
const ROOF_FORMS: { form: RoofForm; label: string; blurb: string }[] = [
  { form: "pitched", label: "Pitched", blurb: "Two slopes, gable ends, ridge cap, gutters on both eaves." },
  { form: "flat", label: "Flat + parapet", blurb: "Deck slab inside a parapet with coping; drains through parapet outlets to corner downpipes. Falls and waterproofing build-up stay a recorded specification, not a certified detail." },
  { form: "mono", label: "Mono-pitch", blurb: "One slope falling to the garden eave, glazed clerestory under the high street edge." },
];

export function RoofSystemPanel({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const tools = useTools(p.id);
  const refresh = useToolsInvalidate(p.id, invalidate);
  const elements = tools.data?.elements ?? [];
  const roof = elements.find((e) => e.elementType === "Roof") ?? null;
  const currentForm = ((/roof form:\s*(flat|mono|pitched)/i.exec(roof?.spec ?? "")?.[1]?.toLowerCase() ?? "pitched") as RoofForm);
  const [form, setForm] = useState<RoofForm | null>(null);
  const [eaves, setEaves] = useState("");
  const [parapet, setParapet] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const chosen = form ?? currentForm;

  const save = useMutation({
    mutationFn: async () => {
      const eavesM = eaves.trim() ? Number(eaves) : null;
      const parapetM = parapet.trim() ? Number(parapet) : null;
      if (eavesM != null && !(eavesM >= 0 && eavesM <= 3)) throw new Error("Eaves overhang must be between 0 and 3 m.");
      if (parapetM != null && !(parapetM > 0 && parapetM <= 3)) throw new Error("Parapet height must be between 0 and 3 m.");
      const rest = (roof?.spec ?? "")
        .replace(/roof form:\s*(flat|mono|pitched)\s*·?\s*/i, "")
        .replace(/eaves\s*[\d.]+\s*m\s*·?\s*/i, "")
        .replace(/parapet\s*[\d.]+\s*m\s*·?\s*/i, "")
        .trim();
      const spec = [
        `Roof form: ${chosen}`,
        eavesM != null ? `eaves ${eavesM} m` : null,
        chosen === "flat" && parapetM != null ? `parapet ${parapetM} m` : null,
        rest || null,
      ].filter(Boolean).join(" · ").slice(0, 200);
      const footprintW = data.rooms.length
        ? Math.max(...data.rooms.map((r) => r.x + r.width)) - Math.min(...data.rooms.map((r) => r.x)) : 10;
      const footprintD = data.rooms.length
        ? Math.max(...data.rooms.map((r) => r.y + r.length)) - Math.min(...data.rooms.map((r) => r.y)) : 10;
      if (roof) return api.saveElement({ ...payloadOf(roof), spec });
      return api.saveElement({
        id: null, projectId: p.id, discipline: "Architecture", elementType: "Roof",
        name: `${ROOF_FORMS.find((f) => f.form === chosen)!.label} roof`, level: 0,
        material: "", quantity: Math.round(footprintW * footprintD), unit: "m²",
        status: "modelled", roomId: null, sourceModel: "", notes: "Roof element created in Studio → Roof system.",
        reference: "", thicknessMm: null, heightM: chosen === "flat" ? null : 1.8, lengthM: null,
        spec, xM: 0, yM: 0, widthM: footprintW, depthM: footprintD,
        rotationDeg: 0, fireRating: "", thermalValue: "", acousticValue: "", unitCost: null,
      });
    },
    onSuccess: () => {
      setError("");
      setMessage(`Roof form saved as ${ROOF_FORMS.find((f) => f.form === chosen)!.label.toLowerCase()} — the 3D view above now draws it. Drawings, takeoff and the BOQ roof line should be re-checked against the new form; the impact trail flags them.`);
    },
    onError: (e) => { setMessage(""); setError(errMsg(e, "That roof form couldn't be saved.")); },
    onSettled: refresh,
  });

  return (
    <Panel id="studio-roof-system" title="Roof system"
      sub="The roof as a modelled choice, not one fixed pitch: pitched, flat with parapet, or mono-pitch — with eaves overhang and parapet height recorded on the roof element and drawn in 3D.">
      <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]" role="status">
        {roof
          ? <>Current roof: <strong className="text-[var(--text)]">{roof.name}</strong> · form {currentForm} · {roof.material || "material not recorded"}{roof.quantity != null ? ` · ${roof.quantity} ${roof.unit}` : ""}.</>
          : "No roof element recorded yet — choose a form and save, and one is created over the footprint."}
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-3" role="group" aria-label="Roof form">
        {ROOF_FORMS.map((f) => (
          <button key={f.form} type="button" aria-pressed={chosen === f.form} onClick={() => setForm(f.form)}
            className={`rounded-lg border px-3.5 py-3 text-left ${chosen === f.form
              ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]"
              : "border-[var(--border)]"}`}>
            <span className="text-sm font-bold">{f.label}{f.form === currentForm ? " · current" : ""}</span>
            <span className="mt-1 block text-[13px] leading-relaxed text-[var(--dim)]">{f.blurb}</span>
          </button>
        ))}
      </div>
      <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label="Eaves overhang (m, optional)">
          <input inputMode="decimal" value={eaves} onChange={(e) => setEaves(e.target.value)}
            placeholder="0.9" className={inputCls} aria-label="Eaves overhang in metres" />
        </Field>
        <Field label="Parapet height (m, flat roof)">
          <input inputMode="decimal" value={parapet} onChange={(e) => setParapet(e.target.value)}
            placeholder="0.6" disabled={chosen !== "flat"} className={`${inputCls} disabled:opacity-40`} aria-label="Parapet height in metres" />
        </Field>
        <div className="flex items-end">
          <button type="submit" disabled={save.isPending} className={`${primaryBtn} w-full disabled:opacity-50`}>
            {save.isPending ? "Saving…" : "Save roof form to the model"}
          </button>
        </div>
      </form>
      {message && <p className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]" role="status">{message}</p>}
      <ErrorLine error={error} />
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Material library                                                    */
/* ------------------------------------------------------------------ */

type LibraryMaterial = {
  name: string; family: string; roughness: number; reflection: number; transparency: number;
  preview: string; note: string;
};
/* Roughness values are the renderer's own (RenderView FINISH_MATERIAL);
   reflection is its specular strength (1 − roughness) and transparency
   its glass alpha — previews and numbers describe the same material
   the 3D view shades, not a catalogue claim. */
const MATERIAL_LIBRARY: LibraryMaterial[] = [
  { name: "Timber", family: "Wood", roughness: 0.6, reflection: 0.4, transparency: 0, note: "Wood grain in the shader; doors, counters, pergolas.",
    preview: "repeating-linear-gradient(93deg,#a97c50 0 10px,#96683f 10px 13px,#b8895c 13px 24px)" },
  { name: "Marble", family: "Stone", roughness: 0.25, reflection: 0.75, transparency: 0, note: "Subtle veining; worktops, bathroom floors, stairs.",
    preview: "linear-gradient(120deg,#e8eaec 0%,#d4d8dc 45%,#eef0f2 55%,#c9ced4 100%)" },
  { name: "Granite", family: "Stone", roughness: 0.3, reflection: 0.7, transparency: 0, note: "Dark polished stone; worktops and thresholds.",
    preview: "radial-gradient(circle at 30% 40%,#55565a 0 2px,transparent 3px),radial-gradient(circle at 70% 65%,#6a6b70 0 2px,transparent 3px),linear-gradient(140deg,#3a3a3e,#2c2c30)" },
  { name: "Stone", family: "Stone", roughness: 0.85, reflection: 0.15, transparency: 0, note: "Ashlar block joints in the shader; entrance piers, stone front wall, pool coping.",
    preview: "linear-gradient(160deg,#c2b9a4,#a99e86 55%,#bdb29a)" },
  { name: "Concrete", family: "Mineral", roughness: 0.9, reflection: 0.1, transparency: 0, note: "Quiet speckle; slabs, flat-roof decks, drainage.",
    preview: "radial-gradient(circle at 25% 30%,#8f8f8c 0 1.5px,transparent 2.5px),radial-gradient(circle at 75% 70%,#7d7d7a 0 1.5px,transparent 2.5px),linear-gradient(150deg,#a3a39e,#8e8e8a)" },
  { name: "Glass", family: "Glazing", roughness: 0.12, reflection: 0.88, transparency: 0.5, note: "Sky reflection by day; at dusk the pane stays see-through so furnished rooms read through it, not flat light panels.",
    preview: "linear-gradient(125deg,rgba(140,190,215,.95) 0%,rgba(90,140,175,.75) 45%,rgba(200,230,245,.95) 60%,rgba(110,160,195,.8) 100%)" },
  { name: "Aluminium", family: "Metal", roughness: 0.3, reflection: 0.7, transparency: 0, note: "Brushed-metal streaks in the shader; slim dark frames and rainwater goods.",
    preview: "linear-gradient(115deg,#c9ccd0 0%,#8f959c 40%,#d7dade 55%,#7c828a 100%)" },
  { name: "Steel", family: "Metal", roughness: 0.3, reflection: 0.7, transparency: 0, note: "Structure and fixings; same shader family as aluminium.",
    preview: "linear-gradient(115deg,#b4b8bc 0%,#767c84 45%,#c2c6ca 60%,#666c74 100%)" },
  { name: "Tile", family: "Ceramic", roughness: 0.35, reflection: 0.65, transparency: 0, note: "600 mm tile grid with grout joints in the shader; wet rooms, kitchens, floors.",
    preview: "repeating-linear-gradient(0deg,transparent 0 22px,rgba(90,110,125,.55) 22px 24px),repeating-linear-gradient(90deg,transparent 0 22px,rgba(90,110,125,.55) 22px 24px),linear-gradient(140deg,#cfd8dc,#aebec6)" },
  { name: "Brick", family: "Masonry", roughness: 0.9, reflection: 0.1, transparency: 0, note: "Brick courses with staggered perpends and mortar joints; feature and garden walls.",
    preview: "repeating-linear-gradient(0deg,#9c4f3a 0 11px,#cbb9a6 11px 13px),repeating-linear-gradient(90deg,transparent 0 30px,rgba(203,185,166,.8) 30px 32px)" },
  { name: "Fabric", family: "Textile", roughness: 1, reflection: 0, transparency: 0, note: "Carpet pile in the shader; sofas, bedding, curtains.",
    preview: "repeating-linear-gradient(45deg,#7a7590 0 3px,#6a6580 3px 6px)" },
  { name: "Paint", family: "Finish", roughness: 0.85, reflection: 0.15, transparency: 0, note: "Plastered walls with a whisper of render texture.",
    preview: "linear-gradient(150deg,#f2ede2,#e2dacb)" },
  { name: "Plaster", family: "Finish", roughness: 0.85, reflection: 0.15, transparency: 0, note: "Warm white external walls, as the model is drawn today.",
    preview: "linear-gradient(150deg,#f5f2ea,#e6e0d2)" },
  { name: "Roofing sheet", family: "Roofing", roughness: 0.55, reflection: 0.45, transparency: 0, note: "Dark blue-grey roof covering with tile courses in the shader.",
    preview: "repeating-linear-gradient(90deg,#39424e 0 14px,#2c333d 14px 16px),linear-gradient(180deg,#454f5c,#333b46)" },
];

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <span className="block">
      <span className="flex justify-between text-[11.5px] font-semibold text-[var(--dim)]">
        <span>{label}</span><span>{Math.round(value * 100)}%</span>
      </span>
      <span className="mt-0.5 block h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
        <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.round(value * 100)}%` }} />
      </span>
    </span>
  );
}

export function MaterialLibraryPanel({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const tools = useTools(p.id);
  const refresh = useToolsInvalidate(p.id, invalidate);
  const elements = tools.data?.elements ?? [];
  const [picked, setPicked] = useState<LibraryMaterial>(MATERIAL_LIBRARY[0]!);
  const [targetId, setTargetId] = useState<string>("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const placed = useMemo(
    () => elements.filter((e) => e.xM != null && e.yM != null)
      .sort((a, b) => a.elementType.localeCompare(b.elementType) || a.name.localeCompare(b.name)),
    [elements]);
  const target = placed.find((e) => e.id === Number(targetId)) ?? null;

  const apply = useMutation({
    mutationFn: async () => {
      if (!target) throw new Error("Choose the element this material goes on first.");
      return api.saveElement({ ...payloadOf(target), material: picked.name });
    },
    onSuccess: () => {
      setError("");
      setMessage(`${picked.name} is now the recorded material of ${target?.name} — the 3D view re-shades it at once, and the takeoff and BOQ read the same record.`);
    },
    onError: (e) => { setMessage(""); setError(errMsg(e, "That material couldn't be applied.")); },
    onSettled: refresh,
  });

  return (
    <Panel id="studio-material-library" title="Material & product library"
      sub="Visual previews with the renderer's own roughness, reflection and transparency — wood, glass, stone and marble as the 3D view actually shades them. Pick a material, choose an element, apply: the record changes and the model re-shades. Prices are never invented here; sourced rates live in Build and Connect.">
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
        {MATERIAL_LIBRARY.map((m) => (
          <li key={m.name}>
            <button type="button" aria-pressed={picked.name === m.name} onClick={() => setPicked(m)}
              aria-label={`Preview ${m.name}, ${m.family}, roughness ${Math.round(m.roughness * 100)} percent`}
              className={`w-full rounded-lg border p-2 text-left ${picked.name === m.name
                ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]"
                : "border-[var(--border)]"}`}>
              <span className="block h-14 rounded-md border border-black/10" style={{ background: m.preview }} aria-hidden />
              <span className="mt-1.5 block text-sm font-bold">{m.name}</span>
              <span className="block text-[11.5px] font-semibold text-[var(--dim)]">
                {m.family} · rough {Math.round(m.roughness * 100)}% · reflect {Math.round(m.reflection * 100)}%
                {m.transparency ? ` · see-through ${Math.round(m.transparency * 100)}%` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-3 grid items-start gap-3 rounded-lg border border-[var(--border)] px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <p className="text-sm font-bold">{picked.name} <span className="font-semibold text-[var(--dim)]">· {picked.family}</span></p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{picked.note}</p>
          <div className="mt-2.5 grid gap-2">
            <Meter label="Roughness" value={picked.roughness} />
            <Meter label="Reflection" value={picked.reflection} />
            <Meter label="Transparency" value={picked.transparency} />
          </div>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); apply.mutate(); }} className="grid gap-3">
          <Field label="Apply to element">
            <select value={targetId} onChange={(e) => setTargetId(e.target.value)} className={inputCls}
              aria-label="Element to apply the material to">
              <option value="">Choose a placed element…</option>
              {placed.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} · {e.elementType}{e.material ? ` · now ${e.material}` : ""}
                </option>
              ))}
            </select>
          </Field>
          <button type="submit" disabled={apply.isPending || !target} className={`${primaryBtn} disabled:opacity-50`}>
            {apply.isPending ? "Applying…" : `Apply ${picked.name}${target ? ` to ${target.name}` : ""}`}
          </button>
          <button type="button" onClick={() => jumpTo("studio-render")} className={ghostBtn}>
            See it in the 3D view ↑
          </button>
        </form>
      </div>
      {message && <p className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]" role="status">{message}</p>}
      <ErrorLine error={error} />
    </Panel>
  );
}
