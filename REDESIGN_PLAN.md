# ARCHSPHERE — Redesign Plan (Phases 2–8)

**Status:** Phase 1 foundation, new directive (23 sections, Phases 1–8), 2026-12-23.
**Audit:** `~/workspace/archsphere-audit/AUDIT_REPORT_2026-12-23_NEW_DIRECTIVE.md`
(read first — this plan does not redo the audit).
**Design direction:** `DESIGN_SYSTEM.md`. **Backgrounds:** `BACKGROUND_DESIGN.md`.
**Code:** Hatch Space `archsphere` — 211 server actions, migrations 0001–0020,
~12,430-line `server/src/actions.ts`.

Rule for the whole redesign: **do not rebuild from scratch.** Inspect the
existing codebase, architecture, database and deployment first; preserve
working features; fix in place. The audit found a substantially real platform,
not a demo shell — the redesign makes it consistent, themed and provable, it
does not replace it.

---

## 1. Navigation architecture

One shell, one project record, one status language. The frame is `Shell.tsx`,
driven by `App.tsx` hash routing.

### 1.1 The shell (existing — keep, restyle in Phase 2)

```
┌──────────────────────────────────────────────────────────────────┐
│ Command bar: brand · breadcrumb · project switcher · search ⌘K   │
│              focus · New project · sign-in · bell · help · profile│
├──────────┬──────────────────────┬────────────────────────────────┤
│ Module   │ Project browser /    │  Workspace (scrolling)         │
│ rail     │ model tree           │  · Command Centre / dashboard  │
│ 78px     │ 254px · ≥1536px      │  · 11 project tabs             │
│ ≥1024px  │ (hidden in focus     │  · division views              │
│          │  mode)               │  · admin / billing / market /  │
│          │                      │    design / standards / roadmap│
├──────────┴──────────────────────┴────────────────────────────────┤
│ Status bar: RECORD LIVE · module · project · stage · model ·     │
│ budget · overdue · reviews · units · AI ≠ APPROVAL               │
└──────────────────────────────────────────────────────────────────┘
Phone (<1024px): 5-item tab bar (Home · Projects · Model · Build ·
More) + "All modules" bottom sheet; command bar wraps to two rows
(switcher + search share a full row, half each).
```

- **Module rail:** Home, Projects, seven divisions (01–07), Connected,
  Impact, Field, Design, Market, Billing, Standards, Integrations,
  Roadmap, Admin/Account, Launch page. Badges count overdue attention
  (red) or pending impacts (bronze). Active item: accent tint + bronze bar.
- **Project browser / model tree:** current project (stage, health, model,
  BOQ), Model Tree (Overview, Project record, Documents, Connected,
  Impact & Graph, Field, Design Studio, Market, Billing, Standards,
  Integrations), seven divisions, project list. Footer: live dot,
  "ONE RECORD · METRIC · {currency}", "AI GUIDANCE IS NOT PROFESSIONAL
  APPROVAL".
- **Command bar:** brand (phone), breadcrumb `ARCHSPHERE / {view} /
  {project}`, project switcher, global search, focus-mode toggle (≥1536 px),
  New project, Sign in / Sign up (signed out), bell, help, profile.
- **Phone tab bar:** fixed bottom, 5 items, `pb-safe`; "More" opens the
  all-modules sheet.
- **Status bar:** permanent, mono 9.5 px, always visible on desktop;
  the single most honest line in the app.

### 1.2 Project switching

- Switcher in the command bar + project list in the browser + project
  cards on the dashboard. Switching preserves the current tab
  (`onSwitchProject` → `openProjectTab(id, currentTab)`).
- Current project id persists in `localStorage["archsphere-current-project"]`.
- A division opened with no project selected asks the user to pick one
  (`NeedsProject`) instead of opening an empty imitation.
- Deleting a project falls back cleanly to the first remaining project.

### 1.3 Global search

