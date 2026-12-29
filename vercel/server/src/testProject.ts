import type { Ctx } from "./vercel-shim.js";
import { and, eq, inArray, or } from "drizzle-orm";
import * as schema from "./schema.js";
import { analyseFrame, type FrameInput } from "./structural.js";
import { runSolidClash } from "./geometry.js";

/**
 * The founder's complete test project (25 Dec 2026).
 *
 * He asked for one complete, realistic project he can open and test
 * every feature himself. This seeds exactly that — once per founder
 * workspace (the owner workspace, and his own signed-up account when
 * it exists) — and nothing else. Existing accounts, projects and
 * records are preserved: the seed only inserts its own clearly
 * labelled test records, and a marker row makes it one-time. After
 * the founder deletes the project the marker stays "deleted", so it
 * is never silently recreated.
 *
 * Honesty rules carried through every record:
 *  - the project, team, suppliers and documents are labelled TEST;
 *  - every price is a test cost-plan allowance with source, Lagos
 *    location, effective date and unverified/low-confidence status —
 *    never a verified market quotation or a real supplier offer;
 *  - drawings are conceptual test sheets for review, never approved
 *    construction documents, and engineering is preliminary;
 *  - coordinates are the Lagos city-centre pin (see DATA-PLAN.md),
 *    not a surveyed plot, so live map/weather load for Lagos while
 *    the plot itself stays a test record to verify.
 */

export const FOUNDER_TEST_PROJECT_NAME = "Complete Test House — Lagos, Nigeria";
export const FOUNDER_TEST_MARKER = "Founder test project record — delete with Complete Test House";
export const FOUNDER_EMAIL = "fataiogianalu@gmail.com";
const TEST_SOURCE =
  "TEST cost-plan allowance for Complete Test House, Lagos, Nigeria — not a supplier quotation or verified market price";

/**
 * Standard furniture set (Master Directive Phase 1, 2026-12-28).
 *
 * Real placed elements at true size from the Studio element presets
 * (Sofa, Table, Kitchen counter, Bed, Wardrobe, WC, Basin, Bath,
 * Shower), positioned inside the modelled rooms so the floor plan,
 * schedules, clash check and every later view read one furnished
 * model — the guide's furnished interiors, at standard-house scale.
 * Nothing is invented beyond the house as modelled: no basement,
 * garage, double-height room, mezzanine, fireplace or pool. Loose
 * furniture carries a labelled test allowance only and is not part
 * of the BOQ construction total; kitchen units and bathroom suites
 * sit inside the existing BOQ Fittings allowance.
 */
export type TestFurnitureDef = {
  reference: string; discipline: "Architecture" | "Plumbing";
  elementType: string; name: string; level: number; room: string;
  material: string; xM: number; yM: number;
  widthM: number; depthM: number; heightM: number;
  spec: string; unitCost: number;
};
const FURNITURE_SPEC =
  "Standard furniture set placed in the model (Master Directive Phase 1) — test record, move or delete it in Studio like any element";
export const TEST_FURNITURE_DEFS: TestFurnitureDef[] = [
  // Ground floor — living room (0,7 · 6×5)
  { reference: "FUR-01", discipline: "Architecture", elementType: "Sofa", name: "Living-room three-seat sofa (test)", level: 0, room: "Living room", material: "Fabric upholstery (test spec)", xM: 0.5, yM: 9.0, widthM: 2.1, depthM: 0.95, heightM: 0.85, spec: FURNITURE_SPEC, unitCost: 650_000 },
  { reference: "FUR-02", discipline: "Architecture", elementType: "Table", name: "Living-room coffee table (test)", level: 0, room: "Living room", material: "Timber (test spec)", xM: 3.15, yM: 9.15, widthM: 1.2, depthM: 0.6, heightM: 0.45, spec: FURNITURE_SPEC, unitCost: 180_000 },
  { reference: "FUR-03", discipline: "Architecture", elementType: "Table", name: "Living-room TV bench (test)", level: 0, room: "Living room", material: "Timber (test spec)", xM: 5.3, yM: 8.6, widthM: 0.45, depthM: 1.8, heightM: 0.5, spec: FURNITURE_SPEC, unitCost: 220_000 },
  { reference: "FUR-04", discipline: "Architecture", elementType: "Sofa", name: "Living-room armchair (test)", level: 0, room: "Living room", material: "Fabric upholstery (test spec)", xM: 0.5, yM: 10.6, widthM: 0.9, depthM: 0.9, heightM: 0.85, spec: FURNITURE_SPEC, unitCost: 280_000 },
  // Ground floor — dining room (9,7 · 3.5×5)
  { reference: "FUR-05", discipline: "Architecture", elementType: "Table", name: "Dining table, six seats (test)", level: 0, room: "Dining room", material: "Timber (test spec)", xM: 10.35, yM: 9.0, widthM: 1.8, depthM: 0.95, heightM: 0.75, spec: FURNITURE_SPEC, unitCost: 520_000 },
  { reference: "FUR-06", discipline: "Architecture", elementType: "Table", name: "Dining sideboard (test)", level: 0, room: "Dining room", material: "Timber (test spec)", xM: 9.85, yM: 11.3, widthM: 1.8, depthM: 0.45, heightM: 0.8, spec: FURNITURE_SPEC, unitCost: 340_000 },
  // Ground floor — kitchen (12.5,7 · 3.5×5)
  { reference: "FUR-07", discipline: "Architecture", elementType: "Kitchen counter", name: "Kitchen base units, front run (test)", level: 0, room: "Kitchen", material: "Laminate units, stone worktop (test spec)", xM: 12.7, yM: 11.2, widthM: 2.4, depthM: 0.6, heightM: 0.9, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 1_450_000 },
  { reference: "FUR-08", discipline: "Architecture", elementType: "Kitchen counter", name: "Kitchen base units, side run (test)", level: 0, room: "Kitchen", material: "Laminate units, stone worktop (test spec)", xM: 15.2, yM: 8.4, widthM: 0.6, depthM: 2.4, heightM: 0.9, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 1_450_000 },
  { reference: "FUR-09", discipline: "Architecture", elementType: "Table", name: "Kitchen island (test)", level: 0, room: "Kitchen", material: "Stone worktop (test spec)", xM: 13.3, yM: 9.4, widthM: 1.6, depthM: 0.9, heightM: 0.9, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 780_000 },
  // Ground floor — guest bedroom (0,0 · 4.5×5)
  { reference: "FUR-10", discipline: "Architecture", elementType: "Bed", name: "Guest bedroom double bed (test)", level: 0, room: "Guest bedroom (Bedroom 4)", material: "Timber frame, fabric headboard (test spec)", xM: 0.4, yM: 2.7, widthM: 1.5, depthM: 2.0, heightM: 0.6, spec: FURNITURE_SPEC, unitCost: 480_000 },
  { reference: "FUR-11", discipline: "Architecture", elementType: "Wardrobe", name: "Guest bedroom wardrobe (test)", level: 0, room: "Guest bedroom (Bedroom 4)", material: "Laminate fitted wardrobe (test spec)", xM: 2.4, yM: 4.15, widthM: 1.8, depthM: 0.6, heightM: 2.4, spec: FURNITURE_SPEC, unitCost: 620_000 },
  { reference: "FUR-12", discipline: "Architecture", elementType: "Table", name: "Guest bedroom desk (test)", level: 0, room: "Guest bedroom (Bedroom 4)", material: "Timber (test spec)", xM: 3.2, yM: 0.4, widthM: 1.0, depthM: 0.6, heightM: 0.75, spec: FURNITURE_SPEC, unitCost: 160_000 },
  // Ground floor — study (7.5,0 · 4×3.5)
  { reference: "FUR-13", discipline: "Architecture", elementType: "Table", name: "Study desk (test)", level: 0, room: "Study", material: "Timber (test spec)", xM: 8.0, yM: 0.5, widthM: 1.6, depthM: 0.9, heightM: 0.75, spec: FURNITURE_SPEC, unitCost: 240_000 },
  { reference: "FUR-14", discipline: "Architecture", elementType: "Wardrobe", name: "Study bookcase (test)", level: 0, room: "Study", material: "Timber shelving (test spec)", xM: 9.5, yM: 2.7, widthM: 1.8, depthM: 0.6, heightM: 2.1, spec: FURNITURE_SPEC, unitCost: 380_000 },
  { reference: "FUR-15", discipline: "Architecture", elementType: "Sofa", name: "Study reading sofa (test)", level: 0, room: "Study", material: "Fabric upholstery (test spec)", xM: 7.7, yM: 2.35, widthM: 1.6, depthM: 0.95, heightM: 0.85, spec: FURNITURE_SPEC, unitCost: 420_000 },
  // Ground floor — bathroom (4.5,0 · 2.5×2)
  { reference: "FUR-16", discipline: "Plumbing", elementType: "Bath", name: "Ground-floor bath (test)", level: 0, room: "Ground-floor bathroom", material: "Acrylic bath (test spec)", xM: 4.65, yM: 1.1, widthM: 1.7, depthM: 0.75, heightM: 0.6, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 420_000 },
  { reference: "FUR-17", discipline: "Plumbing", elementType: "WC", name: "Ground-floor WC (test)", level: 0, room: "Ground-floor bathroom", material: "Ceramic close-coupled WC (test spec)", xM: 6.4, yM: 1.1, widthM: 0.45, depthM: 0.7, heightM: 0.8, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 185_000 },
  { reference: "FUR-18", discipline: "Plumbing", elementType: "Basin", name: "Ground-floor basin (test)", level: 0, room: "Ground-floor bathroom", material: "Ceramic basin, chrome mixer (test spec)", xM: 6.3, yM: 0.3, widthM: 0.55, depthM: 0.45, heightM: 0.85, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 145_000 },
  // Ground floor — entrance lobby (6,7 · 3×5)
  { reference: "FUR-19", discipline: "Architecture", elementType: "Table", name: "Entrance console bench (test)", level: 0, room: "Entrance lobby", material: "Timber (test spec)", xM: 8.35, yM: 8.0, widthM: 0.45, depthM: 1.2, heightM: 0.5, spec: FURNITURE_SPEC, unitCost: 140_000 },
  // First floor — primary bedroom (0,7 · 5×5)
  { reference: "FUR-20", discipline: "Architecture", elementType: "Bed", name: "Primary bedroom king bed (test)", level: 1, room: "Primary bedroom", material: "Timber frame, fabric headboard (test spec)", xM: 0.5, yM: 8.6, widthM: 1.8, depthM: 2.1, heightM: 0.6, spec: FURNITURE_SPEC, unitCost: 720_000 },
  { reference: "FUR-21", discipline: "Architecture", elementType: "Wardrobe", name: "Primary bedroom wardrobe run (test)", level: 1, room: "Primary bedroom", material: "Laminate fitted wardrobe (test spec)", xM: 0.4, yM: 7.25, widthM: 2.4, depthM: 0.6, heightM: 2.4, spec: FURNITURE_SPEC, unitCost: 840_000 },
  { reference: "FUR-22", discipline: "Architecture", elementType: "Table", name: "Primary bedroom dressing table (test)", level: 1, room: "Primary bedroom", material: "Timber (test spec)", xM: 3.6, yM: 11.3, widthM: 1.2, depthM: 0.5, heightM: 0.75, spec: FURNITURE_SPEC, unitCost: 210_000 },
  { reference: "FUR-23", discipline: "Architecture", elementType: "Sofa", name: "Primary bedroom sofa (test)", level: 1, room: "Primary bedroom", material: "Fabric upholstery (test spec)", xM: 3.2, yM: 8.2, widthM: 1.6, depthM: 0.95, heightM: 0.85, spec: FURNITURE_SPEC, unitCost: 460_000 },
  // First floor — ensuite bathroom (2.5,4.5 · 2.5×2)
  { reference: "FUR-24", discipline: "Plumbing", elementType: "Shower", name: "Ensuite shower (test)", level: 1, room: "Ensuite bathroom", material: "Tiled shower tray, glass screen (test spec)", xM: 2.65, yM: 5.45, widthM: 0.9, depthM: 0.9, heightM: 2.1, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 520_000 },
  { reference: "FUR-25", discipline: "Plumbing", elementType: "WC", name: "Ensuite WC (test)", level: 1, room: "Ensuite bathroom", material: "Ceramic close-coupled WC (test spec)", xM: 3.85, yM: 5.6, widthM: 0.45, depthM: 0.7, heightM: 0.8, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 185_000 },
  { reference: "FUR-26", discipline: "Plumbing", elementType: "Basin", name: "Ensuite basin (test)", level: 1, room: "Ensuite bathroom", material: "Ceramic basin, chrome mixer (test spec)", xM: 4.35, yM: 5.85, widthM: 0.55, depthM: 0.45, heightM: 0.85, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 145_000 },
  // First floor — bedroom 2 (9,7 · 3.5×5)
  { reference: "FUR-27", discipline: "Architecture", elementType: "Bed", name: "Bedroom 2 double bed (test)", level: 1, room: "Bedroom 2", material: "Timber frame (test spec)", xM: 9.4, yM: 8.8, widthM: 1.5, depthM: 2.0, heightM: 0.6, spec: FURNITURE_SPEC, unitCost: 480_000 },
  { reference: "FUR-28", discipline: "Architecture", elementType: "Wardrobe", name: "Bedroom 2 wardrobe (test)", level: 1, room: "Bedroom 2", material: "Laminate fitted wardrobe (test spec)", xM: 10.5, yM: 11.25, widthM: 1.8, depthM: 0.6, heightM: 2.4, spec: FURNITURE_SPEC, unitCost: 620_000 },
  { reference: "FUR-29", discipline: "Architecture", elementType: "Table", name: "Bedroom 2 desk (test)", level: 1, room: "Bedroom 2", material: "Timber (test spec)", xM: 11.1, yM: 7.4, widthM: 1.2, depthM: 0.6, heightM: 0.75, spec: FURNITURE_SPEC, unitCost: 180_000 },
  // First floor — bedroom 3 (12.5,7 · 3.5×5)
  { reference: "FUR-30", discipline: "Architecture", elementType: "Bed", name: "Bedroom 3 double bed (test)", level: 1, room: "Bedroom 3", material: "Timber frame (test spec)", xM: 12.8, yM: 7.6, widthM: 1.5, depthM: 2.0, heightM: 0.6, spec: FURNITURE_SPEC, unitCost: 480_000 },
  { reference: "FUR-31", discipline: "Architecture", elementType: "Wardrobe", name: "Bedroom 3 wardrobe (test)", level: 1, room: "Bedroom 3", material: "Laminate fitted wardrobe (test spec)", xM: 15.2, yM: 7.6, widthM: 0.6, depthM: 1.8, heightM: 2.4, spec: FURNITURE_SPEC, unitCost: 620_000 },
  { reference: "FUR-32", discipline: "Architecture", elementType: "Table", name: "Bedroom 3 desk (test)", level: 1, room: "Bedroom 3", material: "Timber (test spec)", xM: 12.7, yM: 9.85, widthM: 1.2, depthM: 0.6, heightM: 0.75, spec: FURNITURE_SPEC, unitCost: 180_000 },
  // First floor — family lounge (5,7 · 4×3.2) and balcony (5,10.2 · 4×1.8)
  { reference: "FUR-33", discipline: "Architecture", elementType: "Sofa", name: "Family lounge sofa (test)", level: 1, room: "Family lounge", material: "Fabric upholstery (test spec)", xM: 5.9, yM: 7.35, widthM: 2.1, depthM: 0.95, heightM: 0.85, spec: FURNITURE_SPEC, unitCost: 650_000 },
  { reference: "FUR-34", discipline: "Architecture", elementType: "Table", name: "Family lounge coffee table (test)", level: 1, room: "Family lounge", material: "Timber (test spec)", xM: 6.35, yM: 8.55, widthM: 1.2, depthM: 0.6, heightM: 0.45, spec: FURNITURE_SPEC, unitCost: 180_000 },
  { reference: "FUR-38", discipline: "Architecture", elementType: "Sofa", name: "Balcony bench (test)", level: 1, room: "Balcony", material: "Outdoor timber bench (test spec)", xM: 6.2, yM: 10.7, widthM: 1.6, depthM: 0.7, heightM: 0.8, spec: FURNITURE_SPEC, unitCost: 260_000 },
  // First floor — family bathroom (5.5,2.5 · 2.5×2)
  { reference: "FUR-35", discipline: "Plumbing", elementType: "Bath", name: "Family bathroom bath (test)", level: 1, room: "Family bathroom", material: "Acrylic bath (test spec)", xM: 5.65, yM: 3.6, widthM: 1.7, depthM: 0.75, heightM: 0.6, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 420_000 },
  { reference: "FUR-36", discipline: "Plumbing", elementType: "WC", name: "Family bathroom WC (test)", level: 1, room: "Family bathroom", material: "Ceramic close-coupled WC (test spec)", xM: 7.4, yM: 3.6, widthM: 0.45, depthM: 0.7, heightM: 0.8, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 185_000 },
  { reference: "FUR-37", discipline: "Plumbing", elementType: "Basin", name: "Family bathroom basin (test)", level: 1, room: "Family bathroom", material: "Ceramic basin, chrome mixer (test spec)", xM: 7.3, yM: 2.75, widthM: 0.55, depthM: 0.45, heightM: 0.85, spec: `${FURNITURE_SPEC}; inside the BOQ Fittings allowance`, unitCost: 145_000 },
  // First floor — store (12,0 · 2×2)
  { reference: "FUR-39", discipline: "Architecture", elementType: "Wardrobe", name: "Store shelving (test)", level: 1, room: "Store", material: "Timber shelving (test spec)", xM: 12.2, yM: 0.3, widthM: 1.6, depthM: 0.5, heightM: 2.1, spec: FURNITURE_SPEC, unitCost: 240_000 },
];

function isoDay(offsetDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}
function atDay(offsetDays: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d;
}

export type FounderTestSeedResult = {
  seeded: boolean;
  status: "seeded" | "existing" | "deleted" | "not_eligible";
  /** The test project in the caller's own workspace, when there is one. */
  projectId: number | null;
};

