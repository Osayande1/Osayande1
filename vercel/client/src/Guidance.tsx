import { useState } from "react";
import { divisionById } from "./data";
import { AppIcon, divisionIcon } from "./AppIcons";

/* Phase 5 — first-time guidance, and Phase 6 — division identity.
   One plain-language guide per division: what it is in one sentence, the
   three things to do first, and what it feeds elsewhere on the record.
   Guidance appears on first visit only, carries a clear Skip, and can be
   reopened from a small "How … works" button — it never interrupts work
   twice. The signature chips name each division's own tools in its
   header, so the seven environments are recognisable at first glance
   before a single panel is read. */

export type DivisionGuideData = {
  /** One plain sentence a first-time user understands immediately. */
  plain: string;
  /** The division's own tools, shown as signature chips in its header. */
  signature: string[];
  /** First three steps inside a project. */
  steps: [string, string, string];
  /** First three steps on the standalone surface, where one exists. */
  standaloneSteps?: [string, string, string];
  /** What this division hands to the rest of the record. */
  feeds: string;
  /** Restrained technical background for the guide card. */
  pattern: string;
};

export const DIVISION_GUIDE: Record<string, DivisionGuideData> = {
  intelligence: {
    plain: "Ask specialist AI agents about your project. They read the real record, show their sources and confidence, and name what is missing instead of guessing.",
    signature: ["Specialist agents", "Project briefs", "Sources", "Confidence", "Standing warnings"],
    steps: [
      "Pick a brief — project, feasibility, cost or risk — and add an optional focus.",
      "Read what Intelligence knows: tap anything missing to go and record it.",
      "Add the suggested next tasks you agree with; each lands in its own division.",
    ],
    standaloneSteps: [
      "Pick an agent, or ask the Coordinator and it routes your question.",
      "Choose a project above for answers grounded in its record — or stay general.",
      "Ask in plain words. Sources, confidence and review flags travel with every answer.",
    ],
    feeds: "Briefs and warnings draw on every division, and suggested tasks flow back into them.",
    pattern: "bg-blueprint-faint",
  },
  site: {
    plain: "Understand the land before you design on it — boundaries, terrain, real weather and climate, sun, flood, access and whether the project is feasible here.",
    signature: ["Map & layers", "Boundaries", "Terrain", "Climate & sun", "Flood & drainage", "Feasibility"],
    steps: [
      "Record the exact place so live weather, climate and the live map switch on.",
      "Add plot dimensions and setbacks — the map canvas and coverage become real numbers.",
      "Work the layers: access, utilities, sun, wind and flood, then read feasibility.",
    ],
    feeds: "Site limits shape the Studio footprint, engineering checks and the feasibility verdict.",
    pattern: "bg-contour",
  },
  studio: {
    plain: "Draw and model the project — floor plans, elevations, sections and a live 3D model, with layers, dimensions, properties and revision control around one canvas.",
    signature: ["Floor plans", "3D model", "Elevations & sections", "Layers", "Dimensions", "Revisions"],
    steps: [
      "Add the first space on the floor plan; the 3D model builds from it.",
      "Select anything to see its properties, then coordinate it in Engineering.",
      "Take quantities off the model and price them in Build.",
    ],
    feeds: "The model feeds quantities and cost in Build, coordination in Engineering and the Twin at handover.",
    pattern: "bg-drafting",
  },
  engineering: {
    plain: "Check the structure and services — structural, civil, electrical, mechanical, plumbing, HVAC, drainage and fire — coordinated against the same model.",
    signature: ["Structural", "Civil", "Electrical", "Mechanical", "HVAC", "Plumbing", "Drainage", "Fire protection"],
    steps: [
      "Pick a discipline on the left; its register and coordination follow.",
      "Work the checks register with a named checker — preliminary sheets show method and assumptions.",
      "Clear clash-review flags in Studio; fixed models clear their own flags.",
    ],
    feeds: "Passed checks and approvals unlock costing confidence in Build and handover in Twin.",
    pattern: "bg-blueprint",
  },
  build: {
    plain: "Control what it takes to build — quantities, budget, programme, procurement, quotations, site reporting, quality, risks and variations.",
    signature: ["BOQ & budget", "Programme", "Procurement", "Quotations", "Site reporting", "Quality & risks"],
    steps: [
      "Start the BOQ, or take quantities off the Studio model and price them here.",
      "Build the programme from real dated phases and watch progress against it.",
      "Order through procurement, priced from recorded quotations — never invented rates.",
    ],
    feeds: "Costs and dates feed the Command Centre, Intelligence briefs and valuations.",
    pattern: "bg-blueprint-faint",
  },
  connect: {
    plain: "Find the people and businesses of the built environment — professionals, firms, suppliers, manufacturers, materials, equipment and quotations.",
    signature: ["Profiles & firms", "Team", "Suppliers", "Catalogues", "Quotations", "Marketplace"],
    steps: [
      "Add the project team — architect, engineers, QS and contractor.",
      "Record quoted prices from suppliers; they can become real BOQ rates in Build.",
      "Open the directory to find firms, professionals and suppliers beyond this project.",
    ],
    standaloneSteps: [
      "Search the directory by name, discipline or place — verification labels stay honest.",
      "Record quoted prices in the Marketplace; they plug into project BOQs and procurement.",
      "Companies can apply in the Partner Hub; partners appear only after founder approval.",
    ],
    feeds: "Team members, suppliers and quoted prices plug straight into Build procurement and costing.",
    pattern: "bg-blueprint-faint",
  },
  twin: {
    plain: "Look after the finished building — its 3D model, asset register, equipment, monitoring, maintenance, performance and whole lifecycle.",
    signature: ["Building model", "Asset register", "Equipment", "Monitoring", "Maintenance", "Lifecycle"],
    steps: [
      "Register the first asset, or bring the model across at handover.",
      "Set inspection and service intervals; Twin watches the calendar for you.",
      "Log maintenance and source-labelled meter readings as they happen.",
    ],
    feeds: "As-built completeness and service history keep operations honest long after handover.",
    pattern: "bg-contour-faint",
  },
};

