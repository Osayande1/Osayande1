import { Fragment, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
// VERCEL PORT ONLY: the Hatch Space imports responsive binary image
// variants here. The GitHub snapshot push accepts UTF-8 text only, so the
// port uses the command-centre image as a base64 data URI from
// ./cover-images (1024w) instead of binary files. Single size: no srcSet.
import { commandCentre as heroImg, commandCentre as hero640, commandCentre as hero1600 } from "./cover-images";
import { api } from "./api";
import { DIVISIONS, STAGES } from "./data";
import { COMMISSIONS, PLANS, ngn, planAmount, type PlanInfo } from "./plans";
import { FIELDS } from "./ui";
import { BrandMark } from "./AppIcons";
import { blueWhiteVars } from "./brand";
import type { AppUser } from "./Auth";

/**
 * The public launch page (Phase 3). Separate from the authenticated
 * workspace: no project data, no admin links. It carries the same
 * theme as the app — the stored choice, or the system setting until
 * the visitor chooses — so the preview never flips on entry.
 * Short by design — hero, positioning, the seven divisions, the
 * 14-stage lifecycle, honest capabilities, the exact commercial
 * model, FAQ, a request form that records onto the dashboard, and
 * one closing call to action. Nothing here invents customers,
 * prices or capabilities.
 */

type RequestKind = "early_access" | "demo" | "pricing" | "contact";

const NAV: [string, string][] = [
  ["divisions", "Divisions"],
  ["lifecycle", "Lifecycle"],
  ["capabilities", "What works today"],
  ["access", "Pricing"],
  ["faq", "FAQ"],
];

function goTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

/** One calm line per division: what it does in the workspace today. */
const DIVISION_DOES: Record<string, string> = {
  intelligence: "Eleven specialised agents answer from your own records — facts, assumptions, estimates and cited sources kept apart.",
  site: "Plot, setbacks, constraints, sun and feasibility, with live Open-Meteo weather and climate for the project's coordinates.",
  studio: "A floor-plan model in real metres, generated drawings with title blocks, and a takeoff priced into the BOQ.",
  engineering: "Coordination, clash flags and preliminary calculation sheets with the method shown and a named checker required.",
  build: "Sectioned BOQ, programme, procurement, valuations and cashflow — every rate carrying its source, date and confidence.",
  connect: "Your supplier and professional directory; quotation rounds that end in an order and a real BOQ rate.",
  twin: "Handover into the asset register: warranties, meter readings, maintenance scoring and a replacement forecast.",
};

const WORKING_TODAY = [
  "All seven divisions on one shared project record, for any country and project type",
  "Site: map-centred layers — boundary, setbacks, terrain, access, sun, flood and planning — with live weather, typical climate and feasibility",
  "Studio: 2D floor-plan drafting and 3D modelling around one canvas, with elevations, sections, site plan, layers, dimensions, properties, drawing sheets and revision control",
  "Engineering: structural, civil, electrical, mechanical, HVAC, plumbing, drainage and fire protection — analysis, calculation sheets, validation register and coordination",
  "Space/component model with priced takeoff, BOQ, programme and procurement",
  "Intelligence agents grounded in your records, with stated uncertainty",
  "Supplier directory, quotation rounds, documents, phone field mode, Billing centre",
];

const ON_ROADMAP = [
  "Full CAD/BIM authoring beyond today's drafting and model — DWG import, alignments, photorealistic ray-traced visualisation",
  "Authority-issued GIS feeds and satellite imagery — cadastral boundaries, floodplain, surveyed contours and planning maps from the responsible authority",
  "Certified structural/MEP analysis exchange (SAF/IFC) and MEP solid clash — today's sheets are preliminary, with a named checker",
  "Drawing and document-content interpretation by Intelligence",
  "Live sensor and energy feeds for Twin; payments and accounting integrations",
  "Flutterwave checkout — built, not yet connected (Paystack is connected live; see Pricing)",
];

const FAQS: [string, string][] = [
  ["What is ARCHSPHERE, in one sentence?",
   "One connected platform for the whole life of any project, in any country — houses, towers, bridges, roads, hospitals and infrastructure: place, weather, feasibility, design, engineering, cost, procurement, construction, handover and operations on one record."],
  ["What works today, and what's still being built?",
   "All seven divisions run on real project data today — Site layers and climate, Studio drafting, 3D, sheets and revisions, Engineering disciplines, calculations, validation and coordination. Full CAD/BIM authoring beyond that, authority-issued GIS and satellite feeds, and photorealistic visualisation are roadmap. The “What works today” section above keeps the two apart, and the workspace labels them the same way."],
  ["How does the AI avoid making things up?",
   "Intelligence reads only the facts stored in your workspace, shows its arithmetic, names missing information instead of assuming it, and never invents soil results, approvals, regulation numbers or market prices. Every brief is guidance, not professional approval."],
  ["Is it built for my country — and only for houses?",
   "Neither limit applies. Each project carries its own country, jurisdiction, currency, units, coordinates and approval route, and project types run from homes to skyscrapers, bridges and hospitals, each with its own profile."],
  ["How much does it cost?",
   "Explorer is free. Student ₦2,500/month, Individual Professional ₦15,000/month, Professional Team ₦12,000 per paid seat/month (minimum 5), Business ₦25,000 per paid seat/month (minimum 10), Enterprise custom; supplier listings free, ₦10,000 or ₦30,000/month. Annual billing saves 15%. Billing is in NGN, invoice-first."],
  ["Is my workspace private?",
   "Yes. Every account gets its own workspace, separated on the server. This page loads no workspace data at all."],
];

const ROLES = ["Architect", "Structural / civil engineer", "MEP engineer", "Quantity surveyor", "Project manager", "Contractor", "Developer / property owner", "Supplier / manufacturer", "Student", "Client / investor / government", "Other"];

export function Landing({ onEnter, onAuth, user, onSignOut, theme, onToggleTheme }: {
  onEnter: () => void;
  onAuth: (mode: "signup" | "signin") => void;
  user: AppUser | null;
  onSignOut: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}) {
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
  const start = () => (user || isOwner ? onEnter() : onAuth("signup"));

  if (legal) {
    return (
      <div style={blueWhiteVars(theme)} className="archsphere-theme min-h-screen bg-[var(--bg)] text-[var(--text)]" data-theme={theme}>
        <PublicHeader onNav={(id) => { setLegal(null); setTimeout(() => goTo(id), 50); }} onAuth={onAuth} user={user} isOwner={isOwner} onEnter={onEnter} menu={menu} setMenu={setMenu} theme={theme} onToggleTheme={onToggleTheme} />
        <LegalPage which={legal} onBack={() => setLegal(null)} />
        <PublicFooter onNav={(id) => { setLegal(null); setTimeout(() => goTo(id), 50); }} onLegal={setLegal} onRequest={request} onEnter={onEnter} isOwner={isOwner} onAuth={onAuth} user={user} onSignOut={onSignOut} />
      </div>
    );
  }

  return (
    <div style={blueWhiteVars(theme)} className="archsphere-theme min-h-screen bg-[var(--bg)] text-[var(--text)]" data-theme={theme}>
      <PublicHeader onNav={goTo} onAuth={onAuth} user={user} isOwner={isOwner} onEnter={onEnter} menu={menu} setMenu={setMenu} theme={theme} onToggleTheme={onToggleTheme} />

      {/* ---------- Hero ---------- */}
      <section className="on-dark relative overflow-hidden bg-[#102A56]">
        <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-60" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-6 px-5 pb-12 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8 lg:pb-16">
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-[var(--accent-soft)]">
            PREMIUM ARCHITECTURAL BLUE &amp; WHITE
          </p>
          <h1 className="mt-4 text-4xl font-bold leading-[1.05] tracking-tight text-[var(--text)] sm:text-5xl">
            Design. Engineer. Build. Operate.{" "}
            <span className="text-[var(--accent-soft)]">One ecosystem.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--dim)] sm:text-lg">
            Land, site, design, engineering, cost, procurement, construction and operations —
            for any country and any project type, on one shared record instead of seven
            copies drifting apart in different software.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={start}
              className="min-h-12 rounded-lg bg-[var(--accent)] px-7 py-3 font-semibold text-[var(--on-accent)]">
              {user || isOwner ? "Open my workspace" : "Start building"}
            </button>
            {user || isOwner ? (
              <button type="button" onClick={() => goTo("access")}
                className="min-h-12 rounded-lg border border-[var(--border-strong)] px-7 py-3 font-semibold hover:bg-[var(--surface-2)]">
                See pricing
              </button>
            ) : (
              <button type="button" onClick={() => onAuth("signin")}
                className="min-h-12 rounded-lg border border-[var(--border-strong)] px-7 py-3 font-semibold hover:bg-[var(--surface-2)]">
                Sign in
              </button>
            )}
          </div>
          <p className="mt-4 text-sm text-[var(--dim)]">
            Explorer is free. Your workspace starts clean and private — no demonstration data in it.
          </p>
          <dl className="mt-7 grid max-w-md grid-cols-3 gap-4 border-t border-[var(--border)] pt-5">
            {([["7", "connected divisions"], ["249", "countries & territories"], ["1", "building intelligence graph"]] as [string, string][]).map(([n, label]) => (
              <div key={label}>
                <dt className="sr-only">{label}</dt>
                <dd className="text-2xl font-bold tracking-tight text-[var(--text)]">{n}</dd>
                <dd className="mt-0.5 text-[12px] leading-snug text-[var(--dim)]">{label}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="order-first lg:order-none">
          <figure>
            <img decoding="async" src={heroImg} srcSet={`${hero640} 640w, ${heroImg} 1024w, ${hero1600} 1600w`}
              sizes="(max-width: 1024px) 100vw, 680px" fetchPriority="high"
              alt="Exploded architectural model showing site, structure, services, interiors, facade and landscape as connected layers"
              className="aspect-video w-full rounded-xl border border-[var(--border)] object-cover" />
            <figcaption className="mt-2 font-mono text-[11px] tracking-wide text-[var(--dim)]">Concept illustration — every layer of one project, connected</figcaption>
          </figure>
        </div>
        </div>
      </section>

      {/* ---------- Positioning strip ---------- */}
      <section aria-label="Positioning" className="border-y border-[var(--border)] bg-[var(--surface)]">
        <ul className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-4 px-5 py-6 lg:grid-cols-4">
          {[
            ["All countries", "Jurisdiction, currency, units and approval route travel with the project."],
            ["All project types", "Houses to skyscrapers, bridges, roads, hospitals and infrastructure."],
            ["Weather-aware", "Real forecast and typical climate for the project's coordinates."],
            ["One shared record", "A change in Studio is understood by Engineering, priced by Build, inherited by Twin."],
          ].map(([t, b]) => (
            <li key={t}>
              <p className="font-bold tracking-tight">{t}</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{b}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------- Seven divisions ---------- */}
      <section id="divisions" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Seven divisions, one record</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
          Each division works on the same project, so they cannot quietly disagree.
        </p>
        <ol className="mt-8 divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {DIVISIONS.map((d) => (
            <li key={d.id} className="grid gap-1 py-4 sm:grid-cols-[3rem_minmax(0,14rem)_minmax(0,1fr)] sm:items-baseline sm:gap-4">
              <span className="font-mono text-sm font-semibold text-[var(--accent-soft)]">{d.code}</span>
              <span>
                <span className="block text-lg font-bold tracking-tight">{d.name}</span>
                <span className="block text-sm text-[var(--dim)]">{d.tagline}</span>
              </span>
              <span className="text-sm leading-relaxed text-[var(--dim)]">{DIVISION_DOES[d.id]}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------- Lifecycle ---------- */}
      <section id="lifecycle" className="scroll-mt-20 border-y border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Land to maintenance, one line</h2>
            <p className="font-mono text-xs text-[var(--dim)]">14 Stages</p>
          </div>
          <ol className="mt-8 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-7">
            {STAGES.map((s, i) => (
              <li key={s.name}>
                <span className="block h-[13px] w-[13px] rotate-45 border-2 border-[var(--accent)]" aria-hidden />
                <span className="mt-2 block font-mono text-[11px] text-[var(--dim)]">{String(i + 1).padStart(2, "0")}</span>
                <span className="block text-sm font-semibold">{s.name}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- Honest capabilities ---------- */}
      <section id="capabilities" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">What works today — and what doesn't yet</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
          Launch pages usually blur this line. We won't.
        </p>
        <div className="mt-8 grid gap-8 md:grid-cols-2">
          <div>
            <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--success)]">● Working today</p>
            <ul className="mt-3 space-y-2.5">
              {WORKING_TODAY.map((f) => (
                <li key={f} className="flex gap-3 text-sm leading-relaxed">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rotate-45 bg-[var(--accent)]" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">○ On the roadmap</p>
            <ul className="mt-3 space-y-2.5">
              {ON_ROADMAP.map((f) => (
                <li key={f} className="flex gap-3 text-sm leading-relaxed text-[var(--dim)]">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rotate-45 border border-[var(--border-strong)]" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <PricingSection user={user} isOwner={isOwner} onEnter={onEnter} onAuth={onAuth} onRequest={request} />

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="mx-auto max-w-4xl scroll-mt-20 px-5 py-16">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Questions, answered straight</h2>
        <div className="mt-8 divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {FAQS.map(([q, a], i) => (
            <div key={q}>
              <button type="button" onClick={() => setOpenFaq(openFaq === i ? -1 : i)} aria-expanded={openFaq === i}
                className="flex min-h-14 w-full items-center gap-4 py-4 text-left">
                <span className="flex-1 font-semibold tracking-tight">{q}</span>
                <span className="font-mono text-lg text-[var(--accent-soft)]" aria-hidden>{openFaq === i ? "−" : "+"}</span>
              </button>
              {openFaq === i && <p className="max-w-3xl pb-5 text-sm leading-relaxed text-[var(--dim)]">{a}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* ---------- Request form ---------- */}
      <section id="request" className="scroll-mt-20 border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Talk to us first, if you prefer</h2>
            <p className="mt-4 leading-relaxed text-[var(--dim)]">
              You don't need permission to start — sign up and your workspace opens now.
              This form is for a guided walkthrough, enterprise or regional pricing, or
              anything else. A person reads every request and replies personally.
            </p>
            <button type="button" onClick={() => request("demo")}
              className="mt-6 min-h-11 rounded-lg border border-[var(--border-strong)] px-5 font-semibold hover:bg-[var(--surface-2)]">
              Book a guided walkthrough
            </button>
          </div>
          <RequestForm kind={kind} setKind={setKind} context={context} />
        </div>
      </section>

      {/* ---------- Closing call to action ---------- */}
      <section className="mx-auto max-w-6xl px-5 py-16 text-center">
        <h2 className="mx-auto max-w-2xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
          Bring one real project. We'll bring the platform.
        </h2>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={start}
            className="min-h-12 rounded-lg bg-[var(--accent)] px-7 py-3 font-semibold text-[var(--on-accent)]">
            {user || isOwner ? "Open my workspace" : "Start building"}
          </button>
          {!user && !isOwner && (
            <button type="button" onClick={() => onAuth("signin")}
              className="min-h-12 rounded-lg border border-[var(--border-strong)] px-7 py-3 font-semibold hover:bg-[var(--surface-2)]">
              Sign in
            </button>
          )}
        </div>
      </section>

      <PublicFooter onNav={goTo} onLegal={setLegal} onRequest={request} onEnter={onEnter} isOwner={isOwner} onAuth={onAuth} user={user} onSignOut={onSignOut} />
    </div>
  );
}

/**
 * A genuine product-interface preview: a captured screenshot of the
 * real ARCHSPHERE Home (empty workspace, guided tour) floating over
 * the hero cover imagery. No invented project, figures or interface.
 */

/* ---------------- Pricing: the exact commercial model, compactly ---------------- */

function planIncludes(plan: PlanInfo): string {
  if (plan.key === "enterprise") return "Custom configuration, integrations, onboarding and support";
  const parts = [
    plan.category === "supplier" ? "Connect listing" : plan.projectLimit == null ? "Unlimited projects" : `Up to ${plan.projectLimit} projects`,
    plan.storageMb >= 1024 ? `${Math.round(plan.storageMb / 1024)} GB storage` : `${plan.storageMb} MB storage`,
    plan.aiCreditsMonthly > 0 ? `${plan.aiCreditsMonthly.toLocaleString("en-US")} AI credits/mo${plan.perSeat ? " per seat" : ""}` : null,
  ].filter(Boolean);
  return parts.join(" · ");
}

function PricingSection({ user, isOwner, onEnter, onAuth, onRequest }: {
  user: AppUser | null; isOwner: boolean; onEnter: () => void;
  onAuth: (mode: "signup" | "signin") => void;
  onRequest: (kind: RequestKind, ctx?: string) => void;
}) {
  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
  const groups: ["individual" | "company" | "supplier", string][] = [
    ["individual", "Individual"],
    ["company", "Company & teamwork"],
    ["supplier", "Supplier listings"],
  ];
  return (
    <section id="access" className="scroll-mt-20 border-y border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto max-w-6xl px-5 py-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Pricing</h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              Proposed launch prices in NGN. Annual subscriptions paid upfront save{" "}
              <strong className="text-[var(--text)]">15%</strong>. Choosing a paid plan issues an
              invoice showing the exact amount first — billing is invoice-first, and a plan
              activates only after payment is confirmed. No pretend checkout.
            </p>
          </div>
          <div className="flex rounded-lg border border-[var(--border)] p-1" role="group" aria-label="Billing cycle">
            {(["monthly", "annual"] as const).map((c) => (
              <button key={c} type="button" aria-pressed={cycle === c} onClick={() => setCycle(c)}
                className={`min-h-11 rounded-md px-4 font-semibold capitalize ${cycle === c ? "bg-[var(--accent)] text-[var(--on-accent)]" : "hover:bg-[var(--surface-2)]"}`}>
                {c}{c === "annual" ? " −15%" : ""}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)]">
          <table className="w-full table-fixed text-left">
            <colgroup>
              <col className="w-[42%] md:w-[30%]" />
              <col className="hidden md:table-column md:w-[34%]" />
              <col className="w-[30%] md:w-[20%]" />
              <col className="w-[28%] md:w-[16%]" />
            </colgroup>
            <caption className="sr-only">ARCHSPHERE plans and prices in Nigerian naira</caption>
            <thead>
              <tr className="border-b border-[var(--border)] text-xs font-semibold text-[var(--dim)]">
                <th scope="col" className="px-4 py-3 font-semibold sm:px-5">Plan</th>
                <th scope="col" className="hidden px-4 py-3 font-semibold md:table-cell">Includes</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold sm:px-5">Price (NGN)</th>
                <th scope="col" className="px-4 py-3 sm:px-5"><span className="sr-only">Action</span></th>
              </tr>
            </thead>
            <tbody>
              {groups.map(([category, title]) => (
                <Fragment key={category}>
                  <tr className="bg-[var(--surface-2)]">
                    <th scope="colgroup" colSpan={4} className="px-4 py-2 text-xs font-semibold text-[var(--accent-soft)] sm:px-5">
                      {title}
                    </th>
                  </tr>
                  {PLANS.filter((p) => p.category === category).map((plan) => {
                    const amount = planAmount(plan, cycle, plan.minSeats);
                    return (
                      <tr key={plan.key} className="border-t border-[var(--border)] align-top">
                        <td className="px-3 py-3.5 sm:px-5">
                          <span className="block font-bold tracking-tight">{plan.name}</span>
                          <span className="block text-sm text-[var(--dim)]">{plan.audience}</span>
                          <span className="mt-0.5 block text-xs text-[var(--dim)] md:hidden">{planIncludes(plan)}</span>
                        </td>
                        <td className="hidden px-4 py-3.5 text-sm text-[var(--dim)] md:table-cell">{planIncludes(plan)}</td>
                        <td className="px-3 py-3.5 text-right sm:px-5">
                          {plan.monthlyPrice == null ? (
                            <span className="font-bold">Custom quotation</span>
                          ) : plan.monthlyPrice === 0 ? (
                            <span className="font-bold">Free</span>
                          ) : (
                            <>
                              <span className="block text-lg font-extrabold tracking-tight">{ngn(amount)}</span>
                              <span className="block text-xs text-[var(--dim)]">
                                {cycle === "annual" ? "per year" : "per month"}
                                {plan.perSeat ? ` · ${plan.minSeats}-seat minimum` : ""}
                              </span>
                              {plan.perSeat && (
                                <span className="block font-mono text-[11px] text-[var(--dim)]">
                                  {ngn(plan.monthlyPrice)}/seat/mo
                                </span>
                              )}
                            </>
                          )}
                        </td>
                        <td className="px-3 py-3.5 text-right sm:px-5">
                          <button type="button"
                            onClick={() => plan.key === "enterprise"
                              ? onRequest("pricing", "Enterprise plan — custom quotation")
                              : user || isOwner ? onEnter() : onAuth("signup")}
                            className="min-h-11 rounded-lg border border-[var(--border-strong)] px-2.5 text-sm font-semibold hover:border-[var(--accent)] hover:text-[var(--accent-soft)] sm:px-4">
                            {plan.key === "enterprise" ? "Request quote" : plan.monthlyPrice === 0 ? "Start free" : "Choose"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-6 grid gap-4 text-sm leading-relaxed text-[var(--dim)] md:grid-cols-3">
          <p>
            <strong className="text-[var(--text)]">Marketplace commissions.</strong>{" "}
            {COMMISSIONS.map((c) => `${c.label} ${c.min}–${c.max}%`).join("; ")}.
            Quotation requests and ordinary enquiries are free, and every transaction
            discloses its payer, calculation, delivery and tax treatment.
          </p>
          <p>
            <strong className="text-[var(--text)]">AI & resource credits.</strong>{" "}
            Paid plans include a defined monthly allowance (above). Extra credits are not
            yet priced — requests are recorded and nothing is charged until pricing is
            published. Unlimited AI is not promised.
          </p>
          <p>
            <strong className="text-[var(--text)]">Payment.</strong>{" "}
            Paystack: <strong className="text-[var(--text)]">Connected live</strong> — checkout
            is on in NGN, and a plan activates only after Paystack confirms the payment
            server-to-server. Flutterwave is built but not yet connected. Paid plans are
            invoice-first in NGN; regional prices will be published per market rather than
            converted by guesswork.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Chrome ---------------- */

function PublicHeader({ onNav, onAuth, user, isOwner, onEnter, menu, setMenu, theme, onToggleTheme }: {
  onNav: (id: string) => void;
  onAuth: (mode: "signup" | "signin") => void;
  user: AppUser | null; isOwner: boolean; onEnter: () => void;
  menu: boolean; setMenu: (v: boolean) => void;
  theme: "dark" | "light"; onToggleTheme: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_94%,transparent)] pt-safe backdrop-blur">
      <div className="mx-auto flex min-w-0 max-w-6xl items-center gap-2 px-3 py-2 sm:gap-3 sm:px-5">
        <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="flex shrink-0 items-center" aria-label="ARCHSPHERE — back to top">
          <BrandMark decorative variant="compact" className="w-[128px] min-[440px]:w-[148px] sm:w-[172px]" />
        </button>
        <nav className="ml-auto hidden items-center gap-0.5 lg:flex" aria-label="Launch page">
          {NAV.map(([id, label]) => (
            <button key={id} type="button" onClick={() => onNav(id)}
              className="min-h-11 rounded-lg px-3 text-sm font-medium text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]">
              {label}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5 lg:ml-3">
          <button type="button" onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Theme: dark. Switch to light theme" : "Theme: light. Switch to dark theme"}
            title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="flex min-h-11 min-w-10 items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] px-1.5 text-sm font-semibold hover:border-[var(--accent)] sm:min-w-11 sm:px-2">
            <span aria-hidden>{theme === "dark" ? "☾" : "☀"}</span>
            <span className="hidden sm:inline">{theme === "dark" ? "Dark" : "Light"}</span>
          </button>
          {user || isOwner ? (
            <button type="button" onClick={onEnter}
              className="min-h-11 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]">
              My workspace
            </button>
          ) : (
            <>
              {/* Phone: the complete "Start building" label wins the row;
                  Sign in stays one tap away in the menu and the hero. */}
              <button type="button" onClick={() => onAuth("signin")}
                className="hidden min-h-11 whitespace-nowrap rounded-lg px-2 text-sm font-semibold hover:bg-[var(--surface-2)] min-[440px]:block sm:px-3">
                Sign in
              </button>
              <button type="button" onClick={() => onAuth("signup")}
                className="min-h-11 whitespace-nowrap rounded-lg bg-[var(--accent)] px-3 text-sm font-semibold text-[var(--on-accent)] sm:px-4">
                Start building
              </button>
            </>
          )}
          <button type="button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Menu"
            className="min-h-11 min-w-11 rounded-lg px-2 text-lg hover:bg-[var(--surface-2)] lg:hidden">
            {menu ? "✕" : "☰"}
          </button>
        </div>
      </div>
      {menu && (
        <nav className="border-t border-[var(--border)] px-4 pb-4 pt-2 lg:hidden" aria-label="Launch page menu">
          {NAV.map(([id, label]) => (
            <button key={id} type="button" onClick={() => { setMenu(false); onNav(id); }}
              className="block min-h-12 w-full rounded-lg px-3 text-left font-medium hover:bg-[var(--surface-2)]">
              {label}
            </button>
          ))}
          {user || isOwner ? (
            <button type="button" onClick={() => { setMenu(false); onEnter(); }}
              className="mt-2 min-h-12 w-full rounded-lg bg-[var(--accent)] font-semibold text-[var(--on-accent)]">
              Open my workspace
            </button>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { setMenu(false); onAuth("signin"); }}
                className="min-h-12 rounded-lg border border-[var(--border-strong)] font-semibold">
                Sign in
              </button>
              <button type="button" onClick={() => { setMenu(false); onAuth("signup"); }}
                className="min-h-12 rounded-lg bg-[var(--accent)] font-semibold text-[var(--on-accent)]">
                Start building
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
      <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">{title}</p>
      <div className="mt-3 flex flex-col items-start gap-1">{children}</div>
    </div>
  );
  const link = "min-h-9 text-left text-sm text-[var(--dim)] hover:text-[var(--text)]";
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:grid-cols-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,2fr)_minmax(0,3fr)]">
        <div>
          <BrandMark variant="compact" className="w-[196px] max-w-full" />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-[var(--dim)]">
            The whole life of a building, in one platform — land to maintenance, one record.
          </p>
          <p className="mt-4 font-mono text-[11px] text-[var(--dim)]">07 Divisions · 14 stages · 01 project</p>
        </div>
        {col("Platform", <>
          {NAV.map(([id, label]) => (
            <button key={id} type="button" className={link} onClick={() => onNav(id)}>{label}</button>
          ))}
        </>)}
        {col("Get started", <>
          {user ? (
            <>
              <button type="button" className={link} onClick={onEnter}>Open my workspace</button>
              <button type="button" className={link} onClick={onSignOut}>Sign out ({user.name})</button>
            </>
          ) : isOwner ? (
            <button type="button" className={link} onClick={onEnter}>Open my workspace</button>
          ) : (
            <>
              <button type="button" className={link} onClick={() => onAuth("signup")}>Start building</button>
              <button type="button" className={link} onClick={() => onAuth("signin")}>Sign in</button>
            </>
          )}
          <button type="button" className={link} onClick={() => onRequest("demo")}>Book a guided walkthrough</button>
          <button type="button" className={link} onClick={() => onRequest("pricing")}>Pricing conversation</button>
          <button type="button" className={link} onClick={() => onRequest("contact")}>Contact us</button>
        </>)}
        {col("The fine print, plainly", <>
          <button type="button" className={link} onClick={() => onLegal("privacy")}>Privacy</button>
          <button type="button" className={link} onClick={() => onLegal("terms")}>Terms</button>
          <p className="mt-2 max-w-xs text-[13px] leading-relaxed text-[var(--dim)]">
            AI guidance is not professional approval. Codes, costs and approvals must always be
            verified locally by the responsible professional.
          </p>
        </>)}
      </div>
      <div className="border-t border-[var(--border)]">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-5 py-5 pb-safe font-mono text-[11px] text-[var(--dim)]">
          <span>© {new Date().getFullYear()} ARCHSPHERE · ARCHITECTURE SPHERE</span>
          <span>Built for the people who build</span>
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
      <div className="self-start rounded-xl border border-[color-mix(in_srgb,var(--success)_50%,transparent)] bg-[color-mix(in_srgb,var(--success)_7%,transparent)] p-6 sm:p-8" role="status">
        <p className="font-mono text-xs font-bold text-[var(--success)]">Request recorded ✓</p>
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
            className="min-h-12 rounded-lg bg-[var(--accent)] px-5 font-semibold text-[var(--on-accent)]">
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
  const label = "block text-[13px] font-semibold text-[var(--dim)]";

  return (
    <form onSubmit={onSubmit} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-5 sm:p-7" noValidate>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="What are you asking for?">
        {KIND_LABELS.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${kind === k ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] hover:border-[var(--accent)]"}`}>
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
                className={`min-h-10 rounded-full border px-3.5 text-sm font-medium ${on ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)]" : "border-[var(--border)] text-[var(--dim)] hover:border-[var(--accent)]"}`}>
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
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]" />
        <span>ARCHSPHERE can reply to this request by email. No list-selling, no drip campaign — see Privacy in the footer.</span>
      </label>

      {error && <p role="alert" className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] px-3.5 py-2.5 text-sm font-medium text-[var(--danger)]">{error}</p>}

      <button type="submit" disabled={submit.isPending}
        className="mt-5 min-h-13 w-full rounded-lg bg-[var(--accent)] py-3.5 font-semibold text-[var(--on-accent)] disabled:opacity-60">
        {submit.isPending ? "Sending…" : kind === "demo" ? "Book my guided walkthrough" : kind === "pricing" ? "Start the pricing conversation" : kind === "contact" ? "Send message" : "Request early access"}
      </button>
      <p className="mt-3 text-center font-mono text-[11px] text-[var(--dim)]">A person reads every request</p>
    </form>
  );
}

/* ---------------- Legal ---------------- */

export const LEGAL: Record<"privacy" | "terms", { title: string; intro: string; sections: [string, string][] }> = {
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
      <button type="button" onClick={onBack} className="min-h-11 font-mono text-xs font-semibold text-[var(--accent)]">← Back to the launch page</button>
      <p className="mt-6 text-xs font-semibold text-[var(--accent)]">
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
