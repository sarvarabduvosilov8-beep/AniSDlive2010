import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getLang, t } from "@/lib/lang";
import { getUserFavorites, getUserHistory } from "@/lib/queries";
import { formatNumber, timeAgo } from "@/lib/format";
import { removeFavoriteAction } from "@/lib/actions/user";

export const metadata: Metadata = { title: "Sevimlilar" };

export default async function WatchlistPage() {
  const user = await requireUser();
  const lang = await getLang();
  const d = t(lang);
  const [favs, history] = await Promise.all([
    getUserFavorites(user.id),
    getUserHistory(user.id),
  ]);

  return (
    <div className="container">
      <div className="section-head" style={{ marginTop: 6 }}>
        <h1 className="h2">{d.favorites}</h1>
        <Link href="/me" className="small muted">
          ← {d.profile}
        </Link>
      </div>

      {favs.length === 0 ? (
        <div className="empty">
          <h3>{d.favorites_empty}</h3>
          <p>
            <Link href="/browse">{d.nav_browse} →</Link>
          </p>
        </div>
      ) : (
        <div className="grid-posters">
          {favs.map((f) => (
            <div key={f.id} className="stack" style={{ gap: 6 }}>
              <Link href={`/anime/${f.slug}`} className="poster-card">
                <div className="poster-frame">
                  {f.poster_id ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/poster/${f.poster_id}`} alt={f.title} loading="lazy" />
                  ) : (
                    <div className="poster-fallback">{f.title}</div>
                  )}
                </div>
                <div className="poster-meta">
                  <div className="poster-title">
                    {lang === "en" && f.title_en ? f.title_en : f.title}
                  </div>
                  <div className="poster-sub">
                    <span>{f.year || "—"}</span>
                    <span>·</span>
                    <span>{formatNumber(f.views, lang)}</span>
                  </div>
                </div>
              </Link>
              <form action={removeFavoriteAction}>
                <input type="hidden" name="anime_id" value={f.id} />
                <button type="submit" className="btn btn-sm btn-danger btn-block">
                  ✕
                </button>
              </form>
            </div>
          ))}
        </div>
      )}

      <div className="section-head">
        <h2 className="h2">{d.history}</h2>
      </div>
      {history.length === 0 ? (
        <div className="empty">
          <h3>{d.history_empty}</h3>
        </div>
      ) : (
        <div className="stack">
          {history.map((h) => (
            <Link
              key={h.id}
              href={`/watch/${h.slug}/${h.episode_number}`}
              className="panel glass-soft row spread"
              style={{ textDecoration: "none", color: "inherit" }}
            >
              <div>
                <b>{lang === "en" && h.title_en ? h.title_en : h.title}</b>
                <div className="small dim">
                  {d.episode} {h.episode_number} · {timeAgo(Number(h.updated_at), lang)}
                </div>
              </div>
              <span className="stat-pill">▶</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
