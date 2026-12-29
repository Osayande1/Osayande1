/* Reference-to-Construction Complete Building Development Engine —
 * shared types, building-type profiles and the 11-step workflow.
 *
 * This file is dependency-free on purpose: the server data layer, the
 * client workflow shell, and the step panels all import from here, so it
 * must stay stable and must never import client or server code.
 *
 * Contract note: the r2c server actions are owned by a sibling subagent.
 * The shapes below follow the API contract exactly as specified; if the
 * server lands a field with a different shape, the server shape wins and
 * this file is updated to match — nothing here is invented data. */

/* ---------------- Building types (12) ---------------- */

export type BuildingTypeId =
  | "residential"
  | "apartments"
  | "commercial"
  | "office_tower"
  | "skyscraper"
  | "hotel"
  | "hospital"
  | "school"
  | "industrial"
  | "warehouse"
  | "mixed_use"
  | "public_infrastructure";

export type BuildingTypeProfile = {
  id: BuildingTypeId;
  label: string;
  /** What this type's workflow and validation must emphasise. */
  description: string;
};

export const BUILDING_TYPES: BuildingTypeProfile[] = [
  {
    id: "residential",
    label: "Residential house",
    description: "Single-family home — liveability, daylight, ventilation, plot fit and household cost control.",
  },
  {
    id: "apartments",
    label: "Apartments",
    description: "Multi-unit housing — unit mix, shared circulation, fire separation between units, services per unit.",
  },
  {
    id: "commercial",
    label: "Commercial",
    description: "Retail and business space — footfall, shopfront, servicing, flexible tenancy layouts.",
  },
  {
    id: "office_tower",
    label: "Office tower",
    description: "Mid/high-rise offices — floor-plate efficiency, vertical transport, fire escape strategy, services zoning.",
  },
  {
    id: "skyscraper",
    label: "Skyscraper",
    description: "Very tall tower — wind loading, vertical transport, fire and evacuation, structural core, sway and servicing.",
  },
  {
    id: "hotel",
    label: "Hotel",
    description: "Guest accommodation — room mix, guest circulation, back-of-house, fire safety, acoustic separation.",
  },
  {
    id: "hospital",
    label: "Hospital",
    description: "Healthcare — infection control, medical services (oxygen, suction, power), fire compartmentation, patient flow.",
  },
  {
    id: "school",
    label: "School",
    description: "Education — classroom daylight and acoustics, safe circulation, play space, safeguarding, phased use.",
  },
  {
    id: "industrial",
    label: "Industrial",
    description: "Factory and production — heavy floor loads, clear spans, crane and plant access, ventilation and power.",
  },
  {
    id: "warehouse",
    label: "Warehouse",
    description: "Storage and logistics — clear height, racking loads, dock access, fire sprinkler and compartmentation.",
  },
  {
    id: "mixed_use",
    label: "Mixed use",
    description: "Combined uses in one building — separation of uses, shared services, fire and acoustic separation, access.",
  },
  {
    id: "public_infrastructure",
    label: "Public infrastructure",
    description: "Civic and public works — public access and safety, durability, statutory approvals, whole-life cost.",
  },
];

export const BUILDING_TYPE_LABEL: Record<BuildingTypeId, string> = Object.fromEntries(
  BUILDING_TYPES.map((t) => [t.id, t.label]),
) as Record<BuildingTypeId, string>;

export function isBuildingTypeId(v: string): v is BuildingTypeId {
  return BUILDING_TYPES.some((t) => t.id === v);
}

/* ---------------- Workflow steps (11) ---------------- */

export type WorkflowStepDef = {
  number: number;
  title: string;
  description: string;
  /** Directive section this step carries out. */
  section: string;
};

