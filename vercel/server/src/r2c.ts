/* ------------------------------------------------------------------ */
/* Reference-to-Construction engine — shared helpers (migration 0050). */
/*                                                                     */
/* Validation lists, JSON parse helpers, row shapers and the two       */
/* computations that must never be invented: coordination counts       */
/* from the project's real rooms, elements, checks and BOQ lines, and */
/* package readiness from real documents, issues and approvals.        */
/* ------------------------------------------------------------------ */

import { z } from "./vercel-shim.js";
import { eq } from "drizzle-orm";
import type { Ctx } from "./vercel-shim.js";
import * as schema from "./schema.js";

export { R2C_BUILDING_TYPES } from "./schema.js";

/** The engine runs 11 steps, from reference to handover. */
export const R2C_STEP_COUNT = 11;

export const r2cBuildingTypeSchema = z.enum(schema.R2C_BUILDING_TYPES);

export const r2cStepStatusSchema = z.enum(["done", "current", "locked", "todo"]);

/** What was observed, estimated or is still unknown about a reference.
 * Every field is a free-text note — nothing here is a measured fact. */
export const r2cReferenceDetailSchema = z.object({
  type: z.string().max(500).optional(),
  style: z.string().max(500).optional(),
  levels: z.string().max(500).optional(),
  form: z.string().max(500).optional(),
  roof: z.string().max(500).optional(),
  facade: z.string().max(500).optional(),
  windowsDoors: z.string().max(500).optional(),
  materials: z.string().max(500).optional(),
  externalFeatures: z.string().max(500).optional(),
  spatialArrangement: z.string().max(500).optional(),
});
export type R2cReferenceDetail = z.infer<typeof r2cReferenceDetailSchema>;

/** Parse stored JSON, falling back when the row is corrupt or empty. */
export function r2cSafeJson<T>(json: string, fallback: T): T {
  try {
    const v: unknown = JSON.parse(json);
    return (v ?? fallback) as T;
  } catch {
    return fallback;
  }
}

const iso = (d: Date): string => d.toISOString();

/** Stored JSON that must be an array: anything else reads as empty. */
function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

/** Stored JSON that must be an object: anything else reads as empty. */
function asObject(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>) : {};
}

/* ------------------------- response shapes ------------------------ */

export const r2cWorkflowSchema = z.object({
  id: z.number(),
  projectId: z.number(),
  buildingType: r2cBuildingTypeSchema,
  currentStep: z.number(),
  steps: z.record(z.string(), r2cStepStatusSchema),
  updatedAt: z.string(),
  createdAt: z.string(),
});

export const r2cReferenceSchema = z.object({
  id: z.number(),
  projectId: z.number(),
  kind: z.enum(["photo", "archsphere_design", "drawing", "model", "description"]),
  title: z.string(),
  sourceLabel: z.string(),
  description: z.string(),
  observed: r2cReferenceDetailSchema,
  estimated: r2cReferenceDetailSchema,
  unknown: r2cReferenceDetailSchema,
  documentId: z.number().nullable(),
  createdAt: z.string(),
});

export const r2cBriefSchema = z.object({
  id: z.number(),
  projectId: z.number(),
  referenceId: z.number().nullable(),
  location: z.string(),
  siteAreaSqm: z.number().nullable(),
  buildingType: r2cBuildingTypeSchema,
  buildingUse: z.string(),
  floors: z.number().nullable(),
  spaces: z.array(z.unknown()),
  rooms: z.array(z.unknown()),
  occupancy: z.number().nullable(),
  budgetNgn: z.number().nullable(),
  designPrefs: z.string(),
  materialPrefs: z.string(),
  performance: z.record(z.string(), z.unknown()),
  status: z.enum(["draft", "approved"]),
  reviewedBy: z.string().nullable(),
  updatedAt: z.string(),
  createdAt: z.string(),
});

export const r2cSiteReportSchema = z.object({
  id: z.number(),
  projectId: z.number(),
  survey: z.record(z.string(), z.unknown()),
  topography: z.record(z.string(), z.unknown()),
  boundaries: z.record(z.string(), z.unknown()),
  levels: z.record(z.string(), z.unknown()),
  soil: z.record(z.string(), z.unknown()),
  groundwater: z.string(),
  environment: z.record(z.string(), z.unknown()),
  floodRisk: z.string(),
  climate: z.record(z.string(), z.unknown()),
  regulations: z.record(z.string(), z.unknown()),
  missing: z.array(z.string()),
  status: z.enum(["draft", "complete"]),
  updatedAt: z.string(),
  createdAt: z.string(),
});

