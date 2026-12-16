import Link from "next/link";
import type { Metadata } from "next";
import { getLang, t } from "@/lib/lang";
import { q } from "@/lib/db";
import { timeAgo } from "@/lib/format";

export const metadata: Metadata = { title: "Izohlar" };

export default async function ReviewsPage() {
  const lang = await getLang();
  const d = t(lang);

  const rows = await q<{
    id: number;
    rating: number | null;
    body: string;
    spoiler: number;
    created_at: number;
    username: string;
    anime_slug: string;
    anime_title: string;
    poster_id: string | null;
  }>(
    `SELECT c.id, c.rating, c.body, c.spoiler, c.created_at, u.username,
            a.slug AS anime_slug, a.title AS anime_title, a.poster_id
       FROM comments c
       JOIN users u ON u.id = c.user_id
       JOIN anime a ON a.id = c.anime_id
      WHERE c.hidden = 0
      ORDER BY c.created_at DESC LIMIT 60`
  );

  return (
    <div className="container">
      <div className="section-head" style={{ marginTop: 6 }}>
        <h1 className="h2">{d.comments}</h1>
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          <h3>{d.no_comments}</h3>
          <p>{d.login_to_comment}</p>
        </div>
      ) : (
        <div className="stack">
          {rows.map((c) => (
            <div key={c.id} className="comment">
              <div className="comment-head">
                <span className="avatar">{c.username.slice(0, 2).toUpperCase()}</span>
                <b>{c.username}</b>
                {c.rating ? <span className="score">{c.rating}/10</span> : null}
                <span className="small dim">· {timeAgo(Number(c.created_at), lang)}</span>
                <Link
                  href={`/anime/${c.anime_slug}#reviews`}
                  className="small"
                  style={{ marginLeft: "auto", color: "var(--muted)" }}
                >
                  {c.anime_title} →
                </Link>
              </div>
              <div className="small" style={{ whiteSpace: "pre-wrap" }}>
                {c.spoiler ? <i className="dim">[{d.spoiler}] </i> : null}
                {c.body}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
