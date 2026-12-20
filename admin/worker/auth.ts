/* =============================================================
 * ADMIN LOGIN (email + password, no card needed)
 *
 * How it stays safe:
 *   - The password is never stored. Only a salted PBKDF2 hash is
 *     kept, as a Cloudflare SECRET (never in the code or GitHub).
 *   - After login the browser gets a signed session cookie:
 *       HttpOnly  → page scripts can't read it
 *       Secure    → only sent over HTTPS
 *       SameSite=Strict → other websites can't use it
 *     The signature (HMAC-SHA256 with SESSION_SECRET) means it
 *     can't be forged or edited.
 *   - Changing the password logs out every session automatically.
 *   - Wrong passwords: 5 per IP per 15 minutes, then locked out.
 *     A global limit (30 per 15 minutes) stops attacks spread over
 *     many IPs.
 *   - Missing settings = nobody gets in ("fails closed").
 *
 * Secrets (set once with `npx wrangler secret put <NAME> --config admin/wrangler.jsonc`):
 *   ADMIN_EMAIL          the one allowed email
 *   ADMIN_PASSWORD_HASH  made by: npm run admin:password
 *   SESSION_SECRET       made by: npm run admin:password
 *
 * If Cloudflare Access is added later (needs a card), it simply
 * sits in front as an extra lock. Nothing here needs to change.
 * ============================================================= */

import { eq, sql } from "drizzle-orm";
import type { DB } from "../../db/content";
import { loginAttempts } from "../../db/schema";

export interface AuthEnv {
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD_HASH?: string;
  SESSION_SECRET?: string;
}

export interface Admin {
  email: string;
}

export class AuthError extends Error {
  constructor(
    public readonly status: 401 | 403 | 429 | 500,
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

/* ---------- Settings ---------- */

export const SESSION_COOKIE = "__Host-admin_session";
const SESSION_DAYS = 7;

const IP_MAX_FAILURES = 5;
const GLOBAL_MAX_FAILURES = 30;
const LOCK_WINDOW_MS = 15 * 60 * 1000;

/** Workers allow at most 100,000 PBKDF2 rounds; 30,000 keeps login inside the free CPU limit. */
export const PBKDF2_ITERATIONS = 30_000;
const MAX_ITERATIONS = 100_000;

/* ---------- Small crypto helpers ---------- */

const enc = new TextEncoder();

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (const b of arr) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4);
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Compares two byte arrays without leaking where they differ through timing. */
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

/** Makes "pbkdf2-sha256$<rounds>$<salt>$<hash>" (used by scripts/admin-password.ts). */
export async function hashPassword(password: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, iterations);
  return `pbkdf2-sha256$${iterations}$${b64url(salt)}$${b64url(hash)}`;
}

const DUMMY_SALT = new Uint8Array(16);

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  const iterations = Number(parts[1]);
  if (parts.length !== 4 || parts[0] !== "pbkdf2-sha256" || !Number.isInteger(iterations) || iterations < 1 || iterations > MAX_ITERATIONS) {
    throw new AuthError(500, "ADMIN_PASSWORD_HASH is not valid. Make a new one with: npm run admin:password");
  }
  const salt = fromB64url(parts[2] ?? "");
  const expected = fromB64url(parts[3] ?? "");
  const actual = await pbkdf2(password, salt, iterations);
  return sameBytes(actual, expected);
}

/* ---------- Settings check ---------- */

type ReadyEnv = Required<Pick<AuthEnv, "ADMIN_EMAIL" | "ADMIN_PASSWORD_HASH" | "SESSION_SECRET">>;

function requireSettings(env: AuthEnv): ReadyEnv {
  const { ADMIN_EMAIL, ADMIN_PASSWORD_HASH, SESSION_SECRET } = env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD_HASH || !SESSION_SECRET) {
    throw new AuthError(500, "Admin login is not set up yet (ADMIN_EMAIL, ADMIN_PASSWORD_HASH, SESSION_SECRET)");
  }
  if (SESSION_SECRET.length < 32) throw new AuthError(500, "SESSION_SECRET is too short. Make a new one with: npm run admin:password");
  return { ADMIN_EMAIL, ADMIN_PASSWORD_HASH, SESSION_SECRET };
}

/* ---------- Session cookie ----------
 * Value: <payload>.<signature>
 * payload = base64url({ e: email, x: expiry ms, p: password fingerprint })
 * The fingerprint changes when the password changes, which ends old sessions.
 */

type SessionPayload = { e: string; x: number; p: string };

async function passwordFingerprint(env: ReadyEnv): Promise<string> {
  return b64url(await hmac(env.SESSION_SECRET, `pw:${env.ADMIN_PASSWORD_HASH}`)).slice(0, 16);
}

