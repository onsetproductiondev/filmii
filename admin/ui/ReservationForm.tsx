/* =============================================================
 * Add / edit one calendar booking (side drawer).
 *   - equipment, units, type (rental / maintenance / blocked)
 *   - start + end date & time, with quick lengths (2 h, 4 h, 1 day…)
 *   - optional customer, phone, note
 * The server refuses a booking that needs more units than the
 * studio owns at that time; the message shows here.
 * ============================================================= */

import { useMemo, useState, type FormEvent } from "react";
import { Trash2 } from "lucide-react";
import type { Gear } from "../../shared/schemas";
import {
  addHours,
  RESERVATION_KIND_LABELS,
  RESERVATION_KINDS,
  ReservationInputSchema,
  TIME_SLOTS,
  toMinutes,
  type Reservation,
  type ReservationKind,
} from "../../shared/bookings";
import { api, ApiError } from "./api";
import { ConfirmDialog, DateTimeInput, Drawer, Field, Select, type ConfirmRequest, type Option } from "./components";
import { CATEGORY_LABELS, plural } from "./format";

const KIND_OPTIONS: Option<ReservationKind>[] = RESERVATION_KINDS.map((k) => ({
  value: k,
  label: RESERVATION_KIND_LABELS[k],
  icon: <span className={`dot kind-${k}`} aria-hidden />,
  hint: k === "rental" ? "out with a customer" : k === "maintenance" ? "repair / cleaning" : "not available",
}));

const QUICK: { label: string; hours: number }[] = [
  { label: "2 h", hours: 2 },
  { label: "4 h", hours: 4 },
  { label: "8 h", hours: 8 },
  { label: "1 day", hours: 24 },
  { label: "2 days", hours: 48 },
  { label: "3 days", hours: 72 },
  { label: "1 week", hours: 168 },
];

type Props = {
  gear: Gear[];
  /** Editing an existing booking */
  initial?: Reservation;
  /** New booking: preset equipment and start time */
  preset?: { gearId?: string; startAt?: string; kind?: ReservationKind };
  onClose: () => void;
  onSaved: (r: Reservation) => void;
  onDeleted: (id: number) => void;
};

