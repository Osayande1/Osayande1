import type { ApiResponse } from "./api";
import type { api } from "./api";
import { floorName, money } from "./data";
import { missingProfileLabels, parseProfileData, projectFamily } from "./global";
import { isBuildingProject, isLinearProject } from "../../server/src/projectTypes";

export type Detail = ApiResponse<typeof api, "getProject">;
export type Project = NonNullable<Detail["project"]>;
export type Site = NonNullable<Detail["site"]>;
export type Room = Detail["rooms"][number];
export type BoqLine = Detail["boq"][number];

/* ---------------- Site ---------------- */

export type SiteMetrics = {
  plotArea: number | null;
  envelope: { x: number; y: number; width: number; length: number; area: number } | null;
  coverageCapArea: number | null;
  maxFootprint: number | null;
  maxGfa: number | null;
  perimeter: number | null;
};

/**
 * Plot coordinates: origin at the front-left corner, x across the width
 * (frontage), y back along the length. Setbacks shrink the envelope.
 */
export function siteMetrics(site: Detail["site"], project: Project): SiteMetrics {
  const length = site?.plotLength ?? null;
  const width = site?.plotWidth ?? null;
  const plotArea = length && width ? length * width : project.plotArea;
  let envelope: SiteMetrics["envelope"] = null;
  if (length && width) {
    const front = site?.setbackFront ?? 0;
    const side = site?.setbackSide ?? 0;
    const rear = site?.setbackRear ?? 0;
    const w = Math.max(0, width - side * 2);
    const l = Math.max(0, length - front - rear);
    envelope = { x: side, y: front, width: w, length: l, area: w * l };
  }
  const coverageCapArea =
    plotArea && site?.maxCoveragePct ? (plotArea * site.maxCoveragePct) / 100 : null;
  const caps = [envelope?.area ?? null, coverageCapArea].filter((n): n is number => n != null);
  const maxFootprint = caps.length ? Math.min(...caps) : null;
  const floors = Math.min(
    site?.maxFloors ?? Number.POSITIVE_INFINITY,
    project.floors ?? site?.maxFloors ?? Number.POSITIVE_INFINITY,
  );
  return {
    plotArea,
    envelope,
    coverageCapArea,
    maxFootprint,
    maxGfa: maxFootprint != null && Number.isFinite(floors) ? maxFootprint * floors : null,
    perimeter: length && width ? 2 * (length + width) : null,
  };
}

export type Feasibility = {
  gfa: number;
  gfaSource: "model" | "envelope";
  buildCost: number | null;
  fees: number | null;
  contingency: number | null;
  totalCost: number | null;
  profit: number | null;
  marginOnValue: number | null;
  marginOnCost: number | null;
  landSharePct: number | null;
  breakevenValuePerM2: number | null;
  budgetGap: number | null;
};

/** Development appraisal from the user's own inputs — nothing assumed silently. */
export function feasibility(data: Detail): Feasibility | null {
  const p = data.project!;
  const site = data.site;
  if (!site) return null;
  const metrics = siteMetrics(site, p);
  const modelGfa = data.rooms.reduce((s, r) => s + r.width * r.length, 0);
  const gfa = modelGfa > 0 ? modelGfa : metrics.maxGfa ?? 0;
  if (!gfa || (!site.buildCostPerM2 && !site.landCost && !site.expectedValue)) return null;
  const buildCost = site.buildCostPerM2 ? site.buildCostPerM2 * gfa : null;
  const fees = buildCost != null && site.professionalFeesPct != null
    ? (buildCost * site.professionalFeesPct) / 100 : null;
  const contingency = buildCost != null ? (buildCost * p.contingencyPct) / 100 : null;
  const totalCost =
    (site.landCost ?? 0) + (buildCost ?? 0) + (fees ?? 0) + (contingency ?? 0) || null;
  const profit = site.expectedValue != null && totalCost != null ? site.expectedValue - totalCost : null;
  return {
    gfa,
    gfaSource: modelGfa > 0 ? "model" : "envelope",
    buildCost,
    fees,
    contingency,
    totalCost,
    profit,
    marginOnValue: profit != null && site.expectedValue ? (profit / site.expectedValue) * 100 : null,
    marginOnCost: profit != null && totalCost ? (profit / totalCost) * 100 : null,
    landSharePct: site.landCost && totalCost ? (site.landCost / totalCost) * 100 : null,
    breakevenValuePerM2: totalCost ? totalCost / gfa : null,
    budgetGap: p.budget != null && buildCost != null ? p.budget - buildCost : null,
  };
}

