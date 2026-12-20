/* =============================================================
 * ORDERS — rental requests sent from the website cart.
 *   - status chips + search + sort dropdown
 *   - table on desktop, cards on phones
 *   - detail drawer: customer, gear lines, total, status, notes
 * ============================================================= */

import { useEffect, useMemo, useState } from "react";
import { CalendarCheck2, CalendarClock, Mail, MapPin, MessageCircle, Phone, Search, ShoppingBag, Trash2 } from "lucide-react";
import {
  ENQUIRY_STATUS_LABELS,
  ENQUIRY_STATUSES,
  EnquiryUpdateSchema,
  type Enquiry,
  type EnquiryStatus,
} from "../../shared/enquiries";
import { api } from "./api";
import { ConfirmDialog, Drawer, EmptyState, Field, Select, StatusBadge, type ConfirmRequest, type Option } from "./components";
import { CATEGORY_LABELS, count, dateTime, duration, localDateTime, phoneDigits, plural, rupees, timeAgo } from "./format";
import { go, type ToastFn } from "./router";

type Filter = "all" | EnquiryStatus;
type Sort = "newest" | "oldest" | "value";

const SORTS: Option<Sort>[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "value", label: "Highest value" },
];

const STATUS_OPTIONS: Option<EnquiryStatus>[] = ENQUIRY_STATUSES.map((s) => ({
  value: s,
  label: ENQUIRY_STATUS_LABELS[s],
  icon: <span className={`dot ${s}`} aria-hidden />,
}));

type Props = {
  openId: number | null;
  onToast: ToastFn;
  /** Called after a change, so the sidebar's "new" badge can refresh */
  onChanged: () => void;
};

