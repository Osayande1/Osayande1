import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { api } from "./api";
import { DIVISIONS, TEAM_ROLES, UNITS, daysFrom, fmtDate, money } from "./data";
import type { Detail } from "./analysis";
import {
  DeleteBtn, Empty, ErrorLine, Field, Panel, Stats, errMsg, ghostBtn, inputCls, primaryBtn,
  FIELDS,
} from "./ui";
import { OpsHeading, pill, selectCls, useOps, useOpsInvalidate, type Ops, type Rfq } from "./ops";
import { downloadFile, slugName } from "./tools";

/**
 * Connect as a working marketplace and collaboration layer, built only from
 * the owner's own firms and the prices they actually quote: quotation
 * rounds that end in a procurement order and a BOQ change proposal, tracked project
 * invitations, and discussion threads that stay with the project record.
 */
export function ConnectOps({ data, invalidate, goTab }: {
  data: Detail; invalidate: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const ops = useOps(p.id);
  const refresh = useOpsInvalidate(p.id, invalidate);
  if (ops.isPending) return <p className="mt-10 text-sm text-[var(--dim)]">Reading quotations and collaboration…</p>;
  if (!ops.data) return null;
  const o = ops.data;
  const open = o.rfqs.filter((r) => r.status === "open" || r.status === "comparing");
  return (
    <div>
      <OpsHeading code="06 CONNECT · MARKETPLACE & COLLABORATION"
        title="Price it competitively, then bring the team in"
        sub="A quotation round prices one item across your own suppliers, compares total cost, delivery and validity, and awarding it places the procurement order with a PO number, files the price in your catalogue and proposes the BOQ rate change for a named approver — the budget never moves silently. Invitations and discussion live here too." />
      <div className="mt-5">
        <Stats items={[
          ["Rounds open", String(open.length), open.length ? `${o.quotes.filter((q) => open.some((r) => r.id === q.rfqId)).length} quotes in` : "Nothing out for pricing"],
          ["Awarded", String(o.rfqs.filter((r) => r.status === "awarded").length), "Orders sit in Build procurement"],
          ["Invitations", String(o.invitations.length), o.invitations.filter((i) => i.status === "sent").length ? `${o.invitations.filter((i) => i.status === "sent").length} awaiting reply` : "Nobody waiting"],
          ["Discussions", String(o.threads.length), `${o.messages.length} messages on record`],
        ]} />
      </div>
      <div className="mt-6 space-y-6">
        <div id="connect-quotes" className="scroll-mt-3"><Quotations data={data} o={o} refresh={refresh} goTab={goTab} /></div>
        <div id="connect-invitations" className="scroll-mt-3"><Invitations data={data} o={o} refresh={refresh} /></div>
        <div id="connect-discussion" className="scroll-mt-3"><Discussions data={data} o={o} refresh={refresh} /></div>
      </div>
    </div>
  );
}

function Quotations({ data, o, refresh, goTab }: {
  data: Detail; o: Ops; refresh: () => void; goTab: (t: string) => void;
}) {
  const p = data.project!;
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(o.rfqs[0]?.id ?? null);
  return (
    <Panel title="Quotation rounds"
      sub="Suppliers come from your directory and prices from what they quote you — ARCHSPHERE invents neither. Download a round to send it out, then record each reply here."
      action={<button type="button" onClick={() => setAdding((a) => !a)} className={primaryBtn}>{adding ? "Close" : "New quotation round"}</button>}>
      <ol className="mt-4 flex flex-wrap items-center gap-1.5" aria-label="Quotation to order workflow">
        {["1 Select material / BOQ line", "2 Find suppliers", "3 Request quotations",
          "4 Compare", "5 Award", "6 Procurement order (PO)", "7 Track delivery"].map((step, i) => (
          <li key={step} className="flex items-center gap-1.5">
            <span className={`rounded-full px-2.5 py-1 font-mono text-[11px] font-bold ${
              (i === 0 && o.rfqs.length) || (i <= 3 && o.quotes.length) || (i <= 5 && o.rfqs.some((r) => r.status === "awarded"))
                ? "bg-[color-mix(in_srgb,var(--accent)_20%,transparent)] text-[var(--accent-soft)]"
                : "border border-[var(--border)] text-[var(--dim)]"}`}>{step}</span>
            {i < 6 && <span aria-hidden className="text-[var(--dim)]">→</span>}
          </li>
        ))}
      </ol>
      {adding && <RfqForm data={data} refresh={() => { setAdding(false); refresh(); }} />}
      {o.rfqs.length === 0 && !adding && (
        <Empty title="Nothing out for pricing yet">
          Open a round for the item that matters most — roofing sheets, reinforcement, sanitaryware.
          Tie it to a BOQ line and the awarded price will be proposed against the estimate for a named approver in Build.
        </Empty>
      )}
      <ul className="mt-4 space-y-3">
        {o.rfqs.map((r) => (
          <RfqCard key={r.id} r={r} data={data} o={o} refresh={refresh} goTab={goTab}
            open={openId === r.id} onToggle={() => setOpenId(openId === r.id ? null : r.id)} />
        ))}
      </ul>
      {o.rfqs.some((r) => r.status === "awarded") && (
        <p className="mt-4 text-sm text-[var(--dim)]">
          Awarded rounds are orders now.{" "}
          <button type="button" onClick={() => goTab("build")} className="font-semibold text-[var(--accent)]">Track them in Build procurement →</button>
        </p>
      )}
      <span className="sr-only">{p.name}</span>
    </Panel>
  );
}

function RfqForm({ data, refresh }: { data: Detail; refresh: () => void }) {
  const p = data.project!;
  const [item, setItem] = useState("");
  const [spec, setSpec] = useState("");
  const [qty, setQty] = useState("1");
  const [unit, setUnit] = useState("item");
  const [neededBy, setNeededBy] = useState("");
  const [boqId, setBoqId] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveRfq({
      projectId: p.id, item: item.trim(), specification: spec,
      quantity: Number(qty) || 1, unit, neededBy: neededBy || null,
      boqItemId: boqId ? Number(boqId) : null,
    }),
    onError: (e) => setError(errMsg(e, "Couldn't open the round.")),
    onSuccess: refresh,
  });
  const pickBoq = (id: string) => {
    setBoqId(id);
    const line = data.boq.find((b) => b.id === Number(id));
    if (line) { setItem(line.description); setQty(String(line.quantity)); setUnit(line.unit); }
  };
  return (
    <form className="mt-4 grid gap-3 rounded-xl border border-[var(--border)] p-4 sm:grid-cols-2"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!item.trim()) { setError("Name the item suppliers should price."); return; }
        save.mutate();
      }}>
      {data.boq.length > 0 && (
        <Field label="BOQ line it prices (optional)" className="sm:col-span-2">
          <select value={boqId} onChange={(e) => pickBoq(e.target.value)} className={selectCls}>
            <option value="">Not tied to a BOQ line</option>
            {data.boq.map((b) => (
              <option key={b.id} value={b.id}>{b.section} · {b.description} — {b.quantity} {b.unit} at {money(p.currency, b.rate)}</option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Item" className="sm:col-span-2">
        <input value={item} onChange={(e) => setItem(e.target.value)} className={inputCls} placeholder="Long-span aluminium roofing sheet, 0.55mm" {...FIELDS.saveRfq.item} />
      </Field>
      <Field label="Specification suppliers must price to" className="sm:col-span-2">
        <textarea value={spec} onChange={(e) => setSpec(e.target.value)} rows={2} className={inputCls}
          placeholder="Grade, thickness, colour, delivery to site in Edo, unloading included…" {...FIELDS.saveRfq.specification} />
      </Field>
      <Field label="Quantity"><input type="number" step="any" value={qty} onChange={(e) => setQty(e.target.value)} className={inputCls} {...FIELDS.saveRfq.quantity} /></Field>
      <Field label="Unit">
        <select value={unit} onChange={(e) => setUnit(e.target.value)} className={selectCls}>
          {UNITS.map((u) => <option key={u}>{u}</option>)}
        </select>
      </Field>
      <Field label="Needed on site by"><input type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} className={inputCls} /></Field>
      <div className="flex items-end"><button type="submit" disabled={save.isPending} className={primaryBtn}>Open the round</button></div>
      <div className="sm:col-span-2"><ErrorLine error={error} /></div>
    </form>
  );
}

function RfqCard({ r, data, o, refresh, goTab, open, onToggle }: {
  r: Rfq; data: Detail; o: Ops; refresh: () => void; goTab: (t: string) => void;
  open: boolean; onToggle: () => void;
}) {
  const p = data.project!;
  const quotes = o.quotes.filter((q) => q.rfqId === r.id);
  const line = data.boq.find((b) => b.id === r.boqItemId);
  const lowest = quotes.length ? Math.min(...quotes.map((q) => q.unitPrice)) : null;
  const awarded = quotes.find((q) => q.status === "awarded");
  const [error, setError] = useState("");
  const [updateRate, setUpdateRate] = useState(true);
  const [awardNote, setAwardNote] = useState("");
  const award = useMutation({
    mutationFn: (quoteId: number) => api.awardQuote({ quoteId, updateBoqRate: updateRate }),
    onSuccess: (r) => setAwardNote(
      `Awarded — purchase order ${r.poNumber} is in Build procurement for delivery tracking.` +
      (r.boqProposalId
        ? " The BOQ rate change is proposed in Build and needs a named approver before the budget moves."
        : "")),
    onError: (e) => setError(errMsg(e, "Couldn't award the round.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (v: { table: "rfqs" | "quotes"; id: number }) => api.deleteOpsRecord(v),
    onSettled: refresh,
  });
  const rfqText = [
    `ARCHSPHERE — Request for quotation ${r.reference}`,
    `Project: ${p.name}${p.location ? `, ${p.location}` : ""}${p.country ? `, ${p.country}` : ""}`,
    ``, `Item: ${r.item}`,
    r.specification ? `Specification: ${r.specification}` : "",
    `Quantity: ${r.quantity} ${r.unit}`,
    r.neededBy ? `Needed on site by: ${fmtDate(r.neededBy)}` : "",
    ``, `Please reply with your unit price in ${p.currency}, delivery time in days,`,
    `how long the price stays valid, and anything excluded.`,
  ].filter(Boolean).join("\n");
  const tone = r.status === "awarded" ? "ok" : r.status === "cancelled" ? "dim" : quotes.length ? "info" : "warn";
  return (
    <li className="rounded-xl border border-[var(--border)]">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <button type="button" onClick={onToggle} aria-expanded={open} className="min-w-0 flex-1 text-left">
          <span className="font-mono text-[11px] text-[var(--accent-soft)]">
            {r.reference} · {r.quantity.toLocaleString()} {r.unit.toUpperCase()}
            {r.neededBy ? ` · NEEDED ${fmtDate(r.neededBy).toUpperCase()}` : ""}
            {line ? ` · BOQ RATE ${money(p.currency, line.rate)}` : ""}
          </span>
          <span className="block font-bold tracking-tight">{r.item}</span>
          <span className="block text-sm text-[var(--dim)]">
            {awarded
              ? `Awarded to ${awarded.supplier} at ${money(p.currency, awarded.unitPrice)} per ${r.unit} — ${money(p.currency, awarded.unitPrice * r.quantity)} in total.`
              : quotes.length
                ? `${quotes.length} quote${quotes.length === 1 ? "" : "s"} in · lowest ${money(p.currency, lowest!)} per ${r.unit}${line && line.rate ? ` (${(((lowest! - line.rate) / line.rate) * 100).toFixed(0)}% against the BOQ rate)` : ""}`
                : "No quotes recorded yet."}
          </span>
        </button>
        <span className={pill(tone)}>{r.status.toUpperCase()}</span>
        <DeleteBtn label={`Delete ${r.reference}`} onClick={() => remove.mutate({ table: "rfqs", id: r.id })} />
      </div>
      {open && (
        <div className="border-t border-[var(--border)] px-4 py-4">
          {r.specification && <p className="text-sm leading-relaxed text-[var(--dim)]">{r.specification}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={ghostBtn}
              onClick={() => downloadFile(`${slugName(p.name)}-${r.reference}.txt`, rfqText)}>
              Download the RFQ to send
            </button>
            {o.directory.filter((d) => d.email).slice(0, 4).map((d) => (
              <a key={d.id} className={`${ghostBtn} inline-flex items-center`}
                href={`mailto:${d.email}?subject=${encodeURIComponent(`${r.reference} — quotation request: ${r.item}`)}&body=${encodeURIComponent(rfqText)}`}>
                Email {d.name}
              </a>
            ))}
          </div>

          {quotes.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-md border border-[var(--border)]">
              <table className="w-full min-w-[640px] border-collapse text-sm" aria-label={`Quotation comparison for ${r.item}`}>
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-2)] text-left">
                    <th className="px-3 py-2">Supplier</th>
                    <th className="px-3 py-2 text-right">Unit price</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2 text-right">Delivery</th>
                    <th className="px-3 py-2">Valid to</th>
                    <th className="px-3 py-2 text-right">Against BOQ</th>
                    <th className="px-3 py-2">Decision</th>
                  </tr>
                </thead>
                <tbody>
              {quotes.map((q) => {
                const expired = q.validUntil && q.validUntil < data.today && q.status === "received";
                return (
                  <tr key={q.id} className={`border-b border-[var(--border)] align-top ${
                    q.status === "awarded" ? "bg-[color-mix(in_srgb,var(--success)_6%,transparent)]" : ""}`}>
                    <td className="px-3 py-2.5">
                      <span className="font-bold">{q.supplier}</span>{" "}
                      {q.unitPrice === lowest && q.status !== "declined" && <span className={pill("ok")}>Lowest</span>}{" "}
                      {expired && <span className={pill("bad")}>Price expired</span>}
                      {q.notes && <span className="mt-0.5 block text-xs text-[var(--dim)]">{q.notes}</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">{money(p.currency, q.unitPrice)} / {r.unit}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold tabular-nums">{money(p.currency, q.unitPrice * r.quantity)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">{q.deliveryDays != null ? `${q.deliveryDays} days` : "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">{q.validUntil ? fmtDate(q.validUntil) : "Not stated"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono tabular-nums">
                      {line && line.rate ? `${q.unitPrice <= line.rate ? "saves" : "adds"} ${money(p.currency, Math.abs(q.unitPrice - line.rate) * r.quantity)}` : "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="flex flex-wrap items-center gap-1.5">
                      {r.status !== "awarded" && r.status !== "cancelled" ? (
                        <button type="button" disabled={award.isPending} onClick={() => award.mutate(q.id)}
                          className="min-h-9 whitespace-nowrap rounded-md bg-[var(--accent)] px-3 text-xs font-bold text-[var(--on-accent)] disabled:opacity-50">
                          Award to {q.supplier.split(" ")[0]}
                        </button>
                      ) : <span className={pill(q.status === "awarded" ? "ok" : "dim")}>{q.status.toUpperCase()}</span>}
                      <DeleteBtn label={`Delete quote from ${q.supplier}`} onClick={() => remove.mutate({ table: "quotes", id: q.id })} />
                      </span>
                    </td>
                  </tr>
                );
              })}
                </tbody>
              </table>
            </div>
          )}
          {line && r.status !== "awarded" && quotes.length > 0 && (
            <label className="mt-3 flex items-center gap-2.5 text-sm">
              <input type="checkbox" checked={updateRate} onChange={(e) => setUpdateRate(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
              On award, propose replacing the BOQ estimate ({money(p.currency, line.rate)}) with the real price — a named person approves it in Build before the budget moves
            </label>
          )}
          <ErrorLine error={error} />
          {awardNote && <p className="mt-2 text-sm font-medium text-[var(--success)]" role="status">{awardNote}</p>}
          {r.status === "awarded" && (
            <button type="button" onClick={() => goTab("build")} className="mt-3 font-mono text-xs font-bold text-[var(--accent)]">See the order in build →</button>
          )}
          {r.status !== "awarded" && r.status !== "cancelled" && <QuoteForm r={r} o={o} refresh={refresh} />}
        </div>
      )}
    </li>
  );
}

function QuoteForm({ r, o, refresh }: { r: Rfq; o: Ops; refresh: () => void }) {
  const [supplierId, setSupplierId] = useState("");
  const [supplier, setSupplier] = useState("");
  const [price, setPrice] = useState("");
  const [delivery, setDelivery] = useState("");
  const [valid, setValid] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveQuote({
      rfqId: r.id, projectId: r.projectId,
      directoryId: supplierId ? Number(supplierId) : null,
      supplier: supplier.trim(), unitPrice: Number(price),
      deliveryDays: delivery ? Number(delivery) : null,
      validUntil: valid || null, notes,
    }),
    onSuccess: () => { setSupplier(""); setSupplierId(""); setPrice(""); setDelivery(""); setValid(""); setNotes(""); setError(""); },
    onError: (e) => setError(errMsg(e, "Couldn't record the quote.")),
    onSettled: refresh,
  });
  return (
    <form className="mt-4 grid gap-3 border-t border-dashed border-[var(--border)] pt-4 sm:grid-cols-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!supplier.trim()) { setError("Who quoted this price?"); return; }
        if (!(Number(price) >= 0) || price === "") { setError("Enter the unit price they quoted."); return; }
        save.mutate();
      }}>
      <Field label="Supplier">
        {o.directory.length ? (
          <select value={supplierId} className={selectCls} onChange={(e) => {
            setSupplierId(e.target.value);
            const d = o.directory.find((x) => x.id === Number(e.target.value));
            if (d) setSupplier(d.name);
          }}>
            <option value="">Type a name instead…</option>
            {o.directory.map((d) => <option key={d.id} value={d.id}>{d.name}{d.location ? ` · ${d.location}` : ""}</option>)}
          </select>
        ) : null}
        <input aria-label="Supplier name" value={supplier} onChange={(e) => { setSupplier(e.target.value); setSupplierId(""); }}
          className={`${inputCls} mt-2`} placeholder="Supplier name" {...FIELDS.saveQuote.supplier} />
      </Field>
      <Field label={`Unit price per ${r.unit}`}>
        <input type="number" step="any" value={price} onChange={(e) => setPrice(e.target.value)} className={inputCls} {...FIELDS.saveQuote.unitPrice} />
      </Field>
      <Field label="Delivery (days)">
        <input type="number" value={delivery} {...FIELDS.saveQuote.deliveryDays} onChange={(e) => setDelivery(e.target.value)} className={inputCls} />
      </Field>
      <Field label="Price valid until"><input type="date" value={valid} onChange={(e) => setValid(e.target.value)} className={inputCls} /></Field>
      <Field label="Exclusions or conditions" className="sm:col-span-2">
        <input value={notes} {...FIELDS.saveQuote.notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} placeholder="Delivery excluded, 70% deposit…" />
      </Field>
      <div className="flex items-end"><button type="submit" disabled={save.isPending} className={ghostBtn}>Record this quote</button></div>
      <div className="sm:col-span-3"><ErrorLine error={error} /></div>
    </form>
  );
}

function Invitations({ data, o, refresh }: { data: Detail; o: Ops; refresh: () => void }) {
  const p = data.project!;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [org, setOrg] = useState("");
  const [role, setRole] = useState(TEAM_ROLES[0] ?? "Architect");
  const [division, setDivision] = useState("studio");
  const [collaboratorType, setCollaboratorType] = useState<"internal" | "external">("external");
  const [accessLevel, setAccessLevel] = useState<"viewer" | "contributor" | "approver" | "admin">("contributor");
  const [permissions, setPermissions] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [codes, setCodes] = useState<Record<number, string>>({});
  const save = useMutation({
    mutationFn: (v: Parameters<typeof api.saveInvitation>[0]) => api.saveInvitation(v),
    onSuccess: (r) => {
      if (r.inviteCode) setCodes((c) => ({ ...c, [r.id]: r.inviteCode! }));
    },
    onError: (e) => setError(errMsg(e, "Couldn't save the invitation.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOpsRecord({ table: "invitations", id }),
    onSettled: refresh,
  });
  return (
    <Panel title="Project invitations"
      sub="Internal company teamwork uses paid seats for employees and permanent members — internal invitations are refused beyond your paid seats. External project collaboration is free and limited to this project only: a client may view drawings and approve a design; a supplier may view a quotation request and submit a quotation. Marking an invitation sent generates a single-use code (shown once, expires in 14 days): the invitee signs up or signs in with the invited email and enters the code on their dashboard to claim this project at the access level you choose — viewer (read-only), contributor (work on the record), approver (comment and decide), or admin (run the project, short of billing and deletion). Registering the email alone never opens the project. They never receive your other projects or workspace. Delivery note: ARCHSPHERE has no in-app email yet — generate the code, then the Email button opens your mail app with the invitation and code written.">
      <form className="mt-4 grid gap-3 sm:grid-cols-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!name.trim()) { setError("Who are you inviting?"); return; }
          save.mutate({ projectId: p.id, name: name.trim(), email, organisation: org, role, division, message, status: "draft", collaboratorType, permissions, accessLevel },
            { onSuccess: () => { setName(""); setEmail(""); setOrg(""); setMessage(""); setPermissions(""); setError(""); } });
        }}>
        <Field label="Name"><input value={name} {...FIELDS.saveInvitation.name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
        <Field label="Email"><input type="email" value={email} {...FIELDS.saveInvitation.email} onChange={(e) => setEmail(e.target.value)} className={inputCls} /></Field>
        <Field label="Firm or organisation"><input value={org} {...FIELDS.saveInvitation.organisation} onChange={(e) => setOrg(e.target.value)} className={inputCls} /></Field>
        <Field label="Role">
          <select value={role} onChange={(e) => setRole(e.target.value)} className={selectCls}>
            {TEAM_ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="Works mainly in">
          <select value={division} onChange={(e) => setDivision(e.target.value)} className={selectCls}>
            {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.code} {d.name}</option>)}
          </select>
        </Field>
        <Field label="Collaboration type">
          <select aria-label="Collaboration type" value={collaboratorType}
            onChange={(e) => setCollaboratorType(e.target.value as typeof collaboratorType)} className={selectCls}>
            <option value="external">External — free, project-scoped</option>
            <option value="internal">Internal — paid seat</option>
          </select>
        </Field>
        <Field label="Access level (enforced on the server)">
          <select aria-label="Access level" value={accessLevel}
            onChange={(e) => setAccessLevel(e.target.value as typeof accessLevel)} className={selectCls}>
            <option value="viewer">Viewer — read-only</option>
            <option value="contributor">Contributor — work on the record</option>
            <option value="approver">Approver — comment and decide</option>
            <option value="admin">Admin — run the project</option>
          </select>
        </Field>
        <Field label="Permissions">
          <input value={permissions} {...FIELDS.saveInvitation.permissions} onChange={(e) => setPermissions(e.target.value)} className={inputCls}
            placeholder={collaboratorType === "external" ? "e.g. view drawings, approve design" : "e.g. project lead, edit BOQ"} />
        </Field>
        <div className="flex items-end"><button type="submit" disabled={save.isPending} className={primaryBtn}>Stage the invitation</button></div>
        <Field label="What you're asking them to do" className="sm:col-span-3">
          <textarea value={message} {...FIELDS.saveInvitation.message} onChange={(e) => setMessage(e.target.value)} rows={2} className={inputCls}
            placeholder="Structural design and site supervision for the frame, starting with the foundation…" />
        </Field>
        <div className="sm:col-span-3"><ErrorLine error={error} /></div>
      </form>

      {o.invitations.length === 0 ? (
        <Empty title="Nobody invited yet">Stage the architect, engineers, quantity surveyor and contractor. You'll see exactly who's replied and who needs a nudge.</Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {o.invitations.map((i) => {
            const body = [
              `Hello ${i.name.split(" ")[0]},`, ``,
              `I'd like to bring you onto ${p.name}${p.location ? ` in ${p.location}` : ""} as ${i.role}.`,
              i.message, ``,
              `The project record lives in ARCHSPHERE — site, model, engineering, costs and programme in one place. Your access is ${i.collaboratorType === "internal" ? "as an internal team member" : "limited to this project only"} at ${i.accessLevel} level${i.permissions ? `, with permissions: ${i.permissions}` : ""}.`,
              ``, `To open it, sign up (or sign in) in ARCHSPHERE with this email address — ${i.email} — then enter this invitation code on your dashboard (Have an invitation code?): ${codes[i.id] ?? "(ask me to generate a fresh code)"}. The code is single-use and expires in 14 days. Please reply to confirm, and tell me what you need from me first.`,
            ].filter((x) => x !== undefined).join("\n");
            return (
              <li key={i.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-[180px] flex-1">
                    <p className="font-bold tracking-tight">{i.name}{i.organisation ? <span className="font-normal text-[var(--dim)]"> · {i.organisation}</span> : null}</p>
                    <p className="text-sm text-[var(--dim)]">
                      {i.role} · {i.collaboratorType === "internal" ? "Internal · paid seat" : "External · free, project-scoped"} · access {i.accessLevel}
                      {i.accessStatus === "active" ? " · account linked — they can sign in and open this project"
                        : i.accessStatus === "pending" ? " · access pending — opens when they enter the invitation code sent to this email"
                        : i.accessStatus === "revoked" ? " · access revoked"
                        : " · no access granted yet (draft)"}
                      {i.permissions ? ` · ${i.permissions}` : ""}
                      {" · "}{DIVISIONS.find((d) => d.id === i.division)?.name ?? i.division}
                      {i.email ? ` · ${i.email}` : " · no email recorded"}
                      {i.sentDate ? ` · sent ${fmtDate(i.sentDate)}${i.status === "sent" ? ` (${Math.max(0, daysFrom(i.sentDate, data.today))} days ago)` : ""}` : ""}
                    </p>
                    {i.message && <p className="mt-1 text-sm text-[var(--dim)]">{i.message}</p>}
                  </div>
                  <span className={pill(i.status === "accepted" ? "ok" : i.status === "sent" ? "warn" : i.status === "declined" || i.status === "revoked" ? "dim" : "info")}>
                    {i.status.toUpperCase()}
                  </span>
                  <DeleteBtn label={`Delete invitation for ${i.name}`} onClick={() => remove.mutate(i.id)} />
                </div>
                {codes[i.id] && (
                  <p className="mt-2 rounded-md border border-[color-mix(in_srgb,var(--accent)_55%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-3 py-2 text-sm" role="status">
                    Invitation code for {i.name}: <span className="font-mono font-bold">{codes[i.id]}</span>
                    {" "}— send it to {i.email} (the Email button includes it). Shown once; generating a new code replaces it.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {i.email && i.status !== "revoked" && i.status !== "declined" && i.accessStatus !== "active" && (
                    <button type="button" disabled={save.isPending}
                      onClick={() => save.mutate({ ...i, status: "sent" })}
                      className="min-h-10 rounded-full border border-[color-mix(in_srgb,var(--accent)_60%,transparent)] px-3.5 text-xs font-bold text-[var(--accent-soft)]">
                      {codes[i.id] ? "Generate a new code" : "Mark sent & generate code"}
                    </button>
                  )}
                  {i.email && i.status !== "accepted" && (
                    <a className={`${ghostBtn} inline-flex items-center`}
                      href={`mailto:${i.email}?subject=${encodeURIComponent(`${p.name} — invitation to join the project team`)}&body=${encodeURIComponent(body)}`}
                      onClick={() => { if (i.status === "draft") save.mutate({ ...i, status: "sent" }); }}>
                      {i.status === "sent" ? "Send a reminder via your mail app" : "Email via your mail app"}
                    </a>
                  )}
                  {(["sent", "accepted", "declined", "revoked"] as const)
                    .filter((s) => s !== i.status)
                    .map((s) => (
                      <button key={s} type="button" disabled={save.isPending}
                        onClick={() => save.mutate({ ...i, status: s })}
                        className="min-h-10 rounded-full border border-[var(--border)] px-3.5 text-xs font-semibold">
                        Mark {s}
                      </button>
                    ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function Discussions({ data, o, refresh }: { data: Detail; o: Ops; refresh: () => void }) {
  const p = data.project!;
  const [openId, setOpenId] = useState<number | null>(o.threads[0]?.id ?? null);
  const [title, setTitle] = useState("");
  const [division, setDivision] = useState("connect");
  const [participants, setParticipants] = useState("");
  const [body, setBody] = useState("");
  const [author, setAuthor] = useState("Workspace owner");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const post = useMutation({
    mutationFn: (v: Parameters<typeof api.postMessage>[0]) => api.postMessage(v),
    onError: (e) => setError(errMsg(e, "Couldn't post that.")),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteOpsRecord({ table: "threads", id }),
    onSettled: refresh,
  });
  const people = [...new Set(["Workspace owner", ...data.team.map((t) => t.name)])];
  return (
    <Panel title="Project discussion"
      sub="Decisions and the reasoning behind them, kept against the division they belong to. Until team sign-in lands you record the conversation here — including what someone said on a call — so the project doesn't depend on anybody's memory.">
      <form className="mt-4 grid gap-3 sm:grid-cols-3"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!title.trim() || !body.trim()) { setError("A discussion needs a title and a first message."); return; }
          post.mutate({ projectId: p.id, title: title.trim(), division, participants, author, body: body.trim() },
            { onSuccess: (r) => { setOpenId(r.threadId); setTitle(""); setBody(""); setParticipants(""); setError(""); } });
        }}>
        <Field label="Subject" className="sm:col-span-2">
          <input value={title} {...FIELDS.postMessage.title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="Foundation depth after the soil result" />
        </Field>
        <Field label="Division">
          <select value={division} onChange={(e) => setDivision(e.target.value)} className={selectCls}>
            {DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.code} {d.name}</option>)}
          </select>
        </Field>
        <Field label="Participants"><input value={participants} {...FIELDS.postMessage.participants} onChange={(e) => setParticipants(e.target.value)} className={inputCls} placeholder="Structural engineer, QS" /></Field>
        <Field label="First message" className="sm:col-span-2">
          <textarea value={body} {...FIELDS.postMessage.body} onChange={(e) => setBody(e.target.value)} rows={2} className={inputCls} />
        </Field>
        <div className="flex items-end"><button type="submit" disabled={post.isPending} className={primaryBtn}>Start discussion</button></div>
        <div className="sm:col-span-3"><ErrorLine error={error} /></div>
      </form>

      {o.threads.length === 0 ? (
        <Empty title="No discussions yet">The first one is usually the decision everyone's arguing about. Write it down while it's fresh.</Empty>
      ) : (
        <ul className="mt-4 space-y-2">
          {o.threads.map((t) => {
            const msgs = o.messages.filter((m) => m.threadId === t.id);
            const open = openId === t.id;
            return (
              <li key={t.id} className="rounded-xl border border-[var(--border)]">
                <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <button type="button" onClick={() => setOpenId(open ? null : t.id)} aria-expanded={open} className="min-w-0 flex-1 text-left">
                    <span className="font-mono text-[11px] text-[var(--accent)]">
                      {(DIVISIONS.find((d) => d.id === t.division)?.name ?? t.division).toUpperCase()} · {msgs.length} MESSAGE{msgs.length === 1 ? "" : "S"}
                      {t.participants ? ` · ${t.participants.toUpperCase()}` : ""}
                    </span>
                    <span className="block font-bold tracking-tight">{t.title}</span>
                    {!open && msgs.at(-1) && <span className="line-clamp-1 block text-sm text-[var(--dim)]">{msgs.at(-1)!.author}: {msgs.at(-1)!.body}</span>}
                  </button>
                  <DeleteBtn label={`Delete discussion ${t.title}`} onClick={() => remove.mutate(t.id)} />
                </div>
                {open && (
                  <div className="border-t border-[var(--border)] px-4 py-4">
                    <ol className="space-y-3">
                      {msgs.map((m) => (
                        <li key={m.id} className={`max-w-[92%] rounded-xl px-4 py-3 ${m.author === "Workspace owner" ? "ml-auto bg-[color-mix(in_srgb,var(--accent)_15%,transparent)]" : "bg-[var(--bg)]"}`}>
                          <p className="font-mono text-[11px] font-bold tracking-wide text-[var(--dim)]">
                            {m.author.toUpperCase()} · {new Date(m.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{m.body}</p>
                        </li>
                      ))}
                    </ol>
                    <form className="mt-4 flex flex-wrap gap-2"
                      onSubmit={(e: FormEvent) => {
                        e.preventDefault();
                        if (!reply.trim()) { setError("Write the reply first."); return; }
                        post.mutate({ projectId: p.id, threadId: t.id, author, body: reply.trim() },
                          { onSuccess: () => setReply("") });
                      }}>
                      <select aria-label="Speaking as" value={author} onChange={(e) => setAuthor(e.target.value)}
                        className="min-h-11 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
                        {people.map((x) => <option key={x}>{x}</option>)}
                      </select>
                      <input aria-label={`Reply in ${t.title}`} value={reply} {...FIELDS.postMessage.body} onChange={(e) => setReply(e.target.value)}
                        className={`${inputCls} min-w-[200px] flex-1`} placeholder="Reply, or record what they said…" />
                      <button type="submit" disabled={post.isPending} className={primaryBtn}>Post</button>
                    </form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
