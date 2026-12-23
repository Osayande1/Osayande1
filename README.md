# ARCHSPHERE

AI-powered architecture, engineering and construction (AEC) platform — one
connected ecosystem for planning, design, engineering, costing, procurement,
construction and building operations.

Seven divisions: Intelligence (AI agents + chat), Site (land/GIS/feasibility,
real Open-Meteo weather), Studio (plans, elevations, sections, BIM explorer),
Engineering (calculation sheets, clash/setback checks), Build (BOQ, cost,
schedule, procurement), Connect (firms, suppliers, marketplace), Twin
(digital twins, assets, maintenance).

## What is in this repo

- `client/` — React 19 + Tailwind client (the whole workspace UI).
- `server/src/` — server actions: projects, BOQ, engineering, billing,
  payments, weather, commercial model.
- `drizzle/` — Drizzle SQL migrations 0001–0036, including 0013 (commercial
  model + removal of all demonstration data), 0014 (payment providers),
  0015–0020 (Phases 1–6 of the first directive: reliability, AI test
  results, core division functionality, platform connections, advanced
  intelligence, production / global expansion), 0021–0025 (new
  directive Phases 4–7: decisions/risks/BOQ variation, revision
  checker/approver, construction/commercial trust, project-access grants,
  invitation claim codes), 0026–0030 (partly-working items made fully
  working: real GIS walls + 3D solid clash + preliminary frame analysis,
  MFA + email verification + streaming AI, live supplier feeds + real FX
  rates, external GIS layers, feed column mapping) and 0031–0036
  (redesign acceptance records, account theme + settings, polish saved
  views + tour, Partner Hub in Connect, email/Google/Apple sign-in).
- `DATA-PLAN.md` — the data plan for the app.
- `DESIGN_SYSTEM.md`, `BACKGROUND_DESIGN.md`, `REDESIGN_PLAN.md` — the
  premium design identity (deep graphite/charcoal, bronze accents,
  architectural backgrounds, dark + light themes).
- `FINAL_ACCEPTANCE_REPORT.md` — the acceptance report for Phases 1–8 of
  the redesign directive (2026-12-23), with honest Working / Partially
  working / Not implemented statuses.
- `ACCEPTANCE_ITEMS_6_7_8.md` — acceptance report for items 6–8
  (supplier feeds, FX rates, GIS/clash/structural) made fully working.
- `vercel/space.json` — Muse/Hatch Space metadata (slug `archsphere`).

## Commercial model (live in the app)

- Individual plans: Explorer free, Student ₦2,500/user/month, Individual
  Professional ₦15,000/user/month.
- Company plans: Professional Team ₦12,000/paid seat/month (min 5 seats),
  Business ₦25,000/paid seat/month (min 10 seats), Enterprise custom.
- Supplier listings: Basic free, Professional Supplier ₦10,000/month,
  Premium Supplier ₦30,000/month.
- Marketplace commissions: materials 1–3%, equipment rental 2–4%,
  professional services 3–5%.
- **Annual discount is 15%, not 50%.** Annual totals: Student ₦25,500,
  Professional ₦153,000, Team ₦612,000, Business ₦2,550,000,
  Professional Supplier ₦102,000, Premium Supplier ₦306,000.
- Billing stays in NGN until regional prices are published. No payment
  provider is connected: paid plans are invoice-first and activate only when
  payment is confirmed. Paystack (primary, NGN) and Flutterwave are built in;
  connecting one needs the founder's own publishable key
  (`pk_test_`/`pk_live_` or `FLWPUBK_TEST-`/`FLWPUBK-`) pasted in
  Billing/Administration. Secret keys are rejected and never stored.

## How this code runs

This is a **Muse (Hatch) TypeScript Space**, not a plain Vite/Next.js app.
It is built with Bun, uses `@hatch/space-sdk` for the client↔server action
bridge (`client/src/api.ts` posts to `./actions`), Drizzle ORM with a local
libsql/SQLite database, and Open-Meteo (public, no key) for weather. The
server defines 269 actions (redesign Phases 1–8, polish, Partner Hub,
email/Google/Apple sign-in, Dec 2026).

- In the Hatch runtime it runs as-is (see `AGENTS.md` in this repo).
- It does **not** run on Vercel as-is. The Vercel port lives in `vercel/` in
  this repo (see `vercel/README.md`) and is deployed at
  https://archsphere-odj2.vercel.app — the React client as a static site,
  the server actions re-hosted as Vercel serverless functions, and the
  SQLite database in a private Vercel Blob store with migrations applied
  incrementally (never wiped) by `vercel/scripts/migrate-live.mjs`.

## What is NOT in this repo

- `app.db` — the live database (user accounts, projects, workspace data).
  Never commit a live database.
- `node_modules/`, build output (`client/dist/`, `server/dist/`).
- Any secret or publishable payment key. None is connected; none is stored
  in this code. Only placeholder patterns (`pk_test_…`) and validation
  rules appear in the payments code.

## Founder

Founder (GitHub: Osayande1) has full access with no limits. Other users
subscribe through the plans above. The founder-only paths — seat
exemption, active internal-member access, active-plan seat cap, founder
directory verification and Premium featured placement, supplier-submission
verification, paid-invoice audit append and founder invoice correction
versioning — were verified in the sandbox on 2026-12-23 (39 checks,
all Working) against this exact code state; see
`FINAL_ACCEPTANCE_REPORT.md` and the acceptance reports in the workspace.
