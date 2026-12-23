import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());

export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** Which workspace owns this project: "owner" (the founder) or "user:<id>". */
  workspaceKey: text("workspace_key").notNull().default("owner"),
  name: text("name").notNull(),
  type: text("type").notNull(),
  location: text("location").notNull().default(""),
  country: text("country").notNull().default(""),
  /** ISO 3166-1 alpha-2 code when selected from the global list; blank for custom places. */
  countryCode: text("country_code").notNull().default(""),
  currency: text("currency").notNull().default("USD"),
  client: text("client").notNull().default(""),
  budget: real("budget"),
  plotArea: real("plot_area"),
  floors: integer("floors"),
  description: text("description").notNull().default(""),
  status: text("status", { enum: ["active", "on_hold", "complete"] })
    .notNull()
    .default("active"),
  startDate: text("start_date"),
  targetDate: text("target_date"),
  /** Jurisdiction inside the country (state/city/authority) that governs codes. */
  jurisdiction: text("jurisdiction").notNull().default(""),
  /** Project coordinates drive real weather/climate; null means not recorded, never guessed. */
  latitude: real("latitude"),
  longitude: real("longitude"),
  timezone: text("timezone").notNull().default(""),
  /** User-recorded regulatory and professional-approval context for this jurisdiction. */
  regulatoryContext: text("regulatory_context").notNull().default(""),
  approvalContext: text("approval_context").notNull().default(""),
  /** Type-specific measurable profile as JSON (spans, height, lanes, capacity...). */
  profileData: text("profile_data").notNull().default("{}"),
  unitSystem: text("unit_system", { enum: ["metric", "imperial"] }).notNull().default("metric"),
  /** Which architectural visual represents the project on cards. */
  coverKind: text("cover_kind").notNull().default(""),
  contingencyPct: real("contingency_pct").notNull().default(5),
  taxPct: real("tax_pct").notNull().default(0),
  createdAt: createdAt(),
});

export const stageStatus = sqliteTable("stage_status", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  stage: integer("stage").notNull(),
  status: text("status", { enum: ["not_started", "in_progress", "done"] })
    .notNull()
    .default("not_started"),
});

export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  division: text("division").notNull(),
  title: text("title").notNull(),
  priority: text("priority", { enum: ["low", "normal", "high"] })
    .notNull()
    .default("normal"),
  dueDate: text("due_date"),
  assignee: text("assignee").notNull().default(""),
  done: integer("done", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

export const notes = sqliteTable("notes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  division: text("division").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  kind: text("kind", { enum: ["note", "ai_brief"] }).notNull().default("note"),
  createdAt: createdAt(),
});

export const boqItems = sqliteTable("boq_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  section: text("section").notNull().default("General"),
  description: text("description").notNull(),
  unit: text("unit").notNull().default("item"),
  quantity: real("quantity").notNull(),
  rate: real("rate").notNull(),
  source: text("source").notNull().default(""),
  /** Rate provenance: when the quoted rate dates from, and how much to trust it. */
  sourceDate: text("source_date"),
  confidence: text("confidence", { enum: ["unknown", "low", "medium", "high"] })
    .notNull()
    .default("unknown"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
  /** Rate build-up: labour + material + equipment should equal `rate`
   * when recorded; all zero means the split was not recorded. */
  labourRate: real("labour_rate").notNull().default(0),
  materialRate: real("material_rate").notNull().default(0),
  equipmentRate: real("equipment_rate").notNull().default(0),
  createdAt: createdAt(),
});

/** 02 Site — one analysis record per project, plus feasibility inputs. */
export const siteAnalyses = sqliteTable("site_analyses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  plotLength: real("plot_length"),
  plotWidth: real("plot_width"),
  orientation: text("orientation").notNull().default(""),
  terrain: text("terrain").notNull().default(""),
  soil: text("soil").notNull().default(""),
  floodRisk: text("flood_risk", { enum: ["unknown", "low", "medium", "high"] })
    .notNull()
    .default("unknown"),
  accessRoad: text("access_road").notNull().default(""),
  zoning: text("zoning").notNull().default(""),
  setbackFront: real("setback_front"),
  setbackSide: real("setback_side"),
  setbackRear: real("setback_rear"),
  maxCoveragePct: real("max_coverage_pct"),
  maxFloors: integer("max_floors"),
  utilities: text("utilities").notNull().default(""),
  constraints: text("constraints").notNull().default(""),
  landCost: real("land_cost"),
  buildCostPerM2: real("build_cost_per_m2"),
  expectedValue: real("expected_value"),
  professionalFeesPct: real("professional_fees_pct"),
  climate: text("climate").notNull().default(""),
  prevailingWind: text("prevailing_wind").notNull().default(""),
  rainfall: text("rainfall").notNull().default(""),
  elevation: text("elevation").notNull().default(""),
  latitude: real("latitude"),
  longitude: real("longitude"),
  sourceName: text("source_name").notNull().default(""),
  sourceDate: text("source_date"),
  /** Phase 3 site depth: recorded, never invented. Blank = not recorded. */
  nearbyInfrastructure: text("nearby_infrastructure").notNull().default(""),
  slopePct: real("slope_pct"),
  drainageNotes: text("drainage_notes").notNull().default(""),
  planningNotes: text("planning_notes").notNull().default(""),
  confidence: text("confidence", { enum: ["unknown", "low", "medium", "high"] })
    .notNull()
    .default("unknown"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/** 03 Studio — the floor-plan model. Rooms carry real geometry in metres. */
export const rooms = sqliteTable("rooms", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  floor: integer("floor").notNull().default(0),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("Other"),
  width: real("width").notNull(),
  length: real("length").notNull(),
  x: real("x").notNull().default(0),
  y: real("y").notNull().default(0),
  finish: text("finish").notNull().default(""),
  /** Wall thickness around this space, millimetres. */
  wallThicknessMm: real("wall_thickness_mm").notNull().default(225),
  /** Clear height of the space in metres; null = not recorded. */
  heightM: real("height_m"),
  createdAt: createdAt(),
});

/** 04 Engineering — the checks register. */
export const checks = sqliteTable("checks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  system: text("system", {
    enum: ["structural", "civil", "electrical", "mechanical", "plumbing", "fire", "geotechnical", "drainage", "safety", "vertical_transport", "facade", "utilities", "systems", "commissioning", "operations", "resilience"],
  }).notNull(),
  title: text("title").notNull(),
  status: text("status", { enum: ["pending", "pass", "fail", "na"] })
    .notNull()
    .default("pending"),
  severity: text("severity", { enum: ["low", "medium", "high"] })
    .notNull()
    .default("medium"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** 05 Build — construction programme. */
export const scheduleItems = sqliteTable("schedule_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  progress: integer("progress").notNull().default(0),
  /** 4D scope: JSON array of Studio room ids this phase builds. */
  roomIds: text("room_ids").notNull().default("[]"),
  /** Baseline the item is measured against for delay tracking. */
  baselineStart: text("baseline_start"),
  baselineEnd: text("baseline_end"),
  assignee: text("assignee").notNull().default(""),
  milestone: integer("milestone", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

/** 05 Build — procurement orders, optionally linked to a Connect supplier. */
export const procurement = sqliteTable("procurement", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  item: text("item").notNull(),
  supplier: text("supplier").notNull().default(""),
  directoryId: integer("directory_id"),
  quantity: real("quantity").notNull(),
  unit: text("unit").notNull().default("item"),
  unitCost: real("unit_cost").notNull().default(0),
  status: text("status", {
    enum: ["quoted", "ordered", "in_transit", "delivered", "installed"],
  })
    .notNull()
    .default("quoted"),
  neededBy: text("needed_by"),
  poNumber: text("po_number").notNull().default(""),
  expectedDelivery: text("expected_delivery"),
  deliveredDate: text("delivered_date"),
  deliveryNote: text("delivery_note").notNull().default(""),
  createdAt: createdAt(),
});

/** Project documents — real uploaded files in blob storage. */
export const documents = sqliteTable("documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  category: text("category").notNull().default("Other"),
  division: text("division").notNull().default("studio"),
  blobKey: text("blob_key").notNull(),
  mimeType: text("mime_type").notNull().default(""),
  sizeBytes: integer("size_bytes").notNull().default(0),
  /** CDE placement. folder is one of the numbered containers; status drives the holding area. */
  folder: text("folder").notNull().default("04 Documents"),
  version: integer("version").notNull().default(1),
  status: text("status", { enum: ["wip", "shared", "published", "holding", "superseded"] })
    .notNull()
    .default("shared"),
  /** Versions of one document share a group key; the file itself is never overwritten. */
  groupKey: text("group_key").notNull().default(""),
  /** Central Document Control (Phase 4): controlled number, stable across versions. */
  docNumber: text("doc_number").notNull().default(""),
  /** Review state, separate from CDE filing status. A named reviewer moves it. */
  reviewStatus: text("review_status", {
    enum: ["not_reviewed", "in_review", "approved", "changes_requested", "rejected"],
  }).notNull().default("not_reviewed"),
  /** Who may open the file: the workspace, named project team, or approvers only. */
  accessLevel: text("access_level", { enum: ["workspace", "project_team", "approvers"] })
    .notNull().default("workspace"),
  uploadedBy: text("uploaded_by").notNull().default(""),
  description: text("description").notNull().default(""),
  createdAt: createdAt(),
});

/** Project team. */
export const teamMembers = sqliteTable("team_members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  role: text("role").notNull().default(""),
  firm: text("firm").notNull().default(""),
  contact: text("contact").notNull().default(""),
  division: text("division").notNull().default("connect"),
  /** What this person may do on the project record. */
  accessRole: text("access_role", { enum: ["viewer", "contributor", "approver", "admin"] })
    .notNull().default("contributor"),
  createdAt: createdAt(),
});

