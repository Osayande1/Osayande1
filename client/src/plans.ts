/**
 * Display copy of the commercial catalogue. The server
 * (server/src/commercial.ts) is authoritative for amounts charged;
 * these figures mirror the founder's proposed launch prices.
 * Annual billing = 12 months less 15%.
 */
export const ANNUAL_DISCOUNT_PCT = 15;

export type PlanInfo = {
  key: string;
  category: "individual" | "company" | "supplier";
  name: string;
  audience: string;
  monthlyPrice: number | null;
  perSeat: boolean;
  minSeats: number;
  aiCreditsMonthly: number;
  projectLimit: number | null;
  storageMb: number;
  features: string[];
};

export const PLANS: PlanInfo[] = [
  { key: "explorer", category: "individual", name: "Explorer", audience: "Anyone discovering ARCHSPHERE",
    monthlyPrice: 0, perSeat: false, minSeats: 1, aiCreditsMonthly: 20, projectLimit: 2, storageMb: 100,
    features: ["Basic personal account and project dashboard", "Up to 2 projects, 100 MB document storage", "Basic document and model viewing", "Limited AI assistance (20 credits/month)", "Selected basic tools and introductory resources"] },
  { key: "student", category: "individual", name: "Student", audience: "Architecture, engineering, QS and construction students",
    monthlyPrice: 2500, perSeat: false, minSeats: 1, aiCreditsMonthly: 100, projectLimit: 10, storageMb: 500,
    features: ["Personal project workspace (up to 10 projects)", "Educational design and learning resources", "Basic Studio tools; model and drawing viewing", "AI assistance (100 credits/month)", "Personal portfolio and project records", "Downloadable learning and project documents"] },
  { key: "professional", category: "individual", name: "Individual Professional", audience: "Independent architects, engineers, QS and consultants",
    monthlyPrice: 15000, perSeat: false, minSeats: 1, aiCreditsMonthly: 1000, projectLimit: null, storageMb: 10240,
    features: ["Professional project workspace, unlimited projects", "All available professional divisions", "Site and feasibility workflows", "Professional document management (10 GB)", "Design and model tools; BOQ and cost management", "Professional AI assistance (1,000 credits/month)", "Revisions and history; drawing/report generation", "PDF export and printing; project reporting"] },
  { key: "team", category: "company", name: "Professional Team", audience: "Practices and teams that work together daily",
    monthlyPrice: 12000, perSeat: true, minSeats: 5, aiCreditsMonthly: 1000, projectLimit: null, storageMb: 51200,
    features: ["Dedicated company workspace and shared projects", "Employee accounts, assignments, roles and permissions", "Shared documents and drawings; review and approval workflows", "Project activity history and team communication", "Shared AI allowances (1,000 credits/seat/month)", "Project reporting and company administration"] },
  { key: "business", category: "company", name: "Business", audience: "Established firms, contractors and developers",
    monthlyPrice: 25000, perSeat: true, minSeats: 10, aiCreditsMonthly: 2500, projectLimit: null, storageMb: 204800,
    features: ["Everything in Professional Team", "Advanced company administration; multiple project teams", "Expanded collaboration, permissions and workflow management", "Advanced reporting and analytics; expanded oversight", "Higher storage (200 GB) and AI allowances (2,500/seat/month)", "Advanced document/revision management; priority support", "Supported advanced integrations; extensive activity records"] },
  { key: "enterprise", category: "company", name: "Enterprise", audience: "Major companies, government and multinational organisations",
    monthlyPrice: null, perSeat: true, minSeats: 1, aiCreditsMonthly: 0, projectLimit: null, storageMb: 0,
    features: ["Custom organisation configuration and security", "Advanced access management; custom integrations", "Dedicated onboarding and support", "Custom storage and processing allowances", "Enterprise reporting; negotiated seats; SLAs where available"] },
  { key: "supplier_basic", category: "supplier", name: "Basic Listing", audience: "Suppliers and service providers joining Connect",
    monthlyPrice: 0, perSeat: false, minSeats: 1, aiCreditsMonthly: 0, projectLimit: null, storageMb: 100,
    features: ["Business profile and contact information", "Limited product/service listings", "Enquiry information and basic marketplace visibility"] },
  { key: "supplier_professional", category: "supplier", name: "Professional Supplier", audience: "Suppliers building a real catalogue",
    monthlyPrice: 10000, perSeat: false, minSeats: 1, aiCreditsMonthly: 100, projectLimit: null, storageMb: 2048,
    features: ["Expanded business profile and larger catalogue", "Product photographs, descriptions and specifications", "Enquiry and quotation management", "Basic performance analytics; improved visibility"] },
  { key: "supplier_premium", category: "supplier", name: "Premium Supplier", audience: "Suppliers who want maximum presentation",
    monthlyPrice: 30000, perSeat: false, minSeats: 1, aiCreditsMonthly: 500, projectLimit: null, storageMb: 10240,
    features: ["Expanded company profile and larger catalogue", "Advanced enquiry management and performance analytics", "Multiple staff accounts, subject to limits", "Featured listing opportunities (always labelled)", "Enhanced presentation and advanced supplier reporting"] },
];

export const planByKey = (key: string): PlanInfo => PLANS.find((p) => p.key === key) ?? PLANS[0]!;

export function planAmount(plan: PlanInfo, cycle: "monthly" | "annual", seats: number): number {
  if (plan.monthlyPrice == null) return 0;
  const monthly = plan.monthlyPrice * (plan.perSeat ? Math.max(seats, plan.minSeats) : 1);
  return cycle === "annual" ? Math.round(monthly * 12 * (1 - ANNUAL_DISCOUNT_PCT / 100)) : monthly;
}

export const ngn = (v: number) => `₦${v.toLocaleString("en-US")}`;

export const COMMISSIONS = [
  { key: "materials", label: "Building material purchases", min: 1, max: 3 },
  { key: "equipment_rental", label: "Equipment rental", min: 2, max: 4 },
  { key: "professional_services", label: "Professional services", min: 3, max: 5 },
];

export const ILLUSTRATIVE = [
  { label: "200 Individual Professional users × ₦15,000", monthly: 3_000_000 },
  { label: "20 Professional Teams × ₦60,000", monthly: 1_200_000 },
  { label: "5 Businesses × ₦250,000", monthly: 1_250_000 },
  { label: "100 Professional Suppliers × ₦10,000", monthly: 1_000_000 },
  { label: "30 Premium Suppliers × ₦30,000", monthly: 900_000 },
];
