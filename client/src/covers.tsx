import residential640 from "./assets/cover-residential-640.webp";
import residential1024 from "./assets/cover-residential-1024.webp";
import residential1600 from "./assets/cover-residential-1600.webp";
import commercial640 from "./assets/cover-commercial-640.webp";
import commercial1024 from "./assets/cover-commercial-1024.webp";
import commercial1600 from "./assets/cover-commercial-1600.webp";
import construction640 from "./assets/cover-construction-640.webp";
import construction1024 from "./assets/cover-construction-1024.webp";
import construction1600 from "./assets/cover-construction-1600.webp";
import hero640 from "./assets/hero-blueprint-640.webp";
import hero1024 from "./assets/hero-blueprint-1024.webp";
import hero1600 from "./assets/hero-blueprint-1600.webp";
import twin640 from "./assets/twin-640.webp";
import twin1024 from "./assets/twin-1024.webp";
import twin1600 from "./assets/twin-1600.webp";
import { TypeSchematic } from "./TypeProfile";
import { projectFamily } from "./global";

/**
 * Visual representation of projects. Every project carries an architectural
 * visual chosen from its type and lifecycle stage — concept imagery in the
 * ARCHSPHERE graphite/bronze identity, clearly illustration rather than a
 * photograph of the user's building. The live interactive 3D model remains the
 * record; the cover is how a project is recognised at a glance.
 */

export type CoverKind = "residential" | "commercial" | "construction" | "concept" | "twin" | "bridge" | "road";

const set = (a: string, b: string, c: string) => `${a} 640w, ${b} 1024w, ${c} 1600w`;
export const COVERS: Record<CoverKind, { src: string; srcSet: string; label: string }> = {
  residential: { src: residential1024, srcSet: set(residential640, residential1024, residential1600), label: "Residential at dusk" },
  commercial: { src: commercial1024, srcSet: set(commercial640, commercial1024, commercial1600), label: "Commercial tower" },
  construction: { src: construction1024, srcSet: set(construction640, construction1024, construction1600), label: "Construction & digital twin" },
  concept: { src: hero1024, srcSet: set(hero640, hero1024, hero1600), label: "Concept model" },
  twin: { src: twin1024, srcSet: set(twin640, twin1024, twin1600), label: "Digital twin" },
  bridge: { src: hero1024, srcSet: set(hero640, hero1024, hero1600), label: "Bridge / civil structure" },
  road: { src: hero1024, srcSet: set(hero640, hero1024, hero1600), label: "Road / infrastructure" },
};

export function coverFor(p: {
  coverKind?: string; type: string; currentStage?: number; status?: string;
}): { src: string; srcSet: string; label: string; kind: CoverKind } {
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
  const cover = coverFor(project);
  const schematic = cover.kind === "bridge" || cover.kind === "road";
  return (
    <span className={`relative block overflow-hidden ${rounded} ${className}`}>
      {schematic ? (
        <span className="absolute inset-0"><TypeSchematic project={project} /></span>
      ) : (
        <img src={cover.src} srcSet={cover.srcSet} sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 1024px" alt={`Concept visual for ${project.name} — ${cover.label.toLowerCase()}, illustration not a photograph`}
          className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-[var(--ink)]/[0.88] via-[var(--ink)]/[0.18] to-transparent" aria-hidden />
      <span className="absolute bottom-2 left-2.5 font-mono text-[11px] font-bold tracking-[0.16em] text-[var(--text)]/90">
        {cover.label.toUpperCase()} · {schematic ? "TYPE SCHEMATIC" : "CONCEPT VISUAL"}
      </span>
    </span>
  );
}
