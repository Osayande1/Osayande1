# ARCHSPHERE on Vercel

AI-powered architecture, engineering and construction (AEC) platform —
one connected ecosystem for planning, design, engineering, costing,
procurement, construction and building operations. This directory is the
**Vercel port** of the Hatch TypeScript Space of the same name. The
Hatch Space remains the source of truth for the app; this port adapts
it to run on Vercel without changing what the app does.

Seven divisions: Intelligence (AI agents + chat), Site (land/GIS/
feasibility, real Open-Meteo weather), Studio (plans, elevations,
sections, BIM explorer), Engineering (calculation sheets, clash/
setback checks), Build (BOQ, cost, schedule, procurement), Connect
(firms, suppliers, marketplace), Twin (digital twins, assets,
maintenance).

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
  provider is connected: paid plans are invoice-first and activate only
  when payment is confirmed. Paystack (primary, NGN) and Flutterwave are
  built in; connecting one needs the founder's own publishable key
  (`pk_test_`/`pk_live_` or `FLWPUBK_TEST-`/`FLWPUBK-`) pasted in
  Billing/Administration. Secret keys are rejected and never stored.

## How the port works

The Hatch Space cannot run on Vercel unchanged, for three reasons, and
each is handled here:

1. **Server actions use `@hatch/space-sdk`.** `server/src/vercel-shim.ts`
   provides the same surface (action definitions, context, zod) on
   Vercel. `api/actions.ts` is a single serverless function that speaks
   the same `{ action, args }` → `{ data }` / `{ error }` wire format
   the client already uses, so the client is unchanged. All 269 actions
   run through it, unmodified apart from the import lines, the
   `./intelligence` import, and one founder rule (below).
2. **Database is a local SQLite file.** Vercel functions are stateless,
   so the SQLite file lives in a private Vercel Blob store
   (`archsphere/app.db`). The function downloads it to `/tmp` on each
   invocation and uploads it back after writes
   (`server/src/vercel-db.ts`). Migrations 0001–0030 are applied once by
   `scripts/setup-db.mjs` on the very first deploy; later migrations are
   applied to the live database, without wiping it, by
   `scripts/migrate-live.mjs` (see Deploying). Honest limit: two writes
   at the exact same moment can race (last upload wins). A busy
   production deployment should move to a hosted libsql/Turso database
   instead.
3. **Client build is Bun + the Hatch SDK.** The client is prebuilt here
   (`bun ./scripts/build-client.mjs`) and committed as `client/dist/`,
   so Vercel serves it as a static site with no build step. The 5
   cover images travel as base64 data URIs in
   `client/src/cover-images.ts` (the GitHub snapshot push accepts UTF-8
   text only, so no binary image files can go through it) and are
   bundled into the JS; the fonts are inlined into the CSS the same
   way. The PDF viewer fetches its cmap / standard-font / wasm assets
   on demand from the public jsDelivr copy of the same pdfjs-dist
   version (see `scripts/build-client.mjs`); the worker itself is
   bundled into the JS.

Other port pieces:

- **Blobs (document uploads):** `server/src/vercel-blobs.ts` stores
  files in the same private Blob store; download links are short-lived
  signed URLs.
- **AI (Intelligence chat, briefs):** the Hatch runtime's managed model
  does not exist on Vercel. `server/src/vercel-inference.ts` uses
  OpenAI when `OPENAI_API_KEY` is set in the project environment, and
  otherwise answers deterministically from the question and the project
  facts already in the prompt — a real programme-level answer, never
  invented prices, codes or approvals, and labelled guidance, never
  certification.
- **Founder:** on Hatch the founder is recognised by the viewer. On
  Vercel there is no viewer, so the account whose email matches
  `FOUNDER_EMAIL` (fataiogianalu@gmail.com) is treated as the platform
  owner, with full access and no plan limits, exactly as on Hatch.
  Everyone else signs up as a normal user on their own workspace.

## Environment variables (Vercel project settings)

- `BLOB_READ_WRITE_TOKEN` — injected automatically when the Blob store
  is linked to the project. Required for the database and documents.
- `FOUNDER_EMAIL` — `fataiogianalu@gmail.com`. Required for founder access.
- `OPENAI_API_KEY` — optional. Without it the chat uses the
  deterministic fallback. Never commit a key; set it in Vercel only.
- `BLOB_DB_PATHNAME` — optional, default `archsphere/app.db`.
- `TURSO_DATABASE_URL` — the hosted database URL, e.g. `libsql://archsphere-<username>.aws-eu-central-1.turso.io`. When set (with `TURSO_AUTH_TOKEN`), the app uses Turso instead of the Blob file. Set it only for the cutover (see below).
- `TURSO_AUTH_TOKEN` — the Read & Write Turso token for that database (never expires if created that way). Secret: Vercel only, never in chat or code. Required for remote Turso URLs.

## Turso cutover (live sign-up fix)

The Blob file is the unit of persistence, so parallel sign-ups can
race and erase each other (the live bug: 2 of 5 parallel sign-ups
lost). Turso is a real server-side database, so concurrent writers
are serialised there and a sign-up cannot be overwritten by another
request's file upload. The founder's Turso database is named
`archsphere` (AWS EU Central, Frankfurt).

