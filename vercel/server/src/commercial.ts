/**
 * The ARCHSPHERE commercial catalogue — the founder's proposed launch
 * prices (22 Dec 2026), validated against operating costs, demand and
 * actual capabilities before they are treated as final. Annual billing
 * carries a 15% discount. Regional prices are set per market; until a
 * regional price is published, billing stays in the launch currency
 * (NGN) rather than converting at an invented exchange rate.
 */

export const ANNUAL_DISCOUNT_PCT = 15;
export const LAUNCH_CURRENCY = "NGN";

export type PlanCategory = "individual" | "company" | "supplier";

export type Plan = {
  key: string;
  category: PlanCategory;
  name: string;
  audience: string;
  /** Monthly price in NGN. Per paid seat for company plans. Null = custom. */
  monthlyPrice: number | null;
  perSeat: boolean;
  minSeats: number;
  /** Included AI credits per month (per seat for company plans). */
  aiCreditsMonthly: number;
  /** Project limit; null = unlimited within fair use. */
  projectLimit: number | null;
  storageMb: number;
  features: string[];
};

export const PLANS: Plan[] = [
  {
    key: "explorer", category: "individual", name: "Explorer",
    audience: "Anyone discovering ARCHSPHERE",
    monthlyPrice: 0, perSeat: false, minSeats: 1,
    aiCreditsMonthly: 20, projectLimit: 2, storageMb: 100,
    features: [
      "Basic personal account and project dashboard",
      "Up to 2 projects, 100 MB document storage",
      "Basic document and model viewing",
      "Limited AI assistance (20 credits/month)",
      "Selected basic tools and introductory resources",
    ],
  },
  {
    key: "student", category: "individual", name: "Student",
    audience: "Architecture, engineering, QS and construction students",
    monthlyPrice: 2500, perSeat: false, minSeats: 1,
    aiCreditsMonthly: 100, projectLimit: 10, storageMb: 500,
    features: [
      "Personal project workspace (up to 10 projects)",
      "Educational design and learning resources",
      "Basic Studio tools; model and drawing viewing",
      "AI assistance (100 credits/month)",
      "Personal portfolio and project records",
      "Downloadable learning and project documents",
    ],
  },
  {
    key: "professional", category: "individual", name: "Individual Professional",
    audience: "Independent architects, engineers, QS and consultants",
    monthlyPrice: 15000, perSeat: false, minSeats: 1,
    aiCreditsMonthly: 1000, projectLimit: null, storageMb: 10240,
    features: [
      "Professional project workspace, unlimited projects",
      "All available professional divisions",
      "Site and feasibility workflows",
      "Professional document management (10 GB)",
      "Design and model tools; BOQ and cost management",
      "Professional AI assistance (1,000 credits/month)",
      "Revisions and history; drawing/report generation",
      "PDF export and printing; project reporting",
    ],
  },
  {
    key: "team", category: "company", name: "Professional Team",
    audience: "Practices and teams that work together daily",
    monthlyPrice: 12000, perSeat: true, minSeats: 5,
    aiCreditsMonthly: 1000, projectLimit: null, storageMb: 51200,
    features: [
      "Dedicated company workspace and shared projects",
      "Employee accounts, assignments, roles and permissions",
      "Shared documents and drawings; review and approval workflows",
      "Project activity history and team communication",
      "Shared AI allowances (1,000 credits/seat/month)",
      "Project reporting and company administration",
    ],
  },
  {
    key: "business", category: "company", name: "Business",
    audience: "Established firms, contractors and developers",
    monthlyPrice: 25000, perSeat: true, minSeats: 10,
    aiCreditsMonthly: 2500, projectLimit: null, storageMb: 204800,
    features: [
      "Everything in Professional Team",
      "Advanced company administration; multiple project teams",
      "Expanded collaboration, permissions and workflow management",
      "Advanced reporting and analytics; expanded oversight",
      "Higher storage (200 GB) and AI allowances (2,500/seat/month)",
      "Advanced document/revision management; priority support",
      "Supported advanced integrations; extensive activity records",
    ],
  },
  {
    key: "enterprise", category: "company", name: "Enterprise",
    audience: "Major companies, government and multinational organisations",
    monthlyPrice: null, perSeat: true, minSeats: 1,
    aiCreditsMonthly: 0, projectLimit: null, storageMb: 0,
    features: [
      "Custom organisation configuration and security",
      "Advanced access management; custom integrations",
      "Dedicated onboarding and support",
      "Custom storage and processing allowances",
      "Enterprise reporting; negotiated seats; SLAs where available",
    ],
  },
  {
    key: "supplier_basic", category: "supplier", name: "Basic Listing",
    audience: "Suppliers and service providers joining Connect",
    monthlyPrice: 0, perSeat: false, minSeats: 1,
    aiCreditsMonthly: 0, projectLimit: null, storageMb: 100,
    features: [
      "Business profile and contact information",
      "Limited product/service listings",
      "Enquiry information and basic marketplace visibility",
    ],
  },
  {
    key: "supplier_professional", category: "supplier", name: "Professional Supplier",
    audience: "Suppliers building a real catalogue",
    monthlyPrice: 10000, perSeat: false, minSeats: 1,
    aiCreditsMonthly: 100, projectLimit: null, storageMb: 2048,
    features: [
      "Expanded business profile and larger catalogue",
      "Product photographs, descriptions and specifications",
      "Enquiry and quotation management",
      "Basic performance analytics; improved visibility",
    ],
  },
  {
    key: "supplier_premium", category: "supplier", name: "Premium Supplier",
    audience: "Suppliers who want maximum presentation",
    monthlyPrice: 30000, perSeat: false, minSeats: 1,
    aiCreditsMonthly: 500, projectLimit: null, storageMb: 10240,
    features: [
      "Expanded company profile and larger catalogue",
      "Advanced enquiry management and performance analytics",
      "Multiple staff accounts, subject to limits",
      "Featured listing opportunities (always labelled)",
      "Enhanced presentation and advanced supplier reporting",
    ],
  },
];

