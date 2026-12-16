import Link from "next/link";
import { listAnime } from "@/lib/queries";
import { formatDate, formatNumber, ratingText } from "@/lib/format";
import { deleteAnimeAction, postAnimeToChannelAction } from "@/lib/actions/admin";

export default async function AdminAnimeList({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; ok?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q || "").trim();
  const items = await listAnime({ q: q || undefined, limit: 200, sort: "new" });

  return (
    <div className="stack">
      <div className="panel glass">
        <div className="row spread" style={{ marginBottom: 12 }}>
          <div className="h3" style={{ marginBottom: 0 }}>
            Animelar ({items.length})
          </div>
          <Link href="/admin/anime/new" className="btn btn-primary btn-sm">
            ➕ Qo'shish
          </Link>
        </div>

        {sp.ok === "deleted" && <div className="note note-ok">Anime o'chirildi.</div>}

        <form action="/admin/anime" method="get" className="row" style={{ marginBottom: 12 }}>
          <input name="q" defaultValue={q} className="input" placeholder="Nomi yoki kod bo'yicha…" style={{ maxWidth: 320 }} />
          <button type="submit" className="btn btn-sm">
            Qidirish
          </button>
        </form>

        {items.length === 0 ? (
          <p className="small muted">Anime topilmadi.</p>
        ) : (
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th>Nomi</th>
                  <th>Kod</th>
                  <th>Yil</th>
                  <th>Reyting</th>
                  <th>Ko'rish</th>
                  <th>Qo'shilgan</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id}>
                    <td style={{ minWidth: 180 }}>
                      <Link href={`/anime/${a.slug}`} style={{ color: "var(--fg)" }}>
                        {a.title}
                      </Link>
                    </td>
                    <td>{a.code || "—"}</td>
                    <td>{a.year || "—"}</td>
                    <td>{a.rating ? ratingText(a.rating) : "—"}</td>
                    <td>{formatNumber(a.views)}</td>
                    <td className="small dim">{formatDate(a.created_at)}</td>
                    <td>
                      <div className="row-actions">
                        <form action={postAnimeToChannelAction}>
                          <input type="hidden" name="id" value={a.id} />
                          <button type="submit" className="btn btn-sm" title="Kanalga yuborish">
                            📢
                          </button>
                        </form>
                        <Link href={`/admin/anime/${a.id}`} className="btn btn-sm">
                          Tahrir
                        </Link>
                        <form action={deleteAnimeAction}>
                          <input type="hidden" name="id" value={a.id} />
                          <button type="submit" className="btn btn-sm btn-danger">
                            O'chirish
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
