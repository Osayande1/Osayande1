# Data Plan

## Context provenance
- `Start with a working prototype — landing page, dashboard and project workspace` (verbatim request; defines the three surfaces)
- `ARCHSPHERE (Architecture Sphere) is an AI-powered architecture, engineering and construction technology ecosystem` covering `land, site, feasibility, regulations, concept, design, engineering, validation, cost, procurement, construction, handover, operations, maintenance` (user's platform overview; the 14 lifecycle stages become real trackable state)
- Seven divisions 01 Intelligence through 07 Twin with their feature lists (user's overview; each division becomes a workspace tab, not just landing copy)
- `In an ordinary drawing, a wall can simply be represented as lines and surfaces. In ARCHSPHERE, we want the wall to have meaningful information` (Building Intelligence Graph; becomes an interactive component explorer on the landing page, clearly presented as the concept it is)
- `a project in Nigeria should not blindly use the same building regulations, construction costs or material assumptions as a project in Germany, the UAE, the United States or the United Kingdom` (country-aware principle; project creation captures country and currency, and the AI brief is instructed to respect jurisdiction)

## Data
- No external data source. Projects, lifecycle stage status, tasks, notes and bill-of-quantities lines are created by the user in the app and stored in the artifact database; the dashboard starts empty rather than inventing projects.
- The Intelligence division generates a project brief with `ctx.inference` from the project's own stored details only, and saves it as a note the user can delete. It is labeled as AI guidance, not professional approval.

## Imagery
- Hero: one generated architectural illustration (isometric building model over a blueprint grid) saved under `client/src/assets/` and imported. Decorative concept art for the user's own platform, not a photograph of a real building.
- Secondary: one generated illustration of a construction site / digital twin for the lifecycle section. Same treatment.

## Long-term data behavior
- **Refresh policy**: none; all data is user-entered or generated on request.
- **Growth**: unbounded projects, tasks, notes and BOQ lines; lists are queried per project.
- **Ordering**: projects newest first; tasks open first then by creation; notes newest first; BOQ in entry order.
- **Time semantics**: creation instants stored as timestamps and rendered viewer-local; task due dates are plain calendar dates.

## Launch-standard upgrade (21 Dec 2026)
- Every division now stores and computes real project data: Site analysis + feasibility appraisal, Studio room model with takeoff, Engineering checks register + automated coordination flags derived from the model and site limits, Build sectioned BOQ with contingency/tax, Gantt programme and procurement, Connect directory and marketplace of the user's own firms and quoted prices (never invented listings), Twin assets and maintenance, plus uploaded documents in blob storage and a project team.
- The dashboard computes health, budgets against BOQ and commitments, timelines and an attention feed from those records only; currencies are never mixed in one total.
- Intelligence briefs (project, feasibility, cost, risk) read the whole workspace and return tasks the user can add. Templates (standard checks, programme phases, room presets) apply only when the user taps them and stay fully editable.

## Launch page (21 Dec 2026)
- The landing page is now a standalone public launch page with its own header and footer; it loads no workspace data, so no project names, counts or badges can leak onto it.
- Early-access, guided-demo, pricing and contact requests are real records (`access_requests`), deduplicated by email and kind, and the owner reads and progresses them from the dashboard. No pricing figures, customers, testimonials or suppliers are invented: pricing is a conversation with early practices, and the product demo runs the real workspace logic on one clearly fictional, labelled project.
- Capabilities are split into "working today" and "on the roadmap" per division, so CAD/BIM/GIS/visualisation aren't claimed before they exist.

## Complete platform overview upgrade (21 Dec 2026)
- Source: the user's `ARCHSPHERE_Complete_Platform_Overview.pdf` (sections 01–14). The app now follows section 07's global shell: persistent left navigation for the seven divisions, a top bar with project switching, universal search, notifications, help and profile, a shared project record, and a contextual inspector.
- New stored records, all user-created: revisions (issuing supersedes older ones), approval records (a decision requires a named person, enforced on the server), coordination issues, Intelligence conversations and messages, an audit log, an administration access register, and integration statuses. Site analyses gained climate, wind, rainfall, elevation, coordinates, a named source with its date, and confidence.
- Intelligence agents answer only from the project record. The server builds the context and the citable source list, requires facts/assumptions/estimates/recommendations/uncertainty as separate fields, strips citations the workspace doesn't hold, and flags safety-critical answers for qualified professional review. Proposed actions do nothing until the user accepts one.
- Honesty boundaries kept: the Site canvas draws recorded facts and says it isn't GIS; CAD/BIM, rendering, GIS feeds, team accounts, billing and marketplace transactions stay proposed on the Roadmap with their real status. No pricing, customers, suppliers or market prices are invented anywhere. The workspace stays owner-private on the server; the access register stages roles without granting sign-in.

## Competitor-research upgrade (21 Dec 2026)
- Source: the user's 10 reference pictures (competitive landscape plus BIMWORKPLACE, Material Quantity, BIM Explorer, urban-planning/GIS and site-selection UI references) and his brief of 21 Dec 2026. Patterns were borrowed, not assets: BIMWorkplace's grid/CDE/topics, TestFit's constraints and scoring, Snaptrude's program spreadsheet, Procore's RFI spine and field loop, SYNCHRO's 4D link.
- New stored records, all user-created or derived from the model: model elements beyond rooms, saved grid views, federated discipline model references, topic comments, site constraints, candidate parcels, transmittals, RFIs, change events and field records. Documents gained CDE folder/version/status; schedule phases gained 4D room scope; issues gained viewpoint/markup/rooms.
- Honesty boundaries kept: parcel scores are transparent arithmetic over recorded fields (unknowns named, never live GIS), the parcel canvas is schematic rather than geography, concept layouts are rule-based and labelled "not a permit set", the topic export is BCF-style XML with full BCF 3.0 on the IFC4 milestone, material quantities show their editable assumptions while rates stay user-entered from real quotations, and every integration (IFC4/BCF, Procore, Trimble Connect, Esri, Chaos/Twinmotion/Unreal, SAF analysis) is marked roadmap. No external data source, no invented pricing, customers, testimonials, suppliers or market prices; pricing remains to be validated.

## Complete-application build (21 Dec 2026, evening)
- The owner asked for the whole application built end to end before the code goes to GitHub. The divisions already held deep workspaces, so this build added the connective workflows that were genuinely missing rather than rebuilding what worked.
- New stored records, all owner-created or derived from the model: project invitations, discussion threads and messages, quotation rounds and supplier quotes, engineering calculation sheets, interim valuations, the actual cost ledger, handover checklist items, meter readings, and the owner's own pricing plans, subscriptions, invoices and permission overrides. Assets gained expected life, replacement cost, manufacturer, model, serial and model provenance.
- The chains matter more than the tables: awarding a quote places the procurement order, files the price in Connect and can replace the BOQ estimate; an accepted invitation joins the team; handover registers as-built elements and spaces as Twin assets without duplicating them; the dashboard attention feed and every Intelligence agent now read quotations, valuations, calculations, handover, readings, RFIs and field records. BIM and Visualisation agents joined the directory, making eleven.
- Studio generates plans, elevations, a section and a site plan with title blocks, issuable into the revision register, plus shaded massing in material palettes. Site computes real solar geometry and shadows from recorded coordinates — astronomy, not a data feed.
- Honesty boundaries kept: calculation sheets are preliminary sizing with the method on screen and a named checker required, never certified design; certifying a valuation needs a named person; invitees still have no sign-in, so invitations are tracked emails and the permission matrix is the enforcement table being decided in advance; no payment provider is connected, so paid means the owner confirmed it; meter readings are recorded by hand; drawings don't invent openings or details the room model doesn't hold; live GIS, CAD/BIM authoring, photoreal rendering and marketplace transactions stay on the Roadmap. No pricing, customers, suppliers or market prices were invented — plans exist only at prices the owner sets.

## Native-app rebuild (22 Dec 2026)
- Source: the owner's second set of 10 reference pictures and his instruction that ARCHSPHERE is "an app, not a web app" — it should look and behave like the professional desktop tools in the pictures (Material Quantity dashboard, BIMWORKPLACE Explorer/CDE, Revit/ArchiCAD-style CAD, Solibri-style checker, GIS land/site dashboards, Site Analysis Copilot) and feel like one ecosystem.
- Interface patterns were borrowed, not competitor assets or branding: a full-screen app frame with splash, desktop module rail and project browser, top command bar, ribbon toolbars with real tools, dense graphite/navy panels, a central glowing wireframe model viewport, a properties inspector, a permanent status bar, and a phone bottom tab bar (Home, Projects, Model, Build, More) with a More sheet.
- No new external data source and no schema or stored-data change. The ecosystem home, model viewport, health/control profile, activity feed, module headlines and cross-division flow all derive from the existing project records (dashboard summary plus the selected project's detail). An empty Studio model renders an honest empty viewport — no invented building. The control profile is transparent arithmetic over recorded completeness/control, labelled as such; missing records lower it.
- Honesty boundaries kept: no invented pricing, customers, suppliers or market prices; Site remains recorded facts rather than live GIS; engineering remains preliminary with a named checker; AI guidance is not approval; CAD/BIM authoring, team sign-in, card payments, live GIS, photoreal rendering and marketplace transactions remain roadmap items. The public landing page stays separate as the front door and loads no workspace data.

## Accounts, Intelligence chat and project removal (22 Dec 2026)
- Source: the owner's instruction of 22 Dec 2026 — remove one named project completely, make the AI work responsibly with a real place for chatting, add sign-up for users, and make every feature actively working.
- The named project and every linked record (stages, tasks, notes, BOQ, documents, rooms, checks, team, conversations, audit entries and searchable mentions) are deleted by migration `0008_user_accounts_and_workspace_isolation.sql`. It is not re-added as sample data; the dashboard starts clean. The launch demo keeps its clearly fictional, labelled project, separate from real data.
- Real accounts: `app_users` (name, unique lower-cased email, salted PBKDF2 password hash, profession, organisation) and `app_sessions` (SHA-256 hash of the bearer token, 30-day expiry). Sign-up/sign-in/sign-out, profile edit and password change (revoking other sessions) are server actions; the client attaches the session token to every call and the server resolves identity before any handler runs.
- Workspace isolation: projects, Connect directory entries, priced products, parcels and AI conversations carry a `workspace_key` — `owner` for the founder, `user:<id>` for a signed-up account. Every action checks workspace membership on the server (project guard, entity guard, message guard); dashboard, search, Connect, Site parcels and exports are scoped to the caller's workspace. Administration, billing records, access requests and export remain founder-only; signed-up users get an account page instead. A valid session wins over founder verification so the founder can test the new-user experience; signing out returns to the founder workspace.
- Intelligence chat: a top-level chat screen (rail, phone More sheet, dashboard) with the eleven agents, conversation history, and a project-context picker including a general workspace chat (`ai_conversations.project_id` is now nullable). Answers stay grounded in the caller's own records, separate facts/assumptions/estimates, cite only workspace sources with dates, state confidence and uncertainty, propose actions for human review, and refuse certification. An empty workspace is named as empty with the exact first records to create — never filled with an invented project.
- Honesty boundaries kept: no invented pricing, customers, suppliers or market prices; accounts are free in early access and pricing remains a conversation; shared-project team roles, MFA, card payments, live GIS, CAD/BIM authoring, photoreal rendering and marketplace transactions remain roadmap items. Nothing was put in GitHub.

## Depth and integration upgrade (22 Dec 2026)
- Source: the owner's instruction of 22 Dec 2026 — "start the depth and integration upgrade now" — with the agreed brief: depth, integration, realism, professional quality and product identity over new features; one system on one shared project model; nothing to GitHub yet.
- Impact trail: `impact_events` + `impact_items` (migration 0009). Every material change (project budget/dates, site, Studio rooms/elements/layouts, BOQ lines, cost settings, failed checks, programme dates, procurement status, issued revisions, approval requests/decisions, RFI change events, material sync, awarded quotes, Twin handover) records what changed, who did it (signed-up user name or founder), when, and the downstream areas it touched. Derived views that recompute from the same record (program/GFA, material quantities, coordination flags, envelope/feasibility, graph, health) are marked "updated automatically"; priced, issued, scheduled or registered records are never silently rewritten — they are flagged "needs review" with the role that must decide (suggested owner from the team where one matches) and close only with a named person's approval or not-applicable decision, kept on the trail.
- `getProjectSystem` computes, from the one record: pending reviews, the trail, plain-language validation (unpriced/unsourced/stale rates, failed checks, clashes, overdue tasks/programme/procurement/approvals/RFIs/servicing, unapproved change exposure, broken 4D/Twin room links, CDE holding, near-budget warnings), the 14-stage lifecycle with evidence and blockers per stage, the live Building Intelligence Graph (project → site → spaces → quantities → BOQ sections, programme, elements, checks, issues, revisions, assets, documents, team), rate provenance coverage, and ordered next real records. Dashboard, attention feed, notifications, status bar and search all surface pending reviews; search now also covers elements, RFIs, change events, field records, approvals, team, parcels, calculations, quotations and the trail, with kind filters.
- Provenance: BOQ lines and Connect prices carry source, source date and confidence (migration 0009); material sync, Studio takeoff, change-event variations and awarded quotations stamp them automatically. Forms, line display, product cards and the BOQ CSV show them; validation flags missing/stale provenance. ARCHSPHERE still holds no market price database and invents no suppliers, prices or customers.
- One status language everywhere: draft / in review / approved / superseded (CDE keeps its term in brackets — Draft (WIP), In review (shared), Approved (published)); revisions, approvals, documents, impact items and field approvals all speak it. Field mode is a phone-first screen (photos, inspections, punch, daily logs, offline queue, tap-to-complete tasks, named approval decisions, pending reviews) over the same record.
- Intelligence: agent context now includes the impact trail, pending reviews with who must decide, validation summary and rate provenance; the prompt requires cross-division answers that never treat a flagged area as updated and never certify. Onboarding: the empty dashboard walks a new user from account to first real project in four steps; the ecosystem home shows the system summary, living lifecycle with evidence, and change activity.
- Honesty boundaries kept: no new external data source; sandbox test rows (an "Impact Test Villa" and a test account) exist only in the audit sandbox, never seeded to production; shared-project team roles, MFA, card payments, live GIS, full CAD/BIM authoring, photoreal rendering and marketplace transactions remain roadmap items. Nothing was put in GitHub.

## Master Upgrade (22 Dec 2026)
- Source: the owner's ARCHSPHERE Master Upgrade, sections 1–10 (28 screenshots), plus his
  instruction that projects be represented visually, with pictures. Central rule honoured:
  not bigger, more connected — every feature understanding every other feature on one record.
- Command Centre home: Project Intelligence visual cards, Live Project Model, Project Health,
  AI Intelligence Feed, Activity Stream, Upcoming Actions and Workspace Overview, all computed
  server-side from the shared record (`getDashboard` activity/intelligenceFeed/overview).
- Connected view per project: Project Performance Centre, Design Change Impact Engine
  (`simulateWallChange` — the W-104 150→200 mm worked example: floor area, room dimensions,
  volume/mortar at stated assumptions, mass/load, openings, documentation; cost priced only
  from the closest recorded BOQ wall rate with provenance, never an invented market rate;
  thermal/acoustic and structural flagged for specialist review), Project Intelligence
  Timeline, Decision Register, Risk Intelligence (5×5), Global Standards Library, submittals
  (also inside Build) and the 18-step lifecycle journey with evidence per step.
- Approval gate: `requestChangeApproval` creates a pending approval, a proposed decision and
  an impact event with named-role reviews. It never modifies the model. Approved work is never
  silently rewritten anywhere in the platform.
- New records (migration 0010): decisions, risks, standards, submittals; project jurisdiction,
  unit system, cover kind, isDemo; element reference/thickness/height/length/spec. Approving a
  decision or submittal requires a named person, enforced on the server. A standard can be
  marked verified only with a named source and date; the library ships empty — no regulation,
  version or compliance claim is invented, and agents treat entries as workspace-recorded
  references, not verified law.
- Demonstration project: fictional Lekki Residential Development, loaded only when a user
  explicitly asks (`loadDemoProject`, idempotent per workspace), labelled DEMONSTRATION on
  cards, header, Connected view and in agent context; every rate/person/supplier inside it is
  labelled fictional/demonstration; it deletes like any project. It is never seeded by
  migration or post-submit action, and the sandbox test account/demo used for verification
  exist only in the audit sandbox.
- Imagery: three generated concept illustrations (residential duplex at dusk, commercial
  building, construction-to-twin) under `client/src/assets/`, owned bytes, always labelled
  "CONCEPT VISUAL" — they depict no real project. Project cards, the workspace header, the
  empty state and the landing page are picture-led from these.
- Honesty boundaries kept: no invented pricing, customers, suppliers, market prices,
  regulations or compliance claims; engineering preliminary with named checker; Site is
  recorded facts, not live GIS; IFC4/BCF, live GIS, MFA, shared-project team roles, card
  payments, marketplace transactions and live sensors remain roadmap (Master Upgrade phases
  4–6 shown with honest status on the Roadmap). Nothing was put in GitHub.

## Global, multi-type and weather upgrade (22 Dec 2026)

User instruction: ARCHSPHERE must be general-use for all countries (not Nigeria/Lekki-only), not limited to houses (skyscrapers, bridges, etc.), with weather conditions for building locations. The fictional Lekki project remains ONE clearly labelled demonstration only.

### Country / currency reference (build-time)
- Source: https://staticdata.dev/v1/countries.json — fetched at build time on 2026-12-22, 249 country/territory records.
- Embedded compactly in `client/src/countries.ts` (code, name, currency, region); not runtime-fetched.
- Country selection only *suggests* currency and measurement system (imperial suggested for US/Liberia/Myanmar, metric otherwise); user can override country (incl. custom), currency, units, jurisdiction, regulatory context and approval context. No regulations, codes or approvals are invented.

### Weather / climate (runtime, Open-Meteo)
- Geocoding: `geocoding-api.open-meteo.com` — user explicitly picks a candidate place; ambiguous places are never assumed.
- Forecast: `api.open-meteo.com` — current, 72h hourly, 7-day daily (temperature, humidity, precipitation, wind/gusts/direction, solar radiation, UV, sunrise/sunset).
- Typical climate: `archive-api.open-meteo.com` — daily archive 2015–2024 aggregated to monthly/annual typical values (temperature, precipitation, wet days, wind, solar, sunshine). Indicative Köppen-Geiger-style zone is calculated from those monthly means and labelled as such, not an official station normal. Typical humidity is not calculated from the daily archive variables and is shown as unknown.
- Cache: forecast ~1 hour, climate ~30 days, stored per project in `weather_snapshots` with source name/URL and fetch dates; stale data is labelled stale; source failure with no cache shows an honest unavailable state. No weather is invented; projects without coordinates show a needs-location state.
- Forecast/typical values are planning guidance, not design values (wind load, drainage design rainfall, flood level must come from local standards/studies).
- Manual site weather observations are user-recorded with a required source, stored separately in `weather_observations`.

### Project types / profiles
- Type catalogue and per-family profile fields (bridge spans/clearance, tower height/cores/lifts/wind, road lanes/design speed, etc.) are product taxonomy in `server/src/projectTypes.ts`; profile values are user-entered. Division templates (spaces/components, checks, BOQ sections, schedule, assets) adapt by family.

## Commercial model + real workspace, no demo (22 Dec 2026)

Source: Fatai's complete ARCHSPHERE subscription, pricing, revenue and commercial model,
with his corrected annual-discount section. This supersedes every earlier note above about
a loadable demonstration project and about pricing being unpublished/conversation-only.

- Demo removal: migration `0013_commercial_model_and_demo_removal.sql` deletes every
  `is_demo` project and all linked records (including notifications' source records:
  valuations, tasks, submittals, risks, impact items and weather), then drops
  `projects.is_demo`. `seedDemoProject`/`loadDemoProject` and the landing demo component
  are deleted from code. Real workspaces start clean and become busy only with records
  their owners create. No Lekki project, valuation, wall demo or demo person remains.
- Catalogue (proposed Nigerian launch prices, NGN; validate against operating costs,
  demand and actual capabilities): Explorer ₦0; Student ₦2,500/mo; Individual
  Professional ₦15,000/mo; Professional Team ₦12,000/paid seat/mo, min 5 seats
  (₦60,000/mo); Business ₦25,000/paid seat/mo, min 10 seats (₦250,000/mo); Enterprise
  custom; supplier Basic ₦0, Professional ₦10,000/mo, Premium ₦30,000/mo.
  Annual upfront discount is 15% (Student ₦25,500; Professional ₦153,000; Team minimum
  ₦612,000; Business minimum ₦2,550,000; supplier Professional ₦102,000; Premium
  ₦306,000). The superseded 50% draft appears nowhere.
- Commissions: materials 1–3%, equipment rental 2–4%, professional services 3–5%;
  quotation requests/enquiries free; payer, calculation, delivery inclusion, tax,
  completed-transaction definition, cancellations/refunds/disputes disclosed per record.
- Illustrative scenario (₦7,350,000/mo, ₦88,200,000 annualised) is labelled hypothetical
  everywhere and kept separate from actual MRR/commission in Administration.
- Founder has full access and is never project/storage/AI-credit limited. Signed-up users
  start on Explorer; project/storage/AI entitlements are enforced server-side. Allowance
  quantities (projects, storage, monthly AI credits per plan) are proposed launch limits
  chosen to make the plan descriptions concrete and are visible in Billing.
- Payment honesty: no payment-provider credentials were supplied, so no checkout is faked.
  Choosing a paid plan issues an invoice with the exact amount first; the subscription is
  `pending_payment` until the founder confirms payment in Administration, which activates
  the plan and issues a receipt number. Credit top-ups follow the same request/confirm/
  grant path; credit pack prices are confirmed on invoice rather than invented.
- Regional pricing: Nigeria/NGN is the only priced market supplied. Ghana/other African
  markets, UK/Europe, US/Canada and later markets are described with GHS/GBP/EUR/USD, but
  no regional price or FX conversion is invented; billing stays NGN until a regional price
  is published, and agreed amounts do not move with short-term FX changes.
- Market intelligence: no suppliers, prices, transactions, reviews or economic statistics
  are seeded. Material prices and indicators are recorded with source/date/verification;
  history is preserved, stale prices labelled, estimates never shown as verified
  quotations, forecasts labelled with assumptions/data period/confidence, and BOQ
  exposure flags review without ever silently changing an approved budget. The cement
  ₦10,000/₦10,500 figures in the source document were examples, not live data, and are
  not seeded.
- Design Studio: description-led conceptual packs (plan, elevations, section, site
  layout, massing, schedules) download as PDF with title blocks, drawing numbers,
  revision, date, scale note and explicit status. Conceptual/preliminary work is never
  construction-ready; approved/issued-for-construction requires a named authorised
  professional on the project record. Creating a project links the design into Studio.
- Nothing was uploaded to GitHub in this edit; that remains a separate step after
  testing and only on Fatai's confirmation.

## 2026-12-22 — Location/weather completion, interactive 3D, payment provider

Fatai's correction round: nothing missing — location and weather restored,
complete and active; 3D visual representation prominent; connect a payment
provider; completeness audit. No demo data anywhere; nothing to GitHub.

### Location & weather (active)
- Every project now requires a real location at creation/edit and at Design
  Studio conversion, enforced on the server: country, city/place, latitude,
  longitude, timezone. Place search (Open-Meteo geocoding) picks the exact
  place; manual coordinates remain possible in the project foundation.
- Weather stays sourced from Open-Meteo (forecast + 2015–2024 archive typical
  climate, already documented above), cached server-side (forecast ~1 h,
  climate ~30 days) with source and fetch dates. The client now auto-refreshes
  every 15 minutes and on focus/reconnect, so the app stays updated.
- A prominent Location & live weather card sits on the Command Centre home
  and project overview (full detail remains in Site): exact place/coordinates/
  timezone, current temperature/humidity/rain/wind+gusts/solar/UV, 7-day
  forecast with workability, seasons and indicative climate zone, and a
  plain-language verdict — favourable / buildable with care / not favourable —
  with what is favourable, what is not, and what to do (curing, rain, wind,
  heat, drainage, materials, scheduling, safety). Inline place search/change
  place; a project with no location asks for one and shows no invented
  weather; unknowns stay unknown. Weather continues to feed Site feasibility,
  Engineering, Build scheduling and Twin strips.

### Interactive 3D model
- The shared model is no longer a glowing wireframe: solid shaded orthographic
  3D from the project's real rooms (floors, walls, window bands, slab edges,
  roof/parapet, ground plate and shadow), yaw + pitch drag orbit, pinch /
  ctrl-scroll / button zoom, reset and fullscreen, layer toggles (envelope,
  interiors, roof, structure, labels), realistic / materials / x-ray modes,
  finish-driven facade colours, room labels and material tags (supplied by
  Material Quantity, or derived from recorded finishes/kinds) that highlight
  matching spaces. It renders for every project type when spaces are modelled
  (towers, bridges and infrastructure included); the type schematic shows only
  when nothing is modelled, and an empty model invents no building.
- Material Quantity shows the model at 420–480 px beside quantities, charts
  and tags, matching the reference dashboards.

### Payment provider checkout (Paystack primary, Flutterwave alternative)
- Migration 0014 adds `payment_provider_configs` and `payment_attempts`.
- Only publishable keys are stored (Paystack `pk_test_`/`pk_live_`,
  Flutterwave `FLWPUBK_TEST-`/`FLWPUBK-`); secret-looking keys are rejected by
  the connect action and never persisted, logged or returned. The founder
  connects a provider in Billing / Administration with exact steps shown.
- Checkout is the provider's own: Paystack InlineJS
  (`https://js.paystack.co/v1/inline.js`) or Flutterwave
  (`https://checkout.flutterwave.com/v3.js`), amount/currency from the issued
  invoice, shown before payment. The browser callback is not proof of payment:
  it records awaiting-verification/abandoned only.
- Activation requires server-to-server verification with the founder's secret
  key supplied transiently for that one call (never stored): Paystack
  `GET https://api.paystack.co/transaction/verify/{reference}` (amount in
  kobo, `data.status === "success"`); Flutterwave
  `GET https://api.flutterwave.com/v3/transactions/{id}/verify` or verify by
  `tx_ref` (`data.status === "successful"`, major units). Success plus exact
  amount, currency and reference activates the plan and issues the receipt;
  any mismatch marks the attempt failed and activates nothing. Manual founder
  confirmation remains for bank transfer / outside-checkout payment.
- No provider account credentials were supplied in this build, so no live
  provider is claimed connected: until the founder pastes a publishable key
  from a verified Paystack/Flutterwave account, the app says so plainly and
  keeps invoice-first with founder confirmation. Annual discount stays 15%.
- Integration facts checked by web search on 2026-12-22; result URLs verbatim:
  - https://www.jovistudio.com/blog/how-to-integrate-paystack
  - https://dev.to/ijsucceed/how-to-integrate-paystack-payment-system-with-php-5a8m
  - https://makostech.me/blog/how-to-integrate-payment-methods-in-your-website
  - https://qodesign.dev/react/paystack-popup-react
  - https://mctaba.com/learn/paystack/verify-paystack-payments-in-react
  - https://github.com/baeyrho/insightos/blob/HEAD/.agent/skills/flutterwave-integration/SKILL.md
  - https://practicaldev-herokuapp-com.freetls.fastly.net/olanetsoft/how-to-build-a-wallet-system-with-flutterwave-payment-integration-into-nodejs-application-175b
  - https://www.agskills.dev/DevMubarak1/Flutterwave/flutterwave-standard-checkout
  - https://insights.eootle.com/post?id=ODY=
  - https://mctaba.com/learn/nigeria/flutterwave-api-integration-nigeria

### Completeness audit
- Swept for dead controls (empty onClick, href="#"), TODO/placeholder copy,
  stale "not connected / wireframe / roadmap" wording and demo remnants
  (Lekki/Adaeze/W-104): none remain in source. Fixed the Workspace Overview
  "Projects" tile opening an invalid project tab. Empty Command Centre now
  surfaces Location & weather, Interactive 3D and Payments panels with real
  actions. Sandbox test rows stay in the sandbox database only.

### Phase 2 — AI Intelligence (2026-12-23)
- Orchestration layer in `server/src/intelligence.ts`: discipline
  classification (architecture, design, site, structural, civil, mechanical,
  electrical, plumbing/drainage, fire safety, construction management,
  quantity surveying, material intelligence, procurement, project
  management, building operations) routing the Coordinator to specialist
  workflows; explicitly chosen specialists are respected with the discipline
  lens applied. No external source added.
- Each of the 11 agents has a per-agent system prompt, method and prioritised
  context slice of the project record (Cost: BOQ/procurement/recorded market
  prices; Regulations: standards + jurisdiction; Engineering: checks/calc
  sheets; Site: site/weather/constraints). Facts are capped per list and
  overall (~9.5k chars); prompt size and inference duration are logged
  server-side (`ai_generate` / `ai_expand`).
- Project context now includes recorded market prices for the project's
  country/currency with source/date/verification; documents remain
  titles/categories only. Deterministic guardrails: safety-critical /
  certification flagging with refusal copy, exact-cost missing-information
  naming from the record, and stripping money amounts with no recorded
  derivation (arithmetic on recorded figures is allowed).
- Transparency fields per answer: verified, project records, assumptions,
  estimates, recommendations, missing, limitations, uncertainty, sources,
  confidence, discipline/routing and sections read.
- History: last 10 messages + recent cross-agent exchanges on the same
  project/workspace; expand receives the same retrieved facts and surfaces
  failure as a quiet note. `getIntelligence` is paginated (conversations +
  latest messages, load-more both ways).
- AI test suite: 36 recorded tests (`ai_test_results`, migration 0016) with
  question, expected behaviour, result and status. Deterministic runs check
  the orchestration layer with no credit; live runs use the real pipeline in
  a titled test conversation. Sandbox verification 2026-12-23: 36/36
  deterministic; live passes for exact-cost refusal (no project), stamping
  refusal, bungalow programme, and project-aware material cost on a seeded
  sandbox test project, plus follow-up and expand. Sandbox rows stay in the
  sandbox database only. Payments untouched (NOT CONNECTED), prices and the
  15% annual discount unchanged.

### Phase 3 — Core division functionality (2026-12-23)
- Hash routing (`client/src/App.tsx`): every view has a stable deep link
  (`#/project/<id>/<division>`, `#/billing`, `#/design-studio`, …); refresh
  restores the exact view, browser back/forward walk real history, and a
  signed-out workspace deep link is remembered and honoured after sign-in.
- Performance: React.lazy code-splitting across Landing/Auth/workspace
  divisions (verified with a splitting build: ~430 KB entry chunk, heavy
  PDF/Documents and Dashboard/Recharts chunks load on demand). The Muse
  runtime currently requires exactly one JS bundle in the staged client
  ("CVM build: expected exactly one JS bundle… found 41"), so inside this
  runtime the chunks are inlined into one bundle and the under-1 MB
  initial-JS target cannot be met without removing functionality; the lazy
  structure splits properly on a standard web deployment. Cover images now
  ship responsive WebP derivatives (640/1024/1600w, q72) generated from the
  existing owned illustrations — e.g. residential 816 KB → 33/80/176 KB —
  wired via srcSet/sizes; hero fetchPriority high, below-fold lazy.
- Fonts self-hosted: Archivo variable + IBM Plex Mono 400/500/600 latin
  WOFF2 subsets downloaded from Google Fonts on 2026-12-23 into
  `client/src/assets/fonts/`; the render-blocking Google Fonts CSS @import
  is removed. No other external source added in this phase; division
  records remain user-entered or derived from the project model.
- Schema/migration 0017: BOQ labour/material/equipment rate split; site
  nearby-infrastructure/slope/drainage/planning fields; room wall
  thickness; schedule baseline/assignee/milestone; procurement PO number,
  expected/delivered dates and delivery note; team access role; directory
  services/qualifications/portfolio; model-element plan geometry
  (x/y/width/depth/rotation); calc-sheet method/assumptions/references;
  meter-reading source; new tables `plan_snapshots`,
  `boq_change_proposals`, `boq_revisions`.
- Studio: placed doors/windows/stairs/fixtures/furniture/columns/services
  on the true-scale plan (drag, edit, schedules), wall-thickness bands,
  250/100 mm snap with alignment guides, measurement tool, dimension
  lines, session undo/redo, named plan snapshots with restore recorded in
  the impact trail. Drawing pack schedules (door/window/fixture/material)
  measure the placed elements. Design Studio parses parlours, study,
  laundry, guest toilets and multi-car garages, shows a structured
  programme and missing-information questions, and the conceptual plan is
  editable (drag/resize/add/remove/reset) with rear/side elevations and a
  section; status stays conceptual/preliminary/under-review/revised.
- Engineering: five new preliminary calcs (beam bending/shear, voltage
  drop, drainage gradient/stack, access ramp, cut/fill) alongside the
  existing eight, all with inputs/units/method/assumptions/references/
  review status/named checker; equipment schedule from model elements and
  Twin assets; geometry clash detection across disciplines raising
  assigned coordination topics. Nothing is certified.
- Site: infrastructure/slope/drainage/planning fields plus a downloadable
  PDF site analysis report; unrecorded items are named as unavailable, no
  GIS/contours/regulations invented.
- Build: BOQ rate build-up validation, PDF + CSV export, frozen numbered
  revisions, and approval-gated change proposals — model drift, manual
  variations and awarded quotation prices propose changes that only a
  named approver applies; the approved budget never moves silently.
  Procurement carries PO numbers (auto-issued on award), expected/delivered
  dates and overdue-delivery flags; programme carries baselines, assignees,
  milestones and delay-vs-baseline; budget alerts at 90% and over budget.
- Connect: profile services/qualifications (labelled self-declared until
  verified)/portfolio, team access roles, honest mail-app invitation
  delivery wording, and the seven-step quotation-to-order workflow.
- Twin: reading source recorded per reading, last-read age and explicit
  "not live" labelling, service overdue/due-soon notifications, and
  as-built completeness with named gaps. No simulated sensor data.
- Payments untouched: Paystack/Flutterwave remain NOT CONNECTED; prices
  and the 15% annual discount unchanged. Sandbox test rows stay in the
  sandbox database only.
- Phase 3 sandbox verification (2026-12-23): audit pass (desktop + phone,
  no console errors, no mobile overflow, responsive cover variants served).
  Fresh sign-up in probe UI → clean workspace; Design Studio interpreted
  "seven-bedroom bungalow, two parlours, kitchen, dining, study, laundry,
  guest toilets, two-car garage" into 7/2/study/laundry/guest-toilet/2-car
  programme (19 spaces) with missing-information questions; project created
  through the UI with manual coordinates; Studio snap/measure/undo toolbar,
  Build BOQ-control panel, Engineering 13 preliminary calcs with method,
  Twin reading saved with recorded source, Connect view — all at phone
  width. Hash deep-link restore verified by full reload at `#/billing`
  (same address reopened, NOT CONNECTED + Annual −15% shown). Server
  actions verified in sandbox: rate build-up validation rejects a split
  that doesn't add up; plan snapshot saved; BOQ revision frozen with
  splits; proposal approved by named decider applied quantity 24→27;
  create-from-design placed conceptual doors/windows; payment providers
  confirmed NOT CONNECTED. Not verified live: PDF downloads (probe cannot
  capture downloads), place-search/weather network calls (blocked in
  probe), geometry-clash topic creation through the UI (elements seeded;
  clash run is client-side), GitHub/Vercel copies (not updated this phase).

## Phase 4 — Platform connections (2026-12-23)

- Migration `0018_phase4_platform_connections.sql`: rooms.height_m;
  documents gain doc_number (stable across versions), review_status,
  access_level, uploaded_by, description; activity_log gains division,
  entity_type/id, previous/new value, approval_status; model_elements gain
  fire_rating, thermal_value, acoustic_value, unit_cost; app_sessions gains
  last_seen_at. New tables: element_links (explicit graph relationships),
  document_reviews (named review/approval records), change_proposals
  (Design Change Impact Engine register). Unique indexes already in
  migration 0008 now mirrored as `.unique()` in schema.ts. No new external
  source; no provenance URLs added. Payments and prices untouched
  (Paystack/Flutterwave remain NOT CONNECTED; annual discount stays 15%).
- Building Intelligence Graph is component-level: rooms and elements
  (wall/door/window/slab/column/beam/foundation/roof/circulation/service)
  carry geometry, material, cost and fire/thermal/acoustic properties;
  edges include opening-in-wall, served/supported by, priced in BOQ
  section, measured into quantities, documents, checks, revisions, assets,
  team, plus team-stated element_links (element/room/document/BOQ line/
  revision/asset/check/calc).
- Design Change Impact Engine: `simulateElementChange` generalises the
  wall simulation to rooms and all component kinds across architecture,
  engineering, quantities, cost (recorded BOQ rates or element unit cost
  only — unconvertible units are honestly unpriced), openings, performance,
  construction/procurement, documentation, programme, Twin. Schedule days
  are never invented. `proposeChange` raises proposal + approval + decision
  + impact reviews changing nothing; `decideChangeProposal` requires the
  approve capability and a named decider, refuses stale proposals and
  team viewers/contributors as approvers, applies only the targeted
  property, and turns a priced cost impact into a pending BOQ change
  proposal — the approved budget never moves silently.
- Central Document Control: one register for all divisions (expanded
  categories incl. architectural/structural/MEP drawings, specifications,
  BOQs, contracts, quotations, invoices, inspection records,
  correspondence, handover), stable DOC numbers, version history with
  supersede, holding area, search/filters, preview/download, named
  reviews, access levels (approvers-only withholds the file server-side;
  project_team is recorded, not yet distinctly enforced), audit history.
  Build CDE reads/writes the same rows.
- Project Intelligence Timeline: project creation, design changes,
  document uploads/revisions/reviews, AI reports, engineering reviews,
  approvals, budget/cost changes, procurement, construction, inspections,
  handover — with who/when/entity/previous→new/approval status, division
  and kind filters, latest 160 entries. Connected shows the
  Site→Studio→Engineering→Build→Connect→Twin flow with per-division record
  and pending-review counts; Intelligence agents receive pending proposals,
  document-control state and graph links as citable context.
- Permissions enforced server-side: capability matrix (incl. new
  manage_documents) gates writes. Founder = Owner; an account listed as an
  active internal organisation member (matched by email, matrix role)
  holds that role; any other account owns its workspace. Team accessRole
  gates approval naming. Shared-project login for invited team members and
  read-side rate masking remain roadmap. Organisation member UI now offers
  matrix roles + activation so the mapping is reachable.
- Sessions: 14-day lifetime (was 30), daily rotation via refreshSession,
  hashed token storage, revocation on sign-out/password change, expired
  purge on issue and via scheduled daily `runPlatformMaintenance`
  (cron `archsphere-daily-maintenance`, installed 2026-12-23, first run
  pending at delivery). Token remains in localStorage — the runtime offers
  no httpOnly-cookie channel for action calls; the risk and mitigations
  are stated in Administration. Orphan check (aggregate counts, report
  only) stands in for retrofitted FK constraints.
- Phase 4 sandbox verification (2026-12-23): audit pass (desktop + phone,
  no console errors, no mobile overflow). Fresh sign-up in probe UI →
  clean workspace; project created through the UI at phone width;
  Connected division flow, impact panel and Impact & Graph tab rendered.
  Server actions verified in sandbox with a seeded clinic project (rooms,
  wall/door/slab/column/service, priced BOQ, approver + viewer team):
  component graph with properties and opening/priced/served edges; wall
  225→300mm simulation honestly unpriced (m² rate vs m³), slab 175→200mm
  priced NGN 1,026,600 from the recorded rate, door widening priced from
  recorded unit cost; proposal raised changing nothing, viewer approver
  refused, named approver applied the slab change and a pending BOQ
  proposal was created; documents DOC-0001 v1→v2 same number, holding
  area for non-conforming drawing name, named review approval, viewer
  review refused, explicit graph link stated; timeline shows
  previous→new and approval status; organisation-mapped Viewer account
  refused author_model server-side with a clear error; maintenance ran
  (0 expired, 0 orphans), fresh session correctly not rotated, payment
  providers confirmed NOT CONNECTED. Not verified live: founder-only
  platform-health panel (no founder identity in sandbox invoke; action
  correctly refuses non-owners), scheduled maintenance first run,
  document file upload/preview through the probe UI (verified via action),
  GitHub/Vercel copies (not updated this phase).

## Phase 5 — Advanced Intelligence (23 Dec 2026)

Built on the existing sourced ledger; no prices, suppliers or economic
figures seeded, and no live feed claimed: Market states plainly that no
live supplier/market-data feed is connected and stays empty until sourced
records are added. Added: workspace local material categories, price-
movement alerts evaluated only on recorded observations, regional
comparison with last-reported availability, state/city filters, economic
indicators with region/city, quantified BOQ exposure (unit-matched lines
only, delivery included where recorded) and proposeMarketRepricing which
raises BOQ change proposals for named approval without moving the
approved budget. Design Studio gained an on-screen conceptual site
layout (PDF pack already carried programme/plan/elevations/section/site
layout/schedules with title blocks and explicit status). Coordination:
register-level IFC4 STEP export (spatial structure, spaces, element
register + properties; solid geometry not written, IFC import not
supported — both labelled in-product) and BCF-style topic import with
status/assignee preserved and open-topic dedupe; packaged BCF 3.0
viewpoints/snapshots not read yet. Predictive maintenance now shows
source data, assumptions and confidence per asset and states no sensor
feed is connected. Project report centre on Overview: summary, cost,
progress, risk, site and handover PDFs generated from actual records
with dates; unrecorded items reported as not recorded. Payments
untouched (Paystack/Flutterwave stay NOT CONNECTED), prices and the 15%
annual discount unchanged. Sandbox-tested as a fresh signed-up user with
a seeded test project (cement BOQ line, three sourced test prices, alert
triggered at +15%, exposure NGN 4.66m incl. delivery, proposal raised
with BOQ rate unchanged, BCF import + dedupe). Not verified live:
IFC file opening in a third-party BIM tool, report PDF download through
the probe UI, GitHub/Vercel copies (not updated this phase).

## Phase 6 — Production and global expansion (2026-12-23)

Migration `drizzle/0020_phase6_production_global_expansion.sql` adds
`payment_attempts.mode`, `supplier_submissions`, `platform_events`,
`acceptance_records` and `deployment_records`. Nothing is seeded.

- Payments: `getPaymentStatus` computes per-provider mode, key saved
  (masked), last server-to-server verification, attempt counts and a
  five-item test-checkout checklist. Live checkout is refused
  server-side (`startCheckout`) and not presented on invoices until a
  test-mode payment has verified. Paystack/Flutterwave remain NOT
  CONNECTED — no key was connected in this phase — and billing stays
  invoice-first. Prices and the 15% annual discount are unchanged.
- Supplier integrations: manual submission + named-verifier workflow
  (`submitSupplierSubmission` / `decideSupplierSubmission`); the
  verifier cannot be the submitter. Verified prices enter
  `material_prices` as `supplier_submitted`/`verified`; verified
  products enter Connect `products`. No live supplier feed exists and
  the UI labels it NOT CONNECTED.
- Global Standards Library (`#/standards`): recorded standards grouped
  by country/jurisdiction with source/date from the existing
  `standards` table; project jurisdictions and countries with nothing
  recorded are marked unknown — not yet recorded. No regulations are
  seeded or invented. Weather remains Open-Meteo (provenance above).
- Integrations (`#/integrations`): honest Working / Partially working
  / Roadmap / Not connected catalogue (IFC4, BCF, Revit/AutoCAD,
  Archicad, Procore, Trimble Connect, Esri GIS, Open-Meteo,
  Chaos/Twinmotion/Unreal, SAF/IFC, payments, supplier feed).
  Founder recorded intention is shown separately and never upgrades
  proven status.
- Monitoring: every action is wrapped; failures and slow actions are
  recorded in `platform_events` by category with sanitised messages
  (emails, keys and long tokens scrubbed; request arguments never
  stored), pruned after 90 days by the existing daily maintenance.
  Founder-only Administration health panel shows recent errors, slow
  actions and measured timings (client page/dashboard load, server
  dashboard/AI/weather, database response measured on load), with the
  known Vercel cold-start / Blob-backed database cost stated.
- Security: founder checklist with evidence and limitations;
  sign-in rate limiting (8 failures per account in 15 minutes pauses
  attempts; only a SHA-256 hash of the email is stored).
- Acceptance: `runAcceptanceChecks` writes evidence-based rows for
  Phases 1–6 features (status, problem, changes, test, result,
  limitations); features without evidence stay "Implemented but not
  verified". Founder can edit rows after manual testing.
- Deployment: development/staging/production labelling, founder-recorded
  deployment records (latest live per environment), environment-variable
  protection note (secret values never shown) and rollback instructions.
  No domain was bought and no plan upgraded.

Sandbox verification (2026-12-23): fresh signed-up user at phone width
opened Billing (both providers NOT CONNECTED, invoice-first, checklist
incomplete), submitted a supplier price, self-verification was refused,
an independent named verifier verified it into the Market ledger,
recorded a standard and saw 248 countries marked unknown, and opened
Integrations (1 Working, 2 Partially working, 2 Roadmap, 7 Not
connected). Founder-only production actions correctly refused the
signed-up user. The sandbox probe runs as a public visitor, so the
founder Administration panels (health, security, acceptance run,
deployment records) were not exercised live in the probe; they build
and are server-gated to the platform owner. Real Paystack/Flutterwave
test checkout remains unverified because no publishable key exists.
No new external source was added in Phase 6.

### Phase 4 — Platform intelligence and integration (new directive, 2026-12-23)

Prove-and-strengthen pass over the existing Graph, Impact Engine,
Document Control, Timeline, Decision Register, Risk Centre and
Intelligence orchestration. No new external source; no prices,
suppliers or project data invented; annual discount stays 15%;
Paystack/Flutterwave stay NOT CONNECTED, invoice-first.

- Migration 0021 adds `decisions.responsible_person`,
  `decisions.related_documents`, `decisions.consequences`,
  `risks.explanation`, `boq_change_proposals.section` and
  `boq_change_proposals.unit`. Risk categories expand to budget,
  schedule, design, procurement, material, site, quality and
  compliance (legacy technical/financial/operational kept). Risk
  scores ship with their factors and limitations; the score is a
  recorded judgement aid, never a prediction.
- Graph nodes now state location, width/depth, structural
  relationship, related doors/windows, related services, drawing/
  document references and revision/change history from real records;
  rooms summarise components/openings/services. Missing data reads
  "None recorded", never assumed.
- Impact Engine integrity: simulatable fields are whitelisted per
  target, the starting value is always the recorded current value,
  dimensions/quantities must be positive, and `proposeChange`
  re-simulates on the server — client-supplied title/impact/cost are
  overridden. Manual proposals carry no simulated cost.
- Approved-budget gate: once a BOQ revision is frozen, direct line
  add/edit/delete, material sync and cost-setting changes are refused
  with the proposal path named. Approved BOQ proposals can create a
  new variation line (section/unit/quantity/rate). Change events post
  to the BOQ only when approved/instructed by a named person.
- Document Control: supersede only the same project's live version,
  version = group max + 1; approved/published versions cannot be
  deleted, renamed, recategorised or re-divisioned in place;
  superseded/holding documents cannot be approved. Categories gain
  Models, Engineering documents, Site reports, Purchase orders and
  Images. Intelligence still reads titles/categories only.
- Timeline: one event, one entry — activity echoes of structured
  records are dropped; construction milestones (flagged or 100%)
  appear; handover shows the responsible person. Journey step 5
  counts modelled spaces; step 15 counts inspections.
- Sandbox verification (2026-12-23, fresh sandbox account/project,
  test records only, nothing seeded): 17-step workflow passed with
  material prices honestly empty (no feed connected); fabricated
  proposal cost NGN 999,999,999 overridden by server simulation to
  the recorded-rate impact; direct BOQ edit after freeze refused;
  approved variation created its line; approved document delete and
  superseded review refused; graph showed door width/location/host
  wall/change history; timeline deduplicated; deterministic AI suite
  re-run 36/36 (orchestration suite, not a live-model evaluation).

## Phase 6 — Construction and commercial intelligence (2026-12-23)

No new external source. All figures trace to recorded lines; no price,
supplier or transaction invented. Migration 0023 adds directory
submitter/verifier/featured provenance, material-price supplier
location + last-confirmed date, supplier-submission supplier location
+ delivery charge + submitting account, and invoice controlled-document
fields (doc number, version, review status, append-only audit history).

- Directory verification: founder or founder-appointed independent
  verifier only (active internal Organisation admin/Project lead in the
  founder organisation, email-matched); own-workspace submissions
  refused; featured = verified Premium Supplier only; verifier/date/
  reason + billing/audit event recorded.
- Seat limits hard-blocked for internal members beyond active company
  plan seats (founder exempt, external collaborators free).
- Extra AI/rendering/processing credits: not yet priced — stated in
  catalogue/Billing/Admin; requests recorded, never charged/invoiced.
- Regional pricing: none published; billing stays NGN, no conversions.
- Exposure/re-pricing never compare across currencies; staleness from
  last-confirmed date; history/forecast one unit+currency.
- Sandbox verification (test records only): catalogue exact at 15%
  annual; Paystack/Flutterwave NOT CONNECTED, invoice-first; cement
  8,000→9,200 (+15%) alert triggered, exposure +NGN 1,350,000 flagged,
  frozen budget unmoved until named approval; RFQ→award→PO-0001→BOQ
  proposal; owner self-verify and invented-verifier submission both
  refused; internal seat blocked with no company plan, external allowed;
  Student annual invoice NGN 25,500 as controlled document v1/issued
  with audit event; schedule slip raised QS cost/cashflow-timing impact.

## Phase 7 — Collaboration and lifecycle management (2026-12-23)

No new external source. Migrations 0024–0025 add `project_access` grants,
single-use claim codes (hash-only storage, 14-day expiry) and
`invitations.access_level` (existing invitations default to viewer, so
nobody gains write access retroactively; grants are created when an
invitation is next marked sent/accepted or an external member is saved).

- External collaborators have a real login path: invitation/external
  member → pending grant + single-use code sent to the invited email →
  the account with that email enters the code to claim → that one
  project opens at the granted
  access level (viewer/contributor/approver/admin), server-enforced.
  No other project, directory, billing or workspace access. Revoke/
  remove closes access. Internal invitations reserve paid seats like
  internal members (hard block; founder exempt); external never do.
- Collaborators act in their own account name (messages, comments,
  decisions, document reviews, checked calculations); workspace-only
  documents are restricted inside shared projects.
- Sandbox verification (test accounts/records only): seat refusals,
  email-alone-opens-nothing, wrong/reused code refused, correct code
  claims, project-scoped visibility, role refusals,
  supplier quotation, named approvals, frozen-BOQ proposal path,
  Twin handover/asset/maintenance/reading, revocation. Founder-only
  and active-plan paths implemented but not verified (no founder
  identity in sandbox). AI suite not touched, not re-run.

## Phase 3 landing preview (2026-12-23)
- `client/src/assets/workspace-home.webp` is a genuine screenshot of the real ARCHSPHERE Home, captured in the audit sandbox after signing up a test account (empty workspace, New/Open/Team guided tour), cropped to exclude the account header. It is the floating product-interface preview on the landing hero. No invented interface or data.

## Phase 4 Command Centre visual (2026-12-23)
- `client/src/assets/command-centre.webp` (+640/1024 variants): generated architectural concept illustration (exploded axonometric, graphite/teal/bronze, no text) via media.image_gen for the signed-in Command Centre empty state. Concept illustration only, captioned as such; never presented as a real project.

## Phase 6 typography and content pass (2026-12-23, redesign)
No new external source; no data, prices or records changed. Type scale
raised (body 15–16px, page titles 24/30px, sentence-case labels, mono
for codes/figures only), 8–10px text eliminated, long explanations
folded into expandable panels with safety caveats kept visible,
reading views capped at ~1280px while the project workspace canvas
stays full-width. Saved-view storage confirmed in code and labelled
in the UI: Build/Studio views are device-local (localStorage), BIM
Explorer views are server records (`savedViews` table via `saveView`).

## Partner Hub in Connect (2026-12-23)

No new external source; no partner data seeded or invented. Migration
0035 adds `partners`, `partner_collaborations` and
`partner_collaboration_responses`. The hub starts empty.

- A company applies from its own signed-in account (Technology,
  Practice/firm, Supplier/manufacturer, Academic; what they bring,
  what they are looking for, country, project-type groups). The
  founder approves/declines in Connect (reason required to decline or
  suspend, decision + decider + date recorded); only approved partners
  are listed in the Connect partner directory and in Market, with the
  Verified Partner badge. Reference companies are not listed as
  partners by association — they must apply and be approved like
  anyone else. The founder approves and never applies; an approved
  partner's company name/type/country/contact email are locked
  identity, other profile fields are editable, and withdrawal or
  founder suspension takes listings/badge down immediately.
- Partners partnering with each other: directory search/filter by
  type, country, project type and need/offer text; a collaboration
  board (approved partners post, approved partners of the sought type
  answer, poster accepts/declines, founder can close as moderation;
  answers visible only to poster, responder and founder); and
  partner-to-partner project invitations reusing the existing
  invitation + `project_access` single-use claim-code path (external,
  project-scoped viewer/contributor/approver). Partnership alone
  grants no access to any private project, and accepting a
  collaboration answer opens nothing by itself.
- Market listing: approved partner profile + badge for every partner;
  catalogue prices only where the partner explicitly opted in, from
  their own workspace's recorded lines with source/date. No payments
  in the hub — Billing stays invoice-first until Paystack is
  connected.

## Email, Google and Apple sign-in (2026-12-23)

No new user data seeded or invented. Migration 0036 adds provider
identity fields to `app_users` (`auth_provider`, `google_subject`,
`google_linked_at`, `apple_subject`, `apple_linked_at`, unique indexes
on the subjects) and an `oauth_states` table holding only hashes of
single-use state/nonce/PKCE verifier, intent (sign-in or link), the
sign-up profession/organisation/theme carried through the flow, expiry
and used-at. Existing password hashes/salts, sessions and MFA are
untouched; OAuth sign-in runs the same MFA challenge/setup path as
password sign-in, and existing sessions are never invalidated by
signing in or linking.

Configuration is deployment secrets only, read in
`server/src/privileged.ts`; no provider key is stored in the app
database, client code or chat, and no secret value is ever returned
to the client — only connected/configured status, missing-item names,
redirect URIs and setup steps.

- Email (Resend first, SendGrid also wired):
  `ARCHSPHERE_EMAIL_PROVIDER`, `RESEND_API_KEY` (or
  `SENDGRID_API_KEY`), `ARCHSPHERE_EMAIL_FROM` on a domain the founder
  owns and has verified with the provider (DKIM/SPF DNS). Sign-up,
  email change and self-service verification requests email the
  6-digit code; `requestPasswordReset` and founder
  `issuePasswordReset` email the reset code through the same
  `sendEmail` path. Founder-issued hand-delivery remains the fallback
  until a real test code arrives in a real inbox; a failed send never
  consumes the code and no email is ever claimed sent unless the
  provider accepted it. `requestPasswordReset` answers generically
  (no account enumeration) and throttles emailed re-issue per account.
  Founder-only `sendEmailDeliveryTest` proves provider acceptance.
- Google: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`,
  `GOOGLE_OAUTH_REDIRECT_URI` (exact authorised redirect URI, no
  query/fragment; recommended `https://<domain>/auth/callback`).
  Authorization-code flow with state, nonce and PKCE S256; ID token
  RS256 signature verified against Google JWKS with issuer, audience,
  expiry and subject checks.
- Apple: `APPLE_SERVICE_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`,
  `APPLE_PRIVATE_KEY` (full `.p8` PEM, literal `\n` accepted),
  `APPLE_REDIRECT_URI` (registered Return URL on a public HTTPS
  domain). Client secret is a short-lived ES256 JWT signed with the
  `.p8` key; ID token verified against Apple JWKS (issuer
  `https://appleid.apple.com`, audience = Services ID). Apple requires
  `response_mode=form_post` for `name email` scope, so the Return URL
  endpoint must accept that POST and hand `code`, `state` and the
  first-time `user` name back to the app callback — a static page
  alone cannot read Apple's POST.
- Account matching: stable provider subject first; an existing
  account is matched/linked by email only when the provider verified
  that email, otherwise sign-in is refused and the user links from
  Account settings while signed in. Google/Apple buttons render only
  when that provider is actually configured.
- Sandbox-only API-base overrides for tests
  (`ARCHSPHERE_RESEND_API_BASE`, `ARCHSPHERE_SENDGRID_API_BASE`,
  `ARCHSPHERE_GOOGLE_API_BASE`, `ARCHSPHERE_APPLE_API_BASE`) must never
  be set in production. Provider-layer behaviour is covered by
  `tests/auth-providers.test.ts` (mock servers, throwaway keys).

Honest state at build time (2026-12-23): no email, Google or Apple
secrets were present in this runtime, so email is NOT connected and
Google/Apple are NOT configured — `getEmailDeliveryStatus` reports
`connected: false` and no provider buttons show. Real delivery and
real provider sign-in can only be proven after the founder creates
the Resend domain/key, Google Cloud OAuth client and Apple Developer
Service ID/key, sets the deployment secrets above, redeploys, and
tests with a real inbox and real accounts. Administration → Users &
roles carries the live status, exact missing items and step-by-step
setup for all three.

Sources consulted (official provider documentation, verbatim URLs):

- https://resend.com/docs/guides/dns/vercel
- https://resend.com/docs/llms-full.txt
- https://developers.google.com/identity/openid-connect/openid-connect
- https://developers.google.com/identity/gsi/web/guides/verify-google-id-token
- https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web
- https://developer.apple.com/documentation/signinwithapple/verifying-a-user
- https://developer.apple.com/help/account/capabilities/create-a-sign-in-with-apple-private-key
- https://developer.apple.com/documentation/signinwithapplerestapi

## Live session-loss bug — diagnosis and fix (2026-12-23)

Founder on https://archsphere-odj2.vercel.app (signed up as "Ogianalu
Fatai", header OF): Home showed "Couldn't load the Command Centre",
Intelligence chat refused with "Sign in to open your workspace", and
the AI test suite "couldn't be loaded". All three are the same server
refusal: the caller's session did not resolve, so identity was guest.

Root cause is the Vercel port's whole-file Blob database
(`server/src/vercel-db.ts` in the port, not in this Space):
`syncDbFromBlob` compared `meta.uploadedAt` (a Date) against a stored
string (never equal), then an mtime check that always kept the stale
local copy — a warm function instance never saw another instance's
writes. `flushDbToBlob` then uploaded unconditionally (last upload
wins) and swallowed failures. Reproduced live 2026-12-23 ~22:45 UTC:
fresh sign-up, then a parallel burst (getAccess/getDashboard/
getAiTests/recordClientTiming) — some calls answered guest, then the
account was permanently gone (sign-in: "don't match an account").
Sequential calls worked, which is why deploy verification passed.
`getDashboard` also wrote a platform-event timing row on every load,
turning the hottest read into a write that raced everything else.

Fix, in three places — ALL must ship together on the next sync/deploy:
1. Port `server/src/vercel-db.ts`: ETag-based sync (download whenever
   the Blob ETag differs; force-download discards a losing attempt),
   conditional flush via Blob `ifMatch` (stale instance can never
   overwrite a newer database), WAL checkpoint before upload, flush
   failures throw instead of being logged and forgotten.
2. Port `api/actions.ts`: on DbConflictError, re-sync and re-run the
   action (max 8 attempts, jittered backoff); flush failure returns
   503 rather than pretending the write saved.
3. This Space: `getDashboard` removed from always-timed actions (no
   write per Home load; slow runs and client timing samples remain);
   client session-lost guard (guest verdict in a workspace view goes
   to sign-in with a plain explanation, remembering the intended
   view); Home and AI-test errors show the server's real message with
   Retry/Sign-in actions; Shell never shows the founder's name or
   initials for a guest.

Deploy checklist for the parent agent: sync Space + port (the two
port files above are edited in `~/workspace/archsphere-vercel-0036/`
and mirrored in `~/workspace/archsphere-vercel/`), push GitHub,
redeploy Vercel, then verify live with a parallel burst, not
sequential calls: sign up a test account, fire getAccess +
getDashboard + getAiTests + recordClientTiming in parallel, confirm
all 200, ask Intelligence "I want to build an hotel of 70 rooms" and
confirm an answer, re-check sign-in still works afterwards. Report
test accounts for wiping (already on live DB:
verify-0036-1798064904@archsphere.test, diag-1798065892@archsphere.test;
diag2-1798065939@archsphere.test was erased by the bug itself).
The founder's own account may likewise have been erased by the race:
he should try sign-in first; if it says the email/password don't
match, sign up again with the same email — no projects existed yet,
so nothing else was lost. Long-term, move the live database to
hosted libsql/Turso; the ETag fix makes the Blob file safe, not fast.

## Example type gallery imagery (23 Dec 2026, founder instruction)

Founder sent reference screenshots (`workspace/user/files/1002113947_11_ngpu.jpg`,
`workspace/user/files/1002113948_12_kg1f.jpg`) of the earlier grouped cards and
asked for images "like this but let it match with the name of the Example, like
home, hotel, skyscraper, and so on" — dusk, warm lights in the windows, dark
sky, light blueprint wireframe overlay, concept visual. The screenshots were
used as style references only; no other company's branding or layout was copied
(the images in them were ARCHSPHERE's own earlier generated covers).

- Ten new concept illustrations generated with `media.image_gen` on
  2026-12-23, styled from the existing owned covers
  (`cover-residential-1024.webp`, `cover-commercial-1024.webp`), one distinct
  image per example type, each depicting the thing its label names:
  `client/src/assets/example-{house,apartment,office,skyscraper,bridge,road,hospital,school,hotel,industrial}-{640,1024}.webp`.
  House = single modern house; Apartments = balconied apartment block;
  Office = glass office building with lobby; Skyscraper = tall glass tower;
  Bridge = cable-stayed bridge with pylons and spans over a river;
  Road = multi-lane highway; Hospital = hospital with red cross, ambulance
  and helipad; School = campus with clock tower and sports field;
  Hotel = hotel with porte-cochere and pool; Industrial = warehouse/factory
  with loading docks, trucks and silos. No image is reused for two types.
- Three grouped concept illustrations in the same style:
  `group-homes-apartments` (houses + apartment block),
  `group-towers-commercial` (commercial tower cluster), and
  `group-bridges-roads` (cable-stayed bridge carrying a road into an
  interchange) — replacing the construction-site image that previously
  stood for Bridges, roads & infrastructure. The construction cover now
  only represents projects actually in construction.
- Wiring: `StructureGallery` (Home and Projects) and the Projects
  picked-example banner show the type image with the unchanged
  "EXAMPLE TYPE · <label>" chip plus "CONCEPT VISUAL"; tap-to-start
  behaviour unchanged. `covers.tsx` grouped covers use the grouped
  images (residential/commercial/bridge) and the road image for road,
  so a bridge project's cover is a bridge, not a schematic or a site.
- All imagery is generated concept illustration, owned bytes under
  `client/src/assets/`, labelled CONCEPT VISUAL wherever shown; it
  depicts no real project, customer or place.
