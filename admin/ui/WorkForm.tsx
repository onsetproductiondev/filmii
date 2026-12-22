/* =============================================================
 * Add / edit one work card (side drawer).
 *   1. Video: upload a new one or choose one from the library
 *   2. Cover: taken from the video automatically; can be changed
 *      to another moment of the video or to an uploaded photo
 *   3. Text: only the title is needed, the rest is optional
 * Checked with the SAME schema the server uses.
 * ============================================================= */

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, Film, ImagePlus, Trash2, UploadCloud, X } from "lucide-react";
import { WorkInputSchema, type MediaItem, type WorkInput } from "../../shared/admin-api";
import type { WorkCategory, WorkItem } from "../../shared/schemas";
import { api, ApiError } from "./api";
import { ConfirmDialog, Drawer, Field, Select, Switch, type ConfirmRequest, type Option } from "./components";
import { assetUrl, prepareImage } from "./image";
import { captureFrame, checkVideoFile, frameOf, VIDEO_ACCEPT } from "./video";

/** Same colours, in the same order, as the website's cards */
const COLORS: { value: string; name: string }[] = [
  { value: "#D92323", name: "Red" },
  { value: "#EFECE6", name: "Cream" },
  { value: "#15803D", name: "Green" },
  { value: "#1D4ED8", name: "Blue" },
  { value: "#5B21B6", name: "Purple" },
];

type Props = {
  /** undefined = adding a new card */
  initial?: WorkItem;
  /** Video to start with (from "Add to a card" in the library) */
  startVideo?: MediaItem;
  defaultCategory: string;
  categories: WorkCategory[];
  items: WorkItem[];
  videos: MediaItem[];
  publicSiteUrl: string;
  onVideoUploaded: (item: MediaItem) => void;
  onSaved: (item: WorkItem) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
};

type FormState = {
  categorySlug: string;
  title: string;
  subtitle: string;
  videoSrc: string;
  posterSrc: string;
  client: string;
  headline: string;
  year: string;
  description: string;
  role: string;
  channels: string;
  accent: string;
  link: string;
  sortOrder: string;
  visible: boolean;
};

const optional = (text: string) => text.trim() || undefined;

