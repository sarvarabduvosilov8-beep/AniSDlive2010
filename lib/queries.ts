import { q, one, run } from "./db";
import { cached } from "./cache";

export type AnimeListItem = {
  id: number;
  slug: string;
  title: string;
  title_en: string | null;
  year: number | null;
  poster_id: string | null;
  code: string | null;
  views: number;
  format: string;
  status: string;
  created_at: number;
  rating: number | null;
  comments_count: number;
};

const BASE = `
  SELECT a.id, a.slug, a.title, a.title_en, a.year, a.poster_id, a.code, a.views,
         a.format, a.status, a.created_at,
         (SELECT AVG(c.rating) FROM comments c
           WHERE c.anime_id = a.id AND c.hidden = 0 AND c.rating IS NOT NULL) AS rating,
         (SELECT COUNT(*) FROM comments c
           WHERE c.anime_id = a.id AND c.hidden = 0) AS comments_count
    FROM anime a
`;

export type SortKey = "new" | "views" | "rating" | "title";

type ListOpts = {
  q?: string;
  genre?: string;
  year?: number | null;
  format?: string;
  sort?: SortKey;
  limit?: number;
  offset?: number;
};

async function listAnimeQuery(opts: ListOpts): Promise<AnimeListItem[]> {
  const where: string[] = [];
  const args: any[] = [];

  if (opts.q) {
    where.push("(a.title LIKE ? OR a.title_en LIKE ? OR a.original_title LIKE ? OR a.code = ?)");
    const like = `%${opts.q}%`;
    args.push(like, like, like, opts.q);
  }
  if (opts.genre) {
    where.push(
      "EXISTS (SELECT 1 FROM anime_genres ag JOIN genres g ON g.id = ag.genre_id WHERE ag.anime_id = a.id AND g.slug = ?)"
    );
    args.push(opts.genre);
  }
  if (opts.year) {
    where.push("a.year = ?");
    args.push(opts.year);
  }
  if (opts.format) {
    where.push("a.format = ?");
    args.push(opts.format);
  }

  const order =
    opts.sort === "views"
      ? "a.views DESC, a.id DESC"
      : opts.sort === "rating"
        ? "rating DESC, a.id DESC"
        : opts.sort === "title"
          ? "a.title COLLATE NOCASE ASC"
          : "a.created_at DESC, a.id DESC";

  const sql = `${BASE}
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY ${order}
    LIMIT ? OFFSET ?`;
  args.push(opts.limit ?? 24, opts.offset ?? 0);
  return q<AnimeListItem>(sql, args);
}

export async function listAnime(opts: ListOpts = {}): Promise<AnimeListItem[]> {
  return cached(`list:${JSON.stringify(opts)}`, 15_000, () => listAnimeQuery(opts));
}

export type UpdatedItem = AnimeListItem & { latest_ep: number | null; ep_count: number };

/** Eng so'nggi qismlari qo'shilgan animelar */
export async function getRecentlyUpdated(limit = 8): Promise<UpdatedItem[]> {
  return cached(`updated:${limit}`, 15_000, () =>
    q<UpdatedItem>(
      `SELECT a.id, a.slug, a.title, a.title_en, a.year, a.poster_id, a.code, a.views,
              a.format, a.status, a.created_at,
              (SELECT AVG(c.rating) FROM comments c
                WHERE c.anime_id = a.id AND c.hidden = 0 AND c.rating IS NOT NULL) AS rating,
              (SELECT COUNT(*) FROM comments c
                WHERE c.anime_id = a.id AND c.hidden = 0) AS comments_count,
              (SELECT MAX(e.number) FROM episodes e WHERE e.anime_id = a.id) AS latest_ep,
              (SELECT COUNT(*) FROM episodes e WHERE e.anime_id = a.id) AS ep_count
         FROM anime a
        ORDER BY (SELECT MAX(e.created_at) FROM episodes e WHERE e.anime_id = a.id) DESC,
                 a.updated_at DESC
        LIMIT ?`,
      [limit]
    )
  );
}

