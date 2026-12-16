import Link from "next/link";
import { notFound } from "next/navigation";
import { getLang, t, pick } from "@/lib/lang";
import { getCurrentUser } from "@/lib/auth";
import { getAnimeBySlug, getEpisodes, incrementViews } from "@/lib/queries";
import { driveIdFromKey } from "@/lib/providers/google-drive";
import { archiveEmbed, formatNumber } from "@/lib/format";
import { getArchiveVideoUrl } from "@/lib/archive";
import Player from "@/components/Player";
import { run } from "@/lib/db";
import { watchDeepLink } from "@/lib/bot-watch";

export default async function WatchPage({
  params,
}: {
  params: Promise<{ slug: string; ep: string }>;
}) {
  const { slug, ep } = await params;
  const lang = await getLang();
  const d = t(lang);

  const anime = await getAnimeBySlug(slug);
  if (!anime) notFound();

  const [episodes, user] = await Promise.all([getEpisodes(anime.id), getCurrentUser()]);
  const number = Number(ep);
  const current = episodes.find((e) => e.number === number) || episodes[0];

  if (!current) {
    return (
      <div className="container">
        <div className="empty">
          <h3>{d.no_episodes}</h3>
          <p>{d.player_note}</p>
          <div style={{ marginTop: 14 }}>
            <Link href={`/anime/${anime.slug}`} className="btn btn-sm">
              ← {d.back}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  await Promise.all([
    incrementViews(anime.id),
    user
      ? run(
          `INSERT INTO history (user_id, anime_id, episode_id, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(user_id, anime_id) DO UPDATE SET episode_id = excluded.episode_id, updated_at = excluded.updated_at`,
          [user.id, anime.id, current.id, Date.now()]
        )
      : Promise.resolve(),
  ]);

  // Google Drive ommaviy havola orqali qo'shilgan qism (OAuth siz) — iframe preview
  const driveLinkId =
    current.storage_bucket === "GDRIVE_LINK" && current.storage_key
      ? driveIdFromKey(String(current.storage_key))
      : null;

  // Anime ochilishi bilan video avtomatik ijro etiladi (qayta bosish shart emas)
  const embed = driveLinkId
    ? `https://drive.google.com/file/d/${driveLinkId}/preview`
    : current.storage_key
      ? null
      : archiveEmbed(current.source, { autoplay: true });
  // To'g'ridan-to'g'ri video URL (native pleyer + +10/-10 va bosib turish)
  let videoUrl: string | null = null;
  if (driveLinkId) {
    videoUrl = null;
  } else if (current.storage_key) {
    const bucket = current.storage_bucket || "STORAGE1";
    if (bucket === "VERCEL_BLOB" || bucket === "UPLOADTHING") {
      // To'g'ridan-to'g'ri CDN URL
      videoUrl = current.storage_key;
    } else {
      videoUrl = `/api/storage/${bucket}/${current.storage_key.split("/").map(encodeURIComponent).join("/")}`;
    }
  } else {
    videoUrl = (current as any).direct_url || null;
    if (!videoUrl) {
      videoUrl = await getArchiveVideoUrl(current.source);
      if (videoUrl) {
        run("UPDATE episodes SET direct_url = ? WHERE id = ?", [videoUrl, current.id]).catch(() => {});
      }
    }
  }
  // Bot orqali yuklangan qismlar saytda ijro etilmaydi — videoni botning o'zi yuboradi
  const tgEpisode = /^(tg|tgcopy|itg):/i.test(String(current.source || ""));
  const botWatchLink =
    tgEpisode && !videoUrl && !embed
      ? await watchDeepLink(anime.id, current.number, current.source)
      : null;

  const prev = episodes.find((e) => e.number === current.number - 1);
  const next = episodes.find((e) => e.number === current.number + 1);
  const title = pick(lang, anime.title, anime.title_en);

  return (
    <div className="container">
      <div className="row spread" style={{ marginBottom: 12 }}>
        <Link href={`/anime/${anime.slug}`} className="small muted" style={{ textDecoration: "none" }}>
          ← {title}
        </Link>
        <span className="small dim">
          {d.episode} {current.number}
          {episodes.length ? ` / ${episodes[episodes.length - 1].number}` : ""}
        </span>
      </div>

      {botWatchLink ? (
        <div
          className="panel"
          style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}
        >
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="h3">
              ▶️ {lang === "en" ? "Watch in Telegram" : "Telegram orqali tomosha"}
            </div>
            <div className="small muted">
              {lang === "en"
                ? "This episode is stored in the bot. Press the button and the bot will send the video to you."
                : "Bu qism botda saqlangan. Tugmani bosing — bot videoni sizga yuboradi."}
            </div>
          </div>
          <a
            href={botWatchLink}
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary"
          >
            ▶️ {lang === "en" ? "Open in bot" : "Botda ochish"}
          </a>
        </div>
      ) : (
        <Player
          videoUrl={videoUrl}
          embedUrl={embed}
          title={`${title} — ${current.number}`}
          autoPlay
        />
      )}

      <div className="row spread watch-head" style={{ marginTop: 14 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="h3">
            {title} · {d.episode} {current.number}
            {current.title ? ` — ${current.title}` : ""}
          </div>
          <div className="small dim">
            {d.player_note} · 👁 {formatNumber(Number(anime.views || 0) + 1, lang)} {d.views}
          </div>
        </div>
        <div className="row watch-actions">
          {prev && (
            <Link href={`/watch/${anime.slug}/${prev.number}`} className="btn btn-sm">
              ← {d.prev_ep}
            </Link>
          )}
          {next && (
            <Link href={`/watch/${anime.slug}/${next.number}`} className="btn btn-sm btn-primary">
              {d.next_ep} →
            </Link>
          )}
        </div>
      </div>

      <div className="section-head">
        <h2 className="h2">{d.episodes}</h2>
      </div>
      <div className="ep-grid">
        {episodes.map((e) => (
          <Link
            key={e.id}
            href={`/watch/${anime.slug}/${e.number}`}
            className={"ep" + (e.number === current.number ? " playing" : "")}
          >
            {e.number}
          </Link>
        ))}
      </div>
    </div>
  );
}