export default function ReservationForm({ gear, initial, preset, onClose, onSaved, onDeleted }: Props) {
  const isNew = !initial;
  const startDefault = initial?.startAt ?? preset?.startAt ?? `${new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10)}T10:00`;

  const [gearId, setGearId] = useState(initial?.gearId ?? preset?.gearId ?? gear[0]?.id ?? "");
  const [quantity, setQuantity] = useState(String(initial?.quantity ?? 1));
  const [kind, setKind] = useState<ReservationKind>(initial?.kind ?? preset?.kind ?? "rental");
  const [startAt, setStartAt] = useState(startDefault);
  const [endAt, setEndAt] = useState(initial?.endAt ?? addHours(startDefault, 24));
  const [customerName, setCustomerName] = useState(initial?.customerName ?? "");
  const [customerPhone, setCustomerPhone] = useState(initial?.customerPhone ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const selected = gear.find((g) => g.id === gearId);
  const gearOptions: Option<string>[] = useMemo(
    () => gear.map((g) => ({ value: g.id, label: g.name, hint: `${CATEGORY_LABELS[g.category]} · ${plural(g.quantity, "unit")}` })),
    [gear],
  );
  const lengthHours = (toMinutes(endAt) - toMinutes(startAt)) / 60;

  const clear = (key: string) =>
    setErrors((e) => {
      if (!e[key]) return e;
      const rest = { ...e };
      delete rest[key];
      return rest;
    });

  /* Moving the start keeps the same length */
  const moveStart = (next: string) => {
    const keep = lengthHours > 0 ? lengthHours : 24;
    setStartAt(next);
    setEndAt(addHours(next, keep));
    clear("startAt");
    clear("endAt");
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const parsed = ReservationInputSchema.safeParse({
      gearId,
      quantity: Number(quantity),
      startAt,
      endAt,
      kind,
      customerName,
      customerPhone,
      note,
      enquiryId: initial?.enquiryId ?? null,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0] ?? "_")] ??= issue.message;
      setErrors(next);
      setMessage("Please fix the highlighted fields.");
      return;
    }
    setBusy(true);
    try {
      const saved = isNew ? await api.createReservation(parsed.data) : await api.updateReservation(initial.id, parsed.data);
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      setMessage(err instanceof Error ? err.message : "Couldn't save");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Drawer
        as="form"
        onSubmit={onSubmit}
        title={isNew ? "Add booking" : "Edit booking"}
        subtitle={initial?.enquiryId ? `From order #${initial.enquiryId}` : "Blocks the equipment on the website calendar"}
        onClose={onClose}
        locked={busy}
        footer={
          <>
            {message && (
              <p className="form-message" role="alert">
                {message}
              </p>
            )}
            {!isNew && (
              <button
                type="button"
                className="btn danger"
                disabled={busy}
                onClick={() =>
                  setConfirm({
                    title: "Remove this booking?",
                    message: "The equipment shows as available again for this time.",
                    confirmLabel: "Remove booking",
                    danger: true,
                    onConfirm: async () => {
                      try {
                        await api.deleteReservation(initial.id);
                        onDeleted(initial.id);
                      } catch (err) {
                        setMessage(err instanceof Error ? err.message : "Couldn't remove");
                      }
                    },
                  })
                }
              >
                <Trash2 /> Remove
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={busy || gear.length === 0}>
              {busy ? "Saving…" : isNew ? "Add booking" : "Save changes"}
            </button>
          </>
        }
      >
        <div className="section-title">What</div>
        <div className="form-grid two">
          <Field label="Equipment" error={errors.gearId} htmlFor="res-gear">
            <Select id="res-gear" value={gearId} options={gearOptions} onChange={(v) => (setGearId(v), clear("gearId"), clear("quantity"))} label="Equipment" />
          </Field>
          <Field label="Type" htmlFor="res-kind">
            <Select id="res-kind" value={kind} options={KIND_OPTIONS} onChange={setKind} label="Type" />
          </Field>
        </div>
        <Field
          label="Units"
          error={errors.quantity}
          hint={selected ? `The studio owns ${plural(selected.quantity, "unit")}.` : undefined}
          htmlFor="res-qty"
        >
          <input
            id="res-qty"
            className="input"
            inputMode="numeric"
            style={{ maxWidth: 140 }}
            value={quantity}
            onChange={(e) => (setQuantity(e.target.value.replace(/\D/g, "").slice(0, 2)), clear("quantity"))}
            aria-invalid={errors.quantity ? true : undefined}
          />
        </Field>

        <div className="divider" />
        <div className="section-title">When</div>
        <Field label="Starts" error={errors.startAt} htmlFor="res-start">
          <DateTimeInput id="res-start" value={startAt} onChange={moveStart} times={TIME_SLOTS} invalid={!!errors.startAt} />
        </Field>
        <Field
          label="Ends (available again from)"
          error={errors.endAt}
          hint={lengthHours > 0 ? `Length: ${lengthHours % 24 === 0 ? plural(lengthHours / 24, "day") : plural(Math.round(lengthHours * 10) / 10, "hour")}` : undefined}
          htmlFor="res-end"
        >
          <DateTimeInput
            id="res-end"
            value={endAt}
            onChange={(v) => (setEndAt(v), clear("endAt"))}
            times={TIME_SLOTS}
            invalid={!!errors.endAt}
          />
        </Field>
        <div className="chips" role="group" aria-label="Quick length">
          {QUICK.map((q) => (
            <button
              key={q.label}
              type="button"
              className="chip"
              aria-pressed={lengthHours === q.hours}
              onClick={() => (setEndAt(addHours(startAt, q.hours)), clear("endAt"))}
            >
              {q.label}
            </button>
          ))}
        </div>

        <div className="divider" />
        <div className="section-title">Details (optional)</div>
        <div className="form-grid two">
          <Field label={kind === "rental" ? "Customer" : "Who / where"} error={errors.customerName} htmlFor="res-name">
            <input id="res-name" className="input" maxLength={80} value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
          </Field>
          <Field label="Phone" error={errors.customerPhone} htmlFor="res-phone">
            <input
              id="res-phone"
              className="input"
              inputMode="tel"
              maxLength={20}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
            />
          </Field>
        </div>
        <Field label="Note" error={errors.note} hint="Only visible in the admin panel." htmlFor="res-note">
          <textarea id="res-note" className="textarea" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Drawer>
      {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