/** 06 Connect — the user's own directory of firms, suppliers and professionals. */
export const directoryEntries = sqliteTable("directory_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull().default("owner"),
  kind: text("kind", { enum: ["firm", "supplier", "manufacturer", "professional", "contractor"] })
    .notNull()
    .default("supplier"),
  name: text("name").notNull(),
  discipline: text("discipline").notNull().default(""),
  location: text("location").notNull().default(""),
  country: text("country").notNull().default(""),
  /** ISO 3166-1 alpha-2 code when selected from the global list; blank for custom places. */
  countryCode: text("country_code").notNull().default(""),
  contact: text("contact").notNull().default(""),
  email: text("email").notNull().default(""),
  notes: text("notes").notNull().default(""),
  /** Marketplace listing tier: basic (free) / professional / premium. */
  listingTier: text("listing_tier", { enum: ["basic", "professional", "premium"] }).notNull().default("basic"),
  verificationStatus: text("verification_status", { enum: ["unverified", "pending", "verified"] }).notNull().default("unverified"),
  featured: integer("featured", { mode: "boolean" }).notNull().default(false),
  categories: text("categories").notNull().default(""),
  serviceArea: text("service_area").notNull().default(""),
  services: text("services").notNull().default(""),
  qualifications: text("qualifications").notNull().default(""),
  portfolioUrl: text("portfolio_url").notNull().default(""),
  createdAt: createdAt(),
});

/** 06 Connect — marketplace catalogue lines the user records from real quotations. */
export const products = sqliteTable("products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull().default("owner"),
  supplierId: integer("supplier_id"),
  name: text("name").notNull(),
  category: text("category").notNull().default("General"),
  unit: text("unit").notNull().default("item"),
  price: real("price").notNull(),
  currency: text("currency").notNull().default("USD"),
  leadTimeDays: integer("lead_time_days"),
  notes: text("notes").notNull().default(""),
  /** Price provenance: where the quoted price came from, when, and confidence. */
  source: text("source").notNull().default(""),
  sourceDate: text("source_date"),
  confidence: text("confidence", { enum: ["unknown", "low", "medium", "high"] })
    .notNull()
    .default("unknown"),
  brand: text("brand").notNull().default(""),
  specification: text("specification").notNull().default(""),
  availability: text("availability").notNull().default(""),
  delivery: text("delivery").notNull().default(""),
  createdAt: createdAt(),
});

/** 07 Twin — building assets after handover. */
export const assets = sqliteTable("assets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  system: text("system").notNull().default("General"),
  locationInBuilding: text("location_in_building").notNull().default(""),
  installedDate: text("installed_date"),
  warrantyEnd: text("warranty_end"),
  condition: text("condition", { enum: ["excellent", "good", "fair", "poor"] })
    .notNull()
    .default("good"),
  serviceIntervalMonths: integer("service_interval_months"),
  lastServiceDate: text("last_service_date"),
  notes: text("notes").notNull().default(""),
  /** Lifecycle planning: how long it should last, and what replacing it costs. */
  expectedLifeYears: integer("expected_life_years"),
  replacementCost: real("replacement_cost"),
  manufacturer: text("manufacturer").notNull().default(""),
  modelNo: text("model_no").notNull().default(""),
  serial: text("serial").notNull().default(""),
  roomId: integer("room_id"),
  /** Dedupe key when the asset came from the as-built model at handover. */
  sourceKey: text("source_key").notNull().default(""),
  createdAt: createdAt(),
});

export const maintenanceLogs = sqliteTable("maintenance_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  assetId: integer("asset_id").notNull(),
  projectId: integer("project_id").notNull(),
  date: text("date").notNull(),
  kind: text("kind", { enum: ["service", "repair", "inspection"] })
    .notNull()
    .default("service"),
  status: text("status", { enum: ["scheduled", "done"] }).notNull().default("done"),
  cost: real("cost"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** Public launch page — early-access, demo and pricing requests. */
export const accessRequests = sqliteTable("access_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["early_access", "demo", "pricing", "contact"] })
    .notNull()
    .default("early_access"),
  name: text("name").notNull(),
  email: text("email").notNull(),
  role: text("role").notNull().default(""),
  organisation: text("organisation").notNull().default(""),
  country: text("country").notNull().default(""),
  /** ISO 3166-1 alpha-2 code when selected from the global list; blank for custom places. */
  countryCode: text("country_code").notNull().default(""),
  teamSize: text("team_size").notNull().default(""),
  interests: text("interests").notNull().default(""),
  message: text("message").notNull().default(""),
  status: text("status", { enum: ["new", "contacted", "invited", "archived"] })
    .notNull()
    .default("new"),
  createdAt: createdAt(),
});

/** Audit trail — important actions across the workspace, newest readable first. */
export const activityLog = sqliteTable("activity_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id"),
  actor: text("actor").notNull().default("Workspace owner"),
  action: text("action").notNull(),
  entity: text("entity").notNull().default(""),
  detail: text("detail").notNull().default(""),
  /** Project Intelligence Timeline fields (Phase 4). */
  division: text("division").notNull().default(""),
  entityType: text("entity_type").notNull().default(""),
  entityId: integer("entity_id"),
  previousValue: text("previous_value").notNull().default(""),
  newValue: text("new_value").notNull().default(""),
  approvalStatus: text("approval_status").notNull().default(""),
  createdAt: createdAt(),
});