- Ctrl/⌘K focuses the search box; 220 ms debounce; minimum 2 characters.
- Searches projects, tasks, notes, briefs, documents, revisions, approvals,
  issues, RFIs, change events, field records, BOQ lines, rooms, elements,
  assets, parcels, calculations, quotations, impact trail, firms, priced
  materials (`searchWorkspace`).
- Results deep-link to the record (`onPick(projectId, tab)`). Kind filter
  chips. Desktop dropdown / phone bottom sheet. Nothing is searched that
  is not recorded.

### 1.4 Notifications

- Derived attention feed only: overdue / soon (≤7 days) / upcoming
  (≤30 days) across tasks, programme, procurement, servicing, warranties,
  quotation rounds, quote expiry, certified valuations, invitations,
  downstream reviews, risks, submittals, approvals, target dates.
- Bell badge = overdue count. Panel lists at most 15, deep-links to the
  owning tab. Empty = "Nothing needs attention in the next 30 days."
- No push, no email, no invented items.

### 1.5 Profiles, settings, help

- **Profile menu:** identity (initials, name, profession, project count),
  workspace-privacy note, navigation shortcuts (Intelligence chat, Billing,
  Design Studio, Market, Administration/Your account, Roadmap, Ecosystem
  home, Projects), Launch page, Sign out / Sign in / Sign up, and the
  **theme toggle** (Dark / Light, Phase 1).
- **Help menu:** "How ARCHSPHERE is organised" + the four professional
  trust principles (AI proposes, people approve; data stays yours;
  everything traced; country-aware, never assumed) + links to Roadmap and
  Administration.
- **Settings:** no separate settings screen yet — account settings live in
  AccountPage (profile, password, session); Administration holds accounts,
  roles, audit and export (founder). A dedicated Settings view is Phase 2
  work if the profile menu outgrows its sheet.
- Menus are dropdowns on desktop, full-width bottom sheets on phone;
  Escape closes; overlays never move the scroll underneath.

### 1.6 Routing

Hash routing (`App.tsx`): `#/` landing, `#/home`, `#/projects`,
`#/project/{id}/{tab}`, `#/intelligence`, `#/field`, `#/connect`,
`#/admin`, `#/billing`, `#/market`, `#/design-studio`, `#/standards`,
`#/integrations`, `#/roadmap`, `#/signup`, `#/signin`, `#/account`,
`#/projects/new`, `#/division/{id}`. Refresh, back/forward and pasted
links restore the exact view. Signed-out deep links remember their target
and land there after sign-in.

---

## 2. Phase 2–8 roadmap (in order)

### Phase 2 — Core redesign (next)

1. **Light theme completion:** migrate the hardcoded dark shell surfaces
   (rail, browser, command bar, status bar, phone tab bar) to tokens so
   the light theme covers the whole frame, not just token-driven panels.
2. **Token migration:** hardcoded hexes → tokens, most-used first
   (`#2fb6d9` ×246, `#dcb87a` ×205, `#c19a5b` ×193, `#e8a13a` ×174,
   `#7fd4ec` ×161; 1,744 occurrences across 56 files). Add
   `--accent-soft` (dark `#7fd4ec`, light `#0b5a73`) and semantic
   success/danger/warning-text tokens. Delete dead `dark:` variants.
3. **Landing / auth / onboarding / Command Centre / workspace restyle**
   to `DESIGN_SYSTEM.md`: consistent panels, buttons, tables, forms;
   four-step onboarding kept; no layout change that breaks a working flow.
4. **Architectural backgrounds everywhere:** apply `.bg-blueprint`,
   `.bg-drafting`, `.bg-contour` per `BACKGROUND_DESIGN.md` §5.
5. **Responsive re-verification:** 390 px phone in both themes; 1024 px
   and 1536 px breakpoints; safe areas; 44 px targets.
6. **Acceptance:** every surface readable in both themes (4.5:1 body
   text); toggle persists; no dead buttons; no console errors; sign-in
   and dashboard still work.

### Phase 3 — Seven division environments

1. Distinct environment per division: division header (code, name,
   tagline, stages), division background (`BACKGROUND_DESIGN.md` §5),
   division-specific empty states.
