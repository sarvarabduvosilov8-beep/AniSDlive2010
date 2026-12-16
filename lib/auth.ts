import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { one, q, run } from "./db";

export const SESSION_COOKIE = "anisd_sid";
const SESSION_DAYS = 30;

export type SessionUser = {
  id: string;
  username: string;
  role: "admin" | "user";
  email: string | null;
  tg_id: string | null;
  tg_username: string | null;
  display_name: string | null;
  avatar_id: string | null;
  blocked: number;
  created_at: number;
};

/* ---------------- crypto helpers (WebCrypto: Node + Workers) ---------------- */

const enc = new TextEncoder();

export function randomId(bytes = 18): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  let s = "";
  for (const x of b) s += x.toString(16).padStart(2, "0");
  return s;
}

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function unb64(str: string): Uint8Array {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64url(bytes: Uint8Array): string {
  return b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(input));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function pbkdf2(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations,
      hash: "SHA-256",
    },
    key,
    256
  );
  return new Uint8Array(bits);
}

// Cloudflare Workers WebCrypto PBKDF2 100 000 iteratsiyadan ko'pini qo'llamaydi
// (aks holda "Pbkdf2 failed: iteration counts above 100000 are not supported").
const ITERATIONS = 100000;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${b64(salt)}$${b64(hash)}`;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(
  password: string,
  stored: string | null
): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Math.min(Number(parts[1]) || ITERATIONS, ITERATIONS);
  const salt = unb64(parts[2]);
  const expected = parts[3];
  const hash = await pbkdf2(password, salt, iterations);
  return timingSafeEqual(b64(hash), expected);
}

/* ---------------- users ---------------- */

export const USERNAME_RE = /^[A-Za-z0-9_.]{3,24}$/;

export function normalizeUsername(u: string) {
  return u.trim();
}

export async function findUserByUsername(username: string) {
  return one<SessionUser>(
    "SELECT id, username, role, email, tg_id, tg_username, display_name, blocked, created_at FROM users WHERE username = ? COLLATE NOCASE",
    [normalizeUsername(username)]
  );
}

export async function createUser(opts: {
  username: string;
  password?: string | null;
  role?: "admin" | "user";
  email?: string | null;
  tg_id?: string | null;
  tg_username?: string | null;
  display_name?: string | null;
}): Promise<SessionUser> {
  const username = normalizeUsername(opts.username);
  const existing = await findUserByUsername(username);
  if (existing) throw new Error("Bu username band");
  const id = randomId(12);
  const password_hash = opts.password ? await hashPassword(opts.password) : null;
  await run(
    `INSERT INTO users (id, username, password_hash, email, role, tg_id, tg_username, display_name, blocked, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      id,
      username,
      password_hash,
      opts.email || null,
      opts.role || "user",
      opts.tg_id || null,
      opts.tg_username || null,
      opts.display_name || null,
      Date.now(),
    ]
  );
  const user = await one<SessionUser>(
    "SELECT id, username, role, email, tg_id, tg_username, display_name, blocked, created_at FROM users WHERE id = ?",
    [id]
  );
  return user!;
}

export async function adminExists(): Promise<boolean> {
  const row = await one<{ n: number }>(
    "SELECT COUNT(*) AS n FROM users WHERE role = 'admin'"
  );
  return Number(row?.n || 0) > 0;
}

/* ---------------- sessions ---------------- */

export async function createSession(userId: string) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await sha256Hex(token);
  const now = Date.now();
  await run(
    "INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    [tokenHash, userId, now, now + SESSION_DAYS * 86400000]
  );
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await run("DELETE FROM sessions WHERE token = ?", [await sha256Hex(token)]);
  }
  store.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await one<SessionUser & { expires_at: number }>(
    `SELECT u.id, u.username, u.role, u.email, u.tg_id, u.tg_username, u.display_name, u.avatar_id, u.blocked, u.created_at, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ?`,
    [tokenHash]
  );
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    await run("DELETE FROM sessions WHERE token = ?", [tokenHash]);
    return null;
  }
  if (Number(row.blocked) === 1) return null;
  const { expires_at, ...user } = row;
  return user;
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "admin") redirect("/");
  return user;
}

export async function changePassword(userId: string, newPassword: string) {
  const hash = await hashPassword(newPassword);
  await run("UPDATE users SET password_hash = ? WHERE id = ?", [hash, userId]);
  await run("DELETE FROM sessions WHERE user_id = ?", [userId]);
}

export async function countUsers(): Promise<number> {
  const rows = await q<{ n: number }>("SELECT COUNT(*) AS n FROM users");
  return Number(rows[0]?.n || 0);
}
