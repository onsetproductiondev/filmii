/* =============================================================
 * Video helpers for the admin panel:
 *   - checkVideoFile → friendly message when a file can't be used
 *   - captureFrame   → a still from a video, used as the card cover
 * ============================================================= */

import { MAX_VIDEO_BYTES } from "../../shared/admin-api";
import { bytes } from "./format";

export const VIDEO_ACCEPT = "video/mp4,video/webm,video/quicktime";

/** null = fine, otherwise what's wrong */
export function checkVideoFile(file: File): string | null {
  if (!/^video\/(mp4|webm|quicktime)$/.test(file.type) && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) {
    return "Choose an MP4 or WebM video.";
  }
  if (file.size > MAX_VIDEO_BYTES) {
    return `This video is ${bytes(file.size)}. The limit is ${bytes(MAX_VIDEO_BYTES)} for now. Export a shorter or smaller version (e.g. 1080p, H.264).`;
  }
  return null;
}

/** The frame a <video> is showing right now, as a picture file. */
export async function frameOf(video: HTMLVideoElement): Promise<File> {
  if (!video.videoWidth || video.readyState < 2) throw new Error("The video hasn't loaded yet. Try again in a moment.");
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't read this video frame.");
  ctx.drawImage(video, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("Couldn't read this video frame.");
  return new File([blob], "cover.jpg", { type: "image/jpeg" });
}

/** Loads a video in the background and takes a frame about 1 second in. */
export function captureFrame(src: string): Promise<File> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const done = (finish: () => void) => {
      window.clearTimeout(timer);
      video.onloadeddata = video.onseeked = video.onerror = null;
      finish();
      video.removeAttribute("src");
      video.load();
    };
    const fail = () => done(() => reject(new Error("This browser can't play this video. Export it as MP4 (H.264) so every visitor can watch it.")));
    const timer = window.setTimeout(fail, 20_000);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onerror = fail;
    video.onloadeddata = () => {
      // Audio only, or a codec this browser can't show
      if (!video.videoWidth) return fail();
      video.onseeked = () => {
        const frame = frameOf(video);
        void frame.then(
          (file) => done(() => resolve(file)),
          (err: unknown) => done(() => reject(err instanceof Error ? err : new Error("Couldn't read this video frame."))),
        );
      };
      video.currentTime = Number.isFinite(video.duration) ? Math.min(1, video.duration / 3) : 0.1;
    };
    video.src = src;
  });
}
