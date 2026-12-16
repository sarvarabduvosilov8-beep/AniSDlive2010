import Link from "next/link";
import type { Lang } from "@/lib/i18n";
import { ratingText } from "@/lib/format";
import type { AnimeListItem } from "@/lib/queries";
import { IconPlay } from "./icons";

export default function PosterCard({
  item,
  lang,
  rank,
  badge,
}: {
  item: AnimeListItem;
  lang: Lang;
  rank?: number;
  badge?: string;
}) {
  const title = lang === "en" && item.title_en ? item.title_en : item.title;
  const rating = Number(item.rating || 0);
  const episodes = (item as any).ep_count ? Number((item as any).ep_count) : 0;
  const latestEp = (item as any).latest_ep ? Number((item as any).latest_ep) : 0;
  const epLabel = badge || (latestEp > 0 ? `${lang === "en" ? "Ep" : "Qism"} ${latestEp}` : "");

  return (
    <Link href={`/anime/${item.slug}`} className="poster-card">
      <div className="poster-frame">
        {item.poster_id ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/poster/${item.poster_id}`}
            alt={title}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="poster-fallback">{title}</div>
        )}

        <div className="poster-shade" />

        {typeof rank === "number" && <span className="rank-num">{rank}</span>}
        {rating > 0 && <span className="rating-badge">★ {ratingText(rating)}</span>}
        {item.code && <span className="code-badge">#{item.code}</span>}
        {epLabel && <span className="ep-badge">{epLabel}</span>}

        <span className="poster-play" aria-hidden="true">
          <IconPlay />
        </span>

        {(item.year || episodes > 0) && (
          <div className="poster-overlay">
            {item.year ? <span>{item.year}</span> : null}
            {item.year && episodes > 0 && <span className="poster-dot">•</span>}
            {episodes > 0 && (
              <span>
                {episodes} {lang === "en" ? "ep" : "qism"}
              </span>
            )}
          </div>
        )}
      </div>
      <div className="poster-meta">
        <div className="poster-title">{title}</div>
        {(rating > 0 || latestEp > 0) && (
          <div className="poster-sub">
            {rating > 0 && <span>★ {ratingText(rating)}</span>}
            {rating > 0 && latestEp > 0 && <span>·</span>}
            {latestEp > 0 && (
              <span>
                {latestEp} {lang === "en" ? "ep" : "qism"}
              </span>
            )}
          </div>
        )}
      </div>
    </Link>
  );
}
