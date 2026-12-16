import Link from "next/link";
import TrafficChart from "@/components/TrafficChart";
import { getTraffic, getTrafficTotals, getTopPages } from "@/lib/analytics";
import { getStats, listAnime } from "@/lib/queries";
import { formatDate, formatNumber, ratingText } from "@/lib/format";

const RANGES = [
  { d: "7", label: "7 kun" },
  { d: "14", label: "14 kun" },
  { d: "30", label: "30 kun" },
];

export default async function AdminStatsPage({
  searchParams,
}: {
  searchParams: Promise<{ d?: string }>;
}) {
  const sp = await searchParams;
  const range = sp.d === "7" ? 7 : sp.d === "30" ? 30 : 14;

  const [traffic, totals, topPages, topAnime, stats] = await Promise.all([
    getTraffic(range),
    getTrafficTotals(),
    getTopPages(range, 8),
    listAnime({ sort: "views", limit: 8 }),
    getStats(),
  ]);

  const maxViews = Math.max(1, ...topAnime.map((a) => Number(a.views || 0)));
  const maxPages = Math.max(1, ...topPages.map((p) => p.visits));
  const avgDay = range > 0 ? Math.round(traffic.reduce((s, d) => s + d.visits, 0) / range) : 0;

  return (
    <div className="stack">
      <div className="kpi-grid">
        <div className="kpi glass">
          <div className="kpi-value">{formatNumber(totals.todayVisits)}</div>
          <div className="kpi-label">Bugun tashrif</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{formatNumber(totals.todayVisitors)}</div>
          <div className="kpi-label">Bugun unikal</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{formatNumber(totals.weekVisits)}</div>
          <div className="kpi-label">7 kun tashrif</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{formatNumber(totals.monthVisits)}</div>
          <div className="kpi-label">30 kun tashrif</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{formatNumber(stats.views)}</div>
          <div className="kpi-label">Jami ko'rishlar</div>
        </div>
        <div className="kpi glass">
          <div className="kpi-value">{formatNumber(totals.totalVisitors)}</div>
          <div className="kpi-label">Jami unikal</div>
        </div>
      </div>

      <div className="panel glass">
        <div className="row spread" style={{ marginBottom: 12 }}>
          <div>
            <div className="h3" style={{ marginBottom: 2 }}>
              Sayt trafigi
            </div>
            <div className="small dim">
              O'rtacha kunlik: {formatNumber(avgDay)} tashrif · Jami: {formatNumber(totals.totalVisits)}
            </div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {RANGES.map((r) => (
              <Link
                key={r.d}
                href={`/admin/stats?d=${r.d}`}
                className={
                  "btn btn-sm" + (String(range) === r.d ? " btn-primary" : "")
                }
              >
                {r.label}
              </Link>
            ))}
          </div>
        </div>
        <TrafficChart data={traffic} />
      </div>

      <div className="panel glass">
        <div className="row spread" style={{ marginBottom: 10 }}>
          <div className="h3" style={{ marginBottom: 0 }}>
            Eng ko'p ko'rilgan animelar
          </div>
          <Link href="/admin/anime" className="btn btn-sm">
            Barchasi
          </Link>
        </div>
        {topAnime.length === 0 ? (
          <p className="small muted">Hali anime qo'shilmagan.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>#</th>
                <th>Nomi</th>
                <th>Reyting</th>
                <th style={{ width: "35%" }}>Ko'rishlar</th>
              </tr>
            </thead>
            <tbody>
              {topAnime.map((a, i) => (
                <tr key={a.id}>
                  <td className="dim">{i + 1}</td>
                  <td>
                    <Link href={`/anime/${a.slug}`} style={{ color: "var(--fg)", textDecoration: "none" }}>
                      {a.title}
                    </Link>
                    <div className="small dim">{a.code ? `#${a.code}` : ""}</div>
                  </td>
                  <td>{a.rating ? ratingText(a.rating) : "—"}</td>
                  <td>
                    <div className="row" style={{ gap: 10 }}>
                      <div className="bar-track" style={{ flex: 1 }}>
                        <div
                          className="bar-fill"
                          style={{ width: `${Math.max(3, (Number(a.views || 0) / maxViews) * 100)}%` }}
                        />
                      </div>
                      <b className="small">{formatNumber(a.views)}</b>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="panel glass">
        <div className="h3">Ochilgan sahifalar</div>
        <div className="small dim" style={{ marginBottom: 10 }}>
          Oxirgi {range} kun
        </div>
        {topPages.length === 0 ? (
          <p className="small muted">Ma'lumot yo'q.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Sahifa</th>
                <th>Unikal</th>
                <th style={{ width: "35%" }}>Tashriflar</th>
              </tr>
            </thead>
            <tbody>
              {topPages.map((p) => (
                <tr key={p.path}>
                  <td className="small" style={{ wordBreak: "break-all" }}>
                    {p.path}
                  </td>
                  <td>{formatNumber(p.visitors)}</td>
                  <td>
                    <div className="row" style={{ gap: 10 }}>
                      <div className="bar-track" style={{ flex: 1 }}>
                        <div
                          className="bar-fill"
                          style={{ width: `${Math.max(3, (p.visits / maxPages) * 100)}%` }}
                        />
                      </div>
                      <b className="small">{formatNumber(p.visits)}</b>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="panel glass">
        <div className="h3">Umumiy ko'rsatkichlar</div>
        <div className="small dim" style={{ marginBottom: 10 }}>
          {formatDate(Date.now())} holatiga
        </div>
        <table className="table">
          <tbody>
            <tr>
              <td>Animelar</td>
              <td>
                <b>{formatNumber(stats.anime)}</b>
              </td>
            </tr>
            <tr>
              <td>Qismlar</td>
              <td>
                <b>{formatNumber(stats.episodes)}</b>
              </td>
            </tr>
            <tr>
              <td>Foydalanuvchilar</td>
              <td>
                <b>{formatNumber(stats.users)}</b>
              </td>
            </tr>
            <tr>
              <td>Izohlar</td>
              <td>
                <b>{formatNumber(stats.comments)}</b>
              </td>
            </tr>
            <tr>
              <td>Jami anime ko'rishlari</td>
              <td>
                <b>{formatNumber(stats.views)}</b>
              </td>
            </tr>
            <tr>
              <td>Jami sayt tashriflari</td>
              <td>
                <b>{formatNumber(totals.totalVisits)}</b>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
