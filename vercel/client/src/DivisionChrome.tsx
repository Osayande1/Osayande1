import type { ReactNode } from "react";

/* Phase 5 — division workbench chrome.
   One shared set of professional primitives so every division reads as a
   serious tool in its own discipline, not seven copies of the same page:
   Studio is a drafting workbench (tree · canvas · inspector), Site is
   canvas-first, Intelligence is a calm command surface, Engineering is a
   calculation document with coordination beside it, Build is an operations
   home over one table workspace, Connect is a network/marketplace, and
   Twin is a viewer with a tree, properties and a timeline.
   Layout/chrome only — every control here is wired by its division to
   real state or a real record. Tokens only; no grid behind content. */

export function jumpTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" });
}

/** Three-column workbench: left rail, centre work, right inspector.
    Phone stacks rail → centre → inspector; tablet keeps rail + centre
    with the inspector full-width below; desktop shows all three. */
export function Workbench({ left, centre, right, label, centreFirst = false, wideCentre = false }: {
  left?: ReactNode; centre: ReactNode; right?: ReactNode; label: string;
  /** Canvas divisions (Site): the centre stays the visual centre at xl —
      the inspector drops below instead of squeezing the canvas. */
  /** Canvas-first divisions (Site): on phone the centre work — the map —
      comes before the layer rail and inspector; desktop keeps three zones. */
  centreFirst?: boolean;
  wideCentre?: boolean;
}) {
  return (
    <div aria-label={label}
      className={`grid items-start gap-3 lg:grid-cols-[228px_minmax(0,1fr)] ${wideCentre ? "2xl:grid-cols-[240px_minmax(0,1fr)_304px]" : "xl:grid-cols-[240px_minmax(0,1fr)_304px]"}`}>
      {left && <div className={`min-w-0 lg:sticky lg:top-16 ${centreFirst ? "order-2 lg:order-1" : ""}`}>{left}</div>}
      <div className={`min-w-0 space-y-3 ${centreFirst ? "order-1 lg:order-2" : ""}`}>{centre}</div>
      {right && <div className={`min-w-0 lg:col-span-2 ${wideCentre ? "2xl:col-span-1 2xl:sticky 2xl:top-16" : "xl:col-span-1 xl:sticky xl:top-16"} ${centreFirst ? "order-3" : ""}`}>{right}</div>}
    </div>
  );
}