export const WORKFLOW_STEPS: WorkflowStepDef[] = [
  {
    number: 1,
    title: "Select reference",
    description: "Choose the building reference this project will develop from — an ARCHSPHERE reference design, an uploaded photo, drawing or model, or a written description.",
    section: "Reference intake",
  },
  {
    number: 2,
    title: "Upload / describe reference",
    description: "Record what the reference actually shows. Observed facts, estimates and unknowns are kept separate — hidden structure is never shown as a verified fact.",
    section: "Reference intelligence",
  },
  {
    number: 3,
    title: "Generate project brief",
    description: "Turn the reference and the project needs into a structured brief — location, building type, spaces, budget — then have it reviewed and approved.",
    section: "Brief generation",
  },
  {
    number: 4,
    title: "Provide site & project information",
    description: "Site investigation and ground information for the plot — survey, soil, access, services and constraints.",
    section: "Site & ground investigation",
  },
  {
    number: 5,
    title: "Develop architectural design",
    description: "Develop the architectural design from the approved brief — plans, sections, elevations and the coordinated model.",
    section: "Architectural development",
  },
  {
    number: 6,
    title: "Develop coordinated engineering",
    description: "Structural, civil and services engineering developed against the same model, with loads, systems and routes coordinated.",
    section: "Structural, civil & services",
  },
  {
    number: 7,
    title: "Review 3D model",
    description: "Review the complete coordinated 3D model — one building, consistent at every stage, before documents are generated.",
    section: "Complete BIM model (IFC)",
  },
  {
    number: 8,
    title: "Generate technical documents",
    description: "Generate the technical documentation set from the coordinated model — drawings, schedules and specifications.",
    section: "Construction documentation",
  },
  {
    number: 9,
    title: "Review quantities & costs",
    description: "Review quantities and costs from the model against the brief budget, with every figure traceable to the model.",
    section: "Build cost integration",
  },
  {
    number: 10,
    title: "Professional checks & approvals",
    description: "Qualified professionals review and approve each discipline. AI output is preliminary only — never presented as approved construction work.",
    section: "Professional governance",
  },
  {
    number: 11,
    title: "Construction documentation package",
    description: "Issue the complete, approved construction documentation package for handover to the build team.",
    section: "Handover package",
  },
];

export const TOTAL_STEPS = WORKFLOW_STEPS.length;

/* ---------------- Reference intelligence ---------------- */

export type ReferenceKind = "photo" | "archsphere_design" | "drawing" | "model" | "description";

/** The ten observed/estimated/unknown fields on a reference. */
export type ObservationFields = {
  type?: string;
  style?: string;
  levels?: string;
  form?: string;
  roof?: string;
  facade?: string;
  windowsDoors?: string;
  materials?: string;
  externalFeatures?: string;
  spatialArrangement?: string;
};

export type ObservationFieldKey = keyof ObservationFields;

export const OBSERVATION_FIELDS: { key: ObservationFieldKey; label: string; hint: string }[] = [
  { key: "type", label: "Building type", hint: "e.g. two-storey detached house" },
  { key: "style", label: "Style", hint: "e.g. modern, contemporary, traditional" },
  { key: "levels", label: "Levels", hint: "e.g. 2 floors plus a basement" },
  { key: "form", label: "Form", hint: "e.g. L-shaped plan, flat volumes" },
  { key: "roof", label: "Roof", hint: "e.g. flat roof with parapet" },
  { key: "facade", label: "Façade", hint: "e.g. white render with timber cladding" },
  { key: "windowsDoors", label: "Windows / doors", hint: "e.g. full-height glass to the garden" },
  { key: "materials", label: "Materials", hint: "e.g. glass, concrete, timber" },
  { key: "externalFeatures", label: "External features", hint: "e.g. pool terrace, driveway, garden" },
  { key: "spatialArrangement", label: "Spatial arrangement", hint: "e.g. living spaces open to the garden" },
];

