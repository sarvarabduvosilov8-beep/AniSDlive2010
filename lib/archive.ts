import { archiveId } from "./format";

/**
 * archive.org item metadata'ni o'qib, brauzerda to'g'ridan-to'g'ri ijro etiladigan
 * video fayl URL'ini qaytaradi. Muvaffaqiyatsiz bo'lsa null (iframe fallback).
 */
export async function getArchiveVideoUrl(
  input: string | null | undefined
): Promise<string | null> {
  const id = archiveId(input);
  if (!id) return null;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
      signal: ctrl.signal,
      // cache hint (Workers/Node ikkalasida ishlaydi)
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const json: any = await res.json().catch(() => null);
    const files: any[] = Array.isArray(json?.files) ? json.files : [];
    if (!files.length) return null;

    const playableExt = /\.(mp4|webm|ogv|ogg|m3u8)(\?|$)/i;
    let best: any = null;
    for (const f of files) {
      if (!f || typeof f.name !== "string") continue;
      const name = f.name as string;
      const format = String(f.format || "").toLowerCase();
      const ok =
        playableExt.test(name) ||
        format.includes("h.264") ||
        format.includes("mpeg4") ||
        format.includes("webm") ||
        format.includes("ogg");
      if (!ok) continue;
      if (f.size && Number(f.size) <= 0) continue;
      if (!best) {
        best = f;
        continue;
      }
      // mp4 ustunlik qilsin
      const bestMp4 = /\.mp4(\?|$)/i.test(best.name);
      const curMp4 = /\.mp4(\?|$)/i.test(name);
      if (curMp4 && !bestMp4) best = f;
    }
    if (!best) return null;
    return `https://archive.org/download/${id}/${encodeURIComponent(best.name)}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
