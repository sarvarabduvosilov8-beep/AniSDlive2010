/**
 * Google Drive storage (OAuth 2.0 — foydalanuvchi nomidan).
 *
 * MUHIM: Service Account bilan Google Drive'ga yuklab bo'lmaydi —
 * service account'larning Drive kvotasi 0 va ular faylga ega bo'la olmaydi
 * (403 storageQuotaExceeded). Shuning uchun bu yerda OAuth 2.0 refresh token
 * ishlatiladi: fayl sizning shaxsiy 15 GB joyingizga tushadi.
 *
 * Sozlamalar DB `settings` jadvalida saqlanadi (env limiti 25/25 to'lgan),
 * lekin env orqali ham berish mumkin.
 */

import { getSetting } from "../db";

export const GDRIVE_BUCKET = "GDRIVE";
export const GDRIVE_FOLDER_NAME = "AniSDlive";

const K = {
  clientId: "gdrive_client_id",
  clientSecret: "gdrive_client_secret",
  refreshToken: "gdrive_refresh_token",
  folderId: "gdrive_folder_id",
};

export type DriveConfig = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  folderId: string | null;
};

async function readSetting(key: string): Promise<string | null> {
  try {
    return await getSetting(key);
  } catch {
    return null;
  }
}

export async function driveConfig(): Promise<DriveConfig | null> {
  const [cid, secret, token, folder] = await Promise.all([
    readSetting(K.clientId),
    readSetting(K.clientSecret),
    readSetting(K.refreshToken),
    readSetting(K.folderId),
  ]);
  const clientId = (cid || process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (secret || process.env.GOOGLE_CLIENT_SECRET || "").trim();
  const refreshToken = (token || process.env.GOOGLE_REFRESH_TOKEN || "").trim();
  if (!clientId || !clientSecret || !refreshToken) return null;
  const folderId = (folder || process.env.GOOGLE_DRIVE_FOLDER_ID || "").trim() || null;
  return { clientId, clientSecret, refreshToken, folderId };
}

export async function driveConfigured(): Promise<boolean> {
  return (await driveConfig()) !== null;
}

/** Foydalanuvchiga ko'rinadigan xato matni */
export function driveErrorText(raw: any): string {
  const text = typeof raw === "string" ? raw : JSON.stringify(raw);
  const code =
    raw?.error === "invalid_grant"
      ? "invalid_grant"
      : raw?.error?.errors?.[0]?.reason || raw?.error || "";
  if (code === "invalid_grant")
    return "Refresh token eskirgan yoki bekor qilingan. Google Cloud → OAuth consent screen'da ilovani 'Testing'da qoldirmang (7 kunda token o'chadi) yoki yangi refresh token oling.";
  if (String(code).includes("invalid_client"))
    return "Client ID yoki Client Secret noto'g'ri.";
  if (String(code).includes("storageQuotaExceeded"))
    return "Google Drive kvotasi to'lgan (15 GB). Drive'dan joy bo'shating.";
  if (String(code).includes("insufficientPermissions") || String(code).includes("insufficientFilePermissions"))
    return "Ruxsat yetarli emas. OAuth scope'da https://www.googleapis.com/auth/drive bo'lishi va faylga ruxsat borligi kerak.";
  if (String(code).includes("serviceAccount"))
    return "Service account bilan Drive'ga yuklab bo'lmaydi — OAuth refresh token kerak.";
  return String(raw?.error_description || raw?.message || text).slice(0, 400);
}

let tokenCache: { token: string; expiresAt: number } | null = null;

export async function driveAccessToken(cfg?: DriveConfig | null): Promise<string> {
  if (tokenCache && Date.now() < tokenCache.expiresAt) return tokenCache.token;
  const c = cfg || (await driveConfig());
  if (!c) throw new Error("Google Drive sozlanmagan (Client ID / Secret / Refresh token)");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: c.clientId,
      client_secret: c.clientSecret,
      refresh_token: c.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json?.access_token) {
    throw new Error(driveErrorText(json || { error: `HTTP ${res.status}` }));
  }
  tokenCache = {
    token: String(json.access_token),
    expiresAt: Date.now() + Math.max(60, Number(json.expires_in || 3600) - 120) * 1000,
  };
  return tokenCache.token;
}

export function driveFileUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId}/view`;
}

export function driveDownloadUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${fileId}`;
}

