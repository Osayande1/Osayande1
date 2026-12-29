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
  /** Marketplace contact: does this supplier show their phone number to
   * buyers, or hide it? "show" — the number is visible and Call dials
   * it directly. "hide" — the number is never shown; buyers ask for a
   * call back instead, and their own number is shared only with this
   * supplier for that one request. Default: show. */
  phoneVisibility: text("phone_visibility", { enum: ["show", "hide"] }).notNull().default("show"),
  /** How this supplier prefers to be reached: message or call, message
   * only, or call only. Never a claim that in-app voice calling exists
   * — Call is always tap-to-call on the buyer's phone. */
  contactPreference: text("contact_preference", { enum: ["message_or_call", "message_only", "call_only"] })
    .notNull().default("message_or_call"),
  /** Marketplace listing tier: basic (free) / professional / premium. */
  listingTier: text("listing_tier", { enum: ["basic", "professional", "premium"] }).notNull().default("basic"),
  verificationStatus: text("verification_status", { enum: ["unverified", "pending", "verified"] }).notNull().default("unverified"),
  featured: integer("featured", { mode: "boolean" }).notNull().default(false),
  categories: text("categories").notNull().default(""),
  serviceArea: text("service_area").notNull().default(""),
  services: text("services").notNull().default(""),
  qualifications: text("qualifications").notNull().default(""),
  portfolioUrl: text("portfolio_url").notNull().default(""),
  /** Trust control (Phase 6): who submitted the entry, and the named
   * founder/independent verifier who verified or featured it. The owner
   * can never set these through saveDirectoryEntry. */
  submittedByWorkspaceKey: text("submitted_by_workspace_key").notNull().default(""),
  submittedByName: text("submitted_by_name").notNull().default(""),
  verifiedBy: text("verified_by").notNull().default(""),
  verifiedAt: text("verified_at"),
  verificationReason: text("verification_reason").notNull().default(""),
  featuredBy: text("featured_by").notNull().default(""),
  featuredAt: text("featured_at"),
  featuredReason: text("featured_reason").notNull().default(""),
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

/** Marketplace messaging — in-app enquiries between a buyer and a
 * supplier listing. Every message is typed by a real person and saved
 * with who sent it; nothing is invented. A thread is one supplier plus
 * one product (or no product, for a general enquiry). senderRole tells
 * which side of the conversation wrote it: "buyer" (the workspace
 * asking) or "supplier" (the person managing that supplier listing,
 * replying as the listing). */
export const supplierMessages = sqliteTable("supplier_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull().default("owner"),
  directoryId: integer("directory_id").notNull(),
  productId: integer("product_id"),
  senderRole: text("sender_role", { enum: ["buyer", "supplier"] }).notNull().default("buyer"),
  senderName: text("sender_name").notNull().default(""),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

/** Call-back requests — used when a supplier hides their number. The
 * buyer asks to be called back; the supplier sees the buyer's name,
 * number and note, and marks the request called or done. The hidden
 * supplier number is never stored in, or returned by, this record. */
export const supplierCallbackRequests = sqliteTable("supplier_callback_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull().default("owner"),
  directoryId: integer("directory_id").notNull(),
  productId: integer("product_id"),
  requesterName: text("requester_name").notNull(),
  requesterPhone: text("requester_phone").notNull(),
  note: text("note").notNull().default(""),
  status: text("status", { enum: ["requested", "called", "done"] }).notNull().default("requested"),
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
  /** Named checker — required before a revision can be issued. */
  checkedBy: text("checked_by").notNull().default(""),
  /** Named authorised professional — required before approval. */
  approvedBy: text("approved_by").notNull().default(""),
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

/** Saved views on the project record — BIM Explorer filters, Build table
 * views and the Studio saved view (migration 0034). Server-side, so they
 * follow the account across devices and sign-in; `surface` says which
 * workbench a view belongs to. Rows written before 0034 are BIM views. */
export const savedViews = sqliteTable("saved_views", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  surface: text("surface", { enum: ["bim", "build", "studio"] }).notNull().default("bim"),
  name: text("name").notNull(),
  /** JSON config, shape per surface (BIM filter / Build tab / Studio display). */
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

/** Project invitations. Phase 7: a sent/accepted invitation with an email
 * also creates a project_access grant — when that person signs up or signs
 * in with the invited email, the grant links to their account and opens
 * that one project only. Draft/declined/revoked invitations grant nothing. */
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
  /** Enforced access level for the linked account (Phase 7). Existing
   * invitations default to viewer — nobody gains write access retroactively. */
  accessLevel: text("access_level", { enum: ["viewer", "contributor", "approver", "admin"] })
    .notNull().default("viewer"),
  sentDate: text("sent_date"),
  createdAt: createdAt(),
});

/**
 * Phase 7 — real project access grants. One row per invited person per
 * project (from a project invitation or an external organisation member).
 * Pending until an account with the invited email signs up / signs in,
 * then active and linked by user_id. Access is to this project only —
 * never the owner's other projects or workspace. Revoking the invitation
 * or removing the member revokes the grant.
 */
export const projectAccess = sqliteTable("project_access", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  invitationId: integer("invitation_id"),
  orgMemberId: integer("org_member_id"),
  email: text("email").notNull().default(""),
  userId: integer("user_id"),
  name: text("name").notNull().default(""),
  collaboratorType: text("collaborator_type", { enum: ["internal", "external"] }).notNull().default("external"),
  accessLevel: text("access_level", { enum: ["viewer", "contributor", "approver", "admin"] })
    .notNull().default("viewer"),
  /** Permission-matrix role the server enforces for this grant. */
  matrixRole: text("matrix_role").notNull().default("Viewer"),
  professionalRole: text("professional_role").notNull().default(""),
  permissions: text("permissions").notNull().default(""),
  status: text("status", { enum: ["pending", "active", "revoked"] }).notNull().default("pending"),
  /** Single-use claim code (hash only): access activates only when the
   * account with the invited email enters the code sent to that email —
   * an unverified email claim alone never opens a project. */
  tokenHash: text("token_hash").notNull().default(""),
  tokenExpiresAt: text("token_expires_at"),
  invitedBy: text("invited_by").notNull().default(""),
  acceptedAt: text("accepted_at"),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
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
  /** Controlled-document identity (Phase 6): stable document number,
   * version, review status and an append-only audit history (JSON).
   * The downloadable PDF is a rendering of this record, not the record. */
  docNumber: text("doc_number").notNull().default(""),
  version: integer("version").notNull().default(1),
  reviewStatus: text("review_status").notNull().default("issued"),
  auditHistory: text("audit_history").notNull().default("[]"),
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
  /** How the account was first created (migration 0036). Existing rows
   * stay "password"; Google/Apple accounts keep an unusable random
   * password hash until the holder sets a password through recovery. */
  authProvider: text("auth_provider", { enum: ["password", "google", "apple"] })
    .notNull()
    .default("password"),
  /** Stable provider subject (`sub`) — never the email — for Google. */
  googleSubject: text("google_subject"),
  googleLinkedAt: integer("google_linked_at", { mode: "timestamp_ms" }),
  /** Stable provider subject (`sub`) — never the email — for Apple. */
  appleSubject: text("apple_subject"),
  appleLinkedAt: integer("apple_linked_at", { mode: "timestamp_ms" }),
  profession: text("profession").notNull().default(""),
  organisation: text("organisation").notNull().default(""),
  country: text("country").notNull().default(""),
  billingCurrency: text("billing_currency").notNull().default("NGN"),
  /** Current individual plan key; the founder is never plan-limited. */
  planKey: text("plan_key").notNull().default("explorer"),
  /** Appearance choice (migration 0032): light is the default for every
   * account; dark/system only when the user explicitly picks them in
   * Settings. Saved on the account so it follows sign-in, and mirrored
   * on the device for the signed-out front door. */
  themePreference: text("theme_preference", { enum: ["light", "dark", "system"] })
    .notNull()
    .default("light"),
  /** Settings (migration 0033): language/region formatting, measurement
   * units and which derived notifications reach this account. Region
   * country reuses `country` above; preferred currency reuses
   * `billingCurrency`. Every toggle is enforced in getDashboard. */
  language: text("language").notNull().default("en-GB"),
  units: text("units", { enum: ["metric", "imperial"] }).notNull().default("metric"),
  notifUpdates: integer("notif_updates", { mode: "boolean" }).notNull().default(true),
  notifApprovals: integer("notif_approvals", { mode: "boolean" }).notNull().default(true),
  notifDecisions: integer("notif_decisions", { mode: "boolean" }).notNull().default(true),
  notifMentions: integer("notif_mentions", { mode: "boolean" }).notNull().default(true),
  notifBilling: integer("notif_billing", { mode: "boolean" }).notNull().default(true),
  /** When the account's email was verified with a one-time code (migration
   * 0027). Null means not verified yet — verification is recorded and
   * shown, and no workspace feature is blocked by it today; see
   * getEmailDeliveryStatus for why no verification email is sent. */
  emailVerifiedAt: integer("email_verified_at", { mode: "timestamp_ms" }),
  /** TOTP authenticator-app MFA is switched on for this account. */
  mfaEnabled: integer("mfa_enabled", { mode: "boolean" }).notNull().default(false),
  /** The founder marked this account as one that must use MFA (migration
   * 0027). Accounts holding an active admin grant are also required —
   * see mfaRequiredFor in actions.ts. */
  mfaRequired: integer("mfa_required", { mode: "boolean" }).notNull().default(false),
  /** First-minute guided tour finished or skipped (migration 0034), saved
   * on the account so it is shown once, not on every device. */
  tourDone: integer("tour_done", { mode: "boolean" }).notNull().default(false),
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
  /**
   * "full" opens the workspace; "mfa_setup" (migration 0027) is the
   * limited session issued when a sign-in passes the password but the
   * account must still enrol in MFA — it can only enrol/confirm MFA
   * and sign out, and every workspace action refuses it until the
   * enrolment completes and the session is upgraded to "full".
   */
  scope: text("scope", { enum: ["full", "mfa_setup"] }).notNull().default("full"),
  createdAt: createdAt(),
});

