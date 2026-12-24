/* Builds the admin panel (admin/ui) into admin/dist,
 * which the admin Worker serves. Run: npm run admin:build */
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** { "/showcase_video.mp4": 6888604, … } so the admin can show the size of the website's own videos */
const publicDir = new URL("../public/", import.meta.url);
const siteVideoBytes = Object.fromEntries(
  readdirSync(publicDir)
    .filter((name) => /\.(mp4|webm)$/i.test(name))
    .map((name) => [`/${name}`, statSync(new URL(encodeURIComponent(name), publicDir)).size]),
);

export default defineConfig({
  root: fileURLToPath(new URL("./ui", import.meta.url)),
  plugins: [react()],
  define: { __SITE_VIDEO_BYTES__: JSON.stringify(siteVideoBytes) },
  build: {
    outDir: fileURLToPath(new URL("./dist", import.meta.url)),
    emptyOutDir: true,
    sourcemap: false,
  },
});