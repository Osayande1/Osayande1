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
