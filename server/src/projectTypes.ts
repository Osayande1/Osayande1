/**
 * ARCHSPHERE is for the whole built environment, in every country.
 *
 * A project type is not a label pasted onto a house workflow. It selects a
 * family with its own measurable profile (a bridge has spans, a tower has
 * height/cores/lifts, a road has chainage/lanes) and division guidance that
 * follows that family. Unknown/custom types stay possible: they use the
 * general built-environment profile instead of being forced into a house.
 */

export type ProjectFamily =
  | "residential"
  | "commercial"
  | "public"
  | "industrial"
  | "tower"
  | "bridge"
  | "road"
  | "transport"
  | "infrastructure"
  | "landscape"
  | "renovation"
  | "general";

export type ProfileField = {
  key: string;
  label: string;
  unit?: string;
  kind: "number" | "text" | "select";
  placeholder?: string;
  options?: string[];
};

export type ProjectTypeOption = {
  value: string;
  group: string;
  family: ProjectFamily;
  summary: string;
};

export const PROJECT_TYPE_OPTIONS: ProjectTypeOption[] = [
  { value: "Residential — single home", group: "Residential", family: "residential", summary: "One dwelling, its site, services and lifecycle." },
  { value: "Residential — apartments", group: "Residential", family: "residential", summary: "Multi-unit housing with shared cores, amenities and operations." },
  { value: "Residential — estate / masterplan", group: "Residential", family: "residential", summary: "Multiple buildings, plots, roads and shared infrastructure." },
  { value: "Affordable / social housing", group: "Residential", family: "residential", summary: "Housing delivery, standards, phasing and long-term management." },
  { value: "Student / senior living", group: "Residential", family: "residential", summary: "Residential care or student accommodation and its operations." },
  { value: "Skyscraper / high-rise tower", group: "Tall buildings", family: "tower", summary: "Height, cores, lifts, facade, wind, vertical services and evacuation." },
  { value: "Office building", group: "Commercial", family: "commercial", summary: "Workplace floors, cores, servicing, fit-out and asset operation." },
  { value: "Retail / shopping centre", group: "Commercial", family: "commercial", summary: "Retail units, public areas, servicing, parking and tenants." },
  { value: "Mixed-use development", group: "Commercial", family: "commercial", summary: "Several uses sharing structure, cores, plant and public realm." },
  { value: "Hotel / hospitality", group: "Commercial", family: "commercial", summary: "Keys, guest and back-of-house areas, servicing and operations." },
  { value: "Hospital / healthcare", group: "Public & civic", family: "public", summary: "Clinical departments, resilience, medical services and compliance evidence." },
  { value: "School / university", group: "Public & civic", family: "public", summary: "Teaching, safeguarding, sports, dining and campus operations." },
  { value: "Civic / government", group: "Public & civic", family: "public", summary: "Public services, security, accessibility and long-life operation." },
  { value: "Cultural / sports venue", group: "Public & civic", family: "public", summary: "Assembly, crowd movement, acoustics, structure and event operation." },
  { value: "Religious / community", group: "Public & civic", family: "public", summary: "Assembly and community spaces with their supporting facilities." },
  { value: "Industrial / warehouse", group: "Industrial & energy", family: "industrial", summary: "Clear height, floor loading, docks, yard, fire and logistics." },
  { value: "Factory / manufacturing", group: "Industrial & energy", family: "industrial", summary: "Process layout, utilities, structure, safety and expansion." },
  { value: "Data centre", group: "Industrial & energy", family: "industrial", summary: "Power, cooling, resilience, security and phased capacity." },
  { value: "Energy / utility plant", group: "Industrial & energy", family: "infrastructure", summary: "Generation or utility systems, grid connection and operations." },
  { value: "Bridge", group: "Transport & infrastructure", family: "bridge", summary: "Alignment, spans, piers, deck, bearings, clearance and inspection." },
  { value: "Road / highway", group: "Transport & infrastructure", family: "road", summary: "Alignment, lanes, pavement, drainage, junctions and road safety." },
  { value: "Railway / metro", group: "Transport & infrastructure", family: "transport", summary: "Track, stations, systems, clearances, operations and possessions." },
  { value: "Airport / terminal", group: "Transport & infrastructure", family: "transport", summary: "Airside/landside interfaces, passenger flow, baggage and resilience." },
  { value: "Port / marine works", group: "Transport & infrastructure", family: "transport", summary: "Quays, water levels, marine plant, navigation and durability." },
  { value: "Tunnel", group: "Transport & infrastructure", family: "infrastructure", summary: "Alignment, ground, lining, ventilation, egress and monitoring." },
  { value: "Dam / flood defence", group: "Transport & infrastructure", family: "infrastructure", summary: "Hydrology, embankment/structure, spillway, seepage and surveillance." },
  { value: "Water / wastewater", group: "Transport & infrastructure", family: "infrastructure", summary: "Treatment/process capacity, networks, resilience and discharge." },
  { value: "Utilities network", group: "Transport & infrastructure", family: "infrastructure", summary: "Routes, chambers, connections, outages and asset records." },
  { value: "Landscape / public realm", group: "Landscape & urban", family: "landscape", summary: "Levels, planting, drainage, lighting, materials and maintenance." },
  { value: "Urban masterplan", group: "Landscape & urban", family: "landscape", summary: "Districts, plots, movement, infrastructure and phased delivery." },
  { value: "Renovation / fit-out", group: "Existing assets", family: "renovation", summary: "Existing condition, retained structure, phasing and handover." },
  { value: "Infrastructure", group: "Transport & infrastructure", family: "infrastructure", summary: "Civil works and systems outside a conventional building." },
  { value: "Other / custom", group: "Other", family: "general", summary: "Any built-environment project; describe it in your own words." },
];

