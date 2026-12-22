import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";

/**
 * Shared machinery for the complete-application workflows: one query for a
 * project's invitations, discussion, quotations, calculations, commercial
 * records, handover and monitoring, plus the section heading every new
 * workspace uses so the divisions read as one application.
 */
export type Ops = ApiResponse<typeof api, "getProjectOps">;
export type Invitation = Ops["invitations"][number];
export type Rfq = Ops["rfqs"][number];
export type Quote = Ops["quotes"][number];
export type Calc = Ops["calcs"][number];
export type Valuation = Ops["valuations"][number];

export function useOps(projectId: number) {
  return useQuery({
    queryKey: ["ops", projectId],
    queryFn: () => api.getProjectOps({ projectId }),
  });
}

export function useOpsInvalidate(projectId: number, invalidate: () => void) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["ops", projectId] });
    qc.invalidateQueries({ queryKey: ["record", projectId] });
    qc.invalidateQueries({ queryKey: ["tools", projectId] });
    qc.invalidateQueries({ queryKey: ["connect"] });
    qc.invalidateQueries({ queryKey: ["admin"] });
    invalidate();
  };
}

export function OpsHeading({ code, title, sub }: { code: string; title: string; sub: string }) {
  return (
    <div className="mt-12 border-t border-[var(--border)] pt-8">
      <p className="font-mono text-xs tracking-[0.2em] text-[#8a6a35] dark:text-[#dcb87a]">{code}</p>
      <h3 className="mt-1.5 text-2xl font-bold tracking-tight">{title}</h3>
      <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--dim)]">{sub}</p>
    </div>
  );
}

export const pill = (tone: "ok" | "warn" | "bad" | "dim" | "info") =>
  `shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
    {
      ok: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
      warn: "bg-[#e8a13a]/15 text-[#8a5a06] dark:text-[#e8a13a]",
      bad: "bg-red-500/12 text-red-700 dark:text-red-300",
      dim: "bg-slate-500/12 text-slate-600 dark:text-slate-300",
      info: "bg-[#2fb6d9]/15 text-[#0b5a73] dark:text-[#7fd4ec]",
    }[tone]
  }`;

export const selectCls =
  "min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";

/** A small bar chart drawn from exactly the numbers the table beside it shows. */
export function Bars({ rows, format }: {
  rows: { label: string; value: number; color?: string; note?: string }[];
  format: (n: number) => string;
}) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  if (!rows.length) return null;
  return (
    <ul className="mt-4 space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 text-sm">
          <span className="min-w-0">
            <span className="block truncate font-medium" title={r.label}>{r.label}</span>
            {r.note && <span className="block text-xs text-[var(--dim)]">{r.note}</span>}
          </span>
          <span className="flex items-center gap-2">
            <span className="h-3 flex-1 overflow-hidden rounded bg-[var(--border)]" aria-hidden>
              <span className="block h-full rounded" style={{
                width: `${Math.min(100, (Math.abs(r.value) / max) * 100)}%`,
                background: r.color ?? "#c19a5b",
              }} />
            </span>
            <span className="w-28 shrink-0 text-right font-mono text-xs font-semibold">{format(r.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
