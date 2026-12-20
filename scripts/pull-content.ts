/* =============================================================
 * Saves the latest site content into src/generated/content.json
 * so every build starts with up-to-date gear (no empty flash).
 *
 * Runs automatically before `npm run build` and `npm run dev`
 * (the "prebuild" / "predev" scripts in package.json).
 *
 *   1. Download https://onsetproduction.filmss.workers.dev/api/content
 *      (or CONTENT_URL if set) and validate it.
 *   2. If that fails, keep the copy already saved in the project.
 *   3. If there is no valid copy, build one from the hard-coded data.
 *
 * It NEVER makes the build fail because the database is down:
 * the live site fetches fresh data in the browser anyway.
 * Set CONTENT_STRICT=1 to make a failed download stop the build.
 *
 * The file is only rewritten when the content actually changed,
 * so Git doesn't show a change on every build.
 * ============================================================= */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { ContentSnapshotSchema, type ContentSnapshot } from "../shared/schemas";
import { seedSnapshot } from "./seed-data";

const CONTENT_URL = process.env.CONTENT_URL ?? "https://onsetproduction.filmss.workers.dev/api/content";
const STRICT = process.env.CONTENT_STRICT === "1";
const OUT = resolve(import.meta.dirname, "../src/generated/content.json");

/** Content without the timestamp, for "did anything change?" */
const fingerprint = (s: ContentSnapshot) => JSON.stringify({ ...s, generatedAt: "" });

function readSaved(): ContentSnapshot | null {
  if (!existsSync(OUT)) return null;
  try {
    const parsed = ContentSnapshotSchema.safeParse(JSON.parse(readFileSync(OUT, "utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function save(snapshot: ContentSnapshot) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${JSON.stringify(snapshot, null, 2)}\n`);
}

async function download(): Promise<ContentSnapshot> {
  const res = await fetch(CONTENT_URL, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!(res.headers.get("Content-Type") ?? "").includes("application/json")) {
    throw new Error("the reply was not JSON (is the public Worker deployed?)");
  }
  const parsed = ContentSnapshotSchema.safeParse(await res.json());
  if (!parsed.success) throw new Error(`the content failed validation: ${parsed.error.message}`);
  return parsed.data;
}

async function main() {
  const saved = readSaved();

  try {
    const live = await download();
    if (saved && fingerprint(saved) === fingerprint(live)) {
      console.log(`✔ Content is up to date (${live.gear.length} gear).`);
      return;
    }
    save(live);
    console.log(`✔ Saved latest content: ${live.gear.length} gear, ${live.workCategories.length} work categories.`);
    return;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    if (STRICT) {
      console.error(`✖ Couldn't download content from ${CONTENT_URL}: ${reason}`);
      process.exit(1);
    }
    console.warn(`⚠ Couldn't download content from ${CONTENT_URL}: ${reason}`);
  }

  if (saved) {
    console.warn("  Using the copy already saved in src/generated/content.json.");
    return;
  }

  save(seedSnapshot());
  console.warn("  No saved copy found: built one from the hard-coded data in src/lib and src/data.");
}

void main();