export async function ensureFounderTestProject(
  ctx: Ctx,
  caller: { workspaceKey: string | null; email: string | null },
): Promise<FounderTestSeedResult> {
  const db = ctx.db<typeof schema>();
  const callerIsFounderAccount =
    (caller.email ?? "").trim().toLowerCase() === FOUNDER_EMAIL;
  // Only the founder may trigger the seed: the platform-verified owner
  // identity, or his own signed-up account. Guests and ordinary
  // accounts get no writes and no project id — the seed runs when the
  // founder opens the app or signs in, which is when he sees it.
  if (caller.workspaceKey !== "owner" && !callerIsFounderAccount) {
    return { seeded: false, status: "not_eligible", projectId: null };
  }

  // Targets: the founder workspace always; his signed-up account too,
  // when it exists, so the project is there whichever door he uses.
  // No other account is ever seeded.
  const targets = new Set<string>(["owner"]);
  const [founderAccount] = await db.select().from(schema.appUsers)
    .where(eq(schema.appUsers.email, FOUNDER_EMAIL));
  if (founderAccount) targets.add(`user:${founderAccount.id}`);
  if (callerIsFounderAccount && caller.workspaceKey) targets.add(caller.workspaceKey);

  let seededAny = false;
  const projectByWorkspace = new Map<string, number | null>();
  let anyDeleted = false;

  for (const workspaceKey of targets) {
    const [marker] = await db.select().from(schema.founderTestProjectSeeds)
      .where(eq(schema.founderTestProjectSeeds.workspaceKey, workspaceKey));
    if (marker) {
      if (marker.status === "deleted") {
        anyDeleted = true;
        projectByWorkspace.set(workspaceKey, null);
      } else {
        // One-time front-elevation fix (2026-12-28) for a test house
        // seeded before it: re-plan the rooms to face the street,
        // record the front windows and centred entrance, and apply
        // the already-priced W-01 widening to the BOQ. Gated on the
        // old geometry, so it never runs twice or over later edits.
        if (marker.projectId != null) {
          await upgradeTestHouseFrontElevation(ctx, marker.projectId);
          await ensureTestHouseFurniture(ctx, marker.projectId);
        }
        projectByWorkspace.set(workspaceKey, marker.projectId);
      }
      continue;
    }
    // A project with this exact name already in the workspace is
    // adopted, never duplicated or overwritten.
    const existing = (await db.select().from(schema.projects)
      .where(and(
        eq(schema.projects.workspaceKey, workspaceKey),
        eq(schema.projects.name, FOUNDER_TEST_PROJECT_NAME),
      )))[0];
    if (existing) {
      await upgradeTestHouseFrontElevation(ctx, existing.id);
      await ensureTestHouseFurniture(ctx, existing.id);
      await db.insert(schema.founderTestProjectSeeds).values({
        workspaceKey, projectId: existing.id, status: "seeded",
      });
      projectByWorkspace.set(workspaceKey, existing.id);
      continue;
    }
    const projectId = await seedWorkspace(ctx, workspaceKey);
    await db.insert(schema.founderTestProjectSeeds).values({
      workspaceKey, projectId, status: "seeded",
    });
    seededAny = true;
    projectByWorkspace.set(workspaceKey, projectId);
  }

  const callerWorkspace = caller.workspaceKey ?? "owner";
  const projectId = projectByWorkspace.get(callerWorkspace)
    ?? projectByWorkspace.get("owner") ?? null;
  return {
    seeded: seededAny,
    status: seededAny ? "seeded" : projectId != null ? "existing" : anyDeleted ? "deleted" : "existing",
    projectId,
  };
}

/**
 * Master Directive Phase 1 furniture (2026-12-28) for an
 * already-seeded test house: inserts any missing standard-furniture
 * elements by reference, once. Existing elements — including any the
 * founder moved, edited or deleted after this ran — are never
 * touched: a deleted piece stays deleted only if the whole set was
 * already placed, because the guard is "any FUR element present".
 * The same one-time run corrects the A-201 test sheet note, which
 * called the 4.0 m family-lounge balcony "full-width".
 */
async function ensureTestHouseFurniture(ctx: Ctx, pid: number): Promise<void> {
  const db = ctx.db<typeof schema>();
  const elements = await db.select().from(schema.modelElements)
    .where(eq(schema.modelElements.projectId, pid));
  if (elements.some((e) => (e.reference ?? "").startsWith("FUR-"))) return;
  const rooms = await db.select().from(schema.rooms)
    .where(eq(schema.rooms.projectId, pid));
  const roomIdOf = (name: string, level: number) =>
    rooms.find((r) => r.name === name && r.floor === level)?.id ?? null;
  for (const f of TEST_FURNITURE_DEFS) {
    await db.insert(schema.modelElements).values({
      projectId: pid, discipline: f.discipline, elementType: f.elementType,
      name: f.name, level: f.level, material: f.material, quantity: 1,
      unit: "no.", status: "modelled" as const,
      roomId: roomIdOf(f.room, f.level), reference: f.reference,
      heightM: f.heightM, lengthM: f.widthM, spec: f.spec,
      xM: f.xM, yM: f.yM, widthM: f.widthM, depthM: f.depthM, rotationDeg: 0,
      unitCost: f.unitCost,
      sourceModel: "Complete Test House Studio model (test)",
      notes: `${FOUNDER_TEST_MARKER}. Unit cost is a test allowance in NGN, not a quotation.`,
    });
  }
  // Coordination fixes on the same one-time run, only where the
  // element still sits at its old clashing position: the water tank
  // overhung the front wall and W-04, and the soil stack sat inside
  // the spine wall instead of in the ensuite.
  const nudges: Record<string, { from: [number, number]; to: [number, number] }> = {
    "PLB-01": { from: [13.5, 10.5], to: [13.9, 10.0] },
    "PLB-03": { from: [3.5, 5], to: [4.55, 5.45] },
  };
  for (const [reference, n] of Object.entries(nudges)) {
    const found = elements.find((e) => e.reference === reference);
    if (found && found.xM === n.from[0] && found.yM === n.from[1]) {
      await db.update(schema.modelElements)
        .set({ xM: n.to[0], yM: n.to[1] })
        .where(eq(schema.modelElements.id, found.id));
    }
  }
  const docs = await db.select().from(schema.documents)
    .where(eq(schema.documents.projectId, pid));
  const a201 = docs.find((d) => d.name.startsWith("A-201"));
  if (a201) {
    const body = `A-201 FRONT ELEVATION — TEST SHEET NOTES (revision P01, for review)\nTwo-storey street frontage: 4.2 m living-room sliding glass, 2.4 m dining and kitchen windows, entrance door\nwith deep timber canopy, stone piers and steps, 2.4 m first-floor bedroom windows, 4.0 m balcony\nwith glass balustrade off the family lounge (over the entrance, not full-width), stone ground floor and timber first floor, steeper\npitched roof (25 deg) with gutters and downpipes, plinth at ground level.\nThe live elevation derives from the Studio model. Conceptual test sheet — not for construction.`;
    await ctx.blobs.put(a201.blobKey, new TextEncoder().encode(body),
      { contentType: "text/plain" });
    await db.update(schema.documents)
      .set({ sizeBytes: new TextEncoder().encode(body).length })
      .where(eq(schema.documents.id, a201.id));
  }
  await db.insert(schema.activityLog).values({
    projectId: pid, division: "studio", action: "Furniture placed in the model",
    entity: `${TEST_FURNITURE_DEFS.length} standard furniture elements (FUR-01–FUR-39)`,
    detail: "Master Directive Phase 1: living-room sofa and tables, dining table, kitchen counters and island, beds and wardrobes in all four bedrooms, study desk and bookcase, and bathroom fittings placed as real elements at true size, so the plan, schedules and clash check read one furnished model. Test allowances only; kitchen and bathroom fittings sit inside the BOQ Fittings line.",
    actor: "Amara Eze (test architect)",
    entityType: "project", entityId: pid,
  });
  ctx.invalidateQueries();
}

/**
 * Front-elevation fix for an already-seeded test house (2026-12-28).
 * The founder rejected the windowless front as a toy house: rooms are
 * re-planned to face the street (front wall y = 12), eight windows are
 * recorded individually (six on the front — WIN-01 living room widened
 * to 4.2 × 2.1 m sliding glass, WIN-05/06 dining and kitchen 2.4 × 2.1 m,
 * WIN-02/03/04 first-floor bedrooms 2.4 × 1.8 m — plus WIN-07/08 at the
 * rear), the entrance door DOR-01 is centred, the balcony is 4.0 m wide over the
 * family lounge with a glass balustrade, the roof pitch rises to 25 deg, and the BOQ
 * openings allowance moves NGN 4,385,000 → NGN 5,240,000 (extra glass
 * area 14.31 m2 at the 60,000/m2 test rate — a labelled test allowance).
 * Runs only while the old geometry is present (WIN-01 not yet the
 * 4.2 m front sliding glass, or WIN-05 missing), so later founder edits stand.
 */
async function upgradeTestHouseFrontElevation(ctx: Ctx, pid: number): Promise<void> {
  const db = ctx.db<typeof schema>();
  const elements = await db.select().from(schema.modelElements)
    .where(eq(schema.modelElements.projectId, pid));
  const win01 = elements.find((e) => e.reference === "WIN-01");
  const win05 = elements.find((e) => e.reference === "WIN-05");
  if (win01 && win01.yM === 12 && (win01.widthM ?? 0) >= 4.2 && win05 && (win05.widthM ?? 0) >= 2.4) return;

  const roomDefs = [
    { floor: 0, name: "Living room", kind: "Living room", width: 6, length: 5, x: 0, y: 7, finish: "Large-format porcelain tiles (test finish)" },
    { floor: 0, name: "Dining room", kind: "Dining", width: 3.5, length: 5, x: 9, y: 7, finish: "Porcelain tiles (test finish)" },
    { floor: 0, name: "Kitchen", kind: "Kitchen", width: 3.5, length: 5, x: 12.5, y: 7, finish: "Anti-slip tiles, stone worktop (test finish)" },
    { floor: 0, name: "Guest bedroom (Bedroom 4)", kind: "Bedroom", width: 4.5, length: 5, x: 0, y: 0, finish: "Wood-effect tiles (test finish)" },
    { floor: 0, name: "Ground-floor bathroom", kind: "Bathroom", width: 2.5, length: 2, x: 4.5, y: 0, finish: "Wall & floor tiles (test finish)" },
    { floor: 0, name: "Study", kind: "Office", width: 4, length: 3.5, x: 7.5, y: 0, finish: "Wood-effect tiles (test finish)" },
    { floor: 0, name: "Utility / store", kind: "Store / utility", width: 1.7, length: 2, x: 11.5, y: 0, finish: "Screed (test finish)" },
    { floor: 0, name: "Staircase", kind: "Staircase", width: 1.8, length: 4.5, x: 14.2, y: 0, finish: "Tiled treads, steel balustrade (test finish)" },
    { floor: 0, name: "Entrance lobby", kind: "Corridor / lobby", width: 3, length: 5, x: 6, y: 7, finish: "Porcelain tiles (test finish)" },
    { floor: 1, name: "Primary bedroom", kind: "Bedroom", width: 5, length: 5, x: 0, y: 7, finish: "Wood-effect tiles (test finish)" },
    { floor: 1, name: "Ensuite bathroom", kind: "Bathroom", width: 2.5, length: 2, x: 2.5, y: 4.5, finish: "Wall & floor tiles (test finish)" },
    { floor: 1, name: "Bedroom 2", kind: "Bedroom", width: 3.5, length: 5, x: 9, y: 7, finish: "Wood-effect tiles (test finish)" },
    { floor: 1, name: "Bedroom 3", kind: "Bedroom", width: 3.5, length: 5, x: 12.5, y: 7, finish: "Wood-effect tiles (test finish)" },
    { floor: 1, name: "Family bathroom", kind: "Bathroom", width: 2.5, length: 2, x: 5.5, y: 2.5, finish: "Wall & floor tiles (test finish)" },
    { floor: 1, name: "Family lounge", kind: "Living room", width: 4, length: 3.2, x: 5, y: 7, finish: "Porcelain tiles (test finish)" },
    { floor: 1, name: "Landing", kind: "Corridor / lobby", width: 5.2, length: 2, x: 9, y: 4.5, finish: "Porcelain tiles (test finish)" },
    { floor: 1, name: "Balcony", kind: "Balcony / terrace", width: 4, length: 1.8, x: 5, y: 10.2, finish: "External tiles (test finish)" },
    { floor: 1, name: "Store", kind: "Store / utility", width: 2, length: 2, x: 12, y: 0, finish: "Screed (test finish)" },
    { floor: 1, name: "Staircase (first floor)", kind: "Staircase", width: 1.8, length: 4.5, x: 14.2, y: 0, finish: "Tiled treads, steel balustrade (test finish)" },
  ];
  const existingRooms = await db.select().from(schema.rooms)
    .where(eq(schema.rooms.projectId, pid));
  const roomId = new Map<string, number>();
  for (const r of roomDefs) {
    const found = existingRooms.find((e) => e.name === r.name && e.floor === r.floor);
    if (found) {
      await db.update(schema.rooms)
        .set({ kind: r.kind, width: r.width, length: r.length, x: r.x, y: r.y })
        .where(eq(schema.rooms.id, found.id));
      roomId.set(r.name, found.id);
    } else {
      const [row] = await db.insert(schema.rooms).values({
        projectId: pid, ...r, wallThicknessMm: 225, heightM: 3.2,
      }).returning();
      if (row) roomId.set(r.name, row.id);
    }
  }

  const wallDefs: {
    level: number; name: string; x1M: number; y1M: number; x2M: number; y2M: number;
    thicknessMm: number; role: "load_bearing" | "partition"; layer: string;
  }[] = [
    { level: 0, name: "Ground front external wall", x1M: 0, y1M: 12, x2M: 16, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 0, name: "Ground rear external wall", x1M: 0, y1M: 0, x2M: 16, y2M: 0, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 0, name: "Ground left external wall", x1M: 0, y1M: 0, x2M: 0, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 0, name: "Ground right external wall", x1M: 16, y1M: 0, x2M: 16, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 0, name: "Ground structural spine wall", x1M: 0, y1M: 5, x2M: 16, y2M: 5, thicknessMm: 225, role: "load_bearing", layer: "structure" },
    { level: 0, name: "Ground partition wall A", x1M: 4.5, y1M: 0, x2M: 4.5, y2M: 5, thicknessMm: 150, role: "partition", layer: "walls" },
    { level: 0, name: "Ground partition wall B", x1M: 11.5, y1M: 0, x2M: 11.5, y2M: 3.5, thicknessMm: 150, role: "partition", layer: "walls" },
    { level: 1, name: "First front external wall", x1M: 0, y1M: 12, x2M: 16, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 1, name: "First rear external wall", x1M: 0, y1M: 0, x2M: 16, y2M: 0, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 1, name: "First left external wall", x1M: 0, y1M: 0, x2M: 0, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 1, name: "First right external wall", x1M: 16, y1M: 0, x2M: 16, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 1, name: "First structural spine wall", x1M: 0, y1M: 6.5, x2M: 16, y2M: 6.5, thicknessMm: 225, role: "load_bearing", layer: "structure" },
    { level: 1, name: "First partition wall A", x1M: 5, y1M: 4.5, x2M: 5, y2M: 6.5, thicknessMm: 150, role: "partition", layer: "walls" },
    { level: 1, name: "First partition wall B", x1M: 9, y1M: 4.5, x2M: 9, y2M: 6.5, thicknessMm: 150, role: "partition", layer: "walls" },
  ];
  const existingWalls = await db.select().from(schema.walls)
    .where(eq(schema.walls.projectId, pid));
  for (const w of wallDefs) {
    const found = existingWalls.find((e) => e.name === w.name);
    if (found) {
      await db.update(schema.walls).set({ ...w }).where(eq(schema.walls.id, found.id));
    } else {
      await db.insert(schema.walls).values({
        projectId: pid, ...w, heightM: 3.2,
        material: "Sandcrete blockwork (test specification)",
        status: "coordinated" as const,
        notes: `${FOUNDER_TEST_MARKER}. Test wall — dimensions from the Studio model.`,
      });
    }
  }

  const openingDefs = [
    { reference: "WIN-01", elementType: "Window", name: "Living-room window W-01 (test)", level: 0, material: "Aluminium frame, tinted glazing (test spec)", room: "Living room", heightM: 2.1, lengthM: 4.2, xM: 0.9, yM: 12, widthM: 4.2, depthM: 0.15, spec: "4.2 m × 2.1 m sliding glass test window on the front (street) wall — STYLARC lesson of 2026-12-28: glass dominates the front, dark slim frames, interior visible; widened from 3.0 m; the element used in the graph change test", unitCost: 950_000, status: "coordinated" as const },
    { reference: "WIN-02", elementType: "Window", name: "Primary bedroom window W-02 (test)", level: 1, material: "Aluminium frame, tinted glazing (test spec)", room: "Primary bedroom", heightM: 1.8, lengthM: 2.4, xM: 1.3, yM: 12, widthM: 2.4, depthM: 0.15, spec: "2.4 m × 1.8 m test window on the front (street) wall, centred on the primary bedroom, dark slim frame, with insect screen — enlarged in the STYLARC lesson of 2026-12-28", unitCost: 580_000, status: "modelled" as const },
    { reference: "WIN-03", elementType: "Window", name: "Bedroom 2 window W-03 (test)", level: 1, material: "Aluminium frame, tinted glazing (test spec)", room: "Bedroom 2", heightM: 1.8, lengthM: 2.4, xM: 9.55, yM: 12, widthM: 2.4, depthM: 0.15, spec: "2.4 m × 1.8 m test window on the front (street) wall, centred on bedroom 2, dark slim frame, with insect screen — enlarged in the STYLARC lesson of 2026-12-28", unitCost: 580_000, status: "modelled" as const },
    { reference: "WIN-04", elementType: "Window", name: "Bedroom 3 window W-04 (test)", level: 1, material: "Aluminium frame, tinted glazing (test spec)", room: "Bedroom 3", heightM: 1.8, lengthM: 2.4, xM: 13.05, yM: 12, widthM: 2.4, depthM: 0.15, spec: "2.4 m × 1.8 m test window on the front (street) wall, centred on bedroom 3, dark slim frame, with insect screen — enlarged in the STYLARC lesson of 2026-12-28", unitCost: 580_000, status: "modelled" as const },
    { reference: "WIN-05", elementType: "Window", name: "Dining-room window W-05 (test)", level: 0, material: "Aluminium frame, tinted glazing (test spec)", room: "Dining room", heightM: 2.1, lengthM: 2.4, xM: 9.55, yM: 12, widthM: 2.4, depthM: 0.15, spec: "2.4 m × 2.1 m test window on the front (street) wall, centred on the dining room, dark slim frame, with insect screen — enlarged in the STYLARC lesson of 2026-12-28", unitCost: 580_000, status: "modelled" as const },
    { reference: "WIN-06", elementType: "Window", name: "Kitchen window W-06 (test)", level: 0, material: "Aluminium frame, tinted glazing (test spec)", room: "Kitchen", heightM: 2.1, lengthM: 2.4, xM: 13.05, yM: 12, widthM: 2.4, depthM: 0.15, spec: "2.4 m × 2.1 m test window on the front (street) wall, centred on the kitchen, dark slim frame, with insect screen — enlarged in the STYLARC lesson of 2026-12-28", unitCost: 580_000, status: "modelled" as const },
    { reference: "WIN-07", elementType: "Window", name: "Guest bedroom window W-07 (test)", level: 0, material: "Aluminium frame, tinted glazing (test spec)", room: "Guest bedroom (Bedroom 4)", heightM: 1.5, lengthM: 1.5, xM: 1.5, yM: 0, widthM: 1.5, depthM: 0.15, spec: "1.5 m × 1.5 m test window on the rear (garden) wall, centred on the guest bedroom, with insect screen", unitCost: 420_000, status: "modelled" as const },
    { reference: "WIN-08", elementType: "Window", name: "Study window W-08 (test)", level: 0, material: "Aluminium frame, tinted glazing (test spec)", room: "Study", heightM: 1.5, lengthM: 1.5, xM: 8.75, yM: 0, widthM: 1.5, depthM: 0.15, spec: "1.5 m × 1.5 m test window on the rear (garden) wall, centred on the study, with insect screen", unitCost: 420_000, status: "modelled" as const },
    { reference: "DOR-01", elementType: "Door", name: "Entrance door D-01 (test)", level: 0, material: "Timber entrance door, dark stain (test spec)", room: "Entrance lobby", heightM: 2.4, lengthM: 1.2, xM: 6.9, yM: 10.8, widthM: 1.2, depthM: 0.1, spec: "Test timber entrance door with multipoint lock, centred on the front (street) wall in the entrance lobby, with steps, stone piers and deep timber canopy — STYLARC lesson of 2026-12-28", unitCost: 850_000, status: "modelled" as const },
  ];
  for (const o of openingDefs) {
    const { room, ...fields } = o;
    const values = {
      ...fields, discipline: "Architecture" as const, quantity: 1, unit: "no.",
      roomId: roomId.get(room) ?? null, rotationDeg: 0,
    };
    const found = elements.find((e) => e.reference === o.reference);
    if (found) {
      await db.update(schema.modelElements).set(values)
        .where(eq(schema.modelElements.id, found.id));
    } else {
      await db.insert(schema.modelElements).values({
        projectId: pid, ...values,
        sourceModel: "Complete Test House Studio model (test)",
        notes: `${FOUNDER_TEST_MARKER}. Unit cost is a test allowance in NGN, not a quotation.`,
      });
    }
  }
  // Service elements follow their re-planned rooms.
  const moved: Record<string, { xM: number; yM: number; room: string }> = {
    "DOR-02": { xM: 7.5, yM: 1.75, room: "Study" },
    "ELE-01": { xM: 11.7, yM: 0.8, room: "Utility / store" },
    "ELE-02": { xM: 12.4, yM: 1, room: "Utility / store" },
    "ELE-03": { xM: 2.7, yM: 9.5, room: "Living room" },
    "MEC-01": { xM: 2.2, yM: 11, room: "Primary bedroom" },
    "PLB-01": { xM: 13.9, yM: 10.0, room: "Bedroom 3" },
    "PLB-02": { xM: 4.8, yM: 0.8, room: "Ground-floor bathroom" },
    "PLB-03": { xM: 4.55, yM: 5.45, room: "Ensuite bathroom" },
    "FIR-01": { xM: 6.5, yM: 9.8, room: "Entrance lobby" },
  };
  for (const [reference, pos] of Object.entries(moved)) {
    const found = elements.find((e) => e.reference === reference);
    if (found) {
      await db.update(schema.modelElements)
        .set({ xM: pos.xM, yM: pos.yM, roomId: roomId.get(pos.room) ?? found.roomId })
        .where(eq(schema.modelElements.id, found.id));
    }
  }

  // BOQ openings: the already-priced W-01 widening, nothing invented.
  const boq = await db.select().from(schema.boqItems)
    .where(eq(schema.boqItems.projectId, pid));
  const openings = boq.find((b) => b.section === "Openings");
  const openingsRate = 5_240_000;
  const openingsDescription =
    "Windows (8 no.) and doors incl. W-01 living-room sliding glass 4.2 m, dining and kitchen front windows 2.4 m, three first-floor front bedroom windows 2.4 m (test allowance)";
  if (openings) {
    await db.update(schema.boqItems).set({
      description: openingsDescription, quantity: 1, rate: openingsRate,
      labourRate: Math.round(openingsRate * 0.3),
      materialRate: Math.round(openingsRate * 0.6),
      equipmentRate: openingsRate - Math.round(openingsRate * 0.3) - Math.round(openingsRate * 0.6),
      updatedAt: new Date(),
    }).where(eq(schema.boqItems.id, openings.id));
  } else {
    await db.insert(schema.boqItems).values({
      projectId: pid, section: "Openings", description: openingsDescription,
      unit: "item", quantity: 1, rate: openingsRate,
      labourRate: Math.round(openingsRate * 0.3),
      materialRate: Math.round(openingsRate * 0.6),
      equipmentRate: openingsRate - Math.round(openingsRate * 0.3) - Math.round(openingsRate * 0.6),
      source: TEST_SOURCE, sourceDate: isoDay(0), confidence: "low",
    });
  }
  const boqAfter = await db.select().from(schema.boqItems)
    .where(eq(schema.boqItems.projectId, pid));
  const boqTotal = boqAfter.reduce((sum, b) => sum + b.quantity * b.rate, 0);
  const revisions = await db.select().from(schema.boqRevisions)
    .where(eq(schema.boqRevisions.projectId, pid));
  await db.insert(schema.boqRevisions).values({
    projectId: pid,
    revision: revisions.reduce((m, r) => Math.max(m, r.revision), 0) + 1,
    total: boqTotal,
    note: `TEST cost plan — STYLARC lesson applied 2026-12-28: openings allowance NGN 5,240,000 (was 4,385,000; front glass area 17.55 -> 31.86 m2, +14.31 m2 at the test rate of 60,000/m2 = +858,600, rounded); W-01 now 4.2 m sliding glass; total NGN ${boqTotal.toLocaleString("en-NG")} before contingency. Every rate a labelled test allowance, not a quotation.`,
    snapshot: JSON.stringify(boqAfter.map((b) => ({
      section: b.section, description: b.description, unit: b.unit,
      quantity: b.quantity, rate: b.rate, source: b.source, sourceDate: b.sourceDate,
    }))),
    createdBy: "Ngozi Bello (test QS)",
  });
  await db.insert(schema.activityLog).values({
    projectId: pid, division: "studio", action: "Front elevation fixed",
    entity: "W-01 widening applied; front windows recorded",
    detail: "Rooms re-planned to face the street; W-01 now modelled as 4.2 m sliding glass on the front wall with 2.4 m dining, kitchen and three first-floor bedroom windows, centred entrance door with steps, stone piers and deep timber canopy, and a 4.0 m balcony over the family lounge. Openings allowance NGN 5,240,000.",
    actor: "Amara Eze (test architect)",
    entityType: "project", entityId: pid,
  });
  ctx.invalidateQueries();
}

