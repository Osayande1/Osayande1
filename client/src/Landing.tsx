import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import heroImg from "./assets/cover-residential-1024.webp";
import hero640 from "./assets/cover-residential-640.webp";
import hero1600 from "./assets/cover-residential-1600.webp";
import commercialImg from "./assets/cover-commercial-640.webp";
import constructionImg from "./assets/cover-construction-640.webp";
import twinImg from "./assets/twin-1024.webp";
import twin640 from "./assets/twin-640.webp";
import twin1600 from "./assets/twin-1600.webp";
import { api } from "./api";
import { AUDIENCES, DIVISIONS, STAGES } from "./data";
import { COMMISSIONS, ILLUSTRATIVE, PLANS, ngn, planAmount } from "./plans";
import { FIELDS } from "./ui";
import type { AppUser } from "./Auth";

/**
 * The public launch page. It stands apart from the private workspace: its own
 * header and footer, no project data anywhere on it, the published commercial
 * catalogue, real sign-up/sign-in into a private workspace, and a request
 * route (walkthrough, pricing, contact) that actually records requests.
 * Nothing here invents customers or capabilities — what works today
 * and what's still being built are labelled as such.
 */

type RequestKind = "early_access" | "demo" | "pricing" | "contact";

const NAV: [string, string][] = [
  ["product", "Product"],
  ["divisions", "Divisions"],
  ["lifecycle", "Lifecycle"],
  ["intelligence-graph", "Intelligence Graph"],
  ["access", "Access & pricing"],
  ["faq", "FAQ"],
];

function goTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function Mark({ size = "h-9 w-9" }: { size?: string }) {
  return (
    <span className={`relative flex ${size} shrink-0 items-center justify-center`} aria-hidden>
      <span className="absolute inset-0 rounded-full border border-[#2fb6d9]" />
      <span className="absolute inset-x-0 top-1/2 h-px bg-[#2fb6d9]/60" />
      <span className="absolute inset-y-0 left-1/2 w-px bg-[#2fb6d9]/35" />
      <span className="h-3.5 w-3.5 rotate-45 border border-[#e8a13a] bg-[#e8a13a]/20" />
    </span>
  );
}

/** What each division genuinely does in the workspace today, and what's next. */
const DIVISION_STATUS: Record<string, { today: string[]; next: string }> = {
  intelligence: {
    today: ["Chat with eleven specialised agents — architecture, site, regulations, engineering, cost, construction, sustainability, BIM, visualisation and more", "Answers grounded in your records, with facts, assumptions, estimates, cited sources and stated uncertainty", "Briefs and proposed tasks you approve one by one; safety questions flagged for a qualified professional", "A live Building Intelligence Graph and impact trail: change the plan and see what updated, what waits for review, and who must approve it"],
    next: "Drawing and document-content interpretation",
  },
  site: {
    today: ["Plot drawn to scale with setbacks and buildable envelope", "Constraints scoring, candidate parcels, sun paths, shadows and rainwater yield from recorded coordinates", "Feasibility appraisal with margins and sensitivity"],
    next: "Live GIS layers — boundaries, flood, terrain and planning feeds",
  },
  studio: {
    today: ["Draggable floor-plan model in real metres, floor by floor, with a program spreadsheet linked live", "Generated plans, elevations, section and site plan with title blocks, issued into the revision register", "Areas, quantities and a one-tap takeoff priced into the BOQ"],
    next: "Full 2D CAD and 3D/BIM authoring, photorealistic visualisation",
  },
  engineering: {
    today: ["BIM Explorer grid over rooms and elements, federated discipline models and coordination topics", "Eight preliminary calculation sheets with the method shown and a named checker required", "Automated clash, setback and coverage flags feeding project health"],
    next: "Structural/MEP analysis exchange (SAF/IFC) and full clash detection",
  },
  build: {
    today: ["Sectioned BOQ with contingency and tax, material quantities measured from the model", "4D programme, procurement, interim valuations, budget-against-actual and cashflow forecast", "CDE with versions and transmittals; the RFI → approval → change → budget chain; a phone field mode for site photos, inspections, tasks and approvals, with an offline queue", "Every rate carries its source, date and confidence; validation flags unpriced lines, stale rates, clashes and overdue work in plain language"],
    next: "Payments and accounting integrations",
  },
  connect: {
    today: ["Supplier, manufacturer, contractor and professional directory with listing tiers, verification status and clearly labelled featured placements", "Quotation rounds that end in a procurement order and a real BOQ rate; enquiries and quotation requests are free", "Marketplace transaction records with disclosed commission ranges, payer, delivery and tax treatment"],
    next: "Direct supplier integrations; Paystack/Flutterwave checkout connects with the founder publishable key",
  },
  twin: {
    today: ["Handover from the as-built model into the asset register, without duplicates", "Meter readings, open predictive-maintenance scoring and a 25-year replacement forecast", "Warranties, service intervals and overdue warnings after handover"],
    next: "Live sensor and energy feeds",
  },
};

const COMPONENTS = [
  {
    id: "wall", name: "External wall W-04", kind: "In an ordinary drawing, lines and surfaces",
    props: [["Dimensions", "6.4 m × 3.0 m"], ["Material", "Recorded wall build-up"], ["Structural role", "Non-load-bearing infill"], ["Thermal", "U-value tracked"], ["Fire", "Rating tracked"], ["Cost", "Linked to BOQ line"]],
    effects: ["Door and window placements", "Electrical routing", "Plumbing coordination", "Floor area", "Material quantities", "Project cost", "Drawings & documentation"],
  },
  {
    id: "column", name: "Column C-12", kind: "A structural member, not a rectangle",
    props: [["Section", "300 × 300 mm RC"], ["Loads", "Axial & moment from analysis"], ["Foundation", "Pad footing F-12"], ["Reinforcement", "Bar schedule attached"], ["Fire", "Cover & rating tracked"], ["Cost", "Concrete + steel in BOQ"]],
    effects: ["Beam spans either side", "Foundation sizing", "Parking layout below", "Facade grid", "Steel quantities", "Structural drawings"],
  },
  {
    id: "window", name: "Window A-21", kind: "An opening with performance attached",
    props: [["Size", "1.8 m × 1.5 m"], ["Glazing", "Low-E double glazed"], ["Orientation", "West-facing"], ["Daylight", "Feeds lighting analysis"], ["Supplier", "Linked catalogue product"], ["Cost", "Unit rate from quotation"]],
    effects: ["Solar heat gain & HVAC load", "Daylight in the room", "Wall opening & lintel", "Facade composition", "Procurement order"],
  },
  {
    id: "duct", name: "HVAC duct D-07", kind: "A system route with clearances",
    props: [["Size", "600 × 300 mm galvanised"], ["Airflow", "From mechanical design"], ["Insulation", "Specification attached"], ["Clearance", "Ceiling void checked"], ["Equipment", "AHU-02 on roof"], ["Maintenance", "Access panels noted"]],
    effects: ["Clash detection with beams", "Ceiling heights", "Electrical tray routes", "Energy performance", "Twin maintenance record"],
  },
];