export default function OrdersPage({ openId, onToast, onChanged }: Props) {
  const [orders, setOrders] = useState<Enquiry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    api
      .listEnquiries()
      .then((list) => !cancelled && setOrders(list))
      .catch((err: unknown) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load orders"));
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: 0, new: 0, contacted: 0, confirmed: 0, completed: 0, cancelled: 0 };
    for (const o of orders ?? []) {
      c.all += 1;
      c[o.status] += 1;
    }
    return c;
  }, [orders]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (orders ?? []).filter(
      (o) =>
        (filter === "all" || o.status === filter) &&
        (!q ||
          [o.customerName, o.customerEmail, o.customerCity, o.customerPhone ?? "", `#${o.id}`, ...o.items.map((i) => i.gearName)]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
    return list.sort((a, b) =>
      sort === "value" ? b.quotedTotal - a.quotedTotal : sort === "oldest" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt),
    );
  }, [orders, filter, sort, query]);

  const open = openId !== null && orders ? orders.find((o) => o.id === openId) : undefined;

  const replace = (saved: Enquiry) => setOrders((list) => (list ?? []).map((o) => (o.id === saved.id ? saved : o)));

  if (error) return <p className="page-error">{error}</p>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Orders</h1>
          <p className="sub">
            {orders ? `${plural(counts.all, "order")} · ${counts.new} new` : "Loading…"}
          </p>
        </div>
      </div>

      <section className="card">
        <div className="toolbar" style={{ borderBottom: 0, paddingBottom: 0 }}>
          <div className="chips" role="group" aria-label="Filter by status">
            {(["all", ...ENQUIRY_STATUSES] as Filter[]).map((f) => (
              <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === "all" ? "All" : ENQUIRY_STATUS_LABELS[f]} <span className="count">{counts[f]}</span>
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
              placeholder="Search name, email, city, gear…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search orders"
            />
          </div>
          <Select value={sort} options={SORTS} onChange={setSort} label="Sort orders" align="right" />
        </div>

        {!orders ? (
          <div className="card-body stack">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="skeleton" style={{ height: 44 }} />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState icon={<ShoppingBag />} title={counts.all === 0 ? "No orders yet" : "No matching orders"}>
            {counts.all === 0
              ? "When a visitor presses Call or WhatsApp in the website cart, their request is saved here with their details."
              : "Try another status or search."}
          </EmptyState>
        ) : (
          <>
            <div className="table-wrap hide-mobile">
              <table className="table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Equipment</th>
                    <th className="right">Total</th>
                    <th>Via</th>
                    <th>Status</th>
                    <th className="right">Received</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((o) => (
                    <tr key={o.id} className="clickable" onClick={() => go("orders", o.id)}>
                      <td className="mono muted">#{o.id}</td>
                      <td>
                        <div className="cell-main">
                          <strong>{o.customerName}</strong>
                          <span>
                            {o.customerCity} · {o.customerEmail}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-main">
                          <span style={{ color: "var(--text-2)", fontSize: "0.8125rem" }}>
                            {o.items
                              .slice(0, 2)
                              .map((i) => i.gearName)
                              .join(", ")}
                            {o.items.length > 2 ? ` +${o.items.length - 2}` : ""}
                          </span>
                          <span>{plural(o.itemCount, "unit")}</span>
                        </div>
                      </td>
                      <td className="right strong num">
                        {rupees(o.quotedTotal)}
                        {o.hasUnpricedItems && <span className="muted">*</span>}
                      </td>
                      <td className="muted">{o.contactMethod === "whatsapp" ? "WhatsApp" : "Call"}</td>
                      <td>
                        <StatusBadge status={o.status} />
                      </td>
                      <td className="right muted" title={dateTime(o.createdAt)}>
                        {timeAgo(o.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mlist">
              {visible.map((o) => (
                <button key={o.id} className="mitem" onClick={() => go("orders", o.id)}>
                  <div className="mitem-top">
                    <div className="cell-main">
                      <strong>{o.customerName}</strong>
                      <span>
                        #{o.id} · {o.customerCity} · {timeAgo(o.createdAt)}
                      </span>
                    </div>
                    <StatusBadge status={o.status} />
                  </div>
                  <div className="mitem-meta">
                    <strong>{rupees(o.quotedTotal)}</strong>
                    <span>{plural(o.itemCount, "unit")}</span>
                    <span>{o.contactMethod === "whatsapp" ? "WhatsApp" : "Call"}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </section>
      {orders && visible.some((o) => o.hasUnpricedItems) && (
        <p className="hint" style={{ marginTop: 10 }}>
          * Some gear in this order had no price set, so the total doesn&apos;t include it.
        </p>
      )}

      {open && (
        <OrderDrawer
          key={open.id}
          order={open}
          onClose={() => go("orders")}
          onSaved={(saved) => {
            replace(saved);
            onChanged();
            onToast(`Order #${saved.id} saved`);
          }}
          onDeleted={(id) => {
            setOrders((list) => (list ?? []).filter((o) => o.id !== id));
            onChanged();
            go("orders");
            onToast("Order deleted");
          }}
          onToast={onToast}
        />
      )}
    </>
  );
}

/* ---------- Detail drawer ---------- */

function OrderDrawer({
  order,
  onClose,
  onSaved,
  onDeleted,
  onToast,
}: {
  order: Enquiry;
  onClose: () => void;
  onSaved: (o: Enquiry) => void;
  onDeleted: (id: number) => void;
  onToast: ToastFn;
}) {
  const [status, setStatus] = useState<EnquiryStatus>(order.status);
  const [notes, setNotes] = useState(order.adminNotes ?? "");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  async function addToCalendar() {
    setAdding(true);
    setError(null);
    try {
      const saved = await api.orderToCalendar(order.id);
      setStatus(saved.status);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't add to the calendar");
    } finally {
      setAdding(false);
    }
  }

  const dirty = status !== order.status || notes.trim() !== (order.adminNotes ?? "");
  const phone = order.customerPhone ? phoneDigits(order.customerPhone) : null;
  const gearText = order.items
    .map((i) => {
      const start = i.startAt ?? order.startAt;
      return `• ${i.gearName} × ${i.quantity} · ${duration(i.unit, i.duration)}${start ? ` · from ${localDateTime(start)}` : ""}`;
    })
    .join("\n");
  const waText = encodeURIComponent(`Hi ${order.customerName}, thanks for your rental request with Onset Production:\n${gearText}\n\n`);

  async function save() {
    const parsed = EnquiryUpdateSchema.safeParse({ status, adminNotes: notes.trim() || null });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the fields");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSaved(await api.updateEnquiry(order.id, parsed.data));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Drawer
        title={`Order #${order.id}`}
        subtitle={`Received ${dateTime(order.createdAt)} · via ${order.contactMethod === "whatsapp" ? "WhatsApp" : "phone call"}`}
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
                  title: `Delete order #${order.id}?`,
                  message: "This removes the order and its details for good. Use this for spam or test orders.",
                  confirmLabel: "Delete order",
                  danger: true,
                  onConfirm: async () => {
                    try {
                      await api.deleteEnquiry(order.id);
                      onDeleted(order.id);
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
              {busy ? "Saving…" : "Save changes"}
            </button>
          </>
        }
      >
        {/* Customer */}
        <div className="stack" style={{ gap: 12 }}>
          <div className="section-title">Customer</div>
          <dl className="kv">
            <dt>Name</dt>
            <dd>
              <strong>{order.customerName}</strong>
            </dd>
            <dt>Email</dt>
            <dd>
              <a href={`mailto:${order.customerEmail}`}>{order.customerEmail}</a>
            </dd>
            <dt>City</dt>
            <dd>
              <MapPin style={{ width: 13, height: 13, verticalAlign: -2, marginRight: 4 }} aria-hidden />
              {order.customerCity}
            </dd>
            <dt>Phone</dt>
            <dd>{order.customerPhone ?? <span className="muted">Not given (they chose to {order.contactMethod === "whatsapp" ? "WhatsApp" : "call"} you)</span>}</dd>
          </dl>
          <div className="contact-actions">
            <a className="btn sm" href={`mailto:${order.customerEmail}?subject=${encodeURIComponent(`Your rental request #${order.id}`)}`}>
              <Mail /> Email
            </a>
            <a className="btn sm call" href={phone ? `tel:+${phone}` : undefined} aria-disabled={!phone}>
              <Phone /> Call
            </a>
            <a
              className="btn sm wa"
              href={phone ? `https://wa.me/${phone}?text=${waText}` : undefined}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!phone}
            >
              <MessageCircle /> WhatsApp
            </a>
          </div>
        </div>

        <div className="divider" />

        {/* Pickup + calendar */}
        <div className="stack" style={{ gap: 12 }}>
          <div className="section-title">Pickup</div>
          {order.startAt ? (
            <div className="pickup">
              <CalendarClock aria-hidden />
              <div className="cell-main">
                <strong>{localDateTime(order.startAt)}</strong>
                <span>{new Set(order.items.map((i) => i.startAt ?? order.startAt)).size > 1 ? "Earliest pickup (each item has its own below)" : "Requested pickup time"}</span>
              </div>
              {order.onCalendar ? (
                <a className="badge ok" href={`#/calendar/${order.startAt.slice(0, 10)}`} style={{ textDecoration: "none" }}>
                  On calendar
                </a>
              ) : (
                <button type="button" className="btn sm accent" disabled={adding || busy} onClick={() => void addToCalendar()}>
                  <CalendarCheck2 /> {adding ? "Adding…" : "Add to calendar"}
                </button>
              )}
            </div>
          ) : (
            <p className="hint">No pickup time was given with this order. Add it from the Calendar page once you've agreed a time.</p>
          )}
          {order.startAt && !order.onCalendar && (
            <p className="hint">Adding it blocks this gear on the website calendar for the rental time and marks the order as confirmed.</p>
          )}
        </div>

        <div className="divider" />

        {/* Gear */}
        <div className="stack" style={{ gap: 12 }}>
          <div className="section-title">Requested equipment · {plural(order.itemCount, "unit")}</div>
          <div className="lines">
            {order.items.map((item) => (
              <div key={item.gearId} className="line">
                <div className="cell-main">
                  <strong>{item.gearName}</strong>
                  <span>
                    {CATEGORY_LABELS[item.category]} · {item.quantity} × {duration(item.unit, item.duration)}
                  </span>
                  {(item.startAt ?? order.startAt) && (
                    <span className="line-pickup">
                      <CalendarClock aria-hidden /> Pickup {localDateTime((item.startAt ?? order.startAt)!)}
                    </span>
                  )}
                </div>
                <div className="amount">
                  {item.rate > 0 ? rupees(item.lineTotal) : <span className="badge warn plain">No price</span>}
                  {item.rate > 0 && (
                    <span>
                      {rupees(item.rate)}/{item.unit === "hour" ? "hour" : "day"}
                    </span>
                  )}
                </div>
              </div>
            ))}
            <div className="line total">
              <span>Estimated total</span>
              <span className="num">{rupees(order.quotedTotal)}</span>
            </div>
          </div>
          {order.hasUnpricedItems && <p className="hint">Some gear had no price when this order came in, so the total leaves it out.</p>}
        </div>

        <div className="divider" />

        {/* Admin */}
        <div className="stack" style={{ gap: 14 }}>
          <div className="section-title">Follow-up</div>
          <Field label="Status" htmlFor="order-status" hint="New orders show a badge in the menu until you change their status.">
            <Select id="order-status" value={status} options={STATUS_OPTIONS} onChange={setStatus} label="Order status" />
          </Field>
          <Field label="Private notes" htmlFor="order-notes" hint="Only visible here. E.g. pickup time, deposit, ID checked.">
            <textarea id="order-notes" className="textarea" rows={4} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <p className="hint">
            Last updated {dateTime(order.updatedAt)} · {count(order.items.length)} line{order.items.length === 1 ? "" : "s"}
          </p>
        </div>
      </Drawer>
      {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