export const r2cStageSchema = z.object({
  id: z.number(),
  projectId: z.number(),
  stage: z.enum(["architectural", "structural", "services", "model"]),
  title: z.string(),
  status: z.enum(["preliminary", "in_review", "approved"]),
  content: z.record(z.string(), z.unknown()),
  updatedAt: z.string(),
  createdAt: z.string(),
});

export const r2cIssueSchema = z.object({
  id: z.number(),
  projectId: z.number(),
  title: z.string(),
  location: z.string(),
  severity: z.enum(["critical", "high", "medium", "low"]),
  affected: z.array(z.unknown()),
  source: z.enum(["coordination", "model_check", "drawing_check", "spec_check", "manual"]),
  status: z.enum(["open", "in_review", "resolved"]),
  resolution: z.string().nullable(),
  updatedAt: z.string(),
  createdAt: z.string(),
});

export const r2cDocumentSchema = z.object({
  id: z.number(),
  projectId: z.number(),
  kind: z.enum(["drawing_set", "detail", "schedule", "specification", "boq", "calculation", "report"]),
  title: z.string(),
  discipline: z.string(),
  revision: z.string(),
  reviewStatus: z.enum(["draft", "in_review", "approved", "superseded"]),
  statusLabel: z.string(),
  source: z.string(),
  assumptions: z.array(z.unknown()),
  standards: z.array(z.unknown()),
  methodology: z.string(),
  responsibleDiscipline: z.string(),
  updatedAt: z.string(),
  createdAt: z.string(),
});

export const r2cApprovalSchema = z.object({
  id: z.number(),
  projectId: z.number(),
  stage: z.string(),
  approverName: z.string(),
  approverRole: z.string(),
  decision: z.enum(["approved", "rejected", "changes_requested"]),
  note: z.string(),
  createdAt: z.string(),
});

export const r2cCoordinationSchema = z.object({
  failedChecks: z.number(),
  roomsWithoutDoors: z.number(),
  elementsMissingDimensions: z.number(),
  boqLinesWithoutRate: z.number(),
  openCriticalIssues: z.number(),
  summary: z.string(),
});

export const r2cPackageReadinessSchema = z.object({
  documentsTotal: z.number(),
  approved: z.number(),
  blockers: z.array(z.string()),
});

/* --------------------------- row shapers -------------------------- */

type WorkflowRow = typeof schema.r2cWorkflows.$inferSelect;
type ReferenceRow = typeof schema.r2cReferences.$inferSelect;
type BriefRow = typeof schema.r2cBriefs.$inferSelect;
type SiteReportRow = typeof schema.r2cSiteReports.$inferSelect;
type StageRow = typeof schema.r2cStageOutputs.$inferSelect;
type IssueRow = typeof schema.r2cIssues.$inferSelect;
type DocumentRow = typeof schema.r2cDocuments.$inferSelect;
type ApprovalRow = typeof schema.r2cApprovals.$inferSelect;

export function shapeWorkflow(r: WorkflowRow): z.infer<typeof r2cWorkflowSchema> {
  const steps = r2cSafeJson<Record<string, string>>(r.stepsJson, {});
  const typed: Record<string, "done" | "current" | "locked" | "todo"> = {};
  for (let i = 1; i <= R2C_STEP_COUNT; i++) {
    const v = steps[String(i)];
    typed[String(i)] = v === "done" || v === "current" || v === "locked" ? v : "todo";
  }
  return {
    id: r.id, projectId: r.projectId, buildingType: r.buildingType as z.infer<typeof r2cBuildingTypeSchema>,
    currentStep: r.currentStep, steps: typed,
    updatedAt: iso(r.updatedAt), createdAt: iso(r.createdAt),
  };
}

const emptyDetail = (): R2cReferenceDetail => ({});

export function shapeReference(r: ReferenceRow): z.infer<typeof r2cReferenceSchema> {
  return {
    id: r.id, projectId: r.projectId, kind: r.kind, title: r.title,
    sourceLabel: r.sourceLabel, description: r.description,
    observed: asObject(r2cSafeJson(r.observedJson, emptyDetail())),
    estimated: asObject(r2cSafeJson(r.estimatedJson, emptyDetail())),
    unknown: asObject(r2cSafeJson(r.unknownJson, emptyDetail())),
    documentId: r.documentId, createdAt: iso(r.createdAt),
  };
}

