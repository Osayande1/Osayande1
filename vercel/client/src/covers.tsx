// VERCEL PORT ONLY: the grouped cover images live in ./example-images as
// base64 data URIs (~0.7 MB of text). A static import would inline them
// into the main client bundle and push it past the ~5 MB GitHub
// snapshot-push request cap (HTTP 413), so the module is loaded with a
// dynamic import; Bun emits it as a separate chunk
// (assets/example-images-*.js) that the Vercel build fetches from GitHub
// like the other dist files. Project covers show a dark placeholder until
// the chunk arrives.
import { useEffect, useState } from "react";
type ExampleImagesModule = typeof import("./example-images");
let exampleImagesLoad: Promise<ExampleImagesModule> | null = null;
function loadExampleImages(): Promise<ExampleImagesModule> {
  if (!exampleImagesLoad) exampleImagesLoad = import("./example-images");
  return exampleImagesLoad;
}
import { coverConstruction as construction1024, heroBlueprint as hero1024, twin as twin1024 } from "./cover-images";
import { projectFamily } from "./global";

/**
 * Visual representation of projects. Every project carries an architectural
 * visual chosen from its type and lifecycle stage — concept imagery in the
 * ARCHSPHERE dusk / warm-window-light / blueprint-wireframe identity,
 * clearly illustration rather than a photograph of the user's building.
 * The live interactive 3D model remains the record; the cover is how a
 * project is recognised at a glance.
 *
 * The grouped covers match their names: Homes & apartments shows homes
 * and an apartment block, Towers & commercial shows commercial towers,
 * and Bridges, roads & infrastructure shows a real cable-stayed bridge
 * carrying a road into an interchange — never a construction site. The
 * construction cover is only for projects actually in construction.
 */

export type CoverKind = "residential" | "commercial" | "construction" | "concept" | "twin" | "bridge" | "road";

function coversFor(mod: ExampleImagesModule): Record<CoverKind, { src: string; srcSet: string; label: string }> {
  const one = (src: string) => ({ src, srcSet: `${src} 1024w` });
  return {
    residential: { ...one(mod.groupHomes1024), label: "Homes & apartments" },
    commercial: { ...one(mod.groupTowers1024), label: "Towers & commercial" },
    construction: { ...one(construction1024), label: "Construction & digital twin" },
    concept: { ...one(hero1024), label: "Concept model" },
    twin: { ...one(twin1024), label: "Digital twin" },
    bridge: { ...one(mod.groupBridges1024), label: "Bridges, roads & infrastructure" },
    road: { ...one(mod.road1024), label: "Road / infrastructure" },
  };
}

export function coverFor(p: {
  coverKind?: string; type: string; currentStage?: number; status?: string;
}, mod: ExampleImagesModule): { src: string; srcSet: string; label: string; kind: CoverKind } {
  const COVERS = coversFor(mod);
  const chosen = (Object.keys(COVERS) as CoverKind[]).find((k) => k === p.coverKind);
  if (chosen) return { ...COVERS[chosen], kind: chosen };
  const stage = p.currentStage ?? 0;
  const family = projectFamily(p.type);
  const kind: CoverKind =
    family === "bridge" ? "bridge"
    : family === "road" || family === "transport" || family === "infrastructure" ? "road"
    : p.status === "complete" || stage >= 11 ? "twin"
    : stage >= 9 ? "construction"
    : family === "commercial" || family === "tower" || family === "industrial" || family === "public" ? "commercial"
    : family === "residential" ? "residential"
    : "concept";
  return { ...COVERS[kind], kind };
}

export function ProjectCover({ project, className = "h-36", rounded = "" }: {
  project: { coverKind?: string; type: string; currentStage?: number; status?: string; name: string; profileData?: string; floors?: number | null; location?: string; country?: string; jurisdiction?: string };
  className?: string; rounded?: string;
}) {
  const [mod, setMod] = useState<ExampleImagesModule | null>(null);
  useEffect(() => {
    let live = true;
    loadExampleImages().then((m) => { if (live) setMod(m); });
    return () => { live = false; };
  }, []);
  if (!mod) {
    return <span className={`relative block overflow-hidden ${rounded} ${className}`} aria-hidden />;
  }
  const cover = coverFor(project, mod);
  return (
    <span className={`relative block overflow-hidden ${rounded} ${className}`}>
      <img src={cover.src} srcSet={cover.srcSet} sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 1024px" alt={`Concept visual for ${project.name} — ${cover.label.toLowerCase()}, illustration not a photograph`}
        className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
      <span className="absolute inset-0 bg-gradient-to-t from-black/[0.72] via-black/[0.14] to-transparent" aria-hidden />
      <span className="absolute bottom-2 left-2.5 font-mono text-[11px] font-bold tracking-[0.16em] text-white/90">
        {cover.label.toUpperCase()} · CONCEPT VISUAL
      </span>
    </span>
  );
}
