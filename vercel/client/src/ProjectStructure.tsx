import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { STAGES, compactMoney, daysFrom, dueLabel, floorName, fmtDate, money } from "./data";
import { boqSummary, coordinationFlags, gfaOf, type Detail } from "./analysis";
import { HealthChip, type Rag } from "./ui";
import { Model3D, useTools } from "./tools";
import { AppIcon, type AppIconName } from "./AppIcons";
import { StructureModel, structureKindForType } from "./Structures";
import { profileHeadline } from "./global";

/**
 * The structure every real project automatically opens with — ARCHSPHERE's
 * own arrangement, in ARCHSPHERE's design language:
 *
 *   3D structure      model tree · large interactive model · inspector,
 *                     toolbar above, status bar below
 *   Material quantity measured materials + the real BOQ register
 *   Schedule          Gantt programme + dated tasks, linked to the model
 *   BIM explorer      the model register as a queryable grid
 *   Documents & site  common data environment + photo-first site records
 *
 * Nothing here is a demonstration. Every panel reads this project's own
 * record — rooms, elements, BOQ lines, programme, documents, field
 * records — and says so plainly when that part of the record is still
 * empty. The heavy panels are the same working components the divisions
 * use, so an edit made here is the same edit everywhere.
 */

const MaterialQuantity = lazy(() => import("./Materials").then((m) => ({ default: m.MaterialQuantity })));
const BimExplorer = lazy(() => import("./BimExplorer").then((m) => ({ default: m.BimExplorer })));
const CommonDataEnvironment = lazy(() => import("./BuildCde").then((m) => ({ default: m.CommonDataEnvironment })));
const FourDProgramme = lazy(() => import("./BuildCde").then((m) => ({ default: m.FourDProgramme })));
const FieldLoop = lazy(() => import("./BuildField").then((m) => ({ default: m.FieldLoop })));

export type StructureView = "structure" | "materials" | "schedule" | "explorer" | "documents";

function PanelLoading({ label }: { label: string }) {
  return (
    <div className="app-panel px-5 py-8" role="status" aria-label={`${label} loading`}>
      <p className="text-xs font-semibold text-[var(--accent-soft)]">Project structure</p>
      <p className="mt-2 font-bold tracking-tight">{label}…</p>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[var(--surface-3)]" aria-hidden>
        <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent)]" />
      </div>
    </div>
  );
}

