/* =============================================================
 * VIDEOS
 *   Storage    → space used and the upload limits
 *   Work cards → the projects on the website and their videos
 *   Upload     → clips (MP4 / WebM, max 25 MB each for now)
 *   Library    → preview, put on a work card, copy link, delete
 * Stored in Cloudflare KV until R2 is turned on.
 * ============================================================= */

import { useEffect, useRef, useState, type DragEvent } from "react";
import { Clapperboard, Copy, Info, Plus, Trash2, UploadCloud } from "lucide-react";
import { MAX_VIDEO_BYTES, type MediaItem, type WorkList } from "../../shared/admin-api";
import type { WorkItem } from "../../shared/schemas";
import { api } from "./api";
import { ConfirmDialog, EmptyState, Field, type ConfirmRequest } from "./components";
import { bytes, dateTime, plural } from "./format";
import type { ToastFn } from "./router";
import { checkVideoFile, VIDEO_ACCEPT } from "./video";
import WorkCards from "./WorkCards";
import WorkForm from "./WorkForm";

/** What the side drawer is showing */
type Editing = { item?: WorkItem; video?: MediaItem };

export default function VideosPage({ publicSiteUrl, onToast }: { publicSiteUrl: string; onToast: ToastFn }) {
  const [work, setWork] = useState<WorkList | null>(null);
  const [workError, setWorkError] = useState<string | null>(null);
  const [category, setCategory] = useState("all");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .listVideos()
      .then((list) => !cancelled && setItems(list))
      .catch((err: unknown) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load videos"));
    api
      .listWork()
      .then((list) => !cancelled && setWork(list))
      .catch((err: unknown) => !cancelled && setWorkError(err instanceof Error ? err.message : "Couldn't load work cards"));
    return () => {
      cancelled = true;
    };
  }, []);

  /** Adds or replaces one card in the list */
  const putCard = (saved: WorkItem) =>
    setWork((w) => (w ? { ...w, items: [...w.items.filter((i) => i.id !== saved.id), saved] } : w));

  async function toggleCard(item: WorkItem) {
    setTogglingId(item.id);
    try {
      const { id, ...rest } = item;
      const saved = await api.updateWork(id, { ...rest, visible: !item.visible });
      putCard(saved);
      onToast(saved.visible ? `${saved.title} is shown on the website` : `${saved.title} is hidden from the website`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Couldn't update", "error");
    } finally {
      setTogglingId(null);
    }
  }

  const uploading = progress !== null;

  async function upload(file: File | undefined) {
    if (!file || uploading) return;
    setUploadError(null);
    const problem = checkVideoFile(file);
    if (problem) {
      setUploadError(problem);
      return;
    }
    setProgress(0);
    try {
      const item = await api.uploadVideo(file, title || file.name.replace(/\.[^.]+$/, ""), setProgress);
      setItems((list) => [item, ...(list ?? [])]);
      setTitle("");
      onToast("Video uploaded");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setProgress(null);
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void upload(e.dataTransfer.files[0]);
  };

  async function copyLink(item: MediaItem) {
    try {
      await navigator.clipboard.writeText(item.path);
      onToast("Link copied");
    } catch {
      onToast(item.path);
    }
  }

  const totalBytes = (items ?? []).reduce((s, i) => s + i.bytes, 0);
  // KV free plan: 1 GB in total
  const quota = 1024 * 1024 * 1024;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Videos</h1>
          <p className="sub">{items ? `${plural(items.length, "video")} · ${bytes(totalBytes)} used` : "Loading…"}</p>
        </div>
      </div>

      <div className="stack">
        <section className="card" aria-label="Video storage">
          <div className="card-body stack">
            <div className="notice">
              <Info />
              <span>
                Free storage allows {bytes(MAX_VIDEO_BYTES)} per video and about 1 GB in total. For a longer showreel, export it at
                1080p (H.264) or upload it to YouTube / Vimeo. Bigger files will work once R2 storage is turned on.
              </span>
            </div>

            <div className="usage">
              <div className="usage-row">
                <span>Storage used by videos</span>
                <span className="num">{items ? `${bytes(totalBytes)} of ${bytes(quota)}` : error ? "Couldn't load" : "Loading…"}</span>
              </div>
              <div className="progress">
                <div style={{ width: `${Math.min(100, (totalBytes / quota) * 100)}%` }} />
              </div>
            </div>
          </div>
        </section>

        <WorkCards
          work={work}
          videos={items ?? []}
          error={workError}
          category={category}
          onCategory={setCategory}
          publicSiteUrl={publicSiteUrl}
          togglingId={togglingId}
          onToggle={(item) => void toggleCard(item)}
          onEdit={(item) => setEditing({ item })}
          onAdd={() => setEditing({})}
        />

        <section className="card">
          <div className="card-head">
            <div>
              <h2>Upload a video</h2>
              <div className="sub">MP4 or WebM, up to {bytes(MAX_VIDEO_BYTES)}</div>
            </div>
          </div>
          <div className="card-body stack">
            <Field label="Title (optional)" htmlFor="video-title" hint="Helps you find it later, e.g. “Showreel 2026 – 30s”.">
              <input id="video-title" className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} disabled={uploading} />
            </Field>

            <div
              className={`dropzone ${over ? "over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={onDrop}
            >
              <span className="dz-icon">
                <UploadCloud />
              </span>
              {uploading ? (
                <>
                  <strong>Uploading… {Math.round((progress ?? 0) * 100)}%</strong>
                  <div className="progress" style={{ maxWidth: 360 }}>
                    <div style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
                  </div>
                  <p>Keep this page open until it finishes.</p>
                </>
              ) : (
                <>
                  <strong>Upload a video</strong>
                  <p>Drag a file here, or</p>
                  <button type="button" className="btn primary" onClick={() => inputRef.current?.click()}>
                    Choose video
                  </button>
                </>
              )}
              <input
                ref={inputRef}
                type="file"
                accept={VIDEO_ACCEPT}
                hidden
                onChange={(e) => {
                  void upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
            {uploadError && (
              <p className="field-error" role="alert">
                {uploadError}
              </p>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Library</h2>
          </div>
          {error ? (
            <div className="card-body">
              <p className="page-error">{error}</p>
            </div>
          ) : !items ? (
            <div className="card-body video-grid">
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="skeleton" style={{ aspectRatio: "16 / 11" }} />
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState icon={<Clapperboard />} title="No videos yet">
              Upload your first clip above.
            </EmptyState>
          ) : (
            <div className="card-body video-grid">
              {items.map((item) => {
                const usedOn = (work?.items ?? []).filter((w) => w.videoSrc === item.path);
                return (
                <article key={item.key} className="card video-card">
                  <video src={item.path} controls preload="metadata" playsInline />
                  <div className="vc-body">
                    <div className="vc-name" title={item.name ?? item.key}>
                      {item.name ?? "Untitled video"}
                    </div>
                    <div className="vc-meta">
                      {bytes(item.bytes)} · {item.contentType === "video/webm" ? "WebM" : "MP4"} · {dateTime(item.createdAt)}
                    </div>
                    <div className="vc-meta">{usedOn.length ? `On card: ${usedOn.map((w) => w.title).join(", ")}` : "Not on a card yet"}</div>
                  </div>
                  <div className="vc-actions">
                    <button className="btn sm" onClick={() => setEditing({ video: item })} disabled={!work}>
                      <Plus /> Add to a card
                    </button>
                    <button className="btn sm icon" onClick={() => void copyLink(item)} aria-label="Copy link" title="Copy link">
                      <Copy />
                    </button>
                    <button
                      className="btn sm icon danger"
                      aria-label={`Delete ${item.name ?? "video"}`}
                      onClick={() =>
                        setConfirm({
                          title: "Delete this video?",
                          message: `"${item.name ?? item.key}" will be removed for good. Any page that uses its link will stop showing it.`,
                          confirmLabel: "Delete video",
                          danger: true,
                          onConfirm: async () => {
                            try {
                              await api.deleteMedia(item.key);
                              setItems((list) => (list ?? []).filter((i) => i.key !== item.key));
                              onToast("Video deleted");
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : "Couldn't delete", "error");
                            }
                          },
                        })
                      }
                    >
                      <Trash2 />
                    </button>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {editing && work && (
        <WorkForm
          initial={editing.item}
          startVideo={editing.video}
          defaultCategory={category !== "all" ? category : (work.categories[0]?.slug ?? "")}
          categories={work.categories}
          items={work.items}
          videos={items ?? []}
          publicSiteUrl={publicSiteUrl}
          onVideoUploaded={(video) => setItems((list) => [video, ...(list ?? [])])}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            putCard(saved);
            setEditing(null);
            onToast(`Saved ${saved.title}`);
          }}
          onDeleted={(id) => {
            setWork((w) => (w ? { ...w, items: w.items.filter((i) => i.id !== id) } : w));
            setEditing(null);
            onToast("Card deleted");
          }}
        />
      )}
      {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