const LEGACY_FAMILIES: Record<string, ProjectFamily> = {
  "residential — apartments / estate": "residential",
  "residential — duplex": "residential",
  "commercial / office": "commercial",
  "retail / mixed-use": "commercial",
  "hospitality / hotel": "commercial",
  education: "public",
  healthcare: "public",
  "religious / community": "public",
  other: "general",
};

export function projectFamily(type: string): ProjectFamily {
  const exact = PROJECT_TYPE_OPTIONS.find((x) => x.value.toLowerCase() === type.trim().toLowerCase());
  if (exact) return exact.family;
  const legacy = LEGACY_FAMILIES[type.trim().toLowerCase()];
  if (legacy) return legacy;
  const t = type.toLowerCase();
  if (/bridge|viaduct|footbridge/.test(t)) return "bridge";
  if (/skyscraper|high[- ]rise|tower/.test(t)) return "tower";
  if (/road|highway|motorway|street/.test(t)) return "road";
  if (/rail|metro|airport|port|harbou?r|marine|station/.test(t)) return "transport";
  if (/tunnel|dam|water|wastewater|utility|utilities|energy|power|flood/.test(t)) return "infrastructure";
  if (/hospital|clinic|school|university|civic|government|cultural|sports|stadium|religious|community/.test(t)) return "public";
  if (/industrial|warehouse|factory|manufacturing|data centre|data center|logistics/.test(t)) return "industrial";
  if (/office|retail|hotel|commercial|mixed/.test(t)) return "commercial";
  if (/residential|house|home|apartment|duplex|villa|housing|estate/.test(t)) return "residential";
  if (/landscape|public realm|masterplan|urban|park/.test(t)) return "landscape";
  if (/renovation|fit[- ]out|refurbishment|retrofit/.test(t)) return "renovation";
  return "general";
}

export function isLinearProject(type: string): boolean {
  return ["bridge", "road", "transport", "infrastructure"].includes(projectFamily(type));
}

export function isBuildingProject(type: string): boolean {
  return ["residential", "commercial", "public", "industrial", "tower", "renovation"].includes(projectFamily(type));
}

const commonBuilding: ProfileField[] = [
  { key: "grossFloorAreaM2", label: "Gross floor area", unit: "m²", kind: "number", placeholder: "e.g. 12500" },
  { key: "structuralSystem", label: "Structural system", kind: "text", placeholder: "e.g. reinforced concrete frame" },
  { key: "occupancy", label: "Occupancy / capacity", kind: "text", placeholder: "People, units, beds, keys or seats" },
  { key: "designLifeYears", label: "Design life", unit: "years", kind: "number", placeholder: "e.g. 60" },
];

