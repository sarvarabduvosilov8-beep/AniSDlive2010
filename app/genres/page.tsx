import Link from "next/link";
import type { Metadata } from "next";
import { getLang, t } from "@/lib/lang";
import { q } from "@/lib/db";

export const metadata: Metadata = { title: "Janrlar" };

export default async function GenresPage() {
  const lang = await getLang();
  const d = t(lang);

  const all = await q<{ slug: string; name_uz: string; name_en: string; n: number }>(
    `SELECT g.slug, g.name_uz, g.name_en, COUNT(ag.anime_id) AS n
       FROM genres g LEFT JOIN anime_genres ag ON ag.genre_id = g.id
      GROUP BY g.id ORDER BY n DESC, g.name_uz ASC`
  );
  // Bo'sh janrlar bo'sh sahifaga olib boradi — ularni ko'rsatmaymiz
  const rows = all.filter((g) => Number(g.n || 0) > 0);

  return (
    <div className="container">
      <div className="section-head" style={{ marginTop: 6 }}>
        <h1 className="h2">{d.genres}</h1>
      </div>
      <div className="grid-posters">
        {rows.map((g) => (
          <Link key={g.slug} href={`/browse?genre=${g.slug}`} className="panel glass-soft" style={{ textDecoration: "none", color: "inherit" }}>
            <div className="h3">
              {lang === "en" ? g.name_en : g.name_uz} · {Number(g.n)}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
