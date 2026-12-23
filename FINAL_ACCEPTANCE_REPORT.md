# ARCHSPHERE — Final Acceptance Report (new directive, Phases 1–8)

**Date:** 2026-12-23 · **Phase 8:** production readiness & global expansion
**Scope rule honoured:** no rebuild from scratch; existing features and data
preserved; no invented prices, suppliers or project data; AI calculations
never presented as certified; conceptual drawings never presented as approved
construction drawings; no dead buttons added; annual discount **15%**, not
50%; Paystack/Flutterwave **NOT CONNECTED**, invoice-first, no fake
transactions. **Nothing was pushed to GitHub, deployed to Vercel, or checked
live** — the founder said he will not open the live app until he says go.

Status vocabulary: **Working / Partially working / Broken / Not implemented /
Implemented but not verified.** Sandbox verification is a precondition, not
confirmation on the founder's phone.

---

## Phase 8 test pass (run in the sandbox, 2026-12-23)

Test accounts/projects below exist only in the sandbox database; they are not
production data and were not seeded into the founder's workspace.

### Security testing — Working (with stated limits)
- Sign-in rate limiting: 8 wrong-password attempts refused with the generic
  message; the 9th was refused with "Too many failed sign-in attempts… Wait
  15 minutes". Only a hash of the email is stored in platform events.
- Session handling: sign-out revoked the session (the old token was then
  refused); sign-in issued a fresh token and the project persisted.
- Permission enforcement across workspaces: a second account requesting the
  first account's project was refused ("That project isn't in your
  workspace").
- Founder-only actions refused for non-founders: production health and
  workspace export both refused for a signed-in non-founder, and for an
  unauthenticated sandbox call.
- Upload limits: a small inspection document uploaded into Document Control
  (DOC-0001, version 1). The 16 MB cap and plan storage limits are enforced
  in the action; an over-limit file was not sent through the test harness, so
  the cap itself is code-verified, not exercised end to end. Upload MIME is
  still the declared type (no allowlist/scan) — roadmap.
- Secret-key rejection: `validatePublicKey` refuses `sk_`/`FLWSECK` secret
  keys and requires `pk_test_`/`pk_live_` (Paystack) or `FLWPUBK…`
  (Flutterwave). The save action is founder-gated, so with no founder
  identity in the sandbox this is **code-verified, implemented but not
  verified** at runtime here.

### Performance testing — Partially working
- Dashboard load: returned the full project/activity/attention payload for
  the test workspace without error; client timings are recorded for the
  founder performance view.
- Large-project loading: not stress-tested with a large project in this pass
  (no such project exists honestly to test with) — recorded as a limit, not
  claimed.
- AI request times: the deterministic suite (below) runs without a model
  call; live-model latency is not measured by it.
- Weather fetch: live Open-Meteo forecast + 2015–2024 climate returned for
  Lagos coordinates with source URLs and fetch timestamps; cached per
  project with explicit unknowns.
- Bundle size: the Hatch artefact ships a single **~3.5 MB JS** bundle
  (~1.0 MB gzipped) plus ~213 KB CSS. **The under-1 MB initial JS target is
  not met in this artefact** and is not claimed. Code-splitting exists in
  source; the artefact bundler inlines it.

### Mobile testing — see audit
390px phone in both themes, 1024px and desktop, safe areas, 44px targets,
bottom sheets and overflow are covered by the Phase 8 audit (screenshots +
deterministic checks). Any finding is recorded there, not hidden here.

### Integration testing — Working within stated limits
- Open-Meteo weather for a real location (Lagos 6.5244, 3.3792): current
  32.2 °C, mainly clear, humidity 62%; 7-day forecast with workability
  verdicts ("poor — showers possible; extreme heat stress risk"); typical
  climate Aw (tropical savanna), wettest June, driest December; building
  implications and unknowns listed. Not live GIS.
- IFC4 export: generated output contained `ISO-10303-21`,
  `FILE_SCHEMA(('IFC4'))` and `END-ISO-10303-21` — register-level (spatial
  structure, spaces, element register), **no solid geometry, no IFC import,
  not validated in a third-party BIM tool**.
- DXF export: generated output contained `SECTION`/`ENTITIES`/`EOF`.
- PDF export: the PDF builder produced a valid `%PDF-1.4` file ending
  `%%EOF`. Browser download itself is not observed by the server.

### Data-integrity testing — Working
- Project persistence after logout/login: verified (above).
- Account isolation: verified (above).
- Frozen/approved records unchanged without approval: BOQ revision 1 frozen
  at NGN 840,000; a direct edit afterwards was refused with the
  propose-for-approval message. The awarded RFQ price likewise created a
  pending BOQ proposal instead of silently changing the rate.
- Integrity report: founder-only orphan scan exists in Administration /
  production health; it could not be exercised without a founder identity
  in the sandbox — implemented but not verified in this pass. There are
  still no foreign keys; integrity depends on hand-written cascades plus
  this detection report.

