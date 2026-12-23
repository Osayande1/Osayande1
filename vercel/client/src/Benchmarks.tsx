import { DarkPanel } from "./tools";

/**
 * The competitive landscape from the overview, studied and turned into a
 * decision: what ARCHSPHERE builds itself, what it should integrate, and
 * what it borrowed as a pattern. Nothing here claims a connection that
 * doesn't exist, and no competitor is given a weakness without evidence.
 */

type Verdict = "build" | "integrate" | "borrowed";
const VERDICT: Record<Verdict, [string, string]> = {
  build: ["WE BUILD IT", "bg-[color-mix(in_srgb,var(--bronze)_20%,transparent)] text-[var(--bronze-bright)]"],
  integrate: ["INTEGRATE · ROADMAP", "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] text-[var(--accent-soft)]"],
  borrowed: ["PATTERN BORROWED · WORKING", "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"],
};

const ROWS: { area: string; verdict: Verdict; who: string; why: string; today: string }[] = [
  { area: "Common data environment", verdict: "build", who: "BIMWorkplace, Autodesk Docs, Trimble Connect",
    why: "The CDE is where the project record lives. Renting that from a competitor means renting the product.",
    today: "Working: numbered containers, versions, holding area, transmittals." },
  { area: "RFI → submittal → change-order spine", verdict: "build", who: "Procore, Autodesk Build, ProjectSight",
    why: "The chain from question to money is the most valuable workflow in construction software, and it only works when the BOQ is in the same record.",
    today: "Working: RFIs linked to drawings, named approvals, change events posting variations to the BOQ, append-only audit." },
  { area: "BOQ, procurement & programme", verdict: "build", who: "Procore, Trimble, Bentley SYNCHRO",
    why: "Quantities measured from our own model can't drift from the plan. That's the argument no spreadsheet can answer.",
    today: "Working: material model, sectioned BOQ, 4D programme, procurement, field loop." },
  { area: "Light digital twin", verdict: "build", who: "Bentley iTwin, Autodesk Tandem",
    why: "Assets, warranties and servicing carried over from construction is a small step for us and a new licence for them. Sensor-fed twins are a different business.",
    today: "Working: asset register, warranties, maintenance. Sensors proposed." },
  { area: "Grounded AI agents", verdict: "build", who: "Autodesk Forma, Finch, Maket, TestFit",
    why: "Agents that cite the project record and refuse to certify are the trust position. Outsourcing the reasoning outsources the trust.",
    today: "Working: eleven specialised agents with sources, uncertainty and human review." },
  { area: "BIM data in a grid", verdict: "borrowed", who: "BIMWorkplace Explorer",
    why: "Query, group and bulk-edit the model as a spreadsheet, isolated in 3D. The best idea in the reference set, and it fits our record exactly.",
    today: "Working in Engineering, with Excel round-trip and saved views." },
  { area: "Program spreadsheet ↔ model", verdict: "borrowed", who: "Snaptrude",
    why: "One document instead of two to reconcile.",
    today: "Working in Studio — the table is the rooms." },
  { area: "Constraints & parcel scoring", verdict: "borrowed", who: "TestFit, Esri dashboards",
    why: "The interaction is right even though the data isn't ours yet: sliders in, transparent scores out.",
    today: "Working on recorded parcels. Live parcel data waits for GIS." },
  { area: "Generative concept options", verdict: "borrowed", who: "Finch, Maket, TestFit, SketchUp",
    why: "Ranked options from a brief beat a blank canvas, as long as every card admits it's a concept draft.",
    today: "Working: five rule-based options, scored, editable, DXF handoff." },
  { area: "Revit / Archicad / ALLPLAN authoring", verdict: "integrate", who: "Autodesk, Graphisoft, Nemetschek",
    why: "Decades of CAD/BIM engineering. Rebuilding it would consume the company; exchanging with it through IFC4 + BCF makes ARCHSPHERE the record their models coordinate in.",
    today: "Roadmap. Federated model references, DXF and BCF-style export work today." },
  { area: "Construction platforms", verdict: "integrate", who: "Procore, Trimble Connect, ProjectSight",
    why: "Contractors already live there. Where a pilot insists, sync the chain rather than fight for the login.",
    today: "Roadmap. Our own spine works standalone." },
  { area: "GIS & geospatial", verdict: "integrate", who: "Esri ArcGIS and national providers",
    why: "Boundaries, terrain, flood and planning layers are data businesses, priced country by country. Coverage in West Africa needs checking before any promise.",
    today: "Roadmap. The Site canvas draws recorded facts and labels live layers as roadmap." },
  { area: "Visualisation", verdict: "integrate", who: "Chaos V-Ray / Corona / Enscape, Twinmotion, Epic Unreal",
    why: "Photoreal rendering is a mature, competitive craft. Our job is handing over a model with real materials in it.",
    today: "Shaded in-app rendering with real sun and shadows, plus OBJ export for Blender Cycles. Path-traced photoreal itself is roadmap." },
  { area: "Structural & MEP analysis", verdict: "integrate", who: "Bentley, Trimble Tekla, Nemetschek SCIA / Allplan",
    why: "Analysis carries professional liability. Exchange through SAF and IFC, keep the coordination topics and approval records here.",
    today: "Preliminary frame solver and 3D solid clash work today; SAF/IFC exchange is roadmap." },
  { area: "Infrastructure & heavy twins", verdict: "integrate", who: "Bentley Systems",
    why: "Roads, water and plant are Bentley's home ground. Buildings are ours; the boundary should be an interface, not a war.",
    today: "Roadmap, and deliberately late." },
];

