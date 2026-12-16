import Link from "next/link";
import { getLang, t, pick, statusLabel } from "@/lib/lang";
import { getCurrentUser } from "@/lib/auth";
import {
  getGenres,
  getStats,
  listAnime,
  getUserHistory,
  getRecentlyUpdated,
} from "@/lib/queries";
import { formatNumber, ratingText } from "@/lib/format";
import { q } from "@/lib/db";
import PosterCard from "@/components/PosterCard";
import { IconPlay, IconStar, IconTelegram } from "@/components/icons";

export default async function HomePage() {
  const lang = await getLang();
  const d = t(lang);
  const year = new Date().getFullYear();

  const [user, latest, top, rated, genres, stats, updated, seasonal] = await Promise.all([
    getCurrentUser(),
    listAnime({ sort: "new", limit: 12 }),
    listAnime({ sort: "views", limit: 10 }),
    listAnime({ sort: "rating", limit: 6 }),
    getGenres(),
    getStats(),
    getRecentlyUpdated(8),
    listAnime({ year, sort: "new", limit: 6 }),
  ]);
  const history = user ? await getUserHistory(user.id) : [];
  const continueItems = history.slice(0, 6);

  // Kam kontent bo'lsa bir xil bo'limlar takrorlanmasin
  const few = stats.anime < 12;
  const genreCountRows = await q<{ slug: string; n: number }>(
    `SELECT g.slug, COUNT(ag.anime_id) AS n FROM genres g
       LEFT JOIN anime_genres ag ON ag.genre_id = g.id GROUP BY g.id`
  );
  const genreCount = new Map(genreCountRows.map((r) => [r.slug, Number(r.n || 0)]));
  const filledGenres = genres.filter((g) => (genreCount.get(g.slug) || 0) > 0);

  const hero = latest[0] || null;
  const heroTitle = hero ? (lang === "en" && hero.title_en ? hero.title_en : hero.title) : null;
  const empty = !hero;
  const heroPoster = hero?.poster_id ? `/api/poster/${hero.poster_id}` : null;
  const seasonalItems = seasonal.filter((a) => a.id !== hero?.id).slice(0, 6);

  return (
    <div className="container home">
      <section className={`hero-premium${heroPoster ? " with-art" : ""}`}>
        {heroPoster && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="hero-bg" src={heroPoster} alt="" aria-hidden="true" />
            <div className="hero-bg-veil" />
          </>
        )}
        <div className="hero-inner">
          <div className="hero-copy">
            <span className="hero-kicker">
              {lang === "en" ? "✦ Featured on AniSDlive" : `✦ ${d.home_kicker}`}
            </span>
            <h1 className="hero-title">{empty ? d.home_title : heroTitle}</h1>
            <div className="hero-meta">
              {!empty && (
                <>
                  {hero!.year && <span className="hero-chip">{hero!.year}</span>}
                  <span className="hero-chip">{hero!.format || "TV"}</span>
                  <span className="hero-chip">{statusLabel(lang, hero!.status)}</span>
                  {hero!.rating ? <span className="hero-chip gold">★ {ratingText(hero!.rating)}</span> : null}
                </>
              )}
            </div>
            <p className="hero-sub">{empty ? d.home_sub : d.hero_promise}</p>
            <div className="hero-actions">
              {hero ? (
                <>
                  <Link href={`/anime/${hero.slug}`} className="btn btn-primary btn-lg">
                    <IconPlay className="small" /> {d.watch_now}
                  </Link>
                  <Link href={`/anime/${hero.slug}`} className="btn btn-lg">
                    {lang === "en" ? "More details" : "Batafsil"}
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href={user?.role === "admin" ? "/admin/anime/new" : "/login?next=/admin"}
                    className="btn btn-primary btn-lg"
                  >
                    {d.home_cta_admin}
                  </Link>
                  <Link href="https://t.me/AniSDlive" className="btn btn-lg" target="_blank" rel="noreferrer">
                    <IconTelegram className="small" /> Telegram
                  </Link>
                </>
              )}
            </div>
            {!few && <div className="hero-stats">
              <div>
                <b>{stats.anime}</b>
                <span>{lang === "en" ? "Anime" : "Anime"}</span>
              </div>
              <div>
                <b>{stats.episodes}</b>
                <span>{lang === "en" ? "Episodes" : "Qismlar"}</span>
              </div>
              <div>
                <b>{stats.users}</b>
                <span>{lang === "en" ? "Members" : "A'zolar"}</span>
              </div>
              <div>
                <b>{formatNumber(stats.views, lang)}</b>
                <span>{lang === "en" ? "Views" : "Ko'rishlar"}</span>
              </div>
            </div>}
          </div>

          {hero && (
            <div className="hero-poster-wrap">
              <Link href={`/anime/${hero.slug}`} className="hero-poster">
                {heroPoster ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={heroPoster} alt={heroTitle || ""} fetchPriority="high" />
                ) : (
                  <div className="poster-fallback">{heroTitle}</div>
                )}
                <span className="hero-poster-play">
                  <IconPlay />
                </span>
              </Link>
              {filledGenres.length > 0 && (
                <div className="hero-tags">
                  {filledGenres.slice(0, 3).map((g) => (
                    <Link key={g.slug} href={`/browse?genre=${g.slug}`} className="hero-tag">
                      {lang === "en" ? g.name_en : g.name_uz}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {continueItems.length > 0 && (
        <section>
          <div className="section-head">
            <h2 className="h2">{lang === "en" ? "Continue watching" : "Davom etish"}</h2>
            <Link href="/me/watchlist" className="link-more">
              {d.view_all} →
            </Link>
          </div>
          <div className="shelf">
            {continueItems.map((h) => (
              <Link key={h.id} href={`/watch/${h.slug}/${h.episode_number}`} className="continue-card">
                <div className="continue-art">
                  {h.poster_id ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/poster/${h.poster_id}`} alt={h.title} loading="lazy" decoding="async" />
                  ) : (
                    <div className="poster-fallback">{h.title}</div>
                  )}
                  <span className="continue-play">
                    <IconPlay />
                  </span>
                </div>
                <div className="continue-meta">
                  <b>{lang === "en" && h.title_en ? h.title_en : h.title}</b>
                  <span>
                    {d.episode} {h.episode_number}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {empty && (
        <div className="empty" style={{ marginTop: 22 }}>
          <h3>{d.empty_catalog_title}</h3>
          <p>{d.empty_catalog_sub}</p>
          <div style={{ marginTop: 16 }}>
            <Link
              href={user?.role === "admin" ? "/admin/anime/new" : "/login?next=/admin"}
              className="btn btn-primary btn-sm"
            >
              {d.home_cta_admin}
            </Link>
          </div>
        </div>
      )}

      {!empty && few && (
        <section>
          <div className="section-head">
            <h2 className="h2">{d.catalog_title}</h2>
            <Link href="/browse" className="link-more">
              {d.view_all} →
            </Link>
          </div>
          <div className="grid-posters">
            {latest.map((a) => (
              <PosterCard key={a.id} item={a} lang={lang} />
            ))}
          </div>
        </section>
      )}

      {!empty && !few && (
        <>
          <section>
            <div className="section-head">
              <h2 className="h2">{lang === "en" ? "Trending this week" : "Bu hafta trendda"}</h2>
              <Link href="/browse?sort=views" className="link-more">
                {d.view_all} →
              </Link>
            </div>
            <div className="grid-posters ranked">
              {top.map((a, i) => (
                <PosterCard key={a.id} item={a} lang={lang} rank={i + 1} />
              ))}
            </div>
          </section>

          <section>
            <div className="section-head">
              <h2 className="h2">{d.latest}</h2>
              <Link href="/browse" className="link-more">
                {d.view_all} →
              </Link>
            </div>
            <div className="grid-posters">
              {latest.map((a) => (
                <PosterCard key={a.id} item={a} lang={lang} />
              ))}
            </div>
          </section>

          {updated.length > 0 && (
            <section>
              <div className="section-head">
                <h2 className="h2">{lang === "en" ? "Recently updated episodes" : "Yangi qo'shilgan qismlar"}</h2>
                <Link href="/browse?sort=new" className="link-more">
                  {d.view_all} →
                </Link>
              </div>
              <div className="grid-posters">
                {updated.map((a) => (
                  <PosterCard key={a.id} item={a} lang={lang} />
                ))}
              </div>
            </section>
          )}

          {rated.length > 0 && (
            <section>
              <div className="section-head">
                <h2 className="h2">{lang === "en" ? "Top rated" : "Eng yuqori baholangan"}</h2>
                <Link href="/browse?sort=rating" className="link-more">
                  {d.view_all} →
                </Link>
              </div>
              <div className="grid-posters">
                {rated.map((a) => (
                  <PosterCard key={a.id} item={a} lang={lang} />
                ))}
              </div>
            </section>
          )}

          {seasonalItems.length > 0 && (
            <section>
              <div className="section-head">
                <h2 className="h2">{lang === "en" ? `Season ${year}` : `${year} mavsumi`}</h2>
                <Link href={`/browse?year=${year}`} className="link-more">
                  {d.view_all} →
                </Link>
              </div>
              <div className="grid-posters">
                {seasonalItems.map((a) => (
                  <PosterCard key={a.id} item={a} lang={lang} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {filledGenres.length > 0 && (
      <section>
        <div className="section-head">
          <h2 className="h2">{d.genres}</h2>
          <Link href="/genres" className="link-more">
            {d.view_all} →
          </Link>
        </div>
        <div className="genre-tiles">
          {filledGenres.slice(0, 12).map((g, i) => (
            <Link
              key={g.slug}
              href={`/browse?genre=${g.slug}`}
              className="genre-tile"
              style={{ ["--tint" as any]: `hsl(${(i * 47) % 360} 70% 58%)` }}
            >
              <span>{lang === "en" ? g.name_en : g.name_uz}</span>
              <i aria-hidden="true">→</i>
            </Link>
          ))}
        </div>
      </section>
      )}

      <section className="cta-band">
        <div>
          <div className="h3">
            <IconStar className="small" /> AniSDlive Mini App
          </div>
          <div className="small muted">
            {lang === "en"
              ? "Open the catalog inside Telegram — one tap."
              : "Katalogni Telegram ichida oching — bir tugma bilan."}
          </div>
        </div>
        <div className="row">
          <a
            href="https://t.me/AniSDlive"
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary btn-sm"
          >
            <IconTelegram className="small" /> @AniSDlive
          </a>
          <Link href="/commands" className="btn btn-sm">
            {lang === "en" ? "Bot commands" : "Bot buyruqlari"}
          </Link>
        </div>
      </section>
    </div>
  );
}
