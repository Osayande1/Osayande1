/**
 * Marketplace messaging & calling (Fatai, 2026-12-28).
 *
 * One shared Message / Call control, used identically everywhere a
 * supplier appears: the Connect directory card, the marketplace product
 * row, and the supplier-message inbox. Same two buttons, same rules,
 * on every screen — not a different design per screen.
 *
 * - Message: in-app chat saved to the supplier record. Every message is
 *   typed by a real person; nothing is invented.
 * - Call: tap-to-call on the buyer's phone (a tel: link). There is no
 *   in-app voice calling, and nothing here claims there is.
 * - A supplier who hides their number never has it shown: Call becomes
 *   "Request a call back", and the buyer's number goes only to that
 *   supplier's record for that one request.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { ErrorLine, FIELDS, Field, Panel, errMsg, ghostBtn, inputCls, primaryBtn } from "./ui";

/** The contact fields every supplier surface needs — a subset of the Connect entry. */
export type SupplierContact = {
  id: number;
  name: string;
  contact: string;
  /** True when a number is on record, even when it is hidden and
      `contact` itself is redacted server-side. */
  hasContact?: boolean;
  email: string;
  phoneVisibility: "show" | "hide";
  contactPreference: "message_or_call" | "message_only" | "call_only";
};

const telHref = (contact: string) => `tel:${contact.replace(/[^\d+]/g, "")}`;

function ContactNote({ entry }: { entry: SupplierContact }) {
  if (entry.contactPreference === "message_only")
    return <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">This supplier prefers messages — they do not take calls through ARCHSPHERE.</p>;
  if (entry.contactPreference === "call_only")
    return <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">This supplier prefers calls — message them only if they change this setting.</p>;
  if (entry.phoneVisibility === "hide" && entry.hasContact)
    return <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">Number hidden by the supplier. Your number is shared only with them, for your call-back request.</p>;
  return null;
}

/**
 * Message + Call for one supplier, optionally about one product.
 * `onThreadOpened` lets a parent (the inbox) scroll to the thread.
 */
export function SupplierContactButtons({ entry, productId, productName }: {
  entry: SupplierContact;
  productId?: number | null;
  productName?: string;
}) {
  const [threadOpen, setThreadOpen] = useState(false);
  const [callbackOpen, setCallbackOpen] = useState(false);
  const canMessage = entry.contactPreference !== "call_only";
  const canCall = entry.contactPreference !== "message_only";
  /* A phone number is digits (with +, spaces, brackets, dashes) —
     placeholder text like "Test record — no contact details" is not
     a number and must never render as a dead "Call …" button. */
  const contactDigits = entry.contact.replace(/\D/g, "");
  const visiblePhone = /^\+?[\d\s()-]+$/.test(entry.contact.trim()) && contactDigits.length >= 7;
  const hasPhone = entry.phoneVisibility === "hide"
    ? (entry.hasContact ?? contactDigits.length >= 7)
    : visiblePhone;

  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!canMessage}
          onClick={() => { setThreadOpen((v) => !v); setCallbackOpen(false); }}
          className="min-h-11 flex-1 rounded-lg bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50 sm:flex-none"
        >
          {threadOpen ? "Close chat" : "Message"}
        </button>
        {canCall && hasPhone && entry.phoneVisibility === "show" && (
          <a href={telHref(entry.contact)}
            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-[var(--border-strong)] px-4 text-sm font-bold sm:flex-none">
            Call {entry.contact}
          </a>
        )}
        {canCall && hasPhone && entry.phoneVisibility === "hide" && (
          <button
            type="button"
            onClick={() => { setCallbackOpen((v) => !v); setThreadOpen(false); }}
            className="min-h-11 flex-1 rounded-lg border border-[var(--border-strong)] px-4 text-sm font-bold sm:flex-none"
          >
            {callbackOpen ? "Close request" : "Request a call back"}
          </button>
        )}
        {canCall && !hasPhone && (
          <span className="inline-flex min-h-11 items-center rounded-lg border border-dashed border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--dim)]">
            No phone recorded — message instead
          </span>
        )}
        {!canCall && (
          <span className="inline-flex min-h-11 items-center rounded-lg border border-dashed border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--dim)]">
            Calls off — message only
          </span>
        )}
      </div>
      <ContactNote entry={entry} />
      {threadOpen && (
        <SupplierThread
          directoryId={entry.id}
          supplierName={entry.name}
          productId={productId ?? null}
          productName={productName ?? ""}
        />
      )}
      {callbackOpen && (
        <CallbackRequestForm
          directoryId={entry.id}
          supplierName={entry.name}
          productId={productId ?? null}
          productName={productName ?? ""}
          onDone={() => setCallbackOpen(false)}
        />
      )}
    </div>
  );
}

