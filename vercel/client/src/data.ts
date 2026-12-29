export type Division = {
  id: string;
  code: string;
  name: string;
  tagline: string;
  blurb: string;
  features: string[];
  starterTasks: string[];
  stages: number[];
};

export const DIVISIONS: Division[] = [
  {
    id: "intelligence",
    code: "01",
    name: "Intelligence",
    tagline: "The AI layer across the whole platform",
    blurb:
      "Not one generic chatbot — specialised AI agents for architecture, engineering, site analysis, regulations, cost and construction planning, collaborating through shared project information.",
    features: [
      "AI architectural & engineering assistance",
      "Site and regulations research",
      "Cost estimation assistance",
      "Construction planning",
      "Document & drawing interpretation",
      "Project coordination and automation",
    ],
    starterTasks: ["Generate an Intelligence brief for the current stage", "List the information still missing from this project"],
    stages: [2, 3, 7],
  },
  {
    id: "site",
    code: "02",
    name: "Site",
    tagline: "Understand the place, climate and constraints first",
    blurb:
      "Everything about the place, corridor or crossing: boundaries, terrain/water, real weather and climate, sun, flood, zoning and feasibility.",
    features: [
      "Land identification & boundaries",
      "GIS mapping, terrain & topography",
      "Climate, sunlight & shadow analysis",
      "Flood and drainage risk",
      "Zoning and land-use information",
      "Feasibility and site reports",
    ],
    starterTasks: ["Confirm boundaries/corridor and survey", "Check zoning, consents and approval route", "Assess weather, climate, flood and drainage"],
    stages: [0, 1, 2, 3],
  },
  {
    id: "studio",
    code: "03",
    name: "Studio",
    tagline: "A serious professional design environment",
    blurb:
      "Plans, alignments, sections, massing and BIM components connected to the real project model — for buildings, bridges, roads and infrastructure.",
    features: [
      "2D CAD drafting & 3D modelling",
      "BIM modelling and component libraries",
      "Plans, alignments, elevations & sections",
      "Parametric and generative design",
      "Materials, finishes & documentation",
      "Photorealistic visualisation & walkthroughs",
    ],
    starterTasks: ["Draft concept massing/alignment", "Produce the primary plan or span arrangement", "Prepare client visualisation"],
    stages: [4, 5],
  },
  {
    id: "engineering",
    code: "04",
    name: "Engineering",
    tagline: "Civil, structural and building-services engineering",
    blurb:
      "Civil, structural and MEP systems coordinated with the project model, so a tower, bridge, road or building is designed as one thing.",
    features: [
      "Structural & foundation workflows",
      "Beams, columns and slabs",
      "Electrical, mechanical & HVAC",
      "Plumbing, drainage & fire protection",
      "MEP coordination & clash detection",
      "Analysis, validation and reports",
    ],
    starterTasks: ["Commission structural design", "Coordinate MEP routes with the model", "Run a clash check before validation"],
    stages: [6, 7],
  },
  {
    id: "build",
    code: "05",
    name: "Build",
    tagline: "What it will actually take to build it",
    blurb:
      "Quantity takeoff, bills of quantities, cost estimation, scheduling, procurement and progress tracking — design connected to construction.",
    features: [
      "Quantity takeoff & BOQ",
      "Cost, material & labour estimation",
      "Construction scheduling",
      "Procurement & supplier quotations",
      "Budget and progress tracking",
      "Quality control & risk management",
    ],
    starterTasks: ["Start the bill of quantities", "Get supplier quotations for main materials", "Draft the construction schedule"],
    stages: [8, 9, 10],
  },
  {
    id: "connect",
    code: "06",
    name: "Connect",
    tagline: "The people and businesses of the built environment",
    blurb:
      "Professional profiles, firms, teams, clients and contractors, plus a marketplace of suppliers, manufacturers, materials and equipment.",
    features: [
      "Professional profiles & firms",
      "Team collaboration & communication",
      "Client and contractor connections",
      "Supplier & manufacturer directories",
      "Partner Hub — founder-approved companies partnering with ARCHSPHERE and each other",
      "Building material marketplace",
      "Quotations, approvals & document sharing",
    ],
    starterTasks: ["Invite the project team", "Shortlist contractors", "Find suppliers for key materials"],
    stages: [9, 10, 11],
  },
  {
    id: "twin",
    code: "07",
    name: "Twin",
    tagline: "Useful long after the building is finished",
    blurb:
      "Digital twins, as-built records, asset/inspection management, performance and renewal planning across the asset's whole life.",
    features: [
      "Digital twins & as-built models",
      "Asset and equipment tracking",
      "Systems & energy monitoring",
      "Predictive maintenance",
      "Performance analytics",
      "Renovation and lifecycle planning",
    ],
    starterTasks: ["Capture as-built information at handover", "Register major assets and warranties", "Set inspection and maintenance schedules"],
    stages: [11, 12, 13],
  },
];

