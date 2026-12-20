/* =============================================================
 * Add / edit one gear item.
 * The form is checked with the SAME schema the server uses, so
 * mistakes show next to the field before anything is sent.
 * ============================================================= */

import { useState, type FormEvent } from "react";
import { GEAR_CATEGORIES, type Gear, type GearCategory } from "../../shared/schemas";
import { GearCreateSchema, GearUpdateSchema } from "../../shared/admin-api";
import { api, ApiError } from "./api";
import { assetUrl, prepareImage, slugify } from "./image";

const CATEGORY_LABELS: Record<GearCategory, string> = {
  cameras: "Cameras",
  lenses: "Lenses",
  lighting: "Lighting",
  tripods: "Tripods",
  grip: "Grip",
};

type Props = {
  /** undefined = adding new gear */
  initial?: Gear;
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
  quantity: string;
  sortOrder: string;
  visible: boolean;
};

function toForm(g: Gear | undefined, nextSortOrder: number): FormState {
  return {
    id: g?.id ?? "",
    name: g?.name ?? "",
    family: g?.family ?? "",
    category: g?.category ?? "cameras",
    shortSpec: g?.shortSpec ?? "",
    description: g?.description ?? "",
    image: g?.image ?? "",
    pricePerDay: String(g?.pricePerDay ?? 0),
    quantity: String(g?.quantity ?? 1),
    sortOrder: String(g?.sortOrder ?? nextSortOrder),
    visible: g?.visible ?? true,
  };
}

/** "2,500" or "2500" → 2500. Empty or invalid → NaN (the schema then reports it). */
const toInt = (text: string) => (text.trim() === "" ? Number.NaN : Number(text.replaceAll(",", "").trim()));

export default function GearForm({ initial, nextSortOrder, publicSiteUrl, onSaved, onDeleted, onClose }: Props) {
  const isNew = !initial;
  const [form, setForm] = useState<FormState>(() => toForm(initial, nextSortOrder));
  const [idTouched, setIdTouched] = useState(!isNew);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<"saving" | "uploading" | "deleting" | null>(null);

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
      shortSpec: form.shortSpec,
      description: form.description,
      image: form.image,
      pricePerDay: toInt(form.pricePerDay),
      quantity: toInt(form.quantity),
      sortOrder: toInt(form.sortOrder),
      visible: form.visible,
    };

    // Same check as the server, done here first for instant feedback
    const check = isNew ? GearCreateSchema.safeParse(values) : GearUpdateSchema.safeParse(values);
    if (!check.success) {
      const next: Record<string, string> = {};
      for (const issue of check.error.issues) next[String(issue.path[0] ?? "_")] ??= issue.message;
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

  async function onDelete() {
    if (!initial) return;
    if (!window.confirm(`Delete "${initial.name}" for good?\n\nIf you only want it off the website, untick "Show on website" instead.`)) return;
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
  }

  const field = (key: keyof FormState) => ({
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby": errors[key] ? `${key}-error` : undefined,
  });
  const fieldError = (name: keyof FormState) =>
    errors[name] ? (
      <p className="field-error" id={`${name}-error`}>
        {errors[name]}
      </p>
    ) : null;

  return (
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form className="sheet" onSubmit={onSubmit} noValidate>
        <header className="sheet-head">
          <h2>{isNew ? "Add gear" : `Edit ${initial.name}`}</h2>
          <button type="button" className="btn ghost" onClick={onClose} disabled={!!busy}>
            Close
          </button>
        </header>

        <div className="sheet-body">
          {/* Photo */}
          <div className="photo-row">
            <div className="photo-preview">
              {form.image ? <img src={assetUrl(form.image, publicSiteUrl)} alt="" /> : <span>No photo</span>}
            </div>
            <div>
              <label className="btn" aria-disabled={!!busy}>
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
              <p className="hint">PNG with a transparent background looks best. It&apos;s shrunk automatically.</p>
              {fieldError("image")}
            </div>
          </div>

          <div className="grid-2">
            <label>
              Name
              <input value={form.name} onChange={(e) => set("name", e.target.value)} {...field("name")} />
              {fieldError("name")}
            </label>
            <label>
              Category
              <select value={form.category} onChange={(e) => set("category", e.target.value as GearCategory)}>
                {GEAR_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid-3">
            <label>
              Price per day (₹)
              <input
                inputMode="numeric"
                value={form.pricePerDay}
                onChange={(e) => set("pricePerDay", e.target.value)}
                {...field("pricePerDay")}
              />
              <span className="hint">0 shows &quot;Price on request&quot;. No GST.</span>
              {fieldError("pricePerDay")}
            </label>
            <label>
              Units owned
              <input inputMode="numeric" value={form.quantity} onChange={(e) => set("quantity", e.target.value)} {...field("quantity")} />
              {fieldError("quantity")}
            </label>
            <label>
              Order
              <input inputMode="numeric" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} {...field("sortOrder")} />
              <span className="hint">Lower shows first</span>
              {fieldError("sortOrder")}
            </label>
          </div>

          <div className="grid-2">
            <label>
              Type
              <input placeholder="Cinema camera" value={form.family} onChange={(e) => set("family", e.target.value)} {...field("family")} />
              {fieldError("family")}
            </label>
            <label>
              Short spec
              <input placeholder="Full frame · 4K 120p" value={form.shortSpec} onChange={(e) => set("shortSpec", e.target.value)} {...field("shortSpec")} />
              {fieldError("shortSpec")}
            </label>
          </div>

          <label>
            Description
            <textarea rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} {...field("description")} />
            {fieldError("description")}
          </label>

          {isNew && (
            <label>
              ID (used in links, can&apos;t be changed later)
              <input
                value={form.id}
                onChange={(e) => {
                  setIdTouched(true);
                  set("id", e.target.value.toLowerCase());
                }}
                {...field("id")}
              />
              {fieldError("id")}
            </label>
          )}

          <label className="check">
            <input type="checkbox" checked={form.visible} onChange={(e) => set("visible", e.target.checked)} />
            Show on website
          </label>
        </div>

        <footer className="sheet-foot">
          {message && <p className="form-message" role="alert">{message}</p>}
          <div className="sheet-actions">
            {!isNew && (
              <button type="button" className="btn danger" onClick={onDelete} disabled={!!busy}>
                {busy === "deleting" ? "Deleting…" : "Delete"}
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn ghost" onClick={onClose} disabled={!!busy}>
              Cancel
            </button>
            <button type="submit" className="btn primary" disabled={!!busy}>
              {busy === "saving" ? "Saving…" : isNew ? "Add gear" : "Save changes"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}