/* =============================================================
 * CALENDAR — every booking, repair and blocked time.
 *   - month grid; gear names + times under each date
 *     (coloured dots on phones)
 *   - equipment dropdown: one item's free / partly / fully booked days
 *   - day panel: bookings that day + what's still free, per item
 *   - Add / edit bookings in a side drawer
 * ============================================================= */

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarPlus, ChevronLeft, ChevronRight, Clock, Package } from "lucide-react";
import type { Gear } from "../../shared/schemas";
import {
  daysInMonth,
  dayInfo,
  overlaps,
  RESERVATION_KIND_LABELS,
  shiftDay,
  weekdayMon0,
  type DayInfo,
  type Reservation,
} from "../../shared/bookings";
import { api } from "./api";
import { EmptyState, Select, type Option } from "./components";
import { clock, plural, shortDay } from "./format";
import ReservationForm from "./ReservationForm";
import type { ToastFn } from "./router";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

const monthTitle = (y: number, m: number) =>
  new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });

const longDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

/** Time text for a booking as seen on one day: "All day", "10 AM – 2 PM", "From 10 AM", "Until 2 PM" */
function rangeOnDay(r: Reservation, day: string): string {
  const start = `${day}T00:00`;
  const end = `${shiftDay(day, 1)}T00:00`;
  const startsToday = r.startAt > start;
  const endsToday = r.endAt < end;
  if (startsToday && endsToday) return `${clock(r.startAt.slice(11))} – ${clock(r.endAt.slice(11))}`;
  if (startsToday) return `From ${clock(r.startAt.slice(11))}`;
  if (endsToday) return `Until ${clock(r.endAt.slice(11))}`;
  return "All day";
}

/** Full span: "22 Dec, 10 AM → 24 Dec, 10 AM" or "22 Dec, 10 AM – 2 PM" */
function fullRange(r: Reservation): string {
  const sameDay = r.startAt.slice(0, 10) === r.endAt.slice(0, 10);
  const a = `${shortDay(r.startAt.slice(0, 10))}, ${clock(r.startAt.slice(11))}`;
  return sameDay ? `${a} – ${clock(r.endAt.slice(11))}` : `${a} → ${shortDay(r.endAt.slice(0, 10))}, ${clock(r.endAt.slice(11))}`;
}

const STATE_TEXT: Record<DayInfo["state"], string> = { free: "Available", partial: "Partly booked", full: "Fully booked" };

type Props = { initialDay: string | null; onToast: ToastFn };

