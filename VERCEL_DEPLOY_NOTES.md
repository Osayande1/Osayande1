# Deploying ARCHSPHERE to Vercel — status

## Status: DEPLOYED

Live URL: https://archsphere-odj2.vercel.app (Vercel project `archsphere`,
team ODJ). The Vercel port lives in `vercel/` in this repo — see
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
an existing one. Migrations 0015–0020 (Phases 1–6) are applied to the live
database by `vercel/scripts/migrate-live.mjs`, also run from the `build`
script: it downloads the live database, backs it up in the Blob store
(`archsphere/app.db.backup-<timestamp>`), applies only the pending
migrations with Drizzle's incremental migrator, and uploads it back —
uploading only when something actually changed. It never wipes live data.
Never run `scripts/setup-db.mjs` without `--if-missing` against the live
database: it replaces the whole file.

## What is needed to redeploy

- The Vercel connector (project `archsphere`), so the deployment can be
  created from the port directory. The project is **not yet git-linked**:
  Vercel needs a GitHub Login Connection before it can link the repo.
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
