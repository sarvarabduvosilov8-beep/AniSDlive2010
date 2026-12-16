import { one, q, run } from "./db";
import { siteOrigin } from "./site";
import { getAiMemory, saveAiMemory, getAiFacts, setAiFact, clearAiMemory } from "./bot-watch";
import { createAnimeFromText } from "./bot-watch";

type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

const TOOLS = [
  {
    type: "function",
    function: {
      name: "get_stats",
      description: "Sayt statistikasini qaytaradi: animelar, qismlar, foydalanuvchilar, izohlar soni.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "search_anime",
      description: "Anime qidirish (nom yoki kod bo'yicha).",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "Nom yoki kod" } },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_anime",
      description: "Animeni va uning qismlarini o'chiradi (kod yoki slug bo'yicha).",
      parameters: {
        type: "object",
        properties: { key: { type: "string", description: "Anime kodi yoki slug" } },
        required: ["key"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_episode",
      description: "Anime qismini o'chiradi.",
      parameters: {
        type: "object",
        properties: {
          key: { type: "string", description: "Anime kodi" },
          number: { type: "number", description: "Qism raqami" },
        },
        required: ["key", "number"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_anime",
      description: "Yangi anime yaratadi.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string" },
          code: { type: "string" },
          genres: { type: "array", items: { type: "string" } },
          year: { type: "number" },
          status: { type: "string", enum: ["ongoing", "completed", "upcoming"] },
          description: { type: "string" },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "post_anime_to_channel",
      description: "Animeni (poster bilan) kanalga yuboradi.",
      parameters: {
        type: "object",
        properties: { key: { type: "string", description: "Anime kodi" } },
        required: ["key"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "pending_imports_count",
      description: "Kanalda pending (import qilinmagan) postlar soni.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "import_channel",
      description: "Kanal postlarini target animega import qiladi (qism oralig'i ixtiyoriy).",
      parameters: {
        type: "object",
        properties: {
          key: { type: "string", description: "Anime kodi yoki nom" },
          from: { type: "number" },
          to: { type: "number" },
        },
        required: ["key"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "reset_imports",
      description: "Import qilingan postlarni pending holatiga qaytaradi.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "clear_memory",
      description: "AI xotirasini tozalaydi.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
];

async function executeTool(name: string, args: any, chatId: string | number): Promise<string> {
  try {
    switch (name) {
      case "get_stats": {
        const { getStats } = await import("./queries");
        const s: any = await getStats();
        return JSON.stringify({ anime: s.anime, episodes: s.episodes, users: s.users, comments: s.comments, views: s.views });
      }
      case "search_anime": {
        const rows = await q<any>(
          "SELECT id, code, title, year, status FROM anime WHERE code = ? OR title LIKE ? ORDER BY created_at DESC LIMIT 10",
          [String(args.query), `%${args.query}%`]
        );
        return JSON.stringify(rows.map((r) => ({ id: r.id, code: r.code, title: r.title, year: r.year, status: r.status })));
      }
      case "delete_anime": {
        const anime = await one<any>("SELECT id, title FROM anime WHERE code = ? OR slug = ?", [String(args.key), String(args.key)]);
        if (!anime) return JSON.stringify({ ok: false, error: "topilmadi" });
        await run("DELETE FROM episodes WHERE anime_id = ?", [anime.id]);
        await run("DELETE FROM anime_genres WHERE anime_id = ?", [anime.id]);
        await run("DELETE FROM anime WHERE id = ?", [anime.id]);
        const { clearCache } = await import("./cache");
        try { clearCache(); } catch {}
        return JSON.stringify({ ok: true, title: anime.title });
      }
      case "delete_episode": {
        const anime = await one<any>("SELECT id, title FROM anime WHERE code = ? OR slug = ?", [String(args.key), String(args.key)]);
        if (!anime) return JSON.stringify({ ok: false, error: "anime topilmadi" });
        const ep = await one<any>("SELECT id FROM episodes WHERE anime_id = ? AND number = ?", [anime.id, Number(args.number)]);
        if (!ep) return JSON.stringify({ ok: false, error: "qism topilmadi" });
        await run("DELETE FROM episodes WHERE anime_id = ? AND number = ?", [anime.id, Number(args.number)]);
        const { clearCache } = await import("./cache");
        try { clearCache("eps:"); } catch {}
        return JSON.stringify({ ok: true, title: anime.title, number: args.number });
      }
      case "create_anime": {
        const anime = await createAnimeFromText({
          title: String(args.title),
          code: args.code ? String(args.code) : undefined,
          genres: Array.isArray(args.genres) ? args.genres.map(String) : [],
          year: args.year ? Number(args.year) : undefined,
          status: args.status || "ongoing",
          description: args.description ? String(args.description) : undefined,
        });
        return JSON.stringify({ ok: true, id: anime?.id, code: anime?.code, title: anime?.title });
      }
      case "post_anime_to_channel": {
        const anime = await one<any>("SELECT id, slug, title, title_en, description_uz, description_en, year, format, studio, poster_id, code FROM anime WHERE code = ? OR slug = ?", [String(args.key), String(args.key)]);
        if (!anime) return JSON.stringify({ ok: false, error: "topilmadi" });
        const genreRows = await q<{ name_uz: string }>("SELECT g.name_uz FROM anime_genres ag JOIN genres g ON g.id = ag.genre_id WHERE ag.anime_id = ?", [anime.id]);
        const { postAnimeToChannel } = await import("./telegram");
        const res: any = await postAnimeToChannel({
          title: anime.title,
          title_en: anime.title_en,
          year: anime.year,
          format: anime.format,
          studio: anime.studio,
          description: anime.description_uz || anime.description_en,
          code: anime.code,
          slug: anime.slug,
          poster_id: anime.poster_id,
          genres: genreRows.map((g) => g.name_uz),
        });
        return JSON.stringify({ ok: Boolean(res?.ok), error: res?.error });
      }
      case "pending_imports_count": {
        const { one: o } = await import("./db");
        const chId = await (await import("./bot-watch")).importChannelId();
        const cnt = await o<{ n: number }>(
          chId ? "SELECT COUNT(*) AS n FROM channel_episodes WHERE status='pending' AND channel_id=?" : "SELECT COUNT(*) AS n FROM channel_episodes WHERE status='pending'",
          chId ? [chId] : []
        );
        return JSON.stringify({ pending: Number(cnt?.n || 0) });
      }
      case "import_channel": {
        const anime = await one<any>("SELECT id, title FROM anime WHERE code = ? OR slug = ? OR title LIKE ?", [String(args.key), String(args.key), `%${args.key}%`]);
        if (!anime) return JSON.stringify({ ok: false, error: "anime topilmadi" });
        const { importChannelEpisodes } = await import("./bot-watch");
        const token = process.env.TELEGRAM_BOT_TOKEN || "";
        const res = await importChannelEpisodes({
          targetAnimeId: Number(anime.id),
          targetTitle: String(anime.title),
          token,
          chatId,
          rangeFrom: args.from ? Number(args.from) : undefined,
          rangeTo: args.to ? Number(args.to) : undefined,
        });
        return JSON.stringify({ ok: true, imported: res.imported, skipped: res.skipped, total: res.total });
      }
      case "reset_imports": {
        const { importChannelId } = await import("./bot-watch");
        const chId = await importChannelId();
        if (chId) {
          await run("UPDATE channel_episodes SET status='pending', imported_anime_id=NULL, imported_episode=NULL WHERE channel_id=? AND status='imported'", [chId]);
        } else {
          await run("UPDATE channel_episodes SET status='pending', imported_anime_id=NULL, imported_episode=NULL WHERE status='imported'");
        }
        return JSON.stringify({ ok: true });
      }
      case "clear_memory": {
        await clearAiMemory(chatId);
        return JSON.stringify({ ok: true });
      }
      default:
        return JSON.stringify({ ok: false, error: "noma'lum tool" });
    }
  } catch (e) {
    return JSON.stringify({ ok: false, error: String(e) });
  }
}

async function aiConfig(): Promise<{ key: string; model: string; baseUrl: string }> {
  try {
    const { one } = await import("./db");
    const gKey = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'gemini_api_key'");
    const gModel = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'gemini_model'");
    const gUrl = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'gemini_base_url'");
    if (gKey?.value) {
      return {
        key: gKey.value,
        model: gModel?.value || process.env.GEMINI_MODEL || "gemini-2.0-flash",
        baseUrl: (gUrl?.value || process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai").replace(/\/$/, ""),
      };
    }
    const keyRow = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_api_key'");
    const modelRow = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_model'");
    const urlRow = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_base_url'");
    return {
      key: keyRow?.value || process.env.OPENAI_API_KEY || process.env.FREEBUFF_API_KEY || "",
      model: modelRow?.value || process.env.AI_MODEL || "openai/gpt-oss-120b",
      baseUrl: (urlRow?.value || process.env.AI_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, ""),
    };
  } catch {
    return { key: "", model: "openai/gpt-oss-120b", baseUrl: "https://api.groq.com/openai/v1" };
  }
}

export async function runAiAgent(chatId: string | number, text: string, origin: string): Promise<string> {
  const cfg = await aiConfig();
  if (!cfg.key) {
    return "AI kalit sozlanmagan. /admin/settings da Gemini yoki Groq kalitini kiriting. Buyruqlar: /help";
  }
  const memory = await getAiMemory(chatId, 16);
  const facts = await getAiFacts(chatId);
  const factLines = Object.entries(facts).map(([k, v]) => `- ${k}: ${v}`).join("\n");

  const system = [
    "Siz AniSDlive saytining to'liq AI agentisiz. Siz saytni boshqarishingiz mumkin: anime qo'shish, o'chirish, qism o'chirish, kanalga post, statistika, kanal import, xotira.",
    "Foydalanuvchi tabiiy tilda buyruq beradi. Kerakli amalni bajarish uchun tools (funksiyalar) dan foydalaning. Amal bajarilgach natijani qisqacha xabar qiling.",
    "Agar foydalanuvchi eslab qolish kerak bo'lgan ma'lumot bersa, REMEMBER: kalit = qiymat formatida javob oxirida yozing.",
    "O'zbek tilida, qisqa va do'stona javob bering.",
    factLines ? `\nXotiradagi faktlar:\n${factLines}` : "",
  ].join("\n");

  const messages: any[] = [
    { role: "system", content: system },
    ...memory.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: String(text) },
  ];

  let finalReply = "";
  for (let round = 0; round < 4; round++) {
    try {
      const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}` },
        body: JSON.stringify({
          model: cfg.model,
          messages,
          tools: TOOLS,
          tool_choice: "auto",
          temperature: 0.3,
        }),
      });
      const json: any = await res.json().catch(() => null);
      const choice = json?.choices?.[0]?.message;
      if (!choice) {
        finalReply = "AI javob bermadi. Qayta urinib ko'ring.";
        break;
      }
      const toolCalls: ToolCall[] = Array.isArray(choice.tool_calls) ? choice.tool_calls : [];
      if (toolCalls.length) {
        messages.push({ role: "assistant", content: choice.content || null, tool_calls: toolCalls });
        for (const tc of toolCalls) {
          let args: any = {};
          try { args = JSON.parse(tc.function.arguments || "{}"); } catch {}
          const result = await executeTool(tc.function.name, args, chatId);
          messages.push({ role: "tool", tool_call_id: tc.id, content: result });
        }
        continue;
      }
      finalReply = String(choice.content || "").trim();
      break;
    } catch (e) {
      console.error("[ai-agent] round failed", String(e));
      finalReply = "AI javob bermadi. Qayta urinib ko'ring.";
      break;
    }
  }
  if (!finalReply) finalReply = "Tayyor.";

  // REMEMBER parsing
  const remMatch = finalReply.match(/REMEMBER:\s*(.+?)\s*=\s*(.+)/i);
  if (remMatch) {
    await setAiFact(chatId, remMatch[1].trim(), remMatch[2].trim());
    finalReply = finalReply.replace(/REMEMBER:.*$/im, "").trim();
  }
  await saveAiMemory(chatId, "user", String(text));
  await saveAiMemory(chatId, "assistant", finalReply);
  return finalReply;
}