/**
 * One in-flight Google/Apple authorization (migration 0036). Only
 * hashes of the state, nonce and PKCE verifier are stored; the plain
 * verifier stays in the browser that started the flow. Rows expire in
 * 10 minutes and are consumed once, before the code exchange.
 */
export const oauthStates = sqliteTable("oauth_states", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  provider: text("provider", { enum: ["google", "apple"] }).notNull(),
  intent: text("intent", { enum: ["signin", "link"] }).notNull().default("signin"),
  /** Set only for a signed-in account linking a provider. */
  userId: integer("user_id"),
  stateHash: text("state_hash").notNull().unique(),
  nonceHash: text("nonce_hash").notNull(),
  codeVerifierHash: text("code_verifier_hash").notNull().default(""),
  mode: text("mode", { enum: ["signup", "signin"] }).notNull().default("signin"),
  profession: text("profession").notNull().default(""),
  organisation: text("organisation").notNull().default(""),
  themePreference: text("theme_preference", { enum: ["light", "dark", "system"] })
    .notNull()
    .default("light"),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/**
 * Password recovery. When a mail provider is configured, requesting a
 * reset issues a one-time code and emails it through the same mailer as
 * verification codes; until then (or if sending fails) the founder can
 * issue a code from Administration and pass it directly. Only the
 * SHA-256 hash of the code is stored; codes expire in 2 hours, work
 * once, and issuing a new one revokes earlier unused codes.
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
/* MFA + email verification (migration 0027, 23 Dec 2026).            */
/* TOTP secrets are stored as base32 text: this runtime has no        */
/* secrets store or encryption key, so at-rest encryption of the      */
/* secret is not possible here — the database file is the boundary,   */
/* as it already is for password and session hashes. Codes (backup,   */
/* challenge, recovery, email) are stored only as SHA-256 hashes,     */
/* expire, and work once.                                             */
/* ------------------------------------------------------------------ */

/** One row per account: the authenticator secret, unconfirmed until the
 * first TOTP code verifies. Re-enrolment replaces the row. */
export const mfaSecrets = sqliteTable("mfa_secrets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  secret: text("secret").notNull(),
  createdAt: createdAt(),
  confirmedAt: integer("confirmed_at", { mode: "timestamp_ms" }),
});

