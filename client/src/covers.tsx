import homes640 from "./assets/group-homes-apartments-640.webp";
import homes1024 from "./assets/group-homes-apartments-1024.webp";
import towers640 from "./assets/group-towers-commercial-640.webp";
import towers1024 from "./assets/group-towers-commercial-1024.webp";
import bridges640 from "./assets/group-bridges-roads-640.webp";
import bridges1024 from "./assets/group-bridges-roads-1024.webp";
import road640 from "./assets/example-road-640.webp";
import road1024 from "./assets/example-road-1024.webp";
import construction640 from "./assets/cover-construction-640.webp";
import construction1024 from "./assets/cover-construction-1024.webp";
import construction1600 from "./assets/cover-construction-1600.webp";
import hero640 from "./assets/hero-blueprint-640.webp";
import hero1024 from "./assets/hero-blueprint-1024.webp";
import hero1600 from "./assets/hero-blueprint-1600.webp";
import twin640 from "./assets/twin-640.webp";
import twin1024 from "./assets/twin-1024.webp";
import twin1600 from "./assets/twin-1600.webp";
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

const set = (a: string, b: string, c: string) => `${a} 640w, ${b} 1024w, ${c} 1600w`;
const pair = (a: string, b: string) => `${a} 640w, ${b} 1024w`;
export const COVERS: Record<CoverKind, { src: string; srcSet: string; label: string }> = {
  residential: { src: homes1024, srcSet: pair(homes640, homes1024), label: "Homes & apartments" },
  commercial: { src: towers1024, srcSet: pair(towers640, towers1024), label: "Towers & commercial" },
  construction: { src: construction1024, srcSet: set(construction640, construction1024, construction1600), label: "Construction & digital twin" },
  concept: { src: hero1024, srcSet: set(hero640, hero1024, hero1600), label: "Concept model" },
  twin: { src: twin1024, srcSet: set(twin640, twin1024, twin1600), label: "Digital twin" },
  bridge: { src: bridges1024, srcSet: pair(bridges640, bridges1024), label: "Bridges, roads & infrastructure" },
  road: { src: road1024, srcSet: pair(road640, road1024), label: "Road / infrastructure" },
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
