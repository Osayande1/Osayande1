/**
 * Master Directive Phase 6 — Intelligence and Ecosystem Integration.
 *
 * Deterministic, record-based intelligence for Studio:
 *  - design alternatives generated as parametric variants of the brief /
 *    current model and evaluated against brief, budget, light and cost,
 *    with sources and confidence shown for every figure;
 *  - a design-validation checklist with professional review gates.
 *
 * Rules held throughout: no invented building regulations, engineering
 * calculations, product specifications or live material prices. Cost is
 * estimated only from a recorded rate basis (the priced BOQ's own
 * cost-per-m², or a build-cost-per-m² recorded on the site analysis);
 * with neither on record an alternative is shown unpriced, never as a
 * quotation. Nothing here modifies the model, an approved budget or an
 * issued drawing — alternatives are proposals a named person decides on.
 */
import { z } from "./vercel-shim.js";

export const altFocus = z.enum(["balanced", "budget", "light", "brief"]);
export type AltFocus = z.infer<typeof altFocus>;

export const alternativeShape = z.object({
  key: z.string(), name: z.string(), idea: z.string(),
  form: z.string(), style: z.string(), arrangement: z.string(),
  roof: z.string(), windows: z.string(), elevations: z.string(),
  finishes: z.string(),
  estGfa: z.number().nullable(), estFootprint: z.number().nullable(),
  coveragePct: z.number().nullable(), envelopeFit: z.boolean().nullable(),
  glazedArea: z.number().nullable(),
  costEstimate: z.number().nullable(), budgetDelta: z.number().nullable(),
  scores: z.object({
    brief: z.number().nullable(), light: z.number().nullable(),
    cost: z.number().nullable(), total: z.number(),
  }),
  confidence: z.enum(["high", "medium", "low"]),
  sources: z.array(z.string()), assumptions: z.array(z.string()),
  tradeoffs: z.array(z.string()), gates: z.array(z.string()),
});
export type DesignAlternative = z.infer<typeof alternativeShape>;

export const studioGateShape = z.object({
  id: z.string(), label: z.string(),
  state: z.enum(["pass", "attention", "blocked", "not_started"]),
  detail: z.string(), ownerRole: z.string(), tab: z.string(),
  /** Plain one-line next step, shown only on a blocked gate. */
  nextStep: z.string().optional(),
});
export type StudioGate = z.infer<typeof studioGateShape>;

type RoomLike = {
  name: string; kind: string; floor: number;
  width: number; length: number; x: number; y: number; finish: string;
};
type ElementLike = {
  elementType: string; material: string;
  widthM: number | null; heightM: number | null;
};
type BoqLike = {
  quantity: number; rate: number; source: string;
  sourceDate: string | null; confidence: string;
};
type SiteLike = {
  plotLength: number | null; plotWidth: number | null;
  setbackFront: number | null; setbackSide: number | null;
  setbackRear: number | null; maxCoveragePct: number | null;
  orientation: string; buildCostPerM2: number | null;
  sourceName: string; sourceDate: string | null; confidence: string;
} | null;
type RequirementsLike = {
  bedrooms: number | null; bathrooms: number | null;
  livingRooms: number | null; floors: number | null;
  style: string; budget: number | null; outdoor: string;
} | null;

export type AlternativesInput = {
  currency: string;
  projectBudget: number | null;
  projectFloors: number | null;
  requirements: RequirementsLike;
  rooms: RoomLike[];
  elements: ElementLike[];
  site: SiteLike;
  boq: BoqLike[];
  boqTotal: number;
  today: string;
};

const clamp100 = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const round1 = (n: number) => Math.round(n * 10) / 10;

type Strategy = {
  key: string; name: string; idea: string;
  gfaScale: number; footprintScale: number; glazingScale: number;
  depthFactor: number; circulationNote: string;
  form: string; arrangement: string; roof: string; windows: string;
  elevations: string; finishes: string; tradeoffs: string[];
};

/**
 * Eight parametric directions — beyond the three hand-written concepts a
 * client usually chooses between. Each scales the recorded model/brief;
 * none of them is a finished design, a permit set or a price.
 */