export const STAGES = [
  { name: "Land", what: "Identify land, corridor or crossing" },
  { name: "Site", what: "Analyse physical and environmental conditions" },
  { name: "Feasibility", what: "Evaluate development possibilities" },
  { name: "Regulations", what: "Review jurisdiction and approval requirements" },
  { name: "Concept", what: "Develop design concepts and options" },
  { name: "Design", what: "Create 2D, 3D and BIM models" },
  { name: "Engineering", what: "Develop structural and MEP systems" },
  { name: "Validation", what: "Review conflicts, requirements and performance" },
  { name: "Cost", what: "Calculate quantities, budgets and estimates" },
  { name: "Procurement", what: "Source materials, suppliers and equipment" },
  { name: "Construction", what: "Plan, monitor and manage execution" },
  { name: "Handover", what: "Deliver project and as-built information" },
  { name: "Operations", what: "Manage the completed asset" },
  { name: "Maintenance", what: "Monitor performance and maintain assets" },
];

export const AUDIENCES = [
  { who: "Architects & firms", does: "Concept to BIM, documentation, visualisation and collaboration with engineers and clients." },
  { who: "Engineers", does: "Structural, civil and MEP workflows with clash detection, validation and technical reports." },
  { who: "Contractors", does: "Construction planning, site management, progress, procurement and quality control." },
  { who: "Developers & owners", does: "Land feasibility, budgets, design review and asset management after handover." },
  { who: "Quantity surveyors", does: "Takeoffs, bills of quantities, cost estimation, scheduling and variation management." },
  { who: "Students", does: "Practical design exercises, BIM education and AI-assisted learning on real workflows." },
  { who: "Suppliers & manufacturers", does: "Product catalogues, discovery, quotations and procurement opportunities." },
  { who: "Clients, investors & government", does: "Project monitoring, proposals, technical reports, approvals and infrastructure planning." },
];

import { PROJECT_TYPE_OPTIONS, projectFamily } from "../../server/src/projectTypes";
import { CURRENCIES } from "./global";

export { CURRENCIES, PROJECT_TYPE_OPTIONS };
export const PROJECT_TYPES = PROJECT_TYPE_OPTIONS.map((x) => x.value);

/* ---- Settings-driven formatting (see prefs.ts) ----
 * App sets this from the account/device Settings choice; every date,
 * amount and measurement below follows it. Defaults match a fresh
 * account: English (UK) dates, metric units. Amounts always stay in
 * the currency they were recorded in \u2014 the preferred currency seeds
 * new projects and billing, it never silently converts a record. */
let formatLocale = "en-GB";
let formatUnits: "metric" | "imperial" = "metric";
export function setFormatPrefs(prefs: { language: string; units: "metric" | "imperial" }) {
  formatLocale = prefs.language || "en-GB";
  formatUnits = prefs.units;
}
export function currentUnits(): "metric" | "imperial" { return formatUnits; }

/** One clean "City, Country" display from the recorded place fields.
    The record keeps location ("Lagos, Nigeria"), jurisdiction ("Lagos State,
    Nigeria") and country ("Nigeria") separately, and joining all three
    repeated the country — "Lagos, Nigeria, Lagos State, Nigeria, Nigeria".
    The display uses location + country only, dropping any comma-part that
    already appears (case-insensitive), so it reads "Lagos, Nigeria". The
    jurisdiction stays in the record; it is detail, not the display name. */
export function placeLabel(location?: string | null, country?: string | null): string {
  const parts: string[] = [];
  for (const raw of [location ?? "", country ?? ""]) {
    for (const part of raw.split(",").map((p) => p.trim()).filter(Boolean)) {
      if (!parts.some((p) => p.toLowerCase() === part.toLowerCase())) parts.push(part);
    }
  }
  return parts.join(", ");
}

