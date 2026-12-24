/* =============================================================
 * "Work cards" part of the Videos page: every project card shown
 * on the website's work pages, filtered by category, with a quick
 * show/hide switch. Edit opens the side drawer (WorkForm.tsx).
 * ============================================================= */

import { useState } from "react";
import { Film, Play, Plus } from "lucide-react";
import type { MediaItem, WorkList } from "../../shared/admin-api";
import type { WorkItem } from "../../shared/schemas";
import { EmptyState, Select, Switch, type Option } from "./components";
import { assetUrl } from "./image";
import { bytes, plural } from "./format";

/** Sizes of the videos that ship with the website (filled in by admin/vite.config.ts) */
declare const __SITE_VIDEO_BYTES__: Record<string, number>;

type Props = {
  work: WorkList | null;
  /** The library, used to show each card's video size */
  videos: MediaItem[];
  error: string | null;
  category: string;
  onCategory: (slug: string) => void;
  publicSiteUrl: string;
  togglingId: string | null;
  onToggle: (item: WorkItem) => void;
  onEdit: (item: WorkItem) => void;
  onAdd: () => void;
};

function Cover({ item, size, publicSiteUrl }: { item: WorkItem; size?: number; publicSiteUrl: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className="wc-cover">
      {item.posterSrc && !broken ? (
        <img src={assetUrl(item.posterSrc, publicSiteUrl)} alt="" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <Film aria-hidden />
      )}
      {size !== undefined && (
        <span className="wc-size" title="Video size">
          {bytes(size)}
        </span>
      )}
      {item.videoSrc && (
        <span className="wc-play" aria-hidden>
          <Play fill="currentColor" />
        </span>
      )}
    </div>
  );
}

export default function WorkCards({ work, videos, error, category, onCategory, publicSiteUrl, togglingId, onToggle, onEdit, onAdd }: Props) {
  const items = work?.items ?? [];
  const options: Option<string>[] = [
    { value: "all", label: "All categories", hint: String(items.length) },
    ...(work?.categories ?? []).map((c) => ({
      value: c.slug,
      label: c.title,
      hint: String(items.filter((i) => i.categorySlug === c.slug).length),
    })),
  ];
  const rank = new Map((work?.categories ?? []).map((c, i) => [c.slug, i]));
  const shown = items
    .filter((i) => category === "all" || i.categorySlug === category)
    .sort(
      (a, b) =>
        (rank.get(a.categorySlug) ?? 0) - (rank.get(b.categorySlug) ?? 0) || a.sortOrder - b.sortOrder || a.id.localeCompare(b.id),
    );
  const sizeOf = (src: string | undefined) =>
    src ? (videos.find((v) => v.path === src)?.bytes ?? __SITE_VIDEO_BYTES__[src]) : undefined;
  const withVideo = shown.filter((i) => i.videoSrc).length;

  return (
    <section className="card">
      <div className="card-head">
        <div>
          <h2>Work cards</h2>
          <div className="sub">
            {work ? `${plural(shown.length, "card")} · ${withVideo} with a video` : "The projects on your website's work pages"}
          </div>
        </div>
        <button type="button" className="btn primary" onClick={onAdd} disabled={!work}>
          <Plus /> Add card
        </button>
      </div>
      <div className="toolbar">
        <Select value={category} options={options} onChange={onCategory} label="Category" />
      </div>

      {error ? (
        <div className="card-body">
          <p className="page-error">{error}</p>
        </div>
      ) : !work ? (
        <div className="card-body video-grid">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="skeleton" style={{ aspectRatio: "16 / 13" }} />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState icon={<Film />} title="No cards here yet">
          Press &quot;Add card&quot; to put your first video in this category.
        </EmptyState>
      ) : (
        <div className="card-body video-grid">
          {shown.map((item) => (
            <article key={item.id} className={`card video-card ${item.visible ? "" : "wc-hidden"}`}>
              <Cover key={item.posterSrc ?? ""} item={item} size={sizeOf(item.videoSrc)} publicSiteUrl={publicSiteUrl} />
              <div className="vc-body">
                <div className="vc-name" title={item.title}>
                  {item.title}
                </div>
                <div className="vc-meta">
                  {work.categories.find((c) => c.slug === item.categorySlug)?.title}
                  {item.year ? ` · ${item.year}` : ""}
                  {item.videoSrc ? "" : " · No video"}
                </div>
              </div>
              <div className="vc-actions wc-actions">
                <Switch
                  checked={item.visible}
                  disabled={togglingId === item.id}
                  onChange={() => onToggle(item)}
                  label={item.visible ? "Shown" : "Hidden"}
                />
                <button type="button" className="btn sm" onClick={() => onEdit(item)} aria-label={`Edit ${item.title}`}>
                  {item.videoSrc ? "Edit" : "Add video"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