export function shapeBrief(r: BriefRow): z.infer<typeof r2cBriefSchema> {
  return {
    id: r.id, projectId: r.projectId, referenceId: r.referenceId,
    location: r.location, siteAreaSqm: r.siteAreaSqm,
    buildingType: r.buildingType as z.infer<typeof r2cBuildingTypeSchema>,
    buildingUse: r.buildingUse, floors: r.floors,
    spaces: asArray(r2cSafeJson(r.spacesJson, [] as unknown[])),
    rooms: asArray(r2cSafeJson(r.roomsJson, [] as unknown[])),
    occupancy: r.occupancy, budgetNgn: r.budgetNgn,
    designPrefs: r.designPrefs, materialPrefs: r.materialPrefs,
    performance: asObject(r2cSafeJson(r.performanceJson, {} as Record<string, unknown>)),
    status: r.status, reviewedBy: r.reviewedBy,
    updatedAt: iso(r.updatedAt), createdAt: iso(r.createdAt),
  };
}

export function shapeSiteReport(r: SiteReportRow): z.infer<typeof r2cSiteReportSchema> {
  const obj = (v: string) => asObject(r2cSafeJson(v, {} as Record<string, unknown>));
  return {
    id: r.id, projectId: r.projectId,
    survey: obj(r.surveyJson), topography: obj(r.topographyJson),
    boundaries: obj(r.boundariesJson), levels: obj(r.levelsJson),
    soil: obj(r.soilJson), groundwater: r.groundwater,
    environment: obj(r.environmentJson), floodRisk: r.floodRisk,
    climate: obj(r.climateJson), regulations: obj(r.regulationsJson),
    missing: asArray(r2cSafeJson(r.missingJson, [] as string[])) as string[],
    status: r.status, updatedAt: iso(r.updatedAt), createdAt: iso(r.createdAt),
  };
}

export function shapeStage(r: StageRow): z.infer<typeof r2cStageSchema> {
  return {
    id: r.id, projectId: r.projectId, stage: r.stage, title: r.title,
    status: r.status,
    content: asObject(r2cSafeJson(r.contentJson, {} as Record<string, unknown>)),
    updatedAt: iso(r.updatedAt), createdAt: iso(r.createdAt),
  };
}

export function shapeIssue(r: IssueRow): z.infer<typeof r2cIssueSchema> {
  return {
    id: r.id, projectId: r.projectId, title: r.title, location: r.location,
    severity: r.severity,
    affected: asArray(r2cSafeJson(r.affectedJson, [] as unknown[])),
    source: r.source, status: r.status, resolution: r.resolution,
    updatedAt: iso(r.updatedAt), createdAt: iso(r.createdAt),
  };
}

export function shapeDocument(r: DocumentRow): z.infer<typeof r2cDocumentSchema> {
  return {
    id: r.id, projectId: r.projectId, kind: r.kind, title: r.title,
    discipline: r.discipline, revision: r.revision,
    reviewStatus: r.reviewStatus, statusLabel: r.statusLabel, source: r.source,
    assumptions: asArray(r2cSafeJson(r.assumptionsJson, [] as unknown[])),
    standards: asArray(r2cSafeJson(r.standardsJson, [] as unknown[])),
    methodology: r.methodology, responsibleDiscipline: r.responsibleDiscipline,
    updatedAt: iso(r.updatedAt), createdAt: iso(r.createdAt),
  };
}

export function shapeApproval(r: ApprovalRow): z.infer<typeof r2cApprovalSchema> {
  return {
    id: r.id, projectId: r.projectId, stage: r.stage,
    approverName: r.approverName, approverRole: r.approverRole,
    decision: r.decision, note: r.note, createdAt: iso(r.createdAt),
  };
}

/* -------------------- real-data computations ---------------------- */

/**
 * Coordination counts, computed only from rows that already exist:
 * - failedChecks: Engineering checks with status "fail".
 * - roomsWithoutDoors: Studio rooms with no Door model element linked
 *   by roomId (a door element is one whose type names a door, the same
 *   rule the plan builder uses in actions.ts).
 * - elementsMissingDimensions: model elements with no recorded
 *   dimensions at all, plus Door/Window elements missing a width or
 *   height — a dimension the model does not record is a gap, never
 *   filled in by guessing.
 * - boqLinesWithoutRate: BOQ lines with no rate or a zero rate.
 * - openCriticalIssues: engine issues, severity critical, not resolved.
 */
