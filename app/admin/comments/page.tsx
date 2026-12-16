import Link from "next/link";
import { q } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { deleteCommentAction, toggleCommentAction } from "@/lib/actions/admin";

export default async function AdminCommentsPage() {
  const rows = await q<any>(
    `SELECT c.id, c.body, c.rating, c.spoiler, c.hidden, c.created_at,
            u.username, a.slug, a.title
       FROM comments c
       JOIN users u ON u.id = c.user_id
       JOIN anime a ON a.id = c.anime_id
      ORDER BY c.created_at DESC LIMIT 200`
  );

  return (
    <div className="panel glass">
      <div className="h3">Izohlar ({rows.length})</div>
      {rows.length === 0 ? (
        <p className="small muted">Hali izoh yo'q.</p>
      ) : (
        <div className="stack">
          {rows.map((c) => (
            <div key={c.id} className="comment" style={{ marginBottom: 0, opacity: c.hidden ? 0.55 : 1 }}>
              <div className="comment-head">
                <b>{c.username}</b>
                {c.rating ? <span className="score">{c.rating}/10</span> : null}
                <Link href={`/anime/${c.slug}#reviews`} className="small" style={{ color: "var(--muted)" }}>
                  {c.title}
                </Link>
                <span className="small dim">· {timeAgo(Number(c.created_at))}</span>
                {c.hidden ? <span className="small dim">(yashirilgan)</span> : null}
                <div className="row-actions" style={{ marginLeft: "auto" }}>
                  <form action={toggleCommentAction}>
                    <input type="hidden" name="id" value={c.id} />
                    <button type="submit" className="btn btn-sm">
                      {c.hidden ? "Ko'rsatish" : "Yashirish"}
                    </button>
                  </form>
                  <form action={deleteCommentAction}>
                    <input type="hidden" name="id" value={c.id} />
                    <button type="submit" className="btn btn-sm btn-danger">
                      O'chirish
                    </button>
                  </form>
                </div>
              </div>
              <div className="small muted" style={{ whiteSpace: "pre-wrap" }}>
                {c.spoiler ? "[spoiler] " : ""}
                {c.body}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
