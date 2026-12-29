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
`package.json`) fetches the eight files too large to upload through the
Vercel connector — `server/src/actions.ts`, `server/src/schema.ts` and the three `client/dist/`
files, plus `client/src/cover-images.ts`, `client/src/render-images.ts` and
`client/src/reference-images.ts` — from raw.githubusercontent.com, pinned to one commit SHA in
that script; update the SHA there whenever the client is rebuilt or
`actions.ts` or `schema.ts` changes. `client/src/cover-images.ts` (575 KB, incl. the command-centre image) is one of the fetched files, also fetched at build: the connector's upload takes file
contents as one CLI argument capped at ~128 KB, so it can never be
uploaded through the connector — do not put it back in the upload
manifest expecting it to upload; the build fetch is the route.
The same applies to `client/src/example-images.ts` (~2 MB of base64
example/group images). Since the EXAMPLE images round the client is
code-split (`splitting: true` in `scripts/build-client.mjs`): the
lazily imported image module becomes a separate
`assets/example-images-*.js` chunk and the lazy routes become their own
chunks, so the dist is ~62 hashed files, not one bundle. The build
writes `client/dist/manifest.json` listing them, and
`scripts/sync-from-github.mjs` fetches the manifest first and then every
file it lists — never hardcode chunk names there. The per-call GitHub
snapshot-push request cap is ~5 MB (a 6.4 MB single bundle failed HTTP
413), so push the chunks in several calls of under ~5 MB each.
`@hatch/space-sdk` is deliberately NOT in this package.json: it is a
devDependency of the Hatch Space only, pointing at a Hatch-local
`file:` tarball that does not exist on Vercel's builders, and `npm
install` there fails on it (even with `--omit=dev`, npm still resolves
it). The Vercel build and runtime never import it — the client is
prebuilt and fetched from GitHub, and the server uses `./vercel-shim`
instead. Local client rebuilds (`bun ./scripts/build-client.mjs`)
still need it in `node_modules/@hatch/space-sdk`; if it is missing,
extract the tarball there directly without touching package.json:
`mkdir -p node_modules/@hatch && tar xzf
/opt/hatch/skills/spaces/ts-runtime/dist/space-sdk.tgz -C
node_modules/@hatch && mv node_modules/@hatch/package
node_modules/@hatch/space-sdk`. Never re-add it to package.json or
the next Vercel deploy breaks the same way. It then runs `setup-db.mjs --if-missing`, which
creates the database in the Blob store only on the very first deploy
and never wipes live data on redeploys. The server
(`server/src/actions.ts`, 269 actions as of the Phases 1–8 sync,
2026-12-23, migrations 0001–0036) is unchanged from the Hatch Space apart from its import of
`./vercel-shim`, the explicit `.js` import extensions, and the
founder-email owner rule; it runs on Vercel through `api/actions.ts`.
The same import adaptation applies to `server/src/payments.ts` and
`server/src/weather.ts` (`./vercel-shim.js` for the `Ctx` type).
`client/src/logo-images.ts` (official logo as base64 data URIs, ~440 KB)
and `client/src/division-images.ts` (skyscraper + office for DivisionHeader,
~291 KB) are generated the same way and are fetched at Vercel build time
like the other large files (see `scripts/sync-from-github.mjs`) — both are
over the connector's ~128 KB per-argument upload cap, so they can never be
uploaded through the connector. `client/src/AppIcons.tsx` renders the
official logo from `./logo-images` (full + compact variants, same props as
the Space); `client/src/DivisionHeader.tsx` takes five arts from
`./cover-images` and the two example arts from `./division-images` (never
a static import of `./example-images` there — App.tsx imports the header,
so that would inline ~2 MB into the main bundle). `client/src/Structures.tsx`
keeps the Space content but loads `./example-images` with a dynamic import
(exactly as `covers.tsx` does). `client/src/divisions/Build.tsx` takes the
construction cover straight from `./cover-images` because the port's
`covers.tsx` cannot export the sync `COVERS` map. `client/src/covers.tsx`
and `client/src/Landing.tsx` keep their base64 adaptations (see above).
`server/src/intelligence.ts` (Phase 2) has no imports and is copied
as-is. `client/src/covers.tsx` and `client/src/Landing.tsx` differ
from the Space on purpose: they use the five covers as base64 data
URIs from `client/src/cover-images.ts` (regenerated from the Space's
`*-1024.webp` files) instead of binary `.webp` imports, because the
GitHub snapshot push accepts UTF-8 text only. `client/src/assets/fonts/`
is a build-time input only — the fonts are inlined into the built CSS;
never commit or upload the `.woff2` files. `scripts/build-client.mjs`
also rewrites the PDF.js asset root in the bundled JS to the public
jsDelivr copy of the same pdfjs-dist version (the 194 binary asset
files cannot go through the snapshot push either).

Database: the SQLite file lives in a private Vercel Blob store
(`archsphere/app.db`). Set it up once with
`BLOB_READ_WRITE_TOKEN=... bun ./scripts/setup-db.mjs`. Never commit a
live database, a payment key, or any secret. For schema changes on a
live database, use `scripts/migrate-live.mjs` (run from the `build`
script after `setup-db.mjs --if-missing`): it downloads the live file,
backs it up in the Blob store, applies only pending migrations, and
uploads it back only when something changed. Never run `setup-db.mjs`
without `--if-missing` against the live database — it replaces the
whole file. The migrate logic was verified locally on 2026-12-23
against a simulated 0014 database (0014 → 0036, marker row preserved,
re-run a no-op) before first use.

Turso (2026-12-29): when `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` are set, `server/src/vercel-db.ts` uses the hosted libsql/Turso database and Blob sync/flush become no-ops; `scripts/build-db.mjs` migrates Turso at build time instead of the Blob file, `scripts/migrate-turso.mjs` migrates an empty Turso database, and `scripts/copy-blob-to-turso.mjs` copies live Blob data into it (verified row counts, never writes to Blob). The build-time copy runs with `--skip-if-nonempty`: the first deploy copies (Turso holds only the 2 migration-seeded `acceptance_records` rows from 0031, which do not count as data), every later deploy logs "Turso already has data — skipping copy" and exits 0 without downloading the Blob file or writing a backup, so redeploys never duplicate or wipe data; a failed copy aborts the build. The readiness/emptiness check runs before any Blob download, and the copy core is exported for tests (`tests/copy-blob-to-turso.test.mjs`, local file: databases only). Migrations in `drizzle/` are synced to 0050. The Hatch Space itself still runs on its local app.db (the SDK owns `ctx.db`); Turso only takes effect in this Vercel port.

Two fixes made while deploying (2026-12-22) — keep them:
- Server imports use explicit `.js` extensions (Node ESM); Bun resolves
  them to the `.ts` files, so the code still loads under Bun.
- Private-blob downloads need the token: `fetch(downloadUrl, { headers:
  { authorization: `Bearer ${BLOB_READ_WRITE_TOKEN}` } })`. A bare fetch
  of a private blob's downloadUrl returns 403.
- Redeploy rule: regenerate `/tmp/deploy-args.json` from the upload
  manifest before EVERY `create_deployment` call, or the deployment
  silently reuses the old file SHAs.
