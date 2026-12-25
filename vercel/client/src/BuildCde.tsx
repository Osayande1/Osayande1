import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { api } from "./api";
import { daysFrom, floorName, fmtDate } from "./data";
import type { Detail } from "./analysis";
import { ErrorLine, errMsg, FIELDS } from "./ui";
import {
  DarkEmpty, DarkField, DarkPanel, MeterBar, Model3D, toolPrimaryBtn, darkBtn, darkInput,
  downloadFile, parseIds, slugName, useTools, useToolsInvalidate,
} from "./tools";

/**
 * The common data environment and the 4D programme. Containers, versions and
 * transmittals in ARCHSPHERE's own CDE; a Gantt that lights up the rooms each
 * phase is building.
 */

export const CDE_FOLDERS = [
  { id: "01 Design", category: "Drawings", division: "studio", note: "Architectural drawings & models" },
  { id: "02 Structure", category: "Structural / MEP", division: "engineering", note: "Structural drawings & calculations" },
  { id: "03 MEP", category: "Structural / MEP", division: "engineering", note: "Mechanical, electrical, plumbing" },
  { id: "04 Documents", category: "Reports", division: "build", note: "Surveys, approvals, contracts, reports" },
] as const;

const DOC_STATUS: Record<string, [string, string]> = {
  wip: ["Draft (WIP)", "bg-[var(--surface-3)] text-[var(--dim)]"],
  shared: ["In review (shared)", "bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-[var(--accent-soft)]"],
  published: ["Approved (published)", "bg-[color-mix(in_srgb,var(--success)_20%,transparent)] text-[var(--success)]"],
  holding: ["Holding — needs review", "bg-[color-mix(in_srgb,var(--amber)_25%,transparent)] text-[var(--warning-text)]"],
  superseded: ["Superseded", "bg-[var(--surface-3)] text-[var(--dim)]"],
};

