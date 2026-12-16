import Link from "next/link";
import { notFound } from "next/navigation";
import { getAnimeById, getAnimeGenres, getEpisodes, getGenres } from "@/lib/queries";
import { archiveEmbed, formatDate } from "@/lib/format";
import {
  addEpisodeAction,
  addDriveLinkEpisodeAction,
  deleteAnimeAction,
  deleteEpisodeAction,
  postAnimeToChannelAction,
  updateAnimeAction,
} from "@/lib/actions/admin";
import { assignSeasonAction, clearSeasonsAction } from "@/lib/actions/seasons";
import AdminAnimeForm from "@/components/AdminAnimeForm";
import { storageAvailable } from "@/lib/storage";
import { vercelBlobAvailable } from "@/lib/vercel-blob";
import { PROVIDERS, isProviderAvailable, serverUploadLimitBytes } from "@/lib/storage-providers";
import DirectUpload from "@/components/DirectUpload";

export default async function EditAnimePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; e?: string; post?: string; posterr?: string; sterr?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const anime = await getAnimeById(id);
  if (!anime) notFound();

  const [genres, animeGenres, episodes] = await Promise.all([
    getGenres(),
    getAnimeGenres(anime.id),
    getEpisodes(anime.id),
  ]);

  const storageProviders = PROVIDERS.filter((p) => p.kind === "storage");
  const availEntries = await Promise.all(
    storageProviders.map(async (p) => [p.id, await isProviderAvailable(p)] as const)
  );
  const avail: Record<string, boolean> = Object.fromEntries(availEntries);
  const availableProviderIds = storageProviders.filter((p) => avail[p.id]).map((p) => p.id);
  const defaultProvider = availableProviderIds[0] || "r2-sites";
  const directProvider = storageProviders.find((p) => p.directUpload === "gdrive");
  const directReady = directProvider ? avail[directProvider.id] : false;

  const errors: Record<string, string> = {
    image: "Rasm yuklashda xatolik (5 MB gacha, faqat rasm)",
    code: "Bu kod allaqachon ishlatilgan",
    source: "Archive.org havolasi noto'g'ri. Masalan: https://archive.org/details/<id>",
    size: "Fayl yuklash limitidan katta",
    storage: "Storage'ga yuklashda xatolik",
    drive: "Drive havolasi noto'g'ri yoki fayl yopiq. Faylni 'Havolasi bor har kim' qilib ulashing.",
  };
  const oks: Record<string, string> = {
    created: "Anime yaratildi ✅",
    saved: "Saqlandi ✅",
    episode: "Qism qo'shildi ✅",
    "episode-deleted": "Qism o'chirildi",
    posted: "Kanalga post yuborildi ✅",
    "post-failed": "Kanalga post yuborilmadi",
    season: "Fasl belgilandi ✅",
    "season-cleared": "Fasllar tozalandi ✅",
  };

  return (
    <div className="stack">
      <div className="row spread">
        <div>
          <h2 className="h2">{anime.title}</h2>
          <div className="small dim">
            /anime/{anime.slug} · kod {anime.code || "—"} · {formatDate(anime.created_at)}
          </div>
        </div>
        <div className="row">
          <form action={postAnimeToChannelAction}>
            <input type="hidden" name="id" value={anime.id} />
            <button type="submit" className="btn btn-sm">
              📢 Kanalga yuborish
            </button>
          </form>
          <Link href={`/anime/${anime.slug}`} className="btn btn-sm">
            Saytda ko'rish
          </Link>
          <Link href="/admin/anime" className="btn btn-sm">
            ← Ro'yxat
          </Link>
        </div>
      </div>

      {sp.ok && <div className="note note-ok">{oks[sp.ok] || "Bajarildi ✅"}</div>}
      {sp.ok === "created" && sp.post === "1" && (
        <div className="note note-ok">Telegram kanalga poster va izoh bilan post yuborildi ✅</div>
      )}
      {sp.ok === "episode" && sp.post === "1" && (
        <div className="note note-ok">Yangi qism haqida kanalga post yuborildi ✅</div>
      )}
      {sp.ok === "post-failed" && (
        <div className="note note-error">
          Kanalga post yuborilmadi. Bot @AniSDlive kanalida admin bo'lishi va SITE_URL to'g'ri bo'lishi kerak.
          {sp.posterr && (
            <div className="small" style={{ marginTop: 6, opacity: 0.85 }}>
              Sabab: {sp.posterr}
            </div>
          )}
        </div>
      )}
      {sp.ok === "created" && sp.post === "0" && (
        <div className="note">
          Kanalga post yuborilmadi — bot tokeni va SITE_URL sozlamalarini{" "}
          <a href="/admin/settings">/admin/settings</a> da tekshiring.
          {sp.posterr && (
            <div className="small" style={{ marginTop: 6, opacity: 0.85 }}>
              Sabab: {sp.posterr}
            </div>
          )}
        </div>
      )}
      {sp.e && (
        <div className="note note-error">
          {errors[sp.e] || "Xatolik"}
          {sp.sterr && <div className="small" style={{ marginTop: 6, opacity: 0.85 }}>Sabab: {sp.sterr}</div>}
        </div>
      )}

      <div className="panel glass">
        <div className="h3">Qismlar ({episodes.length})</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Archive.org havolasi yoki storage'ga yuklangan video fayl. Ikkisidan biri kifoya.
          Storage'ga yuklangan video to'g'ridan-to'g'ri (native pleyer, +10/-10) ijro etiladi.
        </p>

        {episodes.length > 0 && (
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Nomi</th>
                  <th>Manba</th>
                  <th>Davomiylik</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {episodes.map((ep) => (
                  <tr key={ep.id}>
                    <td>{ep.number}</td>
                    <td>{ep.title || "—"}</td>
                    <td className="small dim" style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {archiveEmbed(ep.source) || ep.source}
                    </td>
                    <td>{ep.duration ? `${ep.duration} daq` : "—"}</td>
                    <td>
                      <form action={deleteEpisodeAction}>
                        <input type="hidden" name="id" value={ep.id} />
                        <input type="hidden" name="anime_id" value={anime.id} />
                        <button type="submit" className="btn btn-sm btn-danger">
                          ✕
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="divider" />

        <form action={addEpisodeAction} className="stack" style={{ gap: 10 }}>
          <input type="hidden" name="anime_id" value={anime.id} />
          <div className="filters">
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="number">
                Qism raqami (bo'sh = avtomatik)
              </label>
              <input id="number" name="number" type="number" min={1} className="input" />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="ep_title">
                Qism nomi
              </label>
              <input id="ep_title" name="title" className="input" />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="duration">
                Davomiylik (daqiqa)
              </label>
              <input id="duration" name="duration" type="number" min={1} className="input" />
            </div>
          </div>
          <div className="filters">
            <div className="field" style={{ marginBottom: 0, flex: 1 }}>
              <label className="label" htmlFor="source">
                Archive.org havolasi (ixtiyoriy)
              </label>
              <input id="source" name="source" className="input" placeholder="https://archive.org/details/…" />
            </div>
            <div className="field" style={{ marginBottom: 0, flex: 1 }}>
              <label className="label" htmlFor="video">
                Yoki video fayl (storage'ga, provayder limitigacha)
              </label>
                              <input id="video" name="video" type="file" accept="video/*,audio/*" className="input" />
                <div className="small dim" style={{ marginTop: 4 }}>
                  Server orqali maksimal: {Math.round(serverUploadLimitBytes() / 1024 / 1024)} MB
                  (Cloudflare Worker limiti). Kattaroq fayl uchun pastdagi “To'g'ridan-to'g'ri yuklash”dan
                  foydalaning.
                </div>
            </div>
            <div className="field" style={{ marginBottom: 0, flex: 1 }}>
              <label className="label" htmlFor="storage_provider">
                Storage provayder
              </label>
              <select id="storage_provider" name="storage_provider" className="input" defaultValue={defaultProvider}>
                {storageProviders.map((p) => (
                  <option key={p.id} value={p.id} disabled={!avail[p.id]}>
                    {p.name} {!avail[p.id] ? "(sozlanmagan)" : ""}
                  </option>
                ))}
              </select>
              <div className="small dim" style={{ marginTop: 4 }}>
                {storageProviders.map((p) => `${p.name.split(" ")[0]}: ${avail[p.id] ? "✅" : "❌"}`).join(" · ")}
              </div>
            </div>
          </div>
          <div>
            <button type="submit" className="btn btn-primary btn-sm">
              ➕ Qism qo'shish
            </button>
          </div>
        </form>

        <div className="divider" />

        <div>
          <div className="h3" style={{ marginBottom: 4 }}>
            🔗 Drive havolasi bilan qism (OAuth siz)
          </div>
          <p className="small muted" style={{ marginBottom: 10 }}>
            Google Drive'dagi ommaviy fayl havolasini qo'ying ("Havolasi bor har kim"). Client ID/Secret
            kerak emas. Video fayl uchun ishlaydi; pleyerda Drive'dan oqadi.
          </p>
          <form action={addDriveLinkEpisodeAction} className="stack" style={{ gap: 10 }}>
            <input type="hidden" name="anime_id" value={anime.id} />
            <div className="filters">
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="drive_number">
                  Qism raqami (bo'sh = avtomatik)
                </label>
                <input id="drive_number" name="number" type="number" min={1} className="input" />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="drive_title">
                  Qism nomi
                </label>
                <input id="drive_title" name="title" className="input" />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="drive_duration">
                  Davomiylik (daqiqa)
                </label>
                <input id="drive_duration" name="duration" type="number" min={1} className="input" />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label className="label" htmlFor="drive_type">
                  Turi
                </label>
                <select id="drive_type" name="drive_type" className="input" defaultValue="auto">
                  <option value="auto">Avtomatik aniqlash</option>
                  <option value="video">Video</option>
                  <option value="image">Rasm</option>
                </select>
              </div>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label className="label" htmlFor="drive_link">
                Google Drive havolasi *
              </label>
              <input
                id="drive_link"
                name="drive_link"
                className="input"
                placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                required
              />
            </div>
            <div>
              <button type="submit" className="btn btn-primary btn-sm">
                ➕ Drive havolasi bilan qism qo'shish
              </button>
            </div>
          </form>
        </div>

        <div className="divider" />

        <div>
          <div className="h3" style={{ marginBottom: 4 }}>
            ☁️ To'g'ridan-to'g'ri yuklash (katta fayllar — Google Drive)
          </div>
          {directReady ? (
            <>
              <p className="small muted" style={{ marginBottom: 10 }}>
                Fayl brauzerdan to'g'ridan-to'g'ri Google Drive'ga ketadi (15 GB bepul). Server
                cheklovi yo'q — 399 MB, 1 GB, 2 GB fayllar ham o'tadi. Yuklash tugagach qism
                avtomatik qo'shiladi va kanalga post ketadi.
              </p>
              <DirectUpload animeId={anime.id} />
            </>
          ) : (
            <p className="small muted">
              Google Drive ulanmagan. <Link href="/admin/storage">Storage → Google Drive</Link> bo'limida
              OAuth (Client ID, Secret, Refresh token) bilan ulang — shundan keyin katta fayllarni
              shu yerdan yuklash mumkin bo'ladi.
            </p>
          )}
        </div>
      </div>

      <div className="panel glass">
        <div className="h3">🎬 Fasllar (seasons)</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Qaysi qismlar qaysi faslga tegishli ekanligini belgilang. Masalan: 1-12 → 1-fasl, 13-24 → 2-fasl.
          Bot1 da qismlar fasl bo'yicha guruhlanadi.
        </p>
        {(() => {
          const seasons = Array.from(new Set(episodes.map((e: any) => e.season).filter((s) => s != null)));
          return seasons.length ? (
            <div className="small dim" style={{ marginBottom: 10 }}>
              Mavjud fasllar: {seasons.sort((a: any, b: any) => a - b).map((s: any) => {
                const nums = episodes.filter((e: any) => e.season === s).map((e: any) => e.number);
                return `${s}-fasl (${Math.min(...nums)}-${Math.max(...nums)})`;
              }).join(", ")}
            </div>
          ) : (
            <div className="small dim" style={{ marginBottom: 10 }}>Hali fasl belgilanmagan — qismlar bitta ro'yxatda.</div>
          );
        })()}
        <form action={assignSeasonAction} className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
          <input type="hidden" name="anime_id" value={anime.id} />
          <div className="field" style={{ marginBottom: 0, minWidth: 80 }}>
            <label className="label">Fasl</label>
            <input name="season" type="number" min={1} className="input" placeholder="1" required />
          </div>
          <div className="field" style={{ marginBottom: 0, minWidth: 80 }}>
            <label className="label">Boshlanish</label>
            <input name="from" type="number" min={1} className="input" placeholder="1" required />
          </div>
          <div className="field" style={{ marginBottom: 0, minWidth: 80 }}>
            <label className="label">Tugash</label>
            <input name="to" type="number" min={1} className="input" placeholder="12" required />
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Belgilash</button>
        </form>
        <form action={clearSeasonsAction} style={{ marginTop: 8 }}>
          <input type="hidden" name="anime_id" value={anime.id} />
          <button type="submit" className="btn btn-sm">Fasllarni tozalash</button>
        </form>
      </div>

      <AdminAnimeForm
        action={updateAnimeAction}
        genres={genres}
        anime={anime}
        selectedGenreIds={animeGenres.map((g) => g.id)}
        submitLabel="Saqlash"
      />

      <form action={deleteAnimeAction} className="panel glass">
        <div className="h3">Xavfli zona</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Anime, qismlar, izohlar va sevimlilar butunlay o'chiriladi.
        </p>
        <input type="hidden" name="id" value={anime.id} />
        <button type="submit" className="btn btn-danger btn-sm">
          🗑 Animni o'chirish
        </button>
      </form>
    </div>
  );
}
