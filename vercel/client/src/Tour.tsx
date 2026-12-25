import { useEffect, useState } from "react";
import { AppIcon, divisionIcon, type AppIconName } from "./AppIcons";
import { DIVISIONS } from "./data";
import { divisionGuide } from "./Guidance";
import { StructureModel } from "./Structures";

/**
 * Phase 5 — the short welcome experience, shown once.
 *
 * Five short steps, Skip always visible, nothing blocking the app behind
 * it: what ARCHSPHERE is, the seven divisions in plain words, how to
 * create the first project, and the views every project opens with
 * (navigating the real app as it goes — their own first project when
 * they have one; the labelled example structures on Home when they do
 * not). Finishing or skipping is recorded on the account (completeTour)
 * and on this device, so it shows once, not on every sign-in or phone.
 * Settings → About & support can replay it.
 */

export type TourStepView = "structure" | "materials" | "schedule";

type Step = {
  icon: AppIconName;
  kicker: string;
  title: string;
  body: string;
  view?: TourStepView;
  kind?: "divisions" | "create";
};

const STEPS: Step[] = [
  {
    icon: "home",
    kicker: "Welcome to ARCHSPHERE",
    title: "One project, one connected record",
    body: "Land, design, engineering, cost, construction and operations live on a single record — any country, any project type. This short welcome takes under a minute. Skip any time; nothing here blocks your work.",
  },
  {
    icon: "grid",
    kicker: "The seven divisions",
    title: "Seven working environments, one record",
    body: "Each division is its own purpose-built workspace, and they all read the same project. Tap any division in Workspace to step inside it.",
    kind: "divisions",
  },
  {
    icon: "plus",
    kicker: "Your first project",
    title: "Creating a project takes under a minute",
    body: "Stage One asks only the essentials. Everything else — client, plot, budget, floors, team, timeline, documents — is added inside the project later, when you need it. Nothing blocks you from starting.",
    kind: "create",
  },
  {
    icon: "model",
    kicker: "What opens automatically",
    title: "Your building, standing up in 3D",
    body: "The moment a project exists, its structure is created for you: a large interactive 3D model with a model tree and properties inspector. Drag to orbit, pinch or scroll to zoom, explode the floors, and tap any space to inspect it.",
    view: "structure",
  },
  {
    icon: "layers",
    kicker: "Quantities & programme",
    title: "Measured materials, then the schedule",
    body: "Material Quantity reads the same record — measured materials and the priced bill of quantities, every rate carrying its source and date. The Schedule Gantt follows the project's real programme. Seven divisions, fourteen stages, one record.",
    view: "materials",
  },
];