export function CommonDataEnvironment({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const tools = useTools(p.id);
  const refresh = useToolsInvalidate(p.id, invalidate);
  const [folder, setFolder] = useState<string>("01 Design");
  const [showSuperseded, setShowSuperseded] = useState(false);
  const [uploading, setUploading] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selectedDocs, setSelectedDocs] = useState<Set<number>>(new Set());
  const [transmittal, setTransmittal] = useState({ title: "", recipient: "", purpose: "For construction", notes: "" });
  const versionTarget = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const docs = data.documents;
  const holding = docs.filter((d) => d.status === "holding");
  const inFolder = docs.filter((d) =>
    d.folder === folder && d.status !== "holding" && (showSuperseded || d.status !== "superseded"));
  const container = CDE_FOLDERS.find((f) => f.id === folder) ?? CDE_FOLDERS[3]!;

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(""); setMessage("");
    const supersedesId = versionTarget.current;
    const prev = docs.find((d) => d.id === supersedesId);
    for (const file of Array.from(files)) {
      if (file.size > 16 * 1024 * 1024) { setError(`"${file.name}" is over the 16 MB limit.`); continue; }
      setUploading(file.name);
      try {
        const { dataBase64, mimeType } = await fileToBase64(file);
        await api.uploadDocument({
          projectId: p.id, name: file.name,
          category: prev?.category ?? container.category,
          division: prev?.division ?? container.division,
          mimeType: mimeType || file.type, dataBase64,
          folder: prev?.folder ?? folder, supersedesId,
        });
        setMessage(prev
          ? `Version ${prev.version + 1} of "${prev.name}" filed. Version ${prev.version} is superseded, not deleted — the audit trail keeps both.`
          : `"${file.name}" filed in ${folder}. If its name carries no drawing reference, it will be waiting in the holding area below.`);
      } catch (e) {
        setError(errMsg(e, `Couldn't upload "${file.name}".`));
      }
    }
    setUploading("");
    versionTarget.current = null;
    if (fileRef.current) fileRef.current.value = "";
    refresh();
  };

  const issue = useMutation({
    mutationFn: () => api.saveTransmittal({
      projectId: p.id, title: transmittal.title.trim(), recipient: transmittal.recipient,
      purpose: transmittal.purpose, documentIds: [...selectedDocs],
      issuedDate: data.today, notes: transmittal.notes,
    }),
    onSuccess: (r) => {
      setMessage(`${r.reference} issued with ${selectedDocs.size} document version${selectedDocs.size === 1 ? "" : "s"} exactly as they stand. Later versions won't rewrite what was sent.`);
      setSelectedDocs(new Set());
      setTransmittal({ title: "", recipient: "", purpose: "For construction", notes: "" });
    },
    onError: (e) => setError(errMsg(e, "Couldn't issue the transmittal.")),
    onSettled: refresh,
  });

  return (
    <DarkPanel id="build-cde" kicker="Common data environment · ARCHSPHERE CDE"
      title="One place for every file, with its history"
      sub="The same Central Document Control register the Documents tab governs — numbered containers, stable document numbers, real versions, review status, transmittals that freeze what was issued, and a holding area for files whose names don't carry a drawing reference. Nothing is overwritten — superseded is a status, not a deletion.">
      {message && <p className="mb-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]">{message}</p>}
      <ErrorLine error={error} />
      <input ref={fileRef} type="file" multiple className="sr-only" id="cde-upload"
        onChange={(e) => upload(e.target.files)} />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,8fr)]">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-3 py-3">
          <p className="px-1.5 text-xs font-semibold text-[var(--dim)]">
            CDE · {p.name.toUpperCase().slice(0, 26)}
          </p>
          <ul className="mt-2 space-y-1">
            {CDE_FOLDERS.map((f) => {
              const count = docs.filter((d) => d.folder === f.id && d.status !== "superseded" && d.status !== "holding").length;
              return (
                <li key={f.id}>
                  <button type="button" aria-pressed={folder === f.id} onClick={() => setFolder(f.id)}
                    className={`w-full rounded-md px-2.5 py-2 text-left ${folder === f.id ? "bg-[color-mix(in_srgb,var(--accent)_15%,transparent)]" : "hover:bg-[var(--surface-3)]"}`}>
                    <span className={`flex items-center gap-2 text-sm font-bold ${folder === f.id ? "text-[var(--accent-soft)]" : ""}`}>
                      <span aria-hidden>{folder === f.id ? "▾" : "▸"}</span>
                      <span className="flex-1">{f.id}</span>
                      <span className="font-mono text-xs text-[var(--dim)]">{count}</span>
                    </span>
                    <span className="block pl-5 text-xs text-[var(--dim)]">{f.note}</span>
                  </button>
                </li>
              );
            })}
            <li className="border-t border-[var(--border)] pt-1.5">
              <p className={`flex items-center gap-2 px-2.5 py-1.5 text-sm font-bold ${holding.length ? "text-[var(--warning-text)]" : "text-[var(--dim)]"}`}>
                <span aria-hidden>⚠</span><span className="flex-1">Holding area</span>
                <span className="font-mono text-xs">{holding.length}</span>
              </p>
              <p className="px-2.5 pb-1 pl-8 text-xs text-[var(--dim)]">Non-conforming names wait here</p>
            </li>
          </ul>
          <label className="mt-3 flex items-center gap-2 px-1.5 text-xs text-[var(--dim)]">
            <input type="checkbox" checked={showSuperseded} onChange={(e) => setShowSuperseded(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent)]" />
            Show superseded versions
          </label>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-bold">{folder}</h4>
            <span className="font-mono text-[11px] text-[var(--dim)]">{container.note.toUpperCase()}</span>
            <span className="flex-1" />
            <button type="button" className={toolPrimaryBtn}
              onClick={() => { versionTarget.current = null; fileRef.current?.click(); }}>
              {uploading ? `Uploading ${uploading}…` : `Upload to ${folder}`}
            </button>
          </div>

          {inFolder.length === 0 ? (
            <div className="mt-3">
              <DarkEmpty title={`Nothing in ${folder} yet`}>
                Name drawings with a reference — <span className="font-mono">ARC-101_Ground-Floor-Plan.pdf</span> —
                and they'll file themselves. A file called "final plan (2).pdf" goes to the holding
                area, because in six months nobody will know what it was.
              </DarkEmpty>
            </div>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-lg border border-[var(--border)]">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <thead className="bg-[var(--surface-3)]">
                  <tr className="text-left text-xs font-semibold text-[var(--dim)]">
                    <th className="px-3 py-2"><span className="sr-only">For transmittal</span></th>
                    <th className="px-2 py-2">File name</th><th className="px-2 py-2">Modified</th>
                    <th className="px-2 py-2">Version</th><th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {inFolder.map((d) => {
                    const [label, cls] = DOC_STATUS[d.status]!;
                    const versions = d.groupKey ? docs.filter((x) => x.groupKey === d.groupKey).length : 1;
                    return (
                      <tr key={d.id} className={`border-t border-[var(--border)] ${d.status === "superseded" ? "opacity-55" : ""}`}>
                        <td className="px-3 py-2">
                          <input type="checkbox" aria-label={`Include ${d.name} in the transmittal`}
                            checked={selectedDocs.has(d.id)} disabled={d.status === "superseded"}
                            onChange={(e) => setSelectedDocs((s) => { const n = new Set(s); if (e.target.checked) n.add(d.id); else n.delete(d.id); return n; })}
                            className="h-4 w-4 accent-[var(--accent)]" />
                        </td>
                        <td className="px-2 py-2">
                          {d.url ? (
                            <a href={d.url} target="_blank" rel="noreferrer" className="font-semibold text-[var(--accent-soft)] hover:underline">
                              {d.name}
                            </a>
                          ) : (
                            <span className="font-semibold text-[var(--dim)]">
                              {d.name}
                              <span className="ml-2 font-mono text-[11px] font-bold tracking-wide text-[var(--warning-text)]">Approvers only</span>
                            </span>
                          )}
                          <span className="block font-mono text-[11px] text-[var(--dim)]">
                            {d.docNumber} · {d.category.toUpperCase()} · {(d.sizeBytes / 1024).toFixed(0)} KB
                            {" · REVIEW: "}{d.reviewStatus.replace(/_/g, " ").toUpperCase()}
                            {versions > 1 ? ` · ${versions} VERSIONS ON RECORD` : ""}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2 font-mono text-xs text-[var(--dim)]">
                          {new Date(d.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                        </td>
                        <td className="px-2 py-2 font-mono font-bold text-[var(--accent-soft)]">V{d.version}</td>
                        <td className="px-2 py-2">
                          <StatusSelect doc={d} refresh={refresh} label={label} cls={cls} />
                        </td>
                        <td className="whitespace-nowrap px-2 py-2">
                          {d.status !== "superseded" && (
                            <button type="button" className={darkBtn}
                              onClick={() => { versionTarget.current = d.id; fileRef.current?.click(); }}>
                              New version
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {holding.length > 0 && (
            <div className="mt-4 rounded-lg border border-[color-mix(in_srgb,var(--amber)_50%,transparent)] bg-[color-mix(in_srgb,var(--amber)_7%,transparent)] px-4 py-3.5">
              <p className="text-xs font-semibold text-[var(--warning-text)]">
                HOLDING AREA · {holding.length} NON-CONFORMING
              </p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                These drawings arrived without a reference in the name, so they haven't been filed.
                Give each one its proper name and container — it's thirty seconds now or an argument
                about which plan was built later.
              </p>
              <ul className="mt-3 space-y-2.5">
                {holding.map((d) => <HoldingRow key={d.id} doc={d} refresh={refresh} />)}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-4 py-4">
          <p className="text-xs font-semibold text-[var(--accent-soft)]">Issue a transmittal</p>
          <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
            Tick files above — across containers if you like — and issue them as a numbered package.
            The transmittal freezes those exact versions.
          </p>
          <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(e) => {
            e.preventDefault();
            if (!selectedDocs.size) { setError("Tick at least one document for the transmittal."); return; }
            if (!transmittal.title.trim()) { setError("Give the transmittal a title."); return; }
            setError(""); issue.mutate();
          }}>
            <DarkField label="Title" className="sm:col-span-2">
              <input {...FIELDS.saveTransmittal.title} value={transmittal.title} onChange={(e) => setTransmittal({ ...transmittal, title: e.target.value })}
                placeholder="Ground floor construction issue" className={darkInput} />
            </DarkField>
            <DarkField label="Recipient">
              <input {...FIELDS.saveTransmittal.recipient} value={transmittal.recipient} onChange={(e) => setTransmittal({ ...transmittal, recipient: e.target.value })}
                placeholder="Main contractor" className={darkInput} />
            </DarkField>
            <DarkField label="Purpose">
              <select value={transmittal.purpose} onChange={(e) => setTransmittal({ ...transmittal, purpose: e.target.value })} className={darkInput}>
                {["For construction", "For approval", "For information", "For tender", "As-built record"].map((x) => <option key={x}>{x}</option>)}
              </select>
            </DarkField>
            <DarkField label="Notes" className="sm:col-span-2">
              <input {...FIELDS.saveTransmittal.notes} value={transmittal.notes} onChange={(e) => setTransmittal({ ...transmittal, notes: e.target.value })} className={darkInput} />
            </DarkField>
            <div className="sm:col-span-2">
              <button type="submit" disabled={issue.isPending} className={toolPrimaryBtn}>
                Issue {selectedDocs.size ? `${selectedDocs.size} documents` : "transmittal"}
              </button>
            </div>
          </form>
        </div>

        <div>
          <p className="text-xs font-semibold text-[var(--dim)]">
            TRANSMITTALS · {(tools.data?.transmittals ?? []).length}
          </p>
          {(tools.data?.transmittals ?? []).length === 0 ? (
            <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
              Nothing issued yet. The first transmittal is usually the survey and the approved plan,
              sent to whoever is pricing the job.
            </p>
          ) : (
            <ul className="mt-2.5 space-y-2">
              {(tools.data?.transmittals ?? []).map((t) => {
                const files = parseIds(t.documentIds).map((id) => docs.find((d) => d.id === id)).filter(Boolean);
                return (
                  <li key={t.id} className="rounded-lg border border-[var(--border)] px-4 py-3">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-mono text-sm font-bold text-[var(--accent-soft)]">{t.reference}</span>
                      <span className="min-w-0 flex-1 font-semibold">{t.title}</span>
                      <span className="font-mono text-[11px] text-[var(--dim)]">
                        {fmtDate(t.issuedDate).toUpperCase()} · {t.purpose.toUpperCase()}
                        {t.recipient ? ` · TO ${t.recipient.toUpperCase()}` : ""}
                      </span>
                    </div>
                    <ul className="mt-1.5 space-y-0.5 text-sm text-[var(--dim)]">
                      {files.map((d) => (
                        <li key={d!.id} className="font-mono text-xs">
                          {d!.folder} / {d!.name} <span className="text-[var(--accent-soft)]">V{d!.version}</span>
                          {d!.status === "superseded" && <span className="text-[var(--warning-text)]"> — since superseded</span>}
                        </li>
                      ))}
                      {files.length < parseIds(t.documentIds).length && (
                        <li className="text-xs text-[var(--danger-soft)]">A document in this issue has since been deleted from the register.</li>
                      )}
                    </ul>
                    {t.notes && <p className="mt-1.5 text-sm text-[var(--dim)]">{t.notes}</p>}
                    <button type="button" className={`${darkBtn} mt-2`}
                      onClick={() => downloadFile(`${slugName(p.name)}-${t.reference.toLowerCase()}.md`, [
                        `# Transmittal ${t.reference} — ${t.title}`, "",
                        `Project: ${p.name} · Issued ${t.issuedDate} · ${t.purpose}${t.recipient ? ` · To ${t.recipient}` : ""}`, "",
                        ...files.map((d) => `- ${d!.folder} / ${d!.name} (V${d!.version}, ${d!.category})`),
                        ...(t.notes ? ["", t.notes] : []),
                        "", "Issued from ARCHSPHERE. Versions listed are the versions sent; later revisions do not alter this record.",
                      ].join("\n"), "text/markdown")}>
                      Download cover sheet
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </DarkPanel>
  );
}

function StatusSelect({ doc, refresh, cls }: {
  doc: Detail["documents"][number]; refresh: () => void; label: string; cls: string;
}) {
  const save = useMutation({
    mutationFn: (status: typeof doc.status) =>
      api.setDocumentCde({ id: doc.id, name: doc.name, folder: doc.folder, status }),
    onSettled: refresh,
  });
  if (doc.status === "superseded")
    return <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${cls}`}>Superseded</span>;
  return (
    <select aria-label={`Status of ${doc.name}`} value={doc.status} disabled={save.isPending}
      onChange={(e) => save.mutate(e.target.value as typeof doc.status)}
      className="min-h-9 rounded-full border border-[var(--border)] bg-[var(--surface-3)] px-2 font-mono text-[11px] font-bold text-[var(--text)] [color-scheme:dark]">
      <option value="wip">Draft (WIP)</option>
      <option value="shared">In review (shared)</option>
      <option value="published">Approved (published)</option>
      <option value="holding">Holding — needs review</option>
    </select>
  );
}

function HoldingRow({ doc, refresh }: { doc: Detail["documents"][number]; refresh: () => void }) {
  const [name, setName] = useState(doc.name);
  const [folder, setFolder] = useState(doc.folder);
  const [error, setError] = useState("");
  const release = useMutation({
    mutationFn: () => api.setDocumentCde({ id: doc.id, name: name.trim(), folder, status: "shared" }),
    onError: (e) => setError(errMsg(e, "Couldn't file it.")),
    onSettled: refresh,
  });
  const conforms = /[A-Za-z]{1,}[-_. ]?\d{2,}/.test(name);
  return (
    <li className="rounded-lg bg-[var(--surface-3)] px-3.5 py-3">
      <p className="font-mono text-xs text-[var(--dim)]">
        ARRIVED AS “{doc.name}” · {doc.category.toUpperCase()} · {doc.createdAt.slice(0, 10)}
      </p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <DarkField label="Proper name, with a reference" className="min-w-56 flex-1">
          <input {...FIELDS.setDocumentCde.name} value={name} onChange={(e) => setName(e.target.value)}
            placeholder="ARC-101_Ground-Floor-Plan.pdf" className={darkInput} />
        </DarkField>
        <DarkField label="Container">
          <select value={folder} onChange={(e) => setFolder(e.target.value)} className={`${darkInput} w-auto`}>
            {CDE_FOLDERS.map((f) => <option key={f.id}>{f.id}</option>)}
          </select>
        </DarkField>
        <button type="button" disabled={!name.trim() || release.isPending} onClick={() => release.mutate()}
          className={conforms ? toolPrimaryBtn : darkBtn}>
          {conforms ? "File it" : "File anyway"}
        </button>
      </div>
      {!conforms && (
        <p className="mt-1.5 text-xs text-[var(--dim)]">
          Still no reference in that name. You can file it anyway — it's your project — but the audit
          trail will show it left the holding area unreferenced.
        </p>
      )}
      <ErrorLine error={error} />
    </li>
  );
}

/* ---------------- 4D programme ---------------- */

export function FourDProgramme({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [asOf, setAsOf] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const items = data.schedule;
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const scope = selected ? parseIds(selected.roomIds) : [];

  const saveScope = useMutation({
    mutationFn: (args: { item: (typeof items)[number]; roomIds: number[] }) =>
      api.updateScheduleItem({
        id: args.item.id, name: args.item.name, startDate: args.item.startDate,
        endDate: args.item.endDate, progress: args.item.progress,
        roomIds: JSON.stringify(args.roomIds),
      }),
    onSettled: invalidate,
  });
  const setProgress = useMutation({
    mutationFn: (args: { item: (typeof items)[number]; progress: number }) =>
      api.updateScheduleItem({
        id: args.item.id, name: args.item.name, startDate: args.item.startDate,
        endDate: args.item.endDate, progress: args.progress, roomIds: args.item.roomIds,
      }),
    onSettled: invalidate,
  });

  const suggest = () => {
    if (!selected) return;
    const n = selected.name.toLowerCase();
    const rooms = data.rooms;
    const pick =
      /substructure|foundation|ground|excavat|slab/.test(n) ? rooms.filter((r) => r.floor === 0)
      : /roof/.test(n) ? rooms.filter((r) => r.floor === Math.max(...rooms.map((x) => x.floor)))
      : /first|upper|suspended/.test(n) ? rooms.filter((r) => r.floor >= 1)
      : /plumb|sanitary|drainage/.test(n) ? rooms.filter((r) => /bath|wc|kitchen|utility/i.test(`${r.kind} ${r.name}`))
      : /kitchen/.test(n) ? rooms.filter((r) => /kitchen/i.test(`${r.kind} ${r.name}`))
      : /finish|paint|tile|joinery|mep|electrical|block|frame|structure|handover|construction/.test(n) ? rooms
      : [];
    if (!pick.length) {
      setMessage(`Nothing in "${selected.name}" tells ARCHSPHERE which rooms it builds. Tick them below — a wrong guess here would light up the wrong building.`);
      return;
    }
    saveScope.mutate({ item: selected, roomIds: pick.map((r) => r.id) });
    setMessage(`Scope suggested from the phase name: ${pick.length} rooms. Adjust the ticks if the real sequence differs.`);
  };

  if (!items.length)
    return (
      <DarkPanel kicker="4D programme · ARCHSPHERE"
        title="The programme, standing up"
        sub="Phases linked to the rooms they build, so a Gantt bar lights up its scope in the model.">
        <DarkEmpty title="No programme to link yet">
          Build the programme below — the standard sequence takes one tap — then come back and give
          each phase its rooms.
        </DarkEmpty>
      </DarkPanel>
    );

  const min = items.reduce((a, i) => (i.startDate < a ? i.startDate : a), items[0]!.startDate);
  const max = items.reduce((a, i) => (i.endDate > a ? i.endDate : a), items[0]!.endDate);
  const span = Math.max(1, daysFrom(min, max) + 1);
  const pct = (d: string) => (daysFrom(min, d) / span) * 100;
  const date = asOf ?? data.today;
  const activeThen = items.filter((i) => i.startDate <= date && i.endDate >= date);
  const builtBy = items.filter((i) => i.endDate < date);
  const highlight = selected
    ? new Set(scope)
    : new Set(activeThen.flatMap((i) => parseIds(i.roomIds)));
  const overall = Math.round(items.reduce((s, i) => s + i.progress, 0) / items.length);
  const linked = items.filter((i) => parseIds(i.roomIds).length).length;

  return (
    <DarkPanel kicker="4D programme · ARCHSPHERE"
      title="The programme, standing up"
      sub="Pick a Gantt bar and the building shows what that phase builds. Drag the date and the model shows what's supposed to be happening then — the fastest way to spot a sequence that can't work.">
      {message && <p className="mb-3 rounded-lg bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-4 py-2.5 text-sm leading-relaxed text-[var(--accent-soft)]">{message}</p>}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-[11px] text-[var(--dim)]">
            <span>{fmtDate(min).toUpperCase()}</span>
            <span>{linked} OF {items.length} PHASES LINKED TO THE MODEL</span>
            <span>{fmtDate(max).toUpperCase()}</span>
          </div>
          <ul className="mt-2 space-y-1">
            {items.map((i) => {
              const ids = parseIds(i.roomIds);
              const late = i.progress < 100 && i.endDate < data.today;
              const active = selectedId === i.id;
              return (
                <li key={i.id}>
                  <button type="button" aria-pressed={active}
                    onClick={() => { setSelectedId(active ? null : i.id); setMessage(""); }}
                    className={`block w-full rounded-md px-2 py-1.5 text-left ${active ? "bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]" : "hover:bg-[var(--surface-3)]"}`}
                    aria-label={`${i.name}, ${fmtDate(i.startDate)} to ${fmtDate(i.endDate)}, ${i.progress} percent, ${ids.length} rooms in scope`}>
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className={`min-w-0 flex-1 break-words text-sm font-semibold ${active ? "text-[var(--accent-soft)]" : ""}`}>{i.name}</span>
                      <span className={`font-mono text-[11px] ${late ? "font-bold text-[var(--danger-soft)]" : "text-[var(--dim)]"}`}>
                        {i.progress}%{late ? " LATE" : ""} · {ids.length ? `${ids.length} ROOMS` : "NO SCOPE"}
                      </span>
                    </span>
                    <span className="relative mt-1 block h-4 rounded bg-[var(--surface-3)]">
                      <span className={`absolute inset-y-0.5 overflow-hidden rounded ${late ? "bg-[color-mix(in_srgb,var(--danger)_30%,transparent)]" : "bg-[color-mix(in_srgb,var(--accent)_25%,transparent)]"}`}
                        style={{ left: `${pct(i.startDate)}%`, width: `${Math.max(1.5, pct(i.endDate) - pct(i.startDate))}%` }}>
                        <span className={`block h-full ${i.progress === 100 ? "bg-[var(--success)]" : late ? "bg-[var(--danger)]" : active ? "bg-[var(--accent)]" : "bg-[var(--accent)]"}`}
                          style={{ width: `${i.progress}%` }} />
                      </span>
                      {date >= min && date <= max && (
                        <span className="absolute inset-y-0 w-px bg-[var(--warning-text)]" style={{ left: `${pct(date)}%` }} aria-hidden />
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <label className="mt-4 block">
            <span className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--dim)]">Building as of</span>
              <span className="font-mono text-xs text-[var(--warning-text)]">
                {fmtDate(date).toUpperCase()}{date === data.today ? " · TODAY" : ""}
              </span>
            </span>
            <input type="range" min={0} max={span} value={Math.max(0, Math.min(span, daysFrom(min, date)))}
              aria-label="Date to view the building as of"
              onChange={(e) => {
                const d = new Date(`${min}T00:00:00Z`);
                d.setUTCDate(d.getUTCDate() + Number(e.target.value));
                setAsOf(d.toISOString().slice(0, 10));
                setSelectedId(null);
              }}
              className="mt-1 w-full accent-[var(--warning-text)]" />
          </label>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
            {activeThen.length
              ? `On ${fmtDate(date)} the programme says ${activeThen.map((i) => i.name).join(", ")} ${activeThen.length === 1 ? "is" : "are"} underway, with ${builtBy.length} phase${builtBy.length === 1 ? "" : "s"} already finished.`
              : `Nothing is programmed on ${fmtDate(date)} — either a gap in the sequence or a date outside the job.`}
          </p>
          <div className="mt-4 rounded-lg border border-[var(--border)] px-4 py-3">
            <MeterBar label="Project progress" pct={overall} color="var(--accent)"
              note="The same number the material dashboard and the home dashboard show, because there's one programme." />
          </div>
        </div>

        <div className="min-w-0">
          <Model3D rooms={data.rooms} height="h-72" interactive status="4D PROGRAMME MODEL"
            highlight={highlight.size ? highlight : selected ? new Set<number>() : null}
            label={selected ? `Model scope of ${selected.name}` : `Model as of ${date}`}
            onSelect={(room) => {
              if (!selected) return;
              const ids = parseIds(selected.roomIds);
              saveScope.mutate({
                item: selected,
                roomIds: ids.includes(room.id) ? ids.filter((x) => x !== room.id) : [...ids, room.id],
              });
            }} />
          {selected ? (
            <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] px-4 py-3.5">
              <p className="text-xs font-semibold text-[var(--accent-soft)]">
                SCOPE · {selected.name.toUpperCase()}
              </p>
              <p className="mt-1 text-sm text-[var(--dim)]">
                {fmtDate(selected.startDate)} → {fmtDate(selected.endDate)} · {scope.length} of {data.rooms.length} rooms.
                Tap rooms in the model, or tick them here.
              </p>
              <label className="mt-3 block">
                <span className="text-xs font-semibold text-[var(--dim)]">Progress — {selected.progress}%</span>
                <input type="range" min={0} max={100} step={5} value={selected.progress}
                  aria-label={`Progress of ${selected.name}`}
                  onChange={(e) => setProgress.mutate({ item: selected, progress: Number(e.target.value) })}
                  className="mt-1 w-full accent-[var(--accent)]" />
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={suggest} className={darkBtn}>Suggest scope from the name</button>
                <button type="button" className={darkBtn}
                  onClick={() => saveScope.mutate({ item: selected, roomIds: data.rooms.map((r) => r.id) })}>
                  Whole building
                </button>
                <button type="button" className={darkBtn}
                  onClick={() => saveScope.mutate({ item: selected, roomIds: [] })}>
                  Clear
                </button>
              </div>
              {data.rooms.length === 0 ? (
                <p className="mt-3 text-sm text-[var(--dim)]">
                  No rooms to link. <button type="button" onClick={() => goTab("studio")} className="font-bold text-[var(--accent-soft)]">Draw the model in Studio</button> and the phases will have something to build.
                </p>
              ) : (
                <ul className="mt-3 max-h-52 space-y-1 overflow-auto">
                  {data.rooms.map((r) => (
                    <li key={r.id}>
                      <label className="flex min-h-9 items-center gap-2 rounded-md px-2 text-sm hover:bg-[var(--surface-3)]">
                        <input type="checkbox" checked={scope.includes(r.id)} className="h-4 w-4 accent-[var(--accent)]"
                          onChange={(e) => saveScope.mutate({
                            item: selected,
                            roomIds: e.target.checked ? [...scope, r.id] : scope.filter((x) => x !== r.id),
                          })} />
                        <span className="min-w-0 flex-1 break-words">{r.name}</span>
                        <span className="font-mono text-[11px] text-[var(--dim)]">
                          {floorName(r.floor).toUpperCase()} · {(r.width * r.length).toFixed(0)} M²
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              {linked
                ? "Bronze rooms are being built on the date above; everything else is ghosted. Pick a phase to edit its scope or progress."
                : "No phase has rooms yet. Pick a bar and suggest its scope — substructure takes the ground floor, roofing takes the top, plumbing takes the wet rooms."}
            </p>
          )}
        </div>
      </div>
    </DarkPanel>
  );
}
