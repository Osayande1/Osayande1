import { useState } from "react";
import { Panel } from "./ui";
import { StatusPill } from "./ProjectRecord";
import { IntegrationsAndBenchmarks } from "./Benchmarks";

type Phase = {
  n: number; name: string; focus: string; deliverable: string;
  status: "proposed" | "in_progress" | "prototype";
  statusLabel: string; evidence: string; next: string[];
};

/**
 * Section 12 of the overview, with the status told straight. A working
 * prototype exists; customer discovery, technical feasibility and a pilot
 * don't. Marking phases "done" because screens exist would be the easiest
 * lie in the product.
 */
const PHASES: Phase[] = [
  { n: 1, name: "Research", focus: "Industry, competitor and customer discovery.",
    deliverable: "Evidence-based market map and user problem priorities.",
    status: "in_progress", statusLabel: "Competitors studied, customers not yet",
    evidence: "In December 2026 the competitor landscape was studied properly — Autodesk, Bentley, Graphisoft, Nemetschek, Procore, Trimble, Chaos, Esri, Epic, TestFit, Finch, Snaptrude, Maket, SketchUp and BIMWorkplace — and the best patterns were rebuilt on ARCHSPHERE's own record below. No professional has been interviewed yet, though, and competitor knowledge isn't customer knowledge.",
    next: ["Interview architects, engineers and quantity surveyors about the workflow that actually hurts", "Refresh the benchmark on a schedule — capabilities, pricing and integrations change", "Rank problems by urgency, willingness to pay and technical feasibility"] },
  { n: 2, name: "Product definition", focus: "Target segment, workflows, divisions, feature hierarchy and positioning.",
    deliverable: "Product requirements and a validated initial scope.",
    status: "in_progress", statusLabel: "Drafted, unvalidated",
    evidence: "The complete platform overview defines seven divisions, the 14-stage lifecycle and the trust principles. What it doesn't do yet is choose the first narrow customer segment — and the overview itself says the first release must.",
    next: ["Pick the first segment and the one workflow worth winning", "Write requirements for that workflow only", "Decide what's deliberately out of the first release"] },
  { n: 3, name: "Feasibility and architecture", focus: "Data model, CAD/BIM approach, AI, integrations, security and infrastructure.",
    deliverable: "Technical architecture and build / buy / integrate decisions.",
    status: "proposed", statusLabel: "Proposed — the hard questions live here",
    evidence: "The prototype proves a shared project record, agents with provenance, revisions and audit. It does not prove a CAD/BIM engine, IFC fidelity, geospatial coverage, rendering economics or multi-tenant security. Those are the decisions that make or break the company.",
    next: ["Phase-1 interoperability milestone: IFC4 read/write plus BCF 3.0 topics, measured on pilot models in both directions", "Test specialist CAD/BIM engines before building anything proprietary", "Price geospatial and climate data country by country", "Design identity, permissions, tenancy and recovery"] },
  { n: 4, name: "UI/UX blueprint", focus: "Information architecture, screens, user journeys, design system and prototype.",
    deliverable: "Complete design specification and clickable prototype.",
    status: "prototype", statusLabel: "Working prototype, beyond clickable",
    evidence: "This application: the global shell from section 07, seven divisions over one project record, a contextual inspector, administration and a public launch page that collects real requests. It's a design you can put real projects into — which also means its gaps are visible rather than theoretical.",
    next: ["Put it in front of professionals and watch where they stall", "Turn the validated workflow into a proper design specification", "Design the field experience for phone and tablet: photos, inspections, approvals"] },
  { n: 5, name: "Initial product", focus: "Build a narrow set of high-value workflows and test with real users.",
    deliverable: "Pilot-ready product with measurable outcomes.",
    status: "proposed", statusLabel: "Not shipped — no pilot yet",
    evidence: "Accounts and private workspaces are live, but a sign-up form isn't a pilot. There's no support commitment and no measured outcome from anybody else's project yet.",
    next: ["Shared-project team roles on top of accounts", "Run pilot projects with named practices", "Measure time saved and rework avoided, then publish only what the pilots support"] },
  { n: 6, name: "Expansion", focus: "Add divisions and deeper integrations in validated sequence.",
    deliverable: "Broader connected platform.",
    status: "proposed", statusLabel: "Proposed",
    evidence: "Sequence should follow pilot evidence, not the order of the divisions in a document. GIS layers, BIM authoring, photoreal rendering and sensor-fed twins sit here; marketplace transaction recording and commission disclosure are already working in Connect.",
    next: ["Expand only where pilots pull", "Integrate mature engines where rebuilding them is uneconomic", "Build proprietary technology where it creates defensible value"] },
  { n: 7, name: "Global scale", focus: "Localisation, enterprise, partners, governance and operational maturity.",
    deliverable: "Multi-market product and a scalable company.",
    status: "proposed", statusLabel: "Proposed — the ambition",
    evidence: "Country-aware by design isn't the same as operating in many countries. Each market needs its own codes, costs, partners and professional validation, plus the corporate and IP readiness section 13 describes.",
    next: ["Expand market by market with local validation", "Enterprise governance, security review and support", "Corporate structure, IP assignment and contracts, with qualified advice"] },
];