const STRATEGIES: Strategy[] = [
  {
    key: "compact-core", name: "Compact core",
    idea: "Tight rooms around a small core. The cheapest square metre, and the most garden left over.",
    gfaScale: 0.9, footprintScale: 0.88, glazingScale: 0.9, depthFactor: 0.95,
    circulationNote: "Circulation kept to a small core — less area to build, heat and clean.",
    form: "Compact rectangular plate, rooms grouped around a central core",
    arrangement: "Living spaces and kitchen share one open zone; bedrooms stacked above wet rooms",
    roof: "Simple pitched or flat roof with short spans (form to be confirmed by the designer)",
    windows: "Standard recorded window sizes, concentrated on living rooms",
    elevations: "Plain elevations, one material family, minimal projections",
    finishes: "Recorded finishes carried over; fewer special finishes",
    tradeoffs: ["Smallest rooms — check furniture layouts before committing", "Least spare space for guests or future change"],
  },
  {
    key: "balanced", name: "Balanced family",
    idea: "The current model, tidied: room sizes as recorded, circulation trimmed, windows where they earn their keep.",
    gfaScale: 1, footprintScale: 1, glazingScale: 1, depthFactor: 1,
    circulationNote: "Circulation as modelled — the baseline every other alternative is measured against.",
    form: "As modelled — the recorded footprint and massing",
    arrangement: "As modelled, with wet rooms kept near the core",
    roof: "Roof as recorded on the model",
    windows: "Windows as recorded on the model",
    elevations: "Elevations as drawn from the current model",
    finishes: "Finishes as recorded room by room",
    tradeoffs: ["No area saving — cost follows the current BOQ", "Any weakness in the current plan stays unless edited"],
  },
  {
    key: "daylight-first", name: "Daylight first",
    idea: "More glass to the garden and principal rooms, shallower plan depth — light and air before extra area.",
    gfaScale: 0.98, footprintScale: 1.02, glazingScale: 1.45, depthFactor: 0.82,
    circulationNote: "Shallower plate so more habitable rooms touch an outside wall.",
    form: "Shallow plate with principal rooms on the garden face",
    arrangement: "Living, dining and principal bedroom face the garden; services on the shaded side",
    roof: "Roof overhangs sized for shade (designer to confirm for the recorded orientation)",
    windows: "Larger glazed areas to principal rooms; smaller, higher windows to bathrooms and store",
    elevations: "Glazed garden elevation, quieter street elevation",
    finishes: "Light internal finishes to bounce daylight (specification to be recorded)",
    tradeoffs: ["More glass costs more per m² and needs shading/thermal review", "Privacy and security of large openings must be designed, not assumed"],
  },
  {
    key: "budget-first", name: "Budget first",
    idea: "Area, spans and window count all pulled back to protect the budget — the brief kept, the extras questioned.",
    gfaScale: 0.84, footprintScale: 0.85, glazingScale: 0.8, depthFactor: 1,
    circulationNote: "Corridors shortened or removed; rooms share circulation where the brief allows.",
    form: "Simple rectangular plate, short structural spans",
    arrangement: "Wet rooms stacked in one zone to shorten drainage and water runs",
    roof: "Simplest roof form the designer can detail well",
    windows: "Fewer, standard-sized windows repeated — one size bought many times",
    elevations: "One wall material, repeated details",
    finishes: "Durable standard finishes; special finishes only where the client values them",
    tradeoffs: ["Tightest fit to the brief — room sizes must be checked against furniture", "Cutting area now can cost more to extend later"],
  },
  {
    key: "courtyard", name: "Courtyard",
    idea: "Rooms around a private court: light and ventilation from inside the plot, privacy from the street.",
    gfaScale: 1.02, footprintScale: 1.12, glazingScale: 1.25, depthFactor: 0.7,
    circulationNote: "Gallery or veranda around the court doubles as circulation and outdoor room.",
    form: "Wings around an internal courtyard",
    arrangement: "Living wing and bedroom wing separated by the court; kitchen opens to it",
    roof: "Roofs slope away from the court; drainage designed, not assumed",
    windows: "Principal windows face the court; street face stays private",
    elevations: "Quiet street elevation, open courtyard elevations",
    finishes: "Court paving and planting as recorded outdoor scope",
    tradeoffs: ["Bigger footprint for the same rooms — coverage cap must be checked", "Court drainage, shading and overlooking need design attention"],
  },
  {
    key: "narrow-deep", name: "Narrow & deep",
    idea: "A slim plate running deep into the plot, so more rooms touch an outside wall and catch light and air.",
    gfaScale: 0.97, footprintScale: 0.95, glazingScale: 1.1, depthFactor: 0.78,
    circulationNote: "Rooms in a line off a short hall — little wasted corridor.",
    form: "Narrow, deep plate along one side of the plot",
    arrangement: "Living at the garden end, bedrooms along the side, services in the middle",
    roof: "Single pitched roof, ridge along the depth of the plot",
    windows: "Side windows to every habitable room; end glazing to living space",
    elevations: "Long side elevation carries the rhythm of the rooms",
    finishes: "Recorded finishes carried over",
    tradeoffs: ["Long internal runs for services", "Side windows depend on the neighbour/setback position — verify on site"],
  },
  {
    key: "wide-frontage", name: "Wide frontage",
    idea: "Spreads across the full envelope for street presence and short internal runs.",
    gfaScale: 1.03, footprintScale: 1.08, glazingScale: 1.05, depthFactor: 0.9,
    circulationNote: "Short hall, rooms directly off it — efficient but wide.",
    form: "Wide, shallow plate across the buildable envelope",
    arrangement: "Entrance hall in the middle, living one side, bedrooms the other",
    roof: "Wide pitched roof with a strong street presence",
    windows: "Even window rhythm across the front elevation",
    elevations: "Formal front elevation; garden elevation freer",
    finishes: "Front-elevation material upgrade only where recorded",
    tradeoffs: ["Uses most of the envelope — setbacks and coverage leave little slack", "Longer roof and foundation runs per room"],
  },
  {
    key: "generous", name: "Generous family",
    idea: "Rooms sized for furniture, guests and the next ten years rather than minimums. Watch the coverage cap and the budget.",
    gfaScale: 1.14, footprintScale: 1.1, glazingScale: 1.15, depthFactor: 1.05,
    circulationNote: "Family landing and wider halls — circulation as living space, paid for in area.",
    form: "Larger plate, principal rooms given full furniture layouts",
    arrangement: "Guest space and study kept as separate rooms, not borrowed corners",
    roof: "Roof form as recorded, spans re-checked for the larger plate",
    windows: "Larger windows to principal rooms, standard elsewhere",
    elevations: "Recorded elevation language at a larger scale",
    finishes: "Recorded finishes, more area of each",
    tradeoffs: ["Highest cost and coverage — budget fit is the deciding check", "More area to maintain, cool and clean for the life of the building"],
  },
];