const FAQS: [string, string][] = [
  ["What is ARCHSPHERE, in one sentence?",
   "One connected platform for the whole life of any project, in any country — houses, apartments, offices, skyscrapers, bridges, roads, hospitals, schools, hotels, industrial and infrastructure: place, weather, feasibility, design, engineering, cost, procurement, construction, handover and operations on one record."],
  ["What works today, and what's still being built?",
   "Today the workspace runs all seven divisions on one shared project record for any country and project type: place/weather/climate and feasibility, a type-aware space/component model with priced takeoff, engineering checks, BOQ, programme and procurement, your supplier directory, asset maintenance, AI agents across divisions, the Building Intelligence Graph, impact trail, validation and phone field mode. Full CAD/BIM authoring, live GIS and photorealistic visualisation are roadmap, labelled that way."],
  ["Do I have to abandon Revit, AutoCAD or Archicad?",
   "No. Professionals shouldn't have to give up tools they've spent years mastering. Data exchange with Revit, AutoCAD, Archicad, SketchUp, Rhino, IFC and GIS platforms is part of the plan, and documents and drawings already live in the workspace alongside the project record."],
  ["How does the AI avoid making things up?",
   "Intelligence reads only the facts stored in your workspace — your site measurements, model, checks, BOQ, programme and orders. It shows its arithmetic, names missing information instead of assuming it, and never invents soil results, approvals, regulation numbers or market prices. Every brief is labelled guidance, not professional approval."],
  ["Is it built for my country?",
   "Yes — ARCHSPHERE is for all countries. Each project carries its own country, jurisdiction, currency, units, coordinates/timezone, regulatory context and professional approval route. Currencies are never mixed in one total, and regulations are never invented: you record the verified local context, with the authority left for local verification."],
  ["Is it only for houses?",
   "No. Houses are one type among many: apartments, offices, commercial, skyscrapers/high-rise towers, bridges, roads, rail, airports, ports, tunnels, dams, hospitals, schools, hotels, industrial, mixed-use, landscape and custom types. A bridge works with spans/structure/civil checks; a tower with height, cores, lifts and wind."],
  ["How does weather work?",
   "Pick the project place and Site loads real Open-Meteo current/forecast weather plus 2015–2024 typical climate for those coordinates — temperature, rainfall, humidity, wind, solar, seasons and an indicative climate zone — with source and fetch date. It feeds feasibility, engineering, scheduling and Twin. Forecast/typical values are planning guidance, not design values, and unknown data is shown as unknown."],
  ["Where do material prices come from?",
   "From sourced records, never invention. Market Intelligence stores material prices by country, region, city and supplier — each with specification, unit, range, availability, delivery, source, date and verification status. Verified quotations, supplier-submitted prices, estimated regional prices, historical prices and unverified information are always distinguished, stale prices are labelled, and history is preserved. BOQ exposure is flagged for your review; an approved budget is never silently changed."],
  ["How much does it cost?",
   "Explorer is free. Student is ₦2,500/month, Individual Professional ₦15,000/month, Professional Team ₦12,000 per paid seat/month (minimum 5 seats, ₦60,000/month), Business ₦25,000 per paid seat/month (minimum 10 seats, ₦250,000/month), and Enterprise is custom. Supplier listings are free, ₦10,000/month or ₦30,000/month. Annual subscriptions paid upfront save 15%. These are proposed launch prices, validated against operating costs, demand and actual capabilities. Regional prices will be published per market; until then billing is in NGN and agreed amounts do not change with short-term exchange-rate movements."],
  ["Who is ARCHSPHERE for?",
   "Architects, engineers, quantity surveyors, contractors, developers and the teams around them, especially practices running real projects who want a say in what gets built next. Students and suppliers are welcome too — sign up and pick your profession."],
  ["Is my workspace private?",
   "Yes. Every account gets its own workspace, separated on the server: your projects, directory, parcels and Intelligence conversations are invisible to other accounts and to the founder's workspace. The launch page itself loads no workspace data at all."],
];

const ROLES = ["Architect", "Structural / civil engineer", "MEP engineer", "Quantity surveyor", "Project manager", "Contractor", "Developer / property owner", "Supplier / manufacturer", "Student", "Client / investor / government", "Other"];

