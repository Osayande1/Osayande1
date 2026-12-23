# Polish phase acceptance — 2026-12-23

Order honoured: polish first. No payment or integration connected, nothing
pushed to GitHub, nothing deployed to Vercel in this phase.

## What changed
- Tablet 1024px: rail 76px with complete wrapping labels, header project
  select/search balanced, status bar wraps; verified visually at exactly
  1024×768 (local Playwright harness, `.harness/polish/arch-1024.mjs`,
  stubbed action responses shaped like the sandbox test project):
  Home, Projects, workspace, Studio, Build in Light; Home, workspace,
  Studio in Dark — 0px overflow, no console errors in every capture.
- Saved views on the server: `saved_views.surface` (migration 0034) —
  BIM, Build and Studio views persist to the project record and follow
  the account across devices/sign-in, with honest labels and a
  move-to-record path for older device-only views.
- 3D model: fit-to-building with aspect-aware viewBox, animated exploded
  floors with guide lines, eased zoom, orbit inertia, time-based
  auto-orbit, glass gradient + sheen + transoms, true projected north
  point, top-of-stack labels. Phone chrome tightened so the model is
  fully visible on the first screen of a fresh project.
- No truncation: `truncate` replaced with wrapping across the client
  (71 sites) plus rail/header/auth/landing/search/chip fixes.
- First-minute tour: 4 steps (welcome, 3D structure, Material Quantity,
  Schedule), clear Skip, walks the user's real first project or the
  labelled examples, recorded on the account (`app_users.tour_done`,
  migration 0034) so it shows once; replay from Settings → About.

## Verification evidence (sandbox test account/project only)
- 390px probe: landing complete "Start building", auth header complete,
  sign-in, tour steps into structure/materials/schedule, Skip, model
  first-screen with glazing + north point, Build "QS weekly" server view,
  new Build view saved through the UI, Studio saved view restored,
  sign-out/sign-in persistence of saved views, tour absent afterwards.
- 1024px harness captures listed above, both themes, default Light.
- 1440px probe: rail labels and header complete, Light and Dark.
- AI suite: 36/36 (`runAiTests`, run-2026-12-23T20-02-18-603Z).
- Workflow: sandbox account → 4-floor project → 9 spaces → BOQ →
  schedule → saved views → tour → sign-out/in all completed.
- Audit: deterministic pass, 0px mobile overflow, no console errors,
  no broken images (only 1×1 screen-reader caption/header clipped nodes).

## Honest limits
- 1024px captures used stubbed action responses (sandboxed Chrome cannot
  reach the audit origin); layout, themes and overflow are real, data
  shapes mirror the sandbox test project.
- Founder tour completion is device-based (no founder account row).
