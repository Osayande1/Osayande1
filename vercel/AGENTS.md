# Building this Vercel port

This directory is the **Vercel port** of the ARCHSPHERE Hatch Space —
it is NOT the live Hatch Space itself (that lives in
`~/workspace/ts-spaces/archsphere/` and is built only through the
web-artifact tools). Do not edit the live Space from here, and do not
run anything against its `app.db`.

Build the client here with `bun ./scripts/build-client.mjs` (Bun +
Tailwind, same configuration the Hatch SDK uses) and commit the
resulting `client/dist/` to the GitHub repo. The Vercel build step
(`node scripts/sync-from-github.mjs`, run from the `build` script in
`package.json`) fetches the four files too large to upload through the
Vercel connector — `server/src/actions.ts` and the three `client/dist/`
files — from raw.githubusercontent.com, pinned to one commit SHA in
that script; update the SHA there whenever the client is rebuilt or
`actions.ts` changes. It then runs `setup-db.mjs --if-missing`, which
creates the database in the Blob store only on the very first deploy
and never wipes live data on redeploys. The server
(`server/src/actions.ts`, 167 actions) is unchanged from the Hatch
Space apart from its import of `./vercel-shim` and the founder-email
owner rule; it runs on Vercel through `api/actions.ts`.

Database: the SQLite file lives in a private Vercel Blob store
(`archsphere/app.db`). Set it up once with
`BLOB_READ_WRITE_TOKEN=... bun ./scripts/setup-db.mjs`. Never commit a
live database, a payment key, or any secret.

Two fixes made while deploying (2026-12-22) — keep them:
- Server imports use explicit `.js` extensions (Node ESM); Bun resolves
  them to the `.ts` files, so the code still loads under Bun.
- Private-blob downloads need the token: `fetch(downloadUrl, { headers:
  { authorization: `Bearer ${BLOB_READ_WRITE_TOKEN}` } })`. A bare fetch
  of a private blob's downloadUrl returns 403.
- Redeploy rule: regenerate `/tmp/deploy-args.json` from the upload
  manifest before EVERY `create_deployment` call, or the deployment
  silently reuses the old file SHAs.
