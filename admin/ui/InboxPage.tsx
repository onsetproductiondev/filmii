/* =============================================================
 * INBOX — messages from the website forms
 *   project   → contact form ("Start a project")
 *   equipment → "Request equipment" popup
 *
 *   - status chips, type dropdown, search
 *   - table on desktop, cards on phones; Call / WhatsApp on each row
 *   - click a message → centered box with all details,
 *     Call / WhatsApp / Email, status and private notes
 * ============================================================= */

import { useEffect, useMemo, useState } from "react";
import { Inbox, Mail, MessageCircle, Phone, Search, Trash2 } from "lucide-react";
import {
  MESSAGE_SOURCE_LABELS,
  MESSAGE_STATUS_LABELS,
  MESSAGE_STATUSES,
  MessageUpdateSchema,
  type Message,
  type MessageSource,
  type MessageStatus,
} from "../../shared/messages";
import { api } from "./api";
import { ConfirmDialog, EmptyState, Field, Modal, Select, type ConfirmRequest, type Option } from "./components";
import { dateTime, phoneDigits, plural, timeAgo } from "./format";
import { go, type ToastFn } from "./router";

type StatusFilter = "all" | MessageStatus;
type SourceFilter = "all" | MessageSource;

const SOURCE_OPTIONS: Option<SourceFilter>[] = [
  { value: "all", label: "All types" },
  { value: "project", label: "Project enquiries" },
  { value: "equipment", label: "Equipment requests" },
];

const STATUS_OPTIONS: Option<MessageStatus>[] = MESSAGE_STATUSES.map((s) => ({
  value: s,
  label: MESSAGE_STATUS_LABELS[s],
  icon: <span className={`dot ${s}`} aria-hidden />,
}));

/** "Music Video" / "Gear: FX3 + lights" — the line under the name */
function topic(m: Message): string {
  if (m.source === "equipment") return m.gear ? `Gear: ${m.gear}` : "Equipment request";
  return m.projectType ?? "Project enquiry";
}

function whatsappLink(m: Message): string | undefined {
  if (!m.phone) return undefined;
  const greeting = `Hi ${m.name}, thanks for contacting Onset Production about ${
    m.source === "equipment" ? (m.gear ? `renting ${m.gear}` : "equipment rental") : (m.projectType ?? "your project").toLowerCase()
  }.`;
  return `https://wa.me/${phoneDigits(m.phone)}?text=${encodeURIComponent(greeting)}`;
}
const callLink = (m: Message) => (m.phone ? `tel:+${phoneDigits(m.phone)}` : undefined);

/* Call / WhatsApp mini buttons for a row; clicks don't open the message */
function RowActions({ m }: { m: Message }) {
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  return (
    <span className="row-actions" onClick={stop}>
      <a className="btn sm icon call" href={callLink(m)} aria-disabled={!m.phone} aria-label={`Call ${m.name}`} title={m.phone ? `Call ${m.phone}` : "No phone given"}>
        <Phone />
      </a>
      <a
        className="btn sm icon wa"
        href={whatsappLink(m)}
        target="_blank"
        rel="noopener noreferrer"
        aria-disabled={!m.phone}
        aria-label={`WhatsApp ${m.name}`}
        title={m.phone ? `WhatsApp ${m.phone}` : "No phone given"}
      >
        <MessageCircle />
      </a>
    </span>
  );
}

type Props = { openId: number | null; onToast: ToastFn; onChanged: () => void };

