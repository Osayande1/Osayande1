import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";

const KIND: Record<string, string> = {
  early_access: "Early access", demo: "Guided walkthrough", pricing: "Pricing", contact: "Message",
};
const STATUSES = ["new", "contacted", "invited", "archived"] as const;

/** Owner view of everything the public launch page collects. */
export function LaunchRequests() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<string>("open");
  const q = useQuery({ queryKey: ["access-requests"], queryFn: () => api.getAccessRequests({}) });
  const setStatus = useMutation({
    mutationFn: (v: { id: number; status: (typeof STATUSES)[number] }) => api.setAccessRequestStatus(v),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["access-requests"] }),
  });
  const rows = q.data?.requests ?? [];
  const visible = rows.filter((r) =>
    filter === "all" ? true : filter === "open" ? r.status !== "archived" : r.status === filter);
  const fresh = rows.filter((r) => r.status === "new").length;

  return (
    <section className="mt-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5" aria-label="Launch page requests">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] tracking-wide text-[var(--accent)]">Launch page</p>
          <h2 className="mt-1 text-lg font-bold tracking-tight">
            Requests from the public page{fresh ? ` · ${fresh} new` : ""}
          </h2>
          <p className="mt-0.5 text-sm text-[var(--dim)]">
            Early access, walkthrough, pricing and contact requests land here. Reply by email, then move each one along.
          </p>
        </div>
        {rows.length > 0 && (
          <select aria-label="Filter requests" value={filter} onChange={(e) => setFilter(e.target.value)}
            className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
            <option value="open">Open requests</option>
            <option value="new">New only</option>
            <option value="contacted">Contacted</option>
            <option value="invited">Invited</option>
            <option value="all">Everything, archived too</option>
          </select>
        )}
      </div>

      {q.isPending ? (
        <p className="mt-4 text-sm text-[var(--dim)]">Loading requests…</p>
      ) : rows.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-[var(--border)] px-5 py-5 text-sm leading-relaxed text-[var(--dim)]">
          Nothing yet — the form is live on the launch page, and the first practice that asks for
          access will appear here with their role, country and the divisions they care about.
        </p>
      ) : visible.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--dim)]">No requests in that state.</p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {visible.map((r) => (
            <li key={r.id} className="rounded-xl border border-[var(--border)] px-4 py-3.5">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[11px] text-[var(--accent)]">
                    {KIND[r.kind]?.toUpperCase()} · {new Date(r.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </p>
                  <p className="mt-0.5 font-semibold">
                    {r.name}
                    {r.organisation && <span className="font-normal text-[var(--dim)]"> · {r.organisation}</span>}
                  </p>
                  <p className="text-sm text-[var(--dim)]">
                    {[r.role, r.country, r.teamSize && `team ${r.teamSize}`].filter(Boolean).join(" · ")}
                  </p>
                  {r.interests && <p className="mt-1 font-mono text-[11px] text-[var(--dim)]">CARES ABOUT {r.interests.toUpperCase()}</p>}
                  {r.message && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{r.message}</p>}
                </div>
                <div className="flex flex-col items-stretch gap-2">
                  <a href={`mailto:${r.email}?subject=${encodeURIComponent(`ARCHSPHERE — your ${KIND[r.kind]?.toLowerCase()} request`)}`}
                    className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--on-accent)]">
                    Reply by email
                  </a>
                  <select aria-label={`Status for ${r.name}`} value={r.status}
                    onChange={(e) => setStatus.mutate({ id: r.id, status: e.target.value as (typeof STATUSES)[number] })}
                    className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm">
                    {STATUSES.map((s) => <option key={s} value={s}>{s[0]!.toUpperCase() + s.slice(1)}</option>)}
                  </select>
                  <span className="max-w-44 break-words font-mono text-[11px] text-[var(--dim)]" title={r.email}>{r.email}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
