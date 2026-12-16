"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireAdmin, randomId, hashPassword } from "@/lib/auth";
import { one, q, run, setSetting, getSetting } from "@/lib/db";
import { createNotification } from "@/lib/queries";
import { archiveId, slugify } from "@/lib/format";
import { clearCache } from "@/lib/cache";
import {
  postAnimeToChannel,
  registerCommands,
  registerMenuButton,
  registerWebhook,
  tgCall,
} from "@/lib/telegram";

function str(formData: FormData, key: string): string {
  return String(formData.get(key) || "").trim();
}

function num(formData: FormData, key: string): number | null {
  const v = Number(str(formData, key));
  return Number.isFinite(v) && str(formData, key) !== "" ? v : null;
}

async function savePoster(formData: FormData, key: string): Promise<string | null> {
  const file = formData.get(key);
  if (!file || typeof file === "string") return null;
  const f = file as File;
  if (!f.size) return null;
  if (!f.type.startsWith("image/")) throw new Error("Faqat rasm yuklash mumkin");
  if (f.size > 5 * 1024 * 1024) throw new Error("Rasm 5 MB dan kichik bo'lishi kerak");
  const id = randomId(12);
  const bytes = new Uint8Array(await f.arrayBuffer());
  await run("INSERT INTO posters (id, mime, data, created_at) VALUES (?, ?, ?, ?)", [
    id,
    f.type,
    bytes,
    Date.now(),
  ]);
  return id;
}

async function uniqueSlug(base: string, ignoreId?: number): Promise<string> {
  let slug = slugify(base) || `anime-${Date.now()}`;
  let candidate = slug;
  let i = 2;
  while (true) {
    const row = await one<{ id: number }>("SELECT id FROM anime WHERE slug = ?", [candidate]);
    if (!row || (ignoreId && Number(row.id) === ignoreId)) return candidate;
    candidate = `${slug}-${i++}`;
  }
}

async function nextCode(): Promise<string> {
  const row = await one<{ max: number | null }>(
    "SELECT MAX(CAST(code AS INTEGER)) AS max FROM anime WHERE code IS NOT NULL AND code GLOB '[0-9]*'"
  );
  const max = Number(row?.max || 0);
  return String(max >= 101 ? max + 1 : 101);
}

async function setGenres(animeId: number, genreIds: number[]) {
  await run("DELETE FROM anime_genres WHERE anime_id = ?", [animeId]);
  for (const gid of genreIds) {
    if (!gid) continue;
    await run("INSERT OR IGNORE INTO anime_genres (anime_id, genre_id) VALUES (?, ?)", [
      animeId,
      gid,
    ]);
  }
}

function genreIds(formData: FormData): number[] {
  return formData
    .getAll("genres")
    .map((v) => Number(v))
    .filter((n) => Number.isFinite(n) && n > 0);
}

/* ------------------------------- anime ------------------------------- */

