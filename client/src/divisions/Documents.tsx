import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { PdfViewer } from "@hatch/space-sdk/pdf";
import { api } from "../api";
import { DIVISIONS, DOC_CATEGORIES, divisionById } from "../data";
import type { Detail } from "../analysis";
import { DeleteBtn, Empty, ErrorLine, Field, Panel, StatusChip, errMsg, inputCls } from "../ui";

const sizeLabel = (n: number) =>
  n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n > 1000 ? `${Math.round(n / 1000)} KB` : `${n} B`;

export function Documents({ data, invalidate }: { data: Detail; invalidate: () => void }) {
  const p = data.project!;
  const [category, setCategory] = useState(DOC_CATEGORIES[1]!);
  const [division, setDivision] = useState("studio");
  const [error, setError] = useState("");
  const [queryText, setQueryText] = useState("");
  const [filter, setFilter] = useState("all");
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [uploading, setUploading] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const remove = useMutation({ mutationFn: (id: number) => api.deleteDocument({ id }), onSettled: invalidate });

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError("");
    for (const file of Array.from(files)) {
      if (file.size > 16 * 1024 * 1024) {
        setError(`"${file.name}" is over the 16 MB limit and wasn't uploaded.`);
        continue;
      }
      setUploading(file.name);
      try {
        const { dataBase64, mimeType } = await fileToBase64(file);
        await api.uploadDocument({
          projectId: p.id, name: file.name, category, division,
          mimeType: mimeType || file.type, dataBase64,
        });
      } catch (e) {
        setError(errMsg(e, `Couldn't upload "${file.name}".`));
      }
    }
    setUploading("");
    if (fileRef.current) fileRef.current.value = "";
    invalidate();
  };

  const visible = data.documents.filter((d) =>
    (filter === "all" || d.category === filter) &&
    `${d.name} ${d.category}`.toLowerCase().includes(queryText.toLowerCase()));
  const categories = [...new Set(data.documents.map((d) => d.category))];
  const preview = data.documents.find((d) => d.id === previewId) ?? null;

  return (
    <Panel title="Document register"
      sub="Surveys, drawings, approvals, contracts and site photos — the real files, stored with the project. One status language everywhere: draft, in review, approved, superseded.">
      <div className="mt-5 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <Field label="Category">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
            {DOC_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Division">
          <select value={division} onChange={(e) => setDivision(e.target.value)} className={inputCls}>
            {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.code} {d.name}</option>)}
          </select>
        </Field>
        <div className="self-end">
          <input ref={fileRef} type="file" multiple className="sr-only" id="doc-upload"
            onChange={(e) => upload(e.target.files)} />
          <label htmlFor="doc-upload"
            className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--on-accent)]">
            {uploading ? `Uploading ${uploading}…` : "Upload files"}
          </label>
        </div>
      </div>
      <ErrorLine error={error} />
      <p className="mt-2 text-xs text-[var(--dim)]">Up to 16 MB per file. PDFs and images preview in the app; everything else downloads.</p>

      {data.documents.length === 0 ? (
        <Empty title="No documents yet">
          The survey plan and title documents are usually first, then drawings as design develops.
          Approvals belong here too — the day somebody asks for the permit, it'll be one tap away.
        </Empty>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap gap-2">
            <input aria-label="Search documents" value={queryText} onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search documents…" className={`${inputCls} min-w-44 flex-1`} />
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter documents">
              {["all", ...categories].map((c) => (
                <button key={c} type="button" aria-pressed={filter === c} onClick={() => setFilter(c)}
                  className={`min-h-9 rounded-full px-3.5 text-xs font-bold ${filter === c ? "bg-[var(--ink)] text-white dark:bg-[#2fb6d9] dark:text-[#06222e]" : "border border-[var(--border)] text-[var(--dim)]"}`}>
                  {c === "all" ? `All ${data.documents.length}` : c}
                </button>
              ))}
            </div>
          </div>
          <ul className="mt-4 divide-y divide-[var(--border)]">
            {visible.map((d) => {
              const canPreview = d.mimeType === "application/pdf" || d.mimeType.startsWith("image/");
              return (
                <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--ink)] font-mono text-[10px] font-bold text-[#2fb6d9]" aria-hidden>
                    {d.mimeType === "application/pdf" ? "PDF" : d.mimeType.startsWith("image/") ? "IMG" : (d.name.split(".").pop() ?? "FILE").slice(0, 4).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{d.name}</span>
                    <span className="font-mono text-[11px] text-[var(--dim)]">
                      {d.category.toUpperCase()} · {divisionById(d.division).name.toUpperCase()} · V{d.version} · {sizeLabel(d.sizeBytes)} ·{" "}
                      {new Date(d.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }).toUpperCase()}
                    </span>
                  </span>
                  <StatusChip status={d.status} />
                  {canPreview && (
                    <button type="button" onClick={() => setPreviewId(previewId === d.id ? null : d.id)}
                      className="min-h-10 rounded-lg border border-[var(--accent)] px-3.5 text-xs font-bold text-[var(--accent)]">
                      {previewId === d.id ? "Close" : "Preview"}
                    </button>
                  )}
                  <a href={d.url} download={d.name} target="_blank" rel="noreferrer"
                    className="inline-flex min-h-10 items-center rounded-lg border border-[var(--border)] px-3.5 text-xs font-bold">
                    Download
                  </a>
                  <DeleteBtn label={`Delete document ${d.name}`} onClick={() => { remove.mutate(d.id); if (previewId === d.id) setPreviewId(null); }} />
                </li>
              );
            })}
          </ul>
          {visible.length === 0 && <p className="mt-3 text-sm text-[var(--dim)]">No documents match that.</p>}
          {preview && (
            <div className="mt-5 overflow-hidden rounded-xl border border-[var(--border)]">
              <p className="bg-[var(--bg)] px-4 py-2.5 font-mono text-xs font-bold">{preview.name}</p>
              {preview.mimeType === "application/pdf" ? (
                <PdfViewer src={preview.url} ariaLabel={preview.name} className="max-h-[70vh] w-full overflow-auto" />
              ) : (
                <img src={preview.url} alt={preview.name} className="max-h-[70vh] w-full object-contain bg-[var(--bg)]" />
              )}
            </div>
          )}
        </>
      )}
    </Panel>
  );
}
