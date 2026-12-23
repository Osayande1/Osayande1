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
//
// PDF.js assets: the viewer fetches cmap / standard-font / wasm files on
// demand from `./assets/pdfjs/<version>/`. Those 194 files are binary and
// cannot travel through the GitHub snapshot push (UTF-8 text only), so
// they cannot be fetched from the repo at Vercel build time the way the
// other large files are. Instead this build rewrites the asset root in
// the bundled JS to the public jsDelivr copy of the exact same pdfjs-dist
// version (`https://cdn.jsdelivr.net/npm/pdfjs-dist@<version>/`), whose
// cmaps/, standard_fonts/ and wasm/ layout matches the SDK's assets
// byte for byte. The worker itself is bundled into the JS, so documents
// still render even if the CDN is unreachable; only CJK cmaps,
// non-embedded standard fonts and JPEG2000/JBIG2 images need it.

import { readdir, readFile, rm } from "node:fs/promises";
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
  // Code-split the lazily imported image module: ./example-images is
  // ~2 MB of base64 text. Without splitting, Bun inlines it into the
  // main bundle and pushes the bundle past the ~5 MB GitHub
  // snapshot-push request cap (HTTP 413). With splitting it becomes a
  // separate assets/example-images-*.js chunk, fetched at Vercel build
  // time from GitHub like the other dist files.
  splitting: true,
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
  // Point the viewer at the public CDN copy of the same pdfjs-dist
  // version instead of copying 194 binary asset files into dist (they
  // cannot go through the GitHub snapshot push, so Vercel could never
  // fetch them from the repo). The version is read from the SDK's own
  // pdfjs-assets directory so the CDN copy always matches the bundle.
  const sdkDir = join(import.meta.dir, "..", "node_modules", "@hatch", "space-sdk", "dist");
  const versions = await readdir(join(sdkDir, "pdfjs-assets"));
  if (versions.length !== 1) throw new Error(`expected exactly one pdfjs version in pdfjs-assets, found: ${versions.join(", ")}`);
  const cdnBase = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${versions[0]}/`;
  let rewrote = 0;
  for (const output of result.outputs) {
    if (!/\.js$/.test(output.path)) continue;
    const text = await output.text();
    if (!text.includes(PDFJS_ASSET_ROOT)) continue;
    // The bundle holds the root as a template literal, e.g.
    // `./assets/pdfjs/${wH}/` with a minified version variable.
    const next = text.replace(/`\.\/assets\/pdfjs\/\$\{[^}]+\}\/`/g, JSON.stringify(cdnBase));
    if (next === text) throw new Error(`pdf.js asset root found but its template literal did not match in ${output.path}`);
    rewrote += (text.match(/`\.\/assets\/pdfjs\/\$\{[^}]+\}\/`/g) || []).length;
    await Bun.write(output.path, next);
  }
  if (rewrote !== 1) throw new Error(`expected exactly one pdf.js asset root rewrite, got ${rewrote}`);
  console.log(`pdf.js assets served from CDN: ${cdnBase}`);
}
// Dist manifest: with code splitting the client is many hashed chunks,
// so the Vercel build cannot hardcode their names. List every dist file
// (relative to the port root) so scripts/sync-from-github.mjs can fetch
// them all from the pinned GitHub commit.
{
  const files = [];
  async function walk(dir, rel) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await walk(join(dir, entry.name), r);
      else if (entry.name !== "manifest.json") files.push(r);
    }
  }
  await walk(OUTDIR, "client/dist");
  files.sort();
  const manifest = { files, generated: new Date().toISOString() };
  await Bun.write(join(OUTDIR, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`dist manifest: ${files.length} files -> ${OUTDIR}/manifest.json`);
}
console.log(`client built: ${result.outputs.length} outputs -> ${OUTDIR}`);
