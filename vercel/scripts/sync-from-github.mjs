// Vercel build step: fetch the files that are too large to upload through
// the Vercel connector (its upload tool takes file contents as one CLI
// argument, capped at ~128 KB, and the MCP request caps out around 5 MB).
// The big files already live in the GitHub repo (pushed there via the
// GitHub connector, which reads files directly), so the build downloads
// them from raw.githubusercontent.com, pinned to one commit SHA.
//
// Files fetched:
//   server/src/actions.ts            (269 actions)
//   server/src/schema.ts             (110 KB — over the connector's ~128 KB
//                                      per-argument upload cap, like actions.ts)
//   server/src/testProject.ts        (144 KB — also over the cap since the
//                                      Home Redesign Phase 2 deletion code
//                                      landed; fetched at build like the
//                                      other large files)
//   client/src/cover-images.ts       (base64 covers, ~484 KB — also too
//                                      large for the connector's ~128 KB
//                                      per-argument cap; nothing in the
//                                      Vercel build reads it, the built
//                                      client already inlines the covers,
//                                      but it is fetched so the deployed
//                                      file set is complete)
//   client/src/example-images.ts     (base64 example/group images, ~2 MB —
//                                      same reason; the built client loads
//                                      it as a separate chunk)
//   client/src/logo-images.ts        (official logo as base64 data URIs,
//                                      ~440 KB — same reason; AppIcons.tsx
//                                      imports it for the BrandMark)
//   client/src/division-images.ts    (two example images DivisionHeader
//                                      needs — skyscraper, office — as base64
//                                      data URIs, ~291 KB; kept out of
//                                      ./example-images so the main bundle
//                                      stays under the snapshot-push cap)
//   client/src/render-images.ts      (Test House / Phase 4 / v6 render gallery
//                                      images for RenderView.tsx, ~1.1 MB base64)
//   client/src/reference-images.ts   (reference-board images for
//                                      ReferenceBoard.tsx, ~1.3 MB base64)
//   client/dist/manifest.json        (lists every built client file)
//   client/dist/*                    (every file the manifest lists: the
//                                      entry, the CSS, and all code-split
//                                      chunks — the client is code-split
//                                      since the EXAMPLE images round, so
//                                      chunk names are hashed and cannot
//                                      be hardcoded here)
//
// Everything else is uploaded with the deployment itself. If the GitHub
// Login Connection is ever added to this Vercel project, the project can
// switch to a git-linked deploy and this script becomes unnecessary
// (the files are already in the repo under vercel/).

import { promises as fs } from "node:fs";
import path from "node:path";

const OWNER = "Osayande1";
const REPO = "Osayande1";
// Pinned commit: the port as pushed to main. Update this SHA whenever
// the client is rebuilt or actions.ts changes, then redeploy.
// Pinned to the build-time Blob->Turso copy commit (29 Dec 2026): every file
// this script fetches is present at that SHA.
const COMMIT = process.env.ARCHSPHERE_GITHUB_COMMIT || "6227c27e09ff64ffad9743804df0b508960e0512";

const FILES = [
  "server/src/actions.ts",
  "server/src/schema.ts",
  "server/src/testProject.ts",
  "client/src/cover-images.ts",
  "client/src/example-images.ts",
  "client/src/logo-images.ts",
  "client/src/division-images.ts",
  "client/src/render-images.ts",
  "client/src/reference-images.ts",
];

async function fetchFile(rel) {
  const url = `https://raw.githubusercontent.com/${OWNER}/${REPO}/${COMMIT}/vercel/${rel}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${rel}: HTTP ${res.status} from ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const dest = path.join(process.cwd(), rel);
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, buf);
  console.log(`fetched ${rel} (${buf.length} bytes)`);
  return buf;
}

for (const rel of FILES) await fetchFile(rel);
// The built client: fetch the manifest first, then every file it lists.
const manifestBuf = await fetchFile("client/dist/manifest.json");
const manifest = JSON.parse(manifestBuf.toString("utf8"));
if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
  throw new Error("dist manifest is empty or malformed; refusing a partial client");
}
for (const rel of manifest.files) await fetchFile(rel);
console.log(`sync-from-github: done (${FILES.length} base files + ${manifest.files.length} dist files)`);