export const PROFILE_FIELDS: Record<ProjectFamily, ProfileField[]> = {
  residential: [
    { key: "units", label: "Homes / units", kind: "number", placeholder: "e.g. 48" },
    ...commonBuilding,
    { key: "parkingSpaces", label: "Parking spaces", kind: "number" },
  ],
  commercial: [
    ...commonBuilding,
    { key: "lettableAreaM2", label: "Lettable / usable area", unit: "m²", kind: "number" },
    { key: "parkingSpaces", label: "Parking spaces", kind: "number" },
  ],
  public: [
    ...commonBuilding,
    { key: "capacity", label: "Service capacity", kind: "text", placeholder: "Beds, pupils, seats, visitors/day…" },
    { key: "resilience", label: "Resilience requirement", kind: "text", placeholder: "Backup power, flood, continuity…" },
  ],
  industrial: [
    { key: "grossFloorAreaM2", label: "Gross internal area", unit: "m²", kind: "number" },
    { key: "clearHeightM", label: "Clear height", unit: "m", kind: "number" },
    { key: "floorLoading", label: "Floor loading", kind: "text", placeholder: "e.g. 50 kN/m²" },
    { key: "powerCapacity", label: "Power capacity", kind: "text", placeholder: "e.g. 4 MVA" },
    { key: "yardAreaM2", label: "Yard / external area", unit: "m²", kind: "number" },
    { key: "designLifeYears", label: "Design life", unit: "years", kind: "number" },
  ],
  tower: [
    { key: "heightM", label: "Height to top", unit: "m", kind: "number", placeholder: "e.g. 186" },
    { key: "grossFloorAreaM2", label: "Gross floor area", unit: "m²", kind: "number" },
    { key: "cores", label: "Cores", kind: "number" },
    { key: "lifts", label: "Lifts / elevators", kind: "number" },
    { key: "structuralSystem", label: "Structural / lateral system", kind: "text", placeholder: "Core + outriggers, diagrid…" },
    { key: "facadeSystem", label: "Facade system", kind: "text", placeholder: "Unitised curtain wall…" },
    { key: "windDesignContext", label: "Wind design context", kind: "text", placeholder: "Exposure, terrain, study required…" },
    { key: "designLifeYears", label: "Design life", unit: "years", kind: "number" },
  ],
  bridge: [
    { key: "totalLengthM", label: "Total length", unit: "m", kind: "number", placeholder: "e.g. 420" },
    { key: "spanCount", label: "Number of spans", kind: "number", placeholder: "e.g. 5" },
    { key: "longestSpanM", label: "Longest span", unit: "m", kind: "number", placeholder: "e.g. 120" },
    { key: "deckWidthM", label: "Deck width", unit: "m", kind: "number" },
    { key: "clearanceM", label: "Clearance below deck", unit: "m", kind: "number" },
    { key: "crossing", label: "Crossing", kind: "text", placeholder: "River, railway, valley, road…" },
    { key: "structuralSystem", label: "Structural system", kind: "text", placeholder: "Cable-stayed, box girder, arch…" },
    { key: "designLifeYears", label: "Design life", unit: "years", kind: "number" },
  ],
  road: [
    { key: "lengthKm", label: "Route length", unit: "km", kind: "number", placeholder: "e.g. 18.5" },
    { key: "lanes", label: "Lanes", kind: "number" },
    { key: "designSpeedKmh", label: "Design speed", unit: "km/h", kind: "number" },
    { key: "pavement", label: "Pavement", kind: "text", placeholder: "Asphalt, concrete, gravel…" },
    { key: "junctions", label: "Junctions / interchanges", kind: "number" },
    { key: "designLifeYears", label: "Design life", unit: "years", kind: "number" },
  ],
  transport: [
    { key: "lengthKm", label: "Route / asset length", unit: "km", kind: "number" },
    { key: "capacity", label: "Capacity", kind: "text", placeholder: "Passengers, trains, berths, movements…" },
    { key: "structuralSystem", label: "Main structural / civil system", kind: "text" },
    { key: "operatingContext", label: "Operating context", kind: "text", placeholder: "Live railway, airside, tidal…" },
    { key: "designLifeYears", label: "Design life", unit: "years", kind: "number" },
  ],
  infrastructure: [
    { key: "lengthKm", label: "Length / extent", unit: "km", kind: "number" },
    { key: "capacity", label: "Capacity", kind: "text", placeholder: "Flow, storage, power, population served…" },
    { key: "structuralSystem", label: "Main civil / process system", kind: "text" },
    { key: "operatingContext", label: "Operating context", kind: "text" },
    { key: "designLifeYears", label: "Design life", unit: "years", kind: "number" },
  ],
  landscape: [
    { key: "siteAreaM2", label: "Site area", unit: "m²", kind: "number" },
    { key: "publicRealmAreaM2", label: "Public realm area", unit: "m²", kind: "number" },
    { key: "plots", label: "Plots / phases", kind: "number" },
    { key: "capacity", label: "Capacity / population", kind: "text" },
    { key: "designLifeYears", label: "Design life", unit: "years", kind: "number" },
  ],
  renovation: [
    { key: "existingAreaM2", label: "Existing area", unit: "m²", kind: "number" },
    { key: "retainedStructure", label: "Retained structure", kind: "text" },
    { key: "condition", label: "Known condition", kind: "text" },
    { key: "heritageContext", label: "Heritage / consent context", kind: "text" },
    { key: "designLifeYears", label: "Target design life", unit: "years", kind: "number" },
  ],
  general: [
    { key: "scale", label: "Scale", kind: "text", placeholder: "Area, length, height or capacity" },
    { key: "structuralSystem", label: "Main system", kind: "text" },
    { key: "capacity", label: "Capacity", kind: "text" },
    { key: "designLifeYears", label: "Design life", unit: "years", kind: "number" },
  ],
};

