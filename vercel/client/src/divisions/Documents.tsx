import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { PdfViewer } from "@hatch/space-sdk/pdf";
import { api, type ApiResponse } from "../api";
import { DIVISIONS, DOC_CATEGORIES, divisionById, fmtDate } from "../data";
import type { Detail } from "../analysis";
import {
  DeleteBtn, Empty, ErrorLine, FIELDS, Field, Panel, StatusChip, errMsg, ghostBtn, inputCls, primaryBtn,
} from "../ui";

/**
 * Central Document Control — the one controlled register every division
 * references. Each document carries a stable number across versions, a
 * category, division, container, filing status, review status with named
 * approval records, an access level, and a full audit history. Build's CDE
 * reads and writes these same rows; there are no disconnected copies.
 */

type Control = ApiResponse<typeof api, "getDocumentControl">;
type Doc = Control["documents"][number];

const sizeLabel = (n: number) =>
  n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n > 1000 ? `${Math.round(n / 1000)} KB` : `${n} B`;

const REVIEW_LABELS: Record<string, string> = {
  not_reviewed: "Not reviewed",
  in_review: "In review",
  approved: "Approved",
  changes_requested: "Changes requested",
  rejected: "Rejected",
};

const ACCESS_LABELS: Record<string, string> = {
  workspace: "Workspace",
  project_team: "Project team",
  approvers: "Approvers only",
};

const FILING_LABELS: Record<string, string> = {
  wip: "Work in progress",
  shared: "Shared",
  published: "Published",
  holding: "Holding area",
  superseded: "Superseded",
};