export function RailPanel({ title, sub, children, action, className = "" }: {
  title: string; sub?: string; children: ReactNode; action?: ReactNode; className?: string;
}) {
  return (
    <section className={`app-panel ${className}`} aria-label={title}>
      <div className="app-panel-head flex items-start justify-between gap-2 px-3.5 py-2.5">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold text-[var(--dim)]">{title}</h3>
          {sub && <p className="mt-0.5 text-[11px] leading-snug text-[var(--dim)]">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="px-2 py-2">{children}</div>
    </section>
  );
}

export function RailSection({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="py-1">
      <p className="px-1.5 pb-1 text-xs font-semibold text-[var(--faint)]">{label}</p>
      <ul className="space-y-px">{children}</ul>
    </div>
  );
}

export function TreeButton({ label, meta, active, badge, dim, indent, onClick, onDoubleClick, title }: {
  label: string; meta?: string; active?: boolean; badge?: string; dim?: boolean; indent?: boolean;
  onClick: () => void; onDoubleClick?: () => void; title?: string;
}) {
  return (
    <li>
      <button type="button" onClick={onClick} onDoubleClick={onDoubleClick} aria-pressed={active}
        title={title ?? (onDoubleClick ? `${label} — double-click to open` : label)}
        className={`flex min-h-9 w-full items-center gap-2 rounded-md ${indent ? "pl-6 pr-2" : "px-2"} py-1.5 text-left text-[13px] leading-tight transition-colors ${
          active
            ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] font-bold text-[var(--text)] shadow-[inset_2px_0_0_var(--accent)]"
            : dim ? "text-[var(--dim)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"
            : "font-medium text-[var(--text)] hover:bg-[var(--surface-3)]"}`}>
        <span className="min-w-0 flex-1 break-words">{label}</span>
        {meta && <span className="shrink-0 font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">{meta}</span>}
        {badge && (
          <span className="shrink-0 rounded-full bg-[var(--surface-3)] px-1.5 py-px font-mono text-[11px] font-bold text-[var(--dim)]">{badge}</span>
        )}
      </button>
    </li>
  );
}

export type RibbonGroup = {
  label: string;
  tools: { label: string; active?: boolean; disabled?: boolean; title?: string; onClick: () => void }[];
};

/** Slim tool ribbon grouped by task — same place, same grouping, every time. */
export function ToolRibbon({ groups, label }: { groups: RibbonGroup[]; label: string }) {
  return (
    <div className="app-ribbon flex flex-wrap items-stretch gap-x-1 gap-y-1 px-2 py-1.5" role="toolbar" aria-label={label}>
      {groups.map((g, i) => (
        <div key={g.label} className={`flex flex-wrap items-center gap-1 ${i > 0 ? "border-l border-[var(--border)] pl-2" : ""}`}>
          <span className="hidden px-1 text-xs font-semibold text-[var(--faint)] sm:inline">{g.label}</span>
          {g.tools.map((t) => (
            <button key={t.label} type="button" onClick={t.onClick} disabled={t.disabled}
              aria-pressed={t.active} title={t.title ?? t.label}
              className={`min-h-9 rounded-md px-2.5 text-xs font-bold transition-colors disabled:opacity-45 ${
                t.active
                  ? "bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-[var(--accent-soft)] shadow-[inset_0_-2px_0_var(--accent)]"
                  : "text-[var(--dim)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"}`}>
              {t.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Info Strip: the active tool's parameters, always in the same place. */
export function InfoStrip({ tool, children }: { tool: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2"
      aria-label={`Active tool: ${tool}`}>
      <span className="text-xs font-semibold text-[var(--accent-soft)]">{tool}</span>
      {children}
    </div>
  );
}

export function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <span className="text-xs text-[var(--dim)]">
      <span className="text-xs font-semibold">{label}</span>{" "}
      <span className="font-semibold text-[var(--text)]">{value}</span>
    </span>
  );
}

/** View Strip at the bottom of the active view: scale, visibility,
    display style, revision filter — and an honest "modified" warning
    with one-click restore when the view drifts from its saved state. */
export function ViewStrip({ children, modified, onRestore }: {
  children: ReactNode; modified?: boolean; onRestore?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2"
      aria-label="View settings">
      <span className="text-xs font-semibold text-[var(--dim)]">View</span>
      {children}
      {modified && onRestore && (
        <span className="ml-auto inline-flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--warning-text)]" role="status">
          Modified from saved view
          <button type="button" onClick={onRestore}
            className="min-h-9 rounded-md border border-[color-mix(in_srgb,var(--amber)_55%,transparent)] px-2.5 text-xs font-bold text-[var(--warning-text)] hover:bg-[color-mix(in_srgb,var(--amber)_10%,transparent)]">
            Restore saved view
          </button>
        </span>
      )}
    </div>
  );
}

export function ViewToggle({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-9 rounded-full px-2.5 text-xs font-bold transition-colors ${
        on ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-soft)]"
           : "text-[var(--dim)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"}`}>
      {on ? "◉" : "○"} {label}
    </button>
  );
}

/** KPI strip: large numbers first, before any chart. */
export function KpiStrip({ items }: {
  items: { label: string; value: string; note?: string; tone?: "danger" | "warning" | "success" }[];
}) {
  return (
    <dl className="app-panel grid grid-cols-2 gap-px bg-[var(--border)] lg:grid-cols-4"
      style={{ gridTemplateColumns: undefined }}>
      {items.map((k) => (
        <div key={k.label} className="bg-[var(--surface)] px-4 py-3">
          <dt className="text-xs font-semibold text-[var(--dim)]">{k.label}</dt>
          <dd className={`mt-1 break-words text-[26px] font-extrabold leading-none tracking-tight ${
            k.tone === "danger" ? "text-[var(--danger)]" : k.tone === "warning" ? "text-[var(--warning-text)]"
            : k.tone === "success" ? "text-[var(--success)]" : ""}`} title={k.value}>{k.value}</dd>
          {k.note && <dd className="mt-1 text-[11px] leading-snug text-[var(--dim)]">{k.note}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Right-hand inspector: type/selection on top, instance values below. */
export function InspectorPanel({ eyebrow, title, sub, children, action }: {
  eyebrow: string; title: string; sub?: string; children: ReactNode; action?: ReactNode;
}) {
  return (
    <section className="app-panel" aria-label={`Inspector: ${title}`}>
      <div className="app-panel-head px-3.5 py-2.5">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">{eyebrow}</p>
        <div className="mt-0.5 flex items-start justify-between gap-2">
          <h3 className="min-w-0 text-[15px] font-bold leading-tight tracking-tight">{title}</h3>
          {action}
        </div>
        {sub && <p className="mt-0.5 text-[11px] leading-snug text-[var(--dim)]">{sub}</p>}
      </div>
      <div className="px-3.5 py-3">{children}</div>
    </section>
  );
}

export function InspectorRows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-[var(--border)]">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-3 py-1.5">
          <dt className="text-xs font-semibold text-[var(--dim)]">{k}</dt>
          <dd className="min-w-0 break-words text-right text-[13px] font-semibold" title={v}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** One calm summary strip — a verdict and its evidence, in one line. */
export function SummaryStrip({ label, verdict, detail, tone, action }: {
  label: string; verdict: string; detail?: string;
  tone?: "success" | "warning" | "danger" | "neutral"; action?: ReactNode;
}) {
  const dot = tone === "success" ? "var(--success)" : tone === "warning" ? "var(--amber)"
    : tone === "danger" ? "var(--danger)" : "var(--accent)";
  return (
    <div className="app-panel flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" role="status">
      <span className="inline-flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: dot }} aria-hidden />
        <span className="text-xs font-semibold text-[var(--dim)]">{label}</span>
      </span>
      <p className="min-w-0 flex-1 text-sm leading-snug">
        <span className="font-bold">{verdict}</span>
        {detail && <span className="text-[var(--dim)]"> — {detail}</span>}
      </p>
      {action}
    </div>
  );
}

export function Legend({ items }: { items: { swatch: string; label: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Legend">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--dim)]">
          <span className="h-2.5 w-2.5 rounded-sm border border-[var(--border-strong)]" style={{ background: i.swatch }} aria-hidden />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

/** Row-shaped skeletons while an answer loads — the shape of what's coming. */
export function SkeletonRows({ rows = 4, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="space-y-2">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3" aria-hidden>
          <span className="h-2 w-16 shrink-0 animate-pulse rounded bg-[var(--surface-3)]" />
          <span className="h-2 animate-pulse rounded bg-[var(--surface-3)]" style={{ width: `${92 - i * 14}%` }} />
        </div>
      ))}
      <span className="sr-only">{label}…</span>
    </div>
  );
}

/** The publishing pipeline, visible: model → saved view → sheet → set. */
export function PipelineStrip({ steps }: {
  steps: { label: string; state: string; onClick: () => void }[];
}) {
  return (
    <ol className="app-panel flex flex-wrap items-stretch" aria-label="Documentation pipeline">
      {steps.map((s, i) => (
        <li key={s.label} className="flex min-w-[130px] flex-1 items-stretch">
          <button type="button" onClick={s.onClick}
            className="min-h-11 flex-1 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--surface-3)]">
            <span className="block text-xs font-semibold text-[var(--dim)]">
              {String(i + 1).padStart(2, "0")} · {s.label}
            </span>
            <span className="mt-0.5 block break-words text-[13px] font-bold" title={s.state}>{s.state}</span>
          </button>
          {i < steps.length - 1 && (
            <span className="flex items-center pr-1 text-[var(--faint)]" aria-hidden>→</span>
          )}
        </li>
      ))}
    </ol>
  );
}

export function SegmentedTabs({ tabs, active, onPick, label }: {
  tabs: { id: string; label: string; badge?: string }[];
  active: string; onPick: (id: string) => void; label: string;
}) {
  return (
    <div className="app-ribbon flex flex-wrap gap-1 p-1" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={active === t.id} onClick={() => onPick(t.id)}
          className={`min-h-11 min-w-0 flex-1 break-words rounded-md px-3 text-[13px] font-bold leading-tight transition-colors sm:flex-none ${
            active === t.id
              ? "bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-[var(--text)] shadow-[inset_0_-2px_0_var(--accent)]"
              : "text-[var(--dim)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"}`}>
          {t.label}
          {t.badge && <span className="ml-1.5 font-mono text-[11px] text-[var(--dim)]">{t.badge}</span>}
        </button>
      ))}
    </div>
  );
}

/** Bottom status bar for viewer divisions: active-tool prompt + scope. */
export function ViewerStatusBar({ prompt, scope, children }: {
  prompt: string; scope: string; children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2"
      aria-label="Viewer status">
      <span className="inline-flex items-center gap-2 text-xs font-semibold">
        <span className="h-2 w-2 rounded-full bg-[var(--success)]" aria-hidden /> {prompt}
      </span>
      <span className="font-mono text-[11px] tracking-wide text-[var(--dim)]">{scope}</span>
      {children}
    </div>
  );
}

export function Monogram({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
  return (
    <span aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-md border border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] font-mono font-bold text-[var(--accent-soft)] ${
        size === "lg" ? "h-12 w-12 text-sm" : "h-10 w-10 text-xs"}`}>
      {initials}
    </span>
  );
}

export function VerificationBadge({ status }: { status: string }) {
  const verified = status === "verified";
  const pending = status === "pending";
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold tracking-wide ${
      verified ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]"
      : pending ? "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"
      : "bg-[var(--surface-3)] text-[var(--dim)]"}`}>
      {verified ? "✓ VERIFIED" : pending ? "PENDING VERIFICATION" : "UNVERIFIED"}
    </span>
  );
}
