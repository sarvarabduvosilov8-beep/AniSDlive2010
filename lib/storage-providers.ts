import {
  storageAvailable,
  uploadToStorage,
  deleteFromStorage,
  storageUsageBytes,
  STORAGE_LIMIT_BYTES,
  STORAGE_BUCKET_NAME,
  storageKeyFor,
} from "./storage";
import {
  vercelBlobAvailable,
  uploadToVercelBlob,
  deleteFromVercelBlob,
  listVercelBlobs,
  VERCEL_BLOB_BUCKET,
} from "./vercel-blob";
import {
  uploadToUploadThing,
  deleteFromUploadThing,
  listUploadThingFiles,
  uploadthingUsage,
  UPLOADTHING_BUCKET,
  uploadthingAvailable,
} from "./providers/uploadthing";
import {
  neonAvailable,
  neonStatus,
  NEON_BUCKET,
} from "./providers/neon";
import {
  makeS3Client,
  s3Upload,
  s3Delete,
  s3List,
  s3UsageBytes,
  type S3Config,
} from "./s3compat";
import {
  GDRIVE_BUCKET,
  driveConfigured,
  driveInfo,
  uploadToDrive,
  driveDelete,
  driveList,
} from "./providers/google-drive";

export type ProviderKind = "storage" | "database";

export type ProviderFile = { key: string; size: number; url?: string; name?: string };

export type StorageProvider = {
  id: string;
  name: string;
  kind: ProviderKind;
  bucket: string;
  envVars: string[];
  signupUrl: string;
  freeTier: string;
  limitBytes: number;
  // Provayderning o'zi qabul qiladigan maksimal bitta fayl hajmi (bayt)
  maxUploadBytes: number;
  // Bizning server (Cloudflare Worker) orqali o'tadigan maksimal hajm.
  // Worker: 128 MB xotira va ~100 MB so'rov tanasi — shuning uchun 90 MB.
  serverUploadMaxBytes?: number;
  uploadNote?: string;
  // Brauzerdan to'g'ridan-to'g'ri (serverni chetlab) yuklash mumkinmi
  directUpload?: "gdrive" | null;
  available(): boolean;
  availableRemote?: () => Promise<boolean>;
  usedBytes(): Promise<number>;
  upload(key: string, body: ArrayBuffer | Uint8Array | Blob, contentType?: string): Promise<{ ok: boolean; url?: string; error?: string }>;
  delete(keyOrUrl: string): Promise<boolean>;
  list(): Promise<ProviderFile[]>;
  instructions: string;
};

function env(name: string): string | undefined {
  return process.env[name];
}

/**
 * Shu storage'ning o'ziga yuklangan fayllar hajmi (bayt).
 * DB'dagi storage_files bucket bo'yicha hisoblanadi — shuning uchun
 * har bir provayder paneli faqat o'z hajmini ko'rsatadi (umumiy summani emas).
 */
async function dbUsageBytes(bucket: string): Promise<number> {
  try {
    const { one } = await import("./db");
    const row = await one<{ s: number | null }>(
      "SELECT COALESCE(SUM(size), 0) AS s FROM storage_files WHERE bucket = ?",
      [bucket]
    );
    return Number(row?.s || 0);
  } catch {
    return 0;
  }
}

function r2ExtConfig(): S3Config | null {
  const accountId = env("R2_ACCOUNT_ID");
  const accessKeyId = env("R2_ACCESS_KEY_ID");
  const secretAccessKey = env("R2_SECRET_ACCESS_KEY");
  const bucket = env("R2_BUCKET_NAME");
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  const endpoint = env("R2_ENDPOINT") || `https://${accountId}.r2.cloudflarestorage.com`;
  const publicUrl = env("R2_PUBLIC_URL");
  const limitBytes = Number(env("R2_LIMIT_BYTES") || 10_000_000_000);
  return { endpoint, region: "auto", accessKeyId, secretAccessKey, bucket, publicUrl, limitBytes };
}

function tigrisConfig(): S3Config | null {
  const accessKeyId = env("TIGRIS_ACCESS_KEY_ID");
  const secretAccessKey = env("TIGRIS_SECRET_ACCESS_KEY");
  const bucket = env("TIGRIS_BUCKET_NAME");
  if (!accessKeyId || !secretAccessKey || !bucket) return null;
  const endpoint = env("TIGRIS_ENDPOINT") || "https://t3.storage.dev";
  const publicUrl = env("TIGRIS_PUBLIC_URL");
  const limitBytes = Number(env("TIGRIS_LIMIT_BYTES") || 5_000_000_000);
  return { endpoint, region: "auto", accessKeyId, secretAccessKey, bucket, publicUrl, limitBytes };
}