/** Drawing, model and document revisions with a real issue status. */
export const revisions = sqliteTable("revisions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  division: text("division").notNull().default("studio"),
  kind: text("kind", { enum: ["drawing", "model", "document", "report", "specification"] })
    .notNull()
    .default("drawing"),
  title: text("title").notNull(),
  reference: text("reference").notNull().default(""),
  revision: text("revision").notNull().default("P01"),
  status: text("status", {
    enum: ["draft", "for_review", "issued", "approved", "superseded"],
  })
    .notNull()
    .default("draft"),
  documentId: integer("document_id"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** Approval records. A decision here records a human; AI never approves. */
export const approvals = sqliteTable("approvals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  division: text("division").notNull().default("engineering"),
  title: text("title").notNull(),
  requestedFrom: text("requested_from").notNull().default(""),
  status: text("status", {
    enum: ["pending", "approved", "changes_requested", "rejected"],
  })
    .notNull()
    .default("pending"),
  dueDate: text("due_date"),
  decisionNotes: text("decision_notes").notNull().default(""),
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/** Coordination issues, including clashes promoted from the automated run. */
export const issues = sqliteTable("issues", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  title: text("title").notNull(),
  discipline: text("discipline").notNull().default("Coordination"),
  severity: text("severity", { enum: ["low", "medium", "high"] }).notNull().default("medium"),
  status: text("status", { enum: ["open", "in_review", "resolved", "closed"] })
    .notNull()
    .default("open"),
  assignee: text("assignee").notNull().default(""),
  description: text("description").notNull().default(""),
  sourceKey: text("source_key").notNull().default(""),
  /** BCF-style topic detail: where you were looking, and what you marked. */
  viewpoint: text("viewpoint").notNull().default(""),
  markup: text("markup").notNull().default(""),
  roomIds: text("room_ids").notNull().default("[]"),
  createdAt: createdAt(),
});

/** Intelligence — specialised-agent conversations, in a project's context or general to the workspace. */
export const aiConversations = sqliteTable("ai_conversations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull().default("owner"),
  /** Null for a general Intelligence chat not tied to one project. */
  projectId: integer("project_id"),
  agent: text("agent").notNull(),
  title: text("title").notNull(),
  createdAt: createdAt(),
});

export const aiMessages = sqliteTable("ai_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  conversationId: integer("conversation_id").notNull(),
  /** For an assistant answer: the user question it answers. A unique partial
   * index (migration 0015) makes duplicate answers impossible at the DB level. */
  questionId: integer("question_id"),
  /** Client-generated key so a retried/double-fired question is saved once. */
  idempotencyKey: text("idempotency_key").notNull().default(""),
  role: text("role", { enum: ["user", "assistant"] }).notNull(),
  body: text("body").notNull(),
  /** JSON: facts, assumptions, estimates, recommendations, sources, uncertainty, proposed actions. */
  structured: text("structured").notNull().default(""),
  reviewStatus: text("review_status", {
    enum: ["pending", "accepted", "rejected", "needs_professional"],
  })
    .notNull()
    .default("pending"),
  createdAt: createdAt(),
});

/**
 * Administration access register. The workspace itself is owner-private on the
 * server today; this records who should hold which role when invitations ship,
 * and the UI says exactly that.
 */