export function GuidedTour({ hasProject, onShowView, onCreateProject, onExploreDivisions, onDone }: {
  hasProject: boolean;
  onShowView: (view: TourStepView) => void;
  onCreateProject: () => void;
  onExploreDivisions?: () => void;
  onDone: () => void;
}) {
  const [step, setStep] = useState(0);
  const current = STEPS[step]!;
  const last = step === STEPS.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onDone(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  const go = (next: number) => {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, next));
    setStep(clamped);
    const view = STEPS[clamped]?.view;
    if (view) onShowView(view);
  };

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-safe-offset-20 z-[60] lg:inset-x-auto lg:bottom-5 lg:right-5 lg:w-[28rem]"
      role="dialog" aria-modal="false" aria-label="Welcome to ARCHSPHERE">
      <section className="app-panel pointer-events-auto flex max-h-[82dvh] flex-col overflow-hidden shadow-2xl" aria-live="polite">
        <div className="flex items-start gap-3 px-4 pt-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]">
            <AppIcon name={current.icon} className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[var(--accent-soft)]">{current.kicker}</p>
            <h2 className="mt-0.5 break-words text-lg font-bold leading-tight tracking-tight">{current.title}</h2>
          </div>
          <button type="button" onClick={onDone}
            className="min-h-11 shrink-0 rounded-md border border-[var(--border-strong)] px-3.5 text-sm font-bold hover:border-[var(--accent)]">
            Skip
          </button>
        </div>

        <div className="app-thin-scroll min-h-0 flex-1 overflow-y-auto pb-1">
        <p className="px-4 pt-2.5 text-sm leading-relaxed text-[var(--dim)]">{current.body}</p>

        {current.kind === "divisions" && (
          <ul className="grid gap-1.5 px-4 pt-3 sm:grid-cols-2" aria-label="The seven divisions in plain words">
            {DIVISIONS.map((d) => (
              <li key={d.id} className="flex items-start gap-2.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
                <span className="mt-0.5 shrink-0 text-[var(--accent-soft)]">
                  <AppIcon name={divisionIcon(d.id)} className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-bold leading-tight">
                    <span className="mr-1.5 font-mono text-[11px] font-bold text-[var(--accent-soft)]">{d.code}</span>
                    {d.name}
                  </span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">
                    {divisionGuide(d.id).plain.split(" — ")[0]?.split(". ")[0]}.
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}

        {current.kind === "create" && (
          <ol className="space-y-1.5 px-4 pt-3" aria-label="Stage One: the only things a new project asks for">
            {([
              ["Project name", "What you call it — a house, tower, bridge, road, hospital, anything."],
              ["Project type", "Pick from the dropdown; the workspace shapes itself to that type."],
              ["Project location", "The real place, in any country — weather, climate and the live map run on it."],
              ["Short description", "Optional. Leave it out and add detail inside the project later."],
            ] as const).map(([label, detail], i) => (
              <li key={label} className="flex gap-2.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5">
                <span aria-hidden
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-[var(--on-accent)]">
                  {i + 1}
                </span>
                <span className="min-w-0 text-[13px] leading-relaxed text-[var(--dim)]">
                  <span className="font-bold text-[var(--text)]">{label}.</span> {detail}
                </span>
              </li>
            ))}
          </ol>
        )}

        {step === 3 && !hasProject && (
          <figure className="relative mx-4 mt-3">
            <StructureModel kind="house" className="h-36" label="Example house structure" />
            <figcaption className="absolute left-2 top-2 rounded bg-black/55 px-2 py-1 text-[11px] font-bold tracking-wide text-white">
              EXAMPLE STRUCTURE
            </figcaption>
          </figure>
        )}

        {!hasProject && current.view && (
          <p className="px-4 pt-2 text-[13px] leading-relaxed text-[var(--dim)]">
            You have no project yet, so this is the labelled example on Home.
            Start a real project and this view is built from your own record.
          </p>
        )}

        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3">
          <span className="flex items-center gap-1.5" role="img"
            aria-label={`Welcome step ${step + 1} of ${STEPS.length}`}>
            {STEPS.map((s, i) => (
              <span key={s.kicker} aria-hidden
                className={`h-2 rounded-full transition-all ${i === step ? "w-6 bg-[var(--accent)]" : "w-2 bg-[var(--surface-3)]"}`} />
            ))}
          </span>
          <span className="text-xs font-semibold text-[var(--dim)]">{step + 1} of {STEPS.length}</span>
          <span className="ml-auto flex flex-wrap gap-1.5">
            {step > 0 && (
              <button type="button" onClick={() => go(step - 1)}
                className="min-h-11 rounded-md border border-[var(--border)] px-4 text-sm font-bold hover:border-[var(--accent)]">
                Back
              </button>
            )}
            {current.kind === "divisions" && onExploreDivisions && (
              <button type="button" onClick={() => { onDone(); onExploreDivisions(); }}
                className="min-h-11 rounded-md border border-[var(--border-strong)] px-4 text-sm font-bold hover:border-[var(--accent)]">
                Explore divisions
              </button>
            )}
            {current.kind === "create" && !hasProject && (
              <button type="button" onClick={() => { onDone(); onCreateProject(); }}
                className="min-h-11 rounded-md border border-[var(--border-strong)] px-4 text-sm font-bold hover:border-[var(--accent)]">
                Create it now
              </button>
            )}
            {!last ? (
              <button type="button" onClick={() => go(step + 1)}
                className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
                Next
              </button>
            ) : (
              <>
                {!hasProject && (
                  <button type="button" onClick={() => { onDone(); onCreateProject(); }}
                    className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
                    Start my first project
                  </button>
                )}
                <button type="button" onClick={onDone}
                  className={`min-h-11 rounded-md px-5 text-sm font-bold ${hasProject
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border border-[var(--border)] hover:border-[var(--accent)]"}`}>
                  Finish
                </button>
              </>
            )}
          </span>
        </div>
      </section>
    </div>
  );
}