function CallbackRequestForm({ directoryId, supplierName, productId, productName, onDone }: {
  directoryId: number; supplierName: string; productId: number | null; productName: string; onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const send = useMutation({
    mutationFn: () => api.requestSupplierCallback({
      directoryId, productId, requesterName: name.trim(), requesterPhone: phone.trim(), note: note.trim(),
    }),
    onSuccess: () => {
      setDone(`Request sent — ${supplierName} will call you back on ${phone.trim()}. Your number was shared only with them, for this request.`);
      setError("");
      queryClient.invalidateQueries({ queryKey: ["supplier-conversations"] });
      queryClient.invalidateQueries({ queryKey: ["supplier-thread", directoryId, productId] });
    },
    onError: (e) => setError(errMsg(e, "That request didn't go through.")),
  });
  return (
    <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface-3)] p-3.5">
      <p className="font-bold leading-snug">Ask {supplierName} to call you back</p>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">
        {supplierName} hides their number, so you cannot dial them directly.
        {productName ? ` This is about ${productName}.` : ""} Leave your number and they call you —
        your number is shared only with them, for this request.
      </p>
      <form className="mt-3 grid gap-2" onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) { setError("Give your name so the supplier knows who to call."); return; }
        if (phone.trim().length < 5) { setError("Give a phone number the supplier can call you back on."); return; }
        setError(""); send.mutate();
      }}>
        <Field label="Your name"><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Who should they ask for?" {...FIELDS.requestSupplierCallback.requesterName} /></Field>
        <Field label="Your phone number"><input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="e.g. +234…" inputMode="tel" {...FIELDS.requestSupplierCallback.requesterPhone} /></Field>
        <Field label="What is it about? (optional)"><input value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder="e.g. Is the 50 kg bag in stock? Delivery to Lagos?" {...FIELDS.requestSupplierCallback.note} /></Field>
        <ErrorLine error={error} />
        {done ? <p role="status" className="text-sm font-semibold text-[var(--success)]">{done}</p> : (
          <div className="flex gap-2">
            <button type="submit" disabled={send.isPending} className={primaryBtn}>{send.isPending ? "Sending…" : "Send request"}</button>
            <button type="button" onClick={onDone} className={ghostBtn}>Cancel</button>
          </div>
        )}
      </form>
    </div>
  );
}

/**
 * One conversation thread: saved messages in order, call-back requests,
 * and a composer. The sender is always named: "You (buyer)" or the
 * supplier listing. A supplier reply is written by the person managing
 * that listing, in this app, and is recorded as from the listing.
 */