export const accessUsers = sqliteTable("access_users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  role: text("role").notNull().default("Viewer"),
  organisation: text("organisation").notNull().default(""),
  status: text("status", { enum: ["planned", "invited", "active", "suspended"] })
    .notNull()
    .default("planned"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** Integration intentions — status the owner records, never a claimed connection. */
export const integrationSettings = sqliteTable("integration_settings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  key: text("key").notNull(),
  status: text("status", { enum: ["not_started", "evaluating", "planned", "manual_exchange"] })
    .notNull()
    .default("not_started"),
  notes: text("notes").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/* ------------------------------------------------------------------ */
/* Competitor-research upgrade (21 Dec 2026). Patterns borrowed from   */
/* BIMWorkplace, TestFit, Snaptrude, Procore and SYNCHRO, rebuilt on  */
/* ARCHSPHERE's own project record. Every row is user-recorded or     */
/* derived from the model; nothing is seeded.                          */
/* ------------------------------------------------------------------ */

/**
 * BIM Explorer elements beyond rooms: walls, structure and MEP items the
 * owner records (or imports from a spreadsheet). Rooms stay in `rooms` and
 * appear in the same grid as Architecture spaces, so there's one model.
 */
export const modelElements = sqliteTable("model_elements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  discipline: text("discipline", {
    enum: ["Architecture", "Structure", "Electrical", "Mechanical", "Plumbing", "Fire", "Civil"],
  }).notNull().default("Structure"),
  elementType: text("element_type").notNull().default("Wall"),
  name: text("name").notNull(),
  level: integer("level").notNull().default(0),
  material: text("material").notNull().default(""),
  quantity: real("quantity"),
  unit: text("unit").notNull().default("no."),
  status: text("status", { enum: ["modelled", "coordinated", "issued", "built"] })
    .notNull()
    .default("modelled"),
  roomId: integer("room_id"),
  /** Stable element identity, the graph speaks in element references. */
  reference: text("reference").notNull().default(""),
  thicknessMm: real("thickness_mm"),
  heightM: real("height_m"),
  lengthM: real("length_m"),
  /** Material specification this element is built to. */
  spec: text("spec").notNull().default(""),
  /** Plan geometry in metres (Phase 3): openings, furniture, fixtures and
   * services placed on the Studio plan and clash-checked in Engineering.
   * Null means the element is registered but not placed. */
  xM: real("x_m"),
  yM: real("y_m"),
  widthM: real("width_m"),
  depthM: real("depth_m"),
  rotationDeg: real("rotation_deg").notNull().default(0),
  /** Building Intelligence Graph properties (Phase 4). Blank = not recorded,
   * never assumed: fire rating, thermal and acoustic performance as stated
   * on the specification, and the recorded unit cost behind the quantity. */
  fireRating: text("fire_rating").notNull().default(""),
  thermalValue: text("thermal_value").notNull().default(""),
  acousticValue: text("acoustic_value").notNull().default(""),
  unitCost: real("unit_cost"),
  sourceModel: text("source_model").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** Saved BIM Explorer views — a named filter + grouping the owner keeps. */
export const savedViews = sqliteTable("saved_views", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  /** JSON: { query, discipline, level, groupBy } */
  config: text("config").notNull().default("{}"),
  createdAt: createdAt(),
});

/** Federated discipline models. A reference to a source file, never a copy. */
export const disciplineModels = sqliteTable("discipline_models", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  discipline: text("discipline").notNull().default("Architecture"),
  name: text("name").notNull(),
  version: text("version").notNull().default("V1"),
  sourceFile: text("source_file").notNull().default(""),
  documentId: integer("document_id"),
  author: text("author").notNull().default(""),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** Comments on a coordination topic (BCF pattern). */
export const issueComments = sqliteTable("issue_comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  issueId: integer("issue_id").notNull(),
  projectId: integer("project_id").notNull(),
  author: text("author").notNull().default("Workspace owner"),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

/** Site-selection constraints, one saved set per project (TestFit pattern). */
export const siteConstraints = sqliteTable("site_constraints", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull().default("Default constraints"),
  minAreaM2: real("min_area_m2").notNull().default(300),
  maxAreaM2: real("max_area_m2").notNull().default(5000),
  maxRoofAgeYears: integer("max_roof_age_years").notNull().default(30),
  floodplain: text("floodplain", { enum: ["yes", "no", "either"] }).notNull().default("no"),
  protectedHabitat: text("protected_habitat", { enum: ["yes", "no", "either"] }).notNull().default("no"),
  maxOccupiedPct: real("max_occupied_pct").notNull().default(10),
  maxSlopePct: real("max_slope_pct").notNull().default(5),
  maxSlopeDeviationPct: real("max_slope_deviation_pct").notNull().default(10),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * Candidate parcels the owner records from surveys, listings and site visits.
 * Scores are computed from these recorded fields — there is no live GIS feed,
 * and the UI says so wherever a score appears.
 */
export const parcels = sqliteTable("parcels", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull().default("owner"),
  parcelRef: text("parcel_ref").notNull(),
  areaM2: real("area_m2").notNull(),
  locality: text("locality").notNull().default(""),
  country: text("country").notNull().default(""),
  /** ISO 3166-1 alpha-2 code when selected from the global list; blank for custom places. */
  countryCode: text("country_code").notNull().default(""),
  landUse: text("land_use").notNull().default("Residential"),
  projectId: integer("project_id"),
  roofAgeYears: integer("roof_age_years"),
  floodplain: integer("floodplain", { mode: "boolean" }),
  protectedHabitat: integer("protected_habitat", { mode: "boolean" }),
  occupiedPct: real("occupied_pct"),
  slopePct: real("slope_pct"),
  slopeDeviationPct: real("slope_deviation_pct"),
  askingPrice: real("asking_price"),
  currency: text("currency").notNull().default("USD"),
  permitStatus: text("permit_status", {
    enum: ["unknown", "none", "applied", "approved", "refused"],
  }).notNull().default("unknown"),
  permitDate: text("permit_date"),
  sourceName: text("source_name").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** CDE transmittals — a numbered issue of specific document versions. */
export const transmittals = sqliteTable("transmittals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  reference: text("reference").notNull(),
  title: text("title").notNull(),
  recipient: text("recipient").notNull().default(""),
  purpose: text("purpose").notNull().default("For information"),
  /** JSON array of document ids, exactly the versions issued. */
  documentIds: text("document_ids").notNull().default("[]"),
  issuedDate: text("issued_date").notNull(),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** RFIs — the head of the traceable chain (Procore pattern). */
export const rfis = sqliteTable("rfis", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  number: integer("number").notNull(),
  subject: text("subject").notNull(),
  question: text("question").notNull().default(""),
  raisedBy: text("raised_by").notNull().default(""),
  assignedTo: text("assigned_to").notNull().default(""),
  dueDate: text("due_date"),
  status: text("status", { enum: ["open", "answered", "closed"] }).notNull().default("open"),
  revisionId: integer("revision_id"),
  documentId: integer("document_id"),
  answer: text("answer").notNull().default(""),
  answeredBy: text("answered_by").notNull().default(""),
  approvalStatus: text("approval_status", {
    enum: ["not_required", "pending", "approved", "rejected"],
  }).notNull().default("pending"),
  approvedBy: text("approved_by").notNull().default(""),
  createdAt: createdAt(),
});

/** Change events, optionally born from an RFI, carrying the budget impact. */
export const changeEvents = sqliteTable("change_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  rfiId: integer("rfi_id"),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  status: text("status", {
    enum: ["potential", "priced", "approved", "rejected", "instructed"],
  }).notNull().default("potential"),
  costImpact: real("cost_impact"),
  daysImpact: integer("days_impact"),
  decidedBy: text("decided_by").notNull().default(""),
  boqItemId: integer("boq_item_id"),
  createdAt: createdAt(),
});

/**
 * Field records: submittals, daily logs, punch items and inspections.
 * One table because they share a shape and a purpose — what happened on
 * site, recorded where it happened, synced to the project record.
 */
export const fieldRecords = sqliteTable("field_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  kind: text("kind", { enum: ["submittal", "daily_log", "punch", "inspection"] }).notNull(),
  title: text("title").notNull(),
  date: text("date").notNull(),
  status: text("status").notNull().default("open"),
  location: text("location").notNull().default(""),
  assignee: text("assignee").notNull().default(""),
  weather: text("weather").notNull().default(""),
  crew: integer("crew"),
  detail: text("detail").notNull().default(""),
  documentId: integer("document_id"),
  roomId: integer("room_id"),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Complete-application build (21 Dec 2026). The connective workflows */
/* that turn workspaces into one application: invitations and         */
/* discussion, quotation rounds, engineering calculation sheets,      */
/* valuations and actual costs, handover into the Twin, meter         */
/* readings, and the owner's own plans, subscriptions and invoices.   */
/* Every row is owner-recorded or derived; nothing is seeded.         */
/* ------------------------------------------------------------------ */

/** Project invitations. Sign-in for invitees is still roadmap, so an
 * invitation is a tracked, emailable record — never a claimed account. */
export const invitations = sqliteTable("invitations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  organisation: text("organisation").notNull().default(""),
  role: text("role").notNull().default("Viewer"),
  division: text("division").notNull().default("connect"),
  status: text("status", { enum: ["draft", "sent", "accepted", "declined", "revoked"] })
    .notNull().default("draft"),
  message: text("message").notNull().default(""),
  /** Internal = paid company seat; external = free/limited project-only access. */
  collaboratorType: text("collaborator_type", { enum: ["internal", "external"] }).notNull().default("external"),
  permissions: text("permissions").notNull().default(""),
  sentDate: text("sent_date"),
  createdAt: createdAt(),
});

export const messageThreads = sqliteTable("message_threads", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  title: text("title").notNull(),
  division: text("division").notNull().default("connect"),
  participants: text("participants").notNull().default(""),
  createdAt: createdAt(),
});

export const projectMessages = sqliteTable("project_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  threadId: integer("thread_id").notNull(),
  projectId: integer("project_id").notNull(),
  author: text("author").notNull().default("Workspace owner"),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

/** A quotation round: one item, priced by several real suppliers. */
export const quoteRequests = sqliteTable("quote_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  reference: text("reference").notNull(),
  item: text("item").notNull(),
  specification: text("specification").notNull().default(""),
  quantity: real("quantity").notNull().default(1),
  unit: text("unit").notNull().default("item"),
  neededBy: text("needed_by"),
  boqItemId: integer("boq_item_id"),
  status: text("status", { enum: ["open", "comparing", "awarded", "cancelled"] })
    .notNull().default("open"),
  createdAt: createdAt(),
});

export const quotes = sqliteTable("quotes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  rfqId: integer("rfq_id").notNull(),
  projectId: integer("project_id").notNull(),
  directoryId: integer("directory_id"),
  supplier: text("supplier").notNull(),
  unitPrice: real("unit_price").notNull(),
  deliveryDays: integer("delivery_days"),
  validUntil: text("valid_until"),
  notes: text("notes").notNull().default(""),
  status: text("status", { enum: ["received", "awarded", "declined"] }).notNull().default("received"),
  createdAt: createdAt(),
});

/** Preliminary engineering calculation sheets. Inputs and results are
 * stored together so a checker can reproduce every number; a sheet is
 * never certified design, and the UI says so wherever one appears. */
