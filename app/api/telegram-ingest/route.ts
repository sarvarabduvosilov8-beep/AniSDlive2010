import { getSetting, one, run, setSetting } from "@/lib/db";
import {
  clearEpisodeTarget,
  confirmEpisodeTarget,
  INGEST_COMMANDS_VERSION,
  ingestBotToken,
  ingestHelpText,
  ingestKeyboard,
  ingestVideo,
  isBotAdmin,
  registerIngestCommands,
  sendAnimeCard,
  sendEpisode,
  sendEpisodeTargetMenu,
  tg,
} from "@/lib/bot-watch";
import {
  clearWizard,
  getWizard,
  handleWizardCallback,
  handleWizardPhoto,
  handleWizardText,
  startNewAnime,
} from "@/lib/ingest-wizard";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

const PANEL_LABELS = ["📥 Qism qo'shish", "📋 Buyruqlar", "🆔 Chat ID", "➕ Yangi anime"];

/**
 * Alohida (ingest/yordamchi) bot uchun webhook.
 * Admin video yuboradi → video xususiy kanalga forward qilinadi → main bot
 * poster bilan qism postini kanalga chiqaradi.
 */
export async function POST(request: Request) {
  const [secret, token] = await Promise.all([
    getSetting("ingest_webhook_secret"),
    ingestBotToken(),
  ]);

  if (secret) {
    const header = request.headers.get("x-telegram-bot-api-secret-token");
    if (header !== secret) return new Response("forbidden", { status: 403 });
  }
  if (!token) return Response.json({ ok: true });

  const update = await request.json().catch(() => null);

  /* ------------------------- callback tugmalari ------------------------- */

  if (update?.callback_query) {
    const cq = update.callback_query;
    const data: string = cq.data || "";
    const chatId = cq.message?.chat?.id;

    // Yangi anime ustasi tugmalari
    if (data.startsWith("na:")) {
      await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });
      await handleWizardCallback(chatId, data, token);
      return Response.json({ ok: true });
    }

    // Mavjud animega qism qo'shish: animeni tugma bilan tanlash
    if (data.startsWith("ea:")) {
      if (!(await isBotAdmin(cq.from))) {
        await tg(token, "answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "Faqat admin uchun",
        });
        return Response.json({ ok: true });
      }
      await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });
      await confirmEpisodeTarget(chatId, Number(data.slice(3)), token);
    } else if (data.startsWith("ep:")) {
      // Qismni bot orqali yuborish
      await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });
      const [, id, num] = data.split(":");
      await sendEpisode(cq.from?.id ?? chatId, Number(id), Number(num), token);
    } else if (data.startsWith("w:")) {
      await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });
      await sendAnimeCard(cq.from?.id ?? chatId, data.slice(2), token);
    } else if (data.startsWith("wp:")) {
      // Qismlar panelining sahifasi: wp:<animeId>:<sahifa>
      const [, id, page] = data.split(":");
      await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });
      await sendAnimeCard(cq.from?.id ?? chatId, id, token, Number(page) || 1);
    } else {
      await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });
    }
    return Response.json({ ok: true });
  }

  const msg = update?.message || update?.edited_message;
  if (!msg) return Response.json({ ok: true });

  const chatId = msg.chat.id;
  const from = msg.from || {};
  const text: string = msg.text || "";

  try {
    const origin = await siteOrigin();

    // Yangi anime ustasi: poster rasmi
    if (msg.photo) {
      if (await handleWizardPhoto(chatId, msg, token)) return Response.json({ ok: true });
    }

    // Kanal/chat ID sini aniqlash: /id yoki kanaldan forward qilingan xabar
    const forwarded = msg.forward_from_chat || msg.forward_origin?.chat;
    if (text.trim() === "/id" || forwarded || text.trim() === "🆔 Chat ID") {
      const lines = [`🆔 Bu chat ID: <code>${chatId}</code>`];
      if (forwarded) {
        lines.push(
          `📢 Forward qilingan chat: <b>${forwarded.title || forwarded.username || "kanal"}</b>`,
          `ID: <code>${forwarded.id}</code>`
        );
      }
      lines.push("", "Kanal ID sini /admin/settings → «Xususiy kanal ID» maydoniga yozing.");
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: lines.join("\n"),
        parse_mode: "HTML",
      });
      if (!msg.video && !msg.document) return Response.json({ ok: true });
    }

    if (text.trim() === "/cancel") {
      await clearEpisodeTarget(chatId);
      await clearWizard(chatId);
      await tg(token, "sendMessage", { chat_id: chatId, text: "✅ Bekor qilindi." });
      return Response.json({ ok: true });
    }

    // «Tomosha qilish» havolasi: /start ep_<animeId>_<qism>
    const startPayload = (text.trim().match(/^\/start(?:@\w+)?\s+(\S+)/i) || [])[1] || "";
    if (startPayload.startsWith("ep_")) {
      const [, id, num] = startPayload.split("_");
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: "⏳ Video yuborilmoqda…",
      });
      await sendEpisode(chatId, Number(id), Number(num), token);
      return Response.json({ ok: true });
    }

    // Yangi anime qo'shish: /yangi yoki panel tugmasi
    if (
      /^\/(yangi|addanime|add|newanime)(@\w+)?$/i.test(text.trim()) ||
      text.trim() === "➕ Yangi anime"
    ) {
      if (!(await isBotAdmin(from))) {
        await tg(token, "sendMessage", {
          chat_id: chatId,
          text: "❌ Anime qo'shish uchun saytda admin bo'lishingiz kerak.",
        });
        return Response.json({ ok: true });
      }
      await startNewAnime(chatId, token);
      return Response.json({ ok: true });
    }

    // Usta qadamlariga matn javobi (panel tugmalaridan tashqari)
    if (
      !text.startsWith("/") &&
      !PANEL_LABELS.includes(text.trim()) &&
      (await getWizard(chatId))
    ) {
      if (await handleWizardText(chatId, text, token)) return Response.json({ ok: true });
    }

    // Buyruqlar paneli: /start, /help, /panel + panel tugmalari
    const isHelp =
      /^\/(start|help|panel|menu)(@\w+)?$/i.test(text.trim()) ||
      text.trim() === "📋 Buyruqlar";
    if (isHelp) {
      // Buyruqlar ro'yxatini Telegram menyusiga versiya bo'yicha yozamiz
      if ((await getSetting("ingest_commands_version")) !== INGEST_COMMANDS_VERSION) {
        const reg = await registerIngestCommands(token);
        if (reg.result) await setSetting("ingest_commands_version", INGEST_COMMANDS_VERSION);
      }
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: ingestHelpText(origin),
        parse_mode: "HTML",
        reply_markup: ingestKeyboard(),
      });
      return Response.json({ ok: true });
    }

    // Anime kodi: /code 101 yoki shunchaki kod yuborish → karta + qismlar paneli
    const codeCmd = text.trim().match(/^\/code(@\w+)?\s*(.*)$/i);
    const key = (codeCmd ? codeCmd[2] : text.trim()).replace(/^#/, "").trim();
    if (
      key &&
      (codeCmd || (!key.startsWith("/") && !PANEL_LABELS.includes(text.trim()))) &&
      /^[a-z0-9][a-z0-9-]{0,40}$/i.test(key)
    ) {
      const found = await one<any>("SELECT id, code FROM anime WHERE code = ? OR slug = ? LIMIT 1", [
        key,
        key,
      ]);
      if (found) {
        await sendAnimeCard(chatId, key, token);
        return Response.json({ ok: true });
      }
      if (codeCmd) {
        await tg(token, "sendMessage", {
          chat_id: chatId,
          text: `❌ <code>${key}</code> kodli anime topilmadi.\n\nAnime kodini kanaldagi post yoki saytdagi kartadan ko'rish mumkin.`,
          parse_mode: "HTML",
        });
        return Response.json({ ok: true });
      }
    }

    if (/^\/(qism|ep|episode)(@\w+)?$/i.test(text.trim()) || text.trim() === "📥 Qism qo'shish") {
      if (!(await isBotAdmin(from))) {
        await tg(token, "sendMessage", {
          chat_id: chatId,
          text: "❌ Qism qo'shish uchun saytda admin bo'lishingiz kerak.",
        });
        return Response.json({ ok: true });
      }
      await sendEpisodeTargetMenu(chatId, token);
      return Response.json({ ok: true });
    }

    // Anime o'chirish (admin)
    const delAnimeCmd = text.trim().match(/^\/delanime(@\w+)?\s*(\S+)/i);
    if (delAnimeCmd) {
      if (!(await isBotAdmin(from))) {
        await tg(token, "sendMessage", { chat_id: chatId, text: "❌ Faqat admin uchun." });
        return Response.json({ ok: true });
      }
      const key = delAnimeCmd[2].replace(/^#/, "").trim();
      const anime = await one<any>("SELECT id, title FROM anime WHERE code = ? OR slug = ? LIMIT 1", [key, key]);
      if (!anime) {
        await tg(token, "sendMessage", { chat_id: chatId, text: `❌ «${key}» topilmadi.` });
        return Response.json({ ok: true });
      }
      // Faqat bot orqali qo'shilgan animelarni o'chirish (archive.org/sayt orqali qo'shilganlarni himoya)
      const nonBot = await one<any>(
        "SELECT id FROM episodes WHERE anime_id = ? AND source NOT LIKE 'tg%' AND source NOT LIKE 'itg:%' LIMIT 1",
        [anime.id]
      );
      const epCount = await one<{ n: number }>("SELECT COUNT(*) AS n FROM episodes WHERE anime_id = ?", [anime.id]);
      if (Number(epCount?.n || 0) > 0 && nonBot) {
        await tg(token, "sendMessage", {
          chat_id: chatId,
          text: `⚠️ «${anime.title}» sayt/archive orqali qo'shilgan — bot orqali o'chirib bo'lmaydi. Sayt admin panelidan o'chiring.`,
        });
        return Response.json({ ok: true });
      }
      await run("DELETE FROM episodes WHERE anime_id = ?", [anime.id]);
      await run("DELETE FROM anime_genres WHERE anime_id = ?", [anime.id]);
      await run("DELETE FROM anime WHERE id = ?", [anime.id]);
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: `🗑 ${anime.title} va uning qismlari o'chirildi.`,
      });
      return Response.json({ ok: true });
    }

    // Qism o'chirish (admin)
    const delEpCmd = text.trim().match(/^\/delep(@\w+)?\s*(\S+)\s+(\d+)/i);
    if (delEpCmd) {
      if (!(await isBotAdmin(from))) {
        await tg(token, "sendMessage", { chat_id: chatId, text: "❌ Faqat admin uchun." });
        return Response.json({ ok: true });
      }
      const key = delEpCmd[2].replace(/^#/, "").trim();
      const num = Number(delEpCmd[3]);
      const anime = await one<any>("SELECT id, title FROM anime WHERE code = ? OR slug = ? LIMIT 1", [key, key]);
      if (!anime) {
        await tg(token, "sendMessage", { chat_id: chatId, text: `❌ «${key}» topilmadi.` });
        return Response.json({ ok: true });
      }
      const ep = await one<any>("SELECT source FROM episodes WHERE anime_id = ? AND number = ?", [anime.id, num]);
      if (!ep) {
        await tg(token, "sendMessage", { chat_id: chatId, text: `❌ ${num}-qism topilmadi.` });
        return Response.json({ ok: true });
      }
      if (!(String(ep.source || "").startsWith("tg") || String(ep.source || "").startsWith("itg:"))) {
        await tg(token, "sendMessage", {
          chat_id: chatId,
          text: `⚠️ ${num}-qism sayt/archive orqali qo'shilgan — bot orqali o'chirib bo'lmaydi.`,
        });
        return Response.json({ ok: true });
      }
      await run("DELETE FROM episodes WHERE anime_id = ? AND number = ?", [anime.id, num]);
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: `🗑 ${anime.title} — ${num}-qism o'chirildi.`,
      });
      return Response.json({ ok: true });
    }

    if (msg.video || msg.document) {
      if (!(await isBotAdmin(from))) {
        await tg(token, "sendMessage", {
          chat_id: chatId,
          text: "❌ Video qo'shish uchun saytda admin bo'lishingiz kerak. Saytga Telegram orqali kirib, akkauntni ulang.",
        });
        return Response.json({ ok: true });
      }
      const res = await ingestVideo(msg, "ingest", token);
      if (!res.ok) {
        await tg(token, "sendMessage", {
          chat_id: chatId,
          text: `⚠️ Saqlanmadi: ${res.error || "noma'lum xato"}`,
        });
      }
    }
  } catch (err) {
    console.error("[telegram-ingest] failed", err);
  }

  return Response.json({ ok: true });
}

export async function GET() {
  return Response.json({ ok: true, service: "AniSDlive ingest bot webhook" });
}
