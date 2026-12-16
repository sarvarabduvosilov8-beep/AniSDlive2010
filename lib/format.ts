/**
 * archive.org havolasini embed pleyerga aylantirish.
 * `autoplay: true` bo'lsa video darhol ijro etiladi (archive.org/embed/...?autoplay=1).
 */

export function archiveId(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = String(input).trim();
  if (!raw) return null;
  const m = raw.match(
    /archive\.org\/(?:details|embed|download|stream|services\/stream)\/([^/?#]+)/i
  );
  if (m && m[1]) return decodeURIComponent(m[1]);
  if (/^https?:\/\//i.test(raw)) return null;
  if (/^[A-Za-z0-9._-]{3,}$/.test(raw)) return raw;
  return null;
}

export function archiveEmbed(
  input: string | null | undefined,
  opts: { autoplay?: boolean } = {}
): string | null {
  const id = archiveId(input);
  if (!id) return null;
  return `https://archive.org/embed/${id}${opts.autoplay ? "?autoplay=1" : ""}`;
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 70);
}

export function formatNumber(n: number | null | undefined, lang: "uz" | "en" = "uz") {
  const v = Number(n || 0);
  if (lang === "en") {
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
    if (v >= 1_000) return (v / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
    return String(v);
  }
  if (v >= 1_000_000) return (v / 1_000_000).toFixed(1).replace(/\.0$/, "") + " mln";
  if (v >= 1_000) return (v / 1_000).toFixed(1).replace(/\.0$/, "") + " ming";
  return String(v);
}

export function formatDate(ts: number | null | undefined, lang: "uz" | "en" = "uz") {
  if (!ts) return "—";
  const d = new Date(Number(ts));
  return d.toLocaleDateString(lang === "en" ? "en-GB" : "uz-UZ", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function timeAgo(ts: number, lang: "uz" | "en" = "uz"): string {
  const diff = Date.now() - Number(ts);
  const min = Math.floor(diff / 60000);
  const hour = Math.floor(min / 60);
  const day = Math.floor(hour / 24);
  if (lang === "en") {
    if (min < 1) return "just now";
    if (min < 60) return `${min}m ago`;
    if (hour < 24) return `${hour}h ago`;
    if (day < 30) return `${day}d ago`;
    return formatDate(ts, "en");
  }
  if (min < 1) return "hozir";
  if (min < 60) return `${min} daqiqa oldin`;
  if (hour < 24) return `${hour} soat oldin`;
  if (day < 30) return `${day} kun oldin`;
  return formatDate(ts, "uz");
}

export function ratingText(v: number | null | undefined): string {
  const n = Number(v || 0);
  return n > 0 ? n.toFixed(1) : "—";
}
