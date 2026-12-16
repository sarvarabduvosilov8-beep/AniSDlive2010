import Link from "next/link";
import TrafficChart from "@/components/TrafficChart";
import { getStats, listAnime } from "@/lib/queries";
import { storageUsageBytes, STORAGE_LIMIT_BYTES } from "@/lib/storage";
import { PROVIDERS } from "@/lib/storage-providers";
import { getTraffic, getTrafficTotals } from "@/lib/analytics";
import { q } from "@/lib/db";
import { formatNumber, timeAgo } from "@/lib/format";

export default async function AdminDashboard() {
  const [stats, traffic, totals, recentAnime, recentComments, recentUsers, storageUsed] = await Promise.all([
    getStats(),
    getTraffic(7),
    getTrafficTotals(),
    listAnime({ sort: "new", limit: 5 }),
    q<any>(
      `SELECT c.id, c.body, c.rating, c.created_at, c.hidden, u.username, a.slug, a.title
         FROM comments c JOIN users u ON u.id = c.user_id JOIN anime a ON a.id = c.anime_id
        ORDER BY c.created_at DESC LIMIT 6`
    ),
    q<any>("SELECT id, username, created_at, role FROM users ORDER BY created_at DESC LIMIT 6"),
    storageUsageBytes(),
  ]);

  return (
    <div className="stack">
      <div className="kpi-grid">
        <div className="kpi glass">
          <div className="kpi-value">{stats.anime}</div>
          <div className="kpi-label">Animelar</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{stats.episodes}</div>
          <div className="kpi-label">Qismlar</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{stats.users}</div>
          <div className="kpi-label">Foydalanuvchilar</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{stats.comments}</div>
          <div className="kpi-label">Izohlar</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{formatNumber(stats.views)}</div>
          <div className="kpi-label">Ko'rishlar</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{formatNumber(totals.todayVisits)}</div>
          <div className="kpi-label">Bugun tashrif</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{stats.requests}</div>
          <div className="kpi-label">Yangi so'rovlar</div>
        </div>
        <Link href="/admin/storage" className="kpi glass" style={{ textDecoration: "none", color: "inherit" }}>
          <div className="kpi-value">{Math.round((storageUsed / STORAGE_LIMIT_BYTES) * 100)}%</div>
          <div className="kpi-label">Storage ishlatilgan →</div>
        </Link>
      </div>

      <div className="panel glass">
        <div className="row spread" style={{ marginBottom: 12 }}>
          <div>
            <div className="h3" style={{ marginBottom: 2 }}>
              Sayt trafigi — oxirgi 7 kun
            </div>
            <div className="small dim">
              Bugun: {formatNumber(totals.todayVisits)} tashrif ·{" "}
              {formatNumber(totals.todayVisitors)} unikal · Jami: {formatNumber(totals.totalVisits)}
            </div>
          </div>
          <Link href="/admin/stats" className="btn btn-sm">
            📈 To'liq statistika
          </Link>
        </div>
        <TrafficChart data={traffic} />
      </div>

      <div className="panel glass">
        <div className="row spread" style={{ marginBottom: 10 }}>
          <div className="h3" style={{ marginBottom: 0 }}>
            Tezkor amallar
          </div>
        </div>
        <div className="row">
          <Link href="/admin/anime/new" className="btn btn-primary btn-sm">
            ➕ Anime qo'shish
          </Link>
          <Link href="/admin/settings" className="btn btn-sm">
            ⚙️ Botni sozlash
          </Link>
          <Link href="/admin/comments" className="btn btn-sm">
            💬 Izohlar moderatsiyasi
          </Link>
          <Link href="/admin/requests" className="btn btn-sm">
            📨 So'rovlar ({stats.requests})
          </Link>
          <Link href="/admin/storage" className="btn btn-sm">
            🗂 Storage statistika
          </Link>
        </div>
      </div>

      <div className="panel glass">
        <div className="row spread" style={{ marginBottom: 10 }}>
          <div className="h3" style={{ marginBottom: 0 }}>Storage provayderlar</div>
          <Link href="/admin/storage" className="btn btn-sm">Batafsil →</Link>
        </div>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          {PROVIDERS.filter((p) => p.kind === "storage").map((p) => (
            <Link
              key={p.id}
              href="/admin/storage"
              className="btn btn-sm"
              style={{
                borderColor: p.available() ? "rgba(34,197,94,0.4)" : "rgba(239,68,68,0.4)",
              }}
            >
              {p.available() ? "✅" : "❌"} {p.name.split(" ")[0]}
            </Link>
          ))}
        </div>
        <p className="small muted" style={{ marginTop: 8 }}>
          Batafsil statistika va qolgan joy uchun «🗂 Storage» bo'limiga o'ting.
        </p>
      </div>

      <div className="panel glass">
        <div className="h3">So'nggi animelar</div>
        {recentAnime.length === 0 ? (
          <p className="small muted">
            Hali anime yo'q.{" "}
            <Link href="/admin/anime/new" style={{ color: "var(--fg)" }}>
              Birinchisini qo'shing
            </Link>
            .
          </p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Nomi</th>
                <th>Kod</th>
                <th>Ko'rishlar</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {recentAnime.map((a) => (
                <tr key={a.id}>
                  <td>{a.title}</td>
                  <td>{a.code || "—"}</td>
                  <td>{formatNumber(a.views)}</td>
                  <td>
                    <Link href={`/admin/anime/${a.id}`} className="btn btn-sm">
                      Tahrir
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="panel glass">
        <div className="h3">So'nggi izohlar</div>
        {recentComments.length === 0 ? (
          <p className="small muted">Hali izoh yo'q.</p>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            {recentComments.map((c) => (
              <div key={c.id} className="comment" style={{ marginBottom: 0 }}>
                <div className="comment-head">
                  <b>{c.username}</b>
                  {c.rating ? <span className="score">{c.rating}/10</span> : null}
                  <span className="small dim">· {c.title} · {timeAgo(Number(c.created_at))}</span>
                  {c.hidden ? <span className="small dim">(yashirilgan)</span> : null}
                </div>
                <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {c.body}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="panel glass">
        <div className="h3">So'nggi foydalanuvchilar</div>
        <table className="table">
          <thead>
            <tr>
              <th>Username</th>
              <th>Rol</th>
              <th>Qo'shilgan</th>
            </tr>
          </thead>
          <tbody>
            {recentUsers.map((u) => (
              <tr key={u.id}>
                <td>@{u.username}</td>
                <td>{u.role}</td>
                <td className="small dim">{timeAgo(Number(u.created_at))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
