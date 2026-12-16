/**
 * Sayt tashriflari (kirdi-chiqdi) statistikasi.
 * Har bir tashrif `visits` jadvaliga yoziladi: kun (UTC+5), sahifa va visitor id.
 */

import { q, one, run } from "./db";

const DAY_MS = 24 * 60 * 60 * 1000;
const UZ_OFFSET_MS = 5 * 60 * 60 * 1000;

/** O'zbekiston vaqti bo'yicha kun kaliti: YYYY-MM-DD */
export function dayKey(ts: number = Date.now()): string {
  return new Date(ts + UZ_OFFSET_MS).toISOString().slice(0, 10);
}

/** Oxirgi `n` kun kalitlari (bugungi kun bilan tugaydi). */
export function lastDays(n: number): string[] {
  const today = Date.parse(dayKey() + "T00:00:00Z");
  return Array.from({ length: n }, (_, i) =>
    new Date(today - (n - 1 - i) * DAY_MS).toISOString().slice(0, 10)
  );
}

export async function trackVisit(visitorId: string, path: string) {
  await run(
    "INSERT INTO visits (visitor_id, day, path, created_at) VALUES (?, ?, ?, ?)",
    [visitorId, dayKey(), path.slice(0, 200), Date.now()]
  );
}

export type DayTraffic = { day: string; visits: number; visitors: number };

export async function getTraffic(days = 14): Promise<DayTraffic[]> {
  const keys = lastDays(days);
  const rows = await q<{ day: string; visits: number; visitors: number }>(
    `SELECT day, COUNT(*) AS visits, COUNT(DISTINCT visitor_id) AS visitors
       FROM visits WHERE day >= ? GROUP BY day`,
    [keys[0]]
  );
  const map = new Map(rows.map((r) => [String(r.day), r]));
  return keys.map((day) => ({
    day,
    visits: Number(map.get(day)?.visits || 0),
    visitors: Number(map.get(day)?.visitors || 0),
  }));
}

export type TrafficTotals = {
  todayVisits: number;
  todayVisitors: number;
  weekVisits: number;
  weekVisitors: number;
  monthVisits: number;
  totalVisits: number;
  totalVisitors: number;
};

export async function getTrafficTotals(): Promise<TrafficTotals> {
  const today = dayKey();
  const week = lastDays(7)[0];
  const month = lastDays(30)[0];
  const row = await one<any>(
    `SELECT
       (SELECT COUNT(*) FROM visits WHERE day = ?) AS today_visits,
       (SELECT COUNT(DISTINCT visitor_id) FROM visits WHERE day = ?) AS today_visitors,
       (SELECT COUNT(*) FROM visits WHERE day >= ?) AS week_visits,
       (SELECT COUNT(DISTINCT visitor_id) FROM visits WHERE day >= ?) AS week_visitors,
       (SELECT COUNT(*) FROM visits WHERE day >= ?) AS month_visits,
       (SELECT COUNT(*) FROM visits) AS total_visits,
       (SELECT COUNT(DISTINCT visitor_id) FROM visits) AS total_visitors`,
    [today, today, week, week, month]
  );
  return {
    todayVisits: Number(row?.today_visits || 0),
    todayVisitors: Number(row?.today_visitors || 0),
    weekVisits: Number(row?.week_visits || 0),
    weekVisitors: Number(row?.week_visitors || 0),
    monthVisits: Number(row?.month_visits || 0),
    totalVisits: Number(row?.total_visits || 0),
    totalVisitors: Number(row?.total_visitors || 0),
  };
}

export type PageTraffic = { path: string; visits: number; visitors: number };

export async function getTopPages(days = 14, limit = 8): Promise<PageTraffic[]> {
  const rows = await q<PageTraffic>(
    `SELECT path, COUNT(*) AS visits, COUNT(DISTINCT visitor_id) AS visitors
       FROM visits WHERE day >= ?
      GROUP BY path ORDER BY visits DESC LIMIT ?`,
    [lastDays(days)[0], limit]
  );
  return rows.map((r) => ({
    path: String(r.path),
    visits: Number(r.visits),
    visitors: Number(r.visitors),
  }));
}
