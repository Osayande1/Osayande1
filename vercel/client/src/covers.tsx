import { coverResidential as residential, coverCommercial as commercial, coverConstruction as construction, heroBlueprint, twin } from "./cover-images";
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

export const COVERS: Record<CoverKind, { src: string; label: string }> = {
  residential: { src: residential, label: "Residential at dusk" },
  commercial: { src: commercial, label: "Commercial tower" },
  construction: { src: construction, label: "Construction & digital twin" },
  concept: { src: heroBlueprint, label: "Concept model" },
  twin: { src: twin, label: "Digital twin" },
  bridge: { src: heroBlueprint, label: "Bridge / civil structure" },
  road: { src: heroBlueprint, label: "Road / infrastructure" },
};

export function coverFor(p: {
  coverKind?: string; type: string; currentStage?: number; status?: string;
}): { src: string; label: string; kind: CoverKind } {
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
        <img src={cover.src} alt={`Concept visual for ${project.name} — ${cover.label.toLowerCase()}, illustration not a photograph`}
          className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-[var(--ink)]/[0.88] via-[var(--ink)]/[0.18] to-transparent" aria-hidden />
      <span className="absolute bottom-2 left-2.5 font-mono text-[11px] font-bold tracking-[0.16em] text-[var(--text)]/90">
        {cover.label.toUpperCase()} · {schematic ? "TYPE SCHEMATIC" : "CONCEPT VISUAL"}
      </span>
    </span>
  );
}
