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
- `drizzle/` — Drizzle SQL migrations 0001–0020, including 0013 (commercial
  model + removal of all demonstration data), 0014 (payment providers) and
  0015–0020 (Phases 1–6: reliability, AI test results, core division
  functionality, platform connections, advanced intelligence, production /
  global expansion).
- `DATA-PLAN.md` — the data plan for the app.
- `space.json` — Muse/Hatch Space metadata (slug `archsphere`).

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
server defines 211 actions (Phases 1–6, Dec 2026).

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
subscribe through the plans above.