### AI evaluation — Working (orchestration suite)
- The 36-question deterministic suite was **re-run in Phase 8: 36/36 passed**
  (run `run-2026-12-23T12-47-50-291Z`). It tests classification, routing,
  safety flagging, missing-information naming, the invented-price guard,
  history, pagination and error recovery. **It is the orchestration suite,
  not a live-model evaluation**; live generation quality is not measured by
  it. No streaming; document contents are not in AI context (titles/category
  only) — roadmap.

### User acceptance testing — 17-step workflow, all steps recorded
1. Create a user account — **pass** (clean empty workspace).
2. Create an organisation — **pass**.
3. Create a project — **pass** (Lagos bungalow, NGN, coordinates, timezone).
4. Enter site information — **pass** (20 × 30 m plot, source/date/confidence
   recorded; flood risk honestly "unknown").
5. Generate a preliminary design — **pass** (concept layout applied, labelled
   conceptual, not a permit set).
6. Inspect the model — **pass** (3 rooms with real dimensions read back).
7. Submit engineering information for review — **pass** (structural check +
   pending approval naming the reviewer; nothing certified).
8. Generate quantities — **pass** (44.5 m² measured from rooms synced to the
   BOQ at rate 0 — no rate invented).
9. Prepare a BOQ — **pass** (labelled test line; total NGN 840,000 incl. 5%
   contingency against a NGN 60,000,000 budget).
10. Retrieve available material prices — **pass by honest empty state**: the
    ledger returned no prices and stated no live feed is connected. Nothing
    was invented to fill it.
11. Prepare a cost estimate — **pass** (BOQ total vs budget on the dashboard).
12. Request supplier quotations — **pass** (RFQ-001 + labelled test quote).
13. Create a procurement record — **pass** (award created PO-0001; BOQ rate
    change went to a pending proposal, not a silent edit).
14. Track construction progress — **pass** (programme item at 25%).
15. Upload inspection documents — **pass** (DOC-0001 + linked inspection
    record).
16. Prepare handover documentation — **pass** (checklist item received,
    linked to the document).
17. Connect approved building information to Twin — **pass** (as-built room
    registered as a Twin asset; no live sensor claimed).

### Backup and recovery testing — Partially working
Founder JSON export exists and is founder-only (non-founder refused in this
pass; founder export itself could not be exercised without a founder
identity in the sandbox). **There is no import/restore path and no scheduled
backup.** No recovery is claimed. Automated backup/restore is roadmap.

### Payment testing — Working (invoice-first)
- Catalogue exact: Explorer free, Student NGN 2,500, Professional NGN 15,000,
  Team NGN 12,000/seat min 5, Business NGN 25,000/seat min 10, Enterprise
  custom, suppliers free/NGN 10,000/NGN 30,000; annual totals 25,500 /
  153,000 / 612,000 / 2,550,000 / 102,000 / 306,000 (**15%**); commissions
  1–3% / 2–4% / 3–5%; NGN; regional pricing unpublished.
- Choosing Student annual issued an invoice for NGN 25,500 with status
  `pending_payment`; the plan did not activate and the Explorer 2-project
  limit still applied — activation only follows confirmed payment.
- Paystack and Flutterwave both show **NOT CONNECTED**, `invoiceFirst: true`,
  test-checkout checklist entirely undone, zero attempts. Starting checkout
  was refused ("No pretend checkout is shown"). No fake transaction exists.

## Monitoring and alerting — Partially working
Platform events record failed/slow actions by category (auth failures from
the rate-limit test are recorded as warnings with a hashed subject), client
timings feed the founder performance view, and Administration holds health,
security, performance and acceptance panels. **No external alerting (Sentry
or equivalent) is connected** — adding one needs founder approval; it is a
documented next step, not a hidden gap.

## Global expansion — Working within stated limits
- 249 countries/territories in project creation (counted in source).
- All project types present: houses, apartments, offices, skyscrapers,
  bridges, roads, hospitals, schools, hotels, industrial, infrastructure and
  more, each with a type-adapted profile. A Berlin bridge project (EUR) was
  created in this pass; a Dubai skyscraper was refused only by the Explorer
  plan limit, which is itself correct enforcement.
- Country-aware codes/costs/materials/currencies are recorded by the user
  with source/date and never invented; unknown jurisdictions are marked
  unknown in the Standards Library.
- Weather for any location via Open-Meteo with a plain-language building
  verdict (verified for Lagos above).
- Billing stays NGN until regional prices are published; no conversion is
  invented.

## Documentation — updated in Phase 8
- In-app Roadmap now reports the eight directive phases with honest statuses
  and keeps every roadmap label.
- Administration acceptance records (`runAcceptanceChecks`) now cover
  Phases 1–8 plus design/themes, division environments, collaboration,
  production readiness, performance/bundle, backup/recovery, deployment
  state and an explicit not-implemented row.
