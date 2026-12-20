/* =============================================================
 * VIDEOS — upload clips (MP4 / WebM, max 25 MB each for now),
 * preview them, copy the link for the website, delete.
 * Stored in Cloudflare KV until R2 is turned on.
 * ============================================================= */

import { useEffect, useRef, useState, type DragEvent } from "react";
import { Clapperboard, Copy, Info, Trash2, UploadCloud } from "lucide-react";
import { MAX_VIDEO_BYTES, type MediaItem } from "../../shared/admin-api";
import { api } from "./api";
import { ConfirmDialog, EmptyState, Field, type ConfirmRequest } from "./components";
import { bytes, dateTime, plural } from "./format";
import type { ToastFn } from "./router";

const ACCEPT = "video/mp4,video/webm,video/quicktime";

export default function VideosPage({ onToast }: { onToast: ToastFn }) {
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
    return () => {
      cancelled = true;
    };
  }, []);

  const uploading = progress !== null;

  async function upload(file: File | undefined) {
    if (!file || uploading) return;
    setUploadError(null);
    if (!/^video\/(mp4|webm|quicktime)$/.test(file.type) && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) {
      setUploadError("Choose an MP4 or WebM video.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setUploadError(`This video is ${bytes(file.size)}. The limit is ${bytes(MAX_VIDEO_BYTES)} for now. Export a shorter or smaller version (e.g. 1080p, H.264).`);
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
                accept={ACCEPT}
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
                <span className="num">
                  {bytes(totalBytes)} of {bytes(quota)}
                </span>
              </div>
              <div className="progress">
                <div style={{ width: `${Math.min(100, (totalBytes / quota) * 100)}%` }} />
              </div>
            </div>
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
              {items.map((item) => (
                <article key={item.key} className="card video-card">
                  <video src={item.path} controls preload="metadata" playsInline />
                  <div className="vc-body">
                    <div className="vc-name" title={item.name ?? item.key}>
                      {item.name ?? "Untitled video"}
                    </div>
                    <div className="vc-meta">
                      {bytes(item.bytes)} · {item.contentType === "video/webm" ? "WebM" : "MP4"} · {dateTime(item.createdAt)}
                    </div>
                    <div className="vc-path" title={item.path}>
                      {item.path}
                    </div>
                  </div>
                  <div className="vc-actions">
                    <button className="btn sm" onClick={() => void copyLink(item)}>
                      <Copy /> Copy link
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
              ))}
            </div>
          )}
        </section>
      </div>

      {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
    </>
  );
}
