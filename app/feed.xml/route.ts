import { listAnime } from "@/lib/queries";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function GET() {
  const origin = await siteOrigin();
  const items = await listAnime({ sort: "new", limit: 30 });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>AniSDlive — yangi animelar</title>
    <link>${origin}</link>
    <description>AniSDlive anime katalogi yangi qo'shilganlar</description>
    <language>uz</language>
    ${items
      .map(
        (a) => `<item>
      <title>${escapeXml(a.title)}</title>
      <link>${origin}/anime/${a.slug}</link>
      <guid>${origin}/anime/${a.slug}</guid>
      <pubDate>${new Date(a.created_at).toUTCString()}</pubDate>
      <description>${escapeXml(a.title_en || a.title)}</description>
    </item>`
      )
      .join("\n")}
  </channel>
</rss>`;
  return new Response(xml, {
    headers: { "content-type": "application/rss+xml; charset=utf-8" },
  });
}

function escapeXml(s: string) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