export function SupplierThread({ directoryId, supplierName, productId, productName }: {
  directoryId: number; supplierName: string; productId: number | null; productName: string;
}) {
  const queryClient = useQueryClient();
  const thread = useQuery({
    queryKey: ["supplier-thread", directoryId, productId],
    queryFn: () => api.getSupplierThread({ directoryId, productId }),
  });
  const [body, setBody] = useState("");
  const [asRole, setAsRole] = useState<"buyer" | "supplier">("buyer");
  const [error, setError] = useState("");
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["supplier-thread", directoryId, productId] });
    queryClient.invalidateQueries({ queryKey: ["supplier-conversations"] });
  };
  const send = useMutation({
    mutationFn: () => api.sendSupplierMessage({ directoryId, productId, asRole, body: body.trim() }),
    onSuccess: () => { setBody(""); setError(""); refresh(); },
    onError: (e) => setError(errMsg(e, "That message didn't send.")),
  });
  const setStatus = useMutation({
    mutationFn: (v: { id: number; status: "called" | "done" }) => api.setCallbackStatus(v),
    onSuccess: refresh,
    onError: (e) => setError(errMsg(e, "Couldn't update that request.")),
  });

  return (
    <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5">
      <p className="font-bold leading-snug">Chat with {supplierName}</p>
      <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--dim)]">
        {productName ? `About: ${productName}. ` : "General enquiry. "}
        Messages are saved here — ask about stock, price and delivery. This is in-app messaging, not a voice call.
      </p>
      {thread.isPending && <p className="mt-3 text-sm text-[var(--dim)]">Loading messages…</p>}
      {thread.isError && <ErrorLine error={errMsg(thread.error, "The conversation couldn't load.")} />}
      {thread.data && thread.data.messages.length === 0 && (
        <p className="mt-3 rounded-md bg-[var(--surface-3)] px-3 py-2.5 text-sm text-[var(--dim)]">
          No messages yet. Write the first one below — for example, “Do you have this in stock, and can you deliver to Lagos?”
        </p>
      )}
      {thread.data && thread.data.messages.length > 0 && (
        <ul className="mt-3 space-y-2">
          {thread.data.messages.map((m) => (
            <li key={m.id} className={`max-w-[85%] rounded-lg px-3 py-2 ${m.senderRole === "buyer" ? "ml-auto bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-3)]"}`}>
              <p className="text-[11px] font-bold opacity-80">
                {m.senderRole === "buyer" ? `You (buyer) · ${m.senderName}` : `${m.senderName} (supplier)`}
                {" · "}{new Date(m.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </p>
              <p className="mt-0.5 text-sm leading-relaxed break-words">{m.body}</p>
            </li>
          ))}
        </ul>
      )}
      {thread.data && thread.data.callbacks.length > 0 && (
        <div className="mt-3 space-y-2">
          {thread.data.callbacks.map((c) => (
            <div key={c.id} className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3 py-2.5">
              <p className="text-sm leading-relaxed">
                <span className="font-bold">Call-back request:</span> {c.requesterName} · {c.requesterPhone}
                {c.note ? ` — ${c.note}` : ""}
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
                <span className="font-bold uppercase">{c.status}</span>
                {c.status === "requested" && (
                  <>
                    <button type="button" onClick={() => setStatus.mutate({ id: c.id, status: "called" })} className="min-h-8 rounded-md border border-[var(--border-strong)] px-2.5 font-bold text-[var(--text)]">Mark called</button>
                    <button type="button" onClick={() => setStatus.mutate({ id: c.id, status: "done" })} className="min-h-8 rounded-md border border-[var(--border-strong)] px-2.5 font-bold text-[var(--text)]">Mark done</button>
                  </>
                )}
              </p>
            </div>
          ))}
        </div>
      )}
      <form className="mt-3" onSubmit={(e) => {
        e.preventDefault();
        if (!body.trim()) { setError("Write the message first."); return; }
        setError(""); send.mutate();
      }}>
        <label className="block">
          <span className="text-[13px] font-semibold text-[var(--dim)]">Send as</span>
          <select value={asRole} onChange={(e) => setAsRole(e.target.value as "buyer" | "supplier")} className={`${inputCls} mt-1`}>
            <option value="buyer">You (buyer — asking the supplier)</option>
            <option value="supplier">{supplierName} (supplier — replying as the listing)</option>
          </select>
        </label>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} className={`${inputCls} mt-2`}
          placeholder="Ask about stock, price, delivery…" aria-label="Message to the supplier" {...FIELDS.sendSupplierMessage.body} />
        <ErrorLine error={error} />
        <button type="submit" disabled={send.isPending} className={`${primaryBtn} mt-2`}>
          {send.isPending ? "Sending…" : "Send message"}
        </button>
      </form>
    </div>
  );
}

