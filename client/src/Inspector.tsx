import { useMemo, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { floorName, money } from "./data";
import { coordinationFlags, siteMetrics, type Detail } from "./analysis";
import { SeverityChip } from "./ui";
import { useProjectRecord } from "./ProjectRecord";

type Element = {
  key: string;
  group: string;
  name: string;
  tab: string;
  properties: [string, string][];
  sources: string[];
  findings: { severity: "high" | "medium" | "low"; title: string; detail: string }[];
  relationships: string[];
};

/**
 * The contextual inspector from section 07. Select any element the workspace
 * actually holds — a modelled room, the plot, a BOQ line, an asset, a file —
 * and it shows properties, where the information came from, what the
 * coordination run found, and what else a change would touch. This is the
 * Building Intelligence Graph at the scale today's model supports: real
 * relationships, no invented material or fire data.
 */
export function Inspector({ data, invalidate, goTab, onClose }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void; onClose: () => void;
}) {
  const p = data.project!;
  const record = useProjectRecord(p.id);
  const elements = useMemo(() => buildElements(data, record.data), [data, record.data]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [tasked, setTasked] = useState<Set<string>>(new Set());
  const selected = elements.find((e) => e.key === selectedKey) ?? elements[0] ?? null;
  const visible = elements.filter((e) => `${e.group} ${e.name}`.toLowerCase().includes(query.toLowerCase()));

  const makeTask = useMutation({
    mutationFn: (f: { title: string; tab: string }) => api.addTask({
      projectId: p.id, division: f.tab === "documents" || f.tab === "record" ? "intelligence" : f.tab,
      title: f.title.slice(0, 200), priority: "normal", dueDate: null, assignee: "",
    }),
    onSuccess: (_r, f) => setTasked((s) => new Set(s).add(f.title)),
    onSettled: invalidate,
  });

  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Contextual inspector">
      <button type="button" aria-label="Dismiss inspector" onClick={onClose} className="absolute inset-0 bg-black/55" />
      {/* Full-width sheet on phone; side drawer only once there's room. */}
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-none flex-col border-l border-[var(--border)] bg-[var(--surface-3)] pt-safe text-[var(--text)] shadow-2xl sm:w-[92vw] sm:max-w-md">
        <div className="flex items-start gap-3 border-b border-[var(--border)] px-4 py-4 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--bronze-bright)]">Contextual inspector</p>
            <h2 className="mt-0.5 break-words text-lg font-bold leading-tight tracking-tight">{selected ? selected.name : "Nothing to inspect yet"}</h2>
            <p className="text-xs text-[var(--dim)]">{p.name} · properties, sources and findings</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close inspector"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[var(--border)] text-lg">✕</button>
        </div>

        {elements.length === 0 ? (
          <div className="px-5 py-6 text-sm leading-relaxed text-[var(--dim)]">
            <p>The inspector reads real elements, and this project doesn't hold any yet.</p>
            <p className="mt-2 text-[var(--dim)]">
              Record the site, draw rooms in Studio, or add a BOQ line — each one becomes selectable
              here, with its sources and the checks that touch it.
            </p>
            <button type="button" onClick={() => { goTab("site"); onClose(); }}
              className="mt-4 min-h-11 rounded-lg bg-[var(--bronze)] px-4 text-sm font-bold text-[var(--on-bronze)]">
              Start with the site
            </button>
          </div>
        ) : (
          <>
            <div className="border-b border-[var(--border)] px-4 py-3 sm:px-5">
              <input aria-label="Find an element to inspect" value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="Find an element — room, plot, BOQ line, asset, file…"
                className="min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--dim)] outline-none focus:border-[var(--bronze)]" />
              <div className="mt-2.5 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                {visible.map((e) => (
                  <button key={e.key} type="button" aria-pressed={selected?.key === e.key}
                    onClick={() => setSelectedKey(e.key)}
                    className={`min-h-9 rounded-full px-3 text-xs font-semibold ${
                      selected?.key === e.key ? "bg-[var(--bronze)] text-[var(--on-bronze)]" : "border border-[var(--border)] text-[var(--dim)] hover:border-[var(--bronze)]"
                    }`}>
                    <span className="text-xs font-semibold opacity-70">{e.group} · </span>{e.name}
                    {e.findings.some((f) => f.severity === "high") && <span className="ml-1.5 text-[var(--danger)]" aria-label="has a high-severity finding">●</span>}
                  </button>
                ))}
                {visible.length === 0 && <p className="text-sm text-[var(--dim)]">No element matches “{query}”.</p>}
              </div>
            </div>

            {selected && (
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain break-words px-4 py-4 pb-safe sm:px-5">
                <Section title="Properties">
                  <dl className="divide-y divide-[var(--border)] text-sm">
                    {selected.properties.map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-4 py-2">
                        <dt className="shrink-0 text-[var(--dim)]">{k}</dt>
                        <dd className="text-right font-mono text-[13px] text-[var(--accent-soft)]">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </Section>

                <Section title="AI & coordination findings">
                  {selected.findings.length === 0 ? (
                    <p className="text-sm leading-relaxed text-[var(--dim)]">
                      The coordination run has nothing against this element. That means no clash,
                      breach or missing input was detected — not that a professional has approved it.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {selected.findings.map((f) => (
                        <li key={f.title} className="rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
                          <div className="flex items-center gap-2">
                            <SeverityChip severity={f.severity} />
                            <span className="text-sm font-bold">{f.title}</span>
                          </div>
                          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{f.detail}</p>
                          {(!data.access.shared || data.access.accessLevel !== "viewer") && (
                            tasked.has(f.title) ? (
                              <p className="mt-2 text-xs font-bold text-[var(--success)]">✓ Task created</p>
                            ) : (
                              <button type="button" disabled={makeTask.isPending}
                                onClick={() => makeTask.mutate({ title: f.title, tab: selected.tab })}
                                className="mt-2 min-h-9 rounded-lg border border-[var(--bronze)] px-3 text-xs font-bold text-[var(--bronze-bright)] disabled:opacity-50">
                                Create task from this finding
                              </button>
                            )
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>

                <Section title="If this changes, check">
                  {selected.relationships.length === 0 ? (
                    <p className="text-sm text-[var(--dim)]">No recorded relationships yet.</p>
                  ) : (
                    <ul className="space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
                      {selected.relationships.map((r) => (
                        <li key={r} className="flex gap-2"><span className="text-[var(--bronze)]" aria-hidden>→</span>{r}</li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2.5 text-[13px] leading-relaxed text-[var(--dim)]">
                    ARCHSPHERE creates review items rather than silently changing approved drawings
                    or professional calculations.
                  </p>
                </Section>

                <Section title="Sources">
                  <ul className="space-y-1.5 text-sm leading-relaxed text-[var(--dim)]">
                    {selected.sources.map((s) => <li key={s}>• {s}</li>)}
                  </ul>
                </Section>

                <div className="mt-6 flex flex-wrap gap-2">
                  <button type="button" onClick={() => { goTab(selected.tab); onClose(); }}
                    className="min-h-11 rounded-lg bg-[var(--bronze)] px-4 text-sm font-bold text-[var(--on-bronze)]">
                    Open it where it lives
                  </button>
                  <button type="button" onClick={() => { goTab("intelligence"); onClose(); }}
                    className="min-h-11 rounded-lg border border-[var(--border)] px-4 text-sm font-semibold text-[var(--text)]">
                    Ask an agent
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5 first:mt-0">
      <h3 className="text-xs font-semibold text-[var(--bronze-bright)]">{title.toUpperCase()}</h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}

function buildElements(data: Detail, rec: ReturnType<typeof useProjectRecord>["data"]): Element[] {
  const p = data.project!;
  const flags = coordinationFlags(data);
  const out: Element[] = [];
  const site = data.site;
  const metrics = siteMetrics(site, p);

  if (site) {
    out.push({
      key: "plot", group: "Site", name: "The plot", tab: "site",
      properties: [
        ["Dimensions", site.plotWidth && site.plotLength ? `${site.plotWidth} × ${site.plotLength} m` : "Not recorded"],
        ["Plot area", metrics.plotArea ? `${Math.round(metrics.plotArea)} m²` : "—"],
        ["Buildable envelope", metrics.envelope ? `${Math.round(metrics.envelope.area)} m²` : "Needs setbacks"],
        ["Frontage faces", site.orientation || "Not recorded"],
        ["Zoning", site.zoning || "Not recorded"],
        ["Flood risk", site.floodRisk],
        ["Soil", site.soil || "Not recorded"],
        ["Coordinates", site.latitude != null && site.longitude != null ? `${site.latitude}, ${site.longitude}` : "Not recorded"],
        ["Confidence", site.confidence],
      ],
      sources: [
        site.sourceName
          ? `${site.sourceName}${site.sourceDate ? `, dated ${site.sourceDate}` : " — no source date recorded"}`
          : "No source recorded for the site data. Add the survey or authority it came from, with its date.",
        `Site analysis last edited ${site.updatedAt.slice(0, 10)} · jurisdiction ${[p.location, p.country].filter(Boolean).join(", ") || "not recorded"}`,
      ],
      findings: flags.filter((f) => ["Site", "Regulations", "Civil & drainage"].includes(f.system) && !f.roomIds?.length)
        .map((f) => ({ severity: f.severity, title: f.title, detail: f.detail })),
      relationships: [
        "Studio boundary and setbacks — every room is checked against this envelope",
        "Feasibility — plot area drives coverage, maximum floor area and the appraisal",
        "Engineering — flood level and soil drive foundations and drainage",
      ],
    });
  }

  for (const r of data.rooms) {
    const area = r.width * r.length;
    const neighbours = data.rooms.filter((o) => o.id !== r.id && o.floor === r.floor &&
      Math.abs(o.x - (r.x + r.width)) < 0.3 || (o.id !== r.id && o.floor === r.floor && Math.abs(r.x - (o.x + o.width)) < 0.3));
    out.push({
      key: `room-${r.id}`, group: "Model", name: r.name, tab: "studio",
      properties: [
        ["Type", r.kind],
        ["Floor", floorName(r.floor)],
        ["Dimensions", `${r.width} × ${r.length} m`],
        ["Area", `${area.toFixed(1)} m²`],
        ["Position", `${r.x}, ${r.y} m from the front-left corner`],
        ["Clear span", `${Math.min(r.width, r.length).toFixed(1)} m`],
        ["Floor finish", r.finish || "Not specified"],
        ["Perimeter", `${(2 * (r.width + r.length)).toFixed(1)} m of wall`],
      ],
      sources: [
        "Studio room model, drawn by you at true scale",
        ...(site ? ["Checked against the recorded site envelope and planning limits"] : ["No site recorded, so setbacks and coverage can't be checked"]),
      ],
      findings: flags.filter((f) => f.roomIds?.includes(r.id))
        .map((f) => ({ severity: f.severity, title: f.title, detail: f.detail })),
      relationships: [
        `Quantity takeoff — ${area.toFixed(1)} m² of ${r.finish || "floor finish"}, ceilings, skirting and wall measure`,
        ...(neighbours.length ? [`Shares a wall line with ${[...new Set(neighbours.map((n) => n.name))].join(", ")}`] : []),
        ...(/bath|kitchen|wc/i.test(`${r.kind} ${r.name}`)
          ? ["Plumbing — drainage falls and the stack below it", "Electrical — small power, extract and water heating"]
          : ["Structure — span drives slab depth and beam positions", "MEP — lighting, cooling load and containment routes"]),
        "Drawings — any issued plan revision that shows this floor",
      ],
    });
  }

  for (const b of data.boq) {
    out.push({
      key: `boq-${b.id}`, group: "Cost", name: b.description, tab: "build",
      properties: [
        ["Section", b.section],
        ["Quantity", `${b.quantity.toLocaleString()} ${b.unit}`],
        ["Rate", `${money(p.currency, b.rate)} / ${b.unit}`],
        ["Amount", money(p.currency, b.quantity * b.rate)],
        ["Rate source", b.source || "Not recorded"],
      ],
      sources: [
        b.source ? `Line source: ${b.source}` : "No source on this line. A rate without a quotation or a date ages quietly.",
        "Bill of quantities, priced by you — ARCHSPHERE holds no market price database to borrow from",
      ],
      findings: b.rate === 0
        ? [{ severity: "medium" as const, title: "This line isn't priced", detail: "It contributes nothing to the total, so the BOQ understates the project until a real rate lands." }]
        : [],
      relationships: [
        "Budget position and project health on the dashboard",
        "Procurement — the order that eventually buys this quantity",
        ...(b.source === "Studio takeoff" ? ["Studio model — moving rooms changes the quantity behind this line"] : []),
      ],
    });
  }

  for (const a of data.assets) {
    out.push({
      key: `asset-${a.id}`, group: "Twin", name: a.name, tab: "twin",
      properties: [
        ["System", a.system],
        ["Location", a.locationInBuilding || "Not recorded"],
        ["Condition", a.condition],
        ["Installed", a.installedDate ?? "Not recorded"],
        ["Warranty ends", a.warrantyEnd ?? "Not recorded"],
        ["Next service", a.nextService ?? "No interval set"],
      ],
      sources: ["Twin asset register, recorded by you", ...(a.notes ? [a.notes] : [])],
      findings: a.nextService && a.nextService < data.today
        ? [{ severity: "high" as const, title: "Overdue for service", detail: `Due ${a.nextService}. Log the service in Twin and the next date resets itself.` }]
        : a.condition === "poor"
          ? [{ severity: "medium" as const, title: "Recorded in poor condition", detail: "Worth a repair or replacement decision before it becomes an emergency." }]
          : [],
      relationships: ["Maintenance history and lifecycle cost", "Warranty claim window", "Renovation planning"],
    });
  }

  for (const d of data.documents) {
    const rev = rec?.revisions.find((r) => r.documentId === d.id);
    out.push({
      key: `doc-${d.id}`, group: "File", name: d.name, tab: "documents",
      properties: [
        ["Category", d.category],
        ["Division", d.division],
        ["Size", `${(d.sizeBytes / 1024).toFixed(0)} KB`],
        ["Uploaded", d.createdAt.slice(0, 10)],
        ["Revision", rev ? `${rev.reference || rev.title} rev ${rev.revision} (${rev.status.replace("_", " ")})` : "Not revision-controlled"],
      ],
      sources: [
        "Uploaded by you into this project's document register",
        "Agents may cite this file's title, category and date. They have not read its contents, and they won't claim to.",
      ],
      findings: rev ? [] : [{
        severity: "low" as const, title: "Not under revision control",
        detail: "If this is a drawing or report that will change, record a revision in the project record so nobody builds from a superseded copy.",
      }],
      relationships: rev ? ["Revision register and whoever reviewed that state"] : ["Approvals that may depend on it"],
    });
  }

  for (const i of rec?.issues ?? []) {
    if (i.status === "closed") continue;
    out.push({
      key: `issue-${i.id}`, group: "Issue", name: i.title, tab: "engineering",
      properties: [
        ["Discipline", i.discipline], ["Severity", i.severity],
        ["Status", i.status.replace("_", " ")], ["Owner", i.assignee || "No owner yet"],
        ["Raised", i.createdAt.slice(0, 10)],
      ],
      sources: [i.sourceKey ? "Promoted from the automated coordination run" : "Raised by you in Engineering"],
      findings: i.assignee ? [] : [{
        severity: "medium" as const, title: "No owner",
        detail: "An issue nobody owns stays open by default. Name the person who resolves it.",
      }],
      relationships: ["The model elements it names", "Drawings issued while it's open", "Cost, if the fix moves structure or services"],
    });
  }
  return out;
}