async function seedWorkspace(ctx: Ctx, workspaceKey: string): Promise<number> {
  const db = ctx.db<typeof schema>();
  const today = isoDay(0);
  const startDate = isoDay(-21);
  const targetDate = isoDay(330);

  const [project] = await db.insert(schema.projects).values({
    workspaceKey,
    name: FOUNDER_TEST_PROJECT_NAME,
    type: "Residential — single home",
    location: "Lagos, Nigeria",
    country: "Nigeria",
    countryCode: "NG",
    currency: "NGN",
    client: "Adaeze Okafor",
    budget: 85_000_000,
    plotArea: 1350,
    floors: 2,
    description:
      "TEST PROJECT — created for the founder to test every ARCHSPHERE feature. " +
      "A complete two-floor, four-bedroom family house on a 30 m × 45 m plot (1,350 m²) in Lagos, Nigeria, " +
      "for test client Adaeze Okafor, budget NGN 85,000,000. Living room, dining, kitchen, study, " +
      "four bedrooms and three bathrooms are modelled in Studio; Site, Engineering, Build, Connect, Twin, " +
      "Intelligence and the Building Intelligence Graph all carry test records. Every price is a labelled " +
      "test allowance, not a verified quotation. Delete this project when testing is finished — it will not come back.",
    status: "active",
    startDate,
    targetDate,
    jurisdiction: "Lagos State, Nigeria",
    latitude: 6.45407,
    longitude: 3.39467,
    timezone: "Africa/Lagos",
    regulatoryContext:
      "TEST RECORD — planning and building approval route for Lagos State to be verified with the " +
      "responsible authority before any real project relies on it. No approval is claimed for this test house.",
    approvalContext:
      "TEST RECORD — conceptual test design. A named architect, structural engineer and quantity surveyor " +
      "must review and approve real work; nothing here is approved construction information.",
    profileData: JSON.stringify({
      units: 1,
      grossFloorAreaM2: 246,
      structuralSystem: "Reinforced concrete frame with sandcrete block infill (test specification)",
      occupancy: "4 bedrooms, 3 bathrooms, living, dining, kitchen and study",
      designLifeYears: 50,
      parkingSpaces: 4,
    }),
    unitSystem: "metric",
    coverKind: "residential",
    contingencyPct: 5,
    taxPct: 0,
    createdAt: atDay(-21),
  }).returning();
  if (!project) throw new Error("Couldn't create the founder test project.");
  const pid = project.id;

  // 14-stage lifecycle: early stages done, design/engineering/cost/
  // procurement/construction in progress, handover onwards ahead.
  const stageStatuses = [
    "done", "done", "done", "in_progress", "done", "in_progress",
    "in_progress", "not_started", "in_progress", "in_progress",
    "in_progress", "not_started", "not_started", "not_started",
  ] as const;
  await db.insert(schema.stageStatus).values(
    stageStatuses.map((status, stage) => ({ projectId: pid, stage, status })),
  );

  // ---- Team (Connect) -------------------------------------------------
  const teamRows = [
    { name: "Fatai Ogianalu", role: "Project owner / founder", firm: "ARCHSPHERE (founder)", division: "intelligence", accessRole: "admin" as const },
    { name: "Adaeze Okafor", role: "Client (test client)", firm: "Test client", division: "connect", accessRole: "approver" as const },
    { name: "Amara Eze (test architect)", role: "Architect", firm: "TEST — Studio practice", division: "studio", accessRole: "admin" as const },
    { name: "Chidi Nwosu (test engineer)", role: "Structural engineer", firm: "TEST — Engineering practice", division: "engineering", accessRole: "approver" as const },
    { name: "Ngozi Bello (test QS)", role: "Quantity surveyor", firm: "TEST — Cost consultancy", division: "build", accessRole: "approver" as const },
    { name: "Tunde Adeyemi (test MEP engineer)", role: "Electrical / mechanical engineer", firm: "TEST — MEP practice", division: "engineering", accessRole: "contributor" as const },
    { name: "Blessing Ojo (test site manager)", role: "Site manager", firm: "TEST — Contractor", division: "build", accessRole: "contributor" as const },
  ];
  await db.insert(schema.teamMembers).values(teamRows.map((t) => ({
    projectId: pid, ...t, contact: "Test record — no contact details",
  })));

  // ---- Site -----------------------------------------------------------
  await db.insert(schema.siteAnalyses).values({
    projectId: pid,
    plotLength: 45,
    plotWidth: 30,
    orientation: "Frontage facing south-west (test record — verify by survey)",
    terrain: "Flat urban plot, gentle fall to the rear drain (test record)",
    soil: "Sandy clay assumed for testing — geotechnical investigation still required",
    floodRisk: "medium",
    accessRoad: "Paved residential street to the front boundary; 6 m gate opening (test record)",
    zoning: "Residential (test record — confirm current Lagos State planning designation)",
    setbackFront: 6,
    setbackSide: 3,
    setbackRear: 4.5,
    maxCoveragePct: 45,
    maxFloors: 3,
    utilities: "Water, Electricity, Drainage, Broadband, Waste collection",
    constraints:
      "TEST RECORD — mature tree at rear-left to retain; overhead line along front boundary; " +
      "neighbouring two-storey houses both sides; rainy-season surface water to manage.",
    landCost: null,
    buildCostPerM2: 310_000,
    expectedValue: null,
    professionalFeesPct: 8,
    climate:
      "Lagos coastal climate — live weather and 2015–2024 typical climate load in this division " +
      "from the recorded coordinates (Open-Meteo).",
    prevailingWind: "South-westerly from the Atlantic for much of the year (test note — verify locally)",
    rainfall: "Heavy rainy season roughly April–October; drainage and roof detailing are critical (test note)",
    elevation: "Low-lying coastal plain (test record — confirm by survey)",
    latitude: 6.45407,
    longitude: 3.39467,
    sourceName:
      "TEST plot record; Lagos city-centre coordinates from GeoNames via Geolocatify — not a surveyed boundary",
    sourceDate: today,
    nearbyInfrastructure:
      "TEST RECORD — schools, markets, hospital and bus routes recorded as nearby for feasibility testing; verify before relying on them.",
    slopePct: 1.2,
    drainageNotes:
      "TEST RECORD — rear boundary drain; design falls away from the house to a soakaway and the street drain, " +
      "sized for intense rainy-season storms. Flood route must be checked against the authority flood map.",
    planningNotes:
      "TEST RECORD — 30 m × 45 m plot, 1,350 m², two floors proposed within a three-floor test limit; " +
      "coverage, setbacks and parking to be confirmed with Lagos State planning authority.",
    confidence: "low",
    updatedAt: new Date(),
  });
  await db.insert(schema.siteConstraints).values({
    projectId: pid,
    name: "Complete Test House constraints (test)",
    minAreaM2: 900, maxAreaM2: 2000, maxRoofAgeYears: 30,
    floodplain: "no", protectedHabitat: "either",
    maxOccupiedPct: 45, maxSlopePct: 5, maxSlopeDeviationPct: 10,
  });
  await db.insert(schema.parcels).values({
    workspaceKey,
    parcelRef: "TEST-LAGOS-30x45",
    areaM2: 1350,
    locality: "Lagos, Nigeria (test plot)",
    country: "Nigeria",
    countryCode: "NG",
    landUse: "Residential",
    projectId: pid,
    floodplain: false,
    protectedHabitat: false,
    occupiedPct: 14,
    slopePct: 1.2,
    slopeDeviationPct: 2,
    askingPrice: null,
    currency: "NGN",
    permitStatus: "unknown",
    sourceName: FOUNDER_TEST_MARKER,
    notes: "30 m × 45 m test plot for Complete Test House. Not a real listing, valuation or surveyed parcel.",
  });
  await db.insert(schema.weatherObservations).values([
    {
      projectId: pid, observedAt: `${isoDay(-2)}T09:00`, temperatureC: 29.5,
      humidityPct: 78, rainfallMm: 4.2, windSpeedKmh: 11, windDirectionDeg: 225,
      solarWm2: null, conditions: "Warm, humid, light rain earlier (test observation)",
      source: "Manual test observation — not a weather station record",
      notes: FOUNDER_TEST_MARKER,
    },
    {
      projectId: pid, observedAt: `${isoDay(-1)}T15:00`, temperatureC: 31.8,
      humidityPct: 71, rainfallMm: 0, windSpeedKmh: 14, windDirectionDeg: 230,
      solarWm2: null, conditions: "Hot afternoon, south-westerly breeze (test observation)",
      source: "Manual test observation — not a weather station record",
      notes: FOUNDER_TEST_MARKER,
    },
  ]);

  // ---- Studio spaces (the model every division reads) ------------------
  // 16 m × 12 m footprint, front (street / driveway side) at y = 12,
  // rear garden side at y = 0. The house faces the street like a
  // standard house: ground floor — living room, entrance lobby,
  // dining and kitchen across the front band (y 7–12), guest bedroom,
  // bathroom, study, utility and staircase to the rear; first floor —
  // primary bedroom, family lounge, bedrooms 2 and 3 across the front
  // band (y 7–12), ensuite, bathrooms, landing, store and staircase
  // to the rear, balcony projecting from the family lounge over the
  // entrance. 19 spaces, same names as before, just repositioned.
  const roomDefs = [
    { floor: 0, name: "Living room", kind: "Living room", width: 6, length: 5, x: 0, y: 7, finish: "Large-format porcelain tiles (test finish)" },
    { floor: 0, name: "Dining room", kind: "Dining", width: 3.5, length: 5, x: 9, y: 7, finish: "Porcelain tiles (test finish)" },
    { floor: 0, name: "Kitchen", kind: "Kitchen", width: 3.5, length: 5, x: 12.5, y: 7, finish: "Anti-slip tiles, stone worktop (test finish)" },
    { floor: 0, name: "Guest bedroom (Bedroom 4)", kind: "Bedroom", width: 4.5, length: 5, x: 0, y: 0, finish: "Wood-effect tiles (test finish)" },
    { floor: 0, name: "Ground-floor bathroom", kind: "Bathroom", width: 2.5, length: 2, x: 4.5, y: 0, finish: "Wall & floor tiles (test finish)" },
    { floor: 0, name: "Study", kind: "Office", width: 4, length: 3.5, x: 7.5, y: 0, finish: "Wood-effect tiles (test finish)" },
    { floor: 0, name: "Utility / store", kind: "Store / utility", width: 1.7, length: 2, x: 11.5, y: 0, finish: "Screed (test finish)" },
    { floor: 0, name: "Staircase", kind: "Staircase", width: 1.8, length: 4.5, x: 14.2, y: 0, finish: "Tiled treads, steel balustrade (test finish)" },
    { floor: 0, name: "Entrance lobby", kind: "Corridor / lobby", width: 3, length: 5, x: 6, y: 7, finish: "Porcelain tiles (test finish)" },
    { floor: 1, name: "Primary bedroom", kind: "Bedroom", width: 5, length: 5, x: 0, y: 7, finish: "Wood-effect tiles (test finish)" },
    { floor: 1, name: "Ensuite bathroom", kind: "Bathroom", width: 2.5, length: 2, x: 2.5, y: 4.5, finish: "Wall & floor tiles (test finish)" },
    { floor: 1, name: "Bedroom 2", kind: "Bedroom", width: 3.5, length: 5, x: 9, y: 7, finish: "Wood-effect tiles (test finish)" },
    { floor: 1, name: "Bedroom 3", kind: "Bedroom", width: 3.5, length: 5, x: 12.5, y: 7, finish: "Wood-effect tiles (test finish)" },
    { floor: 1, name: "Family bathroom", kind: "Bathroom", width: 2.5, length: 2, x: 5.5, y: 2.5, finish: "Wall & floor tiles (test finish)" },
    { floor: 1, name: "Family lounge", kind: "Living room", width: 4, length: 3.2, x: 5, y: 7, finish: "Porcelain tiles (test finish)" },
    { floor: 1, name: "Landing", kind: "Corridor / lobby", width: 5.2, length: 2, x: 9, y: 4.5, finish: "Porcelain tiles (test finish)" },
    { floor: 1, name: "Balcony", kind: "Balcony / terrace", width: 4, length: 1.8, x: 5, y: 10.2, finish: "External tiles (test finish)" },
    { floor: 1, name: "Store", kind: "Store / utility", width: 2, length: 2, x: 12, y: 0, finish: "Screed (test finish)" },
    { floor: 1, name: "Staircase (first floor)", kind: "Staircase", width: 1.8, length: 4.5, x: 14.2, y: 0, finish: "Tiled treads, steel balustrade (test finish)" },
  ];
  const roomId = new Map<string, number>();
  for (const r of roomDefs) {
    const [row] = await db.insert(schema.rooms).values({
      projectId: pid, ...r, wallThicknessMm: 225, heightM: 3.2,
    }).returning();
    if (row) roomId.set(r.name, row.id);
  }

  // Walls: perimeter and key internal walls on both floors, on named
  // drafting layers so Studio layers, dimensions and properties work.
  // Front = street side (y = 12, driveway and entrance); rear =
  // garden side (y = 0). The spine wall sits at y = 5 on the ground
  // floor (rear rooms end there) and at y = 6.5 on the first floor
  // (rear rooms end there), so it never cuts through a room; the
  // partitions follow real room edges on each floor.
  // No separate "services wall" along the spine: the structural spine
  // wall already covers that segment — a second wall there is a duplicate.
  const wallDefs: {
    level: number; name: string; x1M: number; y1M: number; x2M: number; y2M: number;
    thicknessMm: number; role: "load_bearing" | "non_load_bearing" | "partition" | "retaining";
    layer: string;
  }[] = [
    { level: 0, name: "Ground front external wall", x1M: 0, y1M: 12, x2M: 16, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 0, name: "Ground rear external wall", x1M: 0, y1M: 0, x2M: 16, y2M: 0, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 0, name: "Ground left external wall", x1M: 0, y1M: 0, x2M: 0, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 0, name: "Ground right external wall", x1M: 16, y1M: 0, x2M: 16, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 0, name: "Ground structural spine wall", x1M: 0, y1M: 5, x2M: 16, y2M: 5, thicknessMm: 225, role: "load_bearing", layer: "structure" },
    { level: 0, name: "Ground partition wall A", x1M: 4.5, y1M: 0, x2M: 4.5, y2M: 5, thicknessMm: 150, role: "partition", layer: "walls" },
    { level: 0, name: "Ground partition wall B", x1M: 11.5, y1M: 0, x2M: 11.5, y2M: 3.5, thicknessMm: 150, role: "partition", layer: "walls" },
    { level: 1, name: "First front external wall", x1M: 0, y1M: 12, x2M: 16, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 1, name: "First rear external wall", x1M: 0, y1M: 0, x2M: 16, y2M: 0, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 1, name: "First left external wall", x1M: 0, y1M: 0, x2M: 0, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 1, name: "First right external wall", x1M: 16, y1M: 0, x2M: 16, y2M: 12, thicknessMm: 225, role: "load_bearing", layer: "walls" },
    { level: 1, name: "First structural spine wall", x1M: 0, y1M: 6.5, x2M: 16, y2M: 6.5, thicknessMm: 225, role: "load_bearing", layer: "structure" },
    { level: 1, name: "First partition wall A", x1M: 5, y1M: 4.5, x2M: 5, y2M: 6.5, thicknessMm: 150, role: "partition", layer: "walls" },
    { level: 1, name: "First partition wall B", x1M: 9, y1M: 4.5, x2M: 9, y2M: 6.5, thicknessMm: 150, role: "partition", layer: "walls" },
  ];
  await db.insert(schema.walls).values(wallDefs.map((w) => ({
    projectId: pid, ...w, heightM: 3.2,
    material: "Sandcrete blockwork (test specification)",
    status: "coordinated" as const,
    notes: `${FOUNDER_TEST_MARKER}. Test wall — dimensions from the Studio model.`,
  })));

  // ---- Model elements (BIM / graph components) -------------------------
  type ElementDef = {
    reference: string; discipline: "Architecture" | "Structure" | "Electrical" | "Mechanical" | "Plumbing" | "Fire" | "Civil";
    elementType: string; name: string; level: number; material: string;
    quantity: number; unit: string; room?: string;
    thicknessMm?: number; heightM?: number; lengthM?: number;
    xM?: number; yM?: number; widthM?: number; depthM?: number;
    spec: string; fireRating?: string; thermalValue?: string; acousticValue?: string;
    unitCost: number; status?: "modelled" | "coordinated" | "issued" | "built";
  };
  const elementDefs: ElementDef[] = [
    { reference: "FND-01", discipline: "Structure", elementType: "Foundation", name: "Pad foundations (test)", level: 0, material: "Reinforced concrete (test spec)", quantity: 18, unit: "no.", thicknessMm: 600, heightM: 0.6, xM: 0.4, yM: 0.4, widthM: 1.8, depthM: 1.8, spec: "Test foundation schedule — sizes subject to geotechnical report and structural design", unitCost: 420_000, status: "coordinated" },
    { reference: "COL-01", discipline: "Structure", elementType: "Column", name: "Ground-floor columns C1–C12 (test)", level: 0, material: "Reinforced concrete (test spec)", quantity: 12, unit: "no.", thicknessMm: 300, heightM: 3.2, xM: 5.85, yM: 4.85, widthM: 0.3, depthM: 0.3, spec: "300 × 300 mm test columns on the structural grid", fireRating: "Test note — confirm required rating", unitCost: 310_000, status: "coordinated" },
    { reference: "BEA-01", discipline: "Structure", elementType: "Beam", name: "First-floor beams B1–B10 (test)", level: 1, material: "Reinforced concrete (test spec)", quantity: 10, unit: "no.", thicknessMm: 300, heightM: 0.5, lengthM: 6, xM: 0, yM: 4.85, widthM: 6, depthM: 0.3, spec: "Test beam schedule — preliminary sizes only", unitCost: 520_000, status: "modelled" },
    { reference: "SLB-01", discipline: "Structure", elementType: "Slab", name: "First-floor suspended slab (test)", level: 1, material: "Reinforced concrete (test spec)", quantity: 192, unit: "m²", thicknessMm: 175, heightM: 0.175, xM: 0, yM: 0, widthM: 16, depthM: 12, spec: "175 mm test slab over 16 m × 12 m footprint", acousticValue: "Test note — confirm separating-floor performance", unitCost: 46_000, status: "coordinated" },
    { reference: "ROF-01", discipline: "Architecture", elementType: "Roof", name: "Pitched roof, stone-coated sheets (test)", level: 1, material: "Stone-coated metal sheets on timber/steel trusses (test spec)", quantity: 228, unit: "m²", heightM: 2.8, xM: 0, yM: 0, widthM: 16, depthM: 12, spec: "Test roof build-up with ventilated cavity, insulation and rainwater goods", thermalValue: "Test note — confirm U-value with designer", unitCost: 38_000, status: "modelled" },
    { reference: "WIN-01", discipline: "Architecture", elementType: "Window", name: "Living-room window W-01 (test)", level: 0, material: "Aluminium frame, tinted glazing (test spec)", quantity: 1, unit: "no.", room: "Living room", heightM: 2.1, lengthM: 4.2, xM: 0.9, yM: 12, widthM: 4.2, depthM: 0.15, spec: "4.2 m × 2.1 m sliding glass test window on the front (street) wall — STYLARC lesson of 2026-12-28: glass dominates the front, dark slim frames, interior visible; widened from 3.0 m; the element used in the graph change test", thermalValue: "Test note — confirm glazing performance", acousticValue: "Test note — confirm acoustic rating", unitCost: 950_000, status: "coordinated" },
    { reference: "WIN-02", discipline: "Architecture", elementType: "Window", name: "Primary bedroom window W-02 (test)", level: 1, material: "Aluminium frame, tinted glazing (test spec)", quantity: 1, unit: "no.", room: "Primary bedroom", heightM: 1.8, lengthM: 2.4, xM: 1.3, yM: 12, widthM: 2.4, depthM: 0.15, spec: "2.4 m × 1.8 m test window on the front (street) wall, centred on the primary bedroom, dark slim frame, with insect screen — enlarged in the STYLARC lesson of 2026-12-28", unitCost: 580_000, status: "modelled" },
    { reference: "WIN-03", discipline: "Architecture", elementType: "Window", name: "Bedroom 2 window W-03 (test)", level: 1, material: "Aluminium frame, tinted glazing (test spec)", quantity: 1, unit: "no.", room: "Bedroom 2", heightM: 1.8, lengthM: 2.4, xM: 9.55, yM: 12, widthM: 2.4, depthM: 0.15, spec: "2.4 m × 1.8 m test window on the front (street) wall, centred on bedroom 2, dark slim frame, with insect screen — enlarged in the STYLARC lesson of 2026-12-28", unitCost: 580_000, status: "modelled" },
    { reference: "WIN-04", discipline: "Architecture", elementType: "Window", name: "Bedroom 3 window W-04 (test)", level: 1, material: "Aluminium frame, tinted glazing (test spec)", quantity: 1, unit: "no.", room: "Bedroom 3", heightM: 1.8, lengthM: 2.4, xM: 13.05, yM: 12, widthM: 2.4, depthM: 0.15, spec: "2.4 m × 1.8 m test window on the front (street) wall, centred on bedroom 3, dark slim frame, with insect screen — enlarged in the STYLARC lesson of 2026-12-28", unitCost: 580_000, status: "modelled" },
    { reference: "WIN-05", discipline: "Architecture", elementType: "Window", name: "Dining-room window W-05 (test)", level: 0, material: "Aluminium frame, tinted glazing (test spec)", quantity: 1, unit: "no.", room: "Dining room", heightM: 2.1, lengthM: 2.4, xM: 9.55, yM: 12, widthM: 2.4, depthM: 0.15, spec: "2.4 m × 2.1 m test window on the front (street) wall, centred on the dining room, dark slim frame, with insect screen — enlarged in the STYLARC lesson of 2026-12-28", unitCost: 580_000, status: "modelled" },
    { reference: "WIN-06", discipline: "Architecture", elementType: "Window", name: "Kitchen window W-06 (test)", level: 0, material: "Aluminium frame, tinted glazing (test spec)", quantity: 1, unit: "no.", room: "Kitchen", heightM: 2.1, lengthM: 2.4, xM: 13.05, yM: 12, widthM: 2.4, depthM: 0.15, spec: "2.4 m × 2.1 m test window on the front (street) wall, centred on the kitchen, dark slim frame, with insect screen — enlarged in the STYLARC lesson of 2026-12-28", unitCost: 580_000, status: "modelled" },
    { reference: "WIN-07", discipline: "Architecture", elementType: "Window", name: "Guest bedroom window W-07 (test)", level: 0, material: "Aluminium frame, tinted glazing (test spec)", quantity: 1, unit: "no.", room: "Guest bedroom (Bedroom 4)", heightM: 1.5, lengthM: 1.5, xM: 1.5, yM: 0, widthM: 1.5, depthM: 0.15, spec: "1.5 m × 1.5 m test window on the rear (garden) wall, centred on the guest bedroom, with insect screen", unitCost: 420_000, status: "modelled" },
    { reference: "WIN-08", discipline: "Architecture", elementType: "Window", name: "Study window W-08 (test)", level: 0, material: "Aluminium frame, tinted glazing (test spec)", quantity: 1, unit: "no.", room: "Study", heightM: 1.5, lengthM: 1.5, xM: 8.75, yM: 0, widthM: 1.5, depthM: 0.15, spec: "1.5 m × 1.5 m test window on the rear (garden) wall, centred on the study, with insect screen", unitCost: 420_000, status: "modelled" },
    { reference: "DOR-01", discipline: "Architecture", elementType: "Door", name: "Entrance door D-01 (test)", level: 0, material: "Timber entrance door, dark stain (test spec)", quantity: 1, unit: "no.", room: "Entrance lobby", heightM: 2.4, lengthM: 1.2, xM: 6.9, yM: 10.8, widthM: 1.2, depthM: 0.1, spec: "Test timber entrance door with multipoint lock, centred on the front (street) wall in the entrance lobby, with steps, stone piers and deep timber canopy — STYLARC lesson of 2026-12-28", fireRating: "Test note — confirm if a fire rating is required", unitCost: 850_000, status: "modelled" },
    { reference: "DOR-02", discipline: "Architecture", elementType: "Door", name: "Internal doors D-02 set (test)", level: 0, material: "Flush timber doors (test spec)", quantity: 12, unit: "no.", room: "Study", heightM: 2.1, lengthM: 0.9, xM: 7.5, yM: 1.75, widthM: 0.9, depthM: 0.05, spec: "Test internal door set", unitCost: 185_000, status: "modelled" },
    { reference: "STA-01", discipline: "Architecture", elementType: "Stair", name: "Main staircase (test)", level: 0, material: "Reinforced concrete, tiled (test spec)", quantity: 1, unit: "no.", room: "Staircase", heightM: 3.2, lengthM: 4.5, xM: 14.2, yM: 0, widthM: 1.8, depthM: 4.5, spec: "Test dog-leg stair, ground to first floor", unitCost: 1_450_000, status: "coordinated" },
    { reference: "ELE-01", discipline: "Electrical", elementType: "Distribution board", name: "Main distribution board (test)", level: 0, material: "Metal-clad DB with surge protection (test spec)", quantity: 1, unit: "no.", room: "Utility / store", heightM: 0.9, xM: 11.7, yM: 0.8, widthM: 0.6, depthM: 0.2, spec: "Test load schedule — supply size to be confirmed with the distribution company", unitCost: 780_000, status: "modelled" },
    { reference: "ELE-02", discipline: "Electrical", elementType: "Other", name: "Inverter + battery backup (test)", level: 0, material: "Hybrid inverter and lithium battery (test spec)", quantity: 1, unit: "set", room: "Utility / store", heightM: 1.2, xM: 12.4, yM: 1, widthM: 0.8, depthM: 0.4, spec: "Test backup for lighting, fans, fridge and study loads — size from the electrical calc sheet", unitCost: 3_850_000, status: "modelled" },
    { reference: "ELE-03", discipline: "Electrical", elementType: "Light fitting", name: "Lighting points set (test)", level: 0, material: "LED fittings (test spec)", quantity: 64, unit: "no.", room: "Living room", heightM: 0.15, xM: 2.7, yM: 9.5, widthM: 0.3, depthM: 0.3, spec: "Test lighting layout — 64 points across both floors", unitCost: 42_000, status: "modelled" },
    { reference: "MEC-01", discipline: "Mechanical", elementType: "AHU / FCU", name: "Split air-conditioning units (test)", level: 1, material: "Inverter split units (test spec)", quantity: 6, unit: "no.", room: "Primary bedroom", heightM: 0.35, xM: 2.2, yM: 11, widthM: 1, depthM: 0.25, spec: "Test HVAC — living, primary bedroom, bedrooms 2–3, guest bedroom and study", unitCost: 720_000, status: "modelled" },
    { reference: "PLB-01", discipline: "Plumbing", elementType: "Water tank", name: "Overhead water tank + pump (test)", level: 1, material: "GRP tank on steel stand (test spec)", quantity: 1, unit: "set", xM: 13.9, yM: 10.0, widthM: 1.8, depthM: 1.8, heightM: 1.6, spec: "Test storage from the water-demand calc sheet; borehole/mains source to confirm", unitCost: 1_650_000, status: "modelled" },
    { reference: "PLB-02", discipline: "Plumbing", elementType: "Sanitary set", name: "Bathroom sanitary sets (test)", level: 0, material: "Ceramic suites, chrome fittings (test spec)", quantity: 3, unit: "set", room: "Ground-floor bathroom", heightM: 0.8, xM: 4.8, yM: 0.8, widthM: 1.6, depthM: 0.7, spec: "Three test bathrooms — ground, family and ensuite", unitCost: 940_000, status: "modelled" },
    { reference: "PLB-03", discipline: "Plumbing", elementType: "Pipe run", name: "Soil and waste stacks (test)", level: 0, material: "uPVC pipework (test spec)", quantity: 3, unit: "no.", room: "Ensuite bathroom", heightM: 6.4, xM: 4.55, yM: 5.45, widthM: 0.15, depthM: 0.15, spec: "Test drainage stacks to inspection chambers", unitCost: 385_000, status: "modelled" },
    { reference: "FIR-01", discipline: "Fire", elementType: "Detector", name: "Smoke/heat detectors + extinguishers (test)", level: 0, material: "Battery detectors, dry-powder extinguishers (test spec)", quantity: 10, unit: "no.", room: "Entrance lobby", heightM: 0.1, xM: 6.5, yM: 9.8, widthM: 0.15, depthM: 0.15, spec: "Test fire-protection set — escape and detection to be checked by the fire reviewer", fireRating: "Test note — confirm requirements", unitCost: 58_000, status: "modelled" },
    { reference: "CIV-01", discipline: "Civil", elementType: "Drainage run", name: "Surface-water drainage + soakaway (test)", level: 0, material: "uPVC/concrete channels (test spec)", quantity: 68, unit: "m", lengthM: 68, xM: 1, yM: -0.6, widthM: 14, depthM: 0.3, spec: "Test rear perimeter drainage to soakaway and street drain — falls under review (see failed check)", unitCost: 24_500, status: "modelled" },
    { reference: "CIV-02", discipline: "Civil", elementType: "Other", name: "Driveway, parking court and gate (test)", level: 0, material: "Interlocking pavers, steel gate (test spec)", quantity: 180, unit: "m²", xM: 2, yM: 12.5, widthM: 12, depthM: 6, spec: "Test external works — parking for four cars inside the plot", unitCost: 21_000, status: "modelled" },
  ];
  // Standard furniture set: same placed elements the Phase 1 upgrade
  // adds to an already-seeded test house, so fresh and upgraded
  // houses read identically in plan, schedules and clash checks.
  elementDefs.push(...TEST_FURNITURE_DEFS.map((f) => ({
    ...f, quantity: 1, unit: "no.", lengthM: f.widthM, status: "modelled" as const,
  })));
  const elementId = new Map<string, number>();
  const elementRows: (typeof schema.modelElements.$inferSelect)[] = [];
  for (const e of elementDefs) {
    const [row] = await db.insert(schema.modelElements).values({
      projectId: pid,
      discipline: e.discipline, elementType: e.elementType, name: e.name,
      level: e.level, material: e.material, quantity: e.quantity, unit: e.unit,
      status: e.status ?? "modelled",
      roomId: e.room ? roomId.get(e.room) ?? null : null,
      reference: e.reference,
      thicknessMm: e.thicknessMm ?? null, heightM: e.heightM ?? null,
      lengthM: e.lengthM ?? null, spec: e.spec,
      xM: e.xM ?? null, yM: e.yM ?? null, widthM: e.widthM ?? null, depthM: e.depthM ?? null,
      rotationDeg: 0,
      fireRating: e.fireRating ?? "", thermalValue: e.thermalValue ?? "",
      acousticValue: e.acousticValue ?? "",
      unitCost: e.unitCost,
      sourceModel: "Complete Test House Studio model (test)",
      notes: `${FOUNDER_TEST_MARKER}. Unit cost is a test allowance in NGN, not a quotation.`,
    }).returning();
    if (row) { elementId.set(e.reference, row.id); elementRows.push(row); }
  }

  // ---- Documents & drawing revision register ---------------------------
  const docDefs = [
    { ref: "BRIEF", name: "TEST-001 Complete Test House brief.txt", category: "Brief", division: "intelligence", folder: "04 Documents", body: `COMPLETE TEST HOUSE — LAGOS, NIGERIA\nTEST PROJECT BRIEF — for founder testing only.\n\nClient (test): Adaeze Okafor. Plot 30 m x 45 m (1,350 m2). Two floors, four bedrooms,\nliving room, dining, kitchen, study and three bathrooms. Budget NGN 85,000,000.\nTeam: founder (owner), test architect, test structural engineer, test quantity surveyor.\n\nThis is a test record. It is not a real client brief, survey, approval or instruction to build.` },
    { ref: "A-001", name: "A-001 Site plan — test sheet notes.txt", category: "Drawings", division: "studio", folder: "01 Design", body: `A-001 SITE PLAN — TEST SHEET NOTES (revision P01, for review)\nPlot 30 m x 45 m, house footprint 16 m x 12 m, setbacks front 6 m / sides 3 m / rear 4.5 m (test).\nParking court for four cars, gate to the street, retained tree at rear-left.\nThe live site plan draws from the Studio model and Site record. Conceptual test sheet — not for construction.` },
    { ref: "A-101", name: "A-101 Ground floor plan — test sheet notes.txt", category: "Drawings", division: "studio", folder: "01 Design", body: `A-101 GROUND FLOOR PLAN — TEST SHEET NOTES (revision P01, for review)\nLiving room, dining and kitchen face the street (front) with the entrance lobby at the front centre;\nguest bedroom, bathroom, study, utility and staircase are to the rear.\nThe live plan draws from the modelled spaces in Studio. Conceptual test sheet — not for construction.` },
    { ref: "A-102", name: "A-102 First floor plan — test sheet notes.txt", category: "Drawings", division: "studio", folder: "01 Design", body: `A-102 FIRST FLOOR PLAN — TEST SHEET NOTES (revision P01, for review)\nPrimary bedroom, bedrooms 2 and 3 and the family lounge face the street (front); ensuite,\nfamily bathroom, landing, store and staircase are to the rear; balcony projects from the\nfamily lounge over the entrance.\nThe live plan draws from the modelled spaces in Studio. Conceptual test sheet — not for construction.` },
    { ref: "A-201", name: "A-201 Front elevation — test sheet notes.txt", category: "Drawings", division: "studio", folder: "01 Design", body: `A-201 FRONT ELEVATION — TEST SHEET NOTES (revision P01, for review)\nTwo-storey street frontage: 4.2 m living-room sliding glass, 2.4 m dining and kitchen windows, entrance door\nwith deep timber canopy, stone piers and steps, 2.4 m first-floor bedroom windows, 4.0 m balcony\nwith glass balustrade off the family lounge (over the entrance, not full-width), stone ground floor and timber first floor, steeper\npitched roof (25 deg) with gutters and downpipes, plinth at ground level.\nThe live elevation derives from the Studio model. Conceptual test sheet — not for construction.` },
    { ref: "A-202", name: "A-202 Side elevation — test sheet notes.txt", category: "Drawings", division: "studio", folder: "01 Design", body: `A-202 SIDE ELEVATION — TEST SHEET NOTES (revision P01, for review)\nSide windows to bedrooms and bathrooms, roof pitch and rainwater goods.\nThe live elevation derives from the Studio model. Conceptual test sheet — not for construction.` },
    { ref: "A-203", name: "A-203 Rear elevation — test sheet notes.txt", category: "Drawings", division: "studio", folder: "01 Design", body: `A-203 REAR ELEVATION — TEST SHEET NOTES (revision P01, for review)\nGuest bedroom and study windows to the rear garden; drainage falls away from the house to the rear drain.\nThe live elevation derives from the Studio model. Conceptual test sheet — not for construction.` },
    { ref: "A-301", name: "A-301 Section A-A — test sheet notes.txt", category: "Drawings", division: "studio", folder: "01 Design", body: `A-301 SECTION A-A — TEST SHEET NOTES (revision P01, for review)\n3.2 m floor-to-floor heights, 175 mm suspended slab, staircase and roof build-up (test).\nThe live section derives from the Studio model. Conceptual test sheet — not for construction.` },
    { ref: "SPEC", name: "TEST-002 Technical requirements.txt", category: "Specification", division: "engineering", folder: "02 Structure", body: `COMPLETE TEST HOUSE — TECHNICAL REQUIREMENTS (TEST)\nStructural: reinforced concrete frame, sandcrete block infill; geotechnical report required.\nElectrical: load schedule, distribution board, inverter backup, surge protection, earthing.\nPlumbing: water storage and pump, three bathrooms, soil/waste stacks to chambers.\nHVAC: split air-conditioning to living, bedrooms and study; ventilation to bathrooms and kitchen.\nDrainage: perimeter surface-water drainage, soakaway, street-drain connection; flood check required.\nFire protection: detection, extinguishers, escape routes to be reviewed.\nAll requirements are test records for workflow testing — not certified design.` },
    { ref: "COST", name: "TEST-003 Cost plan note.txt", category: "Cost plan", division: "build", folder: "04 Documents", body: `COMPLETE TEST HOUSE — COST PLAN NOTE (TEST)\nBudget NGN 85,000,000. BOQ rates are labelled test allowances with source, Lagos location,\neffective date and unverified status. They are not supplier quotations or verified market prices.\nReplace every rate with a sourced quotation before any real project relies on this cost plan.` },
  ];
  const documentId = new Map<string, number>();
  let docSeq = 0;
  for (const d of docDefs) {
    docSeq += 1;
    const bytes = new TextEncoder().encode(d.body);
    const blobKey = `projects/${pid}/founder-test-${d.ref.toLowerCase()}.txt`;
    await ctx.blobs.put(blobKey, bytes, { contentType: "text/plain" });
    const [row] = await db.insert(schema.documents).values({
      projectId: pid, name: d.name, category: d.category, division: d.division,
      blobKey, mimeType: "text/plain", sizeBytes: bytes.length,
      folder: d.folder, version: 1, groupKey: `founder-test-${d.ref}`,
      status: "shared", docNumber: `DOC-${String(docSeq).padStart(4, "0")}`,
      reviewStatus: "in_review", accessLevel: "project_team",
      uploadedBy: "Amara Eze (test architect)",
      description: `${FOUNDER_TEST_MARKER}. Test document — conceptual, for review, not for construction.`,
      createdAt: atDay(-9),
    }).returning();
    if (row) documentId.set(d.ref, row.id);
  }

  const revisionId = new Map<string, number>();
  const sheetDefs = [
    { ref: "A-001", title: "Site plan" },
    { ref: "A-101", title: "Ground floor plan" },
    { ref: "A-102", title: "First floor plan" },
    { ref: "A-201", title: "Front elevation" },
    { ref: "A-202", title: "Side elevation" },
    { ref: "A-203", title: "Rear elevation" },
    { ref: "A-301", title: "Section A–A" },
  ];
  for (const s of sheetDefs) {
    const [row] = await db.insert(schema.revisions).values({
      projectId: pid, division: "studio", kind: "drawing",
      reference: s.ref, title: `${s.title} (test sheet)`,
      revision: "P01", status: "for_review",
      documentId: documentId.get(s.ref) ?? null,
      checkedBy: "Amara Eze (test architect)",
      notes: "TEST sheet for founder testing — conceptual, under review, not approved construction information.",
      createdAt: atDay(-8),
    }).returning();
    if (row) revisionId.set(s.ref, row.id);
  }
  await db.insert(schema.documentReviews).values([
    {
      documentId: documentId.get("A-101")!, projectId: pid,
      reviewer: "Chidi Nwosu (test engineer)", status: "in_review",
      notes: "TEST review — confirm column grid against the structural layout before P02.",
      createdAt: atDay(-6),
    },
    {
      documentId: documentId.get("SPEC")!, projectId: pid,
      reviewer: "Ngozi Bello (test QS)", status: "in_review",
      notes: "TEST review — BOQ allowances match this specification; replace with sourced quotations for a real project.",
      createdAt: atDay(-5),
    },
  ]);

  // ---- Engineering checks, calculations, solver & clash ----------------
  const checkDefs = [
    { system: "structural" as const, title: "Column grid and load path (test)", status: "pass" as const, severity: "high" as const, notes: "TEST check — 12 ground columns on a regular grid; preliminary solver run stored. Certified design still required." },
    { system: "structural" as const, title: "Suspended slab span and deflection (test)", status: "pass" as const, severity: "high" as const, notes: "TEST check — 175 mm slab, longest test span 6 m. Preliminary only." },
    { system: "geotechnical" as const, title: "Ground investigation and bearing capacity (test)", status: "pending" as const, severity: "high" as const, notes: "TEST check — no borehole yet; foundation sizes assume sandy clay and must be confirmed." },
    { system: "civil" as const, title: "External levels and driveway falls (test)", status: "pending" as const, severity: "medium" as const, notes: "TEST check — falls away from the house to the street drain to be set out by survey." },
    { system: "electrical" as const, title: "Load schedule and supply size (test)", status: "pass" as const, severity: "high" as const, notes: "TEST check — diversified load from the calc sheet; confirm supply with the distribution company." },
    { system: "electrical" as const, title: "Earthing, bonding and surge protection (test)", status: "pending" as const, severity: "high" as const, notes: "TEST check — test-and-inspect certificates required at handover on a real project." },
    { system: "mechanical" as const, title: "Cooling loads and unit selection (test)", status: "pass" as const, severity: "medium" as const, notes: "TEST check — six split units sized from the HVAC calc sheet; confirm refrigerant routes." },
    { system: "plumbing" as const, title: "Water storage, pump and pressure (test)", status: "pass" as const, severity: "medium" as const, notes: "TEST check — storage from the water calc sheet; source (borehole/mains) still to confirm." },
    { system: "drainage" as const, title: "Surface-water falls to soakaway (test)", status: "fail" as const, severity: "high" as const, notes: "TEST failure on purpose — rear run falls are too flat in the test model. Deepen the soakaway or regrade before P02; this is the attention item to test." },
    { system: "fire" as const, title: "Detection, extinguishers and escape (test)", status: "pending" as const, severity: "high" as const, notes: "TEST check — detectors and extinguishers modelled; escape review by the fire reviewer still open." },
    { system: "facade" as const, title: "Window sizes, shading and rain defence (test)", status: "pass" as const, severity: "medium" as const, notes: "TEST check — W-01 is now modelled as 4.2 m sliding glass on the front wall with dining, kitchen and three first-floor bedroom windows; shading and rain defence (canopy, gutters) rechecked against the wider opening." },
    { system: "safety" as const, title: "Stair geometry and balustrade (test)", status: "pass" as const, severity: "medium" as const, notes: "TEST check — dog-leg stair within the 1.8 m × 4.5 m test well." },
    { system: "utilities" as const, title: "Water, power, drainage and broadband connections (test)", status: "pending" as const, severity: "medium" as const, notes: "TEST check — connection applications not made; this is a test record." },
    { system: "commissioning" as const, title: "Services commissioning plan (test)", status: "pending" as const, severity: "low" as const, notes: "TEST check — plan electrical, plumbing, HVAC and fire commissioning before handover." },
  ];
  const checkId = new Map<string, number>();
  for (const c of checkDefs) {
    const [row] = await db.insert(schema.checks).values({ projectId: pid, ...c }).returning();
    if (row) checkId.set(c.title, row.id);
  }

  const calcDefs = [
    {
      discipline: "Structural", calcType: "Column load & pad footing (test)", title: "TEST calc — internal column C6 load and pad footing",
      inputs: [["Tributary area", "24", "m²"], ["Floors carried", "2 + roof", ""], ["Assumed bearing (to confirm)", "150", "kN/m²"]],
      results: [["Service load (preliminary)", "≈ 640", "kN"], ["Pad size (preliminary)", "2.1 × 2.1", "m"]],
      method: "Tributary-area take-down, preliminary test arithmetic — never certified design.",
      assumptions: "Test loads; geotechnical report outstanding; a named structural engineer must design real foundations.",
      status: "checked" as const, checker: "Chidi Nwosu (test engineer)",
    },
    {
      discipline: "Structural", calcType: "Beam bending & shear (test)", title: "TEST calc — first-floor beam B3, 6 m span",
      inputs: [["Span", "6", "m"], ["Section (test)", "300 × 500", "mm"], ["Slab thickness", "175", "mm"]],
      results: [["Preliminary verdict", "Depth adequate for test span", ""], ["Deflection", "Within test limit", ""]],
      method: "Span/depth and preliminary bending check for workflow testing.",
      assumptions: "Test loads and materials; reinforcement design by a named engineer.",
      status: "draft" as const, checker: "",
    },
    {
      discipline: "Electrical", calcType: "Load schedule (test)", title: "TEST calc — electrical load schedule and inverter backup",
      inputs: [["Connected load (test)", "38.5", "kW"], ["Diversity factor (test)", "0.62", ""], ["Backup loads", "Lighting, fans, fridge, study", ""]],
      results: [["Diversified demand (test)", "≈ 23.9", "kW"], ["Inverter (test selection)", "10 kVA class", ""]],
      method: "Connected-load schedule with test diversity — confirm with the distribution company.",
      assumptions: "Test appliance list; air-conditioning on mains/generator, not battery, in this test.",
      status: "checked" as const, checker: "Tunde Adeyemi (test MEP engineer)",
    },
    {
      discipline: "Mechanical / HVAC", calcType: "Cooling load (test)", title: "TEST calc — room cooling loads, Lagos climate",
      inputs: [["Living room", "30", "m²"], ["Primary bedroom", "25", "m²"], ["Design condition (test)", "33 °C outside", ""]],
      results: [["Living-room unit (test)", "2.5 hp class", ""], ["Bedroom units (test)", "1.5 hp class", ""]],
      method: "Area-based preliminary sizing for testing; a mechanical engineer must confirm selections.",
      assumptions: "Test solar gains through W-01/W-02 glazing; shading as modelled.",
      status: "draft" as const, checker: "",
    },
    {
      discipline: "Plumbing", calcType: "Water demand & storage (test)", title: "TEST calc — daily water demand and tank storage",
      inputs: [["Occupants (test)", "6", "people"], ["Demand (test)", "180", "litres/person/day"], ["Storage target", "2", "days"]],
      results: [["Daily demand (test)", "≈ 1,080", "litres"], ["Tank (test selection)", "2,500", "litres"]],
      method: "Occupancy-based preliminary storage sizing.",
      assumptions: "Test demand rate; source and water quality to confirm.",
      status: "checked" as const, checker: "Tunde Adeyemi (test MEP engineer)",
    },
    {
      discipline: "Drainage", calcType: "Stormwater & drain capacity (test)", title: "TEST calc — roof and yard stormwater to soakaway",
      inputs: [["Roof area", "215", "m²"], ["Paved area", "180", "m²"], ["Design storm (test)", "Intense rainy-season burst", ""]],
      results: [["Verdict", "Rear falls too flat — see failed check", ""], ["Action", "Deepen soakaway / regrade", ""]],
      method: "Preliminary runoff estimate for testing; authority flood data still required.",
      assumptions: "Test rainfall intensity; soil infiltration unconfirmed.",
      status: "draft" as const, checker: "",
    },
    {
      discipline: "Fire protection", calcType: "Escape width (test)", title: "TEST calc — escape routes and stair width",
      inputs: [["Occupants (test)", "6", "people"], ["Stair width", "1.8 m well, two flights", ""], ["Exits", "Entrance + rear kitchen door", ""]],
      results: [["Verdict (test)", "Two escape directions modelled", ""], ["Open item", "Fire reviewer to confirm", ""]],
      method: "Preliminary escape review for workflow testing.",
      assumptions: "Single-family house test occupancy; requirements to confirm locally.",
      status: "draft" as const, checker: "",
    },
  ];
  const calcId = new Map<string, number>();
  for (const c of calcDefs) {
    const [row] = await db.insert(schema.calcSheets).values({
      projectId: pid, discipline: c.discipline, calcType: c.calcType, title: c.title,
      inputs: JSON.stringify(c.inputs), results: JSON.stringify(c.results),
      method: c.method, assumptions: c.assumptions,
      referenceText: "TEST preliminary sheet — not certified design",
      status: c.status, checkedBy: c.checker,
      notes: `${FOUNDER_TEST_MARKER}. Preliminary test sheet.`,
    }).returning();
    if (row) calcId.set(c.title, row.id);
  }

  // Real preliminary solver run over the test frame (stored, labelled).
  // Two-storey, three-bay planar frame; E for C25 concrete, sections
  // from the test column/beam sizes. Preliminary only — never certified.
  const E = 31_000_000; // kN/m²
  const colI = (0.3 * 0.3 ** 3) / 12;
  const beamI = (0.3 * 0.5 ** 3) / 12;
  const frameInput: FrameInput = {
    nodes: [
      { id: "A0", x: 0, y: 0 }, { id: "B0", x: 6, y: 0 }, { id: "C0", x: 12, y: 0 }, { id: "D0", x: 16, y: 0 },
      { id: "A1", x: 0, y: 3.2 }, { id: "B1", x: 6, y: 3.2 }, { id: "C1", x: 12, y: 3.2 }, { id: "D1", x: 16, y: 3.2 },
      { id: "A2", x: 0, y: 6.4 }, { id: "B2", x: 6, y: 6.4 }, { id: "C2", x: 12, y: 6.4 }, { id: "D2", x: 16, y: 6.4 },
    ],
    members: [
      ...["A", "B", "C", "D"].flatMap((g) => [
        { id: `COL-${g}0`, from: `${g}0`, to: `${g}1`, E, I: colI, A: 0.09 },
        { id: `COL-${g}1`, from: `${g}1`, to: `${g}2`, E, I: colI, A: 0.09 },
      ]),
      { id: "BEA-AB1", from: "A1", to: "B1", E, I: beamI, A: 0.15 },
      { id: "BEA-BC1", from: "B1", to: "C1", E, I: beamI, A: 0.15 },
      { id: "BEA-CD1", from: "C1", to: "D1", E, I: beamI, A: 0.15 },
      { id: "BEA-AB2", from: "A2", to: "B2", E, I: beamI, A: 0.15 },
      { id: "BEA-BC2", from: "B2", to: "C2", E, I: beamI, A: 0.15 },
      { id: "BEA-CD2", from: "C2", to: "D2", E, I: beamI, A: 0.15 },
    ],
    supports: ["A0", "B0", "C0", "D0"].map((nodeId) => ({ nodeId, type: "pin" as const })),
    memberLoads: [
      { memberId: "BEA-AB1", kind: "udl" as const, w: -33.75 },
      { memberId: "BEA-BC1", kind: "udl" as const, w: -33.75 },
      { memberId: "BEA-CD1", kind: "udl" as const, w: -22.5 },
      { memberId: "BEA-AB2", kind: "udl" as const, w: -27 },
      { memberId: "BEA-BC2", kind: "udl" as const, w: -27 },
      { memberId: "BEA-CD2", kind: "udl" as const, w: -18 },
    ],
  };
  const frameResult = analyseFrame(frameInput);
  await db.insert(schema.structuralRuns).values({
    projectId: pid,
    title: "TEST frame analysis — Complete Test House",
    template: "custom",
    method: frameResult.method,
    inputsJson: JSON.stringify(frameInput),
    resultsJson: JSON.stringify(frameResult),
    status: "preliminary",
    checkedBy: "Chidi Nwosu (test engineer)",
  });

  // Real clash run over the seeded walls and elements.
  const wallRows = await db.select().from(schema.walls).where(eq(schema.walls.projectId, pid));
  const clash = runSolidClash(
    wallRows.map((w) => ({
      id: w.id, level: w.level, name: w.name,
      x1M: w.x1M, y1M: w.y1M, x2M: w.x2M, y2M: w.y2M,
      thicknessMm: w.thicknessMm, heightM: w.heightM, material: w.material, role: w.role,
    })),
    elementRows.map((e) => ({
      id: e.id, level: e.level, name: e.name, discipline: e.discipline,
      elementType: e.elementType, xM: e.xM, yM: e.yM, widthM: e.widthM,
      depthM: e.depthM, heightM: e.heightM, thicknessMm: e.thicknessMm,
      lengthM: e.lengthM, rotationDeg: e.rotationDeg, roomId: e.roomId,
    })),
  );
  await db.insert(schema.clashRuns).values({
    projectId: pid,
    findingsJson: JSON.stringify(clash.findings),
    solidsChecked: clash.solidsChecked,
    clashesFound: clash.clashesFound,
    openingsFound: clash.openingsFound,
    coverageNote: `TEST run — ${clash.coverageNote}`,
  });

  // ---- Build: BOQ, programme, procurement, risks, field ----------------
  // Test allowances totalling NGN 70,550,000 before 5% contingency —
  // inside the NGN 85m budget, every rate sourced as a test allowance.
  // The openings line is NGN 5,240,000: W-01 is built into the model
  // as 4.2 m sliding glass (STYLARC lesson, 2026-12-28), and the eight
  // individually recorded windows replace the old eight-window set.
  const boqDefs = [
    { key: "prelims", section: "Preliminaries", description: "Site setup, hoarding, temporary services and insurances (test allowance)", unit: "item", quantity: 1, rate: 2_600_000 },
    { key: "earthworks", section: "Substructure", description: "Excavation, backfill and compaction (test allowance)", unit: "m³", quantity: 220, rate: 10_000 },
    { key: "foundation-concrete", section: "Substructure", description: "Foundation concrete incl. blinding (test allowance)", unit: "m³", quantity: 42, rate: 150_000 },
    { key: "frame-concrete", section: "Superstructure", description: "Frame concrete — columns, beams and suspended slab (test allowance)", unit: "m³", quantity: 48, rate: 150_000 },
    { key: "reinforcement", section: "Superstructure", description: "Reinforcement supply, cut, bend and fix (test allowance)", unit: "t", quantity: 6, rate: 1_250_000 },
    { key: "blockwork", section: "Superstructure", description: "Sandcrete blockwork walls, both floors (test allowance)", unit: "m²", quantity: 480, rate: 16_000 },
    { key: "roof", section: "Roof", description: "Roof structure, stone-coated sheets and rainwater goods (test allowance)", unit: "m²", quantity: 190, rate: 35_000 },
    { key: "openings", section: "Openings", description: "Windows (8 no.) and doors incl. W-01 living-room sliding glass 4.2 m, dining and kitchen front windows 2.4 m, three first-floor front bedroom windows 2.4 m (test allowance)", unit: "item", quantity: 1, rate: 5_240_000 },
    { key: "finishes", section: "Finishes", description: "Floor/wall finishes, ceilings and painting (test allowance)", unit: "m²", quantity: 246, rate: 30_000 },
    { key: "kitchen-bath", section: "Fittings", description: "Kitchen units and three bathroom suites (test allowance)", unit: "item", quantity: 1, rate: 3_800_000 },
    { key: "plumbing", section: "Services", description: "Plumbing, drainage, water tank and pump (test allowance)", unit: "item", quantity: 1, rate: 3_000_000 },
    { key: "electrical", section: "Services", description: "Electrical installation, DB and inverter backup (test allowance)", unit: "item", quantity: 1, rate: 3_500_000 },
    { key: "hvac", section: "Services", description: "Air-conditioning — six split units installed (test allowance)", unit: "no.", quantity: 6, rate: 550_000 },
    { key: "external", section: "External works", description: "Driveway, parking court, gate, drainage and landscaping (test allowance)", unit: "item", quantity: 1, rate: 4_200_000 },
  ];
  const boqId = new Map<string, number>();
  for (const b of boqDefs) {
    const [row] = await db.insert(schema.boqItems).values({
      projectId: pid, section: b.section, description: b.description,
      unit: b.unit, quantity: b.quantity, rate: b.rate,
      labourRate: Math.round(b.rate * 0.3),
      materialRate: Math.round(b.rate * 0.6),
      equipmentRate: b.rate - Math.round(b.rate * 0.3) - Math.round(b.rate * 0.6),
      source: TEST_SOURCE,
      sourceDate: today,
      confidence: "low",
    }).returning();
    if (row) boqId.set(b.key, row.id);
  }
  const boqTotal = boqDefs.reduce((sum, b) => sum + b.quantity * b.rate, 0);
  await db.insert(schema.boqRevisions).values({
    projectId: pid, revision: 1, total: boqTotal,
    note: "TEST cost plan P01 — founder test cost plan; every rate a labelled test allowance, not a quotation. Total NGN 70,550,000: openings allowance NGN 5,240,000 with W-01 modelled at 4.2 m sliding glass (STYLARC lesson, 2026-12-28).",
    snapshot: JSON.stringify(boqDefs.map((b) => ({
      section: b.section, description: b.description, unit: b.unit,
      quantity: b.quantity, rate: b.rate, source: TEST_SOURCE, sourceDate: today,
    }))),
    createdBy: "Ngozi Bello (test QS)", createdAt: atDay(-7),
  });
  await db.insert(schema.boqChangeProposals).values({
    projectId: pid, boqItemId: boqId.get("openings") ?? null,
    title: "TEST proposal — widen living-room window W-01 from 2.4 m to 4.2 m sliding glass (openings allowance) — APPLIED in the model",
    oldQuantity: 1, newQuantity: 1, oldRate: 4_200_000, newRate: 4_385_000,
    reason: "Graph change test: wider W-01 for daylight. Applied in the model on 2026-12-28 as part of the front-elevation fix — W-01 is now modelled as 4.2 m sliding glass on the front wall and the openings allowance is NGN 5,240,000. Proposed by Amara Eze (test architect); applied at the founder's instruction to make the front a standard house.",
    source: TEST_SOURCE,
    proposedBy: "Amara Eze (test architect)", status: "approved",
    decidedBy: "Fatai Ogianalu", decidedAt: today,
    createdAt: atDay(-2),
  });

  const scheduleDefs = [
    { phase: "Site setup and setting out (test)", startOffset: -21, endOffset: -7, progress: 100, milestone: false, assignee: "Blessing Ojo (test site manager)", rooms: [] as string[] },
    { phase: "Foundations (test)", startOffset: -14, endOffset: 35, progress: 35, milestone: false, assignee: "Blessing Ojo (test site manager)", rooms: ["Living room", "Kitchen"] },
    { phase: "Frame and suspended slab (test)", startOffset: 21, endOffset: 91, progress: 0, milestone: false, assignee: "Chidi Nwosu (test engineer)", rooms: ["Living room", "Primary bedroom"] },
    { phase: "Blockwork and roof (test)", startOffset: 77, endOffset: 147, progress: 0, milestone: false, assignee: "Amara Eze (test architect)", rooms: ["Bedroom 2", "Bedroom 3"] },
    { phase: "First-fix services (test)", startOffset: 119, endOffset: 175, progress: 0, milestone: false, assignee: "Tunde Adeyemi (test MEP engineer)", rooms: ["Kitchen", "Ensuite bathroom"] },
    { phase: "Finishes and fittings (test)", startOffset: 161, endOffset: 245, progress: 0, milestone: false, assignee: "Amara Eze (test architect)", rooms: ["Living room", "Study"] },
    { phase: "External works and drainage (test)", startOffset: 203, endOffset: 273, progress: 0, milestone: false, assignee: "Blessing Ojo (test site manager)", rooms: [] as string[] },
    { phase: "Testing, commissioning and handover (test)", startOffset: 273, endOffset: 330, progress: 0, milestone: true, assignee: "Fatai Ogianalu", rooms: ["Entrance lobby"] },
  ];
  for (const s of scheduleDefs) {
    await db.insert(schema.scheduleItems).values({
      projectId: pid, name: s.phase,
      startDate: isoDay(s.startOffset), endDate: isoDay(s.endOffset),
      baselineStart: isoDay(s.startOffset), baselineEnd: isoDay(s.endOffset),
      progress: s.progress, milestone: s.milestone, assignee: s.assignee,
      roomIds: JSON.stringify(s.rooms.map((n) => roomId.get(n)).filter((id) => id != null)),
    });
  }

  // ---- Connect: directory, products, prices, quotations ----------------
  const directoryDefs = [
    { key: "materials", name: "TEST — Lagos Building Materials Supplier", kind: "supplier" as const, trade: "Cement, blocks, reinforcement", location: "Lagos, Nigeria" },
    { key: "electrical", name: "TEST — Electrical & Solar Supplier", kind: "supplier" as const, trade: "Distribution boards, inverter, batteries, lighting", location: "Lagos, Nigeria" },
    { key: "roofing", name: "TEST — Roofing Supplier", kind: "supplier" as const, trade: "Stone-coated roof sheets and rainwater goods", location: "Lagos, Nigeria" },
    { key: "contractor", name: "TEST — Building Contractor", kind: "firm" as const, trade: "Residential building contractor", location: "Lagos, Nigeria" },
    { key: "architect", name: "TEST — Studio Architecture Practice", kind: "firm" as const, trade: "Architecture and interior design", location: "Lagos, Nigeria" },
    { key: "qs", name: "TEST — Cost Consultancy", kind: "firm" as const, trade: "Quantity surveying and cost planning", location: "Lagos, Nigeria" },
  ];
  const directoryId = new Map<string, number>();
  for (const d of directoryDefs) {
    const [row] = await db.insert(schema.directoryEntries).values({
      workspaceKey, name: d.name, kind: d.kind, discipline: d.trade, services: d.trade,
      location: d.location, country: "Nigeria", countryCode: "NG",
      contact: "Test record — no contact details",
      notes: `${FOUNDER_TEST_MARKER}. Fictional test supplier/firm — not a real company, partner or verified listing.`,
      verificationStatus: "unverified",
    }).returning();
    if (row) directoryId.set(d.key, row.id);
  }
  const productDefs = [
    { supplier: "materials", name: "TEST — 9-inch sandcrete blocks", category: "Blockwork", unit: "no.", price: 850, spec: "Test product line for BOQ/procurement testing" },
    { supplier: "materials", name: "TEST — Reinforcement bars (per tonne)", category: "Steel", unit: "t", price: 1_250_000, spec: "Test product line matching the BOQ reinforcement allowance" },
    { supplier: "electrical", name: "TEST — Hybrid inverter + battery set", category: "Power backup", unit: "set", price: 3_850_000, spec: "Test product line matching element ELE-02" },
    { supplier: "roofing", name: "TEST — Stone-coated roof sheets", category: "Roofing", unit: "m²", price: 35_000, spec: "Test product line matching the BOQ roof allowance" },
  ];
  for (const p of productDefs) {
    await db.insert(schema.products).values({
      workspaceKey,
      supplierId: directoryId.get(p.supplier) ?? null,
      name: p.name, category: p.category, unit: p.unit, price: p.price,
      currency: "NGN", specification: p.spec,
      source: TEST_SOURCE, sourceDate: today, confidence: "low",
      notes: FOUNDER_TEST_MARKER,
    });
  }
  const priceDefs = [
    { material: "Sandcrete blocks 9-inch (test)", product: "TEST block line", unit: "no.", price: 850, supplier: "TEST — Lagos Building Materials Supplier" },
    { material: "Reinforcement bars (test)", product: "TEST steel line", unit: "t", price: 1_250_000, supplier: "TEST — Lagos Building Materials Supplier" },
    { material: "Stone-coated roof sheets (test)", product: "TEST roofing line", unit: "m²", price: 35_000, supplier: "TEST — Roofing Supplier" },
    { material: "Hybrid inverter + battery set (test)", product: "TEST power line", unit: "set", price: 3_850_000, supplier: "TEST — Electrical & Solar Supplier" },
  ];
  for (const p of priceDefs) {
    await db.insert(schema.materialPrices).values({
      workspaceKey,
      material: p.material, productName: p.product, brand: "", specification: `Test specification — ${FOUNDER_TEST_MARKER}; unverified test allowance, replace with a sourced quotation`,
      unit: p.unit, price: p.price, currency: "NGN",
      country: "Nigeria", region: "Lagos State", city: "Lagos",
      supplier: p.supplier, supplierLocation: "Lagos, Nigeria",
      deliveryLocation: "Lagos, Nigeria",
      source: TEST_SOURCE, sourceType: "unverified",
      priceDate: today, countryCode: "NG",
      verificationStatus: "unverified",
      recordedBy: "Ngozi Bello (test QS)",
    });
  }
  await db.insert(schema.priceAlerts).values({
    workspaceKey,
    material: "Reinforcement bars (test)",
    country: "Nigeria", region: "Lagos State",
    direction: "rise", thresholdPct: 5, active: true,
    createdBy: FOUNDER_TEST_MARKER,
  });
  await db.insert(schema.standards).values({
    workspaceKey,
    title: "TEST — Lagos planning & building approval checklist (verify)",
    reference: "TEST-STD-001",
    jurisdiction: "Lagos State, Nigeria",
    country: "Nigeria", countryCode: "NG",
    notes:
      "Placeholder test record: confirm the current planning designation, setbacks, coverage, " +
      "parking and building-approval requirements with the responsible Lagos State authority. " +
      "No regulation text is reproduced and no compliance is claimed.",
    source: FOUNDER_TEST_MARKER, sourceDate: today,
    status: "needs_check",
  });

  const procurementDefs = [
    { item: "Sandcrete blocks — first delivery (test)", supplier: "TEST — Lagos Building Materials Supplier", quantity: 4000, unit: "no.", unitCost: 850, status: "delivered" as const, neededOffset: 14, directoryKey: "materials" },
    { item: "Reinforcement bars — frame (test)", supplier: "TEST — Lagos Building Materials Supplier", quantity: 6, unit: "t", unitCost: 1_250_000, status: "ordered" as const, neededOffset: 28, directoryKey: "materials" },
    { item: "Stone-coated roof sheets (test)", supplier: "TEST — Roofing Supplier", quantity: 190, unit: "m²", unitCost: 35_000, status: "quoted" as const, neededOffset: 120, directoryKey: "roofing" },
    { item: "Inverter + battery set (test)", supplier: "TEST — Electrical & Solar Supplier", quantity: 1, unit: "set", unitCost: 3_850_000, status: "quoted" as const, neededOffset: 210, directoryKey: "electrical" },
    { item: "Living-room window W-01, 4.2 m sliding glass (test)", supplier: "TEST — Lagos Building Materials Supplier", quantity: 1, unit: "no.", unitCost: 950_000, status: "quoted" as const, neededOffset: 150, directoryKey: "materials" },
    { item: "Cement — foundations (test)", supplier: "TEST — Lagos Building Materials Supplier", quantity: 600, unit: "bag", unitCost: 9_500, status: "in_transit" as const, neededOffset: 7, directoryKey: "materials" },
  ];
  for (const p of procurementDefs) {
    await db.insert(schema.procurement).values({
      projectId: pid, item: p.item, supplier: p.supplier,
      quantity: p.quantity, unit: p.unit, unitCost: p.unitCost,
      status: p.status, neededBy: isoDay(p.neededOffset),
      directoryId: directoryId.get(p.directoryKey) ?? null,
      deliveryNote: `${FOUNDER_TEST_MARKER}. Test procurement — unit cost is a test allowance, not a supplier quotation.`,
    });
  }

  const quoteRounds = [
    {
      title: "TEST quotation round — roof sheets", item: "Stone-coated roof sheets, 190 m² installed",
      quotes: [
        { supplier: "TEST — Roofing Supplier", amount: 6_650_000, status: "received" as const },
        { supplier: "TEST — Lagos Building Materials Supplier", amount: 6_935_000, status: "received" as const },
      ],
    },
    {
      title: "TEST quotation round — inverter backup", item: "Hybrid inverter + battery set, supplied and installed",
      quotes: [
        { supplier: "TEST — Electrical & Solar Supplier", amount: 3_850_000, status: "received" as const },
        { supplier: "TEST — Lagos Building Materials Supplier", amount: 4_120_000, status: "received" as const },
      ],
    },
  ];
  for (const round of quoteRounds) {
    const [req] = await db.insert(schema.quoteRequests).values({
      projectId: pid, reference: round.title, item: round.item, quantity: 1,
      specification: `${FOUNDER_TEST_MARKER}. Test quotations for workflow testing — not real supplier offers.`,
      unit: "item", neededBy: isoDay(90), status: "open",
      createdAt: atDay(-4),
    }).returning();
    if (!req) continue;
    for (const q of round.quotes) {
      await db.insert(schema.quotes).values({
        rfqId: req.id, projectId: pid, supplier: q.supplier,
        unitPrice: q.amount, deliveryDays: 21, validUntil: isoDay(30),
        notes: "TEST quotation — fictional test figure, not a real supplier offer.",
        status: q.status, createdAt: atDay(-3),
      });
    }
  }
  await db.insert(schema.marketplaceTransactions).values({
    projectId: pid, workspaceKey,
    category: "materials",
    item: "TEST marketplace enquiry — roof sheets",
    supplier: "TEST — Roofing Supplier", buyer: "Complete Test House (test)",
    quantity: 1, unit: "item", unitPrice: 6_650_000, subtotal: 6_650_000,
    commissionPct: 2, commissionAmount: 133_000,
    currency: "NGN", status: "quoted",
    notes: `${FOUNDER_TEST_MARKER}. Test transaction record — no order placed, no payment made.`,
  });

  // Risks, tasks, notes, field records, submittals, RFI, change, money.
  const riskDefs = [
    { title: "Rainy-season flooding / drainage falls (test)", category: "site" as const, likelihood: 4, impact: 4, owner: "Chidi Nwosu (test engineer)", mitigation: "Regrade rear drainage, deepen soakaway, check authority flood map before P02." },
    { title: "Material price movement — steel and cement (test)", category: "budget" as const, likelihood: 3, impact: 4, owner: "Ngozi Bello (test QS)", mitigation: "Replace test allowances with sourced quotations; price alert on reinforcement." },
    { title: "Planning approval delay (test)", category: "compliance" as const, likelihood: 3, impact: 3, owner: "Amara Eze (test architect)", mitigation: "Confirm Lagos State requirements early; keep drawings at for-review until approved." },
    { title: "Power supply reliability during construction (test)", category: "schedule" as const, likelihood: 4, impact: 2, owner: "Blessing Ojo (test site manager)", mitigation: "Plan generator/inverter cover for critical pours and testing." },
  ];
  for (const r of riskDefs) {
    await db.insert(schema.risks).values({
      projectId: pid, division: "build", ...r, status: "open",
      explanation: "TEST risk record for founder testing of the risk register.",
      reviewDate: isoDay(14),
    });
  }
  const taskDefs = [
    { title: "Confirm geotechnical investigation scope (test)", division: "engineering", assignee: "Chidi Nwosu (test engineer)", dueOffset: 7, priority: "high" as const, status: "open" as const },
    { title: "Resolve drainage falls failure before P02 (test)", division: "engineering", assignee: "Amara Eze (test architect)", dueOffset: 10, priority: "high" as const, status: "in_progress" as const },
    { title: "Replace BOQ test allowances with sourced quotations (test)", division: "build", assignee: "Ngozi Bello (test QS)", dueOffset: 21, priority: "normal" as const, status: "open" as const },
    { title: "Approve or reject W-01 window widening (test)", division: "studio", assignee: "Fatai Ogianalu", dueOffset: 5, priority: "normal" as const, status: "done" as const },
    { title: "Site setup and hoarding complete (test)", division: "build", assignee: "Blessing Ojo (test site manager)", dueOffset: -7, priority: "normal" as const, status: "done" as const },
  ];
  for (const t of taskDefs) {
    await db.insert(schema.tasks).values({
      projectId: pid, title: t.title, division: t.division, assignee: t.assignee,
      dueDate: isoDay(t.dueOffset), priority: t.priority, done: t.status === "done",
      createdAt: atDay(-12),
    });
  }
  const noteDefs = [
    { division: "intelligence", title: "Founder test briefing (test note)", body: "TEST PROJECT — open each division in turn: Site map/weather, Studio 3D and sheets, Engineering checks and calcs, Build BOQ/programme/procurement, Connect team/suppliers/quotations, Twin assets/maintenance, then Impact & Graph for the W-01 change. Ask Intelligence a project question. Delete the project when finished." },
    { division: "site", title: "Site test notes", body: "30 m × 45 m test plot in Lagos. Coordinates are the Lagos city-centre pin, so the live map and weather are real for Lagos; the plot, flood and soil records are test assumptions to verify." },
    { division: "studio", title: "Studio test notes", body: "19 spaces modelled across two floors. Try the 3D model, floor plans, elevations, section, layers, dimensions and element properties; sheets A-001…A-301 are at revision P01 for review." },
    { division: "build", title: "Build test notes", body: "BOQ totals NGN 70,550,000 before 5% contingency against the NGN 85m budget. Every rate is a labelled test allowance — replace with sourced quotations on a real project." },
  ];
  for (const n of noteDefs) {
    await db.insert(schema.notes).values({ projectId: pid, ...n, createdAt: atDay(-6) });
  }
  await db.insert(schema.fieldRecords).values([
    {
      projectId: pid, kind: "daily_log", title: "TEST daily log — foundations setting out",
      detail: "Setting out checked against A-001 test site plan; excavation started to the front bays. Test record only.",
      location: "Front bays (test)", status: "recorded",
      assignee: "Blessing Ojo (test site manager)", date: isoDay(-3),
    },
    {
      projectId: pid, kind: "inspection", title: "TEST inspection — foundation excavation",
      detail: "Excavation depth and formation inspected in the test record; geotechnical confirmation still outstanding.",
      location: "Foundation trenches (test)", status: "open",
      assignee: "Chidi Nwosu (test engineer)", date: isoDay(-2),
    },
    {
      projectId: pid, kind: "punch", title: "TEST punch item — drainage falls",
      detail: "Rear drainage run falls too flat in the test model; regrade before pipe laying.",
      location: "Rear boundary (test)", status: "open",
      assignee: "Blessing Ojo (test site manager)", date: isoDay(-1),
    },
  ]);
  await db.insert(schema.submittals).values([
    {
      projectId: pid, title: "TEST submittal — roof sheet sample and colour",
      specSection: "Roofing", submittedBy: "TEST — Roofing Supplier",
      status: "under_review", reviewer: "Amara Eze (test architect)", dueDate: isoDay(14),
      notes: "Test submittal for workflow testing.",
    },
    {
      projectId: pid, title: "TEST submittal — inverter and battery datasheets",
      specSection: "Electrical", submittedBy: "TEST — Electrical & Solar Supplier",
      status: "submitted", reviewer: "Tunde Adeyemi (test MEP engineer)", dueDate: isoDay(21),
      notes: "Test submittal for workflow testing.",
    },
  ]);
  await db.insert(schema.rfis).values({
    projectId: pid, number: 1,
    subject: "TEST RFI — soakaway position and drainage falls",
    question: "TEST RFI — confirm soakaway position clear of the retained tree roots?",
    raisedBy: "Blessing Ojo (test site manager)",
    assignedTo: "Amara Eze (test architect)",
    answer: "TEST answer — move the soakaway 2 m east in P02 and recheck falls; drainage check stays failed until updated.",
    answeredBy: "Amara Eze (test architect)", approvalStatus: "pending",
    status: "answered", dueDate: isoDay(7), createdAt: atDay(-4),
  });
  await db.insert(schema.changeEvents).values({
    projectId: pid,
    title: "TEST change event — W-01 window widening applied in the model",
    description: "Living-room window W-01 applied as 4.2 m sliding glass in the model on 2026-12-28 as part of the front-elevation fix. Cost, quantity, procurement, programme and operations impacts are in Impact & Graph; the openings allowance is now NGN 5,240,000.",
    costImpact: 185_000, daysImpact: 2, status: "approved",
    decidedBy: "Fatai Ogianalu",
    boqItemId: boqId.get("openings") ?? null, createdAt: atDay(-2),
  });
  await db.insert(schema.valuations).values({
    projectId: pid, number: 1, periodEnd: today,
    grossValue: 4_850_000, retentionPct: 5,
    status: "draft", certifiedBy: "",
    notes: "Test valuation for workflow testing — not a payment certificate.",
  });
  await db.insert(schema.costEntries).values([
    { projectId: pid, section: "Preliminaries", description: "TEST actual — site setup and hoarding", amount: 1_150_000, date: isoDay(-14), supplier: "TEST — Building Contractor", notes: "Recorded by Ngozi Bello (test QS). Test actual." },
    { projectId: pid, section: "Superstructure", description: "TEST actual — blocks first delivery", amount: 3_400_000, date: isoDay(-5), supplier: "TEST — Lagos Building Materials Supplier", notes: "Recorded by Ngozi Bello (test QS). Test actual." },
  ]);

  // ---- Twin: assets, maintenance, handover, readings -------------------
  const assetDefs = [
    { name: "Inverter + battery system (test asset)", system: "Power backup", location: "Utility / store", room: "Utility / store", elementRef: "ELE-02", serviceIntervalMonths: 6, expectedLifeYears: 10, replacementCost: 3_850_000 },
    { name: "Water tank + pump (test asset)", system: "Water supply", location: "Rear yard tank stand", room: "", elementRef: "PLB-01", serviceIntervalMonths: 6, expectedLifeYears: 15, replacementCost: 1_650_000 },
    { name: "Air-conditioning units ×6 (test asset)", system: "HVAC", location: "Living, bedrooms, study", room: "Primary bedroom", elementRef: "MEC-01", serviceIntervalMonths: 3, expectedLifeYears: 12, replacementCost: 4_320_000 },
    { name: "Main distribution board (test asset)", system: "Electrical", location: "Utility / store", room: "Utility / store", elementRef: "ELE-01", serviceIntervalMonths: 12, expectedLifeYears: 25, replacementCost: 780_000 },
    { name: "Smoke/heat detectors + extinguishers (test asset)", system: "Fire protection", location: "Lobby, kitchen, landing", room: "Entrance lobby", elementRef: "FIR-01", serviceIntervalMonths: 12, expectedLifeYears: 10, replacementCost: 580_000 },
    { name: "Roof and rainwater goods (test asset)", system: "Building fabric", location: "Roof", room: "", elementRef: "ROF-01", serviceIntervalMonths: 12, expectedLifeYears: 30, replacementCost: 6_650_000 },
    { name: "Surface-water drainage + soakaway (test asset)", system: "Drainage", location: "Perimeter / rear boundary", room: "", elementRef: "CIV-01", serviceIntervalMonths: 6, expectedLifeYears: 40, replacementCost: 1_666_000 },
    { name: "Bathroom sanitary sets ×3 (test asset)", system: "Plumbing", location: "Three bathrooms", room: "Family bathroom", elementRef: "PLB-02", serviceIntervalMonths: 12, expectedLifeYears: 20, replacementCost: 2_820_000 },
  ];
  const assetId = new Map<string, number>();
  for (const a of assetDefs) {
    const [row] = await db.insert(schema.assets).values({
      projectId: pid, name: a.name, system: a.system, locationInBuilding: a.location,
      roomId: a.room ? roomId.get(a.room) ?? null : null,
      manufacturer: "TEST manufacturer", modelNo: "TEST model", serial: "",
      installedDate: isoDay(300), warrantyEnd: isoDay(665),
      condition: "good",
      serviceIntervalMonths: a.serviceIntervalMonths,
      lastServiceDate: null,
      expectedLifeYears: a.expectedLifeYears,
      replacementCost: a.replacementCost,
      notes: `${FOUNDER_TEST_MARKER}. PLANNED test asset (not yet installed) linked to element ${a.elementRef}; replacement cost is a test allowance.`,
      sourceKey: `founder-test-${a.elementRef}`,
    }).returning();
    if (row) assetId.set(a.elementRef, row.id);
  }
  const maintenanceDefs = [
    { elementRef: "MEC-01", title: "TEST maintenance — first AC filter clean and service", dueOffset: 390, assignedTo: "TEST — Electrical & Solar Supplier", cost: 180_000, kind: "service" as const },
    { elementRef: "PLB-01", title: "TEST maintenance — tank clean and pump check", dueOffset: 480, assignedTo: "Blessing Ojo (test site manager)", cost: 120_000, kind: "inspection" as const },
    { elementRef: "FIR-01", title: "TEST maintenance — detector test and extinguisher check", dueOffset: 665, assignedTo: "Tunde Adeyemi (test MEP engineer)", cost: 95_000, kind: "inspection" as const },
    { elementRef: "ROF-01", title: "TEST maintenance — pre-rainy-season roof and gutter inspection", dueOffset: 60, assignedTo: "Blessing Ojo (test site manager)", cost: 75_000, kind: "inspection" as const },
  ];
  for (const m of maintenanceDefs) {
    const asset = assetId.get(m.elementRef);
    if (asset == null) continue;
    await db.insert(schema.maintenanceLogs).values({
      projectId: pid, assetId: asset, date: isoDay(m.dueOffset),
      kind: m.kind, status: "scheduled", cost: m.cost,
      notes: `${m.title}. Assigned to ${m.assignedTo}. Test maintenance record; cost is a test allowance.`,
    });
  }
  await db.insert(schema.handoverItems).values([
    { projectId: pid, title: "TEST handover — keys, remotes and gate controls", category: "Keys & access", status: "pending", responsible: "Blessing Ojo (test site manager)", notes: "Test handover checklist." },
    { projectId: pid, title: "TEST handover — electrical test certificates", category: "Certificates", status: "pending", responsible: "Tunde Adeyemi (test MEP engineer)", notes: "Test handover checklist." },
    { projectId: pid, title: "TEST handover — operation manuals (inverter, pump, AC)", category: "Manuals", status: "pending", responsible: "Amara Eze (test architect)", notes: "Test handover checklist." },
    { projectId: pid, title: "TEST handover — as-built drawings P02", category: "Drawings", status: "pending", responsible: "Amara Eze (test architect)", notes: "Test handover checklist." },
  ]);
  await db.insert(schema.meterReadings).values([
    { projectId: pid, meter: "Electricity (test manual reading)", reading: 12450, unit: "kWh", date: isoDay(-7), source: "Manual test reading", notes: "TEST manual reading — not live sensor data." },
    { projectId: pid, meter: "Electricity (test manual reading)", reading: 12780, unit: "kWh", date: today, source: "Manual test reading", notes: "TEST manual reading — not live sensor data." },
    { projectId: pid, meter: "Water (test manual reading)", reading: 842, unit: "m³", date: today, source: "Manual test reading", notes: "TEST manual reading — not live sensor data." },
  ]);

  // ---- Record & collaboration ------------------------------------------
  await db.insert(schema.approvals).values([
    {
      projectId: pid, title: "TEST approval — widen living-room window W-01 to 4.2 m sliding glass",
      division: "studio", requestedFrom: "Fatai Ogianalu", status: "approved",
      decidedBy: "Fatai Ogianalu",
      decisionNotes: "Requested by Amara Eze (test architect). Applied in the model on 2026-12-28 as part of the front-elevation fix: W-01 is now 4.2 m sliding glass on the front wall; see Impact & Graph for cost, quantities, procurement, construction and operations effects.",
      createdAt: atDay(-2), decidedAt: atDay(0),
    },
    {
      projectId: pid, title: "TEST approval — concept design and room layout",
      division: "studio", requestedFrom: "Adaeze Okafor", status: "approved",
      decidedBy: "Adaeze Okafor",
      decisionNotes: "Requested by Amara Eze (test architect). Test approval record — concept only, not construction approval.",
      createdAt: atDay(-15), decidedAt: atDay(-13),
    },
    {
      projectId: pid, title: "TEST approval — drainage redesign before P02",
      division: "engineering", requestedFrom: "Fatai Ogianalu", status: "pending",
      dueDate: isoDay(10),
      decisionNotes: "Requested by Chidi Nwosu (test engineer). Follows the failed drainage-falls check.",
      createdAt: atDay(-1),
    },
  ]);
  const issueDefs = [
    { title: "TEST coordination — drainage falls vs retained tree", discipline: "Engineering", severity: "high" as const, status: "open" as const, assignee: "Amara Eze (test architect)", description: "Soakaway and rear run must clear the retained tree roots while keeping falls. Linked to the failed drainage check." },
    { title: "TEST coordination — AC outdoor units vs balcony", discipline: "Engineering", severity: "medium" as const, status: "in_review" as const, assignee: "Tunde Adeyemi (test MEP engineer)", description: "Confirm outdoor-unit positions clear of the family-lounge balcony and bedroom windows." },
    { title: "TEST coordination — inverter ventilation in utility", discipline: "Engineering", severity: "medium" as const, status: "open" as const, assignee: "Tunde Adeyemi (test MEP engineer)", description: "Utility/store needs ventilation and clearances for the inverter and battery set." },
  ];
  const issueIds: number[] = [];
  for (const i of issueDefs) {
    const [row] = await db.insert(schema.issues).values({
      projectId: pid, ...i, createdAt: atDay(-5),
    }).returning();
    if (row) issueIds.push(row.id);
  }
  if (issueIds[0] != null) {
    await db.insert(schema.issueComments).values({
      issueId: issueIds[0], projectId: pid,
      author: "Chidi Nwosu (test engineer)",
      body: "TEST comment — move the soakaway 2 m east and recheck falls in P02; keep the check failed until the model updates.",
      createdAt: atDay(-4),
    });
  }
  await db.insert(schema.decisions).values([
    {
      projectId: pid, division: "studio",
      title: "TEST decision — two floors, four bedrooms, study on ground floor",
      context: "Test client brief: family house with guest bedroom and study at ground level.",
      decision: "Two floors; guest bedroom and study on the ground floor; three bedrooms above.",
      rationale: "Keeps living spaces together and bedrooms private above; fits the 16 m × 12 m test footprint.",
      decidedBy: "Adaeze Okafor", status: "approved", decidedAt: atDay(-15),
      responsiblePerson: "Amara Eze (test architect)",
      relatedDocuments: "TEST-001 brief, A-101, A-102",
      consequences: "Staircase and landing sized for the first-floor bedrooms; BOQ and programme follow this layout.",
      createdAt: atDay(-16),
    },
    {
      projectId: pid, division: "engineering",
      title: "TEST decision — inverter backup instead of full generator cover",
      context: "Test power strategy for Lagos supply interruptions.",
      decision: "Hybrid inverter and battery backup for essential loads.",
      rationale: "Battery backup covers lighting, fans, fridge and study quietly; heavy loads stay on mains.",
      decidedBy: "Fatai Ogianalu", status: "approved", decidedAt: atDay(-11),
      responsiblePerson: "Tunde Adeyemi (test MEP engineer)",
      relatedDocuments: "TEST-002 technical requirements, electrical calc sheet",
      consequences: "Utility room houses ELE-02; Twin asset and maintenance follow from this choice.",
      createdAt: atDay(-11),
    },
  ]);
  await db.insert(schema.transmittals).values({
    projectId: pid, reference: "TEST-TR-001",
    title: "TEST transmittal — P01 drawing set for review",
    recipient: "Chidi Nwosu (test engineer); Ngozi Bello (test QS)",
    purpose: "For review and comment — conceptual test sheets, not for construction",
    documentIds: JSON.stringify(sheetDefs.map((sh) => documentId.get(sh.ref)).filter((id) => id != null)),
    issuedDate: isoDay(-8),
    notes: "Sent by Amara Eze (test architect). Test transmittal.",
    createdAt: atDay(-8),
  });
  const [thread] = await db.insert(schema.messageThreads).values({
    projectId: pid, title: "TEST thread — Complete Test House coordination",
    division: "connect",
    participants: "Amara Eze (test architect), Ngozi Bello (test QS), Chidi Nwosu (test engineer)",
    createdAt: atDay(-6),
  }).returning();
  if (thread) {
    await db.insert(schema.projectMessages).values([
      { threadId: thread.id, projectId: pid, author: "Amara Eze (test architect)", body: "TEST message — P01 sheets are in Studio and Documents for review. W-01 widening is proposed in Impact & Graph.", createdAt: atDay(-6) },
      { threadId: thread.id, projectId: pid, author: "Ngozi Bello (test QS)", body: "TEST message — BOQ allowances are labelled test rates with source and date. I will replace them with sourced quotations on a real project.", createdAt: atDay(-5) },
      { threadId: thread.id, projectId: pid, author: "Chidi Nwosu (test engineer)", body: "TEST message — drainage falls check is failed on purpose so we can test the attention flow. Regrade before P02.", createdAt: atDay(-4) },
    ]);
  }
  await db.insert(schema.invitations).values([
    { projectId: pid, name: "Amara Eze (test architect)", email: "", role: "Architect", accessLevel: "admin", status: "draft", message: "TEST draft invitation from Fatai Ogianalu — grants nothing and sends no email." },
    { projectId: pid, name: "Ngozi Bello (test QS)", email: "", role: "Quantity surveyor", accessLevel: "approver", status: "draft", message: "TEST draft invitation from Fatai Ogianalu — grants nothing and sends no email." },
  ]);

  // ---- Building Intelligence Graph: links, impact, change proposal -----
  type LinkKind = "element" | "room" | "document" | "boq" | "revision" | "asset" | "check" | "calc";
  const linkDefs: { fromKind: LinkKind; fromId: number | null | undefined; toKind: LinkKind; toId: number | null | undefined; relation: string }[] = [
    { fromKind: "element", fromId: elementId.get("WIN-01"), toKind: "boq", toId: boqId.get("openings"), relation: "priced in" },
    { fromKind: "element", fromId: elementId.get("WIN-01"), toKind: "revision", toId: revisionId.get("A-201"), relation: "drawn on" },
    { fromKind: "element", fromId: elementId.get("WIN-01"), toKind: "check", toId: checkId.get("Window sizes, shading and rain defence (test)"), relation: "checked by" },
    { fromKind: "element", fromId: elementId.get("COL-01"), toKind: "boq", toId: boqId.get("frame-concrete"), relation: "priced in" },
    { fromKind: "element", fromId: elementId.get("COL-01"), toKind: "calc", toId: calcId.get("TEST calc — internal column C6 load and pad footing"), relation: "checked by" },
    { fromKind: "element", fromId: elementId.get("ROF-01"), toKind: "boq", toId: boqId.get("roof"), relation: "priced in" },
    { fromKind: "element", fromId: elementId.get("ROF-01"), toKind: "asset", toId: assetId.get("ROF-01"), relation: "operated as" },
    { fromKind: "element", fromId: elementId.get("ELE-02"), toKind: "boq", toId: boqId.get("electrical"), relation: "priced in" },
    { fromKind: "element", fromId: elementId.get("ELE-02"), toKind: "asset", toId: assetId.get("ELE-02"), relation: "operated as" },
    { fromKind: "element", fromId: elementId.get("MEC-01"), toKind: "boq", toId: boqId.get("hvac"), relation: "priced in" },
    { fromKind: "element", fromId: elementId.get("MEC-01"), toKind: "asset", toId: assetId.get("MEC-01"), relation: "operated as" },
    { fromKind: "element", fromId: elementId.get("CIV-01"), toKind: "check", toId: checkId.get("Surface-water falls to soakaway (test)"), relation: "checked by" },
    { fromKind: "element", fromId: elementId.get("CIV-01"), toKind: "asset", toId: assetId.get("CIV-01"), relation: "operated as" },
    { fromKind: "room", fromId: roomId.get("Living room"), toKind: "revision", toId: revisionId.get("A-101"), relation: "drawn on" },
    { fromKind: "room", fromId: roomId.get("Primary bedroom"), toKind: "revision", toId: revisionId.get("A-102"), relation: "drawn on" },
    { fromKind: "element", fromId: elementId.get("WIN-01"), toKind: "document", toId: documentId.get("A-201"), relation: "documented in" },
  ];
  for (const l of linkDefs) {
    if (l.fromId == null || l.toId == null) continue;
    await db.insert(schema.elementLinks).values({
      projectId: pid, fromKind: l.fromKind, fromId: l.fromId,
      toKind: l.toKind, toId: l.toId, relation: l.relation,
      note: FOUNDER_TEST_MARKER,
      createdBy: "Amara Eze (test architect)",
    });
  }

  const [impactEvent] = await db.insert(schema.impactEvents).values({
    projectId: pid, origin: "studio",
    entityType: "element", entityId: elementId.get("WIN-01") ?? null,
    title: "TEST graph change — living-room window W-01 widened 2.4 m → 4.2 m (applied in the model)",
    detail:
      "Founder graph test: one building-element change traced across Studio, Engineering, Build cost and " +
      "quantities, procurement, construction, Connect and Twin operations. The model now carries W-01 at " +
      "4.2 m sliding glass and the openings allowance is NGN 5,240,000; P01 sheets are updated with it at the next revision.",
    actor: "Amara Eze (test architect)", createdAt: atDay(-2),
  }).returning();
  if (impactEvent) {
    const impactItems = [
      { division: "studio", area: "Model & drawings", effect: "W-01 is now 4.2 m sliding glass in the model on the front wall; A-101 plan and A-201 elevation go to P02 with the front-elevation fix.", state: "approved" as const, requiredRole: "Architect", suggestedOwner: "Amara Eze (test architect)" },
      { division: "engineering", area: "Structural / thermal / daylight", effect: "Lintel span, solar gain and daylight rechecked for the applied 4.2 m opening; HVAC living-room load may rise.", state: "needs_review" as const, requiredRole: "Structural engineer", suggestedOwner: "Chidi Nwosu (test engineer)" },
      { division: "build", area: "Quantities & BOQ cost", effect: "Openings allowance now NGN 5,240,000 (was NGN 4,385,000) at labelled test rates; W-01 modelled at 4.2 m.", state: "approved" as const, requiredRole: "Quantity surveyor", suggestedOwner: "Ngozi Bello (test QS)" },
      { division: "build", area: "Procurement", effect: "W-01 test procurement line now reads 4.2 m sliding glass; no order placed.", state: "approved" as const, requiredRole: "Quantity surveyor", suggestedOwner: "Ngozi Bello (test QS)" },
      { division: "build", area: "Construction programme", effect: "About 2 extra days allowed for the wider opening and lintel (test impact).", state: "needs_review" as const, requiredRole: "Site manager", suggestedOwner: "Blessing Ojo (test site manager)" },
      { division: "connect", area: "Supplier / quotation", effect: "Test supplier to re-quote the wider unit; quotations stay labelled test figures.", state: "needs_review" as const, requiredRole: "Quantity surveyor", suggestedOwner: "Ngozi Bello (test QS)" },
      { division: "twin", area: "Operations & performance", effect: "More daylight and heat gain in the living room; cleaning and curtain/blind provision reviewed.", state: "needs_review" as const, requiredRole: "Architect", suggestedOwner: "Amara Eze (test architect)" },
      { division: "intelligence", area: "Insights & agents", effect: "Project record updated so Intelligence answers use the proposed change and its pending approval.", state: "updated" as const, requiredRole: "Project owner", suggestedOwner: "Fatai Ogianalu" },
    ];
    await db.insert(schema.impactItems).values(impactItems.map((i) => ({
      eventId: impactEvent.id, projectId: pid, ...i,
    })));
  }
  await db.insert(schema.changeProposals).values({
    projectId: pid,
    title: "TEST change proposal — widen living-room window W-01 to 4.2 m sliding glass (applied)",
    description: "Graph change test: applied in the model on 2026-12-28 as part of the front-elevation fix — W-01 is now 4.2 m sliding glass on the front wall and the openings allowance is NGN 5,240,000.",
    targetKind: "element", targetId: elementId.get("WIN-01") ?? null,
    targetLabel: "Living-room window W-01 (WIN-01)",
    field: "width", fromValue: "2.4", toValue: "3.0", unit: "m",
    impactSummary: JSON.stringify({
      cost: "Openings BOQ allowance NGN 4,385,000 → NGN 5,240,000 at labelled test rates; the widening is now built into the model.",
      quantities: "Glazing area 4.32 m² → 5.40 m²; blockwork opening widens by 0.6 m.",
      procurement: "W-01 test procurement line now reads 4.2 m sliding glass; no order placed.",
      construction: "Wider lintel and opening; about 2 extra days in the test programme.",
      operations: "More daylight and solar gain; HVAC and shading reviewed in Twin/Engineering.",
    }),
    costImpact: 185_000, daysImpact: 2,
    proposedBy: "Amara Eze (test architect)",
    requestedFrom: "Fatai Ogianalu", status: "applied",
    decidedBy: "Fatai Ogianalu", decidedAt: atDay(0),
    decisionNotes: "Applied in the model on 2026-12-28 as part of the front-elevation fix (founder: make the front a standard house).",
    appliedAt: atDay(0),
    createdAt: atDay(-2),
  });

  // Discipline models, saved views and a restorable plan snapshot.
  await db.insert(schema.disciplineModels).values(
    ["Architecture", "Structure", "Electrical", "Mechanical", "Plumbing"].map((discipline) => ({
      projectId: pid, discipline,
      name: `TEST ${discipline.toLowerCase()} model — Complete Test House`,
      version: "P01", sourceFile: "Complete Test House Studio model (test)",
      author: "Amara Eze (test architect)", active: true,
      notes: `${FOUNDER_TEST_MARKER}. ${elementRows.filter((e) => e.discipline === discipline).length} modelled elements.`,
    })),
  );
  await db.insert(schema.savedViews).values([
    {
      projectId: pid, surface: "studio", name: "TEST view — ground floor with dimensions",
      config: JSON.stringify({ floor: 0, showGrid: true, showEnvelope: true, showGhost: true, showWalls: true, showRooms: true, showElements: true, showDims: true, displayStyle: "plan", revisionFilter: "" }),
    },
    {
      projectId: pid, surface: "build", name: "TEST view — BOQ",
      config: JSON.stringify({ tab: "boq" }),
    },
    {
      projectId: pid, surface: "bim", name: "TEST view — all elements by discipline",
      config: JSON.stringify({ query: "", discipline: "", level: "", status: "", groupBy: "discipline" }),
    },
  ]);
  const roomRows = await db.select().from(schema.rooms).where(eq(schema.rooms.projectId, pid));
  await db.insert(schema.planSnapshots).values({
    projectId: pid, name: "TEST snapshot — P01 modelled plan",
    data: JSON.stringify({
      rooms: roomRows.map(({ id: _id, projectId: _p, createdAt: _c, ...r }) => r),
      elements: elementRows.map(({ id: _id, projectId: _p, createdAt: _c, roomId: _r, ...e }) => e),
    }),
    roomCount: roomRows.length, elementCount: elementRows.length,
    createdBy: "Amara Eze (test architect)", createdAt: atDay(-8),
  });

  // Activity / audit trail for the test record.
  const activityDefs = [
    { division: "intelligence", action: "Test project created", title: FOUNDER_TEST_PROJECT_NAME, effect: "Complete founder test project seeded for feature testing — clearly labelled, deletable.", actor: "Fatai Ogianalu", offset: -21 },
    { division: "site", action: "Site analysis recorded", title: "30 m × 45 m test plot, Lagos", effect: "Coordinates are the Lagos city-centre pin; plot records are test assumptions.", actor: "Amara Eze (test architect)", offset: -18 },
    { division: "studio", action: "Spaces modelled", title: "19 spaces across two floors", effect: "Living, dining, kitchen, study, four bedrooms, three bathrooms and support spaces.", actor: "Amara Eze (test architect)", offset: -14 },
    { division: "studio", action: "Drawing revision recorded", title: "A-101 Ground floor plan P01", effect: "For review — conceptual test sheet, not for construction.", actor: "Amara Eze (test architect)", offset: -8 },
    { division: "build", action: "BOQ cost plan recorded", title: "TEST cost plan P01", effect: "Every rate a labelled test allowance with source, Lagos location and effective date.", actor: "Ngozi Bello (test QS)", offset: -7 },
    { division: "engineering", action: "Check failed", title: "Surface-water falls to soakaway (test)", effect: "Deliberate test failure so the attention flow can be tested.", actor: "Chidi Nwosu (test engineer)", offset: -3 },
    { division: "studio", action: "Change proposed", title: "W-01 window widening 2.4 m → 4.2 m", effect: "Impact traced across cost, quantities, procurement, construction and operations; approval pending.", actor: "Amara Eze (test architect)", offset: -2 },
    { division: "studio", action: "Front elevation fixed", title: "W-01 widening applied; front windows recorded", effect: "W-01 now modelled as 4.2 m sliding glass on the front wall; 2.4 m dining, kitchen and three first-floor bedroom windows recorded individually; house re-planned to face the street; 4.0 m balcony over the family lounge. Openings allowance NGN 5,240,000.", actor: "Amara Eze (test architect)", offset: 0 },
  ];
  await db.insert(schema.activityLog).values(activityDefs.map((a) => ({
    projectId: pid, division: a.division, action: a.action, entity: a.title,
    detail: a.effect, actor: a.actor,
    entityType: "project", entityId: pid,
    createdAt: atDay(a.offset),
  })));

  ctx.invalidateQueries();
  return pid;
}