2. Depth within honest limits: Studio 2D/3D from real rooms; Engineering
   preliminary calcs with named checker; Site real weather/climate +
   feasibility; Build BOQ/procurement/scheduling; Connect directory +
   marketplace; Twin assets/handover.
3. No new fake capability: live GIS, true CAD/BIM authoring, photoreal
   rendering and 3D solid clash stay roadmap, labelled as such.

### Phase 4 — Platform intelligence / integration

1. Prove the cross-division flows with the **17-step workflow test**
   (account → organisation → project → site → design → model →
   engineering review → quantities → BOQ → material prices → cost
   estimate → quotations → procurement → construction → inspections →
   handover → Twin) as one end-to-end pass in the sandbox.
2. Building Intelligence Graph, central document control (CDE), impact
   engine and timeline: verify against real records; no silent
   modification of approved work.
3. Intelligence as the central orchestration layer: 11 agents,
   project-aware, facts/assumptions/estimates separated, dated sources,
   confidence, human review; re-run the 36-question deterministic suite
   (36/36) after every significant change.

### Phase 5 — Advanced modelling / documentation

1. Interactive 3D from real rooms (orbit, zoom, layers, materials/X-ray);
   2D drawing pack + vector PDF; DXF export.
2. BIM at register level; IFC export register-only; IFC import and full
   BCF 3.0 packaging assessed honestly — built only if real, otherwise
   stays roadmap.
3. Design generation (rule-based) + downloadable plan packs: conceptual
   work never presented as construction-ready; status language enforced.

### Phase 6 — Construction / commercial intelligence — DONE (2026-12-23)

Verified in the sandbox with a real test project (cement ₦8,000 →
₦9,200, +15%): BOQ provenance/build-up/sections, frozen revision gate,
exposure +₦1.35m flagged with the approved budget unmoved until a named
approval, price alert triggered, stale/history preserved, RFQ → two
quotes → award → PO-0001 → BOQ proposal, schedule slip → Impact Engine
cost/cashflow-timing review for the QS, valuation + cost ledger records.

Built in this phase (migration 0023):

1. **Directory trust control (§3.5 closed):** `verifyDirectoryEntry` +
   verification queue. Founder, or a verifier the founder appointed in
   the founder organisation (active internal Organisation admin /
   Project lead, matched by email — own-organisation membership never
   counts), verifies/rejects/un-verifies and features **verified Premium
   Supplier listings only**. Verifier name, date and reason recorded;
   billing/audit event written; own-workspace submissions refused;
   owner identity change on a verified entry returns it to pending.
2. **Seat limits are a hard block:** internal members reserve paid
   seats from the active company plan; adding beyond seats, choosing a
   company plan below current internal members, and reducing seats
   below them are all refused. Founder exempt; external collaborators
   free and project-scoped.
3. **Extra credits not yet priced:** catalogue, Billing, Admin and the
   request action say so plainly; a request is recorded, nothing is
   charged or invoiced. No price invented.
4. **Regional pricing:** no regional price list is published; billing
   stays NGN, no invented conversions — stated in catalogue and Billing.
5. **Invoice document control:** controlled document number, version,
   review status and append-only audit history on every invoice;
   corrections bump the version with an audit event; the PDF renders
   the controlled record and prints its identity/audit summary.
6. **Price ledger completeness:** supplier location and last-confirmed
   date on prices and supplier submissions (verified submissions carry
   both into the ledger); staleness runs from last confirmation;
   exposure/re-pricing refuse cross-currency comparison instead of
   inventing a conversion; history/forecast scoped to one unit+currency.
7. **Supplier self-verification closed by account:** the submitting
   account cannot verify its own submission under an invented name.
8. Cashflow labelled an estimate with assumptions; ledger entries
   outside programme months disclosed; model-drift wall height uses
   recorded room clear heights (3 m assumption labelled when absent).

Catalogue verified exact (15% annual, totals 25,500 / 153,000 /
612,000 / 2,550,000 / 102,000 / 306,000; commissions 1–3 / 2–4 / 3–5%;
NGN, invoice-first). Paystack/Flutterwave NOT CONNECTED, checklist
undone, nothing payable online. AI suite not touched, not re-run.