export function Documents({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const qc = useQueryClient();
  const control = useQuery({
    queryKey: ["document-control", p.id],
    queryFn: () => api.getDocumentControl({ projectId: p.id }),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["document-control", p.id] });
    invalidate();
  };

  const [category, setCategory] = useState(DOC_CATEGORIES[0]!);
  const [division, setDivision] = useState("studio");
  const [folder, setFolder] = useState("");
  const [description, setDescription] = useState("");
  const [accessLevel, setAccessLevel] = useState<"workspace" | "project_team" | "approvers">("workspace");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [queryText, setQueryText] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterDivision, setFilterDivision] = useState("all");
  const [filterReview, setFilterReview] = useState("all");
  const [filterFiling, setFilterFiling] = useState("live");
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [uploading, setUploading] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | null, supersedesId?: number) => {
    if (!files?.length) return;
    setError(""); setNotice("");
    for (const file of Array.from(files)) {
      if (file.size > 16 * 1024 * 1024) {
        setError(`"${file.name}" is over the 16 MB limit and wasn't uploaded.`);
        continue;
      }
      setUploading(file.name);
      try {
        const { dataBase64, mimeType } = await fileToBase64(file);
        const result = await api.uploadDocument({
          projectId: p.id, name: file.name, category, division,
          mimeType: mimeType || file.type, dataBase64,
          folder: folder.trim(), description: description.trim(), accessLevel,
          ...(supersedesId ? { supersedesId } : {}),
        });
        setNotice(
          `${result.docNumber} filed at version ${result.version}` +
          (result.status === "holding"
            ? " — in the holding area until its name follows the drawing convention."
            : supersedesId
              ? " — the previous version is superseded, never deleted."
              : "."),
        );
      } catch (e) {
        setError(errMsg(e, `Couldn't upload "${file.name}".`));
      }
      if (supersedesId) break;
    }
    setUploading("");
    if (fileRef.current) fileRef.current.value = "";
    refresh();
  };

  if (control.isPending)
    return (
      <Panel title="Central Document Control" sub="Reading the controlled register…">
        <p className="mt-4 text-sm text-[var(--dim)]" role="status">Loading documents, reviews and audit history…</p>
      </Panel>
    );
  if (control.isError || !control.data)
    return (
      <Panel title="Central Document Control" sub="The register couldn't load.">
        <ErrorLine error={errMsg(control.error, "Try again in a moment.")} />
        <button type="button" onClick={() => control.refetch()} className={`${primaryBtn} mt-3`}>Retry</button>
      </Panel>
    );

  const c = control.data;
  const q = queryText.trim().toLowerCase();
  const matches = (d: Doc) =>
    (filterCategory === "all" || d.category === filterCategory) &&
    (filterDivision === "all" || d.division === filterDivision) &&
    (filterReview === "all" || d.reviewStatus === filterReview) &&
    (filterFiling === "all" ? true
      : filterFiling === "live" ? d.status !== "superseded"
      : d.status === filterFiling) &&
    (!q || `${d.docNumber} ${d.name} ${d.category} ${d.description} ${d.uploadedBy} ${d.folder}`
      .toLowerCase().includes(q));

  /* Group versions under their controlled number; the live version leads. */
  const groups = new Map<string, Doc[]>();
  for (const d of c.documents) {
    const key = d.groupKey || `doc-${d.id}`;
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }
  const groupList = [...groups.values()]
    .map((versions) => [...versions].sort((a, b) => b.version - a.version))
    .filter((versions) => versions.some(matches))
    .sort((a, b) => (b[0]!.createdAt > a[0]!.createdAt ? 1 : -1));
  const preview = c.documents.find((d) => d.id === previewId) ?? null;
  const categories = [...new Set(c.documents.map((d) => d.category))].sort();

  return (
    <div className="space-y-3">
      <Panel title="Central Document Control"
        sub="One controlled register for all seven divisions — architectural, structural and MEP drawings, site documents, specifications, reports, BOQs, contracts, quotations, invoices, inspection records, correspondence and handover documents. Every document keeps its number across versions, its review record, and its audit history. Build's CDE files into these same rows.">
        <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-3)] sm:grid-cols-5">
          {([
            ["Live documents", String(c.stats.live)],
            ["Holding area", String(c.stats.holding)],
            ["Awaiting review", String(c.stats.awaitingReview)],
            ["Approved", String(c.stats.approved)],
            ["Storage used", sizeLabel(c.stats.bytes)],
          ] as [string, string][]).map(([k, v]) => (
            <div key={k} className="bg-[var(--surface-2)] px-3 py-2.5">
              <dt className="text-[11px] font-semibold text-[var(--dim)]">{k}</dt>
              <dd className="mt-0.5 text-lg font-bold tracking-tight text-[var(--text)]">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Category">
            <select aria-label="Document category" value={category}
              onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              {DOC_CATEGORIES.map((cat) => <option key={cat}>{cat}</option>)}
            </select>
          </Field>
          <Field label="Division">
            <select aria-label="Owning division" value={division}
              onChange={(e) => setDivision(e.target.value)} className={inputCls}>
              {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.code} {d.name}</option>)}
            </select>
          </Field>
          <Field label="Container / folder (optional)">
            <input {...FIELDS.uploadDocument.folder} aria-label="Container or folder" value={folder}
              onChange={(e) => setFolder(e.target.value)}
              placeholder="e.g. A-ARCH · S-STR · M-MEP" className={inputCls} />
          </Field>
          <Field label="Description (optional)">
            <input {...FIELDS.uploadDocument.description} aria-label="Document description" value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this document is" className={inputCls} />
          </Field>
          <Field label="Access level">
            <select aria-label="Access level" value={accessLevel}
              onChange={(e) => setAccessLevel(e.target.value as typeof accessLevel)} className={inputCls}>
              <option value="workspace">Workspace — everyone in this workspace</option>
              <option value="project_team">Project team — recorded on the register</option>
              <option value="approvers">Approvers only — file withheld from others</option>
            </select>
          </Field>
          <div className="self-end">
            <input ref={fileRef} type="file" multiple className="sr-only" id="doc-upload"
              onChange={(e) => upload(e.target.files)} />
            <label htmlFor="doc-upload"
              className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)]">
              {uploading ? `Uploading ${uploading}…` : "Upload to the register"}
            </label>
          </div>
        </div>
        <ErrorLine error={error} />
        {notice && <p className="mt-2 text-sm font-semibold text-[var(--success)]" role="status">{notice}</p>}
        <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">
          Up to 16 MB per file; workspace storage limits apply. PDFs and images preview in the app.
          A drawing whose name breaks the convention (Project-Discipline-Level-Type-Role-Number)
          waits in the holding area instead of entering the register as issued information.
          “Approvers only” withholds the file itself from accounts without the approve capability.
        </p>

        <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <input aria-label="Search documents" value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search number, name, uploader…" className={`${inputCls} lg:col-span-2`} />
          <select aria-label="Filter by category" value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)} className={inputCls}>
            <option value="all">All categories</option>
            {categories.map((cat) => <option key={cat}>{cat}</option>)}
          </select>
          <select aria-label="Filter by division" value={filterDivision}
            onChange={(e) => setFilterDivision(e.target.value)} className={inputCls}>
            <option value="all">All divisions</option>
            {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select aria-label="Filter by review status" value={filterReview}
            onChange={(e) => setFilterReview(e.target.value)} className={inputCls}>
            <option value="all">Any review status</option>
            {Object.entries(REVIEW_LABELS).map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
          <select aria-label="Filter by filing status" value={filterFiling}
            onChange={(e) => setFilterFiling(e.target.value)} className={inputCls}>
            <option value="live">Live versions</option>
            <option value="all">All versions</option>
            {Object.entries(FILING_LABELS).map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
        </div>

        {groupList.length === 0 ? (
          <Empty title={c.documents.length ? "Nothing matches those filters" : "The register is empty"}>
            {c.documents.length
              ? "Widen the filters, or search by document number."
              : "Upload the first controlled document — a survey, a drawing, a specification. It gets a permanent number, a version history, a review record and an audit trail every division can reference."}
          </Empty>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {groupList.map((versions) => (
              <DocumentGroup key={versions[0]!.groupKey || versions[0]!.id}
                versions={versions} reviews={c.reviews}
                previewId={previewId} onPreview={setPreviewId}
                onNewVersion={(files, id) => upload(files, id)}
                refresh={refresh} />
            ))}
          </ul>
        )}
      </Panel>

      {preview && preview.url && (
        <Panel title={`${preview.docNumber} · ${preview.name}`}
          sub={`Version ${preview.version} · ${preview.category} · ${FILING_LABELS[preview.status] ?? preview.status} · ${REVIEW_LABELS[preview.reviewStatus] ?? preview.reviewStatus}`}>
          <div className="mt-4">
            {preview.mimeType === "application/pdf" ? (
              <PdfViewer src={preview.url} ariaLabel={`${preview.name} preview`}
                className="max-h-[70vh] w-full overflow-auto" />
            ) : preview.mimeType.startsWith("image/") ? (
              <img decoding="async" src={preview.url} alt={preview.name} className="max-h-[70vh] w-full rounded-md object-contain" />
            ) : (
              <p className="text-sm text-[var(--dim)]">
                This file type doesn't preview in the app.{" "}
                <a href={preview.url} download={preview.name} className="font-bold text-[var(--accent-soft)] underline">
                  Download {preview.name}
                </a>
              </p>
            )}
          </div>
          <button type="button" onClick={() => setPreviewId(null)} className={`${ghostBtn} mt-3`}>
            Close preview
          </button>
        </Panel>
      )}

      <Panel title="Document audit history"
        sub="Uploads, new versions, filing changes, reviews and deletions on this project's register — who, when, and what changed.">
        {c.audit.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--dim)]">No document activity yet. The first upload starts the trail.</p>
        ) : (
          <ol className="mt-3 space-y-2">
            {c.audit.slice(0, 40).map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-[var(--border)] pb-2 last:border-0">
                <span className="font-mono text-[11px] tracking-wide text-[var(--dim)]">
                  {fmtDate(a.createdAt.slice(0, 10)).toUpperCase()}
                </span>
                <span className="text-sm font-bold">{a.action}</span>
                {a.entity && <span className="text-sm text-[var(--dim)]">{a.entity}</span>}
                <span className="text-sm text-[var(--dim)]">{a.detail}</span>
                {a.previousValue && a.newValue && (
                  <span className="text-xs text-[var(--dim)]">{a.previousValue} → {a.newValue}</span>
                )}
                <span className="ml-auto font-mono text-[11px] tracking-wide text-[var(--dim)]">
                  {a.actor.toUpperCase()}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  );
}

function DocumentGroup({ versions, reviews, previewId, onPreview, onNewVersion, refresh }: {
  versions: Doc[];
  reviews: Control["reviews"];
  previewId: number | null;
  onPreview: (id: number | null) => void;
  onNewVersion: (files: FileList | null, supersedesId: number) => void;
  refresh: () => void;
}) {
  const [showHistory, setShowHistory] = useState(false);
  const live = versions.find((v) => v.status !== "superseded") ?? versions[0]!;
  return (
    <li className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-4 py-3">
      <DocumentRow doc={live} reviews={reviews.filter((r) => r.documentId === live.id)}
        previewing={previewId === live.id} onPreview={onPreview}
        onNewVersion={onNewVersion} refresh={refresh} />
      {versions.length > 1 && (
        <>
          <button type="button" onClick={() => setShowHistory(!showHistory)}
            className="mt-2 min-h-8 font-mono text-[11px] font-bold tracking-wide text-[var(--accent-soft)]">
            {showHistory ? "HIDE" : "SHOW"} VERSION HISTORY · {versions.length} VERSIONS
          </button>
          {showHistory && (
            <ul className="mt-2 space-y-2 border-l border-[var(--border)] pl-3">
              {versions.filter((v) => v.id !== live.id).map((v) => (
                <li key={v.id}>
                  <DocumentRow doc={v} reviews={reviews.filter((r) => r.documentId === v.id)}
                    previewing={previewId === v.id} onPreview={onPreview}
                    onNewVersion={onNewVersion} refresh={refresh} historical />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </li>
  );
}

function DocumentRow({ doc, reviews, previewing, onPreview, onNewVersion, refresh, historical }: {
  doc: Doc;
  reviews: Control["reviews"];
  previewing: boolean;
  onPreview: (id: number | null) => void;
  onNewVersion: (files: FileList | null, supersedesId: number) => void;
  refresh: () => void;
  historical?: boolean;
}) {
  const [panel, setPanel] = useState<"" | "review" | "file">("");
  const [error, setError] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [reviewStatus, setReviewStatus] = useState<"in_review" | "approved" | "changes_requested" | "rejected">("in_review");
  const [reviewNotes, setReviewNotes] = useState("");
  const [name, setName] = useState(doc.name);
  const [folder, setFolder] = useState(doc.folder);
  const [category, setCategory] = useState(doc.category);
  const [division, setDivision] = useState(doc.division);
  const [description, setDescription] = useState(doc.description);
  const [accessLevel, setAccessLevel] = useState(doc.accessLevel);
  const [filing, setFiling] = useState(doc.status);

  const review = useMutation({
    mutationFn: () => api.reviewDocument({
      documentId: doc.id, status: reviewStatus,
      reviewer: reviewer.trim(), notes: reviewNotes.trim(),
    }),
    onSuccess: () => { setPanel(""); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that review.")),
  });
  const file = useMutation({
    mutationFn: () => api.setDocumentCde({
      id: doc.id, name: name.trim(), folder: folder.trim(),
      status: filing as "wip" | "shared" | "published" | "holding" | "superseded",
      category, division, description: description.trim(),
      accessLevel: accessLevel as "workspace" | "project_team" | "approvers",
    }),
    onSuccess: () => { setPanel(""); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't re-file that document.")),
  });
  const remove = useMutation({
    mutationFn: () => api.deleteDocument({ id: doc.id }),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't delete that document.")),
  });

  const reviewChip =
    doc.reviewStatus === "approved" ? "bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]"
    : doc.reviewStatus === "rejected" ? "bg-[color-mix(in_srgb,var(--danger)_16%,transparent)] text-[var(--danger-soft)]"
    : doc.reviewStatus === "changes_requested" ? "bg-[color-mix(in_srgb,var(--amber)_16%,transparent)] text-[var(--warning-text)]"
    : doc.reviewStatus === "in_review" ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-soft)]"
    : "bg-[var(--surface-3)] text-[var(--dim)]";

  return (
    <div className={historical ? "opacity-80" : ""}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 grow basis-full sm:basis-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-bold tracking-wide text-[var(--accent-soft)]">{doc.docNumber}</span>
            <span className="font-bold leading-snug">{doc.name}</span>
            <span className="rounded bg-[var(--surface-3)] px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">
              V{doc.version}
            </span>
            <span className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wide ${reviewChip}`}>
              {(REVIEW_LABELS[doc.reviewStatus] ?? doc.reviewStatus).toUpperCase()}
            </span>
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
            {doc.category} · {divisionById(doc.division).name}
            {doc.folder ? ` · ${doc.folder}` : ""} · {FILING_LABELS[doc.status] ?? doc.status}
            {" · "}{ACCESS_LABELS[doc.accessLevel] ?? doc.accessLevel}
            {" · "}{sizeLabel(doc.sizeBytes)}
            {doc.uploadedBy ? ` · uploaded by ${doc.uploadedBy}` : ""}
            {" · "}{fmtDate(doc.createdAt.slice(0, 10))}
          </p>
          {doc.description && <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">{doc.description}</p>}
          {doc.restricted && (
            <p className="mt-1 text-xs font-semibold text-[var(--warning-text)]">
              Approvers-only document — the file is withheld from your account. Ask an approver for access.
            </p>
          )}
          {reviews.length > 0 && (
            <ul className="mt-1.5 space-y-0.5">
              {reviews.slice(0, 4).map((r) => (
                <li key={r.id} className="text-xs text-[var(--dim)]">
                  <strong className="text-[var(--text)]">{REVIEW_LABELS[r.status] ?? r.status}</strong>
                  {" by "}{r.reviewer} · {fmtDate(r.createdAt.slice(0, 10))}
                  {r.notes ? ` · “${r.notes}”` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
        <StatusChip status={doc.status} title={FILING_LABELS[doc.status] ?? doc.status} />
      </div>

      <div className="mt-2.5 flex flex-wrap gap-2">
        {doc.url && (
          <>
            <button type="button" onClick={() => onPreview(previewing ? null : doc.id)}
              className="min-h-9 rounded-md border border-[var(--border)] px-3 text-xs font-bold hover:border-[var(--accent)]">
              {previewing ? "Close preview" : "Preview"}
            </button>
            <a href={doc.url} download={doc.name}
              className="inline-flex min-h-9 items-center rounded-md border border-[var(--border)] px-3 text-xs font-bold hover:border-[var(--accent)]">
              Download
            </a>
          </>
        )}
        {!historical && (
          <>
            <input type="file" className="sr-only" id={`doc-version-${doc.id}`}
              onChange={(e) => { onNewVersion(e.target.files, doc.id); e.target.value = ""; }} />
            <label htmlFor={`doc-version-${doc.id}`}
              className="inline-flex min-h-9 cursor-pointer items-center rounded-md border border-[color-mix(in_srgb,var(--accent)_50%,transparent)] px-3 text-xs font-bold text-[var(--accent-soft)] hover:border-[var(--accent)]">
              Upload new version
            </label>
          </>
        )}
        <button type="button" onClick={() => setPanel(panel === "review" ? "" : "review")}
          className="min-h-9 rounded-md border border-[var(--border)] px-3 text-xs font-bold hover:border-[var(--accent)]">
          Review / approve
        </button>
        <button type="button" onClick={() => setPanel(panel === "file" ? "" : "file")}
          className="min-h-9 rounded-md border border-[var(--border)] px-3 text-xs font-bold hover:border-[var(--accent)]">
          Re-file
        </button>
        <DeleteBtn label={`Delete ${doc.docNumber} version ${doc.version}`}
          onClick={() => remove.mutate()} />
      </div>
      <ErrorLine error={error} />

      {panel === "review" && (
        <form className="mt-3 grid gap-2 rounded-md bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] px-3.5 py-3 sm:grid-cols-[minmax(0,220px)_180px_minmax(0,1fr)_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            if (!reviewer.trim()) { setError("Name the reviewer — approvals are personal, never anonymous."); return; }
            review.mutate();
          }}>
          <Field label="Reviewer (named person)">
            <input {...FIELDS.reviewDocument.reviewer} aria-label={`Reviewer for ${doc.docNumber}`} value={reviewer}
              onChange={(e) => setReviewer(e.target.value)} placeholder="Full name" className={inputCls} />
          </Field>
          <Field label="Outcome">
            <select aria-label={`Review outcome for ${doc.docNumber}`} value={reviewStatus}
              onChange={(e) => setReviewStatus(e.target.value as typeof reviewStatus)} className={inputCls}>
              <option value="in_review">In review</option>
              <option value="approved">Approved</option>
              <option value="changes_requested">Changes requested</option>
              <option value="rejected">Rejected</option>
            </select>
          </Field>
          <Field label="Notes (optional)">
            <input {...FIELDS.reviewDocument.notes} aria-label={`Review notes for ${doc.docNumber}`} value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="What was checked, conditions…" className={inputCls} />
          </Field>
          <div className="self-end">
            <button type="submit" disabled={review.isPending} className={`${primaryBtn} min-h-11`}>
              {review.isPending ? "Recording…" : "Record review"}
            </button>
          </div>
        </form>
      )}

      {panel === "file" && (
        <form className="mt-3 grid gap-2 rounded-md bg-[color-mix(in_srgb,var(--surface)_70%,transparent)] px-3.5 py-3 sm:grid-cols-2 lg:grid-cols-3"
          onSubmit={(e) => { e.preventDefault(); file.mutate(); }}>
          <Field label="Name">
            <input {...FIELDS.setDocumentCde.name} aria-label={`Name for ${doc.docNumber}`} value={name}
              onChange={(e) => setName(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Category">
            <select aria-label={`Category for ${doc.docNumber}`} value={category}
              onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              {[...new Set([category, ...DOC_CATEGORIES])].map((cat) => <option key={cat}>{cat}</option>)}
            </select>
          </Field>
          <Field label="Division">
            <select aria-label={`Division for ${doc.docNumber}`} value={division}
              onChange={(e) => setDivision(e.target.value)} className={inputCls}>
              {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
          <Field label="Container / folder">
            <input {...FIELDS.setDocumentCde.folder} aria-label={`Container for ${doc.docNumber}`} value={folder}
              onChange={(e) => setFolder(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Filing status">
            <select aria-label={`Filing status for ${doc.docNumber}`} value={filing}
              onChange={(e) => setFiling(e.target.value as typeof filing)} className={inputCls}>
              {Object.entries(FILING_LABELS).map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </Field>
          <Field label="Access level">
            <select aria-label={`Access level for ${doc.docNumber}`} value={accessLevel}
              onChange={(e) => setAccessLevel(e.target.value as typeof accessLevel)} className={inputCls}>
              {Object.entries(ACCESS_LABELS).map(([id, label]) => (
                <option key={id} value={id}>{label}</option>
              ))}
            </select>
          </Field>
          <Field label="Description">
            <input {...FIELDS.setDocumentCde.description} aria-label={`Description for ${doc.docNumber}`} value={description}
              onChange={(e) => setDescription(e.target.value)} className={inputCls} />
          </Field>
          <div className="self-end">
            <button type="submit" disabled={file.isPending} className={`${primaryBtn} min-h-11`}>
              {file.isPending ? "Filing…" : "Save filing"}
            </button>
          </div>
          <p className="text-[13px] leading-relaxed text-[var(--dim)] sm:col-span-2 lg:col-span-3">
            Publishing needs the issue-revisions capability. Every re-file is written to the audit
            history with its previous and new filing.
          </p>
        </form>
      )}
    </div>
  );
}