function b2Config(): S3Config | null {
  const accessKeyId = env("B2_KEY_ID");
  const secretAccessKey = env("B2_APPLICATION_KEY");
  const bucket = env("B2_BUCKET_NAME");
  const endpoint = env("B2_ENDPOINT");
  if (!accessKeyId || !secretAccessKey || !bucket || !endpoint) return null;
  const region = env("B2_REGION") || endpoint.match(/s3\.([^.]+)\.backblazeb2\.com/)?.[1] || "us-west-004";
  const publicUrl = env("B2_PUBLIC_URL");
  const limitBytes = Number(env("B2_LIMIT_BYTES") || 10_000_000_000);
  return { endpoint, region, accessKeyId, secretAccessKey, bucket, publicUrl, limitBytes };
}

export const PROVIDERS: StorageProvider[] = [
  {
    id: "r2-sites",
    name: "Cloudflare R2 (Sites binding)",
    kind: "storage",
    bucket: STORAGE_BUCKET_NAME,
    envVars: ["(avtomatik — Sites binding STORAGE1)"],
    signupUrl: "https://dash.cloudflare.com",
    freeTier: "2 GB (Sites free tier), 1 bucket/muhit",
    limitBytes: STORAGE_LIMIT_BYTES,
    maxUploadBytes: STORAGE_LIMIT_BYTES, // bucket 2 GB — bitta fayl ham shundan oshmaydi
    serverUploadMaxBytes: 90 * 1024 * 1024,
    uploadNote:
      "R2 obyekt limiti 5 GiB, lekin Sites bucket'i 2 GB. Brauzer→server (server action) yo'lida Worker cheklovi: 100 MB so'rov / 128 MB xotira → 90 MB. Kattaroq fayl uchun Google Drive (to'g'ridan-to'g'ri yuklash) ishlatiladi.",
    available: () => storageAvailable(),
    usedBytes: () => dbUsageBytes(STORAGE_BUCKET_NAME),
    upload: async (key, body, contentType) => {
      const r = await uploadToStorage(key, body as any, contentType);
      return { ok: r.ok, error: r.error };
    },
    delete: (key) => deleteFromStorage(key),
    list: async () => {
      try {
        const { q } = await import("./db");
        const rows = await q<any>("SELECT key, size FROM storage_files WHERE bucket = ? ORDER BY created_at DESC", [STORAGE_BUCKET_NAME]);
        return rows.map((r: any) => ({ key: r.key, size: Number(r.size || 0) }));
      } catch {
        return [];
      }
    },
    instructions:
      "Freebuff Sites R2 binding — avtomatik. Mahalliy dev'da binding yo'q, faqat deploy qilingan muhitda ishlaydi. Ko'proq joy uchun Sites planini yangilang.",
  },
  {
    id: "r2",
    name: "Cloudflare R2 (tashqi, S3 API)",
    kind: "storage",
    bucket: "R2",
    envVars: ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_ENDPOINT (ixtiyoriy)", "R2_PUBLIC_URL (ixtiyoriy)", "R2_LIMIT_BYTES (ixtiyoriy)"],
    signupUrl: "https://dash.cloudflare.com/?to=/:account/r2",
    freeTier: "10 GB/oy bepul, egress bepul, 1M Class A / 10M Class B so'rov",
    limitBytes: 10_000_000_000,
    maxUploadBytes: 5 * 1024 * 1024 * 1024, // R2: bitta PUT 5 GiB gacha
    serverUploadMaxBytes: 90 * 1024 * 1024,
    uploadNote:
      "R2 rasmiy: bitta obyekt 5 TiB gacha, bitta PUT 5 GiB, multipart 10 000 qism (har biri 5 MiB–5 GiB). Bizning kod hozir oddiy PUT ishlatadi, shuning uchun 5 GiB. Server orqali esa Worker sabab 90 MB.",
    available: () => r2ExtConfig() !== null,
    usedBytes: () => dbUsageBytes("R2"),
    upload: async (key, body, contentType) => {
      const cfg = r2ExtConfig();
      if (!cfg) return { ok: false, error: "R2 tashqi sozlanmagan" };
      return s3Upload(cfg, key, body, contentType);
    },
    delete: async (key) => {
      const cfg = r2ExtConfig();
      if (!cfg) return false;
      return s3Delete(cfg, key);
    },
    list: async () => {
      const cfg = r2ExtConfig();
      if (!cfg) return [];
      const l = await s3List(cfg);
      return l.map((o) => ({ key: o.key, size: o.size }));
    },
    instructions:
      "Cloudflare Dashboard → R2 → bucket yarating → API Tokens → Object Read & Write. Access Key ID/Secret, Account ID, bucket nomi va endpoint (https://ACCOUNT_ID.r2.cloudflarestorage.com) ni oling.",
  },
  {
    id: "tigris",
    name: "Tigris",
    kind: "storage",
    bucket: "TIGRIS",
    envVars: ["TIGRIS_ACCESS_KEY_ID", "TIGRIS_SECRET_ACCESS_KEY", "TIGRIS_BUCKET_NAME", "TIGRIS_ENDPOINT (ixtiyoriy)", "TIGRIS_PUBLIC_URL (ixtiyoriy)", "TIGRIS_LIMIT_BYTES (ixtiyoriy)"],
    signupUrl: "https://console.tigrisdata.com",
    freeTier: "5 GB/oy bepul (Standard), egress bepul, 10k Class A / 100k Class B so'rov",
    limitBytes: 5_000_000_000,
    maxUploadBytes: 5 * 1024 * 1024 * 1024,
    serverUploadMaxBytes: 90 * 1024 * 1024,
    uploadNote:
      "S3 API: bitta PUT 5 GiB, multipart bilan 5 TiB gacha. Bepul tier 5 GB standart storage + 10 000 yozish so'rovi/oy. Server orqali 90 MB.",
    available: () => tigrisConfig() !== null,
    usedBytes: () => dbUsageBytes("TIGRIS"),
    upload: async (key, body, contentType) => {
      const cfg = tigrisConfig();
      if (!cfg) return { ok: false, error: "Tigris sozlanmagan" };
      return s3Upload(cfg, key, body, contentType);
    },
    delete: async (key) => {
      const cfg = tigrisConfig();
      if (!cfg) return false;
      return s3Delete(cfg, key);
    },
    list: async () => {
      const cfg = tigrisConfig();
      if (!cfg) return [];
      const l = await s3List(cfg);
      return l.map((o) => ({ key: o.key, size: o.size }));
    },
    instructions:
      "Tigris console → bucket yarating → access key pair (tid... / tsec...) yarating. Endpoint: https://t3.storage.dev. Bepul: 5 GB/oy, 10k Class A, 100k Class B so'rov.",
  },
  {
    id: "b2",
    name: "Backblaze B2",
    kind: "storage",
    bucket: "B2",
    envVars: ["B2_KEY_ID", "B2_APPLICATION_KEY", "B2_BUCKET_NAME", "B2_ENDPOINT", "B2_REGION (ixtiyoriy)", "B2_PUBLIC_URL (ixtiyoriy)", "B2_LIMIT_BYTES (ixtiyoriy)"],
    signupUrl: "https://www.backblaze.com/b2/cloud-storage.html",
    freeTier: "10 GB bepul (always free), egress 3x saqlangan hajm",
    limitBytes: 10_000_000_000,
    maxUploadBytes: 5 * 1024 * 1024 * 1024,
    serverUploadMaxBytes: 90 * 1024 * 1024,
    uploadNote:
      "B2 large file 10 TB gacha, lekin S3 PutObject orqali bitta so'rovda 5 GiB. Bepul: 10 GB saqlash. Server orqali 90 MB.",
    available: () => b2Config() !== null,
    usedBytes: () => dbUsageBytes("B2"),
    upload: async (key, body, contentType) => {
      const cfg = b2Config();
      if (!cfg) return { ok: false, error: "Backblaze B2 sozlanmagan" };
      return s3Upload(cfg, key, body, contentType);
    },
    delete: async (key) => {
      const cfg = b2Config();
      if (!cfg) return false;
      return s3Delete(cfg, key);
    },
    list: async () => {
      const cfg = b2Config();
      if (!cfg) return [];
      const l = await s3List(cfg);
      return l.map((o) => ({ key: o.key, size: o.size }));
    },
    instructions:
      "Backblaze → B2 Cloud Storage → bucket yarating → Application Key yarating (master key emas). Endpoint: s3.<region>.backblazeb2.com (bucket sahifasida ko'rsatilgan). Bepul: 10 GB.",
  },
  {
    id: "vercel",
    name: "Vercel Blob",
    kind: "storage",
    bucket: VERCEL_BLOB_BUCKET,
    envVars: ["BLOB_READ_WRITE_TOKEN", "VERCEL_BLOB_LIMIT_BYTES (ixtiyoriy)"],
    signupUrl: "https://vercel.com/docs/storage/vercel-blob",
    freeTier: "1 GB (Hobby), 10 GB transfer/oy, 10k simple / 2k advanced so'rov",
    limitBytes: Number(process.env.VERCEL_BLOB_LIMIT_BYTES || 1_000_000_000),
    maxUploadBytes: 500 * 1024 * 1024,
    serverUploadMaxBytes: 90 * 1024 * 1024,
    uploadNote:
      "Vercel Blob: bitta blob 500 MB gacha, lekin server upload Vercel Function'da 4.5 MB so'rov limitiga uriladi — shuning uchun katta fayl uchun client upload kerak. Hobby: 1 GB saqlash (hard limit).",
    available: () => vercelBlobAvailable(),
    usedBytes: () => dbUsageBytes(VERCEL_BLOB_BUCKET),
    upload: async (key, body, contentType) => {
      const r = await uploadToVercelBlob(key, body as any, contentType);
      return { ok: r.ok, url: r.url, error: r.error };
    },
    delete: (keyOrUrl) => deleteFromVercelBlob(keyOrUrl),
    list: async () => {
      try {
        const files = await listVercelBlobs();
        return files.map((f: any) => ({ key: f.pathname || f.url, size: Number(f.size || 0), url: f.url }));
      } catch {
        return [];
      }
    },
    instructions:
      "Vercel Dashboard → Storage → Blob → Create store → token oling. Yoki Freebuff Sites → Secrets ga BLOB_READ_WRITE_TOKEN qo'shing. Hobby: 1 GB storage, 10 GB transfer (hard limit).",
  },
  {
    id: "uploadthing",
    name: "UploadThing",
    kind: "storage",
    bucket: UPLOADTHING_BUCKET,
    envVars: ["UPLOADTHING_TOKEN (yoki UPLOADTHING_SECRET)", "UPLOADTHING_LIMIT_BYTES (ixtiyoriy)"],
    signupUrl: "https://uploadthing.com",
    freeTier: "2 GB bepul (barcha app'lar uchun umumiy), unlimited upload/download",
    limitBytes: Number(process.env.UPLOADTHING_LIMIT_BYTES || 2_000_000_000),
    maxUploadBytes: 2_000_000_000,
    serverUploadMaxBytes: 90 * 1024 * 1024,
    uploadNote:
      "UploadThing bepul: 2 GB saqlash (barcha app'lar bo'yicha umumiy). Bitta fayl limi `maxFileSize` route sozlamasiga bog'liq (standart 4 MB, plan limitigacha). Server orqali 90 MB.",
    available: () => uploadthingAvailable(),
    usedBytes: () => dbUsageBytes(UPLOADTHING_BUCKET),
    upload: async (key, body, contentType) => {
      const r = await uploadToUploadThing(key, body as any, contentType);
      return { ok: r.ok, url: r.url, error: r.error };
    },
    delete: (keyOrUrl) => deleteFromUploadThing(keyOrUrl),
    list: async () => {
      try {
        const files = await listUploadThingFiles();
        return files.map((f: any) => ({ key: f.key, size: f.size, url: f.url, name: f.name }));
      } catch {
        return [];
      }
    },
    instructions:
      "uploadthing.com → Create app → API Keys → V7 token (UPLOADTHING_TOKEN) oling. Bepul: 2 GB storage (barcha app'lar uchun umumiy), unlimited upload/download.",
  },
  {
    id: "gdrive",
    name: "Google Drive",
    kind: "storage",
    bucket: GDRIVE_BUCKET,
    envVars: [
      "Admin panel → Storage → Google Drive (Client ID, Client Secret, Refresh token)",
      "yoki GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN",
    ],
    signupUrl: "https://console.cloud.google.com/apis/library/drive.googleapis.com",
    freeTier: "15 GB bepul (Gmail/Photos bilan umumiy), kuniga 750 GB yuklash",
    limitBytes: 15 * 1024 * 1024 * 1024,
    maxUploadBytes: 5 * 1024 * 1024 * 1024 * 1024, // Drive API: 5 TB
    serverUploadMaxBytes: 90 * 1024 * 1024,
    directUpload: "gdrive",
    uploadNote:
      "Drive API: bitta fayl 5 TB gacha (5 120 GB), kuniga 750 GB yuklash. Brauzerdan to'g'ridan-to'g'ri (resumable) yuklash ishlaydi — 399 MB kabi fayllar ham o'tadi. Service account EMAS, OAuth refresh token kerak (service account kvotasi 0).",
    available: () => Boolean(process.env.GOOGLE_REFRESH_TOKEN),
    availableRemote: () => driveConfigured(),
    usedBytes: async () => {
      const info = await driveInfo();
      return info.ok ? Number(info.usageInDrive || 0) : 0;
    },
    upload: (key, body, contentType) => uploadToDrive(key, body, contentType),
    delete: (keyOrUrl) => driveDelete(keyOrUrl),
    list: async () => {
      const files = await driveList();
      return files.map((f) => ({ key: f.key, size: f.size, name: f.name, url: f.url }));
    },
    instructions:
      "1) console.cloud.google.com → Drive API yoqish. 2) OAuth consent screen (External, Testing'da qoldirmang — token 7 kunda o'chadi, 'In production' qiling). 3) Credentials → OAuth client ID → Web application → redirect URI: https://developers.google.com/oauthplayground/oauth2callback. 4) oauthplayground'da scope: https://www.googleapis.com/auth/drive → Authorize → 'Exchange authorization code for tokens' → refresh_token'ni oling. 5) Shu sahifaga Client ID, Secret va refresh token kiriting.",
  },
  {
    id: "neon",
    name: "Neon (Postgres DB)",
    kind: "database",
    bucket: NEON_BUCKET,
    envVars: ["NEON_DATABASE_URL (yoki DATABASE_URL)"],
    signupUrl: "https://neon.tech",
    freeTier: "1 GB/proyekt (20 GB hisob bo'yicha), 100 CU-soat/oy, 5 GB egress/proyekt",
    limitBytes: 1_000_000_000,
    maxUploadBytes: 0,
    available: () => neonAvailable(),
    usedBytes: async () => 0,
    upload: async () => ({ ok: false, error: "Neon fayl storage emas (ma'lumotlar bazasi)" }),
    delete: async () => false,
    list: async () => [],
    instructions:
      "Neon — Postgres ma'lumotlar bazasi (fayl storage emas). neon.tech → project yarating → connection string oling. Bepul: 1 GB/proyekt, 100 CU-soat/oy, 100 proyekt.",
  },
];