### Phase 7 — Collaboration / lifecycle — DONE (2026-12-23)

Migrations 0024 (`project_access` grants + `invitations.access_level`)
and 0025 (single-use claim codes, hash-only, 14-day expiry).
Real external-collaborator login, not a pretend one: a sent/accepted
invitation (or external organisation member scoped to one project)
creates a pending grant and a single-use code shown once to the inviter
for the invitation email; the account with the invited email enters the
code on its dashboard to claim that one project only, at
viewer / contributor / approver / admin access, enforced on the server
(capability matrix + access-level ceilings + write gates). Revoking the
invitation or removing the member closes access immediately. Internal
invitations now reserve paid seats exactly like internal members
(refused beyond the active company plan; founder exempt); external
collaborators never consume a seat and never see another project, the
owner's directory, billing or workspace. Workspace-only documents stay
restricted inside a shared project; collaborators decide, review and
message in their own account name only. Dashboard/search include shared
projects, labelled; chart figures have text alternatives.

Sandbox-verified with test accounts (owner + contributor architect,
approver client, viewer, supplier, QS): seat block for internal member
and internal invitation with no company plan; external invitations
pending → active on sign-up; contributor saw only the shared project
(private project refused), messaged (author forced to account name),
completed the assigned task, was refused approval/deletion; approver
approved in own name (other-name decision refused) and was refused BOQ
editing; viewer read-only; supplier submitted a quotation into the RFQ
and was refused BOQ editing; document review approved by named approver,
workspace-only document refused, contributor decision refused; frozen
BOQ direct edit by QS collaborator refused, proposal approved only by
named approver; handover checklist + as-built room → Twin asset,
lifecycle/warranty/inspection/manual reading recorded; revocation
closed access. Activity trail records actor, project and time.

Implemented but not verified (no founder identity or active company
plan in the sandbox): founder seat exemption, active internal-member
project access, active-plan seat cap — refusal paths verified. Phase 6
founder-verification items remain implemented but not verified for the
same reason. AI suite not touched, not re-run.

### Phase 8 — Production readiness / global — DONE (2026-12-23, sandbox)

Full test pass recorded in `FINAL_ACCEPTANCE_REPORT.md`: security (rate
limit blocked the 9th attempt, session revocation, cross-workspace and
founder-only refusals), integration (live Open-Meteo Lagos weather with
workability verdict; PDF/DXF/register-level IFC4 generation verified
against real output), data integrity (persistence, isolation, frozen BOQ
refused direct edit), AI suite re-run **36/36** (deterministic
orchestration, not live-model), 17-step UAT 17/17 recorded (material
prices honest-empty), payments invoice-first with Paystack/Flutterwave
NOT CONNECTED and checkout refused, 249 countries and all project types
verified, catalogue exact at 15% annual / NGN. Honest limits kept: the
<1 MB initial JS target is not met in the Hatch artefact (~3.5 MB single
bundle), no import/restore or scheduled backup, no external alerting
(needs founder approval), founder-gated paths implemented but not
verified in the sandbox, and the live deployment unverified with its DB
likely on migration 0014 vs code 0025. In-app Roadmap and Administration
acceptance records updated to Phases 1–8. One defect fixed: server
typecheck failure in `searchWorkspace`. Nothing pushed or deployed.

1. Full test pass: security, performance, mobile, integration,
   data-integrity, AI evaluation (36-question suite + live spot checks),
   UAT, backup/restore, payment flow (invoice-first until a provider is
   connected).
2. Monitoring and alerting: platform events exist; external alerting
   (Sentry or equivalent) only if approved.
3. Global: 249 countries/territories, all project types, country-aware
   codes/costs/materials/currencies; weather for any location.
4. **Only with the user's approval:** sync to GitHub, redeploy to Vercel
   with migrations applied to the live database (`migrate-live`), and live
   verification (sign-in, Intelligence Chat, Billing). Do not push or
   deploy on autopilot — the 2026-12-23 live state is unverified and the
   live DB is likely on migration 0014 while the code is on 0025.

