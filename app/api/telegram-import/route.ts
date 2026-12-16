import { getSetting, one, q, run, setSetting } from "@/lib/db";
import {
  aiParseImportIntent,
  clearAiMemory,
  importBotToken,
  importChannelId,
  importChannelEpisodes,
  sendEpisode,
  storeChannelEpisode,
  tg,
} from "@/lib/bot-watch";
import { runAiAgent } from "@/lib/ai-agent";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const [secret, token] = await Promise.all([
    getSetting("import_webhook_secret"),
    importBotToken(),
  ]);

  if (secret) {
    const header = request.headers.get("x-telegram-bot-api-secret-token");
    if (header !== secret) return new Response("forbidden", { status: 403 });
  }
  if (!token) return Response.json({ ok: true });

  const update = await request.json().catch(() => null);
  if (!update) return Response.json({ ok: true });

  try {
    const origin = await siteOrigin();
    const chatId =
      update?.message?.chat?.id ||
      update?.edited_message?.chat?.id ||
      update?.callback_query?.message?.chat?.id ||
      update?.channel_post?.chat?.id;

    // ---- callback tugmalari ----
    if (update?.callback_query) {
      const cq = update.callback_query;
      await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });
      return Response.json({ ok: true });
    }

    const msg = update?.message || update?.edited_message || update?.channel_post;
    if (!msg) return Response.json({ ok: true });

    const from = msg.from || {};
    const text: string = msg.text || msg.caption || "";

    // Admin tekshiruvi (buyruqlar uchun)
    const isAdmin = await (async () => {
      const u = await one<any>("SELECT role FROM users WHERE tg_id = ?", [String(from?.id || "")]);
      return Boolean(u && u.role === "admin");
    })();

    // Kanal post (storage kanal) — avtomatik saqlash
    const isChannelPost = Boolean(update?.channel_post);
    if (isChannelPost) {
      const video = msg?.video || (msg?.document && /^video\//i.test(msg.document.mime_type || "") ? msg.document : null);
      const chId = String(msg.chat?.id);
      if (video) {
        await storeChannelEpisode(chId, Number(msg.message_id), video.file_id, msg.caption || "");
      } else if (msg.text || msg.caption) {
        // Matn post — anime nomi markeri (dashes bilan tugashi mumkin)
        try {
          const { run } = await import("@/lib/db");
          await run(
            "INSERT OR IGNORE INTO channel_episodes (channel_id, message_id, file_id, caption, status, created_at) VALUES (?, ?, NULL, ?, 'marker', ?)",
            [chId, Number(msg.message_id), String(msg.text || msg.caption || ""), Date.now()]
          );
        } catch {}
      }
      return Response.json({ ok: true });
    }

    // Forward qilingan xabar — saqlash
    const forwarded = msg.forward_from_chat || msg.forward_origin?.chat;
    if (forwarded && (msg.video || msg.document)) {
      const video = msg.video || msg.document;
      const chId = String(forwarded.id);
      const origMsgId = Number(
        msg.forward_origin?.message_id || msg.forward_from_message_id || msg.message_id
      );
      await storeChannelEpisode(chId, origMsgId, video.file_id, msg.caption || "");
      await tg(token, "sendMessage", {
        chat_id: msg.chat.id,
        text: `✅ Kanal posti saqlandi (channel ${chId}, msg ${origMsgId}).`,
      });
      return Response.json({ ok: true });
    }
    // Forward qilingan matn post — anime nomi markeri
    if (forwarded && (msg.text || msg.caption) && !(msg.video || msg.document)) {
      const chId = String(forwarded.id);
      const origMsgId = Number(msg.forward_origin?.message_id || msg.forward_from_message_id || msg.message_id);
      try {
        const { run } = await import("@/lib/db");
        await run(
          "INSERT OR IGNORE INTO channel_episodes (channel_id, message_id, file_id, caption, status, created_at) VALUES (?, ?, NULL, ?, 'marker', ?)",
          [chId, origMsgId, String(msg.text || msg.caption || ""), Date.now()]
        );
        await tg(token, "sendMessage", { chat_id: msg.chat.id, text: `✅ Marker saqlandi (channel ${chId}, msg ${origMsgId}).` });
      } catch {}
      return Response.json({ ok: true });
    }

    // /start ep_<animeId>_<qism> — saytdan ochilgan videoni yuborish
    const startMatch = text.trim().match(/^\/start(?:@\w+)?\s*(.*)$/i);
    if (startMatch) {
      const payload = (startMatch[1] || "").trim();
      if (payload.startsWith("ep_")) {
        const [, rawId, rawNum] = payload.split("_");
        const animeId = Number(rawId);
        const number = Number(rawNum);
        if (animeId > 0 && number > 0) {
          await sendEpisode(chatId, animeId, number, token);
          return Response.json({ ok: true });
        }
      }
    }

    // /id
    if (text.trim() === "/id" || text.trim() === "🆔 Chat ID") {
      const lines = [`🆔 Bu chat ID: <code>${chatId}</code>`];
      if (forwarded) {
        lines.push(`📢 Forward qilingan chat: <b>${forwarded.title || forwarded.username || "kanal"}</b>`, `ID: <code>${forwarded.id}</code>`);
      }
      await tg(token, "sendMessage", { chat_id: chatId, text: lines.join("\n"), parse_mode: "HTML" });
      return Response.json({ ok: true });
    }

    if (text.trim() === "/cancel") {
      await tg(token, "sendMessage", { chat_id: chatId, text: "✅ Bekor qilindi." });
      return Response.json({ ok: true });
    }

    if (text.trim() === "/clearmemory" || text.trim() === "/xotirani tozala") {
      await clearAiMemory(chatId);
      await tg(token, "sendMessage", { chat_id: chatId, text: "🧠 AI xotirasi tozalandi." });
      return Response.json({ ok: true });
    }

    // /help
    if (/^\/(start|help|panel|menu)(@\w+)?$/i.test(text.trim())) {
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: [
          "🤖 <b>Import bot — kanaldan anime qo'shish</b>",
          "",
          "Buyruqlar:",
          "/importkanal <kod yoki nom> [4-48] — kanal postlarini shu animega import qilish",
          "Yoki oddiy matn: \"kanaldagi 4-48 qismlarni Naruto ga qosh\" — AI o'zi tahlil qiladi",
          "/kanalstatus — pending postlar soni",
          "/kanalreset — imported postlarni pending holatiga qaytarish",
          "/kanallist — pending postlar ro'yxati",
          "/id — chat/kanal ID",
          "/cancel — bekor qilish",
          "",
          "Ishlatish:",
          "1) Storage kanalga video postlang (caption: anime nomi + qism).",
          "2) Bot storage kanalida admin bo'lishi kerak (avtomatik saqlanadi).",
          "3) Yoki postlarni botga forward qiling.",
          "4) /importkanal 101 (yoki nom) — mos qismlar 0-100% progress bilan qo'shiladi.",
          "Qo'shilgan qismlar bot1 da ko'rinadi.",
        ].join("\n"),
        parse_mode: "HTML",
      });
      return Response.json({ ok: true });
    }

    // /kanalstatus
    if (/^\/kanalstatus(@\w+)?$/i.test(text.trim())) {
      if (!isAdmin) {
        await tg(token, "sendMessage", { chat_id: chatId, text: "❌ Faqat admin uchun." });
        return Response.json({ ok: true });
      }
      const chId = await importChannelId();
      const cnt = await one<{ n: number }>(
        chId
          ? "SELECT COUNT(*) AS n FROM channel_episodes WHERE status='pending' AND channel_id=?"
          : "SELECT COUNT(*) AS n FROM channel_episodes WHERE status='pending'",
        chId ? [chId] : []
      );
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: `📊 Pending postlar: ${Number(cnt?.n || 0)} ta${chId ? ` (kanal ${chId})` : ""}.`,
      });
      return Response.json({ ok: true });
    }

    // /kanallist
    if (/^\/kanallist(@\w+)?$/i.test(text.trim())) {
      if (!isAdmin) {
        await tg(token, "sendMessage", { chat_id: chatId, text: "❌ Faqat admin uchun." });
        return Response.json({ ok: true });
      }
      const chId = await importChannelId();
      const rows = await (async () => {
        const { q } = await import("@/lib/db");
        return q<any>(
          chId
            ? "SELECT id, channel_id, message_id, caption FROM channel_episodes WHERE status='pending' AND channel_id=? ORDER BY created_at DESC LIMIT 20"
            : "SELECT id, channel_id, message_id, caption FROM channel_episodes WHERE status='pending' ORDER BY created_at DESC LIMIT 20",
          chId ? [chId] : []
        );
      })();
      if (!rows.length) {
        await tg(token, "sendMessage", { chat_id: chatId, text: "Pending postlar yo'q." });
        return Response.json({ ok: true });
      }
      const lines = rows.map((r: any) => `• ${String(r.caption || "").slice(0, 60)} (ch ${r.channel_id} msg ${r.message_id})`);
      await tg(token, "sendMessage", { chat_id: chatId, text: `📋 Pending (${rows.length}):\n${lines.join("\n")}` });
      return Response.json({ ok: true });
    }

    // /importkanal <kod yoki nom>
    const importCmd = text.trim().match(/^\/importkanal(@\w+)?\s*(.*)$/i);
    if (importCmd) {
      if (!isAdmin) {
        await tg(token, "sendMessage", { chat_id: chatId, text: "❌ Faqat admin uchun." });
        return Response.json({ ok: true });
      }
      const arg = (importCmd[2] || "").trim();
      if (!arg) {
        await tg(token, "sendMessage", { chat_id: chatId, text: "Foydalanish: /importkanal 101 [4-48] yoki /importkanal Naruto 4 48" });
        return Response.json({ ok: true });
      }
      // Qism oralig'ini ajratamiz (ixtiyoriy): "4-48" yoki "4 48"
      let rangeFrom: number | undefined;
      let rangeTo: number | undefined;
      let animeArg = arg;
      const rangeMatch = arg.match(/(\d+)\s*[-–—]\s*(\d+)\s*$/);
      if (rangeMatch) {
        rangeFrom = Number(rangeMatch[1]);
        rangeTo = Number(rangeMatch[2]);
        animeArg = arg.slice(0, rangeMatch.index).trim();
      } else {
        const parts = arg.split(/\s+/);
        if (parts.length >= 3 && /^\d+$/.test(parts[parts.length - 2]) && /^\d+$/.test(parts[parts.length - 1])) {
          rangeFrom = Number(parts[parts.length - 2]);
          rangeTo = Number(parts[parts.length - 1]);
          animeArg = parts.slice(0, -2).join(" ");
        }
      }
      if (!animeArg) animeArg = arg;
      // Anime topish
      const anime = await one<any>(
        "SELECT id, title FROM anime WHERE code = ? OR slug = ? OR title LIKE ? ORDER BY id DESC LIMIT 1",
        [animeArg, animeArg, `%${animeArg}%`]
      );
      if (!anime) {
        await tg(token, "sendMessage", { chat_id: chatId, text: `❌ «${animeArg}» anime topilmadi.` });
        return Response.json({ ok: true });
      }
      const rangeNote = rangeFrom && rangeTo ? ` (qismlar ${rangeFrom}-${rangeTo})` : "";
      await tg(token, "sendMessage", { chat_id: chatId, text: `⏳ ${anime.title}${rangeNote} import boshlandi...` });
      await importChannelEpisodes({
        targetAnimeId: Number(anime.id),
        targetTitle: String(anime.title),
        token,
        chatId,
        rangeFrom,
        rangeTo,
      });
      return Response.json({ ok: true });
    }

    // /kanalreset — imported status'ni qayta pending qilish (qayta import uchun)
    if (/^\/kanalreset(@\w+)?$/i.test(text.trim())) {
      if (!isAdmin) {
        await tg(token, "sendMessage", { chat_id: chatId, text: "❌ Faqat admin uchun." });
        return Response.json({ ok: true });
      }
      const chId = await importChannelId();
      const { run } = await import("@/lib/db");
      if (chId) {
        await run("UPDATE channel_episodes SET status='pending', imported_anime_id=NULL, imported_episode=NULL WHERE channel_id=? AND status='imported'", [chId]);
      } else {
        await run("UPDATE channel_episodes SET status='pending', imported_anime_id=NULL, imported_episode=NULL WHERE status='imported'");
      }
      await tg(token, "sendMessage", { chat_id: chatId, text: "♻️ Imported postlar pending holatiga qaytarildi. Endi /importkanal bilan qayta import qiling." });
      return Response.json({ ok: true });
    }

    // Tabiiy til buyrug'i (admin): "kanaldagi 4-48 qismlarni Naruto ga qosh"
    if (
      isAdmin &&
      !text.trim().startsWith("/") &&
      !(msg?.video || msg?.document) &&
      text.trim().length > 0
    ) {
      const animeRows = await q<any>(
        "SELECT code, title FROM anime ORDER BY created_at DESC LIMIT 200"
      );
      const intent = await aiParseImportIntent(text, animeRows);
      const hasImportKeyword = /qosh|import|qism|kanal|yukla|qo['’]?sh/i.test(text);
      if (intent?.animeQuery && (hasImportKeyword || intent.from != null || intent.to != null)) {
        const anime = await one<any>(
          "SELECT id, title FROM anime WHERE code = ? OR slug = ? OR title LIKE ? ORDER BY id DESC LIMIT 1",
          [intent.animeQuery, intent.animeQuery, `%${intent.animeQuery}%`]
        );
        if (!anime) {
          // Import niyati emas yoki anime topilmadi — AI agent javobi
          try {
            const reply = await runAiAgent(chatId, text, origin);
            await tg(token, "sendMessage", { chat_id: chatId, text: reply });
          } catch {}
          return Response.json({ ok: true });
        }
        const rangeNote =
          intent.from && intent.to ? ` (qismlar ${intent.from}-${intent.to})` : "";
        await tg(token, "sendMessage", {
          chat_id: chatId,
          text: `⏳ ${anime.title}${rangeNote} import boshlandi...`,
        });
        await importChannelEpisodes({
          targetAnimeId: Number(anime.id),
          targetTitle: String(anime.title),
          token,
          chatId,
          rangeFrom: intent.from,
          rangeTo: intent.to,
        });
        return Response.json({ ok: true });
      }
      // Import niyati topilmasa — AI agent javobi (salom, savollar, xotira)
      try {
        const reply = await runAiAgent(chatId, text, origin);
        await tg(token, "sendMessage", { chat_id: chatId, text: reply });
      } catch {}
      return Response.json({ ok: true });
    }

    // Video yuborilgan (admin) — saqlash
    const video = msg?.video || (msg?.document && /^video\//i.test(msg.document.mime_type || "") ? msg.document : null);
    if (video) {
      if (!isAdmin) {
        await tg(token, "sendMessage", { chat_id: chatId, text: "❌ Video qo'shish uchun admin bo'lishingiz kerak." });
        return Response.json({ ok: true });
      }
      const chId = await importChannelId();
      const targetCh = chId || String(chatId);
      await storeChannelEpisode(targetCh, Number(msg.message_id), video.file_id, msg.caption || "");
      await tg(token, "sendMessage", { chat_id: chatId, text: "✅ Video saqlandi. Import uchun /importkanal <anime>." });
      return Response.json({ ok: true });
    }
  } catch (err) {
    console.error("[telegram-import] failed", err);
  }

  return Response.json({ ok: true });
}

export async function GET() {
  return Response.json({ ok: true, service: "AniSDlive import bot webhook" });
}
