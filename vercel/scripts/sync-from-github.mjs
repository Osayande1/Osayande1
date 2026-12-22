// Vercel build step: fetch the files that are too large to upload through
// the Vercel connector (its upload tool takes file contents as one CLI
// argument, capped at ~128 KB, and the MCP request caps out around 5 MB).
// The big files already live in the GitHub repo (pushed there via the
// GitHub connector, which reads files directly), so the build downloads
// them from raw.githubusercontent.com, pinned to one commit SHA.
//
// Files fetched:
//   server/src/actions.ts            (167 actions, ~486 KB)
//   client/dist/index.html           (built client entry)
//   client/dist/assets/index-*.js    (built client bundle, ~2.5 MB)
//   client/dist/assets/index-*.css   (built client styles, ~109 KB)
//
// Everything else is uploaded with the deployment itself. If the GitHub
// Login Connection is ever added to this Vercel project, the project can
// switch to a git-linked deploy and this script becomes unnecessary
// (the files are already in the repo under vercel/).

import { promises as fs } from "node:fs";
import path from "node:path";

const OWNER = "Osayande1";
const REPO = "Osayande1";
// Pinned commit: the port as pushed to main on 2026-12-22. Update this SHA
// whenever the client is rebuilt or actions.ts changes, then redeploy.
const COMMIT = process.env.ARCHSPHERE_GITHUB_COMMIT || "0fddcbe09260bc303975cdd6f51140ee9b42e940";

const FILES = [
  "server/src/actions.ts",
  "client/dist/index.html",
  "client/dist/assets/index-qq2vgtkk.js",
  "client/dist/assets/index-8q5c7vfe.css",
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
}

for (const rel of FILES) await fetchFile(rel);
console.log("sync-from-github: done");