export function orientationNote(orientation: string, latitude: number | null): string | null {
  if (!orientation) return null;
  const west = /west/i.test(orientation);
  const east = /east/i.test(orientation) && !west;
  if (latitude == null)
    return "Orientation is recorded, but latitude is not — record coordinates before drawing solar conclusions for this hemisphere and climate.";
  const tropical = Math.abs(latitude) <= 23.5;
  const southern = latitude < 0;
  if (tropical && west)
    return "A west-facing frontage in the tropics takes hard afternoon sun. Deep reveals, screens, shading and roof insulation will do more than added cooling alone.";
  if (tropical && east)
    return "An east-facing frontage gets gentler morning sun; the west side is the one to shade and keep exposed openings small on.";
  if (tropical)
    return "In the tropics the sun passes high overhead, so roof insulation, rain protection and shading of east/west faces matter more than north–south orientation alone.";
  if (west) return "West-facing spaces and facades will take late-day solar gain without external shading; check glare and overheating.";
  if (/south/i.test(orientation))
    return southern
      ? "A southerly frontage in the southern hemisphere is the cooler, more diffuse side; check daylight and winter sun access."
      : "A southerly frontage in the northern hemisphere is usually the best-lit; check summer shading for large glazing.";
  if (/north/i.test(orientation))
    return southern
      ? "A northerly frontage in the southern hemisphere is usually the sun-facing side; check summer shading and glare."
      : "A northerly frontage in the northern hemisphere gets even, indirect light — good for workspaces, cooler for living spaces.";
  return null;
}

/* ---------------- Model ---------------- */

export const gfaOf = (rooms: Room[]) => rooms.reduce((s, r) => s + r.width * r.length, 0);
export const footprintOf = (rooms: Room[]) =>
  rooms.filter((r) => r.floor === 0).reduce((s, r) => s + r.width * r.length, 0);

export type Flag = {
  key: string;
  severity: "high" | "medium" | "low";
  system: string;
  title: string;
  detail: string;
  roomIds?: number[];
};

const overlapArea = (a: Room, b: Room) => {
  const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.length, b.y + b.length) - Math.max(a.y, b.y);
  return ox > 0.01 && oy > 0.01 ? ox * oy : 0;
};

/**
 * Automated coordination run over the real model: geometric clashes,
 * setback and coverage breaches, spans, wet-room stacking, circulation
 * and missing information. Guidance flags, never certification.
 */
