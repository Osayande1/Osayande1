# Deploying ARCHSPHERE to Vercel — honest status

## Status: NOT deployed yet

The code in this repo is a Muse (Hatch) TypeScript Space. It cannot be
dropped onto Vercel unchanged, for three concrete reasons:

1. **Server actions use `@hatch/space-sdk`.** The client calls the server
   through the Hatch action bridge (`POST ./actions`, session token in
   localStorage). Vercel has no such bridge; the actions in
   `server/src/actions.ts` would need to become Vercel serverless functions
   (or a small API server) with their own auth.
2. **Database is a local SQLite file** (`app.db`, Drizzle + libsql). Vercel
   functions are stateless and have no writable local file. The schema in
   `server/src/schema.ts` and migrations in `drizzle/` need a hosted
   libsql/Turso (or equivalent Postgres) database, plus a `DATABASE_URL`
   environment variable.
3. **Build tooling is Bun + `@hatch/space-sdk`** (`file:` dependency on the
   Hatch runtime, `bunfig.toml`, `client/build.mjs` using the SDK's
   `buildClient()`). Vercel's default Node build would need a custom build
   command and the SDK replaced or vendored.

## What a Vercel port involves (not done)

- Build the React client to static files (it is already a Vite-style bundle
  via the SDK; the entry is `client/dist/index.html`).
- Re-host every action in `server/src/actions.ts` as API routes with
  session auth equivalent to the current token flow.
- Point Drizzle at a hosted database and run migrations 0001–0014 there.
- Set environment variables for the database URL (and, only when the
  founder connects one, the payment provider publishable key — never a
  secret key in the repo or in client code).
- Verify sign-up/sign-in, project creation, Intelligence Chat, Billing and
  weather end-to-end on the live URL before calling it live.

## What is needed from the founder first

- A Vercel account connected to Muse (Vercel connector), so the project
  can be created and deployed from this repo.
- A decision on the hosted database (e.g. Turso free tier) for the port.

No live Vercel URL exists yet. Do not claim one until the port above is
built and the deployed URL has been opened and checked.
