import { useEffect, useState } from "react";
import { AppIcon, type AppIconName } from "./AppIcons";
import { StructureModel } from "./Structures";

/**
 * First-minute guided tour: the capturing moment, shown once.
 *
 * Four short steps walk a first-time user through what every project
 * automatically opens with — the 3D structure, Material Quantity and the
 * Schedule — navigating the real app as it goes (their own first project
 * when they have one; the labelled example structures on Home when they
 * do not). Nothing is invented: example structures stay labelled EXAMPLE.
 *
 * Skip is always visible. Finishing or skipping is recorded on the
 * account (completeTour) and on this device, so the tour shows once,
 * not on every sign-in or phone. Settings → About & support can replay it.
 */

export type TourStepView = "structure" | "materials" | "schedule";

type Step = {
  icon: AppIconName;
  kicker: string;
  title: string;
  body: string;
  view?: TourStepView;
};

const STEPS: Step[] = [
  {
    icon: "home",
    kicker: "Welcome to ARCHSPHERE",
    title: "One project, one connected record",
    body: "Land, design, engineering, cost, construction and operations live on a single record — any country, any project type. This short tour shows the three views every project opens with. Skip any time.",
  },
  {
    icon: "model",
    kicker: "Step 1 · 3D structure",
    title: "Your building, standing up in 3D",
    body: "Creating a project is the only step you do — its structure is created automatically: a large interactive 3D model with a model tree and properties inspector. Drag to orbit, pinch or scroll to zoom, explode the floors, and tap any space to inspect it.",
    view: "structure",
  },
  {
    icon: "layers",
    kicker: "Step 2 · Material quantity",
    title: "Quantities measured from the model",
    body: "Material Quantity reads the same record: measured materials with tags on the model, charts, and the priced bill of quantities. Prices are never invented — every rate carries its source and date.",
    view: "materials",
  },
  {
    icon: "schedule",
    kicker: "Step 3 · Schedule",
    title: "The programme, tied to the work",
    body: "The Schedule Gantt is built from the project's real programme — dated phases, progress and what is overdue — beside its documents, site photos and field records. Seven divisions, fourteen stages, one record.",
    view: "schedule",
  },
];

export function GuidedTour({ hasProject, onShowView, onCreateProject, onDone }: {
  hasProject: boolean;
  onShowView: (view: TourStepView) => void;
  onCreateProject: () => void;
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
    <div className="pointer-events-none fixed inset-x-3 bottom-safe-offset-20 z-[60] lg:inset-x-auto lg:bottom-5 lg:right-5 lg:w-[27rem]"
      role="dialog" aria-modal="false" aria-label="Guided tour">
      <section className="app-panel pointer-events-auto shadow-2xl" aria-live="polite">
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
            Skip tour
          </button>
        </div>

        {step === 1 && !hasProject && (
          <figure className="relative mx-4 mt-3">
            <StructureModel kind="house" className="h-36" label="Example house structure" />
            <figcaption className="absolute left-2 top-2 rounded bg-black/55 px-2 py-1 text-[11px] font-bold tracking-wide text-white">
              EXAMPLE STRUCTURE
            </figcaption>
          </figure>
        )}

        <p className="px-4 pt-2.5 text-sm leading-relaxed text-[var(--dim)]">{current.body}</p>
        {!hasProject && current.view && (
          <p className="px-4 pt-1.5 text-[13px] leading-relaxed text-[var(--dim)]">
            You have no project yet, so this is the labelled example on Home.
            Start a real project and this view is built from your own record.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 px-4 py-3.5">
          <span className="flex items-center gap-1.5" role="img"
            aria-label={`Tour step ${step + 1} of ${STEPS.length}`}>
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
