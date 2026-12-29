/**
 * Global Phase 6 — Building Lifecycle Intelligence.
 *
 * Two panels in Twin, one in Studio, all reading the one record:
 *  1. Building Passport (Twin) — the secure digital record of the
 *     completed building: identity, location, handover, owner and
 *     manager; documents filed under its eleven sections, each
 *     labelled "uploaded, not verified" until a named verifier
 *     records verification with evidence; access grants that open
 *     only the sections listed, never ownership records except to
 *     the owner. The Passport draws on the project record — model,
 *     drawings, BOQ, procurement, approvals, change proposals,
 *     Twin assets and maintenance — and stays valuable after
 *     construction finishes.
 *  2. Building Performance Intelligence (Twin) — the feedback loop
 *     Design → Construction → Occupancy → Performance → Lessons →
 *     Better Future Designs. Design expectations, recorded readings
 *     (manual, or a named sensor where one recorded them — never a
 *     live feed), the design-vs-actual comparison as a prompt to
 *     investigate, and lessons recorded from real occupied
 *     buildings. Nothing here is a certified result or a prediction.
 *  3. Lessons from occupied buildings (Studio) — the same lessons,
 *     in front of the designer, so a future design can learn from
 *     them; they also surface in the Director's priorities.
 *
 * No flagship list is published here — Fatai has not decided five or
 * seven. No supplier, price, person or project information is shown
 * unless recorded.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";
import { fmtDate, money } from "./data";
import { Empty, ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, labelCls, primaryBtn } from "./ui";

export type Lifecycle = ApiResponse<typeof api, "getLifecycle">;
export type StudioLessons = ApiResponse<typeof api, "getStudioLessons">;
type PassportDoc = Lifecycle["documents"][number];
type Grant = Lifecycle["grants"][number];
type Lesson = Lifecycle["lessons"][number];

export function useLifecycle(projectId: number | null) {
  return useQuery({
    queryKey: ["lifecycle", projectId],
    queryFn: () => api.getLifecycle({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

export function useStudioLessons(projectId: number | null) {
  return useQuery({
    queryKey: ["studio-lessons", projectId],
    queryFn: () => api.getStudioLessons({ projectId: projectId! }),
    enabled: projectId != null,
  });
}

function useLifecycleRefresh(projectId: number, invalidate?: () => void) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ["lifecycle", projectId] });
    qc.invalidateQueries({ queryKey: ["studio-lessons", projectId] });
    qc.invalidateQueries({ queryKey: ["director-full", projectId] });
    qc.invalidateQueries({ queryKey: ["shared-intelligence", projectId] });
    qc.invalidateQueries({ queryKey: ["system", projectId] });
    invalidate?.();
  };
}

const today = () => new Date().toISOString().slice(0, 10);
/* Server timestamps are full ISO instants; fmtDate takes a calendar
   date, so take the date part first (a date-only value is unchanged). */
const fmtDay = (d: string | null | undefined) => fmtDate(d ? d.slice(0, 10) : d);

const PASSPORT_SECTIONS: { id: string; label: string }[] = [
  { id: "identity", label: "Building identity & location" },
  { id: "drawings", label: "Approved & as-built drawings" },
  { id: "specifications", label: "Specifications" },
  { id: "materials", label: "Material records" },
  { id: "assets", label: "Equipment & asset register" },
  { id: "inspections", label: "Inspection history" },
  { id: "maintenance", label: "Maintenance records" },
  { id: "warranty", label: "Warranty information" },
  { id: "renovations", label: "Renovation history" },
  { id: "permits", label: "Permits & certificates" },
  { id: "ownership", label: "Ownership & management records" },
];

const PERFORMANCE_KINDS: { id: string; label: string; unit: string }[] = [
  { id: "indoor_temperature", label: "Indoor temperature", unit: "°C" },
  { id: "humidity", label: "Humidity", unit: "%" },
  { id: "energy", label: "Energy", unit: "kWh" },
  { id: "water", label: "Water", unit: "litres" },
  { id: "equipment", label: "Equipment performance", unit: "%" },
  { id: "indoor_condition", label: "Indoor conditions", unit: "score" },
];

const GRANT_ROLES: { id: string; label: string }[] = [
  { id: "facilities_manager", label: "Facilities manager — operates the property" },
  { id: "buyer", label: "Future buyer — reviews permitted information" },
  { id: "inspector", label: "Authorised inspector — reviews permitted information" },
  { id: "owner", label: "Owner" },
];

const LESSON_STATUS: Record<Lesson["status"], string> = {
  recorded: "Recorded — not yet applied",
  applied: "Applied to a future design",
  dismissed: "Dismissed",
};