export default function InboxPage({ openId, onToast, onChanged }: Props) {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [source, setSource] = useState<SourceFilter>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    api
      .listMessages()
      .then((list) => !cancelled && setMessages(list))
      .catch((err: unknown) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load messages"));
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { all: 0, new: 0, replied: 0, closed: 0 };
    for (const m of messages ?? []) {
      c.all += 1;
      c[m.status] += 1;
    }
    return c;
  }, [messages]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (messages ?? []).filter(
      (m) =>
        (status === "all" || m.status === status) &&
        (source === "all" || m.source === source) &&
        (!q || [m.name, m.email, m.phone ?? "", m.projectType ?? "", m.gear ?? "", m.details ?? ""].join(" ").toLowerCase().includes(q)),
    );
  }, [messages, status, source, query]);

  const open = openId !== null && messages ? messages.find((m) => m.id === openId) : undefined;

  if (error) return <p className="page-error">{error}</p>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Inbox</h1>
          <p className="sub">{messages ? `${plural(counts.all, "message")} · ${counts.new} new` : "Loading…"}</p>
        </div>
      </div>

      <section className="card">
        <div className="toolbar" style={{ borderBottom: 0, paddingBottom: 0 }}>
          <div className="chips" role="group" aria-label="Filter by status">
            {(["all", ...MESSAGE_STATUSES] as StatusFilter[]).map((f) => (
              <button key={f} type="button" className="chip" aria-pressed={status === f} onClick={() => setStatus(f)}>
                {f === "all" ? "All" : MESSAGE_STATUS_LABELS[f]} <span className="count">{counts[f]}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="toolbar">
          <div className="affix grow">
            <span className="affix-icon">
              <Search />
            </span>
            <input
              className="input"
              type="search"
              placeholder="Search name, phone, gear, message…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search messages"
            />
          </div>
          <Select value={source} options={SOURCE_OPTIONS} onChange={setSource} label="Type" align="right" />
        </div>

        {!messages ? (
          <div className="card-body stack">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="skeleton" style={{ height: 44 }} />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState icon={<Inbox />} title={counts.all === 0 ? "No messages yet" : "Nothing matches"}>
            {counts.all === 0
              ? "Messages from the website's contact form and the “Request equipment” popup show up here."
              : "Try another status, type or search."}
          </EmptyState>
        ) : (
          <>
            <div className="table-wrap hide-mobile">
              <table className="table">
                <thead>
                  <tr>
                    <th>From</th>
                    <th>Type</th>
                    <th>Message</th>
                    <th>Status</th>
                    <th className="right">Received</th>
                    <th className="right">Contact</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((m) => (
                    <tr key={m.id} className={`clickable ${m.status === "new" ? "unread" : ""}`} onClick={() => go("inbox", m.id)}>
                      <td>
                        <div className="cell-main">
                          <strong>{m.name}</strong>
                          <span>{m.phone ?? m.email}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`badge plain src-${m.source}`}>{m.source === "project" ? "Project" : "Equipment"}</span>
                      </td>
                      <td>
                        <div className="cell-main">
                          <span style={{ color: "var(--text-2)", fontSize: "0.8125rem" }}>{topic(m)}</span>
                          {m.details && <span className="msg-preview">{m.details}</span>}
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${m.status}`}>{MESSAGE_STATUS_LABELS[m.status]}</span>
                      </td>
                      <td className="right muted" title={dateTime(m.createdAt)}>
                        {timeAgo(m.createdAt)}
                      </td>
                      <td className="right">
                        <RowActions m={m} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mlist">
              {visible.map((m) => (
                <div
                  key={m.id}
                  role="button"
                  tabIndex={0}
                  className={`mitem ${m.status === "new" ? "unread" : ""}`}
                  onClick={() => go("inbox", m.id)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && go("inbox", m.id)}
                >
                  <div className="mitem-top">
                    <div className="cell-main">
                      <strong>{m.name}</strong>
                      <span>
                        {topic(m)} · {timeAgo(m.createdAt)}
                      </span>
                    </div>
                    <span className={`badge ${m.status}`}>{MESSAGE_STATUS_LABELS[m.status]}</span>
                  </div>
                  {m.details && <p className="msg-preview" style={{ maxWidth: "100%" }}>{m.details}</p>}
                  <div className="mitem-meta" style={{ justifyContent: "space-between" }}>
                    <span className={`badge plain src-${m.source}`}>{m.source === "project" ? "Project" : "Equipment"}</span>
                    <RowActions m={m} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {open && (
        <MessageModal
          key={open.id}
          message={open}
          onClose={() => go("inbox")}
          onSaved={(saved) => {
            setMessages((list) => (list ?? []).map((m) => (m.id === saved.id ? saved : m)));
            onChanged();
            onToast("Message saved");
          }}
          onDeleted={(id) => {
            setMessages((list) => (list ?? []).filter((m) => m.id !== id));
            onChanged();
            go("inbox");
            onToast("Message deleted");
          }}
          onToast={onToast}
        />
      )}
    </>
  );
}

/* ---------- Centered details box ---------- */

function MessageModal({
  message: m,
  onClose,
  onSaved,
  onDeleted,
  onToast,
}: {
  message: Message;
  onClose: () => void;
  onSaved: (m: Message) => void;
  onDeleted: (id: number) => void;
  onToast: ToastFn;
}) {
  const [status, setStatus] = useState<MessageStatus>(m.status);
  const [notes, setNotes] = useState(m.adminNotes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const dirty = status !== m.status || notes.trim() !== (m.adminNotes ?? "");

  async function save(nextStatus = status) {
    const parsed = MessageUpdateSchema.safeParse({ status: nextStatus, adminNotes: notes.trim() || null });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the fields");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = await api.updateMessage(m.id, parsed.data);
      setStatus(saved.status);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  /* Calling or messaging a new enquiry marks it "Replied" */
  const contacted = () => {
    if (m.status === "new" && status === "new") void save("replied");
  };

  return (
    <>
      <Modal
        title={m.name}
        subtitle={`${MESSAGE_SOURCE_LABELS[m.source]} · ${dateTime(m.createdAt)} · ${
          m.contactMethod === "whatsapp" ? "also opened WhatsApp" : m.contactMethod === "call" ? "also tried to call" : "sent with the form"
        }`}
        onClose={onClose}
        locked={busy}
        footer={
          <>
            {error && (
              <p className="form-message" role="alert">
                {error}
              </p>
            )}
            <button
              type="button"
              className="btn danger"
              disabled={busy}
              onClick={() =>
                setConfirm({
                  title: "Delete this message?",
                  message: `The message from ${m.name} is removed for good. Use this for spam or tests.`,
                  confirmLabel: "Delete message",
                  danger: true,
                  onConfirm: async () => {
                    try {
                      await api.deleteMessage(m.id);
                      onDeleted(m.id);
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : "Couldn't delete", "error");
                    }
                  },
                })
              }
            >
              <Trash2 /> Delete
            </button>
            <span className="spacer" />
            <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
              Close
            </button>
            <button type="button" className="btn primary" onClick={() => void save()} disabled={busy || !dirty}>
              {busy ? "Saving…" : "Save"}
            </button>
          </>
        }
      >
        {/* Contact */}
        <div className="contact-cta">
          <a className="btn call" href={callLink(m)} aria-disabled={!m.phone} onClick={contacted}>
            <Phone /> Call
          </a>
          <a className="btn wa" href={whatsappLink(m)} target="_blank" rel="noopener noreferrer" aria-disabled={!m.phone} onClick={contacted}>
            <MessageCircle /> WhatsApp
          </a>
          <a
            className="btn"
            href={`mailto:${m.email}?subject=${encodeURIComponent(m.source === "equipment" ? "Your equipment request" : "Your project enquiry")}`}
            onClick={contacted}
          >
            <Mail /> Email
          </a>
        </div>
        {!m.phone && <p className="hint">No phone number was given, so reply by email.</p>}

        <dl className="kv">
          <dt>Phone</dt>
          <dd>{m.phone ?? <span className="muted">Not given</span>}</dd>
          <dt>Email</dt>
          <dd>
            <a href={`mailto:${m.email}`}>{m.email}</a>
          </dd>
          {m.source === "project" ? (
            <>
              <dt>Project type</dt>
              <dd>{m.projectType ?? <span className="muted">Not chosen</span>}</dd>
            </>
          ) : (
            <>
              <dt>Gear needed</dt>
              <dd>{m.gear ?? <span className="muted">Not given</span>}</dd>
              <dt>Rental dates</dt>
              <dd>{m.dates ?? <span className="muted">Not given</span>}</dd>
            </>
          )}
        </dl>

        <div className="stack" style={{ gap: 8 }}>
          <div className="section-title">{m.source === "project" ? "Project vision & details" : "Project details"}</div>
          {m.details ? <p className="msg-text">{m.details}</p> : <p className="hint">No message was written.</p>}
        </div>

        <div className="divider" />
        <div className="form-grid two">
          <Field label="Status" htmlFor="msg-status" hint="New messages show a badge in the menu.">
            <Select id="msg-status" value={status} options={STATUS_OPTIONS} onChange={setStatus} label="Status" />
          </Field>
          <Field label="Private notes" htmlFor="msg-notes">
            <textarea id="msg-notes" className="textarea" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
      </Modal>
      {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