export async function computeCoordination(
  ctx: Ctx, projectId: number,
): Promise<z.infer<typeof r2cCoordinationSchema>> {
  const db = ctx.db<typeof schema>();
  const [checks, rooms, elements, boq, issues] = await Promise.all([
    db.select().from(schema.checks).where(eq(schema.checks.projectId, projectId)),
    db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId)),
    db.select().from(schema.modelElements).where(eq(schema.modelElements.projectId, projectId)),
    db.select().from(schema.boqItems).where(eq(schema.boqItems.projectId, projectId)),
    db.select().from(schema.r2cIssues).where(eq(schema.r2cIssues.projectId, projectId)),
  ]);
  const failedChecks = checks.filter((c) => c.status === "fail").length;
  const isDoor = (e: typeof elements[number]) => /door/i.test(e.elementType);
  const doorRoomIds = new Set(elements.filter(isDoor).map((e) => e.roomId).filter((id): id is number => id != null));
  const roomsWithoutDoors = rooms.filter((r) => !doorRoomIds.has(r.id)).length;
  const isOpening = (e: typeof elements[number]) =>
    /door/i.test(e.elementType) || /window|glazing|curtain/i.test(e.elementType);
  const elementsMissingDimensions = elements.filter((e) => {
    const noDims = e.widthM == null && e.depthM == null && e.lengthM == null && e.heightM == null;
    if (noDims) return true;
    if (isOpening(e) && (e.widthM == null || e.heightM == null)) return true;
    return false;
  }).length;
  const boqLinesWithoutRate = boq.filter((b) => b.rate == null || b.rate <= 0).length;
  const openCriticalIssues = issues.filter((i) => i.severity === "critical" && i.status !== "resolved").length;
  const parts: string[] = [];
  if (failedChecks) parts.push(`${failedChecks} failed engineering check${failedChecks === 1 ? "" : "s"}`);
  if (roomsWithoutDoors) parts.push(`${roomsWithoutDoors} room${roomsWithoutDoors === 1 ? "" : "s"} without a door`);
  if (elementsMissingDimensions) parts.push(`${elementsMissingDimensions} element${elementsMissingDimensions === 1 ? "" : "s"} missing dimensions`);
  if (boqLinesWithoutRate) parts.push(`${boqLinesWithoutRate} BOQ line${boqLinesWithoutRate === 1 ? "" : "s"} without a rate`);
  if (openCriticalIssues) parts.push(`${openCriticalIssues} open critical issue${openCriticalIssues === 1 ? "" : "s"}`);
  const summary = parts.length
    ? `Coordination needs attention: ${parts.join("; ")}.`
    : "No coordination issues found — checks, rooms, elements and BOQ lines are all clear.";
  return { failedChecks, roomsWithoutDoors, elementsMissingDimensions, boqLinesWithoutRate, openCriticalIssues, summary };
}

/** "Open" means not resolved: open or in review. */
export function countOpenIssues(issues: IssueRow[]): number {
  return issues.filter((i) => i.status !== "resolved").length;
}

export function countOpenCriticalIssues(issues: IssueRow[]): number {
  return issues.filter((i) => i.severity === "critical" && i.status !== "resolved").length;
}

/**
 * Package readiness from real rows only. Blockers name exactly what is
 * missing; "ready" needs zero open critical issues, at least one
 * approval decision of "approved", and at least one approved document.
 */
export function computePackageSummary(
  documents: DocumentRow[], issues: IssueRow[], approvals: ApprovalRow[],
): {
  documentsTotal: number; approved: number; inReview: number; draft: number;
  openCriticalIssues: number; openIssues: number; blockers: string[]; ready: boolean;
} {
  const documentsTotal = documents.length;
  const approved = documents.filter((d) => d.reviewStatus === "approved").length;
  const inReview = documents.filter((d) => d.reviewStatus === "in_review").length;
  const draft = documents.filter((d) => d.reviewStatus === "draft").length;
  const openCriticalIssues = countOpenCriticalIssues(issues);
  const openIssues = countOpenIssues(issues);
  const hasApproval = approvals.some((a) => a.decision === "approved");
  const blockers: string[] = [];
  if (openCriticalIssues) blockers.push(`${openCriticalIssues} open critical issue${openCriticalIssues === 1 ? "" : "s"} must be resolved`);
  if (!hasApproval) blockers.push("No stage approval recorded yet");
  if (!approved) blockers.push("No approved document in the package yet");
  if (draft) blockers.push(`${draft} document${draft === 1 ? " is" : "s are"} still in draft`);
  if (inReview) blockers.push(`${inReview} document${inReview === 1 ? " is" : "s are"} still in review`);
  return {
    documentsTotal, approved, inReview, draft,
    openCriticalIssues, openIssues, blockers,
    ready: openCriticalIssues === 0 && hasApproval && approved > 0,
  };
}