export function divisionGuide(id: string): DivisionGuideData {
  return DIVISION_GUIDE[id] ?? DIVISION_GUIDE.intelligence!;
}

/** Signature chips for a division header — its own tools, at a glance. */
export function DivisionSignature({ divisionId }: { divisionId: string }) {
  const guide = divisionGuide(divisionId);
  const d = divisionById(divisionId);
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1" aria-label={`Inside ${d.name}: ${guide.signature.join(", ")}`}>
      {guide.signature.map((tool) => (
        <span key={tool}
          className="rounded-full border border-[var(--border)] bg-black/30 px-2 py-0.5 text-[11px] font-semibold leading-snug text-[var(--dim)]">
          {tool}
        </span>
      ))}
    </p>
  );
}

/**
 * Contextual first-visit guidance for one division. Shows until the user
 * taps Got it or Skip guidance (remembered on this device per division),
 * then collapses to a small reopen button. Nothing here blocks the work
 * below it.
 */
export function DivisionGuide({ divisionId, context = "project" }: {
  divisionId: string;
  context?: "project" | "standalone";
}) {
  const d = divisionById(divisionId);
  const guide = divisionGuide(divisionId);
  const storageKey = `archsphere-guide-${divisionId}-${context}-done`;
  const [open, setOpen] = useState<boolean>(() => {
    try { return localStorage.getItem(storageKey) !== "1"; } catch { return true; }
  });
  const dismiss = () => {
    setOpen(false);
    try { localStorage.setItem(storageKey, "1"); } catch { /* private mode */ }
  };

  if (!open) {
    return (
      <div>
        <button type="button" onClick={() => setOpen(true)}
          aria-label={`How ${d.name} works — reopen the short guide`}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-bold text-[var(--dim)] hover:border-[var(--accent)] hover:text-[var(--text)]">
          <AppIcon name="help" className="h-4 w-4 text-[var(--accent-soft)]" />
          How {d.name} works
        </button>
      </div>
    );
  }

  const steps = context === "standalone" && guide.standaloneSteps ? guide.standaloneSteps : guide.steps;
  return (
    <section className={`app-panel ${guide.pattern}`} aria-label={`Guide: how ${d.name} works`}>
      <div className="px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]">
            <AppIcon name={divisionIcon(d.id)} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1 basis-56">
            <p className="text-xs font-semibold text-[var(--accent-soft)]">
              <span className="code-label text-[var(--accent-soft)]">{d.code}</span> · New to {d.name}? Start here
            </p>
            <h3 className="mt-0.5 break-words text-base font-bold leading-tight tracking-tight">
              {d.name}, in plain words
            </h3>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">{guide.plain}</p>
          </div>
          <button type="button" onClick={dismiss}
            className="min-h-11 shrink-0 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 text-sm font-bold hover:border-[var(--accent)]">
            Skip guidance
          </button>
        </div>
        <ol className="mt-3 grid gap-2 sm:grid-cols-3">
          {steps.map((step, i) => (
            <li key={step} className="flex gap-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
              <span aria-hidden
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-[var(--on-accent)]">
                {i + 1}
              </span>
              <span className="min-w-0 text-[13px] leading-relaxed text-[var(--dim)]">{step}</span>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 basis-64 text-[13px] leading-relaxed text-[var(--dim)]">
            <span className="font-semibold text-[var(--text)]">Connected:</span> {guide.feeds}
          </p>
          <button type="button" onClick={dismiss}
            className="min-h-11 shrink-0 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
            Got it
          </button>
        </div>
      </div>
    </section>
  );
}