- One genuine defect fixed: a server typecheck failure (unused variable in
  `searchWorkspace`, which also loaded every project unfiltered) — removed;
  typecheck then passes.

## Deployment review — Implemented but not verified (by instruction)
The live Vercel deployment is **unverified**: sign-in, Intelligence Chat and
Billing have not been verified live, and the live database is likely on
migration **0014** while the code is on **0025**. A sync to GitHub/Vercel
with `migrate-live` and live verification must happen **only with the
founder's approval**. No push, deploy or live check was run in Phase 8.

---

## All eight phases — criteria, test, result, remaining limitations

### Phase 1 — Audit & design foundation · Working
Criteria: documented audit + approved design direction before redesign.
Test: audit report against the directive; design/background documents;
self-verification trust hole closed (13/13 checks at the time).
Limitations: none for the phase itself; design debt (legacy hardcoded
colours) carried into later phases.

### Phase 2 — Core application redesign · Working
Criteria: coherent, premium, professional core app on desktop and mobile,
consistent backgrounds, both themes.
Test: rendered inspection in both themes at phone/desktop widths across
phases, including the Phase 8 audit.
Limitations: final confirmation on the founder's phone; some legacy surfaces
retain hardcoded colours.

### Phase 3 — Seven division environments · Partially working
Criteria: every implemented division has a functional, consistent,
professionally designed workspace.
Test: division records exercised through the 17-step workflow; weather,
model, checks, BOQ, quotations and Twin assets read back.
Limitations: live GIS, real CAD/BIM authoring, photoreal rendering and
3D/MEP solid clash are roadmap, labelled as such.

### Phase 4 — Platform intelligence & integration · Working
Criteria: information moves between divisions without duplication; AI is
project-aware with transparency.
Test: impact trail on every workflow change; frozen-BOQ gate; 36-question
suite re-run in Phase 8 (**36/36**, orchestration only).
Limitations: no streaming AI; document contents not in AI context; live-model
quality not evaluated by the suite.

### Phase 5 — Advanced modelling & documentation · Partially working
Criteria: supported design/documentation workflows complete on real project
data.
Test: concept layout → model → quantities; PDF/DXF/IFC4 generation verified
against real output in Phase 8.
Limitations: IFC is register-level (no solids, no import, no third-party
validation); conceptual work is never construction-ready.

### Phase 6 — Construction & commercial intelligence · Partially working
Criteria: material, quantity, supplier and cost information traceable and
connected.
Test: BOQ provenance/freeze, RFQ → award → PO, honest empty price ledger,
catalogue exactness, invoice-first payment test (Phase 8).
Limitations: no live supplier/market feed; founder directory-verification
and Premium/supplier-submission paths implemented but not verified (no
founder identity in sandbox); extra credits unpriced; regional pricing
unpublished.

### Phase 7 — Collaboration & lifecycle · Working
Criteria: organisations and external participants work under controlled
permissions.
Test: Phase 7 sandbox suite (seat blocks, claim codes, role ceilings,
revocation, Twin handover) plus Phase 8 isolation/persistence re-checks.
Limitations: founder seat exemption, active internal-member access and the
active-plan seat cap are implemented but not verified in the sandbox.

### Phase 8 — Production readiness & global expansion · Partially working
Criteria: demonstrably reliable for supported use cases, clear roadmap.
Test: the full test pass above — security, performance, mobile (audit),
integration, data integrity, AI evaluation (36/36), 17-step UAT (17/17
recorded, step 10 honest-empty), backup, payments, global checks.
Limitations: bundle target not met in this artefact; no external alerting;
no backup/restore; live deployment unverified and likely behind on
migrations; large-project and live-model performance not measured.

## Implemented but not verified (consolidated)
Founder seat exemption; active internal-member project access; active-plan
seat cap; Phase 6 founder directory verification / Premium featuring /
supplier-submission decision paths; founder JSON export at runtime;
secret-key rejection at runtime (founder-gated); integrity/orphan report at
runtime; live Vercel sign-in, Intelligence Chat and Billing; live database
migrations 0015–0025.

## Roadmap — not implemented (labels kept, not softened)
Live GIS; real CAD/BIM authoring; photoreal rendering; 3D/MEP solid clash;
structural analysis engine; live supplier/market feeds; live payment
provider connection; regional non-NGN pricing; MFA; email verification;
streaming AI; document contents in AI context; automated backup/restore;
external error alerting; httpOnly-cookie sessions (the runtime has no
httpOnly-cookie channel — disclosed in-app).

## Decision left with the founder
The eight phases are complete in the sandbox with the limitations above
stated plainly. The next step — GitHub/Vercel sync with `migrate-live`, then
live verification of sign-in, Intelligence Chat and Billing — happens only
when the founder says go.
