import { headers } from "next/headers";

/** Production sayt manzili — SITE_URL xato bo'lsa ham ishlaydigan zaxira */
export const PRODUCTION_ORIGIN = "https://anisdlive-duw5ds.freebuff.site";

export function normalizeOrigin(input?: string | null): string {
  const s = String(input || "").trim().replace(/\/+$/, "");
  return /^https?:\/\//i.test(s) ? s : "";
}

export function isPreviewOrigin(origin: string): boolean {
  return /-preview\./i.test(origin) || /localhost|127\.0\.0\.1|\[::1\]/i.test(origin);
}

/**
 * Bot havolalari, webhook va kanal postlari uchun manzil.
 * SITE_URL preview'ga qaratilgan bo'lsa ham har doim production manzil qaytadi,
 * aks holda kanaldagi havolalar va Mini App tugmasi vaqtinchalik preview'ga ketadi.
 */
export async function siteOrigin(): Promise<string> {
  let requestOrigin = "";
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") || h.get("host") || "";
    const proto =
      h.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
    if (host) requestOrigin = normalizeOrigin(`${proto}://${host}`);
  } catch {}

  const envOrigin = normalizeOrigin(process.env.SITE_URL);

  if (requestOrigin && !isPreviewOrigin(requestOrigin)) return requestOrigin;
  if (envOrigin && !isPreviewOrigin(envOrigin)) return envOrigin;
  return PRODUCTION_ORIGIN;
}
