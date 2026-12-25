import {useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { api } from "./api";
import { compactMoney, daysFrom, dueLabel, floorName, fmtDate, money } from "./data";
import { boqSummary, type Detail } from "./analysis";
import { useProjectRecord } from "./ProjectRecord";
import { ErrorLine, errMsg, FIELDS } from "./ui";
import {
  DarkEmpty, DarkField, DarkPanel, toolPrimaryBtn, darkBtn, darkInput, useTools,
  useToolsInvalidate, type ChangeEvent, type FieldRecord, type Rfi,
} from "./tools";

/**
 * Procore's real lesson isn't any single module — it's that an RFI, the
 * drawing it questions, the approval, the change and the money are one
 * traceable chain nobody can quietly rewrite. The field loop underneath is
 * where that chain meets the site, including when the site has no signal.
 */

const rfiRef = (n: number) => `RFI-${String(n).padStart(3, "0")}`;

export function RfiChain({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const tools = useTools(p.id);
  const record = useProjectRecord(p.id);
  const refresh = useToolsInvalidate(p.id, invalidate);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const rfis = tools.data?.rfis ?? [];
  const changes = tools.data?.changeEvents ?? [];
  const sum = boqSummary(data);
  const approved = changes.filter((c) => c.status === "approved" || c.status === "instructed");
  const impact = approved.reduce((s, c) => s + (c.costImpact ?? 0), 0);
  const potential = changes.filter((c) => c.status === "potential" || c.status === "priced")
    .reduce((s, c) => s + (c.costImpact ?? 0), 0);
  const overdue = rfis.filter((r) => r.status === "open" && r.dueDate && r.dueDate < data.today);
  const orphanChanges = changes.filter((c) => !c.rfiId);

  return (
    <DarkPanel id="build-rfi" kicker="RFI → drawing → approval → change → budget"
      title="One chain, no loose ends"
      sub="Every question keeps the drawing it was asked about, the person who answered, the person who approved, what the change costs and whether that cost reached the BOQ. The audit trail underneath is append-only — ARCHSPHERE has no button that edits it."
      action={<button type="button" onClick={() => setAdding((a) => !a)} className={toolPrimaryBtn}>{adding ? "Close" : "Raise an RFI"}</button>}>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-3)] lg:grid-cols-4">
        {([
          ["Open RFIs", String(rfis.filter((r) => r.status === "open").length),
            overdue.length ? `${overdue.length} past their due date` : "None overdue"],
          ["Approved change", impact ? compactMoney(p.currency, impact) : "—",
            `${approved.length} change${approved.length === 1 ? "" : "s"} decided by named people`],
          ["Still potential", potential ? compactMoney(p.currency, potential) : "—",
            "Priced or suspected, not yet decided"],
          ["BOQ now", data.boq.length ? compactMoney(p.currency, sum.total) : "No BOQ",
            p.budget && data.boq.length ? `${((sum.total / p.budget) * 100).toFixed(0)}% of budget, variations included` : "Variations land here"],
        ] as [string, string, string][]).map(([k, v, note]) => (
          <div key={k} className="bg-[var(--surface-3)] px-4 py-3">
            <dt className="text-xs font-semibold text-[var(--dim)]">{k}</dt>
            <dd className="mt-0.5 text-xl font-bold">{v}</dd>
            <dd className="text-xs text-[var(--dim)]">{note}</dd>
          </div>
        ))}
      </dl>
      {message && <p className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]">{message}</p>}
      {adding && (
        <RfiForm data={data} onDone={(n) => { setAdding(false); setMessage(`${rfiRef(n)} raised and logged. Link its drawing if you haven't — an RFI without one is an opinion.`); refresh(); }} />
      )}

      {rfis.length === 0 ? (
        <div className="mt-4">
          <DarkEmpty title="No RFIs yet — enjoy it while it lasts">
            The first real question from site belongs here rather than in a phone call. Link the
            drawing, name who's answering, and the cost of the answer will still be traceable at
            final account.
          </DarkEmpty>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {rfis.map((r) => (
            <RfiRow key={r.id} data={data} rfi={r}
              changes={changes.filter((c) => c.rfiId === r.id)}
              revisions={record.data?.revisions ?? []}
              open={openId === r.id} onToggle={() => setOpenId(openId === r.id ? null : r.id)}
              refresh={refresh} />
          ))}
        </ul>
      )}

      {orphanChanges.length > 0 && (
        <div className="mt-5">
          <p className="text-xs font-semibold text-[var(--dim)]">
            CHANGES WITHOUT AN RFI · {orphanChanges.length}
          </p>
          <ul className="mt-2 space-y-2">
            {orphanChanges.map((c) => <ChangeRow key={c.id} data={data} change={c} refresh={refresh} />)}
          </ul>
        </div>
      )}
      <StandaloneChange data={data} refresh={refresh} />

      <div className="mt-6 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-4 py-3.5">
        <p className="text-xs font-semibold text-[var(--accent-soft)]">Audit trail · append-only</p>
        <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
          Written by the server as things happen. There's no edit and no delete, here or anywhere
          else in ARCHSPHERE — that's what makes it worth reading in a dispute.
        </p>
        <ol className="mt-3 max-h-64 space-y-0 overflow-auto font-mono text-xs">
          {(record.data?.activity ?? []).slice(0, 40).map((a) => (
            <li key={a.id} className="flex flex-wrap gap-x-3 border-t border-[var(--border)] py-1.5">
              <span className="shrink-0 text-[var(--dim)]">{a.createdAt.slice(0, 10)} {a.createdAt.slice(11, 16)}</span>
              <span className="font-bold text-[var(--accent-soft)]">{a.action}</span>
              <span className="min-w-0 flex-1 text-[var(--dim)]">
                {a.entity}{a.detail ? <span className="text-[var(--dim)]"> · {a.detail}</span> : null}
              </span>
              <span className="text-[var(--dim)]">{a.actor}</span>
            </li>
          ))}
          {(record.data?.activity ?? []).length === 0 && (
            <li className="py-2 text-[var(--dim)]">The trail starts with the first thing you record.</li>
          )}
        </ol>
      </div>
    </DarkPanel>
  );
}

