import type { ReactNode } from "react";
import { STAGES, divisionById } from "./data";
import { AppIcon, divisionIcon } from "./AppIcons";

/* Phase 5 — seven division environments. One consistent header for
   every division: code 01–07, name, tagline, the environment it is, and
   the lifecycle stages it serves. The header itself is a plain surface:
   the drafting grid lives only on the Studio canvas and contours only
   on the Site map header — never behind content. Each division's own
   workbench layout (DivisionChrome) carries its identity from here. */

export const DIVISION_ENV: Record<string, { environment: string }> = {
  intelligence: { environment: "AI command environment" },
  site: { environment: "GIS / geospatial analysis environment" },
  studio: { environment: "Architectural CAD / BIM workbench" },
  engineering: { environment: "Technical engineering workspace" },
  build: { environment: "Construction operations & project controls" },
  connect: { environment: "Industry network & marketplace" },
  twin: { environment: "Building lifecycle & digital asset viewer" },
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
  return (
    <div className="app-ribbon flex flex-wrap items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg sm:h-12 sm:w-12 border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--surface)] text-[var(--accent-soft)]">
        <AppIcon name={divisionIcon(d.id)} className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="section-label">
          <span className="code-label text-[var(--bronze-bright)]">{d.code} / 07</span>
          {env ? <span> · {env.environment}</span> : null}
        </p>
        <h2 className="mt-0.5 text-xl font-bold leading-tight tracking-tight sm:text-[28px]">{title ?? d.name}</h2>
        <p className="mt-0.5 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">{tagline ?? d.tagline}</p>
        <p className="mt-1.5 hidden flex-wrap items-center gap-1 sm:flex" aria-label={`Lifecycle stages ${d.name} serves`}>
          <span className="text-xs font-semibold text-[var(--dim)]">Serves</span>
          {d.stages.map((s) => (
            <span key={s} className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-xs font-semibold text-[var(--dim)]">
              <span className="code-label">{String(s + 1).padStart(2, "0")}</span> {STAGES[s]?.name}
            </span>
          ))}
          {projectLabel && (
            <span className="ml-1 min-w-0 break-words text-[11px] font-semibold text-[var(--dim)]">{projectLabel}</span>
          )}
        </p>
      </div>
      {children}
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
        <span className="code-label text-[var(--bronze-bright)]">{d.code}</span> · {d.name} — nothing recorded yet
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