async function createSessionValue(env: ReadyEnv, email: string): Promise<string> {
  const payload: SessionPayload = { e: email, x: Date.now() + SESSION_DAYS * 86_400_000, p: await passwordFingerprint(env) };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = b64url(await hmac(env.SESSION_SECRET, body));
  return `${body}.${sig}`;
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

export function sessionCookie(value: string): string {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DAYS * 86_400}`;
}

export const clearSessionCookie = `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

/** Checks the session cookie on every protected request. */
export async function authenticate(request: Request, env: AuthEnv): Promise<Admin> {
  const ready = requireSettings(env);
  const raw = readCookie(request, SESSION_COOKIE);
  if (!raw) throw new AuthError(401, "Not logged in");

  const [body, sig] = raw.split(".");
  if (!body || !sig) throw new AuthError(401, "Not logged in");

  const expected = await hmac(ready.SESSION_SECRET, body);
  let given: Uint8Array;
  try {
    given = fromB64url(sig);
  } catch {
    throw new AuthError(401, "Not logged in");
  }
  if (!sameBytes(expected, given)) throw new AuthError(401, "Not logged in");

  let payload: SessionPayload;
  try {
    payload = JSON.parse(new TextDecoder().decode(fromB64url(body))) as SessionPayload;
  } catch {
    throw new AuthError(401, "Not logged in");
  }

  if (typeof payload.x !== "number" || payload.x < Date.now()) throw new AuthError(401, "Your login has expired. Please log in again.");
  if (payload.p !== (await passwordFingerprint(ready))) throw new AuthError(401, "The password was changed. Please log in again.");
  if (typeof payload.e !== "string" || payload.e !== ready.ADMIN_EMAIL.trim().toLowerCase()) {
    throw new AuthError(401, "Not logged in");
  }

  return { email: payload.e };
}

/* ---------- Lockout ---------- */

async function lockedFor(db: DB, key: string, max: number, now: number): Promise<number> {
  const row = await db.select().from(loginAttempts).where(eq(loginAttempts.key, key)).get();
  if (!row || now - row.windowStart > LOCK_WINDOW_MS) return 0;
  return row.failures >= max ? row.windowStart + LOCK_WINDOW_MS - now : 0;
}

async function recordFailure(db: DB, key: string, now: number): Promise<void> {
  // One atomic statement: start a new window if the old one is over, else add 1
  await db
    .insert(loginAttempts)
    .values({ key, failures: 1, windowStart: now })
    .onConflictDoUpdate({
      target: loginAttempts.key,
      set: {
        failures: sql`CASE WHEN ${now} - ${loginAttempts.windowStart} > ${LOCK_WINDOW_MS} THEN 1 ELSE ${loginAttempts.failures} + 1 END`,
        windowStart: sql`CASE WHEN ${now} - ${loginAttempts.windowStart} > ${LOCK_WINDOW_MS} THEN ${now} ELSE ${loginAttempts.windowStart} END`,
      },
    });
}

/* ---------- Login ---------- */

export async function login(
  db: DB,
  env: AuthEnv,
  request: Request,
  input: { email: string; password: string },
): Promise<{ admin: Admin; cookie: string }> {
  const ready = requireSettings(env);
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const ipKey = `ip:${ip}`;
  const now = Date.now();

  const wait = Math.max(await lockedFor(db, ipKey, IP_MAX_FAILURES, now), await lockedFor(db, "global", GLOBAL_MAX_FAILURES, now));
  if (wait > 0) {
    throw new AuthError(429, `Too many wrong attempts. Try again in ${Math.ceil(wait / 60_000)} minute(s).`);
  }

  const email = input.email.trim().toLowerCase();
  const emailOk = email === ready.ADMIN_EMAIL.trim().toLowerCase();
  // Always check the password, even for a wrong email, so timing doesn't reveal the email
  let passwordOk: boolean;
  if (emailOk) {
    passwordOk = await verifyPassword(input.password, ready.ADMIN_PASSWORD_HASH);
  } else {
    await pbkdf2(input.password, DUMMY_SALT, PBKDF2_ITERATIONS);
    passwordOk = false;
  }

  if (!emailOk || !passwordOk) {
    await recordFailure(db, ipKey, now);
    await recordFailure(db, "global", now);
    // Same message either way: never say which part was wrong
    throw new AuthError(401, "Wrong email or password");
  }

  await db.delete(loginAttempts).where(eq(loginAttempts.key, ipKey));
  return { admin: { email }, cookie: sessionCookie(await createSessionValue(ready, email)) };
}