Cutover steps, in order — do not skip the verification step:
1. In Vercel → Project Settings → Environment Variables, add
   `TURSO_DATABASE_URL` (the libsql:// URL) and `TURSO_AUTH_TOKEN`
   (the Read & Write token), for Production. Do not paste either
   value in chat, email or code.
2. From the port root, run `node scripts/migrate-turso.mjs` — it
   applies migrations 0001–0050 to the empty Turso database
   (idempotent; a re-run is a no-op). Note: migration 0031 seeds 2
   rows into `acceptance_records`, so a freshly migrated Turso
   database is not literally empty — the copy treats those seed
   rows as empty (see `MIGRATION_SEEDED_TABLES` in
   `scripts/copy-blob-to-turso.mjs`).
3. Copy the live data. The deploy does this automatically: the
   build step (`scripts/build-db.mjs`) runs
   `scripts/copy-blob-to-turso.mjs --skip-if-nonempty` after the
   migration, whenever `BLOB_READ_WRITE_TOKEN` is set (Vercel
   injects it when the Blob store is linked). On the first deploy
   Turso holds only the migration seeds, so the live rows move
   over; on every later deploy Turso already has data, the copy
   logs `Turso already has data — skipping copy` and exits 0, so a
   redeploy never duplicates or wipes data. A failed copy aborts
   the build. To run the copy by hand instead, run
   `node scripts/copy-blob-to-turso.mjs` — it checks Turso is
   migrated and empty *before* downloading the live Blob file
   (read-only, after writing a timestamped backup to the Blob
   store), refuses unless Turso is migrated and empty, copies
   every table (shared columns only — migrations 0040–0050 only add
   columns), then verifies per-table row counts and foreign keys.
   Document files stay in the Blob store; only their rows move.
   `--dry-run` counts without copying; `--skip-if-nonempty`
   exits 0 when Turso already has data instead of refusing.
4. Deploy (the build step now runs `scripts/build-db.mjs`, which
   migrates Turso and copies the Blob data when the variables are
   set, and leaves Blob alone). If `BLOB_READ_WRITE_TOKEN` is
   absent the build only migrates and warns — Turso then holds no
   live data until a deploy with the token runs the copy.
5. Verify on the live app before announcing it: sign up a test
   account, then fire at least 10 simultaneous sign-ins — all must
   survive, with the account still present afterwards. Sign-in is
   only "fixed" when the founder confirms it on his phone.
6. Rollback: remove the two Turso variables and redeploy — the app
   falls back to the Blob database exactly as before (the Blob file
   was never modified by the cutover; the backup in step 3 is the
   restore point).

## What is NOT in this repo

- Any secret or publishable payment key. None is connected; none is
  stored in this code. Only placeholder patterns (`pk_test_…`) and
  validation rules appear in the payments code.
- `node_modules/`, `.vercel/`, build caches.
- The live database file — it lives in the Blob store, never in git.

## Deploying

Vercel project `archsphere` (team ODJ, `prj_ey0XLU7Mmi1oZ5bujrNtPQ44RWRs`)
is deployed from this directory's files, uploaded through the Vercel
connector (it is **not yet git-linked**: Vercel needs a GitHub Login
Connection on the account before it can link the repo — add it in
Vercel Settings → Git, then the project can switch to a git-linked
deploy from this repo's `vercel/` directory and push-to-`main` will
deploy). Until then, redeploy by uploading the changed files and
creating a deployment.

The client is prebuilt: after changing client code, run
`bun ./scripts/build-client.mjs` in this directory and commit
`client/dist/` to GitHub. The Vercel build step
(`node scripts/sync-from-github.mjs`, from the `build` script) fetches
the eight files too large for the connector upload — `server/src/actions.ts`,
`server/src/schema.ts`, `client/src/cover-images.ts`,
`client/src/example-images.ts`, `client/src/logo-images.ts`,
`client/src/division-images.ts`, `client/src/render-images.ts` and
`client/src/reference-images.ts` — from raw.githubusercontent.com,
pinned to the commit SHA in that script; update the SHA there whenever
the client is rebuilt or `actions.ts` changes. It then runs
`scripts/setup-db.mjs --if-missing`, which creates the database in the
Blob store only on the very first deploy and never wipes live data on
redeploys, followed by `scripts/migrate-live.mjs`, which applies any
pending migrations to the live database (backing it up in the Blob
store first) and uploads it back only when something changed. After
changing migrations, run `scripts/setup-db.mjs` only for a fresh
database — never against a live database with user data; the live path
is `migrate-live.mjs`.

Port-only adaptations (the Hatch Space stays the source of truth; these
files differ from it on purpose): `server/src/actions.ts`,
`server/src/payments.ts`, `server/src/weather.ts` (SDK import replaced
by `./vercel-shim.js`, explicit `.js` import extensions, founder-email
owner rule in `actions.ts`); `client/src/covers.tsx` and
`client/src/Landing.tsx` (cover images from `./cover-images` base64
data URIs instead of binary `.webp` files); `client/src/cover-images.ts`
itself (generated from the Space's `*-1024.webp` covers, plus the
`workspaceHome` image); `client/src/logo-images.ts` (official logo as
base64 data URIs, used by `AppIcons.tsx` for the BrandMark) and
`client/src/division-images.ts` (skyscraper + office for `DivisionHeader.tsx`,
kept out of `./example-images` so the main bundle stays small);
`client/src/Structures.tsx` (example images via dynamic import, as in
`covers.tsx`) and `client/src/divisions/Build.tsx` (construction cover
straight from `./cover-images`, since the port's `covers.tsx` cannot
export the sync `COVERS` map);
`client/src/assets/fonts/` (build-time input only — the fonts are
inlined into the built CSS and the `.woff2` files are never committed
or uploaded). Re-syncing from the Space must re-apply these; see
`AGENTS.md`.