export const planByKey = (key: string): Plan =>
  PLANS.find((p) => p.key === key) ?? PLANS[0]!;

/** Period total for a plan. Annual = 12 months less 15%. */
export function planAmount(plan: Plan, cycle: "monthly" | "annual", seats: number): number {
  if (plan.monthlyPrice == null) return 0;
  const monthly = plan.monthlyPrice * (plan.perSeat ? Math.max(seats, plan.minSeats) : 1);
  return cycle === "annual" ? Math.round(monthly * 12 * (1 - ANNUAL_DISCOUNT_PCT / 100)) : monthly;
}

export const COMMISSION_RANGES = {
  materials: { label: "Building material purchases", min: 1, max: 3 },
  equipment_rental: { label: "Equipment rental", min: 2, max: 4 },
  professional_services: { label: "Professional services", min: 3, max: 5 },
} as const;

/** Hypothetical scenario from the founder's model — illustrative only. */
export const ILLUSTRATIVE_REVENUE = [
  { label: "200 Individual Professional users × ₦15,000", monthly: 3_000_000 },
  { label: "20 Professional Teams × ₦60,000", monthly: 1_200_000 },
  { label: "5 Businesses × ₦250,000", monthly: 1_250_000 },
  { label: "100 Professional Suppliers × ₦10,000", monthly: 1_000_000 },
  { label: "30 Premium Suppliers × ₦30,000", monthly: 900_000 },
];

export const MATERIALS = [
  "Cement", "Reinforcement steel", "Structural steel", "Sand", "Granite",
  "Blocks", "Bricks", "Roofing sheets", "Timber", "Tiles", "Paint", "Glass",
  "Aluminium", "Electrical cables", "Plumbing materials", "Pipes and fittings",
  "Doors and windows", "Concrete products", "Insulation", "Finishing materials",
];

/**
 * How a BOQ line is recognised as belonging to a material category for
 * market-exposure matching: whole-word/phrase terms for that category,
 * never just the first word of the material name (which matched e.g.
 * "structural" anything, or "doors" lines against "Doors and windows"
 * prices by accident of wording). Order matters: reinforcement is
 * checked before structural steel so "steel reinforcement" lands right.
 */
