import type { DayTraffic } from "@/lib/analytics";

const MONTHS = ["yan", "fev", "mar", "apr", "may", "iyun", "iyul", "avg", "sen", "okt", "noy", "dek"];

function label(day: string) {
  const d = day.slice(8);
  const m = Number(day.slice(5, 7));
  return `${d} ${MONTHS[m - 1] || ""}`.trim();
}

export default function TrafficChart({ data }: { data: DayTraffic[] }) {
  const max = Math.max(1, ...data.map((d) => Math.max(d.visits, d.visitors)));
  const empty = data.every((d) => d.visits === 0);

  return (
    <div className="chart">
      <div className="chart-legend">
        <span>
          <i className="dot dot-visits" /> Tashriflar
        </span>
        <span>
          <i className="dot dot-visitors" /> Unikal foydalanuvchi
        </span>
      </div>

      {empty ? (
        <div className="empty" style={{ padding: "32px 18px" }}>
          <h3>Hali tashrif yozilmagan</h3>
          <p>Saytga kirgan foydalanuvchilar shu yerda kunlik grafik bo'lib chiqadi.</p>
        </div>
      ) : (
        <div className="chart-bars">
          {data.map((d) => (
            <div
              key={d.day}
              className="chart-col"
              title={`${label(d.day)} — ${d.visits} tashrif · ${d.visitors} unikal`}
            >
              <div className="chart-pair">
                <div
                  className="chart-bar"
                  style={{ height: `${Math.max(d.visits ? 4 : 1, (d.visits / max) * 100)}%` }}
                />
                <div
                  className="chart-bar alt"
                  style={{ height: `${Math.max(d.visitors ? 4 : 1, (d.visitors / max) * 100)}%` }}
                />
              </div>
              <div className="chart-x">{label(d.day)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