const FOCUS_WEIGHTS: Record<AltFocus, { brief: number; light: number; cost: number }> = {
  balanced: { brief: 0.4, light: 0.3, cost: 0.3 },
  budget: { brief: 0.25, light: 0.1, cost: 0.65 },
  light: { brief: 0.25, light: 0.6, cost: 0.15 },
  brief: { brief: 0.65, light: 0.2, cost: 0.15 },
};

/**
 * Generate and evaluate the alternatives from the record alone.
 * Every number names its source; every gap lowers confidence instead of
 * being filled with an invented figure.
 */
export function evaluateAlternatives(
  input: AlternativesInput, focus: AltFocus,
): { alternatives: DesignAlternative[]; basis: string[] } {
  const { rooms, elements, site, requirements: req, boq } = input;
  const gfa = rooms.reduce((s, r) => s + r.width * r.length, 0);
  const footprint = rooms.filter((r) => r.floor === 0)
    .reduce((s, r) => s + r.width * r.length, 0);
  const floorsModelled = rooms.length ? Math.max(...rooms.map((r) => r.floor)) + 1 : 0;
  const windows = elements.filter((e) => /window/i.test(e.elementType));
  const glazed = windows.reduce(
    (s, w) => s + (w.widthM ?? 0) * (w.heightM ?? 0), 0);
  const habitable = rooms.filter((r) =>
    /living|bedroom|kitchen|dining|office|study/i.test(`${r.kind} ${r.name}`));
  const litShare = (() => {
    if (!habitable.length) return null;
    const lit = habitable.filter((r) => {
      const fr = rooms.filter((x) => x.floor === r.floor);
      const minX = Math.min(...fr.map((x) => x.x));
      const maxX = Math.max(...fr.map((x) => x.x + x.width));
      const minY = Math.min(...fr.map((x) => x.y));
      const maxY = Math.max(...fr.map((x) => x.y + x.length));
      return r.x <= minX + 0.1 || r.x + r.width >= maxX - 0.1 ||
        r.y <= minY + 0.1 || r.y + r.length >= maxY - 0.1;
    }).length;
    return lit / habitable.length;
  })();

  const plotArea = site?.plotLength && site?.plotWidth
    ? site.plotLength * site.plotWidth : null;
  const envelopeArea = site?.plotLength && site?.plotWidth
    ? Math.max(0, site.plotWidth - (site.setbackSide ?? 0) * 2) *
      Math.max(0, site.plotLength - (site.setbackFront ?? 0) - (site.setbackRear ?? 0))
    : null;
  const coverageCapArea = plotArea && site?.maxCoveragePct
    ? (plotArea * site.maxCoveragePct) / 100 : null;
  const footprintCap = [envelopeArea, coverageCapArea]
    .filter((n): n is number => n != null && n > 0);
  const maxFootprint = footprintCap.length ? Math.min(...footprintCap) : null;

  const priced = boq.filter((b) => b.rate > 0);
  const sourced = priced.filter((b) => b.source.trim());
  const budget = req?.budget ?? input.projectBudget;
  /* Cost basis: recorded rates only, in a stated order of preference. */
  let costPerM2: number | null = null;
  let costBasis = "";
  if (gfa > 0 && priced.length && input.boqTotal > 0) {
    costPerM2 = input.boqTotal / gfa;
    costBasis = `Priced BOQ total ÷ modelled area (${priced.length} priced line${priced.length === 1 ? "" : "s"}, ${sourced.length} with a recorded source)`;
  } else if (site?.buildCostPerM2) {
    costPerM2 = site.buildCostPerM2;
    costBasis = `Build cost per m² recorded on the site analysis${site.sourceName ? ` (source: ${site.sourceName}${site.sourceDate ? `, ${site.sourceDate}` : ""})` : " (no source recorded)"}`;
  }

  const basis: string[] = [
    rooms.length
      ? `Model on record: ${rooms.length} spaces, ${round1(gfa)} m² modelled area, footprint ${round1(footprint)} m² over ${floorsModelled} level${floorsModelled === 1 ? "" : "s"}.`
      : "No model yet — alternatives keep the brief's room counts but cannot be measured until spaces are modelled in Studio.",
    req
      ? `Brief on record: ${[req.bedrooms != null ? `${req.bedrooms} bedrooms` : "", req.bathrooms != null ? `${req.bathrooms} bathrooms` : "", req.floors != null ? `${req.floors} floors` : "", req.style ? `${req.style} style` : ""].filter(Boolean).join(", ") || "requirements saved without room counts"}.`
      : "No structured requirements saved yet — save the brief in the workflow panel so alternatives can be scored against it.",
    site
      ? `Site on record: ${site.plotWidth ?? "—"} × ${site.plotLength ?? "—"} m plot${site.orientation ? `, orientation ${site.orientation}` : ""}${site.maxCoveragePct ? `, ${site.maxCoveragePct}% coverage cap` : ""} (confidence ${site.confidence}${site.sourceName ? `, source ${site.sourceName}` : ", no source recorded"}).`
      : "No site analysis on record — envelope, coverage and orientation cannot be checked.",
    costPerM2 != null
      ? `Cost basis: ${costBasis}. Estimates scale that recorded basis by area — they are comparisons, not quotations.`
      : "No recorded cost basis (no priced BOQ and no site build-cost-per-m²) — alternatives are shown unpriced. ARCHSPHERE will not invent a rate.",
    budget != null
      ? `Budget on record: ${input.currency} ${Math.round(budget).toLocaleString("en-US")}${req?.budget != null ? " (client's stated budget in Requirements)" : " (project budget)"}.`
      : "No budget on record — budget fit cannot be scored.",
    windows.length
      ? `Windows on record: ${windows.length} elements, about ${round1(glazed)} m² of glazing as sized.`
      : "No window elements recorded — light scores use plan depth only and stay low-confidence.",
  ];

  const confidence: DesignAlternative["confidence"] =
    rooms.length && req && site && costPerM2 != null && sourced.length >= Math.max(1, priced.length / 2)
      ? "high"
      : rooms.length && (req || site)
        ? "medium"
        : "low";

  const weights = FOCUS_WEIGHTS[focus];
  const alternatives = STRATEGIES.map((st) => {
    const estGfa = gfa > 0 ? round1(gfa * st.gfaScale) : null;
    const estFootprint = footprint > 0 ? round1(footprint * st.footprintScale) : null;
    const coveragePct = estFootprint != null && plotArea
      ? round1((estFootprint / plotArea) * 100) : null;
    const envelopeFit = estFootprint != null && maxFootprint != null
      ? estFootprint <= maxFootprint + 0.01 : null;
    const glazedArea = windows.length ? round1(glazed * st.glazingScale) : null;
    const costEstimate = estGfa != null && costPerM2 != null
      ? Math.round(estGfa * costPerM2) : null;
    const budgetDelta = costEstimate != null && budget != null
      ? budget - costEstimate : null;

    /* Brief score: room counts are preserved by every strategy; what
       moves is area per room, floors and envelope fit. */
    let briefScore: number | null = null;
    if (req || rooms.length) {
      let score = 78;
      if (req?.floors != null && floorsModelled && req.floors !== floorsModelled) score -= 12;
      if (st.gfaScale >= 0.97 && st.gfaScale <= 1.05) score += 10;
      if (st.gfaScale < 0.9) score -= 8;
      if (st.gfaScale > 1.1) score += 4;
      if (envelopeFit === false) score -= 25;
      if (envelopeFit === true) score += 5;
      if (req?.style && /courtyard|daylight/i.test(st.key) && /tropical|modern/i.test(req.style)) score += 4;
      briefScore = clamp100(score);
    }
    /* Light score: habitable rooms on an outside wall (proxy, stated),
       adjusted by plan depth and glazing scale. Not a simulation. */
    let lightScore: number | null = null;
    if (litShare != null) {
      lightScore = clamp100(
        litShare * 58 + (1 - st.depthFactor) * 48 + (st.glazingScale - 1) * 24 +
        (windows.length ? 6 : 0));
    } else if (rooms.length) {
      lightScore = clamp100(38 + (1 - st.depthFactor) * 48 + (st.glazingScale - 1) * 24);
    }
    /* Cost score: budget fit when both are known; otherwise relative
       area discipline, labelled as such in the assumptions. */
    let costScore: number | null = null;
    if (costEstimate != null && budget != null && budget > 0) {
      /* Cheaper scores higher; crossing the budget drops fast. */
      const ratio = costEstimate / budget;
      costScore = clamp100(ratio <= 1 ? 130 - ratio * 55 : 75 - (ratio - 1) * 180);
    } else if (estGfa != null) {
      costScore = clamp100(100 - (st.gfaScale - 0.84) * 130);
    }

    const parts: [number | null, number][] = [
      [briefScore, weights.brief], [lightScore, weights.light], [costScore, weights.cost],
    ];
    const available = parts.filter(([s]) => s != null) as [number, number][];
    const total = available.length
      ? clamp100(available.reduce((s, [v, w]) => s + v * w, 0) /
          available.reduce((s, [, w]) => s + w, 0))
      : 0;

    const sources = [
      ...(rooms.length ? [`Studio model — ${rooms.length} spaces, ${round1(gfa)} m²`] : []),
      ...(req ? ["Requirements record (client brief as saved)"] : []),
      ...(site ? [`Site analysis${site.sourceName ? ` — ${site.sourceName}` : ""}${site.sourceDate ? `, ${site.sourceDate}` : ""} (confidence ${site.confidence})`] : []),
      ...(costPerM2 != null ? [costBasis] : []),
      ...(windows.length ? [`${windows.length} recorded window elements`] : []),
    ];
    const assumptions = [
      `Area scales the recorded model by ×${st.gfaScale}; footprint by ×${st.footprintScale}; glazing by ×${st.glazingScale}. Room counts from the brief/model are preserved.`,
      st.circulationNote,
      "Light score is a plan-depth and outside-wall proxy, not a daylight simulation.",
      ...(costEstimate != null
        ? ["Cost estimate scales the recorded cost basis by area. It is a comparison figure, never a quotation, and the QS must re-price the chosen direction line by line."]
        : ["Unpriced: no recorded cost basis exists yet, so no figure is shown."]),
      ...(envelopeFit == null
        ? ["Envelope fit unknown — record plot, setbacks and coverage in Site to check it."]
        : []),
    ];
    const gates = [
      "Architect confirms room sizes against furniture layouts and the brief.",
      ...(envelopeFit === false
        ? ["Footprint exceeds the recorded envelope/coverage cap — redesign or verify the site limits with the authority before proceeding."]
        : ["Verify setbacks, coverage and height limits with the local authority — ARCHSPHERE does not state regulations."]),
      "Structural engineer confirms spans and foundations for the chosen form (preliminary only until checked).",
      ...(costEstimate != null
        ? ["Quantity surveyor re-prices the chosen alternative from current quotations before any budget is approved."]
        : ["Quantity surveyor prices the chosen alternative from real quotations — no rate exists on record yet."]),
    ];

    return {
      key: st.key, name: st.name, idea: st.idea,
      form: st.form, style: req?.style || "", arrangement: st.arrangement,
      roof: st.roof, windows: st.windows, elevations: st.elevations,
      finishes: st.finishes,
      estGfa, estFootprint, coveragePct, envelopeFit, glazedArea,
      costEstimate, budgetDelta,
      scores: { brief: briefScore, light: lightScore, cost: costScore, total },
      confidence, sources, assumptions,
      tradeoffs: st.tradeoffs, gates,
    } satisfies DesignAlternative;
  }).sort((a, b) => b.scores.total - a.scores.total);

  return { alternatives, basis };
}