export const calcSheets = sqliteTable("calc_sheets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  discipline: text("discipline").notNull(),
  calcType: text("calc_type").notNull(),
  title: text("title").notNull(),
  inputs: text("inputs").notNull().default("{}"),
  results: text("results").notNull().default("[]"),
  status: text("status", { enum: ["draft", "checked"] }).notNull().default("draft"),
  checkedBy: text("checked_by").notNull().default(""),
  method: text("method").notNull().default(""),
  assumptions: text("assumptions").notNull().default(""),
  referenceText: text("reference_text").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** Interim valuations / payment certificates against the contract sum. */
export const valuations = sqliteTable("valuations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  number: integer("number").notNull(),
  periodEnd: text("period_end").notNull(),
  grossValue: real("gross_value").notNull(),
  materialsOnSite: real("materials_on_site").notNull().default(0),
  retentionPct: real("retention_pct").notNull().default(5),
  status: text("status", { enum: ["draft", "certified", "paid"] }).notNull().default("draft"),
  certifiedBy: text("certified_by").notNull().default(""),
  paidDate: text("paid_date"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** Actual cost ledger — money really spent, by BOQ section. */
export const costEntries = sqliteTable("cost_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  date: text("date").notNull(),
  section: text("section").notNull().default("General"),
  description: text("description").notNull(),
  supplier: text("supplier").notNull().default(""),
  amount: real("amount").notNull(),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** Handover checklist: what the Twin needs before it can be trusted. */
export const handoverItems = sqliteTable("handover_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  title: text("title").notNull(),
  category: text("category").notNull().default("Documents"),
  responsible: text("responsible").notNull().default(""),
  status: text("status", { enum: ["pending", "received", "na"] }).notNull().default("pending"),
  documentId: integer("document_id"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** Meter and environmental readings recorded by hand or pasted in.
 * There is no sensor feed, and the UI never implies one. */
export const meterReadings = sqliteTable("meter_readings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  meter: text("meter").notNull(),
  date: text("date").notNull(),
  reading: real("reading").notNull(),
  unit: text("unit").notNull().default("kWh"),
  cost: real("cost"),
  notes: text("notes").notNull().default(""),
  /** Where the reading came from. "Manual reading" unless a named meter/
   * sensor source is recorded — never presented as a live feed. */
  source: text("source").notNull().default("Manual reading"),
  createdAt: createdAt(),
});

/** The owner's own pricing plans. Prices exist only because he set them. */
export const billingPlans = sqliteTable("billing_plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  audience: text("audience").notNull().default(""),
  price: real("price").notNull().default(0),
  currency: text("currency").notNull().default("USD"),
  period: text("period", { enum: ["month", "year", "one_off"] }).notNull().default("month"),
  seatsIncluded: integer("seats_included"),
  features: text("features").notNull().default(""),
  status: text("status", { enum: ["draft", "active", "archived"] }).notNull().default("draft"),
  createdAt: createdAt(),
});

export const subscriptions = sqliteTable("subscriptions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  planId: integer("plan_id"),
  workspaceKey: text("workspace_key").notNull().default(""),
  userId: integer("user_id"),
  planKey: text("plan_key").notNull().default(""),
  category: text("category").notNull().default("individual"),
  billingCycle: text("billing_cycle", { enum: ["monthly", "annual"] }).notNull().default("monthly"),
  unitPrice: real("unit_price").notNull().default(0),
  amount: real("amount").notNull().default(0),
  currency: text("currency").notNull().default("NGN"),
  autoRenew: integer("auto_renew", { mode: "boolean" }).notNull().default(true),
  cancelAtPeriodEnd: integer("cancel_at_period_end", { mode: "boolean" }).notNull().default(false),
  directoryId: integer("directory_id"),
  organisation: text("organisation").notNull(),
  contactName: text("contact_name").notNull().default(""),
  contactEmail: text("contact_email").notNull().default(""),
  seats: integer("seats").notNull().default(1),
  status: text("status", { enum: ["trial", "active", "paused", "cancelled", "pending_payment", "past_due"] }).notNull().default("trial"),
  startDate: text("start_date"),
  renewalDate: text("renewal_date"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

export const invoices = sqliteTable("invoices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  subscriptionId: integer("subscription_id"),
  workspaceKey: text("workspace_key").notNull().default(""),
  userId: integer("user_id"),
  lines: text("lines").notNull().default("[]"),
  taxPct: real("tax_pct").notNull().default(0),
  paymentMethod: text("payment_method").notNull().default(""),
  receiptNumber: text("receipt_number").notNull().default(""),
  number: text("number").notNull(),
  organisation: text("organisation").notNull(),
  amount: real("amount").notNull(),
  currency: text("currency").notNull().default("USD"),
  issuedDate: text("issued_date").notNull(),
  dueDate: text("due_date"),
  status: text("status", { enum: ["draft", "sent", "paid", "void", "refunded"] }).notNull().default("draft"),
  paidDate: text("paid_date"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** Editable role permissions. Defaults live in code; a row here is an
 * override the owner deliberately made. */
export const rolePermissions = sqliteTable("role_permissions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  role: text("role").notNull(),
  capability: text("capability").notNull(),
  allowed: integer("allowed", { mode: "boolean" }).notNull().default(false),
});

/* ------------------------------------------------------------------ */
/* User accounts (22 Dec 2026). Real sign-up/sign-in: each account    */
/* owns a clean, separate workspace keyed "user:<id>"; the founder's  */
/* workspace stays "owner" and is never visible to signed-up users.   */
/* Passwords are stored only as salted PBKDF2 hashes; sessions only   */
/* as hashes of the bearer token the client holds.                    */
/* ------------------------------------------------------------------ */

export const appUsers = sqliteTable("app_users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  /** Lower-cased; unique across the platform (migration 0008 index). */
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  passwordSalt: text("password_salt").notNull(),
  profession: text("profession").notNull().default(""),
  organisation: text("organisation").notNull().default(""),
  country: text("country").notNull().default(""),
  billingCurrency: text("billing_currency").notNull().default("NGN"),
  /** Current individual plan key; the founder is never plan-limited. */
  planKey: text("plan_key").notNull().default("explorer"),
  createdAt: createdAt(),
});

export const appSessions = sqliteTable("app_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  /** SHA-256 hash of the session token; the token itself is never stored. */
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  /** Last authenticated use; drives rotation and the expired-session purge. */
  lastSeenAt: integer("last_seen_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/**
 * Password recovery (Phase 1, 23 Dec 2026). There is no email-sending
 * service connected, so recovery is honest about that: a user requests a
 * reset, the founder issues a one-time code from Administration and passes
 * it to the user directly, and the user sets a new password with it.
 * Only the SHA-256 hash of the code is stored; codes expire in 2 hours,
 * work once, and issuing a new one revokes earlier unused codes.
 */
export const passwordResets = sqliteTable("password_resets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  email: text("email").notNull(),
  status: text("status", { enum: ["requested", "issued", "used", "revoked"] })
    .notNull()
    .default("requested"),
  tokenHash: text("token_hash").notNull().default(""),
  requestedBy: text("requested_by").notNull().default("self"),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Depth & integration upgrade (22 Dec 2026). One shared project      */
/* model: every material change in any division writes an impact      */
/* event, and each downstream area gets an item saying whether it     */
/* already updated (derived views recompute from the same record),    */
/* still needs a named person's review, or holds no record yet.       */
/* Nothing is copied between divisions and nothing approved is         */
/* silently changed — pending items wait for a named decision.        */
/* ------------------------------------------------------------------ */

/** One material change, wherever it was made. */
export const impactEvents = sqliteTable("impact_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  /** Division where the change was made. */
  origin: text("origin").notNull(),
  entityType: text("entity_type").notNull().default(""),
  entityId: integer("entity_id"),
  title: text("title").notNull(),
  detail: text("detail").notNull().default(""),
  actor: text("actor").notNull().default("Workspace owner"),
  createdAt: createdAt(),
});

/** What that change touches downstream, and whether it has caught up. */
export const impactItems = sqliteTable("impact_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  eventId: integer("event_id").notNull(),
  projectId: integer("project_id").notNull(),
  division: text("division").notNull(),
  /** The downstream area, e.g. "BOQ & cost" or "Programme (4D scope)". */
  area: text("area").notNull(),
  effect: text("effect").notNull(),
  state: text("state", {
    enum: ["updated", "needs_review", "approved", "not_applicable"],
  }).notNull().default("needs_review"),
  /** Role that must review/approve, e.g. "Quantity surveyor". */
  requiredRole: text("required_role").notNull().default(""),
  /** Named team member holding that role, when the team records one. */
  suggestedOwner: text("suggested_owner").notNull().default(""),
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
  decisionNote: text("decision_note").notNull().default(""),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Master Upgrade — the connected layer: decisions with reasoning,     */
/* risk intelligence, the global standards library (verified, dated    */
/* sources only) and construction submittals.                          */
/* ------------------------------------------------------------------ */

/** Decision Register — why a choice was made, and who approved it. */
export const decisions = sqliteTable("decisions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  division: text("division").notNull().default("intelligence"),
  title: text("title").notNull(),
  context: text("context").notNull().default(""),
  decision: text("decision").notNull().default(""),
  rationale: text("rationale").notNull().default(""),
  status: text("status", { enum: ["proposed", "approved", "rejected", "superseded"] })
    .notNull().default("proposed"),
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/** Project Risk Intelligence — scored likelihood × impact, owned, mitigated. */
export const risks = sqliteTable("risks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  division: text("division").notNull().default("intelligence"),
  title: text("title").notNull(),
  category: text("category", {
    enum: ["technical", "financial", "schedule", "compliance", "operational"],
  }).notNull().default("technical"),
  likelihood: integer("likelihood").notNull().default(3),
  impact: integer("impact").notNull().default(3),
  owner: text("owner").notNull().default(""),
  mitigation: text("mitigation").notNull().default(""),
  status: text("status", { enum: ["open", "monitoring", "mitigated", "closed"] })
    .notNull().default("open"),
  reviewDate: text("review_date"),
  createdAt: createdAt(),
});

/**
 * Global Standards Library. Entries are recorded by the workspace from a
 * named, dated source — ARCHSPHERE ships no regulation text of its own and
 * never claims compliance. Status says how far verification has gone.
 */
export const standards = sqliteTable("standards", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull().default("owner"),
  country: text("country").notNull().default(""),
  /** ISO 3166-1 alpha-2 code when selected from the global list; blank for custom places. */
  countryCode: text("country_code").notNull().default(""),
  jurisdiction: text("jurisdiction").notNull().default(""),
  title: text("title").notNull(),
  reference: text("reference").notNull().default(""),
  version: text("version").notNull().default(""),
  source: text("source").notNull().default(""),
  sourceDate: text("source_date"),
  sourceUrl: text("source_url").notNull().default(""),
  notes: text("notes").notNull().default(""),
  status: text("status", { enum: ["verified", "needs_check", "superseded"] })
    .notNull().default("needs_check"),
  createdAt: createdAt(),
});

/** Construction submittals — materials and shop drawings awaiting review. */
export const submittals = sqliteTable("submittals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  title: text("title").notNull(),
  specSection: text("spec_section").notNull().default(""),
  submittedBy: text("submitted_by").notNull().default(""),
  reviewer: text("reviewer").notNull().default(""),
  status: text("status", {
    enum: ["draft", "submitted", "under_review", "approved", "rejected", "resubmit"],
  }).notNull().default("draft"),
  dueDate: text("due_date"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});


/** Real weather/climate snapshots fetched for a project's coordinates.
 * Forecast and typical-climate payloads are cached separately by age in the
 * action layer; source and fetch time travel with every rendered value. */
export const weatherSnapshots = sqliteTable("weather_snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  cacheKey: text("cache_key").notNull(),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  timezone: text("timezone").notNull().default(""),
  sourceName: text("source_name").notNull(),
  sourceUrl: text("source_url").notNull().default(""),
  forecastJson: text("forecast_json").notNull().default(""),
  climateJson: text("climate_json").notNull().default(""),
  forecastFetchedAt: integer("forecast_fetched_at", { mode: "timestamp_ms" }),
  climateFetchedAt: integer("climate_fetched_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/** Weather actually observed/recorded by the project team. Distinct from
 * forecast/model data and from typical climate values. */
export const weatherObservations = sqliteTable("weather_observations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  observedAt: text("observed_at").notNull(),
  temperatureC: real("temperature_c"),
  humidityPct: real("humidity_pct"),
  rainfallMm: real("rainfall_mm"),
  windSpeedKmh: real("wind_speed_kmh"),
  windDirectionDeg: real("wind_direction_deg"),
  solarWm2: real("solar_wm2"),
  conditions: text("conditions").notNull().default(""),
  source: text("source").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Commercial model (22 Dec 2026). Subscriptions, seats, credits,     */
/* marketplace commissions, material/economic intelligence and the    */
/* design-request studio. Prices come from the founder's proposed     */
/* launch catalogue in server/src/commercial.ts; market prices and    */
/* economic figures exist only when a user records them with a        */
/* source and date — nothing here is seeded.                          */
/* ------------------------------------------------------------------ */

export const organisations = sqliteTable("organisations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  name: text("name").notNull(),
  country: text("country").notNull().default(""),
  currency: text("currency").notNull().default("NGN"),
  createdAt: createdAt(),
});

/** Internal members hold paid seats; external collaborators are project-scoped. */
export const organisationMembers = sqliteTable("organisation_members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  organisationId: integer("organisation_id").notNull(),
  workspaceKey: text("workspace_key").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull().default(""),
  role: text("role").notNull().default(""),
  memberType: text("member_type", { enum: ["internal", "external"] }).notNull().default("internal"),
  seatPaid: integer("seat_paid", { mode: "boolean" }).notNull().default(true),
  projectId: integer("project_id"),
  permissions: text("permissions").notNull().default(""),
  status: text("status", { enum: ["invited", "active", "removed"] }).notNull().default("invited"),
  createdAt: createdAt(),
});

/** Every subscription change, kept for commercial trust. */
export const billingEvents = sqliteTable("billing_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull().default(""),
  actor: text("actor").notNull().default(""),
  kind: text("kind").notNull(),
  detail: text("detail").notNull().default(""),
  amount: real("amount"),
  currency: text("currency").notNull().default("NGN"),
  createdAt: createdAt(),
});

/** AI / rendering / processing credits. Negative delta = usage. */
export const creditLedger = sqliteTable("credit_ledger", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  kind: text("kind", { enum: ["ai", "rendering", "processing"] }).notNull().default("ai"),
  delta: integer("delta").notNull(),
  reason: text("reason").notNull().default(""),
  period: text("period").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * One recorded material price observation. History is preserved: a new
 * price is a new row, never an overwrite. Every row carries its source,
 * date and verification status; estimates are never shown as quotations.
 */
export const materialPrices = sqliteTable("material_prices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  material: text("material").notNull(),
  productName: text("product_name").notNull().default(""),
  brand: text("brand").notNull().default(""),
  specification: text("specification").notNull().default(""),
  unit: text("unit").notNull().default("item"),
  price: real("price").notNull(),
  priceLow: real("price_low"),
  priceHigh: real("price_high"),
  currency: text("currency").notNull().default("NGN"),
  country: text("country").notNull().default(""),
  countryCode: text("country_code").notNull().default(""),
  region: text("region").notNull().default(""),
  city: text("city").notNull().default(""),
  supplier: text("supplier").notNull().default(""),
  availability: text("availability").notNull().default(""),
  deliveryLocation: text("delivery_location").notNull().default(""),
  deliveryCharge: real("delivery_charge"),
  source: text("source").notNull(),
  sourceType: text("source_type", {
    enum: ["verified_quotation", "supplier_submitted", "estimated_regional", "historical", "unverified"],
  }).notNull().default("unverified"),
  verificationStatus: text("verification_status", { enum: ["verified", "pending", "unverified", "stale"] })
    .notNull().default("unverified"),
  priceDate: text("price_date").notNull(),
  recordedBy: text("recorded_by").notNull().default(""),
  createdAt: createdAt(),
});

/** Country economic indicators, recorded with source and date. */
export const economicIndicators = sqliteTable("economic_indicators", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  country: text("country").notNull(),
  countryCode: text("country_code").notNull().default(""),
  region: text("region").notNull().default(""),
  city: text("city").notNull().default(""),
  indicator: text("indicator").notNull(),
  value: real("value").notNull(),
  unit: text("unit").notNull().default(""),
  period: text("period").notNull().default(""),
  source: text("source").notNull(),
  sourceDate: text("source_date").notNull(),
  status: text("status", { enum: ["confirmed", "estimate"] }).notNull().default("confirmed"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/** A request for a supplier to refresh a stale price. */
export const priceRequests = sqliteTable("price_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  material: text("material").notNull(),
  country: text("country").notNull().default(""),
  region: text("region").notNull().default(""),
  supplier: text("supplier").notNull().default(""),
  note: text("note").notNull().default(""),
  status: text("status", { enum: ["open", "answered", "closed"] }).notNull().default("open"),
  createdAt: createdAt(),
});

/** A completed (or in-progress) marketplace transaction and its commission. */
export const marketplaceTransactions = sqliteTable("marketplace_transactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  projectId: integer("project_id"),
  category: text("category", { enum: ["materials", "equipment_rental", "professional_services"] })
    .notNull().default("materials"),
  item: text("item").notNull(),
  supplier: text("supplier").notNull().default(""),
  buyer: text("buyer").notNull().default(""),
  quantity: real("quantity").notNull().default(1),
  unit: text("unit").notNull().default("item"),
  unitPrice: real("unit_price").notNull(),
  deliveryCharge: real("delivery_charge").notNull().default(0),
  deliveryInCommission: integer("delivery_in_commission", { mode: "boolean" }).notNull().default(false),
  taxPct: real("tax_pct").notNull().default(0),
  subtotal: real("subtotal").notNull().default(0),
  commissionPct: real("commission_pct").notNull().default(0),
  commissionAmount: real("commission_amount").notNull().default(0),
  commissionPayer: text("commission_payer", { enum: ["supplier", "buyer"] }).notNull().default("supplier"),
  currency: text("currency").notNull().default("NGN"),
  status: text("status", { enum: ["quoted", "ordered", "completed", "cancelled", "refunded", "disputed"] })
    .notNull().default("quoted"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * A building described in words, turned into a conceptual design pack.
 * Status is explicit: conceptual work is never construction-ready.
 */
export const designRequests = sqliteTable("design_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  requirements: text("requirements").notNull().default("{}"),
  layout: text("layout").notNull().default("{}"),
  status: text("status", {
    enum: ["conceptual", "preliminary", "under_review", "revised", "approved", "issued_for_construction"],
  }).notNull().default("conceptual"),
  revision: integer("revision").notNull().default(1),
  projectId: integer("project_id"),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

/* ------------------------------------------------------------------ */
/* Payment provider checkout (22 Dec 2026). Only publishable keys    */
/* are stored — Paystack pk_test_/pk_live_ and Flutterwave FLWPUBK_. */
/* Secret keys are never stored: the founder supplies one transiently */
/* to verify a payment server-to-server, and activation happens only */
/* after the provider confirms amount, currency and reference.       */
/* ------------------------------------------------------------------ */

export const paymentProviderConfigs = sqliteTable("payment_provider_configs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  provider: text("provider", { enum: ["paystack", "flutterwave"] }).notNull(),
  /** Publishable key only. Secret keys must never be written here. */
  publicKey: text("public_key").notNull().default(""),
  mode: text("mode", { enum: ["test", "live"] }).notNull().default("test"),
  businessName: text("business_name").notNull().default(""),
  currencies: text("currencies").notNull().default("NGN"),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
  updatedBy: text("updated_by").notNull().default(""),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

/** One checkout attempt against one invoice. A browser callback only moves
 * an attempt to awaiting_verification; verified means the provider's own
 * verify API confirmed it. */
export const paymentAttempts = sqliteTable("payment_attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  invoiceId: integer("invoice_id").notNull(),
  subscriptionId: integer("subscription_id"),
  workspaceKey: text("workspace_key").notNull().default(""),
  userId: integer("user_id"),
  provider: text("provider", { enum: ["paystack", "flutterwave"] }).notNull(),
  /** Provider mode at checkout: test or live (blank on pre-Phase-6 rows). */
  mode: text("mode").notNull().default(""),
  reference: text("reference").notNull(),
  providerTransactionId: text("provider_transaction_id").notNull().default(""),
  amount: real("amount").notNull(),
  currency: text("currency").notNull().default("NGN"),
  email: text("email").notNull().default(""),
  status: text("status", {
    enum: ["initiated", "awaiting_verification", "verified", "failed", "abandoned"],
  }).notNull().default("initiated"),
  channel: text("channel").notNull().default(""),
  detail: text("detail").notNull().default(""),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

/* ------------------------------------------------------------------ */
/* Phase 2 AI test suite results. One row per test per run: the       */
/* question, expected behaviour, actual result and pass/fail status.  */
/* Deterministic runs check the orchestration layer itself; live runs */
/* put the question through real generation. Test fixtures are never  */
/* written into a workspace as project data.                          */
/* ------------------------------------------------------------------ */

export const aiTestResults = sqliteTable("ai_test_results", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  runId: text("run_id").notNull(),
  testId: text("test_id").notNull(),
  category: text("category").notNull(),
  question: text("question").notNull(),
  expected: text("expected").notNull(),
  result: text("result").notNull().default(""),
  status: text("status", { enum: ["pass", "fail"] }).notNull().default("pass"),
  mode: text("mode", { enum: ["deterministic", "live"] }).notNull().default("deterministic"),
  createdAt: createdAt(),
});


/* ------------------------------------------------------------------ */
/* Phase 3 — core division functionality (23 Dec 2026). Plan          */
/* snapshots, BOQ change proposals (approval before an approved       */
/* budget moves) and BOQ revision snapshots.                          */
/* ------------------------------------------------------------------ */

/** A named, restorable snapshot of the Studio plan (rooms + placed
 * elements) exactly as modelled when saved. */
export const planSnapshots = sqliteTable("plan_snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  /** JSON: { rooms: [...], elements: [...] } without ids. */
  data: text("data").notNull().default("{}"),
  roomCount: integer("room_count").notNull().default(0),
  elementCount: integer("element_count").notNull().default(0),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
});

/** A proposed BOQ change. The approved budget never moves silently:
 * model/price drift and awarded quotations land here first, and only a
 * named person's approval applies them to the BOQ line. */
export const boqChangeProposals = sqliteTable("boq_change_proposals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  boqItemId: integer("boq_item_id"),
  title: text("title").notNull(),
  reason: text("reason").notNull().default(""),
  oldQuantity: real("old_quantity"),
  newQuantity: real("new_quantity"),
  oldRate: real("old_rate"),
  newRate: real("new_rate"),
  source: text("source").notNull().default(""),
  status: text("status", { enum: ["pending", "approved", "rejected"] })
    .notNull().default("pending"),
  proposedBy: text("proposed_by").notNull().default(""),
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: text("decided_at"),
  createdAt: createdAt(),
});

/** A frozen BOQ revision: every line and the total, as issued. */
export const boqRevisions = sqliteTable("boq_revisions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  revision: integer("revision").notNull(),
  note: text("note").notNull().default(""),
  total: real("total").notNull().default(0),
  /** JSON array of BOQ lines at issue. */
  snapshot: text("snapshot").notNull().default("[]"),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Phase 4 — platform connections (23 Dec 2026). Explicit graph       */
/* relationships between components and the records they touch,       */
/* controlled-document reviews, and design change proposals that      */
/* only a named approver can apply. Approved information is never     */
/* silently modified: a proposal carries its simulated impact until  */
/* a person decides, and applying it is recorded like any change.     */
/* ------------------------------------------------------------------ */

/**
 * One explicit relationship in the Building Intelligence Graph:
 * element ↔ room, element ↔ document, element ↔ BOQ line, element ↔
 * revision, element ↔ asset, room ↔ document and so on. Inferred
 * relationships (an opening in a wall, a room measured into quantities)
 * are computed from the record; these are the ones a person states.
 */
export const elementLinks = sqliteTable("element_links", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  fromKind: text("from_kind", {
    enum: ["element", "room", "document", "boq", "revision", "asset", "check", "calc"],
  }).notNull(),
  fromId: integer("from_id").notNull(),
  toKind: text("to_kind", {
    enum: ["element", "room", "document", "boq", "revision", "asset", "check", "calc"],
  }).notNull(),
  toId: integer("to_id").notNull(),
  /** e.g. "opening in", "supported by", "priced in", "drawn on", "serves". */
  relation: text("relation").notNull().default("related to"),
  note: text("note").notNull().default(""),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
});

/** One review decision on one controlled document version. */
export const documentReviews = sqliteTable("document_reviews", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  documentId: integer("document_id").notNull(),
  projectId: integer("project_id").notNull(),
  reviewer: text("reviewer").notNull(),
  status: text("status", {
    enum: ["in_review", "approved", "changes_requested", "rejected"],
  }).notNull().default("in_review"),
  notes: text("notes").notNull().default(""),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/**
 * A proposed design change with its simulated impact. Status moves
 * pending → approved/rejected by a named person; an approved proposal
 * may then be applied to the model element or room it targets (never
 * to an approved budget or issued drawing — those get their own
 * proposal/revision through the existing controls).
 */
export const changeProposals = sqliteTable("change_proposals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  targetKind: text("target_kind", { enum: ["element", "room", "manual"] }).notNull().default("manual"),
  targetId: integer("target_id"),
  targetLabel: text("target_label").notNull().default(""),
  /** The property proposed to change, e.g. thicknessMm, material, width. */
  field: text("field").notNull().default(""),
  fromValue: text("from_value").notNull().default(""),
  toValue: text("to_value").notNull().default(""),
  unit: text("unit").notNull().default(""),
  /** JSON: the simulated impact sections exactly as reported. */
  impactSummary: text("impact_summary").notNull().default("[]"),
  /** Priced only from recorded BOQ rates; null means not priceable yet. */
  costImpact: real("cost_impact"),
  daysImpact: integer("days_impact"),
  status: text("status", {
    enum: ["pending", "approved", "rejected", "applied", "superseded"],
  }).notNull().default("pending"),
  requestedFrom: text("requested_from").notNull().default(""),
  proposedBy: text("proposed_by").notNull().default(""),
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
  decisionNotes: text("decision_notes").notNull().default(""),
  approvalId: integer("approval_id"),
  decisionId: integer("decision_id"),
  appliedAt: integer("applied_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Phase 5 — advanced intelligence (23 Dec 2026). Local material      */
/* categories a workspace adds for its own market, and price-         */
/* movement alerts evaluated against the sourced price ledger.        */
/* Neither seeds data: categories and alerts exist only when a user   */
/* creates them, and an alert can only fire on recorded prices.       */
/* ------------------------------------------------------------------ */

/** A local material category beyond the built-in catalogue. */
export const materialCategories = sqliteTable("material_categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  name: text("name").notNull(),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
});

/** Watch a material in a place; fires when recorded prices move past the threshold. */
export const priceAlerts = sqliteTable("price_alerts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  material: text("material").notNull(),
  country: text("country").notNull().default(""),
  region: text("region").notNull().default(""),
  direction: text("direction", { enum: ["any", "rise", "fall"] }).notNull().default("any"),
  thresholdPct: real("threshold_pct").notNull().default(5),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Phase 6 — production and global expansion (23 Dec 2026). Supplier  */
/* submission/verification, sanitised platform monitoring events and  */
/* timings, the feature acceptance report, and deployment records.    */
/* Nothing is seeded: every row is a real submission, a measured      */
/* event, a test that ran, or a deployment the founder recorded.      */
/* ------------------------------------------------------------------ */

/**
 * One supplier-submitted price or product awaiting verification. It only
 * enters the material-price ledger / Connect catalogue after a named
 * verifier (never the submitter) approves it; the decision, verifier and
 * date stay on the record. No live supplier feed exists — submissions
 * are manual and labelled as such.
 */
export const supplierSubmissions = sqliteTable("supplier_submissions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  kind: text("kind", { enum: ["price", "product"] }).notNull().default("price"),
  supplierName: text("supplier_name").notNull(),
  submittedBy: text("submitted_by").notNull(),
  material: text("material").notNull().default(""),
  productName: text("product_name").notNull().default(""),
  brand: text("brand").notNull().default(""),
  specification: text("specification").notNull().default(""),
  unit: text("unit").notNull().default("item"),
  price: real("price").notNull(),
  currency: text("currency").notNull().default("NGN"),
  country: text("country").notNull().default(""),
  countryCode: text("country_code").notNull().default(""),
  region: text("region").notNull().default(""),
  city: text("city").notNull().default(""),
  availability: text("availability").notNull().default(""),
  delivery: text("delivery").notNull().default(""),
  source: text("source").notNull(),
  sourceDate: text("source_date").notNull(),
  notes: text("notes").notNull().default(""),
  status: text("status", {
    enum: ["submitted", "under_review", "verified", "rejected", "needs_info"],
  }).notNull().default("submitted"),
  verifierName: text("verifier_name").notNull().default(""),
  verificationNotes: text("verification_notes").notNull().default(""),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
  materialPriceId: integer("material_price_id"),
  productId: integer("product_id"),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

/**
 * Sanitised monitoring event: a failed action, a slow action, or a
 * client-measured timing. Messages are scrubbed of emails, keys and
 * tokens before storage; no request arguments are ever recorded.
 * subjectHash is a SHA-256 of a normalised identifier (e.g. a sign-in
 * email) used only for rate limiting — never the identifier itself.
 */
export const platformEvents = sqliteTable("platform_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull().default(""),
  category: text("category", {
    enum: ["ai", "auth", "database", "file", "project", "integration", "payment", "performance", "system"],
  }).notNull(),
  severity: text("severity", { enum: ["info", "warning", "error"] }).notNull().default("info"),
  action: text("action").notNull().default(""),
  message: text("message").notNull().default(""),
  durationMs: integer("duration_ms"),
  subjectHash: text("subject_hash").notNull().default(""),
  createdAt: createdAt(),
});

/** One feature in the acceptance report, with its evidence and limits. */
export const acceptanceRecords = sqliteTable("acceptance_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  featureKey: text("feature_key").notNull(),
  feature: text("feature").notNull(),
  phase: text("phase").notNull().default(""),
  status: text("status", {
    enum: ["working", "partially_working", "broken", "not_implemented", "implemented_not_verified"],
  }).notNull().default("implemented_not_verified"),
  problem: text("problem").notNull().default(""),
  changes: text("changes").notNull().default(""),
  testPerformed: text("test_performed").notNull().default(""),
  testResult: text("test_result").notNull().default(""),
  limitations: text("limitations").notNull().default(""),
  testedBy: text("tested_by").notNull().default(""),
  testedAt: text("tested_at").notNull().default(""),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

/** A deployment the founder recorded: environment, version, live state. */
export const deploymentRecords = sqliteTable("deployment_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  environment: text("environment", { enum: ["development", "staging", "production"] })
    .notNull().default("production"),
  version: text("version").notNull(),
  commitRef: text("commit_ref").notNull().default(""),
  url: text("url").notNull().default(""),
  status: text("status", { enum: ["live", "superseded", "rolled_back", "failed"] })
    .notNull().default("live"),
  notes: text("notes").notNull().default(""),
  recordedBy: text("recorded_by").notNull().default(""),
  deployedAt: text("deployed_at").notNull().default(""),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});
