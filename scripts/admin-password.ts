/* =============================================================
 * Makes the admin login secrets.
 *
 *   npm run admin:password
 *
 * Asks for the password twice (hidden while typing) and prints:
 *   ADMIN_PASSWORD_HASH  → the password, hashed (the password itself is never stored)
 *   SESSION_SECRET       → a random key that signs login cookies
 *
 * Then store each one as a Cloudflare secret (paste when asked):
 *   npx wrangler secret put ADMIN_PASSWORD_HASH --config admin/wrangler.jsonc
 *   npx wrangler secret put SESSION_SECRET      --config admin/wrangler.jsonc
 *
 * To change the password later, run this again and update only
 * ADMIN_PASSWORD_HASH. Every logged-in session ends automatically.
 * ============================================================= */

import { hashPassword } from "../admin/worker/auth";

const MIN_LENGTH = 12;

/** Reads a line without showing what's typed. Works in PowerShell, cmd and macOS/Linux terminals. */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) {
      reject(new Error("Run this in a terminal (it needs to read the password from the keyboard)."));
      return;
    }
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";

    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          // Ctrl+C
          stdout.write("\n");
          process.exit(1);
        }
        if (ch === "\u007f" || ch === "\b") {
          value = value.slice(0, -1);
          continue;
        }
        value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

function randomSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Buffer.from(bytes).toString("base64url");
}

async function main() {
  console.log("\nAdmin password for the Onset Production panel.");
  console.log(`Use at least ${MIN_LENGTH} characters. A short sentence is easy to remember and strong.\n`);

  const first = await askHidden("New password: ");
  if (first.length < MIN_LENGTH) {
    console.error(`\n✖ Too short. Use at least ${MIN_LENGTH} characters.`);
    process.exit(1);
  }
  const second = await askHidden("Type it again: ");
  if (first !== second) {
    console.error("\n✖ The two passwords don't match. Nothing was changed.");
    process.exit(1);
  }

  const hash = await hashPassword(first);

  console.log("\n✔ Done. Store these as Cloudflare secrets (copy each value when wrangler asks for it):\n");
  console.log("ADMIN_PASSWORD_HASH");
  console.log(`  ${hash}\n`);
  console.log("SESSION_SECRET   (only needed the first time; keep the old one when just changing the password)");
  console.log(`  ${randomSecret()}\n`);
  console.log("Commands:");
  console.log("  npx wrangler secret put ADMIN_PASSWORD_HASH --config admin/wrangler.jsonc");
  console.log("  npx wrangler secret put SESSION_SECRET      --config admin/wrangler.jsonc");
  console.log("  npx wrangler secret put ADMIN_EMAIL         --config admin/wrangler.jsonc\n");
  console.log("Don't save these values in the project folder or on GitHub.\n");
}

void main();