const DIVISION_REALITY: [string, string, string][] = [
  ["01 Intelligence", "Eleven specialised agents with conversations, sources, uncertainty and human review; written briefs; standing warnings. Answers arrive in stages — a short answer first, then the full answer with findings, then more detail (staged delivery; the runtime does not stream tokens live).", "Document and drawing interpretation, retrieval over codes, controlled automation."],
  ["02 Site", "Layered site canvas from recorded facts, envelope and coverage, feasibility with sources, plus TestFit-style constraints and transparent scoring of recorded parcels.", "Authoritative GIS: Esri layers, terrain models, flood and cadastral boundaries. OpenStreetMap place, nearby features and map tiles are live now."],
  ["03 Studio", "True-scale room model linked live to a program spreadsheet, ranked concept options, generated plans/elevations/section/site plan with title blocks, shaded massing, material quantities, DXF handoff, revisions.", "Full 2D CAD drafting (alignments, DWG import), photoreal ray-traced rendering and walkthroughs through Chaos/Twinmotion. Wall drafting, IFC solids, BCF 3.0 and shaded rendering with real sun are live now."],
  ["04 Engineering", "BIM Explorer grid with bulk edit and Excel round-trip, federated discipline model references, clash runs that raise coordination topics with viewpoints and comments, BCF-style export, named approvals.", "Structural and MEP authoring, SAF/IFC analysis exchange. 3D solid clash and a preliminary frame solver are live now; MEP clash needs placed MEP solids."],
  ["05 Build", "Central Document Control — stable numbers, versions, review records, access levels, audit history — with CDE containers, holding area and transmittals; the RFI → drawing → approval → change → budget chain; submittals, daily logs, punch lists and inspections with an offline queue; 4D programme; BOQ, procurement, valuations and cashflow.", "Field team roles, 360° site walks, payments and accounting integrations."],
  ["06 Connect", "Directory with supplier listing tiers, verification and labelled featured placements; catalogue with brand/specification/availability/delivery; quotation rounds; internal/external invitations; marketplace transactions with disclosed commissions.", "Direct supplier integrations and shared discovery at scale. Flutterwave is not yet connected; Paystack is connected live with checkout on, and billing stays invoice-first — a plan activates only after Paystack verifies payment server-to-server."],
  ["07 Twin", "Handover from the as-built model, asset register, meter readings, predictive-maintenance scoring, 25-year replacement forecast.", "Live sensor and energy feeds."],
  ["Administration & Billing", "Real accounts, private workspaces, published subscription catalogue (annual −15%), seats, invoices/receipts, credit usage, founder payment confirmation, actual MRR and commission totals, audit log and export. TOTP authenticator MFA with backup codes (required for founder-marked and admin-grant accounts, optional for others, with founder-issued recovery); email verification and password-reset codes by email through Resend, connected on the live deployment, with founder-issued codes as the fallback; Google sign-in is connected and confirmed working live, Apple sign-in is built and its button appears only when configured.", "Regional price publication, automated backup/restore (founder JSON export exists; there is no import/restore path and no scheduled backup), external error alerting, and httpOnly-cookie sessions (the runtime has no httpOnly-cookie channel). Flutterwave stays not connected until its publishable key is saved; Paystack is connected live, not yet verified by a first real payment."],
  ["Market intelligence", "Sourced material prices by country/region/supplier with history, stale labels, verification states, economic indicators, refresh requests, BOQ exposure and labelled trend estimates.", "Supplier/manufacturer feeds, approved market-data providers and verified survey programmes country by country."],
  ["Design Studio", "Describe a building, generate a conceptual plan/elevations/section/site layout/schedules, save revisions, download a PDF pack with title blocks and status, then create a real project from it.", "Professionally checked structural/MEP drawing production and permit sets by qualified professionals."],
];