export default function CalendarPage({ initialDay, onToast }: Props) {
  const start = /^\d{4}-\d{2}-\d{2}$/.test(initialDay ?? "") ? initialDay! : todayIst();
  const [year, setYear] = useState(Number(start.slice(0, 4)));
  const [month, setMonth] = useState(Number(start.slice(5, 7)));
  const [selected, setSelected] = useState(start);
  const [gearFilter, setGearFilter] = useState<string>("all");
  const [gear, setGear] = useState<Gear[] | null>(null);
  const [bookings, setBookings] = useState<Reservation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ initial?: Reservation; preset?: { gearId?: string; startAt?: string } } | null>(null);

  /* The grid: Monday before the 1st … Sunday after the last day */
  const grid = useMemo(() => {
    const first = `${year}-${String(month).padStart(2, "0")}-01`;
    const lead = weekdayMon0(first);
    const total = Math.ceil((lead + daysInMonth(year, month)) / 7) * 7;
    const gridStart = shiftDay(first, -lead);
    return Array.from({ length: total }, (_, i) => shiftDay(gridStart, i));
  }, [year, month]);

  useEffect(() => {
    api
      .listGear()
      .then((list) => setGear([...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Couldn't load equipment"));
  }, []);

  const load = useCallback(() => {
    const from = `${grid[0]}T00:00`;
    const to = `${shiftDay(grid[grid.length - 1]!, 1)}T00:00`;
    api
      .listReservations({ from, to, gearId: gearFilter === "all" ? undefined : gearFilter })
      .then((list) => {
        setBookings(list);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Couldn't load bookings"));
  }, [grid, gearFilter]);

  useEffect(load, [load]);

  const gearOptions: Option<string>[] = useMemo(
    () => [{ value: "all", label: "All equipment" }, ...(gear ?? []).map((g) => ({ value: g.id, label: g.name }))],
    [gear],
  );
  const filteredGear = gearFilter === "all" ? null : (gear ?? []).find((g) => g.id === gearFilter) ?? null;

  const onDay = useCallback(
    (day: string) => (bookings ?? []).filter((r) => overlaps(r, `${day}T00:00`, `${shiftDay(day, 1)}T00:00`)),
    [bookings],
  );

  const goMonth = (delta: number) => {
    const m0 = month - 1 + delta;
    const y = year + Math.floor(m0 / 12);
    const m = ((m0 % 12) + 12) % 12;
    setYear(y);
    setMonth(m + 1);
  };
  const goToday = () => {
    const t = todayIst();
    setYear(Number(t.slice(0, 4)));
    setMonth(Number(t.slice(5, 7)));
    setSelected(t);
  };

  const today = todayIst();
  const dayBookings = onDay(selected);

  /* What's free on the selected day, per item */
  const dayAvailability = useMemo(() => {
    const list = filteredGear ? [filteredGear] : gear ?? [];
    return list
      .filter((g) => g.visible || dayBookings.some((r) => r.gearId === g.id))
      .map((g) => ({ gear: g, info: dayInfo(dayBookings.filter((r) => r.gearId === g.id), g.quantity, selected) }));
  }, [gear, filteredGear, dayBookings, selected]);

  if (error && !bookings) return <p className="page-error">{error}</p>;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Calendar</h1>
          <p className="sub">Bookings, repairs and blocked time. The website shows the same availability.</p>
        </div>
        <div className="page-actions">
          <Select className="cal-filter" value={gearFilter} options={gearOptions} onChange={setGearFilter} label="Equipment" align="right" />
          <button
            className="btn primary"
            disabled={!gear || gear.length === 0}
            onClick={() => setEditing({ preset: { gearId: filteredGear?.id, startAt: `${selected}T10:00` } })}
          >
            <CalendarPlus /> Add booking
          </button>
        </div>
      </div>

      <div className="cal-layout">
        {/* ---------- Month ---------- */}
        <section className="card cal-card">
          <div className="cal-head">
            <div className="cal-nav">
              <button className="btn icon sm" onClick={() => goMonth(-1)} aria-label="Previous month">
                <ChevronLeft />
              </button>
              <h2 className="cal-title">{monthTitle(year, month)}</h2>
              <button className="btn icon sm" onClick={() => goMonth(1)} aria-label="Next month">
                <ChevronRight />
              </button>
            </div>
            <div className="cal-legend">
              {filteredGear ? (
                <>
                  <span>
                    <i className="lg-free" /> Available
                  </span>
                  <span>
                    <i className="lg-partial" /> Partly booked
                  </span>
                  <span>
                    <i className="lg-full" /> Fully booked
                  </span>
                </>
              ) : (
                <>
                  <span>
                    <i className="dot kind-rental" /> Rental
                  </span>
                  <span>
                    <i className="dot kind-maintenance" /> Maintenance
                  </span>
                  <span>
                    <i className="dot kind-blocked" /> Blocked
                  </span>
                </>
              )}
              <button className="btn sm" onClick={goToday}>
                Today
              </button>
            </div>
          </div>

          <div className="cal-grid" role="grid" aria-label={monthTitle(year, month)}>
            {WEEKDAYS.map((w) => (
              <div key={w} className="cal-weekday" role="columnheader">
                {w}
              </div>
            ))}
            {grid.map((day) => {
              const list = onDay(day);
              const outside = Number(day.slice(5, 7)) !== month;
              const info = filteredGear ? dayInfo(list, filteredGear.quantity, day) : null;
              return (
                <button
                  key={day}
                  type="button"
                  role="gridcell"
                  className={[
                    "cal-day",
                    outside ? "outside" : "",
                    day === today ? "today" : "",
                    day === selected ? "selected" : "",
                    day < today ? "past" : "",
                    info ? `state-${info.state}` : "",
                  ].join(" ")}
                  aria-selected={day === selected}
                  aria-label={`${longDay(day)}${list.length ? `, ${plural(list.length, "booking")}` : ""}`}
                  onClick={() => setSelected(day)}
                  onDoubleClick={() => setEditing({ preset: { gearId: filteredGear?.id, startAt: `${day}T10:00` } })}
                >
                  <span className="cal-num">{Number(day.slice(8))}</span>
                  {info && <span className="cal-state">{STATE_TEXT[info.state]}</span>}
                  <span className="cal-chips">
                    {list.slice(0, 3).map((r) => (
                      <span key={r.id} className={`cal-chip kind-${r.kind}`} title={`${r.gearName} · ${rangeOnDay(r, day)}`}>
                        <strong>
                          {filteredGear ? rangeOnDay(r, day) : r.gearName}
                          {r.quantity > 1 ? ` ×${r.quantity}` : ""}
                        </strong>
                        {!filteredGear && <em>{rangeOnDay(r, day)}</em>}
                      </span>
                    ))}
                    {list.length > 3 && <span className="cal-more">+{list.length - 3} more</span>}
                  </span>
                  <span className="cal-dots" aria-hidden>
                    {list.slice(0, 4).map((r) => (
                      <i key={r.id} className={`dot kind-${r.kind}`} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* ---------- Selected day ---------- */}
        <aside className="card cal-side">
          <div className="card-head">
            <div>
              <h2>{longDay(selected)}</h2>
              <div className="sub">{dayBookings.length ? plural(dayBookings.length, "booking") : "Nothing booked"}</div>
            </div>
            <button
              className="btn sm"
              disabled={!gear || gear.length === 0}
              onClick={() => setEditing({ preset: { gearId: filteredGear?.id, startAt: `${selected}T10:00` } })}
            >
              <CalendarPlus /> Add
            </button>
          </div>

          {!bookings ? (
            <div className="card-body stack">
              <div className="skeleton" style={{ height: 52 }} />
              <div className="skeleton" style={{ height: 52 }} />
            </div>
          ) : dayBookings.length === 0 ? (
            <EmptyState icon={<Clock />} title="All free">
              {filteredGear ? `${filteredGear.name} is available all day.` : "Every item is available this day."}
            </EmptyState>
          ) : (
            <ul className="booking-list">
              {dayBookings.map((r) => (
                <li key={r.id}>
                  <button type="button" className={`booking kind-${r.kind}`} onClick={() => setEditing({ initial: r })}>
                    <span className="booking-main">
                      <strong>
                        {r.gearName}
                        {r.quantity > 1 && <span className="muted"> ×{r.quantity}</span>}
                      </strong>
                      <span>{fullRange(r)}</span>
                      {(r.customerName || r.note) && (
                        <span className="muted">{[r.customerName, r.note].filter(Boolean).join(" · ")}</span>
                      )}
                    </span>
                    <span className={`badge plain kind-${r.kind}`}>{RESERVATION_KIND_LABELS[r.kind]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {gear && gear.length > 0 && (
            <div className="avail">
              <div className="section-title">Availability this day</div>
              <ul>
                {dayAvailability.map(({ gear: g, info }) => (
                  <li key={g.id}>
                    <span className={`dot state-${info.state}`} aria-hidden />
                    <span className="avail-name">{g.name}</span>
                    <span className="avail-text">
                      {info.state === "free"
                        ? `${g.quantity > 1 ? `${g.quantity} free` : "Free"}`
                        : info.state === "full"
                          ? "Fully booked"
                          : g.quantity > 1 && info.minFree > 0
                            ? `${info.minFree} of ${g.quantity} free`
                            : `Booked ${info.ranges.map((x) => `${clock(x.from)}–${clock(x.to)}`).join(", ")}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {gear && gear.length === 0 && (
        <div style={{ marginTop: 16 }}>
          <EmptyState icon={<Package />} title="No equipment yet">
            Add equipment first, then you can book it here.
          </EmptyState>
        </div>
      )}

      {editing && gear && (
        <ReservationForm
          gear={gear}
          initial={editing.initial}
          preset={editing.preset}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setEditing(null);
            setSelected(saved.startAt.slice(0, 10));
            if (saved.startAt.slice(0, 7) !== `${year}-${String(month).padStart(2, "0")}`) {
              setYear(Number(saved.startAt.slice(0, 4)));
              setMonth(Number(saved.startAt.slice(5, 7)));
            } else load();
            onToast(editing.initial ? "Booking saved" : `${saved.gearName} booked`);
          }}
          onDeleted={() => {
            setEditing(null);
            load();
            onToast("Booking removed");
          }}
        />
      )}
    </>
  );
}