export function ProjectStructure({ data, invalidate, goTab }: {
  data: Detail;
  invalidate: () => void;
  goTab: (tab: string) => void;
}) {
  const p = data.project!;
  const tools = useTools(p.id);
  const elements = tools.data?.elements ?? [];
  const fieldRecords = tools.data?.fieldRecords ?? [];
  const [view, setView] = useState<StructureView>(() => {
    try {
      const pending = sessionStorage.getItem("archsphere-structure-view");
      if (pending === "structure" || pending === "materials" || pending === "schedule"
        || pending === "explorer" || pending === "documents") return pending;
    } catch { /* private mode */ }
    return "structure";
  });
  /* The guided tour drives these views in the real app. */
  useEffect(() => {
    const onView = (e: Event) => {
      const v = (e as CustomEvent<string>).detail;
      if (v === "structure" || v === "materials" || v === "schedule" || v === "explorer" || v === "documents") {
        setView(v);
        requestAnimationFrame(() =>
          document.getElementById("project-structure")?.scrollIntoView({ block: "start", behavior: "smooth" }));
      }
    };
    window.addEventListener("archsphere:structure-view", onView);
    return () => window.removeEventListener("archsphere:structure-view", onView);
  }, []);
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const [treeQuery, setTreeQuery] = useState("");

  const sum = boqSummary(data);
  const flags = coordinationFlags(data);
  const photos = data.documents.filter((d) => d.category === "Site photos" && d.mimeType.startsWith("image/"));
  const programme = data.schedule.length
    ? Math.round(data.schedule.reduce((s, i) => s + i.progress, 0) / data.schedule.length)
    : null;
  const currentStage = data.stages.find((s) => s.status === "in_progress")
    ?? data.stages.find((s) => s.status !== "done");
  const selectedRoom = data.rooms.find((r) => r.id === selectedRoomId) ?? null;
  const levels = useMemo(
    () => [...new Set(data.rooms.map((r) => r.floor))].sort((a, b) => a - b),
    [data.rooms],
  );
  const disciplines = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of elements) map.set(e.discipline, (map.get(e.discipline) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [elements]);

  const views: { id: StructureView; label: string; icon: AppIconName; badge: string }[] = [
    { id: "structure", label: "3D structure", icon: "model",
      badge: data.rooms.length ? `${data.rooms.length} spaces` : "structure ready" },
    { id: "materials", label: "Material quantity", icon: "layers",
      badge: data.boq.length ? `${data.boq.length} BOQ lines` : "no BOQ yet" },
    { id: "schedule", label: "Schedule", icon: "schedule",
      badge: programme != null ? `${programme}%` : "no programme" },
    { id: "explorer", label: "BIM explorer", icon: "grid",
      badge: `${data.rooms.length + elements.length} rows` },
    { id: "documents", label: "Documents & site", icon: "documents",
      badge: `${data.documents.length} files · ${photos.length} photos` },
  ];

  const jump = (v: StructureView) => {
    setView(v);
    requestAnimationFrame(() =>
      document.getElementById("project-structure")?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  return (
    <section id="project-structure" className="scroll-mt-3 space-y-2 sm:space-y-3" aria-label={`Project structure for ${p.name}`}>
      {/* Toolbar */}
      <div className="app-panel">
        <div className="app-panel-head hidden flex-col gap-2 px-3 py-2.5 sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 sm:px-5 sm:py-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[var(--accent-soft)]">
              Project structure · {p.type}
              {[p.location, p.country].filter(Boolean).length
                ? ` · ${[p.location, p.country].filter(Boolean).join(", ")}` : ""}
            </p>
            <h2 className="break-words text-lg font-bold leading-tight tracking-tight">{p.name}</h2>
            <p className="mt-0.5 hidden text-[13px] leading-relaxed text-[var(--dim)] xl:block">
              This structure was created automatically when the project was
              created — 3D model, material quantities, schedule, BIM explorer,
              documents &amp; site, all reading the same record. You do not
              build it yourself; recording more detail simply makes it sharper.
            </p>
          </div>
          {data.health && (
            <span className="self-start sm:self-auto">
              <HealthChip rag={data.health.rag as Rag} score={data.health.score} />
            </span>
          )}
          {/* Duplicates the division tabs above; on a phone the model
              matters more than a second row of shortcuts. */}
          <div className="hidden flex-wrap gap-1.5 sm:flex">
            <button type="button" onClick={() => goTab("studio")} className="app-tool min-h-11">
              <AppIcon name="studio" className="h-4 w-4" /> Edit in Studio
            </button>
            <button type="button" onClick={() => goTab("build")} className="app-tool min-h-11">
              <AppIcon name="build" className="h-4 w-4" /> Build
            </button>
            <button type="button" onClick={() => goTab("engineering")} className="app-tool min-h-11">
              <AppIcon name="engineering" className="h-4 w-4" /> Engineering
            </button>
          </div>
        </div>
        <nav className="app-thin-scroll flex gap-1 overflow-x-auto px-2 py-1.5 [mask-image:linear-gradient(90deg,black_92%,transparent)] sm:flex-wrap sm:overflow-visible sm:py-2 sm:[mask-image:none]" aria-label="Project structure views">
          {views.map((v) => (
            <button key={v.id} type="button" onClick={() => setView(v.id)} aria-pressed={view === v.id}
              className={`flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 text-left text-sm font-bold ${
                view === v.id
                  ? "bg-[color-mix(in_srgb,var(--accent)_18%,transparent)] text-[var(--text)] shadow-[inset_0_-2px_0_var(--accent)]"
                  : "text-[var(--dim)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]"
              }`}>
              <span className={`shrink-0 ${view === v.id ? "text-[var(--accent-soft)]" : "text-[var(--dim)]"}`}>
                <AppIcon name={v.icon} className="h-[18px] w-[18px]" />
              </span>
              <span className="flex min-w-0 items-baseline gap-2">
                <span className="leading-tight">{v.label}</span>
                <span className="hidden whitespace-nowrap font-mono text-[11px] font-semibold text-[var(--dim)] sm:inline">{v.badge}</span>
              </span>
            </button>
          ))}
        </nav>
        {/* Status bar */}
        <div className="hidden flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--border)] px-4 py-2 font-mono text-[11px] font-semibold tracking-wide text-[var(--dim)] sm:flex sm:px-5"
          role="status" aria-label="Project status">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--success)]" aria-hidden />
            RECORD LIVE
          </span>
          <span>{currentStage ? `STAGE ${String(currentStage.stage + 1).padStart(2, "0")} ${STAGES[currentStage.stage]?.name.toUpperCase()}` : "ALL STAGES DONE"}</span>
          <span>{data.rooms.length} SPACES · {elements.length} ELEMENTS · {data.walls.length} WALLS</span>
          <span>{data.boq.length ? `BOQ ${compactMoney(p.currency, sum.total).toUpperCase()}` : "NO BOQ"}</span>
          <span>{programme != null ? `PROGRAMME ${programme}%` : "NO PROGRAMME"}</span>
          <span className={flags.some((f) => f.severity === "high") ? "text-[var(--danger-soft)]" : ""}>
            {flags.length} COORDINATION FLAG{flags.length === 1 ? "" : "S"}
          </span>
          <span className="ml-auto hidden sm:inline">{fmtDate(data.today).toUpperCase()}</span>
        </div>
      </div>

      {view === "structure" && (
        <div className="grid items-stretch gap-3 xl:grid-cols-[264px_minmax(0,1fr)_300px]">
          {/* Model tree */}
          <aside className="app-panel order-2 flex max-h-[640px] flex-col lg:max-h-none xl:order-1" aria-label="Model tree">
            <div className="app-panel-head px-4 py-3">
              <p className="text-xs font-semibold text-[var(--accent-soft)]">Model tree</p>
              <h3 className="font-bold tracking-tight">{p.name}</h3>
              <input aria-label="Find a space in the model tree" value={treeQuery}
                onChange={(e) => setTreeQuery(e.target.value)} placeholder="Find a space…"
                className="mt-2.5 min-h-10 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]" />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
              {data.rooms.length === 0 ? (
                <div className="px-2 py-2">
                  <p className="text-sm font-bold">Structure created — spaces come next</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
                    This structure already exists; you did not have to build it.
                    The tree fills itself automatically as spaces are recorded in
                    Studio — levels, spaces, walls and placed elements, exactly
                    as recorded, never invented.
                  </p>
                  <button type="button" onClick={() => goTab("studio")}
                    className="mt-3 min-h-11 rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
                    Add spaces in Studio →
                  </button>
                </div>
              ) : (
                levels.map((level) => {
                  const rooms = data.rooms.filter((r) =>
                    r.floor === level &&
                    `${r.name} ${r.kind}`.toLowerCase().includes(treeQuery.toLowerCase()));
                  if (!rooms.length) return null;
                  return (
                    <div key={level} className="mb-2">
                      <p className="flex items-baseline justify-between px-2 py-1 text-xs font-bold text-[var(--dim)]">
                        {floorName(level)} floor
                        <span className="font-mono text-[11px]">
                          {rooms.reduce((s, r) => s + r.width * r.length, 0).toFixed(0)} m²
                        </span>
                      </p>
                      <ul>
                        {rooms.map((r) => (
                          <li key={r.id}>
                            <button type="button" aria-pressed={selectedRoomId === r.id}
                              onClick={() => setSelectedRoomId(selectedRoomId === r.id ? null : r.id)}
                              className={`flex min-h-10 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm ${
                                selectedRoomId === r.id
                                  ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] font-bold"
                                  : "hover:bg-[var(--surface-3)]"
                              }`}>
                              <span className="min-w-0 flex-1">
                                <span className="block break-words leading-tight">{r.name}</span>
                                <span className="block break-words text-[11px] font-medium text-[var(--dim)]">
                                  {r.kind} · {r.width.toFixed(1)} × {r.length.toFixed(1)} m
                                </span>
                              </span>
                              <span className="shrink-0 font-mono text-[11px] text-[var(--dim)]">
                                {(r.width * r.length).toFixed(0)} m²
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })
              )}
              {(data.walls.length > 0 || disciplines.length > 0) && (
                <div className="mt-1 border-t border-[var(--border)] px-2 pt-2.5">
                  <p className="text-xs font-bold text-[var(--dim)]">Elements by discipline</p>
                  <ul className="mt-1.5 space-y-1">
                    {data.walls.length > 0 && (
                      <li>
                        <button type="button" onClick={() => jump("explorer")}
                          className="flex min-h-9 w-full items-center justify-between rounded-md px-2 text-sm hover:bg-[var(--surface-3)]">
                          <span>Drawn walls</span>
                          <span className="font-mono text-[11px] text-[var(--dim)]">{data.walls.length}</span>
                        </button>
                      </li>
                    )}
                    {disciplines.map(([name, count]) => (
                      <li key={name}>
                        <button type="button" onClick={() => jump("explorer")}
                          className="flex min-h-9 w-full items-center justify-between rounded-md px-2 text-sm hover:bg-[var(--surface-3)]">
                          <span>{name}</span>
                          <span className="font-mono text-[11px] text-[var(--dim)]">{count}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-px border-t border-[var(--border)] bg-[var(--surface-3)]">
              {([
                ["Quantities", "materials"],
                ["Programme", "schedule"],
                ["Model data", "explorer"],
                ["Files & site", "documents"],
              ] as [string, StructureView][]).map(([label, v]) => (
                <button key={v} type="button" onClick={() => jump(v)}
                  className="min-h-11 bg-[var(--surface-2)] px-3 text-[13px] font-bold hover:text-[var(--accent-soft)]">
                  {label} →
                </button>
              ))}
            </div>
          </aside>

          {/* Centre model */}
          <section className="app-panel order-1 xl:order-2" aria-label="3D structure">
            <div className="app-panel-head hidden flex-col gap-2 px-3 py-2 sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:px-4 sm:py-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--accent-soft)]">
                  3D structure · {p.type}
                </p>
                <h3 className="break-words font-bold leading-tight tracking-tight">
                  {data.rooms.length
                    ? selectedRoom ? selectedRoom.name : "The model every division reads"
                    : "Your structure — created automatically"}
                </h3>
              </div>
              <div className="hidden flex-wrap gap-2 sm:flex">
                <button type="button" onClick={() => goTab("studio")} className="app-tool min-h-11">Edit model</button>
                <button type="button" onClick={() => jump("materials")} className="app-tool min-h-11">Quantities</button>
                <button type="button" onClick={() => jump("explorer")} className="app-tool min-h-11">Model data</button>
              </div>
            </div>
            <div className="p-2.5 sm:p-3">
              {data.rooms.length ? (
                <Model3D
                  rooms={data.rooms}
                  elements={elements}
                  interactive
                  highlight={selectedRoom ? new Set([selectedRoom.id]) : null}
                  status={`${data.rooms.length} SPACES · ${gfaOf(data.rooms).toFixed(0)} M² MODELLED${elements.length ? ` · ${elements.length} ELEMENTS` : ""}`}
                  height="h-[min(52dvh,440px)] sm:h-[520px] xl:h-[560px]"
                  label={`Interactive 3D model of ${p.name}`}
                  onSelect={(room) => setSelectedRoomId(room.id)}
                />
              ) : (
                <div className="relative">
                  <StructureModel kind={structureKindForType(p.type)} className="h-[min(52dvh,440px)] sm:h-[520px] xl:h-[560px]"
                    label={`Example ${p.type} structure — ${p.name} has no modelled spaces yet`} />
                  <span className="absolute left-2.5 top-2.5 rounded bg-black/55 px-2 py-1 text-[11px] font-bold tracking-wide text-white">
                    EXAMPLE {p.type.toUpperCase()} STRUCTURE · NOT THIS PROJECT'S MODEL
                  </span>
                  <div className="flex flex-wrap items-center gap-3 border-t border-[var(--border)] px-3 py-3">
                    <p className="min-w-52 flex-1 text-[13px] leading-relaxed text-[var(--dim)]">
                      {profileHeadline(p.type, p.profileData, p.floors)
                        || "Type profile not recorded yet — edit project details to add the measurable facts."}
                      {" "}This example {p.type.toLowerCase()} structure stands in until
                      spaces, spans or alignment are recorded in Studio — then this panel
                      becomes this project's own live 3D model automatically, and
                      quantities, coordination and cost read from it. The structure
                      itself is already created; Studio only refines it.
                    </p>
                    <button type="button" onClick={() => goTab("studio")}
                      className="min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
                      Open Studio →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Inspector */}
          <aside className="app-panel order-3 flex flex-col" aria-label="Properties inspector">
            <div className="app-panel-head px-4 py-3">
              <p className="text-xs font-semibold text-[var(--bronze-bright)]">Properties</p>
              <h3 className="font-bold tracking-tight">
                {selectedRoom ? selectedRoom.name : "Project inspector"}
              </h3>
            </div>
            {selectedRoom ? (
              <>
                <dl className="divide-y divide-[var(--border)] px-4 text-sm">
                  {([
                    ["Kind", selectedRoom.kind],
                    ["Level", `${floorName(selectedRoom.floor)} floor`],
                    ["Size", `${selectedRoom.width.toFixed(2)} × ${selectedRoom.length.toFixed(2)} m`],
                    ["Area", `${(selectedRoom.width * selectedRoom.length).toFixed(1)} m²`],
                    ["Position", `x ${selectedRoom.x.toFixed(1)} · y ${selectedRoom.y.toFixed(1)}`],
                    ["Finish", selectedRoom.finish || "Not recorded"],
                    ["Wall thickness", `${selectedRoom.wallThicknessMm} mm`],
                    ["Height", selectedRoom.heightM != null ? `${selectedRoom.heightM} m` : "Standard floor height"],
                    ["Elements here", String(elements.filter((e) => e.roomId === selectedRoom.id).length)],
                  ] as [string, string][]).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 py-2">
                      <dt className="min-w-0 text-[var(--dim)]">{k}</dt>
                      <dd className="max-w-[58%] shrink-0 break-words text-right font-mono text-[12px] font-semibold" title={v}>{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-auto space-y-2 border-t border-[var(--border)] px-4 py-3">
                  <button type="button" onClick={() => goTab("studio")}
                    className="min-h-11 w-full rounded-md bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)]">
                    Edit in Studio →
                  </button>
                  <button type="button" onClick={() => jump("explorer")} className="app-tool min-h-11 w-full justify-center">
                    See it in the BIM explorer
                  </button>
                  <button type="button" onClick={() => setSelectedRoomId(null)} className="app-tool min-h-11 w-full justify-center">
                    Back to project properties
                  </button>
                </div>
              </>
            ) : (
              <>
                <dl className="divide-y divide-[var(--border)] px-4 text-sm">
                  {([
                    ["Type", p.type],
                    ["Location", [p.location, p.jurisdiction, p.country].filter(Boolean).join(", ") || "Not set"],
                    ["Coordinates", p.latitude != null && p.longitude != null
                      ? `${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}` : "Not recorded"],
                    ["Type profile", profileHeadline(p.type, p.profileData, p.floors) || "Not recorded"],
                    ["Client", p.client || "Not set"],
                    ["Budget", p.budget != null ? money(p.currency, p.budget) : "Not set"],
                    ["BOQ total incl. contingency & tax", data.boq.length ? money(p.currency, sum.total) : "No lines yet"],
                    ["Model", data.rooms.length
                      ? `${data.rooms.length} spaces · ${gfaOf(data.rooms).toFixed(0)} m²` : "No spaces yet"],
                    ["Programme", programme != null ? `${programme}% · ${data.schedule.length} phases` : "Not recorded"],
                    ["Documents", `${data.documents.length} files · ${photos.length} site photos`],
                    ["Team / assets", `${data.team.length} people · ${data.assets.length} assets`],
                  ] as [string, string][]).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 py-2">
                      <dt className="min-w-0 text-[var(--dim)]">{k}</dt>
                      <dd className="max-w-[58%] shrink-0 break-words text-right font-mono text-[12px] font-semibold" title={v}>{v}</dd>
                    </div>
                  ))}
                </dl>
                {data.health && (
                  <div className="mt-auto border-t border-[var(--border)] px-4 py-3">
                    <p className="text-xs font-semibold text-[var(--dim)]">Health evidence</p>
                    <ul className="mt-2 space-y-1.5 text-[13px] leading-snug text-[var(--dim)]">
                      {data.health.reasons.map((r) => <li key={r}>• {r}</li>)}
                    </ul>
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      )}

      {view === "materials" && (
        <div className="space-y-3">
          <Suspense fallback={<PanelLoading label="Material quantity" />}>
            <MaterialQuantity data={data} invalidate={invalidate} goTab={goTab} />
          </Suspense>
          <section className="app-panel" aria-label="Bill of quantities register">
            <div className="app-panel-head flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--accent-soft)]">BOQ register</p>
                <h3 className="font-bold tracking-tight">
                  {data.boq.length
                    ? `${data.boq.length} lines · ${money(p.currency, sum.subtotal)} priced${sum.total !== sum.subtotal ? ` · ${money(p.currency, sum.total)} with contingency & tax` : ""}`
                    : "No BOQ lines yet"}
                </h3>
              </div>
              <button type="button" onClick={() => goTab("build")} className="app-tool min-h-11">
                Price &amp; control in Build →
              </button>
            </div>
            {data.boq.length === 0 ? (
              <p className="px-4 py-4 text-[15px] leading-relaxed text-[var(--dim)] sm:px-5">
                Quantities above are measured from the model; prices are never invented.
                Add BOQ lines in Build, or price the measured materials and sync them in —
                each line keeps its source, date and confidence.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border)] text-left text-xs font-semibold text-[var(--dim)]">
                      <th className="px-4 py-2.5 sm:px-5">Line</th>
                      <th className="px-2 py-2.5 text-right">Quantity</th>
                      <th className="px-2 py-2.5 text-right">Rate</th>
                      <th className="px-2 py-2.5 text-right">Amount</th>
                      <th className="px-4 py-2.5 sm:px-5">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.boq.slice(0, 12).map((b) => (
                      <tr key={b.id} className="border-b border-[var(--border)] last:border-0">
                        <td className="px-4 py-2.5 sm:px-5">
                          <span className="block font-semibold leading-tight">{b.description}</span>
                          <span className="block text-xs text-[var(--dim)]">{b.section}</span>
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-[13px]">
                          {b.quantity.toLocaleString()} {b.unit}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-[13px]">
                          {b.rate ? money(p.currency, b.rate) : "unpriced"}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-[13px] font-bold">
                          {b.rate ? money(p.currency, b.quantity * b.rate) : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-[var(--dim)] sm:px-5">
                          {b.source || "Not recorded"}
                          {b.sourceDate ? ` · ${fmtDate(b.sourceDate)}` : ""}
                          {` · ${b.confidence} confidence`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.boq.length > 12 && (
                  <p className="border-t border-[var(--border)] px-4 py-2.5 text-[13px] text-[var(--dim)] sm:px-5">
                    And {data.boq.length - 12} more lines in Build.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {view === "schedule" && (
        <div className="space-y-3">
          <ScheduleGantt data={data} goTab={goTab} />
          <Suspense fallback={<PanelLoading label="4D programme" />}>
            <FourDProgramme data={data} invalidate={invalidate} goTab={goTab} />
          </Suspense>
        </div>
      )}

      {view === "explorer" && (
        <Suspense fallback={<PanelLoading label="BIM explorer" />}>
          <BimExplorer data={data} invalidate={invalidate} goTab={goTab} />
        </Suspense>
      )}

      {view === "documents" && (
        <div className="space-y-3">
          <div className="grid gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] sm:grid-cols-4">
            {([
              ["Files on record", String(data.documents.length)],
              ["Current versions", String(data.documents.filter((d) => d.status !== "superseded").length)],
              ["Site photos", String(photos.length)],
              ["Field records", String(fieldRecords.length)],
            ] as [string, string][]).map(([k, v]) => (
              <div key={k} className="bg-[var(--surface-2)] px-4 py-3">
                <p className="text-[11px] font-semibold text-[var(--dim)]">{k}</p>
                <p className="mt-0.5 text-lg font-bold tracking-tight">{v}</p>
              </div>
            ))}
          </div>
          <Suspense fallback={<PanelLoading label="Documents" />}>
            <CommonDataEnvironment data={data} invalidate={invalidate} />
          </Suspense>
          <Suspense fallback={<PanelLoading label="Site records" />}>
            <FieldLoop data={data} invalidate={invalidate} />
          </Suspense>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => goTab("documents")} className="app-tool min-h-11">
              <AppIcon name="documents" className="h-4 w-4" /> Document register &amp; approvals →
            </button>
            <button type="button" onClick={() => goTab("build")} className="app-tool min-h-11">
              <AppIcon name="build" className="h-4 w-4" /> RFIs, valuations &amp; procurement →
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- Schedule: Gantt from the real programme ---------------- */

function ScheduleGantt({ data, goTab }: { data: Detail; goTab: (tab: string) => void }) {
  const items = [...data.schedule].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const datedTasks = data.tasks
    .filter((t) => !t.done && t.dueDate)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!))
    .slice(0, 8);

  if (!items.length) {
    return (
      <section className="app-panel" aria-label="Schedule">
        <div className="app-panel-head px-4 py-3 sm:px-5">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Schedule</p>
          <h3 className="font-bold tracking-tight">No programme recorded yet</h3>
        </div>
        <div className="px-4 py-4 sm:px-5">
          <p className="max-w-2xl text-[15px] leading-relaxed text-[var(--dim)]">
            The Gantt is drawn from this project's real phases — ground floor, structure,
            enclosure, MEP, interiors, whatever sequence fits this project type — with
            real dates and progress. ARCHSPHERE will not invent a programme for you.
          </p>
          <ol className="mt-4 flex flex-wrap gap-1.5" aria-label="Lifecycle stages">
            {STAGES.map((s, i) => {
              const status = data.stages.find((x) => x.stage === i)?.status ?? "not_started";
              return (
                <li key={s.name}
                  className={`rounded-md border px-2.5 py-1.5 text-[12px] font-semibold ${
                    status === "done"
                      ? "border-[color-mix(in_srgb,var(--success)_55%,transparent)] text-[var(--success)]"
                      : status === "in_progress"
                        ? "border-[color-mix(in_srgb,var(--amber)_65%,transparent)] text-[var(--warning-text)]"
                        : "border-[var(--border)] text-[var(--dim)]"
                  }`}>
                  <span className="mr-1.5 font-mono text-[11px]">{String(i + 1).padStart(2, "0")}</span>
                  {s.name}
                </li>
              );
            })}
          </ol>
          <button type="button" onClick={() => goTab("build")}
            className="mt-4 min-h-11 rounded-md bg-[var(--accent)] px-5 text-sm font-bold text-[var(--on-accent)]">
            Build the programme in Build →
          </button>
          {datedTasks.length > 0 && <DatedTasks data={data} tasks={datedTasks} goTab={goTab} />}
        </div>
      </section>
    );
  }

  const min = items.reduce((a, i) => (i.startDate < a ? i.startDate : a), items[0]!.startDate);
  const max = items.reduce((a, i) => (i.endDate > a ? i.endDate : a), items[0]!.endDate);
  const span = Math.max(1, daysFrom(min, max) + 1);
  const pct = (d: string) => (daysFrom(min, d) / span) * 100;
  const overall = Math.round(items.reduce((s, i) => s + i.progress, 0) / items.length);
  const late = items.filter((i) => i.progress < 100 && i.endDate < data.today);

  return (
    <section className="app-panel" aria-label="Schedule">
      <div className="app-panel-head flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Schedule · Gantt programme</p>
          <h3 className="font-bold tracking-tight">
            {items.length} phases · {overall}% complete
            {late.length ? ` · ${late.length} late` : ""}
          </h3>
          <p className="mt-0.5 text-[13px] text-[var(--dim)]">
            {fmtDate(min)} to {fmtDate(max)}. The amber line is today; a phase past its
            finish date turns red until its progress catches up.
          </p>
        </div>
        <button type="button" onClick={() => goTab("build")} className="app-tool min-h-11">
          Edit programme in Build →
        </button>
      </div>
      <div className="px-4 py-3 sm:px-5">
        <div className="flex justify-between font-mono text-[11px] font-semibold text-[var(--dim)]">
          <span>{fmtDate(min).toUpperCase()}</span>
          <span>TODAY {fmtDate(data.today).toUpperCase()}</span>
          <span>{fmtDate(max).toUpperCase()}</span>
        </div>
        <ul className="mt-2 space-y-1">
          {items.map((i) => {
            const isLate = i.progress < 100 && i.endDate < data.today;
            const status = i.progress >= 100 ? "Complete"
              : isLate ? `Late · ${dueLabel(daysFrom(data.today, i.endDate)).toLowerCase()}`
              : i.startDate > data.today ? "Not started" : "In progress";
            return (
              <li key={i.id}>
                <button type="button" onClick={() => goTab("build")}
                  aria-label={`${i.name}, ${fmtDate(i.startDate)} to ${fmtDate(i.endDate)}, ${i.progress} percent, ${status}${i.assignee ? `, with ${i.assignee}` : ""}. Open in Build.`}
                  className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-[var(--surface-3)]">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="min-w-0 flex-1 break-words text-sm font-semibold">
                      {i.milestone ? "◆ " : ""}{i.name}
                    </span>
                    <span className="hidden text-xs text-[var(--dim)] sm:inline">
                      {fmtDate(i.startDate)} → {fmtDate(i.endDate)}
                      {i.assignee ? ` · ${i.assignee}` : ""}
                    </span>
                    <span className={`font-mono text-[11px] font-bold ${isLate ? "text-[var(--danger-soft)]" : i.progress >= 100 ? "text-[var(--success)]" : "text-[var(--dim)]"}`}>
                      {i.progress}% · {status.toUpperCase()}
                    </span>
                  </span>
                  <span className="relative mt-1 block h-4 rounded bg-[var(--surface-3)]">
                    <span className={`absolute inset-y-0.5 overflow-hidden rounded ${isLate ? "bg-[color-mix(in_srgb,var(--danger)_28%,transparent)]" : "bg-[color-mix(in_srgb,var(--accent)_24%,transparent)]"}`}
                      style={{ left: `${pct(i.startDate)}%`, width: `${Math.max(1.5, pct(i.endDate) - pct(i.startDate))}%` }}>
                      <span className={`block h-full ${i.progress >= 100 ? "bg-[var(--success)]" : isLate ? "bg-[var(--danger)]" : "bg-[var(--accent)]"}`}
                        style={{ width: `${i.progress}%` }} />
                    </span>
                    {data.today >= min && data.today <= max && (
                      <span className="absolute inset-y-0 w-px bg-[var(--warning-text)]"
                        style={{ left: `${pct(data.today)}%` }} aria-hidden />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {datedTasks.length > 0 && <DatedTasks data={data} tasks={datedTasks} goTab={goTab} />}
      </div>
    </section>
  );
}

function DatedTasks({ data, tasks, goTab }: {
  data: Detail;
  tasks: Detail["tasks"];
  goTab: (tab: string) => void;
}) {
  return (
    <div className="mt-4 border-t border-[var(--border)] pt-3">
      <p className="text-xs font-semibold text-[var(--dim)]">Dated open tasks</p>
      <ul className="mt-2 divide-y divide-[var(--border)]">
        {tasks.map((t) => {
          const days = daysFrom(data.today, t.dueDate!);
          return (
            <li key={t.id}>
              <button type="button" onClick={() => goTab(t.division)}
                className="flex min-h-11 w-full flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-left hover:bg-[var(--surface-3)]">
                <span className={`w-24 shrink-0 font-mono text-[11px] font-bold ${days < 0 ? "text-[var(--danger-soft)]" : "text-[var(--dim)]"}`}>
                  {dueLabel(days)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-semibold leading-snug">{t.title}</span>
                  <span className="block text-xs text-[var(--dim)]">
                    {t.division} · {fmtDate(t.dueDate!)}{t.assignee ? ` · ${t.assignee}` : ""}
                  </span>
                </span>
                <span className="text-[var(--dim)]" aria-hidden>›</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