/** The five ARCHSPHERE reference-board categories (ReferenceBoard.tsx). */
export const R2C_REFERENCE_CATEGORIES = [
  { id: "exterior", label: "Exterior", note: "Luxury residential exteriors — proportions, form, glass and concrete, terraces and pools." },
  { id: "interior", label: "Interior", note: "Interior architectural design — light, furniture, ceiling height, materials, transitions." },
  { id: "models", label: "Models", note: "Architectural concepts and 3D models — plans, sections, exploded views." },
  { id: "landscape", label: "Landscape", note: "Landscaping and exterior environments — pools, planting, water, exterior lighting." },
  { id: "dusk", label: "Dusk", note: "Dusk and photorealistic presentation — lit interiors, reflections, evening atmosphere." },
] as const;

export type R2cReference = {
  id: number;
  projectId: number;
  kind: ReferenceKind;
  title: string;
  sourceLabel: string;
  description: string;
  observed: ObservationFields;
  estimated: ObservationFields;
  unknown: ObservationFields;
  documentId: number | null;
  createdAt: string;
};

/* ---------------- Brief ---------------- */

export type BriefSpace = { name: string; areaSqm: number | null };

/** Parse the brief's stored spaces (unknown[]) back into form rows. */
export function briefSpaces(brief: R2cBrief | null | undefined): BriefSpace[] {
  if (!brief?.spaces) return [];
  return brief.spaces
    .map((s) => {
      if (typeof s === "string") return { name: s, areaSqm: null };
      if (s !== null && typeof s === "object") {
        const o = s as Record<string, unknown>;
        return {
          name: typeof o.name === "string" ? o.name : "",
          areaSqm: typeof o.areaSqm === "number" ? o.areaSqm : null,
        };
      }
      return null;
    })
    .filter((s): s is BriefSpace => s !== null && s.name.trim() !== "");
}

/** Parse the brief's stored rooms (unknown[]) back into names. */
export function briefRooms(brief: R2cBrief | null | undefined): string[] {
  if (!brief?.rooms) return [];
  return brief.rooms
    .map((r) => {
      if (typeof r === "string") return r;
      if (r !== null && typeof r === "object") {
        const o = r as Record<string, unknown>;
        return typeof o.name === "string" ? o.name : "";
      }
      return "";
    })
    .filter((r) => r.trim() !== "");
}

/** Performance is stored as a record; the brief form edits its `notes`. */
export function briefPerformanceNotes(brief: R2cBrief | null | undefined): string {
  const notes = brief?.performance?.notes;
  return typeof notes === "string" ? notes : "";
}

export type R2cBrief = {
  id: number;
  projectId: number;
  referenceId?: number | null;
  location: string;
  siteAreaSqm?: number | null;
  buildingType: BuildingTypeId | string;
  buildingUse: string;
  floors?: number | null;
  spaces?: unknown[];
  rooms?: unknown[];
  occupancy?: number | null;
  budgetNgn?: number | null;
  designPrefs?: string;
  materialPrefs?: string;
  /** Stored as a record on the server; the form edits `notes` inside it. */
  performance?: Record<string, unknown>;
  status?: "draft" | "approved" | string;
  reviewedBy?: string | null;
  updatedAt?: string;
  createdAt?: string;
};

/* ---------------- Workflow & engine ---------------- */

export type R2cWorkflow = {
  id: number;
  projectId: number;
  buildingType: BuildingTypeId | string;
  currentStep: number;
  steps: Record<string, "done" | "current" | "locked" | "todo">;
  updatedAt: string;
  createdAt: string;
};

/** Full payload of api.r2cGetEngine. Fields the client shell does not
 *  render yet are typed loosely — the sibling step panels own them. */
export type R2cEngineData = {
  workflow: R2cWorkflow | null;
  references: R2cReference[];
  brief: R2cBrief | null;
  siteReport: unknown;
  stages: unknown;
  issues: unknown;
  documents: unknown;
  approvals: unknown;
  coordination: Record<string, unknown> | null;
  packageReadiness: Record<string, unknown> | null;
};