export type ProfileData = Record<string, string | number>;

export function parseProfileData(raw: string | null | undefined): ProfileData {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: ProfileData = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
      else if (typeof value === "string" && value.trim()) out[key] = value.trim();
    }
    return out;
  } catch {
    return {};
  }
}

export function profileSummary(type: string, raw: string | null | undefined): string {
  const family = projectFamily(type);
  const data = parseProfileData(raw);
  return PROFILE_FIELDS[family]
    .filter((field) => data[field.key] !== undefined && data[field.key] !== "")
    .map((field) => `${field.label}: ${data[field.key]}${field.unit ? ` ${field.unit}` : ""}`)
    .join("; ");
}

export const FAMILY_LABELS: Record<ProjectFamily, string> = {
  residential: "Residential",
  commercial: "Commercial building",
  public: "Public / civic building",
  industrial: "Industrial building",
  tower: "Tall building",
  bridge: "Bridge / civil structure",
  road: "Road / highway",
  transport: "Transport infrastructure",
  infrastructure: "Civil infrastructure",
  landscape: "Landscape / masterplan",
  renovation: "Existing asset",
  general: "Built environment",
};

export const DIVISION_GUIDANCE: Record<ProjectFamily, Record<string, string>> = {
  residential: {
    site: "Plot or estate parcels, access, utilities, flood, daylight and neighbourhood context.",
    studio: "Homes, cores, shared spaces and external areas as one coordinated model.",
    engineering: "Structure, drainage, water, power, ventilation, fire escape and acoustic separation.",
    build: "Packages by block/phase, long-lead items, weather-sensitive envelope and finishes.",
    connect: "Design team, contractor, housing operator, suppliers and warranty providers.",
    twin: "Homes/units, shared plant, warranties, inspections and planned maintenance.",
  },
  commercial: {
    site: "Access, servicing, parking, neighbouring uses, utilities and planning constraints.",
    studio: "Floor plates, cores, tenant/public areas, servicing zones and facade.",
    engineering: "Structure, vertical transport, HVAC, power resilience, fire and water systems.",
    build: "Shell/core, fit-out interfaces, procurement, commissioning and phased occupation.",
    connect: "Owner, tenants, consultants, contractor, suppliers and facilities operator.",
    twin: "Plant, meters, leases/service obligations, warranties and lifecycle replacements.",
  },
  public: {
    site: "Public access, safeguarding/security, transport, utilities, flood and resilience.",
    studio: "Departments, circulation, public/staff separation, wayfinding and future expansion.",
    engineering: "Life-safety, resilience, specialist services, infection/crowd controls where relevant.",
    build: "Phasing around live services, approvals, commissioning, validation and handover evidence.",
    connect: "Client authority, operators, specialist consultants, contractor and maintainers.",
    twin: "Critical assets, statutory inspections, energy, resilience tests and service continuity.",
  },
  industrial: {
    site: "Yard geometry, heavy vehicles, utilities, drainage, ground and environmental constraints.",
    studio: "Process/logistics layout, clear height, docks, offices and expansion zones.",
    engineering: "Floor loading, frame, fire, power, cooling, compressed air/water and drainage.",
    build: "Steel/frame, cladding, slab, process equipment, commissioning and operational readiness.",
    connect: "Operator, process vendors, utility providers, contractor and maintenance partners.",
    twin: "Plant, docks, roof, power/cooling, inspections and production-critical spares.",
  },
  tower: {
    site: "Microclimate, wind, overshadowing, transport, utilities, craneage and neighbouring assets.",
    studio: "Typical floors, cores, refuge/plant levels, facade grid and vertical zoning.",
    engineering: "Lateral stability, wind response, foundations, lifts, stack effect, fire and vertical MEP.",
    build: "Core cycle, facade, hoisting, weather limits, commissioning by zone and vertical logistics.",
    connect: "Tower specialists, facade/lift vendors, wind consultant, contractor and operator.",
    twin: "Lifts, facade access, plant by zone, meters, inspections and replacement logistics.",
  },
  bridge: {
    site: "Alignment, crossing, hydrology/navigation, ground, access, utilities and environmental limits.",
    studio: "Alignment, span arrangement, deck, piers/abutments, approaches and inspection access.",
    engineering: "Loads, bearings, movement, scour, fatigue, drainage, barriers and temporary works.",
    build: "Foundations in/near water or live routes, erection sequence, weather windows and closures.",
    connect: "Highway/rail/navigation authority, geotechnical and hydraulic specialists, fabricators.",
    twin: "Bearings, joints, drainage, coatings, scour, inspections and load restrictions.",
  },
  road: {
    site: "Corridor, land, utilities, drainage catchments, ecology, access and traffic constraints.",
    studio: "Alignment, cross-section, junctions, drainage, lighting, signs and active travel.",
    engineering: "Earthworks, pavement, structures, drainage, geotechnics and road safety.",
    build: "Traffic management, earthworks seasons, pavement weather windows and staged opening.",
    connect: "Road authority, utilities, landowners, contractor and maintenance operator.",
    twin: "Pavement condition, drainage, signs/lighting, structures and winter/weather response.",
  },
  transport: {
    site: "Operational boundary, clearances, utilities, ground/water, access and safeguarding.",
    studio: "Alignment/facilities, passenger or freight flow, systems rooms and interfaces.",
    engineering: "Civil, track/airside/marine systems, power, signalling/comms, fire and resilience.",
    build: "Possessions/closures, staged commissioning, safety assurance and operational readiness.",
    connect: "Operator, regulator/authority, systems vendors, contractor and maintainers.",
    twin: "Operational assets, inspections, incidents, energy and renewal planning.",
  },
  infrastructure: {
    site: "Catchment/corridor, ground, water, utilities, environmental and outage constraints.",
    studio: "Alignment/process layout, structures, access, chambers and future capacity.",
    engineering: "Hydraulics/process, geotechnics, structures, power/control and resilience.",
    build: "Temporary works, bypass/outage planning, testing, commissioning and staged service.",
    connect: "Utility/authority, process vendors, contractor, regulator and operator.",
    twin: "Condition, flows/levels, alarms, inspections, spares and renewal forecasting.",
  },
  landscape: {
    site: "Topography, trees/ecology, water, soils, movement, utilities and microclimate.",
    studio: "Levels, routes, plots, planting, materials, lighting and drainage landscape.",
    engineering: "Earthworks, retaining, drainage/SuDS, structures, lighting and irrigation.",
    build: "Seasonal planting, earthworks weather, phased public access and establishment care.",
    connect: "Landowners, ecologists, utilities, contractor and landscape maintainer.",
    twin: "Trees/planting, drainage, lighting, surfaces, inspections and seasonal maintenance.",
  },
  renovation: {
    site: "Existing access, neighbours, utilities, hazardous materials and survey constraints.",
    studio: "Measured existing model, retained/new interfaces and phased occupation.",
    engineering: "Condition, strengthening, services capacity, fire strategy and temporary support.",
    build: "Strip-out, discoveries, protection, phasing, waste and recommissioning.",
    connect: "Owner/occupiers, surveyors, heritage/consent advisers, contractor and operator.",
    twin: "Retained/new assets, warranties, condition history and future intervention records.",
  },
  general: {
    site: "Place, access, ground/water, utilities, climate and constraints for this asset.",
    studio: "Geometry, components, interfaces and drawings for this project type.",
    engineering: "Discipline systems, loads, resilience, safety and independent checking.",
    build: "Quantities, programme, procurement, quality, weather and commissioning.",
    connect: "Client, authority, consultants, contractor, suppliers and operator.",
    twin: "Assets, inspections, warranties, energy, maintenance and renewal.",
  },
};
