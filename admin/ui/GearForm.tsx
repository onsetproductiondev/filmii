/* =============================================================
 * Add / edit one piece of equipment (side drawer).
 * The form is checked with the SAME schema the server uses, so
 * mistakes show next to the field before anything is sent.
 * ============================================================= */

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarPlus, ImagePlus, Trash2 } from "lucide-react";
import { GEAR_CATEGORIES, type Gear, type GearCategory } from "../../shared/schemas";
import { GearCreateSchema, GearUpdateSchema } from "../../shared/admin-api";
import { api, ApiError } from "./api";
import { ConfirmDialog, Drawer, Field, Select, Switch, type ConfirmRequest, type Option } from "./components";
import { CATEGORY_LABELS, clock, plural, shortDay } from "./format";
import { addDays, nowIst, RESERVATION_KIND_LABELS, type Reservation } from "../../shared/bookings";
import ReservationForm from "./ReservationForm";
import { normalizeSpec } from "../../shared/spec";
import { assetUrl, prepareImage, slugify } from "./image";

const CATEGORY_OPTIONS: Option<GearCategory>[] = GEAR_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABELS[c] }));

type Props = {
  /** undefined = adding new gear */
  initial?: Gear;
  defaultCategory: GearCategory;
  nextSortOrder: number;
  publicSiteUrl: string;
  onSaved: (gear: Gear) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
};

/* Form fields are kept as text while typing, then converted on save */
type FormState = {
  id: string;
  name: string;
  family: string;
  category: GearCategory;
  shortSpec: string;
  description: string;
  image: string;
  pricePerDay: string;
  pricePerHour: string;
  minHours: string;
  quantity: string;
  sortOrder: string;
  visible: boolean;
};

function toForm(g: Gear | undefined, nextSortOrder: number, defaultCategory: GearCategory): FormState {
  return {
    id: g?.id ?? "",
    name: g?.name ?? "",
    family: g?.family ?? "",
    category: g?.category ?? defaultCategory,
    shortSpec: g?.shortSpec ?? "",
    description: g?.description ?? "",
    image: g?.image ?? "",
    pricePerDay: String(g?.pricePerDay ?? 0),
    pricePerHour: String(g?.pricePerHour ?? 0),
    minHours: String(g?.minHours ?? 2),
    quantity: String(g?.quantity ?? 1),
    sortOrder: String(g?.sortOrder ?? nextSortOrder),
    visible: g?.visible ?? true,
  };
}

/** "2,500" or "2500" → 2500. Empty or invalid → NaN (the schema then reports it). */
const toInt = (text: string) => (text.trim() === "" ? Number.NaN : Number(text.replaceAll(",", "").trim()));