const MEASURES: [string, string][] = [
  ["Active professionals and organisations", "Weekly users who touch a real project — not sign-ups, and not walkthrough clicks."],
  ["Project retention and repeat usage", "Do practices bring the second project without being asked?"],
  ["Time saved on validated workflows", "Measured in pilots against how the practice works today."],
  ["Coordination issues and avoidable rework", "Clashes caught before site, and what the pilot says they'd have cost."],
  ["Reliability of connected data", "Import and export fidelity, and how often a number disagrees with its source."],
  ["Quality and traceability of AI output", "Share of answers accepted, rejected, or sent for professional review; citations that check out."],
  ["Subscription retention and revenue", "Actual MRR, pending payments, cancellations and commission are measured in Administration; the illustrative scenario is never reported as revenue."],
  ["Customer satisfaction", "Would a pilot practice recommend it to a peer, unprompted?"],
];

const RISKS: [string, string][] = [
  ["Scope is too broad", "Sequence delivery, focus on a first segment, prove value before expanding."],
  ["CAD/BIM complexity", "Specialist engines, open standards and integrations; validate feasibility early."],
  ["Incorrect AI output", "Sources and assumptions on every answer, restricted automation, human review for consequential decisions."],
  ["Regulatory variation", "Jurisdiction-specific sources with versioning; never imply universal compliance."],
  ["Stale cost data", "Show source, market, date, currency and uncertainty; your rates stay yours."],
  ["Professional liability", "Responsibility boundaries, named approvals, qualified sign-off, legal review."],
  ["Data privacy and IP", "Clear contracts, access controls, encryption, explicit data-use policies."],
  ["Integration and licensing limits", "Review APIs, licences and export rights before promising anything."],
  ["Global support complexity", "Market by market, with local partners and professional validation."],
];