/** Single-use backup codes: only the SHA-256 hash is stored. */
export const mfaBackupCodes = sqliteTable("mfa_backup_codes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  codeHash: text("code_hash").notNull(),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/**
 * Second-factor step of a sign-in: issued after the password checks
 * out, exchanged for a session by one TOTP or backup code. 10-minute
 * expiry, 5 wrong codes kills the challenge.
 */
export const mfaChallenges = sqliteTable("mfa_challenges", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  challengeHash: text("challenge_hash").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  usedAt: integer("used_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/**
 * MFA recovery (lost authenticator AND lost backup codes): mirrors
 * password recovery — the user requests, the founder issues a
 * one-time code and passes it directly, and using it switches MFA
 * off for that account and signs out every session.
 */
export const mfaRecoveryRequests = sqliteTable("mfa_recovery_requests", {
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

/**
 * Email verification codes. Sign-up, an email change and a self-service
 * request issue and email a code when a mail provider is configured;
 * until then (or if sending fails) the founder issues one from
 * Administration and passes it directly. Nothing here claims an email
 * was sent unless the provider accepted it.
 */
export const emailVerifications = sqliteTable("email_verifications", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull(),
  email: text("email").notNull(),
  status: text("status", { enum: ["requested", "issued", "verified", "revoked"] })
    .notNull()
    .default("requested"),
  codeHash: text("code_hash").notNull().default(""),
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
  /** Phase 4 (new directive): who owns carrying the decision out, the
   * controlled documents it rests on (numbers/titles as recorded), and
   * what follows from it. Blank = not recorded, never assumed. */
  responsiblePerson: text("responsible_person").notNull().default(""),
  relatedDocuments: text("related_documents").notNull().default(""),
  consequences: text("consequences").notNull().default(""),
  createdAt: createdAt(),
});

/** Project Risk Intelligence — scored likelihood × impact, owned, mitigated. */
export const risks = sqliteTable("risks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  division: text("division").notNull().default("intelligence"),
  title: text("title").notNull(),
  category: text("category", {
    enum: ["budget", "schedule", "design", "procurement", "material", "site",
      "quality", "compliance", "technical", "financial", "operational"],
  }).notNull().default("technical"),
  likelihood: integer("likelihood").notNull().default(3),
  impact: integer("impact").notNull().default(3),
  owner: text("owner").notNull().default(""),
  /** Why this risk exists and what drives the score — shown with the
   * score so a number never stands without its factors. */
  explanation: text("explanation").notNull().default(""),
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
  /** Where the supplier is, distinct from where delivery goes; and when
   * the price was last confirmed still current (staleness runs from
   * this date when recorded, else from the effective price date). */
  supplierLocation: text("supplier_location").notNull().default(""),
  lastConfirmedDate: text("last_confirmed_date"),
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
  /** For a proposed new variation line (no existing BOQ line): the
   * section and unit the approved line will be created with. */
  section: text("section").notNull().default(""),
  unit: text("unit").notNull().default(""),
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
/* Global Phase 2 — Shared Intelligence Foundation (28 Dec 2026).     */
/* The four core capabilities are shared technologies, not a new      */
/* division: the Building Intelligence Engine reads the one project    */
/* record (graph, impact trail, lifecycle — already in this schema),   */
/* Design-to-Cost compares priced options from recorded BOQ rates      */
/* only, the Change Impact Engine's reports live in changeProposals,   */
/* and the AI Project Director stores briefings computed from the      */
/* record (deterministic, no LLM, no invented facts). Nothing here     */
/* seeds data: briefings and cost options exist only when a user       */
/* asks for them on a real project.                                    */
/* ------------------------------------------------------------------ */

/**
 * A computed AI Project Director briefing, stored so it can be re-read.
 * `payload` is JSON: complete-update sections, or the ranked priorities
 * with their reasoning and proposed actions. Computed from the project
 * record at generation time; a later briefing re-reads the record.
 */
export const directorBriefings = sqliteTable("director_briefings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  kind: text("kind", { enum: ["complete_update", "priorities"] }).notNull(),
  title: text("title").notNull(),
  payload: text("payload").notNull().default("{}"),
  generatedBy: text("generated_by").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * A Design-to-Cost comparison option. The original is the priced BOQ
 * as it stands; an alternative prices ONE BOQ line (or one section)
 * at a different, sourced rate. `total` is the whole-project total
 * with that one line re-priced — never a whole new invented bill.
 * `total`/`deltaVsOriginal` are null until a sourced rate is recorded:
 * an unpriced option is shown as unpriced, never as a quotation.
 * Approving an option records the decision only; the BOQ itself moves
 * only through a BOQ change proposal by the QS.
 */
export const costOptions = sqliteTable("cost_options", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  kind: text("kind", {
    enum: ["original", "lower_cost_material", "alternative_structure", "different_facade", "different_finishes", "other"],
  }).notNull().default("other"),
  basis: text("basis").notNull().default(""),
  boqItemId: integer("boq_item_id"),
  boqSection: text("boq_section").notNull().default(""),
  alternativeRate: real("alternative_rate"),
  alternativeSource: text("alternative_source").notNull().default(""),
  alternativeSourceDate: text("alternative_source_date"),
  total: real("total"),
  deltaVsOriginal: real("delta_vs_original"),
  tradeoffs: text("tradeoffs").notNull().default(""),
  status: text("status", { enum: ["proposed", "approved", "rejected"] }).notNull().default("proposed"),
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
  decisionNote: text("decision_note").notNull().default(""),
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
  supplierLocation: text("supplier_location").notNull().default(""),
  deliveryCharge: real("delivery_charge"),
  /** Account that submitted it, so the same account cannot verify its
   * own submission under an invented verifier name. */
  submittedByAccount: text("submitted_by_account").notNull().default(""),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

/* ------------------------------------------------------------------ */
/* Migration 0028 — live supplier feeds (item 6) and the exchange-    */
/* rate ledger (item 8). A feed is a registered public price source:  */
/* name, supplier, endpoint URL and format. Nothing is seeded and no  */
/* feed is connected until the founder registers one and a run        */
/* succeeds. A run fetches the endpoint, validates every row, and     */
/* writes accepted rows as supplier submissions (source = the feed) — */
/* never straight into the price ledger, which still needs a named    */
/* verifier. Exchange rates are stored per fetch with source and      */
/* date; history is preserved and only a fresh rate may be shown.     */
/* ------------------------------------------------------------------ */

/** A registered supplier price feed (public URL only — no API keys stored). */
export const supplierFeeds = sqliteTable("supplier_feeds", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  workspaceKey: text("workspace_key").notNull(),
  name: text("name").notNull(),
  supplierName: text("supplier_name").notNull().default(""),
  endpointUrl: text("endpoint_url").notNull(),
  format: text("format", { enum: ["json", "csv"] }).notNull().default("json"),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
  status: text("status", { enum: ["not_connected", "active", "error", "disabled"] })
    .notNull().default("not_connected"),
  lastRunAt: integer("last_run_at", { mode: "timestamp_ms" }),
  lastError: text("last_error").notNull().default(""),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
  /**
   * Column mapping (migration 0030): real public price lists rarely use
   * ARCHSPHERE's column names. A feed may name the columns that hold the
   * material, price, unit and price date, and either a currency column or
   * one fixed 3-letter currency (same for country). Defaults are the
   * documented format, so existing feeds are unaffected. The mapping only
   * says where to look — row validation is never relaxed.
   */
  materialColumn: text("material_column").notNull().default("material"),
  priceColumn: text("price_column").notNull().default("price"),
  currencyColumn: text("currency_column").notNull().default(""),
  currencyFixed: text("currency_fixed").notNull().default(""),
  dateColumn: text("date_column").notNull().default("priceDate"),
  unitColumn: text("unit_column").notNull().default("unit"),
  countryFixed: text("country_fixed").notNull().default(""),
  countryCodeFixed: text("country_code_fixed").notNull().default(""),
});

/** One ingestion run of one feed: what was fetched, accepted, rejected, why. */
export const supplierFeedRuns = sqliteTable("supplier_feed_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  feedId: integer("feed_id").notNull(),
  workspaceKey: text("workspace_key").notNull(),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  status: text("status", { enum: ["running", "success", "partial", "failed"] })
    .notNull().default("running"),
  rowsFetched: integer("rows_fetched").notNull().default(0),
  rowsAccepted: integer("rows_accepted").notNull().default(0),
  rowsRejected: integer("rows_rejected").notNull().default(0),
  error: text("error").notNull().default(""),
  /** JSON array of {row, reason} for rejected rows — evidence, not a dump. */
  detail: text("detail").notNull().default("[]"),
});

/**
 * One exchange-rate observation: how many units of `currency` one unit of
 * the base currency buys (base NGN). Source and source date are part of the
 * record; a rate is only ever shown with both. History is preserved — a
 * refresh writes new rows, never overwrites.
 */
export const exchangeRates = sqliteTable("exchange_rates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  baseCurrency: text("base_currency").notNull().default("NGN"),
  currency: text("currency").notNull(),
  rate: real("rate").notNull(),
  source: text("source").notNull(),
  sourceDate: text("source_date").notNull(),
  fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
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

/* ------------------------------------------------------------------ */
/* Items 1–5 of the honestly-not-done list (23 Dec 2026, migration     */
/* 0026). Real GIS snapshots, wall elements for CAD authoring, stored   */
/* 3D solid-clash runs and preliminary structural-analysis runs.       */
/* Nothing here is seeded: every row comes from a user action or a     */
/* named live source, and every stored run keeps its method, inputs    */
/* and source beside its results.                                      */
/* ------------------------------------------------------------------ */

/**
 * Wall elements for real 2D CAD drafting: a line segment in plan metres
 * with thickness, height, material and structural role. Walls are the
 * drafting primitive — rooms stay the space record, walls are the built
 * fabric, and both feed the 3D model, IFC export, takeoff and clash.
 */
export const walls = sqliteTable("walls", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  level: integer("level").notNull().default(0),
  name: text("name").notNull().default("Wall"),
  /** Plan endpoints in metres, origin at the plot front-left corner. */
  x1M: real("x1_m").notNull(),
  y1M: real("y1_m").notNull(),
  x2M: real("x2_m").notNull(),
  y2M: real("y2_m").notNull(),
  thicknessMm: real("thickness_mm").notNull().default(225),
  heightM: real("height_m").notNull().default(3.1),
  material: text("material").notNull().default(""),
  role: text("role", { enum: ["load_bearing", "non_load_bearing", "partition", "retaining"] })
    .notNull().default("non_load_bearing"),
  /** Drafting layer: walls, structure, openings, services, annotations. */
  layer: text("layer").notNull().default("walls"),
  status: text("status", { enum: ["modelled", "coordinated", "issued", "built"] })
    .notNull().default("modelled"),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * Live GIS snapshot for one project, fetched from named open sources and
 * cached with its fetch date. The snapshot is the evidence — the panel
 * shows the source and the date, and a failed fetch is stored as a
 * failure, never papered over with older data.
 */
export const gisSnapshots = sqliteTable("gis_snapshots", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  /** JSON: Nominatim reverse-geocode result (display name, address parts). */
  placeJson: text("place_json").notNull().default("{}"),
  /** JSON: Overpass nearby features, grouped by kind, within the search radius. */
  nearbyJson: text("nearby_json").notNull().default("[]"),
  /** JSON: authoritative layers that are NOT available, with the exact source that would be needed. */
  unavailableJson: text("unavailable_json").notNull().default("[]"),
  /** JSON: terrain, boundaries, weather now and sun times from a real refresh (0029). */
  extraJson: text("extra_json").notNull().default("{}"),
  status: text("status", { enum: ["ok", "partial", "failed"] }).notNull().default("ok"),
  error: text("error").notNull().default(""),
  fetchedAt: integer("fetched_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  createdAt: createdAt(),
});

/**
 * Registered external GIS layers (0029): a public GeoJSON URL from a
 * real provider — e.g. a planning authority's open-data feed — that was
 * fetched and validated before the record was stored. The URL is the
 * integration point; no key or secret is stored.
 */
export const gisExternalLayers = sqliteTable("gis_external_layers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  workspaceKey: text("workspace_key").notNull().default(""),
  layer: text("layer").notNull(),
  sourceName: text("source_name").notNull().default(""),
  sourceUrl: text("source_url").notNull(),
  status: text("status", { enum: ["ok", "failed"] }).notNull().default("ok"),
  featureCount: integer("feature_count").notNull().default(0),
  bboxJson: text("bbox_json").notNull().default("null"),
  propertyKeysJson: text("property_keys_json").notNull().default("[]"),
  error: text("error").notNull().default(""),
  lastCheckedAt: integer("last_checked_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/** One stored 3D solid-clash run: findings are JSON, so the run can be re-read without re-running. */
export const clashRuns = sqliteTable("clash_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  /** JSON: ClashFinding[] — pair, overlap volume, severity, viewpoint, sourceKey. */
  findingsJson: text("findings_json").notNull().default("[]"),
  solidsChecked: integer("solids_checked").notNull().default(0),
  clashesFound: integer("clashes_found").notNull().default(0),
  openingsFound: integer("openings_found").notNull().default(0),
  /** What was checked and what was not (e.g. no MEP solids placed). */
  coverageNote: text("coverage_note").notNull().default(""),
  runAt: integer("run_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  createdAt: createdAt(),
});

/**
 * One preliminary structural-analysis run. The solver is linear-elastic
 * (direct stiffness method); every run stores its method, inputs and
 * results together, and every result is labelled preliminary — never
 * certified engineering.
 */
export const structuralRuns = sqliteTable("structural_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  calcSheetId: integer("calc_sheet_id"),
  title: text("title").notNull(),
  template: text("template").notNull().default("custom"),
  method: text("method").notNull().default(""),
  /** JSON: nodes, members, supports, loads (with units). */
  inputsJson: text("inputs_json").notNull().default("{}"),
  /** JSON: reactions, member end forces, max moment/shear/deflection. */
  resultsJson: text("results_json").notNull().default("{}"),
  status: text("status", { enum: ["preliminary", "checked"] }).notNull().default("preliminary"),
  checkedBy: text("checked_by").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * Partner Hub (Connect) — companies that partner with ARCHSPHERE and
 * with each other. A partner exists only after it applies from its own
 * signed-in account and the founder approves it: status starts
 * "pending", and only "approved" partners are listed anywhere, carry
 * the Verified Partner badge, post collaborations or invite/be invited
 * through the hub. Nobody is seeded or listed by association — the
 * reference companies the platform is measured against must apply and
 * be approved like anyone else. Partnership grants no access to any
 * user's private projects and moves no money: project access still
 * comes only from a project owner's invitation (project_access claim
 * codes), and payments still go through Billing, invoice-first until
 * a payment provider is connected.
 */
export const partners = sqliteTable("partners", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** The applicant account's workspace: "user:<id>". The founder
   * approves partnerships and never applies for one. */
  workspaceKey: text("workspace_key").notNull(),
  userId: integer("user_id").notNull(),
  companyName: text("company_name").notNull(),
  partnerType: text("partner_type", {
    enum: ["technology", "practice", "supplier", "academic"],
  }).notNull().default("practice"),
  contactName: text("contact_name").notNull().default(""),
  contactEmail: text("contact_email").notNull().default(""),
  country: text("country").notNull().default(""),
  countryCode: text("country_code").notNull().default(""),
  city: text("city").notNull().default(""),
  website: text("website").notNull().default(""),
  /** What the partner brings: software, services, materials, teaching. */
  offer: text("offer").notNull().default(""),
  /** What the partner is looking for from other partners. */
  lookingFor: text("looking_for").notNull().default(""),
  /** Project-type groups worked on, comma-separated (see projectTypes). */
  projectTypes: text("project_types").notNull().default(""),
  /** Explicit opt-in: list this partner's own catalogue prices in Market. */
  listCatalogueInMarket: integer("list_catalogue_in_market", { mode: "boolean" })
    .notNull().default(false),
  status: text("status", {
    enum: ["pending", "approved", "declined", "suspended", "withdrawn"],
  }).notNull().default("pending"),
  /** Founder decision record: who decided, when, and why. */
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: text("decided_at"),
  decisionReason: text("decision_reason").notNull().default(""),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/**
 * A collaboration posted by an approved partner for other partners:
 * "we need a structural firm in Kenya for a bridge", "we supply steel
 * in Lagos". Other approved partners answer; accepting an answer opens
 * no project by itself — joint work still starts with a project
 * owner's invitation into one shared project.
 */
export const partnerCollaborations = sqliteTable("partner_collaborations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  partnerId: integer("partner_id").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  country: text("country").notNull().default(""),
  countryCode: text("country_code").notNull().default(""),
  city: text("city").notNull().default(""),
  /** Project type from the global list, or "" for any. */
  projectType: text("project_type").notNull().default(""),
  /** Partner type sought, or "any". */
  seekingType: text("seeking_type", {
    enum: ["any", "technology", "practice", "supplier", "academic"],
  }).notNull().default("any"),
  status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/** One approved partner's answer to another partner's collaboration. */
export const partnerCollaborationResponses = sqliteTable("partner_collaboration_responses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  collaborationId: integer("collaboration_id").notNull(),
  partnerId: integer("partner_id").notNull(),
  message: text("message").notNull().default(""),
  status: text("status", { enum: ["interested", "accepted", "declined", "withdrawn"] })
    .notNull().default("interested"),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/**
 * Partner waitlist (Connect, Phase 9) — an interested company that is
 * not ready to apply to partner leaves its name, company, email and
 * what it wants to explore. Entries sit in a founder-only queue for
 * follow-up when the app is out: joining sends no email, lists nobody
 * as a partner and grants no access. Only the founder sees the queue;
 * a company sees only its own entry and can withdraw it.
 */
export const partnerWaitlist = sqliteTable("partner_waitlist", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** The signed-in account that joined: "user:<id>". */
  workspaceKey: text("workspace_key").notNull(),
  userId: integer("user_id").notNull(),
  contactName: text("contact_name").notNull().default(""),
  companyName: text("company_name").notNull(),
  contactEmail: text("contact_email").notNull().default(""),
  /** What the company wants to explore with ARCHSPHERE. */
  explore: text("explore").notNull().default(""),
  status: text("status", {
    enum: ["waiting", "contacted", "archived", "withdrawn"],
  }).notNull().default("waiting"),
  /** Founder follow-up record: who acted, and when. */
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: text("decided_at"),
  createdAt: createdAt(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

/**
 * Founder test project seed marker (25 Dec 2026). The founder asked for
 * one complete, clearly labelled test project he can open and delete.
 * One row per workspace records that the one-time seed has run; after
 * he deletes the project the marker stays as "deleted", so the seed
 * can never silently recreate it. Existing accounts and projects are
 * never touched by the seed.
 */
export const founderTestProjectSeeds = sqliteTable("founder_test_project_seeds", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** "owner" for the founder workspace, or "user:<id>" for his account. */
  workspaceKey: text("workspace_key").notNull().unique(),
  projectId: integer("project_id"),
  status: text("status", { enum: ["seeded", "deleted"] }).notNull().default("seeded"),
  seededAt: integer("seeded_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  deletedAt: integer("deleted_at", { mode: "timestamp_ms" }),
});

/**
 * STYLARC-inspired client journey records (27 Dec 2026): a per-project
 * mood board (Step 01 Concept), client review comments pinned to a
 * room/view (Step 04 Client Review Walkthrough), and journey step
 * decisions (the 7-step client journey over the 14-stage lifecycle).
 * All three are real user-entered records — never seeded or invented.
 */
export const moodBoardItems = sqliteTable("mood_board_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  kind: text("kind", { enum: ["colour", "material", "style", "note"] })
    .notNull().default("style"),
  title: text("title").notNull(),
  detail: text("detail").notNull().default(""),
  /** Swatch colour as #RRGGBB when the item is a colour; blank otherwise. */
  swatch: text("swatch").notNull().default(""),
  addedBy: text("added_by").notNull().default(""),
  createdAt: createdAt(),
});

export const clientReviewComments = sqliteTable("client_review_comments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  /** Room/space the comment is pinned to, by recorded room id when known. */
  roomId: integer("room_id"),
  roomName: text("room_name").notNull().default(""),
  /** View the client was looking at: orbit, walkthrough, tour stop, picture. */
  viewLabel: text("view_label").notNull().default(""),
  /** Saved walkthrough viewpoint (camera + light) the comment was pinned to, as JSON; "{}" when none. */
  viewpointJson: text("viewpoint_json").notNull().default("{}"),
  authorName: text("author_name").notNull(),
  body: text("body").notNull(),
  status: text("status", { enum: ["open", "addressed", "closed"] })
    .notNull().default("open"),
  createdAt: createdAt(),
});

export const journeyDecisions = sqliteTable("journey_decisions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  /** 1..7 on the client journey strip. */
  step: integer("step").notNull(),
  decision: text("decision", {
    enum: ["in_progress", "approved", "changes_requested", "complete"],
  }).notNull().default("in_progress"),
  decidedBy: text("decided_by").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Six-phase workflow upgrade (27 Dec 2026, migration 0040).          */
/* IDEA → REQUIREMENTS → CONCEPT → DESIGN EXPLORATION → DETAILED 3D    */
/* MODEL → WALKTHROUGH → REVISIONS → PHOTOREALISTIC RENDERING →       */
/* ENGINEERING → QUANTITIES/COSTS → DOCUMENTATION → CONSTRUCTION.      */
/* Every row is user-entered or derived from the project record;      */
/* nothing is seeded, and no price, supplier or regulation is         */
/* invented here.                                                      */
/* ------------------------------------------------------------------ */

/**
 * Structured requirements from a plain-language building brief.
 * One row per project, edited progressively — only the brief text
 * is needed to start; every other field can be added later.
 * `details_json` holds the open-ended extras (e.g. home office,
 * guest room, prayer room, staff quarters) as a string array.
 */
export const projectRequirements = sqliteTable("project_requirements", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  briefText: text("brief_text").notNull().default(""),
  buildingType: text("building_type").notNull().default(""),
  location: text("location").notNull().default(""),
  plot: text("plot").notNull().default(""),
  bedrooms: integer("bedrooms"),
  bathrooms: integer("bathrooms"),
  livingRooms: integer("living_rooms"),
  diningRooms: integer("dining_rooms"),
  kitchens: integer("kitchens"),
  studies: integer("studies"),
  storageRooms: integer("storage_rooms"),
  utilityRooms: integer("utility_rooms"),
  parkingSpaces: integer("parking_spaces"),
  outdoor: text("outdoor").notNull().default(""),
  floors: integer("floors"),
  style: text("style").notNull().default(""),
  accessibility: text("accessibility").notNull().default(""),
  lifestyle: text("lifestyle").notNull().default(""),
  budget: real("budget"),
  budgetText: text("budget_text").notNull().default(""),
  detailsJson: text("details_json").notNull().default("{}"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  createdAt: createdAt(),
});

/** One design concept alternative for a project: form, style, floor-plan arrangement, roof, windows, elevations, finishes. */
export const designConcepts = sqliteTable("design_concepts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  form: text("form").notNull().default(""),
  style: text("style").notNull().default(""),
  arrangement: text("arrangement").notNull().default(""),
  roof: text("roof").notNull().default(""),
  windows: text("windows").notNull().default(""),
  elevations: text("elevations").notNull().default(""),
  finishes: text("finishes").notNull().default(""),
  status: text("status", {
    enum: ["proposed", "selected", "rejected", "changes_requested"],
  }).notNull().default("proposed"),
  notes: text("notes").notNull().default(""),
  decidedBy: text("decided_by").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * Non-destructive model versions: a full snapshot (rooms, walls,
 * elements as JSON) the owner can restore. Restoring replaces the
 * current model with the snapshot and records the change on the
 * impact trail; the version rows themselves are never overwritten.
 */
export const modelVersions = sqliteTable("model_versions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  versionNo: integer("version_no").notNull(),
  label: text("label").notNull(),
  note: text("note").notNull().default(""),
  snapshotJson: text("snapshot_json").notNull(),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
});

/** One stored software-validation run: findings are JSON, re-readable without re-running. Labelled software validation, never professional or regulatory approval. */
export const validationRuns = sqliteTable("validation_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  findingsJson: text("findings_json").notNull(),
  createdAt: createdAt(),
});

/**
 * A shared walkthrough session (ARCHSPHERE Live): a join code and a
 * named participant list. Sessions are saved records — participants
 * open the same project and see each other's saved comments after a
 * refresh; there is no live real-time sync, and the UI says so.
 */
export const liveSessions = sqliteTable("live_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
});

export const liveSessionParticipants = sqliteTable("live_session_participants", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: integer("session_id").notNull(),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  role: text("role", { enum: ["viewer", "commenter", "presenter"] }).notNull().default("viewer"),
  createdAt: createdAt(),
});

/**
 * Render queue (ARCHSPHERE Render): a picture job with light scenario
 * and quality. Jobs advance in steps and never freeze the app — the
 * browser renderer draws the picture; the job record is the queue,
 * progress and history. True path-traced output still comes from the
 * OBJ export into Blender Cycles, labelled as such.
 */
export const renderJobs = sqliteTable("render_jobs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  light: text("light").notNull().default("day"),
  quality: text("quality", { enum: ["Draft", "Standard", "High", "Ultra"] }).notNull().default("Standard"),
  status: text("status", { enum: ["queued", "rendering", "done", "cancelled"] }).notNull().default("queued"),
  progress: integer("progress").notNull().default(0),
  resultNote: text("result_note").notNull().default(""),
  createdAt: createdAt(),
});

/** Saved camera positions for the walkthrough: mode, angles, walk position and light, as JSON. */
export const walkthroughViewpoints = sqliteTable("walkthrough_viewpoints", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  cameraJson: text("camera_json").notNull(),
  floor: integer("floor"),
  light: text("light").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * Master Directive Phase 5 — ARCHSPHERE LIVE design changes made while
 * viewing the walkthrough (exterior wall material, window design, roof
 * finish, flooring, lighting, furniture reposition, alternative
 * colours). Each row records what changed, the downstream consequences
 * identified at apply time, and the before-state JSON needed to revert
 * it. Applied changes write through to the real model (walls, elements,
 * rooms) — this table is the audit trail, not a paint layer.
 */
export const liveDesignChanges = sqliteTable("live_design_changes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  sessionId: integer("session_id"),
  kind: text("kind", {
    enum: ["exterior_wall", "window_design", "roof_finish", "flooring", "lighting", "furniture_move", "colour_alternative"],
  }).notNull(),
  targetLabel: text("target_label").notNull().default(""),
  beforeValue: text("before_value").notNull().default(""),
  afterValue: text("after_value").notNull().default(""),
  /** JSON: [{table, id, fields}] — the exact before-state, for revert. */
  beforeJson: text("before_json").notNull().default("[]"),
  /** JSON: string[] — downstream consequences identified when applied. */
  consequencesJson: text("consequences_json").notNull().default("[]"),
  author: text("author").notNull().default(""),
  status: text("status", { enum: ["applied", "reverted"] }).notNull().default("applied"),
  createdAt: createdAt(),
});

/**
 * Global Directive Phase 3 — Architectural and Design Intelligence.
 * One row links a client review comment to the task it became, so no
 * comment is silently lost: the task carries the owner and status, the
 * link carries who created it and — when it is resolved — who resolved
 * it, when, and with what note. The task itself stays an ordinary
 * project task (division "studio") and the comment stays a comment;
 * this table is only the link between them.
 */
export const reviewCommentTasks = sqliteTable("review_comment_tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  reviewCommentId: integer("review_comment_id").notNull(),
  taskId: integer("task_id").notNull(),
  createdBy: text("created_by").notNull().default(""),
  resolvedBy: text("resolved_by").notNull().default(""),
  resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
  resolutionNote: text("resolution_note").notNull().default(""),
  createdAt: createdAt(),
});


/* ------------------------------------------------------------------ */
/* Global Directive Phase 4 — Cost and Construction Intelligence.      */
/* Design-to-Procurement-to-Construction: one chain per item, from     */
/* the model element to inspection. Ten stages, each with its own      */
/* record — who, when, source/document — so a stage with no record     */
/* shows as not done, never as done. A quotation exists only as a      */
/* recorded quotation (supplier, amount, date, source). Outcomes are   */
/* learned from only when permission is recorded and the record is     */
/* shared anonymised. Nothing is seeded: a chain exists only when a    */
/* person starts it from a BOQ line or model element.                  */
/* ------------------------------------------------------------------ */

/**
 * One tracked item: a BOQ line and/or model element carried through
 * procurement to installation and inspection. `specification` is the
 * current specified item; when it changes, the quotation and purchase
 * order stages on the chain are marked affected, never silently kept.
 */
export const procurementChains = sqliteTable("procurement_chains", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  boqItemId: integer("boq_item_id"),
  modelElementId: integer("model_element_id"),
  requirementId: integer("requirement_id"),
  itemName: text("item_name").notNull(),
  quantity: real("quantity").notNull(),
  unit: text("unit").notNull().default("no."),
  specification: text("specification").notNull().default(""),
  status: text("status", { enum: ["in_progress", "complete", "on_hold", "cancelled"] })
    .notNull().default("in_progress"),
  /** Approval of the procurement decision, by a named person. */
  decision: text("decision", { enum: ["pending", "approved", "rejected"] })
    .notNull().default("pending"),
  decidedBy: text("decided_by").notNull().default(""),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
  decisionNote: text("decision_note").notNull().default(""),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
});

/** One stage of one chain. A row exists for every stage from the start;
 * `status` is not_done until a named person records it. `skipped` needs
 * a recorded reason; `affected` means the specification changed after
 * this stage was recorded and it must be re-checked. */
export const procurementChainStages = sqliteTable("procurement_chain_stages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  chainId: integer("chain_id").notNull(),
  projectId: integer("project_id").notNull(),
  stage: text("stage", {
    enum: ["model_element", "quantity", "specification", "supplier_search", "quotation",
      "approval", "purchase_order", "delivery", "installation", "inspection"],
  }).notNull(),
  status: text("status", { enum: ["not_done", "done", "skipped", "affected"] })
    .notNull().default("not_done"),
  recordedBy: text("recorded_by").notNull().default(""),
  recordedAt: integer("recorded_at", { mode: "timestamp_ms" }),
  source: text("source").notNull().default(""),
  documentId: integer("document_id"),
  note: text("note").notNull().default(""),
  /** Quotation detail, recorded only on the quotation stage: a quotation
   * exists only when supplier, amount, date and source are all recorded. */
  supplier: text("supplier").notNull().default(""),
  amount: real("amount"),
  currency: text("currency").notNull().default(""),
  amountDate: text("amount_date"),
  linkedQuoteId: integer("linked_quote_id"),
  linkedProcurementId: integer("linked_procurement_id"),
  createdAt: createdAt(),
});

/**
 * What actually happened, for learning: quoted vs actual price,
 * promised vs actual delivery, inspection outcome. Shared into the
 * aggregated learning view only when permission is recorded
 * (`permissionGrantedBy` non-empty) and `shareAnonymised` is true —
 * aggregates never carry a supplier or project name.
 */
export const procurementOutcomes = sqliteTable("procurement_outcomes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  chainId: integer("chain_id").notNull(),
  projectId: integer("project_id").notNull(),
  material: text("material").notNull(),
  region: text("region").notNull().default(""),
  country: text("country").notNull().default(""),
  quotedAmount: real("quoted_amount"),
  actualAmount: real("actual_amount"),
  currency: text("currency").notNull().default(""),
  promisedDeliveryDays: integer("promised_delivery_days"),
  actualDeliveryDays: integer("actual_delivery_days"),
  inspectionOutcome: text("inspection_outcome", {
    enum: ["pass", "fail", "partial", "not_recorded"],
  }).notNull().default("not_recorded"),
  inspectionNote: text("inspection_note").notNull().default(""),
  permissionGrantedBy: text("permission_granted_by").notNull().default(""),
  shareAnonymised: integer("share_anonymised", { mode: "boolean" }).notNull().default(false),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Global Directive Phase 5 — Project Coordination and Collaboration.  */
/* The AI Project Director in full (priorities become named tasks,    */
/* never approvals), professional collaboration (roles, invitations,   */
/* approvals with a decision trail, one coordination feed), and        */
/* offline-first field work (offline packs, queued offline changes,    */
/* explicit conflict resolution — never a silent overwrite). Nothing   */
/* is seeded: rows exist only when a person records them.              */
/* ------------------------------------------------------------------ */

/**
 * One Director priority turned into a task. The link is the proof the
 * Director only proposes: the task is ordinary work with a named owner,
 * and the briefing that proposed it stays on record. One priority in
 * one briefing makes one task — a second task for the same priority is
 * refused, so the same problem is never worked twice by accident.
 */
export const directorPriorityTasks = sqliteTable("director_priority_tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  briefingId: integer("briefing_id").notNull(),
  priorityTitle: text("priority_title").notNull(),
  priorityUrgency: integer("priority_urgency").notNull().default(0),
  agent: text("agent").notNull().default(""),
  division: text("division").notNull().default("connect"),
  taskId: integer("task_id").notNull(),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * An offline pack: the manifest of what one person took to site for
 * offline use — which documents, which open tasks, which field
 * records. The manifest is the record; the browser version keeps the
 * written field records and task updates queueing on the phone (see
 * BuildField), and says plainly that document files themselves need
 * the native app for true offline opening.
 */
export const offlinePacks = sqliteTable("offline_packs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  createdBy: text("created_by").notNull().default(""),
  /** JSON arrays of ids: documents, open tasks, field records. */
  documentIds: text("document_ids").notNull().default("[]"),
  taskIds: text("task_ids").notNull().default("[]"),
  fieldRecordIds: text("field_record_ids").notNull().default("[]"),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * One change made (or meant to be made) while offline. `payload` and
 * `baseVersion` are JSON: the change, and the record as the offline
 * editor saw it. At sync the server compares the live record with the
 * base version — if it moved online, the change becomes a `conflict`
 * holding BOTH versions, and a named person chooses which one stands.
 * Nothing here is ever applied silently, and a resolved conflict keeps
 * both versions on the row so the choice can be audited.
 */
export const offlineChanges = sqliteTable("offline_changes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  recordKind: text("record_kind", { enum: ["task", "field_record"] }).notNull(),
  recordId: integer("record_id"),
  action: text("action", { enum: ["create", "update"] }).notNull(),
  /** JSON: the change itself (task: done/assignee; field record: the record fields). */
  payload: text("payload").notNull().default("{}"),
  /** JSON: the record as the offline editor saw it (null for a new record). */
  baseVersion: text("base_version").notNull().default("null"),
  offlineBy: text("offline_by").notNull().default(""),
  offlineAt: integer("offline_at", { mode: "timestamp_ms" }),
  status: text("status", { enum: ["queued", "synced", "conflict", "resolved"] })
    .notNull().default("queued"),
  /** JSON: the live record at the moment the conflict was found. */
  onlineVersion: text("online_version").notNull().default("null"),
  /** Who last changed the record online, when known from the audit trail. */
  onlineBy: text("online_by").notNull().default(""),
  onlineAt: integer("online_at", { mode: "timestamp_ms" }),
  resolvedBy: text("resolved_by").notNull().default(""),
  resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
  resolution: text("resolution", { enum: ["kept_offline", "kept_online"] }),
  resolutionNote: text("resolution_note").notNull().default(""),
  syncedAt: integer("synced_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/**
 * Global Phase 6 — Building Lifecycle Intelligence.
 *
 * A Building Passport is the secure digital record of one completed
 * building, drawn from the same project record (model, drawings, BOQ,
 * procurement chains, approvals, change proposals, Twin assets and
 * maintenance) and carried into operation after construction finishes.
 * Nothing here is a verified certificate until a named verifier says
 * so with evidence: a document linked to the Passport is labelled
 * "uploaded, not verified" until then.
 */
export const buildingPassports = sqliteTable("building_passports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** One Passport per project — the building the project delivered. */
  projectId: integer("project_id").notNull().unique(),
  buildingName: text("building_name").notNull(),
  address: text("address").notNull().default(""),
  city: text("city").notNull().default(""),
  country: text("country").notNull().default(""),
  /** Handover date, when the building moved from construction to operation. */
  handoverDate: text("handover_date"),
  status: text("status", { enum: ["in_construction", "handed_over", "operating"] })
    .notNull()
    .default("in_construction"),
  /** Owner and manager names are recorded only as given; contact
   * details are sensitive and are shown only to people the owner
   * has granted access (see passport_access_grants). */
  ownerName: text("owner_name").notNull().default(""),
  ownerContact: text("owner_contact").notNull().default(""),
  managerName: text("manager_name").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdBy: text("created_by").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * One project document filed in the Passport, under one of its
 * sections. `verificationStatus` is "uploaded_not_verified" until a
 * named verifier records verification with evidence — the Passport
 * never presents an uploaded file as a verified certificate.
 */
export const passportDocuments = sqliteTable("passport_documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  passportId: integer("passport_id").notNull(),
  documentId: integer("document_id").notNull(),
  section: text("section", {
    enum: ["identity", "drawings", "specifications", "materials", "assets",
      "inspections", "maintenance", "warranty", "renovations", "permits", "ownership"],
  }).notNull().default("drawings"),
  verificationStatus: text("verification_status", {
    enum: ["uploaded_not_verified", "verified"],
  }).notNull().default("uploaded_not_verified"),
  verifiedBy: text("verified_by").notNull().default(""),
  verifiedAt: integer("verified_at", { mode: "timestamp_ms" }),
  /** What the verifier checked — the evidence, in words. */
  verificationEvidence: text("verification_evidence").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * The owner giving a named person access to the Passport: an
 * authorised facilities manager to operate the property, a future
 * buyer or an authorised inspector to review permitted information.
 * `permittedSections` is a JSON array of Passport sections; anything
 * not listed stays closed, and ownership/management records are
 * never opened by default.
 */
export const passportAccessGrants = sqliteTable("passport_access_grants", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  passportId: integer("passport_id").notNull(),
  personName: text("person_name").notNull(),
  email: text("email").notNull().default(""),
  role: text("role", { enum: ["facilities_manager", "buyer", "inspector", "owner"] })
    .notNull()
    .default("facilities_manager"),
  permittedSections: text("permitted_sections").notNull().default("[]"),
  grantedBy: text("granted_by").notNull().default(""),
  grantedAt: integer("granted_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
  expiresAt: text("expires_at"),
  status: text("status", { enum: ["active", "revoked"] }).notNull().default("active"),
  revokedBy: text("revoked_by").notNull().default(""),
  revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/**
 * What the design expected the occupied building to do — one
 * measurable expectation per row (energy, water, indoor temperature,
 * humidity, equipment duty), with the basis it came from (design
 * document, calculation, manufacturer figure) and who recorded it.
 * A reading is only ever compared with an expectation of the same
 * kind and unit; the comparison is a recorded prompt to investigate,
 * never a certified performance result.
 */
export const designExpectations = sqliteTable("design_expectations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  kind: text("kind", {
    enum: ["indoor_temperature", "humidity", "energy", "water", "equipment", "indoor_condition"],
  }).notNull().default("energy"),
  metric: text("metric").notNull(),
  expectedValue: real("expected_value").notNull(),
  unit: text("unit").notNull(),
  basis: text("basis").notNull().default(""),
  recordedBy: text("recorded_by").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * One recorded performance reading from the occupied building:
 * indoor temperature, humidity, energy, water, equipment
 * performance or an indoor-condition note. `source` names the
 * sensor or meter where one recorded it, and is "Manual reading"
 * otherwise — there is no live sensor feed, and the record never
 * implies one.
 */
export const performanceReadings = sqliteTable("performance_readings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  kind: text("kind", {
    enum: ["indoor_temperature", "humidity", "energy", "water", "equipment", "indoor_condition"],
  }).notNull(),
  value: real("value").notNull(),
  unit: text("unit").notNull(),
  date: text("date").notNull(),
  source: text("source").notNull().default("Manual reading"),
  recordedBy: text("recorded_by").notNull().default(""),
  notes: text("notes").notNull().default(""),
  createdAt: createdAt(),
});

/**
 * A lesson learned from a real occupied building, recorded so a
 * future design can learn from it: Design → Construction →
 * Occupancy → Performance → Lessons → Better Future Designs.
 * `evidence` names the readings or comparison the lesson rests on.
 * A lesson is a recorded lesson, never a prediction and never a
 * certified performance claim. `status` is "recorded" until a named
 * person marks it applied to a future design (with a note saying
 * how) or dismissed (with a reason).
 */
export const performanceLessons = sqliteTable("performance_lessons", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  title: text("title").notNull(),
  detail: text("detail").notNull().default(""),
  evidence: text("evidence").notNull().default(""),
  status: text("status", { enum: ["recorded", "applied", "dismissed"] })
    .notNull()
    .default("recorded"),
  recordedBy: text("recorded_by").notNull().default(""),
  resolvedBy: text("resolved_by").notNull().default(""),
  resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
  resolutionNote: text("resolution_note").notNull().default(""),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Global Phase 7 — Advanced Innovation (28 Dec 2026). The capstone,  */
/* not a replacement: Urban Intelligence, the What-If Simulation      */
/* Engine and Autonomous Project Workflows, built on the Phase 2–6    */
/* foundation. Nothing here seeds data, invents city data, or makes  */
/* a prediction: a scenario is a computed comparison from the         */
/* project's own record with its assumptions, sources and unknowns    */
/* stated, and an autonomous run is a proposal that waits for a       */
/* named human reviewer before anything is applied.                   */
/* ------------------------------------------------------------------ */

/** A recorded observation about the neighbourhood around the project:
 * roads, drainage, land use, density, infrastructure, environment or
 * planning. Recorded by a named person, with its source in words —
 * never a guessed city fact. */
export const urbanObservations = sqliteTable("urban_observations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  category: text("category", {
    enum: ["road", "drainage", "land_use", "density", "infrastructure", "environment", "planning", "note"],
  }).notNull().default("note"),
  title: text("title").notNull(),
  detail: text("detail").notNull().default(""),
  /** Where this observation came from, in words — e.g. "Recorded site visit, 28 Dec 2026" or "GIS snapshot, OpenStreetMap". */
  source: text("source").notNull(),
  recordedBy: text("recorded_by").notNull(),
  createdAt: createdAt(),
});

/** A what-if scenario: the question, its parameters, and the computed
 * comparison once run. `resultsJson` holds the deterministic result —
 * effects on cost, time, design, engineering and procurement, plus
 * the assumptions, the sources and what is unknown. A scenario is a
 * decision-support comparison, never a forecast or a certified
 * outcome. */
export const whatIfScenarios = sqliteTable("what_if_scenarios", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  name: text("name").notNull(),
  kind: text("kind", {
    enum: ["add_floor", "structural_change", "budget_cut", "material_unavailable", "delay", "facade_alternative"],
  }).notNull(),
  parametersJson: text("parameters_json").notNull().default("{}"),
  status: text("status", { enum: ["draft", "computed"] }).notNull().default("draft"),
  resultsJson: text("results_json"),
  createdBy: text("created_by").notNull(),
  computedAt: integer("computed_at", { mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

/** One controlled autonomous workflow run. The run inspects the
 * project record, organises findings and prepares review tasks — it
 * never approves engineering work, issues construction instructions
 * or changes the project itself. `reportJson` holds the findings and
 * the prepared tasks. Nothing is applied until a named reviewer
 * approves it, with a note; a rejected run applies nothing either. */
export const autonomousRuns = sqliteTable("autonomous_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  template: text("template", { enum: ["design_review", "coordination_check"] }).notNull(),
  scope: text("scope").notNull().default(""),
  /** The named person who authorised this run. No run starts without one. */
  authoriser: text("authoriser").notNull(),
  status: text("status", { enum: ["awaiting_review", "approved", "rejected"] })
    .notNull().default("awaiting_review"),
  reportJson: text("report_json").notNull().default("{}"),
  reviewedBy: text("reviewed_by").notNull().default(""),
  reviewedAt: integer("reviewed_at", { mode: "timestamp_ms" }),
  reviewNote: text("review_note").notNull().default(""),
  createdBy: text("created_by").notNull(),
  createdAt: createdAt(),
});

/* ------------------------------------------------------------------ */
/* Reference-to-Construction engine (0050). One workflow per project  */
/* that develops a complete coordinated building from a reference:    */
/* site investigation, design, structural, services, documentation    */
/* and handover. Nothing here is seeded and nothing is invented:      */
/* stage outputs and documents stay "preliminary" until a named       */
/* professional approves them, and no AI calculation is presented     */
/* as certified engineering.                                          */
/* ------------------------------------------------------------------ */

const r2cUpdatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());

/** The 12 building types the engine supports. */
export const R2C_BUILDING_TYPES = [
  "residential", "apartments", "commercial", "office_tower", "skyscraper",
  "hotel", "hospital", "school", "industrial", "warehouse", "mixed_use",
  "public_infrastructure",
] as const;

/** One engine workflow per project; stepsJson maps step 1..11 to
 * "done" | "current" | "locked" | "todo". */
export const r2cWorkflows = sqliteTable("r2c_workflows", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull().unique(),
  buildingType: text("building_type").notNull(),
  currentStep: integer("current_step").notNull().default(1),
  stepsJson: text("steps_json").notNull().default("{}"),
  updatedAt: r2cUpdatedAt(),
  createdAt: createdAt(),
});

/** A building reference the project is developed from: a photo, an
 * ARCHSPHERE design, a drawing, a model, or a written description.
 * observed / estimated / unknown hold what was seen, what was reasoned
 * from it, and what is still not known — never presented as fact. */
export const r2cReferences = sqliteTable("r2c_references", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  kind: text("kind", { enum: ["photo", "archsphere_design", "drawing", "model", "description"] })
    .notNull(),
  title: text("title").notNull().default(""),
  sourceLabel: text("source_label").notNull().default(""),
  description: text("description").notNull().default(""),
  observedJson: text("observed_json").notNull().default("{}"),
  estimatedJson: text("estimated_json").notNull().default("{}"),
  unknownJson: text("unknown_json").notNull().default("{}"),
  /** Link to a file uploaded through the existing document control. */
  documentId: integer("document_id"),
  createdAt: createdAt(),
});

/** The project brief, developed from a reference. One per project. */
export const r2cBriefs = sqliteTable("r2c_briefs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull().unique(),
  referenceId: integer("reference_id"),
  location: text("location").notNull().default(""),
  siteAreaSqm: real("site_area_sqm"),
  buildingType: text("building_type").notNull(),
  buildingUse: text("building_use").notNull().default(""),
  floors: integer("floors"),
  spacesJson: text("spaces_json").notNull().default("[]"),
  roomsJson: text("rooms_json").notNull().default("[]"),
  occupancy: integer("occupancy"),
  budgetNgn: real("budget_ngn"),
  designPrefs: text("design_prefs").notNull().default(""),
  materialPrefs: text("material_prefs").notNull().default(""),
  performanceJson: text("performance_json").notNull().default("{}"),
  status: text("status", { enum: ["draft", "approved"] }).notNull().default("draft"),
  reviewedBy: text("reviewed_by"),
  updatedAt: r2cUpdatedAt(),
  createdAt: createdAt(),
});

/** Site investigation report. missingJson lists essential items not
 * yet recorded — the report never pretends the site is fully known. */
export const r2cSiteReports = sqliteTable("r2c_site_reports", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull().unique(),
  surveyJson: text("survey_json").notNull().default("{}"),
  topographyJson: text("topography_json").notNull().default("{}"),
  boundariesJson: text("boundaries_json").notNull().default("{}"),
  levelsJson: text("levels_json").notNull().default("{}"),
  soilJson: text("soil_json").notNull().default("{}"),
  groundwater: text("groundwater").notNull().default(""),
  environmentJson: text("environment_json").notNull().default("{}"),
  floodRisk: text("flood_risk").notNull().default(""),
  climateJson: text("climate_json").notNull().default("{}"),
  regulationsJson: text("regulations_json").notNull().default("{}"),
  missingJson: text("missing_json").notNull().default("[]"),
  status: text("status", { enum: ["draft", "complete"] }).notNull().default("draft"),
  updatedAt: r2cUpdatedAt(),
  createdAt: createdAt(),
});

/** One output per project + stage. A new save keeps "preliminary"
 * unless the output was already approved — status is never silently
 * upgraded. Preliminary is never certified engineering. */
export const r2cStageOutputs = sqliteTable("r2c_stage_outputs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  stage: text("stage", { enum: ["architectural", "structural", "services", "model"] })
    .notNull(),
  title: text("title").notNull().default(""),
  status: text("status", { enum: ["preliminary", "in_review", "approved"] })
    .notNull().default("preliminary"),
  contentJson: text("content_json").notNull().default("{}"),
  updatedAt: r2cUpdatedAt(),
  createdAt: createdAt(),
});

/** Coordination issues found by model, drawing or specification checks,
 * or raised by hand. */
export const r2cIssues = sqliteTable("r2c_issues", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  title: text("title").notNull(),
  location: text("location").notNull().default(""),
  severity: text("severity", { enum: ["critical", "high", "medium", "low"] })
    .notNull().default("medium"),
  affectedJson: text("affected_json").notNull().default("[]"),
  source: text("source", { enum: ["coordination", "model_check", "drawing_check", "spec_check", "manual"] })
    .notNull().default("manual"),
  status: text("status", { enum: ["open", "in_review", "resolved"] })
    .notNull().default("open"),
  resolution: text("resolution"),
  updatedAt: r2cUpdatedAt(),
  createdAt: createdAt(),
});

/** Controlled issue documents for the package: drawing sets, details,
 * schedules, specifications, BOQ, calculations and reports. reviewStatus
 * is the review state; statusLabel is the free-text issue label shown
 * on the document (e.g. "P01 — Issued for review"). */
export const r2cDocuments = sqliteTable("r2c_documents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  kind: text("kind", { enum: ["drawing_set", "detail", "schedule", "specification", "boq", "calculation", "report"] })
    .notNull(),
  title: text("title").notNull(),
  discipline: text("discipline").notNull().default(""),
  revision: text("revision").notNull().default("P01"),
  reviewStatus: text("review_status", { enum: ["draft", "in_review", "approved", "superseded"] })
    .notNull().default("draft"),
  statusLabel: text("status_label").notNull().default(""),
  source: text("source").notNull().default(""),
  assumptionsJson: text("assumptions_json").notNull().default("[]"),
  standardsJson: text("standards_json").notNull().default("[]"),
  methodology: text("methodology").notNull().default(""),
  responsibleDiscipline: text("responsible_discipline").notNull().default(""),
  updatedAt: r2cUpdatedAt(),
  createdAt: createdAt(),
});

/** Named professional decisions on a stage. Anonymous approvals are
 * refused at the action layer: approverName and approverRole are
 * required and non-empty. */
export const r2cApprovals = sqliteTable("r2c_approvals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id").notNull(),
  stage: text("stage").notNull(),
  approverName: text("approver_name").notNull(),
  approverRole: text("approver_role").notNull(),
  decision: text("decision", { enum: ["approved", "rejected", "changes_requested"] })
    .notNull(),
  note: text("note").notNull().default(""),
  createdAt: createdAt(),
});