type Revision = { id: number; title: string; reference: string; revision: string; status: string; kind: string };

function ChainStep({ n, label, state, children }: {
  n: number; label: string; state: "done" | "waiting" | "blocked"; children: ReactNode;
}) {
  return (
    <li className="relative border-l border-[var(--border)] pb-4 pl-6 last:pb-1">
      <span className={`absolute -left-[11px] top-0 flex h-[22px] w-[22px] items-center justify-center rounded-full font-mono text-[11px] font-bold ${
        state === "done" ? "bg-[var(--accent)] text-[var(--on-accent)]"
        : state === "blocked" ? "bg-[var(--danger)] text-white"
        : "border border-[var(--border)] bg-[var(--surface-3)] text-[var(--dim)]"}`}>
        {state === "done" ? "✓" : n}
      </span>
      <p className="text-xs font-semibold text-[var(--dim)]">{label}</p>
      <div className="mt-1">{children}</div>
    </li>
  );
}

function RfiRow({ data, rfi: r, changes, revisions, open, onToggle, refresh }: {
  data: Detail; rfi: Rfi; changes: ChangeEvent[]; revisions: Revision[];
  open: boolean; onToggle: () => void; refresh: () => void;
}) {
  const p = data.project!;
  const [f, setF] = useState({
    answer: r.answer, answeredBy: r.answeredBy, approvedBy: r.approvedBy,
    revisionId: r.revisionId?.toString() ?? "", documentId: r.documentId?.toString() ?? "",
  });
  const [error, setError] = useState("");
  const [addingChange, setAddingChange] = useState(false);
  const revision = revisions.find((x) => x.id === r.revisionId);
  const doc = data.documents.find((d) => d.id === r.documentId);
  const impact = changes.filter((c) => c.status === "approved" || c.status === "instructed")
    .reduce((s, c) => s + (c.costImpact ?? 0), 0);
  const late = r.status === "open" && r.dueDate && r.dueDate < data.today;

  const update = useMutation({
    mutationFn: (patch: Partial<{ status: Rfi["status"]; approvalStatus: Rfi["approvalStatus"] }>) =>
      api.saveRfi({
        id: r.id, projectId: p.id, subject: r.subject, question: r.question, raisedBy: r.raisedBy,
        assignedTo: r.assignedTo, dueDate: r.dueDate, status: patch.status ?? r.status,
        revisionId: f.revisionId === "" ? null : Number(f.revisionId),
        documentId: f.documentId === "" ? null : Number(f.documentId),
        answer: f.answer, answeredBy: f.answeredBy,
        approvalStatus: patch.approvalStatus ?? r.approvalStatus, approvedBy: f.approvedBy,
      }),
    onSuccess: () => setError(""),
    onError: (e) => setError(errMsg(e, "That step didn't save.")),
    onSettled: refresh,
  });

  return (
    <li className={`rounded-lg border ${late ? "border-[color-mix(in_srgb,var(--danger)_50%,transparent)] bg-[color-mix(in_srgb,var(--danger)_4%,transparent)]" : "border-[var(--border)]"}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full px-4 py-3 text-left">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-mono text-sm font-bold text-[var(--accent-soft)]">{rfiRef(r.number)}</span>
          <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
            r.status === "closed" ? "bg-[var(--surface-3)] text-[var(--dim)]"
            : r.status === "answered" ? "bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-[var(--accent-soft)]"
            : late ? "bg-[color-mix(in_srgb,var(--danger)_25%,transparent)] text-[var(--danger-soft)]" : "bg-[color-mix(in_srgb,var(--amber)_20%,transparent)] text-[var(--warning-text)]"}`}>
            {r.status.toUpperCase()}{late ? " · OVERDUE" : ""}
          </span>
          <span className="font-mono text-[11px] text-[var(--dim)]">
            {revision ? `${revision.reference || revision.title} REV ${revision.revision}`.toUpperCase() : "NO DRAWING LINKED"}
            {changes.length ? ` · ${changes.length} CHANGE${changes.length === 1 ? "" : "S"}` : ""}
            {impact ? ` · ${compactMoney(p.currency, impact).toUpperCase()} APPROVED` : ""}
          </span>
        </span>
        <span className="mt-1 block font-semibold leading-snug">{r.subject}</span>
        <span className="mt-0.5 block text-xs text-[var(--dim)]">
          {[r.raisedBy && `Raised by ${r.raisedBy}`, r.assignedTo && `with ${r.assignedTo}`,
            r.dueDate && `due ${fmtDate(r.dueDate)} (${dueLabel(daysFrom(data.today, r.dueDate)).toLowerCase()})`]
            .filter(Boolean).join(" · ")}
        </span>
      </button>

      {open && (
        <div className="border-t border-[var(--border)] px-4 py-4">
          <ErrorLine error={error} />
          <ol className="mt-1">
            <ChainStep n={1} label="The question" state="done">
              <p className="text-sm leading-relaxed text-[var(--dim)]">{r.question || "No detail recorded — the subject is carrying the whole question."}</p>
            </ChainStep>
            <ChainStep n={2} label="The drawing it questions" state={revision || doc ? "done" : "blocked"}>
              {revision || doc ? (
                <p className="text-sm">
                  {revision && <span className="font-semibold">{revision.reference || revision.title} rev {revision.revision} <span className="font-mono text-[11px] text-[var(--dim)]">({revision.status.replace("_", " ").toUpperCase()})</span></span>}
                  {revision && doc ? " · " : ""}
                  {doc && <a href={doc.url} target="_blank" rel="noreferrer" className="text-[var(--accent-soft)] hover:underline">{doc.folder} / {doc.name} V{doc.version}</a>}
                </p>
              ) : (
                <p className="text-sm text-[var(--danger-soft)]">Nothing linked. Answers to unlinked questions get built from the wrong revision.</p>
              )}
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <DarkField label="Drawing / model revision">
                  <select value={f.revisionId} onChange={(e) => setF({ ...f, revisionId: e.target.value })} className={darkInput}>
                    <option value="">Not linked</option>
                    {revisions.map((x) => (
                      <option key={x.id} value={x.id}>{x.reference || x.title} rev {x.revision} · {x.status.replace("_", " ")}</option>
                    ))}
                  </select>
                </DarkField>
                <DarkField label="CDE file">
                  <select value={f.documentId} onChange={(e) => setF({ ...f, documentId: e.target.value })} className={darkInput}>
                    <option value="">Not linked</option>
                    {data.documents.filter((d) => d.status !== "superseded").map((d) => (
                      <option key={d.id} value={d.id}>{d.folder} / {d.name} V{d.version}</option>
                    ))}
                  </select>
                </DarkField>
              </div>
              {revisions.length === 0 && (
                <p className="mt-1.5 text-xs text-[var(--dim)]">No revisions on the project record yet — record the drawing there, or link the CDE file directly.</p>
              )}
            </ChainStep>
            <ChainStep n={3} label="The answer" state={r.answer ? "done" : "waiting"}>
              <DarkField label="Answer">
                <textarea {...FIELDS.saveRfi.answer} value={f.answer} rows={3} onChange={(e) => setF({ ...f, answer: e.target.value })}
                  placeholder="What the designer actually said, in their words where you can." className={darkInput} />
              </DarkField>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <DarkField label="Answered by" className="min-w-48 flex-1">
                  <input {...FIELDS.saveRfi.answeredBy} value={f.answeredBy} onChange={(e) => setF({ ...f, answeredBy: e.target.value })}
                    placeholder="Named person" className={darkInput} />
                </DarkField>
                <button type="button" disabled={update.isPending}
                  onClick={() => update.mutate({ status: f.answer.trim() ? "answered" : r.status })} className={darkBtn}>
                  Save answer & links
                </button>
              </div>
            </ChainStep>
            <ChainStep n={4} label="Approval"
              state={r.approvalStatus === "approved" || r.approvalStatus === "not_required" ? "done"
                : r.approvalStatus === "rejected" ? "blocked" : "waiting"}>
              <div className="flex flex-wrap items-end gap-2">
                <DarkField label="Decided by" className="min-w-48 flex-1">
                  <input {...FIELDS.saveRfi.approvedBy} value={f.approvedBy} onChange={(e) => setF({ ...f, approvedBy: e.target.value })}
                    placeholder="A person, never the AI" className={darkInput} />
                </DarkField>
                {(["approved", "rejected", "not_required", "pending"] as const).map((s) => (
                  <button key={s} type="button" aria-pressed={r.approvalStatus === s} disabled={update.isPending}
                    onClick={() => update.mutate({ approvalStatus: s })}
                    className={`min-h-10 rounded-lg px-3 text-xs font-bold ${r.approvalStatus === s ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                    {s.replace("_", " ")}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-[var(--dim)]">
                The server refuses an approval without a named person. Intelligence can draft the
                question; it can never close this step.
              </p>
            </ChainStep>
            <ChainStep n={5} label="Change event & budget impact"
              state={changes.length ? "done" : "waiting"}>
              {changes.length === 0 ? (
                <p className="text-sm text-[var(--dim)]">
                  No change recorded. If the answer costs money or time, record it now — a variation
                  discovered at final account is a dispute, not a line item.
                </p>
              ) : (
                <ul className="space-y-2">
                  {changes.map((c) => <ChangeRow key={c.id} data={data} change={c} refresh={refresh} />)}
                </ul>
              )}
              {addingChange ? (
                <ChangeForm data={data} rfi={r} onDone={() => { setAddingChange(false); refresh(); }} />
              ) : (
                <button type="button" onClick={() => setAddingChange(true)} className={`${darkBtn} mt-2.5`}>
                  + Change event from this RFI
                </button>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={update.isPending} className={darkBtn}
                  onClick={() => update.mutate({ status: r.status === "closed" ? "open" : "closed" })}>
                  {r.status === "closed" ? "Reopen the RFI" : "Close the RFI"}
                </button>
              </div>
            </ChainStep>
          </ol>
        </div>
      )}
    </li>
  );
}

function RfiForm({ data, onDone }: { data: Detail; onDone: (n: number) => void }) {
  const p = data.project!;
  const record = useProjectRecord(p.id);
  const [f, setF] = useState({ subject: "", question: "", raisedBy: "", assignedTo: "", dueDate: "", revisionId: "", documentId: "" });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveRfi({
      id: null, projectId: p.id, subject: f.subject.trim(), question: f.question,
      raisedBy: f.raisedBy, assignedTo: f.assignedTo, dueDate: f.dueDate || null, status: "open",
      revisionId: f.revisionId === "" ? null : Number(f.revisionId),
      documentId: f.documentId === "" ? null : Number(f.documentId),
      answer: "", answeredBy: "", approvalStatus: "pending", approvedBy: "",
    }),
    onSuccess: (r) => onDone(r.number),
    onError: (e) => setError(errMsg(e, "Couldn't raise the RFI.")),
  });
  return (
    <form className="mt-4 grid gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-4 py-4 sm:grid-cols-3"
      onSubmit={(e) => { e.preventDefault(); if (!f.subject.trim()) { setError("Give the RFI a subject."); return; } setError(""); save.mutate(); }}>
      <DarkField label="Subject" className="sm:col-span-2">
        <input {...FIELDS.saveRfi.subject} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })}
          placeholder="Beam B4 depth clashes with the kitchen door head" className={darkInput} />
      </DarkField>
      <DarkField label="Due date">
        <input type="date" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} className={darkInput} />
      </DarkField>
      <DarkField label="The question" className="sm:col-span-3">
        <textarea {...FIELDS.saveRfi.question} value={f.question} rows={3} onChange={(e) => setF({ ...f, question: e.target.value })}
          placeholder="What exactly is unclear, what you've checked, and what stops if it isn't answered." className={darkInput} />
      </DarkField>
      <DarkField label="Raised by">
        <input {...FIELDS.saveRfi.raisedBy} value={f.raisedBy} onChange={(e) => setF({ ...f, raisedBy: e.target.value })} className={darkInput} />
      </DarkField>
      <DarkField label="Assigned to">
        <input {...FIELDS.saveRfi.assignedTo} value={f.assignedTo} onChange={(e) => setF({ ...f, assignedTo: e.target.value })} placeholder="Structural engineer" className={darkInput} />
      </DarkField>
      <DarkField label="Drawing revision">
        <select value={f.revisionId} onChange={(e) => setF({ ...f, revisionId: e.target.value })} className={darkInput}>
          <option value="">Link it later</option>
          {(record.data?.revisions ?? []).map((x) => (
            <option key={x.id} value={x.id}>{x.reference || x.title} rev {x.revision}</option>
          ))}
        </select>
      </DarkField>
      <DarkField label="CDE file" className="sm:col-span-2">
        <select value={f.documentId} onChange={(e) => setF({ ...f, documentId: e.target.value })} className={darkInput}>
          <option value="">Not linked</option>
          {data.documents.filter((d) => d.status !== "superseded").map((d) => (
            <option key={d.id} value={d.id}>{d.folder} / {d.name} V{d.version}</option>
          ))}
        </select>
      </DarkField>
      <div className="self-end">
        <button type="submit" disabled={save.isPending} className={toolPrimaryBtn}>Raise it</button>
      </div>
      <div className="sm:col-span-3"><ErrorLine error={error} /></div>
    </form>
  );
}

function ChangeRow({ data, change: c, refresh }: { data: Detail; change: ChangeEvent; refresh: () => void }) {
  const p = data.project!;
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
          c.status === "approved" || c.status === "instructed" ? "bg-[color-mix(in_srgb,var(--success)_20%,transparent)] text-[var(--success)]"
          : c.status === "rejected" ? "bg-[color-mix(in_srgb,var(--danger)_20%,transparent)] text-[var(--danger-soft)]"
          : c.status === "priced" ? "bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-[var(--accent-soft)]" : "bg-[color-mix(in_srgb,var(--amber)_20%,transparent)] text-[var(--warning-text)]"}`}>
          {c.status.toUpperCase()}
        </span>
        <span className="min-w-0 flex-1 font-semibold">{c.title}</span>
        <span className="font-mono text-sm font-bold text-[var(--accent-soft)]">
          {c.costImpact != null ? `${c.costImpact < 0 ? "−" : "+"}${money(p.currency, Math.abs(c.costImpact))}` : "UNPRICED"}
          {c.daysImpact ? ` · ${c.daysImpact > 0 ? "+" : ""}${c.daysImpact}d` : ""}
        </span>
      </div>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
        {[c.description, c.decidedBy && `Decided by ${c.decidedBy}`,
          c.boqItemId ? "Posted to the BOQ under Variations" : "Not in the BOQ yet"].filter(Boolean).join(" · ")}
      </p>
      <button type="button" onClick={() => setOpen((o) => !o)} className={`${darkBtn} mt-2`}>
        {open ? "Close" : "Progress this change"}
      </button>
      {open && <ChangeForm data={data} existing={c} onDone={() => { setOpen(false); refresh(); }} />}
    </li>
  );
}

function StandaloneChange({ data, refresh }: { data: Detail; refresh: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4">
      <button type="button" onClick={() => setOpen((o) => !o)} className={darkBtn}>
        {open ? "Close" : "+ Change event without an RFI"}
      </button>
      {open && <ChangeForm data={data} onDone={() => { setOpen(false); refresh(); }} />}
    </div>
  );
}

function ChangeForm({ data, rfi, existing, onDone }: {
  data: Detail; rfi?: Rfi; existing?: ChangeEvent; onDone: () => void;
}) {
  const p = data.project!;
  const [f, setF] = useState({
    title: existing?.title ?? (rfi ? rfi.subject : ""),
    description: existing?.description ?? "",
    status: existing?.status ?? ("potential" as ChangeEvent["status"]),
    costImpact: existing?.costImpact?.toString() ?? "",
    daysImpact: existing?.daysImpact?.toString() ?? "",
    decidedBy: existing?.decidedBy ?? "",
    postToBoq: !!existing?.boqItemId,
  });
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveChangeEvent({
      id: existing?.id ?? null, projectId: p.id, rfiId: existing?.rfiId ?? rfi?.id ?? null,
      title: f.title.trim(), description: f.description, status: f.status,
      costImpact: f.costImpact === "" ? null : Number(f.costImpact),
      daysImpact: f.daysImpact === "" ? null : Math.round(Number(f.daysImpact)),
      decidedBy: f.decidedBy, postToBoq: f.postToBoq,
    }),
    onSuccess: onDone,
    onError: (e) => setError(errMsg(e, "Couldn't save the change.")),
  });
  return (
    <form className="mt-3 grid gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-4 py-4 sm:grid-cols-3"
      onSubmit={(e) => { e.preventDefault(); if (!f.title.trim()) { setError("Name the change."); return; } setError(""); save.mutate(); }}>
      <DarkField label="Change" className="sm:col-span-2">
        <input {...FIELDS.saveChangeEvent.title} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={darkInput} />
      </DarkField>
      <DarkField label="Status">
        <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as ChangeEvent["status"] })} className={darkInput}>
          {["potential", "priced", "approved", "instructed", "rejected"].map((s) => <option key={s}>{s}</option>)}
        </select>
      </DarkField>
      <DarkField label={`Cost impact (${p.currency}, minus for a saving)`}>
        <input {...FIELDS.saveChangeEvent.costImpact} inputMode="decimal" value={f.costImpact} onChange={(e) => setF({ ...f, costImpact: e.target.value })} className={darkInput} />
      </DarkField>
      <DarkField label="Time impact (days)">
        <input {...FIELDS.saveChangeEvent.daysImpact} inputMode="numeric" value={f.daysImpact} onChange={(e) => setF({ ...f, daysImpact: e.target.value })} className={darkInput} />
      </DarkField>
      <DarkField label="Decided by">
        <input {...FIELDS.saveChangeEvent.decidedBy} value={f.decidedBy} onChange={(e) => setF({ ...f, decidedBy: e.target.value })}
          placeholder="Required once it's decided" className={darkInput} />
      </DarkField>
      <DarkField label="What changed, and why" className="sm:col-span-3">
        <textarea {...FIELDS.saveChangeEvent.description} value={f.description} rows={2} onChange={(e) => setF({ ...f, description: e.target.value })} className={darkInput} />
      </DarkField>
      <label className="flex items-center gap-2 text-sm text-[var(--dim)] sm:col-span-2">
        <input type="checkbox" checked={f.postToBoq} onChange={(e) => setF({ ...f, postToBoq: e.target.checked })}
          className="h-4 w-4 accent-[var(--accent)]" />
        Post the impact to the BOQ under Variations{rfi ? `, labelled ${rfiRef(rfi.number)}` : ""}
      </label>
      <div>
        <button type="submit" disabled={save.isPending} className={toolPrimaryBtn}>Save change</button>
      </div>
      <div className="sm:col-span-3"><ErrorLine error={error} /></div>
    </form>
  );
}

