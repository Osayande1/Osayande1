// Vercel port: client bundler.
//
// This replaces the Hatch SDK's `buildClient()` for the Vercel port only.
// It runs the same Bun.build configuration the SDK uses (HTML entry,
// production defines, Tailwind plugin, asset naming, bare-asset URL
// re-prefix, pdf.js assets) but against this port directory, so the
// resulting `client/dist/` is a plain static site Vercel can serve.
// Run from the port root: `bun ./scripts/build-client.mjs`
// Requires the SDK + build deps installed here (bun install), because
// the client imports `@hatch/space-sdk/client` and the `actionFields`
// macro reads `server/src/actions.ts` at build time.

import { cp, readFile, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import tailwindPlugin from "bun-plugin-tailwind";

const ENTRY = "./client/index.html";
const OUTDIR = "./client/dist";
const PDFJS_ASSET_ROOT = "./assets/pdfjs/";

const platformVersion = await readFile("./space.json", "utf8")
  .then((text) => JSON.parse(text).platformVersion)
  .catch(() => 0);

await rm(OUTDIR, { force: true, recursive: true });

const result = await Bun.build({
  entrypoints: [ENTRY],
  outdir: OUTDIR,
  minify: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
    __HATCH_SPACE_PLATFORM_VERSION__: JSON.stringify(platformVersion ?? 0),
  },
  naming: {
    asset: "assets/[name]-[hash].[ext]",
    chunk: "assets/[name]-[hash].[ext]",
    entry: "[name].[ext]",
  },
  plugins: [tailwindPlugin],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error("client build failed; see logged diagnostics");
}

const assetFiles = result.outputs
  .filter((output) => output.kind === "asset")
  .map((output) => basename(output.path));
let needsPdfjsAssets = false;
for (const output of result.outputs) {
  if (!/\.(js|css|html)$/.test(output.path)) continue;
  let text = await output.text();
  needsPdfjsAssets ||= text.includes(PDFJS_ASSET_ROOT);
  let changed = false;
  for (const name of assetFiles) {
    const bare = `./${name}`;
    if (text.includes(bare)) {
      text = text.split(bare).join(`./assets/${name}`);
      changed = true;
    }
  }
  if (changed) await Bun.write(output.path, text);
}
if (needsPdfjsAssets) {
  const sdkDir = join(import.meta.dir, "..", "node_modules", "@hatch", "space-sdk", "dist");
  await cp(join(sdkDir, "pdfjs-assets"), join(OUTDIR, "assets", "pdfjs"), { recursive: true });
}
console.log(`client built: ${result.outputs.length} outputs -> ${OUTDIR}`);