const COMPANIES: [string, string, string][] = [
  ["Autodesk", "Revit, AutoCAD, Forma, Construction Cloud", "The gravity well. Separate products and licences for design, coordination and construction — the fragmentation ARCHSPHERE exists to remove."],
  ["Bentley Systems", "Infrastructure engineering, iTwin, SYNCHRO", "4D sequencing and digital twins at infrastructure scale. SYNCHRO's Gantt-to-model link is now in Build."],
  ["Graphisoft", "Archicad, BIMcloud", "Architectural BIM architects genuinely like. An IFC partner, not a target."],
  ["Nemetschek Group", "ALLPLAN, Vectorworks, SCIA, Bluebeam", "A portfolio of strong specialists. Breadth by acquisition, where ARCHSPHERE's bet is one record by design."],
  ["Procore", "Construction management & financials", "The RFI-to-change-order spine and the field loop. Both patterns now run on our project record."],
  ["Trimble", "Tekla, SketchUp, Connect, surveying", "From concept sketch to steel detailing to the surveyor's instrument. Connect is the integration that matters."],
  ["Chaos", "V-Ray, Corona, Enscape", "The rendering standard. Integrate; never rebuild."],
  ["Esri", "ArcGIS", "GIS and geospatial intelligence. The live Site layers, when coverage and pricing check out."],
  ["Epic Games", "Unreal Engine, Twinmotion", "Real-time 3D environments and client walkthroughs."],
  ["TestFit", "Site planning & feasibility", "Constraints, parcel scoring and rapid massing. The interaction is in Site and Studio now."],
  ["Finch · Snaptrude · Maket", "AI-native design entrants", "Generative plans and spreadsheet-linked models. Fast, narrow, and proof that the incumbents left the concept stage open."],
  ["BIMWorkplace", "CDE, Explorer grid, topics, 360 walks", "The reference pictures' strongest ideas: the grid, the CDE and coordination topics."],
];