/* ---------------- The field loop ---------------- */

const KINDS = [
  { id: "daily_log", label: "Daily logs", statuses: ["filed"], hint: "Weather, crew and what actually happened." },
  { id: "inspection", label: "Inspections", statuses: ["scheduled", "passed", "failed"], hint: "Hold points, with the room and the photo." },
  { id: "punch", label: "Punch list", statuses: ["open", "in progress", "ready for review", "closed"], hint: "Snags with an owner, not a group chat." },
  { id: "submittal", label: "Submittals", statuses: ["submitted", "under review", "approved", "rejected"], hint: "Materials and shop drawings awaiting a decision." },
] as const;
type Kind = (typeof KINDS)[number]["id"];
type Queued =
  | { type: "record"; record: { kind: Kind; title: string; date: string; status: string; location: string; assignee: string; weather: string; crew: number | null; detail: string; documentId: number | null; roomId: number | null } }
  | { type: "task"; id: number; title: string };

export function FieldLoop({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const tools = useTools(p.id);
  const refresh = useToolsInvalidate(p.id, invalidate);
  const [kind, setKind] = useState<Kind>("daily_log");
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [queue, setQueue] = useState<Queued[]>(() => {
    try { return JSON.parse(localStorage.getItem(`archsphere-field-${p.id}`) ?? "[]") as Queued[]; }
    catch { return []; }
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState("");
  const photoRef = useRef<HTMLInputElement>(null);
  const records = (tools.data?.fieldRecords ?? []).filter((r) => r.kind === kind);
  const photos = data.documents.filter((d) => d.category === "Site photos" && d.mimeType.startsWith("image/"));
  const openTasks = data.tasks.filter((t) => !t.done && (t.division === "build" || t.division === "engineering"));

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  const storeQueue = (q: Queued[]) => {
    setQueue(q);
    try { localStorage.setItem(`archsphere-field-${p.id}`, JSON.stringify(q)); } catch { /* private mode */ }
  };

  const sync = useMutation({
    mutationFn: async () => {
      const recs = queue.filter((q): q is Extract<Queued, { type: "record" }> => q.type === "record");
      const tasks = queue.filter((q): q is Extract<Queued, { type: "task" }> => q.type === "task");
      if (recs.length) await api.syncFieldRecords({ projectId: p.id, records: recs.map((q) => q.record) });
      for (const t of tasks) await api.toggleTask({ id: t.id, done: true });
      return queue.length;
    },
    onSuccess: (n) => { storeQueue([]); setMessage(`${n} offline item${n === 1 ? "" : "s"} synced into the project record, and the sync itself is in the audit trail.`); },
    onError: (e) => setError(errMsg(e, "Sync didn't go through — the queue is still safe on this phone.")),
    onSettled: refresh,
  });

  const uploadPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setError("");
    for (const file of Array.from(files)) {
      if (file.size > 16 * 1024 * 1024) { setError(`"${file.name}" is over the 16 MB limit.`); continue; }
      setUploading(file.name);
      try {
        const { dataBase64, mimeType } = await fileToBase64(file);
        await api.uploadDocument({
          projectId: p.id, name: `SITE-${data.today.replace(/-/g, "")}_${file.name}`.slice(0, 200),
          category: "Site photos", division: "build", mimeType: mimeType || file.type,
          dataBase64, folder: "04 Documents", supersedesId: null,
        });
      } catch (e) {
        setError(errMsg(e, `Couldn't upload "${file.name}". Photos need signal; the written record doesn't.`));
      }
    }
    setUploading("");
    if (photoRef.current) photoRef.current.value = "";
    refresh();
  };

  return (
    <DarkPanel id="build-field" kicker="Field loop · designed for the site, not the office"
      title="What happened on site today"
      sub="Daily logs, inspections, punch items, submittals, photos and task updates in one place. Written records queue on the phone when there's no signal and sync into the project record when there is."
      action={(
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-[11px] font-bold ${
          online ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]" : "bg-[color-mix(in_srgb,var(--amber)_20%,transparent)] text-[var(--warning-text)]"}`}>
          <span className={`h-2 w-2 rounded-full ${online ? "bg-[var(--success)]" : "bg-[var(--warning-text)]"}`} aria-hidden />
          {online ? "ONLINE" : "OFFLINE — QUEUEING"}
        </span>
      )}>
      {queue.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-[color-mix(in_srgb,var(--amber)_50%,transparent)] bg-[color-mix(in_srgb,var(--amber)_8%,transparent)] px-4 py-3">
          <p className="min-w-0 flex-1 text-sm leading-relaxed">
            <span className="font-bold text-[var(--warning-text)]">{queue.length} item{queue.length === 1 ? "" : "s"} waiting on this phone.</span>{" "}
            {queue.map((q) => (q.type === "record" ? q.record.title : `Task: ${q.title}`)).join(" · ")}
          </p>
          <button type="button" disabled={sync.isPending} onClick={() => sync.mutate()} className={toolPrimaryBtn}>
            {sync.isPending ? "Syncing…" : "Sync now"}
          </button>
          <button type="button" onClick={() => storeQueue([])} className={darkBtn}>Discard</button>
        </div>
      )}
      {message && <p className="mb-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]">{message}</p>}
      <ErrorLine error={error} />

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Field record type">
        {KINDS.map((k) => {
          const count = (tools.data?.fieldRecords ?? []).filter((r) => r.kind === k.id).length;
          const attention = (tools.data?.fieldRecords ?? []).filter((r) =>
            r.kind === k.id && ["open", "failed", "under review", "submitted"].includes(r.status)).length;
          return (
            <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}
              className={`min-h-10 rounded-full px-4 text-sm font-bold ${kind === k.id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
              {k.label} {count}
              {attention > 0 && <span className="ml-1.5 rounded-full bg-[var(--danger)] px-1.5 py-0.5 font-mono text-[11px] text-white">{attention}</span>}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-[var(--dim)]">{KINDS.find((k) => k.id === kind)!.hint}</p>

      <FieldForm key={kind} data={data} kind={kind} photos={photos} online={online}
        onSaved={(m) => { setMessage(m); refresh(); }}
        onQueue={(record) => {
          storeQueue([...queue, { type: "record", record }]);
          setMessage("Queued on this phone. It'll sync into the project record when you tap Sync — nothing is lost if you close the app.");
        }} />

      {records.length === 0 ? (
        <p className="mt-4 text-sm leading-relaxed text-[var(--dim)]">
          No {KINDS.find((k) => k.id === kind)!.label.toLowerCase()} yet. The first one takes a minute
          and it's the record everyone wishes existed when the programme slips.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {records.map((r) => <FieldRow key={r.id} data={data} record={r} refresh={refresh} />)}
        </ul>
      )}

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold text-[var(--dim)]">
              SITE PHOTOS · {photos.length}
            </p>
            <span className="flex-1" />
            <input ref={photoRef} type="file" accept="image/*" multiple className="sr-only" id="field-photos"
              onChange={(e) => uploadPhotos(e.target.files)} />
            <label htmlFor="field-photos" className={`${darkBtn} inline-flex cursor-pointer items-center`}>
              {uploading ? `Uploading ${uploading}…` : "Add site photos"}
            </label>
          </div>
          {photos.length === 0 ? (
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--dim)]">
              Photos are dated and filed in the CDE automatically, then any inspection or punch item
              can point at one. 360° site walks need a capture partner — that's an integration on
              the roadmap, not a button that pretends.
            </p>
          ) : (
            <ul className="mt-2.5 grid grid-cols-3 gap-2">
              {photos.slice(0, 9).map((ph) => (
                <li key={ph.id}>
                  <a href={ph.url} target="_blank" rel="noreferrer">
                    <img decoding="async" src={ph.url} alt={ph.name} className="aspect-[4/3] w-full rounded-md object-cover" loading="lazy" />
                    <span className="mt-1 block break-words font-mono text-[11px] text-[var(--dim)]">{ph.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <p className="text-xs font-semibold text-[var(--dim)]">
            TASK UPDATES FROM SITE · {openTasks.length} OPEN
          </p>
          {openTasks.length === 0 ? (
            <p className="mt-2.5 text-sm text-[var(--dim)]">No open Build or Engineering tasks. Add them at the foot of either division.</p>
          ) : (
            <ul className="mt-2.5 space-y-1.5">
              {openTasks.slice(0, 8).map((t) => (
                <li key={t.id} className="flex items-center gap-2.5 rounded-lg border border-[var(--border)] px-3.5 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold">{t.title}</span>
                    <span className="font-mono text-[11px] text-[var(--dim)]">
                      {t.division.toUpperCase()}{t.assignee ? ` · ${t.assignee.toUpperCase()}` : ""}
                      {t.dueDate ? ` · DUE ${t.dueDate}` : ""}
                    </span>
                  </span>
                  <button type="button" className={darkBtn}
                    onClick={async () => {
                      if (!online) {
                        storeQueue([...queue, { type: "task", id: t.id, title: t.title }]);
                        setMessage(`"${t.title}" will be marked done when you sync.`);
                        return;
                      }
                      await api.toggleTask({ id: t.id, done: true });
                      refresh();
                    }}>
                    {online ? "Done" : "Done (queue)"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </DarkPanel>
  );
}

function FieldForm({ data, kind, photos, online, onSaved, onQueue }: {
  data: Detail; kind: Kind; photos: Detail["documents"]; online: boolean;
  onSaved: (m: string) => void;
  onQueue: (r: Extract<Queued, { type: "record" }>["record"]) => void;
}) {
  const p = data.project!;
  const spec = KINDS.find((k) => k.id === kind)!;
  const [f, setF] = useState({
    title: "", date: data.today, status: spec.statuses[0] as string, location: "",
    assignee: "", weather: "", crew: "", detail: "", documentId: "", roomId: "",
  });
  const [error, setError] = useState("");
  const record = () => ({
    kind, title: f.title.trim(), date: f.date, status: f.status, location: f.location,
    assignee: f.assignee, weather: f.weather,
    crew: f.crew === "" ? null : Math.round(Number(f.crew)), detail: f.detail,
    documentId: f.documentId === "" ? null : Number(f.documentId),
    roomId: f.roomId === "" ? null : Number(f.roomId),
  });
  const save = useMutation({
    mutationFn: () => api.saveFieldRecord({ id: null, projectId: p.id, ...record() }),
    onSuccess: () => {
      setF({ ...f, title: "", detail: "", location: "" });
      onSaved("Filed into the project record, with the audit trail noting when.");
    },
    onError: (e) => setError(errMsg(e, "Couldn't save it — queue it offline instead and it won't be lost.")),
  });

  return (
    <form className="mt-4 grid gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-4 py-4 sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!f.title.trim()) { setError("Give it a title — one line is enough on site."); return; }
        if (!f.date) { setError("It needs a date."); return; }
        setError("");
        if (online) save.mutate();
        else { onQueue(record()); setF({ ...f, title: "", detail: "" }); }
      }}>
      <DarkField label={kind === "daily_log" ? "The day in one line" : "Title"} className="sm:col-span-2">
        <input {...FIELDS.saveFieldRecord.title} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })}
          placeholder={kind === "daily_log" ? "Blockwork to lintel level, ground floor east"
            : kind === "punch" ? "Crack at the kitchen window corner"
            : kind === "inspection" ? "Foundation reinforcement before pour"
            : "Roofing sheet sample and colour"}
          className={darkInput} />
      </DarkField>
      <DarkField label="Date">
        <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} className={darkInput} />
      </DarkField>
      <DarkField label="Status">
        <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className={darkInput}>
          {spec.statuses.map((s) => <option key={s}>{s}</option>)}
        </select>
      </DarkField>
      <DarkField label="Location on site">
        <input {...FIELDS.saveFieldRecord.location} value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} placeholder="Grid B2, rear elevation" className={darkInput} />
      </DarkField>
      <DarkField label={kind === "daily_log" ? "Foreman / recorder" : "Owner"}>
        <input {...FIELDS.saveFieldRecord.assignee} value={f.assignee} onChange={(e) => setF({ ...f, assignee: e.target.value })} className={darkInput} />
      </DarkField>
      {kind === "daily_log" && (
        <>
          <DarkField label="Weather">
            <input {...FIELDS.saveFieldRecord.weather} value={f.weather} onChange={(e) => setF({ ...f, weather: e.target.value })}
              placeholder="Dry morning, rain from 2pm" className={darkInput} />
          </DarkField>
          <DarkField label="Crew on site">
            <input {...FIELDS.saveFieldRecord.crew} inputMode="numeric" value={f.crew} onChange={(e) => setF({ ...f, crew: e.target.value })} className={darkInput} />
          </DarkField>
        </>
      )}
      <DarkField label="Room">
        <select value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })} className={darkInput}>
          <option value="">Whole site</option>
          {data.rooms.map((r) => <option key={r.id} value={r.id}>{r.name} · {floorName(r.floor)}</option>)}
        </select>
      </DarkField>
      <DarkField label="Photo evidence">
        <select value={f.documentId} onChange={(e) => setF({ ...f, documentId: e.target.value })} className={darkInput}>
          <option value="">None attached</option>
          {photos.map((ph) => <option key={ph.id} value={ph.id}>{ph.name}</option>)}
        </select>
      </DarkField>
      <DarkField label="Detail" className="sm:col-span-3">
        <textarea {...FIELDS.saveFieldRecord.detail} value={f.detail} rows={3} onChange={(e) => setF({ ...f, detail: e.target.value })}
          placeholder={kind === "daily_log"
            ? "Work done, deliveries, plant, visitors, delays and why. Rain hours matter later."
            : "What you saw, what the drawing says, and what happens next."}
          className={darkInput} />
      </DarkField>
      <div className="flex flex-wrap gap-2 sm:col-span-3">
        <button type="submit" disabled={save.isPending} className={toolPrimaryBtn}>
          {online ? "File it" : "Queue it offline"}
        </button>
        {online && (
          <button type="button" className={darkBtn}
            onClick={() => {
              if (!f.title.trim()) { setError("Give it a title first."); return; }
              onQueue(record());
              setF({ ...f, title: "", detail: "" });
            }}>
            Queue instead
          </button>
        )}
        <ErrorLine error={error} />
      </div>
    </form>
  );
}

function FieldRow({ data, record: r, refresh }: { data: Detail; record: FieldRecord; refresh: () => void }) {
  const p = data.project!;
  const spec = KINDS.find((k) => k.id === r.kind)!;
  const photo = data.documents.find((d) => d.id === r.documentId);
  const room = data.rooms.find((x) => x.id === r.roomId);
  const update = useMutation({
    mutationFn: (status: string) => api.saveFieldRecord({
      id: r.id, projectId: p.id, kind: r.kind, title: r.title, date: r.date, status,
      location: r.location, assignee: r.assignee, weather: r.weather, crew: r.crew,
      detail: r.detail, documentId: r.documentId, roomId: r.roomId,
    }),
    onSettled: refresh,
  });
  const remove = useMutation({ mutationFn: () => api.deleteFieldRecord({ id: r.id }), onSettled: refresh });
  const bad = r.status === "failed" || r.status === "rejected" || r.status === "open";

  return (
    <li className={`flex gap-3 rounded-lg border px-4 py-3 ${bad ? "border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[color-mix(in_srgb,var(--danger)_4%,transparent)]" : "border-[var(--border)]"}`}>
      {photo && (
        <a href={photo.url} target="_blank" rel="noreferrer" className="shrink-0">
          <img decoding="async" src={photo.url} alt={photo.name} className="h-16 w-20 rounded-md object-cover" loading="lazy" />
        </a>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="font-mono text-[11px] text-[var(--dim)]">{fmtDate(r.date).toUpperCase()}</span>
          <span className="min-w-0 flex-1 font-semibold leading-snug">{r.title}</span>
          <select aria-label={`Status of ${r.title}`} value={r.status} disabled={update.isPending}
            onChange={(e) => update.mutate(e.target.value)}
            className="min-h-9 rounded-full border border-[var(--border)] bg-[var(--surface-3)] px-2 font-mono text-[11px] font-bold text-[var(--text)] [color-scheme:dark]">
            {[...new Set([r.status, ...spec.statuses])].map((s) => <option key={s}>{s}</option>)}
          </select>
          <button type="button" aria-label={`Delete ${r.title}`} onClick={() => remove.mutate()}
            className="min-h-9 px-1.5 text-[var(--dim)] hover:text-[var(--danger-soft)]">✕</button>
        </div>
        <p className="mt-0.5 font-mono text-[11px] text-[var(--dim)]">
          {[r.location, room && `${room.name} · ${floorName(room.floor)}`, r.assignee,
            r.weather, r.crew != null && `${r.crew} on site`].filter(Boolean).join(" · ").toUpperCase()}
        </p>
        {r.detail && <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-[var(--dim)]">{r.detail}</p>}
      </div>
    </li>
  );
}