/** storage_key dan Drive file ID ni ajratib olish */
export function driveIdFromKey(keyOrUrl: string): string | null {
  if (!keyOrUrl) return null;
  const raw = keyOrUrl.startsWith("drive:") ? keyOrUrl.slice(6) : keyOrUrl;
  const m =
    raw.match(/\/d\/([A-Za-z0-9_-]{10,})/) ||
    raw.match(/[?&]id=([A-Za-z0-9_-]{10,})/) ||
    raw.match(/^([A-Za-z0-9_-]{10,})$/);
  return m ? m[1] : null;
}

async function driveFetch(path: string, token: string, init?: RequestInit): Promise<Response> {
  return fetch(`https://www.googleapis.com/drive/v3${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init?.headers || {}) },
  });
}

async function ensureFolderId(token: string, cfg: DriveConfig): Promise<string> {
  if (cfg.folderId) return cfg.folderId;
  const search = await driveFetch(
    `/files?q=${encodeURIComponent(
      `name='${GDRIVE_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
    )}&fields=files(id,name)&pageSize=1`,
    token
  );
  const sjson: any = await search.json().catch(() => ({}));
  if (!search.ok) throw new Error(driveErrorText(sjson || { error: `HTTP ${search.status}` }));
  const existing = sjson?.files?.[0]?.id;
  if (existing) return String(existing);

  const created = await driveFetch("/files?fields=id", token, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: GDRIVE_FOLDER_NAME,
      mimeType: "application/vnd.google-apps.folder",
    }),
  });
  const cjson: any = await created.json().catch(() => ({}));
  if (!created.ok || !cjson?.id) {
    throw new Error(driveErrorText(cjson || { error: `HTTP ${created.status}` }));
  }
  return String(cjson.id);
}

export type DriveSession = { sessionUrl: string; name: string };

/**
 * Resumable upload sessiyasi yaratadi. Brauzer shu URL'ga to'g'ridan-to'g'ri
 * PUT qiladi — shu bilan Worker'ning 100 MB / 128 MB cheklovi chetlab o'tiladi.
 */
export async function createDriveUploadSession(opts: {
  name: string;
  mimeType?: string;
  size?: number;
}): Promise<DriveSession> {
  const cfg = await driveConfig();
  if (!cfg) throw new Error("Google Drive sozlanmagan");
  const token = await driveAccessToken(cfg);
  const folderId = await ensureFolderId(token, cfg);
  const mimeType = opts.mimeType || "video/mp4";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json; charset=UTF-8",
    "X-Upload-Content-Type": mimeType,
  };
  if (opts.size && opts.size > 0) headers["X-Upload-Content-Length"] = String(opts.size);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,size",
    {
      method: "POST",
      headers,
      body: JSON.stringify({ name: opts.name, parents: [folderId] }),
    }
  );
  const location = res.headers.get("location");
  if (!res.ok || !location) {
    const json: any = await res.json().catch(() => ({}));
    throw new Error(driveErrorText(json || { error: `HTTP ${res.status}` }));
  }
  return { sessionUrl: location, name: opts.name };
}

