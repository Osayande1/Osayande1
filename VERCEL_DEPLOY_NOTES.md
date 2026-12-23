# Deploying ARCHSPHERE to Vercel — status

## Status: SYNC 0036 PREPARED — NOT YET PUSHED OR DEPLOYED

This sync (live Hatch Space tree 2026-12-23, migrations 0001–0036, 269 actions,
Phases 1–8 of the redesign directive) is **staged and verified in the
sandbox only**. Nothing has been pushed to GitHub and nothing has been
deployed to Vercel. That step needs the founder's separate explicit
approval.

Live state right now: https://archsphere-odj2.vercel.app
(Vercel project `archsphere`, team ODJ) still runs the Phases 1–6 code
(GitHub head `356a6fd9`), and its live database is still on migration
**0014**. The Vercel port lives in `vercel/` in this repo — see
`vercel/README.md` for the full picture.

How the port works, in brief:

1. **Server actions use `@hatch/space-sdk`.** `vercel/server/src/vercel-shim.ts`
   provides the same surface on Vercel. `vercel/api/actions.ts` is a single
   serverless function speaking the same `{ action, args }` wire format.
2. **Database is a local SQLite file on Hatch.** On Vercel it lives in a
   private Vercel Blob store (`archsphere/app.db`); the function downloads it
   to `/tmp` per invocation and uploads it back after writes.
3. **Client build is Bun + the Hatch SDK.** The client is prebuilt locally
   (`bun ./scripts/build-client.mjs` in `vercel/`) and committed as
   `vercel/client/dist/`; Vercel serves it as a static site. The Vercel build
   step (`node scripts/sync-from-github.mjs`, from the `build` script) fetches
   the files too large for the connector upload — `server/src/actions.ts`
   and the `client/dist/` files — from raw.githubusercontent.com, pinned to
   the commit SHA in that script; update the SHA there whenever the client is
   rebuilt or `actions.ts` changes.

## Migrations on the live database

`vercel/scripts/setup-db.mjs --if-missing` (in the build) creates the
database in the Blob store only on the very first deploy and never touches
an existing one. Migrations 0015–0036 (22 migrations: Phases 1–6 plus
0021–0025, 0026–0030 and 0031–0036) are applied to the live database by
`vercel/scripts/migrate-live.mjs`, also run from the `build` script: it
downloads the live database, backs it up in the Blob store
(`archsphere/app.db.backup-<timestamp>`), applies only the pending
migrations with Drizzle's incremental migrator, and uploads it back —
uploading only when something actually changed. It never wipes live data.
The 0014 → 0036 path was verified in the sandbox on 2026-12-23 against a
simulated 0014 database (marker row preserved, re-run a no-op). Never run
`scripts/setup-db.mjs` without `--if-missing` against the live database:
it replaces the whole file.

The build command in `vercel/package.json` is:

```
node scripts/sync-from-github.mjs && node scripts/setup-db.mjs --if-missing && node scripts/migrate-live.mjs
```

`migrate-live` is wired into it — migrations run on every deploy.

## Before the deploy (checklist)

- **Founder email:** the Vercel port recognises the founder by the
  `FOUNDER_EMAIL` environment variable (the Hatch runtime instead
  recognises the Space owner). Confirm `FOUNDER_EMAIL=fataiogianalu@gmail.com`
  is set in the Vercel project's environment variables; without it the
  founder's account signs in as an ordinary Explorer user and every
  founder-only action refuses them. Verified in the sandbox with the
  variable set (founder) and unset (correctly refused).
- **`sync-from-github.mjs` COMMIT:** after the GitHub push lands, set the
  pinned `COMMIT` in `vercel/scripts/sync-from-github.mjs` to the new push
  SHA (it is a `__NEW_PUSH_SHA__` placeholder in this staged package) and
  push that one-line change as a second commit, exactly as was done for
  the Phases 1–6 sync. The build fetches the large files from that commit.
- The project is **not yet git-linked**: Vercel needs a GitHub Login
  Connection before it can link the repo. Until then deploys are manual
  uploads as before.

## What is needed to redeploy

- The Vercel connector (project `archsphere`), so the deployment can be
  created from the port directory.
- No payment provider is connected: paid plans are invoice-first and
  activate only when payment is confirmed. Paystack (primary, NGN) and
  Flutterwave are built in; connecting one needs the founder's own
  publishable key pasted in Billing/Administration. Secret keys are
  rejected and never stored. No key of any kind is in this repo.

## Verify after a redeploy

- Landing page loads (HTTP 200).
- Sign-up creates an account; sign-in returns a session.
- Intelligence Chat answers the bungalow question from project facts.
- Billing shows Paystack/Flutterwave NOT CONNECTED and the plan catalogue
  with the 15% annual discount (never 50%).
- Founder sign-in with fataiogianalu@gmail.com shows "Founder — full access".
- Migrations applied: the live database journal shows 36 migrations
  (0014 → 0036), with pre-existing live data intact.
