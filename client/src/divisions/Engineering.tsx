import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api";
import { SYSTEMS, checkTemplatesForType, type SystemId } from "../data";
import { coordinationFlags, type Detail } from "../analysis";
import { ApprovalsPanel, useProjectRecord, useRecordInvalidate } from "../ProjectRecord";
import { BimExplorer, CoordinationTopics, FederatedModels } from "../BimExplorer";
import { DeleteBtn, Empty, ErrorLine, FIELDS, Panel, ProgressBar, SeverityChip, Stats, errMsg, ghostBtn, inputCls, primaryBtn } from "../ui";

type Check = Detail["checks"][number];
const STATUS: { id: Check["status"]; label: string; cls: string }[] = [
  { id: "pending", label: "Pending", cls: "bg-slate-500/12 text-slate-600 dark:text-slate-300" },
  { id: "pass", label: "✓ Pass", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  { id: "fail", label: "✕ Fail", cls: "bg-red-500/15 text-red-700 dark:text-red-300" },
  { id: "na", label: "N/A", cls: "bg-slate-500/12 text-slate-500" },
];

export function EngineeringDivision({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const flags = coordinationFlags(data);
  const checks = data.checks;
  const applicable = checks.filter((c) => c.status !== "na");
  const passed = checks.filter((c) => c.status === "pass").length;
  const failed = checks.filter((c) => c.status === "fail").length;
  const [system, setSystem] = useState<SystemId | "all">("all");
  const [error, setError] = useState("");
  const [custom, setCustom] = useState("");
  const [customSystem, setCustomSystem] = useState<SystemId>("structural");
  const [tasked, setTasked] = useState<Set<string>>(new Set());

  const addChecks = useMutation({
    mutationFn: (items: { system: SystemId; title: string }[]) => api.addChecks({ projectId: p.id, checks: items }),
    onError: (e) => setError(errMsg(e, "Couldn't add the checks.")),
    onSettled: invalidate,
  });
  const makeTask = useMutation({
    mutationFn: (f: (typeof flags)[number]) => api.addTask({
      projectId: p.id, division: "engineering", title: f.title.slice(0, 200),
      priority: f.severity === "high" ? "high" : "normal", dueDate: null, assignee: "",
    }),
    onSuccess: (_r, f) => setTasked((s) => new Set(s).add(f.key)),
    onSettled: invalidate,
  });

  const record = useProjectRecord(p.id);
  const refreshRecord = useRecordInvalidate(p.id, invalidate);
  const [issued, setIssued] = useState<Set<string>>(new Set());
  const promote = useMutation({
    mutationFn: (f: (typeof flags)[number]) => api.saveIssue({
      id: null, projectId: p.id, title: f.title.slice(0, 240), discipline: f.system,
      severity: f.severity, status: "open", assignee: "", description: f.detail, sourceKey: f.key,
    }),
    onSuccess: (_r, f) => setIssued((s) => new Set(s).add(f.key)),
    onSettled: refreshRecord,
  });
  const openIssueKeys = new Set((record.data?.issues ?? []).filter((i) => i.status !== "closed").map((i) => i.sourceKey));

  const templates = checkTemplatesForType(p.type);
  const missingTemplates = (sys: SystemId) =>
    templates.filter((t) => t.system === sys && !checks.some((c) => c.system === sys && c.title === t.title)).map((t) => t.title);
  const visible = system === "all" ? checks : checks.filter((c) => c.system === system);
  const highFlags = flags.filter((f) => f.severity === "high").length;

  return (
    <div className="space-y-6">
      <Stats items={[
        ["Coordination flags", String(flags.length), highFlags ? `${highFlags} high severity` : "Nothing severe"],
        ["Checks passed", applicable.length ? `${passed} / ${applicable.length}` : "Register empty"],
        ["Failed", String(failed), failed ? "Drags project health down" : undefined],
        ["Model units checked", String(data.rooms.length), data.rooms.length ? undefined : "Model the project in Studio"],
      ]} />


      <BimExplorer data={data} invalidate={invalidate} goTab={goTab} />
      <FederatedModels data={data} invalidate={invalidate} />
      <Panel title="Discipline coordination"
        sub="Each system against the same architectural model: what's been checked, what files and revisions back it, and what's still an empty promise. Structural and MEP authoring needs specialist engines, so ARCHSPHERE coordinates and records here — it doesn't calculate beams.">
        <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {SYSTEMS.map((sys) => {
            const mine = checks.filter((c) => c.system === sys.id);
            const pass = mine.filter((c) => c.status === "pass").length;
            const fail = mine.filter((c) => c.status === "fail").length;
            const applicableSys = mine.filter((c) => c.status !== "na").length;
            const sysIssues = (record.data?.issues ?? []).filter((i) =>
              i.status !== "closed" && i.status !== "resolved" &&
              i.discipline.toLowerCase().includes(sys.id === "civil" ? "civil" : sys.id === "mechanical" ? "mechanical" : sys.id));
            const sysFlags = flags.filter((f) => f.system.toLowerCase().includes(sys.id === "civil" ? "civil" : sys.id));
            return (
              <li key={sys.id}>
                <button type="button" onClick={() => setSystem(sys.id)} aria-pressed={system === sys.id}
                  className={`h-full w-full rounded-xl border px-4 py-3 text-left ${system === sys.id ? "border-[#c19a5b] bg-[#141a23] text-white" : "border-[var(--border)] hover:border-[#c19a5b]"}`}>
                  <span className={`font-mono text-[10px] font-bold tracking-[0.14em] ${system === sys.id ? "text-[#dcb87a]" : "text-[var(--accent)]"}`}>
                    {mine.length ? `${pass}/${applicableSys} CHECKS PASSED` : "NO REGISTER YET"}
                    {fail ? ` · ${fail} FAILED` : ""}
                  </span>
                  <span className="mt-0.5 block font-bold tracking-tight">{sys.name}</span>
                  <span className={`mt-1 block text-xs leading-relaxed ${system === sys.id ? "text-slate-300" : "text-[var(--dim)]"}`}>
                    {sysFlags.length ? `${sysFlags.length} live flag${sysFlags.length === 1 ? "" : "s"} from the model. ` : "No live flags. "}
                    {sysIssues.length ? `${sysIssues.length} open issue${sysIssues.length === 1 ? "" : "s"}.` : "No open issues."}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 font-mono text-[10px] leading-relaxed text-[var(--dim)]">
          PROJECT MODEL: {data.rooms.length} SPACES/COMPONENTS · ENGINEERING FILES: {data.documents.filter((d) => d.category === "Structural / MEP" || d.division === "engineering").length} · ENGINEERING REVISIONS: {(record.data?.revisions ?? []).filter((r) => r.division === "engineering").length}
          {" "}· ANALYSIS INTEGRATIONS (STRUCTURE, ENERGY, MEP SIZING) ARE PROPOSED, NOT SHIPPED
        </p>
      </Panel>

      <Panel title="Clash review — automated coordination run"
        sub="ARCHSPHERE reads the Studio model against Site constraints, type profile, coordinates/weather and recorded limits — clashes, coverage/setback breaches, spans, stacking, vertical transport and missing information. Fix the model and flags clear themselves.">
        {flags.length === 0 ? (
          <div className="mt-4 rounded-xl bg-emerald-500/10 px-5 py-4">
            <p className="font-bold text-emerald-700 dark:text-emerald-300">Clean run</p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {data.rooms.length
                ? "No clashes, breaches or coordination warnings in the current model. That isn't engineering approval — the register below is where professionals sign things off."
                : "There's no model to check yet. Model the project in Studio and record the place, and this run gets teeth."}
            </p>
          </div>
        ) : (
          <ul className="mt-4 space-y-2">
            {flags.map((f) => (
              <li key={f.key} className={`rounded-xl border px-4 py-3 ${f.severity === "high" ? "border-red-400/60 bg-red-500/[0.04]" : "border-[var(--border)]"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <SeverityChip severity={f.severity} />
                  <span className="font-mono text-[11px] uppercase tracking-wide text-[var(--accent)]">{f.system}</span>
                  <span className="font-semibold">{f.title}</span>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{f.detail}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" disabled={makeTask.isPending || tasked.has(f.key)} onClick={() => makeTask.mutate(f)}
                    className="min-h-9 rounded-lg border border-[var(--accent)] px-3 text-xs font-bold text-[var(--accent)] disabled:opacity-50">
                    {tasked.has(f.key) ? "✓ Task created" : "Create task"}
                  </button>
                  <button type="button" disabled={promote.isPending || issued.has(f.key) || openIssueKeys.has(f.key)}
                    onClick={() => promote.mutate(f)}
                    className="min-h-9 rounded-lg border border-[#c19a5b] px-3 text-xs font-bold text-[#8a6a35] disabled:opacity-50 dark:text-[#dcb87a]">
                    {issued.has(f.key) || openIssueKeys.has(f.key) ? "✓ Issue open below" : "Promote to issue"}
                  </button>
                  {f.roomIds?.length ? (
                    <button type="button" onClick={() => goTab("studio")} className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold">
                      Fix in Studio
                    </button>
                  ) : f.system === "Site" || f.system === "Civil & drainage" ? (
                    <button type="button" onClick={() => goTab("site")} className="min-h-9 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold">
                      Open Site
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Engineering checks register"
        sub="The professional sign-off list — structural, civil, electrical, mechanical, plumbing and fire. Load the standard checks for a system, then work through them with the engineers who own them.">
        {applicable.length > 0 && (
          <div className="mt-4">
            <div className="flex justify-between font-mono text-xs text-[var(--dim)]">
              <span>REGISTER PROGRESS</span><span>{passed} PASSED · {failed} FAILED · {applicable.length - passed - failed} PENDING</span>
            </div>
            <div className="mt-1.5"><ProgressBar pct={(passed / applicable.length) * 100} color={failed ? "#e8a13a" : "#1d9e75"} label={`${passed} of ${applicable.length} checks passed`} /></div>
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-1.5" role="group" aria-label="Engineering system">
          <button type="button" aria-pressed={system === "all"} onClick={() => setSystem("all")}
            className={`min-h-10 rounded-full px-4 text-sm font-semibold ${system === "all" ? "bg-[var(--ink)] text-white dark:bg-[#2fb6d9] dark:text-[#06222e]" : "border border-[var(--border)]"}`}>
            All systems
          </button>
          {SYSTEMS.map((s) => {
            const mine = checks.filter((c) => c.system === s.id);
            const bad = mine.filter((c) => c.status === "fail").length;
            return (
              <button key={s.id} type="button" aria-pressed={system === s.id} onClick={() => setSystem(s.id)}
                className={`min-h-10 rounded-full px-4 text-sm font-semibold ${system === s.id ? "bg-[var(--ink)] text-white dark:bg-[#2fb6d9] dark:text-[#06222e]" : "border border-[var(--border)]"}`}>
                {s.name}
                {mine.length > 0 && <span className="ml-1.5 font-mono text-[11px] opacity-70">{mine.filter((c) => c.status === "pass").length}/{mine.filter((c) => c.status !== "na").length}</span>}
                {bad > 0 && <span className="ml-1.5 rounded-full bg-red-500 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">{bad}</span>}
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(system === "all" ? SYSTEMS.map((s) => s.id) : [system])
            .filter((sys) => missingTemplates(sys).length > 0)
            .map((sys) => (
              <button key={sys} type="button" disabled={addChecks.isPending}
                onClick={() => addChecks.mutate(missingTemplates(sys).map((title) => ({ system: sys, title })))}
                className="min-h-10 rounded-lg border border-dashed border-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent)]">
                + Load {missingTemplates(sys).length} standard {SYSTEMS.find((s) => s.id === sys)?.name.toLowerCase()} checks
              </button>
            ))}
        </div>

        {visible.length === 0 ? (
          <Empty title="No checks here yet">
            Load the standard checks above, or write your own below. Failed checks feed straight
            into project health on the dashboard, so the register isn't paperwork — it's the
            project's vital signs.
          </Empty>
        ) : (
          <ul className="mt-5 space-y-2">
            {visible.map((c) => <CheckRow key={c.id} check={c} invalidate={invalidate} showSystem={system === "all"} />)}
          </ul>
        )}

        <form className="mt-6 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => {
          e.preventDefault();
          if (!custom.trim()) { setError("Write the check first."); return; }
          setError("");
          addChecks.mutate([{ system: customSystem, title: custom.trim() }]);
          setCustom("");
        }}>
          <select aria-label="System for the new check" value={customSystem} onChange={(e) => setCustomSystem(e.target.value as SystemId)}
            className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
            {SYSTEMS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input aria-label="New engineering check" value={custom} onChange={(e) => setCustom(e.target.value)}
            placeholder="Add your own check — e.g. Borehole yield tested" className={`${inputCls} flex-1`} {...FIELDS.addChecks.checks.title} />
          <button type="submit" disabled={addChecks.isPending} className={primaryBtn}>Add check</button>
        </form>
        <ErrorLine error={error} />
        <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">
          ARCHSPHERE coordinates and flags; licensed engineers design and approve. A passed check
          here means a professional reviewed it — record who, in the notes.
        </p>
      </Panel>

      <CoordinationTopics data={data} invalidate={invalidate} goTab={goTab} />
      <ApprovalsPanel data={data} invalidate={invalidate} division="engineering" title="Engineering approval records" />
    </div>
  );
}

function CheckRow({ check, invalidate, showSystem }: { check: Check; invalidate: () => void; showSystem: boolean }) {
  const [notes, setNotes] = useState(check.notes);
  const [openNotes, setOpenNotes] = useState(false);
  const update = useMutation({
    mutationFn: (status: Check["status"]) => api.updateCheck({ id: check.id, status, notes }),
    onSettled: invalidate,
  });
  const saveNotes = useMutation({
    mutationFn: () => api.updateCheck({ id: check.id, status: check.status, notes }),
    onSuccess: () => setOpenNotes(false),
    onSettled: invalidate,
  });
  const remove = useMutation({ mutationFn: () => api.deleteCheck({ id: check.id }), onSettled: invalidate });

  return (
    <li className={`rounded-xl border px-4 py-3 ${check.status === "fail" ? "border-red-400/60 bg-red-500/[0.04]" : check.status === "pass" ? "border-emerald-500/40" : "border-[var(--border)]"}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {showSystem && (
            <p className="font-mono text-[11px] uppercase tracking-wide text-[var(--accent)]">
              {SYSTEMS.find((s) => s.id === check.system)?.name}
            </p>
          )}
          <p className={`font-medium leading-snug ${check.status === "na" ? "text-[var(--dim)] line-through" : ""}`}>{check.title}</p>
          {check.notes && !openNotes && <p className="mt-0.5 text-sm text-[var(--dim)]">{check.notes}</p>}
        </div>
        <DeleteBtn label={`Delete check ${check.title}`} onClick={() => remove.mutate()} />
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <div className="flex gap-1" role="group" aria-label={`Status of ${check.title}`}>
          {STATUS.map((s) => (
            <button key={s.id} type="button" aria-pressed={check.status === s.id} disabled={update.isPending}
              onClick={() => update.mutate(s.id)}
              className={`min-h-9 rounded-full px-3 text-xs font-bold ${check.status === s.id ? s.cls : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {s.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setOpenNotes((o) => !o)} className="min-h-9 px-2 font-mono text-xs text-[var(--accent)]">
          {check.notes ? "EDIT NOTES" : "ADD NOTES"}
        </button>
      </div>
      {openNotes && (
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input aria-label={`Notes for ${check.title}`} value={notes} onChange={(e) => setNotes(e.target.value)}
            placeholder="Who reviewed it, what they found, drawing reference…" className={`${inputCls} flex-1`} {...FIELDS.updateCheck.notes} />
          <button type="button" disabled={saveNotes.isPending} onClick={() => saveNotes.mutate()} className={ghostBtn}>Save notes</button>
        </div>
      )}
    </li>
  );
}