export async function countAnime(opts: {
  q?: string;
  genre?: string;
  year?: number | null;
  format?: string;
}): Promise<number> {
  const where: string[] = [];
  const args: any[] = [];
  if (opts.q) {
    where.push("(a.title LIKE ? OR a.title_en LIKE ? OR a.original_title LIKE ? OR a.code = ?)");
    const like = `%${opts.q}%`;
    args.push(like, like, like, opts.q);
  }
  if (opts.genre) {
    where.push(
      "EXISTS (SELECT 1 FROM anime_genres ag JOIN genres g ON g.id = ag.genre_id WHERE ag.anime_id = a.id AND g.slug = ?)"
    );
    args.push(opts.genre);
  }
  if (opts.year) {
    where.push("a.year = ?");
    args.push(opts.year);
  }
  if (opts.format) {
    where.push("a.format = ?");
    args.push(opts.format);
  }
  const row = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM anime a ${where.length ? "WHERE " + where.join(" AND ") : ""}`,
    args
  );
  return Number(row?.n || 0);
}

export type AnimeFull = AnimeListItem & {
  original_title: string | null;
  description_uz: string | null;
  description_en: string | null;
  studio: string | null;
  banner_id: string | null;
  featured: number;
  updated_at: number;
};

export async function getAnimeBySlug(slug: string): Promise<AnimeFull | null> {
  return cached(`slug:${slug}`, 15_000, () =>
    one<AnimeFull>(`${BASE} WHERE a.slug = ?`, [slug])
  );
}

export async function getAnimeById(id: number | string): Promise<AnimeFull | null> {
  const n = Number(id);
  if (!Number.isFinite(n) || n <= 0) return null;
  return one<AnimeFull>(`${BASE} WHERE a.id = ?`, [n]);
}

export async function getAnimeByCode(code: string) {
  return one<AnimeFull>(`${BASE} WHERE a.code = ?`, [code]);
}

export type Episode = {
  id: number;
  anime_id: number;
  number: number;
  title: string | null;
  source: string;
  duration: number | null;
  direct_url: string | null;
  storage_bucket: string | null;
  storage_key: string | null;
  created_at: number;
};

export async function getEpisodes(animeId: number): Promise<Episode[]> {
  return cached(`eps:${animeId}`, 15_000, () =>
    q<Episode>(
      "SELECT id, anime_id, number, title, source, duration, direct_url, storage_bucket, storage_key, season, created_at FROM episodes WHERE anime_id = ? ORDER BY number ASC",
      [animeId]
    )
  );
}

export type Genre = { id: number; slug: string; name_uz: string; name_en: string };

export async function getGenres(): Promise<Genre[]> {
  return cached("genres", 60_000, () =>
    q<Genre>("SELECT id, slug, name_uz, name_en FROM genres ORDER BY name_uz")
  );
}

export async function getSimilarAnime(animeId: number, limit = 6): Promise<AnimeListItem[]> {
  return q<AnimeListItem>(
    `${BASE}
     WHERE a.id <> ?
       AND EXISTS (
         SELECT 1 FROM anime_genres ag1
         JOIN anime_genres ag2 ON ag2.genre_id = ag1.genre_id
         WHERE ag1.anime_id = a.id AND ag2.anime_id = ?
       )
     ORDER BY a.views DESC, a.id DESC
     LIMIT ?`,
    [animeId, animeId, limit]
  );
}

export async function getAnimeGenres(animeId: number): Promise<Genre[]> {
  return cached(`agens:${animeId}`, 60_000, () =>
    q<Genre>(
      `SELECT g.id, g.slug, g.name_uz, g.name_en
         FROM anime_genres ag JOIN genres g ON g.id = ag.genre_id
        WHERE ag.anime_id = ? ORDER BY g.name_uz`,
      [animeId]
    )
  );
}

export type CommentRow = {
  id: number;
  anime_id: number;
  user_id: string;
  rating: number | null;
  body: string;
  spoiler: number;
  hidden: number;
  created_at: number;
  username: string;
  display_name: string | null;
  anime_slug?: string;
  anime_title?: string;
};

export async function getComments(
  animeId: number,
  includeHidden = false
): Promise<CommentRow[]> {
  return q<CommentRow>(
    `SELECT c.id, c.anime_id, c.user_id, c.rating, c.body, c.spoiler, c.hidden, c.created_at,
            u.username, u.display_name
       FROM comments c JOIN users u ON u.id = c.user_id
      WHERE c.anime_id = ? ${includeHidden ? "" : "AND c.hidden = 0"}
      ORDER BY c.created_at DESC`,
    [animeId]
  );
}

export async function getRatingStats(animeId: number) {
  return cached(`rating:${animeId}`, 10_000, async () => {
    const row = await one<{ avg: number | null; n: number }>(
      "SELECT AVG(rating) AS avg, COUNT(rating) AS n FROM comments WHERE anime_id = ? AND hidden = 0 AND rating IS NOT NULL",
      [animeId]
    );
    return { avg: row?.avg ? Number(row.avg) : null, count: Number(row?.n || 0) };
  });
}

export async function isFavorite(userId: string, animeId: number) {
  const row = await one("SELECT 1 AS one FROM favorites WHERE user_id = ? AND anime_id = ?", [
    userId,
    animeId,
  ]);
  return Boolean(row);
}

export async function getUserFavorites(userId: string): Promise<AnimeListItem[]> {
  return q<AnimeListItem>(
    `${BASE} JOIN favorites f ON f.anime_id = a.id WHERE f.user_id = ? ORDER BY f.created_at DESC`,
    [userId]
  );
}

export async function getUserHistory(userId: string) {
  return q<AnimeListItem & { episode_number: number; updated_at: number }>(
    `${BASE} JOIN history h ON h.anime_id = a.id
     JOIN episodes e ON e.id = h.episode_id
     WHERE h.user_id = ? ORDER BY h.updated_at DESC LIMIT 30`,
    [userId]
  );
}

export async function getUserComments(userId: string): Promise<CommentRow[]> {
  return q<CommentRow>(
    `SELECT c.id, c.anime_id, c.user_id, c.rating, c.body, c.spoiler, c.hidden, c.created_at,
            u.username, u.display_name, a.slug AS anime_slug, a.title AS anime_title
       FROM comments c
       JOIN users u ON u.id = c.user_id
       JOIN anime a ON a.id = c.anime_id
      WHERE c.user_id = ?
      ORDER BY c.created_at DESC`,
    [userId]
  );
}

export async function getStats() {
  return cached("stats", 15_000, getStatsQuery);
}

async function getStatsQuery() {
  const row = await one<{
    anime: number;
    eps: number;
    users: number;
    comments: number;
    views: number;
    requests: number;
  }>(
    `SELECT
       (SELECT COUNT(*) FROM anime) AS anime,
       (SELECT COUNT(*) FROM episodes) AS eps,
       (SELECT COUNT(*) FROM users) AS users,
       (SELECT COUNT(*) FROM comments) AS comments,
       (SELECT COALESCE(SUM(views), 0) FROM anime) AS views,
       (SELECT COUNT(*) FROM requests WHERE status = 'new') AS requests`
  );
  return {
    anime: Number(row?.anime || 0),
    episodes: Number(row?.eps || 0),
    users: Number(row?.users || 0),
    comments: Number(row?.comments || 0),
    views: Number(row?.views || 0),
    requests: Number(row?.requests || 0),
  };
}

export async function getYears(): Promise<number[]> {
  const rows = await q<{ year: number }>(
    "SELECT DISTINCT year FROM anime WHERE year IS NOT NULL ORDER BY year DESC"
  );
  return rows.map((r) => Number(r.year));
}

export async function createNotification(title: string, body?: string | null, link?: string | null, userId?: string | null) {
  await run(
    "INSERT INTO notifications (user_id, title, body, link, created_at) VALUES (?, ?, ?, ?, ?)",
    [userId || null, title, body || null, link || null, Date.now()]
  );
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  const row = await one<{ n: number }>(
    `SELECT COUNT(*) AS n FROM notifications n
      WHERE (n.user_id IS NULL OR n.user_id = ?)
        AND NOT EXISTS (SELECT 1 FROM notification_reads r WHERE r.user_id = ? AND r.notification_id = n.id)`,
    [userId, userId]
  );
  return Number(row?.n || 0);
}

export async function getNotifications(userId: string) {
  return q<any>(
    `SELECT n.id, n.title, n.body, n.link, n.created_at,
            CASE WHEN r.read_at IS NULL THEN 0 ELSE 1 END AS read
       FROM notifications n
       LEFT JOIN notification_reads r ON r.notification_id = n.id AND r.user_id = ?
      WHERE (n.user_id IS NULL OR n.user_id = ?)
      ORDER BY n.created_at DESC
      LIMIT 50`,
    [userId, userId]
  );
}

export async function markAllNotificationsRead(userId: string) {
  await run(
    `INSERT OR IGNORE INTO notification_reads (user_id, notification_id, read_at)
     SELECT ?, n.id, ? FROM notifications n
      WHERE (n.user_id IS NULL OR n.user_id = ?)`,
    [userId, Date.now(), userId]
  );
}

export async function incrementViews(animeId: number) {
  const n = Number(animeId);
  if (!Number.isFinite(n) || n <= 0) return;
  await run("UPDATE anime SET views = views + 1 WHERE id = ?", [n]);
}