export async function createAnimeAction(formData: FormData) {
  await requireAdmin();
  const title = str(formData, "title");
  if (!title) redirect("/admin/anime/new?e=title");

  const slug = await uniqueSlug(title);
  const code = str(formData, "code") || (await nextCode());
  if (await one("SELECT id FROM anime WHERE code = ?", [code])) {
    redirect("/admin/anime/new?e=code");
  }

  let posterId: string | null = null;
  try {
    const uploaded = await savePoster(formData, "poster");
    if (uploaded) posterId = uploaded;
    else {
      const link = str(formData, "poster_drive_link");
      if (link) {
        const { validateDriveLink } = await import("@/lib/providers/google-drive");
        const v = await validateDriveLink(link);
        if (!v.ok || v.kind !== "image" || !v.fileId) {
          redirect(`/admin/anime/new?e=drive&dsterr=${encodeURIComponent(v.error || "Rasm havolasi noto'g'ri yoki fayl yopiq")}`);
        }
        posterId = `drive:${v.fileId}`;
      }
    }
  } catch {
    redirect("/admin/anime/new?e=image");
  }

  const now = Date.now();
  const res = await run(
    `INSERT INTO anime (code, slug, title, title_en, original_title, description_uz, description_en,
      year, format, status, studio, poster_id, views, featured, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
    [
      code,
      slug,
      title,
      str(formData, "title_en") || null,
      str(formData, "original_title") || null,
      str(formData, "description_uz") || null,
      str(formData, "description_en") || null,
      num(formData, "year"),
      str(formData, "format") || "TV",
      str(formData, "status") || "ongoing",
      str(formData, "studio") || null,
      posterId,
      now,
      now,
    ]
  );

  const animeId = Number(res.lastInsertRowid);
  const gids = genreIds(formData);
  await setGenres(animeId, gids);

  // Yangi anime darhol kanalga posteri va izohi bilan chiqadi
  let posted = false;
  let postError: string | null = null;
  try {
    const genreRows = gids.length
      ? await q<{ name_uz: string }>(
          `SELECT g.name_uz FROM anime_genres ag JOIN genres g ON g.id = ag.genre_id
            WHERE ag.anime_id = ? ORDER BY g.name_uz`,
          [animeId]
        )
      : [];
    const result = await postAnimeToChannel({
      title,
      title_en: str(formData, "title_en") || null,
      year: num(formData, "year"),
      format: str(formData, "format") || "TV",
      studio: str(formData, "studio") || null,
      description: str(formData, "description_uz") || str(formData, "description_en") || null,
      code,
      slug,
      poster_id: posterId,
      genres: genreRows.map((g) => g.name_uz),
    });
    posted = result.ok;
    postError = result.error || null;
  } catch (err) {
    /* kanalga post ketmasa ham anime saqlanadi */
    postError = String(err);
  }

  clearCache();
  try {
    await createNotification(
      `Yangi anime: ${title}`,
      str(formData, "description_uz") || str(formData, "description_en") || null,
      `/anime/${slug}`
    );
  } catch {}
  revalidatePath("/");
  revalidatePath("/browse");
  revalidatePath("/admin/anime");
  const qs = posted
    ? "&post=1"
    : `&post=0${postError ? `&posterr=${encodeURIComponent(postError)}` : ""}`;
  redirect(`/admin/anime/${animeId}?ok=created${qs}`);
}

export async function updateAnimeAction(formData: FormData) {
  await requireAdmin();
  const id = Number(str(formData, "id"));
  if (!id) redirect("/admin/anime");
  const existing = await one<any>("SELECT * FROM anime WHERE id = ?", [id]);
  if (!existing) redirect("/admin/anime");

  const title = str(formData, "title") || existing.title;
  const slug =
    str(formData, "slug") && slugify(str(formData, "slug")) !== existing.slug
      ? await uniqueSlug(str(formData, "slug"), id)
      : existing.slug;

  let posterId: string | null = existing.poster_id;
  try {
    const uploaded = await savePoster(formData, "poster");
    if (uploaded) posterId = uploaded;
    else {
      const link = str(formData, "poster_drive_link");
      if (link) {
        const { validateDriveLink } = await import("@/lib/providers/google-drive");
        const v = await validateDriveLink(link);
        if (!v.ok || v.kind !== "image" || !v.fileId) {
          redirect(`/admin/anime/${id}?e=drive&sterr=${encodeURIComponent(v.error || "Rasm havolasi noto'g'ri yoki fayl yopiq")}`);
        }
        posterId = `drive:${v.fileId}`;
      }
    }
  } catch {
    redirect(`/admin/anime/${id}?e=image`);
  }

  const code = str(formData, "code") || existing.code;
  if (code && code !== existing.code) {
    const dup = await one("SELECT id FROM anime WHERE code = ? AND id <> ?", [code, id]);
    if (dup) redirect(`/admin/anime/${id}?e=code`);
  }

  await run(
    `UPDATE anime SET code = ?, slug = ?, title = ?, title_en = ?, original_title = ?,
       description_uz = ?, description_en = ?, year = ?, format = ?, status = ?, studio = ?,
       poster_id = ?, featured = ?, updated_at = ?
     WHERE id = ?`,
    [
      code,
      slug,
      title,
      str(formData, "title_en") || null,
      str(formData, "original_title") || null,
      str(formData, "description_uz") || null,
      str(formData, "description_en") || null,
      num(formData, "year"),
      str(formData, "format") || "TV",
      str(formData, "status") || "ongoing",
      str(formData, "studio") || null,
      posterId,
      formData.get("featured") ? 1 : 0,
      Date.now(),
      id,
    ]
  );

  await setGenres(id, genreIds(formData));

  clearCache();
  revalidatePath("/");
  revalidatePath("/browse");
  revalidatePath(`/anime/${slug}`);
  revalidatePath("/admin/anime");
  redirect(`/admin/anime/${id}?ok=saved`);
}

export async function deleteAnimeAction(formData: FormData) {
  await requireAdmin();
  const id = Number(str(formData, "id"));
  if (!id) return;
  // R2 storage fayllarini o'chirish
  try {
    const rows = await q<{ storage_bucket: string | null; storage_key: string | null }>(
      "SELECT storage_bucket, storage_key FROM episodes WHERE anime_id = ? AND storage_key IS NOT NULL",
      [id]
    );
    for (const r of rows) {
      if (r.storage_key) {
        const { deleteByBucket } = await import("@/lib/storage-providers");
        await deleteByBucket(r.storage_bucket, r.storage_key);
        await run("DELETE FROM storage_files WHERE key = ?", [r.storage_key]);
      }
    }
  } catch {}
  await run("DELETE FROM episodes WHERE anime_id = ?", [id]);
  await run("DELETE FROM comments WHERE anime_id = ?", [id]);
  await run("DELETE FROM favorites WHERE anime_id = ?", [id]);
  await run("DELETE FROM history WHERE anime_id = ?", [id]);
  await run("DELETE FROM anime_genres WHERE anime_id = ?", [id]);
  await run("DELETE FROM anime WHERE id = ?", [id]);
  clearCache();
  revalidatePath("/");
  revalidatePath("/browse");
  revalidatePath("/admin/anime");
  redirect("/admin/anime?ok=deleted");
}

/* ------------------------------ episodes ------------------------------ */

export async function addEpisodeAction(formData: FormData) {
  await requireAdmin();
  const animeId = Number(str(formData, "anime_id"));
  if (!animeId) return;

  let number = num(formData, "number");
  if (!number) {
    const row = await one<{ max: number | null }>(
      "SELECT MAX(number) AS max FROM episodes WHERE anime_id = ?",
      [animeId]
    );
    number = Number(row?.max || 0) + 1;
  }

  // Storage'ga yuklash (agar fayl berilgan bo'lsa)
  const videoFile = formData.get("video");
  const isFile = videoFile && typeof videoFile !== "string" && (videoFile as File).size > 0;
  let storageBucket: string | null = null;
  let storageKey: string | null = null;
  let uploadedSize = 0;
  let uploadedMime = "video/mp4";
  let source = str(formData, "source");
  const provider = str(formData, "storage_provider") || "r2-sites";

  if (isFile) {
    const f = videoFile as File;
    const { getProvider, serverUploadLimitBytes, isProviderAvailable } = await import(
      "@/lib/storage-providers"
    );
    const prov = getProvider(provider);
    if (prov && !(await isProviderAvailable(prov))) {
      redirect(
        `/admin/anime/${animeId}?e=storage&sterr=${encodeURIComponent(
          `${prov.name} sozlanmagan — /admin/storage bo'limida ulang yoki boshqa provayder tanlang.`
        )}`
      );
    }
    // Cloudflare Worker: 100 MB so'rov tanasi + 128 MB xotira — shundan katta fayl
    // server action orqali hech qachon o'tmaydi. Shuning uchun aniq chegara va yo'l ko'rsatamiz.
    const serverMax = serverUploadLimitBytes(prov);
    if (f.size > serverMax) {
      redirect(
        `/admin/anime/${animeId}?e=size&sterr=${encodeURIComponent(
          `Fayl ${Math.round(f.size / 1024 / 1024)} MB — server orqali maksimal ${Math.round(
            serverMax / 1024 / 1024
          )} MB (Cloudflare Worker limiti). Katta faylni shu sahifadagi “To'g'ridan-to'g'ri yuklash (Google Drive)” bo'limidan yuklang.`
        )}`
      );
    }
    uploadedSize = f.size;
    uploadedMime = f.type || "video/mp4";
    const buf = await f.arrayBuffer();

    const { storageKeyFor } = await import("@/lib/storage");
    const { uploadToProvider, storageBucketForProvider } = await import("@/lib/storage-providers");
    const key = storageKeyFor(animeId, number!, f.name || "video.mp4");
    const res = await uploadToProvider(provider, key, buf, f.type || "video/mp4");
    if (!res.ok) redirect(`/admin/anime/${animeId}?e=storage&sterr=${encodeURIComponent(res.error || "")}`);
    storageBucket = res.bucket || storageBucketForProvider(provider);
    // For providers that return a direct URL (vercel, uploadthing), storageKey = url; for S3-compatible, key
    const p = provider;
    if (p === "gdrive") {
      // Drive'da storage_key = fayl ID (pleyer /api/storage/GDRIVE/<id> orqali oqadi)
      const { driveIdFromKey, driveDownloadUrl } = await import("@/lib/providers/google-drive");
      const fid = driveIdFromKey(res.url || "") || key;
      storageKey = fid;
      source = driveDownloadUrl(fid);
    } else if (p === "vercel" || p === "uploadthing") {
      storageKey = res.url || key;
      source = res.url || key;
    } else {
      storageKey = key;
      // source for S3 providers: public URL if available else key (watch page reconstructs)
      source = res.url || key;
    }
  } else {
    if (!source || !archiveId(source)) redirect(`/admin/anime/${animeId}?e=source`);
  }

  await run(
    `INSERT INTO episodes (anime_id, number, title, source, duration, storage_bucket, storage_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(anime_id, number) DO UPDATE SET title = excluded.title, source = excluded.source, duration = excluded.duration,
       storage_bucket = excluded.storage_bucket, storage_key = excluded.storage_key`,
    [
      animeId,
      number,
      str(formData, "title") || null,
      source,
      num(formData, "duration"),
      storageBucket,
      storageKey,
      Date.now(),
    ]
  );

  // To'g'ridan-to'g'ri video URL'ni oldindan resolve qilib saqlaymiz (watch sahifa tez ochilishi uchun)
  if (!storageKey) {
    try {
      const epRow = await one<{ id: number }>(
        "SELECT id FROM episodes WHERE anime_id = ? AND number = ?",
        [animeId, number]
      );
      if (epRow) {
        const { getArchiveVideoUrl } = await import("@/lib/archive");
        const du = await getArchiveVideoUrl(source);
        if (du) {
          await run("UPDATE episodes SET direct_url = ? WHERE id = ?", [du, epRow.id]);
        }
      }
    } catch {}
  }

    // storage_files jadvaliga yozish (R2 yuklama uchun)
  if (storageKey && storageBucket) {
    try {
      const epRow = await one<{ id: number }>(
        "SELECT id FROM episodes WHERE anime_id = ? AND number = ?",
        [animeId, number]
      );
      const fsize = Number(formData.get("_filesize") || 0);
      await run(
        "INSERT OR REPLACE INTO storage_files (bucket, key, size, content_type, anime_id, episode_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [storageBucket, storageKey, uploadedSize, uploadedMime, animeId, epRow?.id || null, Date.now()]
      );
    } catch {}
  }

  clearCache("eps:");

  try {
    const a = await one<{ title: string; slug: string }>("SELECT title, slug FROM anime WHERE id = ?", [animeId]);
    await createNotification(
      `Yangi qism: ${a?.title || ""}`,
      `${number}-qism qo'shildi`,
      `/watch/${a?.slug}/${number}`
    );
  } catch {}
  // yangi qism haqida kanalga post
  let epPosted = false;
  try {
    const a = await one<any>("SELECT title, slug, poster_id, code FROM anime WHERE id = ?", [animeId]);
    if (a) {
      const { postEpisodeToChannel } = await import("@/lib/telegram");
      const r = await postEpisodeToChannel(a, number!);
      epPosted = r.ok;
    }
  } catch {}
  revalidatePath(`/admin/anime/${animeId}`);
  redirect(`/admin/anime/${animeId}?ok=episode${epPosted ? "&post=1" : ""}`);
}