export type GateFacts = {
  hasRequirements: boolean;
  rooms: number; elements: number; windows: number; windowsUnsized: number;
  elementsNoMaterial: number; roomsNoFinish: number;
  validation: { errors: number; warnings: number; runAt: string } | null;
  clash: { clashes: number; openings: number; solids: number; runAt: string } | null;
  structuralRuns: number; structuralChecked: number;
  checks: { total: number; pass: number; fail: number; pending: number };
  openIssues: number; highIssues: number;
  boqLines: number; boqPriced: number; boqSourced: number;
  boqTotal: number; budget: number | null; currency: string;
  liveRevisions: number; pendingProposals: number; pendingImpacts: number;
  scheduleItems: number; scheduleScoped: number;
  procurementItems: number; assets: number;
  sitePresent: boolean; siteConfidence: string; floodRisk: string; soil: string;
};

/**
 * The Studio validation checklist: software state on the left, the
 * professional review gate that must still happen on the right. A green
 * software state never signs anything off.
 */
export function buildStudioGates(f: GateFacts): StudioGate[] {
  const money = (n: number) =>
    `${f.currency} ${Math.round(Math.abs(n)).toLocaleString("en-US")}`;
  const gates: StudioGate[] = [
    {
      id: "brief", label: "Brief & requirements recorded",
      state: f.hasRequirements ? "pass" : "not_started",
      detail: f.hasRequirements
        ? "Structured requirements are on the record; alternatives and validation score against them."
        : "No structured requirements yet — save the plain-language brief so design choices can be scored against it.",
      ownerRole: "Client / project lead", tab: "studio",
    },
    {
      id: "site", label: "Site analysis & constraints",
      state: !f.sitePresent ? "not_started"
        : f.floodRisk === "unknown" || !f.soil || f.siteConfidence === "low" || f.siteConfidence === "unknown"
          ? "attention" : "pass",
      detail: !f.sitePresent
        ? "No site record — plot, setbacks, orientation and constraints govern every design decision."
        : `Site confidence ${f.siteConfidence}; flood risk ${f.floodRisk}; soil ${f.soil || "not recorded"}. Verify planning limits with the authority — the software does not state regulations.`,
      ownerRole: "Architect / surveyor", tab: "site",
    },
    {
      id: "model", label: "Model completeness",
      state: f.rooms === 0 ? "not_started"
        : f.windowsUnsized > 0 || f.elementsNoMaterial > 0 ? "attention" : "pass",
      detail: f.rooms === 0
        ? "No spaces modelled yet — quantities, light, cost and coordination all wait on the model."
        : `${f.rooms} spaces, ${f.elements} elements, ${f.windows} windows. ${f.windowsUnsized} window/door elements lack a recorded size; ${f.elementsNoMaterial} elements lack a material; ${f.roomsNoFinish} rooms lack a floor finish.`,
      ownerRole: "Architect", tab: "studio",
    },
    {
      id: "validation", label: "Software validation run",
      state: !f.validation ? "not_started"
        : f.validation.errors > 0 ? "blocked"
        : f.validation.warnings > 0 ? "attention" : "pass",
      detail: !f.validation
        ? "No validation run yet — run it in Studio; it checks geometry, duplicates, levels and unpriced lines."
        : `Latest run ${f.validation.runAt.slice(0, 10)}: ${f.validation.errors} errors, ${f.validation.warnings} warnings. Software validation only — not professional or regulatory approval.`,
      ownerRole: "Architect (named reviewer)", tab: "studio",
    },
    {
      id: "clash", label: "Engineering coordination — clash",
      state: !f.clash ? "not_started" : f.clash.clashes > 0 ? "blocked" : "pass",
      detail: !f.clash
        ? "No 3D solid-clash run yet — run it here or in Engineering; results surface in both places from the same record."
        : `Latest run ${f.clash.runAt.slice(0, 10)}: ${f.clash.solids} solids checked, ${f.clash.clashes} clashes, ${f.clash.openings} openings needing lintel details.`,
      ownerRole: "Structural / MEP engineer", tab: "engineering",
      ...(f.clash && f.clash.clashes > 0 ? {
        nextStep: `a named structural or MEP engineer opens Engineering, looks at the ${f.clash.clashes} clashes, and fixes or approves each one — the software only finds them, it cannot fix them.`,
      } : {}),
    },
    {
      id: "structural", label: "Structural — preliminary, named check",
      state: f.structuralRuns === 0 ? "not_started"
        : f.structuralChecked < f.structuralRuns ? "attention" : "pass",
      detail: f.structuralRuns === 0
        ? "No preliminary structural run on record. ARCHSPHERE analysis is preliminary only — never certified engineering."
        : `${f.structuralRuns} preliminary run${f.structuralRuns === 1 ? "" : "s"}, ${f.structuralChecked} marked checked by a named person. Unchecked runs must not be built from.`,
      ownerRole: "Structural engineer (named checker)", tab: "engineering",
    },
    {
      id: "checks", label: "Engineering checks & issues",
      state: f.checks.fail > 0 || f.highIssues > 0 ? "blocked"
        : f.checks.total === 0 ? "not_started"
        : f.checks.pending > 0 || f.openIssues > 0 ? "attention" : "pass",
      detail: `${f.checks.pass} passed, ${f.checks.fail} failed, ${f.checks.pending} pending of ${f.checks.total} checks; ${f.openIssues} coordination issues open (${f.highIssues} high severity). A named engineer closes these, not the software.`,
      ownerRole: "Structural / MEP engineer", tab: "engineering",
      ...(f.checks.fail > 0 || f.highIssues > 0 ? {
        nextStep: `a named structural or MEP engineer opens Engineering, works through the ${f.checks.fail} failed check${f.checks.fail === 1 ? "" : "s"} and the ${f.openIssues} open coordination issue${f.openIssues === 1 ? "" : "s"} (${f.highIssues} high severity), and closes each one by name — nothing here is closed by the software.`,
      } : {}),
    },
    {
      id: "cost", label: "BOQ priced from recorded sources",
      state: f.boqLines === 0 ? "not_started"
        : f.boqPriced < f.boqLines ? "blocked"
        : f.boqSourced < f.boqPriced ? "attention" : "pass",
      detail: f.boqLines === 0
        ? "No BOQ lines yet — send the takeoff to Build and price from real quotations."
        : `${f.boqPriced} of ${f.boqLines} lines priced; ${f.boqSourced} carry a recorded source. Unpriced lines make the project look cheaper than it is.`,
      ownerRole: "Quantity surveyor", tab: "build",
    },
    {
      id: "budget", label: "Budget fit",
      state: f.budget == null ? "not_started"
        : f.boqTotal > f.budget ? "blocked"
        : f.boqTotal > f.budget * 0.92 ? "attention" : "pass",
      detail: f.budget == null
        ? "No budget on record — cost awareness has nothing to measure against."
        : f.boqTotal > f.budget
          ? `Priced BOQ ${money(f.boqTotal)} is ${money(f.boqTotal - f.budget)} over the ${money(f.budget)} budget on recorded rates.`
          : `Priced BOQ ${money(f.boqTotal)} against a ${money(f.budget)} budget — headroom ${money(f.budget - f.boqTotal)} on recorded rates.`,
      ownerRole: "Quantity surveyor / client", tab: "build",
    },
    {
      id: "drawings", label: "Drawings & revisions",
      state: f.liveRevisions === 0 ? "not_started" : "attention",
      detail: f.liveRevisions === 0
        ? "Nothing issued yet — sheets generate from the model; issue through the revision register when ready."
        : `${f.liveRevisions} live revision${f.liveRevisions === 1 ? "" : "s"} on record. A model change flags them for re-issue; never edit an issued drawing in place, and a conceptual drawing never becomes construction-ready by approval alone.`,
      ownerRole: "Architect", tab: "documents",
    },
    {
      id: "changes", label: "Change proposals & impact reviews",
      state: f.pendingProposals > 0 || f.pendingImpacts > 0 ? "attention" : "pass",
      detail: `${f.pendingProposals} change proposal${f.pendingProposals === 1 ? "" : "s"} awaiting a named approver; ${f.pendingImpacts} downstream impact review${f.pendingImpacts === 1 ? "" : "s"} still open. Approved information is never silently rewritten.`,
      ownerRole: "Named approver per area", tab: "system",
    },
    {
      id: "programme", label: "Programme & procurement connection",
      state: f.scheduleItems === 0 ? "not_started"
        : f.scheduleScoped === 0 ? "attention" : "pass",
      detail: f.scheduleItems === 0
        ? "No programme yet — design changes cannot show schedule effects until phases exist."
        : `${f.scheduleItems} programme items, ${f.scheduleScoped} scoped to rooms (4D); ${f.procurementItems} procurement items. Scoped phases are what let a window change name its schedule effect.`,
      ownerRole: "Project manager", tab: "build",
    },
    {
      id: "twin", label: "Construction & digital twin connection",
      state: f.assets === 0 ? "not_started" : "pass",
      detail: f.assets === 0
        ? "No twin assets registered yet — handover registers as-built elements and spaces with warranties and maintenance."
        : `${f.assets} assets registered in the Twin. Design changes flag affected assets for the building operator — the twin record updates from approved changes, never silently.`,
      ownerRole: "Building operator", tab: "twin",
    },
  ];
  return gates;
}
