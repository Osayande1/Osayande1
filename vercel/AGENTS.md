# Building this Vercel port

This directory is the **Vercel port** of the ARCHSPHERE Hatch Space —
it is NOT the live Hatch Space itself (that lives in
`~/workspace/ts-spaces/archsphere/` and is built only through the
web-artifact tools). Do not edit the live Space from here, and do not
run anything against its `app.db`.

Build the client here with `bun ./scripts/build-client.mjs` (Bun +
Tailwind, same configuration the Hatch SDK uses) and commit the
resulting `client/dist/` — Vercel serves it as a static site with no
build step. The server (`server/src/actions.ts`, 167 actions) is
unchanged from the Hatch Space apart from its import of
`./vercel-shim` and the founder-email owner rule; it runs on Vercel
through `api/actions.ts`.

Database: the SQLite file lives in a private Vercel Blob store
(`archsphere/app.db`). Set it up once with
`BLOB_READ_WRITE_TOKEN=... bun ./scripts/setup-db.mjs`. Never commit a
live database, a payment key, or any secret.