export function RoadmapPage() {
  const [open, setOpen] = useState<number>(4);
  return (
    <div className="mx-auto max-w-6xl px-5 pb-20 pt-8">
      <p className="text-xs font-semibold text-[var(--accent-soft)]">Roadmap · sections 12–13 of the overview</p>
      <h1 className="mt-2 page-title">The company roadmap, told straight</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
        ARCHSPHERE has a working platform you can run a real project in, with accounts,
        organisations, shared-project collaboration and invoice-first billing. It does not yet have
        customer discovery, a CAD/BIM authoring engine, a pilot or a paying customer — and
        this page won't pretend otherwise. Proposed means proposed.
      </p>

      <ol className="mt-8 space-y-0">
        {PHASES.map((ph) => {
          const isOpen = open === ph.n;
          return (
            <li key={ph.n} className="relative border-l border-[var(--border)] pb-5 pl-6 last:pb-1 sm:pl-8">
              <span className={`absolute -left-[13px] top-1 flex h-6 w-6 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                ph.status === "prototype" ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : ph.status === "in_progress" ? "border border-[var(--accent)] bg-[var(--surface)] text-[var(--accent-soft)]"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
              }`}>
                {ph.n}
              </span>
              <div className={`rounded-xl border ${isOpen ? "border-[color-mix(in_srgb,var(--accent)_70%,transparent)] bg-[var(--surface)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
                <button type="button" onClick={() => setOpen(isOpen ? 0 : ph.n)} aria-expanded={isOpen}
                  className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-4 text-left">
                  <span className="text-lg font-bold tracking-tight">{ph.name}</span>
                  <StatusPill label={ph.statusLabel}
                    cls={ph.status === "prototype" ? "bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-[var(--accent-soft)]"
                      : ph.status === "in_progress" ? "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent-soft)]"
                      : "bg-[var(--surface-3)] text-[var(--dim)]"} />
                  <span className="w-full text-sm text-[var(--dim)]">{ph.focus}</span>
                </button>
                {isOpen && (
                  <div className="grid gap-5 border-t border-[var(--border)] px-5 py-4 lg:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold text-[var(--dim)]">Deliverable</p>
                      <p className="mt-1 font-medium leading-relaxed">{ph.deliverable}</p>
                      <p className="mt-3 text-xs font-semibold text-[var(--dim)]">Where it actually stands</p>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{ph.evidence}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[var(--dim)]">What this phase needs</p>
                      <ul className="mt-1.5 space-y-2 text-sm leading-relaxed text-[var(--dim)]">
                        {ph.next.map((n) => (
                          <li key={n} className="flex gap-2"><span className="text-[var(--accent-soft)]" aria-hidden>→</span>{n}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <h2 className="mt-14 text-2xl font-bold tracking-tight">Comprehensive audit, redesign &amp; development directive — eight phases</h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
        The December 2026 directive: audit first, no rebuild from scratch, a premium design
        identity, seven connected divisions, and nothing marked complete because a screen exists.
        Status below is told straight — Working, Partially working, Implemented but not verified,
        or Roadmap. Sandbox verification is a precondition, not confirmation on the founder's phone,
        and nothing goes to GitHub or Vercel until the founder says go.
      </p>
      <ol className="mt-5 grid gap-3 lg:grid-cols-2">
        {([
          ["Phase 1", "Audit & design foundation", "Working",
            "Audit against the directive, DESIGN_SYSTEM.md (Premium Architectural Blue & White — architectural white, deep architectural blue, precision blue — typography, dark + light tokens), BACKGROUND_DESIGN.md (blueprint, drafting, contours, per-division treatments), redesign plan, and the self-verification trust hole closed."],
          ["Phase 2", "Core application redesign", "Working",
            "Landing, sign-up/sign-in, onboarding, Command Centre, project browser and workspace restyled to the design system; light/dark themes with a persisted toggle; architectural backgrounds; responsive phone, tablet and desktop shells."],
          ["Phase 3", "Seven division environments", "Partially working",
            "Intelligence, Site (real Open-Meteo weather/climate), Studio (editable model, drawings), Engineering (preliminary calcs, named checker — never certified), Build (BOQ, procurement, programme), Connect (directory, quotations), Twin (assets, handover). Authoritative GIS layers, full CAD/BIM authoring, photoreal ray-traced rendering and MEP solid clash stay roadmap; open live GIS, wall drafting, IFC solids, BCF 3.0, shaded rendering and 3D solid clash are live."],
          ["Phase 4", "Platform intelligence & integration", "Working",
            "11 project-aware agents separating facts, assumptions and estimates; Building Intelligence Graph; central Document Control; Design Change Impact Engine that never silently modifies approved work; timeline, decisions and risks. The 36-question deterministic orchestration suite is re-run after significant changes — it is not a live-model evaluation."],
          ["Phase 5", "Advanced modelling & documentation", "Partially working",
            "Interactive 3D from real rooms, 2D drawing packs and vector PDF, DXF export, IFC4 export with extruded solids for walls and placed elements (rooms register-level, not third-party validated), IFC import of the same subset, packaged BCF 3.0 topic exchange (no snapshots yet), conceptual design generation labelled conceptual — never approved construction drawings."],
          ["Phase 6", "Construction & commercial intelligence", "Partially working",
            "BOQ provenance and frozen revisions, sourced material-price ledger with history/stale labels and exposure alerts (no live feed connected; empty until sourced records exist), supplier verification by a named verifier, RFQ → quote → award → purchase order, valuations and cashflow labelled as estimates. Catalogue exact: 15% annual discount, NGN, invoice-first; regional prices not published."],
          ["Phase 7", "Collaboration & lifecycle", "Working",
            "Organisations with paid-seat reservation (external collaborators free), single-use claim codes giving one shared project only, viewer/contributor/approver/admin ceilings enforced on the server, revocation closing access, Twin handover with lifecycle, warranty and inspection records — no live sensor claimed. Founder seat exemption and the active-plan seat cap are implemented but not verified in the sandbox."],
          ["Phase 8", "Production readiness & global expansion", "Partially working",
            "Full sandbox test pass (security, performance, mobile, integration, data integrity, AI evaluation, the 17-step workflow, backup, payments) recorded in the final acceptance report; Administration → Acceptance report regenerates the same rows from live records when the founder runs the checks. 249 countries/territories and all project types; weather for any location; billing stays NGN. The under-1 MB initial JS target is not met in this artefact (~3.5 MB single bundle). No external error alerting is connected. The live Vercel deployment is unverified and its database is likely on migration 0014 while the code is on 0025 — sync and live verification happen only with the founder's approval."],
        ] as [string, string, string, string][]).map(([phase, name, status, detail]) => (
          <li key={phase} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4">
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--accent-soft)]">{phase.toUpperCase()}</span>
              <StatusPill label={status} cls={status === "Roadmap"
                ? "bg-[var(--surface-3)] text-[var(--dim)]"
                : status === "Partially working"
                ? "bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-[var(--accent-soft)]"
                : "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent-soft)]"} />
            </p>
            <p className="mt-1.5 text-lg font-bold tracking-tight">{name}</p>
            <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{detail}</p>
          </li>
        ))}
      </ol>
      <div className="mt-5 rounded-xl border border-[color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-5 py-4">
        <p className="font-bold">Real workspace, no demonstration data</p>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          Workspaces start clean and fill with real projects, designs, prices, suppliers and decisions
          recorded by their owners. Nothing fictional is loaded into notifications, home or project records.
        </p>
      </div>

      <h2 className="mt-14 text-2xl font-bold tracking-tight">Integrations &amp; benchmarks</h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
        The competitor research from December 2026, turned into decisions. The patterns marked
        working are in the app now; every integration is roadmap until a real connection exists.
      </p>
      <div className="mt-5"><IntegrationsAndBenchmarks /></div>

      <div className="mt-10">
        <Panel title="Working today, and what isn't"
          sub="Division by division. The left column you can use on a real project right now; the right one needs engines, data providers, accounts or pilots.">
          <ul className="mt-4 divide-y divide-[var(--border)]">
            {DIVISION_REALITY.map(([name, today, proposed]) => (
              <li key={name} className="grid gap-2 py-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)_minmax(0,5fr)]">
                <p className="font-bold tracking-tight">{name}</p>
                <p className="text-sm leading-relaxed"><span className="font-mono text-[11px] font-bold text-[var(--success)]">Working ·</span>{today}</p>
                <p className="text-sm leading-relaxed text-[var(--dim)]"><span className="font-mono text-[11px] font-bold">Proposed ·</span>{proposed}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
        <Panel title="Success measures"
          sub="What would prove ARCHSPHERE works. No baselines exist yet, because no pilot has run — these are the instruments to build into the pilot, not results.">
          <ul className="mt-3 space-y-3">
            {MEASURES.map(([k, v]) => (
              <li key={k}>
                <p className="font-semibold leading-snug">{k}</p>
                <p className="text-sm leading-relaxed text-[var(--dim)]">{v}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-lg bg-[var(--bg)] px-4 py-3 text-sm leading-relaxed text-[var(--dim)]">
            Claims of savings or productivity gains need pilots behind them. Until then the honest
            claim is smaller and still worth making: one project record, where the model prices the
            BOQ, the site checks the plan, and every AI answer shows its sources.
          </p>
        </Panel>

        <div className="space-y-6">
          <Panel title="Product discipline">
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[var(--dim)]">
              {[
                "Don't attempt to build every division at once.",
                "Start with a valuable workflow that can be delivered and tested properly.",
                "Use professional interviews and pilot projects to validate assumptions.",
                "Integrate mature specialist engines when rebuilding them would be uneconomic.",
                "Build proprietary technology where it creates defensible value.",
                "Treat security, data rights, interoperability and professional trust as core requirements from the start.",
              ].map((x) => <li key={x} className="flex gap-2"><span className="text-[var(--accent-soft)]" aria-hidden>◆</span>{x}</li>)}
            </ul>
          </Panel>
          <Panel title="Risks worth respecting">
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed">
              {RISKS.map(([k, v]) => (
                <li key={k}><span className="font-bold">{k}.</span> <span className="text-[var(--dim)]">{v}</span></li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <div className="mt-6 rounded-xl bg-[var(--ink)] px-6 py-6 text-[var(--text)]">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">The complete vision · section 14</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          {([
            ["Create", "Site intelligence, feasibility, regulations, architecture, CAD, BIM, engineering, validation and visualisation."],
            ["Deliver", "Quantities, BOQs, cost planning, procurement, suppliers, schedules, construction management and handover."],
            ["Operate", "Digital twins, asset information, building systems, energy, maintenance, monitoring and lifecycle planning."],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k}>
              <p className="text-lg font-bold tracking-tight">{k}</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{v}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          One foundation under all three: Intelligence supporting analysis, shared project data
          connecting disciplines, interoperability linking external tools, and security,
          traceability and professional approval protecting the workflow. A future acquisition
          value has been discussed as an aspiration only — it isn't a forecast.
        </p>
      </div>
    </div>
  );
}