export function Landing({ onEnter, onAuth, user, onSignOut }: {
  onEnter: () => void;
  onAuth: (mode: "signup" | "signin") => void;
  user: AppUser | null;
  onSignOut: () => void;
}) {
  const [division, setDivision] = useState(DIVISIONS[2]!);
  const [component, setComponent] = useState(COMPONENTS[0]!);
  const [stage, setStage] = useState(5);
  const [openFaq, setOpenFaq] = useState(0);
  const [menu, setMenu] = useState(false);
  const [legal, setLegal] = useState<"privacy" | "terms" | null>(null);
  const access = useQuery({ queryKey: ["access"], queryFn: () => api.getAccess({}) });
  const isOwner = access.data?.isOwner === true;
  const [kind, setKind] = useState<RequestKind>("early_access");
  const [context, setContext] = useState("");

  const request = (k: RequestKind, ctx = "") => {
    setKind(k);
    setContext(ctx);
    setMenu(false);
    goTo("request");
  };

  if (legal) {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
        <PublicHeader onNav={(id) => { setLegal(null); setTimeout(() => goTo(id), 50); }} onAuth={onAuth} user={user} onEnter={onEnter} menu={menu} setMenu={setMenu} />
        <LegalPage which={legal} onBack={() => setLegal(null)} />
        <PublicFooter onNav={(id) => { setLegal(null); setTimeout(() => goTo(id), 50); }} onLegal={setLegal} onRequest={request} onEnter={onEnter} isOwner={isOwner} onAuth={onAuth} user={user} onSignOut={onSignOut} />
      </div>
    );
  }

  const status = DIVISION_STATUS[division.id]!;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <PublicHeader onNav={goTo} onAuth={onAuth} user={user} onEnter={onEnter} menu={menu} setMenu={setMenu} />

      {/* ---------- Hero ---------- */}
      <section className="blueprint-grid text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-14 pt-12 sm:pt-16 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:pb-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-[#2fb6d9]/50 bg-[#2fb6d9]/10 px-3 py-1.5 font-mono text-[11px] font-semibold tracking-wide text-[#aee6f5]">
              <span className="h-2 w-2 rounded-full bg-[#e8a13a]" aria-hidden />
              ALL COUNTRIES · ALL PROJECT TYPES · WEATHER-AWARE
            </p>
            <h1 className="mt-5 text-4xl font-bold leading-[1.04] tracking-tight sm:text-5xl">
              Your entire built-environment operation, in one workspace.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              For every country and every project type — houses, apartments, offices, skyscrapers,
              bridges, roads, hospitals, schools, hotels, industrial and infrastructure. Each project
              carries its jurisdiction, currency, units and real place weather/climate, from land and
              feasibility through design, engineering, cost and construction to operations. One shared
              record — not seven copies drifting apart in different software.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button type="button" onClick={() => user ? onEnter() : onAuth("signup")}
                className="min-h-13 rounded-lg bg-[#2fb6d9] px-7 py-3.5 font-semibold text-[#06222e] hover:bg-[#4cc6e6]">
                {user ? "Open my workspace" : "Start free with Explorer"}
              </button>
              <button type="button" onClick={() => goTo("product")}
                className="min-h-13 rounded-lg border border-white/35 px-7 py-3.5 font-semibold text-white hover:bg-white/10">
                See the real workspace ↓
              </button>
            </div>
            <p className="mt-4 text-sm text-slate-400">
              Explorer is free and genuinely useful. Sign up and your own private real workspace opens
              straight away — clean, yours alone, and ready for real work. Paid plans, seats, credits,
              invoices and receipts live in the Billing centre; annual billing saves 15%.
            </p>
            <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
              {[["07", "Divisions, all working"], ["14", "Lifecycle stages tracked"], ["01", "Shared project record"]].map(([n, l]) => (
                <div key={l}>
                  <dd className="font-mono text-3xl font-semibold text-white">{n}</dd>
                  <dt className="mt-1 text-xs leading-snug text-slate-400">{l}</dt>
                </div>
              ))}
            </dl>
          </div>
          <figure className="lg:pl-2">
            <img src={heroImg} srcSet={`${hero640} 640w, ${heroImg} 1024w, ${hero1600} 1600w`} sizes="(max-width: 1024px) 100vw, 50vw" fetchPriority="high"
              alt="Concept illustration of a modern building at dusk, warm bronze light against graphite, blueprint lines on the ground"
              className="w-full rounded-xl border border-[#2fb6d9]/30 object-cover shadow-2xl shadow-black/50" />
            <figcaption className="mt-2.5 font-mono text-[11px] text-slate-400">
              CONCEPT ILLUSTRATION — NOT A REAL PROJECT · YOUR WORKSPACE STARTS WITH YOUR OWN WORK
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ---------- Projects, represented visually ---------- */}
      <section className="bg-[#08111d] text-white">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <p className="font-mono text-xs tracking-[0.2em] text-[#dcb87a]">PROJECTS YOU CAN SEE</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Every project opens as a place, not a row in a table</h2>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-300">
            The Command Centre leads with the project itself — house, tower, bridge, road or hospital: its type profile, stage, health and what needs
            you — then the live model, the intelligence feed and the activity stream underneath.
            A wall, span, deck or system changed in Studio is understood by Engineering, priced by Build and inherited
            by Twin, because all of them read one record.
          </p>
          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            {([
              [hero640, "Homes & apartments", "Land to handover, one record", "Concept illustration of a residential building at dusk"],
              [commercialImg, "Towers & commercial", "Height, cores, wind, cost and programme", "Concept illustration of a commercial tower"],
              [constructionImg, "Bridges, roads & infrastructure", "Spans, alignments, civil works → Twin", "Concept illustration of construction becoming a digital twin"],
            ] as const).map(([src, title, line, alt]) => (
              <figure key={title} className="overflow-hidden rounded-xl border border-white/12 bg-white/[0.03]">
                <img src={src} alt={alt} className="h-44 w-full object-cover" loading="lazy" />
                <figcaption className="px-4 py-3">
                  <span className="block font-bold tracking-tight">{title}</span>
                  <span className="block text-sm text-slate-400">{line}</span>
                  <span className="mt-1 block font-mono text-[9px] tracking-wide text-slate-500">CONCEPT VISUAL</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- The problem, plainly ---------- */}
      <section className="border-b border-[var(--border)]">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Projects aren't built in one program. That's the problem.</h2>
              <p className="mt-3 leading-relaxed text-[var(--dim)]">
                The feasibility lives in a spreadsheet, the design in CAD, the structure in another
                model, the BOQ in a third file, and the programme in someone's inbox. Every change
                has to be carried across by hand — and the one that isn't becomes the clash, the
                variation or the delay.
              </p>
            </div>
            <ol className="grid gap-px overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--border)] sm:grid-cols-3">
              {[
                ["One record", "Site, model, checks, costs, programme, orders and assets belong to the same project, so they can't quietly disagree."],
                ["Changes propagate", "Move a wall and quantities move with it. Fail a check and project health knows before the meeting does."],
                ["Nothing invented", "Your quotations price your BOQ. The AI reads your facts and names what's missing instead of filling gaps with confidence."],
              ].map(([t, b], i) => (
                <li key={t} className="bg-[var(--surface)] p-5">
                  <p className="font-mono text-[11px] text-[var(--accent)]">{String(i + 1).padStart(2, "0")}</p>
                  <h3 className="mt-1.5 font-bold tracking-tight">{t}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{b}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ---------- Real workspace ---------- */}
      <section id="product" className="blueprint-grid scroll-mt-16 text-white">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="font-mono text-xs tracking-[0.2em] text-[#2fb6d9]">A REAL WORKSPACE, NOT A DEMO</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Busy with your work — never pre-filled fiction</h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                ARCHSPHERE does not load demonstration projects into your notifications, home or records.
                You create a real project in any country and of any type, describe a building and download
                a clearly labelled conceptual design pack, record sourced material prices for that place,
                build your supplier directory, and watch Site, Studio, Engineering, Build, Connect,
                Intelligence and Twin read the same record through all fourteen lifecycle stages, checked end-to-end by an eighteen-step connected journey.
              </p>
            </div>
            <button type="button" onClick={() => request("demo")}
              className="min-h-12 rounded-lg border border-[#e8a13a]/70 px-5 font-semibold text-[#e8a13a] hover:bg-[#e8a13a]/10">
              Book a guided walkthrough
            </button>
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              ["Design Studio", "Describe a building, review rooms and dimensions, then download floor plans, elevations, section, site layout and schedules as a PDF pack with title blocks, drawing numbers, revision and status. Conceptual is never sold as construction-ready."],
              ["Market intelligence", "Country-, region- and supplier-specific material prices with source, date and verification status, plus economic indicators, history, stale labels and BOQ exposure that waits for your approval."],
              ["Connect marketplace", "Basic, Professional and Premium supplier listings; verification shown; featured placements labelled; quotation requests free; commissions disclosed before a transaction is recorded."],
              ["Billing centre", "Individual, company and supplier plans, paid seats, external collaborators, invoices, receipts, AI/rendering credit usage and cancellation — with the exact amount shown before payment."],
            ].map(([title, body]) => (
              <article key={title} className="rounded-xl border border-white/15 bg-white/[0.04] p-5">
                <h3 className="font-bold tracking-tight">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">{body}</p>
              </article>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={() => user ? onEnter() : onAuth("signup")}
              className="min-h-12 rounded-lg bg-[#2fb6d9] px-6 font-semibold text-[#06222e] hover:bg-[#4cc6e6]">
              {user ? "Open my real workspace" : "Create my real workspace"}
            </button>
            <button type="button" onClick={() => goTo("access")}
              className="min-h-12 rounded-lg border border-white/35 px-6 font-semibold text-white hover:bg-white/10">
              Compare plans & pricing
            </button>
          </div>
          <p className="mt-4 font-mono text-[11px] text-slate-400">
            ALL COUNTRIES · ALL PROJECT TYPES · NO DEMONSTRATION DATA IN A REAL WORKSPACE
          </p>
        </div>
      </section>

      {/* ---------- Divisions ---------- */}
      <section id="divisions" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-16">
        <p className="font-mono text-xs tracking-[0.2em] text-[var(--accent)]">SEVEN DIVISIONS</p>
        <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">What each division does today — and what's next</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
          Launch pages usually blur this line. We won't: everything under “working today” runs on real
          project data in the workspace right now, and the rest is honestly on the roadmap.
        </p>
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <ol className="divide-y divide-[var(--border)] self-start border-y border-[var(--border)]">
            {DIVISIONS.map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => setDivision(d)} aria-pressed={division.id === d.id}
                  className={`flex min-h-14 w-full items-center gap-4 px-3 py-3 text-left transition-colors ${division.id === d.id ? "bg-[#0c1a2e] text-white" : "hover:bg-[var(--surface)]"}`}>
                  <span className={`font-mono text-sm ${division.id === d.id ? "text-[#2fb6d9]" : "text-[var(--accent)]"}`}>{d.code}</span>
                  <span className="text-lg font-semibold tracking-tight">{d.name}</span>
                  <span className={`ml-auto hidden max-w-44 text-right text-xs leading-snug sm:block ${division.id === d.id ? "text-slate-300" : "text-[var(--dim)]"}`}>{d.tagline}</span>
                </button>
              </li>
            ))}
          </ol>
          <div>
            <p className="font-mono text-xs text-[var(--accent)]">ARCHSPHERE {division.name.toUpperCase()} · {division.code}/07</p>
            <h3 className="mt-2 text-2xl font-bold tracking-tight">{division.tagline}</h3>
            <p className="mt-3 max-w-xl leading-relaxed text-[var(--dim)]">{division.blurb}</p>
            <p className="mt-6 font-mono text-[11px] font-bold tracking-wide text-emerald-700 dark:text-emerald-300">● WORKING TODAY</p>
            <ul className="mt-2.5 space-y-2.5">
              {status.today.map((f) => (
                <li key={f} className="flex gap-3 text-sm leading-relaxed">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rotate-45 bg-[#e8a13a]" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-6 rounded-xl border border-dashed border-[var(--border)] px-4 py-3.5">
              <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">ON THE ROADMAP</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{status.next}. Early-access practices help set this order.</p>
            </div>
            <p className="mt-5 font-mono text-xs text-[var(--dim)]">
              OWNS STAGES {division.stages.map((s) => STAGES[s]!.name.toUpperCase()).join(" · ")}
            </p>
          </div>
        </div>
      </section>

      {/* ---------- Lifecycle ---------- */}
      <section id="lifecycle" className="blueprint-grid scroll-mt-16 text-white">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Land to maintenance, one line</h2>
            <p className="font-mono text-xs text-[#2fb6d9]">DWG A-001 · LIFECYCLE</p>
          </div>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300">
            Most tools cover one stage and hand you a file. ARCHSPHERE carries the same project through
            all fourteen, and the dashboard always knows where each project stands. Tap a stage:
          </p>
          <ol className="relative mt-10 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-7">
            {STAGES.map((s, i) => (
              <li key={s.name}>
                <button type="button" onClick={() => setStage(i)} aria-pressed={stage === i} className="group min-h-11 w-full text-left">
                  <span className={`block h-[15px] w-[15px] rotate-45 border-2 transition-colors ${stage === i ? "border-[#e8a13a] bg-[#e8a13a]" : "border-[#2fb6d9] bg-[#0c1a2e] group-hover:bg-[#2fb6d9]/40"}`} />
                  <span className="mt-2 block font-mono text-[11px] text-slate-400">{String(i + 1).padStart(2, "0")}</span>
                  <span className={`block text-sm font-semibold ${stage === i ? "text-[#e8a13a]" : "text-white"}`}>{s.name}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="mt-8 border border-[#2fb6d9]/30 bg-white/[0.04] px-5 py-4">
            <p className="font-mono text-xs text-[#2fb6d9]">
              STAGE {String(stage + 1).padStart(2, "0")} / 14 · {DIVISIONS.filter((d) => d.stages.includes(stage)).map((d) => d.name.toUpperCase()).join(" + ") || "INTELLIGENCE"}
            </p>
            <p className="mt-1 text-lg font-semibold">
              {STAGES[stage]!.name} <span className="font-normal text-slate-300">— {STAGES[stage]!.what.toLowerCase()}.</span>
            </p>
          </div>
        </div>
      </section>

      {/* ---------- Intelligence Graph ---------- */}
      <section id="intelligence-graph" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-16">
        <p className="font-mono text-xs tracking-[0.2em] text-[var(--accent)]">THE DEEP IDEA</p>
        <h2 className="mt-2 max-w-2xl text-2xl font-bold tracking-tight sm:text-3xl">
          A wall isn't lines. It's information, connected to everything it touches.
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
          The Building Intelligence Graph is where ARCHSPHERE is heading: every component carrying its
          dimensions, material, cost, performance and relationships, so a change flags what else it
          affects. The plan-to-takeoff-to-BOQ chain you just tried is the first working piece of it.
          It proposes updates — it never silently alters approved professional work.
        </p>
        <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Building components">
          {COMPONENTS.map((c) => (
            <button key={c.id} type="button" onClick={() => setComponent(c)} aria-pressed={component.id === c.id}
              className={`min-h-11 rounded-full border px-4 font-mono text-xs ${component.id === c.id ? "border-[#e8a13a] bg-[#e8a13a] font-semibold text-[#2a1a02]" : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]"}`}>
              {c.name}
            </button>
          ))}
        </div>
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--border)] bg-[#0c1a2e] p-5 text-white">
            <p className="text-lg font-semibold">{component.name}</p>
            <p className="font-mono text-xs text-slate-400">{component.kind}</p>
            <dl className="mt-4 divide-y divide-white/10">
              {component.props.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2 text-sm">
                  <dt className="text-slate-400">{k}</dt>
                  <dd className="text-right font-mono text-[13px] text-[#aee6f5]">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="rounded-xl border border-[#e8a13a]/50 bg-[#e8a13a]/[0.07] p-5">
            <p className="font-mono text-xs tracking-[0.15em] text-[#8a5a06] dark:text-[#e8a13a]">IF YOU CHANGE IT, ARCHSPHERE CHECKS</p>
            <ul className="mt-4 space-y-2.5">
              {component.effects.map((e) => (
                <li key={e} className="flex gap-3 text-sm">
                  <span className="font-mono text-[#c47f16] dark:text-[#e8a13a]" aria-hidden>→</span>
                  {e}
                </li>
              ))}
            </ul>
            <p className="mt-5 text-xs leading-relaxed text-[var(--dim)]">
              Concept shown with example values. In a live project these properties come from your
              model, your BOQ and your suppliers.
            </p>
          </div>
        </div>
      </section>

      {/* ---------- Country-aware + twin ---------- */}
      <section className="border-y border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 lg:grid-cols-2">
          <div>
            <p className="font-mono text-xs tracking-[0.2em] text-[var(--accent)]">GLOBAL BUILDING INTELLIGENCE</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Every country. Every project type. Its own context.</h2>
            <p className="mt-4 leading-relaxed text-[var(--dim)]">
              ARCHSPHERE is global by design: choose any country and jurisdiction, and the project
              carries its currency, units, coordinates/timezone, real weather and typical climate,
              regulatory context and professional approval route. Totals never mix currencies,
              materials and rates come from local quotations, and no code, approval or compliance
              claim is invented — verified local context is recorded by you.
            </p>
            <p className="mt-4 leading-relaxed text-[var(--dim)]">
              It also won't ask professionals to abandon their tools. Data exchange with Revit, AutoCAD,
              Archicad, SketchUp, Rhino, IFC and GIS platforms is on the roadmap, subject to APIs and
              licensing like every honest integration.
            </p>
            <div className="mt-6 flex flex-wrap gap-2 font-mono text-xs">
              {["249 countries & territories", "USD · EUR · GBP · AED · JPY · BRL · NGN + all ISO currencies", "Metric or imperial", "Houses · towers · bridges · roads · hospitals · infrastructure", "Real weather & climate by coordinates"].map((c) => (
                <span key={c} className="rounded-full border border-[var(--border)] px-3 py-1.5">{c}</span>
              ))}
            </div>
          </div>
          <figure>
            <img src={twinImg} srcSet={`${twin640} 640w, ${twinImg} 1024w, ${twin1600} 1600w`} sizes="(max-width: 1024px) 100vw, 50vw" loading="lazy"
              alt="A finished building at dusk beside its translucent cyan digital twin showing structure and services"
              className="w-full rounded-xl border border-[var(--border)] object-cover" />
            <figcaption className="mt-2 font-mono text-xs text-[var(--dim)]">
              07 TWIN — THE RECORD KEEPS WORKING AFTER HANDOVER · ILLUSTRATION
            </figcaption>
          </figure>
        </div>
      </section>

      {/* ---------- Audiences ---------- */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Built for the people who build</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
          Not every internet user — the professionals and organisations who plan, design, calculate,
          finance, supply, construct and maintain physical structures.
        </p>
        <div className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {AUDIENCES.map((a, i) => (
            <div key={a.who} className="border-t-2 border-[#0c1a2e] pt-3 dark:border-[#2fb6d9]">
              <p className="font-mono text-[11px] text-[var(--accent)]">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mt-1 font-semibold tracking-tight">{a.who}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">{a.does}</p>
            </div>
          ))}
        </div>
      </section>

      <PricingSection user={user} onEnter={onEnter} onAuth={onAuth} onRequest={request} />

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="mx-auto max-w-4xl scroll-mt-16 px-5 py-16">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Questions, answered straight</h2>
        <div className="mt-8 divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {FAQS.map(([q, a], i) => (
            <div key={q}>
              <button type="button" onClick={() => setOpenFaq(openFaq === i ? -1 : i)} aria-expanded={openFaq === i}
                className="flex min-h-14 w-full items-center gap-4 py-4 text-left">
                <span className="font-mono text-xs text-[var(--accent)]">{String(i + 1).padStart(2, "0")}</span>
                <span className="flex-1 font-semibold tracking-tight">{q}</span>
                <span className="font-mono text-lg text-[var(--accent)]" aria-hidden>{openFaq === i ? "−" : "+"}</span>
              </button>
              {openFaq === i && <p className="max-w-3xl pb-5 pl-9 text-sm leading-relaxed text-[var(--dim)]">{a}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Request form ---------- */}
      <section id="request" className="scroll-mt-16 border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <p className="font-mono text-xs tracking-[0.2em] text-[var(--accent)]">GET IN EARLY</p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Bring one real project. We'll bring the platform.</h2>
            <p className="mt-4 leading-relaxed text-[var(--dim)]">
              You don't need permission to start — sign up above and your workspace opens now.
              This form is for the conversations around it: a guided walkthrough, enterprise or regional pricing,
              or anything else. It works best with a live project in mind — a plot you're
              evaluating, a tower or bridge in design, a hospital or road already on site — anywhere in the world.
            </p>
            <ol className="mt-7 space-y-4">
              {[
                ["You send this form", "Two minutes, no card, no obligation."],
                ["We reply personally", "Your role, country and team shape how we onboard you."],
                ["Your first project goes in", "Site first, then the model — quantities, checks and costs start computing from there."],
              ].map(([t, b], i) => (
                <li key={t} className="flex gap-4">
                  <span className="flex h-8 w-8 shrink-0 rotate-45 items-center justify-center border border-[var(--accent)]">
                    <span className="-rotate-45 font-mono text-xs font-bold text-[var(--accent)]">{i + 1}</span>
                  </span>
                  <span>
                    <span className="block font-semibold">{t}</span>
                    <span className="block text-sm text-[var(--dim)]">{b}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <RequestForm kind={kind} setKind={setKind} context={context} />
        </div>
      </section>

      <PublicFooter onNav={goTo} onLegal={setLegal} onRequest={request} onEnter={onEnter} isOwner={isOwner} onAuth={onAuth} user={user} onSignOut={onSignOut} />
    </div>
  );
}

function PricingSection({ user, onEnter, onAuth, onRequest }: {
  user: AppUser | null; onEnter: () => void;
  onAuth: (mode: "signup" | "signin") => void;
  onRequest: (kind: RequestKind, ctx?: string) => void;
}) {
  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
  const groups: ["individual" | "company" | "supplier", string, string][] = [
    ["individual", "Individual subscriptions", "For students and independent professionals. Explorer is free and genuinely useful; paid plans add projects, storage, divisions and AI allowance."],
    ["company", "Company & teamwork subscriptions", "Dedicated company workspaces with paid internal seats. External clients, consultants, suppliers and reviewers can be invited to a specific project with restricted permissions, without full workspace access."],
    ["supplier", "Supplier & marketplace listings", "For suppliers, manufacturers, contractors and service providers in Connect. Featured placements are always labelled and never misrepresent quality, reliability or relevance."],
  ];
  return (
    <section id="access" className="blueprint-grid scroll-mt-16 text-white">
      <div className="mx-auto max-w-6xl px-5 py-16">
        <p className="font-mono text-xs tracking-[0.2em] text-[#2fb6d9]">ACCESS & PRICING · PROPOSED LAUNCH PRICES</p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Six revenue streams. One transparent price list.</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Individual, company and supplier subscriptions; marketplace commissions; AI/rendering credits;
              and enterprise services. Prices below are proposed Nigerian launch prices in NGN and must be
              validated against operating costs, customer demand and actual capabilities at launch.
              Annual subscriptions paid upfront save <strong className="text-white">15%</strong> — shown before payment.
              Credits, commissions and separately billed services are not included in that discount.
              Choosing a paid plan issues an invoice showing the exact amount first. Pay by Paystack
              (primary for NGN) or Flutterwave checkout once connected — the plan activates only after
              the provider verifies payment. No card is ever charged by a pretend checkout.
            </p>
          </div>
          <div className="flex rounded-lg border border-white/25 p-1" role="group" aria-label="Billing cycle">
            {(["monthly", "annual"] as const).map((c) => (
              <button key={c} type="button" aria-pressed={cycle === c} onClick={() => setCycle(c)}
                className={`min-h-11 rounded-md px-4 font-semibold capitalize ${cycle === c ? "bg-[#2fb6d9] text-[#06222e]" : "text-white hover:bg-white/10"}`}>
                {c}{c === "annual" ? " −15%" : ""}
              </button>
            ))}
          </div>
        </div>

        {groups.map(([category, title, intro]) => (
          <div key={category} className="mt-12">
            <h3 className="text-xl font-bold tracking-tight">{title}</h3>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-400">{intro}</p>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {PLANS.filter((plan) => plan.category === category).map((plan) => {
                const amount = planAmount(plan, cycle, plan.minSeats);
                const featured = ["professional", "team", "supplier_professional"].includes(plan.key);
                return (
                  <article key={plan.key} className={`flex flex-col rounded-xl border p-6 ${featured ? "border-[#e8a13a] bg-[#e8a13a]/[0.08]" : "border-white/15 bg-white/[0.04]"}`}>
                    <h4 className="text-xl font-bold tracking-tight">{plan.name}</h4>
                    <p className="mt-1 min-h-10 text-sm leading-snug text-slate-300">{plan.audience}</p>
                    {plan.monthlyPrice == null ? (
                      <p className="mt-4 text-2xl font-extrabold">Custom quotation</p>
                    ) : (
                      <>
                        <p className="mt-4 text-3xl font-extrabold tracking-tight">{ngn(amount)}</p>
                        <p className="mt-1 text-sm text-slate-400">
                          {plan.monthlyPrice === 0 ? "Free" : cycle === "annual"
                            ? `per year${plan.perSeat ? ` at the ${plan.minSeats}-seat minimum` : ""} · normally ${ngn(plan.monthlyPrice * (plan.perSeat ? plan.minSeats : 1) * 12)}`
                            : `per month${plan.perSeat ? ` at the ${plan.minSeats}-seat minimum` : ""}`}
                        </p>
                        {plan.perSeat && plan.monthlyPrice > 0 && (
                          <p className="mt-1 font-mono text-xs text-[#aee6f5]">
                            {ngn(plan.monthlyPrice)} / paid seat / month · minimum {plan.minSeats} seats
                          </p>
                        )}
                      </>
                    )}
                    <ul className="mt-4 flex-1 space-y-2.5">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex gap-2.5 text-sm leading-relaxed text-slate-200">
                          <span className="text-[#2fb6d9]" aria-hidden>✓</span>{feature}
                        </li>
                      ))}
                    </ul>
                    <button type="button"
                      onClick={() => plan.key === "enterprise" ? onRequest("pricing", "Enterprise plan — custom quotation") : user ? onEnter() : onAuth("signup")}
                      className={`mt-6 min-h-12 rounded-lg font-semibold ${featured ? "bg-[#e8a13a] text-[#2a1a02] hover:bg-[#f2b355]" : "border border-white/35 text-white hover:bg-white/10"}`}>
                      {plan.key === "enterprise" ? "Request enterprise quotation" : user ? "Open Billing in my workspace" : plan.monthlyPrice === 0 ? "Start free" : "Sign up and choose in Billing"}
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        ))}

        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          <article className="rounded-xl border border-white/15 bg-white/[0.04] p-6">
            <h3 className="font-bold tracking-tight">Team seat examples</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-300">
              <li>Professional Team: 5 seats ₦60,000/mo · 10 ₦120,000 · 15 ₦180,000 · 20 ₦240,000</li>
              <li>Business minimum: 10 seats × ₦25,000 = ₦250,000/mo</li>
              <li>Annual minimums after 15%: Team ₦612,000 · Business ₦2,550,000</li>
              <li>Internal employees use paid seats; external project collaborators are restricted by invitation.</li>
            </ul>
          </article>
          <article className="rounded-xl border border-white/15 bg-white/[0.04] p-6">
            <h3 className="font-bold tracking-tight">Marketplace commissions</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-300">
              {COMMISSIONS.map((c) => <li key={c.key}>{c.label}: <strong className="text-white">{c.min}–{c.max}%</strong></li>)}
              <li>Quotation requests and ordinary enquiries remain free.</li>
              <li>Each transaction discloses payer, calculation, delivery inclusion, tax, completed-transaction definition, cancellations, refunds and disputes. No unjustified double-charging.</li>
            </ul>
          </article>
          <article className="rounded-xl border border-white/15 bg-white/[0.04] p-6">
            <h3 className="font-bold tracking-tight">AI & resource credits</h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Paid plans include defined monthly AI allowances; higher plans include more. Additional AI,
              rendering, large-model, document-processing and cloud-computation credits can be requested
              when needed. Usage, remaining allowance and cost are shown before a charge. Normal viewing,
              collaboration and navigation do not constantly consume credits, and unlimited AI/rendering
              is not promised.
            </p>
          </article>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <article className="rounded-xl border border-white/15 bg-white/[0.04] p-6">
            <h3 className="font-bold tracking-tight">Regional pricing</h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Nigeria is the initial priced market. Ghana and other African markets, the UK/Europe,
              the US/Canada and later markets will receive regional prices in local currencies — including
              GHS, GBP, EUR and USD — based on purchasing power, professional software markets, taxation
              and payment arrangements. Until a regional price is published, billing remains NGN rather
              than inventing a conversion. Agreed amounts do not change because of short-term exchange-rate
              movements, and prices are reviewed periodically for inflation, infrastructure, AI/cloud,
              payment and support costs.
            </p>
          </article>
          <article className="rounded-xl border border-dashed border-[#e8a13a]/60 bg-[#e8a13a]/[0.05] p-6">
            <p className="font-mono text-[10px] font-bold tracking-[0.16em] text-[#e8a13a]">ILLUSTRATIVE ONLY — HYPOTHETICAL, NOT A FORECAST</p>
            <h3 className="mt-1 font-bold tracking-tight">What the model could look like at scale</h3>
            <ul className="mt-3 space-y-1.5 text-sm text-slate-300">
              {ILLUSTRATIVE.map((row) => (
                <li key={row.label} className="flex justify-between gap-3"><span>{row.label}</span><span className="font-mono">{ngn(row.monthly)}/mo</span></li>
              ))}
              <li className="flex justify-between gap-3 border-t border-white/15 pt-2 font-bold text-white">
                <span>Total illustrative recurring revenue</span><span className="font-mono">₦7,350,000/mo · ₦88,200,000 annualised</span>
              </li>
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Excludes free and student users, enterprise, commissions, credits and custom services.
              Actual revenue depends on acquisition, retention, annual discounts, payment success,
              operating costs, taxes and active paying customers. This is not guaranteed income.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}


/* ---------------- Chrome ---------------- */

function PublicHeader({ onNav, onAuth, user, onEnter, menu, setMenu }: {
  onNav: (id: string) => void;
  onAuth: (mode: "signup" | "signin") => void;
  user: AppUser | null; onEnter: () => void;
  menu: boolean; setMenu: (v: boolean) => void;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0c1a2e]/97 pt-safe text-white backdrop-blur">
      <div className="mx-auto flex min-w-0 max-w-6xl items-center gap-2 px-3 py-3 sm:gap-3 sm:px-5">
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="flex min-h-11 min-w-0 items-center gap-2 sm:gap-2.5" aria-label="ARCHSPHERE — back to top">
          <Mark />
          <span className="min-w-0 text-left">
            <span className="block truncate font-mono text-[12px] font-semibold leading-none tracking-[0.14em] sm:text-sm sm:tracking-[0.18em]">ARCHSPHERE</span>
            <span className="mt-1 hidden font-mono text-[9px] leading-none tracking-[0.24em] text-slate-400 min-[400px]:block">ARCHITECTURE SPHERE</span>
          </span>
        </button>
        <nav className="ml-auto hidden items-center gap-0.5 lg:flex" aria-label="Launch page">
          {NAV.map(([id, label]) => (
            <button key={id} type="button" onClick={() => onNav(id)}
              className="min-h-11 rounded-lg px-3 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white">
              {label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5 lg:ml-3">
          {user ? (
            <button type="button" onClick={onEnter}
              className="min-h-11 rounded-lg bg-[#2fb6d9] px-4 text-sm font-semibold text-[#06222e] hover:bg-[#4cc6e6]">
              My workspace
            </button>
          ) : (
            <>
              <button type="button" onClick={() => onAuth("signin")}
                className="min-h-11 whitespace-nowrap rounded-lg px-2 text-sm font-semibold text-slate-200 hover:bg-white/10 sm:px-3">
                Sign in
              </button>
              <button type="button" onClick={() => onAuth("signup")}
                className="min-h-11 whitespace-nowrap rounded-lg bg-[#2fb6d9] px-2.5 text-sm font-semibold text-[#06222e] hover:bg-[#4cc6e6] sm:px-4">
                Sign up
              </button>
            </>
          )}
          <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Menu"
            className="min-h-11 min-w-11 rounded-lg px-2 text-lg text-slate-200 hover:bg-white/10 lg:hidden">
            {menu ? "✕" : "☰"}
          </button>
        </div>
      </div>
      {menu && (
        <nav className="border-t border-white/10 px-4 pb-4 pt-2 lg:hidden" aria-label="Launch page menu">
          {NAV.map(([id, label]) => (
            <button key={id} type="button" onClick={() => { setMenu(false); onNav(id); }}
              className="block min-h-12 w-full rounded-lg px-3 text-left font-medium text-slate-200 hover:bg-white/10">
              {label}
            </button>
          ))}
          {user ? (
            <button type="button" onClick={() => { setMenu(false); onEnter(); }}
              className="mt-2 min-h-12 w-full rounded-lg bg-[#2fb6d9] font-semibold text-[#06222e]">
              Open my workspace
            </button>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { setMenu(false); onAuth("signin"); }}
                className="min-h-12 rounded-lg border border-white/25 font-semibold text-white">
                Sign in
              </button>
              <button type="button" onClick={() => { setMenu(false); onAuth("signup"); }}
                className="min-h-12 rounded-lg bg-[#2fb6d9] font-semibold text-[#06222e]">
                Sign up free
              </button>
            </div>
          )}
        </nav>
      )}
    </header>
  );
}

function PublicFooter({ onNav, onLegal, onRequest, onEnter, isOwner, onAuth, user, onSignOut }: {
  onNav: (id: string) => void;
  onLegal: (v: "privacy" | "terms") => void;
  onRequest: (k: RequestKind, ctx?: string) => void;
  onEnter: () => void;
  isOwner: boolean;
  onAuth: (mode: "signup" | "signin") => void;
  user: AppUser | null;
  onSignOut: () => void;
}) {
  const col = (title: string, children: ReactNode) => (
    <div>
      <p className="font-mono text-[11px] font-bold tracking-wide text-slate-400">{title}</p>
      <div className="mt-3 flex flex-col items-start gap-1">{children}</div>
    </div>
  );
  const link = "min-h-9 text-left text-sm text-slate-300 hover:text-white";
  return (
    <footer className="bg-[#0c1a2e] text-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 sm:grid-cols-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <div className="flex items-center gap-2.5">
            <Mark />
            <span className="font-mono text-sm font-semibold tracking-[0.18em]">ARCHSPHERE</span>
          </div>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-400">
            The AI-powered architecture, engineering and construction platform — land, site, design,
            engineering, cost, procurement, construction and operations in one connected record.
          </p>
          <p className="mt-4 font-mono text-[11px] text-slate-500">07 DIVISIONS · 14 STAGES · 01 PROJECT</p>
        </div>
        {col("PLATFORM", <>
          {NAV.slice(0, 4).map(([id, label]) => (
            <button key={id} type="button" className={link} onClick={() => onNav(id)}>{label}</button>
          ))}
          <button type="button" className={link} onClick={() => onNav("faq")}>FAQ</button>
        </>)}
        {col("GET STARTED", <>
          {user ? (
            <>
              <button type="button" className={link} onClick={onEnter}>Open my workspace</button>
              <button type="button" className={link} onClick={onSignOut}>Sign out ({user.name})</button>
            </>
          ) : (
            <>
              <button type="button" className={link} onClick={() => onAuth("signup")}>Sign up free</button>
              <button type="button" className={link} onClick={() => onAuth("signin")}>Sign in</button>
            </>
          )}
          <button type="button" className={link} onClick={() => onRequest("demo")}>Book a guided walkthrough</button>
          <button type="button" className={link} onClick={() => onRequest("pricing")}>Pricing conversation</button>
          <button type="button" className={link} onClick={() => onRequest("contact")}>Contact us</button>
        </>)}
        {col("THE FINE PRINT, PLAINLY", <>
          <button type="button" className={link} onClick={() => onLegal("privacy")}>Privacy</button>
          <button type="button" className={link} onClick={() => onLegal("terms")}>Terms</button>
          <p className="mt-2 max-w-xs text-xs leading-relaxed text-slate-500">
            AI guidance is not professional approval. Codes, costs and approvals must always be
            verified locally by the responsible professional.
          </p>
          {isOwner && (
            <button type="button" onClick={onEnter} className="mt-3 min-h-9 font-mono text-[11px] text-slate-500 hover:text-[#2fb6d9]">
              YOUR WORKSPACE · OPEN THE DASHBOARD →
            </button>
          )}
        </>)}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-5 py-5 pb-safe font-mono text-[11px] text-slate-500">
          <span>© {new Date().getFullYear()} ARCHSPHERE · ARCHITECTURE SPHERE</span>
          <span>BUILT FOR THE PEOPLE WHO BUILD</span>
        </div>
      </div>
    </footer>
  );
}

/* ---------------- Request form ---------------- */

const KIND_LABELS: [RequestKind, string][] = [
  ["early_access", "Early access"],
  ["demo", "Guided walkthrough"],
  ["pricing", "Pricing"],
  ["contact", "Message"],
];

function RequestForm({ kind, setKind, context }: {
  kind: RequestKind; setKind: (k: RequestKind) => void; context: string;
}) {
  const [form, setForm] = useState({ name: "", email: "", role: "", organisation: "", country: "", teamSize: "", message: "" });
  const [interests, setInterests] = useState<Set<string>>(new Set());
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | { already: boolean }>(null);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = useMutation({
    mutationFn: () => api.submitAccessRequest({
      kind, ...form, name: form.name.trim(), email: form.email.trim(),
      interests: [...interests],
      message: [context ? `Route: ${context}` : "", form.message.trim()].filter(Boolean).join("\n\n"),
      consent: true,
    }),
    onSuccess: (r) => setDone({ already: r.alreadyRequested }),
    onError: (e) => setError(e instanceof Error ? e.message : "Couldn't send that. Please try again."),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setError("Tell us your name first."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { setError("That email doesn't look complete — it's where the reply goes."); return; }
    if (!consent) { setError("Tick the consent box so we can reply to you."); return; }
    setError("");
    submit.mutate();
  };

  if (done) {
    return (
      <div className="self-start rounded-xl border border-emerald-500/50 bg-emerald-500/[0.07] p-6 sm:p-8" role="status">
        <p className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">REQUEST RECORDED ✓</p>
        <h3 className="mt-2 text-2xl font-bold tracking-tight">
          {done.already ? "You're already on the list." : `You're in the queue, ${form.name.trim().split(" ")[0]}.`}
        </h3>
        <p className="mt-3 leading-relaxed text-[var(--dim)]">
          {done.already
            ? "We already have a request like this for your email, so we didn't duplicate it. A person will reply to the first one."
            : `Your ${KIND_LABELS.find(([k]) => k === kind)?.[1].toLowerCase()} request is recorded with your role, country and the divisions you care about. Expect a personal reply at ${form.email.trim()}, not a drip campaign.`}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={() => goTo("access")}
            className="min-h-12 rounded-lg bg-[#0c1a2e] px-5 font-semibold text-white dark:bg-[#2fb6d9] dark:text-[#06222e]">
            See plans & pricing meanwhile
          </button>
          <button type="button" onClick={() => { setDone(null); setForm({ ...form, message: "" }); }}
            className="min-h-12 rounded-lg border border-[var(--border)] px-5 font-semibold">
            Send something else
          </button>
        </div>
      </div>
    );
  }

  const input = "w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3.5 py-3 text-base outline-none focus:border-[var(--accent)]";
  const label = "block text-xs font-semibold uppercase tracking-wide text-[var(--dim)]";

  return (
    <form onSubmit={onSubmit} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-5 sm:p-7" noValidate>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="What are you asking for?">
        {KIND_LABELS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${kind === k ? "border-[#0c1a2e] bg-[#0c1a2e] text-white dark:border-[#2fb6d9] dark:bg-[#2fb6d9] dark:text-[#06222e]" : "border-[var(--border)] hover:border-[var(--accent)]"}`}>
            {l}
          </button>
        ))}
      </div>
      {context && <p className="mt-3 font-mono text-[11px] text-[var(--accent)]">ROUTE · {context.toUpperCase()}</p>}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={label}>Your name *</span>
          <input value={form.name} onChange={set("name")} placeholder="Your full name" autoComplete="name" className={`${input} mt-1.5`} {...FIELDS.submitAccessRequest.name} />
        </label>
        <label className="block">
          <span className={label}>Work email *</span>
          <input type="email" value={form.email} onChange={set("email")} placeholder="you@practice.com" autoComplete="email" className={`${input} mt-1.5`} {...FIELDS.submitAccessRequest.email} />
        </label>
        <label className="block">
          <span className={label}>Your role</span>
          <select value={form.role} onChange={set("role")} className={`${input} mt-1.5 min-h-12`}>
            <option value="">Choose…</option>
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={label}>Practice / organisation</span>
          <input value={form.organisation} onChange={set("organisation")} placeholder="Studio, firm or company" autoComplete="organization" className={`${input} mt-1.5`} {...FIELDS.submitAccessRequest.organisation} />
        </label>
        <label className="block">
          <span className={label}>Country you build in</span>
          <input value={form.country} onChange={set("country")} placeholder="Your country" autoComplete="country-name" className={`${input} mt-1.5`} {...FIELDS.submitAccessRequest.country} />
        </label>
        <label className="block">
          <span className={label}>Team size</span>
          <select value={form.teamSize} onChange={set("teamSize")} className={`${input} mt-1.5 min-h-12`}>
            <option value="">Choose…</option>
            {["Just me", "2–5", "6–20", "21–50", "50+"].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      </div>

      <fieldset className="mt-5">
        <legend className={label}>Divisions you care about most</legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {DIVISIONS.map((d) => {
            const on = interests.has(d.name);
            return (
              <button key={d.id} type="button" aria-pressed={on}
                onClick={() => setInterests((p) => { const n = new Set(p); if (on) n.delete(d.name); else n.add(d.name); return n; })}
                className={`min-h-10 rounded-full border px-3.5 text-sm font-medium ${on ? "border-[#e8a13a] bg-[#e8a13a]/20" : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--accent)]"}`}>
                {d.code} {d.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="mt-5 block">
        <span className={label}>{kind === "contact" ? "Your message" : "The project you'd bring first (optional)"}</span>
        <textarea value={form.message} onChange={set("message")} rows={3}
          placeholder={kind === "contact" ? "Ask us anything…" : "A skyscraper, bridge, hospital, road or home — where it is and what stage it is at…"}
          className={`${input} mt-1.5`} {...FIELDS.submitAccessRequest.message} />
      </label>

      <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-[var(--dim)]">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#0e7ea3]" />
        <span>ARCHSPHERE can reply to this request by email. No list-selling, no drip campaign — see Privacy in the footer.</span>
      </label>

      {error && <p role="alert" className="mt-3 rounded-lg bg-red-500/10 px-3.5 py-2.5 text-sm font-medium text-red-700 dark:text-red-300">{error}</p>}

      <button type="submit" disabled={submit.isPending}
        className="mt-5 min-h-13 w-full rounded-lg bg-[#e8a13a] py-3.5 font-semibold text-[#2a1a02] hover:bg-[#f2b355] disabled:opacity-60">
        {submit.isPending ? "Sending…" : kind === "demo" ? "Book my guided walkthrough" : kind === "pricing" ? "Start the pricing conversation" : kind === "contact" ? "Send message" : "Request early access"}
      </button>
      <p className="mt-3 text-center font-mono text-[11px] text-[var(--dim)]">A PERSON READS EVERY REQUEST</p>
    </form>
  );
}

/* ---------------- Legal ---------------- */

const LEGAL: Record<"privacy" | "terms", { title: string; intro: string; sections: [string, string][] }> = {
  privacy: {
    title: "Privacy, in plain language",
    intro: "ARCHSPHERE holds construction and infrastructure projects, which are commercially sensitive by nature. This page says what the platform collects, why, and what it will never do with it. It's written for the early-access period and will be replaced by a lawyer-reviewed policy before general availability.",
    sections: [
      ["What the launch page collects", "Only what you type into the request form: your name, email, role, organisation, country, team size, the divisions you picked and your message. That record exists so a person can reply to you. It isn't sold, rented or added to a marketing list."],
      ["What the workspace holds", "The projects you create — sites, models, checks, bills of quantities, programmes, orders, documents, teams and assets — plus your directory of firms and suppliers. That data is yours. It powers your dashboard and briefs, and nothing else."],
      ["How AI uses your data", "Intelligence briefs are generated from the facts stored in your own workspace, for you. Your projects aren't used to price someone else's BOQ, populate a shared marketplace or train public models."],
      ["What we never do", "We don't invent your data, mix your projects with another practice's, publish your quotations, or present generated guidance as professional approval. Concept illustrations on this page are labelled and are not customer projects."],
      ["Your control", "You can ask for your request record or workspace data to be exported or deleted at any time through the contact form. Deleting a project in the workspace deletes everything recorded under it."],
      ["Security, honestly", "Early access runs with personal onboarding while account separation, permissions and audit trails are hardened for general availability. If a project is too sensitive for that stage, tell us — we'd rather say so than oversell."],
    ],
  },
  terms: {
    title: "Terms of early access",
    intro: "These terms cover early access and the proposed launch commercial model. They are short because they are meant to be read, and will be replaced by a lawyer-reviewed commercial agreement before general availability.",
    sections: [
      ["What ARCHSPHERE is", "Software for planning, designing, engineering, costing, procuring, constructing and operating buildings and infrastructure in any country, with AI assistance across those workflows. It supports professional judgement; it doesn't replace it."],
      ["Professional responsibility stays with professionals", "Automated flags, feasibility appraisals and AI briefs are guidance computed from the data recorded. Building codes, approvals, structural adequacy, costs and safety must be verified locally by the responsible, qualified professional before anyone builds anything."],
      ["Your data is yours", "Projects, documents, directories and quotations you record belong to you. We claim no ownership over them and won't use them beyond running the platform for you."],
      ["Early access means moving software", "Features labelled “on the roadmap” don't exist yet, and working features will change as practices use them. We'll give notice before changes that affect stored data, and exports stay available."],
      ["Fair use", "Don't upload what you don't have the right to share, don't try to reach another practice's data, and don't present conceptual or generated figures to clients as verified costs or approvals."],
      ["Pricing, cancellation and refunds", "Published launch prices are shown before payment, including the 15% annual discount where it applies. A paid plan activates only after payment is confirmed; invoices and receipts are downloadable. You can cancel renewal in Billing and keep access to the end of the paid period. Refund requests are reviewed against the unused period and any separately billed services already delivered; marketplace cancellations, refunds and disputes follow the terms recorded on that transaction. Nobody is billed by surprise."],
      ["Marketplace and documents", "Featured supplier placements are labelled and do not certify quality or reliability. Commission payer, calculation, delivery and tax treatment are disclosed on each transaction. Conceptual and preliminary documents are not construction-ready or professionally approved unless a named authorised professional records that approval."],
    ],
  },
};

function LegalPage({ which, onBack }: { which: "privacy" | "terms"; onBack: () => void }) {
  const doc = LEGAL[which];
  return (
    <main className="mx-auto max-w-3xl px-5 pb-20 pt-10">
      <button type="button" onClick={onBack} className="min-h-11 font-mono text-xs font-semibold text-[var(--accent)]">
        ← BACK TO THE LAUNCH PAGE
      </button>
      <p className="mt-6 font-mono text-xs tracking-[0.2em] text-[var(--accent)]">
        ARCHSPHERE · {which.toUpperCase()} · EARLY ACCESS, {new Date().getFullYear()}
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{doc.title}</h1>
      <p className="mt-4 leading-relaxed text-[var(--dim)]">{doc.intro}</p>
      <div className="mt-10 space-y-8">
        {doc.sections.map(([t, b], i) => (
          <section key={t} className="border-t border-[var(--border)] pt-5">
            <p className="font-mono text-[11px] text-[var(--accent)]">{String(i + 1).padStart(2, "0")}</p>
            <h2 className="mt-1 text-lg font-bold tracking-tight">{t}</h2>
            <p className="mt-2 leading-relaxed text-[var(--dim)]">{b}</p>
          </section>
        ))}
      </div>
    </main>
  );
}
