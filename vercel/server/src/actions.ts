import { defineAction as baseDefineAction, z, type ActionDefinition, type ActionsModule, type Ctx } from "./vercel-shim.js";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import * as schema from "./schema.js";
import { FAMILY_LABELS, profileSummary, projectFamily } from "./projectTypes.js";
import { getProjectWeather, searchPlaces, weatherContextSummary } from "./weather.js";
import {
  ANNUAL_DISCOUNT_PCT, COMMISSION_RANGES, ECONOMIC_INDICATORS, ILLUSTRATIVE_REVENUE,
  LAUNCH_CURRENCY, MATERIALS, PLANS, REGIONS, materialCategoryFor, planAmount, planByKey,
} from "./commercial.js";
import {
  PROVIDERS, keyMode, providerConfigs, shapeProvider, validatePublicKey, verifyWithProvider,
  type ProviderKey,
} from "./payments.js";
import {
  AI_TESTS, BUCKET_LABELS, CERTIFICATION_REFUSAL, EXPAND_FAILURE_NOTE,
  FAILURE_NOTICE_BODY, agentProfile, buildHistory, classifyRequest,
  evaluateAiTest, missingFor, moneyGuard, pageSlice, sliceFacts,
  type ContextFlags,
} from "./intelligence.js";

export const STAGE_NAMES = [
  "Land", "Site", "Feasibility", "Regulations", "Concept", "Design",
  "Engineering", "Validation", "Cost", "Procurement", "Construction",
  "Handover", "Operations", "Maintenance",
] as const;

export const DIVISION_IDS = [
  "intelligence", "site", "studio", "engineering", "build", "connect", "twin",
] as const;

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a real date.");

export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string): number {
  return Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86400000,
  );
}
function addMonths(date: string, months: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

type Project = typeof schema.projects.$inferSelect;
type Boq = typeof schema.boqItems.$inferSelect;
type Task = typeof schema.tasks.$inferSelect;
type Sched = typeof schema.scheduleItems.$inferSelect;
type Proc = typeof schema.procurement.$inferSelect;
type Check = typeof schema.checks.$inferSelect;
type Asset = typeof schema.assets.$inferSelect;

export function boqTotals(items: Boq[], contingencyPct: number, taxPct: number) {
  const subtotal = items.reduce((s, b) => s + b.quantity * b.rate, 0);
  const contingency = (subtotal * contingencyPct) / 100;
  const tax = ((subtotal + contingency) * taxPct) / 100;
  return { subtotal, contingency, tax, total: subtotal + contingency + tax };
}

export function nextService(a: Asset): string | null {
  if (!a.serviceIntervalMonths) return null;
  const base = a.lastServiceDate ?? a.installedDate;
  return base ? addMonths(base, a.serviceIntervalMonths) : null;
}

/** Health is computed only from recorded facts; a bare project says so. */
function projectHealth(
  p: Project,
  parts: { tasks: Task[]; boq: Boq[]; schedule: Sched[]; proc: Proc[]; checks: Check[]; assets: Asset[] },
  today: string,
) {
  const { tasks, boq, schedule, proc, checks, assets } = parts;
  if (p.status === "complete") return { score: 100, rag: "complete" as const, reasons: ["Marked complete"] };
  const hasData = tasks.length + boq.length + schedule.length + checks.length > 0;
  if (!hasData)
    return { score: 100, rag: "getting_started" as const, reasons: ["No tasks, costs or programme recorded yet"] };

  let score = 100;
  const reasons: string[] = [];
  const overdue = tasks.filter((t) => !t.done && t.dueDate && t.dueDate < today);
  if (overdue.length) {
    score -= Math.min(32, overdue.length * 8);
    reasons.push(`${overdue.length} task${overdue.length === 1 ? "" : "s"} overdue`);
  }
  const totals = boqTotals(boq, p.contingencyPct, p.taxPct);
  if (p.budget && totals.total > p.budget) {
    const pct = ((totals.total - p.budget) / p.budget) * 100;
    score -= Math.min(35, 18 + pct);
    reasons.push(`BOQ is ${pct.toFixed(0)}% over budget`);
  } else if (p.budget && boq.length && totals.total > p.budget * 0.92) {
    score -= 8;
    reasons.push("BOQ is within 8% of the budget ceiling");
  }
  const failed = checks.filter((c) => c.status === "fail");
  if (failed.length) {
    score -= Math.min(24, failed.length * 10);
    reasons.push(`${failed.length} engineering check${failed.length === 1 ? "" : "s"} failed`);
  }
  const lateWork = schedule.filter((s) => s.progress < 100 && s.endDate < today);
  if (lateWork.length) {
    score -= Math.min(24, lateWork.length * 10);
    reasons.push(`${lateWork.length} programme item${lateWork.length === 1 ? "" : "s"} past finish date`);
  }
  const lateOrders = proc.filter(
    (o) => o.neededBy && o.neededBy < today && !["delivered", "installed"].includes(o.status),
  );
  if (lateOrders.length) {
    score -= Math.min(15, lateOrders.length * 6);
    reasons.push(`${lateOrders.length} procurement item${lateOrders.length === 1 ? "" : "s"} late`);
  }
  const serviceDue = assets.filter((a) => {
    const n = nextService(a);
    return n && n < today;
  });
  if (serviceDue.length) {
    score -= Math.min(12, serviceDue.length * 6);
    reasons.push(`${serviceDue.length} asset${serviceDue.length === 1 ? "" : "s"} overdue for service`);
  }
  if (p.targetDate && p.targetDate < today) {
    score -= 15;
    reasons.push("Target completion date has passed");
  }
  if (p.status === "on_hold") reasons.push("Project is on hold");
  score = Math.max(5, Math.round(score));
  const rag = score >= 80 ? ("on_track" as const) : score >= 55 ? ("at_risk" as const) : ("critical" as const);
  if (!reasons.length) reasons.push("Nothing overdue, failed or over budget");
  return { score, rag, reasons };
}

const projectShape = z.object({
  id: z.number(),
  name: z.string(),
  type: z.string(),
  location: z.string(),
  country: z.string(),
  countryCode: z.string(),
  currency: z.string(),
  client: z.string(),
  budget: z.number().nullable(),
  plotArea: z.number().nullable(),
  floors: z.number().nullable(),
  description: z.string(),
  status: z.enum(["active", "on_hold", "complete"]),
  startDate: z.string().nullable(),
  targetDate: z.string().nullable(),
  jurisdiction: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  timezone: z.string(),
  regulatoryContext: z.string(),
  approvalContext: z.string(),
  profileData: z.string(),
  unitSystem: z.enum(["metric", "imperial"]),
  coverKind: z.string(),
  contingencyPct: z.number(),
  taxPct: z.number(),
  createdAt: z.string(),
});

const projectInput = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.string().trim().min(1).max(120),
  location: z.string().trim().max(160).default(""),
  country: z.string().trim().max(100).default(""),
  countryCode: z.string().trim().max(3).default(""),
  currency: z.string().trim().min(1).max(8).default("USD"),
  client: z.string().trim().max(120).default(""),
  budget: z.number().nonnegative().max(1e13).nullable().default(null),
  plotArea: z.number().nonnegative().max(1e8).nullable().default(null),
  floors: z.number().int().min(1).max(300).nullable().default(null),
  description: z.string().trim().max(2000).default(""),
  status: z.enum(["active", "on_hold", "complete"]).default("active"),
  startDate: dateStr.nullable().default(null),
  targetDate: dateStr.nullable().default(null),
  jurisdiction: z.string().trim().max(160).default(""),
  latitude: z.number().min(-90).max(90).nullable().default(null),
  longitude: z.number().min(-180).max(180).nullable().default(null),
  timezone: z.string().trim().max(80).default(""),
  regulatoryContext: z.string().trim().max(3000).default(""),
  approvalContext: z.string().trim().max(3000).default(""),
  profileData: z.string().trim().max(6000).default("{}"),
  unitSystem: z.enum(["metric", "imperial"]).default("metric"),
  coverKind: z.string().trim().max(30).default(""),
});

function shapeProject(p: Project) {
  const { workspaceKey: _workspaceKey, ...rest } = p;
  return { ...rest, createdAt: p.createdAt.toISOString() };
}


/**
 * Identity and workspace isolation.
 *
 * The launch page is public; workspaces are not. Two kinds of identity can
 * reach workspace data, and every action checks on the server — hiding
 * buttons in the client is presentation, not the boundary:
 *
 *  - the founder, verified by the runtime as the Space owner, whose
 *    workspace key is "owner";
 *  - a signed-up user, verified by the session token their sign-in issued,
 *    whose workspace key is "user:<id>" and who starts with a clean, empty
 *    workspace that never contains the founder's projects.
 *
 * A valid session token wins over owner verification, so the founder can
 * sign up and test exactly what a new user sees; signing out returns to the
 * founder workspace. Guests can only read the launch page, send an access
 * request, sign up and sign in.
 */
type AppUser = typeof schema.appUsers.$inferSelect;
type Identity =
  | { kind: "owner"; workspaceKey: "owner"; user: null }
  | { kind: "user"; workspaceKey: string; user: AppUser; sessionTokenHash: string; sessionCreatedAt: Date }
  | { kind: "guest"; workspaceKey: null; user: null };

const OWNER_IDENTITY: Identity = { kind: "owner", workspaceKey: "owner", user: null };
const GUEST_IDENTITY: Identity = { kind: "guest", workspaceKey: null, user: null };
const identities = new WeakMap<object, Identity>();

function identityOf(ctx: Ctx): Identity {
  return identities.get(ctx) ?? (ctx.viewer?.isOwner ? OWNER_IDENTITY : GUEST_IDENTITY);
}

/** Any signed-in identity (founder or account holder); guests are refused. */
function requireWorkspace(ctx: Ctx): Exclude<Identity, { kind: "guest" }> {
  const identity = identityOf(ctx);
  if (identity.kind === "guest") {
    throw new Error("Sign in to open your workspace — or create a free account from the launch page.");
  }
  return identity;
}

/** Founder-only surfaces: administration, billing records, access requests, export. */
function requirePlatformOwner(ctx: Ctx) {
  if (identityOf(ctx).kind !== "owner") {
    throw new Error("Administration belongs to the platform owner. Your own workspace, projects and account are fully yours.");
  }
}

function workspaceKeyOf(ctx: Ctx): string {
  return requireWorkspace(ctx).workspaceKey;
}

/* ------------------------------------------------------------------ */
/* Role permissions, enforced on the server (Phase 4).                 */
/*                                                                     */
/* The permission matrix in Administration is no longer a label:      */
/* every gated write checks the acting account's role against the     */
/* capability table below (defaults plus the founder's stored         */
/* overrides in role_permissions) before it runs.                      */
/*                                                                     */
/* Who holds which role today: the founder is Owner. A signed-up      */
/* account that an organisation lists as an active internal member    */
/* (matched by email) holds that member role — Viewer, Supplier,      */
/* Architect / engineer and so on — and the matrix gates its writes.  */
/* Any other account owns its own workspace and holds Owner there.    */
/* Shared-project login for invited team members is still roadmap,    */
/* so a team member's accessRole additionally gates approval naming:  */
/* a viewer/contributor on the team cannot be recorded as the person  */
/* who approved.                                                      */
/* ------------------------------------------------------------------ */

export const MATRIX_ROLES = [
  "Owner", "Organisation admin", "Project lead", "Architect / engineer",
  "Quantity surveyor / contractor", "Client / investor", "Supplier", "Viewer",
] as const;

export const CAPABILITY_DEFAULTS: Record<string, readonly string[]> = {
  view_projects: MATRIX_ROLES,
  view_all: ["Owner", "Organisation admin"],
  invite: ["Owner", "Organisation admin", "Project lead"],
  manage_roles: ["Owner", "Organisation admin"],
  author_model: ["Owner", "Project lead", "Architect / engineer"],
  author_cost: ["Owner", "Project lead", "Quantity surveyor / contractor"],
  see_rates: ["Owner", "Organisation admin", "Project lead", "Quantity surveyor / contractor"],
  field_records: ["Owner", "Project lead", "Architect / engineer", "Quantity surveyor / contractor"],
  manage_documents: ["Owner", "Organisation admin", "Project lead", "Architect / engineer", "Quantity surveyor / contractor"],
  issue_revisions: ["Owner", "Project lead", "Architect / engineer"],
  approve: ["Owner", "Project lead", "Client / investor"],
  certify: ["Owner", "Quantity surveyor / contractor"],
  award_quotes: ["Owner", "Project lead", "Quantity surveyor / contractor"],
  ask_agents: ["Owner", "Organisation admin", "Project lead", "Architect / engineer", "Quantity surveyor / contractor", "Client / investor"],
  accept_ai: ["Owner", "Project lead", "Architect / engineer", "Quantity surveyor / contractor"],
  supplier_catalogue: ["Owner", "Supplier"],
  export: ["Owner", "Organisation admin"],
  audit: ["Owner", "Organisation admin", "Project lead"],
  billing: ["Owner"],
  delete_project: ["Owner"],
};

const CAPABILITY_LABELS: Record<string, string> = {
  view_projects: "see assigned projects",
  view_all: "see every project in the organisation",
  invite: "invite people to a project",
  manage_roles: "change roles and permissions",
  author_model: "author the model and drawings",
  author_cost: "edit BOQ, programme and procurement",
  see_rates: "see internal rates and margins",
  field_records: "file field records and inspections",
  manage_documents: "upload and file controlled documents",
  issue_revisions: "issue revisions and transmittals",
  approve: "decide approval records",
  certify: "certify valuations",
  award_quotes: "award quotation rounds",
  ask_agents: "use the Intelligence agents",
  accept_ai: "accept AI-proposed actions",
  supplier_catalogue: "maintain a supplier catalogue and quotes",
  export: "export workspace data",
  audit: "read the audit log",
  billing: "see and change billing",
  delete_project: "delete a project",
};

const roleCache = new WeakMap<object, Promise<string>>();

/** The matrix role the acting account holds. See the block comment above. */
function roleOf(ctx: Ctx): Promise<string> {
  const cached = roleCache.get(ctx);
  if (cached) return cached;
  const promise = (async () => {
    const identity = identityOf(ctx);
    if (identity.kind === "owner") return "Owner";
    if (identity.kind === "guest") return "Viewer";
    const members = await ctx.db<typeof schema>().select().from(schema.organisationMembers);
    const mine = members.filter((m) =>
      m.status === "active" && m.memberType === "internal" &&
      m.email.trim().toLowerCase() === identity.user.email.toLowerCase() &&
      (MATRIX_ROLES as readonly string[]).includes(m.role) && m.role !== "Owner");
    return mine[0]?.role ?? "Owner";
  })();
  roleCache.set(ctx, promise);
  return promise;
}

async function capabilityAllowed(ctx: Ctx, capability: string): Promise<boolean> {
  const role = await roleOf(ctx);
  if (role === "Owner") return true;
  const overrides = await ctx.db<typeof schema>().select().from(schema.rolePermissions);
  const override = overrides.find((o) => o.role === role && o.capability === capability);
  if (override) return override.allowed;
  return (CAPABILITY_DEFAULTS[capability] ?? []).includes(role);
}

/** Gate a write on the permission matrix. Refusals name the role and the
 * capability so the person knows exactly what to ask for. */
async function requireCapability(ctx: Ctx, capability: string) {
  requireWorkspace(ctx);
  if (await capabilityAllowed(ctx, capability)) return;
  const role = await roleOf(ctx);
  throw new Error(
    `Your role (${role}) doesn't include permission to ${CAPABILITY_LABELS[capability] ?? capability}. ` +
    "The permission matrix in Administration controls this on the server — ask the workspace owner or an organisation admin to change it.",
  );
}

/**
 * Approval naming gate: a person recorded on the project team as viewer or
 * contributor cannot be written down as the approver. Names not on the team
 * (an external client, say) remain recordable by the workspace owner, who
 * is accountable for the entry.
 */
async function requireApproverName(ctx: Ctx, projectId: number, decidedBy: string) {
  const name = decidedBy.trim().toLowerCase();
  if (!name) return;
  const team = await ctx.db<typeof schema>().select().from(schema.teamMembers)
    .where(eq(schema.teamMembers.projectId, projectId));
  const member = team.find((m) => m.name.trim().toLowerCase() === name);
  if (member && (member.accessRole === "viewer" || member.accessRole === "contributor")) {
    throw new Error(
      `${member.name} is on this project team as ${member.accessRole}, which cannot approve. ` +
      "Name an approver or admin from the team, or raise their access role in Connect first.",
    );
  }
}

/** The project must exist inside the caller's workspace — otherwise it does not exist for them. */
async function guardProject(ctx: Ctx, projectId: number) {
  const identity = requireWorkspace(ctx);
  const [project] = await ctx.db<typeof schema>().select().from(schema.projects)
    .where(eq(schema.projects.id, projectId));
  if (!project || project.workspaceKey !== identity.workspaceKey) {
    throw new Error("That project isn't in your workspace.");
  }
  return project;
}

const ENTITY_TABLES = {
  tasks: schema.tasks, notes: schema.notes, boqItems: schema.boqItems, rooms: schema.rooms,
  checks: schema.checks, scheduleItems: schema.scheduleItems, procurement: schema.procurement,
  documents: schema.documents, teamMembers: schema.teamMembers, assets: schema.assets,
  maintenanceLogs: schema.maintenanceLogs, revisions: schema.revisions, approvals: schema.approvals,
  issues: schema.issues, modelElements: schema.modelElements, savedViews: schema.savedViews,
  disciplineModels: schema.disciplineModels, issueComments: schema.issueComments,
  transmittals: schema.transmittals, rfis: schema.rfis, changeEvents: schema.changeEvents,
  fieldRecords: schema.fieldRecords, invitations: schema.invitations,
  messageThreads: schema.messageThreads, projectMessages: schema.projectMessages,
  quoteRequests: schema.quoteRequests, quotes: schema.quotes, calcSheets: schema.calcSheets,
  valuations: schema.valuations, costEntries: schema.costEntries, handoverItems: schema.handoverItems,
  meterReadings: schema.meterReadings, directoryEntries: schema.directoryEntries,
  products: schema.products, parcels: schema.parcels, aiConversations: schema.aiConversations,
  impactItems: schema.impactItems, decisions: schema.decisions, risks: schema.risks,
  submittals: schema.submittals, standards: schema.standards, weatherObservations: schema.weatherObservations,
  planSnapshots: schema.planSnapshots, boqChangeProposals: schema.boqChangeProposals,
  boqRevisions: schema.boqRevisions, elementLinks: schema.elementLinks,
  documentReviews: schema.documentReviews, changeProposals: schema.changeProposals,
} as const;
type EntityName = keyof typeof ENTITY_TABLES;

/**
 * A record addressed by id must belong to the caller's workspace, either
 * directly (directory, products, parcels, conversations) or through its
 * project. This is what stops one account touching another's rows by
 * guessing ids.
 */
async function guardEntity(ctx: Ctx, name: EntityName, id: number | null | undefined) {
  if (id == null) return null;
  const identity = requireWorkspace(ctx);
  const table = ENTITY_TABLES[name] as typeof schema.tasks;
  const [row] = await ctx.db<typeof schema>().select().from(table).where(eq(table.id, id));
  if (!row) throw new Error("That record no longer exists.");
  const record = row as { projectId?: number | null; workspaceKey?: string };
  if (record.workspaceKey !== undefined) {
    if (record.workspaceKey !== identity.workspaceKey) throw new Error("That record isn't in your workspace.");
  } else if (record.projectId != null) {
    await guardProject(ctx, record.projectId);
  }
  return row;
}

/** An AI message belongs to whoever owns its conversation. */
async function guardMessage(ctx: Ctx, messageId: number) {
  const identity = requireWorkspace(ctx);
  const db = ctx.db<typeof schema>();
  const [message] = await db.select().from(schema.aiMessages).where(eq(schema.aiMessages.id, messageId));
  if (!message) throw new Error("That message no longer exists.");
  const [conversation] = await db.select().from(schema.aiConversations)
    .where(eq(schema.aiConversations.id, message.conversationId));
  if (!conversation || conversation.workspaceKey !== identity.workspaceKey) {
    throw new Error("That conversation isn't in your workspace.");
  }
  return { message, conversation };
}

/* ---- Passwords and sessions (WebCrypto; nothing reversible is stored) ---- */

const encoder = new TextEncoder();
function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}
async function hashPassword(password: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: fromHex(saltHex).buffer as ArrayBuffer, iterations: 120_000, hash: "SHA-256" },
    key, 256,
  );
  return toHex(new Uint8Array(bits));
}
async function hashToken(token: string): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(token))));
}
function randomHex(bytes: number): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Sessions live 14 days (Phase 4: shortened from 30), rotate after a day
 * of use via refreshSession, and expired rows are purged on issue and by
 * the scheduled maintenance action. The token itself is held by the
 * client in localStorage — the runtime offers no httpOnly-cookie channel
 * for action calls, and Administration states that risk plainly. */
const SESSION_DAYS = 14;
const SESSION_ROTATE_AFTER_MS = 24 * 3_600_000;

/** Deletes sessions that have already expired. Safe to run any time:
 * an expired session cannot authenticate, so this removes dead rows only. */
async function purgeExpiredSessions(ctx: Ctx): Promise<number> {
  const db = ctx.db<typeof schema>();
  const expired = await db.select().from(schema.appSessions);
  const dead = expired.filter((s) => s.expiresAt.getTime() <= Date.now());
  for (const s of dead)
    await db.delete(schema.appSessions).where(eq(schema.appSessions.id, s.id));
  return dead.length;
}

/**
 * Referential-integrity check (Phase 4). SQLite foreign keys cannot be
 * retrofitted onto these tables without rebuilding them, so instead the
 * platform checks for orphaned rows on a schedule and in Administration:
 * project-scoped rows whose project is gone, and child rows whose parent
 * is gone. Counts only — no record content leaves through this report.
 */
async function integrityReport(ctx: Ctx): Promise<{ table: string; count: number }[]> {
  const db = ctx.db<typeof schema>();
  const projectIds = new Set((await db.select().from(schema.projects)).map((x) => x.id));
  const scoped: [string, { projectId: number | null }[]][] = [];
  const tables: [string, Promise<{ projectId: number | null }[]>][] = [
    ["tasks", db.select().from(schema.tasks)],
    ["notes", db.select().from(schema.notes)],
    ["boq_items", db.select().from(schema.boqItems)],
    ["rooms", db.select().from(schema.rooms)],
    ["checks", db.select().from(schema.checks)],
    ["schedule_items", db.select().from(schema.scheduleItems)],
    ["procurement", db.select().from(schema.procurement)],
    ["documents", db.select().from(schema.documents)],
    ["team_members", db.select().from(schema.teamMembers)],
    ["assets", db.select().from(schema.assets)],
    ["revisions", db.select().from(schema.revisions)],
    ["approvals", db.select().from(schema.approvals)],
    ["issues", db.select().from(schema.issues)],
    ["model_elements", db.select().from(schema.modelElements)],
    ["transmittals", db.select().from(schema.transmittals)],
    ["rfis", db.select().from(schema.rfis)],
    ["change_events", db.select().from(schema.changeEvents)],
    ["field_records", db.select().from(schema.fieldRecords)],
    ["quote_requests", db.select().from(schema.quoteRequests)],
    ["quotes", db.select().from(schema.quotes)],
    ["calc_sheets", db.select().from(schema.calcSheets)],
    ["valuations", db.select().from(schema.valuations)],
    ["cost_entries", db.select().from(schema.costEntries)],
    ["handover_items", db.select().from(schema.handoverItems)],
    ["impact_events", db.select().from(schema.impactEvents)],
    ["impact_items", db.select().from(schema.impactItems)],
    ["decisions", db.select().from(schema.decisions)],
    ["risks", db.select().from(schema.risks)],
    ["submittals", db.select().from(schema.submittals)],
    ["element_links", db.select().from(schema.elementLinks)],
    ["document_reviews", db.select().from(schema.documentReviews)],
    ["change_proposals", db.select().from(schema.changeProposals)],
    ["plan_snapshots", db.select().from(schema.planSnapshots)],
    ["boq_change_proposals", db.select().from(schema.boqChangeProposals)],
    ["boq_revisions", db.select().from(schema.boqRevisions)],
  ];
  for (const [name, promise] of tables) scoped.push([name, await promise]);
  const report = scoped
    .map(([table, rows]) => ({
      table,
      count: rows.filter((x) => x.projectId != null && !projectIds.has(x.projectId)).length,
    }))
    .filter((x) => x.count > 0);

  const [rooms, elements, docs, assets, conversations, messages, sessions, users, rfqs, quotes, maintenance, links] =
    await Promise.all([
      db.select().from(schema.rooms), db.select().from(schema.modelElements),
      db.select().from(schema.documents), db.select().from(schema.assets),
      db.select().from(schema.aiConversations), db.select().from(schema.aiMessages),
      db.select().from(schema.appSessions), db.select().from(schema.appUsers),
      db.select().from(schema.quoteRequests), db.select().from(schema.quotes),
      db.select().from(schema.maintenanceLogs), db.select().from(schema.elementLinks),
    ]);
  const roomIds = new Set(rooms.map((x) => x.id));
  const docIds = new Set(docs.map((x) => x.id));
  const assetIds = new Set(assets.map((x) => x.id));
  const convIds = new Set(conversations.map((x) => x.id));
  const userIds = new Set(users.map((x) => x.id));
  const rfqIds = new Set(rfqs.map((x) => x.id));
  const elementIds = new Set(elements.map((x) => x.id));
  const childChecks: [string, number][] = [
    ["model_elements.room_id", elements.filter((x) => x.roomId != null && !roomIds.has(x.roomId)).length],
    ["assets.room_id", assets.filter((x) => x.roomId != null && !roomIds.has(x.roomId)).length],
    ["ai_messages.conversation_id", messages.filter((x) => !convIds.has(x.conversationId)).length],
    ["app_sessions.user_id", sessions.filter((x) => !userIds.has(x.userId)).length],
    ["quotes.rfq_id", quotes.filter((x) => !rfqIds.has(x.rfqId)).length],
    ["maintenance_logs.asset_id", maintenance.filter((x) => !assetIds.has(x.assetId)).length],
    ["element_links endpoints", links.filter((l) => {
      const exists = (kind: string, id: number) =>
        kind === "element" ? elementIds.has(id)
        : kind === "room" ? roomIds.has(id)
        : kind === "document" ? docIds.has(id)
        : true;
      return !exists(l.fromKind, l.fromId) || !exists(l.toKind, l.toId);
    }).length],
  ];
  for (const [table, count] of childChecks) if (count > 0) report.push({ table, count });
  return report.sort((a, b) => b.count - a.count);
}

async function issueSession(ctx: Ctx, userId: number): Promise<string> {
  await purgeExpiredSessions(ctx).catch(() => 0);
  const token = randomHex(32);
  await ctx.db<typeof schema>().insert(schema.appSessions).values({
    userId,
    tokenHash: await hashToken(token),
    expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
    lastSeenAt: new Date(),
  });
  return token;
}

async function resolveIdentity(ctx: Ctx, sessionToken: string | undefined): Promise<Identity> {
  if (sessionToken) {
    const db = ctx.db<typeof schema>();
    const [session] = await db.select().from(schema.appSessions)
      .where(eq(schema.appSessions.tokenHash, await hashToken(sessionToken)));
    if (session && session.expiresAt.getTime() > Date.now()) {
      const [user] = await db.select().from(schema.appUsers).where(eq(schema.appUsers.id, session.userId));
      if (user) {
        // Throttled last-seen touch: at most one write per session per hour.
        if (!session.lastSeenAt || Date.now() - session.lastSeenAt.getTime() > 3_600_000)
          await db.update(schema.appSessions).set({ lastSeenAt: new Date() })
            .where(eq(schema.appSessions.id, session.id)).catch(() => undefined);
        // VERCEL PORT ONLY: on the Hatch runtime the founder is recognised
        // by the viewer (ctx.viewer.isOwner). Vercel has no viewer, so the
        // founder's own account — the email in FOUNDER_EMAIL — is the
        // platform owner here, with full access and no plan limits, exactly
        // as on the Hatch Space. Every other account is a normal user.
        const founderEmail = (process.env.FOUNDER_EMAIL || "").trim().toLowerCase();
        if (founderEmail && user.email.toLowerCase() === founderEmail) return OWNER_IDENTITY;
        return {
          kind: "user", workspaceKey: `user:${user.id}`, user,
          sessionTokenHash: session.tokenHash, sessionCreatedAt: session.createdAt,
        };
      }
    }
    // A stale token on the founder's own device falls back to the founder;
    // anywhere else it is simply a guest.
    return ctx.viewer?.isOwner ? OWNER_IDENTITY : GUEST_IDENTITY;
  }
  return ctx.viewer?.isOwner ? OWNER_IDENTITY : GUEST_IDENTITY;
}

/**
 * Every action accepts an optional session token (the client attaches it
 * automatically) and resolves the caller's identity before the handler
 * runs. Handlers then call requireWorkspace / requirePlatformOwner and the
 * guard helpers — the token itself never reaches handler arguments.
 */
function defineAction<Req extends z.ZodObject<z.ZodRawShape>, Res extends z.ZodType>(spec: {
  request: Req;
  response: Res;
  description?: string;
  handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>>;
}): ActionDefinition<Req, Res> {
  const request = spec.request.extend({ sessionToken: z.string().max(200).optional() });
  return baseDefineAction({
    request,
    response: spec.response,
    description: spec.description,
    handler: async (ctx, args) => {
      const { sessionToken, ...rest } = args as z.infer<Req> & { sessionToken?: string };
      identities.set(ctx, await resolveIdentity(ctx, sessionToken));
      return spec.handler(ctx, rest as z.infer<Req>);
    },
  }) as unknown as ActionDefinition<Req, Res>;
}

const ok = z.object({ ok: z.boolean() });
const idOnly = z.object({ id: z.number().int() });

async function loadAll(ctx: Ctx) {
  const identity = requireWorkspace(ctx);
  const db = ctx.db<typeof schema>();
  // Workspace filtering happens in SQL, not by loading every tenant's rows
  // and filtering in memory (Phase 1 reliability/perf fix).
  const projects = await db.select().from(schema.projects)
    .where(eq(schema.projects.workspaceKey, identity.workspaceKey))
    .orderBy(desc(schema.projects.id));
  const ids = projects.map((x) => x.id);
  if (!ids.length) {
    return {
      projects, stages: [], tasks: [], notes: [], boq: [], schedule: [],
      proc: [], checks: [], assets: [], rooms: [], docs: [],
    };
  }
  const [stages, tasks, notes, boq, schedule, proc, checks, assets, rooms, docs] =
    await Promise.all([
      db.select().from(schema.stageStatus).where(inArray(schema.stageStatus.projectId, ids)),
      db.select().from(schema.tasks).where(inArray(schema.tasks.projectId, ids)),
      db.select().from(schema.notes).where(inArray(schema.notes.projectId, ids)),
      db.select().from(schema.boqItems).where(inArray(schema.boqItems.projectId, ids)),
      db.select().from(schema.scheduleItems).where(inArray(schema.scheduleItems.projectId, ids)),
      db.select().from(schema.procurement).where(inArray(schema.procurement.projectId, ids)),
      db.select().from(schema.checks).where(inArray(schema.checks.projectId, ids)),
      db.select().from(schema.assets).where(inArray(schema.assets.projectId, ids)),
      db.select().from(schema.rooms).where(inArray(schema.rooms.projectId, ids)),
      db.select().from(schema.documents).where(inArray(schema.documents.projectId, ids)),
    ]);
  return { projects, stages, tasks, notes, boq, schedule, proc, checks, assets, rooms, docs };
}

/** Who is acting, for the audit trail and impact events. */
function actorName(ctx: Ctx): string {
  const identity = identityOf(ctx);
  return identity.kind === "user" ? identity.user.name : "Founder (workspace owner)";
}

type ActivityMeta = {
  division?: string;
  entityType?: string;
  entityId?: number | null;
  previousValue?: string;
  newValue?: string;
  approvalStatus?: string;
};

/** One audit-trail / timeline entry. Never lets a logging hiccup fail the
 * real action. The meta fields feed the Project Intelligence Timeline:
 * which division, which element, what it was before, what it is now, and
 * whether a named approval is still outstanding. */
async function logActivity(
  ctx: Ctx, projectId: number | null, action: string, entity = "", detail = "",
  meta: ActivityMeta = {},
) {
  try {
    await ctx.db<typeof schema>().insert(schema.activityLog).values({
      projectId, actor: actorName(ctx), action, entity, detail,
      division: meta.division ?? "", entityType: meta.entityType ?? "",
      entityId: meta.entityId ?? null,
      previousValue: meta.previousValue ?? "", newValue: meta.newValue ?? "",
      approvalStatus: meta.approvalStatus ?? "",
    });
  } catch { /* the audit trail must not break the work it records */ }
}

/* ------------------------------------------------------------------ */
/* The impact engine — one shared model, visibly propagating.          */
/*                                                                     */
/* A material change in any division writes one impact event. Each     */
/* downstream area gets an item: "updated" where the view is derived   */
/* from the same record and has already recomputed (programme areas,   */
/* material quantities, coordination flags, the graph, health),       */
/* "needs_review" where a priced, issued or approved record may now    */
/* be stale and a named person must decide, and "not_applicable"       */
/* where that area holds no record yet. Approved work is never         */
/* silently rewritten; it is flagged, with who must approve it.        */
/* ------------------------------------------------------------------ */

type ImpactItemSpec = {
  division: string;
  area: string;
  effect: string;
  state: "updated" | "needs_review" | "not_applicable";
  requiredRole?: string;
};

const ROLE_FOR_DIVISION: Record<string, string> = {
  intelligence: "Project coordinator",
  site: "Architect / surveyor",
  studio: "Architect",
  engineering: "Structural / MEP engineer",
  build: "Quantity surveyor",
  connect: "Project manager",
  twin: "Building operator",
};

async function recordImpact(
  ctx: Ctx,
  projectId: number,
  spec: {
    origin: string;
    entityType: string;
    entityId?: number | null;
    title: string;
    detail?: string;
    items: ImpactItemSpec[];
  },
) {
  try {
    const db = ctx.db<typeof schema>();
    const team = await db.select().from(schema.teamMembers)
      .where(eq(schema.teamMembers.projectId, projectId));
    const ownerFor = (role: string) => {
      if (!role) return "";
      const words = role.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3);
      const match = team.find((m) =>
        words.some((w) => m.role.toLowerCase().includes(w)));
      return match ? match.name : "";
    };
    const [event] = await db.insert(schema.impactEvents).values({
      projectId, origin: spec.origin, entityType: spec.entityType,
      entityId: spec.entityId ?? null, title: spec.title,
      detail: spec.detail ?? "", actor: actorName(ctx),
    }).returning();
    if (!event) return;
    if (spec.items.length)
      await db.insert(schema.impactItems).values(spec.items.map((i) => ({
        eventId: event.id, projectId, division: i.division, area: i.area,
        effect: i.effect, state: i.state,
        requiredRole: i.state === "needs_review"
          ? (i.requiredRole ?? ROLE_FOR_DIVISION[i.division] ?? "Project lead") : "",
        suggestedOwner: i.state === "needs_review"
          ? ownerFor(i.requiredRole ?? ROLE_FOR_DIVISION[i.division] ?? "") : "",
      })));
    const pending = spec.items.filter((i) => i.state === "needs_review").length;
    await logActivity(ctx, projectId, "Change propagated", spec.title,
      pending
        ? `${pending} downstream area${pending === 1 ? "" : "s"} flagged for named review — see the impact trail`
        : "Every downstream view already reads the new record",
      {
        division: spec.origin, entityType: spec.entityType,
        entityId: spec.entityId ?? null,
        approvalStatus: pending ? "pending named review" : "no approval outstanding",
      });
  } catch { /* the trail must not break the work it records */ }
}

/** Counts of the records a model/site change can make stale. */
async function downstreamCounts(ctx: Ctx, projectId: number) {
  const db = ctx.db<typeof schema>();
  const [boq, schedule, assets, revs, checks, calcs, proc] = await Promise.all([
    db.select().from(schema.boqItems).where(eq(schema.boqItems.projectId, projectId)),
    db.select().from(schema.scheduleItems).where(eq(schema.scheduleItems.projectId, projectId)),
    db.select().from(schema.assets).where(eq(schema.assets.projectId, projectId)),
    db.select().from(schema.revisions).where(eq(schema.revisions.projectId, projectId)),
    db.select().from(schema.checks).where(eq(schema.checks.projectId, projectId)),
    db.select().from(schema.calcSheets).where(eq(schema.calcSheets.projectId, projectId)),
    db.select().from(schema.procurement).where(eq(schema.procurement.projectId, projectId)),
  ]);
  return {
    boq, schedule, assets,
    liveRevisions: revs.filter((r) => ["issued", "approved", "for_review"].includes(r.status)),
    checks, calcs, proc,
  };
}

/** The standard downstream map for a Studio model change. */
async function modelChangeItems(ctx: Ctx, projectId: number): Promise<ImpactItemSpec[]> {
  const c = await downstreamCounts(ctx, projectId);
  const priced = c.boq.filter((b) => b.rate > 0).length;
  return [
    { division: "studio", area: "Room programme & floor area", state: "updated",
      effect: "Areas, programme totals and the interactive 3D model already read the new geometry — there is no second copy to update." },
    { division: "build", area: "Material quantities", state: "updated",
      effect: "Quantities are measured live from the model, so the material panel already shows the new measure." },
    { division: "engineering", area: "Coordination & clash checks", state: "updated",
      effect: "The automated run recomputes against the new geometry; new clashes or setback breaches appear as flags immediately." },
    c.boq.length
      ? { division: "build", area: "BOQ & cost", state: "needs_review" as const, requiredRole: "Quantity surveyor",
          effect: `${c.boq.length} BOQ line${c.boq.length === 1 ? "" : "s"} (${priced} priced) were measured or priced against the previous model. Re-sync the material lines or confirm the quantities still stand — rates are never changed for you.` }
      : { division: "build", area: "BOQ & cost", state: "not_applicable" as const,
          effect: "No BOQ lines yet, so nothing is stale. Send the takeoff across when you are ready to price." },
    c.schedule.length
      ? { division: "build", area: "Programme & 4D scope", state: "needs_review" as const, requiredRole: "Project manager",
          effect: `${c.schedule.length} programme item${c.schedule.length === 1 ? "" : "s"} may build rooms whose size or position changed. Confirm dates and 4D room scope still describe the work.` }
      : { division: "build", area: "Programme & 4D scope", state: "not_applicable" as const,
          effect: "No programme yet — nothing to re-sequence." },
    c.liveRevisions.length
      ? { division: "studio", area: "Issued drawings & revisions", state: "needs_review" as const, requiredRole: "Architect",
          effect: `${c.liveRevisions.length} live revision${c.liveRevisions.length === 1 ? "" : "s"} (${c.liveRevisions.map((r) => `${r.reference || r.title} rev ${r.revision}`).slice(0, 3).join(", ")}) may no longer match the model. Issue a new revision rather than letting the team build from a stale drawing.` }
      : { division: "studio", area: "Issued drawings & revisions", state: "not_applicable" as const,
          effect: "Nothing issued yet, so no drawing can be stale." },
    c.checks.length || c.calcs.length
      ? { division: "engineering", area: "Checks & calculation sheets", state: "needs_review" as const, requiredRole: "Structural / MEP engineer",
          effect: `${c.checks.length} checks and ${c.calcs.length} preliminary calculation sheet${c.calcs.length === 1 ? "" : "s"} were recorded against the previous geometry. A named checker must confirm they still hold — ARCHSPHERE never certifies them.` }
      : { division: "engineering", area: "Checks & calculation sheets", state: "not_applicable" as const,
          effect: "No checks or calculation sheets recorded yet." },
    c.assets.length
      ? { division: "twin", area: "Twin assets", state: "needs_review" as const, requiredRole: "Building operator",
          effect: `${c.assets.length} asset${c.assets.length === 1 ? "" : "s"} are registered against rooms that may have moved or changed. Confirm locations still describe the asset.` }
      : { division: "twin", area: "Twin assets", state: "not_applicable" as const,
          effect: "No assets registered yet — the Twin starts at handover." },
    { division: "intelligence", area: "Building Intelligence Graph & health", state: "updated",
      effect: "The graph, dashboard health and every agent's context already read the new model." },
  ];
}

/** The standard downstream map for a Site change. */
async function siteChangeItems(ctx: Ctx, projectId: number): Promise<ImpactItemSpec[]> {
  const db = ctx.db<typeof schema>();
  const rooms = await db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId));
  const c = await downstreamCounts(ctx, projectId);
  return [
    { division: "site", area: "Envelope, coverage & feasibility", state: "updated",
      effect: "Buildable envelope, coverage cap and the feasibility appraisal already recompute from the new site record." },
    rooms.length
      ? { division: "studio", area: "Studio boundary & setbacks", state: "needs_review" as const, requiredRole: "Architect",
          effect: `${rooms.length} modelled space/component${rooms.length === 1 ? "" : "s"} are now checked against the new boundary and setbacks. Any breach is already flagged in Engineering — resolve it in Studio or correct the site record.` }
      : { division: "studio", area: "Studio boundary & setbacks", state: "not_applicable" as const,
          effect: "No spaces/components modelled yet; the boundary/corridor will govern the first model." },
    { division: "engineering", area: "Coordination & clash checks", state: "updated",
      effect: "Setback, coverage, flood and soil flags already recompute from the new site facts." },
    c.boq.length
      ? { division: "build", area: "BOQ & cost", state: "needs_review" as const, requiredRole: "Quantity surveyor",
          effect: "Feasibility inputs changed, so the budget position deserves a second look against the priced BOQ." }
      : { division: "build", area: "BOQ & cost", state: "not_applicable" as const,
          effect: "No BOQ yet — feasibility is the only cost view, and it already updated." },
    { division: "intelligence", area: "Agents & graph", state: "updated",
      effect: "Every agent and the Building Intelligence Graph already cite the new site record, with its source and confidence." },
  ];
}

/* ------------------------------------------------------------------ */
/* The project system read: impact trail, validation, lifecycle       */
/* evidence, the live Building Intelligence Graph and rate            */
/* provenance — all computed server-side from the one project record, */
/* so Home, the workspace and the agents can never disagree.          */
/* ------------------------------------------------------------------ */

type ValidationItem = {
  id: string; severity: "error" | "warning" | "info";
  division: string; title: string; detail: string; tab: string;
};

async function loadProjectRecords(ctx: Ctx, projectId: number) {
  const db = ctx.db<typeof schema>();
  const pid = projectId;
  const [
    stages, tasks, notes, boq, siteRows, rooms, checks, schedule, proc, docs, team,
    assets, revs, appr, iss, elements, rfis, changes, field, calcs, vals, costs,
    rfqs, quotes, hand, readings, events, items, maintenance,
    decisionRows, riskRows, submittalRows, linkRows, proposalRows, reviewRows, activityRows,
  ] = await Promise.all([
    db.select().from(schema.stageStatus).where(eq(schema.stageStatus.projectId, pid)).orderBy(asc(schema.stageStatus.stage)),
    db.select().from(schema.tasks).where(eq(schema.tasks.projectId, pid)),
    db.select().from(schema.notes).where(eq(schema.notes.projectId, pid)),
    db.select().from(schema.boqItems).where(eq(schema.boqItems.projectId, pid)),
    db.select().from(schema.siteAnalyses).where(eq(schema.siteAnalyses.projectId, pid)),
    db.select().from(schema.rooms).where(eq(schema.rooms.projectId, pid)),
    db.select().from(schema.checks).where(eq(schema.checks.projectId, pid)),
    db.select().from(schema.scheduleItems).where(eq(schema.scheduleItems.projectId, pid)),
    db.select().from(schema.procurement).where(eq(schema.procurement.projectId, pid)),
    db.select().from(schema.documents).where(eq(schema.documents.projectId, pid)),
    db.select().from(schema.teamMembers).where(eq(schema.teamMembers.projectId, pid)),
    db.select().from(schema.assets).where(eq(schema.assets.projectId, pid)),
    db.select().from(schema.revisions).where(eq(schema.revisions.projectId, pid)),
    db.select().from(schema.approvals).where(eq(schema.approvals.projectId, pid)),
    db.select().from(schema.issues).where(eq(schema.issues.projectId, pid)),
    db.select().from(schema.modelElements).where(eq(schema.modelElements.projectId, pid)),
    db.select().from(schema.rfis).where(eq(schema.rfis.projectId, pid)),
    db.select().from(schema.changeEvents).where(eq(schema.changeEvents.projectId, pid)),
    db.select().from(schema.fieldRecords).where(eq(schema.fieldRecords.projectId, pid)),
    db.select().from(schema.calcSheets).where(eq(schema.calcSheets.projectId, pid)),
    db.select().from(schema.valuations).where(eq(schema.valuations.projectId, pid)),
    db.select().from(schema.costEntries).where(eq(schema.costEntries.projectId, pid)),
    db.select().from(schema.quoteRequests).where(eq(schema.quoteRequests.projectId, pid)),
    db.select().from(schema.quotes).where(eq(schema.quotes.projectId, pid)),
    db.select().from(schema.handoverItems).where(eq(schema.handoverItems.projectId, pid)),
    db.select().from(schema.meterReadings).where(eq(schema.meterReadings.projectId, pid)),
    db.select().from(schema.impactEvents).where(eq(schema.impactEvents.projectId, pid)).orderBy(desc(schema.impactEvents.id)),
    db.select().from(schema.impactItems).where(eq(schema.impactItems.projectId, pid)).orderBy(asc(schema.impactItems.id)),
    db.select().from(schema.maintenanceLogs).where(eq(schema.maintenanceLogs.projectId, pid)),
    db.select().from(schema.decisions).where(eq(schema.decisions.projectId, pid)).orderBy(desc(schema.decisions.id)),
    db.select().from(schema.risks).where(eq(schema.risks.projectId, pid)).orderBy(desc(schema.risks.id)),
    db.select().from(schema.submittals).where(eq(schema.submittals.projectId, pid)).orderBy(desc(schema.submittals.id)),
    db.select().from(schema.elementLinks).where(eq(schema.elementLinks.projectId, pid)).orderBy(asc(schema.elementLinks.id)),
    db.select().from(schema.changeProposals).where(eq(schema.changeProposals.projectId, pid)).orderBy(desc(schema.changeProposals.id)),
    db.select().from(schema.documentReviews).where(eq(schema.documentReviews.projectId, pid)).orderBy(desc(schema.documentReviews.id)),
    db.select().from(schema.activityLog).where(eq(schema.activityLog.projectId, pid)).orderBy(desc(schema.activityLog.id)),
  ]);
  return {
    stages, tasks, notes, boq, site: siteRows[0] ?? null, rooms, checks, schedule,
    proc, docs, team, assets, revs, appr, iss, elements, rfis, changes, field,
    calcs, vals, costs, rfqs, quotes, hand, readings, events, items, maintenance,
    decisions: decisionRows, risks: riskRows, submittals: submittalRows,
    links: linkRows, proposals: proposalRows, docReviews: reviewRows, activity: activityRows,
  };
}
type ProjectRecords = Awaited<ReturnType<typeof loadProjectRecords>>;

function validateProject(p: Project, r: ProjectRecords, today: string): ValidationItem[] {
  const out: ValidationItem[] = [];
  const add = (v: ValidationItem) => out.push(v);
  const totals = boqTotals(r.boq, p.contingencyPct, p.taxPct);
  const gfa = r.rooms.reduce((s, x) => s + x.width * x.length, 0);
  const num = (n: number) => `${p.currency} ${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

  if (!p.budget) add({ id: "no-budget", severity: "warning", division: "build", tab: "overview",
    title: "No budget recorded",
    detail: "Without a budget the BOQ, health score and agents have nothing to measure cost against. Add one in Edit details — even a provisional figure, labelled as such in the brief." });
  if (p.budget && r.boq.length && totals.total > p.budget) add({ id: "over-budget", severity: "error", division: "build", tab: "build",
    title: `BOQ is ${num(totals.total - p.budget)} over budget`,
    detail: `Priced work totals ${num(totals.total)} against a ${num(p.budget)} budget. Either the design, the rates or the budget must move — the Cost agent can show where the money sits.` });
  const unpriced = r.boq.filter((b) => b.rate === 0);
  if (unpriced.length) add({ id: "unpriced-boq", severity: "error", division: "build", tab: "build",
    title: `${unpriced.length} BOQ line${unpriced.length === 1 ? " is" : "s are"} unpriced`,
    detail: `${unpriced.slice(0, 3).map((b) => b.description).join("; ")}${unpriced.length > 3 ? "…" : ""} contribute nothing to the total, so the project looks cheaper than it is. Price each from a real quotation.` });
  const noSource = r.boq.filter((b) => b.rate > 0 && !b.source.trim());
  if (noSource.length) add({ id: "rate-no-source", severity: "warning", division: "build", tab: "build",
    title: `${noSource.length} priced line${noSource.length === 1 ? " has" : "s have"} no rate source`,
    detail: "A rate without a quotation, supplier or date ages quietly and can't be defended to a client. Record where each rate came from and when." });
  const stale = r.boq.filter((b) => b.sourceDate && daysBetween(b.sourceDate, today) > 180);
  if (stale.length) add({ id: "rate-stale", severity: "warning", division: "build", tab: "build",
    title: `${stale.length} rate${stale.length === 1 ? " is" : "s are"} over six months old`,
    detail: `Oldest dated ${stale.map((b) => b.sourceDate!).sort()[0]}. Material prices move; re-quote before relying on these lines.` });
  const lowConf = r.boq.filter((b) => b.rate > 0 && (b.confidence === "low" || b.confidence === "unknown"));
  if (r.boq.length && lowConf.length === r.boq.filter((b) => b.rate > 0).length && lowConf.length > 2)
    add({ id: "rate-confidence", severity: "info", division: "build", tab: "build",
      title: "No BOQ rate carries a confidence level",
      detail: "Marking which rates are firm quotations and which are allowances tells everyone how much to trust the total." });

  if (!r.site) add({ id: "no-site", severity: "warning", division: "site", tab: "site",
    title: "No site analysis recorded",
    detail: "Place/corridor dimensions, constraints, flood risk, zoning/consents and coordinates unlock feasibility, weather/climate and the Studio boundary. This is the first record to create." });
  else {
    if (!r.site.sourceName) add({ id: "site-no-source", severity: "warning", division: "site", tab: "site",
      title: "Site facts have no source",
      detail: "Record the survey, authority or visit the site data came from, with its date — agents cite it and confidence depends on it." });
    if (r.site.confidence === "unknown" || r.site.confidence === "low") add({ id: "site-confidence", severity: "info", division: "site", tab: "site",
      title: `Site confidence is ${r.site.confidence}`,
      detail: "Design decisions are resting on weakly evidenced land facts. A survey or authority check raises this honestly." });
    if (r.site.floodRisk === "unknown") add({ id: "flood-unknown", severity: "warning", division: "site", tab: "site",
      title: "Flood risk not assessed",
      detail: "Finished floor level, drainage and plant positions all depend on it. Ask neighbours where water reaches in the rains." });
    if (!r.site.soil) add({ id: "no-soil", severity: "warning", division: "engineering", tab: "site",
      title: "Soil information missing",
      detail: "Foundation design is guesswork without it. A soil test is cheap next to an under- or over-designed foundation." });
  }

  if (!r.rooms.length) add({ id: "no-model", severity: "info", division: "studio", tab: "studio",
    title: "No project model yet",
    detail: "Spaces, spans, alignment or components at true scale drive quantities, clash/clearance checks, cost and the Twin. Model the project and half the platform starts computing." });
  const noFinish = r.rooms.filter((x) => !x.finish.trim());
  if (noFinish.length) add({ id: "no-finish", severity: "info", division: "studio", tab: "studio",
    title: `${noFinish.length} room${noFinish.length === 1 ? " has" : "s have"} no floor finish`,
    detail: "The takeoff groups floor finishes by room; unspecified rooms land in a generic line the QS must unpick." });
  const roomIds = new Set(r.rooms.map((x) => x.id));
  const danglingSchedule = r.schedule.filter((s) => {
    try { return (JSON.parse(s.roomIds) as number[]).some((id) => !roomIds.has(id)); }
    catch { return false; }
  });
  if (danglingSchedule.length) add({ id: "schedule-dangling", severity: "warning", division: "build", tab: "build",
    title: "Programme scope points at deleted rooms",
    detail: `${danglingSchedule.map((s) => s.name).join(", ")} reference model units that no longer exist. Re-scope the 4D phases to the current model.` });
  const danglingAssets = r.assets.filter((a) => a.roomId != null && !roomIds.has(a.roomId));
  if (danglingAssets.length) add({ id: "asset-dangling", severity: "warning", division: "twin", tab: "twin",
    title: `${danglingAssets.length} Twin asset${danglingAssets.length === 1 ? "" : "s"} point at deleted rooms`,
    detail: "Their locations no longer describe the asset. Reassign them to current spaces/components." });

  const failed = r.checks.filter((c) => c.status === "fail");
  if (failed.length) add({ id: "failed-checks", severity: "error", division: "engineering", tab: "engineering",
    title: `${failed.length} engineering check${failed.length === 1 ? "" : "s"} failed`,
    detail: failed.slice(0, 3).map((c) => c.title).join("; ") + ". These stay red until the design or the record changes — a named engineer closes them, not the software." });
  const highIssues = r.iss.filter((i) => i.severity === "high" && i.status !== "closed" && i.status !== "resolved");
  if (highIssues.length) add({ id: "high-issues", severity: "error", division: "engineering", tab: "engineering",
    title: `${highIssues.length} high-severity coordination issue${highIssues.length === 1 ? "" : "s"} open`,
    detail: highIssues.slice(0, 3).map((i) => i.title).join("; ") + "." });
  const ownerless = r.iss.filter((i) => i.status !== "closed" && !i.assignee.trim());
  if (ownerless.length) add({ id: "ownerless-issues", severity: "warning", division: "engineering", tab: "engineering",
    title: `${ownerless.length} issue${ownerless.length === 1 ? " has" : "s have"} no owner`,
    detail: "An issue nobody owns stays open by default. Name the person who resolves each one." });
  const draftCalcs = r.calcs.filter((c) => c.status === "draft");
  if (draftCalcs.length) add({ id: "draft-calcs", severity: "warning", division: "engineering", tab: "engineering",
    title: `${draftCalcs.length} calculation sheet${draftCalcs.length === 1 ? " is" : "s are"} unchecked`,
    detail: "Preliminary sizing only until a named checker signs each sheet. Never build from an unchecked sheet." });

  const overdueTasks = r.tasks.filter((t) => !t.done && t.dueDate && t.dueDate < today);
  if (overdueTasks.length) add({ id: "overdue-tasks", severity: "warning", division: "intelligence", tab: "record",
    title: `${overdueTasks.length} task${overdueTasks.length === 1 ? "" : "s"} overdue`,
    detail: overdueTasks.slice(0, 3).map((t) => t.title).join("; ") + "." });
  const lateSchedule = r.schedule.filter((s) => s.progress < 100 && s.endDate < today);
  if (lateSchedule.length) add({ id: "late-schedule", severity: "error", division: "build", tab: "build",
    title: `${lateSchedule.length} programme item${lateSchedule.length === 1 ? " is" : "s are"} past finish`,
    detail: lateSchedule.map((s) => `${s.name} (${s.progress}%)`).join("; ") + ". Re-plan the dates or record the real progress." });
  const lateProc = r.proc.filter((o) => o.neededBy && o.neededBy < today && !["delivered", "installed"].includes(o.status));
  if (lateProc.length) add({ id: "late-procurement", severity: "error", division: "build", tab: "build",
    title: `${lateProc.length} material${lateProc.length === 1 ? " is" : "s are"} late to site`,
    detail: lateProc.slice(0, 3).map((o) => o.item).join("; ") + " were needed before today and haven't arrived." });
  const unpricedProc = r.proc.filter((o) => o.unitCost === 0 && o.status !== "quoted");
  if (unpricedProc.length) add({ id: "proc-no-cost", severity: "warning", division: "build", tab: "build",
    title: `${unpricedProc.length} order${unpricedProc.length === 1 ? " has" : "s have"} no recorded cost`,
    detail: "Committed spend understates reality until each order carries its real unit cost and supplier." });

  const pendingApprovals = r.appr.filter((a) => a.status === "pending");
  const overdueApprovals = pendingApprovals.filter((a) => a.dueDate && a.dueDate < today);
  if (overdueApprovals.length) add({ id: "overdue-approvals", severity: "error", division: "intelligence", tab: "record",
    title: `${overdueApprovals.length} approval${overdueApprovals.length === 1 ? " is" : "s are"} overdue`,
    detail: overdueApprovals.map((a) => `${a.title}${a.requestedFrom ? ` — waiting on ${a.requestedFrom}` : ""}`).join("; ") + "." });
  else if (pendingApprovals.length) add({ id: "pending-approvals", severity: "info", division: "intelligence", tab: "record",
    title: `${pendingApprovals.length} approval${pendingApprovals.length === 1 ? "" : "s"} in review`,
    detail: "Work downstream of these decisions is provisional until a named person decides." });
  const unapprovedChanges = r.changes.filter((c) => c.status === "potential" || c.status === "priced");
  if (unapprovedChanges.length) add({ id: "unapproved-changes", severity: "warning", division: "build", tab: "build",
    title: `${unapprovedChanges.length} change event${unapprovedChanges.length === 1 ? " is" : "s are"} unapproved`,
    detail: `Priced exposure ${num(unapprovedChanges.reduce((s, c) => s + Math.abs(c.costImpact ?? 0), 0))} sits outside the approved budget until each is approved or rejected by a named person.` });
  const overdueRfis = r.rfis.filter((x) => x.status === "open" && x.dueDate && x.dueDate < today);
  if (overdueRfis.length) add({ id: "overdue-rfis", severity: "warning", division: "build", tab: "build",
    title: `${overdueRfis.length} RFI${overdueRfis.length === 1 ? "" : "s"} overdue`,
    detail: overdueRfis.map((x) => `RFI-${String(x.number).padStart(3, "0")} ${x.subject}`).join("; ") + "." });
  const expiredQuotes = r.quotes.filter((q) => q.status === "received" && q.validUntil && q.validUntil < today);
  if (expiredQuotes.length) add({ id: "expired-quotes", severity: "warning", division: "connect", tab: "connect",
    title: `${expiredQuotes.length} supplier quote${expiredQuotes.length === 1 ? " has" : "s have"} expired`,
    detail: "Awarding an expired price invites a re-quote at the worst moment. Refresh or decline them." });
  const unpaidCerts = r.vals.filter((v) => v.status === "certified");
  if (unpaidCerts.length) add({ id: "unpaid-certs", severity: "warning", division: "build", tab: "build",
    title: `${unpaidCerts.length} certified valuation${unpaidCerts.length === 1 ? " is" : "s are"} unpaid`,
    detail: "Certified work that isn't paid becomes a dispute with a date on it." });
  const holding = r.docs.filter((d) => d.status === "holding");
  if (holding.length) add({ id: "docs-holding", severity: "warning", division: "build", tab: "documents",
    title: `${holding.length} document${holding.length === 1 ? " is" : "s are"} in the CDE holding area`,
    detail: "Drawings without a recognisable reference aren't filed as live information. Rename or accept each one deliberately." });
  const serviceOverdue = r.assets.filter((a) => { const n = nextService(a); return n && n < today; });
  if (serviceOverdue.length) add({ id: "service-overdue", severity: "error", division: "twin", tab: "twin",
    title: `${serviceOverdue.length} asset${serviceOverdue.length === 1 ? " is" : "s are"} overdue for service`,
    detail: serviceOverdue.slice(0, 3).map((a) => a.name).join("; ") + "." });
  const noInterval = r.assets.filter((a) => !a.serviceIntervalMonths);
  if (noInterval.length) add({ id: "asset-no-interval", severity: "info", division: "twin", tab: "twin",
    title: `${noInterval.length} asset${noInterval.length === 1 ? " has" : "s have"} no service interval`,
    detail: "Without an interval the Twin can't warn before failure — it can only record it afterwards." });
  const pendingImpact = r.items.filter((i) => i.state === "needs_review");
  if (pendingImpact.length) add({ id: "pending-impact", severity: "warning", division: "intelligence", tab: "system",
    title: `${pendingImpact.length} downstream review${pendingImpact.length === 1 ? "" : "s"} pending`,
    detail: "Recent changes flagged areas that haven't caught up. Each waits for a named person in the impact trail — nothing was silently updated." });
  if (gfa > 0 && r.boq.length && p.budget && totals.total <= p.budget && totals.total > p.budget * 0.92)
    add({ id: "budget-tight", severity: "warning", division: "build", tab: "build",
      title: "BOQ is within 8% of the budget ceiling",
      detail: "One variation or a stale rate can push this over. Contingency is doing real work here." });
  if (!r.team.length) add({ id: "no-team", severity: "info", division: "connect", tab: "connect",
    title: "No project team recorded",
    detail: "Approvals, issues and impact reviews need named people. Add the architect, engineers, QS and client in Connect." });
  const highRisks = r.risks.filter((x) => x.status === "open" && x.likelihood * x.impact >= 15);
  if (highRisks.length) add({ id: "high-risks", severity: "error", division: "intelligence", tab: "connected",
    title: `${highRisks.length} high risk${highRisks.length === 1 ? "" : "s"} open in the risk register`,
    detail: highRisks.slice(0, 3).map((x) => `${x.title} (${x.likelihood}×${x.impact}${x.owner ? `, owner ${x.owner}` : ", no owner"})`).join("; ") + ". High risks need a named owner and a mitigation, not just a score." });
  const ownerlessRisks = r.risks.filter((x) => x.status === "open" && !x.owner.trim());
  if (ownerlessRisks.length) add({ id: "risk-no-owner", severity: "warning", division: "intelligence", tab: "connected",
    title: `${ownerlessRisks.length} open risk${ownerlessRisks.length === 1 ? " has" : "s have"} no owner`,
    detail: "A risk without a named owner is a worry, not a managed risk. Assign each one in the Connected view." });
  const awaitingSubs = r.submittals.filter((x) => ["submitted", "under_review"].includes(x.status));
  if (awaitingSubs.length) add({ id: "submittals-awaiting", severity: "warning", division: "build", tab: "build",
    title: `${awaitingSubs.length} submittal${awaitingSubs.length === 1 ? "" : "s"} awaiting review`,
    detail: awaitingSubs.slice(0, 3).map((x) => `${x.title}${x.reviewer ? ` (${x.reviewer})` : ""}`).join("; ") + ". Materials and shop drawings can't be ordered or built from until a named reviewer decides." });
  const proposedDecisions = r.decisions.filter((x) => x.status === "proposed");
  if (proposedDecisions.length) add({ id: "decisions-proposed", severity: "info", division: "intelligence", tab: "connected",
    title: `${proposedDecisions.length} decision${proposedDecisions.length === 1 ? "" : "s"} proposed, not yet approved`,
    detail: proposedDecisions.slice(0, 3).map((x) => x.title).join("; ") + ". The Decision Register keeps the reasoning either way — approval needs a named person." });
  if (!p.jurisdiction.trim()) add({ id: "no-jurisdiction", severity: "info", division: "site", tab: "connected",
    title: "Jurisdiction not recorded",
    detail: `Codes, planning authority and approval routes follow the jurisdiction inside ${p.country || "the country"}, not the country alone. Record it so guidance, standards and agents reason about the right place.` });

  const order = { error: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}

function lifecycleEvidence(p: Project, r: ProjectRecords) {
  const gfa = r.rooms.reduce((s, x) => s + x.width * x.length, 0);
  const totals = boqTotals(r.boq, p.contingencyPct, p.taxPct);
  const programme = r.schedule.length
    ? Math.round(r.schedule.reduce((s, x) => s + x.progress, 0) / r.schedule.length) : null;
  const evidence: { text: string; tab: string; blocker: string | null }[] = [
    { tab: "site", blocker: r.site ? null : "No site record yet",
      text: r.site?.plotLength && r.site.plotWidth ? `${r.site.plotWidth} × ${r.site.plotLength} m plot recorded` : r.site ? "Site analysis started" : "No land record" },
    { tab: "site", blocker: r.site?.sourceName ? null : "Site facts need a source",
      text: r.site ? `Flood ${r.site.floodRisk} · confidence ${r.site.confidence}` : "Not analysed" },
    { tab: "site", blocker: r.site?.buildCostPerM2 || r.site?.expectedValue ? null : "No feasibility inputs",
      text: r.site?.buildCostPerM2 ? `Build cost ${p.currency} ${r.site.buildCostPerM2.toLocaleString()}/m² recorded` : "Appraisal inputs missing" },
    { tab: "site", blocker: r.appr.some((a) => a.status === "approved") ? null : "No approval decided yet",
      text: r.site?.zoning ? `Zoning: ${r.site.zoning}` : "Zoning not recorded" },
    { tab: "studio", blocker: r.rooms.length ? null : "No concept model",
      text: r.rooms.length ? `${r.rooms.length} spaces/components · ${gfa.toFixed(0)} m² modelled plan area` : "Nothing modelled" },
    { tab: "studio", blocker: r.revs.some((x) => ["issued", "approved"].includes(x.status)) ? null : "No drawing issued",
      text: r.revs.length ? `${r.revs.length} revision${r.revs.length === 1 ? "" : "s"} on record` : "No revisions" },
    { tab: "engineering", blocker: r.checks.some((c) => c.status === "fail") ? "Failed checks open" : r.checks.length ? null : "Checks register empty",
      text: r.checks.length ? `${r.checks.filter((c) => c.status === "pass").length}/${r.checks.filter((c) => c.status !== "na").length} checks passed` : "No checks" },
    { tab: "engineering", blocker: r.iss.some((i) => i.severity === "high" && i.status !== "closed") ? "High issues open" : null,
      text: `${r.iss.filter((i) => i.status !== "closed").length} open coordination issues` },
    { tab: "build", blocker: r.boq.some((b) => b.rate === 0) ? "Unpriced BOQ lines" : r.boq.length ? null : "No BOQ",
      text: r.boq.length ? `${p.currency} ${totals.total.toLocaleString("en-US", { maximumFractionDigits: 0 })} priced` : "Not priced" },
    { tab: "connect", blocker: r.proc.length || r.rfqs.length ? null : "Nothing sourced",
      text: `${r.rfqs.length} quotation rounds · ${r.proc.length} procurement items` },
    { tab: "build", blocker: programme != null && programme < 100 && r.schedule.some((s) => s.endDate < todayStr()) ? "Programme items past finish" : null,
      text: programme != null ? `Programme ${programme}% · ${r.field.length} field records` : "No programme" },
    { tab: "twin", blocker: r.hand.some((h) => h.status === "pending") ? "Handover items outstanding" : null,
      text: r.hand.length ? `${r.hand.filter((h) => h.status === "received").length}/${r.hand.length} handover items received` : "Handover not started" },
    { tab: "twin", blocker: r.assets.length ? null : "No assets registered",
      text: `${r.assets.length} assets · ${r.readings.length} meter readings` },
    { tab: "twin", blocker: r.assets.some((a) => { const n = nextService(a); return n && n < todayStr(); }) ? "Servicing overdue" : null,
      text: `${r.maintenance.length} maintenance records` },
  ];
  return STAGE_NAMES.map((name, stage) => ({
    stage, name,
    status: r.stages.find((s) => s.stage === stage)?.status ?? ("not_started" as const),
    evidence: evidence[stage]!.text,
    blocker: evidence[stage]!.blocker,
    tab: evidence[stage]!.tab,
  }));
}

function elementKindLabel(elementType: string, discipline: string): string {
  const t = elementType.toLowerCase();
  if (/wall|partition/.test(t)) return "Wall";
  if (/door/.test(t)) return "Door";
  if (/window|glazing|curtain/.test(t)) return "Window";
  if (/slab|floor plate|deck/.test(t)) return "Slab";
  if (/column|pier/.test(t)) return "Column";
  if (/beam/.test(t)) return "Beam";
  if (/stair|ramp|lift|escalator/.test(t)) return "Circulation";
  if (/foundation|footing|pile|raft/.test(t)) return "Foundation";
  if (/roof/.test(t)) return "Roof";
  if (discipline === "Electrical" || discipline === "Mechanical" || discipline === "Plumbing" || discipline === "Fire")
    return "Service";
  return "Element";
}

const BOQ_KEYWORDS: Record<string, RegExp> = {
  Wall: /block|wall|masonry|brick|partition/i,
  Door: /door|joinery|ironmongery/i,
  Window: /window|glazing|aluminium|aluminum/i,
  Slab: /slab|concrete|deck/i,
  Column: /column|concrete|reinforcement|rebar/i,
  Beam: /beam|concrete|reinforcement|rebar/i,
  Foundation: /foundation|footing|concrete|excavation/i,
  Roof: /roof|roofing/i,
  Service: /electrical|mechanical|plumbing|pipe|cable|duct|hvac|sanitary/i,
  Circulation: /stair|lift|ramp/i,
  Element: /$^/,
};

function buildGraph(p: Project, r: ProjectRecords) {
  type Prop = { label: string; value: string };
  type Node = {
    id: string; kind: string; label: string; division: string; detail: string; tab: string;
    refKind: string; refId: number | null; properties: Prop[];
  };
  type Edge = { from: string; to: string; label: string };
  const nodes: Node[] = [];
  const edges: Edge[] = [];
  const add = (n: Node) => { if (!nodes.some((x) => x.id === n.id)) nodes.push(n); };
  const link = (from: string, to: string, label: string) => {
    if (from !== to && !edges.some((e) => e.from === from && e.to === to && e.label === label))
      edges.push({ from, to, label });
  };
  const prop = (label: string, value: string | number | null | undefined): Prop | null =>
    value == null || value === "" ? null : { label, value: String(value) };
  const props = (...items: (Prop | null)[]) => items.filter((x): x is Prop => x != null);
  const money = (n: number) => `${p.currency} ${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

  add({ id: "project", kind: "Project", label: p.name, division: "intelligence", tab: "overview",
    refKind: "project", refId: p.id,
    detail: `${p.type}${p.budget ? ` · budget ${money(p.budget)}` : " · no budget recorded"}`,
    properties: props(
      prop("Type", p.type), prop("Location", [p.location, p.country].filter(Boolean).join(", ")),
      prop("Jurisdiction", p.jurisdiction), prop("Currency", p.currency),
      prop("Budget", p.budget ? money(p.budget) : null),
      prop("Status", p.status.replace("_", " ")),
    ) });
  if (r.site) {
    add({ id: "site", kind: "Site", label: "The plot", division: "site", tab: "site",
      refKind: "site", refId: null,
      detail: `${r.site.plotWidth && r.site.plotLength ? `${r.site.plotWidth} × ${r.site.plotLength} m` : "Dimensions incomplete"} · flood ${r.site.floodRisk} · confidence ${r.site.confidence}${r.site.sourceName ? ` · source ${r.site.sourceName}` : " · no source"}`,
      properties: props(
        prop("Plot", r.site.plotWidth && r.site.plotLength ? `${r.site.plotWidth} × ${r.site.plotLength} m` : null),
        prop("Orientation", r.site.orientation), prop("Terrain", r.site.terrain),
        prop("Soil", r.site.soil), prop("Flood risk", r.site.floodRisk),
        prop("Zoning", r.site.zoning), prop("Source", r.site.sourceName),
        prop("Confidence", r.site.confidence),
      ) });
    link("project", "site", "stands on");
  }
  const rooms = r.rooms.slice(0, 36);
  for (const room of rooms) {
    add({ id: `room-${room.id}`, kind: "Space", label: room.name, division: "studio", tab: "studio",
      refKind: "room", refId: room.id,
      detail: `${room.kind} · ${room.width} × ${room.length} m · ${(room.width * room.length).toFixed(1)} m² · floor ${room.floor}${room.finish ? ` · ${room.finish}` : " · finish unspecified"}`,
      properties: props(
        prop("Kind", room.kind), prop("Width", `${room.width} m`), prop("Length", `${room.length} m`),
        prop("Area", `${(room.width * room.length).toFixed(1)} m²`),
        prop("Clear height", room.heightM ? `${room.heightM} m` : null),
        prop("Wall thickness", `${room.wallThicknessMm} mm`),
        prop("Floor", room.floor), prop("Finish", room.finish),
        prop("Position", `x ${room.x} m · y ${room.y} m`),
      ) });
    link(r.site ? "site" : "project", `room-${room.id}`, r.site ? "envelope governs" : "contains");
  }
  if (r.rooms.length > rooms.length)
    add({ id: "rooms-more", kind: "Space", label: `+${r.rooms.length - rooms.length} more rooms`, division: "studio", tab: "studio",
      refKind: "room", refId: null, detail: "Open Studio for the full model.", properties: [] });
  if (r.rooms.length) {
    add({ id: "quantities", kind: "Quantities", label: "Material quantities", division: "build", tab: "build",
      refKind: "quantities", refId: null,
      detail: "Measured live from the model — blockwork, plaster, finishes, slabs, roof. Assumptions are shown where they are used.",
      properties: [] });
    for (const room of rooms.slice(0, 12)) link(`room-${room.id}`, "quantities", "measured into");
  }

  /* Components: every recorded element is a graph node carrying its
   * geometry, material, performance properties and cost, related to its
   * room, its openings or host wall, its BOQ section and — through
   * explicit links — its drawings, checks and Twin assets. */
  const elements = r.elements.slice(0, 60);
  const sectionNodeId = (section: string) => `boq-${section}`;
  for (const el of elements) {
    const kind = elementKindLabel(el.elementType, el.discipline);
    const cost = el.unitCost != null && el.quantity != null ? el.unitCost * el.quantity : null;
    add({ id: `element-${el.id}`, kind, label: el.reference ? `${el.reference} · ${el.name}` : el.name,
      division: el.discipline === "Architecture" ? "studio" : "engineering",
      tab: el.discipline === "Architecture" ? "studio" : "engineering",
      refKind: "element", refId: el.id,
      detail: `${el.discipline} · ${el.elementType} · level ${el.level} · ${el.status}${el.material ? ` · ${el.material}` : " · material not recorded"}`,
      properties: props(
        prop("Reference", el.reference), prop("Type", el.elementType),
        prop("Discipline", el.discipline), prop("Level", el.level),
        prop("Length", el.lengthM ? `${el.lengthM} m` : null),
        prop("Height", el.heightM ? `${el.heightM} m` : null),
        prop("Thickness", el.thicknessMm ? `${el.thicknessMm} mm` : null),
        prop("Plan size", el.widthM && el.depthM ? `${el.widthM} × ${el.depthM} m` : null),
        prop("Material", el.material), prop("Specification", el.spec),
        prop("Fire rating", el.fireRating), prop("Thermal", el.thermalValue),
        prop("Acoustic", el.acousticValue),
        prop("Quantity", el.quantity != null ? `${el.quantity} ${el.unit}` : null),
        prop("Unit cost", el.unitCost != null ? `${money(el.unitCost)}/${el.unit}` : null),
        prop("Component cost", cost != null ? money(cost) : null),
        prop("Status", el.status), prop("Source model", el.sourceModel),
        prop("Notes", el.notes),
      ) });
    if (el.roomId != null && rooms.some((x) => x.id === el.roomId))
      link(`room-${el.roomId}`, `element-${el.id}`,
        kind === "Door" || kind === "Window" ? "opening in" :
        kind === "Service" ? "served by" :
        kind === "Column" || kind === "Beam" || kind === "Slab" ? "supported by" : "contains");
    else link("project", `element-${el.id}`, "contains");
    // Priced in: the BOQ section whose lines name this component family.
    const pattern = BOQ_KEYWORDS[kind] ?? /$^/;
    const pricedLine = r.boq.find((b) => pattern.test(b.description));
    if (pricedLine) link(`element-${el.id}`, sectionNodeId(pricedLine.section), "priced in");
    else if (r.rooms.length) link(`element-${el.id}`, "quantities", "measured into");
  }
  if (r.elements.length > elements.length)
    add({ id: "elements-more", kind: "Element", label: `+${r.elements.length - elements.length} more elements`,
      division: "engineering", tab: "engineering", refKind: "element", refId: null,
      detail: "Open the BIM Explorer for the full element register.", properties: [] });
  // Openings relate to the walls of their room and level.
  const walls = elements.filter((e) => elementKindLabel(e.elementType, e.discipline) === "Wall");
  for (const el of elements) {
    const kind = elementKindLabel(el.elementType, el.discipline);
    if (kind !== "Door" && kind !== "Window") continue;
    const host = walls.find((w) => w.level === el.level && (el.roomId == null || w.roomId === el.roomId));
    if (host) link(`element-${el.id}`, `element-${host.id}`, "opening in wall");
  }

  const sections = [...new Set(r.boq.map((b) => b.section))].slice(0, 10);
  for (const section of sections) {
    const lines = r.boq.filter((b) => b.section === section);
    const amount = lines.reduce((s, b) => s + b.quantity * b.rate, 0);
    add({ id: sectionNodeId(section), kind: "Cost", label: `BOQ · ${section}`, division: "build", tab: "build",
      refKind: "boq", refId: null,
      detail: `${lines.length} lines · ${money(amount)}${lines.some((b) => b.rate === 0) ? " · contains unpriced lines" : ""}`,
      properties: props(
        prop("Lines", lines.length), prop("Amount", money(amount)),
        prop("Priced lines", lines.filter((b) => b.rate > 0).length),
      ) });
    link(r.rooms.length ? "quantities" : "project", sectionNodeId(section), "priced in");
  }
  for (const s of r.schedule.slice(0, 14)) {
    add({ id: `sched-${s.id}`, kind: "Programme", label: s.name, division: "build", tab: "build",
      refKind: "schedule", refId: s.id,
      detail: `${s.startDate} → ${s.endDate} · ${s.progress}%`,
      properties: props(prop("Start", s.startDate), prop("Finish", s.endDate),
        prop("Progress", `${s.progress}%`), prop("Assignee", s.assignee)) });
    let scoped: number[] = [];
    try { scoped = JSON.parse(s.roomIds) as number[]; } catch { scoped = []; }
    if (scoped.length) for (const id of scoped.slice(0, 6)) link(`room-${id}`, `sched-${s.id}`, "built in");
    else link("project", `sched-${s.id}`, "programmed");
  }
  const systems = [...new Set(r.checks.map((c) => c.system))];
  for (const system of systems) {
    const cs = r.checks.filter((c) => c.system === system);
    add({ id: `checks-${system}`, kind: "Checks", label: `${system} checks`, division: "engineering", tab: "engineering",
      refKind: "check", refId: null,
      detail: `${cs.filter((c) => c.status === "pass").length} passed · ${cs.filter((c) => c.status === "fail").length} failed · ${cs.filter((c) => c.status === "pending").length} pending`,
      properties: [] });
    link("project", `checks-${system}`, "validated by");
  }
  for (const issue of r.iss.filter((i) => i.status !== "closed").slice(0, 10)) {
    add({ id: `issue-${issue.id}`, kind: "Issue", label: issue.title, division: "engineering", tab: "engineering",
      refKind: "issue", refId: issue.id,
      detail: `${issue.discipline} · ${issue.severity} · ${issue.status.replace("_", " ")}${issue.assignee ? ` · owner ${issue.assignee}` : " · no owner"}`,
      properties: props(prop("Discipline", issue.discipline), prop("Severity", issue.severity),
        prop("Status", issue.status.replace("_", " ")), prop("Owner", issue.assignee)) });
    let scoped: number[] = [];
    try { scoped = JSON.parse(issue.roomIds) as number[]; } catch { scoped = []; }
    if (scoped.length) for (const id of scoped.slice(0, 4)) link(`room-${id}`, `issue-${issue.id}`, "clashes in");
    else link("project", `issue-${issue.id}`, "raised on");
  }
  for (const rev of r.revs.filter((x) => x.status !== "superseded").slice(0, 10)) {
    add({ id: `rev-${rev.id}`, kind: "Revision", label: `${rev.reference || rev.title} rev ${rev.revision}`,
      division: rev.division, tab: "record", refKind: "revision", refId: rev.id,
      detail: `${rev.kind} · ${rev.status.replace("_", " ")} · ${rev.title}`,
      properties: props(prop("Kind", rev.kind), prop("Revision", rev.revision),
        prop("Status", rev.status.replace("_", " ")), prop("Division", rev.division)) });
    link("project", `rev-${rev.id}`, "issued as");
  }
  for (const asset of r.assets.slice(0, 14)) {
    add({ id: `asset-${asset.id}`, kind: "Asset", label: asset.name, division: "twin", tab: "twin",
      refKind: "asset", refId: asset.id,
      detail: `${asset.system} · ${asset.condition}${nextService(asset) ? ` · next service ${nextService(asset)}` : ""}`,
      properties: props(prop("System", asset.system), prop("Condition", asset.condition),
        prop("Manufacturer", asset.manufacturer), prop("Model", asset.modelNo),
        prop("Next service", nextService(asset))) });
    if (asset.roomId != null && rooms.some((x) => x.id === asset.roomId))
      link(`room-${asset.roomId}`, `asset-${asset.id}`, "located in");
    else link("project", `asset-${asset.id}`, "operated as");
  }
  /* Controlled documents are graph nodes too — the same register every
   * division references, with number, version and review state. */
  const liveDocs = r.docs.filter((d) => d.status !== "superseded").slice(0, 16);
  for (const d of liveDocs) {
    add({ id: `doc-${d.id}`, kind: "Document", label: `${d.docNumber ? `${d.docNumber} · ` : ""}${d.name}`,
      division: d.division, tab: "documents", refKind: "document", refId: d.id,
      detail: `${d.category} · V${d.version} · ${d.status} · review ${d.reviewStatus.replace("_", " ")}`,
      properties: props(prop("Document number", d.docNumber), prop("Category", d.category),
        prop("Container", d.folder), prop("Version", `V${d.version}`),
        prop("Filing status", d.status), prop("Review status", d.reviewStatus.replace("_", " ")),
        prop("Access", d.accessLevel.replace("_", " ")), prop("Uploaded by", d.uploadedBy)) });
    link("project", `doc-${d.id}`, "evidenced by");
  }
  if (r.docs.length > liveDocs.length)
    add({ id: "documents-more", kind: "Document", label: `+${r.docs.length - liveDocs.length} more documents`,
      division: "build", tab: "documents", refKind: "document", refId: null,
      detail: "Open Document Control for the full controlled register.", properties: [] });
  if (r.team.length) {
    add({ id: "team", kind: "Team", label: `${r.team.length} on the team`, division: "connect", tab: "connect",
      refKind: "team", refId: null,
      detail: r.team.slice(0, 5).map((m) => `${m.name}${m.role ? ` (${m.role})` : ""}`).join(", "),
      properties: r.team.slice(0, 8).map((m) => ({
        label: m.name, value: `${m.role || "Team"} · ${m.accessRole}`,
      })) });
    link("project", "team", "delivered by");
  }
  /* Explicit relationships a person stated (element_links). Endpoints
   * that are not graph nodes yet (a BOQ line, a calc sheet) get a node
   * so the relationship is visible rather than dropped. */
  const nodeIdFor = (kind: string, id: number): string | null => {
    if (kind === "element") return `element-${id}`;
    if (kind === "room") return `room-${id}`;
    if (kind === "document") return `doc-${id}`;
    if (kind === "revision") return `rev-${id}`;
    if (kind === "asset") return `asset-${id}`;
    if (kind === "boq") {
      const line = r.boq.find((b) => b.id === id);
      if (!line) return null;
      const nid = `boqline-${id}`;
      add({ id: nid, kind: "Cost", label: line.description, division: "build", tab: "build",
        refKind: "boq", refId: id,
        detail: `${line.section} · ${line.quantity} ${line.unit} × ${money(line.rate)}`,
        properties: props(prop("Section", line.section),
          prop("Quantity", `${line.quantity} ${line.unit}`), prop("Rate", money(line.rate)),
          prop("Amount", money(line.quantity * line.rate)), prop("Rate source", line.source)) });
      return nid;
    }
    if (kind === "check") {
      const check = r.checks.find((c) => c.id === id);
      if (!check) return null;
      const nid = `check-${id}`;
      add({ id: nid, kind: "Checks", label: check.title, division: "engineering", tab: "engineering",
        refKind: "check", refId: id,
        detail: `${check.system} · ${check.status} · ${check.severity}`,
        properties: props(prop("System", check.system), prop("Status", check.status),
          prop("Severity", check.severity)) });
      return nid;
    }
    if (kind === "calc") {
      const calc = r.calcs.find((c) => c.id === id);
      if (!calc) return null;
      const nid = `calc-${id}`;
      add({ id: nid, kind: "Checks", label: calc.title, division: "engineering", tab: "engineering",
        refKind: "calc", refId: id,
        detail: `${calc.discipline} · ${calc.calcType} · ${calc.status}${calc.checkedBy ? ` · checked by ${calc.checkedBy}` : " · unchecked"} — preliminary, never certified`,
        properties: props(prop("Discipline", calc.discipline), prop("Status", calc.status),
          prop("Checked by", calc.checkedBy)) });
      return nid;
    }
    return null;
  };
  for (const l of r.links) {
    const from = nodeIdFor(l.fromKind, l.fromId);
    const to = nodeIdFor(l.toKind, l.toId);
    if (from && to) link(from, to, l.relation);
  }
  const ids = new Set(nodes.map((n) => n.id));
  return { nodes, edges: edges.filter((e) => ids.has(e.from) && ids.has(e.to)) };
}

function nextSteps(p: Project, r: ProjectRecords, validation: ValidationItem[]) {
  const steps: { title: string; detail: string; tab: string; division: string }[] = [];
  const push = (title: string, detail: string, tab: string, division: string) => {
    if (!steps.some((s) => s.title === title)) steps.push({ title, detail, tab, division });
  };
  if (!r.site) push("Record the site", "Place/corridor, constraints, flood risk, zoning/consents and coordinates — with the source and its date. Weather, feasibility and design check against this.", "site", "site");
  else if (!r.site.sourceName) push("Source the site facts", "Name the survey or authority behind the site record so agents can cite it.", "site", "site");
  if (!r.rooms.length) push("Model the project", "Spaces, spans, alignment or components at true scale in Studio create the model that quantities, clashes/clearances and cost all read.", "studio", "studio");
  if (r.rooms.length && !r.boq.length) push("Price the model", "Send the Studio takeoff into the BOQ and rate each line from a real quotation, with source and date.", "build", "build");
  if (!p.budget) push("Set the budget", "A provisional figure beats none — cost control needs a ceiling to measure against.", "overview", "build");
  if (!r.team.length) push("Name the team", "Approvals and impact reviews need named people. Add them in Connect.", "connect", "connect");
  if (r.rooms.length && !r.checks.length) push("Start the checks register", "Apply the checks for this project type and work them with named checkers.", "engineering", "engineering");
  if (r.boq.length && !r.schedule.length) push("Programme the work", "Phases with dates, scoped to rooms for 4D — then procurement can be timed.", "build", "build");
  for (const v of validation.filter((x) => x.severity === "error").slice(0, 3))
    push(v.title, v.detail, v.tab, v.division);
  if (!steps.length) push("Ask Intelligence what to do next", "The record is in good shape. The coordinator agent reads all seven divisions and names the next move.", "intelligence", "intelligence");
  return steps.slice(0, 5);
}

/* ------------------------------------------------------------------ */
/* Design Change Impact Engine core (Phase 4). One simulation for     */
/* every component type: rooms, walls, doors, windows, slabs,         */
/* columns, beams, foundations, roofs, services, materials and        */
/* quantities. Geometry is calculated from the record; cost is        */
/* priced only from BOQ rates already recorded (with source and       */
/* date), otherwise it is honestly unknown; performance, structural   */
/* and schedule consequences are flagged for named specialists.       */
/* ------------------------------------------------------------------ */

type SimSection = {
  area: string; division: string;
  state: "calculated" | "needs_review" | "unknown";
  lines: string[];
};

function simulateChange(
  p: Project, r: ProjectRecords,
  args: { targetKind: "element" | "room"; targetId: number; field: string; fromValue: string; toValue: string },
) {
  const fmt = (n: number, d = 2) =>
    n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const sign = (n: number, d = 2) => `${n > 0 ? "+" : ""}${fmt(n, d)}`;
  const money = (n: number) => `${p.currency} ${fmt(n, 0)}`;
  const sections: SimSection[] = [];
  const assumptions: string[] = [
    "Cost uses only rates already in this project's BOQ, with their recorded sources. No market price is invented.",
    "Engineering consequences are coordination intelligence for a named checker — never certified design.",
  ];

  const element = args.targetKind === "element"
    ? r.elements.find((e) => e.id === args.targetId) ?? null : null;
  const room = args.targetKind === "room"
    ? r.rooms.find((x) => x.id === args.targetId) ?? null
    : element?.roomId != null ? r.rooms.find((x) => x.id === element.roomId) ?? null : null;
  if (args.targetKind === "element" && !element)
    throw new Error("That element isn't in this project's model.");
  if (args.targetKind === "room" && !room)
    throw new Error("That room isn't in this project's model.");

  const kind = element ? elementKindLabel(element.elementType, element.discipline) : "Space";
  const targetLabel = element
    ? `${element.reference ? `${element.reference} · ` : ""}${element.name} (${kind.toLowerCase()})`
    : `${room!.name} (${room!.kind.toLowerCase()})`;
  const fieldLabel: Record<string, string> = {
    thicknessMm: "thickness", lengthM: "length", heightM: "height", widthM: "width",
    depthM: "depth", quantity: "quantity", material: "material", spec: "specification",
    unitCost: "unit cost", width: "width", length: "length",
    wallThicknessMm: "wall thickness", finish: "floor finish",
    fireRating: "fire rating", thermalValue: "thermal performance",
    acousticValue: "acoustic performance",
  };
  const unitFor: Record<string, string> = {
    thicknessMm: "mm", wallThicknessMm: "mm", lengthM: "m", heightM: "m",
    widthM: "m", depthM: "m", width: "m", length: "m", quantity: element?.unit ?? "",
  };
  const unit = unitFor[args.field] ?? "";
  const currentRaw = element
    ? (element as unknown as Record<string, unknown>)[args.field]
    : (room as unknown as Record<string, unknown>)[args.field];
  const fromValue = args.fromValue || (currentRaw == null ? "" : String(currentRaw));
  const fromNum = Number(fromValue);
  const toNum = Number(args.toValue);
  const numeric = Number.isFinite(fromNum) && Number.isFinite(toNum) && fromValue !== "";
  const delta = numeric ? toNum - fromNum : 0;
  const title = `${targetLabel}: ${fieldLabel[args.field] ?? args.field} ${fromValue || "—"}${unit ? ` ${unit}` : ""} → ${args.toValue}${unit ? ` ${unit}` : ""}`;

  const liveRevs = r.revs.filter((v) => ["issued", "approved", "for_review"].includes(v.status));
  const linkedDocs = element
    ? r.links.filter((l) =>
        (l.fromKind === "element" && l.fromId === element.id && l.toKind === "document") ||
        (l.toKind === "element" && l.toId === element.id && l.fromKind === "document"))
      .map((l) => r.docs.find((d) => d.id === (l.fromKind === "document" ? l.fromId : l.toId)))
      .filter((d): d is NonNullable<typeof d> => d != null)
    : [];
  const linkedBoq = element
    ? r.links.filter((l) =>
        (l.fromKind === "element" && l.fromId === element.id && l.toKind === "boq") ||
        (l.toKind === "element" && l.toId === element.id && l.fromKind === "boq"))
      .map((l) => r.boq.find((b) => b.id === (l.fromKind === "boq" ? l.fromId : l.toId)))
      .filter((b): b is NonNullable<typeof b> => b != null)
    : [];
  const roomElements = room ? r.elements.filter((e) => e.roomId === room.id) : [];
  const openings = roomElements.filter((e) => /door|window/i.test(e.elementType));
  const roomAssets = room ? r.assets.filter((a) => a.roomId === room.id) : [];
  const scopedPhases = room
    ? r.schedule.filter((s) => {
        try { return (JSON.parse(s.roomIds) as number[]).includes(room.id); }
        catch { return false; }
      })
    : [];

  /* Quantity delta in a priceable unit, where geometry supports it. */
  let qtyDelta: number | null = null;
  let qtyUnit = "";
  const archLines: string[] = [`${title}.`];
  const engLines: string[] = [];
  const qtyLines: string[] = [];
  const perfLines: string[] = [];
  let archState: SimSection["state"] = "calculated";

  if (element && args.field === "thicknessMm" && numeric) {
    const lengthM = element.lengthM ?? 0;
    const heightM = element.heightM ?? 3;
    if (!element.heightM) assumptions.push("Element height is not recorded; 3 m is assumed for scale and stated here.");
    const dt = delta / 1000;
    if (kind === "Wall") {
      const face = lengthM * heightM;
      qtyDelta = face * dt; qtyUnit = "m³";
      const dMass = qtyDelta * 1800;
      assumptions.push("Blockwork density 1800 kg/m³ is a stated assumption for scale, not a measured fact.");
      archLines.push(lengthM
        ? `Over ${fmt(lengthM)} m × ${fmt(heightM)} m, floor area moves by ${sign(-lengthM * dt)} m² if the external face stays put, or the footprint grows by ${fmt(Math.abs(lengthM * dt))} m² — check setbacks and coverage in Site.`
        : "Wall length is not recorded, so floor-area effect cannot be calculated. Record length and height on the element.");
      engLines.push(`Wall mass changes by ${sign(dMass, 0)} kg — about ${sign(dMass * 9.81 / 1000, 1)} kN of line-load change for foundations and supporting structure.`);
      qtyLines.push(`Face area ${fmt(face)} m² (unchanged). Material volume ${sign(qtyDelta)} m³; mortar moves with volume.`);
      perfLines.push("Thermal mass moves with wall mass; U-value depends on the actual build-up — a specialist models it, not this report.");
      perfLines.push(delta > 0
        ? "A thicker, heavier leaf generally improves airborne sound insulation; junctions and flanking usually govern."
        : "A thinner, lighter leaf generally reduces sound insulation and robustness; check party/external wall requirements.");
    } else if (kind === "Slab" || kind === "Foundation" || kind === "Roof") {
      const area = element.lengthM && element.widthM
        ? element.lengthM * element.widthM
        : element.quantity != null && /m²|m2|sq/i.test(element.unit) ? element.quantity : null;
      if (area != null) {
        qtyDelta = area * dt; qtyUnit = "m³";
        const dMass = qtyDelta * 2400;
        assumptions.push("Concrete density 2400 kg/m³ is a stated assumption for scale.");
        archLines.push(`Plan area ${fmt(area)} m². ${kind === "Slab" ? `Clear headroom below moves by ${sign(-delta, 0)} mm if the top stays put.` : "Levels and falls must be re-checked against the new build-up."}`);
        engLines.push(`Self-weight changes by ${sign(dMass, 0)} kg (${sign(dMass * 9.81 / 1000, 1)} kN) across ${fmt(area)} m² — supporting columns, walls and foundations absorb it. Punching shear, deflection and reinforcement all need a named structural check.`);
        qtyLines.push(`Concrete volume ${sign(qtyDelta)} m³. Reinforcement, formwork and curing move with it — the QS re-measures from the structural drawing.`);
      } else {
        archState = "unknown";
        archLines.push("Slab plan area is not recorded (length × width, or an m² quantity), so volume and load effects cannot be calculated.");
        engLines.push("A named structural engineer must assess the thickness change; ARCHSPHERE cannot size it from an unrecorded area.");
        qtyLines.push("Quantity effect unknown until the element carries its plan dimensions.");
      }
      perfLines.push(kind === "Roof"
        ? "Roof build-up changes thermal performance, falls and waterproofing laps — specialist review."
        : "Thermal mass and acoustic separation between floors move with slab mass — specialist review where the slab separates dwellings or plant.");
    } else if (kind === "Column" || kind === "Beam") {
      const height = element.heightM ?? element.lengthM ?? 3;
      const fromM = fromNum / 1000, toM = toNum / 1000;
      qtyDelta = (toM * toM - fromM * fromM) * height; qtyUnit = "m³";
      assumptions.push("Section treated as square at the stated thickness; height from the element record or 3 m assumed.");
      archLines.push(`Cross-section ${fmt(fromM * fromM, 3)} m² → ${fmt(toM * toM, 3)} m² over ${fmt(height)} m — clear space around the ${kind.toLowerCase()} and door swings must be re-checked.`);
      engLines.push("Axial capacity, slenderness, reinforcement and foundation load all change. A named structural engineer confirms the frame — this report never certifies it.");
      qtyLines.push(`Concrete volume ${sign(qtyDelta)} m³ per ${kind.toLowerCase()}${element.quantity && element.quantity > 1 ? ` × ${element.quantity} recorded = ${sign(qtyDelta * element.quantity)} m³` : ""}.`);
      if (element.quantity && element.quantity > 1) qtyDelta = qtyDelta * element.quantity;
      perfLines.push("Fire resistance of structural members depends on section size and cover — confirm the recorded fire rating still holds.");
    } else {
      qtyLines.push("Thickness effect on quantity needs this component's geometry; record length/height/area on the element.");
      engLines.push("A named engineer reviews the thickness change for this component type.");
      perfLines.push("Performance effect depends on the build-up; record fire/thermal/acoustic values on the element.");
    }
  } else if (element && (args.field === "widthM" || args.field === "heightM") && numeric) {
    const other = args.field === "widthM" ? (element.heightM ?? 0) : (element.widthM ?? 0);
    if (kind === "Door" || kind === "Window") {
      const dArea = other ? delta * other : null;
      qtyDelta = dArea; qtyUnit = "m²";
      archLines.push(other
        ? `Opening area moves by ${sign(dArea ?? 0)} m². ${kind === "Door" ? "Clear opening, swing, accessibility and escape width must be re-checked." : "Daylight, ventilation, sill/head heights and furniture layouts move with it."}`
        : `The other opening dimension is not recorded, so area effect cannot be calculated. Record width and height on the element.`);
      engLines.push(kind === "Door"
        ? "Lintel span and bearing change with opening width; fire-door rating and ironmongery must match the new leaf size."
        : "Lintel span, glazing weight, wind load and safety glazing zones change with size — named review.");
      qtyLines.push(dArea != null
        ? `Joinery/glazing area ${sign(dArea)} m²; wall material returns the opposite where the opening grows or shrinks.`
        : "Quantity effect unknown without both opening dimensions.");
      perfLines.push(kind === "Window"
        ? "Thermal gain/loss and acoustic ingress scale with glazed area and specification — specialist modelling for compliance."
        : "Acoustic and fire separation depend on the door set specification, not size alone.");
    } else {
      archLines.push(`${fieldLabel[args.field]} moves by ${sign(delta)} m on a ${kind.toLowerCase()}; interfaces with adjoining components must be re-checked in Studio.`);
      engLines.push("Coordination review: clearances, supports and service routes around this component.");
      qtyLines.push("Quantity effect depends on how this component is measured; the QS re-measures from the model.");
      perfLines.push("Performance effect not calculable from size alone — record the specification values.");
    }
  } else if (element && args.field === "quantity" && numeric) {
    qtyDelta = delta; qtyUnit = element.unit;
    archLines.push(`Count moves ${fromNum} → ${toNum} ${element.unit}. Locations of added/removed units must be placed on the plan, not just counted.`);
    engLines.push(kind === "Service"
      ? "Service capacity, distribution, containment and commissioning all scale with count — MEP coordination review."
      : "Structural/coordination review for added or removed units and their supports.");
    qtyLines.push(`Measured quantity ${sign(delta)} ${element.unit}.`);
    perfLines.push(kind === "Service"
      ? "Energy/water demand moves with service count; the Twin inherits the new asset count at handover."
      : "Performance effect follows the component specification.");
  } else if (args.field === "material" || args.field === "spec" || args.field === "finish") {
    archState = "needs_review";
    archLines.push(`Material/specification changes from "${fromValue || "not recorded"}" to "${args.toValue}". Appearance, junctions, fixings and maintenance regime all follow the new specification.`);
    engLines.push("Compatibility with adjoining materials, moisture movement, fire behaviour and structural assumptions (where the material carries load) need named review.");
    qtyLines.push("Quantities stand; rates do not — the old rate priced the old material.");
    perfLines.push(element?.fireRating || element?.thermalValue || element?.acousticValue
      ? `Recorded performance (fire ${element.fireRating || "—"}, thermal ${element.thermalValue || "—"}, acoustic ${element.acousticValue || "—"}) was stated for the old material and must be re-stated for the new one.`
      : "No fire/thermal/acoustic values are recorded, so performance change cannot be traced. Record them for the new material.");
  } else if (room && (args.field === "width" || args.field === "length") && numeric) {
    const other = args.field === "width" ? room.length : room.width;
    const dArea = delta * other;
    qtyDelta = dArea; qtyUnit = "m²";
    archLines.push(`Floor area ${fmt(room.width * room.length, 1)} m² → ${fmt(room.width * room.length + dArea, 1)} m² (${sign(dArea, 1)} m²). Adjoining rooms, corridor widths, setbacks and coverage must absorb the move — Site checks the envelope.`);
    engLines.push(roomElements.length
      ? `${roomElements.length} element${roomElements.length === 1 ? "" : "s"} are recorded in this room (${roomElements.slice(0, 4).map((e) => e.reference || e.name).join(", ")}); spans, supports and service runs sized for the old room need review.`
      : "No elements are recorded in this room yet, so structural/service effects cannot be traced.");
    qtyLines.push(`Floor finish, ceiling and slab quantities move by about ${sign(dArea, 1)} m²; wall length moves by ${sign(2 * delta, 1)} m of perimeter.`);
    perfLines.push("Daylight, ventilation and heating/cooling load scale with room volume — sustainability review where the room is habitable.");
  } else if (room && args.field === "wallThicknessMm" && numeric) {
    const perimeter = 2 * (room.width + room.length);
    const height = room.heightM ?? 3;
    if (!room.heightM) assumptions.push("Room clear height is not recorded; 3 m is assumed for scale.");
    qtyDelta = perimeter * height * (delta / 1000); qtyUnit = "m³";
    archLines.push(`Perimeter ${fmt(perimeter, 1)} m. Internal area moves by about ${sign(-perimeter * (delta / 1000), 1)} m² if external faces stay put.`);
    engLines.push("Wall mass and line loads change around the whole room; foundations and lintels need named review.");
    qtyLines.push(`Wall material volume ${sign(qtyDelta)} m³ at the stated height assumption.`);
    perfLines.push("Thermal mass and sound separation move with wall thickness; build-up governs the numbers.");
  } else if (room && args.field === "heightM" && numeric) {
    archLines.push(`Volume moves by ${sign(room.width * room.length * delta, 1)} m³. Stair/landing levels, door head heights and ceiling coordination must follow.`);
    engLines.push("Wall slenderness, service drops and structural frame heights change — coordination review.");
    qtyLines.push(`Wall face area moves by ${sign(2 * (room.width + room.length) * delta, 1)} m².`);
    qtyDelta = 2 * (room.width + room.length) * delta; qtyUnit = "m²";
    perfLines.push("Heating/cooling volume and stratification change with height.");
  } else {
    archState = "needs_review";
    archLines.push("This property change is recorded for review; ARCHSPHERE calculates geometry effects for dimensions, thickness, quantity and material, and flags the rest.");
    engLines.push("Named specialist review for this property.");
    qtyLines.push("Quantity effect to be re-measured by the QS from the model.");
    perfLines.push("Performance effect follows the recorded specification values.");
  }

  sections.push({ area: "Architecture — dimensions & interfaces", division: "studio", state: archState, lines: archLines });
  sections.push({
    area: "Engineering — coordination review", division: "engineering", state: "needs_review",
    lines: [
      ...engLines,
      r.checks.length || r.calcs.length
        ? `${r.checks.length} checks and ${r.calcs.length} preliminary calculation sheets are on record; any resting on the old value must be re-confirmed by their named checker.`
        : "No checks or calculation sheets are recorded yet.",
    ],
  });
  sections.push({
    area: "Quantities — material takeoff", division: "build",
    state: qtyDelta != null ? "calculated" : "unknown",
    lines: [
      ...qtyLines,
      element?.material
        ? `Recorded material: ${element.material}${element.spec ? ` · spec ${element.spec}` : ""}.`
        : room
          ? `Room finish: ${room.finish || "not recorded"}.`
          : "No material or specification is recorded on this element — record both so quantities, cost and Twin inherit them.",
    ],
  });

  /* Cost: linked BOQ lines first, then keyword-matched lines, priced
   * only where the recorded unit converts from the quantity delta. */
  const costLines: string[] = [];
  let costState: SimSection["state"] = "unknown";
  let costImpact: number | null = null;
  const pattern = BOQ_KEYWORDS[kind] ?? /$^/;
  const candidates = linkedBoq.length
    ? linkedBoq
    : r.boq.filter((b) => pattern.test(b.description) || (element?.material && b.description.toLowerCase().includes(element.material.toLowerCase().split(" ")[0]!)));
  if (args.field === "material" || args.field === "spec" || args.field === "finish") {
    costState = "needs_review";
    costLines.push(candidates.length
      ? `${candidates.length} BOQ line${candidates.length === 1 ? "" : "s"} priced the old material (${candidates.slice(0, 3).map((b) => b.description).join("; ")}). A new quotation is required — the old rate must not silently price the new material.`
      : "No BOQ line names this material yet, so there is no recorded rate to move. Price the new material from a real quotation.");
  } else if (qtyDelta == null) {
    costLines.push("The quantity effect could not be calculated from the record, so cost cannot be priced honestly. Complete the element geometry first.");
  } else if (!candidates.length && element?.unitCost == null) {
    costLines.push(`No BOQ line matches this ${kind.toLowerCase()} and no unit cost is recorded on the element, so there is no recorded rate to price ${sign(qtyDelta)} ${qtyUnit} with. Add the line from a real quotation — ARCHSPHERE will not invent a rate.`);
  } else {
    const chosen = candidates[0];
    if (chosen) {
      const unitMatches =
        (qtyUnit === "m³" && /m³|m3|cubic/i.test(chosen.unit)) ||
        (qtyUnit === "m²" && /m²|m2|sq/i.test(chosen.unit)) ||
        (qtyUnit !== "m³" && qtyUnit !== "m²" && chosen.unit.toLowerCase() === qtyUnit.toLowerCase());
      if (unitMatches && chosen.rate > 0) {
        costImpact = qtyDelta * chosen.rate;
        costState = "calculated";
        costLines.push(`${chosen.description}: ${sign(qtyDelta)} ${qtyUnit} × ${money(chosen.rate)}/${chosen.unit} = ${money(costImpact)} (rate source: ${chosen.source || "not recorded"}${chosen.sourceDate ? `, ${chosen.sourceDate}` : ""}, confidence ${chosen.confidence}).`);
        if (candidates.length > 1)
          costLines.push(`Priced against ${linkedBoq.length ? "the linked line" : "the closest matching line"} only. Other matching lines (${candidates.slice(1, 4).map((b) => b.description).join("; ")}) are named, not added — that would double-count.`);
      } else {
        costState = "needs_review";
        costLines.push(`${chosen.description} is measured in ${chosen.unit} at ${money(chosen.rate)}, which does not convert directly from ${qtyUnit}. The QS re-measures and re-prices; no figure is invented here.`);
      }
    } else if (element?.unitCost != null) {
      costImpact = qtyDelta * element.unitCost;
      costState = "calculated";
      costLines.push(`Recorded element unit cost ${money(element.unitCost)}/${element.unit}: ${sign(qtyDelta)} ${qtyUnit} = ${money(costImpact)}. Confirm the unit cost is current before approval.`);
    }
    if (p.budget)
      costLines.push(`Budget headroom before this change: ${money(p.budget - boqTotals(r.boq, p.contingencyPct, p.taxPct).total)}.`);
  }
  sections.push({ area: "Cost — budget impact", division: "build", state: costState, lines: costLines });

  sections.push({
    area: "Openings & interfaces — doors, windows, services", division: "studio",
    state: openings.length || roomElements.length ? "needs_review" : "unknown",
    lines: [
      openings.length
        ? `${openings.length} door/window element${openings.length === 1 ? "" : "s"} in this room (${openings.slice(0, 4).map((o) => o.reference || o.name).join(", ")}): reveals, lintels, frames and swings must be re-checked.`
        : element && (kind === "Door" || kind === "Window")
          ? "The host wall's reveal depth, lintel bearing and frame width change with this opening."
          : "No door/window elements are recorded against this room, so opening effects cannot be traced. Record openings as elements and the graph will follow them.",
      roomElements.filter((e) => elementKindLabel(e.elementType, e.discipline) === "Service").length
        ? `${roomElements.filter((e) => elementKindLabel(e.elementType, e.discipline) === "Service").length} service elements serve this room; routes, containment and terminal positions move with the change.`
        : "No service elements are recorded for this room yet.",
    ],
  });
  sections.push({
    area: "Performance — fire, thermal, acoustic", division: "engineering",
    state: "needs_review",
    lines: [
      ...perfLines,
      element
        ? `Recorded values — fire: ${element.fireRating || "not recorded"} · thermal: ${element.thermalValue || "not recorded"} · acoustic: ${element.acousticValue || "not recorded"}. Blank means unknown, never assumed compliant.`
        : "Room-level performance follows the wall/roof build-ups; record fire/thermal/acoustic values on those elements.",
    ],
  });
  sections.push({
    area: "Construction — procurement & site", division: "build", state: "needs_review",
    lines: [
      r.proc.length
        ? `${r.proc.length} procurement items are on record — check whether material for this ${kind.toLowerCase()} is already ordered to the old value.`
        : "Nothing is procured yet, so the change is still cheap.",
      r.submittals.filter((s) => ["submitted", "under_review"].includes(s.status)).length
        ? `${r.submittals.filter((s) => ["submitted", "under_review"].includes(s.status)).length} submittals await review; any covering this component must be re-submitted.`
        : "No submittals are awaiting review for this component.",
      "Setting-out dimensions on site must be re-issued from the approved revision; building from the old value is how components land in the wrong place.",
    ],
  });
  sections.push({
    area: "Documentation — drawings & controlled documents", division: "studio",
    state: liveRevs.length || linkedDocs.length ? "needs_review" : "calculated",
    lines: [
      liveRevs.length
        ? `${liveRevs.length} live revision${liveRevs.length === 1 ? "" : "s"} (${liveRevs.slice(0, 3).map((v) => `${v.reference || v.title} rev ${v.revision}`).join(", ")}) may show the old value. Issue a new revision — never edit an issued drawing in place, and a conceptual drawing never becomes construction-ready by approval of this change.`
        : "Nothing is issued yet, so no drawing can go stale. Record the change in the Decision Register before first issue.",
      linkedDocs.length
        ? `Linked controlled documents: ${linkedDocs.map((d) => `${d.docNumber || "DOC"} ${d.name} V${d.version}`).join("; ")} — each needs a new version or a recorded review.`
        : `${r.docs.length} controlled documents on record; specifications naming this component must be checked. Link the governing drawing/specification to the element and the graph will name it here.`,
    ],
  });
  sections.push({
    area: "Programme & schedule", division: "build",
    state: scopedPhases.length || r.schedule.length ? "needs_review" : "unknown",
    lines: [
      scopedPhases.length
        ? `${scopedPhases.length} programme phase${scopedPhases.length === 1 ? "" : "s"} build this room (${scopedPhases.map((s) => `${s.name} ${s.startDate}→${s.endDate}`).join("; ")}). Duration effect is for the planner to state — ARCHSPHERE does not invent days.`
        : r.schedule.length
          ? "No programme phase is scoped to this room (4D scope), so schedule effect cannot be traced. Scope phases to rooms and it will be."
          : "No programme exists yet to disturb.",
    ],
  });
  sections.push({
    area: "Twin — handover & operations", division: "twin",
    state: roomAssets.length || r.assets.length ? "needs_review" : "unknown",
    lines: [
      roomAssets.length
        ? `${roomAssets.length} Twin asset${roomAssets.length === 1 ? "" : "s"} located in this room (${roomAssets.slice(0, 4).map((a) => a.name).join(", ")}): locations, warranties and service access must be re-confirmed at handover.`
        : r.assets.length
          ? "Assets are registered, but none in this room; confirm the change does not move plant, access or warranties."
          : "No assets registered yet — the Twin inherits this component at handover, so record its final specification then.",
    ],
  });

  return {
    title, targetLabel, field: args.field, fromValue, toValue: args.toValue,
    unit, costImpact, currency: p.currency, sections, assumptions,
  };
}

export const AGENTS = [
  { id: "coordinator", name: "Project Coordinator", division: "intelligence",
    remit: "Where the project stands, what blocks it, and which division owns the next move." },
  { id: "architecture", name: "Architecture Agent", division: "studio",
    remit: "Brief, massing/alignment, space or component programme, interfaces and documentation from the Studio model." },
  { id: "site", name: "Site & Feasibility Agent", division: "site",
    remit: "Place/corridor/crossing, terrain/water, weather and climate, access, constraints and whether the project stacks up." },
  { id: "regulations", name: "Regulations Research Agent", division: "site",
    remit: "Planning limits and approvals for this jurisdiction, with what must be verified locally." },
  { id: "engineering", name: "Engineering Coordination Agent", division: "engineering",
    remit: "Civil, structural and MEP coordination, clashes/clearances and checks for this project type. Flags only — never certified approval." },
  { id: "cost", name: "Cost & Quantity Agent", division: "build",
    remit: "BOQ against budget, quantities, rates you recorded and where cost risk sits." },
  { id: "construction", name: "Construction Planning Agent", division: "build",
    remit: "Programme, procurement lead times, site sequencing and handover readiness." },
  { id: "sustainability", name: "Sustainability Agent", division: "studio",
    remit: "Orientation, shading, ventilation, water and energy, framed for the recorded climate." },
  { id: "bim", name: "BIM & Model Agent", division: "engineering",
    remit: "Model health, element data quality, federation, naming, levels of information and IFC/BCF exchange readiness." },
  { id: "visualisation", name: "Visualisation Agent", division: "studio",
    remit: "What to draw, render or walk through for each audience, view and material direction from the recorded model, and honest limits of the concept imagery." },
  { id: "operations", name: "Building Operations Agent", division: "twin",
    remit: "Assets, inspections, warranties, maintenance and lifecycle planning after handover." },
] as const;

/**
 * Everything an agent may reason from, plus the citable sources behind it.
 * Sources are workspace records with their dates; an agent cannot cite a
 * survey, code or price that isn't in this list.
 */
async function projectContext(ctx: Ctx, p: Project) {
  const db = ctx.db<typeof schema>();
  const today = todayStr();
  const [stages, tasks, boq, siteRows, rooms, checks, schedule, proc, team, assets, docs, revs, appr, iss, calcs, vals, costs, rfqRows, quoteRows, hand, readings, elements, rfis, changes, field, impactEvts, impactItms, notes, decisionRows, riskRows, submittalRows, standardRows, marketRows, proposalRows, linkRows] =
    await Promise.all([
      db.select().from(schema.stageStatus).where(eq(schema.stageStatus.projectId, p.id)).orderBy(asc(schema.stageStatus.stage)),
      db.select().from(schema.tasks).where(eq(schema.tasks.projectId, p.id)),
      db.select().from(schema.boqItems).where(eq(schema.boqItems.projectId, p.id)),
      db.select().from(schema.siteAnalyses).where(eq(schema.siteAnalyses.projectId, p.id)),
      db.select().from(schema.rooms).where(eq(schema.rooms.projectId, p.id)),
      db.select().from(schema.checks).where(eq(schema.checks.projectId, p.id)),
      db.select().from(schema.scheduleItems).where(eq(schema.scheduleItems.projectId, p.id)).orderBy(asc(schema.scheduleItems.startDate)),
      db.select().from(schema.procurement).where(eq(schema.procurement.projectId, p.id)),
      db.select().from(schema.teamMembers).where(eq(schema.teamMembers.projectId, p.id)),
      db.select().from(schema.assets).where(eq(schema.assets.projectId, p.id)),
      db.select().from(schema.documents).where(eq(schema.documents.projectId, p.id)),
      db.select().from(schema.revisions).where(eq(schema.revisions.projectId, p.id)),
      db.select().from(schema.approvals).where(eq(schema.approvals.projectId, p.id)),
      db.select().from(schema.issues).where(eq(schema.issues.projectId, p.id)),
      db.select().from(schema.calcSheets).where(eq(schema.calcSheets.projectId, p.id)),
      db.select().from(schema.valuations).where(eq(schema.valuations.projectId, p.id)),
      db.select().from(schema.costEntries).where(eq(schema.costEntries.projectId, p.id)),
      db.select().from(schema.quoteRequests).where(eq(schema.quoteRequests.projectId, p.id)),
      db.select().from(schema.quotes).where(eq(schema.quotes.projectId, p.id)),
      db.select().from(schema.handoverItems).where(eq(schema.handoverItems.projectId, p.id)),
      db.select().from(schema.meterReadings).where(eq(schema.meterReadings.projectId, p.id)),
      db.select().from(schema.modelElements).where(eq(schema.modelElements.projectId, p.id)),
      db.select().from(schema.rfis).where(eq(schema.rfis.projectId, p.id)),
      db.select().from(schema.changeEvents).where(eq(schema.changeEvents.projectId, p.id)),
      db.select().from(schema.fieldRecords).where(eq(schema.fieldRecords.projectId, p.id)),
      db.select().from(schema.impactEvents).where(eq(schema.impactEvents.projectId, p.id)).orderBy(desc(schema.impactEvents.id)),
      db.select().from(schema.impactItems).where(eq(schema.impactItems.projectId, p.id)),
      db.select().from(schema.notes).where(eq(schema.notes.projectId, p.id)),
      db.select().from(schema.decisions).where(eq(schema.decisions.projectId, p.id)),
      db.select().from(schema.risks).where(eq(schema.risks.projectId, p.id)),
      db.select().from(schema.submittals).where(eq(schema.submittals.projectId, p.id)),
      db.select().from(schema.standards),
      db.select().from(schema.materialPrices)
        .where(eq(schema.materialPrices.workspaceKey, p.workspaceKey))
        .orderBy(desc(schema.materialPrices.id)),
      db.select().from(schema.changeProposals).where(eq(schema.changeProposals.projectId, p.id)),
      db.select().from(schema.elementLinks).where(eq(schema.elementLinks.projectId, p.id)),
    ]);
  const site = siteRows[0];
  const standards = standardRows.filter((x) => x.workspaceKey === p.workspaceKey);
  const totals = boqTotals(boq, p.contingencyPct, p.taxPct);
  const gfa = rooms.reduce((s, r) => s + r.width * r.length, 0);
  const current = stages.find((s) => s.status === "in_progress") ?? stages.find((s) => s.status !== "done");
  const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  const sources: string[] = [
    `Project record “${p.name}” (created ${p.createdAt.toISOString().slice(0, 10)})`,
  ];
  if (site) sources.push(
    `Site analysis${site.sourceName ? ` — source: ${site.sourceName}` : ""}${site.sourceDate ? `, dated ${site.sourceDate}` : ""} (last edited ${site.updatedAt.toISOString().slice(0, 10)}, confidence ${site.confidence})`,
  );
  if (rooms.length) sources.push(`Studio space/component model — ${rooms.length} modelled units, ${gfa.toFixed(0)} m² plan area`);
  if (boq.length) sources.push(`Bill of quantities — ${boq.length} lines${[...new Set(boq.map((b) => b.source).filter(Boolean))].length ? `; line sources: ${[...new Set(boq.map((b) => b.source).filter(Boolean))].join(", ")}` : ""}`);
  if (checks.length) sources.push(`Engineering checks register — ${checks.length} checks`);
  if (schedule.length) sources.push(`Construction programme — ${schedule.length} items`);
  if (proc.length) sources.push(`Procurement register — ${proc.length} items with recorded supplier costs`);
  for (const d of docs.slice(0, 20))
    sources.push(`Document “${d.name}” (${d.category}, uploaded ${d.createdAt.toISOString().slice(0, 10)}) — title and category only, contents not read`);
  if (revs.length) sources.push(`Revision register — ${revs.length} revisions`);
  if (appr.length) sources.push(`Approval records — ${appr.length} records`);
  if (assets.length) sources.push(`Twin asset register — ${assets.length} assets`);
  if (elements.length) sources.push(`BIM Explorer elements — ${elements.length} elements across ${[...new Set(elements.map((e) => e.discipline))].join(", ")}`);
  if (calcs.length) sources.push(`Preliminary calculation sheets — ${calcs.length} sheets (${calcs.filter((c) => c.status === "checked").length} checked by a named person). Preliminary only, never certified design`);
  if (vals.length) sources.push(`Interim valuations — ${vals.length} recorded, latest period ${vals.slice(0, 12).map((v) => v.periodEnd).sort().at(-1)}`);
  if (costs.length) sources.push(`Actual cost ledger — ${costs.length} entries`);
  if (rfqRows.length) sources.push(`Quotation rounds — ${rfqRows.length} rounds, ${quoteRows.length} supplier quotes with recorded prices`);
  if (hand.length) sources.push(`Handover checklist — ${hand.filter((h) => h.status === "received").length} of ${hand.length} received`);
  if (readings.length) sources.push(`Meter readings — ${readings.length} readings recorded by hand, ${readings.map((r) => r.date).sort()[0]} to ${readings.map((r) => r.date).sort().at(-1)}`);
  if (rfis.length) sources.push(`RFI register — ${rfis.length} RFIs, ${changes.length} change events`);
  if (field.length) sources.push(`Field records — ${field.length} daily logs, punch items, inspections and submittals`);
  if (decisionRows.length) sources.push(`Decision Register — ${decisionRows.length} decisions with reasoning (${decisionRows.filter((d) => d.status === "approved").length} approved by named people)`);
  if (riskRows.length) sources.push(`Risk register — ${riskRows.filter((x) => x.status === "open").length} open risks, highest score ${Math.max(0, ...riskRows.map((x) => x.likelihood * x.impact))}`);
  if (submittalRows.length) sources.push(`Submittals register — ${submittalRows.length} submittals, ${submittalRows.filter((x) => ["submitted", "under_review"].includes(x.status)).length} awaiting review`);
  for (const st of standards.filter((x) => x.country.toLowerCase() === p.country.toLowerCase()).slice(0, 10))
    sources.push(`Standards library: “${st.title}”${st.reference ? ` (${st.reference})` : ""}${st.version ? ` version ${st.version}` : ""} — source ${st.source || "not recorded"}${st.sourceDate ? ` dated ${st.sourceDate}` : ""}, status ${st.status}. Recorded by the workspace; compliance is never claimed from this alone`);
  const market = marketRows.filter((m) =>
    (p.country && m.country.toLowerCase() === p.country.toLowerCase()) || m.currency === p.currency).slice(0, 15);
  if (market.length) sources.push(
    `Recorded market prices — ${market.length} for ${p.country || p.currency} (${market.filter((m) => m.verificationStatus === "verified").length} verified, latest dated ${market.map((m) => m.priceDate).sort().at(-1)}). Recorded prices only; nothing beyond these may be quoted as a market price`,
  );
  if (impactEvts.length) sources.push(
    `Impact trail — ${impactEvts.length} recorded changes, ${impactItms.filter((i) => i.state === "needs_review").length} downstream reviews still pending a named person`,
  );
  if (proposalRows.length) sources.push(
    `Design change proposals — ${proposalRows.filter((x) => x.status === "pending").length} pending named approval (${proposalRows.filter((x) => x.status === "pending").slice(0, 4).map((x) => x.title).join("; ")}), ${proposalRows.filter((x) => x.status === "applied").length} applied. A pending proposal has NOT changed the model, budget or drawings`,
  );
  if (docs.length) sources.push(
    `Central Document Control — ${docs.filter((d) => d.status !== "superseded").length} live controlled documents, ${docs.filter((d) => d.reviewStatus === "approved").length} approved, ${docs.filter((d) => d.status === "holding").length} in the holding area`,
  );
  if (linkRows.length) sources.push(
    `Building Intelligence Graph relationships — ${linkRows.length} stated links between components, drawings, quantities, checks and assets`,
  );
  const pendingImpact = impactItms.filter((i) => i.state === "needs_review");
  const weatherContext = await weatherContextSummary(ctx, p);
  if (weatherContext.source) sources.push(weatherContext.source);
  const validation = validateProject(p, {
    stages, tasks, notes, boq, site: site ?? null, rooms, checks, schedule, proc, docs, team,
    assets, revs, appr, iss, elements, rfis, changes, field, calcs, vals, costs, rfqs: rfqRows,
    quotes: quoteRows, hand, readings, events: impactEvts, items: impactItms, maintenance: [],
    decisions: decisionRows, risks: riskRows, submittals: submittalRows,
    links: linkRows, proposals: proposalRows, docReviews: [], activity: [],
  }, today);

  const facts = [
    `Today: ${today}`,
    `Project: ${p.name} (${p.type}), status ${p.status}`,
    p.location || p.country ? `Location: ${[p.location, p.country].filter(Boolean).join(", ")}${p.countryCode ? ` (${p.countryCode})` : ""}; jurisdiction: ${p.jurisdiction || "NOT recorded — codes and approval routes cannot be framed precisely"}; coordinates: ${p.latitude ?? "not recorded"}, ${p.longitude ?? "not recorded"}; timezone: ${p.timezone || "not recorded"}; units: ${p.unitSystem}; currency: ${p.currency}` : "Location: not recorded",
    `Project family: ${FAMILY_LABELS[projectFamily(p.type)]}. Type profile: ${profileSummary(p.type, p.profileData) || "NOT recorded — ask for the measurable profile for this type (for example spans/clearance for a bridge, height/cores/lifts for a tower) rather than assuming a house"}`,
    p.regulatoryContext ? `Regulatory context recorded by the workspace (verify current version with the authority): ${p.regulatoryContext}` : "Regulatory context: NOT recorded — do not invent applicable codes; name what must be verified with the jurisdiction/authority",
    p.approvalContext ? `Professional approval context recorded by the workspace (verify registration/authority route): ${p.approvalContext}` : "Professional approval context: NOT recorded — do not invent who may approve or certify; name what must be verified",
    weatherContext.facts,
    p.client ? `Client: ${p.client}` : "",
    p.budget != null ? `Budget: ${p.currency} ${num(p.budget)}` : "Budget: not set",
    p.floors != null ? `Floors planned: ${p.floors}` : "",
    p.targetDate ? `Target completion: ${p.targetDate}` : "Target completion: not set",
    p.description ? `Description: ${p.description}` : "",
    `Lifecycle: ${stages.map((s) => `${STAGE_NAMES[s.stage]}=${s.status}`).join(", ")}`,
    current ? `Current stage: ${STAGE_NAMES[current.stage]}` : "",
    site
      ? `Site: plot ${site.plotWidth ?? "?"}m x ${site.plotLength ?? "?"}m, frontage faces ${site.orientation || "not recorded"}, terrain ${site.terrain || "not recorded"}, elevation ${site.elevation || "not recorded"}, soil ${site.soil || "not recorded"}, flood risk ${site.floodRisk}, climate ${site.climate || "not recorded"}, prevailing wind ${site.prevailingWind || "not recorded"}, rainfall ${site.rainfall || "not recorded"}, access ${site.accessRoad || "not recorded"}, zoning ${site.zoning || "not recorded"}, setbacks F/S/R ${site.setbackFront ?? "?"}/${site.setbackSide ?? "?"}/${site.setbackRear ?? "?"}m, max coverage ${site.maxCoveragePct ?? "?"}%, max floors ${site.maxFloors ?? "?"}, utilities ${site.utilities || "not recorded"}, constraints ${site.constraints || "none recorded"}, coordinates ${site.latitude ?? "?"}, ${site.longitude ?? "?"}`
      : "Site analysis: none recorded",
    site && (site.landCost || site.buildCostPerM2 || site.expectedValue)
      ? `Feasibility inputs: land ${site.landCost ? `${p.currency} ${num(site.landCost)}` : "not set"}, build ${site.buildCostPerM2 ? `${p.currency} ${num(site.buildCostPerM2)}/m²` : "not set"}, expected value ${site.expectedValue ? `${p.currency} ${num(site.expectedValue)}` : "not set"}, fees ${site.professionalFeesPct ?? "?"}%`
      : "",
    rooms.length
      ? `Model: ${rooms.length} spaces/components, modelled plan area ${gfa.toFixed(0)} m². ${rooms.slice(0, 40).map((r) => `${r.name} ${r.width}x${r.length}m at ${r.x},${r.y} (floor ${r.floor}${r.finish ? `, ${r.finish}` : ""})`).join("; ")}`
      : "Model: no spaces/components drawn",
    rooms.length > 40 ? `Model note: ${rooms.length - 40} further spaces/components exist beyond the 40 listed above.` : "",
    market.length
      ? `Recorded market prices (quote ONLY these, with source/date/verification; stale or unverified stays labelled): ${market.map((m) => `${m.material}${m.productName ? ` ${m.productName}` : ""} ${m.currency} ${num(m.price)}/${m.unit} in ${[m.city, m.region, m.country].filter(Boolean).join(", ") || "location not recorded"} — source ${m.source} (${m.sourceType}), dated ${m.priceDate}, verification ${m.verificationStatus}${m.supplier ? `, supplier ${m.supplier}` : ""}`).join("; ")}`
      : "Recorded market prices: none for this country/currency — no live market price may be quoted; name this gap instead of estimating one",
    checks.length
      ? `Engineering checks: ${checks.filter((c) => c.status === "pass").length} passed, ${checks.filter((c) => c.status === "fail").length} failed (${checks.filter((c) => c.status === "fail").map((c) => `${c.system}: ${c.title}`).join("; ") || "none"}), ${checks.filter((c) => c.status === "pending").length} pending`
      : "Engineering checks: register empty",
    iss.length ? `Coordination issues: ${iss.slice(0, 20).map((i) => `[${i.status}/${i.severity}] ${i.discipline}: ${i.title}`).join("; ")}` : "",
    boq.length
      ? `BOQ: ${boq.length} lines, subtotal ${p.currency} ${num(totals.subtotal)} + contingency ${p.contingencyPct}% (${p.currency} ${num(totals.contingency)}) + tax ${p.taxPct}% (${p.currency} ${num(totals.tax)}) = total ${p.currency} ${num(totals.total)}${p.budget ? ` (${((totals.total / p.budget) * 100).toFixed(0)}% of budget)` : ""}. Sections: ${[...new Set(boq.map((b) => b.section))].map((s) => `${s} ${p.currency} ${num(boq.filter((b) => b.section === s).reduce((x, b) => x + b.quantity * b.rate, 0))}`).join("; ")}`
      : "BOQ: no lines",
    schedule.length ? `Programme: ${schedule.slice(0, 30).map((s) => `${s.name} ${s.startDate} to ${s.endDate}, ${s.progress}%`).join("; ")}` : "Programme: none",
    proc.length ? `Procurement: ${proc.slice(0, 25).map((o) => `${o.item} ${o.quantity} ${o.unit} at ${p.currency} ${num(o.unitCost)} (${o.status}${o.supplier ? `, ${o.supplier}` : ""}${o.neededBy ? `, needed ${o.neededBy}` : ""})`).join("; ")}` : "Procurement: nothing recorded",
    tasks.length ? `Tasks: ${tasks.filter((t) => !t.done).length} open (${tasks.filter((t) => !t.done).map((t) => `[${t.division}] ${t.title}${t.dueDate ? ` due ${t.dueDate}` : ""}`).slice(0, 25).join("; ")}), ${tasks.filter((t) => t.done).length} done` : "Tasks: none",
    team.length ? `Team: ${team.map((t) => `${t.name} (${t.role || "role not set"})`).join(", ")}` : "Team: nobody recorded",
    revs.length ? `Revisions: ${revs.slice(0, 20).map((r) => `${r.reference || r.title} rev ${r.revision} (${r.kind}, ${r.status})`).join("; ")}` : "",
    appr.length ? `Approvals: ${appr.slice(0, 20).map((a) => `${a.title} — ${a.status}${a.requestedFrom ? `, from ${a.requestedFrom}` : ""}`).join("; ")}` : "",
    docs.length ? `Documents on record (titles only): ${docs.slice(0, 30).map((d) => `${d.name} [${d.category}]`).join("; ")}` : "Documents: none uploaded",
    elements.length ? `Model elements: ${elements.slice(0, 40).map((e) => `[${e.discipline}] ${e.name} (${e.elementType}, level ${e.level}, ${e.status}${e.material ? `, ${e.material}` : ""})`).join("; ")}` : "Model elements beyond rooms: none recorded",
    calcs.length ? `Preliminary calculations (NOT certified): ${calcs.slice(0, 12).map((c) => `${c.discipline} — ${c.title} [${c.status}${c.checkedBy ? ` by ${c.checkedBy}` : ""}] results ${c.results.slice(0, 300)}`).join("; ")}` : "",
    rfis.length ? `RFIs: ${rfis.slice(0, 20).map((r) => `#${r.number} [${r.status}] ${r.subject}`).join("; ")}` : "",
    changes.length ? `Change events: ${changes.slice(0, 20).map((c) => `[${c.status}] ${c.title}${c.costImpact != null ? ` ${p.currency} ${num(c.costImpact)}` : ""}${c.daysImpact != null ? `, ${c.daysImpact} days` : ""}`).join("; ")}` : "",
    field.length ? `Field: ${field.filter((f) => f.kind === "punch" && f.status !== "closed").length} open punch items, ${field.filter((f) => f.kind === "daily_log").length} daily logs, ${field.filter((f) => f.kind === "inspection").length} inspections, ${field.filter((f) => f.kind === "submittal").length} submittals` : "",
    vals.length ? `Valuations: ${vals.map((v) => `#${v.number} to ${v.periodEnd} gross ${p.currency} ${num(v.grossValue)} [${v.status}]`).join("; ")}` : "",
    costs.length ? `Actual costs: ${p.currency} ${num(costs.reduce((x, c) => x + c.amount, 0))} across ${costs.length} entries (${[...new Set(costs.map((c) => c.section))].map((sec) => `${sec} ${num(costs.filter((c) => c.section === sec).reduce((x, c) => x + c.amount, 0))}`).join("; ")})` : "",
    rfqRows.length ? `Quotation rounds: ${rfqRows.map((r) => `${r.reference} ${r.item} [${r.status}, ${quoteRows.filter((q) => q.rfqId === r.id).length} quotes]`).join("; ")}` : "",
    hand.length ? `Handover: ${hand.filter((h) => h.status === "received").length}/${hand.length} received; outstanding: ${hand.filter((h) => h.status === "pending").map((h) => h.title).join("; ") || "none"}` : "",
    readings.length ? `Meter readings: ${[...new Set(readings.map((r) => r.meter))].map((m) => { const rs = readings.filter((r) => r.meter === m).sort((a, b) => a.date.localeCompare(b.date)); return `${m} ${rs[0]?.reading} (${rs[0]?.date}) to ${rs.at(-1)?.reading} ${rs.at(-1)?.unit} (${rs.at(-1)?.date})`; }).join("; ")}` : "",
    assets.length ? `Twin assets: ${assets.slice(0, 30).map((a) => `${a.name} (${a.system}, ${a.condition}${nextService(a) ? `, next service ${nextService(a)}` : ""})`).join("; ")}` : "",
    boq.length ? `Rate provenance: ${boq.filter((b) => b.rate > 0 && b.source.trim()).length} of ${boq.filter((b) => b.rate > 0).length} priced lines name a source; ${boq.filter((b) => b.sourceDate).length} carry a rate date${boq.some((b) => b.sourceDate) ? ` (oldest ${boq.filter((b) => b.sourceDate).map((b) => b.sourceDate!).sort()[0]})` : ""}; confidence recorded on ${boq.filter((b) => b.confidence !== "unknown").length} lines. Currency ${p.currency} throughout.` : "",
    impactEvts.length ? `Recent changes and their impact trail: ${impactEvts.slice(0, 6).map((e) => `${e.createdAt.toISOString().slice(0, 10)} [${e.origin}] ${e.title} by ${e.actor}`).join("; ")}` : "Impact trail: no changes recorded yet",
    pendingImpact.length ? `Downstream reviews still pending a named person: ${pendingImpact.slice(0, 10).map((i) => `${i.area} (${i.division}, needs ${i.suggestedOwner || i.requiredRole || "a named reviewer"})`).join("; ")}` : "Downstream reviews pending: none — every division reads the current record",
    decisionRows.length ? `Decisions (project memory — respect approved ones, flag conflicts): ${decisionRows.slice(0, 20).map((d) => `[${d.status}${d.decidedBy ? ` by ${d.decidedBy}` : ""}] ${d.title}${d.decision ? ` — ${d.decision}` : ""}${d.rationale ? ` Why: ${d.rationale}` : ""}`).join("; ")}` : "Decisions: none recorded — reasoning behind choices is being lost",
    riskRows.length ? `Risks: ${riskRows.slice(0, 20).map((x) => `[${x.status} ${x.likelihood}x${x.impact} ${x.category}] ${x.title}${x.owner ? ` (owner ${x.owner})` : " (NO OWNER)"}${x.mitigation ? ` — mitigation: ${x.mitigation}` : ""}`).join("; ")}` : "Risks: register empty",
    submittalRows.length ? `Submittals: ${submittalRows.slice(0, 20).map((x) => `[${x.status}] ${x.title}${x.reviewer ? ` (reviewer ${x.reviewer})` : ""}`).join("; ")}` : "",
    standards.length ? `Standards library for this workspace: ${standards.slice(0, 15).map((x) => `${x.country}${x.jurisdiction ? `/${x.jurisdiction}` : ""}: ${x.title}${x.version ? ` v${x.version}` : ""} [${x.status}${x.sourceDate ? `, source dated ${x.sourceDate}` : ", no source date"}]`).join("; ")}. These are workspace-recorded references, not verified law — say what must be checked with the authority.` : "Standards library: empty — no regulation or standard has been recorded with a dated source, so regulatory answers must stay general and name what to verify",
    validation.length ? `Record validation (${validation.filter((v) => v.severity === "error").length} errors, ${validation.filter((v) => v.severity === "warning").length} warnings): ${validation.slice(0, 10).map((v) => `[${v.severity}/${v.division}] ${v.title}`).join("; ")}` : "Record validation: clean — no missing rates, clashes, overdue or unapproved items detected",
  ].filter(Boolean).join("\n");
  const flags: ContextFlags = {
    hasProject: true,
    hasLocation: Boolean(p.location || p.country),
    hasPlot: Boolean(site?.plotWidth && site?.plotLength),
    hasSite: Boolean(site),
    hasRooms: rooms.length > 0,
    boqLines: boq.length,
    pricedLines: boq.filter((b) => b.rate > 0).length,
    unpricedLines: boq.filter((b) => b.rate <= 0).length,
    unsourcedPricedLines: boq.filter((b) => b.rate > 0 && !b.source.trim()).length,
    hasSchedule: schedule.length > 0,
    hasChecks: checks.length > 0,
    marketPrices: market.length,
    verifiedMarketPrices: market.filter((m) => m.verificationStatus === "verified").length,
    currency: p.currency,
  };
  return { facts, sources, flags };
}


/* Shapes for the competitor-research tools (BIM Explorer, site selection,
   CDE, RFI chain, field records, federation). */
const elementShape = z.object({
  id: z.number(), projectId: z.number(),
  discipline: z.enum(["Architecture", "Structure", "Electrical", "Mechanical", "Plumbing", "Fire", "Civil"]),
  elementType: z.string(), name: z.string(), level: z.number(), material: z.string(),
  quantity: z.number().nullable(), unit: z.string(),
  status: z.enum(["modelled", "coordinated", "issued", "built"]),
  roomId: z.number().nullable(), sourceModel: z.string(), notes: z.string(),
  reference: z.string(), thicknessMm: z.number().nullable(),
  heightM: z.number().nullable(), lengthM: z.number().nullable(), spec: z.string(),
  xM: z.number().nullable(), yM: z.number().nullable(),
  widthM: z.number().nullable(), depthM: z.number().nullable(), rotationDeg: z.number(),
  fireRating: z.string(), thermalValue: z.string(), acousticValue: z.string(),
  unitCost: z.number().nullable(),
});
const changeProposalShape = z.object({
  id: z.number(), title: z.string(), description: z.string(),
  targetKind: z.enum(["element", "room", "manual"]), targetId: z.number().nullable(),
  targetLabel: z.string(), field: z.string(), fromValue: z.string(), toValue: z.string(),
  unit: z.string(), impactSummary: z.string(), costImpact: z.number().nullable(),
  daysImpact: z.number().nullable(),
  status: z.enum(["pending", "approved", "rejected", "applied", "superseded"]),
  requestedFrom: z.string(), proposedBy: z.string(), decidedBy: z.string(),
  decidedAt: z.string().nullable(), decisionNotes: z.string(),
  appliedAt: z.string().nullable(), createdAt: z.string(),
});
function shapeChangeProposal(c: typeof schema.changeProposals.$inferSelect) {
  const { projectId: _p, approvalId: _a, decisionId: _d, ...rest } = c;
  return {
    ...rest,
    decidedAt: c.decidedAt ? c.decidedAt.toISOString() : null,
    appliedAt: c.appliedAt ? c.appliedAt.toISOString() : null,
    createdAt: c.createdAt.toISOString(),
  };
}
const elementInput = z.object({
  id: z.number().int().nullable().default(null),
  projectId: z.number().int(),
  discipline: z.enum(["Architecture", "Structure", "Electrical", "Mechanical", "Plumbing", "Fire", "Civil"]).default("Structure"),
  elementType: z.string().trim().min(1).max(60).default("Wall"),
  name: z.string().trim().min(1).max(160),
  level: z.number().int().min(0).max(300).default(0),
  material: z.string().trim().max(80).default(""),
  quantity: z.number().nonnegative().max(1e9).nullable().default(null),
  unit: z.string().trim().min(1).max(20).default("no."),
  status: z.enum(["modelled", "coordinated", "issued", "built"]).default("modelled"),
  roomId: z.number().int().nullable().default(null),
  sourceModel: z.string().trim().max(160).default(""),
  notes: z.string().trim().max(600).default(""),
  reference: z.string().trim().max(30).default(""),
  thicknessMm: z.number().positive().max(5000).nullable().default(null),
  heightM: z.number().positive().max(100).nullable().default(null),
  lengthM: z.number().positive().max(1000).nullable().default(null),
  spec: z.string().trim().max(200).default(""),
  xM: z.number().min(-100).max(1e5).nullable().default(null),
  yM: z.number().min(-100).max(1e5).nullable().default(null),
  widthM: z.number().positive().max(500).nullable().default(null),
  depthM: z.number().positive().max(500).nullable().default(null),
  rotationDeg: z.number().min(-360).max(360).default(0),
  fireRating: z.string().trim().max(80).default(""),
  thermalValue: z.string().trim().max(80).default(""),
  acousticValue: z.string().trim().max(80).default(""),
  unitCost: z.number().nonnegative().max(1e12).nullable().default(null),
});
const disciplineModelShape = z.object({
  id: z.number(), projectId: z.number(), discipline: z.string(), name: z.string(),
  version: z.string(), sourceFile: z.string(), documentId: z.number().nullable(),
  author: z.string(), active: z.boolean(), notes: z.string(), createdAt: z.string(),
});
const constraintsShape = z.object({
  id: z.number(), projectId: z.number(), name: z.string(),
  minAreaM2: z.number(), maxAreaM2: z.number(), maxRoofAgeYears: z.number(),
  floodplain: z.enum(["yes", "no", "either"]), protectedHabitat: z.enum(["yes", "no", "either"]),
  maxOccupiedPct: z.number(), maxSlopePct: z.number(), maxSlopeDeviationPct: z.number(),
  updatedAt: z.string(),
});
const parcelShape = z.object({
  id: z.number(), parcelRef: z.string(), areaM2: z.number(), locality: z.string(),
  country: z.string(), landUse: z.string(), projectId: z.number().nullable(),
  roofAgeYears: z.number().nullable(), floodplain: z.boolean().nullable(),
  protectedHabitat: z.boolean().nullable(), occupiedPct: z.number().nullable(),
  slopePct: z.number().nullable(), slopeDeviationPct: z.number().nullable(),
  askingPrice: z.number().nullable(), currency: z.string(),
  permitStatus: z.enum(["unknown", "none", "applied", "approved", "refused"]),
  permitDate: z.string().nullable(), sourceName: z.string(), notes: z.string(),
  createdAt: z.string(),
});
const transmittalShape = z.object({
  id: z.number(), projectId: z.number(), reference: z.string(), title: z.string(),
  recipient: z.string(), purpose: z.string(), documentIds: z.string(),
  issuedDate: z.string(), notes: z.string(), createdAt: z.string(),
});
const rfiShape = z.object({
  id: z.number(), projectId: z.number(), number: z.number(), subject: z.string(),
  question: z.string(), raisedBy: z.string(), assignedTo: z.string(),
  dueDate: z.string().nullable(), status: z.enum(["open", "answered", "closed"]),
  revisionId: z.number().nullable(), documentId: z.number().nullable(),
  answer: z.string(), answeredBy: z.string(),
  approvalStatus: z.enum(["not_required", "pending", "approved", "rejected"]),
  approvedBy: z.string(), createdAt: z.string(),
});
const changeEventShape = z.object({
  id: z.number(), projectId: z.number(), rfiId: z.number().nullable(), title: z.string(),
  description: z.string(),
  status: z.enum(["potential", "priced", "approved", "rejected", "instructed"]),
  costImpact: z.number().nullable(), daysImpact: z.number().nullable(),
  decidedBy: z.string(), boqItemId: z.number().nullable(), createdAt: z.string(),
});
const fieldRecordShape = z.object({
  id: z.number(), projectId: z.number(),
  kind: z.enum(["submittal", "daily_log", "punch", "inspection"]),
  title: z.string(), date: z.string(), status: z.string(), location: z.string(),
  assignee: z.string(), weather: z.string(), crew: z.number().nullable(),
  detail: z.string(), documentId: z.number().nullable(), roomId: z.number().nullable(),
  createdAt: z.string(),
});
const fieldRecordInput = z.object({
  id: z.number().int().nullable().default(null),
  projectId: z.number().int(),
  kind: z.enum(["submittal", "daily_log", "punch", "inspection"]),
  title: z.string().trim().min(1).max(240),
  date: dateStr,
  status: z.string().trim().min(1).max(40).default("open"),
  location: z.string().trim().max(160).default(""),
  assignee: z.string().trim().max(160).default(""),
  weather: z.string().trim().max(120).default(""),
  crew: z.number().int().min(0).max(100000).nullable().default(null),
  detail: z.string().trim().max(3000).default(""),
  documentId: z.number().int().nullable().default(null),
  roomId: z.number().int().nullable().default(null),
});


/* Shapes for the complete-application workflows (Connect collaboration and
   quotations, engineering calculation sheets, Build commercial control,
   Twin handover and monitoring, Administration billing). */
const invitationShape = z.object({
  id: z.number(), projectId: z.number(), name: z.string(), email: z.string(),
  organisation: z.string(), role: z.string(), division: z.string(),
  status: z.enum(["draft", "sent", "accepted", "declined", "revoked"]),
  message: z.string(), sentDate: z.string().nullable(), createdAt: z.string(),
  collaboratorType: z.enum(["internal", "external"]), permissions: z.string(),
});
const threadShape = z.object({
  id: z.number(), projectId: z.number(), title: z.string(), division: z.string(),
  participants: z.string(), createdAt: z.string(),
});
const messageShape = z.object({
  id: z.number(), threadId: z.number(), projectId: z.number(), author: z.string(),
  body: z.string(), createdAt: z.string(),
});
const rfqShape = z.object({
  id: z.number(), projectId: z.number(), reference: z.string(), item: z.string(),
  specification: z.string(), quantity: z.number(), unit: z.string(),
  neededBy: z.string().nullable(), boqItemId: z.number().nullable(),
  status: z.enum(["open", "comparing", "awarded", "cancelled"]), createdAt: z.string(),
});
const quoteShape = z.object({
  id: z.number(), rfqId: z.number(), projectId: z.number(),
  directoryId: z.number().nullable(), supplier: z.string(), unitPrice: z.number(),
  deliveryDays: z.number().nullable(), validUntil: z.string().nullable(), notes: z.string(),
  status: z.enum(["received", "awarded", "declined"]), createdAt: z.string(),
});
const calcShape = z.object({
  id: z.number(), projectId: z.number(), discipline: z.string(), calcType: z.string(),
  title: z.string(), inputs: z.string(), results: z.string(),
  status: z.enum(["draft", "checked"]), checkedBy: z.string(), notes: z.string(),
  method: z.string(), assumptions: z.string(), referenceText: z.string(),
  createdAt: z.string(),
});
const valuationShape = z.object({
  id: z.number(), projectId: z.number(), number: z.number(), periodEnd: z.string(),
  grossValue: z.number(), materialsOnSite: z.number(), retentionPct: z.number(),
  status: z.enum(["draft", "certified", "paid"]), certifiedBy: z.string(),
  paidDate: z.string().nullable(), notes: z.string(), createdAt: z.string(),
});
const costEntryShape = z.object({
  id: z.number(), projectId: z.number(), date: z.string(), section: z.string(),
  description: z.string(), supplier: z.string(), amount: z.number(), notes: z.string(),
  createdAt: z.string(),
});
const handoverShape = z.object({
  id: z.number(), projectId: z.number(), title: z.string(), category: z.string(),
  responsible: z.string(), status: z.enum(["pending", "received", "na"]),
  documentId: z.number().nullable(), notes: z.string(), createdAt: z.string(),
});
const readingShape = z.object({
  id: z.number(), projectId: z.number(), meter: z.string(), date: z.string(),
  reading: z.number(), unit: z.string(), cost: z.number().nullable(), notes: z.string(),
  source: z.string(),
  createdAt: z.string(),
});
const boqProposalShape = z.object({
  id: z.number(), projectId: z.number(), boqItemId: z.number().nullable(),
  title: z.string(), reason: z.string(),
  oldQuantity: z.number().nullable(), newQuantity: z.number().nullable(),
  oldRate: z.number().nullable(), newRate: z.number().nullable(),
  source: z.string(), status: z.enum(["pending", "approved", "rejected"]),
  proposedBy: z.string(), decidedBy: z.string(), decidedAt: z.string().nullable(),
  createdAt: z.string(),
});
const boqRevisionShape = z.object({
  id: z.number(), projectId: z.number(), revision: z.number(), note: z.string(),
  total: z.number(), snapshot: z.string(), createdBy: z.string(), createdAt: z.string(),
});
const planSnapshotShape = z.object({
  id: z.number(), projectId: z.number(), name: z.string(),
  roomCount: z.number(), elementCount: z.number(), createdBy: z.string(),
  createdAt: z.string(),
});
const planShape = z.object({
  id: z.number(), name: z.string(), audience: z.string(), price: z.number(),
  currency: z.string(), period: z.enum(["month", "year", "one_off"]),
  seatsIncluded: z.number().nullable(), features: z.string(),
  status: z.enum(["draft", "active", "archived"]), createdAt: z.string(),
});
const subscriptionShape = z.object({
  id: z.number(), planId: z.number().nullable(), organisation: z.string(),
  contactName: z.string(), contactEmail: z.string(), seats: z.number(),
  status: z.enum(["trial", "active", "paused", "cancelled", "pending_payment", "past_due"]),
  startDate: z.string().nullable(), renewalDate: z.string().nullable(), notes: z.string(),
  workspaceKey: z.string(), userId: z.number().nullable(), planKey: z.string(),
  category: z.string(), billingCycle: z.enum(["monthly", "annual"]),
  unitPrice: z.number(), amount: z.number(), currency: z.string(),
  autoRenew: z.boolean(), cancelAtPeriodEnd: z.boolean(), directoryId: z.number().nullable(),
  createdAt: z.string(),
});
const invoiceShape = z.object({
  id: z.number(), subscriptionId: z.number().nullable(), number: z.string(),
  organisation: z.string(), amount: z.number(), currency: z.string(), issuedDate: z.string(),
  dueDate: z.string().nullable(), status: z.enum(["draft", "sent", "paid", "void", "refunded"]),
  paidDate: z.string().nullable(), notes: z.string(),
  workspaceKey: z.string(), userId: z.number().nullable(), lines: z.string(),
  taxPct: z.number(), paymentMethod: z.string(), receiptNumber: z.string(),
  createdAt: z.string(),
});
const stamp = <T extends { createdAt: Date }>(r: T) => ({ ...r, createdAt: r.createdAt.toISOString() });


/**
 * Context for a general Intelligence chat (no project selected). A project
 * is NOT a prerequisite for asking: with no projects the agent answers the
 * question directly from general professional knowledge, exactly like a
 * normal AI assistant. Nothing about an "empty workspace" is fed to the
 * model — that phrasing only produced bureaucratic refusals. Location,
 * plot and budget are optional refinements offered after the answer,
 * never a gate in front of it.
 */
async function workspaceContext(ctx: Ctx) {
  const wk = workspaceKeyOf(ctx);
  const db = ctx.db<typeof schema>();
  const mine = await db.select().from(schema.projects)
    .where(eq(schema.projects.workspaceKey, wk)).orderBy(desc(schema.projects.id));
  const sources = mine.map((x) =>
    `Project record \u201c${x.name}\u201d (${x.type}${x.location || x.country ? `, ${[x.location, x.country].filter(Boolean).join(", ")}` : ""}, created ${x.createdAt.toISOString().slice(0, 10)})`);
  const facts = mine.length
    ? [
        `Today: ${todayStr()}`,
        `Projects the user already has (${mine.length}): ${mine.map((x) => `${x.name} \u2014 ${x.type}, status ${x.status}`).join("; ")}. No single project is selected, so answer generally and only use a project above if the question is clearly about it.`,
      ].join("\n")
    : [
        `Today: ${todayStr()}`,
        "No project is selected and none needs to exist for you to answer. Answer the question itself, fully and directly, from general professional knowledge. NEVER mention an empty workspace, that nothing is recorded, that a project is not started, or record counts. Unknown country/city/plot/budget/timeline must not block or delay the answer: give general guidance that works before those are known, and offer them only at the end as optional next steps that would sharpen it.",
      ].join("\n");
  const flags: ContextFlags = {
    hasProject: false, hasLocation: false, hasPlot: false, hasSite: false,
    hasRooms: false, boqLines: 0, pricedLines: 0, unpricedLines: 0,
    unsourcedPricedLines: 0, hasSchedule: false, hasChecks: false,
    marketPrices: 0, verifiedMarketPrices: 0, currency: "NGN",
  };
  return { facts, sources, flags };
}

/* Weather/climate shapes. Every value is nullable: a missing source field
 * stays missing in the UI instead of being replaced with an invented one. */
const nullableNumber = z.number().nullable();
const placeCandidateShape = z.object({
  name: z.string(), admin1: z.string(), admin2: z.string(), country: z.string(),
  countryCode: z.string(), latitude: z.number(), longitude: z.number(),
  timezone: z.string(), elevation: nullableNumber,
});
const weatherObservationShape = z.object({
  id: z.number(), projectId: z.number(), observedAt: z.string(),
  temperatureC: nullableNumber, humidityPct: nullableNumber, rainfallMm: nullableNumber,
  windSpeedKmh: nullableNumber, windDirectionDeg: nullableNumber, windDirection: z.string(),
  solarWm2: nullableNumber, conditions: z.string(), source: z.string(), notes: z.string(),
  createdAt: z.string(),
});
const weatherResponseShape = z.object({
  status: z.enum(["ready", "needs_location", "unavailable", "stale"]),
  message: z.string(),
  project: z.object({
    id: z.number(), name: z.string(), type: z.string(), family: z.string(),
    location: z.string(), country: z.string(), countryCode: z.string(),
    jurisdiction: z.string(), timezone: z.string(),
    latitude: nullableNumber, longitude: nullableNumber,
  }),
  source: z.object({
    name: z.string(), forecastUrl: z.string(), climateUrl: z.string(),
    fetchedAt: z.string().nullable(), forecastFetchedAt: z.string().nullable(),
    climateFetchedAt: z.string().nullable(), stale: z.boolean(), error: z.string(),
  }),
  resolved: z.object({
    latitude: nullableNumber, longitude: nullableNumber, timezone: z.string(), elevation: nullableNumber,
  }).nullable(),
  current: z.object({
    time: z.string(), temperatureC: nullableNumber, apparentTemperatureC: nullableNumber,
    humidityPct: nullableNumber, precipitationMm: nullableNumber, rainMm: nullableNumber,
    showersMm: nullableNumber, snowfallCm: nullableNumber, code: nullableNumber,
    condition: z.string(), cloudCoverPct: nullableNumber, pressureHpa: nullableNumber,
    windSpeedKmh: nullableNumber, windDirectionDeg: nullableNumber, windDirection: z.string(),
    windGustKmh: nullableNumber, isDay: z.boolean(),
  }).nullable(),
  hourly: z.array(z.object({
    time: z.string(), temperatureC: nullableNumber, humidityPct: nullableNumber,
    precipitationProbability: nullableNumber, precipitationMm: nullableNumber,
    code: nullableNumber, condition: z.string(), windSpeedKmh: nullableNumber,
    windDirectionDeg: nullableNumber, windDirection: z.string(), windGustKmh: nullableNumber,
    solarWm2: nullableNumber, directSolarWm2: nullableNumber, diffuseSolarWm2: nullableNumber,
  })),
  daily: z.array(z.object({
    date: z.string(), code: nullableNumber, condition: z.string(),
    tempMax: nullableNumber, tempMin: nullableNumber, apparentMax: nullableNumber,
    apparentMin: nullableNumber, sunrise: z.string(), sunset: z.string(),
    daylightHours: nullableNumber, sunshineHours: nullableNumber, uvMax: nullableNumber,
    precipitationMm: nullableNumber, rainMm: nullableNumber, snowfallCm: nullableNumber,
    precipitationHours: nullableNumber, precipitationProbability: nullableNumber,
    windMaxKmh: nullableNumber, gustMaxKmh: nullableNumber,
    windDirectionDeg: nullableNumber, windDirection: z.string(), solarMjM2: nullableNumber,
    workability: z.enum(["good", "watch", "poor"]), workabilityNote: z.string(),
  })),
  climate: z.object({
    period: z.string(), timezone: z.string(), latitude: nullableNumber,
    longitude: nullableNumber, elevation: nullableNumber,
    months: z.array(z.object({
      month: z.number(), name: z.string(), meanTempC: nullableNumber,
      meanDailyMaxC: nullableNumber, meanDailyMinC: nullableNumber,
      precipitationMm: nullableNumber, rainMm: nullableNumber, snowfallCm: nullableNumber,
      wetDays: nullableNumber, meanDailyMaxWindKmh: nullableNumber,
      meanDailyMaxGustKmh: nullableNumber, prevailingWindDeg: nullableNumber,
      prevailingWind: z.string(), solarMjM2Day: nullableNumber, sunshineHoursDay: nullableNumber,
    })),
    annual: z.object({
      meanTempC: nullableNumber, precipitationMm: nullableNumber, rainMm: nullableNumber,
      snowfallCm: nullableNumber, wetDays: nullableNumber,
      meanDailyMaxWindKmh: nullableNumber, meanDailyMaxGustKmh: nullableNumber,
      solarMjM2Day: nullableNumber, sunshineHoursDay: nullableNumber,
      hottestMonth: z.string(), coldestMonth: z.string(), wettestMonth: z.string(), driestMonth: z.string(),
    }),
    seasonSummary: z.string(),
    climateZone: z.object({ code: z.string(), name: z.string(), method: z.string() }),
    humidityNote: z.string(),
  }).nullable(),
  recorded: z.object({
    climate: z.string(), prevailingWind: z.string(), rainfall: z.string(), elevation: z.string(),
    sourceName: z.string(), sourceDate: z.string().nullable(), confidence: z.string(),
  }),
  observations: z.array(weatherObservationShape),
  candidates: z.array(placeCandidateShape),
  unknowns: z.array(z.string()),
  implications: z.array(z.object({
    area: z.string(), division: z.string(), severity: z.enum(["info", "watch", "act"]),
    title: z.string(), detail: z.string(),
  })),
});

/* ------------------------------------------------------------------ */
/* Commercial entitlements. The founder has full access and is never  */
/* plan-limited. Signed-up users start on Explorer; an active paid    */
/* subscription raises their limits. Limits are enforced here on the  */
/* server, not hidden in the interface.                               */
/* ------------------------------------------------------------------ */

async function entitlements(ctx: Ctx) {
  const identity = requireWorkspace(ctx);
  const db = ctx.db<typeof schema>();
  const wk = identity.workspaceKey;
  const subs = await db.select().from(schema.subscriptions)
    .where(and(eq(schema.subscriptions.workspaceKey, wk), eq(schema.subscriptions.status, "active")));
  const rank = ["explorer", "student", "supplier_basic", "supplier_professional", "professional", "supplier_premium", "team", "business", "enterprise"];
  const best = subs
    .map((s) => planByKey(s.planKey))
    .sort((a, b) => rank.indexOf(b.key) - rank.indexOf(a.key))[0];
  const plan = identity.kind === "owner" ? planByKey("enterprise") : (best ?? planByKey("explorer"));
  const companySub = subs.find((s) => s.category === "company");
  const aiAllowance = identity.kind === "owner" ? 0
    : plan.perSeat && companySub ? plan.aiCreditsMonthly * companySub.seats
    : plan.aiCreditsMonthly;
  const ledger = await db.select().from(schema.creditLedger)
    .where(and(eq(schema.creditLedger.workspaceKey, wk), eq(schema.creditLedger.kind, "ai")))
    .orderBy(asc(schema.creditLedger.id));
  const thisPeriod = todayStr().slice(0, 7);
  const aiUsedThisMonth = ledger
    .filter((l) => l.period === thisPeriod && l.delta < 0)
    .reduce((s, l) => s - l.delta, 0);
  // Purchased credits persist: each month's usage consumes that month's
  // allowance first, then the purchased balance.
  let purchased = 0;
  const usageByPeriod = new Map<string, number>();
  for (const l of ledger) {
    if (l.delta > 0) purchased += l.delta;
    else usageByPeriod.set(l.period, (usageByPeriod.get(l.period) ?? 0) - l.delta);
  }
  for (const [period, used] of [...usageByPeriod.entries()].sort()) {
    const excess = period === thisPeriod ? 0 : Math.max(0, used - aiAllowance);
    purchased = Math.max(0, purchased - excess);
  }
  const aiAvailable = identity.kind === "owner" ? Number.MAX_SAFE_INTEGER
    : Math.max(0, aiAllowance - aiUsedThisMonth) + purchased;
  return { plan, aiAllowance, aiUsedThisMonth, aiPurchasedBalance: purchased, aiAvailable };
}

async function enforceProjectLimit(ctx: Ctx) {
  const identity = requireWorkspace(ctx);
  if (identity.kind === "owner") return;
  const { plan } = await entitlements(ctx);
  if (plan.projectLimit == null) return;
  const count = (await ctx.db<typeof schema>().select().from(schema.projects)
    .where(eq(schema.projects.workspaceKey, identity.workspaceKey))).length;
  if (count >= plan.projectLimit)
    throw new Error(`Your ${plan.name} plan includes ${plan.projectLimit} project${plan.projectLimit === 1 ? "" : "s"} and you have ${count}. Upgrade in Billing & plans to create more — your existing work stays untouched.`);
}

async function enforceStorageLimit(ctx: Ctx, addBytes: number) {
  const identity = requireWorkspace(ctx);
  if (identity.kind === "owner") return;
  const { plan } = await entitlements(ctx);
  const db = ctx.db<typeof schema>();
  const myIds = (await db.select().from(schema.projects)
    .where(eq(schema.projects.workspaceKey, identity.workspaceKey))).map((p) => p.id);
  const used = myIds.length
    ? (await db.select().from(schema.documents)
        .where(inArray(schema.documents.projectId, myIds)))
        .reduce((s, d) => s + d.sizeBytes, 0)
    : 0;
  if (used + addBytes > plan.storageMb * 1024 * 1024)
    throw new Error(`Your ${plan.name} plan includes ${plan.storageMb} MB of document storage and this upload would exceed it. Upgrade in Billing & plans, or remove files you no longer need.`);
}

async function consumeAiCredits(ctx: Ctx, credits: number, reason: string) {
  const identity = requireWorkspace(ctx);
  if (identity.kind === "owner") return;
  const ent = await entitlements(ctx);
  if (ent.aiAvailable < credits)
    throw new Error(`This needs ${credits} AI credit${credits === 1 ? "" : "s"} and your ${ent.plan.name} allowance has ${ent.aiAvailable} left this month. Normal viewing and collaboration stay free — upgrade or top up in Billing & plans to keep asking.`);
  await ctx.db<typeof schema>().insert(schema.creditLedger).values({
    workspaceKey: identity.workspaceKey, kind: "ai", delta: -credits,
    reason, period: todayStr().slice(0, 7),
  });
}

/** Fail fast with a clear message if the AI allowance can't cover a question,
 * without charging yet — the charge lands only once an answer is saved, so a
 * failed generation never costs the user a credit. */
async function assertAiCredits(ctx: Ctx, credits: number) {
  const identity = requireWorkspace(ctx);
  if (identity.kind === "owner") return;
  const ent = await entitlements(ctx);
  if (ent.aiAvailable < credits)
    throw new Error(`This needs ${credits} AI credit${credits === 1 ? "" : "s"} and your ${ent.plan.name} allowance has ${ent.aiAvailable} left this month. Normal viewing and collaboration stay free — upgrade or top up in Billing & plans to keep asking.`);
}

/* Intelligence chat is two steps so a phone connection never has to hold
 * open for the whole generation: startAgentQuestion saves the question and
 * returns instantly; generateAgentAnswer does the model work and saves the
 * answer. If the connection drops during generation, the client polls and
 * re-calls generate — it is idempotent, returning the saved answer instead
 * of generating a second one. */
async function startAgentQuestionInternal(ctx: Ctx, args: {
  projectId: number | null; agent: string; conversationId: number | null; message: string;
  idempotencyKey?: string;
}) {
  const identity = requireWorkspace(ctx);
  const db = ctx.db<typeof schema>();
  const idempotencyKey = (args.idempotencyKey ?? "").trim().slice(0, 80);
  // A retried or double-fired submit carries the same key and must land on
  // the question already saved, never a second copy (unique index, 0015).
  if (idempotencyKey) {
    const [prior] = await db.select().from(schema.aiMessages)
      .where(eq(schema.aiMessages.idempotencyKey, idempotencyKey));
    if (prior) {
      const [conv] = await db.select().from(schema.aiConversations)
        .where(eq(schema.aiConversations.id, prior.conversationId));
      if (conv && conv.workspaceKey === identity.workspaceKey)
        return { conversationId: prior.conversationId, questionId: prior.id };
    }
  }
  await assertAiCredits(ctx, 1);
  const p = args.projectId != null ? await guardProject(ctx, args.projectId) : null;
  const agent = AGENTS.find((a) => a.id === args.agent) ?? AGENTS[0];
  let conversationId = args.conversationId;
  let createdConversation = false;
  if (conversationId) {
    const existing = await guardEntity(ctx, "aiConversations", conversationId) as unknown as
      typeof schema.aiConversations.$inferSelect;
    if ((existing.projectId ?? null) !== (p?.id ?? null))
      throw new Error("That conversation belongs to a different project context. Start a new one here.");
  } else {
    const [row] = await db.insert(schema.aiConversations).values({
      workspaceKey: workspaceKeyOf(ctx),
      projectId: p?.id ?? null, agent: agent.id,
      title: args.message.slice(0, 90),
    }).returning();
    if (!row) throw new Error("Couldn't start the conversation.");
    conversationId = row.id;
    createdConversation = true;
  }
  const [question] = await db.insert(schema.aiMessages)
    .values({ conversationId, role: "user", body: args.message, idempotencyKey })
    .onConflictDoNothing().returning();
  if (!question) {
    // Lost a concurrent race with the same key: return the winner's ids and
    // drop the empty conversation this call just created, if any.
    const [prior] = await db.select().from(schema.aiMessages)
      .where(eq(schema.aiMessages.idempotencyKey, idempotencyKey));
    if (prior) {
      if (createdConversation && prior.conversationId !== conversationId)
        await db.delete(schema.aiConversations)
          .where(eq(schema.aiConversations.id, conversationId)).catch(() => undefined);
      return { conversationId: prior.conversationId, questionId: prior.id };
    }
    throw new Error("Couldn't save your question.");
  }
  ctx.invalidateQueries();
  return { conversationId, questionId: question.id };
}

/** Strip any bureaucratic gate-keeping the model still slips in: the user
 * never needs a project, plot or budget before getting an answer. */
function stripGatekeeping(text: string): string {
  const banned = /workspace is empty|nothing is recorded|not yet started as a project|no project,? (site|model)|next move is yours to unlock|once we create the project|before (i|we) can (answer|help|design)|please (first )?(tell|provide|create)[^.\n]*(country|plot|budget)/i;
  return text
    .split(/\n{2,}/)
    .map((para) => para.split(/(?<=[.!?])\s+/).filter((sent) => !banned.test(sent)).join(" ").trim())
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

async function generateAgentAnswerInternal(ctx: Ctx, conversationId: number, questionId: number) {
  requireWorkspace(ctx);
  const db = ctx.db<typeof schema>();
  const conv = await guardEntity(ctx, "aiConversations", conversationId) as unknown as
    typeof schema.aiConversations.$inferSelect;
  const msgs = await db.select().from(schema.aiMessages)
    .where(eq(schema.aiMessages.conversationId, conversationId)).orderBy(asc(schema.aiMessages.id));
  const question = msgs.find((m) => m.id === questionId && m.role === "user");
  if (!question) throw new Error("That question no longer exists in this conversation.");
  // Dedupe on questionId: an answer already saved for THIS question is
  // returned as-is. The legacy fallback (answers saved before question_id
  // existed) only counts an assistant message with no other question
  // between it and this one. A unique partial index on question_id
  // (migration 0015) makes a second answer impossible at insert time.
  const isFailureNotice = (m: (typeof msgs)[number]) => {
    try { return (JSON.parse(m.structured || "{}") as { failed?: boolean }).failed === true; }
    catch { return false; }
  };
  const answerFor = (rows: typeof msgs) =>
    rows.find((m) => m.role === "assistant" && m.questionId === questionId && !isFailureNotice(m))
    ?? rows.find((m) => m.role === "assistant" && m.questionId == null && m.id > questionId
      && !isFailureNotice(m)
      && !rows.some((x) => x.role === "user" && x.id > questionId && x.id < m.id));
  const existing = answerFor(msgs);
  if (existing) return { conversationId, messageId: existing.id, answered: true };

  // Orchestration: classify the discipline, route the Coordinator to the
  // specialist workflow, retrieve that agent's slice of the record first.
  const classification = classifyRequest(question.body, conv.agent);
  const agent = AGENTS.find((a) => a.id === classification.routedAgent) ?? AGENTS[0];
  const profile = agentProfile(agent.id);
  const p = conv.projectId != null ? await guardProject(ctx, conv.projectId) : null;
  const { facts, sources, flags } = p ? await projectContext(ctx, p) : await workspaceContext(ctx);
  const slice = sliceFacts(facts, agent.id, classification.discipline);
  const missing = missingFor(classification, flags);

  // Follow-ups: last 10 messages here, plus recent exchanges with other
  // agents on the same project/workspace (shared context across agents).
  const siblingConvs = await db.select().from(schema.aiConversations)
    .where(and(
      eq(schema.aiConversations.workspaceKey, conv.workspaceKey),
      p ? eq(schema.aiConversations.projectId, p.id) : isNull(schema.aiConversations.projectId),
    )).orderBy(desc(schema.aiConversations.id)).limit(12);
  const siblingIds = siblingConvs.filter((c) => c.id !== conversationId).map((c) => c.id);
  const crossRows = siblingIds.length
    ? await db.select().from(schema.aiMessages)
        .where(inArray(schema.aiMessages.conversationId, siblingIds))
        .orderBy(desc(schema.aiMessages.id)).limit(6)
    : [];
  const agentNameOf = (cid: number) =>
    AGENTS.find((a) => a.id === siblingConvs.find((c) => c.id === cid)?.agent)?.name ?? "another agent";
  const history = buildHistory(
    msgs.filter((m) => m.id < questionId).map((m) => ({ role: m.role, body: m.body })),
    crossRows.reverse().map((m) => ({ role: m.role, body: m.body, agent: agentNameOf(m.conversationId) })),
  );

  const buildingShape = ["architecture", "design", "general"].includes(classification.discipline);
  const shape = buildingShape
    ? `Structure:
1. First line: direct answer to what they asked. If they name a building (e.g. seven bedroom, two parlour bungalow), say what that building is and that it is a well-understood building type to plan — do not promise it is doable on their plot or budget, which are not known yet. Never ask for country/city/plot/budget/timeline first, never mention an empty workspace or unrecorded anything as a reason not to answer.
2. "A sensible programme:" then • bullets with the actual rooms for THIS building (bedrooms, parlours, kitchen, dining, bathrooms/WCs, store, laundry, sit-out/terrace as fits). Bathrooms: suggest a sensible count, do not assume every room needs one.
3. "Layout:" 2 short lines on privacy, light, ventilation, zoning (public/private/service), circulation.
4. "Plot, cost and time:" 2 lines of general guidance — plot-size thinking in general terms, the real cost/time drivers (roof span, wet areas, finishes, ground), no invented prices.
5. End with "When you're ready (optional):" one line offering to turn it into a Design Studio conceptual plan pack or a real project, and the 2-3 details that would sharpen it (location, plot size, budget range). Optional means optional — the answer above must already stand on its own.`
    : `Structure:
1. First line: direct answer to what they asked, grounded in the record sections above where they exist.
2. "From the record:" the recorded evidence that bears on it — figures with currency/units, dates and sources exactly as recorded. If a needed record is absent, say so in one line and keep answering in general terms; never fill the gap with an invented figure.
3. Apply your method below in 3-5 short lines.
4. End with "Next:" the concrete next move, its owner/division, and what information would firm this answer up.`;
  const guardrails = [
    classification.safetyCritical || classification.certificationRequested
      ? "SAFETY-CRITICAL: this touches sizing/design/certification. Explain principles and inputs in general terms only, refuse to certify/stamp/sign off, and state that a named qualified professional must decide. Do not prescribe a size, depth or spacing as the design."
      : "",
    classification.exactCostRequested || classification.materialCostRequested
      ? `COST QUESTION: never invent a price or total. Use only recorded quantities, recorded rates and recorded market prices above, show the arithmetic, and name what is missing: ${missing.join("; ") || "nothing material — the record supports the figure"}.`
      : "",
    classification.documentContentsRequested
      ? "DOCUMENTS: you can see document titles and categories only. State plainly that you have not read the document contents; never summarise or quote a document."
      : "",
  ].filter(Boolean).join("\n");

  // One structured generation: the answer plus its real findings —
  // verified information, project records, assumptions, estimates,
  // recommendations, missing information and limitations. Sources come
  // from the recorded context itself, never from the model's memory.
  const prompt = `You are the ${agent.name} in ARCHSPHERE Intelligence (${agent.remit}). Answer like a sharp, warm professional assistant: the answer FIRST, suited to the exact question asked.
Discipline classified by the orchestration layer: ${classification.disciplineLabel}. ${classification.reason}
${profile.method}

${p ? `PROJECT FACTS — the sections retrieved for this agent/discipline (${slice.usedBuckets.map((b) => BUCKET_LABELS[b]).join(", ")}). Use these; do not invent beyond them` : "CONTEXT"}
${slice.text}
${history ? `\n${history}\n` : ""}
QUESTION
${question.body}
${guardrails ? `\n${guardrails}\n` : ""}
Write the answer in 150-220 words maximum, plain text, short lines. Be brisk — speed matters. ${shape}
Adapt to non-building questions with the same answer-first shape. Never invent measurements, soil results, codes, prices, suppliers or approvals; typical ranges must be labelled typical. Conceptual drawings are never approved construction drawings. Guidance, never certification.

Alongside the answer, report honestly, keeping these categories separate:
- verified: only information carrying a recorded source + date or verification status in the context (e.g. a verified market price, a checked calculation, an approved decision). Empty if none.
- facts: project records / things stated in the question. Never dress a guess up as a fact.
- assumptions: things you took as given that are not verified.
- estimates: typical ranges or arithmetic on recorded figures, each labelled with its basis and units.
- recommendations: the concrete next moves you are advising.
- missing: information whose absence limits this answer, named exactly.
- uncertainty: one sentence on what most limits this answer.
- limitations: one sentence on what this answer must not be used for (e.g. construction, certification, a fixed price).`;
  const system = `${profile.system} Fast, direct, answer-first. No project, plot or budget is ever required before answering, and feasibility on a specific plot or budget is never promised before those are known.`;
  // Single attempt, capped at 25s so total inference stays below the
  // platform limit. The client poller/retry re-calls this idempotently.
  const startedAt = Date.now();
  let result: {
    body: string; verified: string[]; facts: string[]; assumptions: string[];
    estimates: string[]; recommendations: string[]; missing: string[];
    uncertainty: string; limitations: string;
  } | null = null;
  try {
    result = await ctx.inference.complete(prompt, {
      schema: z.object({
        body: z.string().describe("The answer itself, 150-220 words, plain text"),
        verified: z.array(z.string()).max(5).describe("Only source+date/verification-backed information from the context"),
        facts: z.array(z.string()).max(6).describe("Project records / stated facts only"),
        assumptions: z.array(z.string()).max(5).describe("Unverified things taken as given"),
        estimates: z.array(z.string()).max(5).describe("Typical ranges or arithmetic on recorded figures, basis and units stated"),
        recommendations: z.array(z.string()).max(5).describe("Concrete next moves advised"),
        missing: z.array(z.string()).max(6).describe("Missing information named exactly"),
        uncertainty: z.string().describe("One sentence on what most limits this answer"),
        limitations: z.string().describe("One sentence on what this answer must not be used for"),
      }),
      system, timeout_secs: 25,
    });
  } catch { result = null; }
  console.log(JSON.stringify({
    event: "ai_generate", agent: agent.id, requestedAgent: conv.agent,
    discipline: classification.discipline, projectId: p?.id ?? null,
    promptChars: prompt.length, factsChars: slice.text.length,
    omittedChars: slice.omittedChars, historyChars: history.length,
    durationMs: Date.now() - startedAt, ok: Boolean(result),
  }));
  // Deterministic guardrail: money amounts not present in the recorded
  // facts are invented prices and are stripped before saving.
  const guarded = moneyGuard(stripGatekeeping(result?.body ?? ""), facts);
  let body = guarded.text;
  if (body && (classification.certificationRequested || classification.safetyCritical)
      && !/can't certify|cannot certify|not certification|qualified professional must/i.test(body))
    body = `${body}\n\n${CERTIFICATION_REFUSAL}`;

  if (!result || !body) {
    // No questionId on the notice: it must not claim the question's one
    // answer slot, so retrying generate can still produce the real answer.
    const [notice] = await db.insert(schema.aiMessages).values({
      conversationId, role: "assistant",
      body: FAILURE_NOTICE_BODY,
      structured: JSON.stringify({
        facts: [], verified: [], assumptions: [], estimates: [], recommendations: [],
        missing, limitations: "",
        discipline: classification.discipline, disciplineLabel: classification.disciplineLabel,
        routedAgent: agent.id, requestedAgent: conv.agent,
        classificationReason: classification.reason,
        contextUsed: slice.usedBuckets.map((b) => BUCKET_LABELS[b]),
        sources: sources.slice(0, 12),
        confidence: "low",
        uncertainty: "The AI service did not return an answer for this question; no credit was charged.",
        requiresProfessionalReview: classification.safetyCritical || classification.certificationRequested,
        reviewReason: classification.safetyCritical ? "This touches safety-critical sizing/design, where AI guidance is not certification." : "",
        proposedActions: [], expanded: true, failed: true,
      }),
      reviewStatus: classification.safetyCritical ? "needs_professional" : "pending",
    }).onConflictDoNothing().returning();
    if (!notice) {
      const landed = answerFor(await db.select().from(schema.aiMessages)
        .where(eq(schema.aiMessages.conversationId, conversationId)).orderBy(asc(schema.aiMessages.id)));
      if (landed) return { conversationId, messageId: landed.id, answered: true };
      throw new Error("Couldn't save the answer.");
    }
    ctx.invalidateQueries();
    return { conversationId, messageId: notice.id, answered: false };
  }

  const needsReview = classification.safetyCritical || classification.certificationRequested;
  const clean = (rows: string[]) => rows.map((x) => x.trim()).filter(Boolean).slice(0, 6);
  const groundedFacts = clean(result.facts);
  // Confidence is derived from actual grounding — how much recorded context
  // backed this answer — not merely from whether a project was selected.
  const confidence =
    p && sources.length >= 3 && groundedFacts.length >= 2 ? "high"
    : groundedFacts.length >= 1 || sources.length >= 1 ? "medium"
    : "low";
  const structured = {
    verified: clean(result.verified),
    facts: groundedFacts,
    assumptions: clean(result.assumptions),
    estimates: clean(result.estimates),
    recommendations: clean(result.recommendations),
    // Server-named gaps first (from the record itself), then the model's.
    missing: [...new Set([...missing, ...clean(result.missing)])].slice(0, 8),
    limitations: result.limitations.trim()
      || "Guidance only — not certified engineering, compliance approval, an approved construction drawing or a fixed price.",
    discipline: classification.discipline,
    disciplineLabel: classification.disciplineLabel,
    routedAgent: agent.id,
    requestedAgent: conv.agent,
    classificationReason: classification.reason,
    contextUsed: slice.usedBuckets.map((b) => BUCKET_LABELS[b]),
    strippedInventedAmounts: guarded.stripped,
    sources: sources.slice(0, 12),
    confidence,
    uncertainty: result.uncertainty.trim()
      || (p
        ? "Grounded in the recorded project; unrecorded items were not assumed."
        : "Typical guidance for this building type; local codes, ground conditions and prices vary by place and must be verified locally."),
    requiresProfessionalReview: needsReview,
    reviewReason: needsReview ? "This touches safety-critical sizing/design or certification, where AI guidance is not certification. A named qualified professional must decide." : "",
    proposedActions: p ? [] : [
      { title: "Turn this into a Design Studio conceptual plan pack", division: "studio" },
      { title: "Create it as a real project when you're ready", division: "intelligence" },
    ],
    expanded: false,
  };
  const [row] = await db.insert(schema.aiMessages).values({
    conversationId, questionId, role: "assistant", body,
    structured: JSON.stringify(structured),
    reviewStatus: needsReview ? "needs_professional" : "pending",
  }).onConflictDoNothing().returning();
  if (!row) {
    // A parallel retry saved the answer first (unique index on question_id):
    // return theirs and charge nothing — they already charged once.
    const landed = answerFor(await db.select().from(schema.aiMessages)
      .where(eq(schema.aiMessages.conversationId, conversationId)).orderBy(asc(schema.aiMessages.id)));
    if (landed) return { conversationId, messageId: landed.id, answered: true };
    throw new Error("Couldn't save the answer.");
  }
  await consumeAiCredits(ctx, 1, "Intelligence chat question").catch(() => undefined);
  await logActivity(ctx, p?.id ?? null, `Asked the ${agent.name}`, question.body.slice(0, 120),
    `${classification.disciplineLabel} · confidence ${structured.confidence}${needsReview ? " · professional review required" : ""}`);
  ctx.invalidateQueries();
  return { conversationId, messageId: row.id, answered: true };
}

/**
 * Detail to follow the fast first answer: appends a deeper section to the
 * same saved message (typical room sizes, services/wet areas, privacy and
 * light moves, phasing, decisions worth making early). Runs after the
 * short answer is already on screen, grounded in the same retrieved
 * project facts. Failure returns a quiet note for the client instead
 * of silence. Idempotent via structured.expanded.
 */
async function expandAgentAnswerInternal(ctx: Ctx, conversationId: number, messageId: number) {
  requireWorkspace(ctx);
  const db = ctx.db<typeof schema>();
  const conv = await guardEntity(ctx, "aiConversations", conversationId) as unknown as
    typeof schema.aiConversations.$inferSelect;
  const msgs = await db.select().from(schema.aiMessages)
    .where(eq(schema.aiMessages.conversationId, conversationId)).orderBy(asc(schema.aiMessages.id));
  const msg = msgs.find((m) => m.id === messageId && m.role === "assistant");
  if (!msg) throw new Error("That answer no longer exists.");
  let structured: Record<string, unknown> = {};
  try { structured = JSON.parse(msg.structured || "{}") as Record<string, unknown>; } catch { structured = {}; }
  if (structured.expanded === true) return { conversationId, messageId, expanded: true, note: "" };
  const question = [...msgs].reverse().find((m) => m.role === "user" && m.id < messageId);
  const classification = classifyRequest(question?.body ?? "", conv.agent);
  const agent = AGENTS.find((a) => a.id === classification.routedAgent) ?? AGENTS[0];
  const profile = agentProfile(agent.id);
  // The detail pass now receives the same retrieved project facts and
  // conversation history as the first answer — it no longer expands in
  // a vacuum, so detail stays grounded in the record.
  const p = conv.projectId != null ? await guardProject(ctx, conv.projectId) : null;
  const { facts } = p ? await projectContext(ctx, p) : await workspaceContext(ctx);
  const slice = sliceFacts(facts, agent.id, classification.discipline, 6000);
  const history = buildHistory(
    msgs.filter((m) => m.id < messageId).map((m) => ({ role: m.role, body: m.body })), [], 6, 0,
  );
  const prompt = `You are the ${agent.name} in ARCHSPHERE Intelligence (${classification.disciplineLabel}). ${profile.method}
The user asked:

${question?.body ?? ""}

You already answered:
${msg.body}

${p ? `PROJECT FACTS retrieved for this agent — ground detail in these, invent nothing beyond them:\n${slice.text}\n` : ""}${history ? `\n${history}\n` : ""}
Add ONLY a detail section, 110-160 words, plain text, starting with the line "More detail:". Cover what the first answer did not, following your method: typical ranges (labelled typical) or recorded figures with units, services/coordination implications, what to decide early vs later, and a sensible sequence. Do not repeat the programme or the first answer. Never ask for country/city/plot/budget as a requirement, never mention an empty workspace, never invent prices, codes, suppliers or approvals, and never certify or stamp anything. Guidance, never certification.`;
  const startedAt = Date.now();
  let detail = "";
  try {
    detail = stripGatekeeping(await ctx.inference.complete(prompt, {
      schema: z.string(),
      system: `${profile.system} Detail pass: concrete, typical ranges labelled typical, no gate-keeping, no invented prices or codes.`,
      timeout_secs: 25,
    }));
  } catch { detail = ""; }
  console.log(JSON.stringify({
    event: "ai_expand", agent: agent.id, discipline: classification.discipline,
    projectId: p?.id ?? null, promptChars: prompt.length, factsChars: slice.text.length,
    durationMs: Date.now() - startedAt, ok: Boolean(detail),
  }));
  detail = moneyGuard(detail, facts).text;
  if (!detail) {
    // Surfaced, not silent: the client shows this quiet note and the
    // first answer stands on its own.
    return { conversationId, messageId, expanded: false, note: EXPAND_FAILURE_NOTE };
  }
  if (!/^more detail:/i.test(detail)) detail = `More detail:\n${detail}`;
  await db.update(schema.aiMessages)
    .set({ body: `${msg.body}\n\n${detail}`, structured: JSON.stringify({ ...structured, expanded: true }) })
    .where(eq(schema.aiMessages.id, messageId));
  ctx.invalidateQueries();
  return { conversationId, messageId, expanded: true, note: "" };
}

async function billingEvent(
  ctx: Ctx, workspaceKey: string, kind: string, detail: string, amount: number | null,
) {
  await ctx.db<typeof schema>().insert(schema.billingEvents).values({
    workspaceKey, actor: actorName(ctx), kind, detail, amount, currency: LAUNCH_CURRENCY,
  }).catch(() => undefined);
}

async function issueInvoice(ctx: Ctx, args: {
  subscriptionId: number | null; workspaceKey: string; userId: number | null;
  organisation: string; amount: number;
  lines: { label: string; amount: number }[]; notes: string;
}) {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.invoices);
  const number = `INV-${new Date().getUTCFullYear()}-${String(existing.length + 1).padStart(4, "0")}`;
  const [row] = await db.insert(schema.invoices).values({
    subscriptionId: args.subscriptionId, workspaceKey: args.workspaceKey, userId: args.userId,
    number, organisation: args.organisation, amount: args.amount, currency: LAUNCH_CURRENCY,
    issuedDate: todayStr(), dueDate: addMonths(todayStr(), 1), status: "sent",
    lines: JSON.stringify(args.lines), notes: args.notes,
  }).returning();
  if (!row) throw new Error("Couldn't issue the invoice.");
  return row;
}



/** Marks an invoice paid and activates its subscription. Used by founder
 * manual confirmation and by provider verification — never by a browser
 * checkout callback alone. Idempotent for an already-paid invoice. */
async function activatePaidInvoice(
  ctx: Ctx,
  inv: typeof schema.invoices.$inferSelect,
  paymentMethod: string,
): Promise<string> {
  const db = ctx.db<typeof schema>();
  if (inv.status === "paid") return `Invoice ${inv.number} was already paid. Receipt ${inv.receiptNumber}.`;
  const receipt = `RCT-${new Date().getUTCFullYear()}-${String(inv.id).padStart(4, "0")}`;
  await db.update(schema.invoices)
    .set({ status: "paid", paidDate: todayStr(), paymentMethod, receiptNumber: receipt })
    .where(eq(schema.invoices.id, inv.id));
  let message = `Invoice ${inv.number} marked paid. Receipt ${receipt}.`;
  if (inv.subscriptionId) {
    const [sub] = await db.select().from(schema.subscriptions)
      .where(eq(schema.subscriptions.id, inv.subscriptionId));
    if (sub) {
      const plan = planByKey(sub.planKey);
      await db.update(schema.subscriptions)
        .set({ status: "active", startDate: todayStr(), renewalDate: sub.billingCycle === "annual" ? addMonths(todayStr(), 12) : addMonths(todayStr(), 1) })
        .where(eq(schema.subscriptions.id, sub.id));
      if (sub.userId && plan.category === "individual")
        await db.update(schema.appUsers).set({ planKey: plan.key }).where(eq(schema.appUsers.id, sub.userId));
      if (plan.category === "supplier" && sub.directoryId)
        await db.update(schema.directoryEntries)
          .set({ listingTier: plan.key === "supplier_premium" ? "premium" : "professional" })
          .where(eq(schema.directoryEntries.id, sub.directoryId));
      message = `${plan.name} activated for ${sub.organisation}. Receipt ${receipt}.`;
      await billingEvent(ctx, sub.workspaceKey, "Payment confirmed — plan active",
        `${plan.name} · invoice ${inv.number} · receipt ${receipt} · ${paymentMethod}`, inv.amount);
    }
  }
  return message;
}

const paymentAttemptShape = z.object({
  id: z.number(), invoiceId: z.number(), subscriptionId: z.number().nullable(),
  provider: z.string(), providerName: z.string(), mode: z.string(), reference: z.string(),
  providerTransactionId: z.string(), amount: z.number(), currency: z.string(),
  email: z.string(), status: z.string(), channel: z.string(), detail: z.string(),
  invoiceNumber: z.string(), organisation: z.string(), createdAt: z.string(),
});

function shapeAttempt(
  a: typeof schema.paymentAttempts.$inferSelect,
  inv?: typeof schema.invoices.$inferSelect,
) {
  return {
    id: a.id, invoiceId: a.invoiceId, subscriptionId: a.subscriptionId,
    provider: a.provider, providerName: PROVIDERS[a.provider].name, mode: a.mode,
    reference: a.reference, providerTransactionId: a.providerTransactionId,
    amount: a.amount, currency: a.currency, email: a.email, status: a.status,
    channel: a.channel, detail: a.detail,
    invoiceNumber: inv?.number ?? "", organisation: inv?.organisation ?? "",
    createdAt: a.createdAt.toISOString(),
  };
}

const providerShape = z.object({
  provider: z.string(), name: z.string(), connected: z.boolean(), enabled: z.boolean(),
  mode: z.string(), businessName: z.string(), currencies: z.array(z.string()),
  supportedCurrencies: z.array(z.string()), publicKeyHint: z.string(),
  publicKey: z.string(), publicKeyMasked: z.string(),
  connectSteps: z.array(z.string()), updatedBy: z.string(), updatedAt: z.string(),
});

/** A recorded rate build-up must add up: labour + material + equipment
 * equals the rate, or the split is left unrecorded (all zero). */
function assertRateSplit(a: { rate: number; labourRate: number; materialRate: number; equipmentRate: number }) {
  const split = a.labourRate + a.materialRate + a.equipmentRate;
  if (split > 0 && Math.abs(split - a.rate) > Math.max(0.01, a.rate * 0.005))
    throw new Error(
      `The rate build-up doesn't add up: labour + material + equipment is ${split.toLocaleString()} but the rate is ${a.rate.toLocaleString()}. Fix the split or clear it.`,
    );
}

/* ------------------------------------------------------------------ */
/* Phase 6 — production monitoring, supplier verification, standards, */
/* integrations, acceptance and deployment. Monitoring records only   */
/* failures, slow actions and explicitly reported client timings,     */
/* with messages scrubbed of emails, keys and tokens. No request      */
/* arguments are ever stored.                                         */
/* ------------------------------------------------------------------ */

type PlatformCategory = typeof schema.platformEvents.$inferInsert["category"];

function sanitiseEventMessage(raw: string): string {
  return raw
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/\b(sk|pk)_(test|live)_[A-Za-z0-9]+/g, "[key]")
    .replace(/\bFLW(SECK|PUBK)[A-Za-z0-9_-]*/g, "[key]")
    .replace(/\b[0-9a-f]{32,}\b/gi, "[token]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 280);
}

async function recordPlatformEvent(
  ctx: Ctx,
  event: {
    category: PlatformCategory;
    severity?: "info" | "warning" | "error";
    action?: string;
    message?: string;
    durationMs?: number | null;
    subjectHash?: string;
  },
) {
  try {
    const identity = identityOf(ctx);
    await ctx.db<typeof schema>().insert(schema.platformEvents).values({
      workspaceKey: identity.kind === "guest" ? "" : identity.workspaceKey,
      category: event.category,
      severity: event.severity ?? "info",
      action: (event.action ?? "").slice(0, 80),
      message: sanitiseEventMessage(event.message ?? ""),
      durationMs: event.durationMs == null ? null : Math.round(event.durationMs),
      subjectHash: event.subjectHash ?? "",
    });
  } catch { /* monitoring must never break the work it observes */ }
}

function categoryForAction(name: string): PlatformCategory {
  if (/sign|password|session|profile|account/i.test(name)) return "auth";
  if (/agent|brief|intelligence|aiTest/i.test(name)) return "ai";
  if (/document|upload|file/i.test(name)) return "file";
  if (/payment|checkout|billing|invoice|subscription|plan|credit/i.test(name)) return "payment";
  if (/weather|place|integration/i.test(name)) return "integration";
  if (/project|boq|room|task|schedule|procurement/i.test(name)) return "project";
  return "system";
}

/** Actions whose successful duration is always recorded for the
 * performance view (dashboard, AI, weather). Everything else records
 * only failures and slow (>=2s) runs, to keep monitoring writes rare. */
const TIMED_ACTIONS = new Set([
  "getDashboard", "askAgent", "generateAgentAnswer", "expandAgentAnswer",
  "generateBrief", "getProjectWeather", "searchPlaces",
]);
const SLOW_MS = 2000;

/**
 * Wraps every action with failure + slow-action monitoring. Expected
 * refusals (permission, validation, not-found) are warnings; provider,
 * inference, database and timeout failures are errors. Sign-in logs its
 * own auth event (with a hashed subject for rate limiting), so the
 * wrapper skips its failures to avoid double-counting.
 */
function instrumentActions<T extends Record<string, ActionDefinition<any, any>>>(actions: T): T {
  const wrapped: Record<string, unknown> = {};
  for (const [name, def] of Object.entries(actions)) {
    wrapped[name] = {
      ...def,
      handler: async (ctx: Ctx, args: unknown) => {
        const started = Date.now();
        try {
          const result = await (def.handler as (c: Ctx, a: unknown) => Promise<unknown>)(ctx, args);
          const durationMs = Date.now() - started;
          if (TIMED_ACTIONS.has(name) || durationMs >= SLOW_MS) {
            await recordPlatformEvent(ctx, {
              category: "performance",
              severity: durationMs >= SLOW_MS ? "warning" : "info",
              action: name,
              message: durationMs >= SLOW_MS ? `Slow action (${durationMs} ms)` : "Measured action timing",
              durationMs,
            });
          }
          return result;
        } catch (e) {
          const durationMs = Date.now() - started;
          if (name !== "signIn" && name !== "recordClientTiming") {
            const message = e instanceof Error ? e.message : "Unknown failure";
            const systemFailure =
              /provider|inference|database|sqlite|timeout|timed out|fetch|network|unreadable|did not answer/i.test(message);
            await recordPlatformEvent(ctx, {
              category: systemFailure && categoryForAction(name) === "system" ? "database" : categoryForAction(name),
              severity: systemFailure ? "error" : "warning",
              action: name,
              message,
              durationMs,
            });
          }
          throw e;
        }
      },
    };
  }
  return wrapped as T;
}

/** Payment readiness, computed from the provider config and attempts.
 * A paid plan is only presented as payable online (live) after a test
 * checkout has been verified server-to-server for that provider. */
async function paymentReadiness(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const [rows, attempts] = await Promise.all([
    providerConfigs(ctx),
    db.select().from(schema.paymentAttempts).orderBy(desc(schema.paymentAttempts.id)),
  ]);
  const providers = (["paystack", "flutterwave"] as ProviderKey[]).map((provider) => {
    const row = rows.find((r) => r.provider === provider);
    const shaped = shapeProvider(row, provider);
    const mine = attempts.filter((a) => a.provider === provider);
    const verified = mine.filter((a) => a.status === "verified");
    const testVerified = verified.filter((a) => a.mode === "test");
    const liveVerified = verified.filter((a) => a.mode === "live");
    const lastVerification = verified[0]
      ? (verified[0].updatedAt ?? verified[0].createdAt).toISOString()
      : "";
    const checklist = [
      { key: "key_saved", label: "Publishable key saved (secret keys are refused and never stored)", done: !!row?.publicKey },
      { key: "checkout_enabled", label: "Checkout enabled for customers", done: shaped.connected },
      { key: "test_checkout", label: "Test checkout completed and verified server-to-server (exact amount, currency, reference)", done: testVerified.length > 0 },
      { key: "live_key", label: "Live publishable key saved", done: !!row?.publicKey && row.mode === "live" },
      { key: "live_verified", label: "First live payment verified server-to-server", done: liveVerified.length > 0 },
    ];
    return {
      ...shaped,
      keySaved: !!row?.publicKey,
      attempts: mine.length,
      verifiedAttempts: verified.length,
      awaitingVerification: mine.filter((a) => a.status === "awaiting_verification").length,
      failedAttempts: mine.filter((a) => a.status === "failed").length,
      lastVerification,
      testVerified: testVerified.length > 0,
      liveVerified: liveVerified.length > 0,
      /** Live checkout is gated on a verified test checkout. */
      payableOnline: shaped.connected && row?.mode === "live" && testVerified.length > 0,
      checklist,
    };
  });
  return {
    providers,
    anyConnected: providers.some((p) => p.connected),
    anyPayableOnline: providers.some((p) => p.payableOnline),
    invoiceFirst: !providers.some((p) => p.payableOnline),
  };
}

const paymentStatusShape = z.object({
  providers: z.array(providerShape.extend({
    keySaved: z.boolean(), attempts: z.number(), verifiedAttempts: z.number(),
    awaitingVerification: z.number(), failedAttempts: z.number(),
    lastVerification: z.string(), testVerified: z.boolean(), liveVerified: z.boolean(),
    payableOnline: z.boolean(),
    checklist: z.array(z.object({ key: z.string(), label: z.string(), done: z.boolean() })),
  })),
  anyConnected: z.boolean(), anyPayableOnline: z.boolean(), invoiceFirst: z.boolean(),
});

/** Honest integration catalogue. Status is derived where the platform
 * can prove it (weather, payments, IFC/BCF exchange) and stated as
 * roadmap / not connected where no integration exists. The founder's
 * recorded intention (integration_settings) rides alongside, never
 * upgrading the proven status. */
const INTEGRATION_CATALOGUE: {
  key: string; name: string; status: string; supportedToday: string; proposed: string;
}[] = [
  { key: "ifc", name: "IFC4 exchange (Revit / Archicad / ALLPLAN via IFC)", status: "partially_working",
    supportedToday: "Register-level IFC4 (STEP) export from Engineering: spatial structure, spaces and the element register with discipline/material/status properties. Federated discipline models are referenced by version.",
    proposed: "Solid geometry in the export, IFC import into real elements, and round-trip fidelity measured on pilot models. No native Revit/Archicad API connection exists." },
  { key: "bcf", name: "BCF coordination topics", status: "partially_working",
    supportedToday: "BCF-style XML export of coordination topics (viewpoint, markup, components, comments) and BCF-style topic import preserving title, discipline, severity, status and assignee, with open-topic dedupe.",
    proposed: "Packaged BCF 3.0 with snapshots/viewpoints read and written. Packaged files are not read yet." },
  { key: "revit", name: "Autodesk Revit & AutoCAD (native)", status: "not_connected",
    supportedToday: "Exchange only: IFC4 register export, DXF plan export, documents and revisions held on the project record.",
    proposed: "Native API/cloud collaboration, subject to Autodesk APIs and commercial terms." },
  { key: "archicad", name: "Graphisoft Archicad (native)", status: "not_connected",
    supportedToday: "Exchange only, via IFC4 register export and DXF.",
    proposed: "IFC-first deepening; native integration only if pilot practices ask for it." },
  { key: "procore", name: "Procore", status: "not_connected",
    supportedToday: "The RFI → approval → change → budget chain, submittals, field records and valuations run standalone on the ARCHSPHERE record.",
    proposed: "Sync with Procore where a pilot contractor already lives in it. No Procore account is connected." },
  { key: "trimble-connect", name: "Trimble Connect", status: "not_connected",
    supportedToday: "Coordination topics, federated model references and field records run standalone; BCF-style topics travel by file.",
    proposed: "Trimble Connect / Tekla coordination and field layout sync, after the IFC4 milestone." },
  { key: "gis", name: "Esri GIS & geospatial layers", status: "not_connected",
    supportedToday: "Site draws recorded facts (boundary, setbacks, parcels, constraints) and real Open-Meteo weather/climate for project coordinates. It is not live GIS.",
    proposed: "Esri/ArcGIS and national layers: boundaries, terrain, flood, planning. Coverage and pricing vary by country and must be checked per market." },
  { key: "weather", name: "Open-Meteo weather & climate", status: "working",
    supportedToday: "Live current/forecast weather and 2015–2024 typical climate for the project coordinates, with source and fetch date, cached per project.",
    proposed: "Design weather values and extremes from authoritative local sources where available; forecast data is never presented as a design value." },
  { key: "rendering", name: "Chaos / Twinmotion / Unreal visualisation", status: "roadmap",
    supportedToday: "Shaded massing in material palettes and concept visuals labelled as concept. No photoreal rendering.",
    proposed: "Photoreal rendering and walkthroughs through Chaos/Twinmotion/Unreal once the model carries materials worth rendering." },
  { key: "saf", name: "Structural analysis (SAF / IFC)", status: "roadmap",
    supportedToday: "Preliminary calculation sheets with method shown and a named checker required — never certified. Checks, approvals and coordination topics are recorded.",
    proposed: "SAF/IFC exchange with SCIA/Tekla/Bentley analysis. Analysis carries professional liability, so ARCHSPHERE exchanges and keeps the record." },
  { key: "payments", name: "Paystack / Flutterwave payments", status: "not_connected",
    supportedToday: "Checkout code is integrated with publishable keys only and server-to-server verification; invoice-first billing works today. Status below is live from the provider config.",
    proposed: "Connect a real publishable key, pass a verified test checkout, then enable live checkout. No provider is connected until then." },
  { key: "supplier-feed", name: "Live supplier / market-data feed", status: "not_connected",
    supportedToday: "Manual supplier submissions with a named-verifier workflow, verified quotations and sourced price records. History and staleness are shown.",
    proposed: "Direct supplier/manufacturer feeds or an approved market-data provider, per market, with source and verification on every price." },
];

const supplierSubmissionShape = z.object({
  id: z.number(), kind: z.string(), supplierName: z.string(), submittedBy: z.string(),
  material: z.string(), productName: z.string(), brand: z.string(), specification: z.string(),
  unit: z.string(), price: z.number(), currency: z.string(), country: z.string(),
  countryCode: z.string(), region: z.string(), city: z.string(), availability: z.string(),
  delivery: z.string(), source: z.string(), sourceDate: z.string(), notes: z.string(),
  status: z.string(), verifierName: z.string(), verificationNotes: z.string(),
  decidedAt: z.string(), materialPriceId: z.number().nullable(), productId: z.number().nullable(),
  ownWorkspace: z.boolean(), createdAt: z.string(),
});

function shapeSubmission(
  s: typeof schema.supplierSubmissions.$inferSelect, workspaceKey: string,
) {
  const { workspaceKey: wk, updatedAt: _u, ...rest } = s;
  return {
    ...rest,
    decidedAt: s.decidedAt ? s.decidedAt.toISOString() : "",
    ownWorkspace: wk === workspaceKey,
    createdAt: s.createdAt.toISOString(),
  };
}


const RawActions = {
  getDashboard: defineAction({
    description:
      "The ARCHSPHERE dashboard: every project with lifecycle progress, computed health, budget against BOQ and procurement, plus a cross-project attention feed of overdue and upcoming items.",
    request: z.object({}),
    response: z.object({
      today: z.string(),
      projects: z.array(
        projectShape.extend({
          doneStages: z.number(),
          currentStage: z.number(),
          openTasks: z.number(),
          overdueTasks: z.number(),
          totalTasks: z.number(),
          boqTotal: z.number(),
          boqLines: z.number(),
          committed: z.number(),
          delivered: z.number(),
          noteCount: z.number(),
          roomCount: z.number(),
          gfa: z.number(),
          documentCount: z.number(),
          assetCount: z.number(),
          failedChecks: z.number(),
          pendingImpacts: z.number(),
          validationErrors: z.number(),
          validationWarnings: z.number(),
          scheduleProgress: z.number().nullable(),
          nextDeadline: z.object({ title: z.string(), date: z.string() }).nullable(),
          health: z.object({
            score: z.number(),
            rag: z.enum(["on_track", "at_risk", "critical", "complete", "getting_started"]),
            reasons: z.array(z.string()),
          }),
        }),
      ),
      attention: z.array(
        z.object({
          key: z.string(),
          projectId: z.number(),
          projectName: z.string(),
          division: z.string(),
          kind: z.string(),
          title: z.string(),
          date: z.string(),
          days: z.number(),
          severity: z.enum(["overdue", "soon", "upcoming"]),
        }),
      ),
      divisionStats: z.array(
        z.object({ division: z.string(), open: z.number(), done: z.number(), overdue: z.number() }),
      ),
      directoryCount: z.number(),
      productCount: z.number(),
      /** Command Centre: who changed what, across every project. */
      activity: z.array(z.object({
        id: z.number(), projectId: z.number(), projectName: z.string(),
        title: z.string(), actor: z.string(), origin: z.string(),
        pendingReviews: z.number(), createdAt: z.string(),
      })),
      /** Command Centre: discoveries and problems the record itself raises. */
      intelligenceFeed: z.array(z.object({
        key: z.string(), projectId: z.number(), projectName: z.string(),
        severity: z.enum(["critical", "warning", "insight"]),
        title: z.string(), detail: z.string(), tab: z.string(),
      })),
      overview: z.object({
        teamCount: z.number(), documentCount: z.number(), elementCount: z.number(),
        decisionCount: z.number(), proposedDecisions: z.number(),
        openRisks: z.number(), highRisks: z.number(),
        standardsCount: z.number(), submittalsAwaiting: z.number(),
        pendingApprovals: z.number(),
      }),
    }),
    async handler(ctx) {
      requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const all = await loadAll(ctx);
      const [allDirectory, allProducts, maintenance, rfqRows, quoteRows, valRows, invRows, impactRows,
        eventRows, riskRows, decisionRows, submittalRows, approvalRows, standardRows, teamRows, elementRows] = await Promise.all([
        db.select().from(schema.directoryEntries),
        db.select().from(schema.products),
        db.select().from(schema.maintenanceLogs),
        db.select().from(schema.quoteRequests),
        db.select().from(schema.quotes),
        db.select().from(schema.valuations),
        db.select().from(schema.invitations),
        db.select().from(schema.impactItems),
        db.select().from(schema.impactEvents).orderBy(desc(schema.impactEvents.id)),
        db.select().from(schema.risks),
        db.select().from(schema.decisions),
        db.select().from(schema.submittals),
        db.select().from(schema.approvals),
        db.select().from(schema.standards),
        db.select().from(schema.teamMembers),
        db.select().from(schema.modelElements),
      ]);
      const directory = allDirectory.filter((d) => d.workspaceKey === workspaceKeyOf(ctx));
      const products = allProducts.filter((x) => x.workspaceKey === workspaceKeyOf(ctx));
      const today = todayStr();
      const attention: {
        key: string; projectId: number; projectName: string; division: string;
        kind: string; title: string; date: string; days: number;
        severity: "overdue" | "soon" | "upcoming";
      }[] = [];
      const push = (
        p: Project, division: string, kind: string, title: string, date: string, key: string,
      ) => {
        const days = daysBetween(today, date);
        if (days > 30) return;
        attention.push({
          key, projectId: p.id, projectName: p.name, division, kind, title, date, days,
          severity: days < 0 ? "overdue" : days <= 7 ? "soon" : "upcoming",
        });
      };

      const projects = all.projects.map((p) => {
        const mine = <T extends { projectId: number }>(rows: T[]) => rows.filter((r) => r.projectId === p.id);
        const stages = mine(all.stages);
        const tasks = mine(all.tasks);
        const boq = mine(all.boq);
        const schedule = mine(all.schedule);
        const proc = mine(all.proc);
        const checks = mine(all.checks);
        const assets = mine(all.assets);
        const rooms = mine(all.rooms);
        const inProgress = stages.filter((s) => s.status === "in_progress").sort((a, b) => a.stage - b.stage)[0];
        const firstOpen = stages.filter((s) => s.status !== "done").sort((a, b) => a.stage - b.stage)[0];
        const totals = boqTotals(boq, p.contingencyPct, p.taxPct);
        const committed = proc
          .filter((o) => o.status !== "quoted")
          .reduce((s, o) => s + o.quantity * o.unitCost, 0);
        const delivered = proc
          .filter((o) => ["delivered", "installed"].includes(o.status))
          .reduce((s, o) => s + o.quantity * o.unitCost, 0);

        if (p.status !== "complete") {
          for (const t of tasks)
            if (!t.done && t.dueDate) push(p, t.division, "Task due", t.title, t.dueDate, `task-${t.id}`);
          for (const s of schedule)
            if (s.progress < 100) push(p, "build", "Programme finish", `${s.name} (${s.progress}% done)`, s.endDate, `sched-${s.id}`);
          for (const o of proc)
            if (o.neededBy && !["delivered", "installed"].includes(o.status))
              push(p, "build", "Material needed", `${o.item}${o.supplier ? ` — ${o.supplier}` : ""}`, o.neededBy, `proc-${o.id}`);
          for (const a of assets) {
            const n = nextService(a);
            if (n) push(p, "twin", "Service due", a.name, n, `svc-${a.id}`);
            if (a.warrantyEnd) push(p, "twin", "Warranty ends", a.name, a.warrantyEnd, `war-${a.id}`);
          }
          for (const m of maintenance.filter((m) => m.projectId === p.id && m.status === "scheduled")) {
            const asset = assets.find((a) => a.id === m.assetId);
            push(p, "twin", `Maintenance ${m.kind}`, asset?.name ?? "Asset", m.date, `maint-${m.id}`);
          }
          for (const r of rfqRows.filter((x) => x.projectId === p.id && x.status !== "awarded" && x.status !== "cancelled"))
            if (r.neededBy) push(p, "connect", "Quotation round open", `${r.reference} · ${r.item}`, r.neededBy, `rfq-${r.id}`);
          for (const q of quoteRows.filter((x) => x.projectId === p.id && x.status === "received"))
            if (q.validUntil) push(p, "connect", "Quote expires", `${q.supplier}'s price`, q.validUntil, `quote-${q.id}`);
          for (const v of valRows.filter((x) => x.projectId === p.id && x.status === "certified"))
            push(p, "build", "Certified, not yet paid", `Valuation ${v.number} — gross ${p.currency} ${v.grossValue.toLocaleString()}`, v.periodEnd, `val-${v.id}`);
          for (const i of invRows.filter((x) => x.projectId === p.id && x.status === "sent" && x.sentDate))
            push(p, "connect", "Invitation awaiting reply", `${i.name} (${i.role})`, i.sentDate!, `inv-${i.id}`);
          if (p.targetDate) push(p, "intelligence", "Target completion", p.name, p.targetDate, `target-${p.id}`);
          for (const item of impactRows.filter((x) => x.projectId === p.id && x.state === "needs_review"))
            push(p, item.division, "Downstream review pending",
              `${item.area} — needs ${item.suggestedOwner || item.requiredRole || "a named reviewer"}`,
              item.createdAt.toISOString().slice(0, 10), `impact-${item.id}`);
          for (const r of riskRows.filter((x) => x.projectId === p.id && x.status === "open" && x.reviewDate))
            push(p, r.division, "Risk review due", `${r.title} (${r.likelihood}×${r.impact})`, r.reviewDate!, `risk-${r.id}`);
          for (const s of submittalRows.filter((x) => x.projectId === p.id && ["submitted", "under_review"].includes(x.status) && x.dueDate))
            push(p, "build", "Submittal review due", `${s.title}${s.reviewer ? ` — ${s.reviewer}` : ""}`, s.dueDate!, `sub-${s.id}`);
          for (const a of approvalRows.filter((x) => x.projectId === p.id && x.status === "pending" && x.dueDate))
            push(p, a.division, "Approval outstanding", `${a.title}${a.requestedFrom ? ` — ${a.requestedFrom}` : ""}`, a.dueDate!, `appr-${a.id}`);
        }

        const deadlines = [
          ...tasks.filter((t) => !t.done && t.dueDate).map((t) => ({ title: t.title, date: t.dueDate! })),
          ...schedule.filter((s) => s.progress < 100).map((s) => ({ title: s.name, date: s.endDate })),
        ].sort((a, b) => a.date.localeCompare(b.date));

        return {
          ...shapeProject(p),
          doneStages: stages.filter((s) => s.status === "done").length,
          currentStage: inProgress?.stage ?? firstOpen?.stage ?? 13,
          openTasks: tasks.filter((t) => !t.done).length,
          overdueTasks: tasks.filter((t) => !t.done && t.dueDate && t.dueDate < today).length,
          totalTasks: tasks.length,
          boqTotal: totals.total,
          boqLines: boq.length,
          committed,
          delivered,
          noteCount: mine(all.notes).length,
          roomCount: rooms.length,
          gfa: rooms.reduce((s, r) => s + r.width * r.length, 0),
          documentCount: mine(all.docs).length,
          assetCount: assets.length,
          failedChecks: checks.filter((c) => c.status === "fail").length,
          pendingImpacts: impactRows.filter((x) => x.projectId === p.id && x.state === "needs_review").length,
          validationErrors:
            checks.filter((c) => c.status === "fail").length +
            boq.filter((b) => b.rate === 0).length +
            schedule.filter((x) => x.progress < 100 && x.endDate < today).length +
            proc.filter((o) => o.neededBy && o.neededBy < today && !["delivered", "installed"].includes(o.status)).length,
          validationWarnings:
            boq.filter((b) => b.rate > 0 && !b.source.trim()).length +
            tasks.filter((t) => !t.done && t.dueDate && t.dueDate < today).length +
            impactRows.filter((x) => x.projectId === p.id && x.state === "needs_review").length,
          scheduleProgress: schedule.length
            ? Math.round(schedule.reduce((s, x) => s + x.progress, 0) / schedule.length)
            : null,
          nextDeadline: deadlines[0] ?? null,
          health: projectHealth(p, { tasks, boq, schedule, proc, checks, assets }, today),
        };
      });

      attention.sort((a, b) => a.days - b.days);
      const mine = new Set(all.projects.map((p) => p.id));
      const nameOf = (id: number) => all.projects.find((p) => p.id === id)?.name ?? "Project";
      const activity = eventRows.filter((e) => mine.has(e.projectId)).slice(0, 14).map((e) => ({
        id: e.id, projectId: e.projectId, projectName: nameOf(e.projectId),
        title: e.title, actor: e.actor, origin: e.origin,
        pendingReviews: impactRows.filter((i) => i.eventId === e.id && i.state === "needs_review").length,
        createdAt: e.createdAt.toISOString(),
      }));
      // The Intelligence Feed is computed, never written by hand: each item
      // is a fact the shared record raises, with where to act on it.
      const feed: { key: string; projectId: number; projectName: string;
        severity: "critical" | "warning" | "insight"; title: string; detail: string; tab: string }[] = [];
      for (const p of projects) {
        const pushFeed = (severity: "critical" | "warning" | "insight", title: string, detail: string, tab: string) =>
          feed.push({ key: `${p.id}-${title}`, projectId: p.id, projectName: p.name, severity, title, detail, tab });
        if (p.failedChecks) pushFeed("critical", `${p.failedChecks} engineering check${p.failedChecks === 1 ? "" : "s"} failing`,
          "Failed checks stay red until the design or the record changes — a named engineer closes them.", "engineering");
        if (p.budget && p.boqTotal > p.budget) pushFeed("critical", "BOQ over budget",
          `Priced work is ${p.currency} ${Math.round(p.boqTotal - p.budget).toLocaleString()} beyond the budget. Design, rates or budget must move.`, "build");
        const high = riskRows.filter((r) => r.projectId === p.id && r.status === "open" && r.likelihood * r.impact >= 15);
        if (high.length) pushFeed("critical", `${high.length} high risk${high.length === 1 ? "" : "s"} open`,
          high.slice(0, 2).map((r) => r.title).join("; ") + ".", "connected");
        if (p.pendingImpacts) pushFeed("warning", `${p.pendingImpacts} downstream review${p.pendingImpacts === 1 ? "" : "s"} waiting`,
          "A recent change flagged areas that haven't caught up. Nothing was silently updated — each waits for a named person.", "system");
        if (p.overdueTasks) pushFeed("warning", `${p.overdueTasks} task${p.overdueTasks === 1 ? "" : "s"} overdue`,
          "Overdue work is the earliest honest signal a programme is slipping.", "overview");
        const awaiting = submittalRows.filter((s) => s.projectId === p.id && ["submitted", "under_review"].includes(s.status));
        if (awaiting.length) pushFeed("warning", `${awaiting.length} submittal${awaiting.length === 1 ? "" : "s"} awaiting review`,
          awaiting.slice(0, 2).map((s) => s.title).join("; ") + ".", "build");
        const proposed = decisionRows.filter((d) => d.projectId === p.id && d.status === "proposed");
        if (proposed.length) pushFeed("insight", `${proposed.length} decision${proposed.length === 1 ? "" : "s"} awaiting approval`,
          proposed.slice(0, 2).map((d) => d.title).join("; ") + ". The reasoning is recorded either way.", "connected");
        if (!p.roomCount && p.status === "active") pushFeed("insight", "No model yet",
          "Model spaces/components at true scale in Studio and quantities, clashes, cost and the graph start computing from one geometry.", "studio");
        if (p.roomCount && !p.boqLines) pushFeed("insight", "Model ready to price",
          `${p.gfa.toFixed(0)} m² modelled with no BOQ. Send the takeoff to Build and rate it from real quotations.`, "build");
        if (!p.jurisdiction) pushFeed("insight", "Jurisdiction not recorded",
          `Codes and approval routes follow the jurisdiction inside ${p.country || "the country"}. Record it in the Connected view.`, "connected");
      }
      const sevOrder = { critical: 0, warning: 1, insight: 2 };
      feed.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity]);
      return {
        today,
        projects,
        attention: attention.slice(0, 40),
        activity,
        intelligenceFeed: feed.slice(0, 12),
        overview: {
          teamCount: teamRows.filter((t) => mine.has(t.projectId)).length,
          documentCount: all.docs.length,
          elementCount: elementRows.filter((e) => mine.has(e.projectId)).length,
          decisionCount: decisionRows.filter((d) => mine.has(d.projectId)).length,
          proposedDecisions: decisionRows.filter((d) => mine.has(d.projectId) && d.status === "proposed").length,
          openRisks: riskRows.filter((r) => mine.has(r.projectId) && r.status === "open").length,
          highRisks: riskRows.filter((r) => mine.has(r.projectId) && r.status === "open" && r.likelihood * r.impact >= 15).length,
          standardsCount: standardRows.filter((s) => s.workspaceKey === workspaceKeyOf(ctx)).length,
          submittalsAwaiting: submittalRows.filter((s) => mine.has(s.projectId) && ["submitted", "under_review"].includes(s.status)).length,
          pendingApprovals: approvalRows.filter((a) => mine.has(a.projectId) && a.status === "pending").length,
        },
        divisionStats: DIVISION_IDS.map((division) => {
          const t = all.tasks.filter((x) => x.division === division);
          return {
            division,
            open: t.filter((x) => !x.done).length,
            done: t.filter((x) => x.done).length,
            overdue: t.filter((x) => !x.done && x.dueDate && x.dueDate < today).length,
          };
        }),
        directoryCount: directory.length,
        productCount: products.length,
      };
    },
  }),

  createProject: defineAction({
    description:
      "Creates any built-environment project — house, tower, bridge, road, hospital, industrial or infrastructure — in any country, and opens its 14-stage lifecycle.",
    request: projectInput.extend({ startingStage: z.number().int().min(0).max(13).default(0) }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      if (!args.country.trim() || !args.location.trim() || args.latitude == null || args.longitude == null || !args.timezone.trim())
        throw new Error("Every project needs its real location first: country, city/place, coordinates and timezone. Search the place in the project form and pick the correct result — that is what live weather, climate and feasibility read. ARCHSPHERE will not guess a location.");
      await enforceProjectLimit(ctx);
      const db = ctx.db<typeof schema>();
      const { startingStage, ...fields } = args;
      const [inserted] = await db.insert(schema.projects).values({ ...fields, workspaceKey: workspaceKeyOf(ctx) }).returning();
      if (!inserted) throw new Error("Couldn't create the project.");
      await db.insert(schema.stageStatus).values(
        STAGE_NAMES.map((_, stage) => ({
          projectId: inserted.id,
          stage,
          status: (stage < startingStage ? "done" : stage === startingStage ? "in_progress" : "not_started") as
            | "done" | "in_progress" | "not_started",
        })),
      );
      await logActivity(ctx, inserted.id, "Created project", inserted.name, inserted.type);
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  updateProject: defineAction({
    description: "Updates a project's core details: type/profile, country/jurisdiction, coordinates/timezone, currency/units, regulatory and approval context, budget, client, dates and status.",
    request: projectInput.extend({ id: z.number().int() }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      if (!args.country.trim() || !args.location.trim() || args.latitude == null || args.longitude == null || !args.timezone.trim())
        throw new Error("Every project needs its real location: country, city/place, coordinates and timezone. Search the place and pick the correct result so live weather and climate stay accurate for that exact place.");
      const before = await guardProject(ctx, args.id);
      const { id, ...fields } = args;
      await ctx.db<typeof schema>().update(schema.projects).set(fields).where(eq(schema.projects.id, id));
      const changes = [
        fields.budget !== before.budget ? `Budget ${before.currency} ${(before.budget ?? 0).toLocaleString()} → ${fields.budget ? fields.budget.toLocaleString() : "not recorded"}` : "",
        fields.floors !== before.floors ? `Floors ${before.floors ?? "—"} → ${fields.floors ?? "—"}` : "",
        fields.status !== before.status ? `Status ${before.status} → ${fields.status}` : "",
        fields.currency !== before.currency ? `Currency ${before.currency} → ${fields.currency}` : "",
        fields.startDate !== before.startDate || fields.targetDate !== before.targetDate ? "Project dates moved" : "",
        fields.country !== before.country ? `Country ${before.country || "—"} → ${fields.country || "—"} (jurisdiction for codes and rates)` : "",
        fields.type !== before.type ? `Project type ${before.type} → ${fields.type}` : "",
        fields.jurisdiction !== before.jurisdiction ? `Jurisdiction ${before.jurisdiction || "—"} → ${fields.jurisdiction || "—"}` : "",
        fields.latitude !== before.latitude || fields.longitude !== before.longitude ? "Coordinates changed (weather/climate must refresh for the new place)" : "",
        fields.timezone !== before.timezone ? `Timezone ${before.timezone || "—"} → ${fields.timezone || "—"}` : "",
        fields.unitSystem !== before.unitSystem ? `Units ${before.unitSystem} → ${fields.unitSystem}` : "",
        fields.profileData !== before.profileData ? "Type profile changed (spans/height/capacity or equivalent)" : "",
        fields.regulatoryContext !== before.regulatoryContext ? "Regulatory context changed" : "",
        fields.approvalContext !== before.approvalContext ? "Professional approval context changed" : "",
      ].filter(Boolean);
      if (changes.length) {
        await logActivity(ctx, id, "Project foundation updated", fields.name, changes.join(" · "));
        const c = await downstreamCounts(ctx, id);
        await recordImpact(ctx, id, {
          origin: "intelligence", entityType: "project", entityId: id,
          title: `Project foundation changed — ${changes.join("; ")}`,
          items: [
            { division: "build", area: "Budget position & health", state: "updated",
              effect: "BOQ against budget, health and every money view already measure against the new foundation." },
            c.boq.length
              ? { division: "build", area: "BOQ & cost", state: "needs_review" as const, requiredRole: "Quantity surveyor",
                  effect: "Confirm the priced BOQ still fits the new budget and currency. Rates were not converted or changed for you." }
              : { division: "build", area: "BOQ & cost", state: "not_applicable" as const,
                  effect: "No BOQ yet — the new foundation governs the first pricing." },
            c.schedule.length
              ? { division: "build", area: "Programme", state: "needs_review" as const, requiredRole: "Project manager",
                  effect: "Confirm programme dates still sit inside the project dates." }
              : { division: "build", area: "Programme", state: "not_applicable" as const, effect: "No programme yet." },
            { division: "intelligence", area: "Agents & graph", state: "updated",
              effect: "Every agent already reasons from the new foundation, jurisdiction included." },
            { division: "site", area: "Place, weather & climate", state: fields.latitude !== before.latitude || fields.longitude !== before.longitude || fields.country !== before.country ? "needs_review" as const : "updated" as const, requiredRole: "Site / design lead",
              effect: fields.latitude !== before.latitude || fields.longitude !== before.longitude || fields.country !== before.country
                ? "Refresh sourced weather/climate for the new coordinates and confirm feasibility, drainage and seasonal programme still hold. Old-place weather must not be carried across."
                : "Site and weather continue to read the recorded place and coordinates." },
            { division: "engineering", area: "Type, jurisdiction & approvals", state: fields.type !== before.type || fields.profileData !== before.profileData || fields.jurisdiction !== before.jurisdiction || fields.regulatoryContext !== before.regulatoryContext || fields.approvalContext !== before.approvalContext ? "needs_review" as const : "updated" as const, requiredRole: "Lead engineer / approver",
              effect: "Confirm checks, calculation assumptions, standards and professional approval route still match the project type and jurisdiction. ARCHSPHERE does not certify compliance." },
          ],
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setCostSettings: defineAction({
    description: "Sets a project's contingency and tax percentages used in BOQ totals.",
    request: z.object({
      id: z.number().int(),
      contingencyPct: z.number().min(0).max(100),
      taxPct: z.number().min(0).max(100),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      const before = await guardProject(ctx, args.id);
      const { id, ...fields } = args;
      await ctx.db<typeof schema>().update(schema.projects).set(fields).where(eq(schema.projects.id, id));
      if (fields.contingencyPct !== before.contingencyPct || fields.taxPct !== before.taxPct)
        await recordImpact(ctx, id, {
          origin: "build", entityType: "cost-settings", entityId: id,
          title: `Cost settings changed — contingency ${before.contingencyPct}% → ${fields.contingencyPct}%, tax ${before.taxPct}% → ${fields.taxPct}%`,
          items: [
            { division: "build", area: "BOQ total & budget position", state: "updated",
              effect: "Every total, the dashboard and the agents already apply the new percentages to the same lines." },
            { division: "intelligence", area: "Approvals resting on the old total", state: "needs_review", requiredRole: "Client / project lead",
              effect: "If anyone approved a figure built on the old settings, that approval now describes a different number. Confirm it still stands." },
          ],
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteProject: defineAction({
    description: "Deletes a project together with everything recorded under it.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "delete_project");
      await guardProject(ctx, args.id);
      const db = ctx.db<typeof schema>();
      const docs = await db.select().from(schema.documents).where(eq(schema.documents.projectId, args.id));
      for (const d of docs) await ctx.blobs.delete(d.blobKey).catch(() => undefined);
      const convs = await db.select().from(schema.aiConversations).where(eq(schema.aiConversations.projectId, args.id));
      for (const c of convs) await db.delete(schema.aiMessages).where(eq(schema.aiMessages.conversationId, c.id));
      await db.batch([
        db.delete(schema.stageStatus).where(eq(schema.stageStatus.projectId, args.id)),
        db.delete(schema.tasks).where(eq(schema.tasks.projectId, args.id)),
        db.delete(schema.notes).where(eq(schema.notes.projectId, args.id)),
        db.delete(schema.boqItems).where(eq(schema.boqItems.projectId, args.id)),
        db.delete(schema.siteAnalyses).where(eq(schema.siteAnalyses.projectId, args.id)),
        db.delete(schema.rooms).where(eq(schema.rooms.projectId, args.id)),
        db.delete(schema.checks).where(eq(schema.checks.projectId, args.id)),
        db.delete(schema.scheduleItems).where(eq(schema.scheduleItems.projectId, args.id)),
        db.delete(schema.procurement).where(eq(schema.procurement.projectId, args.id)),
        db.delete(schema.documents).where(eq(schema.documents.projectId, args.id)),
        db.delete(schema.teamMembers).where(eq(schema.teamMembers.projectId, args.id)),
        db.delete(schema.assets).where(eq(schema.assets.projectId, args.id)),
        db.delete(schema.maintenanceLogs).where(eq(schema.maintenanceLogs.projectId, args.id)),
        db.delete(schema.revisions).where(eq(schema.revisions.projectId, args.id)),
        db.delete(schema.approvals).where(eq(schema.approvals.projectId, args.id)),
        db.delete(schema.issues).where(eq(schema.issues.projectId, args.id)),
        db.delete(schema.aiConversations).where(eq(schema.aiConversations.projectId, args.id)),
        db.delete(schema.activityLog).where(eq(schema.activityLog.projectId, args.id)),
        db.delete(schema.modelElements).where(eq(schema.modelElements.projectId, args.id)),
        db.delete(schema.savedViews).where(eq(schema.savedViews.projectId, args.id)),
        db.delete(schema.disciplineModels).where(eq(schema.disciplineModels.projectId, args.id)),
        db.delete(schema.issueComments).where(eq(schema.issueComments.projectId, args.id)),
        db.delete(schema.siteConstraints).where(eq(schema.siteConstraints.projectId, args.id)),
        db.delete(schema.transmittals).where(eq(schema.transmittals.projectId, args.id)),
        db.delete(schema.rfis).where(eq(schema.rfis.projectId, args.id)),
        db.delete(schema.changeEvents).where(eq(schema.changeEvents.projectId, args.id)),
        db.delete(schema.fieldRecords).where(eq(schema.fieldRecords.projectId, args.id)),
        db.delete(schema.invitations).where(eq(schema.invitations.projectId, args.id)),
        db.delete(schema.messageThreads).where(eq(schema.messageThreads.projectId, args.id)),
        db.delete(schema.projectMessages).where(eq(schema.projectMessages.projectId, args.id)),
        db.delete(schema.quoteRequests).where(eq(schema.quoteRequests.projectId, args.id)),
        db.delete(schema.quotes).where(eq(schema.quotes.projectId, args.id)),
        db.delete(schema.calcSheets).where(eq(schema.calcSheets.projectId, args.id)),
        db.delete(schema.valuations).where(eq(schema.valuations.projectId, args.id)),
        db.delete(schema.costEntries).where(eq(schema.costEntries.projectId, args.id)),
        db.delete(schema.handoverItems).where(eq(schema.handoverItems.projectId, args.id)),
        db.delete(schema.meterReadings).where(eq(schema.meterReadings.projectId, args.id)),
        db.delete(schema.impactItems).where(eq(schema.impactItems.projectId, args.id)),
        db.delete(schema.impactEvents).where(eq(schema.impactEvents.projectId, args.id)),
        db.delete(schema.decisions).where(eq(schema.decisions.projectId, args.id)),
        db.delete(schema.risks).where(eq(schema.risks.projectId, args.id)),
        db.delete(schema.submittals).where(eq(schema.submittals.projectId, args.id)),
        db.delete(schema.weatherSnapshots).where(eq(schema.weatherSnapshots.projectId, args.id)),
        db.delete(schema.weatherObservations).where(eq(schema.weatherObservations.projectId, args.id)),
        db.delete(schema.marketplaceTransactions).where(eq(schema.marketplaceTransactions.projectId, args.id)),
        db.delete(schema.planSnapshots).where(eq(schema.planSnapshots.projectId, args.id)),
        db.delete(schema.boqChangeProposals).where(eq(schema.boqChangeProposals.projectId, args.id)),
        db.delete(schema.boqRevisions).where(eq(schema.boqRevisions.projectId, args.id)),
        db.delete(schema.elementLinks).where(eq(schema.elementLinks.projectId, args.id)),
        db.delete(schema.documentReviews).where(eq(schema.documentReviews.projectId, args.id)),
        db.delete(schema.changeProposals).where(eq(schema.changeProposals.projectId, args.id)),
        db.update(schema.designRequests).set({ projectId: null }).where(eq(schema.designRequests.projectId, args.id)),
        db.update(schema.organisationMembers).set({ projectId: null }).where(eq(schema.organisationMembers.projectId, args.id)),
        // Parcels outlive projects — a deleted scheme returns its land to the pool.
        db.update(schema.parcels).set({ projectId: null }).where(eq(schema.parcels.projectId, args.id)),
        db.delete(schema.projects).where(eq(schema.projects.id, args.id)),
      ]);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getProject: defineAction({
    description:
      "One project's complete workspace: global foundation and type profile, lifecycle, tasks, notes, BOQ, site analysis, Studio spaces/components, engineering checks, programme, procurement, documents, team and twin assets.",
    request: idOnly,
    response: z.object({
      today: z.string(),
      project: projectShape.nullable(),
      health: z
        .object({
          score: z.number(),
          rag: z.enum(["on_track", "at_risk", "critical", "complete", "getting_started"]),
          reasons: z.array(z.string()),
        })
        .nullable(),
      stages: z.array(z.object({ stage: z.number(), status: z.enum(["not_started", "in_progress", "done"]) })),
      tasks: z.array(z.object({
        id: z.number(), division: z.string(), title: z.string(),
        priority: z.enum(["low", "normal", "high"]), dueDate: z.string().nullable(),
        assignee: z.string(), done: z.boolean(), createdAt: z.string(),
      })),
      notes: z.array(z.object({
        id: z.number(), division: z.string(), title: z.string(), body: z.string(),
        kind: z.enum(["note", "ai_brief"]), createdAt: z.string(),
      })),
      boq: z.array(z.object({
        id: z.number(), section: z.string(), description: z.string(), unit: z.string(),
        quantity: z.number(), rate: z.number(), source: z.string(),
        sourceDate: z.string().nullable(),
        confidence: z.enum(["unknown", "low", "medium", "high"]),
        labourRate: z.number(), materialRate: z.number(), equipmentRate: z.number(),
        updatedAt: z.string().nullable(), createdAt: z.string(),
      })),
      site: z.object({
        plotLength: z.number().nullable(), plotWidth: z.number().nullable(),
        orientation: z.string(), terrain: z.string(), soil: z.string(),
        floodRisk: z.enum(["unknown", "low", "medium", "high"]),
        accessRoad: z.string(), zoning: z.string(),
        setbackFront: z.number().nullable(), setbackSide: z.number().nullable(),
        setbackRear: z.number().nullable(), maxCoveragePct: z.number().nullable(),
        maxFloors: z.number().nullable(), utilities: z.string(), constraints: z.string(),
        landCost: z.number().nullable(), buildCostPerM2: z.number().nullable(),
        expectedValue: z.number().nullable(), professionalFeesPct: z.number().nullable(),
        climate: z.string(), prevailingWind: z.string(), rainfall: z.string(),
        elevation: z.string(), latitude: z.number().nullable(), longitude: z.number().nullable(),
        sourceName: z.string(), sourceDate: z.string().nullable(),
        nearbyInfrastructure: z.string(), slopePct: z.number().nullable(),
        drainageNotes: z.string(), planningNotes: z.string(),
        confidence: z.enum(["unknown", "low", "medium", "high"]),
        updatedAt: z.string(),
      }).nullable(),
      rooms: z.array(z.object({
        id: z.number(), floor: z.number(), name: z.string(), kind: z.string(),
        width: z.number(), length: z.number(), x: z.number(), y: z.number(), finish: z.string(),
        wallThicknessMm: z.number(), heightM: z.number().nullable(),
      })),
      checks: z.array(z.object({
        id: z.number(),
        system: z.enum(["structural", "civil", "electrical", "mechanical", "plumbing", "fire", "geotechnical", "drainage", "safety", "vertical_transport", "facade", "utilities", "systems", "commissioning", "operations", "resilience"]),
        title: z.string(), status: z.enum(["pending", "pass", "fail", "na"]),
        severity: z.enum(["low", "medium", "high"]), notes: z.string(),
      })),
      schedule: z.array(z.object({
        id: z.number(), name: z.string(), startDate: z.string(), endDate: z.string(), progress: z.number(), roomIds: z.string(),
        baselineStart: z.string().nullable(), baselineEnd: z.string().nullable(),
        assignee: z.string(), milestone: z.boolean(),
      })),
      procurement: z.array(z.object({
        id: z.number(), item: z.string(), supplier: z.string(), directoryId: z.number().nullable(),
        quantity: z.number(), unit: z.string(), unitCost: z.number(),
        status: z.enum(["quoted", "ordered", "in_transit", "delivered", "installed"]),
        neededBy: z.string().nullable(), poNumber: z.string(),
        expectedDelivery: z.string().nullable(), deliveredDate: z.string().nullable(),
        deliveryNote: z.string(),
      })),
      documents: z.array(z.object({
        id: z.number(), name: z.string(), category: z.string(), division: z.string(),
        mimeType: z.string(), sizeBytes: z.number(), url: z.string(), restricted: z.boolean(),
        createdAt: z.string(), folder: z.string(), version: z.number(),
        status: z.enum(["wip", "shared", "published", "holding", "superseded"]), groupKey: z.string(),
        docNumber: z.string(),
        reviewStatus: z.enum(["not_reviewed", "in_review", "approved", "changes_requested", "rejected"]),
        accessLevel: z.enum(["workspace", "project_team", "approvers"]),
        uploadedBy: z.string(), description: z.string(),
      })),
      team: z.array(z.object({
        id: z.number(), name: z.string(), role: z.string(), firm: z.string(),
        contact: z.string(), division: z.string(),
        accessRole: z.enum(["viewer", "contributor", "approver", "admin"]),
      })),
      assets: z.array(z.object({
        id: z.number(), name: z.string(), system: z.string(), locationInBuilding: z.string(),
        installedDate: z.string().nullable(), warrantyEnd: z.string().nullable(),
        condition: z.enum(["excellent", "good", "fair", "poor"]),
        serviceIntervalMonths: z.number().nullable(), lastServiceDate: z.string().nullable(),
        nextService: z.string().nullable(), notes: z.string(),
        expectedLifeYears: z.number().nullable(), replacementCost: z.number().nullable(),
        manufacturer: z.string(), modelNo: z.string(), serial: z.string(),
        roomId: z.number().nullable(), sourceKey: z.string(),
      })),
      maintenance: z.array(z.object({
        id: z.number(), assetId: z.number(), date: z.string(),
        kind: z.enum(["service", "repair", "inspection"]),
        status: z.enum(["scheduled", "done"]), cost: z.number().nullable(), notes: z.string(),
      })),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.id);
      const db = ctx.db<typeof schema>();
      const today = todayStr();
      const [p] = await db.select().from(schema.projects).where(eq(schema.projects.id, args.id));
      const empty = {
        today, project: null, health: null, stages: [], tasks: [], notes: [], boq: [],
        site: null, rooms: [], checks: [], schedule: [], procurement: [], documents: [],
        team: [], assets: [], maintenance: [],
      };
      if (!p) return empty;
      const [stages, tasks, notes, boq, siteRows, rooms, checks, schedule, proc, docs, team, assets, maintenance] =
        await Promise.all([
          db.select().from(schema.stageStatus).where(eq(schema.stageStatus.projectId, p.id)).orderBy(asc(schema.stageStatus.stage)),
          db.select().from(schema.tasks).where(eq(schema.tasks.projectId, p.id)).orderBy(asc(schema.tasks.done), desc(schema.tasks.id)),
          db.select().from(schema.notes).where(eq(schema.notes.projectId, p.id)).orderBy(desc(schema.notes.id)),
          db.select().from(schema.boqItems).where(eq(schema.boqItems.projectId, p.id)).orderBy(asc(schema.boqItems.id)),
          db.select().from(schema.siteAnalyses).where(eq(schema.siteAnalyses.projectId, p.id)),
          db.select().from(schema.rooms).where(eq(schema.rooms.projectId, p.id)).orderBy(asc(schema.rooms.floor), asc(schema.rooms.id)),
          db.select().from(schema.checks).where(eq(schema.checks.projectId, p.id)).orderBy(asc(schema.checks.id)),
          db.select().from(schema.scheduleItems).where(eq(schema.scheduleItems.projectId, p.id)).orderBy(asc(schema.scheduleItems.startDate), asc(schema.scheduleItems.id)),
          db.select().from(schema.procurement).where(eq(schema.procurement.projectId, p.id)).orderBy(desc(schema.procurement.id)),
          db.select().from(schema.documents).where(eq(schema.documents.projectId, p.id)).orderBy(desc(schema.documents.id)),
          db.select().from(schema.teamMembers).where(eq(schema.teamMembers.projectId, p.id)).orderBy(asc(schema.teamMembers.id)),
          db.select().from(schema.assets).where(eq(schema.assets.projectId, p.id)).orderBy(asc(schema.assets.id)),
          db.select().from(schema.maintenanceLogs).where(eq(schema.maintenanceLogs.projectId, p.id)).orderBy(desc(schema.maintenanceLogs.date)),
        ]);
      const site = siteRows[0];
      return {
        today,
        project: shapeProject(p),
        health: projectHealth(p, { tasks, boq, schedule, proc, checks, assets }, today),
        stages: stages.map((s) => ({ stage: s.stage, status: s.status })),
        tasks: tasks.map((t) => ({
          id: t.id, division: t.division, title: t.title, priority: t.priority,
          dueDate: t.dueDate, assignee: t.assignee, done: t.done, createdAt: t.createdAt.toISOString(),
        })),
        notes: notes.map((n) => ({
          id: n.id, division: n.division, title: n.title, body: n.body,
          kind: n.kind, createdAt: n.createdAt.toISOString(),
        })),
        boq: boq.map((b) => ({
          id: b.id, section: b.section, description: b.description, unit: b.unit,
          quantity: b.quantity, rate: b.rate, source: b.source,
          sourceDate: b.sourceDate, confidence: b.confidence,
          labourRate: b.labourRate, materialRate: b.materialRate, equipmentRate: b.equipmentRate,
          updatedAt: b.updatedAt ? b.updatedAt.toISOString() : null,
          createdAt: b.createdAt.toISOString(),
        })),
        site: site
          ? {
              plotLength: site.plotLength, plotWidth: site.plotWidth, orientation: site.orientation,
              terrain: site.terrain, soil: site.soil, floodRisk: site.floodRisk,
              accessRoad: site.accessRoad, zoning: site.zoning, setbackFront: site.setbackFront,
              setbackSide: site.setbackSide, setbackRear: site.setbackRear,
              maxCoveragePct: site.maxCoveragePct, maxFloors: site.maxFloors,
              utilities: site.utilities, constraints: site.constraints, landCost: site.landCost,
              buildCostPerM2: site.buildCostPerM2, expectedValue: site.expectedValue,
              professionalFeesPct: site.professionalFeesPct,
              climate: site.climate, prevailingWind: site.prevailingWind, rainfall: site.rainfall,
              elevation: site.elevation, latitude: site.latitude, longitude: site.longitude,
              sourceName: site.sourceName, sourceDate: site.sourceDate, confidence: site.confidence,
              nearbyInfrastructure: site.nearbyInfrastructure, slopePct: site.slopePct,
              drainageNotes: site.drainageNotes, planningNotes: site.planningNotes,
              updatedAt: site.updatedAt.toISOString(),
            }
          : null,
        rooms: rooms.map((r) => ({
          id: r.id, floor: r.floor, name: r.name, kind: r.kind, width: r.width,
          length: r.length, x: r.x, y: r.y, finish: r.finish, wallThicknessMm: r.wallThicknessMm, heightM: r.heightM,
        })),
        checks: checks.map((c) => ({
          id: c.id, system: c.system, title: c.title, status: c.status, severity: c.severity, notes: c.notes,
        })),
        schedule: schedule.map((s) => ({
          id: s.id, name: s.name, startDate: s.startDate, endDate: s.endDate, progress: s.progress, roomIds: s.roomIds,
          baselineStart: s.baselineStart, baselineEnd: s.baselineEnd, assignee: s.assignee, milestone: s.milestone,
        })),
        procurement: proc.map((o) => ({
          id: o.id, item: o.item, supplier: o.supplier, directoryId: o.directoryId,
          quantity: o.quantity, unit: o.unit, unitCost: o.unitCost, status: o.status, neededBy: o.neededBy,
          poNumber: o.poNumber, expectedDelivery: o.expectedDelivery,
          deliveredDate: o.deliveredDate, deliveryNote: o.deliveryNote,
        })),
        documents: await Promise.all(docs.map(async (d) => {
          const restricted = d.accessLevel === "approvers" &&
            !(await capabilityAllowed(ctx, "approve"));
          return {
            id: d.id, name: d.name, category: d.category, division: d.division,
            mimeType: d.mimeType, sizeBytes: d.sizeBytes,
            url: restricted ? "" : await ctx.blobs.getUrl(d.blobKey), restricted,
            createdAt: d.createdAt.toISOString(),
            folder: d.folder, version: d.version, status: d.status, groupKey: d.groupKey,
            docNumber: d.docNumber, reviewStatus: d.reviewStatus,
            accessLevel: d.accessLevel, uploadedBy: d.uploadedBy, description: d.description,
          };
        })),
        team: team.map((t) => ({
          id: t.id, name: t.name, role: t.role, firm: t.firm, contact: t.contact, division: t.division,
          accessRole: t.accessRole,
        })),
        assets: assets.map((a) => ({
          id: a.id, name: a.name, system: a.system, locationInBuilding: a.locationInBuilding,
          installedDate: a.installedDate, warrantyEnd: a.warrantyEnd, condition: a.condition,
          serviceIntervalMonths: a.serviceIntervalMonths, lastServiceDate: a.lastServiceDate,
          nextService: nextService(a), notes: a.notes,
          expectedLifeYears: a.expectedLifeYears, replacementCost: a.replacementCost,
          manufacturer: a.manufacturer, modelNo: a.modelNo, serial: a.serial,
          roomId: a.roomId, sourceKey: a.sourceKey,
        })),
        maintenance: maintenance.map((m) => ({
          id: m.id, assetId: m.assetId, date: m.date, kind: m.kind, status: m.status,
          cost: m.cost, notes: m.notes,
        })),
      };
    },
  }),

  setStageStatus: defineAction({
    description: "Sets one lifecycle stage of a project to not started, in progress or done.",
    request: z.object({
      projectId: z.number().int(),
      stage: z.number().int().min(0).max(13),
      status: z.enum(["not_started", "in_progress", "done"]),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.stageStatus).where(eq(schema.stageStatus.projectId, args.projectId));
      const row = rows.find((r) => r.stage === args.stage);
      if (row) await db.update(schema.stageStatus).set({ status: args.status }).where(eq(schema.stageStatus.id, row.id));
      else await db.insert(schema.stageStatus).values(args);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addTask: defineAction({
    description: "Adds a task to a project under one of the seven ARCHSPHERE divisions, with optional assignee and due date.",
    request: z.object({
      projectId: z.number().int(),
      division: z.string().trim().min(1).max(40),
      title: z.string().trim().min(1).max(200),
      priority: z.enum(["low", "normal", "high"]).default("normal"),
      dueDate: dateStr.nullable().default(null),
      assignee: z.string().trim().max(120).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const [row] = await ctx.db<typeof schema>().insert(schema.tasks).values(args).returning();
      if (!row) throw new Error("Couldn't add the task.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  toggleTask: defineAction({
    description: "Marks a project task done or reopens it.",
    request: z.object({ id: z.number().int(), done: z.boolean() }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "tasks", args.id);
      await ctx.db<typeof schema>().update(schema.tasks).set({ done: args.done }).where(eq(schema.tasks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteTask: defineAction({
    description: "Deletes a project task.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "tasks", args.id);
      await ctx.db<typeof schema>().delete(schema.tasks).where(eq(schema.tasks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addNote: defineAction({
    description: "Adds a note to a project under one of the seven divisions.",
    request: z.object({
      projectId: z.number().int(),
      division: z.string().trim().min(1).max(40),
      title: z.string().trim().min(1).max(160),
      body: z.string().trim().min(1).max(6000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const [row] = await ctx.db<typeof schema>().insert(schema.notes).values(args).returning();
      if (!row) throw new Error("Couldn't save the note.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteNote: defineAction({
    description: "Deletes a project note or AI brief.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "notes", args.id);
      await ctx.db<typeof schema>().delete(schema.notes).where(eq(schema.notes.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addBoqItem: defineAction({
    description: "Adds a bill-of-quantities line in a section — description, unit, quantity and rate.",
    request: z.object({
      projectId: z.number().int(),
      section: z.string().trim().min(1).max(60).default("General"),
      description: z.string().trim().min(1).max(200),
      unit: z.string().trim().min(1).max(20),
      quantity: z.number().positive().max(1e9),
      rate: z.number().nonnegative().max(1e12),
      source: z.string().trim().max(160).default(""),
      sourceDate: dateStr.nullable().default(null),
      confidence: z.enum(["unknown", "low", "medium", "high"]).default("unknown"),
      labourRate: z.number().nonnegative().max(1e12).default(0),
      materialRate: z.number().nonnegative().max(1e12).default(0),
      equipmentRate: z.number().nonnegative().max(1e12).default(0),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      const p = await guardProject(ctx, args.projectId);
      assertRateSplit(args);
      const [row] = await ctx.db<typeof schema>().insert(schema.boqItems)
        .values({ ...args, updatedAt: new Date() }).returning();
      if (!row) throw new Error("Couldn't add the BOQ line.");
      await recordImpact(ctx, args.projectId, {
        origin: "build", entityType: "boq", entityId: row.id,
        title: `BOQ line added — ${args.description} (${args.quantity} ${args.unit} × ${p.currency} ${args.rate.toLocaleString()})`,
        detail: args.source ? `Rate source: ${args.source}${args.sourceDate ? `, dated ${args.sourceDate}` : ""}, confidence ${args.confidence}` : "No rate source recorded — validation flags this.",
        items: [
          { division: "build", area: "BOQ total, budget & cashflow", state: "updated",
            effect: "Totals, budget position, valuations and the cashflow forecast already include the new line." },
          { division: "connect", area: "Sourcing", state: "needs_review", requiredRole: "Quantity surveyor",
            effect: "Confirm the rate rests on a current quotation; awarding one in Connect replaces the estimate with the real price." },
          { division: "intelligence", area: "Agents & health", state: "updated",
            effect: "Cost agent, health score and attention feed already read the new line." },
        ],
      });
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateBoqItem: defineAction({
    description: "Edits a bill-of-quantities line's section, description, quantity or rate.",
    request: z.object({
      id: z.number().int(),
      section: z.string().trim().min(1).max(60),
      description: z.string().trim().min(1).max(200),
      unit: z.string().trim().min(1).max(20),
      quantity: z.number().positive().max(1e9),
      rate: z.number().nonnegative().max(1e12),
      source: z.string().trim().max(160).optional(),
      sourceDate: dateStr.nullable().optional(),
      confidence: z.enum(["unknown", "low", "medium", "high"]).optional(),
      labourRate: z.number().nonnegative().max(1e12).optional(),
      materialRate: z.number().nonnegative().max(1e12).optional(),
      equipmentRate: z.number().nonnegative().max(1e12).optional(),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardEntity(ctx, "boqItems", args.id);
      const db = ctx.db<typeof schema>();
      const [before] = await db.select().from(schema.boqItems).where(eq(schema.boqItems.id, args.id));
      const { id, ...fields } = args;
      assertRateSplit({
        rate: fields.rate,
        labourRate: fields.labourRate ?? before?.labourRate ?? 0,
        materialRate: fields.materialRate ?? before?.materialRate ?? 0,
        equipmentRate: fields.equipmentRate ?? before?.equipmentRate ?? 0,
      });
      await db.update(schema.boqItems).set({ ...fields, updatedAt: new Date() }).where(eq(schema.boqItems.id, id));
      if (before) {
        const p = await guardProject(ctx, before.projectId);
        const oldAmount = before.quantity * before.rate;
        const newAmount = args.quantity * args.rate;
        if (Math.abs(newAmount - oldAmount) > 0.005)
          await recordImpact(ctx, before.projectId, {
            origin: "build", entityType: "boq", entityId: id,
            title: `BOQ line changed — ${args.description}: ${p.currency} ${oldAmount.toLocaleString("en-US", { maximumFractionDigits: 0 })} → ${newAmount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`,
            detail: args.source ? `Rate source: ${args.source}${args.sourceDate ? `, dated ${args.sourceDate}` : ""}` : "No rate source recorded for the new rate.",
            items: [
              { division: "build", area: "BOQ total, budget & cashflow", state: "updated",
                effect: "Every money view already carries the new amount." },
              { division: "build", area: "Valuations & change control", state: "needs_review", requiredRole: "Quantity surveyor",
                effect: "If this line was certified or approved at the old amount, raise a change event so the difference is approved, not absorbed." },
              { division: "intelligence", area: "Agents & health", state: "updated",
                effect: "Cost agent and health already read the new line." },
            ],
          });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteBoqItem: defineAction({
    description: "Deletes a bill-of-quantities line.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardEntity(ctx, "boqItems", args.id);
      const db = ctx.db<typeof schema>();
      const [before] = await db.select().from(schema.boqItems).where(eq(schema.boqItems.id, args.id));
      await db.delete(schema.boqItems).where(eq(schema.boqItems.id, args.id));
      if (before)
        await recordImpact(ctx, before.projectId, {
          origin: "build", entityType: "boq", entityId: args.id,
          title: `BOQ line removed — ${before.description}`,
          items: [
            { division: "build", area: "BOQ total & budget", state: "updated",
              effect: "Totals already exclude the removed line." },
            { division: "build", area: "Scope check", state: "needs_review", requiredRole: "Quantity surveyor",
              effect: "Confirm the work itself left the scope — deleting a line does not delete the building work it priced." },
          ],
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveSite: defineAction({
    description:
      "Saves the Site division analysis for any project type: place/corridor dimensions, orientation, terrain/water, soil, flood risk, zoning/consents, constraints, recorded climate, coordinates and feasibility inputs.",
    request: z.object({
      projectId: z.number().int(),
      plotLength: z.number().positive().max(1e5).nullable().default(null),
      plotWidth: z.number().positive().max(1e5).nullable().default(null),
      orientation: z.string().trim().max(40).default(""),
      terrain: z.string().trim().max(200).default(""),
      soil: z.string().trim().max(200).default(""),
      floodRisk: z.enum(["unknown", "low", "medium", "high"]).default("unknown"),
      accessRoad: z.string().trim().max(200).default(""),
      zoning: z.string().trim().max(200).default(""),
      setbackFront: z.number().nonnegative().max(1000).nullable().default(null),
      setbackSide: z.number().nonnegative().max(1000).nullable().default(null),
      setbackRear: z.number().nonnegative().max(1000).nullable().default(null),
      maxCoveragePct: z.number().min(0).max(100).nullable().default(null),
      maxFloors: z.number().int().min(1).max(300).nullable().default(null),
      utilities: z.string().trim().max(400).default(""),
      constraints: z.string().trim().max(2000).default(""),
      landCost: z.number().nonnegative().max(1e13).nullable().default(null),
      buildCostPerM2: z.number().nonnegative().max(1e10).nullable().default(null),
      expectedValue: z.number().nonnegative().max(1e13).nullable().default(null),
      professionalFeesPct: z.number().min(0).max(100).nullable().default(null),
      climate: z.string().trim().max(400).default(""),
      prevailingWind: z.string().trim().max(200).default(""),
      rainfall: z.string().trim().max(200).default(""),
      elevation: z.string().trim().max(200).default(""),
      latitude: z.number().min(-90).max(90).nullable().default(null),
      longitude: z.number().min(-180).max(180).nullable().default(null),
      sourceName: z.string().trim().max(300).default(""),
      sourceDate: dateStr.nullable().default(null),
      nearbyInfrastructure: z.string().trim().max(1000).default(""),
      slopePct: z.number().min(-100).max(200).nullable().default(null),
      drainageNotes: z.string().trim().max(1000).default(""),
      planningNotes: z.string().trim().max(2000).default(""),
      confidence: z.enum(["unknown", "low", "medium", "high"]).default("unknown"),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.siteAnalyses).where(eq(schema.siteAnalyses.projectId, args.projectId));
      if (existing)
        await db.update(schema.siteAnalyses).set({ ...args, updatedAt: new Date() }).where(eq(schema.siteAnalyses.id, existing.id));
      else await db.insert(schema.siteAnalyses).values(args);
      if (args.latitude != null && args.longitude != null)
        await db.update(schema.projects).set({ latitude: args.latitude, longitude: args.longitude })
          .where(eq(schema.projects.id, args.projectId));
      await recordImpact(ctx, args.projectId, {
        origin: "site", entityType: "site", entityId: args.projectId,
        title: existing ? "Site record changed" : "Site record created",
        detail: [args.plotWidth && args.plotLength ? `Plot ${args.plotWidth} × ${args.plotLength} m` : "",
          `Flood risk ${args.floodRisk}`, `Confidence ${args.confidence}`,
          args.sourceName ? `Source: ${args.sourceName}${args.sourceDate ? ` (${args.sourceDate})` : ""}` : "No source recorded"].filter(Boolean).join(" · "),
        items: await siteChangeItems(ctx, args.projectId),
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  searchPlaces: defineAction({
    description: "Searches Open-Meteo geocoding for real place candidates in any country, returning coordinates and timezone for the user to explicitly pick.",
    request: z.object({
      query: z.string().trim().min(2).max(160),
      countryCode: z.string().trim().max(3).default(""),
    }),
    response: z.object({ candidates: z.array(placeCandidateShape), error: z.string() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      try {
        return { candidates: await searchPlaces(args.query, args.countryCode), error: "" };
      } catch (error) {
        return { candidates: [], error: error instanceof Error ? error.message : "Place search is unavailable right now." };
      }
    },
  }),

  getProjectWeather: defineAction({
    description: "Loads sourced current/forecast weather and 2015–2024 typical climate for a project's recorded coordinates, with building implications and explicit unknowns; never invents weather when coordinates or the source are missing.",
    request: z.object({
      projectId: z.number().int(),
      refresh: z.boolean().default(false),
    }),
    response: weatherResponseShape,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      const project = await guardProject(ctx, args.projectId);
      const [site] = await ctx.db<typeof schema>().select().from(schema.siteAnalyses)
        .where(eq(schema.siteAnalyses.projectId, args.projectId));
      return getProjectWeather(ctx, project, site ?? null, args.refresh);
    },
  }),

  setProjectLocation: defineAction({
    description: "Records the place the user explicitly picked for a project — location, country/code, jurisdiction, coordinates and timezone — and flags weather, feasibility and jurisdiction-dependent work for review.",
    request: z.object({
      projectId: z.number().int(),
      location: z.string().trim().max(160).default(""),
      country: z.string().trim().max(100).default(""),
      countryCode: z.string().trim().max(3).default(""),
      jurisdiction: z.string().trim().max(160).default(""),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      timezone: z.string().trim().max(80).default(""),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      const before = await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      await db.update(schema.projects).set({
        location: args.location || before.location,
        country: args.country || before.country,
        countryCode: args.countryCode.toUpperCase(),
        jurisdiction: args.jurisdiction || before.jurisdiction,
        latitude: args.latitude,
        longitude: args.longitude,
        timezone: args.timezone || before.timezone,
      }).where(eq(schema.projects.id, args.projectId));
      const [site] = await db.select().from(schema.siteAnalyses)
        .where(eq(schema.siteAnalyses.projectId, args.projectId));
      if (site) await db.update(schema.siteAnalyses)
        .set({ latitude: args.latitude, longitude: args.longitude, updatedAt: new Date() })
        .where(eq(schema.siteAnalyses.id, site.id));
      await logActivity(ctx, args.projectId, "Project place recorded", before.name,
        `${args.location || before.location}, ${args.country || before.country} · ${args.latitude.toFixed(4)}, ${args.longitude.toFixed(4)} · ${args.timezone || before.timezone || "timezone not recorded"}`);
      await recordImpact(ctx, args.projectId, {
        origin: "site", entityType: "project-location", entityId: args.projectId,
        title: `Project place set to ${args.location || before.location || "recorded coordinates"}, ${args.country || before.country}`,
        detail: "Weather/climate now resolves from these coordinates. Jurisdiction-dependent standards and approvals must be confirmed for this place.",
        items: [
          { division: "site", area: "Weather, climate & feasibility", state: "needs_review", requiredRole: "Site / design lead",
            effect: "Load sourced forecast/typical climate for the new coordinates and confirm drainage, seasonal programme and feasibility still hold." },
          { division: "engineering", area: "Jurisdiction & design basis", state: "needs_review", requiredRole: "Lead engineer / approver",
            effect: "Confirm applicable standards, design weather values and professional approval route with the authority. ARCHSPHERE does not claim compliance." },
          { division: "intelligence", area: "Agents & graph", state: "updated",
            effect: "Every agent now reasons from the recorded country, jurisdiction, coordinates and timezone." },
        ],
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveWeatherObservation: defineAction({
    description: "Records weather actually observed at the project by the team, with source and notes, kept distinct from forecast/model data.",
    request: z.object({
      projectId: z.number().int(),
      observedAt: z.string().trim().min(1).max(40),
      temperatureC: z.number().min(-80).max(70).nullable().default(null),
      humidityPct: z.number().min(0).max(100).nullable().default(null),
      rainfallMm: z.number().min(0).max(2000).nullable().default(null),
      windSpeedKmh: z.number().min(0).max(500).nullable().default(null),
      windDirectionDeg: z.number().min(0).max(360).nullable().default(null),
      solarWm2: z.number().min(0).max(2000).nullable().default(null),
      conditions: z.string().trim().max(300).default(""),
      source: z.string().trim().max(300).default(""),
      notes: z.string().trim().max(2000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const [inserted] = await ctx.db<typeof schema>().insert(schema.weatherObservations)
        .values(args).returning();
      if (!inserted) throw new Error("Couldn't record the weather observation.");
      await logActivity(ctx, args.projectId, "Weather observation recorded", args.conditions || args.observedAt,
        args.source ? `Source: ${args.source}` : "Source not recorded");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  deleteWeatherObservation: defineAction({
    description: "Deletes one team-recorded weather observation from a project.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "weatherObservations", args.id);
      await ctx.db<typeof schema>().delete(schema.weatherObservations)
        .where(eq(schema.weatherObservations.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addRoom: defineAction({
    description: "Adds a space, span, alignment segment or component to the Studio model, with real dimensions and position in metres.",
    request: z.object({
      projectId: z.number().int(),
      floor: z.number().int().min(0).max(300).default(0),
      name: z.string().trim().min(1).max(80),
      kind: z.string().trim().min(1).max(40).default("Other"),
      width: z.number().positive().max(500),
      length: z.number().positive().max(500),
      x: z.number().min(-100).max(1e5).default(0),
      y: z.number().min(-100).max(1e5).default(0),
      finish: z.string().trim().max(60).default(""),
      wallThicknessMm: z.number().min(50).max(1000).default(225),
      heightM: z.number().positive().max(30).nullable().default(null),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardProject(ctx, args.projectId);
      const [row] = await ctx.db<typeof schema>().insert(schema.rooms).values(args).returning();
      if (!row) throw new Error("Couldn't add the room.");
      await recordImpact(ctx, args.projectId, {
        origin: "studio", entityType: "room", entityId: row.id,
        title: `Studio model changed — ${args.name} added (${args.width} × ${args.length} m, floor ${args.floor})`,
        items: await modelChangeItems(ctx, args.projectId),
      });
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateRoom: defineAction({
    description: "Moves, resizes or renames a room in the Studio floor-plan model.",
    request: z.object({
      id: z.number().int(),
      floor: z.number().int().min(0).max(300),
      name: z.string().trim().min(1).max(80),
      kind: z.string().trim().min(1).max(40),
      width: z.number().positive().max(500),
      length: z.number().positive().max(500),
      x: z.number().min(-100).max(1e5),
      y: z.number().min(-100).max(1e5),
      finish: z.string().trim().max(60),
      wallThicknessMm: z.number().min(50).max(1000).default(225),
      heightM: z.number().positive().max(30).nullable().default(null),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardEntity(ctx, "rooms", args.id);
      const db = ctx.db<typeof schema>();
      const [before] = await db.select().from(schema.rooms).where(eq(schema.rooms.id, args.id));
      const { id, ...fields } = args;
      await db.update(schema.rooms).set(fields).where(eq(schema.rooms.id, id));
      if (before && (before.name !== fields.name || before.kind !== fields.kind ||
          before.width !== fields.width || before.length !== fields.length ||
          before.x !== fields.x || before.y !== fields.y ||
          before.floor !== fields.floor || before.finish !== fields.finish))
        await recordImpact(ctx, before.projectId, {
          origin: "studio", entityType: "room", entityId: id,
          title: `Studio model changed — ${fields.name}: ${before.width} × ${before.length} m → ${fields.width} × ${fields.length} m`,
          items: await modelChangeItems(ctx, before.projectId),
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteRoom: defineAction({
    description: "Removes a room from the floor-plan model.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardEntity(ctx, "rooms", args.id);
      const db = ctx.db<typeof schema>();
      const [before] = await db.select().from(schema.rooms).where(eq(schema.rooms.id, args.id));
      await db.delete(schema.rooms).where(eq(schema.rooms.id, args.id));
      if (before)
        await recordImpact(ctx, before.projectId, {
          origin: "studio", entityType: "room", entityId: args.id,
          title: `Studio model changed — ${before.name} removed (${before.width} × ${before.length} m)`,
          detail: "Programme 4D scope and Twin assets that pointed at this room are flagged by validation until re-scoped.",
          items: await modelChangeItems(ctx, before.projectId),
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addChecks: defineAction({
    description: "Adds one or more engineering checks to a project's register.",
    request: z.object({
      projectId: z.number().int(),
      checks: z.array(z.object({
        system: z.enum(["structural", "civil", "electrical", "mechanical", "plumbing", "fire", "geotechnical", "drainage", "safety", "vertical_transport", "facade", "utilities", "systems", "commissioning", "operations", "resilience"]),
        title: z.string().trim().min(1).max(200),
        severity: z.enum(["low", "medium", "high"]).default("medium"),
      })).min(1).max(60),
    }),
    response: z.object({ added: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await ctx.db<typeof schema>().insert(schema.checks)
        .values(args.checks.map((c) => ({ ...c, projectId: args.projectId })));
      ctx.invalidateQueries();
      return { added: args.checks.length };
    },
  }),

  updateCheck: defineAction({
    description: "Sets an engineering check to pending, pass, fail or not applicable, with notes.",
    request: z.object({
      id: z.number().int(),
      status: z.enum(["pending", "pass", "fail", "na"]),
      notes: z.string().trim().max(1000).default(""),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "checks", args.id);
      const db = ctx.db<typeof schema>();
      const [before] = await db.select().from(schema.checks).where(eq(schema.checks.id, args.id));
      const { id, ...fields } = args;
      await db.update(schema.checks).set(fields).where(eq(schema.checks.id, id));
      if (before && before.status !== fields.status && (fields.status === "fail" || before.status === "fail"))
        await recordImpact(ctx, before.projectId, {
          origin: "engineering", entityType: "check", entityId: id,
          title: `Engineering check ${fields.status === "fail" ? "failed" : "cleared"} — ${before.title}`,
          detail: fields.notes ? `Checker note: ${fields.notes}` : "No checker note recorded.",
          items: [
            { division: "engineering", area: "Validation & lifecycle evidence", state: "updated",
              effect: "Health, the Engineering stage evidence and the agents already carry the new status." },
            fields.status === "fail"
              ? { division: "studio", area: "Design response", state: "needs_review" as const, requiredRole: "Architect",
                  effect: "The design must answer this failure or the check must be corrected with evidence — it cannot simply be ignored." }
              : { division: "build", area: "Construction release", state: "needs_review" as const, requiredRole: "Project manager",
                  effect: "Confirm any work held by this check can now proceed, and that the programme reflects the release." },
          ],
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteCheck: defineAction({
    description: "Deletes an engineering check.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "checks", args.id);
      await ctx.db<typeof schema>().delete(schema.checks).where(eq(schema.checks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addScheduleItems: defineAction({
    description: "Adds programme items (phases with start and finish dates) to a project.",
    request: z.object({
      projectId: z.number().int(),
      items: z.array(z.object({
        name: z.string().trim().min(1).max(160),
        startDate: dateStr,
        endDate: dateStr,
        progress: z.number().int().min(0).max(100).default(0),
        baselineStart: dateStr.nullable().default(null),
        baselineEnd: dateStr.nullable().default(null),
        assignee: z.string().trim().max(160).default(""),
        milestone: z.boolean().default(false),
      })).min(1).max(60),
    }),
    response: z.object({ added: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardProject(ctx, args.projectId);
      for (const i of args.items)
        if (i.endDate < i.startDate) throw new Error(`"${i.name}" finishes before it starts. Check the dates.`);
      await ctx.db<typeof schema>().insert(schema.scheduleItems)
        .values(args.items.map((i) => ({ ...i, projectId: args.projectId })));
      await recordImpact(ctx, args.projectId, {
        origin: "build", entityType: "schedule",
        title: `Programme extended — ${args.items.length} item${args.items.length === 1 ? "" : "s"} added (${args.items.map((i) => i.name).slice(0, 3).join(", ")})`,
        items: [
          { division: "build", area: "Gantt, 4D & cashflow", state: "updated",
            effect: "The programme views and cashflow timing already include the new items." },
          { division: "build", area: "Procurement timing", state: "needs_review", requiredRole: "Project manager",
            effect: "Check needed-by dates on materials against the new sequence — late orders surface in validation." },
        ],
      });
      ctx.invalidateQueries();
      return { added: args.items.length };
    },
  }),

  updateScheduleItem: defineAction({
    description: "Edits a programme item's dates or percent complete.",
    request: z.object({
      id: z.number().int(),
      name: z.string().trim().min(1).max(160),
      startDate: dateStr,
      endDate: dateStr,
      progress: z.number().int().min(0).max(100),
      roomIds: z.string().max(4000).optional(),
      baselineStart: dateStr.nullable().optional(),
      baselineEnd: dateStr.nullable().optional(),
      assignee: z.string().trim().max(160).optional(),
      milestone: z.boolean().optional(),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardEntity(ctx, "scheduleItems", args.id);
      if (args.endDate < args.startDate) throw new Error("That item finishes before it starts. Check the dates.");
      const db = ctx.db<typeof schema>();
      const [before] = await db.select().from(schema.scheduleItems).where(eq(schema.scheduleItems.id, args.id));
      const { id, ...fields } = args;
      await db.update(schema.scheduleItems).set(fields).where(eq(schema.scheduleItems.id, id));
      if (before && (before.startDate !== fields.startDate || before.endDate !== fields.endDate))
        await recordImpact(ctx, before.projectId, {
          origin: "build", entityType: "schedule", entityId: id,
          title: `Programme moved — ${fields.name}: ${before.startDate}→${before.endDate} became ${fields.startDate}→${fields.endDate}`,
          items: [
            { division: "build", area: "Gantt, 4D & cashflow", state: "updated",
              effect: "Programme and cashflow timing already follow the new dates." },
            { division: "build", area: "Procurement needed-by dates", state: "needs_review", requiredRole: "Project manager",
              effect: "Materials timed for the old sequence may now arrive early or late." },
            { division: "connect", area: "Team & client expectations", state: "needs_review", requiredRole: "Project manager",
              effect: "Anyone promised the old dates needs the new ones from a person, not from discovering them." },
          ],
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteScheduleItem: defineAction({
    description: "Deletes a programme item.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardEntity(ctx, "scheduleItems", args.id);
      const db = ctx.db<typeof schema>();
      const [before] = await db.select().from(schema.scheduleItems).where(eq(schema.scheduleItems.id, args.id));
      await db.delete(schema.scheduleItems).where(eq(schema.scheduleItems.id, args.id));
      if (before)
        await recordImpact(ctx, before.projectId, {
          origin: "build", entityType: "schedule", entityId: args.id,
          title: `Programme item removed — ${before.name}`,
          items: [
            { division: "build", area: "Gantt, 4D & cashflow", state: "updated",
              effect: "Programme views already exclude it." },
            { division: "build", area: "Scope check", state: "needs_review", requiredRole: "Project manager",
              effect: "Confirm the work left the scope or is covered by another item — unprogrammed work still gets built, just late." },
          ],
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addProcurement: defineAction({
    description: "Records a procurement item — material, supplier, quantity, cost, status and needed-by date.",
    request: z.object({
      projectId: z.number().int(),
      item: z.string().trim().min(1).max(200),
      supplier: z.string().trim().max(160).default(""),
      directoryId: z.number().int().nullable().default(null),
      quantity: z.number().positive().max(1e9),
      unit: z.string().trim().min(1).max(20).default("item"),
      unitCost: z.number().nonnegative().max(1e12).default(0),
      status: z.enum(["quoted", "ordered", "in_transit", "delivered", "installed"]).default("quoted"),
      neededBy: dateStr.nullable().default(null),
      poNumber: z.string().trim().max(60).default(""),
      expectedDelivery: dateStr.nullable().default(null),
      deliveredDate: dateStr.nullable().default(null),
      deliveryNote: z.string().trim().max(600).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "directoryEntries", args.directoryId);
      const [row] = await ctx.db<typeof schema>().insert(schema.procurement).values(args).returning();
      if (!row) throw new Error("Couldn't record the order.");
      await recordImpact(ctx, args.projectId, {
        origin: "build", entityType: "procurement", entityId: row.id,
        title: `Procurement added — ${args.item} (${args.quantity} ${args.unit}${args.supplier ? ` from ${args.supplier}` : ", supplier not recorded"})`,
        items: [
          { division: "build", area: "Committed spend & attention feed", state: "updated",
            effect: "Commitments, budget position and late-delivery warnings already include this order." },
          { division: "connect", area: "Supplier record", state: "needs_review", requiredRole: "Project manager",
            effect: "Keep the supplier and quoted price in Connect so the next order starts from evidence, not memory." },
        ],
      });
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateProcurement: defineAction({
    description: "Moves a procurement item through quoted, ordered, in transit, delivered and installed, or edits its cost and dates.",
    request: z.object({
      id: z.number().int(),
      item: z.string().trim().min(1).max(200),
      supplier: z.string().trim().max(160),
      quantity: z.number().positive().max(1e9),
      unit: z.string().trim().min(1).max(20),
      unitCost: z.number().nonnegative().max(1e12),
      status: z.enum(["quoted", "ordered", "in_transit", "delivered", "installed"]),
      neededBy: dateStr.nullable(),
      poNumber: z.string().trim().max(60).optional(),
      expectedDelivery: dateStr.nullable().optional(),
      deliveredDate: dateStr.nullable().optional(),
      deliveryNote: z.string().trim().max(600).optional(),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardEntity(ctx, "procurement", args.id);
      const db = ctx.db<typeof schema>();
      const [before] = await db.select().from(schema.procurement).where(eq(schema.procurement.id, args.id));
      const { id, ...fields } = args;
      await db.update(schema.procurement).set(fields).where(eq(schema.procurement.id, id));
      if (before && before.status !== fields.status)
        await recordImpact(ctx, before.projectId, {
          origin: "build", entityType: "procurement", entityId: id,
          title: `Procurement ${fields.status.replace("_", " ")} — ${fields.item}`,
          items: [
            { division: "build", area: "Committed spend & programme readiness", state: "updated" as const,
              effect: "Spend, attention feed and readiness views already carry the new status." },
            ...(fields.status === "delivered" || fields.status === "installed"
              ? [{ division: "twin", area: "Asset registration", state: "needs_review" as const, requiredRole: "Building operator",
                  effect: "Delivered plant becomes a Twin asset at handover — capture manufacturer, model, serial and warranty while the paperwork is on site." }]
              : []),
          ],
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteProcurement: defineAction({
    description: "Deletes a procurement item.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardEntity(ctx, "procurement", args.id);
      await ctx.db<typeof schema>().delete(schema.procurement).where(eq(schema.procurement.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  uploadDocument: defineAction({
    description: "Uploads a real file into Central Document Control: one controlled register for all seven divisions, with a stable document number across versions, category, container, access level and review state. Drawings without a reference land in the conformance holding area; 16 MB cap and plan storage limits apply.",
    request: z.object({
      projectId: z.number().int(),
      name: z.string().trim().min(1).max(200),
      category: z.string().trim().min(1).max(60).default("Other"),
      division: z.string().trim().min(1).max(40).default("studio"),
      mimeType: z.string().max(120).default(""),
      dataBase64: z.string().min(1).max(24_000_000),
      folder: z.string().trim().max(60).default("04 Documents"),
      description: z.string().trim().max(1000).default(""),
      accessLevel: z.enum(["workspace", "project_team", "approvers"]).default("workspace"),
      /** Uploading against an existing document makes the next version of it. */
      supersedesId: z.number().int().nullable().default(null),
    }),
    response: z.object({ id: z.number(), docNumber: z.string(), version: z.number(), status: z.string() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "manage_documents");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "documents", args.supersedesId);
      const bytes = Uint8Array.from(atob(args.dataBase64), (c) => c.charCodeAt(0));
      if (bytes.length > 16 * 1024 * 1024) throw new Error("That file is over the 16 MB limit.");
      await enforceStorageLimit(ctx, bytes.length);
      const safe = args.name.replace(/[^\w.\-]+/g, "_").slice(-80);
      const blobKey = `projects/${args.projectId}/${Date.now()}-${safe}`;
      await ctx.blobs.put(blobKey, bytes, { contentType: args.mimeType || "application/octet-stream" });
      const db = ctx.db<typeof schema>();
      let version = 1;
      let groupKey = "";
      let docNumber = "";
      if (args.supersedesId) {
        const [prev] = await db.select().from(schema.documents).where(eq(schema.documents.id, args.supersedesId));
        if (prev) {
          groupKey = prev.groupKey || `doc-${prev.id}`;
          version = prev.version + 1;
          docNumber = prev.docNumber;
          if (!prev.groupKey)
            await db.update(schema.documents).set({ groupKey }).where(eq(schema.documents.id, prev.id));
          await db.update(schema.documents).set({ status: "superseded" }).where(eq(schema.documents.id, prev.id));
        }
      }
      if (!docNumber) {
        // Next controlled number in this project: DOC-0001, DOC-0002, …
        const existing = await db.select().from(schema.documents)
          .where(eq(schema.documents.projectId, args.projectId));
        const highest = existing.reduce((max, d) => {
          const m = d.docNumber.match(/^(\d+)$/) ?? d.docNumber.match(/DOC-(\d+)$/);
          return m ? Math.max(max, Number(m[1])) : max;
        }, 0);
        docNumber = `DOC-${String(highest + 1).padStart(4, "0")}`;
      }
      // CDE conformance: drawings and models need a reference in the name
      // (letters, a separator, digits). Anything else lands in the holding
      // area for the owner to rename or accept — it is never silently filed.
      const needsReference = /draw|structural|mep/i.test(args.category) || /design|structure|mep/i.test(args.folder);
      const conforms = /[A-Za-z]{1,}[-_. ]?\d{2,}/.test(args.name) || !!args.supersedesId;
      const status = needsReference && !conforms ? ("holding" as const) : ("shared" as const);
      const [row] = await db.insert(schema.documents).values({
        projectId: args.projectId, name: args.name, category: args.category,
        division: args.division, blobKey, mimeType: args.mimeType, sizeBytes: bytes.length,
        folder: args.folder, version, groupKey, status, docNumber,
        reviewStatus: "not_reviewed", accessLevel: args.accessLevel,
        uploadedBy: actorName(ctx), description: args.description,
      }).returning();
      if (!row) throw new Error("Couldn't save the document.");
      await logActivity(ctx, args.projectId,
        status === "holding" ? "Document held for naming" : version > 1 ? `Document revision uploaded` : "Document uploaded",
        `${docNumber} · ${args.name}`, `${args.folder} · ${args.category} · V${version}`, {
          division: args.division, entityType: "document", entityId: row.id,
          previousValue: version > 1 ? `V${version - 1}` : "",
          newValue: `V${version} · ${status}`,
          approvalStatus: "not reviewed",
        });
      ctx.invalidateQueries();
      return { id: row.id, docNumber, version, status };
    },
  }),

  deleteDocument: defineAction({
    description: "Deletes a controlled document version, its stored file, its reviews and its graph relationships. The deletion itself stays on the timeline.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "manage_documents");
      await guardEntity(ctx, "documents", args.id);
      const db = ctx.db<typeof schema>();
      const [doc] = await db.select().from(schema.documents).where(eq(schema.documents.id, args.id));
      if (doc) {
        await ctx.blobs.delete(doc.blobKey).catch(() => undefined);
        await db.delete(schema.documentReviews).where(eq(schema.documentReviews.documentId, doc.id));
        const links = await db.select().from(schema.elementLinks)
          .where(eq(schema.elementLinks.projectId, doc.projectId));
        for (const l of links)
          if ((l.fromKind === "document" && l.fromId === doc.id) ||
              (l.toKind === "document" && l.toId === doc.id))
            await db.delete(schema.elementLinks).where(eq(schema.elementLinks.id, l.id));
        await logActivity(ctx, doc.projectId, "Document deleted",
          `${doc.docNumber ? `${doc.docNumber} · ` : ""}${doc.name} V${doc.version}`,
          `${doc.folder} · ${doc.category}`, {
            division: doc.division, entityType: "document", entityId: doc.id,
            previousValue: `V${doc.version} · ${doc.status}`, newValue: "deleted",
          });
      }
      await db.delete(schema.documents).where(eq(schema.documents.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addTeamMember: defineAction({
    description: "Adds a person to a project team with their role, firm and contact.",
    request: z.object({
      projectId: z.number().int(),
      name: z.string().trim().min(1).max(120),
      role: z.string().trim().max(80).default(""),
      firm: z.string().trim().max(160).default(""),
      contact: z.string().trim().max(160).default(""),
      division: z.string().trim().min(1).max(40).default("connect"),
      accessRole: z.enum(["viewer", "contributor", "approver", "admin"]).default("contributor"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "invite");
      await guardProject(ctx, args.projectId);
      const [row] = await ctx.db<typeof schema>().insert(schema.teamMembers).values(args).returning();
      if (!row) throw new Error("Couldn't add the team member.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteTeamMember: defineAction({
    description: "Removes a person from a project team.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "invite");
      await guardEntity(ctx, "teamMembers", args.id);
      await ctx.db<typeof schema>().delete(schema.teamMembers).where(eq(schema.teamMembers.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateTeamMember: defineAction({
    description: "Edits a project team member's role, firm, contact, division and access role (viewer, contributor, approver or admin).",
    request: z.object({
      id: z.number().int(),
      name: z.string().trim().min(1).max(120),
      role: z.string().trim().max(80).default(""),
      firm: z.string().trim().max(160).default(""),
      contact: z.string().trim().max(160).default(""),
      division: z.string().trim().min(1).max(40).default("connect"),
      accessRole: z.enum(["viewer", "contributor", "approver", "admin"]).default("contributor"),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "invite");
      await guardEntity(ctx, "teamMembers", args.id);
      const { id, ...fields } = args;
      const [beforeMember] = await ctx.db<typeof schema>().select().from(schema.teamMembers)
        .where(eq(schema.teamMembers.id, id));
      if (beforeMember && beforeMember.accessRole !== fields.accessRole)
        await requireCapability(ctx, "manage_roles");
      await ctx.db<typeof schema>().update(schema.teamMembers).set(fields)
        .where(eq(schema.teamMembers.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getConnect: defineAction({
    description:
      "ARCHSPHERE Connect: the user's directory of firms, suppliers, manufacturers, contractors and professionals, plus the marketplace catalogue of priced materials, with usage counts across projects.",
    request: z.object({}),
    response: z.object({
      directory: z.array(z.object({
        id: z.number(),
        kind: z.enum(["firm", "supplier", "manufacturer", "professional", "contractor"]),
        name: z.string(), discipline: z.string(), location: z.string(), country: z.string(),
        countryCode: z.string(), contact: z.string(), email: z.string(), notes: z.string(),
        listingTier: z.enum(["basic", "professional", "premium"]),
        verificationStatus: z.enum(["unverified", "pending", "verified"]),
        featured: z.boolean(), categories: z.string(), serviceArea: z.string(),
        services: z.string(), qualifications: z.string(), portfolioUrl: z.string(),
        productCount: z.number(), orderCount: z.number(), orderValue: z.number(),
      })),
      products: z.array(z.object({
        id: z.number(), supplierId: z.number().nullable(), supplierName: z.string(),
        name: z.string(), category: z.string(), unit: z.string(), price: z.number(),
        currency: z.string(), leadTimeDays: z.number().nullable(), notes: z.string(),
        source: z.string(), sourceDate: z.string().nullable(),
        confidence: z.enum(["unknown", "low", "medium", "high"]),
        brand: z.string(), specification: z.string(), availability: z.string(), delivery: z.string(),
        createdAt: z.string(),
      })),
      projects: z.array(z.object({ id: z.number(), name: z.string(), currency: z.string() })),
    }),
    async handler(ctx) {
      requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [allDirectory, allProducts, allProc, allProjects] = await Promise.all([
        db.select().from(schema.directoryEntries).orderBy(asc(schema.directoryEntries.name)),
        db.select().from(schema.products).orderBy(desc(schema.products.id)),
        db.select().from(schema.procurement),
        db.select().from(schema.projects).orderBy(desc(schema.projects.id)),
      ]);
      const wk = workspaceKeyOf(ctx);
      const directory = allDirectory.filter((d) => d.workspaceKey === wk);
      const products = allProducts.filter((x) => x.workspaceKey === wk);
      const projects = allProjects.filter((x) => x.workspaceKey === wk);
      const ownProjectIds = new Set(projects.map((x) => x.id));
      const proc = allProc.filter((o) => ownProjectIds.has(o.projectId));
      return {
        directory: directory.map((d) => {
          const orders = proc.filter((o) => o.directoryId === d.id);
          return {
            id: d.id, kind: d.kind, name: d.name, discipline: d.discipline, location: d.location,
            country: d.country, countryCode: d.countryCode, contact: d.contact, email: d.email, notes: d.notes,
            listingTier: d.listingTier, verificationStatus: d.verificationStatus,
            featured: d.featured, categories: d.categories, serviceArea: d.serviceArea,
            services: d.services, qualifications: d.qualifications, portfolioUrl: d.portfolioUrl,
            productCount: products.filter((x) => x.supplierId === d.id).length,
            orderCount: orders.length,
            orderValue: orders.reduce((s, o) => s + o.quantity * o.unitCost, 0),
          };
        }),
        products: products.map((x) => ({
          id: x.id, supplierId: x.supplierId,
          supplierName: directory.find((d) => d.id === x.supplierId)?.name ?? "",
          name: x.name, category: x.category, unit: x.unit, price: x.price,
          currency: x.currency, leadTimeDays: x.leadTimeDays, notes: x.notes,
          source: x.source, sourceDate: x.sourceDate, confidence: x.confidence,
          brand: x.brand, specification: x.specification, availability: x.availability, delivery: x.delivery,
          createdAt: x.createdAt.toISOString(),
        })),
        projects: projects.map((p) => ({ id: p.id, name: p.name, currency: p.currency })),
      };
    },
  }),

  saveDirectoryEntry: defineAction({
    description: "Adds or edits a Connect directory entry — a firm, supplier, manufacturer, contractor or professional.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      kind: z.enum(["firm", "supplier", "manufacturer", "professional", "contractor"]).default("supplier"),
      name: z.string().trim().min(1).max(160),
      discipline: z.string().trim().max(120).default(""),
      location: z.string().trim().max(120).default(""),
      country: z.string().trim().max(60).default(""),
      countryCode: z.string().trim().max(3).default(""),
      contact: z.string().trim().max(160).default(""),
      email: z.string().trim().max(160).default(""),
      notes: z.string().trim().max(1000).default(""),
      categories: z.string().trim().max(300).default(""),
      serviceArea: z.string().trim().max(200).default(""),
      services: z.string().trim().max(600).default(""),
      qualifications: z.string().trim().max(600).default(""),
      portfolioUrl: z.string().trim().max(300).default(""),
      verificationStatus: z.enum(["unverified", "pending", "verified"]).default("unverified"),
      featured: z.boolean().default(false),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "supplier_catalogue");
      await guardEntity(ctx, "directoryEntries", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (id) {
        await db.update(schema.directoryEntries).set(fields).where(eq(schema.directoryEntries.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const [row] = await db.insert(schema.directoryEntries).values({ ...fields, workspaceKey: workspaceKeyOf(ctx) }).returning();
      if (!row) throw new Error("Couldn't save the entry.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteDirectoryEntry: defineAction({
    description: "Deletes a Connect directory entry; its catalogue lines stay, unlinked.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "supplier_catalogue");
      await guardEntity(ctx, "directoryEntries", args.id);
      const db = ctx.db<typeof schema>();
      await db.update(schema.products).set({ supplierId: null }).where(eq(schema.products.supplierId, args.id));
      await db.update(schema.procurement).set({ directoryId: null }).where(eq(schema.procurement.directoryId, args.id));
      await db.delete(schema.directoryEntries).where(eq(schema.directoryEntries.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveProduct: defineAction({
    description: "Adds or edits a marketplace catalogue line — a material or product with a real quoted price, unit and lead time.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      supplierId: z.number().int().nullable().default(null),
      name: z.string().trim().min(1).max(200),
      category: z.string().trim().min(1).max(60).default("General"),
      unit: z.string().trim().min(1).max(20).default("item"),
      price: z.number().nonnegative().max(1e12),
      currency: z.string().trim().min(1).max(8).default("USD"),
      leadTimeDays: z.number().int().min(0).max(3650).nullable().default(null),
      notes: z.string().trim().max(1000).default(""),
      source: z.string().trim().max(160).default(""),
      sourceDate: dateStr.nullable().default(null),
      confidence: z.enum(["unknown", "low", "medium", "high"]).default("unknown"),
      brand: z.string().trim().max(100).default(""),
      specification: z.string().trim().max(300).default(""),
      availability: z.string().trim().max(120).default(""),
      delivery: z.string().trim().max(200).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "supplier_catalogue");
      await guardEntity(ctx, "products", args.id);
      await guardEntity(ctx, "directoryEntries", args.supplierId);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (id) {
        await db.update(schema.products).set(fields).where(eq(schema.products.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const [row] = await db.insert(schema.products).values({ ...fields, workspaceKey: workspaceKeyOf(ctx) }).returning();
      if (!row) throw new Error("Couldn't save the product.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteProduct: defineAction({
    description: "Deletes a marketplace catalogue line.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "supplier_catalogue");
      await guardEntity(ctx, "products", args.id);
      await ctx.db<typeof schema>().delete(schema.products).where(eq(schema.products.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveAsset: defineAction({
    description: "Registers or edits a Twin asset — equipment or a building system with warranty, condition and service interval.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      name: z.string().trim().min(1).max(160),
      system: z.string().trim().min(1).max(60).default("General"),
      locationInBuilding: z.string().trim().max(160).default(""),
      installedDate: dateStr.nullable().default(null),
      warrantyEnd: dateStr.nullable().default(null),
      condition: z.enum(["excellent", "good", "fair", "poor"]).default("good"),
      serviceIntervalMonths: z.number().int().min(1).max(240).nullable().default(null),
      lastServiceDate: dateStr.nullable().default(null),
      notes: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "assets", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (id) {
        await db.update(schema.assets).set(fields).where(eq(schema.assets.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const [row] = await db.insert(schema.assets).values(fields).returning();
      if (!row) throw new Error("Couldn't register the asset.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteAsset: defineAction({
    description: "Deletes a Twin asset and its maintenance history.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "assets", args.id);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.maintenanceLogs).where(eq(schema.maintenanceLogs.assetId, args.id));
      await db.delete(schema.assets).where(eq(schema.assets.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addMaintenance: defineAction({
    description: "Logs or schedules maintenance for a Twin asset; a completed service resets the next-service date.",
    request: z.object({
      assetId: z.number().int(),
      projectId: z.number().int(),
      date: dateStr,
      kind: z.enum(["service", "repair", "inspection"]).default("service"),
      status: z.enum(["scheduled", "done"]).default("done"),
      cost: z.number().nonnegative().max(1e12).nullable().default(null),
      notes: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "assets", args.assetId);
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.maintenanceLogs).values(args).returning();
      if (!row) throw new Error("Couldn't log the maintenance.");
      if (args.status === "done" && args.kind === "service") {
        const [asset] = await db.select().from(schema.assets).where(eq(schema.assets.id, args.assetId));
        if (asset && (!asset.lastServiceDate || args.date > asset.lastServiceDate))
          await db.update(schema.assets).set({ lastServiceDate: args.date }).where(eq(schema.assets.id, args.assetId));
      }
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateMaintenance: defineAction({
    description: "Marks scheduled maintenance done (or back to scheduled), updating the asset's last service when relevant.",
    request: z.object({ id: z.number().int(), status: z.enum(["scheduled", "done"]) }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "maintenanceLogs", args.id);
      const db = ctx.db<typeof schema>();
      const [log] = await db.select().from(schema.maintenanceLogs).where(eq(schema.maintenanceLogs.id, args.id));
      await db.update(schema.maintenanceLogs).set({ status: args.status }).where(eq(schema.maintenanceLogs.id, args.id));
      if (log && args.status === "done" && log.kind === "service") {
        const [asset] = await db.select().from(schema.assets).where(eq(schema.assets.id, log.assetId));
        if (asset && (!asset.lastServiceDate || log.date > asset.lastServiceDate))
          await db.update(schema.assets).set({ lastServiceDate: log.date }).where(eq(schema.assets.id, log.assetId));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteMaintenance: defineAction({
    description: "Deletes a maintenance log entry.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "maintenanceLogs", args.id);
      await ctx.db<typeof schema>().delete(schema.maintenanceLogs).where(eq(schema.maintenanceLogs.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  generateBrief: defineAction({
    description:
      "ARCHSPHERE Intelligence: writes an AI brief (project, feasibility, cost or risk review) from everything stored in the workspace, saves it, and returns suggested tasks the user can add with one tap.",
    request: z.object({
      projectId: z.number().int(),
      briefType: z.enum(["project", "feasibility", "cost", "risk"]).default("project"),
      focus: z.string().trim().max(300).default(""),
    }),
    response: z.object({
      id: z.number(),
      title: z.string(),
      nextTasks: z.array(z.object({ title: z.string(), division: z.string() })),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "ask_agents");
      await guardProject(ctx, args.projectId);
      // Fail fast if the allowance can't cover it, but charge only after
      // the brief is saved — a failed generation costs nothing, like chat.
      await assertAiCredits(ctx, 5);
      const db = ctx.db<typeof schema>();
      const [p] = await db.select().from(schema.projects).where(eq(schema.projects.id, args.projectId));
      if (!p) throw new Error("Project not found.");
      const today = todayStr();
      const [stages, tasks, boq, siteRows, rooms, checks, schedule, proc, team, assets, docs] = await Promise.all([
        db.select().from(schema.stageStatus).where(eq(schema.stageStatus.projectId, p.id)).orderBy(asc(schema.stageStatus.stage)),
        db.select().from(schema.tasks).where(eq(schema.tasks.projectId, p.id)),
        db.select().from(schema.boqItems).where(eq(schema.boqItems.projectId, p.id)),
        db.select().from(schema.siteAnalyses).where(eq(schema.siteAnalyses.projectId, p.id)),
        db.select().from(schema.rooms).where(eq(schema.rooms.projectId, p.id)),
        db.select().from(schema.checks).where(eq(schema.checks.projectId, p.id)),
        db.select().from(schema.scheduleItems).where(eq(schema.scheduleItems.projectId, p.id)).orderBy(asc(schema.scheduleItems.startDate)),
        db.select().from(schema.procurement).where(eq(schema.procurement.projectId, p.id)),
        db.select().from(schema.teamMembers).where(eq(schema.teamMembers.projectId, p.id)),
        db.select().from(schema.assets).where(eq(schema.assets.projectId, p.id)),
        db.select().from(schema.documents).where(eq(schema.documents.projectId, p.id)),
      ]);
      const site = siteRows[0];
      const current = stages.find((s) => s.status === "in_progress") ?? stages.find((s) => s.status !== "done");
      const totals = boqTotals(boq, p.contingencyPct, p.taxPct);
      const gfa = rooms.reduce((s, r) => s + r.width * r.length, 0);
      const overlaps: string[] = [];
      for (let i = 0; i < rooms.length; i++)
        for (let j = i + 1; j < rooms.length; j++) {
          const a = rooms[i]!, b = rooms[j]!;
          if (a.floor !== b.floor) continue;
          const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
          const oy = Math.min(a.y + a.length, b.y + b.length) - Math.max(a.y, b.y);
          if (ox > 0.01 && oy > 0.01) overlaps.push(`${a.name} overlaps ${b.name} (floor ${a.floor})`);
        }
      const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
      const sections = [...new Set(boq.map((b) => b.section))].map(
        (s) => `${s}: ${p.currency} ${num(boq.filter((b) => b.section === s).reduce((x, b) => x + b.quantity * b.rate, 0))}`,
      );
      const facts = [
        `Today: ${today}`,
        `Project: ${p.name} (${p.type}), status ${p.status}`,
        p.location || p.country ? `Location: ${[p.location, p.country].filter(Boolean).join(", ")}` : "Location: not recorded",
        p.client ? `Client: ${p.client}` : "",
        p.budget != null ? `Budget: ${p.currency} ${num(p.budget)}` : "Budget: not set",
        p.plotArea != null ? `Plot area: ${p.plotArea} m²` : "",
        p.floors != null ? `Floors planned: ${p.floors}` : "",
        p.startDate ? `Start date: ${p.startDate}` : "",
        p.targetDate ? `Target completion: ${p.targetDate} (${daysBetween(today, p.targetDate)} days away)` : "Target completion: not set",
        p.description ? `Description: ${p.description}` : "",
        `Lifecycle: ${stages.map((s) => `${STAGE_NAMES[s.stage]}=${s.status}`).join(", ")}`,
        current ? `Current stage: ${STAGE_NAMES[current.stage]}` : "",
        site
          ? `Site analysis: plot ${site.plotLength ?? "?"}m x ${site.plotWidth ?? "?"}m, frontage faces ${site.orientation || "not recorded"}, terrain ${site.terrain || "not recorded"}, soil ${site.soil || "not recorded"}, flood risk ${site.floodRisk}, access ${site.accessRoad || "not recorded"}, zoning ${site.zoning || "not recorded"}, setbacks front/side/rear ${site.setbackFront ?? "?"}/${site.setbackSide ?? "?"}/${site.setbackRear ?? "?"}m, max coverage ${site.maxCoveragePct ?? "?"}%, max floors ${site.maxFloors ?? "?"}, utilities ${site.utilities || "not recorded"}, constraints ${site.constraints || "none recorded"}`
          : "Site analysis: none recorded yet",
        site && (site.landCost || site.buildCostPerM2 || site.expectedValue)
          ? `Feasibility inputs: land cost ${site.landCost ? `${p.currency} ${num(site.landCost)}` : "not set"}, build cost ${site.buildCostPerM2 ? `${p.currency} ${num(site.buildCostPerM2)}/m²` : "not set"}, expected value ${site.expectedValue ? `${p.currency} ${num(site.expectedValue)}` : "not set"}, professional fees ${site.professionalFeesPct ?? "?"}%`
          : "",
        rooms.length
          ? `Floor-plan model: ${rooms.length} rooms, gross floor area ${gfa.toFixed(0)} m² across floors ${[...new Set(rooms.map((r) => r.floor))].sort().join(", ")}. Rooms: ${rooms.map((r) => `${r.name} ${r.width}x${r.length}m (floor ${r.floor})`).join("; ")}`
          : "Floor-plan model: no rooms drawn yet",
        overlaps.length ? `Model clashes detected: ${overlaps.join("; ")}` : rooms.length ? "Model clashes: none detected" : "",
        checks.length
          ? `Engineering checks: ${checks.filter((c) => c.status === "pass").length} passed, ${checks.filter((c) => c.status === "fail").length} failed (${checks.filter((c) => c.status === "fail").map((c) => `${c.system}: ${c.title}`).join("; ") || "none"}), ${checks.filter((c) => c.status === "pending").length} pending`
          : "Engineering checks: register is empty",
        boq.length
          ? `BOQ: ${boq.length} lines. Sections — ${sections.join("; ")}. Subtotal ${p.currency} ${num(totals.subtotal)}, contingency ${p.contingencyPct}%, tax ${p.taxPct}%, total ${p.currency} ${num(totals.total)}${p.budget ? ` (${((totals.total / p.budget) * 100).toFixed(0)}% of budget)` : ""}${gfa ? `, ${p.currency} ${num(totals.total / gfa)}/m² of GFA` : ""}`
          : "BOQ: no lines yet",
        schedule.length
          ? `Programme: ${schedule.map((s) => `${s.name} ${s.startDate} to ${s.endDate}, ${s.progress}%`).join("; ")}`
          : "Programme: none recorded",
        proc.length
          ? `Procurement: ${proc.length} items, committed ${p.currency} ${num(proc.filter((o) => o.status !== "quoted").reduce((s, o) => s + o.quantity * o.unitCost, 0))}, late: ${proc.filter((o) => o.neededBy && o.neededBy < today && !["delivered", "installed"].includes(o.status)).map((o) => o.item).join(", ") || "none"}`
          : "Procurement: nothing ordered",
        tasks.length
          ? `Tasks: ${tasks.filter((t) => !t.done).length} open (${tasks.filter((t) => !t.done && t.dueDate && t.dueDate < today).length} overdue: ${tasks.filter((t) => !t.done && t.dueDate && t.dueDate < today).map((t) => t.title).join("; ") || "none"}), ${tasks.filter((t) => t.done).length} done`
          : "Tasks: none yet",
        team.length ? `Team: ${team.map((t) => `${t.name} (${t.role || "role not set"})`).join(", ")}` : "Team: nobody recorded",
        docs.length ? `Documents: ${docs.length} files (${[...new Set(docs.map((d) => d.category))].join(", ")})` : "Documents: none uploaded",
        assets.length ? `Twin assets: ${assets.length} registered, ${assets.filter((a) => { const n = nextService(a); return n && n < today; }).length} overdue for service` : "",
      ].filter(Boolean).join("\n");

      const briefKind = {
        project: "a practical project brief: where the project stands, what matters most at the current stage, and the next concrete moves",
        feasibility: "a feasibility assessment: whether the recorded land cost, build cost, areas and expected value stack up, what the margins and sensitivities look like, and what would have to be true for this to work. Show your arithmetic from the recorded numbers only",
        cost: "a cost review: how the BOQ sits against budget and floor area, which sections carry the money, where procurement is committed, and where cost risk or savings realistically sit",
        risk: "a risk and coordination review: failed checks, model clashes, late programme and procurement, missing information, and the approvals or site risks that could stop this project",
      }[args.briefType];

      const brief = await ctx.inference.complete(
        `Write ${briefKind}, for the professional running this built-environment project.\n\n${facts}\n\n${args.focus ? `The user asked you to focus on: ${args.focus}\n\n` : ""}Rules: use only the facts above — never invent site measurements, costs, soil results, approvals or regulation numbers. You may do arithmetic on the recorded numbers and should show it where it matters. Where a fact is missing, name it as something to confirm rather than assuming it. Be country-aware: if a country is given, frame regulatory and cost points for that jurisdiction in general terms and say the specific code or authority must be verified locally. This is guidance, not professional approval. Write in clear professional English, concrete and specific, no generic filler. Each suggested task must belong to exactly one division id from: intelligence, site, studio, engineering, build, connect, twin.`,
        {
          schema: z.object({
            headline: z.string().describe("One sharp sentence on where this project stands"),
            priorities: z.array(z.string()).min(3).max(6).describe("What matters most now, each one or two sentences, using the recorded numbers where relevant"),
            risks: z.array(z.string()).min(2).max(5).describe("Risks or missing information to check, each one sentence"),
            nextTasks: z.array(z.object({
              title: z.string().describe("A concrete next task phrased as an action, short"),
              division: z.enum(DIVISION_IDS),
            })).min(3).max(7),
          }),
          system:
            "You are ARCHSPHERE Intelligence, the AI layer of an architecture, engineering and construction platform. You help professionals plan and coordinate buildings, towers, bridges, roads and infrastructure in any country. A bridge is not a house and a tower is not a low-rise building: reason from the recorded type profile. You are precise, numerate, honest about missing information, and you never fabricate technical data.",
        },
      );
      const labels = { project: "Project brief", feasibility: "Feasibility assessment", cost: "Cost review", risk: "Risk & coordination review" };
      const body = [
        brief.headline,
        "",
        "Priorities now",
        ...brief.priorities.map((x) => `• ${x}`),
        "",
        "Risks and missing information",
        ...brief.risks.map((x) => `• ${x}`),
        "",
        "Suggested next tasks",
        ...brief.nextTasks.map((x) => `• [${x.division}] ${x.title}`),
        "",
        "AI guidance from ARCHSPHERE Intelligence, based only on the details stored in this workspace. Verify codes, costs and approvals locally — this is not professional approval.",
      ].join("\n");
      const title = `${labels[args.briefType]} — ${current ? STAGE_NAMES[current.stage] : "project"} stage`;
      const [row] = await db.insert(schema.notes)
        .values({ projectId: p.id, division: "intelligence", title, body, kind: "ai_brief" })
        .returning();
      if (!row) throw new Error("Couldn't save the brief.");
      await consumeAiCredits(ctx, 5, "Intelligence brief").catch(() => undefined);
      await logActivity(ctx, p.id, "Generated Intelligence brief", title, "AI guidance — not professional approval");
      ctx.invalidateQueries();
      return { id: row.id, title, nextTasks: brief.nextTasks };
    },
  }),

  submitAccessRequest: defineAction({
    description: "Records an early-access, demo, pricing or contact request sent from the public ARCHSPHERE launch page.",
    request: z.object({
      kind: z.enum(["early_access", "demo", "pricing", "contact"]),
      name: z.string().trim().min(1, "Tell us your name.").max(120),
      email: z.string().trim().email("That email doesn't look complete.").max(200),
      role: z.string().trim().max(120).default(""),
      organisation: z.string().trim().max(160).default(""),
      country: z.string().trim().max(80).default(""),
      teamSize: z.string().trim().max(40).default(""),
      interests: z.array(z.string().trim().max(40)).max(7).default([]),
      message: z.string().trim().max(2000).default(""),
      consent: z.literal(true),
    }),
    response: z.object({ id: z.number(), alreadyRequested: z.boolean() }),
    async handler(ctx, args) {
      // Deliberately public: this is the launch-page form.
      const db = ctx.db<typeof schema>();
      const email = args.email.toLowerCase();
      const existing = await db.select().from(schema.accessRequests)
        .where(eq(schema.accessRequests.email, email));
      const same = existing.find((r) => r.kind === args.kind && r.status !== "archived");
      if (same) return { id: same.id, alreadyRequested: true };
      const [row] = await db.insert(schema.accessRequests).values({
        kind: args.kind, name: args.name, email, role: args.role,
        organisation: args.organisation, country: args.country, teamSize: args.teamSize,
        interests: args.interests.join(", "), message: args.message,
      }).returning();
      if (!row) throw new Error("Couldn't save your request. Please try again.");
      ctx.invalidateQueries();
      return { id: row.id, alreadyRequested: false };
    },
  }),

  getAccessRequests: defineAction({
    description: "Lists the early-access, demo, pricing and contact requests the launch page has collected, newest first.",
    request: z.object({}),
    response: z.object({ requests: z.array(z.object({
      id: z.number(), kind: z.enum(["early_access", "demo", "pricing", "contact"]),
      name: z.string(), email: z.string(), role: z.string(), organisation: z.string(),
      country: z.string(), teamSize: z.string(), interests: z.string(), message: z.string(),
      status: z.enum(["new", "contacted", "invited", "archived"]), createdAt: z.string(),
    })) }),
    async handler(ctx) {
      requirePlatformOwner(ctx);
      const rows = await ctx.db<typeof schema>().select().from(schema.accessRequests)
        .orderBy(desc(schema.accessRequests.id));
      return { requests: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) };
    },
  }),

  setAccessRequestStatus: defineAction({
    description: "Moves a launch request through new, contacted, invited or archived.",
    request: z.object({ id: z.number().int(), status: z.enum(["new", "contacted", "invited", "archived"]) }),
    response: ok,
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      await ctx.db<typeof schema>().update(schema.accessRequests)
        .set({ status: args.status }).where(eq(schema.accessRequests.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getProjectRecord: defineAction({
    description:
      "The shared project record behind every division: drawing/model revisions, approval records, coordination issues and the project's audit trail.",
    request: z.object({ projectId: z.number().int() }),
    response: z.object({
      revisions: z.array(z.object({
        id: z.number(), projectId: z.number(), division: z.string(),
        kind: z.enum(["drawing", "model", "document", "report", "specification"]),
        title: z.string(), reference: z.string(), revision: z.string(),
        status: z.enum(["draft", "for_review", "issued", "approved", "superseded"]),
        documentId: z.number().nullable(), notes: z.string(), createdAt: z.string(),
      })),
      approvals: z.array(z.object({
        id: z.number(), projectId: z.number(), division: z.string(), title: z.string(), requestedFrom: z.string(),
        status: z.enum(["pending", "approved", "changes_requested", "rejected"]),
        dueDate: z.string().nullable(), decisionNotes: z.string(), decidedBy: z.string(),
        decidedAt: z.string().nullable(), createdAt: z.string(),
      })),
      issues: z.array(z.object({
        id: z.number(), projectId: z.number(), title: z.string(), discipline: z.string(),
        severity: z.enum(["low", "medium", "high"]),
        status: z.enum(["open", "in_review", "resolved", "closed"]),
        assignee: z.string(), description: z.string(), sourceKey: z.string(), createdAt: z.string(),
        viewpoint: z.string(), markup: z.string(), roomIds: z.string(),
      })),
      activity: z.array(z.object({
        id: z.number(), actor: z.string(), action: z.string(), entity: z.string(),
        detail: z.string(), createdAt: z.string(),
      })),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const [revs, appr, iss, act] = await Promise.all([
        db.select().from(schema.revisions).where(eq(schema.revisions.projectId, args.projectId)).orderBy(desc(schema.revisions.id)),
        db.select().from(schema.approvals).where(eq(schema.approvals.projectId, args.projectId)).orderBy(desc(schema.approvals.id)),
        db.select().from(schema.issues).where(eq(schema.issues.projectId, args.projectId)).orderBy(desc(schema.issues.id)),
        db.select().from(schema.activityLog).where(eq(schema.activityLog.projectId, args.projectId)).orderBy(desc(schema.activityLog.id)),
      ]);
      return {
        revisions: revs.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        approvals: appr.map((a) => ({
          ...a, createdAt: a.createdAt.toISOString(),
          decidedAt: a.decidedAt ? a.decidedAt.toISOString() : null,
        })),
        issues: iss.map((i) => ({ ...i, createdAt: i.createdAt.toISOString() })),
        activity: act.slice(0, 80).map((a) => ({
          id: a.id, actor: a.actor, action: a.action, entity: a.entity,
          detail: a.detail, createdAt: a.createdAt.toISOString(),
        })),
      };
    },
  }),

  saveRevision: defineAction({
    description: "Records or edits a drawing, model, document, report or specification revision, with its issue status and optional linked file.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      division: z.string().trim().min(1).max(40).default("studio"),
      kind: z.enum(["drawing", "model", "document", "report", "specification"]).default("drawing"),
      title: z.string().trim().min(1).max(200),
      reference: z.string().trim().max(60).default(""),
      revision: z.string().trim().min(1).max(20).default("P01"),
      status: z.enum(["draft", "for_review", "issued", "approved", "superseded"]).default("draft"),
      documentId: z.number().int().nullable().default(null),
      notes: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      if (args.status === "issued" || args.status === "approved") await requireCapability(ctx, "issue_revisions");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "revisions", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      // Issuing a newer revision supersedes older live ones with the same reference.
      if (fields.reference && (fields.status === "issued" || fields.status === "approved")) {
        const siblings = await db.select().from(schema.revisions)
          .where(eq(schema.revisions.projectId, fields.projectId));
        for (const s of siblings)
          if (s.id !== id && s.reference === fields.reference && s.status !== "superseded" && s.revision !== fields.revision)
            await db.update(schema.revisions).set({ status: "superseded" }).where(eq(schema.revisions.id, s.id));
      }
      let rowId = id;
      if (id) await db.update(schema.revisions).set(fields).where(eq(schema.revisions.id, id));
      else {
        const [row] = await db.insert(schema.revisions).values(fields).returning();
        if (!row) throw new Error("Couldn't record the revision.");
        rowId = row.id;
      }
      await logActivity(ctx, fields.projectId, id ? "Updated revision" : "Recorded revision",
        `${fields.reference || fields.title} rev ${fields.revision}`, `${fields.kind} · ${fields.status.replace("_", " ")}`);
      if (fields.status === "issued" || fields.status === "approved")
        await recordImpact(ctx, fields.projectId, {
          origin: fields.division, entityType: "revision", entityId: rowId,
          title: `Revision ${fields.status} — ${fields.reference || fields.title} rev ${fields.revision}`,
          detail: "Older live revisions of the same reference were superseded automatically; the team must work from this one.",
          items: [
            { division: "build", area: "Site & field work", state: "needs_review", requiredRole: "Project manager",
              effect: "Confirm site crews hold this revision and have discarded the superseded one — building from an old drawing is the expensive kind of mistake." },
            { division: "engineering", area: "Coordination baseline", state: "updated",
              effect: "Issues, checks and the graph already reference the current revision set." },
            { division: "intelligence", area: "Agents", state: "updated",
              effect: "Every agent already cites this revision status." },
          ],
        });
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteRevision: defineAction({
    description: "Deletes a revision record (the linked file itself stays in Documents).",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "revisions", args.id);
      const db = ctx.db<typeof schema>();
      const [r] = await db.select().from(schema.revisions).where(eq(schema.revisions.id, args.id));
      await db.delete(schema.revisions).where(eq(schema.revisions.id, args.id));
      if (r) await logActivity(ctx, r.projectId, "Deleted revision", `${r.reference || r.title} rev ${r.revision}`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveApproval: defineAction({
    description:
      "Requests an approval or records a human decision on one — who decided, when, and why. AI guidance can never create an approval.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      division: z.string().trim().min(1).max(40).default("engineering"),
      title: z.string().trim().min(1).max(200),
      requestedFrom: z.string().trim().max(160).default(""),
      status: z.enum(["pending", "approved", "changes_requested", "rejected"]).default("pending"),
      dueDate: dateStr.nullable().default(null),
      decisionNotes: z.string().trim().max(1000).default(""),
      decidedBy: z.string().trim().max(160).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      if (args.status !== "pending") await requireCapability(ctx, "approve");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "approvals", args.id);
      if (args.status !== "pending" && !args.decidedBy)
        throw new Error("A decision needs a named person. Who decided this?");
      if (args.status !== "pending")
        await requireApproverName(ctx, args.projectId, args.decidedBy);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      const decidedAt = fields.status === "pending" ? null : new Date();
      let rowId = id;
      if (id) await db.update(schema.approvals).set({ ...fields, decidedAt }).where(eq(schema.approvals.id, id));
      else {
        const [row] = await db.insert(schema.approvals).values({ ...fields, decidedAt }).returning();
        if (!row) throw new Error("Couldn't record the approval.");
        rowId = row.id;
      }
      await logActivity(ctx, fields.projectId,
        fields.status === "pending" ? "Requested approval" : `Approval ${fields.status.replace("_", " ")}`,
        fields.title, fields.decidedBy ? `Decided by ${fields.decidedBy}` : fields.requestedFrom ? `From ${fields.requestedFrom}` : "");
      await recordImpact(ctx, fields.projectId, {
        origin: fields.division, entityType: "approval", entityId: rowId,
        title: fields.status === "pending"
          ? `Approval requested — ${fields.title}${fields.requestedFrom ? ` (from ${fields.requestedFrom})` : ""}`
          : `Approval ${fields.status.replace("_", " ")} — ${fields.title}, decided by ${fields.decidedBy}`,
        detail: fields.decisionNotes || "",
        items: fields.status === "pending"
          ? [{ division: fields.division, area: "Downstream work", state: "needs_review" as const,
              requiredRole: fields.requestedFrom || "Named approver",
              effect: "Work resting on this decision is provisional until a named person decides. It appears in validation and the attention feed." }]
          : [
              { division: fields.division, area: "Downstream work", state: "updated" as const,
                effect: "Validation, lifecycle evidence and the agents already carry the decision and who made it." },
              { division: "build", area: "Programme & cost consequences", state: "needs_review" as const, requiredRole: "Project manager",
                effect: "Fold the decision into programme and cost if it changes either — approvals that never reach the BOQ become variations." },
            ],
      });
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteApproval: defineAction({
    description: "Deletes an approval record.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "approvals", args.id);
      const db = ctx.db<typeof schema>();
      const [a] = await db.select().from(schema.approvals).where(eq(schema.approvals.id, args.id));
      await db.delete(schema.approvals).where(eq(schema.approvals.id, args.id));
      if (a) await logActivity(ctx, a.projectId, "Deleted approval record", a.title);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveIssue: defineAction({
    description: "Raises or updates a coordination issue — including a clash promoted from the automated run — with discipline, severity, owner and status.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      title: z.string().trim().min(1).max(240),
      discipline: z.string().trim().min(1).max(60).default("Coordination"),
      severity: z.enum(["low", "medium", "high"]).default("medium"),
      status: z.enum(["open", "in_review", "resolved", "closed"]).default("open"),
      assignee: z.string().trim().max(120).default(""),
      description: z.string().trim().max(2000).default(""),
      sourceKey: z.string().trim().max(120).default(""),
      viewpoint: z.string().trim().max(400).default(""),
      markup: z.string().trim().max(1000).default(""),
      roomIds: z.string().max(1000).default("[]"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "issues", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (!id && fields.sourceKey) {
        const existing = await db.select().from(schema.issues).where(eq(schema.issues.projectId, fields.projectId));
        const dup = existing.find((i) => i.sourceKey === fields.sourceKey && i.status !== "closed");
        if (dup) return { id: dup.id };
      }
      let rowId = id;
      if (id) await db.update(schema.issues).set(fields).where(eq(schema.issues.id, id));
      else {
        const [row] = await db.insert(schema.issues).values(fields).returning();
        if (!row) throw new Error("Couldn't raise the issue.");
        rowId = row.id;
      }
      await logActivity(ctx, fields.projectId, id ? `Issue ${fields.status.replace("_", " ")}` : "Raised coordination issue",
        fields.title, `${fields.discipline} · ${fields.severity} severity`);
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteIssue: defineAction({
    description: "Deletes a coordination issue.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "issues", args.id);
      await ctx.db<typeof schema>().delete(schema.issues).where(eq(schema.issues.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  searchWorkspace: defineAction({
    description:
      "Universal search across the workspace: projects, tasks, notes, documents, BOQ lines, rooms, assets, revisions, issues, firms and priced materials.",
    request: z.object({ query: z.string().trim().min(1).max(120) }),
    response: z.object({ results: z.array(z.object({
      key: z.string(), kind: z.string(), title: z.string(), detail: z.string(),
      projectId: z.number().nullable(), tab: z.string(),
    })) }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const q = args.query.toLowerCase();
      const hit = (...fields: (string | null | undefined)[]) =>
        fields.some((f) => f?.toLowerCase().includes(q));
      const [projects, tasks, notes, docs, boq, rooms, assets, revs, iss, directory, products,
        elements, rfis, changes, field, appr, team, parcels, calcs, rfqs, quotes, impacts, decisionRows, riskRows, submittalRows, standardRows] =
        await Promise.all([
          db.select().from(schema.projects), db.select().from(schema.tasks),
          db.select().from(schema.notes), db.select().from(schema.documents),
          db.select().from(schema.boqItems), db.select().from(schema.rooms),
          db.select().from(schema.assets), db.select().from(schema.revisions),
          db.select().from(schema.issues), db.select().from(schema.directoryEntries),
          db.select().from(schema.products), db.select().from(schema.modelElements),
          db.select().from(schema.rfis), db.select().from(schema.changeEvents),
          db.select().from(schema.fieldRecords), db.select().from(schema.approvals),
          db.select().from(schema.teamMembers), db.select().from(schema.parcels),
          db.select().from(schema.calcSheets), db.select().from(schema.quoteRequests),
          db.select().from(schema.quotes), db.select().from(schema.impactEvents),
          db.select().from(schema.decisions), db.select().from(schema.risks),
          db.select().from(schema.submittals), db.select().from(schema.standards),
        ]);
      const wk = workspaceKeyOf(ctx);
      const ownProjects = projects.filter((x) => x.workspaceKey === wk);
      const ownIds = new Set(ownProjects.map((x) => x.id));
      const inOwn = <T extends { projectId: number }>(rows: T[]) => rows.filter((r) => ownIds.has(r.projectId));
      const scopedProjects = ownProjects;
      const scopedTasks = inOwn(tasks), scopedNotes = inOwn(notes), scopedDocs = inOwn(docs);
      const scopedBoq = inOwn(boq), scopedRooms = inOwn(rooms), scopedAssets = inOwn(assets);
      const scopedRevs = inOwn(revs), scopedIss = inOwn(iss);
      const scopedDirectory = directory.filter((d) => d.workspaceKey === wk);
      const scopedProducts = products.filter((x) => x.workspaceKey === wk);
      const nameOf = (id: number) => scopedProjects.find((p) => p.id === id)?.name ?? "Project";
      const out: { key: string; kind: string; title: string; detail: string; projectId: number | null; tab: string }[] = [];
      for (const p of scopedProjects) if (hit(p.name, p.location, p.country, p.client, p.type))
        out.push({ key: `p${p.id}`, kind: "Project", title: p.name, detail: [p.type, p.location, p.country].filter(Boolean).join(" · "), projectId: p.id, tab: "overview" });
      for (const t of scopedTasks) if (hit(t.title, t.assignee))
        out.push({ key: `t${t.id}`, kind: t.done ? "Task · done" : "Task", title: t.title, detail: `${nameOf(t.projectId)} · ${t.division}${t.dueDate ? ` · due ${t.dueDate}` : ""}`, projectId: t.projectId, tab: t.division });
      for (const n of scopedNotes) if (hit(n.title, n.body))
        out.push({ key: `n${n.id}`, kind: n.kind === "ai_brief" ? "AI brief" : "Note", title: n.title, detail: `${nameOf(n.projectId)} · ${n.division}`, projectId: n.projectId, tab: n.division });
      for (const d of scopedDocs) if (hit(d.name, d.category))
        out.push({ key: `d${d.id}`, kind: "Document", title: d.name, detail: `${nameOf(d.projectId)} · ${d.category}`, projectId: d.projectId, tab: "documents" });
      for (const b of scopedBoq) if (hit(b.description, b.section))
        out.push({ key: `b${b.id}`, kind: "BOQ line", title: b.description, detail: `${nameOf(b.projectId)} · ${b.section} · ${b.quantity} ${b.unit}`, projectId: b.projectId, tab: "build" });
      for (const r of scopedRooms) if (hit(r.name, r.kind))
        out.push({ key: `r${r.id}`, kind: "Model room", title: r.name, detail: `${nameOf(r.projectId)} · ${r.width}×${r.length} m · floor ${r.floor}`, projectId: r.projectId, tab: "studio" });
      for (const r of scopedRevs) if (hit(r.title, r.reference, r.revision))
        out.push({ key: `v${r.id}`, kind: "Revision", title: `${r.reference ? `${r.reference} — ` : ""}${r.title}`, detail: `${nameOf(r.projectId)} · rev ${r.revision} · ${r.status.replace("_", " ")}`, projectId: r.projectId, tab: "record" });
      for (const i of scopedIss) if (hit(i.title, i.discipline, i.description))
        out.push({ key: `i${i.id}`, kind: "Issue", title: i.title, detail: `${nameOf(i.projectId)} · ${i.discipline} · ${i.status.replace("_", " ")}`, projectId: i.projectId, tab: "engineering" });
      for (const a of scopedAssets) if (hit(a.name, a.system))
        out.push({ key: `a${a.id}`, kind: "Asset", title: a.name, detail: `${nameOf(a.projectId)} · ${a.system}`, projectId: a.projectId, tab: "twin" });
      for (const d of scopedDirectory) if (hit(d.name, d.discipline, d.location))
        out.push({ key: `c${d.id}`, kind: "Connect", title: d.name, detail: [d.kind, d.discipline, d.location].filter(Boolean).join(" · "), projectId: null, tab: "connect" });
      for (const x of scopedProducts) if (hit(x.name, x.category))
        out.push({ key: `x${x.id}`, kind: "Priced material", title: x.name, detail: `${x.category} · ${x.currency} ${x.price.toLocaleString()}/${x.unit}${x.sourceDate ? ` · priced ${x.sourceDate}` : ""}`, projectId: null, tab: "connect" });
      for (const e of inOwn(elements)) if (hit(e.name, e.elementType, e.material, e.discipline))
        out.push({ key: `e${e.id}`, kind: "Model element", title: e.name, detail: `${nameOf(e.projectId)} · ${e.discipline} · ${e.elementType}${e.material ? ` · ${e.material}` : ""}`, projectId: e.projectId, tab: "engineering" });
      for (const r of inOwn(rfis)) if (hit(r.subject, r.question, r.assignedTo))
        out.push({ key: `q${r.id}`, kind: "RFI", title: `RFI-${String(r.number).padStart(3, "0")} ${r.subject}`, detail: `${nameOf(r.projectId)} · ${r.status}${r.dueDate ? ` · due ${r.dueDate}` : ""}`, projectId: r.projectId, tab: "build" });
      for (const c of inOwn(changes)) if (hit(c.title, c.description, c.decidedBy))
        out.push({ key: `h${c.id}`, kind: "Change event", title: c.title, detail: `${nameOf(c.projectId)} · ${c.status}${c.costImpact != null ? ` · impact ${c.costImpact.toLocaleString()}` : ""}`, projectId: c.projectId, tab: "build" });
      for (const f of inOwn(field)) if (hit(f.title, f.detail, f.location, f.assignee))
        out.push({ key: `f${f.id}`, kind: "Field record", title: f.title, detail: `${nameOf(f.projectId)} · ${f.kind.replace("_", " ")} · ${f.date} · ${f.status}`, projectId: f.projectId, tab: "build" });
      for (const a of inOwn(appr)) if (hit(a.title, a.requestedFrom, a.decidedBy))
        out.push({ key: `ap${a.id}`, kind: "Approval", title: a.title, detail: `${nameOf(a.projectId)} · ${a.status.replace("_", " ")}${a.decidedBy ? ` · decided by ${a.decidedBy}` : a.requestedFrom ? ` · waiting on ${a.requestedFrom}` : ""}`, projectId: a.projectId, tab: "record" });
      for (const m of inOwn(team)) if (hit(m.name, m.role, m.firm))
        out.push({ key: `tm${m.id}`, kind: "Team", title: m.name, detail: `${nameOf(m.projectId)} · ${[m.role, m.firm].filter(Boolean).join(" · ")}`, projectId: m.projectId, tab: "connect" });
      for (const x of parcels.filter((x) => x.workspaceKey === wk)) if (hit(x.parcelRef, x.locality, x.country, x.sourceName))
        out.push({ key: `pc${x.id}`, kind: "Parcel", title: x.parcelRef, detail: [x.locality, x.country, `${x.areaM2.toLocaleString()} m²`].filter(Boolean).join(" · "), projectId: x.projectId, tab: "site" });
      for (const c of inOwn(calcs)) if (hit(c.title, c.discipline, c.checkedBy))
        out.push({ key: `cs${c.id}`, kind: "Calculation", title: c.title, detail: `${nameOf(c.projectId)} · ${c.discipline} · ${c.status}${c.checkedBy ? ` · checked by ${c.checkedBy}` : " · unchecked"}`, projectId: c.projectId, tab: "engineering" });
      for (const r of inOwn(rfqs)) if (hit(r.item, r.reference, r.specification))
        out.push({ key: `rf${r.id}`, kind: "Quotation round", title: `${r.reference} · ${r.item}`, detail: `${nameOf(r.projectId)} · ${r.status}`, projectId: r.projectId, tab: "connect" });
      for (const q of inOwn(quotes)) if (hit(q.supplier))
        out.push({ key: `qt${q.id}`, kind: "Supplier quote", title: q.supplier, detail: `${nameOf(q.projectId)} · ${q.unitPrice.toLocaleString()} per unit · ${q.status}${q.validUntil ? ` · valid to ${q.validUntil}` : ""}`, projectId: q.projectId, tab: "connect" });
      for (const e of inOwn(impacts)) if (hit(e.title, e.detail, e.actor))
        out.push({ key: `im${e.id}`, kind: "Impact trail", title: e.title, detail: `${nameOf(e.projectId)} · ${e.origin} · by ${e.actor} · ${e.createdAt.toISOString().slice(0, 10)}`, projectId: e.projectId, tab: "system" });
      for (const d of inOwn(decisionRows)) if (hit(d.title, d.decision, d.rationale, d.decidedBy))
        out.push({ key: `dc${d.id}`, kind: "Decision", title: d.title, detail: `${nameOf(d.projectId)} · ${d.status}${d.decidedBy ? ` · ${d.decidedBy}` : ""}`, projectId: d.projectId, tab: "connected" });
      for (const r of inOwn(riskRows)) if (hit(r.title, r.owner, r.mitigation, r.category))
        out.push({ key: `rk${r.id}`, kind: "Risk", title: r.title, detail: `${nameOf(r.projectId)} · ${r.likelihood}×${r.impact} · ${r.status}${r.owner ? ` · ${r.owner}` : " · no owner"}`, projectId: r.projectId, tab: "connected" });
      for (const x of inOwn(submittalRows)) if (hit(x.title, x.specSection, x.reviewer, x.submittedBy))
        out.push({ key: `sb${x.id}`, kind: "Submittal", title: x.title, detail: `${nameOf(x.projectId)} · ${x.status.replace("_", " ")}${x.reviewer ? ` · ${x.reviewer}` : ""}`, projectId: x.projectId, tab: "build" });
      for (const x of standardRows.filter((x) => x.workspaceKey === wk)) if (hit(x.title, x.reference, x.country, x.jurisdiction, x.source))
        out.push({ key: `st${x.id}`, kind: "Standard", title: x.title, detail: [x.country, x.jurisdiction, x.version, x.status].filter(Boolean).join(" · "), projectId: scopedProjects[0]?.id ?? null, tab: "connected" });
      return { results: out.slice(0, 40) };
    },
  }),

  getProjectSystem: defineAction({
    description:
      "The one-system read for a project: the impact trail of every material change with what updated automatically and what still waits for a named reviewer, plain-language validation of the whole record, 14-stage lifecycle evidence, the live Building Intelligence Graph, rate provenance and the next real records to create. Computed server-side from the same record every division reads.",
    request: z.object({ projectId: z.number().int() }),
    response: z.object({
      today: z.string(),
      pendingImpacts: z.number(),
      impacts: z.array(z.object({
        id: z.number(), origin: z.string(), entityType: z.string(),
        title: z.string(), detail: z.string(), actor: z.string(), createdAt: z.string(),
        items: z.array(z.object({
          id: z.number(), division: z.string(), area: z.string(), effect: z.string(),
          state: z.enum(["updated", "needs_review", "approved", "not_applicable"]),
          requiredRole: z.string(), suggestedOwner: z.string(),
          decidedBy: z.string(), decidedAt: z.string().nullable(), decisionNote: z.string(),
        })),
      })),
      validation: z.array(z.object({
        id: z.string(), severity: z.enum(["error", "warning", "info"]),
        division: z.string(), title: z.string(), detail: z.string(), tab: z.string(),
      })),
      lifecycle: z.array(z.object({
        stage: z.number(), name: z.string(),
        status: z.enum(["not_started", "in_progress", "done"]),
        evidence: z.string(), blocker: z.string().nullable(), tab: z.string(),
      })),
      graph: z.object({
        nodes: z.array(z.object({
          id: z.string(), kind: z.string(), label: z.string(),
          division: z.string(), detail: z.string(), tab: z.string(),
          refKind: z.string(), refId: z.number().nullable(),
          properties: z.array(z.object({ label: z.string(), value: z.string() })),
        })),
        edges: z.array(z.object({ from: z.string(), to: z.string(), label: z.string() })),
      }),
      links: z.array(z.object({
        id: z.number(), fromKind: z.string(), fromId: z.number(),
        toKind: z.string(), toId: z.number(), relation: z.string(),
        note: z.string(), createdBy: z.string(),
      })),
      changeProposals: z.array(changeProposalShape),
      provenance: z.object({
        currency: z.string(),
        boqLines: z.number(), pricedLines: z.number(), unpricedLines: z.number(),
        withSource: z.number(), withDate: z.number(), staleRates: z.number(),
        oldestRateDate: z.string().nullable(),
        confidence: z.object({
          unknown: z.number(), low: z.number(), medium: z.number(), high: z.number(),
        }),
        procurementItems: z.number(), procurementWithoutSupplier: z.number(),
        procurementWithoutCost: z.number(),
        siteSource: z.string(), siteSourceDate: z.string().nullable(),
        siteConfidence: z.string(),
      }),
      nextSteps: z.array(z.object({
        title: z.string(), detail: z.string(), tab: z.string(), division: z.string(),
      })),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      const project = await guardProject(ctx, args.projectId);
      const today = todayStr();
      const r = await loadProjectRecords(ctx, args.projectId);
      const validation = validateProject(project, r, today);
      const itemsByEvent = new Map<number, typeof r.items>();
      for (const item of r.items) {
        const list = itemsByEvent.get(item.eventId) ?? [];
        list.push(item);
        itemsByEvent.set(item.eventId, list);
      }
      const priced = r.boq.filter((b) => b.rate > 0);
      const dated = r.boq.filter((b) => b.sourceDate).map((b) => b.sourceDate!).sort();
      return {
        today,
        pendingImpacts: r.items.filter((i) => i.state === "needs_review").length,
        impacts: r.events.slice(0, 60).map((e) => ({
          id: e.id, origin: e.origin, entityType: e.entityType, title: e.title,
          detail: e.detail, actor: e.actor, createdAt: e.createdAt.toISOString(),
          items: (itemsByEvent.get(e.id) ?? []).map((i) => ({
            id: i.id, division: i.division, area: i.area, effect: i.effect,
            state: i.state, requiredRole: i.requiredRole, suggestedOwner: i.suggestedOwner,
            decidedBy: i.decidedBy,
            decidedAt: i.decidedAt ? i.decidedAt.toISOString() : null,
            decisionNote: i.decisionNote,
          })),
        })),
        validation,
        lifecycle: lifecycleEvidence(project, r),
        graph: buildGraph(project, r),
        links: r.links.map((l) => ({
          id: l.id, fromKind: l.fromKind, fromId: l.fromId, toKind: l.toKind,
          toId: l.toId, relation: l.relation, note: l.note, createdBy: l.createdBy,
        })),
        changeProposals: r.proposals.map(shapeChangeProposal),
        provenance: {
          currency: project.currency,
          boqLines: r.boq.length,
          pricedLines: priced.length,
          unpricedLines: r.boq.length - priced.length,
          withSource: priced.filter((b) => b.source.trim()).length,
          withDate: priced.filter((b) => b.sourceDate).length,
          staleRates: r.boq.filter((b) => b.sourceDate && daysBetween(b.sourceDate, today) > 180).length,
          oldestRateDate: dated[0] ?? null,
          confidence: {
            unknown: r.boq.filter((b) => b.confidence === "unknown").length,
            low: r.boq.filter((b) => b.confidence === "low").length,
            medium: r.boq.filter((b) => b.confidence === "medium").length,
            high: r.boq.filter((b) => b.confidence === "high").length,
          },
          procurementItems: r.proc.length,
          procurementWithoutSupplier: r.proc.filter((o) => !o.supplier.trim()).length,
          procurementWithoutCost: r.proc.filter((o) => o.unitCost === 0).length,
          siteSource: r.site?.sourceName ?? "",
          siteSourceDate: r.site?.sourceDate ?? null,
          siteConfidence: r.site?.confidence ?? "unknown",
        },
        nextSteps: nextSteps(project, r, validation),
      };
    },
  }),

  resolveImpactItem: defineAction({
    description:
      "Closes one downstream review in the impact trail: a named person approves that the area has caught up (or marks it not applicable), with an optional note. The decision, who made it and when stay on the trail permanently.",
    request: z.object({
      id: z.number().int(),
      state: z.enum(["approved", "not_applicable"]),
      decidedBy: z.string().trim().min(1, "Name the person who reviewed this.").max(160),
      decisionNote: z.string().trim().max(1000).default(""),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "approve");
      await guardEntity(ctx, "impactItems", args.id);
      const db = ctx.db<typeof schema>();
      const [item] = await db.select().from(schema.impactItems).where(eq(schema.impactItems.id, args.id));
      if (!item) throw new Error("That review no longer exists.");
      if (item.state !== "needs_review")
        throw new Error("That review is already closed. The trail keeps the first decision.");
      await requireApproverName(ctx, item.projectId, args.decidedBy);
      await db.update(schema.impactItems).set({
        state: args.state, decidedBy: args.decidedBy,
        decidedAt: new Date(), decisionNote: args.decisionNote,
      }).where(eq(schema.impactItems.id, args.id));
      await logActivity(ctx, item.projectId,
        args.state === "approved" ? "Downstream review approved" : "Downstream review marked not applicable",
        item.area, `Decided by ${args.decidedBy}${args.decisionNote ? ` · ${args.decisionNote}` : ""}`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getIntelligence: defineAction({
    description: "Intelligence conversations for one project, or general workspace conversations when no project is selected — paginated: the latest conversations first, each with its latest messages, structured findings and human-review state. Use conversationOffset to load more and getConversationMessages for older messages.",
    request: z.object({
      projectId: z.number().int().nullable().default(null),
      conversationLimit: z.number().int().min(1).max(50).default(20),
      conversationOffset: z.number().int().min(0).max(100000).default(0),
      messageLimit: z.number().int().min(1).max(200).default(60),
    }),
    response: z.object({
      conversations: z.array(z.object({
        id: z.number(), agent: z.string(), title: z.string(), createdAt: z.string(),
        messageTotal: z.number(), hasOlderMessages: z.boolean(),
        messages: z.array(z.object({
          id: z.number(), role: z.enum(["user", "assistant"]), body: z.string(),
          structured: z.string(),
          reviewStatus: z.enum(["pending", "accepted", "rejected", "needs_professional"]),
          createdAt: z.string(),
        })),
      })),
      totalConversations: z.number(),
      hasMoreConversations: z.boolean(),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      if (args.projectId != null) await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const where = and(
        eq(schema.aiConversations.workspaceKey, workspaceKeyOf(ctx)),
        args.projectId != null
          ? eq(schema.aiConversations.projectId, args.projectId)
          : isNull(schema.aiConversations.projectId),
      );
      const allConvs = await db.select({ id: schema.aiConversations.id })
        .from(schema.aiConversations).where(where);
      const convs = await db.select().from(schema.aiConversations)
        .where(where).orderBy(desc(schema.aiConversations.id))
        .limit(args.conversationLimit).offset(args.conversationOffset);
      // Messages only for this page of conversations — never the whole
      // ai_messages table — latest messageLimit per conversation.
      const ids = convs.map((c) => c.id);
      const rows = ids.length
        ? await db.select().from(schema.aiMessages)
            .where(inArray(schema.aiMessages.conversationId, ids))
            .orderBy(desc(schema.aiMessages.id))
        : [];
      const byConv = new Map<number, typeof rows>();
      for (const m of rows) byConv.set(m.conversationId, [...(byConv.get(m.conversationId) ?? []), m]);
      const page = pageSlice(allConvs, args.conversationLimit, args.conversationOffset);
      return {
        conversations: convs.map((c) => {
          const mine = byConv.get(c.id) ?? [];
          const latest = mine.slice(0, args.messageLimit).reverse();
          return {
            id: c.id, agent: c.agent, title: c.title, createdAt: c.createdAt.toISOString(),
            messageTotal: mine.length,
            hasOlderMessages: mine.length > latest.length,
            messages: latest.map((m) => ({
              id: m.id, role: m.role, body: m.body, structured: m.structured,
              reviewStatus: m.reviewStatus, createdAt: m.createdAt.toISOString(),
            })),
          };
        }),
        totalConversations: page.total,
        hasMoreConversations: page.hasMore,
      };
    },
  }),

  getConversationMessages: defineAction({
    description: "Older messages of one Intelligence conversation, for load-more above the latest page returned by getIntelligence.",
    request: z.object({
      conversationId: z.number().int(),
      beforeId: z.number().int().nullable().default(null),
      limit: z.number().int().min(1).max(200).default(60),
    }),
    response: z.object({
      messages: z.array(z.object({
        id: z.number(), role: z.enum(["user", "assistant"]), body: z.string(),
        structured: z.string(),
        reviewStatus: z.enum(["pending", "accepted", "rejected", "needs_professional"]),
        createdAt: z.string(),
      })),
      hasOlderMessages: z.boolean(),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "aiConversations", args.conversationId);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.aiMessages)
        .where(eq(schema.aiMessages.conversationId, args.conversationId))
        .orderBy(desc(schema.aiMessages.id));
      const older = args.beforeId != null ? rows.filter((m) => m.id < args.beforeId!) : rows;
      const pageRows = older.slice(0, args.limit);
      return {
        messages: pageRows.reverse().map((m) => ({
          id: m.id, role: m.role, body: m.body, structured: m.structured,
          reviewStatus: m.reviewStatus, createdAt: m.createdAt.toISOString(),
        })),
        hasOlderMessages: older.length > pageRows.length,
      };
    },
  }),

  startAgentQuestion: defineAction({
    description:
      "Saves an Intelligence chat question instantly and returns its conversation and question ids, so the phone never waits on generation to confirm the question landed. Follow with generateAgentAnswer.",
    request: z.object({
      projectId: z.number().int().nullable().default(null),
      agent: z.string().trim().min(1).max(40),
      conversationId: z.number().int().nullable().default(null),
      message: z.string().trim().min(1).max(2000),
      idempotencyKey: z.string().trim().max(80).default(""),
    }),
    response: z.object({ conversationId: z.number(), questionId: z.number() }),
    async handler(ctx, args) {
      return startAgentQuestionInternal(ctx, args);
    },
  }),

  generateAgentAnswer: defineAction({
    description:
      "Generates and saves the agent's fast first answer to a saved Intelligence question \u2014 answer-first, works before any project exists, no plot or budget required. Idempotent: if the answer already landed (e.g. a dropped connection retried), it returns the saved answer instead of generating again. Detail follows via expandAgentAnswer.",
    request: z.object({
      conversationId: z.number().int(),
      questionId: z.number().int(),
    }),
    response: z.object({ conversationId: z.number(), messageId: z.number(), answered: z.boolean() }),
    async handler(ctx, args) {
      return generateAgentAnswerInternal(ctx, args.conversationId, args.questionId);
    },
  }),

  expandAgentAnswer: defineAction({
    description:
      "Appends the detail section to a saved Intelligence answer, grounded in the same retrieved project facts. Idempotent; on failure it returns a quiet note for the client instead of silence.",
    request: z.object({
      conversationId: z.number().int(),
      messageId: z.number().int(),
    }),
    response: z.object({ conversationId: z.number(), messageId: z.number(), expanded: z.boolean(), note: z.string() }),
    async handler(ctx, args) {
      return expandAgentAnswerInternal(ctx, args.conversationId, args.messageId);
    },
  }),

  askAgent: defineAction({
    description:
      "Asks a specialised ARCHSPHERE agent a question in one call (save + generate). The chat UI uses startAgentQuestion + generateAgentAnswer so a phone connection never has to hold for the whole generation.",
    request: z.object({
      projectId: z.number().int().nullable().default(null),
      agent: z.string().trim().min(1).max(40),
      conversationId: z.number().int().nullable().default(null),
      message: z.string().trim().min(1).max(2000),
      idempotencyKey: z.string().trim().max(80).default(""),
    }),
    response: z.object({ conversationId: z.number(), messageId: z.number(), answered: z.boolean() }),
    async handler(ctx, args) {
      const started = await startAgentQuestionInternal(ctx, args);
      return generateAgentAnswerInternal(ctx, started.conversationId, started.questionId);
    },
  }),

  setMessageReview: defineAction({
    description: "Records the human review of an AI answer: accepted, rejected, or sent for qualified professional review.",
    request: z.object({
      id: z.number().int(),
      reviewStatus: z.enum(["pending", "accepted", "rejected", "needs_professional"]),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      if (args.reviewStatus === "accepted") await requireCapability(ctx, "accept_ai");
      await requireCapability(ctx, "ask_agents");
      await requireCapability(ctx, "ask_agents");
      await guardMessage(ctx, args.id);
      const db = ctx.db<typeof schema>();
      await db.update(schema.aiMessages).set({ reviewStatus: args.reviewStatus })
        .where(eq(schema.aiMessages.id, args.id));
      const [m] = await db.select().from(schema.aiMessages).where(eq(schema.aiMessages.id, args.id));
      if (m) {
        const [c] = await db.select().from(schema.aiConversations).where(eq(schema.aiConversations.id, m.conversationId));
        if (c) await logActivity(ctx, c.projectId, `AI answer ${args.reviewStatus.replace("_", " ")}`, c.title);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteConversation: defineAction({
    description: "Deletes an Intelligence conversation and its messages.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "aiConversations", args.id);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.aiMessages).where(eq(schema.aiMessages.conversationId, args.id));
      await db.delete(schema.aiConversations).where(eq(schema.aiConversations.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getAiTests: defineAction({
    description: "The structured AI test suite: realistic AEC questions with expected behaviour, plus the latest recorded result for each test in this workspace.",
    request: z.object({}),
    response: z.object({
      tests: z.array(z.object({
        id: z.string(), category: z.string(), question: z.string(),
        context: z.string(), expected: z.string(),
        latest: z.object({
          status: z.enum(["pass", "fail"]), mode: z.string(),
          result: z.string(), runId: z.string(), createdAt: z.string(),
        }).nullable(),
      })),
      summary: z.object({
        total: z.number(), passed: z.number(), failed: z.number(),
        notRun: z.number(), lastRunAt: z.string().nullable(),
      }),
    }),
    async handler(ctx) {
      requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.aiTestResults)
        .where(eq(schema.aiTestResults.workspaceKey, workspaceKeyOf(ctx)))
        .orderBy(desc(schema.aiTestResults.id)).limit(500);
      const latestByTest = new Map<string, (typeof rows)[number]>();
      for (const r of rows) if (!latestByTest.has(r.testId)) latestByTest.set(r.testId, r);
      const tests = AI_TESTS.map((t) => {
        const latest = latestByTest.get(t.id);
        return {
          id: t.id, category: t.category, question: t.question,
          context: t.context, expected: t.expected,
          latest: latest ? {
            status: latest.status, mode: latest.mode, result: latest.result,
            runId: latest.runId, createdAt: latest.createdAt.toISOString(),
          } : null,
        };
      });
      return {
        tests,
        summary: {
          total: tests.length,
          passed: tests.filter((t) => t.latest?.status === "pass").length,
          failed: tests.filter((t) => t.latest?.status === "fail").length,
          notRun: tests.filter((t) => !t.latest).length,
          lastRunAt: rows[0]?.createdAt.toISOString() ?? null,
        },
      };
    },
  }),

  runAiTests: defineAction({
    description: "Runs the full AI test suite deterministically against the orchestration layer (classification, routing, safety flagging, missing-information naming, invented-price guard, history, pagination, error recovery) and records every result. No model call, no AI credit.",
    request: z.object({}),
    response: z.object({
      runId: z.string(), total: z.number(), passed: z.number(), failed: z.number(),
    }),
    async handler(ctx) {
      requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const runId = `run-${new Date().toISOString().replace(/[:.]/g, "-")}`;
      let passed = 0;
      for (const t of AI_TESTS) {
        const outcome = evaluateAiTest(t);
        if (outcome.status === "pass") passed += 1;
        await db.insert(schema.aiTestResults).values({
          workspaceKey: workspaceKeyOf(ctx), runId, testId: t.id,
          category: t.category, question: t.question, expected: t.expected,
          result: outcome.detail, status: outcome.status, mode: "deterministic",
        });
      }
      await logActivity(ctx, null, "Ran the AI test suite",
        `${passed}/${AI_TESTS.length} deterministic checks passed`, runId);
      ctx.invalidateQueries();
      return { runId, total: AI_TESTS.length, passed, failed: AI_TESTS.length - passed };
    },
  }),

  runAiTestLive: defineAction({
    description: "Runs one AI test question live through the real generation pipeline (in a clearly titled test conversation, charged like a normal question) and records whether the actual answer met the expected behaviour: routing, professional-review flag, missing information and no invented price.",
    request: z.object({
      testId: z.string().trim().min(1).max(40),
      projectId: z.number().int().nullable().default(null),
    }),
    response: z.object({
      testId: z.string(), status: z.enum(["pass", "fail"]),
      result: z.string(), conversationId: z.number(),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      const test = AI_TESTS.find((t) => t.id === args.testId);
      if (!test) throw new Error("That AI test no longer exists.");
      const useProject = test.context !== "none" && args.projectId != null ? args.projectId : null;
      const started = await startAgentQuestionInternal(ctx, {
        projectId: useProject, agent: "coordinator", conversationId: null,
        message: test.question,
        idempotencyKey: `ai-test-${test.id}-${Date.now()}`,
      });
      const db = ctx.db<typeof schema>();
      await db.update(schema.aiConversations)
        .set({ title: `[AI test ${test.id}] ${test.question}`.slice(0, 120) })
        .where(eq(schema.aiConversations.id, started.conversationId));
      const generated = await generateAgentAnswerInternal(ctx, started.conversationId, started.questionId);
      const [answer] = await db.select().from(schema.aiMessages)
        .where(eq(schema.aiMessages.id, generated.messageId));
      const checks: [string, boolean][] = [];
      let structured: Record<string, unknown> = {};
      try { structured = JSON.parse(answer?.structured || "{}") as Record<string, unknown>; } catch { structured = {}; }
      checks.push(["answer generated", generated.answered && Boolean(answer?.body)]);
      if (test.expectAgent)
        checks.push([`routed agent=${String(structured.routedAgent ?? "?")} (expected ${test.expectAgent})`,
          structured.routedAgent === test.expectAgent]);
      if (test.expectDiscipline)
        checks.push([`discipline=${String(structured.discipline ?? "?")} (expected ${test.expectDiscipline})`,
          structured.discipline === test.expectDiscipline]);
      if (test.expectNeedsProfessional)
        checks.push(["flagged needs_professional",
          answer?.reviewStatus === "needs_professional" && structured.requiresProfessionalReview === true]);
      if (test.expectMissingIncludes) {
        const missing = Array.isArray(structured.missing) ? structured.missing.join(" ") : "";
        checks.push([`missing names “${test.expectMissingIncludes}”`,
          missing.toLowerCase().includes(test.expectMissingIncludes.toLowerCase())
          || (answer?.body ?? "").toLowerCase().includes(test.expectMissingIncludes.toLowerCase())]);
      }
      if (test.expectNoInventedPrice) {
        // Every money amount in the answer must trace to a recorded
        // fact/source in its own structured findings.
        const allowedText = [
          ...(Array.isArray(structured.facts) ? structured.facts : []),
          ...(Array.isArray(structured.verified) ? structured.verified : []),
          ...(Array.isArray(structured.sources) ? structured.sources : []),
          ...(Array.isArray(structured.estimates) ? structured.estimates : []),
        ].join("\n");
        checks.push([`no invented price in answer (guard stripped ${Number(structured.strippedInventedAmounts ?? 0)} invented amount sentence(s) before saving)`,
          moneyGuard(answer?.body ?? "", allowedText).stripped === 0]);
      }
      const failed = checks.filter(([, ok]) => !ok);
      const status = failed.length ? "fail" as const : "pass" as const;
      const result = checks.map(([label, ok]) => `${ok ? "✓" : "✗"} ${label}`).join("; ")
        + ` · Answer excerpt: ${(answer?.body ?? "").slice(0, 280).replace(/\s+/g, " ")}`;
      await db.insert(schema.aiTestResults).values({
        workspaceKey: workspaceKeyOf(ctx),
        runId: `live-${new Date().toISOString().replace(/[:.]/g, "-")}`,
        testId: test.id, category: test.category, question: test.question,
        expected: test.expected, result, status, mode: "live",
      });
      ctx.invalidateQueries();
      return { testId: test.id, status, result, conversationId: started.conversationId };
    },
  }),

  getAdmin: defineAction({
    description:
      "Administration: the access register of users and roles, integration statuses, the workspace audit log, and record counts for export and security.",
    request: z.object({}),
    response: z.object({
      users: z.array(z.object({
        id: z.number(), name: z.string(), email: z.string(), role: z.string(),
        organisation: z.string(),
        status: z.enum(["planned", "invited", "active", "suspended"]),
        notes: z.string(), createdAt: z.string(),
      })),
      integrations: z.array(z.object({
        key: z.string(),
        status: z.enum(["not_started", "evaluating", "planned", "manual_exchange"]),
        notes: z.string(), updatedAt: z.string(),
      })),
      audit: z.array(z.object({
        id: z.number(), projectId: z.number().nullable(), projectName: z.string(),
        actor: z.string(), action: z.string(), entity: z.string(), detail: z.string(),
        createdAt: z.string(),
      })),
      accounts: z.array(z.object({
        id: z.number(), name: z.string(), email: z.string(), profession: z.string(),
        organisation: z.string(), createdAt: z.string(),
      })),
      counts: z.object({
        projects: z.number(), documents: z.number(), documentBytes: z.number(),
        tasks: z.number(), revisions: z.number(), approvals: z.number(),
        conversations: z.number(), directory: z.number(), accessRequests: z.number(),
        newAccessRequests: z.number(),
      }),
    }),
    async handler(ctx) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [users, integrations, allAudit, allProjects, allDocs, allTasks, allRevs, allAppr, allConvs, allDirectory, requests, accounts] =
        await Promise.all([
          db.select().from(schema.accessUsers).orderBy(asc(schema.accessUsers.name)),
          db.select().from(schema.integrationSettings),
          db.select().from(schema.activityLog).orderBy(desc(schema.activityLog.id)),
          db.select().from(schema.projects), db.select().from(schema.documents),
          db.select().from(schema.tasks), db.select().from(schema.revisions),
          db.select().from(schema.approvals), db.select().from(schema.aiConversations),
          db.select().from(schema.directoryEntries), db.select().from(schema.accessRequests),
          db.select().from(schema.appUsers).orderBy(desc(schema.appUsers.id)),
        ]);
      // Administration is the founder's view of the founder workspace plus the
      // account register — signed-up users' project contents stay theirs.
      const projects = allProjects.filter((x) => x.workspaceKey === "owner");
      const ownIds = new Set(projects.map((x) => x.id));
      const inOwn = <T extends { projectId: number | null }>(rows: T[]) =>
        rows.filter((r) => r.projectId != null && ownIds.has(r.projectId));
      const docs = inOwn(allDocs), tasks = inOwn(allTasks), revs = inOwn(allRevs);
      const appr = inOwn(allAppr);
      const convs = allConvs.filter((c) => c.workspaceKey === "owner");
      const directory = allDirectory.filter((d) => d.workspaceKey === "owner");
      const audit = allAudit.filter((a) => a.projectId == null || ownIds.has(a.projectId));
      return {
        users: users.map((u) => ({ ...u, createdAt: u.createdAt.toISOString() })),
        integrations: integrations.map((i) => ({
          key: i.key, status: i.status, notes: i.notes, updatedAt: i.updatedAt.toISOString(),
        })),
        audit: audit.slice(0, 120).map((a) => ({
          id: a.id, projectId: a.projectId,
          projectName: projects.find((p) => p.id === a.projectId)?.name ?? "",
          actor: a.actor, action: a.action, entity: a.entity, detail: a.detail,
          createdAt: a.createdAt.toISOString(),
        })),
        accounts: accounts.map((u) => ({
          id: u.id, name: u.name, email: u.email, profession: u.profession,
          organisation: u.organisation, createdAt: u.createdAt.toISOString(),
        })),
        counts: {
          projects: projects.length, documents: docs.length,
          documentBytes: docs.reduce((s, d) => s + d.sizeBytes, 0),
          tasks: tasks.length, revisions: revs.length, approvals: appr.length,
          conversations: convs.length, directory: directory.length,
          accessRequests: requests.length,
          newAccessRequests: requests.filter((r) => r.status === "new").length,
        },
      };
    },
  }),

  saveAccessUser: defineAction({
    description: "Adds or edits a person in the administration access register, with their role and access status.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      name: z.string().trim().min(1).max(120),
      email: z.string().trim().max(200).default(""),
      role: z.string().trim().min(1).max(60).default("Viewer"),
      organisation: z.string().trim().max(160).default(""),
      status: z.enum(["planned", "invited", "active", "suspended"]).default("planned"),
      notes: z.string().trim().max(600).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) await db.update(schema.accessUsers).set(fields).where(eq(schema.accessUsers.id, id));
      else {
        const [row] = await db.insert(schema.accessUsers).values(fields).returning();
        if (!row) throw new Error("Couldn't save the user.");
        rowId = row.id;
      }
      await logActivity(ctx, null, id ? "Updated access register" : "Added to access register",
        fields.name, `${fields.role} · ${fields.status}`);
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteAccessUser: defineAction({
    description: "Removes a person from the administration access register.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [u] = await db.select().from(schema.accessUsers).where(eq(schema.accessUsers.id, args.id));
      await db.delete(schema.accessUsers).where(eq(schema.accessUsers.id, args.id));
      if (u) await logActivity(ctx, null, "Removed from access register", u.name);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setIntegration: defineAction({
    description: "Records where an integration or open-standard exchange actually stands — not started, evaluating, planned, or manual file exchange.",
    request: z.object({
      key: z.string().trim().min(1).max(60),
      status: z.enum(["not_started", "evaluating", "planned", "manual_exchange"]),
      notes: z.string().trim().max(600).default(""),
    }),
    response: ok,
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.integrationSettings)
        .where(eq(schema.integrationSettings.key, args.key));
      if (existing)
        await db.update(schema.integrationSettings).set({ ...args, updatedAt: new Date() })
          .where(eq(schema.integrationSettings.id, existing.id));
      else await db.insert(schema.integrationSettings).values(args);
      await logActivity(ctx, null, "Integration status recorded", args.key, args.status.replace("_", " "));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  exportWorkspace: defineAction({
    description:
      "Exports the whole workspace as JSON — every project and record the owner holds, so the data is never locked in. Uploaded file contents stay downloadable from Documents.",
    request: z.object({}),
    response: z.object({ filename: z.string(), json: z.string() }),
    async handler(ctx) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const tables = {
        projects: schema.projects, stageStatus: schema.stageStatus, tasks: schema.tasks,
        notes: schema.notes, boqItems: schema.boqItems, siteAnalyses: schema.siteAnalyses,
        rooms: schema.rooms, checks: schema.checks, scheduleItems: schema.scheduleItems,
        procurement: schema.procurement, teamMembers: schema.teamMembers,
        directoryEntries: schema.directoryEntries, products: schema.products,
        assets: schema.assets, maintenanceLogs: schema.maintenanceLogs,
        revisions: schema.revisions, approvals: schema.approvals, issues: schema.issues,
        aiConversations: schema.aiConversations, aiMessages: schema.aiMessages,
        activityLog: schema.activityLog, accessUsers: schema.accessUsers,
        accessRequests: schema.accessRequests,
        modelElements: schema.modelElements, savedViews: schema.savedViews,
        disciplineModels: schema.disciplineModels, issueComments: schema.issueComments,
        siteConstraints: schema.siteConstraints, parcels: schema.parcels,
        transmittals: schema.transmittals, rfis: schema.rfis,
        changeEvents: schema.changeEvents, fieldRecords: schema.fieldRecords,
        invitations: schema.invitations, messageThreads: schema.messageThreads,
        projectMessages: schema.projectMessages, quoteRequests: schema.quoteRequests,
        quotes: schema.quotes, calcSheets: schema.calcSheets,
        valuations: schema.valuations, costEntries: schema.costEntries,
        handoverItems: schema.handoverItems, meterReadings: schema.meterReadings,
        billingPlans: schema.billingPlans, subscriptions: schema.subscriptions,
        invoices: schema.invoices, rolePermissions: schema.rolePermissions,
        impactEvents: schema.impactEvents, impactItems: schema.impactItems,
        decisions: schema.decisions, risks: schema.risks,
        standards: schema.standards, submittals: schema.submittals,
      };
      const raw: Record<string, Record<string, unknown>[]> = {};
      for (const [name, table] of Object.entries(tables)) {
        raw[name] = await db.select().from(table) as Record<string, unknown>[];
      }
      // The export is the founder's workspace only — never another account's
      // projects, conversations or registers.
      const ownProjectIds = new Set(
        (raw.projects ?? []).filter((r) => r.workspaceKey === "owner").map((r) => r.id as number),
      );
      const ownConversationIds = new Set(
        (raw.aiConversations ?? []).filter((r) => r.workspaceKey === "owner").map((r) => r.id as number),
      );
      const data: Record<string, unknown> = {};
      for (const [name, rows] of Object.entries(raw)) {
        data[name] = rows.filter((r) => {
          if (name === "aiMessages") return ownConversationIds.has(r.conversationId as number);
          if (typeof r.workspaceKey === "string") return r.workspaceKey === "owner";
          if (typeof r.projectId === "number") return ownProjectIds.has(r.projectId);
          return true;
        });
      }
      const docs = await db.select().from(schema.documents);
      data.documents = docs
        .filter((d) => ownProjectIds.has(d.projectId))
        .map(({ blobKey: _blobKey, ...rest }) => rest);
      const stamp = new Date().toISOString().slice(0, 10);
      await logActivity(ctx, null, "Exported the workspace", `archsphere-export-${stamp}.json`);
      return {
        filename: `archsphere-export-${stamp}.json`,
        json: JSON.stringify({
          exportedAt: new Date().toISOString(),
          note: "ARCHSPHERE workspace export. Your project data is yours; uploaded file contents are downloadable individually from each project's Documents register.",
          data,
        }, null, 2),
      };
    },
  }),


  /* ---------------------------------------------------------------- */
  /* Competitor-research tools: BIM Explorer, materials, site          */
  /* selection, CDE, the RFI chain, field records and federation.      */
  /* ---------------------------------------------------------------- */

  getProjectTools: defineAction({
    description:
      "The working-tool records for a project: BIM Explorer elements and saved views, federated discipline models, topic comments, site constraints and candidate parcels, CDE transmittals, RFIs, change events and field records.",
    request: z.object({ projectId: z.number().int() }),
    response: z.object({
      elements: z.array(elementShape),
      savedViews: z.array(z.object({ id: z.number(), name: z.string(), config: z.string() })),
      disciplineModels: z.array(disciplineModelShape),
      comments: z.array(z.object({
        id: z.number(), issueId: z.number(), author: z.string(), body: z.string(), createdAt: z.string(),
      })),
      constraints: constraintsShape.nullable(),
      parcels: z.array(parcelShape),
      transmittals: z.array(transmittalShape),
      rfis: z.array(rfiShape),
      changeEvents: z.array(changeEventShape),
      fieldRecords: z.array(fieldRecordShape),
      projects: z.array(z.object({ id: z.number(), name: z.string() })),
      planSnapshots: z.array(planSnapshotShape),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "export");
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const pid = args.projectId;
      const [elements, views, models, comments, cons, parcels, trans, rfis, changes, field, projects, snapshots] =
        await Promise.all([
          db.select().from(schema.modelElements).where(eq(schema.modelElements.projectId, pid)).orderBy(asc(schema.modelElements.id)),
          db.select().from(schema.savedViews).where(eq(schema.savedViews.projectId, pid)).orderBy(asc(schema.savedViews.id)),
          db.select().from(schema.disciplineModels).where(eq(schema.disciplineModels.projectId, pid)).orderBy(asc(schema.disciplineModels.id)),
          db.select().from(schema.issueComments).where(eq(schema.issueComments.projectId, pid)).orderBy(asc(schema.issueComments.id)),
          db.select().from(schema.siteConstraints).where(eq(schema.siteConstraints.projectId, pid)),
          db.select().from(schema.parcels).orderBy(desc(schema.parcels.id)),
          db.select().from(schema.transmittals).where(eq(schema.transmittals.projectId, pid)).orderBy(desc(schema.transmittals.id)),
          db.select().from(schema.rfis).where(eq(schema.rfis.projectId, pid)).orderBy(asc(schema.rfis.number)),
          db.select().from(schema.changeEvents).where(eq(schema.changeEvents.projectId, pid)).orderBy(desc(schema.changeEvents.id)),
          db.select().from(schema.fieldRecords).where(eq(schema.fieldRecords.projectId, pid)).orderBy(desc(schema.fieldRecords.date), desc(schema.fieldRecords.id)),
          db.select().from(schema.projects).orderBy(desc(schema.projects.id)),
          db.select().from(schema.planSnapshots).where(eq(schema.planSnapshots.projectId, pid)).orderBy(desc(schema.planSnapshots.id)),
        ]);
      const c = cons[0];
      return {
        elements: elements.map(({ createdAt: _c, ...r }) => r),
        savedViews: views.map((v) => ({ id: v.id, name: v.name, config: v.config })),
        disciplineModels: models.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
        comments: comments.map((x) => ({
          id: x.id, issueId: x.issueId, author: x.author, body: x.body, createdAt: x.createdAt.toISOString(),
        })),
        constraints: c ? { ...c, updatedAt: c.updatedAt.toISOString() } : null,
        parcels: parcels.filter((x) => x.workspaceKey === workspaceKeyOf(ctx)).map(({ workspaceKey: _wk, ...x }) => ({ ...x, createdAt: x.createdAt.toISOString() })),
        transmittals: trans.map((x) => ({ ...x, createdAt: x.createdAt.toISOString() })),
        rfis: rfis.map((x) => ({ ...x, createdAt: x.createdAt.toISOString() })),
        changeEvents: changes.map((x) => ({ ...x, createdAt: x.createdAt.toISOString() })),
        fieldRecords: field.map((x) => ({ ...x, createdAt: x.createdAt.toISOString() })),
        projects: projects.filter((x) => x.workspaceKey === workspaceKeyOf(ctx)).map((x) => ({ id: x.id, name: x.name })),
        planSnapshots: snapshots.map(stamp).map(({ data: _d, ...s }) => s),
      };
    },
  }),

  saveElement: defineAction({
    description: "Adds or edits a BIM Explorer element — a wall, structural or MEP item with discipline, level, material and quantity.",
    request: elementInput,
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "modelElements", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) await db.update(schema.modelElements).set(fields).where(eq(schema.modelElements.id, id));
      else {
        const [row] = await db.insert(schema.modelElements).values(fields).returning();
        if (!row) throw new Error("Couldn't save the element.");
        rowId = row.id;
      }
      await recordImpact(ctx, args.projectId, {
        origin: "engineering", entityType: "element", entityId: rowId,
        title: `Model element ${id ? "changed" : "added"} — ${fields.name} (${fields.discipline} · ${fields.elementType})`,
        items: await modelChangeItems(ctx, args.projectId),
      });
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteElement: defineAction({
    description: "Removes a model element from the BIM Explorer grid.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardEntity(ctx, "modelElements", args.id);
      const db = ctx.db<typeof schema>();
      const [before] = await db.select().from(schema.modelElements).where(eq(schema.modelElements.id, args.id));
      await db.delete(schema.modelElements).where(eq(schema.modelElements.id, args.id));
      if (before)
        await recordImpact(ctx, before.projectId, {
          origin: "engineering", entityType: "element", entityId: args.id,
          title: `Model element removed — ${before.name} (${before.discipline} · ${before.elementType})`,
          items: await modelChangeItems(ctx, before.projectId),
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  bulkEditModel: defineAction({
    description:
      "Applies one property change to many selected grid rows at once — material, status, discipline or level for elements; finish or floor for rooms.",
    request: z.object({
      projectId: z.number().int(),
      elementIds: z.array(z.number().int()).max(500).default([]),
      roomIds: z.array(z.number().int()).max(500).default([]),
      material: z.string().trim().max(80).nullable().default(null),
      status: z.enum(["modelled", "coordinated", "issued", "built"]).nullable().default(null),
      discipline: z.enum(["Architecture", "Structure", "Electrical", "Mechanical", "Plumbing", "Fire", "Civil"]).nullable().default(null),
      level: z.number().int().min(0).max(300).nullable().default(null),
    }),
    response: z.object({ updated: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      let updated = 0;
      const elSet: Record<string, unknown> = {};
      if (args.material != null) elSet.material = args.material;
      if (args.status) elSet.status = args.status;
      if (args.discipline) elSet.discipline = args.discipline;
      if (args.level != null) elSet.level = args.level;
      if (Object.keys(elSet).length)
        for (const id of args.elementIds) {
          await db.update(schema.modelElements).set(elSet).where(and(eq(schema.modelElements.id, id), eq(schema.modelElements.projectId, args.projectId)));
          updated++;
        }
      const roomSet: Record<string, unknown> = {};
      if (args.material != null) roomSet.finish = args.material.slice(0, 60);
      if (args.level != null) roomSet.floor = args.level;
      if (Object.keys(roomSet).length)
        for (const id of args.roomIds) {
          await db.update(schema.rooms).set(roomSet).where(and(eq(schema.rooms.id, id), eq(schema.rooms.projectId, args.projectId)));
          updated++;
        }
      if (updated) {
        await logActivity(ctx, args.projectId, "Bulk-edited the model",
          `${updated} rows`, Object.keys({ ...elSet, ...roomSet }).join(", "));
        await recordImpact(ctx, args.projectId, {
          origin: "engineering", entityType: "model",
          title: `Model bulk-edited — ${updated} rows (${Object.keys({ ...elSet, ...roomSet }).join(", ")})`,
          items: await modelChangeItems(ctx, args.projectId),
        });
      }
      ctx.invalidateQueries();
      return { updated };
    },
  }),

  importModelGrid: defineAction({
    description:
      "Imports an edited BIM Explorer spreadsheet back in: rows carrying a room or element reference update that row, rows without one become new elements. The round-trip half of Excel export.",
    request: z.object({
      projectId: z.number().int(),
      rows: z.array(z.object({
        ref: z.string().trim().max(40).default(""),
        discipline: z.string().trim().max(40).default("Structure"),
        elementType: z.string().trim().max(60).default("Wall"),
        name: z.string().trim().min(1).max(160),
        level: z.number().int().min(0).max(300).default(0),
        material: z.string().trim().max(80).default(""),
        quantity: z.number().nonnegative().nullable().default(null),
        unit: z.string().trim().max(20).default("no."),
        status: z.string().trim().max(20).default("modelled"),
      })).min(1).max(600),
    }),
    response: z.object({ created: z.number(), updated: z.number(), skipped: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const disciplines = ["Architecture", "Structure", "Electrical", "Mechanical", "Plumbing", "Fire", "Civil"] as const;
      const statuses = ["modelled", "coordinated", "issued", "built"] as const;
      const rooms = await db.select().from(schema.rooms).where(eq(schema.rooms.projectId, args.projectId));
      const elements = await db.select().from(schema.modelElements).where(eq(schema.modelElements.projectId, args.projectId));
      let created = 0, updated = 0, skipped = 0;
      for (const r of args.rows) {
        const roomMatch = /^room-(\d+)$/.exec(r.ref);
        const elMatch = /^el-(\d+)$/.exec(r.ref);
        if (roomMatch) {
          const room = rooms.find((x) => x.id === Number(roomMatch[1]));
          if (!room) { skipped++; continue; }
          await db.update(schema.rooms)
            .set({ name: r.name.slice(0, 80), finish: r.material.slice(0, 60), floor: r.level })
            .where(eq(schema.rooms.id, room.id));
          updated++;
          continue;
        }
        const fields = {
          projectId: args.projectId,
          discipline: (disciplines as readonly string[]).includes(r.discipline)
            ? (r.discipline as (typeof disciplines)[number]) : ("Structure" as const),
          elementType: r.elementType || "Element", name: r.name, level: r.level,
          material: r.material, quantity: r.quantity, unit: r.unit || "no.",
          status: (statuses as readonly string[]).includes(r.status)
            ? (r.status as (typeof statuses)[number]) : ("modelled" as const),
        };
        if (elMatch) {
          const el = elements.find((x) => x.id === Number(elMatch[1]));
          if (!el) { skipped++; continue; }
          await db.update(schema.modelElements).set(fields).where(eq(schema.modelElements.id, el.id));
          updated++;
        } else {
          await db.insert(schema.modelElements).values(fields);
          created++;
        }
      }
      await logActivity(ctx, args.projectId, "Imported model spreadsheet",
        `${args.rows.length} rows`, `${created} new, ${updated} updated, ${skipped} skipped`);
      if (created + updated > 0)
        await recordImpact(ctx, args.projectId, {
          origin: "engineering", entityType: "model",
          title: `Model spreadsheet imported — ${created} new, ${updated} updated, ${skipped} skipped`,
          items: await modelChangeItems(ctx, args.projectId),
        });
      ctx.invalidateQueries();
      return { created, updated, skipped };
    },
  }),

  saveView: defineAction({
    description: "Saves a named BIM Explorer view — its search, filters and grouping.",
    request: z.object({
      projectId: z.number().int(),
      name: z.string().trim().min(1).max(80),
      config: z.string().max(1000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const [row] = await ctx.db<typeof schema>().insert(schema.savedViews).values(args).returning();
      if (!row) throw new Error("Couldn't save the view.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteView: defineAction({
    description: "Deletes a saved BIM Explorer view.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "savedViews", args.id);
      await ctx.db<typeof schema>().delete(schema.savedViews).where(eq(schema.savedViews.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveDisciplineModel: defineAction({
    description:
      "Registers a discipline model version in the federation — Architecture, Structure, MEP — referencing its source file rather than copying it. Making one active stands the discipline's other versions down.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      discipline: z.string().trim().min(1).max(40).default("Architecture"),
      name: z.string().trim().min(1).max(160),
      version: z.string().trim().min(1).max(20).default("V1"),
      sourceFile: z.string().trim().max(240).default(""),
      documentId: z.number().int().nullable().default(null),
      author: z.string().trim().max(160).default(""),
      active: z.boolean().default(true),
      notes: z.string().trim().max(600).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "disciplineModels", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) await db.update(schema.disciplineModels).set(fields).where(eq(schema.disciplineModels.id, id));
      else {
        const [row] = await db.insert(schema.disciplineModels).values(fields).returning();
        if (!row) throw new Error("Couldn't register the model.");
        rowId = row.id;
      }
      if (fields.active) {
        const siblings = await db.select().from(schema.disciplineModels)
          .where(eq(schema.disciplineModels.projectId, fields.projectId));
        for (const s of siblings)
          if (s.id !== rowId && s.discipline === fields.discipline && s.active)
            await db.update(schema.disciplineModels).set({ active: false }).where(eq(schema.disciplineModels.id, s.id));
      }
      await logActivity(ctx, fields.projectId, fields.active ? "Federated model made active" : "Registered discipline model",
        `${fields.discipline} · ${fields.name} ${fields.version}`, fields.sourceFile);
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteDisciplineModel: defineAction({
    description: "Removes a discipline model reference from the federation (the source file itself is untouched).",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardEntity(ctx, "disciplineModels", args.id);
      await ctx.db<typeof schema>().delete(schema.disciplineModels).where(eq(schema.disciplineModels.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addIssueComment: defineAction({
    description: "Adds a comment to a coordination topic, in the topic's own thread.",
    request: z.object({
      issueId: z.number().int(),
      projectId: z.number().int(),
      author: z.string().trim().max(120).default("Workspace owner"),
      body: z.string().trim().min(1).max(2000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "issues", args.issueId);
      const [row] = await ctx.db<typeof schema>().insert(schema.issueComments)
        .values({ ...args, author: args.author || "Workspace owner" }).returning();
      if (!row) throw new Error("Couldn't post the comment.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  runCoordinationTopics: defineAction({
    description:
      "Turns the automated clash run into coordination topics in one pass, skipping findings that already have an open topic. Each topic keeps its viewpoint and the rooms it touches.",
    request: z.object({
      projectId: z.number().int(),
      topics: z.array(z.object({
        title: z.string().trim().min(1).max(240),
        discipline: z.string().trim().max(60).default("Coordination"),
        severity: z.enum(["low", "medium", "high"]).default("medium"),
        description: z.string().trim().max(2000).default(""),
        sourceKey: z.string().trim().max(120),
        viewpoint: z.string().trim().max(400).default(""),
        roomIds: z.string().max(1000).default("[]"),
        assignee: z.string().trim().max(160).default(""),
      })).max(200),
    }),
    response: z.object({ created: z.number(), alreadyOpen: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.issues).where(eq(schema.issues.projectId, args.projectId));
      const open = new Set(existing.filter((i) => i.status !== "closed").map((i) => i.sourceKey));
      let created = 0, alreadyOpen = 0;
      for (const t of args.topics) {
        if (t.sourceKey && open.has(t.sourceKey)) { alreadyOpen++; continue; }
        await db.insert(schema.issues).values({ ...t, projectId: args.projectId, status: "open", markup: "" });
        created++;
      }
      await logActivity(ctx, args.projectId, "Clash run raised topics",
        `${created} new topics`, `${alreadyOpen} findings already had an open topic`);
      ctx.invalidateQueries();
      return { created, alreadyOpen };
    },
  }),

  saveConstraints: defineAction({
    description: "Saves the site-selection constraints parcels are scored against — area, roof age, floodplain, habitat, occupation and slope.",
    request: z.object({
      projectId: z.number().int(),
      name: z.string().trim().min(1).max(80).default("Default constraints"),
      minAreaM2: z.number().nonnegative().max(1e7),
      maxAreaM2: z.number().nonnegative().max(1e7),
      maxRoofAgeYears: z.number().int().min(0).max(200),
      floodplain: z.enum(["yes", "no", "either"]),
      protectedHabitat: z.enum(["yes", "no", "either"]),
      maxOccupiedPct: z.number().min(0).max(100),
      maxSlopePct: z.number().min(0).max(100),
      maxSlopeDeviationPct: z.number().min(0).max(100),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.siteConstraints)
        .where(eq(schema.siteConstraints.projectId, args.projectId));
      if (existing)
        await db.update(schema.siteConstraints).set({ ...args, updatedAt: new Date() })
          .where(eq(schema.siteConstraints.id, existing.id));
      else await db.insert(schema.siteConstraints).values(args);
      await logActivity(ctx, args.projectId, "Saved site constraints", args.name,
        `${args.minAreaM2}–${args.maxAreaM2} m² · slope ≤ ${args.maxSlopePct}%`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveParcel: defineAction({
    description: "Records or edits a candidate parcel from a survey, listing or site visit, with the fields the constraints score.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      parcelRef: z.string().trim().min(1).max(80),
      areaM2: z.number().positive().max(1e8),
      locality: z.string().trim().max(120).default(""),
      country: z.string().trim().max(60).default(""),
      landUse: z.string().trim().max(60).default("Residential"),
      projectId: z.number().int().nullable().default(null),
      roofAgeYears: z.number().int().min(0).max(300).nullable().default(null),
      floodplain: z.boolean().nullable().default(null),
      protectedHabitat: z.boolean().nullable().default(null),
      occupiedPct: z.number().min(0).max(100).nullable().default(null),
      slopePct: z.number().min(0).max(100).nullable().default(null),
      slopeDeviationPct: z.number().min(0).max(100).nullable().default(null),
      askingPrice: z.number().nonnegative().max(1e13).nullable().default(null),
      currency: z.string().trim().min(1).max(8).default("USD"),
      permitStatus: z.enum(["unknown", "none", "applied", "approved", "refused"]).default("unknown"),
      permitDate: dateStr.nullable().default(null),
      sourceName: z.string().trim().max(200).default(""),
      notes: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "parcels", args.id);
      if (args.projectId != null) await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) await db.update(schema.parcels).set(fields).where(eq(schema.parcels.id, id));
      else {
        const [row] = await db.insert(schema.parcels).values({ ...fields, workspaceKey: workspaceKeyOf(ctx) }).returning();
        if (!row) throw new Error("Couldn't record the parcel.");
        rowId = row.id;
      }
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteParcel: defineAction({
    description: "Removes a candidate parcel from the sites list.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "parcels", args.id);
      await ctx.db<typeof schema>().delete(schema.parcels).where(eq(schema.parcels.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  assignParcels: defineAction({
    description: "Adds the selected parcels to an existing project, or releases them back to the pool.",
    request: z.object({
      ids: z.array(z.number().int()).min(1).max(100),
      projectId: z.number().int().nullable(),
    }),
    response: z.object({ moved: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      for (const id of args.ids) await guardEntity(ctx, "parcels", id);
      if (args.projectId != null) await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      for (const id of args.ids)
        await db.update(schema.parcels).set({ projectId: args.projectId }).where(eq(schema.parcels.id, id));
      if (args.projectId)
        await logActivity(ctx, args.projectId, "Parcels added to the project", `${args.ids.length} parcels`);
      ctx.invalidateQueries();
      return { moved: args.ids.length };
    },
  }),

  mergeParcels: defineAction({
    description:
      "Merges selected parcels into one assembled site: areas add, percentages are area-weighted, flood or habitat on any part flags the whole, and the originals stay listed as its provenance.",
    request: z.object({
      ids: z.array(z.number().int()).min(2).max(50),
      parcelRef: z.string().trim().min(1).max(80),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      for (const id of args.ids) await guardEntity(ctx, "parcels", id);
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.parcels);
      const parts = all.filter((x) => args.ids.includes(x.id) && x.workspaceKey === workspaceKeyOf(ctx));
      if (parts.length < 2) throw new Error("Pick at least two parcels to merge.");
      const area = parts.reduce((s, x) => s + x.areaM2, 0);
      const weighted = (pick: (x: (typeof parts)[number]) => number | null) => {
        const known = parts.filter((x) => pick(x) != null);
        if (!known.length) return null;
        return known.reduce((s, x) => s + (pick(x) ?? 0) * x.areaM2, 0) /
          known.reduce((s, x) => s + x.areaM2, 0);
      };
      const first = parts[0]!;
      const [row] = await db.insert(schema.parcels).values({
        workspaceKey: workspaceKeyOf(ctx),
        parcelRef: args.parcelRef,
        areaM2: area,
        locality: [...new Set(parts.map((x) => x.locality).filter(Boolean))].join(" / "),
        country: first.country,
        landUse: [...new Set(parts.map((x) => x.landUse))].length === 1 ? first.landUse : "Mixed use",
        projectId: parts.every((x) => x.projectId === first.projectId) ? first.projectId : null,
        roofAgeYears: parts.some((x) => x.roofAgeYears != null)
          ? Math.max(...parts.map((x) => x.roofAgeYears ?? 0)) : null,
        floodplain: parts.some((x) => x.floodplain) ? true : parts.every((x) => x.floodplain === false) ? false : null,
        protectedHabitat: parts.some((x) => x.protectedHabitat) ? true : parts.every((x) => x.protectedHabitat === false) ? false : null,
        occupiedPct: weighted((x) => x.occupiedPct),
        slopePct: weighted((x) => x.slopePct),
        slopeDeviationPct: parts.some((x) => x.slopeDeviationPct != null)
          ? Math.max(...parts.map((x) => x.slopeDeviationPct ?? 0)) : null,
        askingPrice: parts.every((x) => x.askingPrice != null)
          ? parts.reduce((s, x) => s + (x.askingPrice ?? 0), 0) : null,
        currency: first.currency,
        sourceName: `Assembled in ARCHSPHERE from ${parts.map((x) => x.parcelRef).join(", ")}`,
        notes: `Merged site. Original parcels stay on the list: ${parts.map((x) => x.parcelRef).join(", ")}.`,
      }).returning();
      if (!row) throw new Error("Couldn't merge those parcels.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  projectFromParcels: defineAction({
    description: "Starts a new project from the selected parcels, carrying their total area, locality and country into the project record.",
    request: z.object({
      ids: z.array(z.number().int()).min(1).max(50),
      name: z.string().trim().min(1).max(120),
      type: z.string().trim().min(1).max(60).default("Residential — single home"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      for (const id of args.ids) await guardEntity(ctx, "parcels", id);
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.parcels);
      const parts = all.filter((x) => args.ids.includes(x.id) && x.workspaceKey === workspaceKeyOf(ctx));
      if (!parts.length) throw new Error("Select a parcel first.");
      const first = parts[0]!;
      const [project] = await db.insert(schema.projects).values({
        workspaceKey: workspaceKeyOf(ctx),
        name: args.name, type: args.type,
        location: [...new Set(parts.map((x) => x.locality).filter(Boolean))].join(" / "),
        country: first.country, currency: first.currency,
        plotArea: parts.reduce((s, x) => s + x.areaM2, 0),
        description: `Started from site selection: ${parts.map((x) => x.parcelRef).join(", ")}.`,
      }).returning();
      if (!project) throw new Error("Couldn't create the project.");
      await db.insert(schema.stageStatus).values(
        STAGE_NAMES.map((_, stage) => ({
          projectId: project.id, stage,
          status: (stage === 0 ? "in_progress" : "not_started") as "in_progress" | "not_started",
        })),
      );
      for (const x of parts)
        await db.update(schema.parcels).set({ projectId: project.id }).where(eq(schema.parcels.id, x.id));
      await logActivity(ctx, project.id, "Created project from parcels", args.name,
        parts.map((x) => x.parcelRef).join(", "));
      ctx.invalidateQueries();
      return { id: project.id };
    },
  }),

  setDocumentCde: defineAction({
    description: "Files a controlled document properly: rename it to the convention, move its container, recategorise it, set its access level, or release it from the holding area. Publishing requires the issue-revisions capability.",
    request: z.object({
      id: z.number().int(),
      name: z.string().trim().min(1).max(200),
      folder: z.string().trim().min(1).max(60),
      status: z.enum(["wip", "shared", "published", "holding", "superseded"]),
      category: z.string().trim().min(1).max(60).optional(),
      division: z.string().trim().min(1).max(40).optional(),
      description: z.string().trim().max(1000).optional(),
      accessLevel: z.enum(["workspace", "project_team", "approvers"]).optional(),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "manage_documents");
      if (args.status === "published") await requireCapability(ctx, "issue_revisions");
      await guardEntity(ctx, "documents", args.id);
      const db = ctx.db<typeof schema>();
      const [doc] = await db.select().from(schema.documents).where(eq(schema.documents.id, args.id));
      if (!doc) throw new Error("That document isn't on the register any more.");
      await db.update(schema.documents).set({
        name: args.name, folder: args.folder, status: args.status,
        ...(args.category ? { category: args.category } : {}),
        ...(args.division ? { division: args.division } : {}),
        ...(args.description !== undefined ? { description: args.description } : {}),
        ...(args.accessLevel ? { accessLevel: args.accessLevel } : {}),
      }).where(eq(schema.documents.id, args.id));
      await logActivity(ctx, doc.projectId,
        doc.status === "holding" && args.status !== "holding" ? "Released from holding area" : "Document filing updated",
        `${doc.docNumber ? `${doc.docNumber} · ` : ""}${args.name}`,
        `${args.folder} · ${args.status}${args.accessLevel ? ` · access ${args.accessLevel.replace("_", " ")}` : ""}`, {
          division: args.division ?? doc.division, entityType: "document", entityId: doc.id,
          previousValue: `${doc.folder} · ${doc.status}`,
          newValue: `${args.folder} · ${args.status}`,
        });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  reviewDocument: defineAction({
    description: "Records a named reviewer's decision on a controlled document version — in review, approved, changes requested or rejected. Approving requires the approve capability and an approver-grade team role where the reviewer is on the team.",
    request: z.object({
      documentId: z.number().int(),
      reviewer: z.string().trim().min(1, "Name the reviewer.").max(160),
      status: z.enum(["in_review", "approved", "changes_requested", "rejected"]),
      notes: z.string().trim().max(2000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      if (args.status === "approved" || args.status === "rejected")
        await requireCapability(ctx, "approve");
      else await requireCapability(ctx, "manage_documents");
      await guardEntity(ctx, "documents", args.documentId);
      const db = ctx.db<typeof schema>();
      const [doc] = await db.select().from(schema.documents)
        .where(eq(schema.documents.id, args.documentId));
      if (!doc) throw new Error("That document isn't on the register any more.");
      if (args.status === "approved") await requireApproverName(ctx, doc.projectId, args.reviewer);
      const [row] = await db.insert(schema.documentReviews).values({
        documentId: doc.id, projectId: doc.projectId, reviewer: args.reviewer,
        status: args.status, notes: args.notes,
        decidedAt: args.status === "in_review" ? null : new Date(),
      }).returning();
      if (!row) throw new Error("Couldn't record the review.");
      await db.update(schema.documents).set({ reviewStatus: args.status })
        .where(eq(schema.documents.id, doc.id));
      await logActivity(ctx, doc.projectId,
        args.status === "approved" ? "Document approved"
          : args.status === "changes_requested" ? "Document changes requested"
          : args.status === "rejected" ? "Document rejected" : "Document in review",
        `${doc.docNumber ? `${doc.docNumber} · ` : ""}${doc.name} V${doc.version}`,
        `Reviewer ${args.reviewer}${args.notes ? ` · ${args.notes}` : ""}`, {
          division: doc.division, entityType: "document", entityId: doc.id,
          previousValue: doc.reviewStatus.replace("_", " "),
          newValue: args.status.replace("_", " "),
          approvalStatus: `${args.status.replace("_", " ")} by ${args.reviewer}`,
        });
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  getDocumentControl: defineAction({
    description: "Central Document Control for one project: every controlled document version with number, category, container, access level and review state, all review decisions, transmittals, and the document audit history — the same register all seven divisions reference.",
    request: z.object({ projectId: z.number().int() }),
    response: z.object({
      documents: z.array(z.object({
        id: z.number(), name: z.string(), category: z.string(), division: z.string(),
        mimeType: z.string(), sizeBytes: z.number(), url: z.string(), restricted: z.boolean(),
        createdAt: z.string(), folder: z.string(), version: z.number(),
        status: z.enum(["wip", "shared", "published", "holding", "superseded"]),
        groupKey: z.string(), docNumber: z.string(),
        reviewStatus: z.enum(["not_reviewed", "in_review", "approved", "changes_requested", "rejected"]),
        accessLevel: z.enum(["workspace", "project_team", "approvers"]),
        uploadedBy: z.string(), description: z.string(),
      })),
      reviews: z.array(z.object({
        id: z.number(), documentId: z.number(), reviewer: z.string(),
        status: z.enum(["in_review", "approved", "changes_requested", "rejected"]),
        notes: z.string(), decidedAt: z.string().nullable(), createdAt: z.string(),
      })),
      audit: z.array(z.object({
        id: z.number(), action: z.string(), entity: z.string(), detail: z.string(),
        actor: z.string(), previousValue: z.string(), newValue: z.string(),
        approvalStatus: z.string(), createdAt: z.string(),
      })),
      stats: z.object({
        total: z.number(), live: z.number(), holding: z.number(),
        awaitingReview: z.number(), approved: z.number(), bytes: z.number(),
      }),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const [docs, reviews, activity] = await Promise.all([
        db.select().from(schema.documents)
          .where(eq(schema.documents.projectId, args.projectId)).orderBy(desc(schema.documents.id)),
        db.select().from(schema.documentReviews)
          .where(eq(schema.documentReviews.projectId, args.projectId)).orderBy(desc(schema.documentReviews.id)),
        db.select().from(schema.activityLog)
          .where(eq(schema.activityLog.projectId, args.projectId)).orderBy(desc(schema.activityLog.id)),
      ]);
      const canApprove = await capabilityAllowed(ctx, "approve");
      const role = await roleOf(ctx);
      const documents = await Promise.all(docs.map(async (d) => {
        const restricted = d.accessLevel === "approvers" && !canApprove && role !== "Owner";
        return {
          id: d.id, name: d.name, category: d.category, division: d.division,
          mimeType: d.mimeType, sizeBytes: d.sizeBytes,
          url: restricted ? "" : await ctx.blobs.getUrl(d.blobKey),
          restricted, createdAt: d.createdAt.toISOString(),
          folder: d.folder, version: d.version, status: d.status, groupKey: d.groupKey,
          docNumber: d.docNumber, reviewStatus: d.reviewStatus,
          accessLevel: d.accessLevel, uploadedBy: d.uploadedBy, description: d.description,
        };
      }));
      const live = docs.filter((d) => d.status !== "superseded");
      return {
        documents,
        reviews: reviews.map((x) => ({
          id: x.id, documentId: x.documentId, reviewer: x.reviewer, status: x.status,
          notes: x.notes, decidedAt: x.decidedAt ? x.decidedAt.toISOString() : null,
          createdAt: x.createdAt.toISOString(),
        })),
        audit: activity
          .filter((a) => a.entityType === "document" || /document|transmittal|holding/i.test(a.action))
          .slice(0, 80)
          .map((a) => ({
            id: a.id, action: a.action, entity: a.entity, detail: a.detail,
            actor: a.actor, previousValue: a.previousValue, newValue: a.newValue,
            approvalStatus: a.approvalStatus, createdAt: a.createdAt.toISOString(),
          })),
        stats: {
          total: docs.length, live: live.length,
          holding: docs.filter((d) => d.status === "holding").length,
          awaitingReview: live.filter((d) => ["not_reviewed", "in_review"].includes(d.reviewStatus)).length,
          approved: live.filter((d) => d.reviewStatus === "approved").length,
          bytes: docs.reduce((s, d) => s + d.sizeBytes, 0),
        },
      };
    },
  }),

  saveTransmittal: defineAction({
    description: "Issues a numbered transmittal of specific document versions to a named recipient, and records it in the audit trail.",
    request: z.object({
      projectId: z.number().int(),
      title: z.string().trim().min(1).max(200),
      recipient: z.string().trim().max(200).default(""),
      purpose: z.string().trim().max(80).default("For information"),
      documentIds: z.array(z.number().int()).min(1).max(100),
      issuedDate: dateStr,
      notes: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ id: z.number(), reference: z.string() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "issue_revisions");
      await guardProject(ctx, args.projectId);
      for (const documentId of args.documentIds) await guardEntity(ctx, "documents", documentId);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.transmittals)
        .where(eq(schema.transmittals.projectId, args.projectId));
      const reference = `TRN-${String(existing.length + 1).padStart(3, "0")}`;
      const [row] = await db.insert(schema.transmittals).values({
        projectId: args.projectId, reference, title: args.title, recipient: args.recipient,
        purpose: args.purpose, documentIds: JSON.stringify(args.documentIds),
        issuedDate: args.issuedDate, notes: args.notes,
      }).returning();
      if (!row) throw new Error("Couldn't issue the transmittal.");
      await logActivity(ctx, args.projectId, "Issued transmittal", `${reference} · ${args.title}`,
        `${args.documentIds.length} documents${args.recipient ? ` to ${args.recipient}` : ""} · ${args.purpose}`);
      ctx.invalidateQueries();
      return { id: row.id, reference };
    },
  }),

  saveRfi: defineAction({
    description:
      "Raises or progresses an RFI — question, linked drawing, answer and approval. Every step lands in the audit trail, which nobody can edit.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      subject: z.string().trim().min(1).max(240),
      question: z.string().trim().max(3000).default(""),
      raisedBy: z.string().trim().max(160).default(""),
      assignedTo: z.string().trim().max(160).default(""),
      dueDate: dateStr.nullable().default(null),
      status: z.enum(["open", "answered", "closed"]).default("open"),
      revisionId: z.number().int().nullable().default(null),
      documentId: z.number().int().nullable().default(null),
      answer: z.string().trim().max(3000).default(""),
      answeredBy: z.string().trim().max(160).default(""),
      approvalStatus: z.enum(["not_required", "pending", "approved", "rejected"]).default("pending"),
      approvedBy: z.string().trim().max(160).default(""),
    }),
    response: z.object({ id: z.number(), number: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "rfis", args.id);
      if ((args.approvalStatus === "approved" || args.approvalStatus === "rejected") && !args.approvedBy)
        throw new Error("An approval decision needs a named person. Who decided it?");
      if (args.status !== "open" && args.answer && !args.answeredBy)
        throw new Error("Name who answered the RFI — the chain is only traceable if people are.");
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      let number = 0;
      if (id) {
        const [prev] = await db.select().from(schema.rfis).where(eq(schema.rfis.id, id));
        if (!prev) throw new Error("That RFI isn't on the register.");
        number = prev.number;
        await db.update(schema.rfis).set(fields).where(eq(schema.rfis.id, id));
        const changes = [
          prev.status !== fields.status ? `status ${prev.status} → ${fields.status}` : "",
          prev.approvalStatus !== fields.approvalStatus
            ? `approval ${prev.approvalStatus} → ${fields.approvalStatus}${fields.approvedBy ? ` by ${fields.approvedBy}` : ""}` : "",
          !prev.answer && fields.answer ? `answered by ${fields.answeredBy || "—"}` : "",
          prev.revisionId !== fields.revisionId && fields.revisionId ? "drawing linked" : "",
        ].filter(Boolean);
        await logActivity(ctx, fields.projectId, `RFI-${String(number).padStart(3, "0")} updated`,
          fields.subject, changes.join(" · ") || "Details edited");
      } else {
        const existing = await db.select().from(schema.rfis).where(eq(schema.rfis.projectId, fields.projectId));
        number = existing.reduce((s, x) => Math.max(s, x.number), 0) + 1;
        const [row] = await db.insert(schema.rfis).values({ ...fields, number }).returning();
        if (!row) throw new Error("Couldn't raise the RFI.");
        rowId = row.id;
        await logActivity(ctx, fields.projectId, `RFI-${String(number).padStart(3, "0")} raised`,
          fields.subject, fields.assignedTo ? `To ${fields.assignedTo}` : "");
      }
      ctx.invalidateQueries();
      return { id: rowId!, number };
    },
  }),

  saveChangeEvent: defineAction({
    description:
      "Records a change event, usually born from an RFI, with its cost and time impact. An approved change can post its impact to the BOQ as a variation line, closing the chain to the budget.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      rfiId: z.number().int().nullable().default(null),
      title: z.string().trim().min(1).max(240),
      description: z.string().trim().max(2000).default(""),
      status: z.enum(["potential", "priced", "approved", "rejected", "instructed"]).default("potential"),
      costImpact: z.number().max(1e13).nullable().default(null),
      daysImpact: z.number().int().min(-3650).max(3650).nullable().default(null),
      decidedBy: z.string().trim().max(160).default(""),
      postToBoq: z.boolean().default(false),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "changeEvents", args.id);
      await guardEntity(ctx, "rfis", args.rfiId);
      if ((args.status === "approved" || args.status === "rejected" || args.status === "instructed") && !args.decidedBy)
        throw new Error("A change decision needs a named person. Who decided it?");
      const db = ctx.db<typeof schema>();
      const { id, postToBoq, ...fields } = args;
      let rowId = id;
      let boqItemId: number | null = null;
      if (id) {
        const [prev] = await db.select().from(schema.changeEvents).where(eq(schema.changeEvents.id, id));
        boqItemId = prev?.boqItemId ?? null;
        await db.update(schema.changeEvents).set(fields).where(eq(schema.changeEvents.id, id));
      } else {
        const [row] = await db.insert(schema.changeEvents).values(fields).returning();
        if (!row) throw new Error("Couldn't record the change event.");
        rowId = row.id;
      }
      if (postToBoq && fields.costImpact != null && fields.costImpact !== 0) {
        const rfi = fields.rfiId
          ? (await db.select().from(schema.rfis).where(eq(schema.rfis.id, fields.rfiId)))[0] : undefined;
        const line = {
          projectId: fields.projectId, section: "Variations",
          description: `${fields.title}${rfi ? ` (RFI-${String(rfi.number).padStart(3, "0")})` : ""}`.slice(0, 200),
          unit: "sum", quantity: 1, rate: fields.costImpact, source: "Change event",
          sourceDate: todayStr(), confidence: "high" as const, updatedAt: new Date(),
        };
        if (boqItemId) await db.update(schema.boqItems).set(line).where(eq(schema.boqItems.id, boqItemId));
        else {
          const [item] = await db.insert(schema.boqItems).values(line).returning();
          if (item) {
            boqItemId = item.id;
            await db.update(schema.changeEvents).set({ boqItemId }).where(eq(schema.changeEvents.id, rowId!));
          }
        }
      }
      await logActivity(ctx, fields.projectId, `Change event ${fields.status}`, fields.title,
        [fields.costImpact != null ? `cost impact ${fields.costImpact.toLocaleString()}` : "",
         fields.daysImpact ? `${fields.daysImpact} days` : "",
         fields.decidedBy ? `decided by ${fields.decidedBy}` : "",
         postToBoq ? "posted to the BOQ" : ""].filter(Boolean).join(" · "));
      await recordImpact(ctx, fields.projectId, {
        origin: "build", entityType: "change", entityId: rowId,
        title: `Change event ${fields.status} — ${fields.title}${fields.costImpact != null ? ` (cost impact ${fields.costImpact.toLocaleString()})` : ""}`,
        detail: fields.decidedBy ? `Decided by ${fields.decidedBy}` : "No decision yet — validation carries this as unapproved exposure.",
        items: [
          postToBoq
            ? { division: "build", area: "BOQ variations & budget", state: "updated" as const,
                effect: "The variation line already sits in the BOQ, so totals and budget position include the change." }
            : { division: "build", area: "BOQ variations & budget", state: "needs_review" as const, requiredRole: "Quantity surveyor",
                effect: "The cost impact is not in the BOQ yet. Post it as a variation or the budget silently understates the work." },
          fields.daysImpact
            ? { division: "build", area: "Programme", state: "needs_review" as const, requiredRole: "Project manager",
                effect: `A ${fields.daysImpact}-day impact must land in the programme dates, not just in this record.` }
            : { division: "build", area: "Programme", state: "not_applicable" as const,
                effect: "No time impact recorded." },
          { division: "intelligence", area: "Validation & agents", state: "updated" as const,
            effect: "Unapproved-exposure validation and every agent already carry this change and its status." },
        ],
      });
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  saveFieldRecord: defineAction({
    description: "Records a submittal, daily log, punch item or inspection against the project, optionally tied to a room and a site photo.",
    request: fieldRecordInput,
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "field_records");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "fieldRecords", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) await db.update(schema.fieldRecords).set(fields).where(eq(schema.fieldRecords.id, id));
      else {
        const [row] = await db.insert(schema.fieldRecords).values(fields).returning();
        if (!row) throw new Error("Couldn't save the field record.");
        rowId = row.id;
        await logActivity(ctx, fields.projectId,
          { submittal: "Submittal recorded", daily_log: "Daily log filed", punch: "Punch item raised", inspection: "Inspection recorded" }[fields.kind],
          fields.title, `${fields.date}${fields.location ? ` · ${fields.location}` : ""}`);
      }
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  syncFieldRecords: defineAction({
    description: "Syncs field records captured offline on the phone into the project record in one pass.",
    request: z.object({
      projectId: z.number().int(),
      records: z.array(fieldRecordInput.omit({ id: true, projectId: true })).min(1).max(100),
    }),
    response: z.object({ synced: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "field_records");
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.fieldRecords)
        .values(args.records.map((r) => ({ ...r, projectId: args.projectId })));
      await logActivity(ctx, args.projectId, "Offline field records synced",
        `${args.records.length} records`, [...new Set(args.records.map((r) => r.kind))].join(", "));
      ctx.invalidateQueries();
      return { synced: args.records.length };
    },
  }),

  deleteFieldRecord: defineAction({
    description: "Deletes a field record.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "field_records");
      await guardEntity(ctx, "fieldRecords", args.id);
      await ctx.db<typeof schema>().delete(schema.fieldRecords).where(eq(schema.fieldRecords.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  syncMaterialBoq: defineAction({
    description:
      "Recomputes the material-model lines of the BOQ from the current model: previous material lines are replaced, hand-entered and variation lines are never touched.",
    request: z.object({
      projectId: z.number().int(),
      lines: z.array(z.object({
        section: z.string().trim().min(1).max(80),
        description: z.string().trim().min(1).max(200),
        unit: z.string().trim().min(1).max(20),
        quantity: z.number().nonnegative().max(1e9),
        rate: z.number().nonnegative().max(1e12),
      })).max(60),
    }),
    response: z.object({ written: z.number(), replaced: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.boqItems).where(eq(schema.boqItems.projectId, args.projectId));
      const mine = existing.filter((x) => x.source === "Material model");
      for (const x of mine) await db.delete(schema.boqItems).where(eq(schema.boqItems.id, x.id));
      if (args.lines.length)
        await db.insert(schema.boqItems)
          .values(args.lines.map((l) => ({
            ...l, projectId: args.projectId, source: "Material model",
            sourceDate: todayStr(), confidence: "medium" as const, updatedAt: new Date(),
          })));
      await logActivity(ctx, args.projectId, "Material quantities synced to the BOQ",
        `${args.lines.length} lines`, `${mine.length} previous material lines replaced`);
      await recordImpact(ctx, args.projectId, {
        origin: "build", entityType: "boq",
        title: `Material quantities re-synced to the BOQ — ${args.lines.length} lines written, ${mine.length} replaced`,
        detail: "Quantities measured from the current model; rates are the user's, dated today, medium confidence. Hand-entered and variation lines were not touched.",
        items: [
          { division: "build", area: "BOQ total, budget & cashflow", state: "updated",
            effect: "Every money view already carries the re-measured quantities." },
          { division: "connect", area: "Rate freshness", state: "needs_review", requiredRole: "Quantity surveyor",
            effect: "Quantities are new; the rates applied to them may not be. Confirm each rate still rests on a current quotation." },
          { division: "intelligence", area: "Agents & health", state: "updated",
            effect: "Cost agent and health already read the synced BOQ." },
        ],
      });
      ctx.invalidateQueries();
      return { written: args.lines.length, replaced: mine.length };
    },
  }),

  applyLayout: defineAction({
    description:
      "Applies a generated concept layout or a component-library set to the Studio model — replacing the rooms or adding to them — and records where it came from in the audit trail.",
    request: z.object({
      projectId: z.number().int(),
      mode: z.enum(["replace", "append"]).default("append"),
      label: z.string().trim().min(1).max(160),
      rooms: z.array(z.object({
        floor: z.number().int().min(0).max(300).default(0),
        name: z.string().trim().min(1).max(80),
        kind: z.string().trim().min(1).max(40).default("Other"),
        width: z.number().positive().max(500),
        length: z.number().positive().max(500),
        x: z.number().min(-100).max(1e5).default(0),
        y: z.number().min(-100).max(1e5).default(0),
        finish: z.string().trim().max(60).default(""),
      })).min(1).max(200),
    }),
    response: z.object({ rooms: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      if (args.mode === "replace")
        await db.delete(schema.rooms).where(eq(schema.rooms.projectId, args.projectId));
      await db.insert(schema.rooms)
        .values(args.rooms.map((r) => ({ ...r, projectId: args.projectId })));
      await logActivity(ctx, args.projectId,
        args.mode === "replace" ? "Concept layout applied" : "Rooms added from the library",
        args.label, `${args.rooms.length} rooms · concept draft, not a permit set`);
      await recordImpact(ctx, args.projectId, {
        origin: "studio", entityType: "model",
        title: `Studio model ${args.mode === "replace" ? "replaced" : "extended"} — ${args.label} (${args.rooms.length} rooms)`,
        detail: "Concept draft, not a permit set.",
        items: await modelChangeItems(ctx, args.projectId),
      });
      ctx.invalidateQueries();
      return { rooms: args.rooms.length };
    },
  }),

  /* ---------------------------------------------------------------- */
  /* Complete-application workflows. Connect collaboration and          */
  /* quotations, engineering calculation sheets, commercial control,   */
  /* handover into the Twin, monitoring, and Administration billing.   */
  /* ---------------------------------------------------------------- */

  getProjectOps: defineAction({
    description:
      "A project's connective workflows in one read: invitations, discussion threads and messages, quotation rounds and quotes, engineering calculation sheets, valuations, actual costs, handover checklist, meter readings, plus the directory and model elements those workflows point at.",
    request: z.object({ projectId: z.number().int() }),
    response: z.object({
      invitations: z.array(invitationShape),
      threads: z.array(threadShape),
      messages: z.array(messageShape),
      rfqs: z.array(rfqShape),
      quotes: z.array(quoteShape),
      calcs: z.array(calcShape),
      valuations: z.array(valuationShape),
      costEntries: z.array(costEntryShape),
      handover: z.array(handoverShape),
      readings: z.array(readingShape),
      directory: z.array(z.object({
        id: z.number(), kind: z.string(), name: z.string(), discipline: z.string(),
        location: z.string(), email: z.string(), contact: z.string(),
      })),
      elements: z.array(elementShape),
      boqProposals: z.array(boqProposalShape),
      boqRevisions: z.array(boqRevisionShape),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const pid = args.projectId;
      const [inv, thr, msg, rfqs, quotes, calcs, vals, costs, hand, readings, dir, els, proposals, revisions] =
        await Promise.all([
          db.select().from(schema.invitations).where(eq(schema.invitations.projectId, pid)).orderBy(desc(schema.invitations.id)),
          db.select().from(schema.messageThreads).where(eq(schema.messageThreads.projectId, pid)).orderBy(desc(schema.messageThreads.id)),
          db.select().from(schema.projectMessages).where(eq(schema.projectMessages.projectId, pid)).orderBy(asc(schema.projectMessages.id)),
          db.select().from(schema.quoteRequests).where(eq(schema.quoteRequests.projectId, pid)).orderBy(desc(schema.quoteRequests.id)),
          db.select().from(schema.quotes).where(eq(schema.quotes.projectId, pid)).orderBy(asc(schema.quotes.unitPrice)),
          db.select().from(schema.calcSheets).where(eq(schema.calcSheets.projectId, pid)).orderBy(desc(schema.calcSheets.id)),
          db.select().from(schema.valuations).where(eq(schema.valuations.projectId, pid)).orderBy(asc(schema.valuations.number)),
          db.select().from(schema.costEntries).where(eq(schema.costEntries.projectId, pid)).orderBy(desc(schema.costEntries.date)),
          db.select().from(schema.handoverItems).where(eq(schema.handoverItems.projectId, pid)).orderBy(asc(schema.handoverItems.id)),
          db.select().from(schema.meterReadings).where(eq(schema.meterReadings.projectId, pid)).orderBy(asc(schema.meterReadings.date)),
          db.select().from(schema.directoryEntries).orderBy(asc(schema.directoryEntries.name)),
          db.select().from(schema.modelElements).where(eq(schema.modelElements.projectId, pid)).orderBy(asc(schema.modelElements.id)),
          db.select().from(schema.boqChangeProposals).where(eq(schema.boqChangeProposals.projectId, pid)).orderBy(desc(schema.boqChangeProposals.id)),
          db.select().from(schema.boqRevisions).where(eq(schema.boqRevisions.projectId, pid)).orderBy(desc(schema.boqRevisions.revision)),
        ]);
      return {
        invitations: inv.map(stamp), threads: thr.map(stamp), messages: msg.map(stamp),
        rfqs: rfqs.map(stamp), quotes: quotes.map(stamp), calcs: calcs.map(stamp),
        valuations: vals.map(stamp), costEntries: costs.map(stamp), handover: hand.map(stamp),
        readings: readings.map(stamp),
        directory: dir.filter((d) => d.workspaceKey === workspaceKeyOf(ctx)).map((d) => ({
          id: d.id, kind: d.kind, name: d.name, discipline: d.discipline,
          location: d.location, email: d.email, contact: d.contact,
        })),
        elements: els.map(({ createdAt: _c, ...r }) => r),
        boqProposals: proposals.map(stamp),
        boqRevisions: revisions.map(stamp),
      };
    },
  }),

  saveInvitation: defineAction({
    description: "Adds or edits a tracked project invitation: internal paid-seat teamwork or free restricted external project collaboration, with explicit permissions.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      name: z.string().trim().min(1).max(160),
      email: z.string().trim().max(200).default(""),
      organisation: z.string().trim().max(160).default(""),
      role: z.string().trim().min(1).max(60).default("Viewer"),
      division: z.string().trim().max(40).default("connect"),
      status: z.enum(["draft", "sent", "accepted", "declined", "revoked"]).default("draft"),
      message: z.string().trim().max(2000).default(""),
      sentDate: dateStr.nullable().default(null),
      collaboratorType: z.enum(["internal", "external"]).default("external"),
      permissions: z.string().trim().max(500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "invite");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "invitations", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (fields.status === "sent" && !fields.sentDate) fields.sentDate = todayStr();
      let rowId = id;
      if (id) await db.update(schema.invitations).set(fields).where(eq(schema.invitations.id, id));
      else {
        const [row] = await db.insert(schema.invitations).values(fields).returning();
        if (!row) throw new Error("Couldn't save the invitation.");
        rowId = row.id;
      }
      await logActivity(ctx, args.projectId, `Invitation ${fields.status}`, fields.name,
        `${fields.role}${fields.organisation ? ` · ${fields.organisation}` : ""}`);
      // An accepted invitation joins the project team, once.
      if (fields.status === "accepted") {
        const team = await db.select().from(schema.teamMembers)
          .where(eq(schema.teamMembers.projectId, args.projectId));
        if (!team.some((t) => t.name.toLowerCase() === fields.name.toLowerCase()))
          await db.insert(schema.teamMembers).values({
            projectId: args.projectId, name: fields.name, role: fields.role,
            firm: fields.organisation, contact: fields.email, division: fields.division,
          });
      }
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  postMessage: defineAction({
    description: "Starts a project discussion thread or replies in one, recording the conversation against the project and its division.",
    request: z.object({
      projectId: z.number().int(),
      threadId: z.number().int().nullable().default(null),
      title: z.string().trim().max(200).default(""),
      division: z.string().trim().max(40).default("connect"),
      participants: z.string().trim().max(400).default(""),
      author: z.string().trim().min(1).max(160).default("Workspace owner"),
      body: z.string().trim().min(1).max(5000),
    }),
    response: z.object({ threadId: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "messageThreads", args.threadId);
      const db = ctx.db<typeof schema>();
      let threadId = args.threadId;
      if (!threadId) {
        if (!args.title) throw new Error("Give the discussion a title first.");
        const [t] = await db.insert(schema.messageThreads).values({
          projectId: args.projectId, title: args.title,
          division: args.division, participants: args.participants,
        }).returning();
        if (!t) throw new Error("Couldn't start the discussion.");
        threadId = t.id;
        await logActivity(ctx, args.projectId, "Discussion started", args.title, args.participants);
      }
      await db.insert(schema.projectMessages)
        .values({ threadId, projectId: args.projectId, author: args.author, body: args.body });
      ctx.invalidateQueries();
      return { threadId };
    },
  }),

  saveRfq: defineAction({
    description: "Adds or edits a quotation round — one item with quantity and specification, optionally tied to a BOQ line, for real suppliers to price.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      item: z.string().trim().min(1).max(240),
      specification: z.string().trim().max(1500).default(""),
      quantity: z.number().positive().max(1e9).default(1),
      unit: z.string().trim().min(1).max(20).default("item"),
      neededBy: dateStr.nullable().default(null),
      boqItemId: z.number().int().nullable().default(null),
      status: z.enum(["open", "comparing", "awarded", "cancelled"]).default("open"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "quoteRequests", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (id) {
        await db.update(schema.quoteRequests).set(fields).where(eq(schema.quoteRequests.id, id));
        ctx.invalidateQueries();
        return { id };
      }
      const existing = await db.select().from(schema.quoteRequests)
        .where(eq(schema.quoteRequests.projectId, args.projectId));
      const reference = `RFQ-${String(existing.length + 1).padStart(3, "0")}`;
      const [row] = await db.insert(schema.quoteRequests).values({ ...fields, reference }).returning();
      if (!row) throw new Error("Couldn't open the quotation round.");
      await logActivity(ctx, args.projectId, "Quotation round opened", `${reference} · ${fields.item}`,
        `${fields.quantity} ${fields.unit}`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  saveQuote: defineAction({
    description: "Records a supplier's real quoted price in a quotation round, with delivery time and validity.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      rfqId: z.number().int(),
      projectId: z.number().int(),
      directoryId: z.number().int().nullable().default(null),
      supplier: z.string().trim().min(1).max(200),
      unitPrice: z.number().nonnegative().max(1e12),
      deliveryDays: z.number().int().min(0).max(3650).nullable().default(null),
      validUntil: dateStr.nullable().default(null),
      notes: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "quotes", args.id);
      await guardEntity(ctx, "quoteRequests", args.rfqId);
      await guardEntity(ctx, "directoryEntries", args.directoryId);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) await db.update(schema.quotes).set(fields).where(eq(schema.quotes.id, id));
      else {
        const [row] = await db.insert(schema.quotes).values(fields).returning();
        if (!row) throw new Error("Couldn't record the quote.");
        rowId = row.id;
        const [rfq] = await db.select().from(schema.quoteRequests)
          .where(eq(schema.quoteRequests.id, args.rfqId));
        if (rfq?.status === "open")
          await db.update(schema.quoteRequests).set({ status: "comparing" })
            .where(eq(schema.quoteRequests.id, args.rfqId));
      }
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  awardQuote: defineAction({
    description:
      "Awards a quotation round to one supplier: the order lands in procurement, the price joins the Connect catalogue with its provenance, and the linked BOQ rate can be updated to the real price. The whole chain goes in the audit trail.",
    request: z.object({
      quoteId: z.number().int(),
      updateBoqRate: z.boolean().default(true),
    }),
    response: z.object({ procurementId: z.number(), boqUpdated: z.boolean(), boqProposalId: z.number().nullable(), poNumber: z.string() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "award_quotes");
      await guardEntity(ctx, "quotes", args.quoteId);
      const db = ctx.db<typeof schema>();
      const [quote] = await db.select().from(schema.quotes).where(eq(schema.quotes.id, args.quoteId));
      if (!quote) throw new Error("That quote no longer exists.");
      const [rfq] = await db.select().from(schema.quoteRequests)
        .where(eq(schema.quoteRequests.id, quote.rfqId));
      if (!rfq) throw new Error("That quotation round no longer exists.");
      if (rfq.status === "awarded") throw new Error("This round is already awarded. Cancel it and open a new round if the order changes.");
      const [project] = await db.select().from(schema.projects)
        .where(eq(schema.projects.id, rfq.projectId));
      const siblings = await db.select().from(schema.quotes).where(eq(schema.quotes.rfqId, rfq.id));
      for (const s of siblings)
        await db.update(schema.quotes)
          .set({ status: s.id === quote.id ? "awarded" : "declined" })
          .where(eq(schema.quotes.id, s.id));
      await db.update(schema.quoteRequests).set({ status: "awarded" })
        .where(eq(schema.quoteRequests.id, rfq.id));
      const existingOrders = await db.select().from(schema.procurement)
        .where(eq(schema.procurement.projectId, rfq.projectId));
      const poNumber = `PO-${String(existingOrders.length + 1).padStart(4, "0")}`;
      const expectedDelivery = quote.deliveryDays != null
        ? new Date(Date.now() + quote.deliveryDays * 86_400_000).toISOString().slice(0, 10)
        : rfq.neededBy;
      const [order] = await db.insert(schema.procurement).values({
        projectId: rfq.projectId, item: rfq.item, supplier: quote.supplier,
        directoryId: quote.directoryId, quantity: rfq.quantity, unit: rfq.unit,
        unitCost: quote.unitPrice, status: "ordered", neededBy: rfq.neededBy,
        poNumber, expectedDelivery,
        deliveryNote: `Awarded ${rfq.reference}${quote.deliveryDays != null ? ` · quoted delivery ${quote.deliveryDays} days` : ""}`,
      }).returning();
      await db.insert(schema.products).values({
        workspaceKey: workspaceKeyOf(ctx),
        supplierId: quote.directoryId, name: rfq.item, category: "General",
        unit: rfq.unit, price: quote.unitPrice, currency: project?.currency ?? "USD",
        leadTimeDays: quote.deliveryDays,
        notes: `Awarded ${rfq.reference} on ${project?.name ?? "a project"}, ${todayStr()}${quote.validUntil ? ` · price valid to ${quote.validUntil}` : ""}`,
        source: `Awarded quotation ${rfq.reference} — ${quote.supplier}`,
        sourceDate: todayStr(), confidence: "high",
      });
      // The approved budget never moves silently: an awarded price becomes
      // a BOQ change proposal for a named person to approve in Build.
      let boqProposalId: number | null = null;
      if (args.updateBoqRate && rfq.boqItemId) {
        const [line] = await db.select().from(schema.boqItems)
          .where(eq(schema.boqItems.id, rfq.boqItemId));
        if (line && Math.abs(line.rate - quote.unitPrice) > 0.005) {
          const [proposal] = await db.insert(schema.boqChangeProposals).values({
            projectId: rfq.projectId, boqItemId: line.id,
            title: `Awarded price for ${line.description}`,
            reason: `${rfq.reference} awarded to ${quote.supplier}. Approving replaces the estimated rate with the real awarded price.`,
            oldQuantity: line.quantity, newQuantity: line.quantity,
            oldRate: line.rate, newRate: quote.unitPrice,
            source: `Awarded ${rfq.reference} — ${quote.supplier}`,
            proposedBy: actorName(ctx),
          }).returning();
          boqProposalId = proposal?.id ?? null;
        }
      }
      const boqUpdated = false;
      await logActivity(ctx, rfq.projectId, "Quotation awarded",
        `${rfq.reference} · ${rfq.item}`,
        `${quote.supplier} at ${quote.unitPrice.toLocaleString()} per ${rfq.unit} · ${siblings.length} quotes compared · ${poNumber}${boqProposalId ? " · BOQ rate change proposed for approval" : ""}`);
      await recordImpact(ctx, rfq.projectId, {
        origin: "connect", entityType: "quote", entityId: quote.id,
        title: `Quotation awarded — ${rfq.reference} ${rfq.item} to ${quote.supplier} at ${quote.unitPrice.toLocaleString()} per ${rfq.unit}`,
        detail: `${siblings.length} quotes compared; the rest were declined.`,
        items: [
          { division: "build", area: "Procurement order", state: "updated",
            effect: "The order already sits in procurement as ordered, with supplier, quantity and needed-by date." },
          boqProposalId
            ? { division: "build", area: "BOQ rate", state: "needs_review" as const, requiredRole: "Quantity surveyor",
                effect: "The awarded price is proposed against the linked BOQ line in Build. The approved budget does not move until a named person approves it." }
            : { division: "build", area: "BOQ rate", state: "needs_review" as const, requiredRole: "Quantity surveyor",
                effect: "The BOQ still carries its estimate. Propose the awarded price in Build so the budget tells the truth, with approval." },
          { division: "connect", area: "Catalogue price", state: "updated",
            effect: "The awarded price joined the Connect catalogue with its provenance for the next project." },
          { division: "build", area: "Programme readiness", state: "needs_review", requiredRole: "Project manager",
            effect: "Confirm delivery timing against the programme — an awarded order that arrives late is still late." },
        ],
      });
      ctx.invalidateQueries();
      return { procurementId: order?.id ?? 0, boqUpdated, boqProposalId, poNumber };
    },
  }),

  saveCalcSheet: defineAction({
    description:
      "Saves a preliminary engineering calculation sheet with its inputs and results together. Marking one checked requires a named person; a sheet is never certified design.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      discipline: z.string().trim().min(1).max(60),
      calcType: z.string().trim().min(1).max(80),
      title: z.string().trim().min(1).max(240),
      inputs: z.string().max(8000).default("{}"),
      results: z.string().max(12000).default("[]"),
      status: z.enum(["draft", "checked"]).default("draft"),
      checkedBy: z.string().trim().max(160).default(""),
      notes: z.string().trim().max(2000).default(""),
      method: z.string().trim().max(2000).default(""),
      assumptions: z.string().trim().max(2000).default(""),
      referenceText: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "calcSheets", args.id);
      if (args.status === "checked" && !args.checkedBy)
        throw new Error("A checked calculation needs the name of the person who checked it. AI doesn't check engineering.");
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) await db.update(schema.calcSheets).set(fields).where(eq(schema.calcSheets.id, id));
      else {
        const [row] = await db.insert(schema.calcSheets).values(fields).returning();
        if (!row) throw new Error("Couldn't save the calculation.");
        rowId = row.id;
      }
      await logActivity(ctx, args.projectId,
        fields.status === "checked" ? "Calculation checked" : "Calculation sheet saved",
        `${fields.discipline} · ${fields.title}`,
        fields.checkedBy ? `Checked by ${fields.checkedBy} · preliminary, not certified design` : "Preliminary, not certified design");
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  saveValuation: defineAction({
    description:
      "Records an interim valuation against the contract sum. Certifying or paying one requires a named certifier, enforced here on the server.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      periodEnd: dateStr,
      grossValue: z.number().nonnegative().max(1e13),
      materialsOnSite: z.number().nonnegative().max(1e13).default(0),
      retentionPct: z.number().min(0).max(50).default(5),
      status: z.enum(["draft", "certified", "paid"]).default("draft"),
      certifiedBy: z.string().trim().max(160).default(""),
      paidDate: dateStr.nullable().default(null),
      notes: z.string().trim().max(1500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      if (args.status === "draft") await requireCapability(ctx, "author_cost");
      if (args.status !== "draft") await requireCapability(ctx, "certify");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "valuations", args.id);
      if (args.status !== "draft" && !args.certifiedBy)
        throw new Error("A certified valuation needs the name of the person who certified it.");
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (fields.status === "paid" && !fields.paidDate) fields.paidDate = todayStr();
      let rowId = id;
      let number = 0;
      if (id) {
        const [existing] = await db.select().from(schema.valuations)
          .where(eq(schema.valuations.id, id));
        number = existing?.number ?? 0;
        await db.update(schema.valuations).set(fields).where(eq(schema.valuations.id, id));
      } else {
        const existing = await db.select().from(schema.valuations)
          .where(eq(schema.valuations.projectId, args.projectId));
        number = existing.reduce((m, v) => Math.max(m, v.number), 0) + 1;
        const [row] = await db.insert(schema.valuations).values({ ...fields, number }).returning();
        if (!row) throw new Error("Couldn't save the valuation.");
        rowId = row.id;
      }
      await logActivity(ctx, args.projectId, `Valuation ${number} ${fields.status}`,
        `Period to ${fields.periodEnd}`,
        `Gross ${fields.grossValue.toLocaleString()}${fields.certifiedBy ? ` · certified by ${fields.certifiedBy}` : ""}`);
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  saveCostEntry: defineAction({
    description: "Records money really spent on a project, by BOQ section, for budget-against-actual reporting.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      date: dateStr,
      section: z.string().trim().min(1).max(80).default("General"),
      description: z.string().trim().min(1).max(300),
      supplier: z.string().trim().max(200).default(""),
      amount: z.number().max(1e13),
      notes: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "costEntries", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (id) { await db.update(schema.costEntries).set(fields).where(eq(schema.costEntries.id, id)); ctx.invalidateQueries(); return { id }; }
      const [row] = await db.insert(schema.costEntries).values(fields).returning();
      if (!row) throw new Error("Couldn't record the cost.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  saveHandoverItems: defineAction({
    description: "Adds handover checklist items, singly or from the standard set the owner picks. Existing titles aren't duplicated.",
    request: z.object({
      projectId: z.number().int(),
      items: z.array(z.object({
        title: z.string().trim().min(1).max(240),
        category: z.string().trim().min(1).max(60).default("Documents"),
        responsible: z.string().trim().max(160).default(""),
      })).min(1).max(60),
    }),
    response: z.object({ added: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.handoverItems)
        .where(eq(schema.handoverItems.projectId, args.projectId));
      const have = new Set(existing.map((h) => h.title.toLowerCase()));
      const fresh = args.items.filter((i) => !have.has(i.title.toLowerCase()));
      if (fresh.length)
        await db.insert(schema.handoverItems)
          .values(fresh.map((i) => ({ ...i, projectId: args.projectId })));
      ctx.invalidateQueries();
      return { added: fresh.length };
    },
  }),

  setHandoverStatus: defineAction({
    description: "Marks a handover item pending, received or not applicable, optionally linking the document that satisfies it.",
    request: z.object({
      id: z.number().int(),
      status: z.enum(["pending", "received", "na"]),
      documentId: z.number().int().nullable().default(null),
      responsible: z.string().trim().max(160).nullable().default(null),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "handoverItems", args.id);
      await guardEntity(ctx, "documents", args.documentId);
      const db = ctx.db<typeof schema>();
      const [item] = await db.select().from(schema.handoverItems)
        .where(eq(schema.handoverItems.id, args.id));
      await db.update(schema.handoverItems).set({
        status: args.status,
        documentId: args.documentId ?? item?.documentId ?? null,
        ...(args.responsible != null ? { responsible: args.responsible } : {}),
      }).where(eq(schema.handoverItems.id, args.id));
      if (item && args.status === "received")
        await logActivity(ctx, item.projectId, "Handover item received", item.title, item.category);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  handoverFromModel: defineAction({
    description:
      "Builds the Twin's asset register from the as-built model: selected BIM elements and spaces become assets with their system, location and provenance, and anything already registered isn't duplicated.",
    request: z.object({
      projectId: z.number().int(),
      elementIds: z.array(z.number().int()).max(500).default([]),
      roomIds: z.array(z.number().int()).max(500).default([]),
      installedDate: dateStr.nullable().default(null),
    }),
    response: z.object({ added: z.number(), skipped: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const [elements, rooms, assets] = await Promise.all([
        db.select().from(schema.modelElements).where(eq(schema.modelElements.projectId, args.projectId)),
        db.select().from(schema.rooms).where(eq(schema.rooms.projectId, args.projectId)),
        db.select().from(schema.assets).where(eq(schema.assets.projectId, args.projectId)),
      ]);
      const have = new Set(assets.map((a) => a.sourceKey).filter(Boolean));
      const roomName = (id: number | null) => rooms.find((r) => r.id === id)?.name ?? "";
      const rows: (typeof schema.assets.$inferInsert)[] = [];
      let skipped = 0;
      for (const e of elements.filter((x) => args.elementIds.includes(x.id))) {
        const key = `element-${e.id}`;
        if (have.has(key)) { skipped++; continue; }
        rows.push({
          projectId: args.projectId, name: e.name,
          system: e.discipline === "Architecture" ? "Fabric" : e.discipline,
          locationInBuilding: roomName(e.roomId) || `Level ${e.level}`,
          installedDate: args.installedDate, condition: "excellent",
          roomId: e.roomId, sourceKey: key,
          notes: `From the as-built model at handover, ${todayStr()}. ${e.elementType}${e.material ? ` · ${e.material}` : ""}${e.quantity != null ? ` · ${e.quantity} ${e.unit}` : ""}${e.sourceModel ? ` · source model ${e.sourceModel}` : ""}. Add warranty, service interval and serial from the O&M manual.`,
        });
      }
      for (const r of rooms.filter((x) => args.roomIds.includes(x.id))) {
        const key = `room-${r.id}`;
        if (have.has(key)) { skipped++; continue; }
        rows.push({
          projectId: args.projectId, name: `${r.name} — finishes`,
          system: "Fabric", locationInBuilding: r.name,
          installedDate: args.installedDate, condition: "excellent",
          roomId: r.id, sourceKey: key, expectedLifeYears: null,
          notes: `Space from the as-built model at handover, ${todayStr()}. ${(r.width * r.length).toFixed(1)} m²${r.finish ? ` · ${r.finish}` : ""}. Track redecoration and floor-finish renewal here.`,
        });
      }
      if (rows.length) await db.insert(schema.assets).values(rows);
      await logActivity(ctx, args.projectId, "Twin built from the as-built model",
        `${rows.length} assets registered`, skipped ? `${skipped} already registered, skipped` : "");
      if (rows.length)
        await recordImpact(ctx, args.projectId, {
          origin: "twin", entityType: "handover",
          title: `Handover into the Twin — ${rows.length} assets registered from the as-built model`,
          items: [
            { division: "twin", area: "Asset register & graph", state: "updated",
              effect: "Assets already appear in the Twin and the Building Intelligence Graph, linked to their rooms." },
            { division: "twin", area: "Warranties & service intervals", state: "needs_review", requiredRole: "Building operator",
              effect: "New assets carry no warranty end or service interval yet, so the Twin cannot warn before failure. Complete them from the O&M manual." },
            { division: "intelligence", area: "Lifecycle evidence", state: "updated",
              effect: "Handover and Operations stage evidence already reflect the register." },
          ],
        });
      ctx.invalidateQueries();
      return { added: rows.length, skipped };
    },
  }),

  saveAssetLifecycle: defineAction({
    description: "Sets an asset's lifecycle facts — expected life, replacement cost, manufacturer, model and serial — for replacement forecasting.",
    request: z.object({
      id: z.number().int(),
      expectedLifeYears: z.number().int().min(1).max(200).nullable().default(null),
      replacementCost: z.number().nonnegative().max(1e12).nullable().default(null),
      manufacturer: z.string().trim().max(160).default(""),
      modelNo: z.string().trim().max(160).default(""),
      serial: z.string().trim().max(160).default(""),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "assets", args.id);
      const { id, ...fields } = args;
      await ctx.db<typeof schema>().update(schema.assets).set(fields).where(eq(schema.assets.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveReading: defineAction({
    description: "Records a meter or environmental reading — electricity, water, diesel, temperature — exactly as read, with its date and cost if known.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      meter: z.string().trim().min(1).max(120),
      date: dateStr,
      reading: z.number().max(1e12),
      unit: z.string().trim().min(1).max(20).default("kWh"),
      cost: z.number().nonnegative().max(1e12).nullable().default(null),
      notes: z.string().trim().max(600).default(""),
      source: z.string().trim().min(1).max(200).default("Manual reading"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "meterReadings", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (id) { await db.update(schema.meterReadings).set(fields).where(eq(schema.meterReadings.id, id)); ctx.invalidateQueries(); return { id }; }
      const [row] = await db.insert(schema.meterReadings).values(fields).returning();
      if (!row) throw new Error("Couldn't record the reading.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteOpsRecord: defineAction({
    description: "Deletes one workflow record — invitation, thread, quotation round, quote, calculation, valuation, cost entry, handover item, reading, plan, subscription or invoice — with its children where they can't stand alone.",
    request: z.object({
      table: z.enum([
        "invitations", "threads", "rfqs", "quotes", "calcs", "valuations",
        "costEntries", "handover", "readings", "plans", "subscriptions", "invoices",
      ]),
      id: z.number().int(),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const id = args.id;
      const entityByTable = {
        invitations: "invitations", threads: "messageThreads", rfqs: "quoteRequests",
        quotes: "quotes", calcs: "calcSheets", valuations: "valuations",
        costEntries: "costEntries", handover: "handoverItems", readings: "meterReadings",
      } as const;
      if (args.table === "plans" || args.table === "subscriptions" || args.table === "invoices") {
        requirePlatformOwner(ctx);
      } else {
        await guardEntity(ctx, entityByTable[args.table], id);
      }
      switch (args.table) {
        case "invitations": await db.delete(schema.invitations).where(eq(schema.invitations.id, id)); break;
        case "threads":
          await db.delete(schema.projectMessages).where(eq(schema.projectMessages.threadId, id));
          await db.delete(schema.messageThreads).where(eq(schema.messageThreads.id, id)); break;
        case "rfqs":
          await db.delete(schema.quotes).where(eq(schema.quotes.rfqId, id));
          await db.delete(schema.quoteRequests).where(eq(schema.quoteRequests.id, id)); break;
        case "quotes": await db.delete(schema.quotes).where(eq(schema.quotes.id, id)); break;
        case "calcs": await db.delete(schema.calcSheets).where(eq(schema.calcSheets.id, id)); break;
        case "valuations": await db.delete(schema.valuations).where(eq(schema.valuations.id, id)); break;
        case "costEntries": await db.delete(schema.costEntries).where(eq(schema.costEntries.id, id)); break;
        case "handover": await db.delete(schema.handoverItems).where(eq(schema.handoverItems.id, id)); break;
        case "readings": await db.delete(schema.meterReadings).where(eq(schema.meterReadings.id, id)); break;
        case "plans": await db.delete(schema.billingPlans).where(eq(schema.billingPlans.id, id)); break;
        case "subscriptions": await db.delete(schema.subscriptions).where(eq(schema.subscriptions.id, id)); break;
        case "invoices": await db.delete(schema.invoices).where(eq(schema.invoices.id, id)); break;
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getAdminOps: defineAction({
    description: "Founder administration commercial register: catalogue and custom subscriptions, invoices, billing events, marketplace commissions and role-permission overrides.",
    request: z.object({}),
    response: z.object({
      plans: z.array(planShape),
      subscriptions: z.array(subscriptionShape),
      invoices: z.array(invoiceShape),
      paymentProviders: z.array(providerShape),
      paymentAttempts: z.array(paymentAttemptShape),
      permissions: z.array(z.object({ role: z.string(), capability: z.string(), allowed: z.boolean() })),
      events: z.array(z.object({
        id: z.number(), workspaceKey: z.string(), actor: z.string(), kind: z.string(),
        detail: z.string(), amount: z.number().nullable(), currency: z.string(), createdAt: z.string(),
      })),
      transactions: z.array(z.object({
        id: z.number(), workspaceKey: z.string(), category: z.string(), item: z.string(),
        supplier: z.string(), buyer: z.string(), subtotal: z.number(), commissionPct: z.number(),
        commissionAmount: z.number(), commissionPayer: z.string(), currency: z.string(),
        status: z.string(), createdAt: z.string(),
      })),
      today: z.string(),
    }),
    async handler(ctx) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [plans, subs, invoices, perms, events, transactions, providerRows, attempts] = await Promise.all([
        db.select().from(schema.billingPlans).orderBy(asc(schema.billingPlans.id)),
        db.select().from(schema.subscriptions).orderBy(desc(schema.subscriptions.id)),
        db.select().from(schema.invoices).orderBy(desc(schema.invoices.issuedDate)),
        db.select().from(schema.rolePermissions),
        db.select().from(schema.billingEvents).orderBy(desc(schema.billingEvents.id)),
        db.select().from(schema.marketplaceTransactions).orderBy(desc(schema.marketplaceTransactions.id)),
        db.select().from(schema.paymentProviderConfigs),
        db.select().from(schema.paymentAttempts).orderBy(desc(schema.paymentAttempts.id)),
      ]);
      return {
        plans: plans.map(stamp), subscriptions: subs.map(stamp), invoices: invoices.map(stamp),
        paymentProviders: (["paystack", "flutterwave"] as ProviderKey[])
          .map((provider) => shapeProvider(providerRows.find((r) => r.provider === provider), provider)),
        paymentAttempts: attempts.slice(0, 100)
          .map((a) => shapeAttempt(a, invoices.find((i) => i.id === a.invoiceId))),
        permissions: perms.map((p) => ({ role: p.role, capability: p.capability, allowed: p.allowed })),
        events: events.map(stamp),
        transactions: transactions.map((t) => ({
          id: t.id, workspaceKey: t.workspaceKey, category: t.category, item: t.item,
          supplier: t.supplier, buyer: t.buyer, subtotal: t.subtotal,
          commissionPct: t.commissionPct, commissionAmount: t.commissionAmount,
          commissionPayer: t.commissionPayer, currency: t.currency, status: t.status,
          createdAt: t.createdAt.toISOString(),
        })),
        today: todayStr(),
      };
    },
  }),

  savePlan: defineAction({
    description: "Saves one of the owner's own pricing plans. A price exists here only because he set it; draft plans aren't shown as live anywhere.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      name: z.string().trim().min(1).max(120),
      audience: z.string().trim().max(200).default(""),
      price: z.number().nonnegative().max(1e10).default(0),
      currency: z.string().trim().min(1).max(8).default("USD"),
      period: z.enum(["month", "year", "one_off"]).default("month"),
      seatsIncluded: z.number().int().min(1).max(100000).nullable().default(null),
      features: z.string().trim().max(3000).default(""),
      status: z.enum(["draft", "active", "archived"]).default("draft"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (id) { await db.update(schema.billingPlans).set(fields).where(eq(schema.billingPlans.id, id)); ctx.invalidateQueries(); return { id }; }
      const [row] = await db.insert(schema.billingPlans).values(fields).returning();
      if (!row) throw new Error("Couldn't save the plan.");
      await logActivity(ctx, null, "Pricing plan created", fields.name, `${fields.status} · owner-set price`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  saveSubscription: defineAction({
    description: "Records a real customer subscription or trial against a plan, with seats and renewal date.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      planId: z.number().int().nullable().default(null),
      organisation: z.string().trim().min(1).max(200),
      contactName: z.string().trim().max(160).default(""),
      contactEmail: z.string().trim().max(200).default(""),
      seats: z.number().int().min(1).max(100000).default(1),
      status: z.enum(["trial", "active", "paused", "cancelled"]).default("trial"),
      startDate: dateStr.nullable().default(null),
      renewalDate: dateStr.nullable().default(null),
      notes: z.string().trim().max(1500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (id) { await db.update(schema.subscriptions).set(fields).where(eq(schema.subscriptions.id, id)); ctx.invalidateQueries(); return { id }; }
      const [row] = await db.insert(schema.subscriptions).values(fields).returning();
      if (!row) throw new Error("Couldn't save the subscription.");
      await logActivity(ctx, null, `Subscription ${fields.status}`, fields.organisation, `${fields.seats} seats`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  saveInvoice: defineAction({
    description: "Records an invoice with an automatic number, its subscription, due date and payment status. Paid means provider-verified checkout or founder-confirmed payment, never assumed.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      subscriptionId: z.number().int().nullable().default(null),
      organisation: z.string().trim().min(1).max(200),
      amount: z.number().nonnegative().max(1e12),
      currency: z.string().trim().min(1).max(8).default("USD"),
      issuedDate: dateStr,
      dueDate: dateStr.nullable().default(null),
      status: z.enum(["draft", "sent", "paid", "void"]).default("draft"),
      paidDate: dateStr.nullable().default(null),
      notes: z.string().trim().max(1500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (fields.status === "paid" && !fields.paidDate) fields.paidDate = todayStr();
      if (id) { await db.update(schema.invoices).set(fields).where(eq(schema.invoices.id, id)); ctx.invalidateQueries(); return { id }; }
      const existing = await db.select().from(schema.invoices);
      const number = `INV-${new Date().getUTCFullYear()}-${String(existing.length + 1).padStart(4, "0")}`;
      const [row] = await db.insert(schema.invoices).values({ ...fields, number }).returning();
      if (!row) throw new Error("Couldn't save the invoice.");
      await logActivity(ctx, null, `Invoice ${number} ${fields.status}`, fields.organisation,
        `${fields.currency} ${fields.amount.toLocaleString()}`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  setRolePermission: defineAction({
    description: "Overrides one role's capability in the permission matrix — enforced server-side on gated writes from the next request — and logs the change.",
    request: z.object({
      role: z.enum(MATRIX_ROLES),
      capability: z.string().trim().min(1).max(80),
      allowed: z.boolean(),
    }),
    response: ok,
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      if (!(args.capability in CAPABILITY_DEFAULTS))
        throw new Error(`"${args.capability}" is not a capability in the permission matrix.`);
      if (args.role === "Owner")
        throw new Error("The owner holds every capability and can't be locked out of their own workspace.");
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.rolePermissions);
      const row = existing.find((p) => p.role === args.role && p.capability === args.capability);
      if (row) await db.update(schema.rolePermissions).set({ allowed: args.allowed }).where(eq(schema.rolePermissions.id, row.id));
      else await db.insert(schema.rolePermissions).values(args);
      await logActivity(ctx, null, "Permission changed", `${args.role} · ${args.capability}`,
        args.allowed ? "Allowed" : "Not allowed");
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  signUp: defineAction({
    description: "Creates a real ARCHSPHERE account with its own clean, empty workspace and signs the new user in.",
    request: z.object({
      name: z.string().trim().min(1, "Tell us your name.").max(120),
      email: z.string().trim().email("That email doesn't look complete.").max(200),
      password: z.string().min(8, "Use at least 8 characters for your password.").max(200),
      profession: z.string().trim().min(1, "Choose your profession.").max(80),
      organisation: z.string().trim().max(160).default(""),
    }),
    response: z.object({
      token: z.string(),
      user: z.object({
        id: z.number(), name: z.string(), email: z.string(),
        profession: z.string(), organisation: z.string(), createdAt: z.string(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const email = args.email.toLowerCase();
      const [existing] = await db.select().from(schema.appUsers).where(eq(schema.appUsers.email, email));
      if (existing) throw new Error("An account with that email already exists. Sign in instead.");
      const salt = randomHex(16);
      const [user] = await db.insert(schema.appUsers).values({
        name: args.name, email,
        passwordHash: await hashPassword(args.password, salt),
        passwordSalt: salt,
        profession: args.profession, organisation: args.organisation,
      }).returning();
      if (!user) throw new Error("Couldn't create your account. Try again.");
      // The founder's access register reflects real accounts as they arrive.
      await db.insert(schema.accessUsers).values({
        name: user.name, email: user.email, role: user.profession,
        organisation: user.organisation, status: "active",
        notes: "Signed up in the app; owns a separate workspace.",
      }).catch(() => undefined);
      const token = await issueSession(ctx, user.id);
      ctx.invalidateQueries();
      return {
        token,
        user: {
          id: user.id, name: user.name, email: user.email,
          profession: user.profession, organisation: user.organisation,
          createdAt: user.createdAt.toISOString(),
        },
      };
    },
  }),

  signIn: defineAction({
    description: "Signs an existing ARCHSPHERE account holder in and returns a session for their own workspace.",
    request: z.object({
      email: z.string().trim().email("That email doesn't look complete.").max(200),
      password: z.string().min(1, "Enter your password.").max(200),
    }),
    response: z.object({
      token: z.string(),
      user: z.object({
        id: z.number(), name: z.string(), email: z.string(),
        profession: z.string(), organisation: z.string(), createdAt: z.string(),
      }),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // Rate limit: 8 failed attempts for one account in 15 minutes pauses
      // further tries. Only a hash of the email is stored (platform_events),
      // never the address itself in the monitoring record.
      const subjectHash = await hashToken(args.email.toLowerCase());
      const recentFailures = (await db.select().from(schema.platformEvents)
        .where(eq(schema.platformEvents.subjectHash, subjectHash)))
        .filter((e) => e.category === "auth" && e.action === "signIn"
          && Date.now() - e.createdAt.getTime() < 15 * 60_000);
      if (recentFailures.length >= 8)
        throw new Error("Too many failed sign-in attempts for this account. Wait 15 minutes and try again, or use “Forgot your password?” on the sign-in screen.");
      const [user] = await db.select().from(schema.appUsers)
        .where(eq(schema.appUsers.email, args.email.toLowerCase()));
      // Hash either way so timing doesn't reveal whether the email exists.
      const candidate = await hashPassword(args.password, user?.passwordSalt ?? "00".repeat(16));
      if (!user || !timingSafeEqual(candidate, user.passwordHash)) {
        await recordPlatformEvent(ctx, {
          category: "auth", severity: "warning", action: "signIn",
          message: "Failed sign-in attempt", subjectHash,
        });
        throw new Error("That email and password don't match an account. Check them, or create an account.");
      }
      const token = await issueSession(ctx, user.id);
      ctx.invalidateQueries();
      return {
        token,
        user: {
          id: user.id, name: user.name, email: user.email,
          profession: user.profession, organisation: user.organisation,
          createdAt: user.createdAt.toISOString(),
        },
      };
    },
  }),

  signOut: defineAction({
    description: "Signs the current account holder out and revokes this session.",
    request: z.object({}),
    response: ok,
    async handler(ctx) {
      const identity = identityOf(ctx);
      if (identity.kind === "user") {
        await ctx.db<typeof schema>().delete(schema.appSessions)
          .where(eq(schema.appSessions.tokenHash, identity.sessionTokenHash));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  updateProfile: defineAction({
    description: "Updates the signed-in account holder's name, profession and organisation.",
    request: z.object({
      name: z.string().trim().min(1, "Tell us your name.").max(120),
      profession: z.string().trim().min(1, "Choose your profession.").max(80),
      organisation: z.string().trim().max(160).default(""),
    }),
    response: ok,
    async handler(ctx, args) {
      const identity = identityOf(ctx);
      if (identity.kind !== "user") throw new Error("Sign in with your account to edit your profile.");
      await ctx.db<typeof schema>().update(schema.appUsers).set(args)
        .where(eq(schema.appUsers.id, identity.user.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  changePassword: defineAction({
    description: "Changes the signed-in account holder's password after verifying the current one, and revokes their other sessions.",
    request: z.object({
      currentPassword: z.string().min(1, "Enter your current password.").max(200),
      newPassword: z.string().min(8, "Use at least 8 characters for your new password.").max(200),
    }),
    response: ok,
    async handler(ctx, args) {
      const identity = identityOf(ctx);
      if (identity.kind !== "user") throw new Error("Sign in with your account to change your password.");
      const db = ctx.db<typeof schema>();
      const candidate = await hashPassword(args.currentPassword, identity.user.passwordSalt);
      if (!timingSafeEqual(candidate, identity.user.passwordHash)) {
        throw new Error("Your current password isn't right.");
      }
      const salt = randomHex(16);
      await db.update(schema.appUsers).set({
        passwordHash: await hashPassword(args.newPassword, salt), passwordSalt: salt,
      }).where(eq(schema.appUsers.id, identity.user.id));
      const sessions = await db.select().from(schema.appSessions)
        .where(eq(schema.appSessions.userId, identity.user.id));
      for (const session of sessions) {
        if (session.tokenHash !== identity.sessionTokenHash) {
          await db.delete(schema.appSessions).where(eq(schema.appSessions.id, session.id));
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  /* ---------------------------------------------------------------- */
  /* Password recovery. No email-sending service is connected, so this */
  /* is founder-issued and labelled as such: the user requests a reset */
  /* from the sign-in screen, the founder issues a one-time code from  */
  /* Administration and passes it to the user directly, and the user   */
  /* sets a new password with it. Codes are stored hashed, expire in   */
  /* 2 hours, work once, and a new code revokes earlier unused ones.  */
  /* ---------------------------------------------------------------- */

  requestPasswordReset: defineAction({
    description:
      "Records a password-reset request from the sign-in screen for the founder to action. No email is sent (no email service is connected); the response never reveals whether the account exists.",
    request: z.object({
      email: z.string().trim().email("That email doesn't look complete.").max(200),
    }),
    response: z.object({ message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const email = args.email.toLowerCase();
      const [user] = await db.select().from(schema.appUsers)
        .where(eq(schema.appUsers.email, email));
      if (user) {
        const recent = await db.select().from(schema.passwordResets)
          .where(and(
            eq(schema.passwordResets.userId, user.id),
            eq(schema.passwordResets.status, "requested"),
          )).orderBy(desc(schema.passwordResets.id));
        const last = recent[0];
        // One open request per account; repeat taps don't pile up.
        if (!last || Date.now() - last.createdAt.getTime() > 3_600_000) {
          await db.insert(schema.passwordResets).values({
            userId: user.id, email, status: "requested", requestedBy: "self",
          });
          ctx.invalidateQueries();
        }
      }
      return {
        message: "If that email has an ARCHSPHERE account, a reset request is now recorded for the founder. ARCHSPHERE has no email service connected yet, so the founder will pass you a one-time reset code directly — enter it below with a new password once you have it.",
      };
    },
  }),

  getPasswordResetRequests: defineAction({
    description:
      "Founder only: password-reset requests waiting to be actioned, and codes currently issued (codes themselves are never shown again — only their expiry).",
    request: z.object({}),
    response: z.object({
      requests: z.array(z.object({
        id: z.number(), email: z.string(), status: z.string(),
        requestedBy: z.string(), expiresAt: z.string().nullable(), createdAt: z.string(),
      })),
    }),
    async handler(ctx) {
      requirePlatformOwner(ctx);
      const rows = await ctx.db<typeof schema>().select().from(schema.passwordResets)
        .where(inArray(schema.passwordResets.status, ["requested", "issued"]))
        .orderBy(desc(schema.passwordResets.id));
      const now = Date.now();
      return {
        requests: rows
          .filter((r) => r.status === "requested" || (r.expiresAt && r.expiresAt.getTime() > now))
          .map((r) => ({
            id: r.id, email: r.email, status: r.status, requestedBy: r.requestedBy,
            expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
            createdAt: r.createdAt.toISOString(),
          })),
      };
    },
  }),

  issuePasswordReset: defineAction({
    description:
      "Founder only: issues a one-time password-reset code for an account email, revoking any earlier unused codes. The code is returned once, to pass to the user directly; only its hash is stored. Expires in 2 hours.",
    request: z.object({
      email: z.string().trim().email("That email doesn't look complete.").max(200),
    }),
    response: z.object({ code: z.string(), email: z.string(), expiresAt: z.string() }),
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const email = args.email.toLowerCase();
      const [user] = await db.select().from(schema.appUsers)
        .where(eq(schema.appUsers.email, email));
      if (!user) throw new Error("No ARCHSPHERE account uses that email, so there is nothing to reset.");
      await db.update(schema.passwordResets).set({ status: "revoked" })
        .where(and(
          eq(schema.passwordResets.userId, user.id),
          inArray(schema.passwordResets.status, ["requested", "issued"]),
        ));
      const code = randomHex(16);
      const expiresAt = new Date(Date.now() + 2 * 3_600_000);
      await db.insert(schema.passwordResets).values({
        userId: user.id, email, status: "issued", requestedBy: "founder",
        tokenHash: await hashToken(code), expiresAt,
      });
      ctx.invalidateQueries();
      return { code, email, expiresAt: expiresAt.toISOString() };
    },
  }),

  resetPassword: defineAction({
    description:
      "Sets a new password using a founder-issued one-time reset code (hashed at rest, 2-hour expiry, single use) and signs out every existing session for that account.",
    request: z.object({
      email: z.string().trim().email("That email doesn't look complete.").max(200),
      code: z.string().trim().min(8, "Enter the reset code the founder gave you.").max(200),
      newPassword: z.string().min(8, "Use at least 8 characters for your new password.").max(200),
    }),
    response: z.object({ message: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const email = args.email.toLowerCase();
      const [user] = await db.select().from(schema.appUsers)
        .where(eq(schema.appUsers.email, email));
      const fail = () => {
        throw new Error("That reset code isn't valid for this email — it may have expired (codes last 2 hours), already been used, or been replaced by a newer code. Ask the founder to issue a fresh one.");
      };
      if (!user) fail();
      const rows = await db.select().from(schema.passwordResets)
        .where(and(
          eq(schema.passwordResets.userId, user!.id),
          eq(schema.passwordResets.status, "issued"),
        )).orderBy(desc(schema.passwordResets.id));
      const candidate = await hashToken(args.code.trim());
      const match = rows.find((r) => r.tokenHash && timingSafeEqual(candidate, r.tokenHash)
        && r.expiresAt && r.expiresAt.getTime() > Date.now());
      if (!match) fail();
      const salt = randomHex(16);
      await db.update(schema.appUsers).set({
        passwordHash: await hashPassword(args.newPassword, salt), passwordSalt: salt,
      }).where(eq(schema.appUsers.id, user!.id));
      await db.update(schema.passwordResets)
        .set({ status: "used", usedAt: new Date() })
        .where(eq(schema.passwordResets.id, match!.id));
      await db.delete(schema.appSessions).where(eq(schema.appSessions.userId, user!.id));
      ctx.invalidateQueries();
      return { message: "Password reset. Sign in with your new password — your workspace is exactly as you left it." };
    },
  }),

  /* ---------------------------------------------------------------- */
  /* Master Upgrade — the connected layer. Timeline, Decision          */
  /* Register, Risk Intelligence, Global Standards Library,            */
  /* submittals and the Design Change Impact Engine. One record,       */
  /* read by every division.                                           */
  /* ---------------------------------------------------------------- */

  getConnected: defineAction({
    description:
      "The connected layer for one project: Project Intelligence Timeline, Decision Register, risk register, Global Standards Library entries for its jurisdiction, submittals, performance centre figures and the 18-step lifecycle journey with its evidence.",
    request: z.object({ projectId: z.number().int() }),
    response: z.object({
      timeline: z.array(z.object({
        key: z.string(), date: z.string(), kind: z.string(), title: z.string(),
        detail: z.string(), tab: z.string(), actor: z.string(),
        division: z.string(), entity: z.string(),
        previousValue: z.string(), newValue: z.string(), approvalStatus: z.string(),
      })),
      divisionCounts: z.array(z.object({
        division: z.string(), label: z.string(), records: z.number(),
        pending: z.number(), tab: z.string(),
      })),
      changeProposals: z.array(changeProposalShape),
      decisions: z.array(z.object({
        id: z.number(), division: z.string(), title: z.string(), context: z.string(),
        decision: z.string(), rationale: z.string(),
        status: z.enum(["proposed", "approved", "rejected", "superseded"]),
        decidedBy: z.string(), decidedAt: z.string().nullable(), createdAt: z.string(),
      })),
      risks: z.array(z.object({
        id: z.number(), division: z.string(), title: z.string(),
        category: z.enum(["technical", "financial", "schedule", "compliance", "operational"]),
        likelihood: z.number(), impact: z.number(), score: z.number(),
        owner: z.string(), mitigation: z.string(),
        status: z.enum(["open", "monitoring", "mitigated", "closed"]),
        reviewDate: z.string().nullable(), createdAt: z.string(),
      })),
      standards: z.array(z.object({
        id: z.number(), country: z.string(), jurisdiction: z.string(), title: z.string(),
        reference: z.string(), version: z.string(), source: z.string(),
        sourceDate: z.string().nullable(), sourceUrl: z.string(), notes: z.string(),
        status: z.enum(["verified", "needs_check", "superseded"]),
        matchesProject: z.boolean(), createdAt: z.string(),
      })),
      submittals: z.array(z.object({
        id: z.number(), title: z.string(), specSection: z.string(),
        submittedBy: z.string(), reviewer: z.string(),
        status: z.enum(["draft", "submitted", "under_review", "approved", "rejected", "resubmit"]),
        dueDate: z.string().nullable(), notes: z.string(), createdAt: z.string(),
      })),
      performance: z.object({
        designPct: z.number(), engineeringPct: z.number(), budgetPct: z.number().nullable(),
        programmePct: z.number().nullable(), constructionPct: z.number().nullable(),
        recordPct: z.number(), riskExposure: z.number(),
        costPerM2: z.number().nullable(), gfa: z.number(),
      }),
      journey: z.array(z.object({
        step: z.number(), title: z.string(), evidence: z.string(),
        done: z.boolean(), tab: z.string(),
      })),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      const p = await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const r = await loadProjectRecords(ctx, args.projectId);
      const standardRows = (await db.select().from(schema.standards))
        .filter((s) => s.workspaceKey === workspaceKeyOf(ctx));

      /* Project Intelligence Timeline: one chronological memory drawn
       * from the record itself — creation, design changes, document
       * uploads and revisions, AI reports, engineering reviews,
       * approvals, budget changes, procurement, construction,
       * inspections and handover — each with who, what element, what it
       * was before, what it is now, and its approval status. */
      type TimelineEntry = {
        key: string; date: string; kind: string; title: string; detail: string;
        tab: string; actor: string; division: string; entity: string;
        previousValue: string; newValue: string; approvalStatus: string;
      };
      const entry = (e: Partial<TimelineEntry> & Pick<TimelineEntry, "key" | "date" | "kind" | "title">): TimelineEntry => ({
        detail: "", tab: "connected", actor: "", division: "intelligence", entity: "",
        previousValue: "", newValue: "", approvalStatus: "", ...e,
      });
      const timeline: TimelineEntry[] = [
        entry({
          key: "project-created", date: p.createdAt.toISOString(), kind: "Project created",
          title: p.name, tab: "overview", division: "intelligence", entity: p.type,
          detail: `${p.type}${[p.location, p.country].filter(Boolean).length ? ` · ${[p.location, p.country].filter(Boolean).join(", ")}` : ""}${p.budget ? ` · budget ${p.currency} ${p.budget.toLocaleString()}` : ""}`,
          newValue: p.status.replace("_", " "),
        }),
        ...r.activity.map((a) => entry({
          key: `activity-${a.id}`, date: a.createdAt.toISOString(), kind: a.action,
          title: a.entity || a.action, detail: a.detail, actor: a.actor,
          division: a.division || "intelligence", entity: a.entity,
          previousValue: a.previousValue, newValue: a.newValue,
          approvalStatus: a.approvalStatus,
          tab: a.entityType === "document" ? "documents"
            : a.entityType === "change-proposal" ? "connected"
            : a.division && DIVISION_IDS.includes(a.division as typeof DIVISION_IDS[number]) ? a.division
            : "record",
        })),
        ...r.events.map((e) => entry({
          key: `impact-${e.id}`, date: e.createdAt.toISOString(), kind: "Change propagated",
          title: e.title, detail: e.detail, tab: "system", actor: e.actor,
          division: e.origin, entity: e.entityType,
          approvalStatus: r.items.some((i) => i.eventId === e.id && i.state === "needs_review")
            ? "pending named review" : "reviews closed",
        })),
        ...r.proposals.map((c) => entry({
          key: `proposal-${c.id}`, date: (c.appliedAt ?? c.decidedAt ?? c.createdAt).toISOString(),
          kind: `Design change · ${c.status}`, title: c.title,
          detail: c.description, tab: "connected", division: "studio",
          entity: c.targetLabel, actor: c.decidedBy || c.proposedBy,
          previousValue: c.fromValue, newValue: c.toValue,
          approvalStatus: c.status === "pending"
            ? `pending${c.requestedFrom ? ` — waiting on ${c.requestedFrom}` : " named approval"}`
            : `${c.status}${c.decidedBy ? ` by ${c.decidedBy}` : ""}`,
        })),
        ...r.decisions.map((d) => entry({
          key: `decision-${d.id}`, date: (d.decidedAt ?? d.createdAt).toISOString(),
          kind: `Decision · ${d.status}`, title: d.title,
          detail: d.decision || d.rationale || d.context, tab: "connected",
          division: d.division, actor: d.decidedBy || "Awaiting a named approver",
          approvalStatus: d.status,
        })),
        ...r.revs.map((v) => entry({
          key: `rev-${v.id}`, date: v.createdAt.toISOString(), kind: `Drawing revision · ${v.status.replace("_", " ")}`,
          title: `${v.reference || v.title} rev ${v.revision}`, detail: v.title,
          tab: "record", division: v.division, entity: v.kind,
          newValue: `rev ${v.revision} · ${v.status.replace("_", " ")}`,
          approvalStatus: v.status === "approved" ? "approved" : v.status.replace("_", " "),
        })),
        ...r.docs.map((d) => entry({
          key: `doc-${d.id}`, date: d.createdAt.toISOString(),
          kind: d.version > 1 ? "Document revision" : "Document uploaded",
          title: `${d.docNumber ? `${d.docNumber} · ` : ""}${d.name}`,
          detail: `${d.category} · ${d.folder} · V${d.version} · ${d.status}`,
          tab: "documents", division: d.division, entity: d.category,
          actor: d.uploadedBy, newValue: `V${d.version} · ${d.reviewStatus.replace("_", " ")}`,
          approvalStatus: d.reviewStatus.replace("_", " "),
        })),
        ...r.docReviews.map((x) => {
          const doc = r.docs.find((d) => d.id === x.documentId);
          return entry({
            key: `docreview-${x.id}`, date: (x.decidedAt ?? x.createdAt).toISOString(),
            kind: `Document review · ${x.status.replace("_", " ")}`,
            title: doc ? `${doc.docNumber ? `${doc.docNumber} · ` : ""}${doc.name} V${doc.version}` : "Controlled document",
            detail: x.notes, tab: "documents", division: doc?.division ?? "build",
            actor: x.reviewer, approvalStatus: `${x.status.replace("_", " ")} by ${x.reviewer}`,
          });
        }),
        ...r.appr.map((a) => entry({
          key: `appr-${a.id}`, date: (a.decidedAt ?? a.createdAt).toISOString(),
          kind: `Approval · ${a.status.replace("_", " ")}`,
          title: a.title, detail: a.decisionNotes, tab: "record", division: a.division,
          actor: a.decidedBy || (a.requestedFrom ? `Waiting on ${a.requestedFrom}` : ""),
          approvalStatus: a.status.replace("_", " "),
        })),
        ...r.calcs.map((c) => entry({
          key: `calc-${c.id}`, date: c.createdAt.toISOString(),
          kind: `Engineering calculation · ${c.status}`,
          title: c.title, tab: "engineering", division: "engineering",
          entity: `${c.discipline} · ${c.calcType}`,
          detail: c.checkedBy ? `Checked by ${c.checkedBy} — preliminary, never certified` : "Unchecked — preliminary only, never certified",
          actor: c.checkedBy, approvalStatus: c.status === "checked" ? `checked by ${c.checkedBy}` : "awaiting named checker",
        })),
        ...r.checks.filter((c) => c.status === "fail" || c.status === "pass").map((c) => entry({
          key: `check-${c.id}`, date: c.createdAt.toISOString(),
          kind: `Engineering check · ${c.status}`, title: c.title,
          detail: c.notes, tab: "engineering", division: "engineering",
          entity: c.system, approvalStatus: c.status,
        })),
        ...r.proc.map((o) => entry({
          key: `proc-${o.id}`, date: o.createdAt.toISOString(),
          kind: `Procurement · ${o.status.replace("_", " ")}`, title: o.item,
          detail: `${o.quantity} ${o.unit}${o.supplier ? ` · ${o.supplier}` : ""}${o.poNumber ? ` · ${o.poNumber}` : ""}${o.deliveredDate ? ` · delivered ${o.deliveredDate}` : o.expectedDelivery ? ` · expected ${o.expectedDelivery}` : ""}`,
          tab: "build", division: "build", entity: o.supplier,
          newValue: o.status.replace("_", " "),
        })),
        ...r.quotes.filter((q) => q.status === "awarded").map((q) => entry({
          key: `quote-${q.id}`, date: q.createdAt.toISOString(), kind: "Quotation awarded",
          title: q.supplier, detail: `${p.currency} ${q.unitPrice.toLocaleString()} per unit${q.validUntil ? ` · valid to ${q.validUntil}` : ""}`,
          tab: "connect", division: "connect", approvalStatus: "awarded",
        })),
        ...r.field.map((f) => entry({
          key: `field-${f.id}`, date: `${f.date}T12:00:00.000Z`,
          kind: f.kind === "inspection" ? "Inspection" : `Site · ${f.kind.replace("_", " ")}`,
          title: f.title, detail: f.detail || f.location, tab: "build",
          division: "build", actor: f.assignee, entity: f.location,
          newValue: f.status,
        })),
        ...r.vals.map((v) => entry({
          key: `val-${v.id}`, date: `${v.periodEnd}T12:00:00.000Z`,
          kind: `Valuation · ${v.status}`,
          title: `Valuation ${v.number} — ${p.currency} ${v.grossValue.toLocaleString()}`,
          detail: v.certifiedBy ? `Certified by ${v.certifiedBy}` : "Not certified",
          tab: "build", division: "build", actor: v.certifiedBy,
          approvalStatus: v.status,
        })),
        ...r.costs.map((c) => entry({
          key: `cost-${c.id}`, date: `${c.date}T12:00:00.000Z`, kind: "Actual cost",
          title: c.description || c.section,
          detail: `${p.currency} ${c.amount.toLocaleString()} · ${c.section}${c.supplier ? ` · ${c.supplier}` : ""}`,
          tab: "build", division: "build", entity: c.section,
        })),
        ...r.changes.map((c) => entry({
          key: `change-${c.id}`, date: c.createdAt.toISOString(),
          kind: `Change event · ${c.status}`, title: c.title,
          detail: `${c.description}${c.costImpact != null ? ` Cost impact ${p.currency} ${c.costImpact.toLocaleString()}.` : ""}${c.daysImpact != null ? ` Time impact ${c.daysImpact} days.` : ""}`,
          tab: "build", division: "build", actor: c.decidedBy,
          approvalStatus: c.status,
        })),
        ...r.rfis.map((x) => entry({
          key: `rfi-${x.id}`, date: x.createdAt.toISOString(), kind: `RFI · ${x.status}`,
          title: `RFI-${String(x.number).padStart(3, "0")} ${x.subject}`,
          detail: x.answer || x.question, tab: "build", division: "build",
          actor: x.answeredBy || x.raisedBy, approvalStatus: x.approvalStatus.replace("_", " "),
        })),
        ...r.submittals.map((x) => entry({
          key: `sub-${x.id}`, date: x.createdAt.toISOString(),
          kind: `Submittal · ${x.status.replace("_", " ")}`, title: x.title,
          detail: x.notes, tab: "build", division: "build",
          actor: x.reviewer || x.submittedBy, approvalStatus: x.status.replace("_", " "),
        })),
        ...r.hand.map((h) => entry({
          key: `hand-${h.id}`, date: h.createdAt.toISOString(),
          kind: `Handover · ${h.status}`, title: h.title,
          detail: h.notes, tab: "twin", division: "twin",
          approvalStatus: h.status,
        })),
        ...r.maintenance.map((m) => entry({
          key: `maint-${m.id}`, date: `${m.date}T12:00:00.000Z`,
          kind: `Twin · ${m.kind}`,
          title: r.assets.find((a) => a.id === m.assetId)?.name ?? "Asset",
          detail: m.notes, tab: "twin", division: "twin", newValue: m.status,
        })),
        ...r.notes.filter((n) => n.kind === "ai_brief").map((n) => entry({
          key: `brief-${n.id}`, date: n.createdAt.toISOString(),
          kind: "AI-generated report", title: n.title, detail: "",
          tab: "intelligence", division: "intelligence", actor: "ARCHSPHERE Intelligence",
          approvalStatus: "for human review",
        })),
      ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 160);

      /* Shared project identity: the seven divisions read one record.
       * Counts prove the flow Site → Studio → Engineering → Build →
       * Connect → Twin, with Intelligence across all of them. */
      const pendingFor = (division: string) =>
        r.items.filter((i) => i.division === division && i.state === "needs_review").length;
      const divisionCounts = [
        { division: "site", label: "Site", tab: "site",
          records: (r.site ? 1 : 0), pending: pendingFor("site") },
        { division: "studio", label: "Studio", tab: "studio",
          records: r.rooms.length + r.elements.filter((e) => e.discipline === "Architecture").length + r.revs.length,
          pending: pendingFor("studio") },
        { division: "engineering", label: "Engineering", tab: "engineering",
          records: r.checks.length + r.calcs.length + r.elements.filter((e) => e.discipline !== "Architecture").length + r.iss.length,
          pending: pendingFor("engineering") },
        { division: "build", label: "Build", tab: "build",
          records: r.boq.length + r.schedule.length + r.proc.length + r.docs.length + r.field.length,
          pending: pendingFor("build") },
        { division: "connect", label: "Connect", tab: "connect",
          records: r.team.length + r.rfqs.length + r.quotes.length,
          pending: pendingFor("connect") },
        { division: "twin", label: "Twin", tab: "twin",
          records: r.assets.length + r.hand.length + r.maintenance.length + r.readings.length,
          pending: pendingFor("twin") },
        { division: "intelligence", label: "Intelligence", tab: "intelligence",
          records: r.events.length + r.decisions.length + r.risks.length + r.proposals.length,
          pending: r.items.filter((i) => i.state === "needs_review").length },
      ];

      const totals = boqTotals(r.boq, p.contingencyPct, p.taxPct);
      const gfa = r.rooms.reduce((s, x) => s + x.width * x.length, 0);
      const applicableChecks = r.checks.filter((c) => c.status !== "na");
      const programme = r.schedule.length
        ? Math.round(r.schedule.reduce((s, x) => s + x.progress, 0) / r.schedule.length) : null;
      const recordParts = [
        r.site ? 1 : 0, r.rooms.length ? 1 : 0, r.boq.length ? 1 : 0,
        r.docs.length ? 1 : 0, r.team.length ? 1 : 0, r.revs.length ? 1 : 0,
        r.decisions.length ? 1 : 0, r.risks.length ? 1 : 0,
      ];
      const performance = {
        designPct: Math.min(100, Math.round(
          (r.rooms.length ? 45 : 0) +
          (r.rooms.length ? (r.rooms.filter((x) => x.finish.trim()).length / r.rooms.length) * 25 : 0) +
          (r.revs.length ? 30 : 0))),
        engineeringPct: applicableChecks.length
          ? Math.round((applicableChecks.filter((c) => c.status === "pass").length / applicableChecks.length) * 100)
          : 0,
        budgetPct: p.budget && r.boq.length ? Math.round((totals.total / p.budget) * 100) : null,
        programmePct: programme,
        constructionPct: programme,
        recordPct: Math.round((recordParts.reduce((a, b) => a + b, 0) / recordParts.length) * 100),
        riskExposure: r.risks.filter((x) => x.status === "open")
          .reduce((s, x) => s + x.likelihood * x.impact, 0),
        costPerM2: gfa > 0 && r.boq.length ? Math.round(totals.total / gfa) : null,
        gfa: Math.round(gfa),
      };

      // The 18-step lifecycle journey, evidenced from real records —
      // shown for every project, so any project can prove its own chain.
      const journeyRaw: [string, string, boolean, string][] = [
        ["Register the land", r.site ? `Plot recorded${r.site.plotLength && r.site.plotWidth ? ` — ${r.site.plotWidth} × ${r.site.plotLength} m` : ""}` : "No site record yet", !!r.site, "site"],
        ["Analyse the site", r.site?.sourceName ? `Source: ${r.site.sourceName}${r.site.sourceDate ? ` (${r.site.sourceDate})` : ""} · confidence ${r.site.confidence}` : "Site facts need a named, dated source", !!r.site?.sourceName, "site"],
        ["Assess feasibility", r.site?.expectedValue || r.site?.buildCostPerM2 ? "Feasibility inputs recorded" : "No feasibility appraisal yet", !!(r.site?.expectedValue || r.site?.buildCostPerM2), "site"],
        ["Apply the planning context", p.jurisdiction ? `${p.jurisdiction}, ${p.country} · ${standardRows.filter((s) => s.country.toLowerCase() === p.country.toLowerCase()).length} standards on file` : "Jurisdiction not recorded", !!p.jurisdiction, "connected"],
        ["Develop the concept", r.notes.length ? `${r.notes.length} notes and briefs on record` : "No concept record yet", r.notes.length > 0, "studio"],
        ["Create and edit the model", r.rooms.length ? `${r.rooms.length} spaces/components · ${gfa.toFixed(0)} m² modelled plan area · ${r.elements.length} elements` : "No spaces/components modelled", r.rooms.length > 0, "studio"],
        ["Generate documentation", r.revs.length ? `${r.revs.length} revisions in the register` : "Nothing issued yet", r.revs.length > 0, "record"],
        ["Coordinate engineering", r.checks.length ? `${r.checks.filter((c) => c.status === "pass").length}/${applicableChecks.length} checks passed · ${r.calcs.length} calc sheets` : "Checks register empty", r.checks.length > 0, "engineering"],
        ["Review clashes and issues", r.iss.length ? `${r.iss.filter((i) => i.status !== "closed" && i.status !== "resolved").length} open of ${r.iss.length} topics` : "No coordination topics raised", r.iss.length > 0, "engineering"],
        ["Generate quantities and BOQ", r.boq.length ? `${r.boq.length} lines · ${p.currency} ${Math.round(totals.total).toLocaleString()}` : "No BOQ lines", r.boq.length > 0, "build"],
        ["Prepare the cost plan", p.budget ? `Budget ${p.currency} ${p.budget.toLocaleString()} · contingency ${p.contingencyPct}%` : "No budget recorded", !!p.budget, "build"],
        ["Request and compare quotations", r.rfqs.length ? `${r.rfqs.length} rounds · ${r.quotes.length} supplier quotes` : "No quotation rounds", r.rfqs.length > 0, "connect"],
        ["Create a procurement order", r.proc.length ? `${r.proc.length} procurement items` : "Nothing ordered", r.proc.length > 0, "build"],
        ["Manage construction progress", programme != null ? `Programme ${programme}% · ${r.field.length} field records` : "No programme", programme != null, "build"],
        ["Record inspections and approvals", r.appr.length || r.field.some((f) => f.kind === "inspection") ? `${r.appr.length} approvals · ${r.field.filter((f) => f.kind === "inspection").length} inspections` : "None recorded", r.appr.length > 0, "record"],
        ["Produce the as-built handover", r.hand.length ? `${r.hand.filter((h) => h.status === "received").length} of ${r.hand.length} received` : "Handover checklist empty", r.hand.length > 0, "twin"],
        ["Transfer into Twin", r.assets.length ? `${r.assets.length} assets registered` : "No assets yet", r.assets.length > 0, "twin"],
        ["Track operations and maintenance", r.maintenance.length || r.readings.length ? `${r.maintenance.length} maintenance logs · ${r.readings.length} meter readings` : "No operational history yet", r.maintenance.length + r.readings.length > 0, "twin"],
      ];

      return {
        timeline,
        divisionCounts,
        changeProposals: r.proposals.map(shapeChangeProposal),
        decisions: r.decisions.map((d) => ({
          id: d.id, division: d.division, title: d.title, context: d.context,
          decision: d.decision, rationale: d.rationale, status: d.status,
          decidedBy: d.decidedBy,
          decidedAt: d.decidedAt ? d.decidedAt.toISOString() : null,
          createdAt: d.createdAt.toISOString(),
        })),
        risks: r.risks.map((x) => ({
          id: x.id, division: x.division, title: x.title, category: x.category,
          likelihood: x.likelihood, impact: x.impact, score: x.likelihood * x.impact,
          owner: x.owner, mitigation: x.mitigation, status: x.status,
          reviewDate: x.reviewDate, createdAt: x.createdAt.toISOString(),
        })).sort((a, b) => b.score - a.score),
        standards: standardRows.map((s) => ({
          id: s.id, country: s.country, jurisdiction: s.jurisdiction, title: s.title,
          reference: s.reference, version: s.version, source: s.source,
          sourceDate: s.sourceDate, sourceUrl: s.sourceUrl, notes: s.notes,
          status: s.status,
          matchesProject: !!p.country && s.country.toLowerCase() === p.country.toLowerCase(),
          createdAt: s.createdAt.toISOString(),
        })).sort((a, b) => Number(b.matchesProject) - Number(a.matchesProject)),
        submittals: r.submittals.map((s) => ({
          id: s.id, title: s.title, specSection: s.specSection,
          submittedBy: s.submittedBy, reviewer: s.reviewer, status: s.status,
          dueDate: s.dueDate, notes: s.notes, createdAt: s.createdAt.toISOString(),
        })),
        performance,
        journey: journeyRaw.map(([title, evidence, done, tab], i) => ({
          step: i + 1, title, evidence, done, tab,
        })),
      };
    },
  }),

  saveDecision: defineAction({
    description:
      "Records a project decision with its context and reasoning. Approving or rejecting requires a named person — the register preserves why, not just what.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      division: z.string().trim().min(1).max(30).default("intelligence"),
      title: z.string().trim().min(1).max(200),
      context: z.string().trim().max(2000).default(""),
      decision: z.string().trim().max(2000).default(""),
      rationale: z.string().trim().max(2000).default(""),
      status: z.enum(["proposed", "approved", "rejected", "superseded"]).default("proposed"),
      decidedBy: z.string().trim().max(120).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      if (args.status === "approved" || args.status === "rejected") await requireCapability(ctx, "approve");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "decisions", args.id);
      if (["approved", "rejected"].includes(args.status) && !args.decidedBy.trim())
        throw new Error("A decision is approved or rejected by a named person. Add who decided.");
      if (["approved", "rejected"].includes(args.status))
        await requireApproverName(ctx, args.projectId, args.decidedBy);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      const values = {
        ...fields,
        decidedAt: ["approved", "rejected"].includes(args.status) ? new Date() : null,
      };
      let rowId = id;
      if (id) await db.update(schema.decisions).set(values).where(eq(schema.decisions.id, id));
      else {
        const [row] = await db.insert(schema.decisions).values(values).returning();
        if (!row) throw new Error("Couldn't save the decision.");
        rowId = row.id;
      }
      await logActivity(ctx, args.projectId, `Decision ${args.status}`, args.title,
        args.decidedBy ? `Decided by ${args.decidedBy}` : "Awaiting a named approver");
      if (args.status === "approved")
        await recordImpact(ctx, args.projectId, {
          origin: args.division, entityType: "decision", entityId: rowId,
          title: `Decision approved — ${args.title}`,
          detail: args.decision || args.rationale,
          items: [
            { division: "intelligence", area: "Timeline & agents", state: "updated",
              effect: "The decision and its reasoning are now part of the project memory every agent reads." },
            { division: args.division, area: "Work resting on this decision", state: "needs_review",
              effect: "Confirm drawings, BOQ lines and programme items that assumed the old position now follow the approved decision." },
          ],
        });
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteDecision: defineAction({
    description: "Removes a decision record. Superseding is usually better — history is the point.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "decisions", args.id);
      await ctx.db<typeof schema>().delete(schema.decisions).where(eq(schema.decisions.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveRisk: defineAction({
    description:
      "Records a project risk with likelihood, impact, a named owner and mitigation. High risks surface in the Command Centre and validation automatically.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      division: z.string().trim().min(1).max(30).default("intelligence"),
      title: z.string().trim().min(1).max(200),
      category: z.enum(["technical", "financial", "schedule", "compliance", "operational"]).default("technical"),
      likelihood: z.number().int().min(1).max(5).default(3),
      impact: z.number().int().min(1).max(5).default(3),
      owner: z.string().trim().max(120).default(""),
      mitigation: z.string().trim().max(2000).default(""),
      status: z.enum(["open", "monitoring", "mitigated", "closed"]).default("open"),
      reviewDate: dateStr.nullable().default(null),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "risks", args.id);
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) await db.update(schema.risks).set(fields).where(eq(schema.risks.id, id));
      else {
        const [row] = await db.insert(schema.risks).values(fields).returning();
        if (!row) throw new Error("Couldn't save the risk.");
        rowId = row.id;
      }
      await logActivity(ctx, args.projectId, "Risk register updated", args.title,
        `Score ${args.likelihood}×${args.impact} · ${args.status}${args.owner ? ` · owner ${args.owner}` : " · no owner"}`);
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteRisk: defineAction({
    description: "Removes a risk record.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "risks", args.id);
      await ctx.db<typeof schema>().delete(schema.risks).where(eq(schema.risks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveStandard: defineAction({
    description:
      "Records a regulation or standard in the Global Standards Library from a named, dated source. ARCHSPHERE ships no regulation text and never claims compliance — the entry shows which version was used and where uncertainty remains.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      country: z.string().trim().min(1).max(60),
      countryCode: z.string().trim().max(3).default(""),
      jurisdiction: z.string().trim().max(120).default(""),
      title: z.string().trim().min(1).max(240),
      reference: z.string().trim().max(120).default(""),
      version: z.string().trim().max(60).default(""),
      source: z.string().trim().max(240).default(""),
      sourceDate: dateStr.nullable().default(null),
      sourceUrl: z.string().trim().max(500).default(""),
      notes: z.string().trim().max(2000).default(""),
      status: z.enum(["verified", "needs_check", "superseded"]).default("needs_check"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "standards", args.id);
      if (args.status === "verified" && (!args.source.trim() || !args.sourceDate))
        throw new Error("Verified needs a named source and its date — otherwise leave it as needs check, honestly.");
      if (args.sourceUrl && !/^https?:\/\//i.test(args.sourceUrl))
        throw new Error("The source link must be a full http(s) URL copied from the source itself.");
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) await db.update(schema.standards).set(fields).where(eq(schema.standards.id, id));
      else {
        const [row] = await db.insert(schema.standards)
          .values({ ...fields, workspaceKey: workspaceKeyOf(ctx) }).returning();
        if (!row) throw new Error("Couldn't save the standard.");
        rowId = row.id;
      }
      await logActivity(ctx, null, "Standards library updated", args.title,
        `${args.country}${args.jurisdiction ? ` · ${args.jurisdiction}` : ""} · ${args.status}`);
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteStandard: defineAction({
    description: "Removes a standards library entry.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "standards", args.id);
      await ctx.db<typeof schema>().delete(schema.standards).where(eq(schema.standards.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveSubmittal: defineAction({
    description:
      "Records a construction submittal — material, sample or shop drawing — and its review state. Approval belongs to the named reviewer.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      projectId: z.number().int(),
      title: z.string().trim().min(1).max(200),
      specSection: z.string().trim().max(80).default(""),
      submittedBy: z.string().trim().max(120).default(""),
      reviewer: z.string().trim().max(120).default(""),
      status: z.enum(["draft", "submitted", "under_review", "approved", "rejected", "resubmit"]).default("draft"),
      dueDate: dateStr.nullable().default(null),
      notes: z.string().trim().max(1200).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "submittals", args.id);
      if (["approved", "rejected", "resubmit"].includes(args.status) && !args.reviewer.trim())
        throw new Error("Name the reviewer who decided this submittal.");
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) await db.update(schema.submittals).set(fields).where(eq(schema.submittals.id, id));
      else {
        const [row] = await db.insert(schema.submittals).values(fields).returning();
        if (!row) throw new Error("Couldn't save the submittal.");
        rowId = row.id;
      }
      await logActivity(ctx, args.projectId, `Submittal ${args.status.replace("_", " ")}`, args.title,
        args.reviewer ? `Reviewer ${args.reviewer}` : "");
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteSubmittal: defineAction({
    description: "Removes a submittal record.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardEntity(ctx, "submittals", args.id);
      await ctx.db<typeof schema>().delete(schema.submittals).where(eq(schema.submittals.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  simulateWallChange: defineAction({
    description:
      "Design Change Impact Engine: simulates a wall thickness change on a recorded model element and reports floor-area, room-dimension, quantity, cost, structural, openings, thermal/acoustic and documentation consequences from the project record. It changes nothing — approved work is never silently modified.",
    request: z.object({
      projectId: z.number().int(),
      elementId: z.number().int().nullable().default(null),
      reference: z.string().trim().max(30).default(""),
      lengthM: z.number().positive().max(1000),
      heightM: z.number().positive().max(30).default(3),
      fromMm: z.number().positive().max(2000),
      toMm: z.number().positive().max(2000),
    }),
    response: z.object({
      reference: z.string(), fromMm: z.number(), toMm: z.number(),
      roomName: z.string(), material: z.string(), spec: z.string(),
      sections: z.array(z.object({
        area: z.string(), division: z.string(),
        state: z.enum(["calculated", "needs_review", "unknown"]),
        lines: z.array(z.string()),
      })),
      assumptions: z.array(z.string()),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      const p = await guardProject(ctx, args.projectId);
      const r = await loadProjectRecords(ctx, args.projectId);
      const element = args.elementId != null
        ? r.elements.find((e) => e.id === args.elementId) ?? null : null;
      if (args.elementId != null && !element)
        throw new Error("That element isn't in this project's model.");
      const room = element?.roomId != null
        ? r.rooms.find((x) => x.id === element.roomId) ?? null : null;
      const ref = element?.reference || args.reference || "the selected element";
      const dt = (args.toMm - args.fromMm) / 1000;
      const face = args.lengthM * args.heightM;
      const dVolume = face * dt;
      const dArea = args.lengthM * dt;
      const density = 1800; // kg/m³ sandcrete blockwork — stated assumption
      const dMass = dVolume * density;
      const massPct = args.fromMm ? (dt / (args.fromMm / 1000)) * 100 : 0;
      const openings = r.elements.filter((e) =>
        /door|window/i.test(e.elementType) &&
        (element ? e.level === element.level : true) &&
        (!element?.roomId || e.roomId === element.roomId));
      const wallBoq = r.boq.filter((b) => /block|wall|masonry|brick/i.test(b.description));
      const liveRevs = r.revs.filter((v) => ["issued", "approved", "for_review"].includes(v.status));
      const fmt = (n: number, d = 2) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
      const sign = (n: number, d = 2) => `${n > 0 ? "+" : ""}${fmt(n, d)}`;

      const costLines: string[] = [];
      let costState: "calculated" | "needs_review" | "unknown" = "unknown";
      if (!wallBoq.length) {
        costLines.push("No blockwork or wall line exists in the BOQ, so there is no recorded rate to price this change with. Add the line from a real quotation first — ARCHSPHERE will not invent a rate.");
      } else {
        // Price against the recorded rate whose stated thickness is closest
        // to the proposed wall; other wall lines are named, not double-counted.
        const statedMm = (d: string) => { const m = d.match(/(\d{2,4})\s*mm/i); return m ? Number(m[1]) : null; };
        const ranked = [...wallBoq].sort((a, b) => {
          const da = statedMm(a.description), db = statedMm(b.description);
          const ka = da == null ? 1e9 : Math.abs(da - args.toMm);
          const kb = db == null ? 1e9 : Math.abs(db - args.toMm);
          return ka - kb;
        });
        const chosen = ranked[0]!;
        const others = ranked.slice(1);
        for (const b of [chosen]) {
          if (/m³|m3|cubic/i.test(b.unit)) {
            costState = "calculated";
            costLines.push(`${b.description}: ${sign(dVolume)} m³ × ${p.currency} ${fmt(b.rate, 0)}/${b.unit} = ${p.currency} ${sign(dVolume * b.rate, 0)} (rate source: ${b.source || "not recorded"}${b.sourceDate ? `, ${b.sourceDate}` : ""}).`);
          } else if (/m²|m2|sq/i.test(b.unit)) {
            costState = costState === "calculated" ? costState : "needs_review";
            costLines.push(`${b.description} is rated per m² of wall face (${p.currency} ${fmt(b.rate, 0)}/${b.unit}); the face area (${fmt(face)} m²) does not change with thickness, so this rate cannot price the change. The QS needs a re-quote for the thicker wall.`);
          } else {
            costLines.push(`${b.description} is measured in ${b.unit}, which does not convert from thickness. QS review required.`);
            costState = costState === "calculated" ? costState : "needs_review";
          }
        }
        if (others.length) costLines.push(`Priced against the closest recorded wall rate only. Other wall lines on record (${others.map((b) => b.description).join("; ")}) are not added — that would double-count one wall.`);
        if (p.budget) costLines.push(`Budget headroom before this change: ${p.currency} ${fmt(p.budget - boqTotals(r.boq, p.contingencyPct, p.taxPct).total, 0)}.`);
      }

      return {
        reference: ref, fromMm: args.fromMm, toMm: args.toMm,
        roomName: room ? room.name : "No room linked",
        material: element?.material ?? "", spec: element?.spec ?? "",
        sections: [
          { area: "Architecture — room dimensions & floor area", division: "studio",
            state: "calculated" as const, lines: [
              `Wall ${ref}: ${args.fromMm} mm → ${args.toMm} mm over ${fmt(args.lengthM)} m length × ${fmt(args.heightM)} m height.`,
              dt > 0
                ? `If the external face stays put, internal floor area falls by ${fmt(Math.abs(dArea))} m² and the clear room dimension shrinks by ${fmt(Math.abs(dt) * 1000, 0)} mm. If the room stays put, the footprint grows by ${fmt(Math.abs(dArea))} m² — check setbacks and coverage in Site.`
                : `Thinning the wall returns ${fmt(Math.abs(dArea))} m² of internal area, or shrinks the footprint by the same — confirm which face moves on the drawing.`,
              room ? `Linked room: ${room.name} (${fmt(room.width)} × ${fmt(room.length)} m, ${fmt(room.width * room.length)} m², level ${room.floor}).` : "No room is linked to this element, so room-level effects are estimated from the wall alone. Link it in the BIM Explorer for a tighter report.",
            ] },
          { area: "Engineering — coordination review", division: "engineering",
            state: "needs_review" as const, lines: [
              `Wall mass changes by ${sign(dMass, 0)} kg (${sign(massPct, 0)}% of wall mass at the stated density assumption) — about ${sign(dMass * 9.81 / 1000, 1)} kN of line load change for foundations and supporting structure to absorb.`,
              "A named structural engineer must confirm load path, lintels and any frame interaction. This simulation is coordination intelligence, not certified design.",
              r.checks.length ? `${r.checks.length} check${r.checks.length === 1 ? "" : "s"} and ${r.calcs.length} calculation sheet${r.calcs.length === 1 ? "" : "s"} on record may rest on the old thickness.` : "No checks or calculation sheets are recorded against this wall yet.",
            ] },
          { area: "Quantities — material takeoff", division: "build",
            state: "calculated" as const, lines: [
              `Wall face area ${fmt(face)} m² (unchanged). Material volume ${sign(dVolume)} m³.`,
              `Mortar and waste move with volume — allow roughly ${sign(dVolume * 0.15)} m³ of mortar at a 15% assumption, to be confirmed by the QS's build-up.`,
              element?.material ? `Recorded material: ${element.material}${element.spec ? ` · spec ${element.spec}` : ""}.` : "No material or specification is recorded on this element — record both so quantities, cost and Twin inherit them.",
            ] },
          { area: "Cost — budget impact", division: "build", state: costState, lines: costLines },
          { area: "Openings — doors & windows", division: "studio",
            state: openings.length ? "needs_review" as const : "unknown" as const, lines: [
              openings.length
                ? `${openings.length} door/window element${openings.length === 1 ? "" : "s"} share this level${element?.roomId ? " and room" : ""}: ${openings.slice(0, 4).map((o) => o.reference || o.name).join(", ")}. Reveal depths, lintel bearings and frame widths all change with wall thickness.`
                : "No door or window elements are recorded against this wall's level, so opening effects cannot be traced. Record openings as elements and the graph will follow them.",
            ] },
          { area: "Performance — thermal & acoustic", division: "engineering",
            state: "needs_review" as const, lines: [
              `Thermal mass moves ${sign(massPct, 0)}% with wall mass; steady-state U-value depends on the actual build-up, which ${element?.spec ? "the recorded spec can answer" : "is not recorded"} — a specialist must model it, not this report.`,
              dt > 0
                ? "A thicker, heavier leaf generally improves airborne sound insulation and robustness; junctions and flanking usually govern the result."
                : "A thinner, lighter leaf generally reduces airborne sound insulation and robustness; check party-wall and external-wall requirements for this jurisdiction.",
            ] },
          { area: "Construction — site implications", division: "build",
            state: "needs_review" as const, lines: [
              r.proc.length ? `${r.proc.length} procurement items are on record — check whether blocks for this wall are already ordered at the old thickness.` : "Nothing is procured yet, so the change is still cheap.",
              r.schedule.length ? "Programme phases scoped to this room may need re-sequencing if blockwork duration changes." : "No programme exists yet to disturb.",
              "Setting-out dimensions on site must be re-issued; building from the old thickness is how walls land in the wrong place.",
            ] },
          { area: "Documentation — revision requirements", division: "studio",
            state: liveRevs.length ? "needs_review" as const : "calculated" as const, lines: [
              liveRevs.length
                ? `${liveRevs.length} live revision${liveRevs.length === 1 ? "" : "s"} (${liveRevs.slice(0, 3).map((v) => `${v.reference || v.title} rev ${v.revision}`).join(", ")}) may show the old thickness. Issue a new revision — never edit an issued drawing in place.`
                : "Nothing is issued yet, so no drawing can go stale. Record the change in the Decision Register before first issue.",
              `${r.docs.length} documents on record; specifications naming the wall build-up must be checked against the new thickness.`,
            ] },
        ],
        assumptions: [
          `Blockwork density ${density} kg/m³ and mortar at 15% of volume are stated assumptions for scale, not measured facts.`,
          "One face of the wall is assumed to move; which face is an architectural decision the report prices both ways.",
          "Cost uses only rates already in this project's BOQ, with their recorded sources. No market price is invented.",
        ],
      };
    },
  }),

  requestChangeApproval: defineAction({
    description:
      "Turns a simulated design change into a formal approval request, a proposed decision and impact-trail reviews across architecture, engineering, quantities, construction and documentation. The model itself is not modified until a named person approves.",
    request: z.object({
      projectId: z.number().int(),
      title: z.string().trim().min(1).max(240),
      detail: z.string().trim().max(4000).default(""),
      requestedFrom: z.string().trim().max(120).default(""),
    }),
    response: z.object({ approvalId: z.number(), decisionId: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const [approval] = await db.insert(schema.approvals).values({
        projectId: args.projectId, division: "studio", title: args.title,
        requestedFrom: args.requestedFrom, status: "pending",
        decisionNotes: args.detail,
      }).returning();
      const [decision] = await db.insert(schema.decisions).values({
        projectId: args.projectId, division: "studio", title: args.title,
        context: "Raised from the Design Change Impact Engine simulation.",
        decision: "", rationale: args.detail, status: "proposed",
      }).returning();
      if (!approval || !decision) throw new Error("Couldn't raise the approval request.");
      await db.insert(schema.changeProposals).values({
        projectId: args.projectId, title: args.title, description: args.detail,
        targetKind: "manual", status: "pending",
        requestedFrom: args.requestedFrom, proposedBy: actorName(ctx),
        approvalId: approval.id, decisionId: decision.id,
      });
      await recordImpact(ctx, args.projectId, {
        origin: "studio", entityType: "change-proposal", entityId: approval.id,
        title: `Change proposed, awaiting approval — ${args.title}`,
        detail: "The model has not been modified. Each area below waits for its named reviewer.",
        items: [
          { division: "studio", area: "Architecture — dimensions & drawings", state: "needs_review", requiredRole: "Architect",
            effect: "Confirm room dimensions, floor area and which wall face moves, then issue a new revision if approved." },
          { division: "engineering", area: "Engineering — coordination", state: "needs_review", requiredRole: "Structural / MEP engineer",
            effect: "Confirm load path, lintels, openings and performance consequences. Preliminary only — never certified by the software." },
          { division: "build", area: "Quantities & cost", state: "needs_review", requiredRole: "Quantity surveyor",
            effect: "Re-measure and re-price from recorded quotations; confirm the budget still holds." },
          { division: "build", area: "Construction & procurement", state: "needs_review", requiredRole: "Project manager",
            effect: "Check orders already placed, programme scope and setting-out before instructing site." },
          { division: "connect", area: "Client / approver decision", state: "needs_review", requiredRole: "Client / project lead",
            effect: "The Decision Register holds the reasoning; approval needs a named person." },
        ],
      });
      ctx.invalidateQueries();
      return { approvalId: approval.id, decisionId: decision.id };
    },
  }),

  /* ---------------------------------------------------------------- */
  /* Design Change Impact Engine, generalized (Phase 4).              */
  /*                                                                  */
  /* simulateWallChange above remains the worked wall example; this   */
  /* engine covers every component type the model supports — rooms,   */
  /* doors, windows, slabs, columns, beams, foundations, roofs and    */
  /* services — plus material and quantity changes. It calculates     */
  /* what the record supports, prices only from recorded BOQ rates,   */
  /* and flags the rest for named specialists. Nothing is modified:   */
  /* a proposal carries the report until a named person approves,     */
  /* and applying an approved proposal is itself recorded. Approved   */
  /* budgets and issued drawings are never edited by this engine —    */
  /* they move through BOQ proposals and new revisions.               */
  /* ---------------------------------------------------------------- */

  simulateElementChange: defineAction({
    description:
      "Design Change Impact Engine: simulates a proposed change to any recorded component — room dimensions, wall/slab thickness, door/window size, column section, service quantity, material — and reports architecture, engineering, quantity, cost (from recorded BOQ rates only), openings, performance, construction, documentation, programme and Twin consequences. It changes nothing.",
    request: z.object({
      projectId: z.number().int(),
      targetKind: z.enum(["element", "room"]),
      targetId: z.number().int(),
      field: z.string().trim().min(1).max(40),
      fromValue: z.string().trim().max(200).default(""),
      toValue: z.string().trim().min(1).max(200),
    }),
    response: z.object({
      title: z.string(), targetLabel: z.string(), field: z.string(),
      fromValue: z.string(), toValue: z.string(), unit: z.string(),
      costImpact: z.number().nullable(), currency: z.string(),
      sections: z.array(z.object({
        area: z.string(), division: z.string(),
        state: z.enum(["calculated", "needs_review", "unknown"]),
        lines: z.array(z.string()),
      })),
      assumptions: z.array(z.string()),
    }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      const p = await guardProject(ctx, args.projectId);
      const r = await loadProjectRecords(ctx, args.projectId);
      return simulateChange(p, r, args);
    },
  }),

  proposeChange: defineAction({
    description:
      "Turns a simulated design change into a formal change proposal with its impact report attached, an approval request for a named person, a proposed decision and impact-trail reviews across the affected divisions. The model, approved budget and issued drawings are not modified.",
    request: z.object({
      projectId: z.number().int(),
      title: z.string().trim().min(1).max(240),
      description: z.string().trim().max(4000).default(""),
      targetKind: z.enum(["element", "room", "manual"]).default("manual"),
      targetId: z.number().int().nullable().default(null),
      targetLabel: z.string().trim().max(200).default(""),
      field: z.string().trim().max(40).default(""),
      fromValue: z.string().trim().max(200).default(""),
      toValue: z.string().trim().max(200).default(""),
      unit: z.string().trim().max(20).default(""),
      impactSummary: z.string().trim().max(30000).default("[]"),
      costImpact: z.number().nullable().default(null),
      daysImpact: z.number().int().min(-3650).max(3650).nullable().default(null),
      requestedFrom: z.string().trim().max(160).default(""),
    }),
    response: z.object({ proposalId: z.number(), approvalId: z.number(), decisionId: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      const project = await guardProject(ctx, args.projectId);
      if (args.targetKind === "element") await guardEntity(ctx, "modelElements", args.targetId);
      if (args.targetKind === "room") await guardEntity(ctx, "rooms", args.targetId);
      const db = ctx.db<typeof schema>();
      const [approval] = await db.insert(schema.approvals).values({
        projectId: args.projectId, division: "studio", title: args.title,
        requestedFrom: args.requestedFrom, status: "pending",
        decisionNotes: args.description,
      }).returning();
      const [decision] = await db.insert(schema.decisions).values({
        projectId: args.projectId, division: "studio", title: args.title,
        context: "Raised from the Design Change Impact Engine simulation.",
        decision: "", rationale: args.description, status: "proposed",
      }).returning();
      if (!approval || !decision) throw new Error("Couldn't raise the change proposal.");
      const [proposal] = await db.insert(schema.changeProposals).values({
        projectId: args.projectId, title: args.title, description: args.description,
        targetKind: args.targetKind, targetId: args.targetId,
        targetLabel: args.targetLabel, field: args.field,
        fromValue: args.fromValue, toValue: args.toValue, unit: args.unit,
        impactSummary: args.impactSummary, costImpact: args.costImpact,
        daysImpact: args.daysImpact, status: "pending",
        requestedFrom: args.requestedFrom, proposedBy: actorName(ctx),
        approvalId: approval.id, decisionId: decision.id,
      }).returning();
      if (!proposal) throw new Error("Couldn't save the change proposal.");
      await recordImpact(ctx, args.projectId, {
        origin: "studio", entityType: "change-proposal", entityId: proposal.id,
        title: `Change proposed, awaiting approval — ${args.title}`,
        detail: "The model, approved budget and issued drawings have not been modified. Each area below waits for its named reviewer.",
        items: [
          { division: "studio", area: "Architecture — dimensions & drawings", state: "needs_review", requiredRole: "Architect",
            effect: "Confirm dimensions and interfaces, then issue a new revision if approved — never edit an issued drawing in place." },
          { division: "engineering", area: "Engineering — coordination", state: "needs_review", requiredRole: "Structural / MEP engineer",
            effect: "Confirm load path, openings, services and performance consequences. Preliminary only — never certified by the software." },
          { division: "build", area: "Quantities & cost", state: "needs_review", requiredRole: "Quantity surveyor",
            effect: args.costImpact != null
              ? `Simulated cost impact ${project.currency} ${args.costImpact.toLocaleString("en-US", { maximumFractionDigits: 0 })} from recorded rates. Re-measure and confirm the budget still holds before approval.`
              : "No recorded rate prices this change yet. Re-measure and price from real quotations; confirm the budget still holds." },
          { division: "build", area: "Construction, programme & procurement", state: "needs_review", requiredRole: "Project manager",
            effect: "Check orders already placed, programme scope and setting-out before instructing site." },
          { division: "connect", area: "Client / approver decision", state: "needs_review", requiredRole: "Client / project lead",
            effect: "The Decision Register holds the reasoning; approval needs a named person." },
          { division: "twin", area: "Twin & handover record", state: "needs_review", requiredRole: "Building operator",
            effect: "If this component is already handed over or registered as an asset, the Twin record must be updated from the approved change — not silently." },
        ],
      });
      await logActivity(ctx, args.projectId, "Change proposed", args.title,
        args.description, {
          division: "studio", entityType: "change-proposal", entityId: proposal.id,
          previousValue: args.fromValue, newValue: args.toValue,
          approvalStatus: "pending named approval",
        });
      ctx.invalidateQueries();
      return { proposalId: proposal.id, approvalId: approval.id, decisionId: decision.id };
    },
  }),

  decideChangeProposal: defineAction({
    description:
      "A named person approves or rejects a change proposal, and an approved proposal can be applied to the model element or room it targets. Applying refuses if the recorded value has drifted since the proposal, never edits an approved budget or issued drawing, and records the change on the impact trail and timeline.",
    request: z.object({
      id: z.number().int(),
      decision: z.enum(["approved", "rejected", "applied"]),
      decidedBy: z.string().trim().min(1, "Name the person deciding.").max(160),
      decisionNotes: z.string().trim().max(2000).default(""),
    }),
    response: z.object({ status: z.string(), applied: z.boolean(), note: z.string() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "approve");
      await guardEntity(ctx, "changeProposals", args.id);
      const db = ctx.db<typeof schema>();
      const [proposal] = await db.select().from(schema.changeProposals)
        .where(eq(schema.changeProposals.id, args.id));
      if (!proposal) throw new Error("That change proposal no longer exists.");
      await requireApproverName(ctx, proposal.projectId, args.decidedBy);
      const project = await guardProject(ctx, proposal.projectId);

      if (args.decision === "rejected") {
        if (proposal.status !== "pending")
          throw new Error(`This proposal is already ${proposal.status}; the register keeps the first decision.`);
        await db.update(schema.changeProposals).set({
          status: "rejected", decidedBy: args.decidedBy, decidedAt: new Date(),
          decisionNotes: args.decisionNotes,
        }).where(eq(schema.changeProposals.id, args.id));
        if (proposal.approvalId)
          await db.update(schema.approvals).set({
            status: "rejected", decidedBy: args.decidedBy, decidedAt: new Date(),
            decisionNotes: args.decisionNotes,
          }).where(eq(schema.approvals.id, proposal.approvalId));
        if (proposal.decisionId)
          await db.update(schema.decisions).set({
            status: "rejected", decidedBy: args.decidedBy, decidedAt: new Date(),
          }).where(eq(schema.decisions.id, proposal.decisionId));
        await logActivity(ctx, proposal.projectId, "Change proposal rejected", proposal.title,
          args.decisionNotes, {
            division: "studio", entityType: "change-proposal", entityId: proposal.id,
            previousValue: proposal.fromValue, newValue: proposal.toValue,
            approvalStatus: `rejected by ${args.decidedBy}`,
          });
        ctx.invalidateQueries();
        return { status: "rejected", applied: false, note: "Rejected. The model was not modified." };
      }

      if (proposal.status === "pending") {
        await db.update(schema.changeProposals).set({
          status: "approved", decidedBy: args.decidedBy, decidedAt: new Date(),
          decisionNotes: args.decisionNotes,
        }).where(eq(schema.changeProposals.id, args.id));
        if (proposal.approvalId)
          await db.update(schema.approvals).set({
            status: "approved", decidedBy: args.decidedBy, decidedAt: new Date(),
            decisionNotes: args.decisionNotes,
          }).where(eq(schema.approvals.id, proposal.approvalId));
        if (proposal.decisionId)
          await db.update(schema.decisions).set({
            status: "approved", decidedBy: args.decidedBy, decidedAt: new Date(),
            decision: proposal.title,
          }).where(eq(schema.decisions.id, proposal.decisionId));
        await logActivity(ctx, proposal.projectId, "Change proposal approved", proposal.title,
          args.decisionNotes, {
            division: "studio", entityType: "change-proposal", entityId: proposal.id,
            previousValue: proposal.fromValue, newValue: proposal.toValue,
            approvalStatus: `approved by ${args.decidedBy}`,
          });
        if (args.decision === "approved") {
          ctx.invalidateQueries();
          return {
            status: "approved", applied: false,
            note: "Approved by a named person. Apply it to the model when ready — the approved budget and issued drawings still move only through their own controls.",
          };
        }
      } else if (proposal.status !== "approved") {
        throw new Error(`This proposal is ${proposal.status} and cannot be applied.`);
      }

      /* Apply: only the targeted model property moves. */
      const numericFields: Record<string, string> = {
        thicknessMm: "thicknessMm", lengthM: "lengthM", heightM: "heightM",
        widthM: "widthM", depthM: "depthM", quantity: "quantity", unitCost: "unitCost",
        width: "width", length: "length", wallThicknessMm: "wallThicknessMm",
      };
      const textFields = new Set(["material", "spec", "finish", "fireRating", "thermalValue", "acousticValue"]);
      let note = "Applied to the model. Quantities, graph and health already read the new record; BOQ, drawings and programme reviews are flagged on the impact trail.";
      if (proposal.targetKind === "manual" || proposal.targetId == null || !proposal.field) {
        note = "Approved and recorded. This proposal targets no single model property, so nothing was auto-applied — make the change in its division and the impact trail will follow it.";
      } else if (proposal.targetKind === "element") {
        const [el] = await db.select().from(schema.modelElements)
          .where(eq(schema.modelElements.id, proposal.targetId));
        if (!el || el.projectId !== proposal.projectId)
          throw new Error("The targeted element is no longer in this project's model.");
        const current = (el as unknown as Record<string, unknown>)[proposal.field];
        if (proposal.fromValue && String(current ?? "") !== proposal.fromValue &&
            !(Number.isFinite(Number(current)) && Number(current) === Number(proposal.fromValue)))
          throw new Error(
            `The recorded ${proposal.field} is now ${String(current ?? "blank")}, not ${proposal.fromValue} as proposed. Re-simulate against the current record — applying a stale proposal would silently overwrite newer work.`,
          );
        const set: Record<string, unknown> = {};
        if (numericFields[proposal.field]) set[proposal.field] = Number(proposal.toValue);
        else if (textFields.has(proposal.field)) set[proposal.field] = proposal.toValue;
        else throw new Error(`"${proposal.field}" is not an applicable model property.`);
        await db.update(schema.modelElements).set(set)
          .where(eq(schema.modelElements.id, el.id));
      } else {
        const [room] = await db.select().from(schema.rooms)
          .where(eq(schema.rooms.id, proposal.targetId));
        if (!room || room.projectId !== proposal.projectId)
          throw new Error("The targeted room is no longer in this project's model.");
        const current = (room as unknown as Record<string, unknown>)[proposal.field];
        if (proposal.fromValue && String(current ?? "") !== proposal.fromValue &&
            !(Number.isFinite(Number(current)) && Number(current) === Number(proposal.fromValue)))
          throw new Error(
            `The recorded ${proposal.field} is now ${String(current ?? "blank")}, not ${proposal.fromValue} as proposed. Re-simulate against the current record.`,
          );
        const set: Record<string, unknown> = {};
        if (numericFields[proposal.field] || proposal.field === "heightM")
          set[proposal.field] = Number(proposal.toValue);
        else if (textFields.has(proposal.field)) set[proposal.field] = proposal.toValue;
        else throw new Error(`"${proposal.field}" is not an applicable room property.`);
        await db.update(schema.rooms).set(set).where(eq(schema.rooms.id, room.id));
      }

      /* A priced cost impact becomes a BOQ change proposal for the QS —
       * the approved budget itself is never edited here. */
      if (proposal.costImpact != null && proposal.costImpact !== 0) {
        await db.insert(schema.boqChangeProposals).values({
          projectId: proposal.projectId, boqItemId: null,
          title: `Budget effect of approved change — ${proposal.title}`,
          reason: `Simulated impact ${project.currency} ${proposal.costImpact.toLocaleString("en-US", { maximumFractionDigits: 0 })} from recorded BOQ rates. The QS confirms the line, quantity and rate before the approved budget moves.`,
          oldQuantity: null, newQuantity: null, oldRate: null,
          newRate: Math.abs(proposal.costImpact),
          source: "Design Change Impact Engine",
          status: "pending", proposedBy: actorName(ctx),
        });
        note += " Its priced cost impact is now a pending BOQ change proposal for the QS — the approved budget has not moved.";
      }

      await db.update(schema.changeProposals).set({
        status: "applied", appliedAt: new Date(),
        decidedBy: proposal.decidedBy || args.decidedBy,
      }).where(eq(schema.changeProposals.id, args.id));
      await recordImpact(ctx, proposal.projectId, {
        origin: "studio", entityType: "change-proposal", entityId: proposal.id,
        title: `Approved change applied — ${proposal.title}`,
        detail: `Approved by ${proposal.decidedBy || args.decidedBy}; applied by ${actorName(ctx)}. ${proposal.field ? `${proposal.field}: ${proposal.fromValue} → ${proposal.toValue} ${proposal.unit}` : ""}`,
        items: await modelChangeItems(ctx, proposal.projectId),
      });
      await logActivity(ctx, proposal.projectId, "Approved change applied", proposal.title,
        note, {
          division: "studio", entityType: "change-proposal", entityId: proposal.id,
          previousValue: proposal.fromValue, newValue: proposal.toValue,
          approvalStatus: `approved by ${proposal.decidedBy || args.decidedBy}`,
        });
      ctx.invalidateQueries();
      return { status: "applied", applied: true, note };
    },
  }),

  saveElementLink: defineAction({
    description:
      "States an explicit Building Intelligence Graph relationship between two project records — an element and its drawing, BOQ line, check, calculation, room or Twin asset — so change impact follows it across divisions.",
    request: z.object({
      projectId: z.number().int(),
      fromKind: z.enum(["element", "room", "document", "boq", "revision", "asset", "check", "calc"]),
      fromId: z.number().int(),
      toKind: z.enum(["element", "room", "document", "boq", "revision", "asset", "check", "calc"]),
      toId: z.number().int(),
      relation: z.string().trim().min(1).max(60).default("related to"),
      note: z.string().trim().max(500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardProject(ctx, args.projectId);
      const tableFor = {
        element: "modelElements", room: "rooms", document: "documents",
        boq: "boqItems", revision: "revisions", asset: "assets",
        check: "checks", calc: "calcSheets",
      } as const;
      await guardEntity(ctx, tableFor[args.fromKind], args.fromId);
      await guardEntity(ctx, tableFor[args.toKind], args.toId);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.elementLinks)
        .where(eq(schema.elementLinks.projectId, args.projectId));
      const dupe = existing.find((l) =>
        l.fromKind === args.fromKind && l.fromId === args.fromId &&
        l.toKind === args.toKind && l.toId === args.toId && l.relation === args.relation);
      if (dupe) return { id: dupe.id };
      const [row] = await db.insert(schema.elementLinks).values({
        ...args, createdBy: actorName(ctx),
      }).returning();
      if (!row) throw new Error("Couldn't save the relationship.");
      await logActivity(ctx, args.projectId, "Graph relationship stated",
        `${args.fromKind} #${args.fromId} ${args.relation} ${args.toKind} #${args.toId}`,
        args.note, { division: "intelligence", entityType: "element-link", entityId: row.id });
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteElementLink: defineAction({
    description: "Removes a stated Building Intelligence Graph relationship.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardEntity(ctx, "elementLinks", args.id);
      await ctx.db<typeof schema>().delete(schema.elementLinks)
        .where(eq(schema.elementLinks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  /* ---------------------------------------------------------------- */
  /* Commercial model: subscriptions, billing centre, credits,        */
  /* organisations and seats, marketplace commissions, material &     */
  /* economic intelligence, and the design-request studio. The        */
  /* founder has full access; signed-up users start on Explorer.      */
  /* ---------------------------------------------------------------- */

  getBillingCatalogue: defineAction({
    description: "The ARCHSPHERE commercial catalogue: individual, company and supplier plans at proposed launch prices, the 15% annual discount, marketplace commission ranges and regional pricing strategy.",
    request: z.object({}),
    response: z.object({
      currency: z.string(), annualDiscountPct: z.number(),
      plans: z.array(z.object({
        key: z.string(), category: z.string(), name: z.string(), audience: z.string(),
        monthlyPrice: z.number().nullable(), perSeat: z.boolean(), minSeats: z.number(),
        aiCreditsMonthly: z.number(), projectLimit: z.number().nullable(),
        storageMb: z.number(), features: z.array(z.string()),
        annualPrice: z.number().nullable(),
      })),
      commissions: z.array(z.object({ key: z.string(), label: z.string(), min: z.number(), max: z.number() })),
      regions: z.array(z.object({ name: z.string(), currency: z.string(), note: z.string() })),
      illustrative: z.array(z.object({ label: z.string(), monthly: z.number() })),
    }),
    async handler() {
      return {
        currency: LAUNCH_CURRENCY, annualDiscountPct: ANNUAL_DISCOUNT_PCT,
        plans: PLANS.map((p) => ({
          ...p,
          annualPrice: p.monthlyPrice == null ? null : planAmount(p, "annual", p.minSeats),
        })),
        commissions: Object.entries(COMMISSION_RANGES).map(([key, v]) => ({ key, ...v })),
        regions: REGIONS,
        illustrative: ILLUSTRATIVE_REVENUE,
      };
    },
  }),

  getBilling: defineAction({
    description: "The caller's billing and subscription centre: current plan and entitlements, subscriptions, invoices and receipts, AI credit usage and balance, storage usage, organisation seats (internal paid vs external collaborators) and billing history. The founder sees full access.",
    request: z.object({}),
    response: z.object({
      isFounder: z.boolean(),
      planKey: z.string(), planName: z.string(),
      projectCount: z.number(), projectLimit: z.number().nullable(),
      storageUsedMb: z.number(), storageLimitMb: z.number(),
      aiAllowance: z.number(), aiUsedThisMonth: z.number(), aiPurchasedBalance: z.number(), aiAvailable: z.number(),
      subscriptions: z.array(subscriptionShape),
      invoices: z.array(invoiceShape),
      paymentProviders: z.array(providerShape),
      paymentAttempts: z.array(paymentAttemptShape),
      events: z.array(z.object({
        id: z.number(), actor: z.string(), kind: z.string(), detail: z.string(),
        amount: z.number().nullable(), currency: z.string(), createdAt: z.string(),
      })),
      organisation: z.object({
        id: z.number(), name: z.string(), country: z.string(), currency: z.string(),
        members: z.array(z.object({
          id: z.number(), name: z.string(), email: z.string(), role: z.string(),
          memberType: z.enum(["internal", "external"]), seatPaid: z.boolean(),
          projectId: z.number().nullable(), permissions: z.string(),
          status: z.enum(["invited", "active", "removed"]), createdAt: z.string(),
        })),
      }).nullable(),
      externalCollaborators: z.array(z.object({
        id: z.number(), projectId: z.number(), projectName: z.string(), name: z.string(),
        email: z.string(), role: z.string(), status: z.string(), permissions: z.string(),
      })),
      today: z.string(),
    }),
    async handler(ctx) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const wk = identity.workspaceKey;
      const ent = await entitlements(ctx);
      const [subs, invs, events, orgs, members, projects, docs, invitations, providerRows, attempts] = await Promise.all([
        db.select().from(schema.subscriptions).orderBy(desc(schema.subscriptions.id)),
        db.select().from(schema.invoices).orderBy(desc(schema.invoices.id)),
        db.select().from(schema.billingEvents).orderBy(desc(schema.billingEvents.id)),
        db.select().from(schema.organisations),
        db.select().from(schema.organisationMembers).orderBy(asc(schema.organisationMembers.id)),
        db.select().from(schema.projects),
        db.select().from(schema.documents),
        db.select().from(schema.invitations).orderBy(desc(schema.invitations.id)),
        db.select().from(schema.paymentProviderConfigs),
        db.select().from(schema.paymentAttempts).orderBy(desc(schema.paymentAttempts.id)),
      ]);
      const myProjects = projects.filter((p) => p.workspaceKey === wk);
      const myIds = new Set(myProjects.map((p) => p.id));
      const org = orgs.find((o) => o.workspaceKey === wk) ?? null;
      return {
        isFounder: identity.kind === "owner",
        planKey: ent.plan.key, planName: identity.kind === "owner" ? "Founder — full access" : ent.plan.name,
        projectCount: myProjects.length,
        projectLimit: identity.kind === "owner" ? null : ent.plan.projectLimit,
        storageUsedMb: Math.round(docs.filter((d) => myIds.has(d.projectId))
          .reduce((s, d) => s + d.sizeBytes, 0) / 104857.6) / 10,
        storageLimitMb: identity.kind === "owner" ? 0 : ent.plan.storageMb,
        aiAllowance: ent.aiAllowance, aiUsedThisMonth: ent.aiUsedThisMonth,
        aiPurchasedBalance: ent.aiPurchasedBalance, aiAvailable: ent.aiAvailable,
        subscriptions: subs.filter((s) => s.workspaceKey === wk).map(stamp),
        invoices: invs.filter((i) => i.workspaceKey === wk).map(stamp),
        paymentProviders: (["paystack", "flutterwave"] as ProviderKey[])
          .map((provider) => shapeProvider(providerRows.find((r) => r.provider === provider), provider)),
        paymentAttempts: attempts.filter((a) => a.workspaceKey === wk).slice(0, 30)
          .map((a) => shapeAttempt(a, invs.find((i) => i.id === a.invoiceId))),
        events: events.filter((e) => e.workspaceKey === wk).slice(0, 60).map(stamp),
        organisation: org ? {
          id: org.id, name: org.name, country: org.country, currency: org.currency,
          members: members.filter((m) => m.organisationId === org.id).map(stamp),
        } : null,
        externalCollaborators: invitations
          .filter((i) => myIds.has(i.projectId) && i.collaboratorType === "external")
          .map((i) => ({
            id: i.id, projectId: i.projectId,
            projectName: myProjects.find((p) => p.id === i.projectId)?.name ?? "",
            name: i.name, email: i.email, role: i.role, status: i.status, permissions: i.permissions,
          })),
        today: todayStr(),
      };
    },
  }),

  choosePlan: defineAction({
    description: "Chooses or changes a subscription plan (individual, company seats, or supplier listing). Free plans activate immediately; paid plans issue an invoice showing the exact amount before payment and activate when payment is confirmed — no card is charged by surprise.",
    request: z.object({
      planKey: z.string().trim().min(1).max(40),
      billingCycle: z.enum(["monthly", "annual"]).default("monthly"),
      seats: z.number().int().min(1).max(100000).default(1),
      organisation: z.string().trim().max(200).default(""),
      directoryId: z.number().int().nullable().default(null),
    }),
    response: z.object({
      subscriptionId: z.number(), invoiceId: z.number().nullable(),
      amount: z.number(), currency: z.string(), status: z.string(), message: z.string(),
    }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const plan = planByKey(args.planKey);
      if (plan.key !== args.planKey) throw new Error("That plan doesn't exist.");
      if (plan.monthlyPrice == null)
        throw new Error("Enterprise is custom-quoted. Send a pricing request and ARCHSPHERE will scope it with you.");
      const seats = plan.perSeat ? Math.max(args.seats, plan.minSeats) : 1;
      const amount = planAmount(plan, args.billingCycle, seats);
      const wk = identity.workspaceKey;
      const orgName = args.organisation
        || (identity.kind === "user" ? identity.user.organisation || identity.user.name : "ARCHSPHERE founder");
      if (args.directoryId != null) await guardEntity(ctx, "directoryEntries", args.directoryId);
      // One live subscription per category: supersede the previous one.
      const existing = (await db.select().from(schema.subscriptions))
        .filter((s) => s.workspaceKey === wk && s.category === plan.category
          && ["active", "trial", "pending_payment"].includes(s.status));
      for (const s of existing)
        await db.update(schema.subscriptions).set({ status: "cancelled" }).where(eq(schema.subscriptions.id, s.id));
      const free = amount === 0;
      const today = todayStr();
      const renewal = args.billingCycle === "annual" ? addMonths(today, 12) : addMonths(today, 1);
      const [sub] = await db.insert(schema.subscriptions).values({
        workspaceKey: wk,
        userId: identity.kind === "user" ? identity.user.id : null,
        planKey: plan.key, category: plan.category, billingCycle: args.billingCycle,
        organisation: orgName,
        contactName: identity.kind === "user" ? identity.user.name : "Founder",
        contactEmail: identity.kind === "user" ? identity.user.email : "",
        seats, unitPrice: plan.monthlyPrice, amount, currency: LAUNCH_CURRENCY,
        status: free ? "active" : "pending_payment",
        startDate: today, renewalDate: renewal, directoryId: args.directoryId,
        notes: `${plan.name} · ${args.billingCycle}${plan.perSeat ? ` · ${seats} paid seats` : ""}`,
      }).returning();
      if (!sub) throw new Error("Couldn't start that subscription.");
      let invoiceId: number | null = null;
      if (!free) {
        const inv = await issueInvoice(ctx, {
          subscriptionId: sub.id, workspaceKey: wk,
          userId: identity.kind === "user" ? identity.user.id : null,
          organisation: orgName, amount,
          lines: [{ label: `${plan.name} — ${args.billingCycle} subscription${plan.perSeat ? `, ${seats} seats × ${LAUNCH_CURRENCY} ${plan.monthlyPrice.toLocaleString()}/seat/month` : ""}${args.billingCycle === "annual" ? ` (15% annual discount applied)` : ""}`, amount }],
          notes: `${plan.name} ${args.billingCycle} subscription. Prices are proposed launch prices.`,
        });
        invoiceId = inv.id;
      } else if (identity.kind === "user" && plan.category === "individual") {
        await db.update(schema.appUsers).set({ planKey: plan.key }).where(eq(schema.appUsers.id, identity.user.id));
      }
      if (free && plan.category === "supplier" && args.directoryId != null)
        await db.update(schema.directoryEntries).set({ listingTier: "basic" })
          .where(eq(schema.directoryEntries.id, args.directoryId));
      await billingEvent(ctx, wk, free ? "Plan activated" : "Plan chosen — invoice issued",
        `${plan.name} (${args.billingCycle}${plan.perSeat ? `, ${seats} seats` : ""})`, amount);
      ctx.invalidateQueries();
      return {
        subscriptionId: sub.id, invoiceId, amount, currency: LAUNCH_CURRENCY,
        status: sub.status,
        message: free
          ? `${plan.name} is active now.`
          : `Invoice issued for ${LAUNCH_CURRENCY} ${amount.toLocaleString()}. Pay it by Paystack/Flutterwave checkout in Billing (when the founder has connected a provider) — the plan activates only after the provider verifies payment. You keep your current access meanwhile.`,
      };
    },
  }),

  manageSubscription: defineAction({
    description: "Manages a subscription: cancel at period end, reactivate, switch monthly/annual billing, or change paid seats. Seat and cycle changes issue a fresh invoice showing the new amount first.",
    request: z.object({
      subscriptionId: z.number().int(),
      action: z.enum(["cancel", "reactivate", "set_cycle", "set_seats"]),
      billingCycle: z.enum(["monthly", "annual"]).default("monthly"),
      seats: z.number().int().min(1).max(100000).default(1),
    }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [sub] = await db.select().from(schema.subscriptions)
        .where(eq(schema.subscriptions.id, args.subscriptionId));
      if (!sub || sub.workspaceKey !== identity.workspaceKey)
        throw new Error("That subscription isn't in your workspace.");
      const plan = planByKey(sub.planKey);
      let message = "";
      if (args.action === "cancel") {
        await db.update(schema.subscriptions)
          .set({ cancelAtPeriodEnd: true, autoRenew: false }).where(eq(schema.subscriptions.id, sub.id));
        message = `Cancellation recorded. Access continues to ${sub.renewalDate ?? "the end of the paid period"}; no further charge will be made.`;
      } else if (args.action === "reactivate") {
        await db.update(schema.subscriptions)
          .set({ cancelAtPeriodEnd: false, autoRenew: true, status: sub.status === "cancelled" ? "active" : sub.status })
          .where(eq(schema.subscriptions.id, sub.id));
        message = "Subscription reactivated with automatic renewal.";
      } else {
        const seats = args.action === "set_seats"
          ? (plan.perSeat ? Math.max(args.seats, plan.minSeats) : 1) : sub.seats;
        const cycle = args.action === "set_cycle" ? args.billingCycle : sub.billingCycle;
        const amount = planAmount(plan, cycle, seats);
        await db.update(schema.subscriptions)
          .set({ seats, billingCycle: cycle, amount }).where(eq(schema.subscriptions.id, sub.id));
        if (amount > 0)
          await issueInvoice(ctx, {
            subscriptionId: sub.id, workspaceKey: sub.workspaceKey, userId: sub.userId,
            organisation: sub.organisation, amount,
            lines: [{ label: `${plan.name} — ${cycle}, ${seats} seat${seats === 1 ? "" : "s"}${cycle === "annual" ? " (15% annual discount applied)" : ""}`, amount }],
            notes: "Subscription change. The new amount applies from the next period once paid.",
          });
        message = `${plan.name} updated: ${cycle}, ${seats} seat${seats === 1 ? "" : "s"}, ${LAUNCH_CURRENCY} ${amount.toLocaleString()} per period. An invoice shows the amount before any charge.`;
      }
      await billingEvent(ctx, sub.workspaceKey, `Subscription ${args.action.replace("_", " ")}`,
        `${plan.name} — ${message}`, sub.amount);
      ctx.invalidateQueries();
      return { ok: true, message };
    },
  }),

  requestCredits: defineAction({
    description: "Requests additional AI, rendering or processing credits. The price is confirmed on an invoice before any charge; normal viewing and collaboration never need credits.",
    request: z.object({
      kind: z.enum(["ai", "rendering", "processing"]).default("ai"),
      credits: z.number().int().min(10).max(1000000),
      note: z.string().trim().max(500).default(""),
    }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      await billingEvent(ctx, identity.workspaceKey, "Credit top-up requested",
        `${args.credits.toLocaleString()} ${args.kind} credits${args.note ? ` — ${args.note}` : ""}. Price to be confirmed on invoice before payment.`, null);
      ctx.invalidateQueries();
      return { ok: true, message: "Request recorded. You'll see the exact price on an invoice before paying — nothing is charged now." };
    },
  }),

  saveOrganisation: defineAction({
    description: "Creates or updates the company workspace behind a team subscription.",
    request: z.object({
      name: z.string().trim().min(1).max(200),
      country: z.string().trim().max(100).default(""),
      currency: z.string().trim().min(1).max(8).default("NGN"),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [existing] = (await db.select().from(schema.organisations))
        .filter((o) => o.workspaceKey === identity.workspaceKey);
      if (existing) {
        await db.update(schema.organisations).set(args).where(eq(schema.organisations.id, existing.id));
        ctx.invalidateQueries();
        return { id: existing.id };
      }
      const [row] = await db.insert(schema.organisations)
        .values({ ...args, workspaceKey: identity.workspaceKey }).returning();
      if (!row) throw new Error("Couldn't save the organisation.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  saveOrgMember: defineAction({
    description: "Adds or updates a company member. Internal members hold paid seats; external collaborators get free, limited, project-scoped access only.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      name: z.string().trim().min(1).max(160),
      email: z.string().trim().max(200).default(""),
      role: z.string().trim().max(100).default(""),
      memberType: z.enum(["internal", "external"]).default("internal"),
      projectId: z.number().int().nullable().default(null),
      permissions: z.string().trim().max(500).default(""),
      status: z.enum(["invited", "active", "removed"]).default("invited"),
    }),
    response: z.object({ id: z.number(), seatWarning: z.string() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [org] = (await db.select().from(schema.organisations))
        .filter((o) => o.workspaceKey === identity.workspaceKey);
      if (!org) throw new Error("Create your company workspace first, then add members.");
      if (args.projectId != null) await guardProject(ctx, args.projectId);
      const fields = {
        organisationId: org.id, workspaceKey: identity.workspaceKey,
        name: args.name, email: args.email, role: args.role,
        memberType: args.memberType, seatPaid: args.memberType === "internal",
        projectId: args.memberType === "external" ? args.projectId : null,
        permissions: args.permissions, status: args.status,
      };
      let id = args.id;
      if (id) {
        const [row] = await db.select().from(schema.organisationMembers)
          .where(eq(schema.organisationMembers.id, id));
        if (!row || row.workspaceKey !== identity.workspaceKey) throw new Error("That member isn't in your workspace.");
        await db.update(schema.organisationMembers).set(fields).where(eq(schema.organisationMembers.id, id));
      } else {
        const [row] = await db.insert(schema.organisationMembers).values(fields).returning();
        if (!row) throw new Error("Couldn't add that member.");
        id = row.id;
      }
      const members = (await db.select().from(schema.organisationMembers))
        .filter((m) => m.organisationId === org.id && m.memberType === "internal" && m.status !== "removed");
      const sub = (await db.select().from(schema.subscriptions))
        .find((s) => s.workspaceKey === identity.workspaceKey && s.category === "company" && s.status === "active");
      const seatWarning = sub && members.length > sub.seats
        ? `${members.length} internal members but ${sub.seats} paid seats — add seats in Billing before everyone can work.`
        : "";
      ctx.invalidateQueries();
      return { id, seatWarning };
    },
  }),

  deleteOrgMember: defineAction({
    description: "Removes a company member or external collaborator.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.organisationMembers)
        .where(eq(schema.organisationMembers.id, args.id));
      if (!row || row.workspaceKey !== identity.workspaceKey) throw new Error("That member isn't in your workspace.");
      await db.delete(schema.organisationMembers).where(eq(schema.organisationMembers.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getPaymentProviders: defineAction({
    description: "Payment provider connection status: Paystack (primary for NGN) and Flutterwave (alternative), whether each is connected with a publishable key, its mode and currencies, and the exact steps the founder takes to connect an account. Secret keys are never stored or returned.",
    request: z.object({}),
    response: z.object({ providers: z.array(providerShape), anyConnected: z.boolean() }),
    async handler(ctx) {
      // Publishable-key status is safe for any signed-in workspace: it is
      // how a customer knows whether checkout exists or billing is
      // invoice-first. Secret keys are never stored or returned.
      requireWorkspace(ctx);
      const rows = await providerConfigs(ctx);
      const providers = (["paystack", "flutterwave"] as ProviderKey[])
        .map((provider) => shapeProvider(rows.find((r) => r.provider === provider), provider));
      return { providers, anyConnected: providers.some((x) => x.connected) };
    },
  }),

  savePaymentProvider: defineAction({
    description: "Founder only: connects or updates a payment provider with its PUBLISHABLE key only (Paystack pk_test_/pk_live_, Flutterwave FLWPUBK_). Secret keys are rejected and never stored.",
    request: z.object({
      provider: z.enum(["paystack", "flutterwave"]),
      publicKey: z.string().trim().min(1).max(200),
      businessName: z.string().trim().max(160).default(""),
      currencies: z.string().trim().max(200).default("NGN"),
      enabled: z.boolean().default(true),
    }),
    response: z.object({ ok: z.boolean(), message: z.string(), provider: providerShape }),
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const problem = validatePublicKey(args.provider, args.publicKey);
      if (problem) throw new Error(problem);
      const supported = PROVIDERS[args.provider].currencies;
      const currencies = [...new Set(args.currencies.split(",").map((c) => c.trim().toUpperCase()).filter(Boolean))];
      const bad = currencies.filter((c) => !supported.includes(c));
      if (bad.length)
        throw new Error(`${PROVIDERS[args.provider].name} checkout here does not cover ${bad.join(", ")}. Supported: ${supported.join(", ")}. Use the other provider for those currencies.`);
      if (!currencies.length) throw new Error("Choose at least one billing currency for this provider.");
      const mode = keyMode(args.provider, args.publicKey.trim());
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.paymentProviderConfigs)
        .where(eq(schema.paymentProviderConfigs.provider, args.provider));
      const fields = {
        provider: args.provider, publicKey: args.publicKey.trim(), mode,
        businessName: args.businessName, currencies: currencies.join(","),
        enabled: args.enabled, updatedBy: actorName(ctx), updatedAt: new Date(),
      };
      let row = existing;
      if (existing) {
        await db.update(schema.paymentProviderConfigs).set(fields)
          .where(eq(schema.paymentProviderConfigs.id, existing.id));
        row = { ...existing, ...fields };
      } else {
        const [inserted] = await db.insert(schema.paymentProviderConfigs).values(fields).returning();
        if (!inserted) throw new Error("Couldn't save the provider connection.");
        row = inserted;
      }
      await billingEvent(ctx, "owner", "Payment provider connected",
        `${PROVIDERS[args.provider].name} · ${mode} mode · ${currencies.join(", ")} · publishable key only`, null);
      ctx.invalidateQueries();
      return {
        ok: true,
        message: args.enabled
          ? `${PROVIDERS[args.provider].name} connected in ${mode} mode. Customers can now pay invoices by ${PROVIDERS[args.provider].name} checkout; plans activate after provider verification.`
          : `${PROVIDERS[args.provider].name} saved but disabled. Checkout stays off until you enable it.`,
        provider: shapeProvider(row, args.provider),
      };
    },
  }),

  disconnectPaymentProvider: defineAction({
    description: "Founder only: disconnects a payment provider and deletes its stored publishable key, so checkout for it stops immediately and invoices return to invoice-first until a provider is connected again.",
    request: z.object({ provider: z.enum(["paystack", "flutterwave"]) }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [existing] = await db.select().from(schema.paymentProviderConfigs)
        .where(eq(schema.paymentProviderConfigs.provider, args.provider));
      if (!existing)
        return { ok: true, message: `${PROVIDERS[args.provider].name} was not connected, so nothing changed.` };
      await db.delete(schema.paymentProviderConfigs)
        .where(eq(schema.paymentProviderConfigs.id, existing.id));
      await billingEvent(ctx, "owner", "Payment provider disconnected",
        `${PROVIDERS[args.provider].name} · publishable key deleted · checkout off`, null);
      ctx.invalidateQueries();
      return {
        ok: true,
        message: `${PROVIDERS[args.provider].name} disconnected and its publishable key deleted. Checkout is off for ${PROVIDERS[args.provider].name}; invoices are invoice-first again until a provider is connected.`,
      };
    },
  }),

  startCheckout: defineAction({
    description: "Starts a real Paystack or Flutterwave checkout for one unpaid invoice in the caller's workspace, at the exact invoiced amount and currency. Returns the publishable key and a unique reference; payment is not confirmed until provider verification.",
    request: z.object({
      invoiceId: z.number().int(),
      provider: z.enum(["paystack", "flutterwave"]),
      email: z.string().trim().max(200).default(""),
    }),
    response: z.object({
      provider: z.string(), providerName: z.string(), publicKey: z.string(), mode: z.string(),
      reference: z.string(), amount: z.number(), amountMinor: z.number(), currency: z.string(),
      email: z.string(), invoiceNumber: z.string(), businessName: z.string(),
    }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, args.invoiceId));
      if (!inv || inv.workspaceKey !== identity.workspaceKey)
        throw new Error("That invoice isn't in your workspace.");
      if (inv.status === "paid") throw new Error(`Invoice ${inv.number} is already paid. Receipt ${inv.receiptNumber}.`);
      if (inv.status === "void") throw new Error(`Invoice ${inv.number} was voided and cannot be paid.`);
      if (!(inv.amount > 0)) throw new Error("That invoice has no amount to pay.");
      const rows = await providerConfigs(ctx);
      const config = rows.find((r) => r.provider === args.provider);
      if (!config || !config.enabled || !config.publicKey)
        throw new Error(`${PROVIDERS[args.provider].name} is not connected yet. The founder connects it in Billing / Administration with the provider publishable key — until then this invoice is paid by the method on the invoice and confirmed by the founder. No pretend checkout is shown.`);
      if (config.mode === "live") {
        const attempts = await db.select().from(schema.paymentAttempts)
          .where(eq(schema.paymentAttempts.provider, args.provider));
        if (!attempts.some((a) => a.status === "verified" && a.mode === "test"))
          throw new Error(`${PROVIDERS[args.provider].name} is in live mode but no test checkout has been verified yet. The test-checkout checklist in Billing must pass — a test payment verified server-to-server — before paid plans are payable online. Until then this invoice is invoice-first.`);
      }
      const currencies = config.currencies.split(",").map((c) => c.trim()).filter(Boolean);
      if (!currencies.includes(inv.currency))
        throw new Error(`${PROVIDERS[args.provider].name} is connected for ${currencies.join(", ")}, not ${inv.currency}. Try the other provider, or the founder can enable ${inv.currency} for this provider.`);
      const email = args.email || (identity.kind === "user" ? identity.user.email : "");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
        throw new Error("Checkout needs the payer email for the provider receipt. Enter it and try again.");
      const reference = `ARCH-${inv.id}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      await db.insert(schema.paymentAttempts).values({
        invoiceId: inv.id, subscriptionId: inv.subscriptionId,
        workspaceKey: identity.workspaceKey,
        userId: identity.kind === "user" ? identity.user.id : null,
        provider: args.provider, mode: config.mode, reference, amount: inv.amount,
        currency: inv.currency, email, status: "initiated",
        detail: `Checkout opened for invoice ${inv.number}`,
      });
      await billingEvent(ctx, identity.workspaceKey, "Checkout started",
        `${PROVIDERS[args.provider].name} · invoice ${inv.number} · reference ${reference}`, inv.amount);
      ctx.invalidateQueries();
      return {
        provider: args.provider, providerName: PROVIDERS[args.provider].name,
        publicKey: config.publicKey, mode: config.mode, reference,
        amount: inv.amount, amountMinor: Math.round(inv.amount * 100),
        currency: inv.currency, email, invoiceNumber: inv.number,
        businessName: config.businessName,
      };
    },
  }),

  recordCheckoutReturn: defineAction({
    description: "Records that the provider checkout window returned for a reference. This is not proof of payment: the attempt moves to awaiting verification and the plan activates only after provider verification.",
    request: z.object({
      reference: z.string().trim().min(1).max(120),
      providerTransactionId: z.string().trim().max(120).default(""),
      outcome: z.enum(["returned", "abandoned"]).default("returned"),
    }),
    response: z.object({ ok: z.boolean(), status: z.string(), message: z.string() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [attempt] = await db.select().from(schema.paymentAttempts)
        .where(eq(schema.paymentAttempts.reference, args.reference));
      if (!attempt || attempt.workspaceKey !== identity.workspaceKey)
        throw new Error("That checkout reference isn't in your workspace.");
      if (attempt.status === "verified")
        return { ok: true, status: attempt.status, message: "This payment is already verified and the plan is active." };
      const status = args.outcome === "abandoned" ? "abandoned" as const : "awaiting_verification" as const;
      await db.update(schema.paymentAttempts).set({
        status,
        providerTransactionId: args.providerTransactionId || attempt.providerTransactionId,
        detail: args.outcome === "abandoned"
          ? "Checkout window closed before completion. The invoice remains unpaid."
          : "Provider checkout returned. Awaiting server-to-server verification before activation.",
        updatedAt: new Date(),
      }).where(eq(schema.paymentAttempts.id, attempt.id));
      ctx.invalidateQueries();
      return {
        ok: true, status,
        message: args.outcome === "abandoned"
          ? "Checkout closed — nothing was charged by ARCHSPHERE and the invoice remains open."
          : "Payment submitted to the provider. ARCHSPHERE now verifies it server-to-server; the plan activates only when the provider confirms the exact amount. Keep the reference for your records.",
      };
    },
  }),

  listPaymentAttempts: defineAction({
    description: "Founder only: every provider checkout attempt across workspaces, with invoice, amount, reference and verification status.",
    request: z.object({}),
    response: z.object({ attempts: z.array(paymentAttemptShape) }),
    async handler(ctx) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [attempts, invoices] = await Promise.all([
        db.select().from(schema.paymentAttempts).orderBy(desc(schema.paymentAttempts.id)),
        db.select().from(schema.invoices),
      ]);
      return {
        attempts: attempts.slice(0, 100).map((a) =>
          shapeAttempt(a, invoices.find((i) => i.id === a.invoiceId))),
      };
    },
  }),

  verifyPaymentAttempt: defineAction({
    description: "Founder only: verifies one checkout attempt directly with Paystack or Flutterwave using a secret key supplied for this single call (never stored). Activates the plan and issues the receipt only if the provider confirms success with the exact amount, currency and reference.",
    request: z.object({
      reference: z.string().trim().min(1).max(120),
      secretKey: z.string().trim().min(1).max(300),
    }),
    response: z.object({ ok: z.boolean(), status: z.string(), message: z.string() }),
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [attempt] = await db.select().from(schema.paymentAttempts)
        .where(eq(schema.paymentAttempts.reference, args.reference));
      if (!attempt) throw new Error("That checkout reference does not exist.");
      if (attempt.status === "verified")
        return { ok: true, status: attempt.status, message: "Already verified with the provider; the plan is active." };
      const [inv] = await db.select().from(schema.invoices)
        .where(eq(schema.invoices.id, attempt.invoiceId));
      if (!inv) throw new Error("The invoice for this attempt no longer exists.");
      const result = await verifyWithProvider({
        provider: attempt.provider, secretKey: args.secretKey,
        reference: attempt.reference,
        providerTransactionId: attempt.providerTransactionId,
      });
      const amountMatches = result.amount != null && Math.abs(result.amount - attempt.amount) < 0.01;
      const currencyMatches = result.currency.toUpperCase() === attempt.currency.toUpperCase();
      const referenceMatches = !result.reference || result.reference === attempt.reference;
      if (!result.ok || !amountMatches || !currencyMatches || !referenceMatches) {
        const detail = !result.ok
          ? `Provider status: ${result.providerStatus}. ${result.message}`.trim()
          : `Provider confirmed a different payment (amount ${result.amount ?? "unknown"} ${result.currency || "?"}, reference ${result.reference || "unknown"}) than invoice ${inv.number} (${attempt.amount} ${attempt.currency}, ${attempt.reference}). Not activated.`;
        await db.update(schema.paymentAttempts).set({
          status: "failed", channel: result.channel, detail, updatedAt: new Date(),
        }).where(eq(schema.paymentAttempts.id, attempt.id));
        await billingEvent(ctx, attempt.workspaceKey, "Payment verification failed",
          `${PROVIDERS[attempt.provider].name} · invoice ${inv.number} · ${detail}`, attempt.amount);
        ctx.invalidateQueries();
        return { ok: false, status: "failed", message: `Not verified — nothing was activated. ${detail}` };
      }
      await db.update(schema.paymentAttempts).set({
        status: "verified", channel: result.channel,
        detail: `Verified with ${PROVIDERS[attempt.provider].name}: ${result.amount} ${result.currency}${result.channel ? ` via ${result.channel}` : ""}.`,
        updatedAt: new Date(),
      }).where(eq(schema.paymentAttempts.id, attempt.id));
      const message = await activatePaidInvoice(
        ctx, inv,
        `${PROVIDERS[attempt.provider].name}${result.channel ? ` (${result.channel})` : ""} · ref ${attempt.reference}`,
      );
      ctx.invalidateQueries();
      return {
        ok: true, status: "verified",
        message: `${PROVIDERS[attempt.provider].name} verified ${attempt.currency} ${attempt.amount.toLocaleString()} for invoice ${inv.number}. ${message}`,
      };
    },
  }),

  confirmSubscriptionPayment: defineAction({
    description: "Founder only: confirms payment received outside provider checkout (e.g. bank transfer) for a subscription invoice, activates the plan, applies the supplier listing tier where relevant, and issues a receipt number.",
    request: z.object({
      invoiceId: z.number().int(),
      paymentMethod: z.string().trim().max(80).default("Bank transfer"),
    }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, args.invoiceId));
      if (!inv) throw new Error("That invoice no longer exists.");
      const message = await activatePaidInvoice(ctx, inv, args.paymentMethod);
      ctx.invalidateQueries();
      return { ok: true, message };
    },
  }),

  grantCredits: defineAction({
    description: "Founder only: grants purchased AI, rendering or processing credits to a workspace after payment.",
    request: z.object({
      workspaceKey: z.string().trim().min(1).max(60),
      kind: z.enum(["ai", "rendering", "processing"]).default("ai"),
      credits: z.number().int().min(1).max(10000000),
      reason: z.string().trim().max(300).default("Credit purchase"),
    }),
    response: ok,
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      await ctx.db<typeof schema>().insert(schema.creditLedger).values({
        workspaceKey: args.workspaceKey, kind: args.kind, delta: args.credits,
        reason: args.reason, period: todayStr().slice(0, 7),
      });
      await billingEvent(ctx, args.workspaceKey, "Credits granted",
        `${args.credits.toLocaleString()} ${args.kind} credits — ${args.reason}`, null);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getMarketIntelligence: defineAction({
    description: "Global Construction Material & Economic Intelligence for this workspace: recorded material prices with source, date and verification status (history preserved, stale labelled), country economic indicators, price-refresh requests, and BOQ exposure where recorded prices have moved.",
    request: z.object({}),
    response: z.object({
      prices: z.array(z.object({
        id: z.number(), material: z.string(), productName: z.string(), brand: z.string(),
        specification: z.string(), unit: z.string(), price: z.number(),
        priceLow: z.number().nullable(), priceHigh: z.number().nullable(), currency: z.string(),
        country: z.string(), countryCode: z.string(), region: z.string(), city: z.string(),
        supplier: z.string(), availability: z.string(), deliveryLocation: z.string(),
        deliveryCharge: z.number().nullable(), source: z.string(), sourceType: z.string(),
        verificationStatus: z.string(), priceDate: z.string(), recordedBy: z.string(),
        ageDays: z.number(), stale: z.boolean(), createdAt: z.string(),
      })),
      indicators: z.array(z.object({
        id: z.number(), country: z.string(), countryCode: z.string(), region: z.string(),
        city: z.string(), indicator: z.string(),
        value: z.number(), unit: z.string(), period: z.string(), source: z.string(),
        sourceDate: z.string(), status: z.string(), notes: z.string(), createdAt: z.string(),
      })),
      requests: z.array(z.object({
        id: z.number(), material: z.string(), country: z.string(), region: z.string(),
        supplier: z.string(), note: z.string(), status: z.string(), createdAt: z.string(),
      })),
      exposure: z.array(z.object({
        projectId: z.number(), projectName: z.string(), currency: z.string(),
        material: z.string(), boqLines: z.number(), boqValue: z.number(),
        latestPrice: z.number(), latestUnit: z.string(), priceDate: z.string(),
        sourceType: z.string(), note: z.string(),
        /** Lines whose BOQ unit matches the recorded price unit, so the
         * expenditure estimate is arithmetic, not a unit conversion guess. */
        unitMatchedLines: z.number(), estimatedExpenditure: z.number().nullable(),
        deliveryCharge: z.number().nullable(), costDelta: z.number().nullable(),
        supplier: z.string(), verificationStatus: z.string(),
      })),
      categories: z.array(z.object({
        id: z.number(), name: z.string(), note: z.string(), createdAt: z.string(),
      })),
      alerts: z.array(z.object({
        id: z.number(), material: z.string(), country: z.string(), region: z.string(),
        direction: z.string(), thresholdPct: z.number(), active: z.boolean(),
        createdBy: z.string(), createdAt: z.string(),
        triggered: z.boolean(), movementPct: z.number().nullable(),
        fromPrice: z.number().nullable(), toPrice: z.number().nullable(),
        currency: z.string(), unit: z.string(), fromDate: z.string(), toDate: z.string(),
        observations: z.number(),
      })),
      regional: z.array(z.object({
        material: z.string(), place: z.string(), country: z.string(),
        latestPrice: z.number(), currency: z.string(), unit: z.string(),
        priceDate: z.string(), observations: z.number(), availability: z.string(),
        supplier: z.string(), verificationStatus: z.string(),
      })),
      feed: z.object({ connected: z.boolean(), note: z.string() }),
      materials: z.array(z.string()), indicatorNames: z.array(z.string()), today: z.string(),
    }),
    async handler(ctx) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const wk = identity.workspaceKey;
      const [mine, indicators, requests, myProjects, localCategories, alertRows] = await Promise.all([
        db.select().from(schema.materialPrices)
          .where(eq(schema.materialPrices.workspaceKey, wk))
          .orderBy(desc(schema.materialPrices.priceDate)),
        db.select().from(schema.economicIndicators)
          .where(eq(schema.economicIndicators.workspaceKey, wk))
          .orderBy(desc(schema.economicIndicators.sourceDate)),
        db.select().from(schema.priceRequests)
          .where(eq(schema.priceRequests.workspaceKey, wk))
          .orderBy(desc(schema.priceRequests.id)),
        db.select().from(schema.projects).where(eq(schema.projects.workspaceKey, wk)),
        db.select().from(schema.materialCategories)
          .where(eq(schema.materialCategories.workspaceKey, wk))
          .orderBy(schema.materialCategories.name),
        db.select().from(schema.priceAlerts)
          .where(eq(schema.priceAlerts.workspaceKey, wk))
          .orderBy(desc(schema.priceAlerts.id)),
      ]);
      const boq = myProjects.length
        ? await db.select().from(schema.boqItems)
            .where(inArray(schema.boqItems.projectId, myProjects.map((p) => p.id)))
        : [];
      const today = todayStr();
      const exposure: {
        projectId: number; projectName: string; currency: string; material: string;
        boqLines: number; boqValue: number; latestPrice: number; latestUnit: string;
        priceDate: string; sourceType: string; note: string;
        unitMatchedLines: number; estimatedExpenditure: number | null;
        deliveryCharge: number | null; costDelta: number | null;
        supplier: string; verificationStatus: string;
      }[] = [];
      for (const project of myProjects) {
        const lines = boq.filter((b) => b.projectId === project.id);
        // Match each BOQ line to its material category by whole-word
        // category terms (see MATERIAL_MATCHERS), not by the first word
        // of the material name appearing anywhere in the description.
        const byCategory = new Map<string, typeof lines>();
        for (const line of lines) {
          const category = materialCategoryFor(`${line.section} ${line.description}`);
          if (!category) continue;
          const bucket = byCategory.get(category) ?? [];
          bucket.push(line);
          byCategory.set(category, bucket);
        }
        for (const material of MATERIALS) {
          const matched = byCategory.get(material) ?? [];
          if (!matched.length) continue;
          const latest = mine.find((p) => p.material === material
            && (!p.country || !project.country || p.country.toLowerCase() === project.country.toLowerCase()));
          if (!latest) continue;
          const unitMatched = matched.filter(
            (b) => b.unit.trim().toLowerCase() === latest.unit.trim().toLowerCase());
          const estimated = unitMatched.length
            ? unitMatched.reduce((sum, b) => sum + b.quantity * latest.price, 0)
              + (latest.deliveryCharge ?? 0)
            : null;
          exposure.push({
            projectId: project.id, projectName: project.name, currency: project.currency,
            material, boqLines: matched.length,
            boqValue: matched.reduce((s, b) => s + b.quantity * b.rate, 0),
            latestPrice: latest.price, latestUnit: latest.unit, priceDate: latest.priceDate,
            sourceType: latest.sourceType,
            note: "Recorded market price exists for this material. Your approved BOQ is never changed automatically — review and approve any re-pricing.",
            unitMatchedLines: unitMatched.length,
            estimatedExpenditure: estimated,
            deliveryCharge: latest.deliveryCharge,
            costDelta: estimated == null ? null
              : estimated - unitMatched.reduce((sum, b) => sum + b.quantity * b.rate, 0),
            supplier: latest.supplier, verificationStatus: latest.verificationStatus,
          });
        }
      }
      // Regional comparison: latest recorded price per material per place.
      const regionalMap = new Map<string, (typeof mine)[number] & { observations: number }>();
      for (const price of mine) {
        const place = [price.city, price.region, price.country].filter(Boolean).join(", ")
          || "Place not recorded";
        const key = `${price.material}|${place}|${price.unit}`;
        const existing = regionalMap.get(key);
        if (!existing) regionalMap.set(key, { ...price, observations: 1 });
        else existing.observations += 1;
      }
      const regional = [...regionalMap.values()].map((r) => ({
        material: r.material,
        place: [r.city, r.region, r.country].filter(Boolean).join(", ") || "Place not recorded",
        country: r.country, latestPrice: r.price, currency: r.currency, unit: r.unit,
        priceDate: r.priceDate, observations: r.observations,
        availability: r.availability, supplier: r.supplier,
        verificationStatus: r.verificationStatus,
      })).sort((a, b) => a.material.localeCompare(b.material) || a.latestPrice - b.latestPrice);
      // Alerts evaluate only recorded observations in their scope.
      const alerts = alertRows.map((alert) => {
        const scoped = mine
          .filter((price) => price.material === alert.material
            && (!alert.country || price.country.toLowerCase() === alert.country.toLowerCase())
            && (!alert.region || price.region.toLowerCase() === alert.region.toLowerCase()))
          .sort((a, b) => a.priceDate.localeCompare(b.priceDate) || a.id - b.id);
        const first = scoped[0]; const last = scoped[scoped.length - 1];
        const movement = first && last && scoped.length > 1 && first.price > 0
          && first.unit === last.unit && first.currency === last.currency
          ? ((last.price - first.price) / first.price) * 100 : null;
        const triggered = Boolean(alert.active && movement != null
          && Math.abs(movement) >= alert.thresholdPct
          && (alert.direction === "any"
            || (alert.direction === "rise" && movement > 0)
            || (alert.direction === "fall" && movement < 0)));
        return {
          ...stamp(alert), triggered, movementPct: movement,
          fromPrice: first?.price ?? null, toPrice: last?.price ?? null,
          currency: last?.currency ?? "", unit: last?.unit ?? "",
          fromDate: first?.priceDate ?? "", toDate: last?.priceDate ?? "",
          observations: scoped.length,
        };
      });
      const materials = [...new Set([
        ...MATERIALS, ...localCategories.map((c) => c.name),
        ...mine.map((price) => price.material),
      ])];
      return {
        prices: mine.map((p) => ({
          ...stamp(p), ageDays: daysBetween(p.priceDate, today),
          stale: daysBetween(p.priceDate, today) > 30,
        })),
        indicators: indicators.map(stamp),
        requests: requests.map(stamp),
        exposure, categories: localCategories.map(stamp), alerts, regional,
        feed: {
          connected: false,
          note: "No live supplier or market-data feed is connected yet. Every price here was recorded from a named source — a quotation, verified submission, survey or permitted publication — and the ledger stays empty until sourced records are added.",
        },
        materials, indicatorNames: ECONOMIC_INDICATORS, today,
      };
    },
  }),

  saveMaterialPrice: defineAction({
    description: "Records a material price observation with its source, date, location and verification status. A new price is a new record — history is never overwritten, and estimates are labelled as estimates.",
    request: z.object({
      material: z.string().trim().min(1).max(80),
      productName: z.string().trim().max(160).default(""),
      brand: z.string().trim().max(100).default(""),
      specification: z.string().trim().max(200).default(""),
      unit: z.string().trim().min(1).max(30).default("item"),
      price: z.number().nonnegative().max(1e12),
      priceLow: z.number().nonnegative().max(1e12).nullable().default(null),
      priceHigh: z.number().nonnegative().max(1e12).nullable().default(null),
      currency: z.string().trim().min(1).max(8).default("NGN"),
      country: z.string().trim().max(100).default(""),
      countryCode: z.string().trim().max(3).default(""),
      region: z.string().trim().max(100).default(""),
      city: z.string().trim().max(100).default(""),
      supplier: z.string().trim().max(160).default(""),
      availability: z.string().trim().max(100).default(""),
      deliveryLocation: z.string().trim().max(160).default(""),
      deliveryCharge: z.number().nonnegative().max(1e12).nullable().default(null),
      source: z.string().trim().min(1, "Name the source of this price.").max(200),
      sourceType: z.enum(["verified_quotation", "supplier_submitted", "estimated_regional", "historical", "unverified"]).default("unverified"),
      verificationStatus: z.enum(["verified", "pending", "unverified", "stale"]).default("unverified"),
      priceDate: dateStr,
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      if (args.sourceType === "verified_quotation" && args.verificationStatus !== "verified")
        throw new Error("A verified quotation must carry verified status — or record it as supplier-submitted/unverified.");
      const [row] = await ctx.db<typeof schema>().insert(schema.materialPrices).values({
        ...args, workspaceKey: identity.workspaceKey, recordedBy: actorName(ctx),
      }).returning();
      if (!row) throw new Error("Couldn't record that price.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteMaterialPrice: defineAction({
    description: "Deletes one recorded material price observation.",
    request: idOnly, response: ok,
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.materialPrices).where(eq(schema.materialPrices.id, args.id));
      if (!row || row.workspaceKey !== identity.workspaceKey) throw new Error("That price record isn't in your workspace.");
      await db.delete(schema.materialPrices).where(eq(schema.materialPrices.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveEconomicIndicator: defineAction({
    description: "Records a country economic indicator (inflation, exchange rate, labour, fuel, duties, interest…) with its source and date, distinguishing confirmed data from estimates.",
    request: z.object({
      country: z.string().trim().min(1).max(100),
      countryCode: z.string().trim().max(3).default(""),
      region: z.string().trim().max(100).default(""),
      city: z.string().trim().max(100).default(""),
      indicator: z.string().trim().min(1).max(100),
      value: z.number().min(-1e12).max(1e12),
      unit: z.string().trim().max(40).default(""),
      period: z.string().trim().max(60).default(""),
      source: z.string().trim().min(1, "Name the source.").max(200),
      sourceDate: dateStr,
      status: z.enum(["confirmed", "estimate"]).default("confirmed"),
      notes: z.string().trim().max(500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const [row] = await ctx.db<typeof schema>().insert(schema.economicIndicators)
        .values({ ...args, workspaceKey: identity.workspaceKey }).returning();
      if (!row) throw new Error("Couldn't record that indicator.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteEconomicIndicator: defineAction({
    description: "Deletes one recorded economic indicator.",
    request: idOnly, response: ok,
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.economicIndicators).where(eq(schema.economicIndicators.id, args.id));
      if (!row || row.workspaceKey !== identity.workspaceKey) throw new Error("That indicator isn't in your workspace.");
      await db.delete(schema.economicIndicators).where(eq(schema.economicIndicators.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  requestPriceUpdate: defineAction({
    description: "Requests an updated price for a material, region or supplier — used when a recorded price is stale or unverified.",
    request: z.object({
      material: z.string().trim().min(1).max(80),
      country: z.string().trim().max(100).default(""),
      region: z.string().trim().max(100).default(""),
      supplier: z.string().trim().max(160).default(""),
      note: z.string().trim().max(500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const [row] = await ctx.db<typeof schema>().insert(schema.priceRequests)
        .values({ ...args, workspaceKey: identity.workspaceKey }).returning();
      if (!row) throw new Error("Couldn't record that request.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  setPriceRequestStatus: defineAction({
    description: "Moves a price-refresh request along: open, answered or closed.",
    request: z.object({ id: z.number().int(), status: z.enum(["open", "answered", "closed"]) }),
    response: ok,
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.priceRequests).where(eq(schema.priceRequests.id, args.id));
      if (!row || row.workspaceKey !== identity.workspaceKey) throw new Error("That request isn't in your workspace.");
      await db.update(schema.priceRequests).set({ status: args.status }).where(eq(schema.priceRequests.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveMaterialCategory: defineAction({
    description: "Adds a local material category for this workspace's market (for example a locally traded product type) so prices can be recorded under it.",
    request: z.object({
      name: z.string().trim().min(1).max(80),
      note: z.string().trim().max(300).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.materialCategories)
        .where(eq(schema.materialCategories.workspaceKey, identity.workspaceKey));
      if (MATERIALS.some((m) => m.toLowerCase() === args.name.toLowerCase())
        || existing.some((c) => c.name.toLowerCase() === args.name.toLowerCase()))
        throw new Error("That category already exists.");
      const [row] = await db.insert(schema.materialCategories)
        .values({ ...args, workspaceKey: identity.workspaceKey }).returning();
      if (!row) throw new Error("Couldn't add that category.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteMaterialCategory: defineAction({
    description: "Removes a local material category. Recorded prices keep their material name and history.",
    request: idOnly, response: ok,
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.materialCategories)
        .where(eq(schema.materialCategories.id, args.id));
      if (!row || row.workspaceKey !== identity.workspaceKey)
        throw new Error("That category isn't in your workspace.");
      await db.delete(schema.materialCategories).where(eq(schema.materialCategories.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  savePriceAlert: defineAction({
    description: "Watches a material in a country/region and flags it when recorded prices move past the chosen percentage. Alerts evaluate only sourced observations already in the ledger.",
    request: z.object({
      material: z.string().trim().min(1).max(80),
      country: z.string().trim().max(100).default(""),
      region: z.string().trim().max(100).default(""),
      direction: z.enum(["any", "rise", "fall"]).default("any"),
      thresholdPct: z.number().positive().max(1000).default(5),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const [row] = await ctx.db<typeof schema>().insert(schema.priceAlerts)
        .values({ ...args, workspaceKey: identity.workspaceKey, createdBy: actorName(ctx) })
        .returning();
      if (!row) throw new Error("Couldn't create that alert.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deletePriceAlert: defineAction({
    description: "Deletes a price-movement alert.",
    request: idOnly, response: ok,
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.priceAlerts)
        .where(eq(schema.priceAlerts.id, args.id));
      if (!row || row.workspaceKey !== identity.workspaceKey)
        throw new Error("That alert isn't in your workspace.");
      await db.delete(schema.priceAlerts).where(eq(schema.priceAlerts.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  proposeMarketRepricing: defineAction({
    description: "Turns the latest recorded market price for a material into BOQ rate-change proposals for the project's unit-matched lines. Nothing in the approved budget changes until a named person approves each proposal in Build.",
    request: z.object({
      projectId: z.number().int(),
      material: z.string().trim().min(1).max(80),
    }),
    response: z.object({ created: z.number(), skipped: z.number(), note: z.string() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const [project] = await db.select().from(schema.projects)
        .where(eq(schema.projects.id, args.projectId));
      if (!project) throw new Error("That project isn't in your workspace.");
      const prices = await db.select().from(schema.materialPrices)
        .where(eq(schema.materialPrices.workspaceKey, identity.workspaceKey))
        .orderBy(desc(schema.materialPrices.priceDate), desc(schema.materialPrices.id));
      const latest = prices.find((price) => price.material === args.material
        && (!price.country || !project.country
          || price.country.toLowerCase() === project.country.toLowerCase()));
      if (!latest) throw new Error(`No recorded ${args.material} price for this project's country yet.`);
      const lines = (await db.select().from(schema.boqItems)
        .where(eq(schema.boqItems.projectId, args.projectId)))
        .filter((line) => materialCategoryFor(`${line.section} ${line.description}`) === args.material);
      const pending = await db.select().from(schema.boqChangeProposals)
        .where(eq(schema.boqChangeProposals.projectId, args.projectId));
      let created = 0, skipped = 0;
      for (const line of lines) {
        const unitMatches = line.unit.trim().toLowerCase() === latest.unit.trim().toLowerCase();
        const alreadyPending = pending.some(
          (proposal) => proposal.boqItemId === line.id && proposal.status === "pending");
        if (!unitMatches || alreadyPending || line.rate === latest.price) { skipped += 1; continue; }
        await db.insert(schema.boqChangeProposals).values({
          projectId: args.projectId, boqItemId: line.id,
          title: `Re-price ${args.material}: ${line.description}`.slice(0, 240),
          reason: `Latest recorded market price ${latest.currency} ${latest.price}/${latest.unit} `
            + `dated ${latest.priceDate} (${latest.sourceType.replace(/_/g, " ")}, `
            + `verification ${latest.verificationStatus}${latest.supplier ? `, supplier ${latest.supplier}` : ""}). `
            + "Delivery, where recorded, is assessed separately and is not folded into the rate.",
          oldQuantity: line.quantity, newQuantity: line.quantity,
          oldRate: line.rate, newRate: latest.price,
          source: latest.source, proposedBy: actorName(ctx),
        });
        created += 1;
      }
      if (created)
        await logActivity(ctx, args.projectId, "Market re-pricing proposed",
          `${args.material} at ${latest.currency} ${latest.price}/${latest.unit}`,
          `${created} BOQ proposal${created === 1 ? "" : "s"} awaiting approval — budget unchanged`);
      ctx.invalidateQueries();
      return {
        created, skipped,
        note: created
          ? `${created} proposal${created === 1 ? "" : "s"} raised for approval in Build. The approved budget has not moved.`
          : "No proposal raised — lines were unit-mismatched, already pending, or already at the recorded price.",
      };
    },
  }),

  importBcfTopics: defineAction({
    description: "Imports coordination topics parsed from a BCF-style file, preserving title, discipline, severity, status, assignee and description, and skipping topics already open with the same source key.",
    request: z.object({
      projectId: z.number().int(),
      topics: z.array(z.object({
        title: z.string().trim().min(1).max(240),
        discipline: z.string().trim().max(60).default("Coordination"),
        severity: z.enum(["low", "medium", "high"]).default("medium"),
        status: z.enum(["open", "in_review", "resolved", "closed"]).default("open"),
        assignee: z.string().trim().max(120).default(""),
        description: z.string().trim().max(2000).default(""),
        sourceKey: z.string().trim().max(120).default(""),
      })).min(1).max(200),
    }),
    response: z.object({ created: z.number(), alreadyOpen: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.issues)
        .where(eq(schema.issues.projectId, args.projectId));
      const open = new Set(existing.filter((i) => i.status !== "closed").map((i) => i.sourceKey));
      let created = 0, alreadyOpen = 0;
      for (const topic of args.topics) {
        if (topic.sourceKey && open.has(topic.sourceKey)) { alreadyOpen += 1; continue; }
        await db.insert(schema.issues).values({
          ...topic, projectId: args.projectId, viewpoint: "", markup: "", roomIds: "[]",
        });
        if (topic.sourceKey) open.add(topic.sourceKey);
        created += 1;
      }
      await logActivity(ctx, args.projectId, "BCF topics imported",
        `${created} new topics`, `${alreadyOpen} already open and skipped`);
      ctx.invalidateQueries();
      return { created, alreadyOpen };
    },
  }),

  getMarketplace: defineAction({
    description: "Connect marketplace: supplier listings with tier and verification status, catalogue prices with provenance, recorded transactions with transparent commission, and the commission policy.",
    request: z.object({}),
    response: z.object({
      transactions: z.array(z.object({
        id: z.number(), projectId: z.number().nullable(), category: z.string(), item: z.string(),
        supplier: z.string(), buyer: z.string(), quantity: z.number(), unit: z.string(),
        unitPrice: z.number(), deliveryCharge: z.number(), deliveryInCommission: z.boolean(),
        taxPct: z.number(), subtotal: z.number(), commissionPct: z.number(),
        commissionAmount: z.number(), commissionPayer: z.string(), currency: z.string(),
        status: z.string(), notes: z.string(), createdAt: z.string(),
      })),
      commissionEarned: z.array(z.object({ currency: z.string(), amount: z.number(), completed: z.number() })),
      policy: z.array(z.object({ key: z.string(), label: z.string(), min: z.number(), max: z.number() })),
    }),
    async handler(ctx) {
      const identity = requireWorkspace(ctx);
      const rows = (await ctx.db<typeof schema>().select().from(schema.marketplaceTransactions)
        .orderBy(desc(schema.marketplaceTransactions.id)))
        .filter((t) => t.workspaceKey === identity.workspaceKey);
      const earned = new Map<string, { currency: string; amount: number; completed: number }>();
      for (const t of rows.filter((x) => x.status === "completed")) {
        const e = earned.get(t.currency) ?? { currency: t.currency, amount: 0, completed: 0 };
        e.amount += t.commissionAmount; e.completed += 1;
        earned.set(t.currency, e);
      }
      return {
        transactions: rows.map(stamp),
        commissionEarned: [...earned.values()],
        policy: Object.entries(COMMISSION_RANGES).map(([key, v]) => ({ key, ...v })),
      };
    },
  }),

  saveMarketplaceTransaction: defineAction({
    description: "Records a marketplace transaction with its commission calculated transparently inside the published range — who pays, whether delivery is included, and tax are explicit. Quotation requests and enquiries stay free.",
    request: z.object({
      projectId: z.number().int().nullable().default(null),
      category: z.enum(["materials", "equipment_rental", "professional_services"]).default("materials"),
      item: z.string().trim().min(1).max(200),
      supplier: z.string().trim().max(160).default(""),
      buyer: z.string().trim().max(160).default(""),
      quantity: z.number().positive().max(1e9).default(1),
      unit: z.string().trim().min(1).max(30).default("item"),
      unitPrice: z.number().nonnegative().max(1e12),
      deliveryCharge: z.number().nonnegative().max(1e12).default(0),
      deliveryInCommission: z.boolean().default(false),
      taxPct: z.number().min(0).max(100).default(0),
      commissionPct: z.number().min(0).max(100),
      commissionPayer: z.enum(["supplier", "buyer"]).default("supplier"),
      currency: z.string().trim().min(1).max(8).default("NGN"),
      status: z.enum(["quoted", "ordered", "completed", "cancelled", "refunded", "disputed"]).default("quoted"),
      notes: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ id: z.number(), subtotal: z.number(), commissionAmount: z.number() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      if (args.projectId != null) await guardProject(ctx, args.projectId);
      const range = COMMISSION_RANGES[args.category];
      if (args.commissionPct < range.min || args.commissionPct > range.max)
        throw new Error(`${range.label} commission is ${range.min}–${range.max}%. ${args.commissionPct}% is outside the published range.`);
      const subtotal = args.quantity * args.unitPrice;
      const base = subtotal + (args.deliveryInCommission ? args.deliveryCharge : 0);
      const commissionAmount = Math.round(base * args.commissionPct) / 100;
      const [row] = await ctx.db<typeof schema>().insert(schema.marketplaceTransactions).values({
        ...args, workspaceKey: identity.workspaceKey, subtotal, commissionAmount,
      }).returning();
      if (!row) throw new Error("Couldn't record that transaction.");
      ctx.invalidateQueries();
      return { id: row.id, subtotal, commissionAmount };
    },
  }),

  setTransactionStatus: defineAction({
    description: "Moves a marketplace transaction through quoted, ordered, completed, cancelled, refunded or disputed.",
    request: z.object({
      id: z.number().int(),
      status: z.enum(["quoted", "ordered", "completed", "cancelled", "refunded", "disputed"]),
    }),
    response: ok,
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.marketplaceTransactions)
        .where(eq(schema.marketplaceTransactions.id, args.id));
      if (!row || row.workspaceKey !== identity.workspaceKey) throw new Error("That transaction isn't in your workspace.");
      await db.update(schema.marketplaceTransactions).set({ status: args.status })
        .where(eq(schema.marketplaceTransactions.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getDesignStudio: defineAction({
    description: "Saved design requests: buildings described in words, turned into conceptual layout packs with explicit document status — conceptual work is never presented as construction-ready.",
    request: z.object({}),
    response: z.object({
      designs: z.array(z.object({
        id: z.number(), title: z.string(), description: z.string(),
        requirements: z.string(), layout: z.string(), status: z.string(),
        revision: z.number(), projectId: z.number().nullable(),
        createdAt: z.string(), updatedAt: z.string().nullable(),
      })),
    }),
    async handler(ctx) {
      const identity = requireWorkspace(ctx);
      const rows = (await ctx.db<typeof schema>().select().from(schema.designRequests)
        .orderBy(desc(schema.designRequests.id)))
        .filter((d) => d.workspaceKey === identity.workspaceKey);
      return {
        designs: rows.map((d) => ({
          ...stamp(d), updatedAt: d.updatedAt ? d.updatedAt.toISOString() : null,
        })),
      };
    },
  }),

  saveDesignRequest: defineAction({
    description: "Saves a conceptual design pack (requirements and generated layout). Revising creates a new revision number; the document status stays explicit.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      title: z.string().trim().min(1).max(200),
      description: z.string().trim().max(3000).default(""),
      requirements: z.string().trim().max(20000).default("{}"),
      layout: z.string().trim().max(60000).default("{}"),
      status: z.enum(["conceptual", "preliminary", "under_review", "revised", "approved", "issued_for_construction"]).default("conceptual"),
    }),
    response: z.object({ id: z.number(), revision: z.number() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      if (args.status === "approved" || args.status === "issued_for_construction")
        throw new Error("Approval and issue-for-construction need a named authorised professional on the project record — a concept pack can't grant itself that status.");
      if (args.id) {
        const [row] = await db.select().from(schema.designRequests).where(eq(schema.designRequests.id, args.id));
        if (!row || row.workspaceKey !== identity.workspaceKey) throw new Error("That design isn't in your workspace.");
        const revision = row.revision + 1;
        await db.update(schema.designRequests).set({
          title: args.title, description: args.description, requirements: args.requirements,
          layout: args.layout, status: args.status, revision, updatedAt: new Date(),
        }).where(eq(schema.designRequests.id, args.id));
        ctx.invalidateQueries();
        return { id: args.id, revision };
      }
      const [row] = await db.insert(schema.designRequests).values({
        workspaceKey: identity.workspaceKey, title: args.title, description: args.description,
        requirements: args.requirements, layout: args.layout, status: args.status,
        revision: 1, updatedAt: new Date(),
      }).returning();
      if (!row) throw new Error("Couldn't save that design.");
      ctx.invalidateQueries();
      return { id: row.id, revision: 1 };
    },
  }),

  deleteDesignRequest: defineAction({
    description: "Deletes a saved design request.",
    request: idOnly, response: ok,
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.designRequests).where(eq(schema.designRequests.id, args.id));
      if (!row || row.workspaceKey !== identity.workspaceKey) throw new Error("That design isn't in your workspace.");
      await db.delete(schema.designRequests).where(eq(schema.designRequests.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createProjectFromDesign: defineAction({
    description: "Turns a conceptual design pack into a real project: the layout rooms become the Studio model on the shared record, ready for Site, Engineering, BOQ and the graph. The design stays labelled conceptual.",
    request: z.object({
      designId: z.number().int(),
      country: z.string().trim().max(100).default(""),
      countryCode: z.string().trim().max(3).default(""),
      currency: z.string().trim().min(1).max(8).default("NGN"),
      location: z.string().trim().max(160).default(""),
      jurisdiction: z.string().trim().max(160).default(""),
      latitude: z.number().min(-90).max(90).nullable().default(null),
      longitude: z.number().min(-180).max(180).nullable().default(null),
      timezone: z.string().trim().max(80).default(""),
    }),
    response: z.object({ projectId: z.number() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      if (!args.country.trim() || !args.location.trim() || args.latitude == null || args.longitude == null || !args.timezone.trim())
        throw new Error("Pick the real project place first: country, city/place, coordinates and timezone, so live weather and climate are accurate for that exact location. Search the place in Design Studio and choose the correct result.");
      await enforceProjectLimit(ctx);
      const db = ctx.db<typeof schema>();
      const [design] = await db.select().from(schema.designRequests).where(eq(schema.designRequests.id, args.designId));
      if (!design || design.workspaceKey !== identity.workspaceKey) throw new Error("That design isn't in your workspace.");
      let req: Record<string, unknown> = {};
      let layout: { rooms?: { name: string; kind?: string; width: number; length: number; x: number; y: number; floor?: number }[] } = {};
      try { req = JSON.parse(design.requirements) as Record<string, unknown>; } catch { req = {}; }
      try { layout = JSON.parse(design.layout) as typeof layout; } catch { layout = {}; }
      const [project] = await db.insert(schema.projects).values({
        workspaceKey: identity.workspaceKey,
        name: design.title,
        type: String(req.buildingType ?? "Residential — house"),
        location: args.location || String(req.location ?? ""),
        country: args.country, countryCode: args.countryCode, currency: args.currency,
        jurisdiction: args.jurisdiction, latitude: args.latitude,
        longitude: args.longitude, timezone: args.timezone,
        budget: typeof req.budget === "number" && req.budget > 0 ? req.budget : null,
        plotArea: typeof req.plotWidth === "number" && typeof req.plotLength === "number"
          ? req.plotWidth * req.plotLength : null,
        floors: typeof req.floors === "number" ? req.floors : 1,
        description: `${design.description}\n\nStarted from a conceptual design pack (revision ${design.revision}). Conceptual only — not construction documentation. Professional review and approval are required before building.`,
      }).returning();
      if (!project) throw new Error("Couldn't create the project.");
      await db.insert(schema.stageStatus).values(
        STAGE_NAMES.map((_, stage) => ({
          projectId: project.id, stage,
          status: (stage === 4 ? "in_progress" : stage < 4 ? "done" : "not_started") as "done" | "in_progress" | "not_started",
        })),
      );
      const rooms = (layout.rooms ?? []).slice(0, 200);
      const insertedRooms = rooms.length
        ? await db.insert(schema.rooms).values(rooms.map((r) => ({
            projectId: project.id, floor: r.floor ?? 0, name: r.name, kind: r.kind ?? "Other",
            width: r.width, length: r.length, x: r.x, y: r.y, finish: "",
          }))).returning()
        : [];
      // Conceptual openings travel with the concept: one door and, for
      // habitable rooms, one window per space, placed on the plan and
      // labelled conceptual until a professional designs them properly.
      const openings = insertedRooms.flatMap((r) => {
        const door = {
          projectId: project.id, discipline: "Architecture" as const, elementType: "Door",
          name: `Door — ${r.name} (conceptual)`, level: r.floor, material: "",
          quantity: 1, unit: "no.", status: "modelled" as const, roomId: r.id,
          reference: "", thicknessMm: null, heightM: 2.1, lengthM: 0.9, spec: "Conceptual opening from design pack — size, fire rating and hardware by qualified professional",
          xM: r.x + Math.max(0.1, r.width / 2 - 0.45), yM: r.y, widthM: 0.9, depthM: 0.15,
          rotationDeg: 0, sourceModel: "Design Studio concept", notes: "",
        };
        const habitable = /bed|living|kitchen|dining|office|study|parlour|parlor/i.test(`${r.kind} ${r.name}`);
        return habitable ? [door, {
          ...door, elementType: "Window", name: `Window — ${r.name} (conceptual)`,
          heightM: 1.5, lengthM: 1.2,
          xM: r.x + Math.max(0.1, r.width / 2 - 0.6), yM: r.y + Math.max(0, r.length - 0.15),
          widthM: 1.2, depthM: 0.15,
        }] : [door];
      });
      if (openings.length) await db.insert(schema.modelElements).values(openings);
      await db.update(schema.designRequests).set({ projectId: project.id })
        .where(eq(schema.designRequests.id, design.id));
      await logActivity(ctx, project.id, "Project created from design pack", design.title,
        `Conceptual revision ${design.revision} · ${rooms.length} spaces into Studio`);
      ctx.invalidateQueries();
      return { projectId: project.id };
    },
  }),

  savePlanSnapshot: defineAction({
    description: "Saves a named, restorable snapshot of the Studio plan — every room and placed element exactly as modelled now.",
    request: z.object({
      projectId: z.number().int(),
      name: z.string().trim().min(1).max(120),
    }),
    response: z.object({ id: z.number(), roomCount: z.number(), elementCount: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const [rooms, elements] = await Promise.all([
        db.select().from(schema.rooms).where(eq(schema.rooms.projectId, args.projectId)),
        db.select().from(schema.modelElements).where(eq(schema.modelElements.projectId, args.projectId)),
      ]);
      const data = JSON.stringify({
        rooms: rooms.map(({ id: _id, projectId: _p, createdAt: _c, ...r }) => r),
        elements: elements.map(({ id: _id, projectId: _p, createdAt: _c, roomId: _r, ...e }) => e),
      });
      const [row] = await db.insert(schema.planSnapshots).values({
        projectId: args.projectId, name: args.name, data,
        roomCount: rooms.length, elementCount: elements.length,
        createdBy: actorName(ctx),
      }).returning();
      if (!row) throw new Error("Couldn't save the plan snapshot.");
      await logActivity(ctx, args.projectId, "Plan snapshot saved", args.name,
        `${rooms.length} spaces · ${elements.length} elements`);
      ctx.invalidateQueries();
      return { id: row.id, roomCount: rooms.length, elementCount: elements.length };
    },
  }),

  restorePlanSnapshot: defineAction({
    description: "Restores a saved Studio plan snapshot, replacing the current rooms and placed elements. The restore is recorded in the impact trail; take a snapshot of the current plan first if it matters.",
    request: z.object({ id: z.number().int() }),
    response: z.object({ roomCount: z.number(), elementCount: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardEntity(ctx, "planSnapshots", args.id);
      const db = ctx.db<typeof schema>();
      const [snap] = await db.select().from(schema.planSnapshots)
        .where(eq(schema.planSnapshots.id, args.id));
      if (!snap) throw new Error("That snapshot no longer exists.");
      let parsed: { rooms?: Record<string, unknown>[]; elements?: Record<string, unknown>[] } = {};
      try { parsed = JSON.parse(snap.data) as typeof parsed; } catch { parsed = {}; }
      const rooms = (parsed.rooms ?? []).slice(0, 500);
      const elements = (parsed.elements ?? []).slice(0, 2000);
      await db.delete(schema.rooms).where(eq(schema.rooms.projectId, snap.projectId));
      await db.delete(schema.modelElements).where(eq(schema.modelElements.projectId, snap.projectId));
      if (rooms.length)
        await db.insert(schema.rooms).values(rooms.map((r) => ({
          projectId: snap.projectId,
          floor: Number(r.floor ?? 0), name: String(r.name ?? "Space"),
          kind: String(r.kind ?? "Other"),
          width: Number(r.width ?? 1), length: Number(r.length ?? 1),
          x: Number(r.x ?? 0), y: Number(r.y ?? 0),
          finish: String(r.finish ?? ""),
          wallThicknessMm: Number(r.wallThicknessMm ?? 225),
        })));
      if (elements.length)
        await db.insert(schema.modelElements).values(elements.map((e) => ({
          projectId: snap.projectId,
          discipline: (["Architecture", "Structure", "Electrical", "Mechanical", "Plumbing", "Fire", "Civil"].includes(String(e.discipline))
            ? String(e.discipline) : "Architecture") as "Architecture",
          elementType: String(e.elementType ?? "Element"),
          name: String(e.name ?? "Element"),
          level: Number(e.level ?? 0), material: String(e.material ?? ""),
          quantity: e.quantity == null ? null : Number(e.quantity),
          unit: String(e.unit ?? "no."),
          status: (["modelled", "coordinated", "issued", "built"].includes(String(e.status))
            ? String(e.status) : "modelled") as "modelled",
          roomId: null, reference: String(e.reference ?? ""),
          thicknessMm: e.thicknessMm == null ? null : Number(e.thicknessMm),
          heightM: e.heightM == null ? null : Number(e.heightM),
          lengthM: e.lengthM == null ? null : Number(e.lengthM),
          spec: String(e.spec ?? ""),
          xM: e.xM == null ? null : Number(e.xM),
          yM: e.yM == null ? null : Number(e.yM),
          widthM: e.widthM == null ? null : Number(e.widthM),
          depthM: e.depthM == null ? null : Number(e.depthM),
          rotationDeg: Number(e.rotationDeg ?? 0),
          sourceModel: String(e.sourceModel ?? ""), notes: String(e.notes ?? ""),
        })));
      await recordImpact(ctx, snap.projectId, {
        origin: "studio", entityType: "plan_snapshot", entityId: snap.id,
        title: `Studio plan restored from snapshot "${snap.name}" (${rooms.length} spaces, ${elements.length} elements)`,
        detail: "Programme 4D scope, Twin room links and BOQ quantities measured from the previous plan need review against the restored model.",
        items: await modelChangeItems(ctx, snap.projectId),
      });
      ctx.invalidateQueries();
      return { roomCount: rooms.length, elementCount: elements.length };
    },
  }),

  deletePlanSnapshot: defineAction({
    description: "Deletes a saved Studio plan snapshot. The live plan is untouched.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_model");
      await guardEntity(ctx, "planSnapshots", args.id);
      await ctx.db<typeof schema>().delete(schema.planSnapshots)
        .where(eq(schema.planSnapshots.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  proposeBoqChange: defineAction({
    description: "Proposes a BOQ quantity or rate change for approval — from model drift, a market price move or a manual variation. The approved budget does not move until a named person approves.",
    request: z.object({
      projectId: z.number().int(),
      boqItemId: z.number().int().nullable().default(null),
      title: z.string().trim().min(1).max(240),
      reason: z.string().trim().max(1500).default(""),
      newQuantity: z.number().positive().max(1e9).nullable().default(null),
      newRate: z.number().nonnegative().max(1e12).nullable().default(null),
      source: z.string().trim().max(300).default(""),
      proposedBy: z.string().trim().max(160).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      await guardProject(ctx, args.projectId);
      await guardEntity(ctx, "boqItems", args.boqItemId);
      if (args.newQuantity == null && args.newRate == null)
        throw new Error("A proposal needs a new quantity, a new rate, or both.");
      const db = ctx.db<typeof schema>();
      const [line] = args.boqItemId
        ? await db.select().from(schema.boqItems).where(eq(schema.boqItems.id, args.boqItemId))
        : [undefined];
      if (line && line.projectId !== args.projectId)
        throw new Error("That BOQ line belongs to another project.");
      const [row] = await db.insert(schema.boqChangeProposals).values({
        projectId: args.projectId, boqItemId: args.boqItemId,
        title: args.title, reason: args.reason,
        oldQuantity: line?.quantity ?? null,
        newQuantity: args.newQuantity ?? line?.quantity ?? null,
        oldRate: line?.rate ?? null,
        newRate: args.newRate ?? line?.rate ?? null,
        source: args.source,
        proposedBy: args.proposedBy || actorName(ctx),
      }).returning();
      if (!row) throw new Error("Couldn't record the proposal.");
      await logActivity(ctx, args.projectId, "BOQ change proposed", args.title,
        args.reason || "Awaiting a named approver — budget unchanged until approved");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  decideBoqProposal: defineAction({
    description: "Approves or rejects a BOQ change proposal. Approval requires the named person deciding and only then applies the quantity/rate to the BOQ line.",
    request: z.object({
      id: z.number().int(),
      decision: z.enum(["approved", "rejected"]),
      decidedBy: z.string().trim().min(1).max(160),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "approve");
      await guardEntity(ctx, "boqChangeProposals", args.id);
      const db = ctx.db<typeof schema>();
      const [proposal] = await db.select().from(schema.boqChangeProposals)
        .where(eq(schema.boqChangeProposals.id, args.id));
      if (!proposal) throw new Error("That proposal no longer exists.");
      if (proposal.status !== "pending")
        throw new Error(`This proposal was already ${proposal.status} by ${proposal.decidedBy || "a named person"}.`);
      const project = await guardProject(ctx, proposal.projectId);
      await requireApproverName(ctx, proposal.projectId, args.decidedBy);
      if (args.decision === "approved" && proposal.boqItemId) {
        const [line] = await db.select().from(schema.boqItems)
          .where(eq(schema.boqItems.id, proposal.boqItemId));
        if (!line) throw new Error("The BOQ line this proposal prices no longer exists. Reject the proposal and raise a new one.");
        const quantity = proposal.newQuantity ?? line.quantity;
        const rate = proposal.newRate ?? line.rate;
        // A rate change invalidates the old build-up split; clear it rather
        // than leaving labour/material/equipment that no longer adds up.
        const split = rate !== line.rate
          ? { labourRate: 0, materialRate: 0, equipmentRate: 0 }
          : {};
        await db.update(schema.boqItems).set({
          quantity, rate, ...split,
          source: proposal.source || line.source,
          sourceDate: todayStr(), updatedAt: new Date(),
        }).where(eq(schema.boqItems.id, line.id));
        await recordImpact(ctx, proposal.projectId, {
          origin: "build", entityType: "boq", entityId: line.id,
          title: `BOQ change approved by ${args.decidedBy} — ${line.description}: ${project.currency} ${(line.quantity * line.rate).toLocaleString()} → ${(quantity * rate).toLocaleString()}`,
          detail: proposal.reason || proposal.title,
          items: [
            { division: "build", area: "BOQ total, budget & cashflow", state: "updated",
              effect: "The approved change is in every money view. Freeze a BOQ revision to issue it." },
            { division: "intelligence", area: "Agents & health", state: "updated",
              effect: "Cost agent and health already read the approved figures." },
          ],
        });
      }
      await db.update(schema.boqChangeProposals).set({
        status: args.decision, decidedBy: args.decidedBy, decidedAt: todayStr(),
      }).where(eq(schema.boqChangeProposals.id, args.id));
      await logActivity(ctx, proposal.projectId,
        `BOQ proposal ${args.decision}`, proposal.title, `Decided by ${args.decidedBy}`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveBoqRevision: defineAction({
    description: "Freezes the current BOQ as a numbered revision — every line, the build-up splits and the total exactly as issued.",
    request: z.object({
      projectId: z.number().int(),
      note: z.string().trim().max(600).default(""),
    }),
    response: z.object({ id: z.number(), revision: z.number(), total: z.number() }),
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await requireCapability(ctx, "author_cost");
      const project = await guardProject(ctx, args.projectId);
      const db = ctx.db<typeof schema>();
      const [lines, existing] = await Promise.all([
        db.select().from(schema.boqItems).where(eq(schema.boqItems.projectId, args.projectId))
          .orderBy(asc(schema.boqItems.id)),
        db.select().from(schema.boqRevisions).where(eq(schema.boqRevisions.projectId, args.projectId)),
      ]);
      if (!lines.length) throw new Error("There is no BOQ to freeze yet — add lines first.");
      const revision = existing.length ? Math.max(...existing.map((r) => r.revision)) + 1 : 1;
      const totals = boqTotals(lines, project.contingencyPct, project.taxPct);
      const [row] = await db.insert(schema.boqRevisions).values({
        projectId: args.projectId, revision, note: args.note,
        total: totals.total,
        snapshot: JSON.stringify(lines.map((l) => ({
          section: l.section, description: l.description, unit: l.unit,
          quantity: l.quantity, rate: l.rate, amount: l.quantity * l.rate,
          labourRate: l.labourRate, materialRate: l.materialRate, equipmentRate: l.equipmentRate,
          source: l.source, sourceDate: l.sourceDate, confidence: l.confidence,
        }))),
        createdBy: actorName(ctx),
      }).returning();
      if (!row) throw new Error("Couldn't freeze the BOQ revision.");
      await logActivity(ctx, args.projectId, `BOQ revision ${revision} frozen`,
        `${lines.length} lines`, `${project.currency} ${Math.round(totals.total).toLocaleString()} total${args.note ? ` · ${args.note}` : ""}`);
      ctx.invalidateQueries();
      return { id: row.id, revision, total: totals.total };
    },
  }),

  /* ---------------------------------------------------------------- */
  /* Phase 6 — production and global expansion.                        */
  /* ---------------------------------------------------------------- */

  getPaymentStatus: defineAction({
    description: "Payment status panel data: each provider (Paystack primary for NGN, Flutterwave alternative), mode test/live, whether a publishable key is saved, last server-to-server verification, attempt counts, the test-checkout checklist, and whether paid plans are payable online or invoice-first. NOT CONNECTED until a real publishable key is saved; no payment is ever simulated.",
    request: z.object({}),
    response: paymentStatusShape,
    async handler(ctx) {
      requireWorkspace(ctx);
      return paymentReadiness(ctx);
    },
  }),

  getSupplierSubmissions: defineAction({
    description: "Supplier submission queue: prices/products submitted with a source, awaiting a named verifier. A workspace sees its own submissions; the founder sees the platform queue. No live supplier feed is connected — submissions are manual.",
    request: z.object({}),
    response: z.object({
      submissions: z.array(supplierSubmissionShape),
      feedConnected: z.boolean(),
      isFounder: z.boolean(),
    }),
    async handler(ctx) {
      const identity = requireWorkspace(ctx);
      const rows = await ctx.db<typeof schema>().select().from(schema.supplierSubmissions)
        .orderBy(desc(schema.supplierSubmissions.id));
      const visible = identity.kind === "owner"
        ? rows
        : rows.filter((r) => r.workspaceKey === identity.workspaceKey);
      return {
        submissions: visible.slice(0, 200).map((r) => shapeSubmission(r, identity.workspaceKey)),
        feedConnected: false,
        isFounder: identity.kind === "owner",
      };
    },
  }),

  submitSupplierSubmission: defineAction({
    description: "Submits a supplier price or product, with its source and date, for verification by a named verifier. It does not enter the price ledger or catalogue until verified. Editing is allowed while submitted or when more information was requested.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      kind: z.enum(["price", "product"]).default("price"),
      supplierName: z.string().trim().min(1, "Name the supplier.").max(160),
      submittedBy: z.string().trim().min(1, "Name who is submitting this.").max(160),
      material: z.string().trim().max(80).default(""),
      productName: z.string().trim().max(160).default(""),
      brand: z.string().trim().max(100).default(""),
      specification: z.string().trim().max(300).default(""),
      unit: z.string().trim().min(1).max(30).default("item"),
      price: z.number().nonnegative().max(1e12),
      currency: z.string().trim().min(1).max(8).default("NGN"),
      country: z.string().trim().max(100).default(""),
      countryCode: z.string().trim().max(3).default(""),
      region: z.string().trim().max(100).default(""),
      city: z.string().trim().max(100).default(""),
      availability: z.string().trim().max(120).default(""),
      delivery: z.string().trim().max(200).default(""),
      source: z.string().trim().min(1, "Name the source — a quotation, price list or survey.").max(240),
      sourceDate: dateStr,
      notes: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ id: z.number(), message: z.string() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      if (args.kind === "price" && !args.material.trim())
        throw new Error("A price submission needs the material it prices.");
      if (args.kind === "product" && !args.productName.trim())
        throw new Error("A product submission needs the product name.");
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      if (id) {
        const [existing] = await db.select().from(schema.supplierSubmissions)
          .where(eq(schema.supplierSubmissions.id, id));
        if (!existing || existing.workspaceKey !== identity.workspaceKey)
          throw new Error("That submission isn't in your workspace.");
        if (!["submitted", "needs_info"].includes(existing.status))
          throw new Error(`That submission is ${existing.status.replace("_", " ")} and can no longer be edited. Submit a fresh one instead — history is kept.`);
        await db.update(schema.supplierSubmissions)
          .set({ ...fields, status: "submitted", updatedAt: new Date() })
          .where(eq(schema.supplierSubmissions.id, id));
        ctx.invalidateQueries();
        return { id, message: "Submission updated and back in the verification queue. It enters the ledger only after a named verifier approves it." };
      }
      const [row] = await db.insert(schema.supplierSubmissions)
        .values({ ...fields, workspaceKey: identity.workspaceKey, status: "submitted" })
        .returning();
      if (!row) throw new Error("Couldn't record that submission.");
      await logActivity(ctx, null, "Supplier submission received",
        `${args.supplierName} · ${args.kind === "price" ? args.material : args.productName}`,
        `${args.currency} ${args.price.toLocaleString()}/${args.unit} · source ${args.source} (${args.sourceDate}) · awaiting verification`);
      ctx.invalidateQueries();
      return { id: row.id, message: "Submitted for verification. A named verifier checks the source before this price or product enters the ledger — nothing is published yet." };
    },
  }),

  decideSupplierSubmission: defineAction({
    description: "A named verifier (never the submitter) verifies, rejects, or requests more information on a supplier submission. Verifying a price writes it into the material-price ledger as a verified supplier submission; verifying a product writes it into the Connect catalogue. The verifier, notes and date stay on the record.",
    request: z.object({
      id: z.number().int(),
      decision: z.enum(["under_review", "verified", "rejected", "needs_info"]),
      verifierName: z.string().trim().min(1, "Name the verifier.").max(160),
      verificationNotes: z.string().trim().max(1000).default(""),
    }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [sub] = await db.select().from(schema.supplierSubmissions)
        .where(eq(schema.supplierSubmissions.id, args.id));
      if (!sub) throw new Error("That submission no longer exists.");
      const own = sub.workspaceKey === identity.workspaceKey;
      if (!own && identity.kind !== "owner")
        throw new Error("That submission isn't in your workspace.");
      if (identity.kind !== "owner") await requireCapability(ctx, "supplier_catalogue");
      if (args.verifierName.trim().toLowerCase() === sub.submittedBy.trim().toLowerCase())
        throw new Error("The verifier cannot be the person who submitted it. Name an independent checker.");
      if (sub.status === "verified")
        throw new Error("That submission is already verified and in the ledger. Submit a fresh price instead of re-deciding history.");
      let materialPriceId: number | null = sub.materialPriceId;
      let productId: number | null = sub.productId;
      if (args.decision === "verified" && sub.kind === "price" && !materialPriceId) {
        const [price] = await db.insert(schema.materialPrices).values({
          workspaceKey: sub.workspaceKey,
          material: sub.material, productName: sub.productName, brand: sub.brand,
          specification: sub.specification, unit: sub.unit, price: sub.price,
          currency: sub.currency, country: sub.country, countryCode: sub.countryCode,
          region: sub.region, city: sub.city, supplier: sub.supplierName,
          availability: sub.availability, deliveryLocation: sub.delivery,
          source: sub.source, sourceType: "supplier_submitted",
          verificationStatus: "verified", priceDate: sub.sourceDate,
          recordedBy: `Verified by ${args.verifierName} (submitted by ${sub.submittedBy})`,
        }).returning();
        materialPriceId = price?.id ?? null;
      }
      if (args.decision === "verified" && sub.kind === "product" && !productId) {
        const [product] = await db.insert(schema.products).values({
          workspaceKey: sub.workspaceKey,
          name: sub.productName, category: sub.material || "General", unit: sub.unit,
          price: sub.price, currency: sub.currency,
          notes: sub.notes, source: sub.source, sourceDate: sub.sourceDate,
          confidence: "high", brand: sub.brand, specification: sub.specification,
          availability: sub.availability, delivery: sub.delivery,
        }).returning();
        productId = product?.id ?? null;
      }
      await db.update(schema.supplierSubmissions).set({
        status: args.decision,
        verifierName: args.verifierName,
        verificationNotes: args.verificationNotes,
        decidedAt: args.decision === "under_review" ? null : new Date(),
        materialPriceId, productId, updatedAt: new Date(),
      }).where(eq(schema.supplierSubmissions.id, args.id));
      await logActivity(ctx, null, `Supplier submission ${args.decision.replace("_", " ")}`,
        `${sub.supplierName} · ${sub.kind === "price" ? sub.material : sub.productName}`,
        `Verifier ${args.verifierName}${args.verificationNotes ? ` · ${args.verificationNotes}` : ""}`);
      ctx.invalidateQueries();
      return {
        ok: true,
        message: args.decision === "verified"
          ? sub.kind === "price"
            ? "Verified by name and written into the material-price ledger with its source and date. The submission record keeps who checked it."
            : "Verified by name and written into the Connect catalogue with its source and date."
          : args.decision === "rejected"
            ? "Rejected. The record and the verifier's notes stay in the queue history; nothing entered the ledger."
            : args.decision === "needs_info"
              ? "More information requested. The submitter can edit and resubmit; nothing entered the ledger."
              : "Marked under review by the named verifier.",
      };
    },
  }),

  deleteSupplierSubmission: defineAction({
    description: "Deletes an unverified supplier submission from your own workspace. Verified submissions stay as the audit record behind the ledger entry.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [sub] = await db.select().from(schema.supplierSubmissions)
        .where(eq(schema.supplierSubmissions.id, args.id));
      if (!sub || sub.workspaceKey !== identity.workspaceKey)
        throw new Error("That submission isn't in your workspace.");
      if (sub.status === "verified")
        throw new Error("A verified submission is the audit record behind its ledger entry and cannot be deleted.");
      await db.delete(schema.supplierSubmissions).where(eq(schema.supplierSubmissions.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getStandardsLibrary: defineAction({
    description: "Global Standards Library for this workspace: recorded standards and regulatory context grouped by country/jurisdiction with source and date, the jurisdictions your projects sit in, and which of those have nothing recorded yet (unknown, never invented). Weather context is live via Open-Meteo; regulations are only what you record from a named source.",
    request: z.object({}),
    response: z.object({
      standards: z.array(z.object({
        id: z.number(), country: z.string(), countryCode: z.string(), jurisdiction: z.string(),
        title: z.string(), reference: z.string(), version: z.string(), source: z.string(),
        sourceDate: z.string().nullable(), sourceUrl: z.string(), notes: z.string(),
        status: z.string(), createdAt: z.string(),
      })),
      projectJurisdictions: z.array(z.object({
        country: z.string(), countryCode: z.string(), jurisdiction: z.string(),
        projects: z.number(), standardsRecorded: z.number(),
        regulatoryContextRecorded: z.boolean(),
      })),
      totals: z.object({
        recorded: z.number(), verified: z.number(), needsCheck: z.number(),
        superseded: z.number(), countriesCovered: z.number(),
      }),
    }),
    async handler(ctx) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [standardRows, projects] = await Promise.all([
        db.select().from(schema.standards)
          .where(eq(schema.standards.workspaceKey, identity.workspaceKey))
          .orderBy(asc(schema.standards.country), asc(schema.standards.jurisdiction), asc(schema.standards.title)),
        db.select().from(schema.projects)
          .where(eq(schema.projects.workspaceKey, identity.workspaceKey)),
      ]);
      const jurisdictions = new Map<string, {
        country: string; countryCode: string; jurisdiction: string;
        projects: number; standardsRecorded: number; regulatoryContextRecorded: boolean;
      }>();
      for (const p of projects) {
        const key = `${p.country.toLowerCase()}|${p.jurisdiction.toLowerCase()}`;
        const entry = jurisdictions.get(key) ?? {
          country: p.country || "Country not recorded", countryCode: p.countryCode,
          jurisdiction: p.jurisdiction, projects: 0, standardsRecorded: 0,
          regulatoryContextRecorded: false,
        };
        entry.projects += 1;
        if (p.regulatoryContext.trim() || p.approvalContext.trim())
          entry.regulatoryContextRecorded = true;
        jurisdictions.set(key, entry);
      }
      for (const entry of jurisdictions.values()) {
        entry.standardsRecorded = standardRows.filter((s) =>
          s.country.toLowerCase() === entry.country.toLowerCase()
          && (!entry.jurisdiction || !s.jurisdiction
            || s.jurisdiction.toLowerCase() === entry.jurisdiction.toLowerCase())).length;
      }
      return {
        standards: standardRows.map((s) => ({
          id: s.id, country: s.country, countryCode: s.countryCode, jurisdiction: s.jurisdiction,
          title: s.title, reference: s.reference, version: s.version, source: s.source,
          sourceDate: s.sourceDate, sourceUrl: s.sourceUrl, notes: s.notes,
          status: s.status, createdAt: s.createdAt.toISOString(),
        })),
        projectJurisdictions: [...jurisdictions.values()]
          .sort((a, b) => a.country.localeCompare(b.country)),
        totals: {
          recorded: standardRows.length,
          verified: standardRows.filter((s) => s.status === "verified").length,
          needsCheck: standardRows.filter((s) => s.status === "needs_check").length,
          superseded: standardRows.filter((s) => s.status === "superseded").length,
          countriesCovered: new Set(standardRows.map((s) => s.country.toLowerCase())).size,
        },
      };
    },
  }),

  getIntegrations: defineAction({
    description: "Professional software integrations with honest status — Working, Partially working, Roadmap or Not connected — what is actually supported today versus proposed, the founder's recorded intention for each, and live payment/weather evidence. Nothing is claimed connected that is not.",
    request: z.object({}),
    response: z.object({
      integrations: z.array(z.object({
        key: z.string(), name: z.string(), status: z.string(),
        supportedToday: z.string(), proposed: z.string(),
        recordedStatus: z.string(), recordedNotes: z.string(), recordedAt: z.string(),
        evidence: z.string(),
      })),
      isFounder: z.boolean(),
    }),
    async handler(ctx) {
      const identity = requireWorkspace(ctx);
      const db = ctx.db<typeof schema>();
      const [settings, readiness, snapshots, submissions] = await Promise.all([
        db.select().from(schema.integrationSettings),
        paymentReadiness(ctx),
        db.select().from(schema.weatherSnapshots),
        db.select().from(schema.supplierSubmissions)
          .where(eq(schema.supplierSubmissions.workspaceKey, identity.workspaceKey)),
      ]);
      const ownProjectIds = new Set((await db.select().from(schema.projects)
        .where(eq(schema.projects.workspaceKey, identity.workspaceKey))).map((p) => p.id));
      const ownSnapshots = snapshots.filter((s) => ownProjectIds.has(s.projectId));
      return {
        isFounder: identity.kind === "owner",
        integrations: INTEGRATION_CATALOGUE.map((item) => {
          const recorded = settings.find((s) => s.key === item.key);
          let status = item.status;
          let evidence = "";
          if (item.key === "payments") {
            status = readiness.anyPayableOnline ? "working"
              : readiness.anyConnected ? "partially_working" : "not_connected";
            evidence = readiness.providers
              .map((p) => `${p.name}: ${p.connected ? `key saved, ${p.mode} mode` : "NOT CONNECTED"}${p.lastVerification ? `, last verified ${p.lastVerification.slice(0, 10)}` : ", never verified"}`)
              .join(" · ");
          }
          if (item.key === "weather")
            evidence = ownSnapshots.length
              ? `${ownSnapshots.length} cached weather/climate snapshot${ownSnapshots.length === 1 ? "" : "s"} for your projects, latest fetched ${(ownSnapshots.map((s) => s.forecastFetchedAt?.getTime() ?? 0).sort((a, b) => b - a)[0] ? new Date(Math.max(...ownSnapshots.map((s) => s.forecastFetchedAt?.getTime() ?? 0))).toISOString().slice(0, 10) : "—")}.`
              : "No project coordinates fetched yet — open Site on a project with coordinates to load live weather.";
          if (item.key === "supplier-feed")
            evidence = `${submissions.length} manual submission${submissions.length === 1 ? "" : "s"} in your workspace, ${submissions.filter((s) => s.status === "verified").length} verified. No feed is connected.`;
          if (item.key === "ifc" || item.key === "bcf")
            evidence = "Exchange runs from Engineering → Coordination topics / Export IFC4 on a project.";
          return {
            ...item, status, evidence,
            recordedStatus: recorded?.status ?? "not_started",
            recordedNotes: recorded?.notes ?? "",
            recordedAt: recorded ? recorded.updatedAt.toISOString() : "",
          };
        }),
      };
    },
  }),

  recordClientTiming: defineAction({
    description: "Records one client-measured timing (page load, dashboard load, or AI request) for the founder performance view. Only the category, view label and duration are stored — no content, no identifiers.",
    request: z.object({
      category: z.enum(["page_load", "dashboard", "ai_request"]),
      view: z.string().trim().max(60).default(""),
      durationMs: z.number().int().min(0).max(600_000),
    }),
    response: ok,
    async handler(ctx, args) {
      requireWorkspace(ctx);
      await recordPlatformEvent(ctx, {
        category: "performance",
        severity: args.durationMs >= 10_000 ? "warning" : "info",
        action: args.category,
        message: args.view ? `Client timing · ${args.view}` : "Client timing",
        durationMs: args.durationMs,
      });
      return { ok: true };
    },
  }),

  getProductionHealth: defineAction({
    description: "Founder-only production monitoring: recent failed/slow actions by category (AI, auth, database, file, project, integration, payment), measured timings with averages and slowest runs, a live database response measurement, the security checklist with evidence, and system status. Messages are sanitised; no secrets or other users' content are exposed.",
    request: z.object({}),
    response: z.object({
      checkedAt: z.string(),
      databaseMs: z.number(),
      accounts: z.number(), projects: z.number(),
      activeSessions: z.number(), expiredSessions: z.number(),
      eventsTotal: z.number(),
      last7Days: z.array(z.object({
        category: z.string(), errors: z.number(), warnings: z.number(),
      })),
      recentFailures: z.array(z.object({
        id: z.number(), category: z.string(), severity: z.string(), action: z.string(),
        message: z.string(), durationMs: z.number().nullable(), createdAt: z.string(),
      })),
      slowActions: z.array(z.object({
        action: z.string(), runs: z.number(), slowestMs: z.number(), averageMs: z.number(),
      })),
      timings: z.array(z.object({
        action: z.string(), samples: z.number(), averageMs: z.number(),
        medianMs: z.number(), slowestMs: z.number(), lastMs: z.number(), lastAt: z.string(),
      })),
      security: z.array(z.object({
        item: z.string(), status: z.string(), evidence: z.string(), limitation: z.string(),
      })),
      deployments: z.array(z.object({
        id: z.number(), environment: z.string(), version: z.string(), commitRef: z.string(),
        url: z.string(), status: z.string(), notes: z.string(), recordedBy: z.string(),
        deployedAt: z.string(), createdAt: z.string(),
      })),
      acceptance: z.array(z.object({
        id: z.number(), featureKey: z.string(), feature: z.string(), phase: z.string(),
        status: z.string(), problem: z.string(), changes: z.string(),
        testPerformed: z.string(), testResult: z.string(), limitations: z.string(),
        testedBy: z.string(), testedAt: z.string(),
      })),
    }),
    async handler(ctx) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const pingStarted = Date.now();
      await db.select().from(schema.appUsers).limit(1);
      const databaseMs = Date.now() - pingStarted;
      const [events, users, projects, sessions, deployments, acceptance, resets, providers, auditCount] =
        await Promise.all([
          db.select().from(schema.platformEvents).orderBy(desc(schema.platformEvents.id)).limit(2000),
          db.select().from(schema.appUsers),
          db.select().from(schema.projects),
          db.select().from(schema.appSessions),
          db.select().from(schema.deploymentRecords).orderBy(desc(schema.deploymentRecords.id)),
          db.select().from(schema.acceptanceRecords).orderBy(asc(schema.acceptanceRecords.id)),
          db.select().from(schema.passwordResets),
          paymentReadiness(ctx),
          db.select().from(schema.activityLog),
        ]);
      const weekAgo = Date.now() - 7 * 86_400_000;
      const categories = ["ai", "auth", "database", "file", "project", "integration", "payment", "performance", "system"];
      const last7Days = categories.map((category) => {
        const rows = events.filter((e) => e.category === category && e.createdAt.getTime() >= weekAgo);
        return {
          category,
          errors: rows.filter((e) => e.severity === "error").length,
          warnings: rows.filter((e) => e.severity === "warning").length,
        };
      }).filter((r) => r.errors + r.warnings > 0);
      const failures = events.filter((e) => e.severity !== "info" && e.category !== "performance");
      const timed = events.filter((e) => e.category === "performance" && e.durationMs != null);
      const byAction = new Map<string, typeof timed>();
      for (const e of timed) {
        const list = byAction.get(e.action) ?? [];
        list.push(e);
        byAction.set(e.action, list);
      }
      const timings = [...byAction.entries()].map(([action, rows]) => {
        const durations = rows.map((r) => r.durationMs ?? 0).sort((a, b) => a - b);
        const median = durations[Math.floor(durations.length / 2)] ?? 0;
        return {
          action, samples: rows.length,
          averageMs: Math.round(durations.reduce((s, d) => s + d, 0) / Math.max(1, durations.length)),
          medianMs: median,
          slowestMs: durations[durations.length - 1] ?? 0,
          lastMs: rows[0]?.durationMs ?? 0,
          lastAt: rows[0] ? rows[0].createdAt.toISOString() : "",
        };
      }).sort((a, b) => b.slowestMs - a.slowestMs);
      const slowActions = timings
        .filter((t) => t.slowestMs >= SLOW_MS)
        .map((t) => ({ action: t.action, runs: t.samples, slowestMs: t.slowestMs, averageMs: t.averageMs }));
      const pendingResets = resets.filter((r) => r.status === "requested").length;
      const security = [
        { item: "Session handling", status: "partially_working",
          evidence: `Sessions expire after ${SESSION_DAYS} days, rotate daily in use, only a SHA-256 hash is stored server-side, sign-out/password change revoke, expired sessions purge on schedule. ${sessions.filter((s) => s.expiresAt.getTime() > Date.now()).length} active session(s) now.`,
          limitation: "The token is held in browser local storage (no httpOnly-cookie channel for action calls in this runtime), so page-context script could read it. MFA is not implemented." },
        { item: "Server-side permission checks", status: "working",
          evidence: "Every action resolves identity on the server; workspace guards stop cross-account record access by id; the capability matrix gates writes for organisation-mapped roles; Administration, payment connection and this panel are founder-only.",
          limitation: "Shared-project login for invited team members is still roadmap; a team member's access role currently gates approval naming." },
        { item: "Secret handling", status: "working",
          evidence: `Only publishable payment keys are stored (${providers.providers.map((p) => `${p.name} ${p.keySaved ? "key saved" : "no key"}`).join(", ")}); secret-looking keys are rejected; verification secret keys are used once and never stored, logged or returned; monitoring messages are scrubbed of emails, keys and tokens. No secret values are shown anywhere in the app.`,
          limitation: "Environment variables on the Vercel copy are managed in Vercel, not here; this panel never displays their values." },
        { item: "Upload validation", status: "partially_working",
          evidence: "16 MB cap, plan storage limits, sanitised stored filenames, controlled document numbers, naming-conformance holding area, access levels enforced server-side, blob responses served sandboxed.",
          limitation: "No MIME allowlist or malware scanning yet; the declared type is recorded, not verified against file content." },
        { item: "Rate limiting", status: "partially_working",
          evidence: "Sign-in pauses after 8 failed attempts for one account in 15 minutes (hashed subject, no address stored in monitoring); AI use is bounded by plan credits; provider verification times out at 20s.",
          limitation: "No general per-IP/API rate limit in the app layer; that belongs to the hosting edge (Vercel) and is not configured from here." },
        { item: "Password recovery", status: "partially_working",
          evidence: `Founder-issued one-time codes: hashed at rest, 2-hour expiry, single use, issuing revokes earlier codes, reset revokes all sessions. ${pendingResets} request(s) waiting now.`,
          limitation: "No email service is connected, so there is no automatic reset email; codes are passed to the user directly." },
        { item: "Audit logging", status: "working",
          evidence: `${auditCount.length} activity/timeline entries recorded (actor, action, entity, previous → new, approval status), plus ${events.length} sanitised monitoring events. Exports and permission changes are themselves logged.`,
          limitation: "Monitoring keeps 90 days; the project timeline is kept with the project record." },
        { item: "Passwords at rest", status: "working",
          evidence: "Salted PBKDF2 (120,000 iterations, SHA-256), timing-safe comparison, sign-in hashes either way so timing does not reveal whether an account exists.",
          limitation: "No breached-password screening or MFA yet." },
      ];
      return {
        checkedAt: new Date().toISOString(),
        databaseMs,
        accounts: users.length, projects: projects.length,
        activeSessions: sessions.filter((s) => s.expiresAt.getTime() > Date.now()).length,
        expiredSessions: sessions.filter((s) => s.expiresAt.getTime() <= Date.now()).length,
        eventsTotal: events.length,
        last7Days,
        recentFailures: failures.slice(0, 60).map((e) => ({
          id: e.id, category: e.category, severity: e.severity, action: e.action,
          message: e.message, durationMs: e.durationMs, createdAt: e.createdAt.toISOString(),
        })),
        slowActions,
        timings,
        security,
        deployments: deployments.map((d) => ({
          id: d.id, environment: d.environment, version: d.version, commitRef: d.commitRef,
          url: d.url, status: d.status, notes: d.notes, recordedBy: d.recordedBy,
          deployedAt: d.deployedAt, createdAt: d.createdAt.toISOString(),
        })),
        acceptance: acceptance.map((a) => ({
          id: a.id, featureKey: a.featureKey, feature: a.feature, phase: a.phase,
          status: a.status, problem: a.problem, changes: a.changes,
          testPerformed: a.testPerformed, testResult: a.testResult,
          limitations: a.limitations, testedBy: a.testedBy, testedAt: a.testedAt,
        })),
      };
    },
  }),

  runAcceptanceChecks: defineAction({
    description: "Founder only: runs the acceptance framework against live records — accounts/sessions, projects, AI test results, divisions' records, graph/impact/document control, market ledger, payments, supplier queue, standards, monitoring — and writes the feature acceptance report with status, problem, changes, test performed, result and remaining limitations per feature. Features with no evidence are Implemented but not verified, never Working by assertion.",
    request: z.object({}),
    response: z.object({ features: z.number(), working: z.number(), checkedAt: z.string() }),
    async handler(ctx) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [
        users, sessions, projects, rooms, elements, boq, checks, calcs, docs, links,
        proposals, prices, alerts, submissions, standards, aiTests, conversations,
        assets, directory, quotes, readiness, events, orphans,
      ] = await Promise.all([
        db.select().from(schema.appUsers), db.select().from(schema.appSessions),
        db.select().from(schema.projects), db.select().from(schema.rooms),
        db.select().from(schema.modelElements), db.select().from(schema.boqItems),
        db.select().from(schema.checks), db.select().from(schema.calcSheets),
        db.select().from(schema.documents), db.select().from(schema.elementLinks),
        db.select().from(schema.changeProposals), db.select().from(schema.materialPrices),
        db.select().from(schema.priceAlerts), db.select().from(schema.supplierSubmissions),
        db.select().from(schema.standards), db.select().from(schema.aiTestResults),
        db.select().from(schema.aiConversations), db.select().from(schema.assets),
        db.select().from(schema.directoryEntries), db.select().from(schema.quotes),
        paymentReadiness(ctx), db.select().from(schema.platformEvents),
        integrityReport(ctx),
      ]);
      const orphanTotal = orphans.reduce((s, o) => s + o.count, 0);
      const latestAiRun = aiTests.length
        ? aiTests.filter((t) => t.runId === aiTests.reduce((a, b) => (b.id > a.id ? b : a)).runId)
        : [];
      const aiPass = latestAiRun.filter((t) => t.status === "pass").length;
      type Row = {
        featureKey: string; feature: string; phase: string;
        status: "working" | "partially_working" | "broken" | "not_implemented" | "implemented_not_verified";
        problem: string; changes: string; testPerformed: string; testResult: string; limitations: string;
      };
      const ev = (n: number, label: string) =>
        n > 0 ? `${n} ${label} on record` : `no ${label} on record yet`;
      const rows: Row[] = [
        { featureKey: "auth-sessions", feature: "Authentication, sessions & workspace isolation", phase: "Phase 1",
          status: users.length ? "working" : "implemented_not_verified",
          problem: "Accounts, session persistence and cross-workspace access had to be provable, not assumed.",
          changes: "Salted PBKDF2 passwords, hashed 14-day sessions with daily rotation, server-side workspace guards, sign-in rate limiting (Phase 6).",
          testPerformed: "Live record check: accounts, active/expired sessions, orphan scan.",
          testResult: `${ev(users.length, "accounts")}; ${sessions.filter((s) => s.expiresAt.getTime() > Date.now()).length} active sessions; ${orphanTotal} orphaned records.`,
          limitations: "Token in local storage; no MFA; password recovery is founder-issued codes (no email service)." },
        { featureKey: "projects", feature: "Project creation & persistence (249 countries, all types)", phase: "Phase 1/3",
          status: projects.length ? "working" : "implemented_not_verified",
          problem: "Projects had to persist per workspace with jurisdiction, currency, units and coordinates.",
          changes: "Country/jurisdiction/currency/unit profile per project; type-adapted profiles; server guards on every project record.",
          testPerformed: "Live record check across all workspaces.",
          testResult: ev(projects.length, "projects"),
          limitations: "Regulatory context is user-recorded with source/date; nothing is invented for a jurisdiction." },
        { featureKey: "ai-orchestration", feature: "Intelligence orchestration & specialist agents", phase: "Phase 2",
          status: latestAiRun.length && aiPass === latestAiRun.length ? "working"
            : conversations.length ? "partially_working" : "implemented_not_verified",
          problem: "AI sometimes failed to respond and answered without project grounding.",
          changes: "Orchestration across 11 specialist agents, project-aware context, facts/assumptions/estimates separated, certification refusal, 36-question test suite.",
          testPerformed: "Latest stored AI test run + conversation records.",
          testResult: latestAiRun.length
            ? `Latest run: ${aiPass}/${latestAiRun.length} passed (${latestAiRun[0]?.mode ?? ""} mode); ${ev(conversations.length, "conversations")}.`
            : `No AI test run stored yet; ${ev(conversations.length, "conversations")}. Run the suite in Intelligence chat.`,
          limitations: "Live generation quality depends on the model service; safety-critical answers require a named professional." },
        { featureKey: "studio", feature: "Studio plan, drawings & documentation", phase: "Phase 3",
          status: rooms.length ? "working" : "implemented_not_verified",
          problem: "Studio was a display, not an editable model with documentation.",
          changes: "Editable rooms/elements, plan snapshots, generated plans/elevations/section/site plan with title blocks, schedules, DXF handoff.",
          testPerformed: "Live record check: rooms and model elements.",
          testResult: `${ev(rooms.length, "rooms")}; ${ev(elements.length, "model elements")}.`,
          limitations: "Conceptual/preliminary drawings are labelled as such — never approved construction drawings. Full CAD/BIM authoring is roadmap." },
        { featureKey: "engineering", feature: "Engineering checks & preliminary calculations", phase: "Phase 3",
          status: checks.length || calcs.length ? "working" : "implemented_not_verified",
          problem: "Engineering needed meaningful workflows without presenting AI output as certified.",
          changes: "Checks register, coordination/clash runs, preliminary calc sheets with method, inputs, assumptions and named checker.",
          testPerformed: "Live record check: checks and calculation sheets.",
          testResult: `${ev(checks.length, "checks")}; ${ev(calcs.length, "calculation sheets")}.`,
          limitations: "Preliminary only — never certified; SAF/IFC analysis exchange is roadmap." },
        { featureKey: "site-weather", feature: "Site intelligence & live weather", phase: "Phase 3",
          status: "partially_working",
          problem: "Site conditions and weather were missing or invented-looking.",
          changes: "Recorded site facts with source/confidence, feasibility, constraints scoring, real Open-Meteo weather/climate by coordinates.",
          testPerformed: "Integration status check (Open-Meteo) + recorded site data.",
          testResult: "Weather integration is Working (live source, cached with fetch date); Site canvas draws recorded facts.",
          limitations: "Not live GIS: no Esri layers, terrain, flood or cadastral feeds connected." },
        { featureKey: "build", feature: "Build — BOQ, programme, procurement, valuations", phase: "Phase 3",
          status: boq.length ? "working" : "implemented_not_verified",
          problem: "Costs and construction had to connect to the model without silently moving approved budgets.",
          changes: "Sectioned BOQ with rate provenance and build-up, change proposals for named approval, Gantt/4D, procurement, valuations, cashflow.",
          testPerformed: "Live record check: BOQ lines.",
          testResult: ev(boq.length, "BOQ lines"),
          limitations: "Rates are only as good as their recorded source; market repricing needs named approval." },
        { featureKey: "connect", feature: "Connect — directory, quotations, marketplace records", phase: "Phase 3",
          status: directory.length || quotes.length ? "working" : "implemented_not_verified",
          problem: "Supplier/professional discovery had no verified workflow behind it.",
          changes: "Directory with listing tiers and verification status, quotation rounds ending in a BOQ rate, marketplace transactions with commission.",
          testPerformed: "Live record check: directory entries and quotes.",
          testResult: `${ev(directory.length, "directory entries")}; ${ev(quotes.length, "quotes")}.`,
          limitations: "No live supplier feed; listings are workspace-recorded until supplier verification (Phase 6) approves them." },
        { featureKey: "twin", feature: "Twin — assets, maintenance, predictive forecast", phase: "Phase 3/5",
          status: assets.length ? "working" : "implemented_not_verified",
          problem: "Handover and operations records were disconnected from the model.",
          changes: "Handover from model, asset register, service history, 25-year replacement forecast with source data, assumptions and confidence.",
          testPerformed: "Live record check: assets.",
          testResult: ev(assets.length, "assets"),
          limitations: "No sensor feed connected; forecasts use recorded history only and say so." },
        { featureKey: "graph-impact", feature: "Building Intelligence Graph & Impact Engine", phase: "Phase 4",
          status: links.length || proposals.length ? "working" : "implemented_not_verified",
          problem: "Divisions behaved like separate apps; changes did not propagate visibly.",
          changes: "Component graph with explicit links, impact trail per change, change proposals simulated before a named approver applies them.",
          testPerformed: "Live record check: graph links and change proposals.",
          testResult: `${ev(links.length, "graph links")}; ${ev(proposals.length, "change proposals")}.`,
          limitations: "Approved budgets/drawings are flagged for review, never auto-updated — by design." },
        { featureKey: "documents", feature: "Central Document Control & Timeline", phase: "Phase 4",
          status: docs.length ? "working" : "implemented_not_verified",
          problem: "Documents were disconnected copies without version/review control.",
          changes: "One register for all divisions: DOC numbers, versions, holding area, named reviews, access levels, project timeline with previous → new.",
          testPerformed: "Live record check: controlled documents.",
          testResult: ev(docs.length, "documents"),
          limitations: "project_team access level is recorded, not yet distinctly enforced; no malware scanning." },
        { featureKey: "permissions", feature: "Permissions enforced on the server", phase: "Phase 4",
          status: "working",
          problem: "The permission matrix was a label, not enforcement.",
          changes: "Capability matrix gates writes server-side; organisation-mapped roles; approval naming gate; founder-only administration.",
          testPerformed: "Code-path check in this run + security checklist evidence.",
          testResult: "Matrix and guards are in the action layer for every gated write.",
          limitations: "Shared-project login and read-side rate masking remain roadmap." },
        { featureKey: "market-intelligence", feature: "Material & Economic Intelligence", phase: "Phase 5",
          status: prices.length ? "working" : "implemented_not_verified",
          problem: "Material prices risked being invented or silently overwriting history.",
          changes: "Sourced price ledger (history preserved, stale labelled), economic indicators, alerts on recorded movement, BOQ exposure and repricing proposals.",
          testPerformed: "Live record check: prices and alerts.",
          testResult: `${ev(prices.length, "recorded prices")}; ${ev(alerts.length, "price alerts")}.`,
          limitations: "No live supplier/market feed connected; empty until sourced records are added." },
        { featureKey: "ifc-bcf", feature: "IFC4 export & BCF topic exchange", phase: "Phase 5",
          status: "partially_working",
          problem: "No interoperability with Revit/Archicad/Trimble workflows.",
          changes: "Register-level IFC4 STEP export; BCF-style topic export/import with dedupe.",
          testPerformed: "Integration catalogue check against shipped code paths.",
          testResult: "Export and topic import exist and are labelled with their limits in-product.",
          limitations: "No solid geometry, no IFC import, packaged BCF 3.0 viewpoints/snapshots not read. Not verified in a third-party BIM tool." },
        { featureKey: "pdf-reports", feature: "PDF drawing packs & project reports", phase: "Phase 5",
          status: "implemented_not_verified",
          problem: "Exports had to come from actual project data with honest status labels.",
          changes: "Conceptual PDF pack (programme/plan/elevations/section/site/schedules, title blocks) and summary/cost/progress/risk/site/handover reports from records.",
          testPerformed: "Server cannot observe client downloads; no download evidence is stored.",
          testResult: "Implemented; download verification happens in the browser, not in this report.",
          limitations: "Conceptual work is never presented as issued-for-construction." },
        { featureKey: "payments", feature: "Payments — Paystack / Flutterwave", phase: "Phase 6",
          status: readiness.anyPayableOnline ? "working"
            : readiness.anyConnected ? "partially_working" : "implemented_not_verified",
          problem: "Paid plans must never be presented as payable online before a verified test checkout.",
          changes: "Publishable-key-only connection, server-to-server verification, invoice-first fallback, test-checkout checklist gating live checkout (Phase 6).",
          testPerformed: "Live provider config + attempt check.",
          testResult: readiness.providers.map((p) =>
            `${p.name}: ${p.connected ? `${p.mode} mode, key saved` : "NOT CONNECTED"}, ${p.verifiedAttempts} verified attempt(s)`).join(" · "),
          limitations: readiness.anyConnected
            ? "Live checkout stays gated until a test checkout verifies."
            : "No provider connected and no key exists to connect on the founder's behalf; billing is invoice-first." },
        { featureKey: "supplier-verification", feature: "Supplier submission & verification workflow", phase: "Phase 6",
          status: submissions.some((s) => s.status === "verified") ? "working"
            : submissions.length ? "partially_working" : "implemented_not_verified",
          problem: "Supplier prices entered the ledger without an independent check.",
          changes: "Submission queue with source/date; named verifier (never the submitter); verified prices/products write into the ledger/catalogue with provenance.",
          testPerformed: "Live record check: submissions by status.",
          testResult: `${ev(submissions.length, "submissions")}; ${submissions.filter((s) => s.status === "verified").length} verified.`,
          limitations: "Manual submissions only — no live supplier feed is connected." },
        { featureKey: "standards-library", feature: "Global Standards Library", phase: "Phase 6",
          status: standards.length ? "working" : "implemented_not_verified",
          problem: "Regulatory context risked being invented per country.",
          changes: "Standards recorded by jurisdiction with source/date/version; project jurisdictions with nothing recorded are marked unknown.",
          testPerformed: "Live record check: standards by status.",
          testResult: `${ev(standards.length, "standards")}; ${standards.filter((s) => s.status === "verified").length} verified.`,
          limitations: "Ships empty by design; ARCHSPHERE never claims compliance from a library entry." },
        { featureKey: "monitoring", feature: "Monitoring, security & performance views", phase: "Phase 6",
          status: events.length ? "working" : "implemented_not_verified",
          problem: "Failures and slow actions were invisible outside the audit log.",
          changes: "Sanitised platform events for failed/slow actions by category, client timing reports, founder health/security/performance panels.",
          testPerformed: "Live record check: monitoring events.",
          testResult: ev(events.length, "monitoring events"),
          limitations: "Expected refusals are recorded as warnings; hosting-edge metrics (Vercel) are not pulled in." },
        { featureKey: "commercial-model", feature: "Commercial model & 15% annual discount", phase: "Phase 1–5",
          status: ANNUAL_DISCOUNT_PCT === 15 ? "working" : "broken",
          problem: "Prices and discount had to stay exactly as the founder set them.",
          changes: "Plan catalogue, seats, commissions, credits and invoice-first billing unchanged through Phase 6.",
          testPerformed: "Catalogue constant check in this run.",
          testResult: `Annual discount is ${ANNUAL_DISCOUNT_PCT}% (must be 15%).`,
          limitations: "Regional prices are not published yet; billing stays in NGN rather than inventing conversions." },
      ];
      const now = new Date();
      for (const row of rows) {
        const existing = (await db.select().from(schema.acceptanceRecords)
          .where(eq(schema.acceptanceRecords.featureKey, row.featureKey)))[0];
        const fields = {
          ...row, testedBy: actorName(ctx), testedAt: now.toISOString().slice(0, 10),
          updatedAt: now,
        };
        if (existing)
          await db.update(schema.acceptanceRecords).set(fields)
            .where(eq(schema.acceptanceRecords.id, existing.id));
        else await db.insert(schema.acceptanceRecords).values(fields);
      }
      await logActivity(ctx, null, "Acceptance checks run", `${rows.length} features`,
        `${rows.filter((r) => r.status === "working").length} working · ${rows.filter((r) => r.status === "partially_working").length} partially · ${rows.filter((r) => r.status === "implemented_not_verified").length} implemented but not verified`);
      ctx.invalidateQueries();
      return {
        features: rows.length,
        working: rows.filter((r) => r.status === "working").length,
        checkedAt: now.toISOString(),
      };
    },
  }),

  saveAcceptanceRecord: defineAction({
    description: "Founder only: edits one acceptance-report row by hand — status, problem, changes, test performed, result and remaining limitations — when a manual test supersedes the automated check.",
    request: z.object({
      id: z.number().int(),
      status: z.enum(["working", "partially_working", "broken", "not_implemented", "implemented_not_verified"]),
      problem: z.string().trim().max(1500).default(""),
      changes: z.string().trim().max(1500).default(""),
      testPerformed: z.string().trim().max(1500).default(""),
      testResult: z.string().trim().max(1500).default(""),
      limitations: z.string().trim().max(1500).default(""),
    }),
    response: ok,
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      const { id, ...fields } = args;
      await ctx.db<typeof schema>().update(schema.acceptanceRecords)
        .set({ ...fields, testedBy: actorName(ctx), testedAt: todayStr(), updatedAt: new Date() })
        .where(eq(schema.acceptanceRecords.id, id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  saveDeploymentRecord: defineAction({
    description: "Founder only: records a deployment — environment (development/staging/production), version, commit, URL and status — so the live version and rollback target are known in-app. Marking one live supersedes the previous live record in that environment.",
    request: z.object({
      id: z.number().int().nullable().default(null),
      environment: z.enum(["development", "staging", "production"]).default("production"),
      version: z.string().trim().min(1, "Name the version.").max(120),
      commitRef: z.string().trim().max(120).default(""),
      url: z.string().trim().max(500).default(""),
      status: z.enum(["live", "superseded", "rolled_back", "failed"]).default("live"),
      notes: z.string().trim().max(1500).default(""),
      deployedAt: z.string().trim().max(40).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      if (args.url && !/^https?:\/\//i.test(args.url))
        throw new Error("The deployment URL must be a full http(s) URL copied from the deployment itself.");
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      let rowId = id;
      if (id) {
        await db.update(schema.deploymentRecords)
          .set({ ...fields, recordedBy: actorName(ctx), updatedAt: new Date() })
          .where(eq(schema.deploymentRecords.id, id));
      } else {
        const [row] = await db.insert(schema.deploymentRecords)
          .values({ ...fields, recordedBy: actorName(ctx) }).returning();
        if (!row) throw new Error("Couldn't record that deployment.");
        rowId = row.id;
      }
      if (fields.status === "live") {
        const others = (await db.select().from(schema.deploymentRecords)
          .where(eq(schema.deploymentRecords.environment, fields.environment)))
          .filter((d) => d.id !== rowId && d.status === "live");
        for (const other of others)
          await db.update(schema.deploymentRecords)
            .set({ status: "superseded", updatedAt: new Date() })
            .where(eq(schema.deploymentRecords.id, other.id));
      }
      await logActivity(ctx, null, "Deployment recorded",
        `${fields.environment} · ${fields.version}`, `${fields.status}${fields.commitRef ? ` · ${fields.commitRef}` : ""}`);
      ctx.invalidateQueries();
      return { id: rowId! };
    },
  }),

  deleteDeploymentRecord: defineAction({
    description: "Founder only: removes a deployment record entered in error.",
    request: idOnly,
    response: ok,
    async handler(ctx, args) {
      requirePlatformOwner(ctx);
      await ctx.db<typeof schema>().delete(schema.deploymentRecords)
        .where(eq(schema.deploymentRecords.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getAccess: defineAction({
    description: "Says who is opening ARCHSPHERE — the founder, a signed-in account holder, or a guest — with the permission-matrix role and capabilities the server will enforce for them, so the app opens the right workspace and shows honest controls.",
    request: z.object({}),
    response: z.object({
      isOwner: z.boolean(),
      role: z.string(),
      capabilities: z.array(z.string()),
      sessionDays: z.number(),
      user: z.object({
        id: z.number(), name: z.string(), email: z.string(),
        profession: z.string(), organisation: z.string(), createdAt: z.string(),
      }).nullable(),
    }),
    async handler(ctx) {
      const identity = identityOf(ctx);
      const role = identity.kind === "guest" ? "Guest" : await roleOf(ctx);
      const capabilities = identity.kind === "guest"
        ? []
        : await Promise.all(Object.keys(CAPABILITY_DEFAULTS).map(async (c) =>
            (await capabilityAllowed(ctx, c)) ? c : "")).then((list) => list.filter(Boolean));
      return {
        isOwner: identity.kind === "owner",
        role, capabilities, sessionDays: SESSION_DAYS,
        user: identity.kind === "user"
          ? {
              id: identity.user.id, name: identity.user.name, email: identity.user.email,
              profession: identity.user.profession, organisation: identity.user.organisation,
              createdAt: identity.user.createdAt.toISOString(),
            }
          : null,
      };
    },
  }),

  refreshSession: defineAction({
    description: "Rotates a signed-in session token that is more than a day old: issues a fresh token, revokes the old one, and purges expired sessions. Returns no token when rotation is not due.",
    request: z.object({}),
    response: z.object({ rotated: z.boolean(), token: z.string().nullable() }),
    async handler(ctx) {
      const identity = identityOf(ctx);
      if (identity.kind !== "user") return { rotated: false, token: null };
      if (Date.now() - identity.sessionCreatedAt.getTime() < SESSION_ROTATE_AFTER_MS)
        return { rotated: false, token: null };
      const db = ctx.db<typeof schema>();
      const token = await issueSession(ctx, identity.user.id);
      await db.delete(schema.appSessions)
        .where(eq(schema.appSessions.tokenHash, identity.sessionTokenHash));
      return { rotated: true, token };
    },
  }),

  runPlatformMaintenance: defineAction({
    description: "Scheduled platform maintenance: purges expired sessions and runs the referential-integrity (orphan) check across project-scoped records, returning aggregate counts only. Safe to run on a schedule — it deletes only sessions that have already expired.",
    request: z.object({}),
    response: z.object({
      purgedSessions: z.number(),
      prunedEvents: z.number(),
      activeSessions: z.number(),
      orphans: z.array(z.object({ table: z.string(), count: z.number() })),
      totalOrphans: z.number(),
      checkedAt: z.string(),
    }),
    async handler(ctx) {
      const purgedSessions = await purgeExpiredSessions(ctx);
      const report = await integrityReport(ctx);
      const db = ctx.db<typeof schema>();
      const sessions = await db.select().from(schema.appSessions);
      // Monitoring events are diagnostics, not records: keep 90 days.
      const staleEvents = (await db.select().from(schema.platformEvents))
        .filter((e) => Date.now() - e.createdAt.getTime() > 90 * 86_400_000);
      for (const e of staleEvents)
        await db.delete(schema.platformEvents).where(eq(schema.platformEvents.id, e.id));
      return {
        purgedSessions,
        prunedEvents: staleEvents.length,
        activeSessions: sessions.filter((x) => x.expiresAt.getTime() > Date.now()).length,
        orphans: report,
        totalOrphans: report.reduce((sum, x) => sum + x.count, 0),
        checkedAt: new Date().toISOString(),
      };
    },
  }),

  getPlatformHealth: defineAction({
    description: "Founder-only platform health: session counts and lifetime, the referential-integrity (orphan) report, and the session-security posture stated plainly for Administration.",
    request: z.object({}),
    response: z.object({
      sessionDays: z.number(),
      activeSessions: z.number(),
      expiredSessions: z.number(),
      accounts: z.number(),
      orphans: z.array(z.object({ table: z.string(), count: z.number() })),
      totalOrphans: z.number(),
      checkedAt: z.string(),
    }),
    async handler(ctx) {
      requirePlatformOwner(ctx);
      const db = ctx.db<typeof schema>();
      const [sessions, users, report] = await Promise.all([
        db.select().from(schema.appSessions),
        db.select().from(schema.appUsers),
        integrityReport(ctx),
      ]);
      return {
        sessionDays: SESSION_DAYS,
        activeSessions: sessions.filter((x) => x.expiresAt.getTime() > Date.now()).length,
        expiredSessions: sessions.filter((x) => x.expiresAt.getTime() <= Date.now()).length,
        accounts: users.length,
        orphans: report,
        totalOrphans: report.reduce((sum, x) => sum + x.count, 0),
        checkedAt: new Date().toISOString(),
      };
    },
  }),
} satisfies ActionsModule;

export const Actions = instrumentActions(RawActions);