export function money(currency: string, value: number): string {
  try {
    return new Intl.NumberFormat(formatLocale, {
      style: "currency", currency: currency || "NGN",
      currencyDisplay: "code", maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString(formatLocale, { maximumFractionDigits: 0 })}`;
  }
}

/** A length recorded in metres, shown in the chosen units. */
export function fmtLength(metres: number, digits = 1): string {
  if (formatUnits === "imperial") {
    const ft = metres * 3.28084;
    return `${ft.toLocaleString(formatLocale, { maximumFractionDigits: digits })} ft`;
  }
  return `${metres.toLocaleString(formatLocale, { maximumFractionDigits: digits })} m`;
}

/** An area recorded in square metres, shown in the chosen units. */
export function fmtArea(m2: number, digits = 0): string {
  if (formatUnits === "imperial") {
    const sqft = m2 * 10.7639;
    return `${sqft.toLocaleString(formatLocale, { maximumFractionDigits: digits })} ft\u00b2`;
  }
  return `${m2.toLocaleString(formatLocale, { maximumFractionDigits: digits })} m\u00b2`;
}

export function divisionById(id: string): Division {
  return DIVISIONS.find((d) => d.id === id) ?? DIVISIONS[0]!;
}

/* ---- Working-division reference data (templates the user applies, never records) ---- */

export const UNITS = ["m²", "m³", "m", "no.", "item", "kg", "tonne", "bag", "trip", "length", "roll", "set", "day", "sum"];

export const BOQ_SECTIONS = [
  "Preliminaries", "Substructure", "Frame & structure", "Walls / primary structure",
  "Roof / deck / surfacing", "Openings / barriers / interfaces", "Finishes / protective systems", "Plumbing & drainage",
  "Electrical", "Mechanical / HVAC", "External / approach works", "General",
];

export const ROOM_KINDS: { kind: string; width: number; length: number; finish: string; color: string }[] = [
  { kind: "Living room", width: 5, length: 4.5, finish: "Tiles", color: "#2563EB" },
  { kind: "Bedroom", width: 4, length: 3.6, finish: "Tiles", color: "#3B82F6" },
  { kind: "Kitchen", width: 3.6, length: 3, finish: "Tiles", color: "#B45309" },
  { kind: "Bathroom", width: 2.4, length: 1.8, finish: "Wall & floor tiles", color: "#3aa981" },
  { kind: "Dining", width: 4, length: 3.5, finish: "Tiles", color: "#526985" },
  { kind: "Office", width: 4, length: 3.5, finish: "Carpet tiles", color: "#526985" },
  { kind: "Retail / open plan", width: 10, length: 8, finish: "Polished concrete", color: "#B91C1C" },
  { kind: "Staircase", width: 2.4, length: 4.5, finish: "Tiles", color: "#7C90AB" },
  { kind: "Corridor / lobby", width: 5, length: 1.8, finish: "Tiles", color: "#7C90AB" },
  { kind: "Store / utility", width: 2.4, length: 2, finish: "Screed", color: "#7C90AB" },
  { kind: "Plant / services", width: 3, length: 2.5, finish: "Screed", color: "#526985" },
  { kind: "Garage / parking", width: 5.5, length: 5, finish: "Concrete", color: "#172B4D" },
  { kind: "Balcony / terrace", width: 4, length: 1.8, finish: "External tiles", color: "#047857" },
  { kind: "Other", width: 4, length: 3, finish: "", color: "#7C90AB" },
];

export function roomColor(kind: string): string {
  return ROOM_KINDS.find((r) => r.kind === kind)?.color ?? "#7C90AB";
}

export const floorName = (f: number) =>
  f === 0 ? "Ground" : f === 1 ? "First" : f === 2 ? "Second" : f === 3 ? "Third" : `Floor ${f}`;

export const SYSTEMS = [
  { id: "structural", name: "Structural" },
  { id: "civil", name: "Civil" },
  { id: "geotechnical", name: "Geotechnical" },
  { id: "drainage", name: "Drainage & water" },
  { id: "electrical", name: "Electrical" },
  { id: "mechanical", name: "Mechanical / HVAC" },
  { id: "plumbing", name: "Plumbing" },
  { id: "fire", name: "Fire protection" },
  { id: "safety", name: "Safety" },
  { id: "vertical_transport", name: "Vertical transport" },
  { id: "facade", name: "Facade" },
  { id: "utilities", name: "Utilities" },
  { id: "systems", name: "Systems" },
  { id: "commissioning", name: "Commissioning" },
  { id: "operations", name: "Operations" },
  { id: "resilience", name: "Resilience" },
] as const;
export type SystemId = (typeof SYSTEMS)[number]["id"];

export const CHECK_TEMPLATES: Partial<Record<SystemId, string[]>> = {
  structural: [
    "Soil investigation reviewed before foundation design",
    "Foundation type suits bearing capacity and water table",
    "Column grid coordinated with architectural plan and parking",
    "Slab spans and depths checked; long spans flagged for design",
    "Lateral stability system (walls / frames) confirmed",
    "Reinforcement cover and fire rating specified",
    "Expansion / movement joints considered for building length",
  ],
  civil: [
    "Finished floor level set against road and flood level",
    "Surface water drainage route and outfall confirmed",
    "Sewage disposal (sewer / septic + soakaway) sized and sited",
    "Access, turning and parking geometry checked",
    "Retaining structures identified where levels change",
  ],
  electrical: [
    "Load assessment and supply capacity confirmed with utility",
    "Distribution board locations coordinated with plan",
    "Generator / inverter / solar provision sized and sited",
    "Earthing and lightning protection specified",
    "Containment routes coordinated with structure and ceilings",
    "Lighting and small power layouts issued for review",
  ],
  mechanical: [
    "Cooling loads estimated room by room",
    "Outdoor units / AHU positions agreed with architecture",
    "Duct and pipe routes checked against beams and ceiling voids",
    "Ventilation for kitchens, bathrooms and plant rooms",
    "Condensate drainage routed for every indoor unit",
  ],
  plumbing: [
    "Water source and storage (borehole / mains / tanks) sized",
    "Wet rooms stacked or transfer drainage designed",
    "Soil and waste stacks coordinated with structure",
    "Water pressure and booster pump requirement checked",
    "Rainwater goods sized for roof area",
  ],
  drainage: [
    "Surface water route, falls and outfall confirmed",
    "Foul drainage route and connection / septic position confirmed",
    "Roof drainage and rainwater goods sized for roof area",
    "Manhole / inspection chamber positions coordinated with plan",
    "Flood level, finished floor level and backflow protection checked",
  ],
  fire: [
    "Escape routes and travel distances checked",
    "Staircase enclosure and fire doors specified",
    "Detection and alarm provision agreed",
    "Extinguishers / hose reels / hydrant requirement confirmed locally",
    "Fire service access around the building checked",
  ],
};

export const SCHEDULE_TEMPLATE: { name: string; weeks: number }[] = [
  { name: "Approvals & mobilisation", weeks: 4 },
  { name: "Substructure / foundations", weeks: 6 },
  { name: "Primary structure / frame", weeks: 10 },
  { name: "Roofing & weathertight", weeks: 4 },
  { name: "Walls / systems first fix", weeks: 8 },
  { name: "Linings, screeds & ceilings", weeks: 6 },
  { name: "Finishes & second fix", weeks: 8 },
  { name: "External works & services connections", weeks: 4 },
  { name: "Snagging, testing & handover", weeks: 3 },
];

export const PROC_STATUSES = [
  { id: "quoted", name: "Quoted" },
  { id: "ordered", name: "Ordered" },
  { id: "in_transit", name: "In transit" },
  { id: "delivered", name: "Delivered" },
  { id: "installed", name: "Installed" },
] as const;

export const DOC_CATEGORIES = [
  "Architectural drawings", "Structural drawings", "MEP drawings",
  "Models", "Engineering documents",
  "Site documents", "Site reports", "Survey & title", "Specifications", "Reports",
  "BOQs", "Contracts", "Quotations", "Purchase orders", "Invoices", "Inspection records",
  "Correspondence", "Approvals & permits", "Handover documents",
  "Images", "Site photos", "Drawings", "Structural / MEP", "Quotations & contracts", "Other",
];

export const TEAM_ROLES = [
  "Client", "Architect", "Civil engineer", "Structural engineer", "Bridge engineer",
  "Highway engineer", "Geotechnical engineer", "Hydrology / drainage engineer",
  "MEP engineer", "Fire engineer", "Facade engineer", "Vertical transport consultant",
  "Quantity surveyor", "Project manager", "Main contractor", "Site supervisor",
  "Supplier", "Planning consultant", "Interior designer", "Landscape architect",
  "Commissioning manager", "Operator / maintainer", "Surveyor", "Other",
];

export const DIRECTORY_KINDS = [
  { id: "supplier", name: "Supplier" },
  { id: "manufacturer", name: "Manufacturer" },
  { id: "firm", name: "Firm" },
  { id: "contractor", name: "Contractor" },
  { id: "professional", name: "Professional" },
] as const;

export const PRODUCT_CATEGORIES = [
  "Cement & aggregates", "Concrete & precast", "Masonry", "Steel & reinforcement",
  "Structural steel / fabrication", "Timber & formwork", "Facade & glazing",
  "Roofing / waterproofing", "Bridge bearings & joints", "Pavement & surfacing",
  "Drainage & pipes", "Doors & windows", "Electrical", "Plumbing & sanitary",
  "Paint & finishes", "Tiles & flooring", "HVAC", "Lifts / vertical transport",
  "Solar & power", "Plant & equipment", "Equipment hire", "External works", "General",
];

export const ASSET_SYSTEMS = [
  "Structure", "Roof / deck", "Facade", "HVAC", "Electrical", "Generator / power",
  "Plumbing & water", "Lift / vertical transport", "Fire protection", "Security / CCTV",
  "Bearings & joints", "Drainage", "Pavement", "Lighting & signals",
  "Track / marine systems", "Process plant", "Landscape", "General",
];

export const ORIENTATIONS = ["North", "North-east", "East", "South-east", "South", "South-west", "West", "North-west"];

export const UTILITIES = ["Mains water", "Well / borehole", "Grid power", "Sewer", "Fibre internet", "Gas", "Storm drainage", "District heating/cooling"];

export function compactMoney(currency: string, value: number): string {
  const abs = Math.abs(value);
  const num = (v: number, digits: number) =>
    v.toLocaleString(formatLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (abs >= 1e9) return `${currency} ${num(value / 1e9, 2)}bn`;
  if (abs >= 1e6) return `${currency} ${num(value / 1e6, 1)}m`;
  if (abs >= 1e3) return `${currency} ${num(value / 1e3, 0)}k`;
  return money(currency, value);
}

export function fmtDate(date: string | null | undefined): string {
  if (!date) return "—";
  return new Date(`${date}T00:00:00`).toLocaleDateString(formatLocale, {
    day: "numeric", month: "short", year: "numeric",
  });
}

export function daysFrom(today: string, date: string): number {
  return Math.round(
    (new Date(`${date}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86400000,
  );
}

export function dueLabel(days: number): string {
  if (days < -1) return `${-days} days overdue`;
  if (days === -1) return "1 day overdue";
  if (days === 0) return "Due today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}


/** Type-specific starting templates. These are editable starting points,
 * never a claim that a code, price or design requirement applies. */
export function boqSectionsForType(type: string): string[] {
  const family = projectFamily(type);
  if (family === "bridge") return ["Preliminaries & traffic/navigation management", "Earthworks & approaches", "Foundations / piles", "Piers & abutments", "Bearings & movement joints", "Deck / superstructure", "Waterproofing & surfacing", "Drainage", "Parapets, barriers & lighting", "Testing, inspection & handover"];
  if (family === "road") return ["Preliminaries & traffic management", "Earthworks", "Drainage", "Sub-base & pavement", "Kerbs, footways & cycleways", "Structures", "Lighting, signals & signs", "Road markings", "Landscaping & fencing", "Testing & handover"];
  if (family === "tower") return ["Preliminaries & vertical logistics", "Substructure & foundations", "Core & frame", "Facade", "Vertical transport", "Mechanical, electrical & plumbing", "Fire & life safety", "Finishes & fit-out", "Roof plant", "External works", "Commissioning & handover"];
  if (family === "transport" || family === "infrastructure") return ["Preliminaries & enabling works", "Earthworks / marine works", "Foundations & structures", "Main civil works", "Systems / process plant", "Power, control & communications", "Drainage & environmental controls", "Access & safety systems", "Testing & commissioning", "Handover"];
  if (family === "landscape") return ["Preliminaries", "Earthworks & levels", "Drainage / SuDS", "Hard landscape", "Planting", "Lighting & furniture", "Structures", "Irrigation", "Establishment & handover"];
  if (family === "industrial") return ["Preliminaries", "Substructure & slab", "Frame & envelope", "Docks & doors", "Power & cooling", "Fire & life safety", "Process interfaces", "Yard & drainage", "Commissioning & handover"];
  if (family === "public") return ["Preliminaries", "Substructure", "Frame & envelope", "Specialist departments / spaces", "Mechanical, electrical & plumbing", "Fire & life safety", "Resilience systems", "Finishes & fit-out", "External works", "Validation, commissioning & handover"];
  return BOQ_SECTIONS;
}

export function scheduleTemplateForType(type: string): { name: string; weeks: number }[] {
  const family = projectFamily(type);
  if (family === "bridge") return [
    { name: "Investigations, consents & enabling works", weeks: 8 },
    { name: "Foundations / piles", weeks: 12 },
    { name: "Piers & abutments", weeks: 12 },
    { name: "Deck fabrication & erection", weeks: 16 },
    { name: "Bearings, joints, waterproofing & surfacing", weeks: 6 },
    { name: "Drainage, barriers & lighting", weeks: 5 },
    { name: "Approaches & tie-ins", weeks: 6 },
    { name: "Load testing, inspection & opening", weeks: 4 },
  ];
  if (family === "road") return [
    { name: "Enabling works & utilities", weeks: 8 },
    { name: "Earthworks", weeks: 14 },
    { name: "Drainage & structures", weeks: 12 },
    { name: "Sub-base & pavement", weeks: 12 },
    { name: "Junctions, lighting & signals", weeks: 8 },
    { name: "Markings, signs & landscaping", weeks: 5 },
    { name: "Safety audit & opening", weeks: 3 },
  ];
  if (family === "tower") return [
    { name: "Substructure & foundations", weeks: 16 },
    { name: "Core & frame cycle", weeks: 40 },
    { name: "Facade", weeks: 30 },
    { name: "Vertical transport", weeks: 20 },
    { name: "MEP risers & plant", weeks: 30 },
    { name: "Fit-out by zone", weeks: 24 },
    { name: "Commissioning & handover", weeks: 10 },
  ];
  if (family === "transport" || family === "infrastructure") return [
    { name: "Investigations & enabling works", weeks: 8 },
    { name: "Main civil works", weeks: 24 },
    { name: "Systems / process installation", weeks: 18 },
    { name: "Power, control & communications", weeks: 12 },
    { name: "Testing & commissioning", weeks: 8 },
    { name: "Operational readiness & handover", weeks: 6 },
  ];
  return SCHEDULE_TEMPLATE;
}

export function checkTemplatesForType(type: string): { system: string; title: string }[] {
  const family = projectFamily(type);
  if (family === "bridge") return [
    { system: "civil", title: "Hydrology, flood level and scour basis recorded" },
    { system: "structural", title: "Span arrangement, loads and load path reviewed" },
    { system: "structural", title: "Bearings, movement and thermal expansion allowed for" },
    { system: "civil", title: "Clearance, navigation/traffic envelope and approach geometry checked" },
    { system: "structural", title: "Wind, fatigue and dynamic response route agreed" },
    { system: "drainage", title: "Deck drainage and discharge route checked" },
    { system: "safety", title: "Parapets, barriers, inspection and maintenance access reviewed" },
    { system: "geotechnical", title: "Ground model and foundation basis recorded" },
  ];
  if (family === "road") return [
    { system: "civil", title: "Alignment, sight distance and junction geometry reviewed" },
    { system: "drainage", title: "Catchments, drainage capacity and outfalls checked" },
    { system: "geotechnical", title: "Earthworks, slopes and pavement foundation reviewed" },
    { system: "civil", title: "Pavement design traffic and materials basis recorded" },
    { system: "safety", title: "Road safety, lighting, signs and vulnerable users reviewed" },
    { system: "utilities", title: "Utility diversions and protection agreed" },
  ];
  if (family === "tower") return [
    { system: "structural", title: "Lateral stability, drift and acceleration route agreed" },
    { system: "structural", title: "Wind exposure and facade pressure basis recorded" },
    { system: "vertical_transport", title: "Lift traffic, zoning and evacuation strategy reviewed" },
    { system: "fire", title: "Refuge, smoke control and evacuation reviewed" },
    { system: "mechanical", title: "Stack effect, risers and plant zoning reviewed" },
    { system: "facade", title: "Facade movement, access and replacement strategy checked" },
    { system: "geotechnical", title: "Foundation settlement and groundwater basis recorded" },
  ];
  if (family === "transport" || family === "infrastructure") return [
    { system: "civil", title: "Alignment/process capacity and interfaces reviewed" },
    { system: "geotechnical", title: "Ground/water model and temporary works basis recorded" },
    { system: "safety", title: "Operational safety, egress and emergency systems reviewed" },
    { system: "systems", title: "Power, control, communications and resilience reviewed" },
    { system: "drainage", title: "Flood, drainage and environmental discharge checked" },
    { system: "commissioning", title: "Testing, assurance and operational readiness route agreed" },
  ];
  if (family === "public") return [
    ...Object.entries(CHECK_TEMPLATES).flatMap(([system, titles]) => titles.map((title) => ({ system, title }))),
    { system: "operations", title: "Service continuity and phased occupation reviewed" },
    { system: "resilience", title: "Backup power/water and critical-system resilience recorded" },
  ];
  if (family === "industrial") return [
    { system: "structural", title: "Frame, clear height and floor loading reviewed" },
    { system: "civil", title: "Yard, dock and heavy-vehicle geometry checked" },
    { system: "fire", title: "Fire strategy, compartmentation and escape reviewed" },
    { system: "electrical", title: "Power capacity and resilience recorded" },
    { system: "mechanical", title: "Ventilation/cooling and process interfaces reviewed" },
    { system: "drainage", title: "Surface water, foul/process drainage and spill control checked" },
  ];
  return Object.entries(CHECK_TEMPLATES).flatMap(([system, titles]) => titles.map((title) => ({ system, title })));
}

export type SpaceKind = { kind: string; width: number; length: number; finish: string; color: string };

export function spaceKindsForType(type: string): SpaceKind[] {
  const family = projectFamily(type);
  const make = (kind: string, width = 8, length = 5, finish = "", color = "#2563EB"): SpaceKind => ({ kind, width, length, finish, color });
  if (family === "bridge") return [make("Deck segment", 30, 12, "Deck / surfacing"), make("Span", 40, 12), make("Pier", 4, 12, "Concrete", "#7C90AB"), make("Abutment", 8, 14, "Concrete", "#172B4D"), make("Approach", 25, 10, "Pavement", "#B45309"), make("Bearing zone", 3, 8), make("Drainage zone", 20, 2, "Drainage", "#3aa981"), make("Inspection access", 10, 2)];
  if (family === "road") return [make("Carriageway segment", 50, 14, "Pavement"), make("Junction", 30, 30, "Pavement", "#B45309"), make("Drainage zone", 50, 3, "Drainage", "#3aa981"), make("Footway / cycleway", 50, 4), make("Utility corridor", 50, 3, "", "#526985"), make("Structure", 20, 12), make("Lighting zone", 50, 2), make("Landscape strip", 50, 5, "Planting", "#047857")];
  if (family === "tower") return [make("Typical floor", 35, 25), make("Core", 12, 10, "", "#B45309"), make("Plant level", 30, 22, "Plant", "#526985"), make("Refuge level", 30, 22), make("Podium", 45, 35), make("Lobby", 20, 14), make("Roof plant", 18, 12, "Plant"), make("Facade zone", 35, 2, "Facade", "#3B82F6")];
  if (family === "transport" || family === "infrastructure") return [make("Alignment segment", 50, 12), make("Structure", 20, 12), make("Systems room", 10, 6, "Plant"), make("Access zone", 20, 6), make("Chamber / shaft", 5, 5), make("Plant area", 20, 14, "Plant", "#526985"), make("Safety zone", 15, 6), make("External works", 30, 15)];
  if (/hospital|healthcare/i.test(type)) return [make("Ward", 18, 12), make("Emergency", 20, 14), make("Theatre", 9, 8), make("Imaging", 10, 8), make("Clinic", 14, 10), make("Plant", 12, 8, "Plant"), make("Staff area", 12, 8), make("Public area", 16, 10)];
  if (/school|university|education/i.test(type)) return [make("Classroom", 8, 7), make("Hall", 20, 14), make("Laboratory", 12, 9), make("Sports", 30, 18), make("Dining", 18, 12), make("Admin", 12, 8), make("Library", 16, 12), make("Plant", 8, 6, "Plant")];
  if (/hotel|hospitality/i.test(type)) return [make("Guestroom floor", 35, 18), make("Lobby", 20, 14), make("Restaurant / bar", 18, 12), make("Function space", 24, 16), make("Back of house", 18, 12), make("Plant", 12, 8, "Plant"), make("Spa / leisure", 18, 12), make("Parking", 35, 25, "Concrete")];
  if (family === "industrial") return [make("Production hall", 60, 35), make("Warehouse bay", 40, 30), make("Loading dock", 30, 8), make("Plant", 15, 10, "Plant"), make("Office", 18, 12), make("Yard", 50, 30, "Concrete"), make("Storage", 30, 20), make("Welfare", 12, 8)];
  if (family === "landscape") return [make("Plot", 40, 30), make("Street", 60, 12, "Pavement"), make("Public square", 35, 30), make("Park", 60, 45, "Planting", "#047857"), make("Drainage landscape", 40, 15, "SuDS", "#3aa981"), make("Play area", 20, 15), make("Planting zone", 30, 12, "Planting"), make("Utility corridor", 50, 4)];
  return ROOM_KINDS;
}

export function assetSystemsForType(type: string): string[] {
  const family = projectFamily(type);
  if (family === "bridge") return ["Structure", "Bearings & joints", "Drainage", "Lighting & signals", "Parapets / barriers", "Coatings", "Scour protection", "Other"];
  if (family === "road") return ["Pavement", "Drainage", "Lighting & signals", "Structures", "Signs & markings", "Landscape", "Other"];
  if (family === "tower") return ["Structure", "Facade", "Lift / vertical transport", "HVAC", "Electrical", "Fire safety", "Plumbing", "Roof / deck", "Other"];
  if (family === "transport" || family === "infrastructure") return ["Structure", "Process plant", "Electrical", "Control systems", "Drainage", "Track / marine systems", "Safety systems", "Other"];
  return ASSET_SYSTEMS;
}

export function starterTasksForType(type: string, division: string): string[] {
  const base = divisionById(division).starterTasks;
  const family = projectFamily(type);
  if (family === "bridge") {
    const map: Record<string, string[]> = {
      site: ["Record crossing and alignment — Water/road/rail crossing, flood/navigation limits, access and utilities.", "Commission ground and hydrology inputs — Boreholes, flood levels, scour and environmental constraints with dated sources."],
      studio: ["Set span arrangement — Total length, spans, deck width, clearance and approach geometry.", "Model piers and inspection access — Components that quantities and maintenance can read."],
      engineering: ["Apply bridge checks — Loads, bearings, movement, scour, wind/fatigue and drainage.", "Agree temporary works route — Erection, closures/possessions and weather limits."],
      build: ["Price bridge packages — Foundations, piers, deck, bearings, surfacing and approaches from recorded quotes.", "Programme weather windows — Water, wind and temperature limits for erection and concrete."],
      connect: ["Name bridge specialists — Geotechnical, hydraulic, fabrication, authority and checker.", "Request specialist quotations — Bearings, joints, steel/precast and barriers with dates."],
      twin: ["Register inspection assets — Bearings, joints, drainage, coatings and scour protection.", "Set inspection cycle — Principal/general inspections and post-storm checks."],
    };
    return map[division] ?? base;
  }
  if (family === "tower") {
    const map: Record<string, string[]> = {
      site: ["Record microclimate and neighbours — Wind, overshadowing, transport, utilities and craneage.", "Test tower feasibility — Height, cores, floor plate, parking/servicing and planning envelope."],
      studio: ["Model typical floor and core — Floor plate, core, refuge/plant levels and facade grid.", "Set vertical zoning — Lifts, risers, plant and occupation by zone."],
      engineering: ["Apply tower checks — Wind, drift, foundations, lifts, fire and stack effect.", "Agree facade strategy — Movement, access, replacement and weather performance."],
      build: ["Programme core and facade cycles — Hoisting, weather limits and zone commissioning.", "Price vertical packages — Facade, lifts, risers and plant from recorded quotes."],
      connect: ["Name tower specialists — Wind, facade, vertical transport, fire and checker.", "Request long-lead quotations — Lifts, facade, generators and major plant."],
      twin: ["Register vertical assets — Lifts, facade access, plant by zone and meters.", "Plan replacement logistics — Access, craneage and tenant/occupier impact."],
    };
    return map[division] ?? base;
  }
  if (family === "road" || family === "transport" || family === "infrastructure") {
    const map: Record<string, string[]> = {
      site: ["Record corridor and constraints — Land, utilities, water, ecology, access and operating boundary.", "Test capacity and phasing — Demand/capacity, closures, outages and staged opening."],
      studio: ["Model alignment and components — Segments, structures, drainage, systems and access zones.", "Coordinate interfaces — Utilities, structures, operations and neighbouring assets."],
      engineering: ["Apply civil/systems checks — Geometry/capacity, ground, drainage, safety and resilience.", "Agree temporary works — Traffic/possessions/outages and weather limits."],
      build: ["Price civil packages — Earthworks, drainage, structures, systems and surfacing from recorded quotes.", "Programme seasonal windows — Earthworks, paving, water and temperature constraints."],
      connect: ["Name authority and specialists — Operator, regulator, utilities, geotechnical and checker.", "Request specialist quotations — Systems, structures, surfacing and traffic/possession support."],
      twin: ["Register linear assets — Pavement/track, drainage, structures, lighting and systems.", "Set condition inspections — Routine, principal and post-weather inspections."],
    };
    return map[division] ?? base;
  }
  return base;
}
