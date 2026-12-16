"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { run, q, one } from "@/lib/db";

function str(formData: FormData, key: string): string {
  return String(formData.get(key) || "").trim();
}

export async function assignSeasonAction(formData: FormData) {
  await requireAdmin();
  const animeId = Number(str(formData, "anime_id"));
  const season = Number(str(formData, "season"));
  const from = Number(str(formData, "from"));
  const to = Number(str(formData, "to"));
  if (!animeId || !season || !from || !to || from > to) {
    redirect(`/admin/anime/${animeId}?e=season`);
  }
  await run(
    "UPDATE episodes SET season = ? WHERE anime_id = ? AND number >= ? AND number <= ?",
    [season, animeId, from, to]
  );
  const { revalidatePath } = await import("next/cache");
  const { clearCache } = await import("@/lib/cache");
  clearCache("eps:");
  revalidatePath(`/admin/anime/${animeId}`);
  redirect(`/admin/anime/${animeId}?ok=season`);
}

export async function clearSeasonsAction(formData: FormData) {
  await requireAdmin();
  const animeId = Number(str(formData, "anime_id"));
  if (!animeId) return;
  await run("UPDATE episodes SET season = NULL WHERE anime_id = ?", [animeId]);
  const { revalidatePath } = await import("next/cache");
  const { clearCache } = await import("@/lib/cache");
  clearCache("eps:");
  revalidatePath(`/admin/anime/${animeId}`);
  redirect(`/admin/anime/${animeId}?ok=season-cleared`);
}