export const MATERIAL_MATCHERS: { material: string; terms: string[] }[] = [
  { material: "Cement", terms: ["cement", "opc", "portland cement"] },
  { material: "Reinforcement steel", terms: ["reinforcement", "rebar", "reinforcing steel", "reinforcing bar", "reinforcing bars", "steel reinforcement", "high yield steel", "mild steel bar"] },
  { material: "Structural steel", terms: ["structural steel", "steel section", "steel beam", "steel column", "steel frame", "steel truss", "universal beam", "universal column", "i-beam", "h-beam"] },
  { material: "Sand", terms: ["sand", "sharp sand", "plaster sand", "filling sand"] },
  { material: "Granite", terms: ["granite", "crushed stone", "aggregates", "aggregate"] },
  { material: "Blocks", terms: ["block", "blocks", "blockwork", "sandcrete", "hollow block", "solid block"] },
  { material: "Bricks", terms: ["brick", "bricks", "brickwork", "clay brick"] },
  { material: "Roofing sheets", terms: ["roofing sheet", "roofing sheets", "roof sheet", "corrugated sheet", "aluminium roofing", "aluminum roofing", "stone-coated", "roof tiles", "roofing tiles"] },
  { material: "Timber", terms: ["timber", "lumber", "hardwood", "softwood", "plywood", "wooden", "wood"] },
  { material: "Tiles", terms: ["tile", "tiles", "tiling", "ceramic tile", "porcelain tile", "floor tile", "wall tile"] },
  { material: "Paint", terms: ["paint", "painting", "emulsion", "gloss paint", "primer"] },
  { material: "Glass", terms: ["glass", "glazing", "glazed"] },
  { material: "Aluminium", terms: ["aluminium", "aluminum", "aluminium profile", "aluminum profile"] },
  { material: "Electrical cables", terms: ["cable", "cables", "electrical cable", "wiring", "armoured cable", "armored cable", "conduit"] },
  { material: "Plumbing materials", terms: ["plumbing", "sanitary ware", "sanitaryware", "water closet", "wash hand basin", "shower tray", "bath tub", "bathtub"] },
  { material: "Pipes and fittings", terms: ["pipe", "pipes", "pvc pipe", "upvc", "pipe fitting", "pipe fittings", "drainage pipe", "soil pipe", "waste pipe"] },
  { material: "Doors and windows", terms: ["door", "doors", "window", "windows", "door frame", "window frame", "casement"] },
  { material: "Concrete products", terms: ["concrete", "precast", "ready-mix", "ready mix", "mass concrete", "reinforced concrete"] },
  { material: "Insulation", terms: ["insulation", "insulant", "thermal insulation", "acoustic insulation", "rockwool", "glasswool", "polystyrene"] },
  { material: "Finishing materials", terms: ["finishing", "finishes", "plaster", "plastering", "screed", "render", "rendering", "skirting", "ceiling board", "pop ceiling", "gypsum"] },
];

/** The material category a BOQ line belongs to, or null. Whole-word only. */
export function materialCategoryFor(text: string): string | null {
  const hay = ` ${text.toLowerCase().replace(/[^a-z0-9-]+/g, " ")} `;
  for (const { material, terms } of MATERIAL_MATCHERS) {
    for (const term of terms) {
      if (hay.includes(` ${term} `) || hay.includes(` ${term}s `)) return material;
    }
  }
  return null;
}

export const ECONOMIC_INDICATORS = [
  "Inflation rate", "Exchange rate", "Construction material price index",
  "Labour cost", "Fuel price", "Transportation cost", "Import duty / tariff",
  "Interest rate", "Local tax rate", "Import dependency", "Supply-chain condition",
  "Material availability", "Regional construction demand",
];

/**
 * Regional pricing strategy — NOT a published price list. No regional
 * prices exist yet: billing stays in NGN at the launch catalogue above
 * and no currency conversion is invented (Phase 6 honesty rule).
 */
export const REGIONS = [
  { name: "Nigeria", currency: "NGN", note: "Launch market — the catalogue prices above are the Nigerian launch prices, billed in NGN." },
  { name: "Ghana & other African markets", currency: "Not yet published", note: "No regional price list is published yet. Billing stays NGN; a local price will be set per market before it is ever charged." },
  { name: "United Kingdom & Europe", currency: "Not yet published", note: "No regional price list is published yet. Billing stays NGN until GBP/EUR prices are published with local tax and payment arrangements." },
  { name: "United States & Canada", currency: "Not yet published", note: "No regional price list is published yet. Billing stays NGN until USD/CAD prices are published." },
  { name: "Other international markets", currency: "Not yet published", note: "Regional pricing arrives market by market as ARCHSPHERE expands. Until a price is published for a market, billing stays NGN and agreed amounts never move with short-term FX." },
];