export function coordinationFlags(data: Detail): Flag[] {
  const p = data.project!;
  const site = data.site;
  const rooms = data.rooms;
  const metrics = siteMetrics(site, p);
  const family = projectFamily(p.type);
  const building = isBuildingProject(p.type);
  const flags: Flag[] = [];

  for (let i = 0; i < rooms.length; i++)
    for (let j = i + 1; j < rooms.length; j++) {
      const a = rooms[i]!, b = rooms[j]!;
      if (a.floor !== b.floor) continue;
      const area = overlapArea(a, b);
      if (area > 0)
        flags.push({
          key: `clash-${a.id}-${b.id}`, severity: "high", system: "Coordination",
          title: `Clash: ${a.name} overlaps ${b.name}`,
          detail: `${area.toFixed(1)} m² of overlap on level ${a.floor} (${floorName(a.floor).toLowerCase()}). Move one space/component clear in Studio, or resize it.`,
          roomIds: [a.id, b.id],
        });
    }

  if (site?.plotLength && site.plotWidth) {
    for (const r of rooms) {
      if (r.x < 0 || r.y < 0 || r.x + r.width > site.plotWidth + 0.01 || r.y + r.length > site.plotLength + 0.01)
        flags.push({
          key: `plot-${r.id}`, severity: "high", system: "Site",
          title: `${r.name} sits outside the recorded boundary`,
          detail: `The recorded place/corridor is ${site.plotWidth} × ${site.plotLength} m. Move the space/component inside the boundary, or correct the boundary record.`,
          roomIds: [r.id],
        });
      else if (building && metrics.envelope) {
        const e = metrics.envelope;
        if (r.x < e.x - 0.01 || r.y < e.y - 0.01 || r.x + r.width > e.x + e.width + 0.01 || r.y + r.length > e.y + e.length + 0.01)
          flags.push({
            key: `setback-${r.id}`, severity: "high", system: "Regulations",
            title: `${r.name} breaks a setback`,
            detail: `Setbacks recorded: front ${site.setbackFront ?? 0} m, sides ${site.setbackSide ?? 0} m, rear ${site.setbackRear ?? 0} m. Approvals usually fail on this before anything else.`,
            roomIds: [r.id],
          });
      }
    }
  }

  const footprint = footprintOf(rooms);
  if (building && metrics.coverageCapArea && footprint > metrics.coverageCapArea)
    flags.push({
      key: "coverage", severity: "high", system: "Regulations",
      title: "Ground footprint exceeds the coverage limit",
      detail: `Footprint is ${footprint.toFixed(0)} m² against a ${site?.maxCoveragePct}% cap of ${metrics.coverageCapArea.toFixed(0)} m².`,
    });

  const floorsUsed = rooms.length ? Math.max(...rooms.map((r) => r.floor)) + 1 : 0;
  if (building && site?.maxFloors && Math.max(floorsUsed, p.floors ?? 0) > site.maxFloors)
    flags.push({
      key: "floors", severity: "high", system: "Regulations",
      title: "More floors than the zoning allows",
      detail: `${Math.max(floorsUsed, p.floors ?? 0)} floors planned or modelled against a recorded maximum of ${site.maxFloors}.`,
    });

  for (const r of building ? rooms : []) {
    const span = Math.min(r.width, r.length);
    if (span > 6)
      flags.push({
        key: `span-${r.id}`, severity: span > 9 ? "high" : "medium", system: "Structural",
        title: `Long span in ${r.name}: ${span.toFixed(1)} m clear`,
        detail: span > 9
          ? "Beyond ordinary slab-and-beam territory. The structural engineer needs this early — it drives depth, cost and ceiling heights."
          : "Worth a structural check now: slab depth and beam positions will affect ceilings and MEP routes.",
        roomIds: [r.id],
      });
  }

  const wet = (r: Room) => /bath|kitchen|wc|toilet|utility/i.test(`${r.kind} ${r.name}`);
  for (const r of building ? rooms.filter((r) => r.floor > 0 && wet(r)) : []) {
    const below = rooms.filter((b) => b.floor === r.floor - 1 && wet(b) && overlapArea(r, b) > 0.5);
    if (!below.length && rooms.some((b) => b.floor === r.floor - 1))
      flags.push({
        key: `wet-${r.id}`, severity: "medium", system: "Plumbing",
        title: `${r.name} isn't stacked over a wet room`,
        detail: "Drainage will need a transfer run in the ceiling below, with falls and access to design. Stacking it now is cheaper.",
        roomIds: [r.id],
      });
  }

  if (building && floorsUsed > 1 && !rooms.some((r) => /stair|lift|core/i.test(`${r.kind} ${r.name}`)))
    flags.push({
      key: "stairs", severity: "high", system: "Coordination",
      title: "No stair/core in a multi-floor model",
      detail: `${floorsUsed} floors are modelled but nothing connects them. Core/stair position drives the plan — place it before refining spaces.`,
    });
  if (building && (p.floors ?? 0) > 3 && rooms.length && !rooms.some((r) => /lift|core/i.test(`${r.kind} ${r.name}`)))
    flags.push({
      key: "lift", severity: "low", system: "Coordination",
      title: "Consider a lift core",
      detail: `${p.floors} floors planned. Verify local accessibility, evacuation and lift expectations; retrofitting a core later is painful.`,
    });

  if (!site)
    flags.push({
      key: "nosite", severity: "medium", system: "Site",
      title: "No site analysis recorded",
      detail: "Place/corridor dimensions, constraints, coordinates and flood risk unlock weather/climate, feasibility and the Studio boundary.",
    });
  else {
    if (!site.soil)
      flags.push({
        key: "soil", severity: "medium", system: "Structural",
        title: "Soil information missing",
        detail: "Foundation design is guesswork without it. A soil test is cheap next to an under- or over-designed foundation.",
      });
    if (site.floodRisk === "high" || site.floodRisk === "medium")
      flags.push({
        key: "flood", severity: site.floodRisk === "high" ? "high" : "medium", system: "Civil & drainage",
        title: `${site.floodRisk === "high" ? "High" : "Medium"} flood risk recorded`,
        detail: "Set finished levels against known flood levels, design drainage/outfalls and scour/erosion protection, and keep critical plant and systems above the water line.",
      });
    if (site.floodRisk === "unknown")
      flags.push({
        key: "flood-unknown", severity: "low", system: "Civil & drainage",
        title: "Flood risk not assessed",
        detail: "Obtain a sourced flood assessment and local design rainfall/flood level before fixing levels, drainage or foundations.",
      });
  }

  const missingProfile = missingProfileLabels(p.type, p.profileData);
  if (["bridge", "tower", "road", "transport", "infrastructure"].includes(family) && missingProfile.length)
    flags.push({
      key: "type-profile", severity: "medium", system: "Project profile",
      title: `${p.type} profile incomplete`,
      detail: `Not recorded: ${missingProfile.join(", ")}. Divisions cannot coordinate this type properly from a generic building record — add the measurable profile in project details.`,
    });
  if (p.latitude == null || p.longitude == null)
    flags.push({
      key: "coordinates", severity: "medium", system: "Site",
      title: "Coordinates not recorded",
      detail: "Real weather, typical climate, solar geometry and seasonal programme cannot load until the project place is picked or latitude/longitude are entered. ARCHSPHERE will not guess a nearby city.",
    });

  const failed = data.checks.filter((c) => c.status === "fail");
  for (const c of failed)
    flags.push({
      key: `check-${c.id}`, severity: c.severity, system: c.system,
      title: `Failed check: ${c.title}`,
      detail: c.notes || "Recorded as failed in the engineering register, with no notes yet.",
    });

  const order = { high: 0, medium: 1, low: 2 };
  return flags.sort((a, b) => order[a.severity] - order[b.severity]);
}

