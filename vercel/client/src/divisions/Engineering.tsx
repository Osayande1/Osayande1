import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../api";
import { SYSTEMS, checkTemplatesForType, type SystemId } from "../data";
import { coordinationFlags, type Detail } from "../analysis";
import { ApprovalsPanel, useProjectRecord, useRecordInvalidate } from "../ProjectRecord";
import { BimExplorer, CoordinationTopics, FederatedModels } from "../BimExplorer";
import { DeleteBtn, Empty, ErrorLine, FIELDS, Panel, ProgressBar, SeverityChip, errMsg, ghostBtn, inputCls, primaryBtn } from "../ui";
import { InspectorPanel, InspectorRows, KpiStrip, RailPanel, RailSection, SummaryStrip, ToolRibbon, TreeButton, Workbench, jumpTo } from "../DivisionChrome";
import { ChangeImpactPanel } from "../ChangeImpact";

type Check = Detail["checks"][number];
const STATUS: { id: Check["status"]; label: string; cls: string }[] = [
  { id: "pending", label: "Pending", cls: "bg-[var(--surface-3)] text-[var(--dim)]" },
  { id: "pass", label: "✓ Pass", cls: "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]" },
  { id: "fail", label: "✕ Fail", cls: "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger)]" },
  { id: "na", label: "N/A", cls: "bg-[var(--surface-3)] text-[var(--dim)]" },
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

  const openIssues = (record.data?.issues ?? []).filter((i) => i.status !== "closed" && i.status !== "resolved");
  const DISCIPLINES: { label: string; system: SystemId; jump?: string }[] = [
    { label: "Structural", system: "structural" },
    { label: "Civil", system: "civil" },
    { label: "Electrical", system: "electrical" },
    { label: "Mechanical", system: "mechanical" },
    { label: "HVAC", system: "mechanical", jump: "engineering-calcs" },
    { label: "Plumbing", system: "plumbing" },
    { label: "Drainage", system: "drainage" },
    { label: "Fire protection", system: "fire" },
  ];
  const [railPick, setRailPick] = useState<string>("All disciplines");
  return (
    <div className="space-y-3">
      {/* Engineering organised by the work itself: analysis, calculations,
          validation and coordination — each jump lands on its real panel. */}
      <ToolRibbon label="Engineering tools" groups={[
        { label: "Analysis", tools: [
          { label: "Clash review", onClick: () => jumpTo("engineering-clash") },
          { label: "BIM Explorer", onClick: () => jumpTo("bim-explorer") },
        ]},
        { label: "Calculations", tools: [
          { label: "Calculation sheets", onClick: () => jumpTo("engineering-calcs") },
          { label: "Frame analysis", onClick: () => jumpTo("engineering-frame") },
          { label: "Equipment schedule", onClick: () => jumpTo("engineering-equipment") },
        ]},
        { label: "Validation", tools: [
          { label: "Checks register", onClick: () => jumpTo("engineering-checks") },
          { label: "Approvals", onClick: () => jumpTo("engineering-approvals") },
        ]},
        { label: "Coordination", tools: [
          { label: "Topics & issues", onClick: () => jumpTo("coordination-topics") },
          { label: "Fix in Studio", onClick: () => goTab("studio") },
        ]},
      ]} />
      <SummaryStrip label="Engineering verdict"
        tone={failed || highFlags ? "danger" : applicable.length && passed === applicable.length && !flags.length ? "success" : "warning"}
        verdict={applicable.length === 0
          ? "No checks recorded yet — validation has nothing to verify"
          : failed
            ? `${failed} failed check${failed === 1 ? "" : "s"} need${failed === 1 ? "s" : ""} a named checker`
            : highFlags
              ? `${highFlags} high-severity coordination flag${highFlags === 1 ? "" : "s"} open`
              : passed === applicable.length
                ? "Every applicable check passes"
                : `${passed} of ${applicable.length} checks passed`}
        detail="Preliminary calculation sheets show method, assumptions and units — never certified design"
        action={(
          <button type="button" onClick={() => jumpTo("engineering-checks")}
            className="min-h-10 shrink-0 rounded-md bg-[var(--accent)] px-3.5 text-xs font-bold text-[var(--on-accent)]">
            Open checks register ↓
          </button>
        )} />
      <KpiStrip items={[
        { label: "Coordination flags", value: String(flags.length), note: highFlags ? `${highFlags} high severity` : "Nothing severe", tone: highFlags ? "danger" : undefined },
        { label: "Checks passed", value: applicable.length ? `${passed} / ${applicable.length}` : "—", note: applicable.length ? "In the register below" : "Register empty" },
        { label: "Failed checks", value: String(failed), note: failed ? "Drags project health down" : "None failed", tone: failed ? "danger" : "success" },
        { label: "Open issues", value: String(openIssues.length), note: openIssues.length ? "In coordination topics" : "Nothing open", tone: openIssues.length ? "warning" : undefined },
      ]} />

      <Workbench label="Engineering workbench" wideCentre
        left={
          <RailPanel title="Disciplines" sub="Pick a discipline — the register and coordination follow.">
            <RailSection label="Discipline">
              <TreeButton label="All disciplines" active={railPick === "All disciplines"} badge={String(checks.length)}
                onClick={() => { setRailPick("All disciplines"); setSystem("all"); }} />
              {DISCIPLINES.map((d) => {
                const mine = checks.filter((c) => c.system === d.system);
                const bad = mine.filter((c) => c.status === "fail").length;
                return (
                  <TreeButton key={d.label} label={d.label} active={railPick === d.label}
                    meta={bad ? `${bad} FAILED` : mine.length ? `${mine.filter((c) => c.status === "pass").length}/${mine.filter((c) => c.status !== "na").length}` : "NO REGISTER"}
                    onClick={() => { setRailPick(d.label); setSystem(d.system); jumpTo(d.jump ?? "engineering-checks"); }} />
                );
              })}
            </RailSection>
            <RailSection label="Other systems">
              {SYSTEMS.filter((sys) => !DISCIPLINES.some((d) => d.system === sys.id)).map((sys) => (
                <TreeButton key={sys.id} label={sys.name} active={railPick === sys.name} dim
                  badge={String(checks.filter((c) => c.system === sys.id).length)}
                  onClick={() => { setRailPick(sys.name); setSystem(sys.id); jumpTo("engineering-checks"); }} />
              ))}
            </RailSection>
            <div className="space-y-1 px-1.5 pb-1">
              <button type="button" onClick={() => jumpTo("engineering-calcs")}
                className="min-h-10 w-full rounded-md border border-[var(--border-strong)] px-2 text-xs font-bold hover:border-[var(--accent)]">
                Calculation sheets ↓
              </button>
              <button type="button" onClick={() => jumpTo("bim-explorer")}
                className="min-h-10 w-full rounded-md border border-[var(--border-strong)] px-2 text-xs font-bold hover:border-[var(--accent)]">
                BIM Explorer ↓
              </button>
            </div>
          </RailPanel>
        }
        centre={<>
      <Panel title="Discipline coordination"
        sub="Each system against the same architectural model: what's been checked, what files and revisions back it, and what's still an empty promise. Preliminary calculation sheets and frame analysis run below with method and assumptions shown; certified design stays with the named engineer.">
        <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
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
                  className={`h-full w-full rounded-xl border px-4 py-3 text-left ${system === sys.id ? "border-[var(--accent)] bg-[var(--surface-2)] text-[var(--text)]" : "border-[var(--border)] hover:border-[var(--accent)]"}`}>
                  <span className="text-xs font-semibold text-[var(--accent-soft)]">
                    {mine.length ? `${pass}/${applicableSys} CHECKS PASSED` : "NO REGISTER YET"}
                    {fail ? ` · ${fail} FAILED` : ""}
                  </span>
                  <span className="mt-0.5 block font-bold tracking-tight">{sys.name}</span>
                  <span className={`mt-1 block text-[13px] leading-relaxed ${system === sys.id ? "text-[var(--dim)]" : "text-[var(--dim)]"}`}>
                    {sysFlags.length ? `${sysFlags.length} live flag${sysFlags.length === 1 ? "" : "s"} from the model. ` : "No live flags. "}
                    {sysIssues.length ? `${sysIssues.length} open issue${sysIssues.length === 1 ? "" : "s"}.` : "No open issues."}
                  </span>
                  <span className="mt-2 block">
                    <ProgressBar pct={applicableSys ? (pass / applicableSys) * 100 : 0}
                      color={fail ? "var(--danger)" : "var(--accent)"}
                      label={`${sys.name} validation: ${applicableSys ? `${pass} of ${applicableSys} checks passed` : "no register yet"}`} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 font-mono text-[11px] leading-relaxed text-[var(--dim)]">
          PROJECT MODEL: {data.rooms.length} SPACES/COMPONENTS · ENGINEERING FILES: {data.documents.filter((d) => d.category === "Structural / MEP" || d.division === "engineering").length} · ENGINEERING REVISIONS: {(record.data?.revisions ?? []).filter((r) => r.division === "engineering").length}
          {" "}· ANALYSIS INTEGRATIONS (STRUCTURE, ENERGY, MEP SIZING) ARE PROPOSED, NOT SHIPPED
        </p>
      </Panel>

      <Panel id="engineering-clash" title="Clash review — automated coordination run"
        sub="ARCHSPHERE reads the Studio model against Site constraints, type profile, coordinates/weather and recorded limits — clashes, coverage/setback breaches, spans, stacking, vertical transport and missing information. Fix the model and flags clear themselves.">
        {flags.length === 0 ? (
          <div className="mt-4 rounded-xl bg-[color-mix(in_srgb,var(--success)_10%,transparent)] px-5 py-4">
            <p className="font-bold text-[var(--success)]">Clean run</p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {data.rooms.length
                ? "No clashes, breaches or coordination warnings in the current model. That isn't engineering approval — the register below is where professionals sign things off."
                : "There's no model to check yet. Model the project in Studio and record the place, and this run gets teeth."}
            </p>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-md border border-[var(--border)]">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-left">
                  <th className="px-3 py-2">Severity</th>
                  <th className="px-3 py-2">System</th>
                  <th className="px-3 py-2">Clash / finding</th>
                  <th className="px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
            {flags.map((f) => (
              <tr key={f.key} className={`border-b border-[var(--border)] align-top ${f.severity === "high" ? "bg-[color-mix(in_srgb,var(--danger)_4%,transparent)]" : ""}`}>
                <td className="px-3 py-2.5"><SeverityChip severity={f.severity} /></td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs font-semibold text-[var(--accent-soft)]">{f.system}</td>
                <td className="min-w-48 px-3 py-2.5">
                  <span className="font-semibold leading-snug">{f.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-[var(--dim)]">{f.detail}</span>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex flex-wrap gap-1.5">
                  <button type="button" disabled={makeTask.isPending || tasked.has(f.key)} onClick={() => makeTask.mutate(f)}
                    className="min-h-9 whitespace-nowrap rounded-md border border-[var(--accent)] px-2.5 text-xs font-bold text-[var(--accent-soft)] disabled:opacity-50">
                    {tasked.has(f.key) ? "✓ Task created" : "Create task"}
                  </button>
                  <button type="button" disabled={promote.isPending || issued.has(f.key) || openIssueKeys.has(f.key)}
                    onClick={() => promote.mutate(f)}
                    className="min-h-9 whitespace-nowrap rounded-md border border-[var(--border-strong)] px-2.5 text-xs font-bold disabled:opacity-50">
                    {issued.has(f.key) || openIssueKeys.has(f.key) ? "✓ Issue open" : "Promote to issue"}
                  </button>
                  {f.roomIds?.length ? (
                    <button type="button" onClick={() => goTab("studio")} className="min-h-9 whitespace-nowrap rounded-md border border-[var(--border)] px-2.5 text-xs font-semibold">
                      Fix in Studio
                    </button>
                  ) : f.system === "Site" || f.system === "Civil & drainage" ? (
                    <button type="button" onClick={() => goTab("site")} className="min-h-9 whitespace-nowrap rounded-md border border-[var(--border)] px-2.5 text-xs font-semibold">
                      Open Site
                    </button>
                  ) : null}
                  </div>
                </td>
              </tr>
            ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel id="engineering-checks" title="Engineering checks register"
        sub="The professional sign-off list — structural, civil, electrical, mechanical, HVAC, plumbing, drainage and fire protection. Load the standard checks for a system, then work through them with the engineers who own them.">
        {applicable.length > 0 && (
          <div className="mt-4">
            <div className="flex justify-between font-mono text-xs text-[var(--dim)]">
              <span>Register progress</span><span>{passed} PASSED · {failed} FAILED · {applicable.length - passed - failed} PENDING</span>
            </div>
            <div className="mt-1.5"><ProgressBar pct={(passed / applicable.length) * 100} color={failed ? "var(--amber)" : "var(--success)"} label={`${passed} of ${applicable.length} checks passed`} /></div>
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-1.5" role="group" aria-label="Engineering system">
          <button type="button" aria-pressed={system === "all"} onClick={() => setSystem("all")}
            className={`min-h-10 rounded-full px-4 text-sm font-semibold ${system === "all" ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)]"}`}>
            All systems
          </button>
          {SYSTEMS.map((s) => {
            const mine = checks.filter((c) => c.system === s.id);
            const bad = mine.filter((c) => c.status === "fail").length;
            return (
              <button key={s.id} type="button" aria-pressed={system === s.id} onClick={() => setSystem(s.id)}
                className={`min-h-10 rounded-full px-4 text-sm font-semibold ${system === s.id ? "bg-[var(--ink)] text-[var(--text)]" : "border border-[var(--border)]"}`}>
                {s.name}
                {mine.length > 0 && <span className="ml-1.5 font-mono text-[11px] opacity-70">{mine.filter((c) => c.status === "pass").length}/{mine.filter((c) => c.status !== "na").length}</span>}
                {bad > 0 && <span className="ml-1.5 rounded-full bg-[var(--danger)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">{bad}</span>}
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
        <p className="mt-4 text-[13px] leading-relaxed text-[var(--dim)]">
          ARCHSPHERE coordinates and flags; licensed engineers design and approve. A passed check
          here means a professional reviewed it — record who, in the notes.
        </p>
      </Panel>

        </>}
        right={
          <div className="space-y-3">
            <InspectorPanel eyebrow="Coordination" title="Issues & reviews"
              sub="Clashes become issues; issues get reviewed; approval is a named record — Draft → Review → Approved, never implied.">
              <InspectorRows rows={[
                ["Live flags", String(flags.length)],
                ["High severity", String(highFlags)],
                ["Open issues", String(openIssues.length)],
                ["Checks pending", String(Math.max(0, applicable.length - passed - failed))],
                ["Failed", String(failed)],
              ]} />
              {openIssues.length > 0 ? (
                <ul className="mt-3 space-y-1.5 text-[13px]">
                  {openIssues.slice(0, 5).map((i) => (
                    <li key={i.id} className="rounded-md border border-[var(--border)] px-2.5 py-2">
                      <span className="font-semibold leading-snug">{i.title}</span>
                      <span className="mt-0.5 block text-xs font-semibold text-[var(--dim)]">
                        {i.discipline} · {i.severity} · {i.status.replace(/_/g, " ")}{i.assignee ? ` · with ${i.assignee}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[13px] leading-relaxed text-[var(--dim)]">
                  No open coordination issues. Promote a clash from the table and it lands here with an owner.
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button type="button" onClick={() => jumpTo("coordination-topics")}
                  className="min-h-10 rounded-md border border-[var(--border-strong)] px-3 text-xs font-bold hover:border-[var(--accent)]">
                  Coordination topics ↓
                </button>
                <button type="button" onClick={() => jumpTo("engineering-approvals")}
                  className="min-h-10 rounded-md border border-[var(--border-strong)] px-3 text-xs font-bold hover:border-[var(--accent)]">
                  Approval records ↓
                </button>
              </div>
              <ol className="mt-3 flex items-center gap-1 text-xs font-semibold text-[var(--dim)]" aria-label="Record states">
                <li className="rounded bg-[var(--surface-3)] px-2 py-1">Draft</li>
                <li aria-hidden>→</li>
                <li className="rounded bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] px-2 py-1 text-[var(--warning-text)]">Review</li>
                <li aria-hidden>→</li>
                <li className="rounded bg-[color-mix(in_srgb,var(--success)_14%,transparent)] px-2 py-1 text-[var(--success)]">Approved</li>
              </ol>
            </InspectorPanel>
          </div>
        }
      />

      <BimExplorer data={data} invalidate={invalidate} goTab={goTab} />
      {/* Phase 4 — progressive disclosure: the federated-models register
          is secondary to the checks and clashes above, so it collapses
          without hiding anything. BIM Explorer and coordination topics
          stay open — the tool ribbon jumps straight to them. */}
      <details className="app-panel px-4 py-3" open aria-label="Federated models">
        <summary className="cursor-pointer text-sm font-bold leading-snug">
          Federated models — other models coordinated against this one
        </summary>
        <div className="mt-3">
          <FederatedModels data={data} invalidate={invalidate} />
        </div>
      </details>
      <CoordinationTopics data={data} invalidate={invalidate} goTab={goTab} />
      <div id="engineering-approvals" className="scroll-mt-3">
        <ApprovalsPanel data={data} invalidate={invalidate} division="engineering" title="Engineering approval records" />
      </div>
      {/* Phase 6 — the change-impact workflow lives where the checking
          happens, not only in Impact & Graph: simulate a component
          change, propose it, and see its named reviewers — Studio,
          Engineering and Build alike — beside the impact report. */}
      <ChangeImpactPanel id="engineering-change-impact" data={data} invalidate={invalidate} goTab={goTab} />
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
    <li className={`rounded-xl border px-4 py-3 ${check.status === "fail" ? "border-[color-mix(in_srgb,var(--danger)_60%,transparent)] bg-[color-mix(in_srgb,var(--danger)_4%,transparent)]" : check.status === "pass" ? "border-[color-mix(in_srgb,var(--success)_40%,transparent)]" : "border-[var(--border)]"}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {showSystem && (
            <p className="text-xs font-semibold text-[var(--accent)]">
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
