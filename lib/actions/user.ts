"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { isFavorite, getUserFavorites, markAllNotificationsRead } from "@/lib/queries";
import { run } from "@/lib/db";

export async function toggleFavoriteAction(formData: FormData) {
  const user = await getCurrentUser();
  const slug = String(formData.get("slug") || "");
  if (!user) redirect(`/login?next=${encodeURIComponent(`/anime/${slug}`)}`);

  const animeId = Number(formData.get("anime_id") || 0);
  if (!animeId) return;

  if (await isFavorite(user.id, animeId)) {
    await run("DELETE FROM favorites WHERE user_id = ? AND anime_id = ?", [
      user.id,
      animeId,
    ]);
  } else {
    await run(
      "INSERT OR IGNORE INTO favorites (user_id, anime_id, created_at) VALUES (?, ?, ?)",
      [user.id, animeId, Date.now()]
    );
  }

  revalidatePath(`/anime/${slug}`);
  revalidatePath("/me");
  revalidatePath("/me/watchlist");
}

export async function submitCommentAction(formData: FormData) {
  const user = await getCurrentUser();
  const slug = String(formData.get("slug") || "");
  if (!user) redirect(`/login?next=${encodeURIComponent(`/anime/${slug}`)}`);

  const animeId = Number(formData.get("anime_id") || 0);
  const body = String(formData.get("body") || "").trim().slice(0, 4000);
  const spoiler = formData.get("spoiler") ? 1 : 0;
  const ratingRaw = Number(formData.get("rating") || 0);
  const rating =
    Number.isFinite(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 10
      ? Math.round(ratingRaw)
      : null;

  if (!animeId || !body) {
    redirect(`/anime/${slug}#reviews`);
  }

  await run(
    `INSERT INTO comments (anime_id, user_id, rating, body, spoiler, hidden, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)
     ON CONFLICT(anime_id, user_id) DO UPDATE SET
       rating = excluded.rating,
       body = excluded.body,
       spoiler = excluded.spoiler,
       created_at = excluded.created_at`,
    [animeId, user.id, rating, body, spoiler, Date.now()]
  );

  revalidatePath(`/anime/${slug}`);
  revalidatePath("/reviews");
  revalidatePath("/me");
}

export async function deleteOwnCommentAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const id = Number(formData.get("id") || 0);
  const slug = String(formData.get("slug") || "");
  if (id) {
    await run("DELETE FROM comments WHERE id = ? AND user_id = ?", [id, user.id]);
  }
  revalidatePath(`/anime/${slug}`);
  revalidatePath("/me");
}

export async function requestAnimeAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login?next=/me");
  const title = String(formData.get("title") || "").trim().slice(0, 200);
  const note = String(formData.get("note") || "").trim().slice(0, 1000);
  if (!title) redirect("/me?e=request");
  await run(
    "INSERT INTO requests (user_id, tg_username, title, note, status, created_at) VALUES (?, ?, ?, ?, 'new', ?)",
    [user.id, user.tg_username || null, title, note || null, Date.now()]
  );
  revalidatePath("/me");
  revalidatePath("/admin/requests");
  redirect("/me?ok=request");
}

export async function removeFavoriteAction(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const animeId = Number(formData.get("anime_id") || 0);
  await run("DELETE FROM favorites WHERE user_id = ? AND anime_id = ?", [
    user.id,
    animeId,
  ]);
  revalidatePath("/me/watchlist");
  revalidatePath("/me");
}

export async function markAllNotificationsReadAction() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  await markAllNotificationsRead(user.id);
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
}

export async function listMyFavorites() {
  const user = await getCurrentUser();
  if (!user) return [];
  return getUserFavorites(user.id);
}