/* ---------------- Takeoff ---------------- */

export type TakeoffLine = {
  key: string; section: string; description: string; unit: string;
  quantity: number; basis: string;
};

/**
 * Indicative quantities measured from the room model. Every line shows its
 * basis so a quantity surveyor can see exactly what was counted.
 */
export function takeoff(data: Detail, wallHeight: number): TakeoffLine[] {
  const rooms = data.rooms;
  const project = data.project!;
  const family = projectFamily(project.type);
  if (isLinearProject(project.type) || family === "landscape") {
    const lines: TakeoffLine[] = [];
    const profile = parseProfileData(project.profileData);
    const byKind = new Map<string, { count: number; area: number; perimeter: number }>();
    for (const room of rooms) {
      const current = byKind.get(room.kind) ?? { count: 0, area: 0, perimeter: 0 };
      current.count += 1;
      current.area += room.width * room.length;
      current.perimeter += 2 * (room.width + room.length);
      byKind.set(room.kind, current);
    }
    for (const [kind, totals] of byKind) {
      lines.push({
        key: `component-${kind}`,
        section: family === "bridge" ? "Deck / superstructure" : family === "road" ? "Sub-base & pavement" : "Main civil works",
        description: `${kind} — modelled plan area`,
        unit: "m²",
        quantity: Math.round(totals.area),
        basis: `${totals.count} modelled component${totals.count === 1 ? "" : "s"} in Studio. This is plan area only; depth, thickness, reinforcement and specification must be measured separately.`,
      });
      lines.push({
        key: `component-perimeter-${kind}`,
        section: family === "bridge" ? "Parapets, barriers & lighting" : family === "road" ? "Kerbs, footways & cycleways" : "Access & safety systems",
        description: `${kind} — modelled perimeter`,
        unit: "m",
        quantity: Math.round(totals.perimeter),
        basis: "Sum of modelled component perimeters. Use only where edge, barrier, kerb or interface length genuinely follows the component boundary.",
      });
    }
    if (family === "bridge" && typeof profile.totalLengthM === "number" && typeof profile.deckWidthM === "number")
      lines.push({
        key: "bridge-deck-profile", section: "Deck / superstructure",
        description: "Bridge deck plan area from type profile", unit: "m²",
        quantity: Math.round(profile.totalLengthM * profile.deckWidthM),
        basis: `${profile.totalLengthM} m total length × ${profile.deckWidthM} m deck width from the recorded bridge profile. Approaches, skew and widening are not included.`,
      });
    if ((family === "road" || family === "transport" || family === "infrastructure") && typeof profile.lengthKm === "number")
      lines.push({
        key: "linear-length-profile", section: "Main civil works",
        description: "Route / asset length from type profile", unit: "m",
        quantity: Math.round(profile.lengthKm * 1000),
        basis: `${profile.lengthKm} km recorded in the project profile. Pavement, drainage and systems quantities still need cross-section and specification.`,
      });
    return lines;
  }
  if (!rooms.length) return [];
  const lines: TakeoffLine[] = [];
  const gfa = gfaOf(rooms);
  const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => a - b);

  // Wall length: (sum of room perimeters + external perimeter) / 2 per floor,
  // because shared walls appear in two room perimeters.
  let wallLength = 0;
  let externalLength = 0;
  for (const f of floors) {
    const fr = rooms.filter((r) => r.floor === f);
    if (!fr.length) continue;
    const perimeters = fr.reduce((s, r) => s + 2 * (r.width + r.length), 0);
    const minX = Math.min(...fr.map((r) => r.x)), maxX = Math.max(...fr.map((r) => r.x + r.width));
    const minY = Math.min(...fr.map((r) => r.y)), maxY = Math.max(...fr.map((r) => r.y + r.length));
    const external = 2 * (maxX - minX + (maxY - minY));
    externalLength += external;
    wallLength += (perimeters + external) / 2;
  }
  lines.push({
    key: "walls", section: "Walls / primary structure",
    description: "Walls / partitions (all floors)", unit: "m²",
    quantity: Math.round(wallLength * wallHeight),
    basis: `${wallLength.toFixed(0)} m of wall × ${wallHeight} m high. Shared walls counted once; openings not deducted. Material/specification must be confirmed — this is not assumed blockwork.`,
  });
  // Drawn walls are real drafted elements, so they get their own measured
  // lines — the room-perimeter estimate above stays, and the two are
  // labelled so nobody adds them together by mistake.
  const drawn = data.walls ?? [];
  if (drawn.length) {
    let drawnLen = 0, drawnVol = 0;
    for (const w of drawn) {
      const len = Math.hypot(w.x2M - w.x1M, w.y2M - w.y1M);
      drawnLen += len;
      drawnVol += len * (w.thicknessMm / 1000) * w.heightM;
    }
    lines.push({
      key: "walls-drawn", section: "Walls / primary structure",
      description: `Drawn walls — ${drawn.length} wall${drawn.length === 1 ? "" : "s"} as drafted`, unit: "m²",
      quantity: Math.round(drawnLen * wallHeight),
      basis: `${drawnLen.toFixed(1)} m of drawn wall × ${wallHeight} m high. Measured from the walls you drafted in Studio — use this INSTEAD of the room-perimeter estimate above, not as well as it.`,
    });
    lines.push({
      key: "walls-drawn-volume", section: "Walls / primary structure",
      description: "Drawn walls — block / masonry volume", unit: "m³",
      quantity: Math.round(drawnVol * 100) / 100,
      basis: `Sum over drawn walls of length × recorded thickness × recorded height (${drawnVol.toFixed(2)} m³). Openings not deducted; confirm the wall material and role before pricing.`,
    });
  }
  lines.push({
    key: "plaster", section: "Finishes / protective systems",
    description: "Wall plaster / rendering, both faces", unit: "m²",
    quantity: Math.round(wallLength * wallHeight * 2),
    basis: "Twice the wall area, before deductions.",
  });
  lines.push({
    key: "paint", section: "Finishes / protective systems",
    description: "Wall painting", unit: "m²",
    quantity: Math.round(wallLength * wallHeight * 2),
    basis: "Same measure as plaster; adjust for tiled walls.",
  });

  const byFinish = new Map<string, number>();
  for (const r of rooms) {
    const f = r.finish.trim() || "Floor finish (unspecified)";
    byFinish.set(f, (byFinish.get(f) ?? 0) + r.width * r.length);
  }
  for (const [finish, area] of byFinish)
    lines.push({
      key: `finish-${finish}`, section: "Finishes / protective systems",
      description: `Floor finish — ${finish}`, unit: "m²",
      quantity: Math.round(area),
      basis: `Room areas finished in ${finish.toLowerCase()}. Add wastage when ordering.`,
    });

  lines.push({
    key: "ceilings", section: "Finishes / protective systems", description: "Ceilings", unit: "m²",
    quantity: Math.round(gfa), basis: "Gross floor area of the model.",
  });
  const footprint = footprintOf(rooms);
  if (footprint)
    lines.push({
      key: "slab", section: "Substructure", description: "Ground floor slab", unit: "m²",
      quantity: Math.round(footprint), basis: "Ground-floor footprint of the model.",
    });
  const upper = gfa - footprint;
  if (upper > 0)
    lines.push({
      key: "suspended", section: "Frame & structure", description: "Suspended floor slabs", unit: "m²",
      quantity: Math.round(upper), basis: "All modelled floors above ground.",
    });
  const topFloor = floors[floors.length - 1] ?? 0;
  const roofArea = rooms.filter((r) => r.floor === topFloor).reduce((s, r) => s + r.width * r.length, 0);
  if (roofArea)
    lines.push({
      key: "roof", section: "Roof / deck / surfacing", description: "Roof covering (plan area)", unit: "m²",
      quantity: Math.round(roofArea),
      basis: "Top-floor area. Multiply by the pitch factor for a sloped roof, and add eaves.",
    });
  lines.push({
    key: "skirting", section: "Finishes / protective systems", description: "Skirting", unit: "m",
    quantity: Math.round(rooms.reduce((s, r) => s + 2 * (r.width + r.length), 0)),
    basis: "Every room perimeter; door openings not deducted.",
  });
  const bathrooms = rooms.filter((r) => /bath|wc|toilet/i.test(`${r.kind} ${r.name}`)).length;
  if (bathrooms)
    lines.push({
      key: "sanitary", section: "Plumbing & drainage",
      description: "Sanitary ware sets (WC, basin, shower/bath)", unit: "set",
      quantity: bathrooms, basis: `${bathrooms} bathroom${bathrooms === 1 ? "" : "s"} in the model.`,
    });
  return lines;
}

/* ---------------- Money ---------------- */

export function boqSummary(data: Detail) {
  const p = data.project!;
  const subtotal = data.boq.reduce((s, b) => s + b.quantity * b.rate, 0);
  const contingency = (subtotal * p.contingencyPct) / 100;
  const tax = ((subtotal + contingency) * p.taxPct) / 100;
  const total = subtotal + contingency + tax;
  const committed = data.procurement
    .filter((o) => o.status !== "quoted").reduce((s, o) => s + o.quantity * o.unitCost, 0);
  const delivered = data.procurement
    .filter((o) => ["delivered", "installed"].includes(o.status))
    .reduce((s, o) => s + o.quantity * o.unitCost, 0);
  const quoted = data.procurement
    .filter((o) => o.status === "quoted").reduce((s, o) => s + o.quantity * o.unitCost, 0);
  return { subtotal, contingency, tax, total, committed, delivered, quoted };
}

export function costPerM2(data: Detail): string | null {
  const gfa = gfaOf(data.rooms);
  const { total } = boqSummary(data);
  if (!gfa || !total) return null;
  return `${money(data.project!.currency, total / gfa)}/m²`;
}
