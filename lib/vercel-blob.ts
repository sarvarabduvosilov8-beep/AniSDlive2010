/**
 * Vercel Blob storage helper.
 * Ishlatish uchun BLOB_READ_WRITE_TOKEN (Sites secret) sozlanishi kerak.
 * Bepul Hobby tier: 1 GB storage, 10 GB transfer (hard limit).
 */
import { put, del, list } from "@vercel/blob";

export const VERCEL_BLOB_BUCKET = "VERCEL_BLOB";

export function vercelBlobAvailable(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export async function uploadToVercelBlob(
  key: string,
  body: ArrayBuffer | Uint8Array | Blob | ReadableStream,
  contentType?: string
): Promise<{ ok: boolean; url?: string; error?: string }> {
  if (!vercelBlobAvailable()) {
    return { ok: false, error: "Vercel Blob token sozlanmagan (BLOB_READ_WRITE_TOKEN)" };
  }
  try {
    const blob = await put(key, body as any, {
      access: "public",
      contentType: contentType || undefined,
      addRandomSuffix: false,
    });
    return { ok: true, url: blob.url };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e) };
  }
}

export async function deleteFromVercelBlob(urlOrKey: string): Promise<boolean> {
  try {
    await del(urlOrKey);
    return true;
  } catch {
    return false;
  }
}

export async function listVercelBlobs(prefix?: string) {
  try {
    const result = await list({ prefix, limit: 1000 });
    return result.blobs || [];
  } catch {
    return [];
  }
}