export function IntegrationsAndBenchmarks() {
  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-[var(--ink)] px-6 py-7 text-[var(--text)]">
        <p className="text-xs font-semibold text-[var(--bronze-bright)]">The headline, after studying all of them</p>
        <p className="mt-2.5 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
          One connected project record. One model. One bill.
        </p>
        <p className="mt-3 max-w-3xl leading-relaxed text-[var(--dim)]">
          Autodesk, Bentley and Nemetschek are formidable — and each sells the workflow back to you
          as separate products with separate licences, separate files and separate truths. The
          architect's model, the surveyor's BOQ and the contractor's RFI log disagree because
          nothing makes them agree. ARCHSPHERE's bet is smaller and harder: the plan measures the
          materials, the materials price the bill, the programme lights up the rooms, and every
          question keeps its drawing and its cost. Where a specialist engine is genuinely better —
          BIM authoring, GIS, rendering, structural analysis — we integrate through open standards
          instead of pretending.
        </p>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {([
            ["Build", "The record itself: CDE, the RFI spine, BOQ and programme, the light twin, grounded agents."],
            ["Integrate", "Engines and data with decades behind them, through IFC4, BCF, SAF and DXF."],
            ["Never fake", "No invented GIS, prices, customers or connections. Roadmap means roadmap."],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="rounded-lg border border-[var(--border)] px-4 py-3.5">
              <p className="font-bold text-[var(--bronze-bright)]">{k}</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{v}</p>
            </div>
          ))}
        </div>
      </div>

      <DarkPanel kicker="Integrate vs build · decided area by area"
        title="What we build, what we connect, what we borrowed"
        sub="Borrowed means the pattern is working in the app today, rebuilt on our own record. Integrate means a roadmap connection through open standards — never a logo on a slide.">
        <ul className="divide-y divide-[var(--border)]">
          {ROWS.map((r) => {
            const [label, cls] = VERDICT[r.verdict];
            return (
              <li key={r.area} className="grid gap-2 py-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)_minmax(0,4fr)]">
                <div>
                  <p className="font-bold leading-snug">{r.area}</p>
                  <span className={`mt-1.5 inline-block rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide ${cls}`}>
                    {label}
                  </span>
                  <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[var(--dim)]">{r.who.toUpperCase()}</p>
                </div>
                <p className="text-sm leading-relaxed text-[var(--dim)]">{r.why}</p>
                <p className="text-sm leading-relaxed text-[var(--dim)]">
                  <span className="font-mono text-[11px] font-bold text-[var(--dim)]">Today ·</span>{r.today}
                </p>
              </li>
            );
          })}
        </ul>
      </DarkPanel>

      <div className="rounded-xl border border-[color-mix(in_srgb,var(--bronze)_60%,transparent)] bg-[color-mix(in_srgb,var(--bronze)_8%,transparent)] px-6 py-5">
        <p className="text-xs font-semibold text-[var(--bronze)]">Phase-1 interoperability milestone</p>
        <p className="mt-1.5 text-xl font-bold tracking-tight">IFC4 + BCF exchange, before any native integration</p>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">
          Read and write IFC4 so Revit, Archicad and ALLPLAN models federate as real elements in the
          BIM Explorer grid — not as referenced files — and package coordination topics as proper
          BCF 3.0 with viewpoints and snapshots. One milestone unlocks Autodesk, Graphisoft,
          Nemetschek and Trimble at once, which is why it comes before anyone's proprietary API.
          Today ARCHSPHERE exports DXF plans, a BCF-style topic file, the model grid as a
          spreadsheet and the whole workspace as JSON; the milestone turns those handoffs into a
          round trip. Success is measured on pilot models: elements, properties and topics that
          survive the journey in both directions.
        </p>
      </div>

      <DarkPanel kicker="The landscape · section 9 of the overview, studied"
        title="Who does what, and what it means for us"
        sub="No competitor here is given a weakness without evidence — the overview's own rule. What follows is what each one is genuinely strong at, and where that leaves ARCHSPHERE room.">
        <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {COMPANIES.map(([name, products, note]) => (
            <li key={name} className="rounded-lg border border-[var(--border)] px-4 py-3.5">
              <p className="font-bold">{name}</p>
              <p className="text-xs font-semibold text-[var(--accent-soft)]">{products}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{note}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          Pricing, packaging and revenue proportions remain decisions to validate through market
          research — free entry-level access, paid professional plans and larger organisation
          contracts are the shape under consideration, and ARCHSPHERE publishes no figures until
          pilots support them. There are no customers, testimonials or supplier prices to show yet,
          so none are shown.
        </p>
      </DarkPanel>
    </div>
  );
}
