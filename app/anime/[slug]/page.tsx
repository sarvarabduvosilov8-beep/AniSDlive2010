import Link from "next/link";
import { notFound } from "next/navigation";
import { getLang, t, pick, statusLabel } from "@/lib/lang";
import { getCurrentUser } from "@/lib/auth";
import {
  getAnimeBySlug,
  getAnimeGenres,
  getComments,
  getEpisodes,
  getRatingStats,
  getSimilarAnime,
  incrementViews,
  isFavorite,
} from "@/lib/queries";
import { formatNumber, ratingText, timeAgo } from "@/lib/format";
import { toggleFavoriteAction, submitCommentAction, deleteOwnCommentAction } from "@/lib/actions/user";
import { IconBookmark, IconPlay, IconStar } from "@/components/icons";
import PosterCard from "@/components/PosterCard";

export default async function AnimePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const lang = await getLang();
  const d = t(lang);

  const anime = await getAnimeBySlug(slug);
  if (!anime) notFound();

  // Har bir ochilish ko'rishlar hisobiga qo'shiladi (hamma uchun ko'rinadi)
  try {
    await incrementViews(anime.id);
  } catch {
    /* hisoblashda xatolik sahifani to'xtatmaydi */
  }
  const viewCount = Number(anime.views || 0) + 1;

  const [episodes, genres, comments, ratingStats, user, similar] = await Promise.all([
    getEpisodes(anime.id),
    getAnimeGenres(anime.id),
    getComments(anime.id),
    getRatingStats(anime.id),
    getCurrentUser(),
    getSimilarAnime(anime.id, 6),
  ]);

  const fav = user ? await isFavorite(user.id, anime.id) : false;
  const myComment = user ? comments.find((c) => c.user_id === user.id) : undefined;

  const title = pick(lang, anime.title, anime.title_en);
  const description = pick(lang, anime.description_uz, anime.description_en);

  return (
    <div className="container">
      <Link href="/browse" className="small muted" style={{ textDecoration: "none" }}>
        ← {d.back}
      </Link>

      <section className="detail" style={{ marginTop: 14 }}>
        <div>
          <div className="detail-poster">
            {anime.poster_id ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/poster/${anime.poster_id}`} alt={title} />
            ) : (
              <div className="poster-fallback">{title}</div>
            )}
          </div>
        </div>

        <div style={{ minWidth: 0 }}>
          <h1 className="h1" style={{ fontSize: "clamp(26px,4vw,42px)" }}>
            {title}
          </h1>
          {anime.title_en && anime.title_en !== title && (
            <div className="small muted">{anime.title_en}</div>
          )}
          {anime.original_title && (
            <div className="small dim">{anime.original_title}</div>
          )}

          <div className="meta-row">
            <span className="stat-pill">⭐ {ratingStats.avg ? ratingText(ratingStats.avg) : d.no_rating}</span>
            <span className="stat-pill" title={d.views}>
              👁 {formatNumber(viewCount, lang)} {d.views}
            </span>
            <span className="stat-pill">📅 {anime.year || "—"}</span>
            <span className="stat-pill">{anime.format}</span>
            <span className="stat-pill">{statusLabel(lang, anime.status)}</span>
            {anime.code && <span className="stat-pill">🆔 {anime.code}</span>}
            {anime.studio && <span className="stat-pill">{anime.studio}</span>}
          </div>

          {genres.length > 0 && (
            <div className="chips" style={{ marginBottom: 16 }}>
              {genres.map((g) => (
                <Link key={g.slug} href={`/browse?genre=${g.slug}`} className="chip">
                  {lang === "en" ? g.name_en : g.name_uz}
                </Link>
              ))}
            </div>
          )}

          {description && (
            <p style={{ color: "var(--muted)", maxWidth: "70ch", whiteSpace: "pre-wrap" }}>
              {description}
            </p>
          )}

          <div className="row" style={{ marginTop: 18 }}>
            {episodes.length > 0 ? (
              <Link
                href={`/watch/${anime.slug}/${episodes[0].number}`}
                className="btn btn-primary"
              >
                <IconPlay className="small" /> {d.watch_now}
              </Link>
            ) : (
              <span className="stat-pill">{d.no_episodes}</span>
            )}
            <form action={toggleFavoriteAction}>
              <input type="hidden" name="anime_id" value={anime.id} />
              <input type="hidden" name="slug" value={anime.slug} />
              <button type="submit" className={"btn" + (fav ? " btn-primary" : "")}>
                <IconBookmark className="small" /> {fav ? d.unfavorite : d.favorite}
              </button>
            </form>
          </div>

          <div className="row" style={{ marginTop: 12, gap: 8, flexWrap: "wrap" }}>
            <a
              href={`https://t.me/share/url?url=${encodeURIComponent(`https://anisdlive-duw5ds.freebuff.site/anime/${anime.slug}`)}&text=${encodeURIComponent(title)}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm"
            >
              📤 Telegram'da ulashish
            </a>
            <a
              href={`/feed.xml`}
              className="btn btn-sm"
              title="RSS"
            >
              📡 RSS
            </a>
          </div>
        </div>
      </section>

      <div className="section-head">
        <h2 className="h2">{d.episodes}</h2>
        <span className="small dim">{episodes.length}</span>
      </div>

      {episodes.length === 0 ? (
        <div className="empty">
          <h3>{d.no_episodes}</h3>
          <p>{d.player_note}</p>
        </div>
      ) : (
        <div className="ep-grid">
          {episodes.map((e) => (
            <Link key={e.id} href={`/watch/${anime.slug}/${e.number}`} className="ep">
              {e.number}
            </Link>
          ))}
        </div>
      )}

      {similar.length > 0 && (
        <>
          <div className="section-head">
            <h2 className="h2">{lang === "en" ? "Similar anime" : "O'xshash animelar"}</h2>
            <Link href="/browse" className="small muted">
              {d.view_all} →
            </Link>
          </div>
          <div className="grid-posters">
            {similar.map((a) => (
              <PosterCard key={a.id} item={a} lang={lang} />
            ))}
          </div>
        </>
      )}

      <div id="reviews" className="section-head">
        <h2 className="h2">
          {d.comments} <span className="dim" style={{ fontSize: 14 }}>({comments.length})</span>
        </h2>
      </div>

      <div className="panel glass-soft" style={{ marginBottom: 18 }}>
        {user ? (
          <form action={submitCommentAction}>
            <input type="hidden" name="anime_id" value={anime.id} />
            <input type="hidden" name="slug" value={anime.slug} />
            <div className="field">
              <label className="label" htmlFor="rating">
                {d.your_rating}
              </label>
              <input
                id="rating"
                name="rating"
                type="number"
                min={1}
                max={10}
                defaultValue={myComment?.rating || ""}
                className="input"
                style={{ maxWidth: 120 }}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="body">
                {d.write_comment}
              </label>
              <textarea
                id="body"
                name="body"
                className="textarea"
                placeholder={d.comment_placeholder}
                defaultValue={myComment?.body || ""}
                required
              />
            </div>
            <div className="row spread">
              <label className="small muted row" style={{ gap: 6 }}>
                <input type="checkbox" name="spoiler" defaultChecked={Boolean(myComment?.spoiler)} />
                {d.spoiler}
              </label>
              <button type="submit" className="btn btn-primary btn-sm">
                {myComment ? d.update : d.send}
              </button>
            </div>
          </form>
        ) : (
          <div className="row spread">
            <span className="small muted">{d.login_to_comment}</span>
            <Link
              href={`/login?next=${encodeURIComponent(`/anime/${anime.slug}#reviews`)}`}
              className="btn btn-sm btn-primary"
            >
              {d.nav_login}
            </Link>
          </div>
        )}
      </div>

      {comments.length === 0 ? (
        <div className="empty">
          <h3>{d.no_comments}</h3>
        </div>
      ) : (
        <div>
          {comments.map((c) => (
            <div key={c.id} className="comment">
              <div className="comment-head">
                <span className="avatar">
                  {(c.display_name || c.username).slice(0, 2).toUpperCase()}
                </span>
                <b>{c.display_name || c.username}</b>
                {c.rating ? (
                  <span className="score">
                    <IconStar className="small" /> {c.rating}/10
                  </span>
                ) : null}
                <span className="small dim">· {timeAgo(Number(c.created_at), lang)}</span>
                {user && c.user_id === user.id && (
                  <form action={deleteOwnCommentAction} style={{ marginLeft: "auto" }}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="slug" value={anime.slug} />
                    <button type="submit" className="btn btn-sm btn-danger">
                      ✕
                    </button>
                  </form>
                )}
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
