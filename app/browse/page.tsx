import Link from "next/link";
import type { Metadata } from "next";
import { getLang, t } from "@/lib/lang";
import { countAnime, getGenres, getYears, listAnime, type SortKey } from "@/lib/queries";
import PosterCard from "@/components/PosterCard";

export const metadata: Metadata = { title: "Katalog" };

type Params = {
  q?: string;
  genre?: string;
  year?: string;
  format?: string;
  sort?: string;
  page?: string;
};

const PER_PAGE = 24;

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const sp = await searchParams;
  const lang = await getLang();
  const d = t(lang);

  const sort: SortKey =
    sp.sort === "views" || sp.sort === "rating" || sp.sort === "title"
      ? (sp.sort as SortKey)
      : "new";
  const page = Math.max(1, Number(sp.page || 1) || 1);
  const year = sp.year ? Number(sp.year) : null;
  const q = (sp.q || "").trim();

  const [items, total, genres, years] = await Promise.all([
    listAnime({
      q: q || undefined,
      genre: sp.genre || undefined,
      year,
      format: sp.format || undefined,
      sort,
      limit: PER_PAGE,
      offset: (page - 1) * PER_PAGE,
    }),
    countAnime({ q: q || undefined, genre: sp.genre || undefined, year, format: sp.format || undefined }),
    getGenres(),
    getYears(),
  ]);

  const pages = Math.max(1, Math.ceil(total / PER_PAGE));

  const buildQuery = (patch: Record<string, string | null>) => {
    const params = new URLSearchParams();
    const merged: Record<string, string | null> = {
      q: q || null,
      genre: sp.genre || null,
      year: sp.year || null,
      format: sp.format || null,
      sort,
      ...patch,
    };
    for (const [k, v] of Object.entries(merged)) {
      if (v) params.set(k, v);
    }
    const s = params.toString();
    return "/browse" + (s ? `?${s}` : "");
  };

  return (
    <div className="container">
      <div className="section-head" style={{ marginTop: 6 }}>
        <h1 className="h2">{q ? `«${q}»` : d.nav_browse}</h1>
        <span className="small dim">
          {total} {d.results}
        </span>
      </div>

      <div className="panel glass-soft" style={{ marginBottom: 18 }}>
        <form action="/browse" method="get" className="filters">
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="q">
              {d.search_placeholder}
            </label>
            <input id="q" name="q" defaultValue={q} className="input" placeholder="Naruto…" />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="genre">
              {d.filter_genre}
            </label>
            <select id="genre" name="genre" defaultValue={sp.genre || ""} className="select">
              <option value="">{d.filter_all}</option>
              {genres.map((g) => (
                <option key={g.slug} value={g.slug}>
                  {lang === "en" ? g.name_en : g.name_uz}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="year">
              {d.filter_year}
            </label>
            <select id="year" name="year" defaultValue={sp.year || ""} className="select">
              <option value="">{d.filter_all}</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="format">
              {d.filter_format}
            </label>
            <select id="format" name="format" defaultValue={sp.format || ""} className="select">
              <option value="">{d.filter_all}</option>
              <option value="TV">TV</option>
              <option value="Movie">Movie</option>
              <option value="OVA">OVA</option>
              <option value="ONA">ONA</option>
              <option value="Special">Special</option>
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="sort">
              {d.filter_sort}
            </label>
            <select id="sort" name="sort" defaultValue={sort} className="select">
              <option value="new">{d.sort_new}</option>
              <option value="views">{d.sort_views}</option>
              <option value="rating">{d.sort_rating}</option>
              <option value="title">{d.sort_title}</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary">
            {d.apply}
          </button>
        </form>
      </div>

      <div className="chips" style={{ marginBottom: 18 }}>
        <Link href={buildQuery({ sort: "new", page: null })} className={"chip" + (sort === "new" ? " active" : "")}>
          {d.sort_new}
        </Link>
        <Link href={buildQuery({ sort: "views", page: null })} className={"chip" + (sort === "views" ? " active" : "")}>
          {d.sort_views}
        </Link>
        <Link href={buildQuery({ sort: "rating", page: null })} className={"chip" + (sort === "rating" ? " active" : "")}>
          {d.sort_rating}
        </Link>
        <Link href="/browse" className="chip">
          {d.reset}
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="empty">
          <h3>{d.empty_search}</h3>
          <p>{d.empty_search_sub}</p>
        </div>
      ) : (
        <div className="grid-posters">
          {items.map((a) => (
            <PosterCard key={a.id} item={a} lang={lang} />
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="row" style={{ justifyContent: "center", marginTop: 26 }}>
          {page > 1 && (
            <Link className="btn btn-sm" href={buildQuery({ page: String(page - 1) })}>
              ←
            </Link>
          )}
          <span className="small muted">
            {page} / {pages}
          </span>
          {page < pages && (
            <Link className="btn btn-sm" href={buildQuery({ page: String(page + 1) })}>
              →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