export const WORKER_SERVER_UPLOAD_MAX = 90 * 1024 * 1024;

/** Server (Worker) orqali yuklash mumkin bo'lgan maksimal hajm */
export function serverUploadLimitBytes(p?: StorageProvider | null): number {
  return p?.serverUploadMaxBytes ?? WORKER_SERVER_UPLOAD_MAX;
}

/** DB'dagi sozlamalarni ham hisobga oladigan async tekshiruv */
export async function isProviderAvailable(p: StorageProvider): Promise<boolean> {
  if (p.availableRemote) {
    try {
      if (await p.availableRemote()) return true;
    } catch {}
  }
  try {
    return p.available();
  } catch {
    return false;
  }
}

export function getProvider(id: string): StorageProvider | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

export function availableProviders(): StorageProvider[] {
  return PROVIDERS.filter((p) => p.available());
}

export async function availableProviderIds(): Promise<string[]> {
  const out: string[] = [];
  for (const p of PROVIDERS) {
    if (await isProviderAvailable(p)) out.push(p.id);
  }
  return out;
}

export function storageProviders(): StorageProvider[] {
  return PROVIDERS.filter((p) => p.kind === "storage");
}

export function providerForBucket(bucket: string | null | undefined): StorageProvider | undefined {
  if (!bucket) return undefined;
  // map bucket names to provider ids
  const map: Record<string, string> = {
    STORAGE1: "r2-sites",
    R2: "r2",
    TIGRIS: "tigris",
    B2: "b2",
    VERCEL_BLOB: "vercel",
    UPLOADTHING: "uploadthing",
    GDRIVE: "gdrive",
  };
  const id = map[bucket];
  return id ? getProvider(id) : undefined;
}

export async function deleteByBucket(bucket: string | null | undefined, key: string): Promise<boolean> {
  const p = providerForBucket(bucket);
  if (p) return p.delete(key);
  // fallback: try r2 sites
  const { deleteFromStorage } = await import("./storage");
  return deleteFromStorage(key);
}

export async function uploadToProvider(
  providerId: string,
  key: string,
  body: ArrayBuffer | Uint8Array | Blob,
  contentType?: string
): Promise<{ ok: boolean; url?: string; error?: string; bucket: string }> {
  const p = getProvider(providerId);
  if (!p) return { ok: false, error: "Noma'lum provayder", bucket: "" };
  if (!(await isProviderAvailable(p))) {
    return { ok: false, error: `${p.name} sozlanmagan`, bucket: p.bucket };
  }
  const r = await p.upload(key, body, contentType);
  return { ok: r.ok, url: r.url, error: r.error, bucket: p.bucket };
}

export function storageBucketForProvider(providerId: string): string {
  return getProvider(providerId)?.bucket || "STORAGE1";
}

// neon status helper for admin page
export { neonStatus, neonAvailable } from "./providers/neon";
