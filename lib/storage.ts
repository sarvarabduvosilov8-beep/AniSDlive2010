/**
 * Cloudflare R2 storage helper (Freebuff Sites binding: STORAGE1).
 * Har bir muhitda bitta R2 bucket mavjud (platform cheklovi).
 * "Storage slot" lar bucket ichidagi key prefikslari orqali tashkil etiladi.
 */

import { getCloudflareContext } from "@opennextjs/cloudflare";

export const STORAGE_BUCKET_NAME = "STORAGE1";
export const STORAGE_LIMIT_BYTES = 2_000_000_000; // platform free tier: 2 GB

type R2BucketLike = {
  put: (key: string, value: any, opts?: any) => Promise<any>;
  get: (key: string, opts?: any) => Promise<any>;
  delete: (key: string | string[]) => Promise<void>;
  list: (opts?: any) => Promise<any>;
  head: (key: string) => Promise<any>;
};

function getBucket(): R2BucketLike | null {
  try {
    const ctx: any = getCloudflareContext({ async: false });
    const env = ctx?.env || {};
    const b = env[STORAGE_BUCKET_NAME];
    return b ? (b as R2BucketLike) : null;
  } catch {
    try {
      // async fallback
    } catch {}
    return null;
  }
}

export async function getStorageBucket(): Promise<R2BucketLike | null> {
  // try sync first
  const sync = getBucket();
  if (sync) return sync;
  try {
    const ctx: any = await (getCloudflareContext as any)({ async: true });
    const env = ctx?.env || {};
    const b = env[STORAGE_BUCKET_NAME];
    return b ? (b as R2BucketLike) : null;
  } catch {
    return null;
  }
}

export function storageAvailable(): boolean {
  return getBucket() !== null;
}

export async function uploadToStorage(
  key: string,
  body: ArrayBuffer | Uint8Array | ReadableStream | Blob,
  contentType?: string
): Promise<{ ok: boolean; error?: string }> {
  const bucket = await getStorageBucket();
  if (!bucket) return { ok: false, error: "R2 storage mavjud emas (local dev yoki binding yo'q)" };
  try {
    await bucket.put(key, body, {
      httpMetadata: contentType ? { contentType } : undefined,
    });
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e) };
  }
}

export async function getFromStorage(key: string, range?: { offset: number; length?: number }) {
  const bucket = await getStorageBucket();
  if (!bucket) return null;
  try {
    const opts: any = {};
    if (range) opts.range = range;
    const obj = await bucket.get(key, opts);
    return obj;
  } catch {
    return null;
  }
}

export async function deleteFromStorage(key: string): Promise<boolean> {
  const bucket = await getStorageBucket();
  if (!bucket) return false;
  try {
    await bucket.delete(key);
    return true;
  } catch {
    return false;
  }
}

export function storageKeyFor(animeId: number, episodeNumber: number, filename: string): string {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  return `anime/${animeId}/ep${episodeNumber}/${Date.now()}_${safe}`;
}

export async function storageUsageBytes(bucket?: string): Promise<number> {
  // DB'dagi storage_files summasi — bucket berilsa faqat shu storage hisoblanadi
  try {
    const { one } = await import("./db");
    const row = bucket
      ? await one<{ s: number | null }>(
          "SELECT COALESCE(SUM(size), 0) AS s FROM storage_files WHERE bucket = ?",
          [bucket]
        )
      : await one<{ s: number | null }>("SELECT COALESCE(SUM(size), 0) AS s FROM storage_files");
    return Number(row?.s || 0);
  } catch {
    return 0;
  }
}

export async function storageUsageByBucket(): Promise<Record<string, number>> {
  try {
    const { q } = await import("./db");
    const rows = await q<{ bucket: string | null; s: number | null }>(
      "SELECT bucket, COALESCE(SUM(size), 0) AS s FROM storage_files GROUP BY bucket"
    );
    const map: Record<string, number> = {};
    for (const r of rows) {
      if (r.bucket) map[r.bucket] = Number(r.s || 0);
    }
    return map;
  } catch {
    return {};
  }
}