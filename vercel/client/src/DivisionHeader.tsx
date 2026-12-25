import type { ReactNode } from "react";
import { STAGES, divisionById } from "./data";
import { AppIcon, divisionIcon } from "./AppIcons";
import { DivisionSignature } from "./Guidance";
// VERCEL PORT ONLY: division art travels as base64 data URIs, not
// binary image imports (the GitHub snapshot push accepts UTF-8 text
// only). Five arts come from ./cover-images; the two example images
// (skyscraper, office) come from ./division-images — NOT from
// ./example-images, which must stay out of the main bundle (App.tsx
// imports this header). Single size 1024w: no srcSet.
import { coverCommercial as studioArt, coverConstruction as buildArt, coverResidential as siteArt, heroBlueprint as intelligenceArt, twin as twinArt } from "./cover-images";
import { office1024 as connectArt, skyscraper1024 as engineeringArt } from "./division-images";
const intelligenceArt640 = intelligenceArt;
const siteArt640 = siteArt;
const studioArt640 = studioArt;
const engineeringArt640 = engineeringArt;
const buildArt640 = buildArt;
const connectArt640 = connectArt;
const twinArt640 = twinArt;

/* Seven division environments, one shell. The header carries the
   poster's skin: a dark premium identity band with dusk imagery and
   the division's precision-blue number (01-07), above the light working canvas.
   The theme itself never changes — this band is identity, not a flip. */

export const DIVISION_ENV: Record<string, { environment: string }> = {
  intelligence: { environment: "AI command environment" },
  site: { environment: "GIS / geospatial analysis environment" },
  studio: { environment: "Architectural CAD / BIM workbench" },
  engineering: { environment: "Technical engineering workspace" },
  build: { environment: "Construction operations & project controls" },
  connect: { environment: "Industry network & marketplace" },
  twin: { environment: "Building lifecycle & digital asset viewer" },
};


/** Dusk concept imagery per division — illustration, never a photo of
    the user's building. Shared by headers, the Workspace hub and gates. */
/* Responsive delivery (Section 17): phones download the 640px image,
   larger screens the 1024px one — same art, a fraction of the bytes. */
export const DIVISION_ART: Record<string, { src: string; srcSet: string; alt: string }> = {
  intelligence: { src: intelligenceArt, srcSet: `${intelligenceArt640} 640w, ${intelligenceArt} 1024w`, alt: "Concept visual — a building model as connected intelligence layers at dusk" },
  site: { src: siteArt, srcSet: `${siteArt640} 640w, ${siteArt} 1024w`, alt: "Concept visual — a building on its land at dusk" },
  studio: { src: studioArt, srcSet: `${studioArt640} 640w, ${studioArt} 1024w`, alt: "Concept visual — a designed commercial building at dusk" },
  engineering: { src: engineeringArt, srcSet: `${engineeringArt640} 640w, ${engineeringArt} 1024w`, alt: "Concept visual — a tower structure at dusk" },
  build: { src: buildArt, srcSet: `${buildArt640} 640w, ${buildArt} 1024w`, alt: "Concept visual — a building under construction at dusk" },
  connect: { src: connectArt, srcSet: `${connectArt640} 640w, ${connectArt} 1024w`, alt: "Concept visual — an office building at dusk" },
  twin: { src: twinArt, srcSet: `${twinArt640} 640w, ${twinArt} 1024w`, alt: "Concept visual — a completed building as a digital twin at dusk" },
};

/* Restrained, division-adapted technical backgrounds (Section 5.4):
   terrain contours for Site, drafting grid for Studio, blueprint
   geometry for Engineering/Twin/Intelligence, faint blueprint for
   Build/Connect. Never behind tables or forms — header band only. */
const DIVISION_BG: Record<string, string> = {
  intelligence: "bg-blueprint",
  site: "bg-contour",
  studio: "bg-drafting",
  engineering: "bg-blueprint",
  build: "bg-blueprint-faint",
  connect: "bg-blueprint-faint",
  twin: "bg-contour-faint",
};

