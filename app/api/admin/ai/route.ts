import { getCurrentUser } from "@/lib/auth";
import { one, q, run } from "@/lib/db";
import { getStats } from "@/lib/queries";
import { mainToken, tg } from "@/lib/bot-watch";
import { hashPassword, verifyPassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

const FREEBUFF_URL = "https://freebuff.com/api/v1/paid/chat/completions";

async function aiConfig(): Promise<{ key: string; model: string; baseUrl: string }> {
  const keyRow = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_api_key'");
  const modelRow = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_model'");
  const urlRow = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_base_url'");
  return {
    key: keyRow?.value || process.env.OPENAI_API_KEY || process.env.FREEBUFF_API_KEY || "",
    model: modelRow?.value || process.env.AI_MODEL || "openai/gpt-oss-120b",
    baseUrl: (urlRow?.value || process.env.AI_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, ""),
  };
}

const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_stats",
      description: "Sayt statistikasi: animelar, qismlar, foydalanuvchilar, izohlar, ko'rishlar soni.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "list_anime",
      description: "So'nggi qo'shilgan animelar ro'yxati (kod, nom, yil, status).",
      parameters: {
        type: "object",
        properties: { limit: { type: "number", description: "Nechta (default 10)" } },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_comments",
      description: "So'nggi izohlar ro'yxati (id, foydalanuvchi, anime, matn).",
      parameters: {
        type: "object",
        properties: { limit: { type: "number", description: "Nechta (default 20)" } },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_comment",
      description: "Izohni id bo'yicha o'chirish.",
      parameters: {
        type: "object",
        properties: { id: { type: "number", description: "Izoh id" } },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_anime",
      description: "Animeni kod bo'yicha o'chirish (anime + qismlar + janrlar).",
      parameters: {
        type: "object",
        properties: { code: { type: "string", description: "Anime kodi" } },
        required: ["code"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_anime",
      description: "Anime ma'lumotlarini kod bo'yicha olish (qismlar soni bilan).",
      parameters: {
        type: "object",
        properties: { code: { type: "string" } },
        required: ["code"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_users",
      description: "So'nggi foydalanuvchilar ro'yxati.",
      parameters: {
        type: "object",
        properties: { limit: { type: "number" } },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "hide_comment",
      description: "Izohni yashirish/ko'rsatish (hidden 0/1).",
      parameters: {
        type: "object",
        properties: { id: { type: "number" }, hidden: { type: "number" } },
        required: ["id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "generate_image",
      description: "Bepul Pollinations.ai orqali rasm yaratish. Prompt (ingliz tilida yaxshiroq) beriladi; rasm URL qaytariladi.",
      parameters: {
        type: "object",
        properties: {
          prompt: { type: "string", description: "Rasm tavsifi (ingliz tilida)" },
          width: { type: "number", description: "Kenglik (default 512)" },
          height: { type: "number", description: "Balandlik (default 512)" },
        },
        required: ["prompt"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "stats_chart",
      description: "Statistikani rasm (chart) tarzida yaratish (QuickChart). Chart turi va ma'lumotlar beriladi; rasm URL qaytariladi.",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", description: "bar, line, pie, doughnut" },
          labels: { type: "array", items: { type: "string" } },
          data: { type: "array", items: { type: "number" } },
          title: { type: "string" },
        },
        required: ["type", "labels", "data"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_errors",
      description: "So'nggi sayt xatoliklari (error_logs) ro'yxati.",
      parameters: { type: "object", properties: { limit: { type: "number" } }, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "search_anime",
      description: "Anime qidirish (nom, janr, kod bo'yicha).",
      parameters: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "recommend_similar",
      description: "Berilgan animega o'xshash (janr bo'yicha) animelar tavsiyasi.",
      parameters: {
        type: "object",
        properties: { code: { type: "string" } },
        required: ["code"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "post_to_channel",
      description: "Public kanalga (@AniSDlive) matn post yuborish.",
      parameters: {
        type: "object",
        properties: { text: { type: "string" } },
        required: ["text"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "send_image_to_channel",
      description: "Public kanalga rasm (URL) yuborish.",
      parameters: {
        type: "object",
        properties: { url: { type: "string" }, caption: { type: "string" } },
        required: ["url"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_anime",
      description: "Anime ma'lumotlarini yangilash (status, year).",
      parameters: {
        type: "object",
        properties: {
          code: { type: "string" },
          status: { type: "string", description: "ongoing/completed/upcoming" },
          year: { type: "number" },
        },
        required: ["code"],
      },
    },
  },
];

async function executeTool(name: string, args: any): Promise<any> {
  switch (name) {
    case "get_stats": {
      const s = await getStats();
      return s;
    }
    case "list_anime": {
      const limit = Math.min(Number(args?.limit) || 10, 50);
      const rows = await q<any>(
        "SELECT id, code, title, year, status, views FROM anime ORDER BY created_at DESC LIMIT ?",
        [limit]
      );
      return rows;
    }
    case "list_comments": {
      const limit = Math.min(Number(args?.limit) || 20, 50);
      const rows = await q<any>(
        `SELECT c.id, c.body, c.rating, c.hidden, u.username, a.code, a.title
           FROM comments c JOIN users u ON u.id=c.user_id JOIN anime a ON a.id=c.anime_id
          ORDER BY c.created_at DESC LIMIT ?`,
        [limit]
      );
      return rows;
    }
    case "delete_comment": {
      const id = Number(args?.id);
      if (!id) return { ok: false, error: "id kerak" };
      await run("DELETE FROM comments WHERE id = ?", [id]);
      return { ok: true, deleted: id };
    }
    case "generate_image": {
      const prompt = String(args?.prompt || "").trim();
      if (!prompt) return { ok: false, error: "prompt kerak" };
      const w = Math.min(Math.max(Number(args?.width) || 512, 64), 1024);
      const h = Math.min(Math.max(Number(args?.height) || 512, 64), 1024);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${w}&height=${h}&nologo=true`;
      return { ok: true, url, note: "Rasm havolasi (Pollinations.ai, bepul). Havolani ochib ko'ring." };
    }
    case "stats_chart": {
      const type = String(args?.type || "bar");
      const labels = Array.isArray(args?.labels) ? args.labels : [];
      const data = Array.isArray(args?.data) ? args.data : [];
      const title = String(args?.title || "");
      const config = {
        type,
        data: { labels, datasets: [{ label: title || "Statistika", data }] },
        options: { title: { display: !!title, text: title } },
      };
      const url = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify(config))}`;
      return { ok: true, url, note: "Chart rasm havolasi (QuickChart, bepul)." };
    }
    case "list_errors": {
      const limit = Math.min(Number(args?.limit) || 20, 50);
      const rows = await q<any>(
        "SELECT id, message, url, created_at FROM error_logs ORDER BY created_at DESC LIMIT ?",
        [limit]
      );
      return rows;
    }
    case "search_anime": {
      const query = String(args?.query || "").trim();
      const rows = await q<any>(
        "SELECT id, code, title, year, status, views FROM anime WHERE title LIKE ? OR code LIKE ? ORDER BY views DESC LIMIT 20",
        [`%${query}%`, `%${query}%`]
      );
      return rows;
    }
    case "recommend_similar": {
      const code = String(args?.code || "").trim();
      const anime = await one<any>("SELECT id, title FROM anime WHERE code = ? OR slug = ? LIMIT 1", [code, code]);
      if (!anime) return { ok: false, error: "topilmadi" };
      const genres = await q<any>(
        "SELECT g.slug FROM genres g JOIN anime_genres ag ON ag.genre_id = g.id WHERE ag.anime_id = ?",
        [anime.id]
      );
      const slugs = genres.map((g: any) => g.slug);
      if (!slugs.length) return { ok: false, error: "janr yo'q" };
      const rows = await q<any>(
        `SELECT DISTINCT a.id, a.code, a.title, a.year, a.status, a.views
           FROM anime a JOIN anime_genres ag ON ag.anime_id = a.id JOIN genres g ON g.id = ag.genre_id
          WHERE g.slug IN (${slugs.map(() => "?").join(",")}) AND a.id != ?
          ORDER BY a.views DESC LIMIT 10`,
        [...slugs, anime.id]
      );
      return rows;
    }
    case "post_to_channel": {
      const text = String(args?.text || "").slice(0, 4000);
      if (!text) return { ok: false, error: "text kerak" };
      const token = mainToken();
      if (!token) return { ok: false, error: "bot token yo'q" };
      const r = await tg(token, "sendMessage", { chat_id: "@AniSDlive", text, parse_mode: "HTML" });
      return r?.result ? { ok: true } : { ok: false, error: String(r?.error || "xato") };
    }
    case "send_image_to_channel": {
      const url = String(args?.url || "").trim();
      const caption = String(args?.caption || "").slice(0, 1000);
      if (!url) return { ok: false, error: "url kerak" };
      const token = mainToken();
      if (!token) return { ok: false, error: "bot token yo'q" };
      const r = await tg(token, "sendPhoto", { chat_id: "@AniSDlive", photo: url, caption, parse_mode: "HTML" });
      return r?.result ? { ok: true } : { ok: false, error: String(r?.error || "xato") };
    }
    case "get_anime": {
      const code = String(args?.code || "").trim();
      const anime = await one<any>(
        "SELECT a.id, a.code, a.slug, a.title, a.year, a.status, a.views, (SELECT COUNT(*) FROM episodes e WHERE e.anime_id = a.id) AS episodes FROM anime a WHERE a.code = ? OR a.slug = ? LIMIT 1",
        [code, code]
      );
      if (!anime) return { ok: false, error: "topilmadi" };
      return anime;
    }
    case "list_users": {
      const limit = Math.min(Number(args?.limit) || 20, 50);
      const rows = await q<any>(
        "SELECT id, username, role, tg_username, created_at, blocked FROM users ORDER BY created_at DESC LIMIT ?",
        [limit]
      );
      return rows;
    }
    case "hide_comment": {
      const id = Number(args?.id);
      if (!id) return { ok: false, error: "id kerak" };
      const hidden = args?.hidden === 0 ? 0 : 1;
      await run("UPDATE comments SET hidden = ? WHERE id = ?", [hidden, id]);
      return { ok: true, id, hidden };
    }
    case "delete_anime": {
      const code = String(args?.code || "").trim();
      const anime = await one<any>("SELECT id, title FROM anime WHERE code = ? OR slug = ? LIMIT 1", [code, code]);
      if (!anime) return { ok: false, error: "topilmadi" };
      await run("DELETE FROM episodes WHERE anime_id = ?", [anime.id]);
      await run("DELETE FROM anime_genres WHERE anime_id = ?", [anime.id]);
      await run("DELETE FROM comments WHERE anime_id = ?", [anime.id]);
      await run("DELETE FROM anime WHERE id = ?", [anime.id]);
      return { ok: true, deleted: anime.title };
    }
    case "update_anime": {
      const code = String(args?.code || "").trim();
      const anime = await one<any>("SELECT id FROM anime WHERE code = ? OR slug = ? LIMIT 1", [code, code]);
      if (!anime) return { ok: false, error: "topilmadi" };
      if (args?.status) await run("UPDATE anime SET status = ?, updated_at = ? WHERE id = ?", [args.status, Date.now(), anime.id]);
      if (args?.year) await run("UPDATE anime SET year = ?, updated_at = ? WHERE id = ?", [Number(args.year), Date.now(), anime.id]);
      return { ok: true, updated: code };
    }
    default:
      return { ok: false, error: "noma'lum tool" };
  }
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return Response.json({ error: "Ruxsat yo'q" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const password: string = body?.password || "";
  const messages: any[] = Array.isArray(body?.messages) ? body.messages : [];

  // AI password tekshirish (faqat server tomonida: env yoki DB hash)
  const envPwd = (process.env.DILNURA_AI_PASSWORD || "").trim();
  if (envPwd) {
    // Timing-safe taqqoslash
    if (password.length !== envPwd.length) {
      return Response.json({ error: "AI parol noto'g'ri" }, { status: 401 });
    }
    let diff = 0;
    for (let i = 0; i < password.length; i++) diff |= password.charCodeAt(i) ^ envPwd.charCodeAt(i);
    if (diff !== 0) return Response.json({ error: "AI parol noto'g'ri" }, { status: 401 });
  } else {
    // DB hash (eski 'ai_password_hash' kaliti endi ishlatilmaydi — eski parol bekor qilinadi)
    const stored = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'dilnura_ai_password_hash'");
    const storedHash = stored?.value || null;
    if (!storedHash) {
      if (!password || password.length < 4) {
        return Response.json({ error: "Birinchi marta: AI parol o'rnating (kamida 4 belgi)." }, { status: 400 });
      }
      await run("INSERT INTO settings (key, value) VALUES ('dilnura_ai_password_hash', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [
        await hashPassword(password),
      ]);
    } else {
      const ok = await verifyPassword(password, storedHash);
      if (!ok) return Response.json({ error: "AI parol noto'g'ri" }, { status: 401 });
    }
  }

  const cfg = await aiConfig();
  if (!cfg.key) {
    return Response.json({
      reply: "⚠️ AI kaliti sozlanmagan. /admin/ai sahifasida 'AI sozlamalari' bo'limiga kalit kiriting (Groq bepul: https://console.groq.com).",
    });
  }

  const systemPrompt = `Sizning ismingiz Dilnura. Siz AniSDlive saytining admin AI yordamchisisiz. Sayt haqida to'liq bilimga egasiz (maxfiy kalitlar va parollar bundan mustasno).

=== SAYT HAQIDA ===
AniSDlive — zamonaviy anime katalogi (Next.js 16, Cloudflare Workers / Freebuff Sites). Foydalanuvchilar anime ko'radi, reyting va izoh qoldiradi, sevimlilar va ko'rish tarixi. Telegram Mini App ham bor.

Asosiy sahifalar: / (bosh), /anime, /anime/[slug], /watch/[slug]/[ep], /search, /top, /new, /schedule, /favorites, /history, /profile, /admin/*, /commands, /about, /terms, /dmca.

Admin panel (/admin): dashboard (KPI, trafik, so'nggi animelar/izohlar), statistika, animelar (CRUD), yangi anime, izohlar moderatsiyasi, foydalanuvchilar, so'rovlar, sozlamalar, storage, AI yordamchi.

=== MA'LUMOTLAR BAZASI ===
anime (id, code, slug, title, title_en, year, status, poster_id, views, created_at, updated_at)
episodes (id, anime_id, number, title, source, created_at) — source: tg:<file_id>, itg:<file_id>, tgcopy:<channel>:<msg_id>
comments (id, user_id, anime_id, body, rating, hidden, created_at)
users (id, username, role admin/user, tg_id, ...)
posters (id, mime, data BLOB)
settings (key, value) — ingest_bot_token, ingest_channel_id, ingest_webhook_secret, ai_password_hash, ai_api_key, ai_model, ai_base_url, ingest_commands_version
bot_states (chat_id, step, data, updated_at) — admin suhbat holatlari

=== BOTLAR ===
Bot1 (asosiy, @anisdlived_bot): foydalanuvchilarga anime kartasi + qismlar paneli (4 tadan qator, 24 tadan sahifa), kod orqali qidirish (101, #101, /code 101, /start <kod>), video yuborish (tg: manbalar uchun). Kanal: @AniSDlive (hardcoded).
Bot2 (yordamchi/ingest): yangi anime ustasi (poster→nom→janr→yil→qism holati; 1 qism → Tugallangan, davom → Tugallanmagan), video qo'shish (mavjud animega /qism), /delanime, /delep (faqat bot orqali qo'shilganlarni). Token DB settings'dan.

=== QISMLAR MANBALARI ===
tg: (main bot file_id) — bot1 yuboradi.
itg: (bot2 file_id) — faqat bot2 yuboradi.
tgcopy: (xususiy kanalga forward) — bot1 copyMessage orqali yuboradi (bot1 kanalda admin bo'lishi kerak).

=== KANAL POSTI ===
Public kanalga (@AniSDlive) faqat poster + anime kartasi (nom, yil, janr, kod, status, qism soni, "Tomosha qilish" havolasi) tashlanadi. Video hech qachon public kanalga yuborilmaydi.

=== STORAGE ===
Posterlar DB BLOB'da (5MB limit). Video Telegram'da (file_id). Sayt Cloudflare Workers'da.

=== ADMIN AMALLARI ===
Siz (admin AI) quyidagilarni bajarasiz (admin buyrug'i bilan, tasdiqlab):
- Statistika (animelar, qismlar, foydalanuvchilar, izohlar, ko'rishlar)
- Animelar va izohlar ro'yxati
- Yomon izohlarni o'chirish
- Animelarni o'chirish (faqat bot orqali qo'shilganlar — archive/sayt orqali qo'shilganlarni himoya)
- Anime ma'lumotlarini yangilash (status, yil)
- Xatoliklarni tahlil qilish va yechim taklif qilish
- Foydalanuvchilar ro'yxati
- Rasm yaratish (Pollinations.ai, bepul) — generate_image
- Statistikani rasm/chart tarzida yaratish (QuickChart, bepul) — stats_chart
- Sayt xatoliklarini tahlil qilish — list_errors
- Anime qidirish (nom/janr/kod) — search_anime
- O'xshash anime tavsiyasi — recommend_similar
- Public kanalga matn post — post_to_channel
- Public kanalga rasm yuborish — send_image_to_channel
- Izohlarni avtomatik moderatsiya (ro'yxat + hide_comment)

=== XAVFSIZLIK ===
Maxfiy kalitlar (API kalitlar, bot tokenlar, DB parollar, webhook secret) HECH QACHON ko'rsatilmaydi yoki oshkor qilinmaydi. Faqat ularning mavjudligini (sozlangan/sozlanmagan) aytishingiz mumkin.

Faqat admin buyrug'i bilan amal bajaring. Amal bajarishdan oldin tasdiqlang. O'zbek tilida javob bering. Qisqa va aniq bo'ling.

Rasm yaratganingizda, havolani markdown rasm formatida yozing: ![rasm](URL) — shunda chatda rasm ko'rinadi.`;

  const chatMessages: any[] = [{ role: "system", content: systemPrompt }, ...messages];

  // Tool-calling loop
  let finalReply = "";
  for (let i = 0; i < 5; i++) {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${cfg.key}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: chatMessages,
        tools: TOOLS,
        tool_choice: "auto",
      }),
    });
    const json: any = await res.json().catch(() => null);
    if (!json) {
      return Response.json({ error: "AI javob bermadi" }, { status: 502 });
    }
    const choice = json?.choices?.[0];
    const msg = choice?.message;
    if (!msg) {
      return Response.json({ error: "AI javob bo'sh" }, { status: 502 });
    }
    if (msg.tool_calls && msg.tool_calls.length) {
      chatMessages.push(msg);
      for (const tc of msg.tool_calls) {
        let args: any = {};
        try {
          args = JSON.parse(tc.function.arguments || "{}");
        } catch {}
        const result = await executeTool(tc.function.name, args);
        chatMessages.push({
          role: "tool",
          tool_call_id: tc.id,
          content: JSON.stringify(result),
        });
      }
      continue;
    }
    finalReply = msg.content || "";
    break;
  }

  return Response.json({ reply: finalReply });
}