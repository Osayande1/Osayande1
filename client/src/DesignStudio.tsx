import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { PdfBuilder } from "./pdf";
import { Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";
import { InfoItem, InfoStrip, PipelineStrip, jumpTo } from "./DivisionChrome";

export type RoomBox = {
  name: string; kind: string; width: number; length: number; x: number; y: number; floor: number;
};
type Requirements = {
  buildingType: string; bedrooms: number; bathrooms: number; extraRooms: string;
  buildingWidth: number; buildingLength: number; plotWidth: number; plotLength: number;
  floors: number; style: string; accessibility: string; parking: string;
  outdoor: string; location: string; budget: number;
  parlours: number; dining: number; study: number; laundry: number;
  guestToilets: number; garageCars: number;
  occupancy: string; siteConstraints: string; timeline: string;
};
const REQ_DEFAULTS: Requirements = {
  buildingType: "Residential — bungalow", bedrooms: 3, bathrooms: 2, extraRooms: "",
  buildingWidth: 14, buildingLength: 11, plotWidth: 18, plotLength: 30,
  floors: 1, style: "Modern", accessibility: "", parking: "Parking space",
  outdoor: "Outdoor relaxation area", location: "", budget: 0,
  parlours: 1, dining: 1, study: 0, laundry: 0, guestToilets: 0, garageCars: 0,
  occupancy: "", siteConstraints: "", timeline: "",
};

const selectCls = inputCls;
const STATUS_LABEL: Record<string, string> = {
  conceptual: "Conceptual", preliminary: "Preliminary", under_review: "Under review",
  revised: "Revised", approved: "Approved by authorised professional",
  issued_for_construction: "Issued for construction",
};

const WORD_NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
};
function parseDescription(text: string): Partial<Requirements> {
  const t = text.toLowerCase();
  const num = (re: RegExp) => {
    const m = t.match(re);
    if (!m) return undefined;
    return /^\d+$/.test(m[1]!) ? Number(m[1]) : WORD_NUM[m[1]!];
  };
  const out: Partial<Requirements> = {};
  const beds = num(/(\d+|one|two|three|four|five|six|seven|eight)[-\s]?(?:bed|bedroom)/);
  if (beds) out.bedrooms = beds;
  const baths = num(/(\d+|one|two|three|four|five|six)[-\s]?(?:bath|bathroom|toilet)/);
  if (baths) out.bathrooms = baths;
  if (/bungalow|single[-\s]?storey|one[-\s]?storey/.test(t)) out.floors = 1;
  const floors = num(/(\d+|two|three|four|five)[-\s]?(?:storey|story|floor)/);
  if (floors) out.floors = floors;
  if (/duplex/.test(t)) { out.buildingType = "Residential — duplex"; out.floors = out.floors ?? 2; }
  else if (/bungalow/.test(t)) out.buildingType = "Residential — bungalow";
  else if (/apartment|flat/.test(t)) out.buildingType = "Residential — apartments";
  else if (/office/.test(t)) out.buildingType = "Commercial — office";
  else if (/hotel/.test(t)) out.buildingType = "Hotel / hospitality";
  else if (/school/.test(t)) out.buildingType = "School / education";
  else if (/hospital|clinic/.test(t)) out.buildingType = "Hospital / healthcare";
  if (/modern/.test(t)) out.style = "Modern";
  const parlours = num(/(\d+|one|two|three|four)[-\s]?(?:parlour|parlor|living room|sitting room|lounge)/);
  if (parlours) out.parlours = parlours;
  else if (/parlour|parlor|living room|sitting room|lounge/.test(t)) out.parlours = 1;
  if (/dining/.test(t)) out.dining = 1;
  if (/study|home office|library/.test(t)) out.study = 1;
  if (/laundry|wash ?room/.test(t)) out.laundry = 1;
  const guest = num(/(\d+|one|two|three)[-\s]?(?:guest (?:toilet|bathroom|wc)|visitor (?:toilet|wc))/);
  if (guest) out.guestToilets = guest;
  else if (/guest (?:toilet|bathroom|wc)|visitor (?:toilet|wc)/.test(t)) out.guestToilets = 1;
  const cars = num(/(\d+|one|two|three|four)[-\s]?car (?:garage|parking|carport)/);
  if (cars) { out.garageCars = cars; out.parking = `${cars}-car garage`; }
  else if (/garage|carport/.test(t)) { out.garageCars = 1; out.parking = "Garage"; }
  else if (/parking/.test(t)) out.parking = "Parking space";
  if (/relax|garden|terrace|balcony|outdoor|courtyard/.test(t)) out.outdoor = "Outdoor relaxation area";
  if (/accessible|wheelchair|step[-\s]?free/.test(t)) out.accessibility = "Step-free access";
  return out;
}

/** Deterministic concept layout: rooms shelf-packed into the footprint. */
export function generateLayout(req: Requirements): RoomBox[] {
  const W = Math.max(6, req.buildingWidth || 12);
  const L = Math.max(6, req.buildingLength || 10);
  const specs: [string, string, number][] = [];
  for (let i = 0; i < Math.max(0, req.parlours ?? 1); i++)
    specs.push([i === 0 ? "Parlour / living room" : `Parlour ${i + 1}`, "Living", 0.16]);
  if (req.dining) specs.push(["Dining area", "Living", 0.09]);
  specs.push(["Kitchen", "Kitchen", 0.09]);
  if (req.study) specs.push(["Study", "Other", 0.07]);
  for (let i = 0; i < req.bedrooms; i++)
    specs.push([i === 0 ? "Principal bedroom" : `Bedroom ${i + 1}`, "Bedroom", i === 0 ? 0.13 : 0.105]);
  for (let i = 0; i < req.bathrooms; i++)
    specs.push([i === 0 ? "Bathroom" : `Bathroom ${i + 1}`, "Bathroom", 0.04]);
  for (let i = 0; i < (req.guestToilets ?? 0); i++)
    specs.push([i === 0 ? "Guest toilet" : `Guest toilet ${i + 1}`, "Bathroom", 0.025]);
  if (req.laundry) specs.push(["Laundry", "Utility", 0.045]);
  if (req.garageCars) specs.push([`${req.garageCars}-car garage`, "Garage", 0.11 * req.garageCars]);
  specs.push(["Entrance hall", "Circulation", 0.06], ["Store / utility", "Utility", 0.035]);
  for (const extra of req.extraRooms.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 6))
    specs.push([extra, "Other", 0.07]);
  const floors = Math.max(1, req.floors);
  const perFloor = specs.map((s, i) => ({ s, floor: floors > 1 && s[1] === "Bedroom" ? Math.min(floors - 1, 1) : i % floors === 0 ? 0 : 0 }));
  const rooms: RoomBox[] = [];
  for (let floor = 0; floor < floors; floor++) {
    const mine = perFloor.filter((x) => (floors === 1 ? true : x.floor === floor)).map((x) => x.s);
    if (!mine.length) continue;
    const totalShare = mine.reduce((s, x) => s + x[2], 0);
    const area = W * L * 0.92;
    let x = 0.3, y = 0.3, rowH = 0;
    for (const [name, kind, share] of mine) {
      const roomArea = (share / totalShare) * area;
      let w = Math.sqrt(roomArea * 1.25);
      let l = roomArea / w;
      w = Math.min(w, W - 0.6);
      l = Math.min(Math.max(l, 1.8), L - 0.6);
      if (x + w > W - 0.3 && x > 0.3) { x = 0.3; y += rowH + 0.15; rowH = 0; }
      if (y + l > L - 0.3) l = Math.max(1.6, L - 0.3 - y);
      rooms.push({
        name, kind, floor,
        width: Math.round(w * 10) / 10, length: Math.round(l * 10) / 10,
        x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10,
      });
      x += w + 0.15;
      rowH = Math.max(rowH, l);
    }
  }
  return rooms;
}