/** Google Drive ommaviy havolasi bilan qism qo'shish (OAuth siz) */
export async function addDriveLinkEpisodeAction(formData: FormData) {
  await requireAdmin();
  const animeId = Number(str(formData, "anime_id"));
  if (!animeId) return;

  const link = str(formData, "drive_link");
  if (!link) redirect(`/admin/anime/${animeId}?e=source`);

  const { validateDriveLink } = await import("@/lib/providers/google-drive");
  const v = await validateDriveLink(link);
  if (!v.ok || !v.fileId) {
    redirect(
      `/admin/anime/${animeId}?e=drive&sterr=${encodeURIComponent(v.error || "Havola noto'g'ri")}`
    );
  }
  const hint = str(formData, "drive_type");
  const kind = v.kind || (hint === "video" || hint === "image" ? (hint as "video" | "image") : null);
  if (kind !== "video") {
    redirect(
      `/admin/anime/${animeId}?e=drive&sterr=${encodeURIComponent(
        "Bu havola video emas. Video fayl havolasini qo'ying yoki turini 'Video' qilib tanlang."
      )}`
    );
  }

  let number = num(formData, "number");
  if (!number) {
    const row = await one<{ max: number | null }>(
      "SELECT MAX(number) AS max FROM episodes WHERE anime_id = ?",
      [animeId]
    );
    number = Number(row?.max || 0) + 1;
  }

  const fileId = v.fileId;
  const source = `https://drive.google.com/file/d/${fileId}/view`;

  try {
    await run(
      `INSERT INTO episodes (anime_id, number, title, source, duration, storage_bucket, storage_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(anime_id, number) DO UPDATE SET title = excluded.title, source = excluded.source, duration = excluded.duration,
         storage_bucket = excluded.storage_bucket, storage_key = excluded.storage_key`,
      [
        animeId,
        number,
        str(formData, "title") || null,
        source,
        num(formData, "duration"),
        "GDRIVE_LINK",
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
      ["GDRIVE_LINK", fileId, 0, "video/mp4", animeId, epRow?.id || null, Date.now()]
    );
  } catch (e: any) {
    redirect(
      `/admin/anime/${animeId}?e=drive&sterr=${encodeURIComponent(String(e?.message || e))}`
    );
  }

  clearCache("eps:");
  try {
    const a = await one<{ title: string; slug: string }>("SELECT title, slug FROM anime WHERE id = ?", [animeId]);
    await createNotification(
      `Yangi qism: ${a?.title || ""}`,
      `${number}-qism qo'shildi`,
      `/watch/${a?.slug}/${number}`
    );
  } catch {}
  try {
    const a = await one<any>("SELECT title, slug, poster_id, code FROM anime WHERE id = ?", [animeId]);
    if (a) {
      const { postEpisodeToChannel } = await import("@/lib/telegram");
      await postEpisodeToChannel(a, number!);
    }
  } catch {}
  revalidatePath(`/admin/anime/${animeId}`);
  redirect(`/admin/anime/${animeId}?ok=episode`);
}

/** Mavjud animeni Telegram kanalga poster va izoh bilan qayta yuborish */
export async function postAnimeToChannelAction(formData: FormData) {
  await requireAdmin();
  const id = Number(str(formData, "id"));
  if (!id) redirect("/admin/anime");
  const anime = await one<any>("SELECT * FROM anime WHERE id = ?", [id]);
  if (!anime) redirect("/admin/anime");

  const genres = await q<{ name_uz: string }>(
    `SELECT g.name_uz FROM anime_genres ag JOIN genres g ON g.id = ag.genre_id
      WHERE ag.anime_id = ? ORDER BY g.name_uz`,
    [id]
  );

  let ok = false;
  let err: string | null = null;
  try {
    const r = await postAnimeToChannel({
      title: anime.title,
      title_en: anime.title_en,
      year: anime.year,
      format: anime.format,
      studio: anime.studio,
      description: anime.description_uz || anime.description_en,
      code: anime.code,
      slug: anime.slug,
      poster_id: anime.poster_id,
      genres: genres.map((g) => g.name_uz),
    });
    ok = r.ok;
    err = r.error || null;
  } catch (e) {
    err = String(e);
  }

  revalidatePath(`/admin/anime/${id}`);
  revalidatePath("/admin/anime");
  if (ok) redirect(`/admin/anime/${id}?ok=posted`);
  redirect(`/admin/anime/${id}?ok=post-failed${err ? `&posterr=${encodeURIComponent(err)}` : ""}`);
}

export async function deleteEpisodeAction(formData: FormData) {
  await requireAdmin();
  const id = Number(str(formData, "id"));
  const animeId = Number(str(formData, "anime_id"));
  if (id) {
    // R2'dan faylni o'chirish
    try {
      const row = await one<{ storage_bucket: string | null; storage_key: string | null }>(
        "SELECT storage_bucket, storage_key FROM episodes WHERE id = ?",
        [id]
      );
      if (row?.storage_key) {
        const { deleteByBucket } = await import("@/lib/storage-providers");
        await deleteByBucket(row.storage_bucket, row.storage_key);
        await run("DELETE FROM storage_files WHERE key = ?", [row.storage_key]);
      }
    } catch {}
    await run("DELETE FROM episodes WHERE id = ?", [id]);
  }
  clearCache("eps:");
  revalidatePath(`/admin/anime/${animeId}`);
  redirect(`/admin/anime/${animeId}?ok=episode-deleted`);
}

/* ------------------------------ moderation ------------------------------ */

export async function toggleCommentAction(formData: FormData) {
  await requireAdmin();
  const id = Number(str(formData, "id"));
  if (id) {
    await run("UPDATE comments SET hidden = CASE hidden WHEN 0 THEN 1 ELSE 0 END WHERE id = ?", [id]);
  }
  clearCache();
  revalidatePath("/admin/comments");
  revalidatePath("/reviews");
}

export async function deleteCommentAction(formData: FormData) {
  await requireAdmin();
  const id = Number(str(formData, "id"));
  if (id) await run("DELETE FROM comments WHERE id = ?", [id]);
  clearCache();
  revalidatePath("/admin/comments");
  revalidatePath("/reviews");
}

/* -------------------------------- users -------------------------------- */

export async function updateUserAction(formData: FormData) {
  const admin = await requireAdmin();
  const id = str(formData, "id");
  const action = str(formData, "action");
  if (!id || id === admin.id) redirect("/admin/users?e=self");

  if (action === "block") await run("UPDATE users SET blocked = 1 WHERE id = ?", [id]);
  if (action === "unblock") await run("UPDATE users SET blocked = 0 WHERE id = ?", [id]);
  if (action === "admin") await run("UPDATE users SET role = 'admin' WHERE id = ?", [id]);
  if (action === "user") {
    const row = await one<{ n: number }>(
      "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND id <> ?",
      [id]
    );
    if (Number(row?.n || 0) > 0) {
      await run("UPDATE users SET role = 'user' WHERE id = ?", [id]);
    }
  }
  if (action === "delete") {
    await run("DELETE FROM comments WHERE user_id = ?", [id]);
    await run("DELETE FROM favorites WHERE user_id = ?", [id]);
    await run("DELETE FROM history WHERE user_id = ?", [id]);
    await run("DELETE FROM sessions WHERE user_id = ?", [id]);
    await run("DELETE FROM users WHERE id = ?", [id]);
  }
  clearCache();
  revalidatePath("/admin/users");
  redirect("/admin/users?ok=1");
}

/* ------------------------------- requests ------------------------------- */

export async function setRequestStatusAction(formData: FormData) {
  await requireAdmin();
  const id = Number(str(formData, "id"));
  const status = str(formData, "status") || "new";
  if (id) await run("UPDATE requests SET status = ? WHERE id = ?", [status, id]);
  revalidatePath("/admin/requests");
  redirect("/admin/requests?ok=1");
}

export async function deleteRequestAction(formData: FormData) {
  await requireAdmin();
  const id = Number(str(formData, "id"));
  if (id) await run("DELETE FROM requests WHERE id = ?", [id]);
  revalidatePath("/admin/requests");
  redirect("/admin/requests?ok=1");
}

/* ------------------------------- users: admin huquqi ------------------------------- */

/** Foydalanuvchini ID, username yoki Telegram ID orqali admin qilish */
export async function grantAdminAction(formData: FormData) {
  const admin = await requireAdmin();
  const who = str(formData, "who").replace(/^@/, "").trim();
  const makeAdmin = str(formData, "role") !== "user";
  if (!who) redirect("/admin/users?e=empty");

  const row = await one<{ id: string; username: string }>(
    "SELECT id, username FROM users WHERE id = ? OR username = ? COLLATE NOCASE OR tg_id = ?",
    [who, who, who]
  );
  if (!row) redirect("/admin/users?e=notfound");
  if (row.id === admin.id && !makeAdmin) redirect("/admin/users?e=self");

  await run("UPDATE users SET role = ? WHERE id = ?", [makeAdmin ? "admin" : "user", row.id]);
  clearCache();
  revalidatePath("/admin/users");
  redirect(`/admin/users?ok=${makeAdmin ? "admin" : "demoted"}`);
}

/* ------------------------------- settings ------------------------------- */

export async function updateAdminTelegramAction(formData: FormData) {
  const admin = await requireAdmin();
  const tgId = str(formData, "tg_id").replace(/^@/, "").trim();
  if (tgId && !/^\d{3,20}$/.test(tgId)) redirect("/admin/settings?e=tgid");
  // clear this tg_id from any other user to avoid conflicts
  if (tgId) {
    await run("UPDATE users SET tg_id = NULL WHERE tg_id = ? AND id <> ?", [tgId, admin.id]);
  }
  await run("UPDATE users SET tg_id = ? WHERE id = ?", [tgId || null, admin.id]);
  clearCache();
  revalidatePath("/admin/settings");
  redirect("/admin/settings?ok=tg");
}

export async function updateAdminPasswordAction(formData: FormData) {
  const admin = await requireAdmin();
  const password = str(formData, "password");
  const password2 = str(formData, "password2");
  if (password.length < 8) redirect("/admin/settings?e=short");
  if (password !== password2) redirect("/admin/settings?e=match");
  const hash = await hashPassword(password);
  await run("UPDATE users SET password_hash = ? WHERE id = ?", [hash, admin.id]);
  await run("DELETE FROM sessions WHERE user_id = ? AND token <> ''", [admin.id]);
  redirect("/login?e=changed");
}

export async function botSyncAction(formData: FormData) {
  await requireAdmin();
  const origin = str(formData, "origin").replace(/\/$/, "");
  const what = str(formData, "what");

  if (what === "webhook") {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET || undefined;
    const res = await registerWebhook(origin, secret);
    // webhook + buyruqlar + menyu birga yangilanadi (registerWebhook ichida)
    redirect(`/admin/settings?${res ? "ok=webhook" : "e=webhook"}`);
  }
  if (what === "testpost") {
    const { testChannelPost } = await import("@/lib/telegram");
    const r = await testChannelPost();
    const text = r.ok
      ? `Kanalga test post yuborildi ✅ (${r.chat})`
      : `Yuborilmadi: ${r.error || "noma'lum xato"}`;
    redirect(`/admin/settings?${r.ok ? "ok=testpost" : "e=testpost"}&msg=${encodeURIComponent(text)}`);
  }
  if (what === "menu") {
    const res = await registerMenuButton(origin);
    redirect(`/admin/settings?${res ? "ok=menu" : "e=menu"}`);
  }
  if (what === "info") {
    const res = await tgCall<any>("getWebhookInfo");
    if (!res) redirect("/admin/settings?e=info");
    const value = JSON.stringify({
      url: res.url,
      pending: res.pending_update_count,
      last_error: res.last_error_message || null,
      last_error_date: res.last_error_date || null,
    });
    await run(
      "INSERT INTO settings (key, value) VALUES ('webhook_info', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      [value]
    );
    redirect("/admin/settings?ok=info");
  }

  const res = await registerCommands();
  redirect(`/admin/settings?${res ? "ok=commands" : "e=commands"}`);
}