/**
 * When the founder deletes the test project, its workspace-level test
 * records (test suppliers, products, price allowances, the test
 * standard, price alert and test parcel) go with it — and only those:
 * every row removed carries the test marker in that workspace.
 * Supplier messages and call-back requests that belong to a deleted
 * TEST directory entry or a deleted TEST product go with them (G2):
 * those tables carry workspace_key, not project_id, so they are
 * matched by the deleted directory/product ids — never by workspace
 * alone, so a genuine supplier's messages are never touched.
 *
 * This function does NOT tombstone the seed marker. The marker is
 * tombstoned by tombstoneFounderTestProject, called from deleteProject
 * only after the project-row batch has succeeded (G5): a failure
 * mid-delete must leave the marker "seeded" with the project intact,
 * so the deletion can be retried instead of stranding a "deleted"
 * marker over surviving project rows.
 * Returns true when the deleted project was the founder test project.
 */
export async function cleanupFounderTestProject(
  ctx: Ctx, workspaceKey: string, projectId: number,
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const [marker] = await db.select().from(schema.founderTestProjectSeeds)
    .where(eq(schema.founderTestProjectSeeds.workspaceKey, workspaceKey));
  if (!marker || marker.projectId !== projectId) return false;

  const [directory, products, prices, standards, alerts, parcels] = await Promise.all([
    db.select().from(schema.directoryEntries)
      .where(eq(schema.directoryEntries.workspaceKey, workspaceKey)),
    db.select().from(schema.products)
      .where(eq(schema.products.workspaceKey, workspaceKey)),
    db.select().from(schema.materialPrices)
      .where(eq(schema.materialPrices.workspaceKey, workspaceKey)),
    db.select().from(schema.standards)
      .where(eq(schema.standards.workspaceKey, workspaceKey)),
    db.select().from(schema.priceAlerts)
      .where(eq(schema.priceAlerts.workspaceKey, workspaceKey)),
    db.select().from(schema.parcels)
      .where(eq(schema.parcels.workspaceKey, workspaceKey)),
  ]);
  const deletedDirectoryIds: number[] = [];
  const deletedProductIds: number[] = [];
  for (const row of directory)
    if (row.notes.includes(FOUNDER_TEST_MARKER)) {
      await db.delete(schema.directoryEntries).where(eq(schema.directoryEntries.id, row.id));
      deletedDirectoryIds.push(row.id);
    }
  for (const row of products)
    if (row.notes.includes(FOUNDER_TEST_MARKER) || row.source.includes("Complete Test House")) {
      await db.delete(schema.products).where(eq(schema.products.id, row.id));
      deletedProductIds.push(row.id);
    }
  for (const row of prices)
    if (row.specification.includes(FOUNDER_TEST_MARKER) || row.source.includes("Complete Test House"))
      await db.delete(schema.materialPrices).where(eq(schema.materialPrices.id, row.id));
  for (const row of standards)
    if (row.source.includes(FOUNDER_TEST_MARKER))
      await db.delete(schema.standards).where(eq(schema.standards.id, row.id));
  for (const row of alerts)
    if (row.createdBy.includes(FOUNDER_TEST_MARKER))
      await db.delete(schema.priceAlerts).where(eq(schema.priceAlerts.id, row.id));
  for (const row of parcels)
    if (row.projectId === projectId && row.sourceName.includes(FOUNDER_TEST_MARKER))
      await db.delete(schema.parcels).where(eq(schema.parcels.id, row.id));

  // G2 — supplier messages / call-back requests for the deleted TEST
  // directory entries or TEST products only. Never by workspace alone.
  if (deletedDirectoryIds.length > 0 || deletedProductIds.length > 0) {
    const matchers = [];
    if (deletedDirectoryIds.length > 0)
      matchers.push(inArray(schema.supplierMessages.directoryId, deletedDirectoryIds));
    if (deletedProductIds.length > 0)
      matchers.push(inArray(schema.supplierMessages.productId, deletedProductIds));
    const scope = and(
      eq(schema.supplierMessages.workspaceKey, workspaceKey),
      matchers.length === 1 ? matchers[0]! : or(...matchers),
    );
    await db.delete(schema.supplierMessages).where(scope);
    const callbackMatchers = [];
    if (deletedDirectoryIds.length > 0)
      callbackMatchers.push(inArray(schema.supplierCallbackRequests.directoryId, deletedDirectoryIds));
    if (deletedProductIds.length > 0)
      callbackMatchers.push(inArray(schema.supplierCallbackRequests.productId, deletedProductIds));
    await db.delete(schema.supplierCallbackRequests).where(and(
      eq(schema.supplierCallbackRequests.workspaceKey, workspaceKey),
      callbackMatchers.length === 1 ? callbackMatchers[0]! : or(...callbackMatchers),
    ));
  }

  return true;
}

/**
 * Tombstone the seed marker after a successful project deletion (G5).
 * Called from deleteProject only once the project-row batch has
 * committed, so the marker stays "seeded" — and the project re-seedable
 * only by the founder's explicit seed action — if anything fails first.
 * The marker row itself is kept (projectId nulled, status "deleted",
 * deletedAt set) so the test project is never silently recreated.
 */
export async function tombstoneFounderTestProject(
  ctx: Ctx, workspaceKey: string, projectId: number,
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const [marker] = await db.select().from(schema.founderTestProjectSeeds)
    .where(eq(schema.founderTestProjectSeeds.workspaceKey, workspaceKey));
  if (!marker || marker.projectId !== projectId) return false;
  await db.update(schema.founderTestProjectSeeds)
    .set({ status: "deleted", projectId: null, deletedAt: new Date() })
    .where(eq(schema.founderTestProjectSeeds.id, marker.id));
  return true;
}