/**
 * The supplier-message inbox, shown in Connect: every conversation and
 * every call-back request, newest first. Empty until a real message is
 * sent — it never invents a conversation.
 */
export function SupplierMessagesPanel() {
  const query = useQuery({ queryKey: ["supplier-conversations"], queryFn: () => api.getSupplierConversations({}) });
  const [open, setOpen] = useState<{ directoryId: number; productId: number | null } | null>(null);
  const convs = query.data?.conversations ?? [];
  const callbacks = query.data?.callbacks ?? [];
  const openCallbacks = callbacks.filter((c) => c.status === "requested");

  return (
    <Panel
      title="Supplier messages & calls"
      sub="Message any supplier from the directory or the marketplace, and the conversation lives here. Call is tap-to-call on your phone — there is no voice calling inside ARCHSPHERE. A supplier who hides their number is reached by a call-back request instead, and their number is never shown."
    >
      {query.isPending && <p className="mt-3 text-sm text-[var(--dim)]">Loading messages…</p>}
      {query.isError && <ErrorLine error={errMsg(query.error, "Messages couldn't load.")} />}
      {query.data && (
        <>
          <p className="mt-3 text-xs font-semibold text-[var(--dim)]">
            {convs.length} CONVERSATION{convs.length === 1 ? "" : "S"} · {openCallbacks.length} CALL-BACK REQUEST{openCallbacks.length === 1 ? "" : "S"} WAITING
          </p>
          {convs.length === 0 && callbacks.length === 0 && (
            <p className="mt-3 text-sm leading-relaxed text-[var(--dim)]">
              No supplier messages yet. Open a supplier in the directory below, or a product in the marketplace, and tap Message — the conversation will appear here.
            </p>
          )}
          {openCallbacks.length > 0 && (
            <ul className="mt-3 space-y-2">
              {openCallbacks.map((c) => (
                <li key={c.id} className="rounded-md border border-[var(--border)] bg-[var(--surface-3)] px-3 py-2.5">
                  <p className="text-sm leading-relaxed">
                    <span className="font-bold">Call-back waiting:</span> {c.requesterName} · {c.requesterPhone} → {c.supplierName}
                    {c.productName ? ` · about ${c.productName}` : ""}
                    {c.note ? ` — ${c.note}` : ""}
                  </p>
                  <button type="button" onClick={() => setOpen({ directoryId: c.directoryId, productId: c.productId })}
                    className="mt-1.5 min-h-9 rounded-md border border-[var(--border-strong)] px-3 text-xs font-bold">
                    Open conversation
                  </button>
                </li>
              ))}
            </ul>
          )}
          {convs.length > 0 && (
            <ul className="mt-3 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
              {convs.map((c) => (
                <li key={`${c.directoryId}:${c.productId ?? ""}`} className="px-3.5 py-3">
                  <button type="button"
                    onClick={() => setOpen(open?.directoryId === c.directoryId && (open?.productId ?? null) === (c.productId ?? null)
                      ? null : { directoryId: c.directoryId, productId: c.productId })}
                    className="block w-full text-left">
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-bold leading-snug">{c.supplierName}</span>
                      {c.productName && <span className="text-sm text-[var(--dim)]">· {c.productName}</span>}
                      <span className="font-mono text-[11px] text-[var(--dim)]">{c.messageCount} MESSAGE{c.messageCount === 1 ? "" : "S"}</span>
                      {c.openCallbacks > 0 && <span className="font-mono text-[11px] font-bold text-[var(--warning-text)]">{c.openCallbacks} CALL-BACK WAITING</span>}
                    </span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-[var(--dim)]">
                      {c.lastSenderRole === "buyer" ? "You: " : `${c.lastSenderName} (supplier): `}{c.lastBody}
                    </span>
                  </button>
                  {open?.directoryId === c.directoryId && (open?.productId ?? null) === (c.productId ?? null) && (
                    <SupplierThread
                      directoryId={c.directoryId}
                      supplierName={c.supplierName}
                      productId={c.productId}
                      productName={c.productName}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Panel>
  );
}
