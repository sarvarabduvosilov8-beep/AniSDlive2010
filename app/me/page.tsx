import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getLang, t } from "@/lib/lang";
import { formatDate } from "@/lib/format";
import { getUserComments, getUserFavorites, getUserHistory } from "@/lib/queries";
import { one } from "@/lib/db";
import { logoutAction } from "@/lib/actions/auth";
import { requestAnimeAction } from "@/lib/actions/user";

export const metadata: Metadata = { title: "Profil" };

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const lang = await getLang();
  const d = t(lang);

  const [favs, history, myComments, reqCount] = await Promise.all([
    getUserFavorites(user.id),
    getUserHistory(user.id),
    getUserComments(user.id),
    one<{ n: number }>("SELECT COUNT(*) AS n FROM requests WHERE user_id = ?", [user.id]),
  ]);

  return (
    <div className="container">
      <section className="panel glass" style={{ marginTop: 6 }}>
        <div className="row spread">
          <div className="row">
            {user.avatar_id ? (
              <img
                className="profile-avatar"
                style={{ width: 52, height: 52 }}
                src={`/api/poster/${user.avatar_id}`}
                alt={user.username}
              />
            ) : (
              <span className="avatar" style={{ width: 52, height: 52, fontSize: 19 }}>
                {user.username.slice(0, 2).toUpperCase()}
              </span>
            )}
            <div>
              <h1 className="h2" style={{ marginBottom: 2 }}>
                {user.display_name || user.username}
              </h1>
              <div className="small dim">
                @{user.username}
                {user.role === "admin" ? " · admin" : ""}
              </div>
            </div>
          </div>
          <div className="row">
            {user.role === "admin" && (
              <Link href="/admin" className="btn btn-sm btn-primary">
                {d.nav_admin}
              </Link>
            )}
            <Link href="/me/settings" className="btn btn-sm">
              ⚙️
            </Link>
            <form action={logoutAction}>
              <button type="submit" className="btn btn-sm btn-danger">
                {d.logout_btn}
              </button>
            </form>
          </div>
        </div>

        <div className="kpi-grid" style={{ marginTop: 18 }}>
          <div className="kpi glass-soft">
            <div className="kpi-value">{favs.length}</div>
            <div className="kpi-label">{d.favorites}</div>
          </div>
          <div className="kpi glass-soft">
            <div className="kpi-value">{myComments.length}</div>
            <div className="kpi-label">{d.my_comments}</div>
          </div>
          <div className="kpi glass-soft">
            <div className="kpi-value">{history.length}</div>
            <div className="kpi-label">{d.history}</div>
          </div>
          <div className="kpi glass-soft">
            <div className="kpi-value">{Number(reqCount?.n || 0)}</div>
            <div className="kpi-label">So'rovlar</div>
          </div>
        </div>

        <div className="small dim" style={{ marginTop: 14 }}>
          {d.member_since}: {formatDate(user.created_at, lang)}
          {user.tg_id ? ` · ${d.joined_tg}` : ""}
        </div>
      </section>

      {sp.ok === "request" && <div className="note note-ok" style={{ marginTop: 14 }}>✅ So'rov yuborildi. Admin ko'rib chiqadi.</div>}

      <div className="section-head">
        <h2 className="h2">{d.favorites}</h2>
        <Link href="/me/watchlist" className="small muted">
          {d.view_all} →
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
        <div className="chips">
          {favs.slice(0, 12).map((f) => (
            <Link key={f.id} href={`/anime/${f.slug}`} className="chip">
              {lang === "en" && f.title_en ? f.title_en : f.title}
            </Link>
          ))}
        </div>
      )}

      <div className="section-head">
        <h2 className="h2">Yangi anime so'rash</h2>
      </div>
      <div className="panel glass-soft">
        <form action={requestAnimeAction}>
          <div className="field">
            <label className="label" htmlFor="title">
              Anime nomi
            </label>
            <input id="title" name="title" className="input" required />
          </div>
          <div className="field">
            <label className="label" htmlFor="note">
              Izoh (ixtiyoriy)
            </label>
            <input id="note" name="note" className="input" />
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            {d.send}
          </button>
        </form>
      </div>

      <div className="section-head">
        <h2 className="h2">{d.my_comments}</h2>
      </div>
      {myComments.length === 0 ? (
        <div className="empty">
          <h3>{d.no_comments}</h3>
        </div>
      ) : (
        <div>
          {myComments.slice(0, 10).map((c) => (
            <div key={c.id} className="comment">
              <div className="comment-head">
                <Link href={`/anime/${c.anime_slug}#reviews`} className="small" style={{ color: "var(--fg)" }}>
                  <b>{c.anime_title}</b>
                </Link>
                {c.rating ? <span className="score">{c.rating}/10</span> : null}
                {c.hidden ? <span className="small dim">(yashirilgan)</span> : null}
              </div>
              <div className="small muted" style={{ whiteSpace: "pre-wrap" }}>
                {c.body}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