---

## 3. Technical problems (from the audit, 2026-12-23)

### 3.1 Fixed in Phase 1 (this round)

| # | Problem | Fix |
|---|---|---|
| P1-1 | **Self-verification bypass:** `saveMaterialPrice` accepted `verificationStatus: "verified"` + `sourceType: "verified_quotation"`; `saveDirectoryEntry` accepted `verificationStatus: "verified"` and `featured: true`; `saveProduct` allowed a price with no source. | `saveMaterialPrice` now rejects `verified`/`stale` status and `verified_quotation` source type — direct saves cap at `pending`/`unverified`; verified prices enter only via `decideSupplierSubmission`. `saveDirectoryEntry` rejects `verified`/`featured` on create and ignores both fields on update (stored values preserved). `saveProduct` requires a non-empty `source`. Client forms no longer offer the removed choices. |
| P1-2 | **`getDashboard` loaded 16 tables with no WHERE** and filtered in memory. | SQL `WHERE` by `workspaceKey` (directory, products, standards) and by project id `IN (...)` (maintenance, quote requests, quotes, valuations, invitations, impact items, impact events, risks, decisions, submittals, approvals, team members, model elements). Behaviour identical; `inArray([])` safely yields `false` when there are no projects. |

No migration was needed for these fixes (no schema change) — migration
0021 was not created.

### 3.2 Still open (Phase 2–8, in priority order)

1. **No FKs / referential integrity** — zero `references()` in schema or
   migrations; integrity depends on hand-written cascades (~45 tables) and
   `integrityReport` detection only.
2. **No transactions** — zero `db.transaction()` calls; multi-step writes
   (sign-up, delete-project cascade, checkout/award) are sequential awaits.
3. **Session token in localStorage**, 14-day bearer, no rotation/device
   binding (runtime has no httpOnly-cookie channel — disclosed in-app).
4. **Blob whole-file SQLite race on Vercel** — last upload wins; flush
   failures only logged.
5. **Billing control gaps** — `manageSubscription` reactivate flips
   cancelled→active with no invoice/payment check; `set_cycle`/`set_seats`
   updates amounts with only an unpaid invoice; founder
   `saveInvoice`/`saveSubscription` can record paid/active with arbitrary
   amounts, no payment-evidence field, no billing event on that path.
6. **Invoices outside Document Control** — receipts are client-generated
   PDFs, not controlled documents.
7. **External collaborators have no login**; seat limits advisory only.
8. **No MFA, no email verification, no breached-password screening.**
9. **Upload MIME not validated** (declared type trusted); no allowlist/scan.
10. **No rate limiting on `signUp` / `submitAccessRequest` /
    `requestPasswordReset`; no CAPTCHA on public access requests.**
11. **Founder identity on Vercel depends entirely on `FOUNDER_EMAIL`** —
    if unset/misspelled the founder silently becomes an ordinary limited user.
12. **Rendering/processing credits recorded but never consumed**; no
    published price for extra credits.
13. **Bundle:** single 3.4 MB JS + 216 KB CSS in the Hatch artefact;
    <1 MB initial JS target not met there (code-splitting exists in source).
14. **Light theme incomplete before Phase 1** — now founded (tokens +
    toggle + utilities); shell surfaces still hardcoded dark (Phase 2 §1).
15. **AI:** no streaming responses; document contents not in AI context
    (titles/category only).
16. **Backups:** founder JSON export exists; no import/restore path, no
    scheduled backup. **Monitoring:** no external alerting.

### 3.3 Design debt (Phase 2)

- ~1,744 hardcoded hex occurrences across 56 client files; tokens
  bypassed; per-file button styles; dead `dark:` variants.
- No design-system document before this round — now `DESIGN_SYSTEM.md`.
- Backgrounds only partly architectural — now `BACKGROUND_DESIGN.md`.
- `dark:` Tailwind variant applied inside `.archsphere-app` unconditionally;
  Phase 1 scopes it to `:not([data-theme="light"])`.

