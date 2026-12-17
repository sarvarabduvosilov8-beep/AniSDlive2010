/**
 * Turso (libSQL) — to'g'ridan-to'g'ri HTTP (Hrana /v2/pipeline) orqali.
 * Cloudflare Workers'da ham, Node'da ham ishlaydi (fetch asosida), native modul kerak emas.
 */

export type Row = Record<string, any>;
export type Arg = string | number | boolean | null | undefined | Uint8Array;

export type ExecResult = {
  rows: Row[];
  rowsAffected: number;
  lastInsertRowid: number | null;
};

function baseUrl(): string {
  const raw = process.env.TURSO_DATABASE_URL;
  if (!raw) {
    throw new Error(
      "TURSO_DATABASE_URL sozlanmagan. .env faylga Turso URL va tokenni kiriting."
    );
  }
  return raw.replace(/^libsql:\/\//, "https://").replace(/\/+$/, "");
}

function authToken(): string | undefined {
  return (
    process.env.TURSO_AUTH_TOKEN ||
    process.env.TURSO_AUTH_KEY ||
    undefined
  );
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(str: string): Uint8Array {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function encodeArg(value: Arg): any {
  if (value === null || value === undefined) return { type: "null" };
  if (typeof value === "boolean") return { type: "integer", value: value ? "1" : "0" };
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("Database argument must be a finite number");
    }
    return Number.isInteger(value)
      ? { type: "integer", value: String(value) }
      : { type: "float", value: value };
  }
  if (value instanceof Uint8Array) {
    return { type: "blob", base64: toBase64(value) };
  }
  return { type: "text", value: String(value) };
}

function decodeValue(v: any): any {
  if (!v) return null;
  switch (v.type) {
    case "integer":
      return Number(v.value);
    case "float":
      return Number(v.value);
    case "text":
      return v.value;
    case "blob":
      return fromBase64(v.base64 || "");
    case "null":
    default:
      return null;
  }
}

type Statement = { sql: string; args?: Arg[] };

async function pipeline(stmts: Statement[]): Promise<ExecResult[]> {
  const payload = {
    requests: [
      ...stmts.map((s) => ({
        type: "execute",
        stmt: {
          sql: s.sql,
          args: (s.args || []).map(encodeArg),
        },
      })),
      { type: "close" },
    ],
  };

  const res = await fetch(`${baseUrl()}/v2/pipeline`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(authToken() ? { authorization: `Bearer ${authToken()}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Turso HTTP ${res.status}: ${text.slice(0, 300)}`);
  }

  const json: any = await res.json();
  const results: any[] = json?.results || [];
  const out: ExecResult[] = [];

  for (let i = 0; i < stmts.length; i++) {
    const item = results[i];
    if (!item || item.type !== "ok") {
      const message = item?.error?.message || "Turso so'rovida xatolik";
      throw new Error(message);
    }
    const result = item.response?.result || {};
    const cols: string[] = (result.cols || []).map((c: any) => c.name);
    const rows: Row[] = (result.rows || []).map((row: any[]) => {
      const obj: Row = {};
      row.forEach((val, idx) => {
        obj[cols[idx]] = decodeValue(val);
      });
      return obj;
    });
    out.push({
      rows,
      rowsAffected: Number(result.affected_row_count || 0),
      lastInsertRowid:
        result.last_insert_rowid != null ? Number(result.last_insert_rowid) : null,
    });
  }

  return out;
}

const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT,
    email TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    tg_id TEXT UNIQUE,
    tg_username TEXT,
    display_name TEXT,
    blocked INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS genres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name_uz TEXT NOT NULL,
    name_en TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS anime (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    title_en TEXT,
    original_title TEXT,
    description_uz TEXT,
    description_en TEXT,
    year INTEGER,
    format TEXT NOT NULL DEFAULT 'TV',
    status TEXT NOT NULL DEFAULT 'ongoing',
    studio TEXT,
    poster_id TEXT,
    banner_id TEXT,
    views INTEGER NOT NULL DEFAULT 0,
    featured INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS episodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    anime_id INTEGER NOT NULL,
    number INTEGER NOT NULL,
    title TEXT,
    source TEXT NOT NULL,
    duration INTEGER,
    direct_url TEXT,
    storage_bucket TEXT,
    storage_key TEXT,
    season INTEGER,
    created_at INTEGER NOT NULL,
    UNIQUE (anime_id, number)
  )`,
  `CREATE TABLE IF NOT EXISTS storage_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bucket TEXT NOT NULL,
    key TEXT NOT NULL UNIQUE,
    size INTEGER NOT NULL DEFAULT 0,
    content_type TEXT,
    anime_id INTEGER,
    episode_id INTEGER,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS anime_genres (
    anime_id INTEGER NOT NULL,
    genre_id INTEGER NOT NULL,
    PRIMARY KEY (anime_id, genre_id)
  )`,
  `CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    anime_id INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    rating INTEGER,
    body TEXT NOT NULL,
    spoiler INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    UNIQUE (anime_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS favorites (
    user_id TEXT NOT NULL,
    anime_id INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, anime_id)
  )`,
  `CREATE TABLE IF NOT EXISTS history (
    user_id TEXT NOT NULL,
    anime_id INTEGER NOT NULL,
    episode_id INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, anime_id)
  )`,
  `CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    tg_username TEXT,
    title TEXT NOT NULL,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'new',
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS posters (
    id TEXT PRIMARY KEY,
    mime TEXT NOT NULL,
    data BLOB NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS error_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message TEXT NOT NULL,
    stack TEXT,
    url TEXT,
    user_agent TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    visitor_id TEXT NOT NULL,
    day TEXT NOT NULL,
    path TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bot_states (
    chat_id TEXT PRIMARY KEY,
    step TEXT NOT NULL,
    data TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS channel_episodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel_id TEXT NOT NULL,
    message_id INTEGER NOT NULL,
    file_id TEXT,
    caption TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    imported_anime_id INTEGER,
    imported_episode INTEGER,
    created_at INTEGER NOT NULL,
    UNIQUE (channel_id, message_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_channel_episodes_status ON channel_episodes (status)`,
  `CREATE INDEX IF NOT EXISTS idx_channel_episodes_channel ON channel_episodes (channel_id, message_id)`,
  `CREATE TABLE IF NOT EXISTS ai_memory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ai_memory_chat ON ai_memory (chat_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS ai_facts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id TEXT NOT NULL,
    key TEXT NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (chat_id, key)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_ai_facts_chat ON ai_facts (chat_id)`,
  `CREATE TABLE IF NOT EXISTS ai_storage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider_id TEXT,
    key TEXT NOT NULL,
    value TEXT,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT,
    title TEXT NOT NULL,
    body TEXT,
    link TEXT,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS notification_reads (
    user_id TEXT NOT NULL,
    notification_id INTEGER NOT NULL,
    read_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, notification_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_anime_views ON anime (views DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_comments_anime ON comments (anime_id)`,
  `CREATE INDEX IF NOT EXISTS idx_episodes_anime ON episodes (anime_id, number)`,
  `CREATE INDEX IF NOT EXISTS idx_visits_day ON visits (day)`,
  `CREATE INDEX IF NOT EXISTS idx_visits_path ON visits (path)`,
  `CREATE INDEX IF NOT EXISTS idx_anime_created ON anime (created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_anime_updated ON anime (updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_history_user ON history (user_id, updated_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_favorites_user ON favorites (user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_anime_genres_genre ON anime_genres (genre_id)`,
  `CREATE INDEX IF NOT EXISTS idx_storage_files_bucket ON storage_files (bucket)`,
];

const DEFAULT_GENRES: [string, string, string][] = [
  ["action", "Jangari", "Action"],
  ["adventure", "Sarguzasht", "Adventure"],
  ["comedy", "Komediya", "Comedy"],
  ["drama", "Drama", "Drama"],
  ["fantasy", "Fantastika", "Fantasy"],
  ["horror", "Dahshat", "Horror"],
  ["mystery", "Sirli", "Mystery"],
  ["romance", "Romantika", "Romance"],
  ["sci-fi", "Ilmiy fantastika", "Sci-Fi"],
  ["slice-of-life", "Hayotiy", "Slice of Life"],
  ["sports", "Sport", "Sports"],
  ["supernatural", "G'ayritabiiy", "Supernatural"],
  ["thriller", "Triller", "Thriller"],
  ["mecha", "Mecha", "Mecha"],
  ["music", "Musiqa", "Music"],
  ["psychological", "Psixologik", "Psychological"],
  ["school", "Maktab", "School"],
  ["shounen", "Shounen", "Shounen"],
  ["seinen", "Seinen", "Seinen"],
  ["isekai", "Isekai", "Isekai"],
];

let schemaReady: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    await pipeline(SCHEMA.map((sql) => ({ sql })));
    await pipeline([
      { sql: "INSERT OR IGNORE INTO settings (key, value) SELECT 'sertix_ai_password_hash', value FROM settings WHERE key = 'dilnura_ai_password_hash'" },
      { sql: "INSERT OR IGNORE INTO settings (key, value) SELECT 'sertix_ai_bot_token', value FROM settings WHERE key = 'dilnura_bot_token'" },
      { sql: "INSERT OR IGNORE INTO settings (key, value) SELECT 'sertix_ai_webhook_secret', value FROM settings WHERE key = 'dilnura_webhook_secret'" },
      { sql: "DELETE FROM settings WHERE key IN ('dilnura_ai_password_hash', 'dilnura_bot_token', 'dilnura_webhook_secret')" },
    ]);
    const [count] = await pipeline([
      { sql: "SELECT COUNT(*) AS n FROM genres" },
    ]);
    try {
      await pipeline([
        { sql: "ALTER TABLE episodes ADD COLUMN direct_url TEXT" },
        { sql: "ALTER TABLE episodes ADD COLUMN storage_bucket TEXT" },
        { sql: "ALTER TABLE episodes ADD COLUMN storage_key TEXT" },
        { sql: "ALTER TABLE episodes ADD COLUMN season INTEGER" },
        { sql: "ALTER TABLE users ADD COLUMN avatar_id TEXT" },
      ]);
    } catch {}
    const n = Number(count?.rows?.[0]?.n || 0);
    if (n === 0) {
      await pipeline(
        DEFAULT_GENRES.map(([slug, uz, en]) => ({
          sql: "INSERT OR IGNORE INTO genres (slug, name_uz, name_en) VALUES (?, ?, ?)",
          args: [slug, uz, en],
        }))
      );
    }
  })().catch((err) => {
    schemaReady = null;
    throw err;
  });
  return schemaReady;
}

export async function q<T = Row>(sql: string, args: Arg[] = []): Promise<T[]> {
  await ensureSchema();
  const [result] = await pipeline([{ sql, args }]);
  return (result?.rows || []) as unknown as T[];
}

export async function one<T = Row>(
  sql: string,
  args: Arg[] = []
): Promise<T | null> {
  const rows = await q<T>(sql, args);
  return rows.length ? rows[0] : null;
}

export async function run(sql: string, args: Arg[] = []): Promise<ExecResult> {
  await ensureSchema();
  const [result] = await pipeline([{ sql, args }]);
  return result;
}

/** Bir nechta statement'ni bitta HTTP so'rovda (bir pipeline) bajaradi — Cloudflare subrequest limitini kamaytiradi. */
export async function batch(stmts: { sql: string; args?: Arg[] }[]): Promise<ExecResult[]> {
  await ensureSchema();
  if (!stmts || !stmts.length) return [];
  return pipeline(stmts.map((s) => ({ sql: s.sql, args: s.args || [] })));
}

export async function getSetting(key: string): Promise<string | null> {
  const row = await one<{ value: string }>(
    "SELECT value FROM settings WHERE key = ?",
    [key]
  );
  return row ? row.value : null;
}

export async function getAllSettings(): Promise<Record<string, string>> {
  const rows = await q<{ key: string; value: string }>("SELECT key, value FROM settings");
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export async function setSetting(key: string, value: string) {
  await run(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value]
  );
}