/** Server orqali yuklash (faqat kichik fayllar uchun — Worker limiti) */
export async function uploadToDrive(
  key: string,
  body: ArrayBuffer | Uint8Array | Blob,
  contentType?: string
): Promise<{ ok: boolean; url?: string; fileId?: string; error?: string }> {
  try {
    const name = key.split("/").pop() || "video.mp4";
    const size =
      body instanceof Blob
        ? body.size
        : body instanceof ArrayBuffer
          ? body.byteLength
          : (body as Uint8Array).byteLength;
    const { sessionUrl } = await createDriveUploadSession({
      name,
      mimeType: contentType || "video/mp4",
      size,
    });
    const res = await fetch(sessionUrl, {
      method: "PUT",
      headers: {
        "Content-Type": contentType || "video/mp4",
        "Content-Length": String(size),
      },
      body: body as any,
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || !json?.id) {
      return { ok: false, error: driveErrorText(json || { error: `HTTP ${res.status}` }) };
    }
    return { ok: true, fileId: String(json.id), url: driveFileUrl(String(json.id)) };
  } catch (e: any) {
    return { ok: false, error: driveErrorText(e?.message || e) };
  }
}

export async function driveDelete(fileIdOrKey: string): Promise<boolean> {
  const id = driveIdFromKey(fileIdOrKey);
  if (!id) return false;
  try {
    const token = await driveAccessToken();
    const res = await driveFetch(`/files/${encodeURIComponent(id)}?supportsAllDrives=true`, token, {
      method: "DELETE",
    });
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

export async function driveList(): Promise<{ key: string; size: number; name: string; url: string }[]> {
  try {
    const cfg = await driveConfig();
    if (!cfg) return [];
    const token = await driveAccessToken(cfg);
    const folderId = await ensureFolderId(token, cfg);
    const url =
      `/files?q=${encodeURIComponent(`'${folderId}' in parents and trashed=false`)}` +
      `&fields=files(id,name,size,mimeType)&pageSize=200&orderBy=createdTime desc`;
    const res = await driveFetch(url, token);
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) return [];
    return (json?.files || []).map((f: any) => ({
      key: String(f.id),
      name: String(f.name || f.id),
      size: Number(f.size || 0),
      url: driveFileUrl(String(f.id)),
    }));
  } catch {
    return [];
  }
}

export type DriveInfo = {
  ok: boolean;
  email?: string;
  name?: string;
  limit?: number;
  usage?: number;
  usageInDrive?: number;
  error?: string;
};

/** Ulanish + kvota holati (admin panelda ko'rsatiladi) */
export async function driveInfo(): Promise<DriveInfo> {
  try {
    const cfg = await driveConfig();
    if (!cfg) return { ok: false, error: "Sozlanmagan — Client ID, Secret va Refresh token kiriting" };
    const token = await driveAccessToken(cfg);
    const res = await driveFetch(
      "/about?fields=user(emailAddress,displayName),storageQuota(limit,usage,usageInDrive)",
      token
    );
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: driveErrorText(json || { error: `HTTP ${res.status}` }) };
    return {
      ok: true,
      email: json?.user?.emailAddress,
      name: json?.user?.displayName,
      limit: Number(json?.storageQuota?.limit || 0) || 15 * 1024 ** 3,
      usage: Number(json?.storageQuota?.usage || 0),
      usageInDrive: Number(json?.storageQuota?.usageInDrive || 0),
    };
  } catch (e: any) {
    return { ok: false, error: driveErrorText(e?.message || e) };
  }
}

/**
 * Ommaviy Drive havolasini tekshirish va fayl ID + turini aniqlash.
 * OAuth talab qilmaydi — faqat public havola orqali.
 */
export async function validateDriveLink(input: string): Promise<{
  ok: boolean;
  fileId: string | null;
  kind: "video" | "image" | null;
  error?: string;
}> {
  const fileId = driveIdFromKey(input);
  if (!fileId) {
    return {
      ok: false,
      fileId: null,
      kind: null,
      error: "Havoladan fayl ID ajratib bo'lmadi. To'g'ri havola: drive.google.com/file/d/<id>/view",
    };
  }

  // Fayl ochiq (public) ekanligini tekshirish
  try {
    const viewRes = await fetch(`https://drive.google.com/file/d/${fileId}/view`, {
      redirect: "follow",
    });
    if (!viewRes.ok) {
      return {
        ok: false,
        fileId,
        kind: null,
        error: "Fayl topilmadi yoki yopiq. Faylni 'Havolasi bor har kim' qilib ulashing.",
      };
    }
    if (String(viewRes.url || "").includes("accounts.google.com")) {
      return {
        ok: false,
        fileId,
        kind: null,
        error: "Fayl yopiq. Google Drive'da 'Ulash' → 'Havolasi bor har kim' qiling.",
      };
    }
  } catch {
    return {
      ok: false,
      fileId,
      kind: null,
      error: "Havola tekshirilmadi. Faylni 'Havolasi bor har kim' qilib ulashing.",
    };
  }

  // Turini aniqlash (content-type orqali)
  let kind: "video" | "image" | null = null;
  try {
    const dlRes = await fetch(`https://drive.google.com/uc?export=download&id=${fileId}`, {
      redirect: "follow",
    });
    if (String(dlRes.url || "").includes("accounts.google.com")) {
      return {
        ok: false,
        fileId,
        kind: null,
        error: "Fayl yopiq. Google Drive'da 'Havolasi bor har kim' qiling.",
      };
    }
    const ct = (dlRes.headers.get("content-type") || "").toLowerCase();
    if (ct.startsWith("image/")) kind = "image";
    else if (ct.startsWith("video/")) kind = "video";
  } catch {}

  return { ok: true, fileId, kind };
}

/** Range bilan oqim (pleyer uchun) */
export async function driveStream(fileId: string, rangeHeader: string | null) {
  const token = await driveAccessToken();
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (rangeHeader) headers.Range = rangeHeader;
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers }
  );
  return res;
}