const KIND_FILL: Record<string, string> = {
  Living: "var(--accent)", Kitchen: "var(--bronze)", Bedroom: "var(--dim)", Bathroom: "var(--accent-soft)",
  Circulation: "var(--faint)", Utility: "var(--border-strong)", Other: "var(--success)", Garage: "var(--graphite-2)",
};

export function DesignStudio({ onOpenProject }: { onOpenProject: (id: number) => void }) {
  const queryClient = useQueryClient();
  const saved = useQuery({ queryKey: ["designs"], queryFn: () => api.getDesignStudio({}) });
  const [title, setTitle] = useState("Modern three-bedroom bungalow");
  const [description, setDescription] = useState(
    "I want to build a modern three-bedroom residential bungalow with a living room, dining area, kitchen, three bedrooms, bathrooms, parking space and a small outdoor relaxation area.",
  );
  const [req, setReq] = useState<Requirements>({ ...REQ_DEFAULTS });
  const [editedRooms, setEditedRooms] = useState<RoomBox[] | null>(null);
  const [selectedRoom, setSelectedRoom] = useState<number | null>(null);
  const [status, setStatus] = useState("conceptual");
  const [savedId, setSavedId] = useState<number | null>(null);
  const [revision, setRevision] = useState(1);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [placeQuery, setPlaceQuery] = useState("");
  const [place, setPlace] = useState<ApiResponse<typeof api, "searchPlaces">["candidates"][number] | null>(null);
  const placeSearch = useMutation({
    mutationFn: () => api.searchPlaces({ query: placeQuery.trim(), countryCode: "" }),
    onError: (e) => setError(errMsg(e, "Place search is unavailable right now.")),
  });
  const generatedRooms = useMemo(() => generateLayout(req), [req]);
  const rooms = editedRooms ?? generatedRooms;
  const gfa = rooms.reduce((s, r) => s + r.width * r.length, 0);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["designs"] });
  const save = useMutation({
    mutationFn: () => api.saveDesignRequest({
      id: savedId, title: title.trim() || "Concept design", description,
      requirements: JSON.stringify(req), layout: JSON.stringify({ rooms }),
      status: status as "conceptual",
    }),
    onSuccess: (r) => {
      setSavedId(r.id); setRevision(r.revision);
      setMessage(`Saved as revision ${r.revision} — ${(STATUS_LABEL[status] ?? status)}. Conceptual packs are never construction-ready.`);
      setError(""); refresh();
    },
    onError: (e) => setError(errMsg(e, "Couldn't save that design.")),
  });
  const createProject = useMutation({
    mutationFn: async () => {
      let id = savedId;
      if (!id) {
        const r = await api.saveDesignRequest({
          id: null, title: title.trim() || "Concept design", description,
          requirements: JSON.stringify(req), layout: JSON.stringify({ rooms }),
          status: status as "conceptual",
        });
        id = r.id; setSavedId(id); setRevision(r.revision);
      }
      if (!place) throw new Error("Pick the real project place first: search below and choose the correct result so country, coordinates and timezone are recorded and live weather loads for that exact location.");
      return api.createProjectFromDesign({
        designId: id, country: place.country, countryCode: place.countryCode,
        currency: "NGN", location: place.name,
        jurisdiction: [place.admin2, place.admin1].filter(Boolean).join(", "),
        latitude: place.latitude, longitude: place.longitude, timezone: place.timezone,
      });
    },
    onSuccess: (r) => { refresh(); onOpenProject(r.projectId); },
    onError: (e) => setError(errMsg(e, "Couldn't create the project.")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteDesignRequest({ id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't delete that design.")),
  });
  const set = <K extends keyof Requirements>(k: K, v: Requirements[K]) => setReq({ ...req, [k]: v });
  const interpret = () => {
    const parsed = parseDescription(description);
    const next = { ...req, ...parsed };
    // A large programme needs a footprint that can hold it: grow the
    // concept footprint (never the plot) and say so, rather than
    // crushing seven bedrooms into a three-bedroom box.
    const programme = generateLayout(next);
    const needed = programme.reduce((s, r) => s + r.width * r.length, 0);
    let note = "";
    if (needed > next.buildingWidth * next.buildingLength * 0.98 && next.floors === 1) {
      const scale = Math.sqrt(needed / (next.buildingWidth * next.buildingLength * 0.92));
      next.buildingWidth = Math.round(next.buildingWidth * scale * 2) / 2;
      next.buildingLength = Math.round(next.buildingLength * scale * 2) / 2;
      note = ` The programme needs about ${needed.toFixed(0)} m², so the concept footprint grew to ${next.buildingWidth} × ${next.buildingLength} m — check it against your plot and setbacks.`;
    }
    setReq(next);
    setEditedRooms(null);
    setSelectedRoom(null);
    setMessage(`Description interpreted into the programme below — review and adjust every field before generating documents.${note}`);
  };

  return (
    <main className="mx-auto max-w-6xl space-y-3 px-3 pb-8 pt-3 sm:px-4">
      <div className="app-ribbon px-4 py-4">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Design request studio · downloadable plans & documentation</p>
        <h1 className="mt-0.5 page-title">Describe the building. Review the concept. Download the pack.</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          Describe the building and ARCHSPHERE generates a conceptual plan pack.
          Conceptual drawings are never construction-ready: structural, electrical and
          mechanical drawings must be checked and approved by appropriately qualified
          professionals before construction.
        </p>
        <details className="explain">
          <summary>What the pack contains</summary>
          <p className="max-w-3xl pb-1 text-sm leading-relaxed text-[var(--dim)]">
            A conceptual floor plan, elevations, section, site layout and schedules as a
            professional PDF pack with title blocks, drawing numbers, scale note, revision
            and status.
          </p>
        </details>
      </div>
      <PipelineStrip steps={[
        { label: "Describe", state: title.trim() || "Untitled concept", onClick: () => jumpTo("design-describe") },
        { label: "Concept model", state: `${rooms.length} spaces · ${gfa.toFixed(0)} m²`, onClick: () => jumpTo("design-proposal") },
        { label: "Sheet pack", state: (STATUS_LABEL[status] ?? status), onClick: () => jumpTo("design-proposal") },
        { label: "Saved packs", state: "Revisions kept with the pack", onClick: () => jumpTo("design-packs") },
      ]} />
      <InfoStrip tool="Concept — never construction-ready">
        <InfoItem label="Footprint" value={`${req.buildingWidth} × ${req.buildingLength} m`} />
        <InfoItem label="Floors" value={String(req.floors)} />
        <InfoItem label="Status" value={(STATUS_LABEL[status] ?? status)} />
        <span className="text-xs text-[var(--dim)]">Title block is fed once from the pack record; check and approval stay with qualified professionals.</span>
      </InfoStrip>
      {message && <p role="status" className="rounded-md border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-4 py-3 text-sm text-[var(--success)]">{message}</p>}
      <ErrorLine error={error} />

      <div className="grid gap-3 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Panel id="design-describe" title="1 · Describe & define" sub="Building type, rooms, dimensions, plot, floors, style, accessibility, parking, outdoor space, location and budget.">
          <div className="mt-3 space-y-2">
            <Field label="Design title"><input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} {...FIELDS.saveDesignRequest.title} /></Field>
            <Field label="Describe the building you want">
              <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={inputCls} {...FIELDS.saveDesignRequest.description} />
            </Field>
            <button type="button" onClick={interpret} className={ghostBtn}>Interpret description into requirements</button>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Building type"><input value={req.buildingType} onChange={(e) => set("buildingType", e.target.value)} className={inputCls} /></Field>
              <Field label="Architectural style"><input value={req.style} onChange={(e) => set("style", e.target.value)} className={inputCls} /></Field>
              <Field label="Bedrooms"><input type="number" value={req.bedrooms} aria-label="Bedrooms" onChange={(e) => set("bedrooms", Number(e.target.value) || 0)} className={inputCls} /></Field>
              <Field label="Bathrooms"><input type="number" value={req.bathrooms} aria-label="Bathrooms" onChange={(e) => set("bathrooms", Number(e.target.value) || 0)} className={inputCls} /></Field>
              <Field label="Building width (m)"><input type="number" value={req.buildingWidth} aria-label="Building width metres" onChange={(e) => set("buildingWidth", Number(e.target.value) || 0)} className={inputCls} /></Field>
              <Field label="Building length (m)"><input type="number" value={req.buildingLength} aria-label="Building length metres" onChange={(e) => set("buildingLength", Number(e.target.value) || 0)} className={inputCls} /></Field>
              <Field label="Plot width (m)"><input type="number" value={req.plotWidth} aria-label="Plot width metres" onChange={(e) => set("plotWidth", Number(e.target.value) || 0)} className={inputCls} /></Field>
              <Field label="Plot length (m)"><input type="number" value={req.plotLength} aria-label="Plot length metres" onChange={(e) => set("plotLength", Number(e.target.value) || 0)} className={inputCls} /></Field>
              <Field label="Floors"><input type="number" value={req.floors} aria-label="Floors" onChange={(e) => set("floors", Math.max(1, Number(e.target.value) || 1))} className={inputCls} /></Field>
              <Field label="Budget (optional)"><input type="number" value={req.budget || ""} aria-label="Budget" onChange={(e) => set("budget", Number(e.target.value) || 0)} className={inputCls} placeholder="Your currency, recorded on the project" /></Field>
              <Field label="Extra rooms (comma list)"><input value={req.extraRooms} onChange={(e) => set("extraRooms", e.target.value)} className={inputCls} placeholder="Gym, prayer room…" /></Field>
              <Field label="Parlours / living rooms"><input type="number" value={req.parlours} aria-label="Parlours" onChange={(e) => set("parlours", Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></Field>
              <Field label="Guest toilets"><input type="number" value={req.guestToilets} aria-label="Guest toilets" onChange={(e) => set("guestToilets", Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></Field>
              <Field label="Garage (cars)"><input type="number" value={req.garageCars} aria-label="Garage cars" onChange={(e) => set("garageCars", Math.max(0, Number(e.target.value) || 0))} className={inputCls} /></Field>
              <div className="flex flex-wrap items-end gap-1.5 pb-1" role="group" aria-label="Programme rooms">
                {([["dining", "Dining"], ["study", "Study"], ["laundry", "Laundry"]] as ["dining" | "study" | "laundry", string][]).map(([k, label]) => (
                  <button key={k} type="button" aria-pressed={req[k] > 0}
                    onClick={() => set(k, req[k] > 0 ? 0 : 1)}
                    className={`min-h-10 rounded-full px-3 text-xs font-semibold ${req[k] > 0 ? "bg-[var(--bronze)] text-[var(--on-bronze)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                    {req[k] > 0 ? "✓ " : "+ "}{label}
                  </button>
                ))}
              </div>
              <Field label="Location"><input value={req.location} onChange={(e) => set("location", e.target.value)} className={inputCls} {...FIELDS.createProjectFromDesign.location} placeholder="City, country — regulations verified locally" /></Field>
              <div className="col-span-2 rounded-md border border-[color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[var(--accent)]/[0.05] px-3 py-3">
                <p className="text-sm font-bold">Project place & live weather — required to create the project</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
                  {place
                    ? `Picked: ${place.name}, ${[place.admin1, place.country].filter(Boolean).join(", ")} · ${place.latitude.toFixed(4)}, ${place.longitude.toFixed(4)} · ${place.timezone}. Live weather and climate will load for this exact place.`
                    : "Search any city/town in any country and pick the correct result. Country, coordinates and timezone travel with the project; weather is never guessed."}
                </p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input aria-label="Search project place" value={placeQuery} onChange={(e) => setPlaceQuery(e.target.value)}
                    placeholder="City / town anywhere in the world" className={`${inputCls} min-w-0 flex-1`} {...FIELDS.searchPlaces.query} />
                  <button type="button" disabled={placeSearch.isPending || placeQuery.trim().length < 2}
                    onClick={() => placeSearch.mutate()} className={ghostBtn}>
                    {placeSearch.isPending ? "Searching…" : "Search place"}
                  </button>
                </div>
                {placeSearch.data && !placeSearch.data.candidates.length && (
                  <p role="alert" className="mt-2 text-sm text-[var(--warning-text)]">{placeSearch.data.error || "No matching place found. Try the nearest city/town."}</p>
                )}
                {(placeSearch.data?.candidates ?? []).length > 0 && (
                  <ul className="mt-2 divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
                    {placeSearch.data!.candidates.map((c) => (
                      <li key={`${c.latitude}-${c.longitude}-${c.name}`}>
                        <button type="button" onClick={() => { setPlace(c); set("location", c.name); }}
                          className="flex w-full flex-wrap items-center gap-2 px-3 py-2.5 text-left hover:bg-[var(--surface-3)]">
                          <span className="min-w-0 flex-1">
                            <span className="block font-bold">{c.name}</span>
                            <span className="block text-xs text-[var(--dim)]">{[c.admin2, c.admin1, c.country].filter(Boolean).join(", ")} · {c.latitude.toFixed(4)}, {c.longitude.toFixed(4)} · {c.timezone}</span>
                          </span>
                          <span className="font-mono text-[11px] font-bold text-[var(--accent-soft)]">Use this place</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <Field label="Accessibility"><input value={req.accessibility} onChange={(e) => set("accessibility", e.target.value)} className={inputCls} placeholder="Step-free access, wide doors…" /></Field>
              <Field label="Parking"><input value={req.parking} onChange={(e) => set("parking", e.target.value)} className={inputCls} /></Field>
              <Field label="Outdoor spaces"><input value={req.outdoor} onChange={(e) => set("outdoor", e.target.value)} className={inputCls} /></Field>
              <Field label="Document status">
                <select aria-label="Document status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
                  {["conceptual", "preliminary", "under_review", "revised"].map((s) => (
                    <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Programme req={req} rooms={rooms} />
            <MissingInfo req={req} set={set} placePicked={Boolean(place)} />
            <p className="text-[13px] leading-relaxed text-[var(--dim)]">
              “Approved by authorised professional” and “Issued for construction” can only be granted by a
              named professional on the project record — never by this generator. Location regulations are
              recorded and verified locally; ARCHSPHERE claims no compliance.
            </p>
          </div>
        </Panel>

        <Panel id="design-proposal" title="2 · Conceptual proposal" sub={`${rooms.length} spaces · ${gfa.toFixed(0)} m² modelled · footprint ${req.buildingWidth} × ${req.buildingLength} m · ${req.floors} floor${req.floors === 1 ? "" : "s"} · status: ${(STATUS_LABEL[status] ?? status)}`}>
          <PlanSvg req={req} rooms={rooms} editable selected={selectedRoom}
            onSelect={setSelectedRoom}
            onMove={(i, x, y) => setEditedRooms(rooms.map((r, j) => (j === i ? { ...r, x, y } : r)))} />
          <RoomEditor rooms={rooms} selected={selectedRoom} floors={req.floors}
            edited={editedRooms != null}
            onChange={(next) => setEditedRooms(next)}
            onSelect={setSelectedRoom}
            onReset={() => { setEditedRooms(null); setSelectedRoom(null); }} />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <ElevationSvg req={req} label="Front elevation" />
            <ElevationSvg req={req} label="Rear elevation" rear />
            <ElevationSvg req={req} label="Side elevation" side />
            <SectionSvg req={req} rooms={rooms} />
            <MassingSvg req={req} />
            <SiteLayoutSvg req={req} />
          </div>
          <Schedules rooms={rooms} req={req} />
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={save.isPending} onClick={() => save.mutate()} className={primaryBtn}>
              {savedId ? `Save revision ${revision + 1}` : "Save design pack"}
            </button>
            <button type="button" onClick={() => downloadPack(title, description, req, rooms, status, revision)} className={ghostBtn}>
              Download PDF pack
            </button>
            <button type="button" disabled={createProject.isPending} onClick={() => createProject.mutate()} className={ghostBtn}>
              Create real project from this design
            </button>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
            The PDF reflects this exact layout and revision — change a room dimension and regenerate, and the
            drawing changes with it. Creating a project puts these spaces into Studio on the shared record,
            where Site, Engineering, BOQ and the Building Intelligence Graph take over.
          </p>
        </Panel>
      </div>

      <Panel id="design-packs" title="Saved design packs" sub="Each pack keeps its requirements, layout, status and revision history.">
        {(saved.data?.designs ?? []).length === 0 ? (
          <Empty title="No saved packs yet">Save the concept above and it will live here, ready to revise, download or turn into a project.</Empty>
        ) : (
          <ul className="mt-3 space-y-2">
            {saved.data!.designs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{d.title}</p>
                  <p className="text-xs text-[var(--dim)]">
                    {STATUS_LABEL[d.status] ?? d.status} · revision {d.revision}
                    {d.projectId ? " · linked to a project" : ""}
                  </p>
                </div>
                <button type="button" className={ghostBtn} onClick={() => {
                  try {
                    const r = { ...REQ_DEFAULTS, ...(JSON.parse(d.requirements) as Partial<Requirements>) };
                    setReq(r); setTitle(d.title); setDescription(d.description);
                    try {
                      const layout = JSON.parse(d.layout) as { rooms?: RoomBox[] };
                      setEditedRooms(layout.rooms?.length ? layout.rooms : null);
                    } catch { setEditedRooms(null); }
                    setSelectedRoom(null);
                    setStatus(d.status); setSavedId(d.id); setRevision(d.revision);
                    setMessage(`Loaded “${d.title}” revision ${d.revision}. Edit and save to create the next revision.`);
                  } catch { setError("That pack couldn't be read."); }
                }}>Open & revise</button>
                {d.projectId
                  ? <button type="button" className={ghostBtn} onClick={() => onOpenProject(d.projectId!)}>Open project</button>
                  : null}
                <button type="button" aria-label={`Delete ${d.title}`} onClick={() => remove.mutate(d.id)}
                  className="min-h-11 rounded-md border border-[var(--border)] px-3 text-sm font-bold text-[var(--dim)]">Delete</button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </main>
  );
}

function PlanSvg({ req, rooms, editable, selected, onSelect, onMove }: {
  req: Requirements; rooms: RoomBox[]; editable?: boolean;
  selected?: number | null; onSelect?: (i: number | null) => void;
  onMove?: (i: number, x: number, y: number) => void;
}) {
  const svgRefs = useRef<(SVGSVGElement | null)[]>([]);
  const dragRef = useRef<{ i: number; px: number; py: number; x: number; y: number; scale: number } | null>(null);
  const W = Math.max(6, req.buildingWidth), L = Math.max(6, req.buildingLength);
  const floors = [...new Set(rooms.map((r) => r.floor))].sort();
  return (
    <div className="mt-3 grid gap-3">
      {floors.map((floor) => (
        <figure key={floor}>
          <svg ref={(el) => { svgRefs.current[floor] = el; }}
            viewBox={`-1.2 -1.6 ${W + 2.4} ${L + 2.8}`}
            className={`w-full rounded-md bg-[var(--surface)] ${editable ? "touch-none select-none" : ""}`} role="img"
            aria-label={`Conceptual floor plan, level ${floor}${editable ? ". Drag rooms to rearrange the concept." : ""}`}>
            <rect x={0} y={0} width={W} height={L} fill="none" stroke="var(--accent-soft)" strokeWidth={0.14} />
            {rooms.map((r, i) => r.floor !== floor ? null : (
              <g key={i}
                className={editable ? "cursor-move" : undefined}
                role={editable ? "button" : undefined}
                aria-label={editable ? `${r.name}. Drag to move, tap to edit.` : undefined}
                onPointerDown={editable ? (e: PointerEvent) => {
                  e.preventDefault();
                  (e.target as Element).setPointerCapture(e.pointerId);
                  onSelect?.(i);
                  const rect = svgRefs.current[floor]?.getBoundingClientRect();
                  if (!rect) return;
                  dragRef.current = { i, px: e.clientX, py: e.clientY, x: r.x, y: r.y,
                    scale: Math.max((W + 2.4) / rect.width, (L + 2.8) / rect.height) };
                } : undefined}
                onPointerMove={editable ? (e: PointerEvent) => {
                  const d = dragRef.current;
                  if (!d || d.i !== i) return;
                  const nx = Math.round((d.x + (e.clientX - d.px) * d.scale) * 4) / 4;
                  const ny = Math.round((d.y + (e.clientY - d.py) * d.scale) * 4) / 4;
                  onMove?.(i, Math.max(-2, nx), Math.max(-2, ny));
                } : undefined}
                onPointerUp={editable ? () => { dragRef.current = null; } : undefined}
                onPointerCancel={editable ? () => { dragRef.current = null; } : undefined}>
                <rect x={r.x} y={r.y} width={r.width} height={r.length}
                  fill={KIND_FILL[r.kind] ?? "var(--surface-3)"}
                  stroke={selected === i ? "var(--text)" : "var(--dim)"} strokeWidth={selected === i ? 0.12 : 0.05} />
                {r.kind === "Bedroom" && (
                  <rect x={r.x + 0.25} y={r.y + 0.25} width={Math.min(1.6, r.width - 0.5)} height={Math.min(2.1, r.length - 0.5)}
                    fill="none" stroke="var(--text)" strokeWidth={0.04} />
                )}
                {r.kind === "Living" && (
                  <rect x={r.x + 0.25} y={r.y + r.length - 1.05} width={Math.min(2.4, r.width - 0.5)} height={0.8}
                    fill="none" stroke="var(--text)" strokeWidth={0.04} />
                )}
                <text x={r.x + r.width / 2} y={r.y + r.length / 2 - 0.12} textAnchor="middle"
                  fill="var(--on-accent)" fontSize={Math.min(0.52, r.width / Math.max(6, r.name.length) * 1.9)} fontWeight="700">
                  {r.name}
                </text>
                <text x={r.x + r.width / 2} y={r.y + r.length / 2 + 0.42} textAnchor="middle"
                  fill="color-mix(in srgb, var(--on-accent) 75%, transparent)" fontSize={0.4} fontFamily="IBM Plex Mono, monospace">
                  {r.width.toFixed(1)} × {r.length.toFixed(1)} m
                </text>
              </g>
            ))}
            <text x={W / 2} y={-0.7} textAnchor="middle" fill="var(--bronze-bright)" fontSize={0.55} fontFamily="IBM Plex Mono, monospace">
              {W.toFixed(1)} m
            </text>
            <text x={-0.7} y={L / 2} textAnchor="middle" fill="var(--bronze-bright)" fontSize={0.55}
              fontFamily="IBM Plex Mono, monospace" transform={`rotate(-90 -0.7 ${L / 2})`}>
              {L.toFixed(1)} m
            </text>
          </svg>
          <figcaption className="mt-1 font-mono text-[11px] tracking-wide text-[var(--dim)]">
            CONCEPTUAL FLOOR PLAN · LEVEL {floor} · NOT TO CONSTRUCTION SCALE · FURNITURE INDICATIVE{editable ? " · DRAG ROOMS TO REARRANGE" : ""}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

function ElevationSvg({ req, label, rear, side }: {
  req: Requirements; label: string; rear?: boolean; side?: boolean;
}) {
  const W = Math.max(6, side ? req.buildingLength : req.buildingWidth);
  const H = req.floors * 3.1 + 1.6;
  const windows = Math.max(2, Math.round(W / 3));
  return (
    <figure>
      <svg viewBox={`-1 -1 ${W + 2} ${H + 2.2}`} className="w-full rounded-md bg-[var(--surface)]" role="img" aria-label={label}>
        <polygon points={`-0.4,1.6 ${W / 2},0 ${W + 0.4},1.6`} fill="var(--dim)" stroke="var(--accent-soft)" strokeWidth={0.08} />
        <rect x={0} y={1.6} width={W} height={H - 1.6} fill="var(--surface-3)" stroke="var(--dim)" strokeWidth={0.08} />
        {Array.from({ length: req.floors }).map((_, f) => (
          <g key={f}>
            {Array.from({ length: windows }).map((__, i) => (
              <rect key={i} x={0.7 + i * ((W - 1.4) / windows)} y={2.1 + f * 3.1}
                width={(W - 1.4) / windows - 0.7} height={1.7} fill="var(--accent)" opacity={0.55} />
            ))}
          </g>
        ))}
        {!rear && <rect x={W / 2 - 0.55} y={H - 2.2} width={1.1} height={2.2} fill="var(--bronze)" />}
        {rear && <rect x={W - 1.8} y={H - 2.2} width={1.0} height={2.2} fill="var(--bronze)" />}
        <line x1={-0.8} y1={H} x2={W + 0.8} y2={H} stroke="var(--faint)" strokeWidth={0.08} />
      </svg>
      <figcaption className="mt-1 font-mono text-[11px] tracking-wide text-[var(--dim)]">
        {label.toUpperCase()} · {req.style.toUpperCase()} · CONCEPTUAL
      </figcaption>
    </figure>
  );
}

function MassingSvg({ req }: { req: Requirements }) {
  const W = Math.max(6, req.buildingWidth), L = Math.max(6, req.buildingLength);
  const H = req.floors * 3.1;
  const s = 9;
  const ox = 130, oy = 150;
  const px = (x: number, y: number, z: number): [number, number] =>
    [ox + (x - y) * s * 0.86, oy + (x + y) * s * 0.5 - z * s];
  const poly = (pts: [number, number][], fill: string) => (
    <polygon points={pts.map((p) => p.join(",")).join(" ")} fill={fill} stroke="var(--accent-soft)" strokeWidth={1} />
  );
  return (
    <figure>
      <svg viewBox="0 0 340 230" className="w-full rounded-md bg-[var(--surface)]" role="img" aria-label="Basic 3D massing visualisation">
        {poly([px(0, 0, 0), px(W, 0, 0), px(W, 0, H), px(0, 0, H)], "var(--accent)")}
        {poly([px(W, 0, 0), px(W, L, 0), px(W, L, H), px(W, 0, H)], "var(--surface-3)")}
        {poly([px(0, 0, H), px(W, 0, H), px(W, L, H), px(0, L, H)], "var(--accent-soft)")}
        {poly([px(-1, -1, H + 0.4), px(W + 1, -1, H + 0.4), px(W / 2, L / 2, H + 2.2)], "var(--dim)")}
        {poly([px(W + 1, -1, H + 0.4), px(W + 1, L + 1, H + 0.4), px(W / 2, L / 2, H + 2.2)], "var(--border-strong)")}
      </svg>
      <figcaption className="mt-1 font-mono text-[11px] tracking-wide text-[var(--dim)]">
        BASIC 3D MASSING · {req.buildingWidth} × {req.buildingLength} M · {req.floors} FLOOR{req.floors === 1 ? "" : "S"}
      </figcaption>
    </figure>
  );
}

function SiteLayoutSvg({ req }: { req: Requirements }) {
  const pw = Math.max(req.plotWidth, req.buildingWidth + 4);
  const pl = Math.max(req.plotLength, req.buildingLength + 8);
  const bx = (pw - req.buildingWidth) / 2;
  const by = 3;
  const coverage = Math.round((req.buildingWidth * req.buildingLength) / (pw * pl) * 100);
  return (
    <figure>
      <svg viewBox={`-1.5 -2 ${pw + 3} ${pl + 4.5}`} className="w-full rounded-md bg-[var(--surface)]" role="img"
        aria-label={`Conceptual site layout: ${req.buildingWidth} by ${req.buildingLength} metre footprint on a ${pw} by ${pl} metre plot`}>
        <rect x={0} y={0} width={pw} height={pl} fill="color-mix(in srgb, var(--success) 18%, var(--surface))" stroke="var(--success)" strokeWidth={0.12} />
        <rect x={bx} y={by} width={req.buildingWidth} height={req.buildingLength}
          fill="var(--surface-3)" stroke="var(--accent-soft)" strokeWidth={0.14} />
        <rect x={bx + req.buildingWidth / 2 - 0.6} y={by + req.buildingLength} width={1.2} height={pl - by - req.buildingLength}
          fill="var(--dim)" opacity={0.8} />
        <text x={pw / 2} y={by + req.buildingLength / 2} textAnchor="middle" fill="var(--text)" fontSize={Math.max(0.9, pw / 16)} fontWeight="bold">
          {req.buildingWidth} × {req.buildingLength} m
        </text>
        <text x={0.4} y={1.4} fill="var(--success)" fontSize={Math.max(0.8, pw / 18)}>
          Plot {pw} × {pl} m · {coverage}% coverage
        </text>
        <text x={pw / 2} y={pl + 1.6} textAnchor="middle" fill="var(--dim)" fontSize={Math.max(0.8, pw / 18)}>
          ACCESS / FRONTAGE — CONFIRM ON SURVEY
        </text>
        <g transform={`translate(${pw - 0.8},${-0.6})`}>
          <polygon points="0,-0.9 0.35,0.5 0,0.15 -0.35,0.5" fill="var(--bronze-bright)" />
          <text x={0.55} y={0.35} fill="var(--bronze-bright)" fontSize={0.9} fontWeight="bold">N?</text>
        </g>
      </svg>
      <figcaption className="mt-1 font-mono text-[11px] tracking-wide text-[var(--dim)]">
        SITE LAYOUT · CONCEPTUAL · SETBACKS, ORIENTATION AND ACCESS TO BE CONFIRMED FROM SURVEY AND LOCAL RULES
        {req.parking ? ` · ${req.parking.toUpperCase()}` : ""}{req.outdoor ? ` · ${req.outdoor.toUpperCase()}` : ""}
      </figcaption>
    </figure>
  );
}

function Programme({ req, rooms }: { req: Requirements; rooms: RoomBox[] }) {
  const total = rooms.reduce((s, r) => s + r.width * r.length, 0);
  const footprint = req.buildingWidth * req.buildingLength * Math.max(1, req.floors);
  const allRows: [string, number][] = [
    ["Parlours / living", req.parlours], ["Dining", req.dining], ["Kitchen", 1],
    ["Study", req.study], ["Bedrooms", req.bedrooms], ["Bathrooms", req.bathrooms],
    ["Guest toilets", req.guestToilets], ["Laundry", req.laundry],
    ["Garage (cars)", req.garageCars],
  ];
  const rows = allRows.filter(([, n]) => n > 0);
  return (
    <div className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3 py-3">
      <p className="text-xs font-semibold text-[var(--accent-soft)]">Structured building programme</p>
      <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        {rows.map(([label, n]) => (
          <li key={label} className="flex justify-between gap-2">
            <span className="text-[var(--dim)]">{label}</span><span className="font-mono font-bold">{n}</span>
          </li>
        ))}
        <li className="flex justify-between gap-2">
          <span className="text-[var(--dim)]">Spaces modelled</span><span className="font-mono font-bold">{rooms.length}</span>
        </li>
      </ul>
      <p className={`mt-2 text-[13px] leading-relaxed ${total > footprint * 1.02 ? "font-semibold text-[var(--warning-text)]" : "text-[var(--dim)]"}`}>
        Modelled area {total.toFixed(0)} m² against {footprint.toFixed(0)} m² of footprint
        ({req.buildingWidth} × {req.buildingLength} m × {req.floors} floor{req.floors === 1 ? "" : "s"}).
        {total > footprint * 1.02
          ? " The programme does not fit this footprint — enlarge the building, add a floor, or trim rooms before anyone prices it."
          : " Circulation, walls and structure still have to come out of this — a professional layout will differ."}
      </p>
    </div>
  );
}

function MissingInfo({ req, set, placePicked }: {
  req: Requirements;
  set: <K extends keyof Requirements>(k: K, v: Requirements[K]) => void;
  placePicked: boolean;
}) {
  const questions: { q: string; done: boolean; field?: ReactNode }[] = [
    { q: "Exact place — country, coordinates and timezone drive regulations, weather and costs",
      done: placePicked },
    { q: "Plot size and shape, and the setbacks the local authority requires",
      done: req.plotWidth > 0 && req.plotLength > 0,
      field: (
        <span className="flex gap-1.5">
          <input aria-label="Plot width metres (question)" type="number" value={req.plotWidth}
            onChange={(e) => set("plotWidth", Number(e.target.value) || 0)} className={`${inputCls} w-24`} />
          <input aria-label="Plot length metres (question)" type="number" value={req.plotLength}
            onChange={(e) => set("plotLength", Number(e.target.value) || 0)} className={`${inputCls} w-24`} />
        </span>
      ) },
    { q: "Who lives or works here, and how many people?", done: Boolean(req.occupancy.trim()),
      field: <input aria-label="Occupancy" value={req.occupancy} onChange={(e) => set("occupancy", e.target.value)}
        placeholder="e.g. Family of six, elderly parent" className={inputCls} /> },
    { q: "Budget, and in which currency?", done: req.budget > 0,
      field: <input aria-label="Budget (question)" type="number" value={req.budget || ""}
        onChange={(e) => set("budget", Number(e.target.value) || 0)} placeholder="Amount" className={inputCls} /> },
    { q: "Accessibility needs — step-free entry, wide doors, ground-floor bedroom?",
      done: Boolean(req.accessibility.trim()),
      field: <input aria-label="Accessibility (question)" value={req.accessibility}
        onChange={(e) => set("accessibility", e.target.value)} placeholder="None / describe" className={inputCls} /> },
    { q: "Soil, slope, flooding, drainage or other site constraints you know of",
      done: Boolean(req.siteConstraints.trim()),
      field: <input aria-label="Site constraints" value={req.siteConstraints}
        onChange={(e) => set("siteConstraints", e.target.value)} placeholder="Unknown — needs a site visit" className={inputCls} /> },
    { q: "Water, power, sewer/septic and road access at the plot",
      done: Boolean(req.outdoor.trim()) && Boolean(req.parking.trim()) },
    { q: "Timeline — when must this be designed, approved and built?",
      done: Boolean(req.timeline.trim()),
      field: <input aria-label="Timeline" value={req.timeline} onChange={(e) => set("timeline", e.target.value)}
        placeholder="e.g. Start on site next dry season" className={inputCls} /> },
  ];
  const open = questions.filter((x) => !x.done).length;
  return (
    <div className="rounded-md border border-[color-mix(in_srgb,var(--bronze)_35%,transparent)] bg-[var(--bronze)]/[0.05] px-3 py-3">
      <p className="text-xs font-semibold text-[var(--bronze-bright)]">
        MISSING INFORMATION · {open} OPEN
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
        A concept can start without these; a professional design cannot. Answer what you know —
        the rest stays honestly open for the architect, engineer and local authority.
      </p>
      <ul className="mt-2 space-y-2.5">
        {questions.map((item) => (
          <li key={item.q}>
            <p className="text-sm">
              <span aria-hidden className={item.done ? "text-[var(--success)]" : "text-[var(--warning-text)]"}>{item.done ? "✓ " : "? "}</span>
              {item.q}
            </p>
            {!item.done && item.field && <div className="mt-1">{item.field}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RoomEditor({ rooms, selected, floors, edited, onChange, onSelect, onReset }: {
  rooms: RoomBox[]; selected: number | null; floors: number; edited: boolean;
  onChange: (rooms: RoomBox[]) => void; onSelect: (i: number | null) => void; onReset: () => void;
}) {
  const room = selected != null ? rooms[selected] : undefined;
  const patch = (p: Partial<RoomBox>) => {
    if (selected == null) return;
    onChange(rooms.map((r, i) => (i === selected ? { ...r, ...p } : r)));
  };
  return (
    <div className="mt-3 rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">
          EDIT THE CONCEPT{edited ? " · EDITED BY YOU" : ""}
        </p>
        <span className="flex-1" />
        <button type="button" className={ghostBtn} onClick={() => {
          onChange([...rooms, { name: "New room", kind: "Other", width: 3, length: 3, x: 0.3, y: 0.3, floor: 0 }]);
          onSelect(rooms.length);
        }}>+ Add room</button>
        {edited && <button type="button" className={ghostBtn} onClick={onReset}>Reset to generated layout</button>}
      </div>
      {room ? (
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Field label="Room name"><input value={room.name} aria-label="Room name"
            onChange={(e) => patch({ name: e.target.value })} className={inputCls} /></Field>
          <Field label="Kind">
            <select value={room.kind} aria-label="Room kind" onChange={(e) => patch({ kind: e.target.value })} className={inputCls}>
              {Object.keys(KIND_FILL).map((k) => <option key={k}>{k}</option>)}
            </select>
          </Field>
          <Field label="Floor">
            <select value={room.floor} aria-label="Room floor" onChange={(e) => patch({ floor: Number(e.target.value) })} className={inputCls}>
              {Array.from({ length: Math.max(1, floors) }, (_, f) => <option key={f} value={f}>Level {f}</option>)}
            </select>
          </Field>
          <Field label="Width m"><input type="number" step="0.1" value={room.width} aria-label="Room width metres"
            onChange={(e) => patch({ width: Math.max(0.6, Number(e.target.value) || 0.6) })} className={inputCls} /></Field>
          <Field label="Length m"><input type="number" step="0.1" value={room.length} aria-label="Room length metres"
            onChange={(e) => patch({ length: Math.max(0.6, Number(e.target.value) || 0.6) })} className={inputCls} /></Field>
          <div className="flex items-end">
            <button type="button" onClick={() => {
              onChange(rooms.filter((_, i) => i !== selected));
              onSelect(null);
            }} className="min-h-11 rounded-md border border-[color-mix(in_srgb,var(--danger)_45%,transparent)]/50 px-3 text-sm font-semibold text-[var(--danger-soft)]">
              Remove room
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-1.5 text-sm text-[var(--dim)]">
          Drag any room on the plan, or tap one to rename, resize, move it between floors or remove it.
          Your edits are what gets saved, downloaded and turned into a project — the generator never overwrites them silently.
        </p>
      )}
    </div>
  );
}

function SectionSvg({ req, rooms }: { req: Requirements; rooms: RoomBox[] }) {
  const W = Math.max(6, req.buildingWidth);
  const H = req.floors * 3.1 + 1.6;
  const ground = rooms.filter((r) => r.floor === 0).slice(0, 5);
  return (
    <figure>
      <svg viewBox={`-1 -1 ${W + 2} ${H + 2.2}`} className="w-full rounded-md bg-[var(--surface)]" role="img" aria-label="Conceptual section A-A">
        <polygon points={`-0.4,1.6 ${W / 2},0 ${W + 0.4},1.6`} fill="none" stroke="var(--accent-soft)" strokeWidth={0.09} />
        <rect x={0} y={1.6} width={W} height={H - 1.6} fill="none" stroke="var(--dim)" strokeWidth={0.09} />
        {Array.from({ length: req.floors }).map((_, f) => (
          <line key={f} x1={0} y1={H - f * 3.1} x2={W} y2={H - f * 3.1} stroke="var(--faint)" strokeWidth={0.07} />
        ))}
        {ground.map((r, i) => (
          <g key={i}>
            <line x1={r.x} y1={1.6} x2={r.x} y2={H} stroke="var(--dim)" strokeWidth={0.05} strokeDasharray="0.25 0.2" />
            <text x={r.x + r.width / 2} y={H - 0.35} textAnchor="middle" fill="var(--dim)" fontSize={0.42}>
              {r.name.length > 12 ? `${r.name.slice(0, 11)}…` : r.name}
            </text>
          </g>
        ))}
        <line x1={-0.8} y1={H} x2={W + 0.8} y2={H} stroke="var(--faint)" strokeWidth={0.08} />
        <text x={W + 0.7} y={H - 1.4} fill="var(--bronze-bright)" fontSize={0.45} fontFamily="IBM Plex Mono, monospace"
          transform={`rotate(-90 ${W + 0.7} ${H - 1.4})`}>3.1 m floor-to-floor assumed</text>
      </svg>
      <figcaption className="mt-1 font-mono text-[11px] tracking-wide text-[var(--dim)]">
        SECTION A–A · CONCEPTUAL · STRUCTURE BY QUALIFIED ENGINEER
      </figcaption>
    </figure>
  );
}

function Schedules({ rooms, req }: { rooms: RoomBox[]; req: Requirements }) {
  const doors = rooms.length + 1;
  const windows = Math.max(rooms.length, req.bedrooms * 2 + 4);
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-3">
      <div>
        <h3 className="text-xs font-semibold text-[var(--accent-soft)]">Room schedule</h3>
        <ul className="mt-1.5 space-y-1 text-[13px] text-[var(--dim)]">
          {rooms.map((r, i) => (
            <li key={i} className="flex justify-between gap-2">
              <span>{r.name}{req.floors > 1 ? ` · L${r.floor}` : ""}</span>
              <span className="font-mono text-[var(--dim)]">{(r.width * r.length).toFixed(1)} m²</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="text-xs font-semibold text-[var(--accent-soft)]">Door & window schedule</h3>
        <ul className="mt-1.5 space-y-1 text-[13px] text-[var(--dim)]">
          <li className="flex justify-between"><span>Doors (concept count)</span><span className="font-mono text-[var(--dim)]">{doors} no.</span></li>
          <li className="flex justify-between"><span>Windows (concept count)</span><span className="font-mono text-[var(--dim)]">{windows} no.</span></li>
          <li className="text-[13px] leading-relaxed text-[var(--dim)]">Sizes, fire ratings and hardware are set during professional design development.</li>
        </ul>
      </div>
      <div>
        <h3 className="text-xs font-semibold text-[var(--accent-soft)]">Material suggestions</h3>
        <ul className="mt-1.5 space-y-1 text-[13px] leading-snug text-[var(--dim)]">
          <li>Structure & walls — specified by the structural engineer for the location</li>
          <li>Roofing, glazing & finishes — selected against local climate and budget</li>
          <li>Preliminary quantities price from recorded market prices in Market Intelligence</li>
        </ul>
      </div>
    </div>
  );
}

function downloadPack(
  title: string, description: string, req: Requirements, rooms: RoomBox[],
  status: string, revision: number,
) {
  const pdf = new PdfBuilder(true);
  const statusLabel = (STATUS_LABEL[status] ?? status) ?? status;
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const block = (drawing: string, sheetTitle: string) => pdf.titleBlock([
    ["Project", title], ["Drawing", `${drawing} — ${sheetTitle}`],
    ["Revision", `R${revision}`], ["Date", date],
    ["Scale", "Concept — not to construction scale"], ["Status", statusLabel],
  ], statusLabel);

  // Cover / concept report
  pdf.frame();
  pdf.text(56, 84, "ARCHSPHERE", 13, true, 0.35);
  pdf.text(56, 126, title.slice(0, 58), 26, true, 0.08);
  pdf.text(56, 152, `Concept design pack · ${statusLabel} · Revision ${revision} · ${date}`, 12, false, 0.35);
  let y = pdf.paragraph(56, 190, description, 104, 11.5, 17, 0.2);
  y = pdf.paragraph(56, y + 12,
    `Requirements: ${req.buildingType}; ${req.bedrooms} bedrooms; ${req.bathrooms} bathrooms; ` +
    `footprint ${req.buildingWidth} x ${req.buildingLength} m; plot ${req.plotWidth} x ${req.plotLength} m; ` +
    `${req.floors} floor(s); style ${req.style}; parking: ${req.parking || "not specified"}; ` +
    `outdoor: ${req.outdoor || "not specified"}; accessibility: ${req.accessibility || "standard"}; ` +
    `location: ${req.location || "to be recorded"}.`,
    104, 11, 16, 0.25);
  y = pdf.paragraph(56, y + 12,
    `Structured programme: ${req.parlours} parlour(s), ${req.dining ? "dining, " : ""}kitchen, ` +
    `${req.study ? "study, " : ""}${req.bedrooms} bedroom(s), ${req.bathrooms} bathroom(s), ` +
    `${req.guestToilets} guest toilet(s)${req.laundry ? ", laundry" : ""}` +
    `${req.garageCars ? `, ${req.garageCars}-car garage` : ""}. ` +
    `Occupancy: ${req.occupancy || "not recorded"}. Site constraints: ${req.siteConstraints || "not recorded — needs a site visit"}. ` +
    `Timeline: ${req.timeline || "not recorded"}. Anything not recorded here is missing information for the ` +
    "professional design team, not an assumption this pack has made for you.",
    104, 11, 16, 0.25);
  y = pdf.paragraph(56, y + 10,
    "Legend: deep teal = living/parlour, grey = bedroom, teal = bathroom, bronze = kitchen, " +
    "grey = circulation/garage, green = study/other. Furniture is indicative only.",
    104, 10.5, 15, 0.3);
  y = pdf.paragraph(56, y + 14,
    "IMPORTANT: This is a conceptual design proposal generated from the requirements above. It is not " +
    "construction documentation, not a permit set, and not professional approval. Structural, electrical, " +
    "mechanical and other specialist drawings must be designed, checked and approved by appropriately " +
    "qualified professionals for the project location before construction. Regulations and compliance " +
    "must be verified with the local authority.",
    104, 10.5, 15, 0.35);
  block("A-000", "Concept report");

  // Floor plans
  const floors = [...new Set(rooms.map((r) => r.floor))].sort();
  for (const floor of floors) {
    pdf.newPage(true).frame();
    pdf.text(48, 58, `Conceptual floor plan — level ${floor}`, 16, true, 0.1);
    const W = Math.max(6, req.buildingWidth), L = Math.max(6, req.buildingLength);
    const scale = Math.min(560 / W, 380 / L);
    const ox = 70, oy = 92;
    pdf.rect(ox, oy, W * scale, L * scale, 1.6, 0.1);
    for (const r of rooms.filter((x) => x.floor === floor)) {
      pdf.rect(ox + r.x * scale, oy + r.y * scale, r.width * scale, r.length * scale, 0.8, 0.3, 0.94);
      pdf.text(ox + (r.x + r.width / 2) * scale - r.name.length * 2.4, oy + (r.y + r.length / 2) * scale,
        r.name, 8.5, true, 0.12);
      pdf.text(ox + (r.x + r.width / 2) * scale - 24, oy + (r.y + r.length / 2) * scale + 13,
        `${r.width.toFixed(1)} x ${r.length.toFixed(1)} m`, 7.5, false, 0.4);
    }
    pdf.text(ox, oy + L * scale + 24, `Overall ${W.toFixed(1)} m x ${L.toFixed(1)} m · dimensions approximate · furniture indicative`, 9, false, 0.4);
    block(`A-10${floor + 1}`, `Floor plan level ${floor}`);
  }

  // Elevations + section
  pdf.newPage(true).frame();
  pdf.text(48, 58, "Elevations & section (conceptual)", 16, true, 0.1);
  const elevations: [string, number][] = [
    ["Front elevation", req.buildingWidth], ["Side elevation", req.buildingLength],
    ["Rear elevation", req.buildingWidth],
  ];
  elevations.forEach(([label, w], i) => {
    const ox = 56 + i * 255, oy = 150, scale = 200 / Math.max(w, 8);
    const hgt = (req.floors * 3.1 + 1.6) * scale * 1.6;
    pdf.text(ox, 104, label, 11, true, 0.15);
    pdf.line(ox - 8, oy + hgt, ox + w * scale + 8, oy + hgt, 0.8, 0.4);
    pdf.rect(ox, oy + 26, w * scale, hgt - 26, 1.1, 0.15, 0.95);
    pdf.line(ox - 8, oy + 26, ox + (w * scale) / 2, oy - 12, 1.1, 0.15);
    pdf.line(ox + (w * scale) / 2, oy - 12, ox + w * scale + 8, oy + 26, 1.1, 0.15);
    const wins = Math.max(2, Math.round(w / 3));
    for (let f = 0; f < req.floors; f++)
      for (let k = 0; k < wins; k++)
        pdf.rect(ox + 12 + k * ((w * scale - 24) / wins), oy + 44 + f * 52,
          (w * scale - 24) / wins - 14, 34, 0.6, 0.35, 0.82);
    pdf.rect(ox + (w * scale) / 2 - 11, oy + hgt - 46, 22, 46, 0.8, 0.2, 0.75);
  });
  pdf.text(56, 430, "Section A-A (conceptual)", 11, true, 0.15);
  pdf.rect(56, 448, 420, req.floors * 34, 1, 0.15, 0.96);
  for (let f = 1; f < req.floors; f++) pdf.line(56, 448 + f * 34, 476, 448 + f * 34, 0.7, 0.4);
  pdf.line(48, 448, 266, 420, 1, 0.15);
  pdf.line(266, 420, 484, 448, 1, 0.15);
  pdf.text(500, 470, `Floor-to-floor assumed 3.1 m. Structure, stairs,`, 9.5, false, 0.35);
  pdf.text(500, 486, `services and fire strategy by qualified professionals.`, 9.5, false, 0.35);
  block("A-201", "Elevations & section");

  // Site layout + schedules
  pdf.newPage(true).frame();
  pdf.text(48, 58, "Site layout & schedules (conceptual)", 16, true, 0.1);
  const pw = Math.max(req.plotWidth, req.buildingWidth + 4);
  const pl = Math.max(req.plotLength, req.buildingLength + 8);
  const sScale = Math.min(330 / pw, 360 / pl);
  pdf.rect(60, 92, pw * sScale, pl * sScale, 1.2, 0.2, 0.97);
  pdf.rect(60 + ((pw - req.buildingWidth) / 2) * sScale, 92 + 3 * sScale,
    req.buildingWidth * sScale, req.buildingLength * sScale, 1.2, 0.1, 0.85);
  pdf.text(66, 112, `Plot ${pw} x ${pl} m`, 9, true, 0.2);
  pdf.text(66, 92 + pl * sScale - 12, `${req.parking || "Parking to be confirmed"} · ${req.outdoor || "Outdoor space to be confirmed"}`, 8.5, false, 0.35);
  let sy = 104;
  pdf.text(440, sy, "Room schedule", 12, true, 0.1); sy += 20;
  for (const r of rooms) {
    pdf.text(440, sy, `${r.name}${req.floors > 1 ? ` (L${r.floor})` : ""}`, 9.5, false, 0.2);
    pdf.text(700, sy, `${r.width.toFixed(1)} x ${r.length.toFixed(1)} m · ${(r.width * r.length).toFixed(1)} m2`, 9, false, 0.35);
    sy += 15;
  }
  sy += 10;
  pdf.text(440, sy, "Door & window schedule", 12, true, 0.1); sy += 20;
  sy = pdf.paragraph(440, sy,
    "Openings are not modelled at concept stage, so no door or window counts are stated here. " +
    "Place real doors and windows on the Studio plan once this becomes a project and the schedules " +
    "will measure them from the model.",
    58, 9.5, 14, 0.3); sy += 10;
  pdf.text(440, sy, "Preliminary quantity note", 12, true, 0.1); sy += 20;
  sy = pdf.paragraph(440, sy,
    `Modelled floor area ${rooms.reduce((s, r) => s + r.width * r.length, 0).toFixed(0)} m2. ` +
    "Quantities and costs are produced in the project workspace from the Studio model, priced from " +
    "recorded quotations and market intelligence — never from this concept sheet alone.",
    58, 9.5, 14, 0.3);
  block("A-301", "Site layout & schedules");

  pdf.download(`${title.replace(/[^\w-]+/g, "-").toLowerCase()}-concept-pack-r${revision}.pdf`);
}