export default function GearForm({ initial, defaultCategory, nextSortOrder, publicSiteUrl, onSaved, onDeleted, onClose }: Props) {
  const isNew = !initial;
  const [form, setForm] = useState<FormState>(() => toForm(initial, nextSortOrder, defaultCategory));
  const [idTouched, setIdTouched] = useState(!isNew);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<"saving" | "uploading" | "deleting" | null>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  /* Upcoming bookings for this item (next 90 days) */
  const [bookings, setBookings] = useState<Reservation[] | null>(null);
  const [booking, setBooking] = useState<Reservation | "new" | null>(null);
  const loadBookings = useCallback(() => {
    if (!initial) return;
    const now = nowIst();
    api
      .listReservations({ from: now, to: addDays(now, 90), gearId: initial.id })
      .then(setBookings)
      .catch(() => setBookings([]));
  }, [initial]);
  useEffect(loadBookings, [loadBookings]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => {
      const next = { ...f, [key]: value };
      // While adding, the ID follows the name until it's edited by hand
      if (key === "name" && isNew && !idTouched) next.id = slugify(String(value));
      return next;
    });
    setErrors((e) => {
      if (!e[key]) return e;
      const rest = { ...e };
      delete rest[key];
      return rest;
    });
  };

  async function onPickImage(file: File | undefined) {
    if (!file) return;
    setMessage(null);
    setBusy("uploading");
    try {
      const { blob, name } = await prepareImage(file);
      const uploaded = await api.uploadImage(blob, name);
      set("image", uploaded.path);
    } catch (err) {
      setErrors((e) => ({ ...e, image: err instanceof Error ? err.message : "Upload failed" }));
    } finally {
      setBusy(null);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);

    const values = {
      id: form.id.trim(),
      name: form.name,
      family: form.family,
      category: form.category,
      shortSpec: normalizeSpec(form.shortSpec),
      description: form.description,
      image: form.image,
      pricePerDay: toInt(form.pricePerDay),
      pricePerHour: toInt(form.pricePerHour),
      minHours: toInt(form.minHours),
      quantity: toInt(form.quantity),
      sortOrder: toInt(form.sortOrder),
      visible: form.visible,
    };

    // Same check as the server, done here first for instant feedback
    const check = isNew ? GearCreateSchema.safeParse(values) : GearUpdateSchema.safeParse(values);
    if (!check.success) {
      const next: Record<string, string> = {};
      for (const issue of check.error.issues) next[String(issue.path[0] ?? "_")] ??= issue.message;
      if (next.image) next.image = "Upload a photo";
      setErrors(next);
      setMessage("Please fix the highlighted fields.");
      return;
    }

    setBusy("saving");
    try {
      const saved = isNew
        ? await api.createGear(GearCreateSchema.parse(values))
        : await api.updateGear(initial.id, GearUpdateSchema.parse(values));
      onSaved(saved);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fields) setErrors(err.fields);
        setMessage(err.message);
      } else {
        setMessage("Something went wrong. Try again.");
      }
    } finally {
      setBusy(null);
    }
  }

  function askDelete() {
    if (!initial) return;
    setConfirm({
      title: `Delete ${initial.name}?`,
      message: 'This removes it for good. To only take it off the website, switch "Show on website" off instead.',
      confirmLabel: "Delete",
      danger: true,
      onConfirm: async () => {
        setBusy("deleting");
        setMessage(null);
        try {
          await api.deleteGear(initial.id);
          onDeleted(initial.id);
        } catch (err) {
          setMessage(err instanceof Error ? err.message : "Delete failed");
        } finally {
          setBusy(null);
        }
      },
    });
  }

  const inputProps = (key: keyof FormState) => ({
    id: `gear-${key}`,
    className: "input",
    "aria-invalid": errors[key] ? true : undefined,
  });

  return (
    <>
      <Drawer
        as="form"
        onSubmit={onSubmit}
        title={isNew ? "Add equipment" : `Edit ${initial.name}`}
        subtitle={isNew ? "It shows on the website right after saving." : `ID: ${initial.id}`}
        onClose={onClose}
        locked={!!busy}
        footer={
          <>
            {message && (
              <p className="form-message" role="alert">
                {message}
              </p>
            )}
            {!isNew && (
              <button type="button" className="btn danger" onClick={askDelete} disabled={!!busy}>
                <Trash2 /> {busy === "deleting" ? "Deleting…" : "Delete"}
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn ghost" onClick={onClose} disabled={!!busy}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={!!busy}>
              {busy === "saving" ? "Saving…" : isNew ? "Add equipment" : "Save changes"}
            </button>
          </>
        }
      >
        {/* Photo */}
        <div className="photo-row">
          <div className="photo-preview" style={errors.image ? { borderColor: "var(--danger)" } : undefined}>
            {form.image ? <img src={assetUrl(form.image, publicSiteUrl)} alt="" /> : <span>No photo</span>}
          </div>
          <div className="actions">
            <label className="btn" aria-disabled={!!busy}>
              <ImagePlus />
              {busy === "uploading" ? "Uploading…" : form.image ? "Change photo" : "Upload photo"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={!!busy}
                onChange={(e) => {
                  void onPickImage(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <p className="hint">PNG with a transparent background looks best. Shrunk automatically.</p>
            {errors.image && <p className="field-error">{errors.image}</p>}
          </div>
        </div>

        <div className="section-title">Details</div>
        <div className="form-grid two">
          <Field label="Name" error={errors.name} htmlFor="gear-name">
            <input {...inputProps("name")} placeholder="Sony FX3" value={form.name} onChange={(e) => set("name", e.target.value)} />
          </Field>
          <Field label="Category" htmlFor="gear-category">
            <Select id="gear-category" value={form.category} options={CATEGORY_OPTIONS} onChange={(v) => set("category", v)} label="Category" />
          </Field>
          <Field label="Type" error={errors.family} htmlFor="gear-family">
            <input {...inputProps("family")} placeholder="Cinema camera" value={form.family} onChange={(e) => set("family", e.target.value)} />
          </Field>
          <Field
            label="Short spec (tags)"
            error={errors.shortSpec}
            hint='Separate tags with " . " or "," e.g. Full frame . 4K 120p'
            htmlFor="gear-shortSpec"
          >
            <input
              {...inputProps("shortSpec")}
              placeholder="Full frame . 4K 120p"
              value={form.shortSpec}
              onChange={(e) => set("shortSpec", e.target.value)}
              onBlur={(e) => set("shortSpec", normalizeSpec(e.target.value))}
            />
          </Field>
        </div>
        <Field label="Description" error={errors.description} htmlFor="gear-description">
          <textarea
            {...inputProps("description")}
            className="textarea"
            rows={3}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </Field>

        <div className="divider" />
        <div className="section-title">Rental</div>
        <div className="form-grid three">
          <Field label="Price per day" error={errors.pricePerDay} hint='0 = "On request". No GST.' htmlFor="gear-pricePerDay">
            <div className="affix">
              <span className="affix-icon">₹</span>
              <input {...inputProps("pricePerDay")} inputMode="numeric" value={form.pricePerDay} onChange={(e) => set("pricePerDay", e.target.value)} />
            </div>
          </Field>
          <Field label="Units owned" error={errors.quantity} htmlFor="gear-quantity">
            <input {...inputProps("quantity")} inputMode="numeric" value={form.quantity} onChange={(e) => set("quantity", e.target.value)} />
          </Field>
          <Field label="Order" error={errors.sortOrder} hint="Lower shows first" htmlFor="gear-sortOrder">
            <input {...inputProps("sortOrder")} inputMode="numeric" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
          </Field>
        </div>
        <div className="form-grid two">
          <Field label="Price per hour" error={errors.pricePerHour} hint="0 = not rented by the hour" htmlFor="gear-pricePerHour">
            <div className="affix">
              <span className="affix-icon">₹</span>
              <input {...inputProps("pricePerHour")} inputMode="numeric" value={form.pricePerHour} onChange={(e) => set("pricePerHour", e.target.value)} />
            </div>
          </Field>
          <Field
            label="Minimum hours"
            error={errors.minHours}
            hint={toInt(form.pricePerHour) > 0 ? `Shown as "minimum ${form.minHours || "?"} hours"` : "Used when hourly rent is on"}
            htmlFor="gear-minHours"
          >
            <input
              {...inputProps("minHours")}
              inputMode="numeric"
              value={form.minHours}
              disabled={!(toInt(form.pricePerHour) > 0)}
              onChange={(e) => set("minHours", e.target.value)}
            />
          </Field>
        </div>

        {isNew && (
          <Field label="ID (used in links, can't be changed later)" error={errors.id} htmlFor="gear-id">
            <input
              {...inputProps("id")}
              className="input mono"
              value={form.id}
              onChange={(e) => {
                setIdTouched(true);
                set("id", e.target.value.toLowerCase());
              }}
            />
          </Field>
        )}

        <div className="divider" />
        <Switch checked={form.visible} onChange={(v) => set("visible", v)} label="Show on website" />

        {!isNew && (
          <>
            <div className="divider" />
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <div>
                <div className="section-title">Availability</div>
                <p className="hint" style={{ marginTop: 4 }}>
                  Bookings and blocked time in the next 90 days.
                </p>
              </div>
              <button type="button" className="btn sm" onClick={() => setBooking("new")} disabled={!!busy}>
                <CalendarPlus /> Block dates
              </button>
            </div>
            {!bookings ? (
              <div className="skeleton" style={{ height: 40 }} />
            ) : bookings.length === 0 ? (
              <p className="hint">No bookings. {initial.name} shows as available every day on the website.</p>
            ) : (
              <div className="mini-bookings">
                {bookings.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`mini-booking kind-${b.kind}`}
                    onClick={() => setBooking(b)}
                    style={{ cursor: "pointer", textAlign: "left", font: "inherit", color: "inherit" }}
                  >
                    <span className="cell-main">
                      <strong>
                        {shortDay(b.startAt.slice(0, 10))}, {clock(b.startAt.slice(11))} → {shortDay(b.endAt.slice(0, 10))},{" "}
                        {clock(b.endAt.slice(11))}
                      </strong>
                      <span>
                        {plural(b.quantity, "unit")}
                        {b.customerName ? ` · ${b.customerName}` : ""}
                        {b.note ? ` · ${b.note}` : ""}
                      </span>
                    </span>
                    <span className={`badge plain kind-${b.kind}`}>{RESERVATION_KIND_LABELS[b.kind]}</span>
                  </button>
                ))}
              </div>
            )}
            <a className="hint" href={`#/calendar`} onClick={onClose} style={{ color: "var(--accent)" }}>
              Open the full calendar →
            </a>
          </>
        )}
      </Drawer>
      {booking && initial && (
        <ReservationForm
          gear={[initial]}
          initial={booking === "new" ? undefined : booking}
          preset={booking === "new" ? { gearId: initial.id, kind: "blocked" } : undefined}
          onClose={() => setBooking(null)}
          onSaved={() => {
            setBooking(null);
            loadBookings();
          }}
          onDeleted={() => {
            setBooking(null);
            loadBookings();
          }}
        />
      )}
      {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
