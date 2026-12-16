"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  adminExists,
  createSession,
  createUser,
  destroySession,
  findUserByUsername,
  normalizeUsername,
  USERNAME_RE,
  verifyPassword,
} from "@/lib/auth";
import { one, run } from "@/lib/db";

function safeNext(v: FormDataEntryValue | null): string {
  const s = String(v || "/");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/";
}

export async function loginAction(formData: FormData) {
  const username = normalizeUsername(String(formData.get("username") || ""));
  const password = String(formData.get("password") || "");
  const next = safeNext(formData.get("next"));

  if (!username || !password) {
    redirect(`/login?e=bad&next=${encodeURIComponent(next)}`);
  }

  const row = await one<{ id: string; password_hash: string | null; blocked: number }>(
    "SELECT id, password_hash, blocked FROM users WHERE username = ? COLLATE NOCASE",
    [username]
  );

  if (!row || !(await verifyPassword(password, row.password_hash))) {
    redirect(`/login?e=bad&next=${encodeURIComponent(next)}`);
  }
  if (Number(row.blocked) === 1) {
    redirect(`/login?e=blocked`);
  }

  await createSession(row.id);
  redirect(next);
}

export async function signupAction(formData: FormData) {
  const username = normalizeUsername(String(formData.get("username") || ""));
  const password = String(formData.get("password") || "");
  const password2 = String(formData.get("password2") || "");
  const email = String(formData.get("email") || "").trim();

  if (!USERNAME_RE.test(username)) redirect("/signup?e=username");
  if (password.length < 8) redirect("/signup?e=short");
  if (password !== password2) redirect("/signup?e=match");
  if (await findUserByUsername(username)) redirect("/signup?e=exists");

  const user = await createUser({
    username,
    password,
    email: email || null,
  });
  await createSession(user.id);
  redirect("/me");
}

export async function setupAction(formData: FormData) {
  if (await adminExists()) redirect("/login?e=setup");

  const username = normalizeUsername(String(formData.get("username") || ""));
  const password = String(formData.get("password") || "");
  const password2 = String(formData.get("password2") || "");

  if (!USERNAME_RE.test(username)) redirect("/setup?e=username");
  if (password.length < 8) redirect("/setup?e=short");
  if (password !== password2) redirect("/setup?e=match");

  const user = await createUser({ username, password, role: "admin" });
  await createSession(user.id);
  redirect("/admin");
}

export async function logoutAction() {
  await destroySession();
  revalidatePath("/", "layout");
  redirect("/");
}

export async function updateOwnPasswordAction(formData: FormData) {
  const { getCurrentUser, changePassword } = await import("@/lib/auth");
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const current = String(formData.get("current") || "");
  const next = String(formData.get("password") || "");
  const next2 = String(formData.get("password2") || "");

  const row = await one<{ password_hash: string | null }>(
    "SELECT password_hash FROM users WHERE id = ?",
    [user.id]
  );
  if (!(await verifyPassword(current, row?.password_hash || null))) {
    redirect("/me/settings?e=bad");
  }
  if (next.length < 8) redirect("/me/settings?e=short");
  if (next !== next2) redirect("/me/settings?e=match");

  await changePassword(user.id, next);
  await run("DELETE FROM sessions WHERE user_id = ?", [user.id]);
  redirect("/login?e=changed");
}

/* ------------------------------ avatar ------------------------------ */

const AVATAR_MAX = 3 * 1024 * 1024;

export async function updateAvatarAction(formData: FormData) {
  const { getCurrentUser, randomId } = await import("@/lib/auth");
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const file = formData.get("avatar");
  if (!file || typeof file === "string") redirect("/me/settings?e=avatar");
  const f = file as File;
  if (!f.size) redirect("/me/settings?e=avatar");
  if (!f.type.startsWith("image/")) redirect("/me/settings?e=avatar");
  if (f.size > AVATAR_MAX) redirect("/me/settings?e=avatar-big");

  const bytes = new Uint8Array(await f.arrayBuffer());
  const id = randomId(12);
  try {
    await run("INSERT INTO posters (id, mime, data, created_at) VALUES (?, ?, ?, ?)", [
      id,
      f.type,
      bytes,
      Date.now(),
    ]);
    await run("UPDATE users SET avatar_id = ? WHERE id = ?", [id, user.id]);
  } catch {
    redirect("/me/settings?e=avatar");
  }
  revalidatePath("/", "layout");
  revalidatePath("/me");
  revalidatePath("/me/settings");
  redirect("/me/settings?ok=avatar");
}

export async function removeAvatarAction() {
  const { getCurrentUser } = await import("@/lib/auth");
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await run("UPDATE users SET avatar_id = NULL WHERE id = ?", [user.id]);
  revalidatePath("/", "layout");
  revalidatePath("/me");
  redirect("/me/settings?ok=avatar-removed");
}
