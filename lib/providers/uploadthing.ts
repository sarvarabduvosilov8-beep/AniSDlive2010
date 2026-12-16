import { UTApi } from "uploadthing/server";

export const UPLOADTHING_BUCKET = "UPLOADTHING";

export function uploadthingAvailable(): boolean {
  return Boolean(process.env.UPLOADTHING_TOKEN || process.env.UPLOADTHING_SECRET);
}

function makeUtapi(): UTApi {
  const token = process.env.UPLOADTHING_TOKEN;
  const secret = process.env.UPLOADTHING_SECRET;
  if (token) return new UTApi({ token });
  return new UTApi({ apiKey: secret } as any);
}

export async function uploadToUploadThing(
  key: string,
  body: ArrayBuffer | Uint8Array | Blob,
  contentType?: string
): Promise<{ ok: boolean; url?: string; fileKey?: string; error?: string }> {
  if (!uploadthingAvailable()) {
    return { ok: false, error: "UploadThing token sozlanmagan (UPLOADTHING_TOKEN)" };
  }
  try {
    const blob =
      body instanceof Blob ? body : new Blob([body as any], { type: contentType || "application/octet-stream" });
    const file = new File([blob], key.split("/").pop() || "file", {
      type: contentType || blob.type || "application/octet-stream",
    });
    const utapi = makeUtapi();
    const res = await utapi.uploadFiles(file);
    const data = Array.isArray(res) ? res[0] : res;
    if (!data || (data as any).error) {
      return { ok: false, error: String((data as any)?.error?.message || "UploadThing xato") };
    }
    const d: any = (data as any).data || data;
    const url = d?.ufsUrl || d?.url || d?.appUrl;
    const fileKey = d?.key;
    if (!url) return { ok: false, error: "UploadThing URL olinmadi" };
    return { ok: true, url, fileKey: fileKey || key };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e) };
  }
}

export async function deleteFromUploadThing(keyOrUrl: string): Promise<boolean> {
  if (!uploadthingAvailable()) return false;
  try {
    const utapi = makeUtapi();
    // keyOrUrl may be a key or full url; UploadThing deleteFiles expects key
    let key = keyOrUrl;
    if (keyOrUrl.includes("/f/")) {
      key = keyOrUrl.split("/f/").pop() || keyOrUrl;
    }
    const r = await utapi.deleteFiles(key);
    return Boolean(r?.success);
  } catch {
    return false;
  }
}

export async function listUploadThingFiles() {
  if (!uploadthingAvailable()) return [];
  try {
    const utapi = makeUtapi();
    const r = await utapi.listFiles({ limit: 1000 });
    return (r?.files || []).map((f: any) => ({
      key: f.key,
      name: f.name,
      size: Number(f.size || 0),
      url: `https://utfs.io/f/${f.key}`,
    }));
  } catch {
    return [];
  }
}

export async function uploadthingUsage() {
  if (!uploadthingAvailable()) return { used: 0, limit: 0 };
  try {
    const utapi = makeUtapi();
    const info = await utapi.getUsageInfo();
    return {
      used: Number(info?.totalBytes || info?.appTotalBytes || 0),
      limit: Number(info?.limitBytes || 2_000_000_000),
    };
  } catch {
    return { used: 0, limit: 2_000_000_000 };
  }
}