export function DivisionHeader({ divisionId, title, tagline, projectLabel, children }: {
  divisionId: string;
  /* Overrides for the standalone surfaces (Intelligence chat, Connect
     directory) whose headline is not just the division name. */
  title?: string;
  tagline?: string;
  projectLabel?: string;
  children?: ReactNode;
}) {
  const d = divisionById(divisionId);
  const env = DIVISION_ENV[divisionId];
  const art = DIVISION_ART[divisionId];
  return (
    <div className="on-dark relative overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--ink)]">
      {art && (
        <img decoding="async" src={art.src} srcSet={art.srcSet}
          sizes="(max-width: 640px) 100vw, 62vw" alt="" aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-full object-cover opacity-45 sm:w-[62%]" />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#102A56] via-[#102A56]/90 to-[#102A56]/25" aria-hidden />
      <div className={`pointer-events-none absolute inset-0 opacity-50 ${DIVISION_BG[d.id] ?? "bg-blueprint"}`} aria-hidden />
      <div className="relative flex flex-wrap items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4 sm:py-3.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-black/35 text-[var(--accent-soft)] sm:h-12 sm:w-12">
        <AppIcon name={divisionIcon(d.id)} className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="section-label">
          <span className="code-label text-[var(--accent-soft)]">{d.code} / 07</span>
          {env ? <span> · {env.environment}</span> : null}
        </p>
        <h2 className="mt-0.5 text-xl font-bold leading-tight tracking-tight text-[var(--text)] sm:text-[28px]">{title ?? d.name}</h2>
        <p className="mt-0.5 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">{tagline ?? d.tagline}</p>
        <DivisionSignature divisionId={d.id} />
        <p className="mt-1.5 hidden flex-wrap items-center gap-1 sm:flex" aria-label={`Lifecycle stages ${d.name} serves`}>
          <span className="text-xs font-semibold text-[var(--dim)]">Serves</span>
          {d.stages.map((s) => (
            <span key={s} className="rounded border border-[var(--border)] bg-black/30 px-2 py-0.5 text-xs font-semibold text-[var(--dim)]">
              <span className="code-label text-[var(--accent-soft)]">{String(s + 1).padStart(2, "0")}</span> {STAGES[s]?.name}
            </span>
          ))}
          {projectLabel && (
            <span className="ml-1 min-w-0 break-words text-[11px] font-semibold text-[var(--dim)]">{projectLabel}</span>
          )}
        </p>
      </div>
      {children && (
        <div className="relative [&_.app-tool]:border-[var(--border)] [&_.app-tool]:bg-black/40 [&_.app-tool]:text-[var(--text)]">{children}</div>
      )}
      </div>
      <div className="relative h-0.5 bg-gradient-to-r from-[var(--accent)] to-transparent" aria-hidden />
    </div>
  );
}

/* Division-specific empty state: what is missing, what to do next, and
   one working action that goes there. Never a fake sample row. */
export function DivisionEmpty({ divisionId, title, missing, next, actionLabel, onAction }: {
  divisionId: string;
  title: string;
  missing: string;
  next: string;
  actionLabel: string;
  onAction: () => void;
}) {
  const d = divisionById(divisionId);
  return (
    <section className="rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-4 py-4 sm:px-5"
      aria-label={`${d.name}: ${title}`}>
      <p className="section-label">
        <span className="code-label text-[var(--accent-soft)]">{d.code}</span> · {d.name} — nothing recorded yet
      </p>
      <h3 className="section-title mt-1">{title}</h3>
      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">{missing}</p>
      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
        <span className="font-semibold text-[var(--text)]">Next:</span> {next}
      </p>
      <button type="button" onClick={onAction}
        className="mt-3 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
        {actionLabel}
      </button>
    </section>
  );
}
