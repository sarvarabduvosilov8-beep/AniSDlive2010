"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { one, run, setSetting } from "@/lib/db";
import { createNotification } from "@/lib/queries";
import { clearCache } from "@/lib/cache";
import { driveInfo, driveDownloadUrl, driveIdFromKey } from "@/lib/providers/google-drive";

function str(formData: FormData, key: string): string {
  return String(formData.get(key) || "").trim();
}

function msg(text: string): string {
  return encodeURIComponent(text.slice(0, 500));
}

/** Google Drive OAuth sozlamalarini saqlash (env limiti to'lgani uchun DB'da) */
export async function saveDriveConfigAction(formData: FormData) {
  await requireAdmin();
  const clientId = str(formData, "client_id");
  const clientSecret = str(formData, "client_secret");
  const refreshToken = str(formData, "refresh_token");
  const folderId = str(formData, "folder_id");
  const clear = str(formData, "clear") === "1";

  try {
    if (clear) {
      await setSetting("gdrive_client_id", "");
      await setSetting("gdrive_client_secret", "");
      await setSetting("gdrive_refresh_token", "");
      await setSetting("gdrive_folder_id", "");
      redirect(`/admin/storage?drive=cleared`);
    }
    if (clientId) await setSetting("gdrive_client_id", clientId);
    if (clientSecret) await setSetting("gdrive_client_secret", clientSecret);
    if (refreshToken) await setSetting("gdrive_refresh_token", refreshToken);
    if (folderId) await setSetting("gdrive_folder_id", folderId);
  } catch (e: any) {
    if (e?.digest?.startsWith?.("NEXT_REDIRECT")) throw e;
    redirect(`/admin/storage?drive=err&dmsg=${msg(String(e?.message || e))}`);
  }

  const info = await driveInfo();
  revalidatePath("/admin/storage");
  if (info.ok) {
    redirect(
      `/admin/storage?drive=ok&dmsg=${msg(
        `${info.email || "ulandi"} · ${Math.round(Number(info.usageInDrive || 0) / 1024 ** 2)} MB ishlatilgan`
      )}`
    );
  }
  redirect(`/admin/storage?drive=err&dmsg=${msg(info.error || "Ulanish tekshiruvi muvaffaqiyatsiz")}`);
}

export async function testDriveAction() {
  await requireAdmin();
  const info = await driveInfo();
  redirect(
    `/admin/storage?drive=${info.ok ? "ok" : "err"}&dmsg=${msg(
      info.ok ? `${info.email || "ulandi"} · kvota ${Math.round(Number(info.usage || 0) / 1024 ** 2)} MB` : info.error || "xato"
    )}`
  );
}

export type SaveUploadResult = { ok: boolean; error?: string; episodeNumber?: number };

/**
 * Brauzer Google Drive'ga to'g'ridan-to'g'ri yuklagandan keyin qismni saqlaydi.
 * (Worker 100 MB / 128 MB limitini chetlab o'tish yo'li.)
 */
export async function saveUploadedEpisodeAction(input: {
  animeId: number;
  number?: number | null;
  title?: string;
  duration?: number | null;
  fileId: string;
  size: number;
  mimeType?: string;
  name?: string;
}): Promise<SaveUploadResult> {
  await requireAdmin();
  const animeId = Number(input?.animeId);
  if (!animeId) return { ok: false, error: "Anime topilmadi" };
  const fileId = driveIdFromKey(String(input?.fileId || ""));
  if (!fileId) return { ok: false, error: "Drive fayl ID olinmadi" };
  const size = Math.max(0, Number(input?.size || 0));

  const anime = await one<{ id: number; title: string; slug: string }>(
    "SELECT id, title, slug FROM anime WHERE id = ?",
    [animeId]
  );
  if (!anime) return { ok: false, error: "Anime topilmadi" };

  let number = Number(input?.number || 0);
  if (!number) {
    const row = await one<{ max: number | null }>(
      "SELECT MAX(number) AS max FROM episodes WHERE anime_id = ?",
      [animeId]
    );
    number = Number(row?.max || 0) + 1;
  }

  try {
    await run(
      `INSERT INTO episodes (anime_id, number, title, source, duration, storage_bucket, storage_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(anime_id, number) DO UPDATE SET title = excluded.title, source = excluded.source, duration = excluded.duration,
         storage_bucket = excluded.storage_bucket, storage_key = excluded.storage_key`,
      [
        animeId,
        number,
        (input?.title || "").trim() || null,
        driveDownloadUrl(fileId),
        input?.duration ? Number(input.duration) : null,
        "GDRIVE",
        fileId,
        Date.now(),
      ]
    );

    const epRow = await one<{ id: number }>(
      "SELECT id FROM episodes WHERE anime_id = ? AND number = ?",
      [animeId, number]
    );
    await run(
      "INSERT OR REPLACE INTO storage_files (bucket, key, size, content_type, anime_id, episode_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ["GDRIVE", fileId, size, input?.mimeType || "video/mp4", animeId, epRow?.id || null, Date.now()]
    );
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e) };
  }

  clearCache("eps:");
  revalidatePath(`/admin/anime/${animeId}`);
  revalidatePath(`/anime/${anime.slug}`);
  revalidatePath("/admin/storage");

  try {
    await createNotification(
      `Yangi qism: ${anime.title}`,
      `${number}-qism qo'shildi`,
      `/watch/${anime.slug}/${number}`
    );
  } catch {}

  try {
    const { postEpisodeToChannel } = await import("@/lib/telegram");
    await postEpisodeToChannel(
      { title: anime.title, slug: anime.slug, poster_id: null, code: null } as any,
      number
    );
  } catch {}

  return { ok: true, episodeNumber: number };
}

/** Drive faylini bevosita o'chirish (admin) */
export async function deleteDriveFileAction(formData: FormData) {
  await requireAdmin();
  const id = str(formData, "id");
  if (id) {
    const { driveDelete } = await import("@/lib/providers/google-drive");
    await driveDelete(id);
    await run("DELETE FROM storage_files WHERE key = ?", [id]);
  }
  revalidatePath("/admin/storage");
  redirect("/admin/storage?drive=deleted");
}