### 3.4 Honestly-not-implemented (do not fake)

Live GIS; real CAD/BIM authoring; photoreal rendering; 3D/MEP solid clash;
structural analysis engine; live supplier/market feeds; live payment
provider connection; in-app email/invite login for external collaborators;
regional (non-NGN) pricing; enterprise services pricing workflow; published
extra-credit pricing; cross-workspace marketplace; automated backup/restore;
external error alerting; MFA; email verification; streaming AI.

### 3.5 Follow-ups created by the Phase 1 trust fixes

- **Founder verification action for directory entries — added in
  Phase 6** (`verifyDirectoryEntry` + queue in Connect; see §2 Phase 6).
  The self-save path stays closed.
- **Existing verified/featured entries** (created before the fix) keep
  their stored status on edit, shown read-only with verifier provenance
  where recorded. Since Phase 6, changing a verified entry's name, kind
  or email returns it to pending for re-verification — a verified
  identity cannot be quietly swapped.

---

## 4. What is preserved

Working features, data, auth and integrations are **not** rebuilt, removed
or re-seeded. Specifically:

- **All 211 server actions** and their behaviour, except the two P1 fixes
  in §3.1 (which keep behaviour identical for legitimate callers).
- **All data:** every record in `app.db`; migrations 0001–0020 untouched;
  no demo/seed data added, none removed.
- **Auth:** PBKDF2-SHA256 120k, salted, timing-safe; 14-day sessions,
  hashed tokens, rotation, expired purge; sign-in rate limit 8/15 min;
  founder-issued password-reset codes; per-workspace isolation
  (`workspaceKey`) enforced server-side.
- **Integrations:** Open-Meteo geocoding/weather/2015–2024 climate;
  Paystack/Flutterwave checkout code (NOT CONNECTED — no keys, no live
  provider); document preview/download from the Blob store; PDF generation.
- **Commercial model:** catalogue exact (Explorer ₦0, Student ₦2,500,
  Professional ₦15,000, Team ₦12,000/seat min 5, Business ₦25,000/seat
  min 10, Enterprise custom; suppliers ₦0/₦10,000/₦30,000; commissions
  1–3% / 2–4% / 3–5%); **annual discount 15%, not 50%**; NGN;
  invoice-first; plan limits enforced server-side.
- **Intelligence:** 11 agents, classify→route→slice→generate, transparency
  fields, moneyGuard, certification refusal, human review, 36-question
  deterministic suite (36/36).
- **Divisions and platform systems:** BOQ/procurement/scheduling/valuations,
  Graph + Impact Engine, Document Control (CDE), Timeline/Decisions/Risks,
  Command Centre, Workspace (11 tabs, 14 stages), Twin, Material &
  Economic Intelligence, Connect directory/marketplace.
- **App shell and routing:** rail, browser, command bar, search, notifications,
  status bar, phone tab bar, hash routing, focus mode, onboarding.
- **Live deployment untouched:** no GitHub push, no Vercel deploy, no
  domain, no payment connection in this round (user instruction: hold
  until the new directive's work is fully done).

---

## 5. Acceptance (how each phase is judged)

Status vocabulary (directive §23): **Working / Partially working /
Broken / Not implemented / Implemented but not verified**.

Per phase, before it is called done:

1. The phase's named acceptance checks are run in the sandbox (build /
   typecheck, deterministic AI suite where touched, phone-width drive
   where UI changed) and recorded per feature with the test performed
   and the result.
2. No dead buttons introduced; no working feature regressed; sign-in and
   dashboard still work.
3. No invented data, suppliers, prices or projects; no claimed
   integration, calculation, AI capability, payment system or data source
   unless implemented and tested.
4. No AI calculation presented as certified engineering; no conceptual
   drawing presented as approved construction work; no silently modified
   approved information.
5. **A fix is only done when it is confirmed on the user's phone.**
   Sandbox verification is a precondition, not the confirmation.
6. Nothing goes to GitHub or Vercel, and the user is not asked to open
   the live app, until he says go.
