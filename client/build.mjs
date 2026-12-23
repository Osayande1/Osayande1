// Client bundle for the space.
//
// Bundling is owned by the SDK so every space produces an identical
// production-mode React bundle. See @hatch/space-sdk/build for the
// canonical Bun.build() configuration (entrypoint, outdir, NODE_ENV
// define, asset naming, tailwind plugin).
//
// Note (Phase 3, 2026-12-23): the app code-splits with React.lazy
// (Landing vs workspace, each division, Design Studio, Billing, Market,
// PDF Documents). Verified with splitting enabled, the entry chunk is
// ~430 KB and Documents/PDF.js (~1.4 MB) + Dashboard/Recharts (~437 KB)
// load on demand. The Muse runtime's CVM client build currently
// requires exactly one JS bundle, so it inlines those chunks here;
// a standard web deployment (e.g. the Vercel port) gets the split.

import { buildClient } from "@hatch/space-sdk/build";

await buildClient();