export default function WorkForm({
  initial,
  startVideo,
  defaultCategory,
  categories,
  items,
  videos,
  publicSiteUrl,
  onVideoUploaded,
  onSaved,
  onDeleted,
  onClose,
}: Props) {
  const isNew = !initial;
  /** New cards go to the end of their category */
  const lastPlace = (slug: string) => String(Math.max(0, ...items.filter((i) => i.categorySlug === slug).map((i) => i.sortOrder)) + 10);

  const [form, setForm] = useState<FormState>(() => ({
    categorySlug: initial?.categorySlug ?? defaultCategory,
    title: initial?.title ?? startVideo?.name?.replace(/\.[^.]+$/, "") ?? "",
    subtitle: initial?.subtitle ?? "",
    videoSrc: initial?.videoSrc ?? startVideo?.path ?? "",
    posterSrc: initial?.posterSrc ?? "",
    client: initial?.client ?? "",
    headline: initial?.headline ?? "",
    year: initial?.year ?? String(new Date().getFullYear()),
    description: initial?.description ?? "",
    role: initial?.role ?? "",
    channels: initial?.channels ?? "",
    accent: initial?.accent ?? "",
    link: initial?.link ?? "",
    sortOrder: initial ? String(initial.sortOrder) : lastPlace(defaultCategory),
    visible: initial?.visible ?? true,
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<"saving" | "deleting" | "video" | "cover" | null>(null);
  const [progress, setProgress] = useState(0);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const [coverBroken, setCoverBroken] = useState(false);
  const playerRef = useRef<HTMLVideoElement>(null);

  const clearError = (key: string) => {
    setMessage(null);
    setErrors((e) => {
      if (!e[key]) return e;
      const rest = { ...e };
      delete rest[key];
      return rest;
    });
  };
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    clearError(key);
  };
  const fail = (key: string, err: unknown) => setErrors((e) => ({ ...e, [key]: err instanceof Error ? err.message : "Something went wrong" }));

  /* ---------- Cover ---------- */

  async function saveCover(picture: File) {
    const { blob, name } = await prepareImage(picture);
    const uploaded = await api.uploadImage(blob, name, "work");
    setCoverBroken(false);
    set("posterSrc", uploaded.path);
  }

  async function changeCover(getPicture: () => Promise<File>) {
    setBusy("cover");
    clearError("posterSrc");
    try {
      await saveCover(await getPicture());
    } catch (err) {
      fail("posterSrc", err);
    } finally {
      setBusy(null);
    }
  }

  /* ---------- Video ---------- */

  function chooseVideo(path: string) {
    if (!path || path === form.videoSrc) return;
    set("videoSrc", path);
    // Only uploaded videos can be read here; the site's own files keep their cover
    if (path.startsWith("/media/")) void changeCover(() => captureFrame(path));
  }

  async function uploadVideo(file: File | undefined) {
    if (!file) return;
    const problem = checkVideoFile(file);
    if (problem) {
      setErrors((e) => ({ ...e, videoSrc: problem }));
      return;
    }
    clearError("videoSrc");
    setProgress(0);
    setBusy("video");
    let item: MediaItem;
    try {
      item = await api.uploadVideo(file, form.title || file.name.replace(/\.[^.]+$/, ""), setProgress);
    } catch (err) {
      fail("videoSrc", err);
      setBusy(null);
      return;
    }
    onVideoUploaded(item);
    set("videoSrc", item.path);
    setForm((f) => (f.title ? f : { ...f, title: item.name ?? "" }));

    // Use the file on this computer for the cover: no need to download it again
    const local = URL.createObjectURL(file);
    await changeCover(() => captureFrame(local));
    URL.revokeObjectURL(local);
  }

  // Card opened from the library: make its cover right away
  const started = useRef(false);
  useEffect(() => {
    if (!startVideo || started.current) return;
    started.current = true;
    void changeCover(() => captureFrame(startVideo.path));
    // only once, when the drawer opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- Save / delete ---------- */

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage(null);

    const categoryTitle = categories.find((c) => c.slug === form.categorySlug)?.title ?? "Project";
    const values: Record<keyof WorkInput, unknown> = {
      categorySlug: form.categorySlug,
      title: form.title,
      subtitle: optional(form.subtitle) ?? [categoryTitle, form.year.trim()].filter(Boolean).join(" · "),
      videoSrc: optional(form.videoSrc),
      posterSrc: optional(form.posterSrc),
      client: optional(form.client),
      headline: optional(form.headline),
      year: optional(form.year),
      description: optional(form.description),
      stats: initial?.stats, // not edited here, just kept
      role: optional(form.role),
      channels: optional(form.channels),
      accent: optional(form.accent),
      link: optional(form.link),
      sortOrder: form.sortOrder.trim() === "" ? Number.NaN : Number(form.sortOrder),
      visible: form.visible,
    };
    const check = WorkInputSchema.safeParse(values);
    if (!check.success) {
      const next: Record<string, string> = {};
      for (const issue of check.error.issues) next[String(issue.path[0] ?? "_")] ??= issue.message;
      if (next.link) next.link = "Use a full link that starts with https://";
      setErrors(next);
      setMessage("Please fix the highlighted fields.");
      return;
    }

    setBusy("saving");
    try {
      onSaved(isNew ? await api.createWork(check.data) : await api.updateWork(initial.id, check.data));
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      setMessage(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setBusy(null);
    }
  }

  function askDelete() {
    if (!initial) return;
    setConfirm({
      title: `Delete "${initial.title}"?`,
      message: 'The card is removed from the website for good. Its video stays in your library. To only take it off the website, switch "Show on website" off instead.',
      confirmLabel: "Delete card",
      danger: true,
      onConfirm: async () => {
        setBusy("deleting");
        try {
          await api.deleteWork(initial.id);
          onDeleted(initial.id);
        } catch (err) {
          setMessage(err instanceof Error ? err.message : "Delete failed");
          setBusy(null);
        }
      },
    });
  }

  /* ---------- Fields ---------- */

  const input = (key: Exclude<keyof FormState, "visible">) => ({
    id: `work-${key}`,
    className: "input",
    "aria-invalid": errors[key] ? true : undefined,
    value: form[key],
    onChange: (e: { target: { value: string } }) => set(key, e.target.value),
  });

  const videoOptions: Option<string>[] = [
    { value: "", label: videos.length ? "Choose from library…" : "Library is empty" },
    ...videos.map((v) => ({ value: v.path, label: v.name ?? "Untitled video" })),
  ];
  const inLibrary = videos.some((v) => v.path === form.videoSrc);
  const uploaded = form.videoSrc.startsWith("/media/");

  return (
    <>
      <Drawer
        as="form"
        onSubmit={onSubmit}
        title={isNew ? "Add work card" : `Edit ${initial.title}`}
        subtitle="Changes show on the website within about 30 seconds."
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
              {busy === "saving" ? "Saving…" : isNew ? "Add card" : "Save changes"}
            </button>
          </>
        }
      >
        {/* Video */}
        <div className="section-title">Video</div>
        <div className="work-media">
          {form.videoSrc ? (
            <video
              key={form.videoSrc}
              ref={playerRef}
              src={assetUrl(form.videoSrc, publicSiteUrl)}
              controls
              playsInline
              preload="metadata"
            />
          ) : (
            <span className="work-media-empty">
              <Film />
              No video yet. The card shows &quot;Film coming soon&quot;.
            </span>
          )}
        </div>
        {busy === "video" ? (
          <div className="stack" style={{ gap: 8 }} role="status">
            <span className="hint">{progress < 1 ? `Uploading… ${Math.round(progress * 100)}%` : "Saving the video…"}</span>
            <div className="progress">
              <div style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          </div>
        ) : (
          <div className="work-actions">
            <label className="btn" aria-disabled={!!busy}>
              <UploadCloud /> {form.videoSrc ? "Upload another" : "Upload video"}
              <input
                type="file"
                accept={VIDEO_ACCEPT}
                hidden
                disabled={!!busy}
                onChange={(e) => {
                  void uploadVideo(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <Select
              value={inLibrary ? form.videoSrc : ""}
              options={videoOptions}
              onChange={chooseVideo}
              label="Video from the library"
              disabled={!!busy || videos.length === 0}
            />
            {form.videoSrc && (
              <button type="button" className="btn ghost" onClick={() => set("videoSrc", "")} disabled={!!busy}>
                <X /> Remove
              </button>
            )}
          </div>
        )}
        {errors.videoSrc ? <p className="field-error">{errors.videoSrc}</p> : <p className="hint">MP4 (H.264) works everywhere. Up to 25 MB.</p>}

        <div className="divider" />

        {/* Cover */}
        <div className="section-title">Cover picture</div>
        <div className="work-cover-row">
          <div className="work-cover">
            {form.posterSrc && !coverBroken ? (
              <img src={assetUrl(form.posterSrc, publicSiteUrl)} alt="Cover" onError={() => setCoverBroken(true)} />
            ) : (
              <span>No cover</span>
            )}
          </div>
          <div className="work-cover-side">
            {uploaded && (
              <button
                type="button"
                className="btn"
                disabled={!!busy}
                onClick={() =>
                  void changeCover(async () => {
                    if (!playerRef.current) throw new Error("The video hasn't loaded yet.");
                    return frameOf(playerRef.current);
                  })
                }
              >
                <Camera /> Use this moment
              </button>
            )}
            <label className="btn" aria-disabled={!!busy}>
              <ImagePlus /> Upload photo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                disabled={!!busy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void changeCover(() => Promise.resolve(file));
                  e.target.value = "";
                }}
              />
            </label>
            <p className="hint">
              {busy === "cover"
                ? "Making the cover…"
                : uploaded
                  ? 'Pause the video where it looks best, then press "Use this moment".'
                  : "Shown on the card before the film plays."}
            </p>
            {errors.posterSrc && <p className="field-error">{errors.posterSrc}</p>}
          </div>
        </div>

        <div className="divider" />

        {/* Text */}
        <div className="section-title">Details</div>
        <div className="form-grid two">
          <Field label="Title" error={errors.title} hint="Printed big on the card" htmlFor="work-title">
            <input {...input("title")} placeholder="Midnight Drive" maxLength={120} />
          </Field>
          <Field label="Category" error={errors.categorySlug} htmlFor="work-categorySlug">
            <Select
              id="work-categorySlug"
              value={form.categorySlug}
              options={categories.map((c) => ({ value: c.slug, label: c.title }))}
              onChange={(slug) => {
                set("categorySlug", slug);
                if (slug !== form.categorySlug) set("sortOrder", initial?.categorySlug === slug ? String(initial.sortOrder) : lastPlace(slug));
              }}
              label="Category"
            />
          </Field>
          <Field label="Artist / client (optional)" error={errors.client} htmlFor="work-client">
            <input {...input("client")} placeholder="Artist name" />
          </Field>
          <Field label="Year (optional)" error={errors.year} htmlFor="work-year">
            <input {...input("year")} inputMode="numeric" maxLength={4} />
          </Field>
          <Field label="Your role (optional)" error={errors.role} htmlFor="work-role">
            <input {...input("role")} placeholder="Direction, DOP, Grade" />
          </Field>
          <Field label="Where it was released (optional)" error={errors.channels} htmlFor="work-channels">
            <input {...input("channels")} placeholder="YouTube · Instagram" />
          </Field>
        </div>
        <Field label="Short line (optional)" error={errors.headline} hint="Shown under the name" htmlFor="work-headline">
          <input {...input("headline")} placeholder="One night, one car, one take" />
        </Field>
        <Field label="Description (optional)" error={errors.description} htmlFor="work-description">
          <textarea {...input("description")} className="textarea" rows={3} />
        </Field>
        <Field label="Link to the full film (optional)" error={errors.link} hint="YouTube, Vimeo or Instagram. Good for films over 25 MB." htmlFor="work-link">
          <input {...input("link")} type="url" placeholder="https://youtube.com/watch?v=…" />
        </Field>

        <div className="divider" />

        <div className="form-grid two">
          <div className="field">
            <span className="label">Card colour</span>
            <div className="swatches" role="group" aria-label="Card colour">
              <button type="button" className="swatch auto" aria-pressed={form.accent === ""} onClick={() => set("accent", "")}>
                Auto
              </button>
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  className="swatch"
                  style={{ background: c.value }}
                  aria-label={c.name}
                  title={c.name}
                  aria-pressed={form.accent.toUpperCase() === c.value}
                  onClick={() => set("accent", c.value)}
                />
              ))}
            </div>
          </div>
          <Field label="Order" error={errors.sortOrder} hint="Lower shows first. Use 1 to put it in front." htmlFor="work-sortOrder">
            <input {...input("sortOrder")} inputMode="numeric" />
          </Field>
        </div>

        <Switch checked={form.visible} onChange={(v) => set("visible", v)} label="Show on website" />
      </Drawer>
      {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