function StatusChip({ status }: { status: string }) {
  const cls = status === "operating" || status === "verified" || status === "applied"
    ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"
    : status === "handed_over" || status === "recorded"
      ? "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"
      : "bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--accent-soft)]";
  return <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${cls}`}>{status.replace(/_/g, " ").toUpperCase()}</span>;
}

export function BuildingPassportPanel({ projectId, invalidate }: {
  projectId: number; invalidate: () => void;
}) {
  const life = useLifecycle(projectId);
  const refresh = useLifecycleRefresh(projectId, invalidate);
  const [editing, setEditing] = useState(false);
  return (
    <Panel id="building-passport" title="Building Passport"
      sub="The secure digital record of this building, carried from construction into operation. It draws on the project record — model, drawings, BOQ, procurement, approvals, change proposals, Twin assets and maintenance — and it stays valuable after the building is finished. Personal, ownership and commercially sensitive records stay closed unless the owner opens them.">
      {life.isPending && <p className="mt-3 text-sm text-[var(--dim)]">Loading the Passport…</p>}
      {life.isError && <ErrorLine error={errMsg(life.error, "Couldn't load the Passport.")} />}
      {life.data && <PassportBody data={life.data} editing={editing} setEditing={setEditing} refresh={refresh} />}
    </Panel>
  );
}

function PassportBody({ data, editing, setEditing, refresh }: {
  data: Lifecycle; editing: boolean; setEditing: (v: boolean) => void; refresh: () => void;
}) {
  const p = data.passport;
  const [createError, setCreateError] = useState("");
  const create = useMutation({
    mutationFn: (args: Parameters<typeof api.createBuildingPassport>[0]) => api.createBuildingPassport(args),
    onSuccess: () => { setCreateError(""); refresh(); },
    onError: (e) => setCreateError(errMsg(e, "Couldn't create the Passport.")),
  });
  if (!p) {
    return (
      <div className="mt-3">
        <Empty title="No Building Passport yet">
          This project has not handed a building over yet, so there is no Passport to show — nothing is invented here.
          Create one when the building is ready for handover, and it will carry the project record into operation.
        </Empty>
        <PassportCreateForm projectName={data.projectName} projectLocation={data.projectLocation}
          onSubmit={(args) => create.mutate({ projectId: data.projectId, ...args })}
          pending={create.isPending} error={createError} />
        <RecordSummary summary={data.recordSummary} currency={data.currency} />
      </div>
    );
  }
  return (
    <div className="mt-3 space-y-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold">{p.buildingName}</p>
          <p className="text-sm text-[var(--dim)]">
            {[p.address, p.city, p.country].filter(Boolean).join(", ") || "Location not recorded"}
            {p.handoverDate ? ` · handed over ${fmtDay(p.handoverDate)}` : " · handover date not recorded"}
          </p>
          <p className="mt-1 text-sm text-[var(--dim)]">
            {p.ownerName ? `Owner: ${p.ownerName}` : "Owner not recorded"}
            {p.managerName ? ` · Facilities manager: ${p.managerName}` : ""}
            {p.ownerContact ? ` · Owner contact on record (shown only to the workspace)` : ""}
          </p>
          {p.notes && <p className="mt-1 text-sm">{p.notes}</p>}
          <p className="mt-1 font-mono text-[11px] text-[var(--dim)]">CREATED BY {p.createdBy || "—"} · {fmtDay(p.createdAt)}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <StatusChip status={p.status} />
          <button type="button" onClick={() => setEditing(!editing)} className={ghostBtn}>
            {editing ? "Close editor" : "Edit Passport"}
          </button>
        </div>
      </div>
      {editing && <PassportEditForm passport={p} refresh={refresh} onDone={() => setEditing(false)} />}
      <PassportDocuments data={data} refresh={refresh} />
      <PassportAccess data={data} refresh={refresh} />
      <RecordSummary summary={data.recordSummary} currency={data.currency} />
    </div>
  );
}

function PassportCreateForm({ projectName, projectLocation, onSubmit, pending, error }: {
  projectName: string; projectLocation: string;
  onSubmit: (args: {
    buildingName: string; address: string; city: string; country: string;
    handoverDate: string | null; status: "in_construction" | "handed_over" | "operating";
    ownerName: string; ownerContact: string; managerName: string; notes: string; createdBy: string;
  }) => void; pending: boolean; error: string;
}) {
  const [buildingName, setBuildingName] = useState(projectName);
  const [address, setAddress] = useState(projectLocation);
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [handoverDate, setHandoverDate] = useState("");
  const [status, setStatus] = useState<"in_construction" | "handed_over" | "operating">("in_construction");
  const [ownerName, setOwnerName] = useState("");
  const [ownerContact, setOwnerContact] = useState("");
  const [managerName, setManagerName] = useState("");
  const [notes, setNotes] = useState("");
  const [createdBy, setCreatedBy] = useState("");
  const [localError, setLocalError] = useState("");
  return (
    <form className="mt-4 rounded-xl border border-[var(--border)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!buildingName.trim()) { setLocalError("Name the building as the Passport will call it."); return; }
      if (!createdBy.trim()) { setLocalError("Who is creating this Passport? Name the person."); return; }
      setLocalError("");
      onSubmit({
        buildingName: buildingName.trim(), address: address.trim(), city: city.trim(),
        country: country.trim(), handoverDate: handoverDate || null, status,
        ownerName: ownerName.trim(), ownerContact: ownerContact.trim(),
        managerName: managerName.trim(), notes: notes.trim(), createdBy: createdBy.trim(),
      });
    }}>
      <p className="text-sm font-semibold">Create the Building Passport</p>
      <p className="mt-1 text-sm text-[var(--dim)]">The name and location are filled in from the project — change them only if the building's own record says otherwise.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Field label="Building name"><input value={buildingName} onChange={(e) => setBuildingName(e.target.value)} className={inputCls} {...FIELDS.createBuildingPassport.buildingName} /></Field>
        <Field label="Address"><input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} placeholder="Street and number" {...FIELDS.createBuildingPassport.address} /></Field>
        <Field label="City / town"><input value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} {...FIELDS.createBuildingPassport.city} /></Field>
        <Field label="Country"><input value={country} onChange={(e) => setCountry(e.target.value)} className={inputCls} {...FIELDS.createBuildingPassport.country} /></Field>
        <Field label="Handover date"><input type="date" value={handoverDate} onChange={(e) => setHandoverDate(e.target.value)} className={inputCls} {...FIELDS.createBuildingPassport.handoverDate} /></Field>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={inputCls}>
            <option value="in_construction">In construction</option>
            <option value="handed_over">Handed over</option>
            <option value="operating">Operating</option>
          </select>
        </Field>
        <Field label="Owner (name)"><input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={inputCls} {...FIELDS.createBuildingPassport.ownerName} /></Field>
        <Field label="Owner contact (kept closed unless the owner opens it)"><input value={ownerContact} onChange={(e) => setOwnerContact(e.target.value)} className={inputCls} placeholder="Phone or email" {...FIELDS.createBuildingPassport.ownerContact} /></Field>
        <Field label="Facilities manager (name)"><input value={managerName} onChange={(e) => setManagerName(e.target.value)} className={inputCls} {...FIELDS.createBuildingPassport.managerName} /></Field>
        <Field label="Created by (your name)"><input value={createdBy} onChange={(e) => setCreatedBy(e.target.value)} className={inputCls} {...FIELDS.createBuildingPassport.createdBy} /></Field>
        <Field label="Notes" className="sm:col-span-2"><input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} placeholder="Anything the Passport should carry from the start" {...FIELDS.createBuildingPassport.notes} /></Field>
      </div>
      <ErrorLine error={localError || error} />
      <button type="submit" disabled={pending} className={`${primaryBtn} mt-2`}>{pending ? "Creating…" : "Create Building Passport"}</button>
    </form>
  );
}

function PassportEditForm({ passport, refresh, onDone }: {
  passport: NonNullable<Lifecycle["passport"]>; refresh: () => void; onDone: () => void;
}) {
  const [buildingName, setBuildingName] = useState(passport.buildingName);
  const [address, setAddress] = useState(passport.address);
  const [city, setCity] = useState(passport.city);
  const [country, setCountry] = useState(passport.country);
  const [handoverDate, setHandoverDate] = useState(passport.handoverDate ?? "");
  const [status, setStatus] = useState(passport.status);
  const [ownerName, setOwnerName] = useState(passport.ownerName);
  const [ownerContact, setOwnerContact] = useState(passport.ownerContact);
  const [managerName, setManagerName] = useState(passport.managerName);
  const [notes, setNotes] = useState(passport.notes);
  const [updatedBy, setUpdatedBy] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.updateBuildingPassport({
      id: passport.id, buildingName: buildingName.trim(), address: address.trim(),
      city: city.trim(), country: country.trim(), handoverDate: handoverDate || null,
      status, ownerName: ownerName.trim(), ownerContact: ownerContact.trim(),
      managerName: managerName.trim(), notes: notes.trim(), updatedBy: updatedBy.trim(),
    }),
    onSuccess: () => { setError(""); refresh(); onDone(); },
    onError: (e) => setError(errMsg(e, "Couldn't update the Passport.")),
  });
  return (
    <form className="rounded-xl border border-[var(--border)] p-4" onSubmit={(e) => {
      e.preventDefault();
      if (!buildingName.trim()) { setError("Name the building."); return; }
      if (!updatedBy.trim()) { setError("Who is updating this Passport? Name the person."); return; }
      save.mutate();
    }}>
      <p className="text-sm font-semibold">Edit the Passport</p>
      <p className="mt-1 text-sm text-[var(--dim)]">Changes are written to the audit trail — approved information is never changed silently.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <Field label="Building name"><input value={buildingName} onChange={(e) => setBuildingName(e.target.value)} className={inputCls} {...FIELDS.updateBuildingPassport.buildingName} /></Field>
        <Field label="Address"><input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} {...FIELDS.updateBuildingPassport.address} /></Field>
        <Field label="City / town"><input value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} {...FIELDS.updateBuildingPassport.city} /></Field>
        <Field label="Country"><input value={country} onChange={(e) => setCountry(e.target.value)} className={inputCls} {...FIELDS.updateBuildingPassport.country} /></Field>
        <Field label="Handover date"><input type="date" value={handoverDate} onChange={(e) => setHandoverDate(e.target.value)} className={inputCls} {...FIELDS.updateBuildingPassport.handoverDate} /></Field>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className={inputCls}>
            <option value="in_construction">In construction</option>
            <option value="handed_over">Handed over</option>
            <option value="operating">Operating</option>
          </select>
        </Field>
        <Field label="Owner (name)"><input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className={inputCls} {...FIELDS.updateBuildingPassport.ownerName} /></Field>
        <Field label="Owner contact"><input value={ownerContact} onChange={(e) => setOwnerContact(e.target.value)} className={inputCls} {...FIELDS.updateBuildingPassport.ownerContact} /></Field>
        <Field label="Facilities manager (name)"><input value={managerName} onChange={(e) => setManagerName(e.target.value)} className={inputCls} {...FIELDS.updateBuildingPassport.managerName} /></Field>
        <Field label="Updated by (your name)"><input value={updatedBy} onChange={(e) => setUpdatedBy(e.target.value)} className={inputCls} {...FIELDS.updateBuildingPassport.updatedBy} /></Field>
        <Field label="Notes" className="sm:col-span-2"><input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} {...FIELDS.updateBuildingPassport.notes} /></Field>
      </div>
      <ErrorLine error={error} />
      <button type="submit" disabled={save.isPending} className={`${primaryBtn} mt-2`}>{save.isPending ? "Saving…" : "Save Passport"}</button>
    </form>
  );
}

function PassportDocuments({ data, refresh }: { data: Lifecycle; refresh: () => void }) {
  const passport = data.passport!;
  const [documentId, setDocumentId] = useState("");
  const [section, setSection] = useState("drawings");
  const [error, setError] = useState("");
  const add = useMutation({
    mutationFn: () => api.addPassportDocument({
      passportId: passport.id, documentId: Number(documentId), section: section as "drawings",
    }),
    onSuccess: () => { setError(""); setDocumentId(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't file that document.")),
  });
  return (
    <div>
      <p className="text-sm font-semibold">Documents in the Passport</p>
      <p className="mt-1 text-sm text-[var(--dim)]">
        Every document here starts as <strong>uploaded, not verified</strong>. It is never shown as a verified certificate until a named verifier
        records what they checked. {data.documents.length === 0 && "Nothing filed yet — file the project's real documents below."}
      </p>
      {data.documents.length > 0 && (
        <ul className="mt-3 divide-y divide-[var(--border)]">
          {data.documents.map((d) => <PassportDocumentRow key={d.id} doc={d} refresh={refresh} />)}
        </ul>
      )}
      {data.availableDocuments.length > 0 && (
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => {
          e.preventDefault();
          if (!documentId) { setError("Pick a document to file."); return; }
          add.mutate();
        }}>
          <Field label="File a project document">
            <select value={documentId} onChange={(e) => setDocumentId(e.target.value)} className={`${inputCls} min-w-52`}>
              <option value="">Choose a document…</option>
              {data.availableDocuments.map((d) => (
                <option key={d.id} value={d.id}>{d.name} — {d.category} ({d.status})</option>
              ))}
            </select>
          </Field>
          <Field label="Under section">
            <select value={section} onChange={(e) => setSection(e.target.value)} className={inputCls}>
              {PASSPORT_SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </Field>
          <button type="submit" disabled={add.isPending} className={primaryBtn}>{add.isPending ? "Filing…" : "File in Passport"}</button>
        </form>
      )}
      {data.availableDocuments.length === 0 && data.documents.length === 0 && (
        <p className="mt-2 text-sm text-[var(--dim)]">No project documents exist yet to file — documents are added in the Documents division.</p>
      )}
      <ErrorLine error={error} />
    </div>
  );
}

function PassportDocumentRow({ doc, refresh }: { doc: PassportDoc; refresh: () => void }) {
  const [open, setOpen] = useState(false);
  const [verifiedBy, setVerifiedBy] = useState("");
  const [evidence, setEvidence] = useState("");
  const [error, setError] = useState("");
  const verify = useMutation({
    mutationFn: () => api.verifyPassportDocument({
      id: doc.id, verifiedBy: verifiedBy.trim(), evidence: evidence.trim(),
    }),
    onSuccess: () => { setError(""); setOpen(false); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't record that verification.")),
  });
  const verified = doc.verificationStatus === "verified";
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="font-semibold">{doc.documentName}</span>
          <span className="block text-xs text-[var(--dim)]">{doc.sectionLabel}{doc.documentCategory ? ` · ${doc.documentCategory}` : ""} · filed {fmtDay(doc.createdAt)}</span>
        </span>
        {verified ? (
          <span className="rounded-full bg-[color-mix(in_srgb,var(--success)_15%,transparent)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--success)]">
            VERIFIED BY {doc.verifiedBy.toUpperCase()}
          </span>
        ) : (
          <>
            <span className="rounded-full bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--warning-text)]">UPLOADED — NOT VERIFIED</span>
            <button type="button" onClick={() => setOpen(!open)} className={ghostBtn}>{open ? "Close" : "Record verification"}</button>
          </>
        )}
      </div>
      {verified && doc.verificationEvidence && (
        <p className="mt-1 text-sm text-[var(--dim)]">Verified {doc.verifiedAt ? fmtDay(doc.verifiedAt) : ""} — {doc.verificationEvidence}</p>
      )}
      {open && !verified && (
        <form className="mt-3 grid gap-2 rounded-lg bg-[var(--bg)] p-3 sm:grid-cols-[200px_minmax(0,1fr)_auto]" onSubmit={(e) => {
          e.preventDefault();
          if (!verifiedBy.trim()) { setError("Who verified this document? Name the verifier."); return; }
          if (!evidence.trim()) { setError("Say what was checked — the evidence for this verification."); return; }
          verify.mutate();
        }}>
          <Field label="Verified by (name)"><input value={verifiedBy} onChange={(e) => setVerifiedBy(e.target.value)} className={inputCls} placeholder="Name of the verifier" {...FIELDS.verifyPassportDocument.verifiedBy} /></Field>
          <Field label="What was checked (evidence)"><input value={evidence} onChange={(e) => setEvidence(e.target.value)} className={inputCls} placeholder="e.g. Checked the original permit at the planning office, 28 Dec 2026" {...FIELDS.verifyPassportDocument.evidence} /></Field>
          <button type="submit" disabled={verify.isPending} className={`${primaryBtn} self-end`}>{verify.isPending ? "Recording…" : "Record as verified"}</button>
          <ErrorLine error={error} />
        </form>
      )}
    </li>
  );
}

function PassportAccess({ data, refresh }: { data: Lifecycle; refresh: () => void }) {
  const passport = data.passport!;
  const [personName, setPersonName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("facilities_manager");
  const [sections, setSections] = useState<Set<string>>(new Set(["drawings", "assets", "maintenance"]));
  const [expiresAt, setExpiresAt] = useState("");
  const [grantedBy, setGrantedBy] = useState("");
  const [error, setError] = useState("");
  const grant = useMutation({
    mutationFn: () => api.grantPassportAccess({
      passportId: passport.id, personName: personName.trim(), email: email.trim(),
      role: role as "facilities_manager", permittedSections: [...sections],
      grantedBy: grantedBy.trim(), expiresAt: expiresAt || null,
    }),
    onSuccess: () => {
      setError(""); setPersonName(""); setEmail(""); setExpiresAt(""); setGrantedBy("");
      setSections(new Set(["drawings", "assets", "maintenance"])); refresh();
    },
    onError: (e) => setError(errMsg(e, "Couldn't grant that access.")),
  });
  const revoke = useMutation({
    mutationFn: (g: Grant) => api.revokePassportAccess({ id: g.id, revokedBy: grantedBy.trim() || "Owner" }),
    onSuccess: () => { setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't revoke that access.")),
  });
  const toggleSection = (id: string) => setSections((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return (
    <div>
      <p className="text-sm font-semibold">Who may see the Passport</p>
      <p className="mt-1 text-sm text-[var(--dim)]">
        The owner gives a named person access to the sections listed — an authorised facilities manager to operate the property,
        a future buyer or authorised inspector to review permitted information. Ownership and management records are never opened
        except to someone recorded as the owner. A revoked grant stays on the record, so who had access and when is never erased.
      </p>
      {data.grants.length > 0 ? (
        <ul className="mt-3 divide-y divide-[var(--border)]">
          {data.grants.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{g.personName}</span>
                <span className="text-[var(--dim)]"> · {GRANT_ROLES.find((r) => r.id === g.role)?.label.split(" — ")[0] ?? g.role}</span>
                <span className="block text-xs text-[var(--dim)]">
                  May see: {g.permittedSections.map((s) => PASSPORT_SECTIONS.find((x) => x.id === s)?.label ?? s).join(", ")}
                  {" · "}granted by {g.grantedBy} {fmtDay(g.grantedAt)}
                  {g.expiresAt ? ` · until ${fmtDay(g.expiresAt)}` : ""}
                  {g.status === "revoked" ? ` · revoked by ${g.revokedBy}${g.revokedAt ? ` ${fmtDay(g.revokedAt)}` : ""}` : ""}
                </span>
              </span>
              {g.status === "active"
                ? <button type="button" onClick={() => revoke.mutate(g)} disabled={revoke.isPending} className={ghostBtn}>Revoke access</button>
                : <span className="rounded-full bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--danger)]">REVOKED</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-[var(--dim)]">Nobody has been given access yet — only the workspace can see the Passport.</p>
      )}
      <form className="mt-3 rounded-xl border border-[var(--border)] p-4" onSubmit={(e) => {
        e.preventDefault();
        if (!personName.trim()) { setError("Name the person being given access."); return; }
        if (!grantedBy.trim()) { setError("Who is granting this access? Name the person."); return; }
        if (sections.size === 0) { setError("List at least one section this person may see."); return; }
        grant.mutate();
      }}>
        <p className="text-sm font-semibold">Grant access to the Passport</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <Field label="Person's name"><input value={personName} onChange={(e) => setPersonName(e.target.value)} className={inputCls} {...FIELDS.grantPassportAccess.personName} /></Field>
          <Field label="Email (optional)"><input value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} {...FIELDS.grantPassportAccess.email} /></Field>
          <Field label="Role">
            <select value={role} onChange={(e) => setRole(e.target.value)} className={inputCls}>
              {GRANT_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </Field>
          <Field label="Access until (optional)"><input type="date" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className={inputCls} {...FIELDS.grantPassportAccess.expiresAt} /></Field>
          <Field label="Granted by (your name)" className="sm:col-span-2"><input value={grantedBy} onChange={(e) => setGrantedBy(e.target.value)} className={inputCls} {...FIELDS.grantPassportAccess.grantedBy} /></Field>
        </div>
        <fieldset className="mt-3">
          <legend className={labelCls}>Sections this person may see</legend>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {PASSPORT_SECTIONS.map((s) => (
              <button key={s.id} type="button" aria-pressed={sections.has(s.id)} onClick={() => toggleSection(s.id)}
                className={`min-h-9 rounded-md border px-3 text-xs font-bold ${sections.has(s.id)
                  ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent-soft)]"
                  : "border-[var(--border)] text-[var(--dim)]"}`}>
                {s.label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-[var(--dim)]">Ownership &amp; management records can only be opened to someone recorded as the owner.</p>
        </fieldset>
        <ErrorLine error={error} />
        <button type="submit" disabled={grant.isPending} className={`${primaryBtn} mt-2`}>{grant.isPending ? "Granting…" : "Grant access"}</button>
      </form>
    </div>
  );
}

function RecordSummary({ summary, currency }: { summary: Lifecycle["recordSummary"]; currency: string }) {
  const cells: { label: string; value: string }[] = [
    { label: "Spaces modelled", value: String(summary.spacesModelled) },
    { label: "Model elements", value: String(summary.modelElements) },
    { label: "Drawings (revisions)", value: String(summary.drawings) },
    { label: "BOQ lines", value: `${summary.boqLines} · ${money(currency, summary.boqTotal)} priced` },
    { label: "Procurement chains", value: String(summary.procurementChains) },
    { label: "Approvals", value: `${summary.approvals} (${summary.approvalsPending} pending)` },
    { label: "Change proposals", value: `${summary.changeProposals} (${summary.changeProposalsPending} pending)` },
    { label: "Twin assets", value: String(summary.assets) },
    { label: "Maintenance records", value: String(summary.maintenanceRecords) },
    { label: "Meter readings", value: String(summary.meterReadings) },
    { label: "Handover items", value: `${summary.handoverItemsReceived} of ${summary.handoverItems} received` },
  ];
  return (
    <div>
      <p className="text-sm font-semibold">What the Passport draws on — the project record</p>
      <p className="mt-1 text-sm text-[var(--dim)]">Counts only, from the record as it stands. Nothing here is invented, and a count of zero means the record is empty, not that the work is done.</p>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {cells.map((c) => (
          <div key={c.label} className="rounded-lg border border-[var(--border)] px-3 py-2">
            <dt className="text-xs text-[var(--dim)]">{c.label}</dt>
            <dd className="font-mono text-sm font-bold">{c.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function PerformancePanel({ projectId, invalidate }: {
  projectId: number; invalidate: () => void;
}) {
  const life = useLifecycle(projectId);
  const refresh = useLifecycleRefresh(projectId, invalidate);
  return (
    <Panel id="building-performance" title="Building performance — Design → Construction → Occupancy → Performance → Lessons → Better Future Designs"
      sub="What this building actually does once people live or work in it, compared with what the design expected — so the next design learns from it. Performance data is recorded only lawfully, securely and with consent. Readings are recorded samples (a manual reading, or a named sensor where one recorded it) — there is no live sensor feed here, and nothing in this panel is a certified performance result or a prediction.">
      {life.isPending && <p className="mt-3 text-sm text-[var(--dim)]">Loading performance…</p>}
      {life.isError && <ErrorLine error={errMsg(life.error, "Couldn't load performance.")} />}
      {life.data && <PerformanceBody data={life.data} refresh={refresh} />}
    </Panel>
  );
}

function PerformanceBody({ data, refresh }: { data: Lifecycle; refresh: () => void }) {
  return (
    <div className="mt-3 space-y-6">
      <div>
        <p className="text-sm font-semibold">Design expectations — what the building was meant to do</p>
        <p className="mt-1 text-sm text-[var(--dim)]">
          One measurable expectation per row, with the basis it came from (design document, calculation, manufacturer figure).
          A reading is only ever compared with an expectation of the same kind and unit.
          {data.expectations.length === 0 && " No expectations recorded yet — record the first one below."}
        </p>
        {data.expectations.length > 0 && (
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {data.expectations.map((e) => (
              <li key={e.id} className="py-2.5 text-sm">
                <span className="font-semibold">{e.metric}</span>
                <span className="text-[var(--dim)]"> — expected {e.expectedValue.toLocaleString("en-US")} {e.unit}</span>
                <span className="block text-xs text-[var(--dim)]">
                  {PERFORMANCE_KINDS.find((k) => k.id === e.kind)?.label ?? e.kind}
                  {e.basis ? ` · basis: ${e.basis}` : ""} · recorded by {e.recordedBy || "—"} · {fmtDay(e.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <ExpectationForm projectId={data.projectId} refresh={refresh} />
      </div>

      <div>
        <p className="text-sm font-semibold">Design vs actual — the recorded comparison</p>
        <p className="mt-1 text-sm text-[var(--dim)]">{data.comparisonNote}</p>
        {data.comparisons.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--dim)]">No expectations yet, so there is nothing to compare — record an expectation first.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {data.comparisons.map((c) => (
              <li key={c.expectationId} className="rounded-lg border border-[var(--border)] px-3 py-2.5 text-sm">
                <p className="font-semibold">{c.metric}</p>
                <p className="mt-0.5">{c.reading}</p>
                <p className="mt-0.5 font-mono text-[11px] text-[var(--dim)]">
                  {c.readingCount > 0
                    ? `${c.readingCount} READING${c.readingCount === 1 ? "" : "S"} · AVG ${c.average?.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${c.unit} · LOW ${c.minimum?.toLocaleString("en-US", { maximumFractionDigits: 2 })} · HIGH ${c.maximum?.toLocaleString("en-US", { maximumFractionDigits: 2 })} · LATEST ${c.latestDate ? fmtDay(c.latestDate) : "—"}`
                    : "NO READINGS YET"}
                  {c.basis ? ` · BASIS: ${c.basis.toUpperCase()}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <p className="text-sm font-semibold">Recorded readings</p>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Indoor temperatures, energy, water, equipment performance, maintenance frequency and indoor conditions — as recorded,
          with the source named. {data.readings.length === 0 && "No readings recorded yet."}
        </p>
        {data.readings.length > 0 && (
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {data.readings.slice(0, 15).map((rd) => (
              <li key={rd.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-sm">
                <span className="font-mono text-xs text-[var(--dim)]">{fmtDay(rd.date).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="font-semibold">{rd.kindLabel} — {rd.value.toLocaleString("en-US")} {rd.unit}</span>
                  <span className="text-[var(--dim)]"> · {rd.source} · recorded by {rd.recordedBy || "—"}</span>
                  {rd.notes ? <span className="block text-xs text-[var(--dim)]">{rd.notes}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        )}
        {data.readings.length > 15 && <p className="mt-2 text-xs text-[var(--dim)]">Showing the latest 15 of {data.readings.length} readings.</p>}
        <ReadingForm projectId={data.projectId} refresh={refresh} />
      </div>

      <div>
        <p className="text-sm font-semibold">Lessons learned — from this occupied building</p>
        <p className="mt-1 text-sm text-[var(--dim)]">
          A lesson is a recorded lesson for future designs, never a prediction. It surfaces in the Director&apos;s priorities and in Studio
          until a named person applies it to a future design or dismisses it with a reason.
          {data.lessons.length === 0 && " No lessons recorded yet."}
        </p>
        {data.lessons.length > 0 && (
          <ul className="mt-3 space-y-3">
            {data.lessons.map((l) => <LessonRow key={l.id} lesson={l} refresh={refresh} />)}
          </ul>
        )}
        <LessonForm projectId={data.projectId} refresh={refresh} />
      </div>
    </div>
  );
}

function ExpectationForm({ projectId, refresh }: { projectId: number; refresh: () => void }) {
  const [kind, setKind] = useState("energy");
  const [metric, setMetric] = useState("");
  const [expectedValue, setExpectedValue] = useState("");
  const [unit, setUnit] = useState("kWh");
  const [basis, setBasis] = useState("");
  const [recordedBy, setRecordedBy] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.recordDesignExpectation({
      projectId, kind: kind as "energy", metric: metric.trim(),
      expectedValue: Number(expectedValue), unit: unit.trim(), basis: basis.trim(),
      recordedBy: recordedBy.trim(),
    }),
    onSuccess: () => {
      setError(""); setMetric(""); setExpectedValue(""); setBasis(""); setRecordedBy(""); refresh();
    },
    onError: (e) => setError(errMsg(e, "Couldn't record that expectation.")),
  });
  return (
    <form className="mt-3 grid gap-2 rounded-xl border border-[var(--border)] p-4 sm:grid-cols-[180px_minmax(0,1fr)_140px_100px]" onSubmit={(e) => {
      e.preventDefault();
      if (!metric.trim()) { setError("Name what is expected — e.g. Annual energy use."); return; }
      if (expectedValue === "" || Number.isNaN(Number(expectedValue))) { setError("Give the expected value as a number."); return; }
      if (!unit.trim()) { setError("Give the unit — kWh, litres, °C, %."); return; }
      if (!recordedBy.trim()) { setError("Who recorded this expectation? Name the person."); return; }
      save.mutate();
    }}>
      <Field label="Kind">
        <select value={kind} onChange={(e) => {
          setKind(e.target.value);
          const found = PERFORMANCE_KINDS.find((k) => k.id === e.target.value);
          if (found) setUnit(found.unit);
        }} className={inputCls}>
          {PERFORMANCE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
      </Field>
      <Field label="What is expected"><input value={metric} onChange={(e) => setMetric(e.target.value)} className={inputCls} placeholder="e.g. Annual energy use" {...FIELDS.recordDesignExpectation.metric} /></Field>
      <Field label="Expected value"><input inputMode="decimal" step="any" value={expectedValue} onChange={(e) => setExpectedValue(e.target.value)} className={inputCls} {...FIELDS.recordDesignExpectation.expectedValue} /></Field>
      <Field label="Unit"><input value={unit} onChange={(e) => setUnit(e.target.value)} className={inputCls} {...FIELDS.recordDesignExpectation.unit} /></Field>
      <Field label="Basis (where the expectation came from)" className="sm:col-span-2"><input value={basis} onChange={(e) => setBasis(e.target.value)} className={inputCls} placeholder="e.g. Energy calculation in the design report" {...FIELDS.recordDesignExpectation.basis} /></Field>
      <Field label="Recorded by (your name)"><input value={recordedBy} onChange={(e) => setRecordedBy(e.target.value)} className={inputCls} {...FIELDS.recordDesignExpectation.recordedBy} /></Field>
      <button type="submit" disabled={save.isPending} className={`${primaryBtn} self-end`}>{save.isPending ? "Recording…" : "Record expectation"}</button>
      <ErrorLine error={error} />
    </form>
  );
}

function ReadingForm({ projectId, refresh }: { projectId: number; refresh: () => void }) {
  const [kind, setKind] = useState("indoor_temperature");
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState("°C");
  const [date, setDate] = useState(today());
  const [source, setSource] = useState("Manual reading");
  const [recordedBy, setRecordedBy] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.recordPerformanceReading({
      projectId, kind: kind as "indoor_temperature", value: Number(value),
      unit: unit.trim(), date, source: source.trim() || "Manual reading",
      recordedBy: recordedBy.trim(), notes: notes.trim(),
    }),
    onSuccess: () => {
      setError(""); setValue(""); setNotes(""); setRecordedBy(""); refresh();
    },
    onError: (e) => setError(errMsg(e, "Couldn't record that reading.")),
  });
  return (
    <form className="mt-3 grid gap-2 rounded-xl border border-[var(--border)] p-4 sm:grid-cols-[180px_140px_100px_150px]" onSubmit={(e) => {
      e.preventDefault();
      if (value === "" || Number.isNaN(Number(value))) { setError("Give the reading as a number."); return; }
      if (!unit.trim()) { setError("Give the unit — kWh, litres, °C, %."); return; }
      if (!date) { setError("Pick the date of the reading."); return; }
      if (!recordedBy.trim()) { setError("Who took this reading? Name the person."); return; }
      save.mutate();
    }}>
      <Field label="Kind">
        <select value={kind} onChange={(e) => {
          setKind(e.target.value);
          const found = PERFORMANCE_KINDS.find((k) => k.id === e.target.value);
          if (found) setUnit(found.unit);
        }} className={inputCls}>
          {PERFORMANCE_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
        </select>
      </Field>
      <Field label="Reading"><input inputMode="decimal" step="any" value={value} onChange={(e) => setValue(e.target.value)} className={inputCls} {...FIELDS.recordPerformanceReading.value} /></Field>
      <Field label="Unit"><input value={unit} onChange={(e) => setUnit(e.target.value)} className={inputCls} {...FIELDS.recordPerformanceReading.unit} /></Field>
      <Field label="Date"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} {...FIELDS.recordPerformanceReading.date} /></Field>
      <Field label="Source (sensor / meter name, or Manual reading)" className="sm:col-span-2"><input value={source} onChange={(e) => setSource(e.target.value)} className={inputCls} placeholder="Manual reading" {...FIELDS.recordPerformanceReading.source} /></Field>
      <Field label="Recorded by (your name)"><input value={recordedBy} onChange={(e) => setRecordedBy(e.target.value)} className={inputCls} {...FIELDS.recordPerformanceReading.recordedBy} /></Field>
      <Field label="Notes"><input value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} placeholder="e.g. Living room, afternoon" {...FIELDS.recordPerformanceReading.notes} /></Field>
      <button type="submit" disabled={save.isPending} className={`${primaryBtn} self-end`}>{save.isPending ? "Recording…" : "Record reading"}</button>
      <ErrorLine error={error} />
    </form>
  );
}

function LessonRow({ lesson, refresh }: { lesson: Lesson; refresh: () => void }) {
  const [open, setOpen] = useState(false);
  const [resolution, setResolution] = useState<"applied" | "dismissed">("applied");
  const [resolvedBy, setResolvedBy] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const resolve = useMutation({
    mutationFn: () => api.resolvePerformanceLesson({
      id: lesson.id, resolution, resolvedBy: resolvedBy.trim(), note: note.trim(),
    }),
    onSuccess: () => { setError(""); setOpen(false); refresh(); },
    onError: (e) => setError(errMsg(e, "Couldn't decide that lesson.")),
  });
  return (
    <li className="rounded-lg border border-[var(--border)] px-3 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 font-semibold">{lesson.title}</span>
        <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${
          lesson.status === "applied"
            ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"
            : lesson.status === "dismissed"
              ? "bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-[var(--danger)]"
              : "bg-[color-mix(in_srgb,var(--amber)_15%,transparent)] text-[var(--warning-text)]"
        }`}>{LESSON_STATUS[lesson.status].toUpperCase()}</span>
        {lesson.status === "recorded" && (
          <button type="button" onClick={() => setOpen(!open)} className={ghostBtn}>{open ? "Close" : "Apply or dismiss"}</button>
        )}
      </div>
      {lesson.detail && <p className="mt-1">{lesson.detail}</p>}
      <p className="mt-1 text-xs text-[var(--dim)]">
        {lesson.evidence ? `Evidence: ${lesson.evidence} · ` : ""}
        Recorded by {lesson.recordedBy || "—"} · {fmtDay(lesson.createdAt)}
        {lesson.status !== "recorded" ? ` · decided by ${lesson.resolvedBy}${lesson.resolvedAt ? ` ${fmtDay(lesson.resolvedAt)}` : ""} — ${lesson.resolutionNote}` : ""}
      </p>
      {open && lesson.status === "recorded" && (
        <form className="mt-3 grid gap-2 rounded-lg bg-[var(--bg)] p-3 sm:grid-cols-[160px_180px_minmax(0,1fr)_auto]" onSubmit={(e) => {
          e.preventDefault();
          if (!resolvedBy.trim()) { setError("Who is deciding this lesson? Name the person."); return; }
          if (!note.trim()) { setError("Say how the lesson will be used — or why it is dismissed."); return; }
          resolve.mutate();
        }}>
          <Field label="Decision">
            <select value={resolution} onChange={(e) => setResolution(e.target.value as typeof resolution)} className={inputCls}>
              <option value="applied">Applied to a future design</option>
              <option value="dismissed">Dismissed</option>
            </select>
          </Field>
          <Field label="Decided by (name)"><input value={resolvedBy} onChange={(e) => setResolvedBy(e.target.value)} className={inputCls} {...FIELDS.resolvePerformanceLesson.resolvedBy} /></Field>
          <Field label={resolution === "applied" ? "How will it be used?" : "Why is it dismissed?"}><input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder={resolution === "applied" ? "e.g. Cross-ventilation sized up in the next house" : "e.g. One-off fault, not a design issue"} {...FIELDS.resolvePerformanceLesson.note} /></Field>
          <button type="submit" disabled={resolve.isPending} className={`${primaryBtn} self-end`}>{resolve.isPending ? "Recording…" : "Record decision"}</button>
          <ErrorLine error={error} />
        </form>
      )}
    </li>
  );
}

function LessonForm({ projectId, refresh }: { projectId: number; refresh: () => void }) {
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [evidence, setEvidence] = useState("");
  const [recordedBy, setRecordedBy] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.recordPerformanceLesson({
      projectId, title: title.trim(), detail: detail.trim(),
      evidence: evidence.trim(), recordedBy: recordedBy.trim(),
    }),
    onSuccess: () => {
      setError(""); setTitle(""); setDetail(""); setEvidence(""); setRecordedBy(""); refresh();
    },
    onError: (e) => setError(errMsg(e, "Couldn't record that lesson.")),
  });
  return (
    <form className="mt-3 grid gap-2 rounded-xl border border-[var(--border)] p-4 sm:grid-cols-2" onSubmit={(e) => {
      e.preventDefault();
      if (!title.trim()) { setError("Name the lesson in one line."); return; }
      if (!recordedBy.trim()) { setError("Who recorded this lesson? Name the person."); return; }
      save.mutate();
    }}>
      <Field label="Lesson (one line)"><input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="e.g. West-facing rooms run hot in the afternoon" {...FIELDS.recordPerformanceLesson.title} /></Field>
      <Field label="Recorded by (your name)"><input value={recordedBy} onChange={(e) => setRecordedBy(e.target.value)} className={inputCls} {...FIELDS.recordPerformanceLesson.recordedBy} /></Field>
      <Field label="What happened (detail)" className="sm:col-span-2"><input value={detail} onChange={(e) => setDetail(e.target.value)} className={inputCls} placeholder="What the readings and the occupants showed" {...FIELDS.recordPerformanceLesson.detail} /></Field>
      <Field label="Evidence (which readings or comparison)" className="sm:col-span-2"><input value={evidence} onChange={(e) => setEvidence(e.target.value)} className={inputCls} placeholder="e.g. 12 indoor-temperature readings, Jan–Mar 2027, averaging 29.1 °C against a 25 °C expectation" {...FIELDS.recordPerformanceLesson.evidence} /></Field>
      <ErrorLine error={error} />
      <button type="submit" disabled={save.isPending} className={`${primaryBtn} mt-1 self-start`}>{save.isPending ? "Recording…" : "Record lesson"}</button>
    </form>
  );
}

export function StudioLessonsPanel({ projectId, goTab }: {
  projectId: number; goTab?: (t: string) => void;
}) {
  const q = useStudioLessons(projectId);
  const open = q.data?.lessons.filter((l) => l.status === "recorded") ?? [];
  const decided = q.data?.lessons.filter((l) => l.status !== "recorded") ?? [];
  return (
    <Panel id="studio-lessons" title="Lessons from occupied buildings"
      sub="What real buildings taught us — recorded from actual readings, not guessed. A lesson stays here, and in the Director's priorities, until a named person applies it to a future design or dismisses it with a reason. Design the next building with these in front of you.">
      {q.isPending && <p className="mt-3 text-sm text-[var(--dim)]">Loading lessons…</p>}
      {q.isError && <ErrorLine error={errMsg(q.error, "Couldn't load the lessons.")} />}
      {q.data && q.data.lessons.length === 0 && (
        <Empty title="No lessons recorded yet">
          No occupied building has taught us anything on record yet. When a building is handed over and its performance is recorded in Twin,
          the lessons land here — for this project and for every future design.
        </Empty>
      )}
      {q.data && q.data.lessons.length > 0 && (
        <div className="mt-3 space-y-3">
          {open.length > 0 && (
            <div>
              <p className="text-sm font-semibold">Still to decide ({open.length})</p>
              <ul className="mt-2 space-y-2">
                {open.map((l) => (
                  <li key={l.id} className="rounded-lg border border-[var(--border)] px-3 py-2.5 text-sm">
                    <p className="font-semibold">{l.title}</p>
                    {l.detail && <p className="mt-0.5">{l.detail}</p>}
                    <p className="mt-0.5 text-xs text-[var(--dim)]">
                      {l.ownProject ? "From this building" : `From ${l.projectName}`} · {l.evidence ? `evidence: ${l.evidence} · ` : ""}recorded by {l.recordedBy || "—"}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {decided.length > 0 && (
            <div>
              <p className="text-sm font-semibold">Decided ({decided.length})</p>
              <ul className="mt-2 space-y-2">
                {decided.map((l) => (
                  <li key={l.id} className="rounded-lg border border-[var(--border)] px-3 py-2.5 text-sm">
                    <p className="font-semibold">{l.title} <span className="font-normal text-[var(--dim)]">— {LESSON_STATUS[l.status].toLowerCase()}</span></p>
                    {l.resolutionNote && <p className="mt-0.5">{l.resolutionNote}</p>}
                    <p className="mt-0.5 text-xs text-[var(--dim)]">{l.ownProject ? "From this building" : `From ${l.projectName}`}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {goTab && (
            <button type="button" onClick={() => goTab("twin")} className={ghostBtn}>
              Record or decide a lesson in Twin →
            </button>
          )}
        </div>
      )}
    </Panel>
  );
}
