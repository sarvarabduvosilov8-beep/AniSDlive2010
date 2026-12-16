import { one, run } from "@/lib/db";
import { mainToken } from "@/lib/bot-watch";

export const dynamic = "force-dynamic";

async function dilnuraToken(): Promise<string> {
  const r = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'dilnura_bot_token'");
  return r?.value || "";
}

async function aiConfig() {
  const key = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_api_key'");
  const model = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_model'");
  const url = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_base_url'");
  return {
    key: key?.value || "",
    model: model?.value || "openai/gpt-oss-120b",
    baseUrl: (url?.value || "https://api.groq.com/openai/v1").replace(/\/$/, ""),
  };
}

async function tg(token: string, method: string, payload: any) {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    return await res.json();
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

async function downloadFile(token: string, fileId: string): Promise<string | null> {
  const info: any = await tg(token, "getFile", { file_id: fileId });
  const path = info?.result?.file_path;
  if (!path) return null;
  return `https://api.telegram.org/file/bot${token}/${path}`;
}

const SYSTEM = `Sizning ismingiz Dilnura. Siz AniSDlive anime katalogining AI yordamchisisiz. Foydalanuvchilarga yordam berasiz: anime tavsiyasi, savollar, rasm yaratish, rasm tahlili. O'zbek tilida javob bering. Qisqa va do'stona bo'ling. Rasm yaratish so'ralsa, foydalanuvchiga Pollinations havolasini yuboring: https://image.pollinations.ai/prompt/<prompt>?width=512&height=512&nologo=true (prompt ingliz tilida).`;

const MENU = {
  inline_keyboard: [
    [{ text: "📊 Statistika", callback_data: "stats" }, { text: "🖼 Rasm yarat", callback_data: "img" }],
    [{ text: "🔍 Anime qidir", callback_data: "search" }, { text: "❌ Xatoliklar", callback_data: "errors" }],
    [{ text: "📢 Kanal", url: "https://t.me/AniSDlive" }],
  ],
};

async function sendMenu(token: string, chatId: number) {
  await tg(token, "sendMessage", {
    chat_id: chatId,
    text: "Salom! Men Dilnura — AniSDlive AI yordamchisiman. 🤖\n\nQuyidagilardan birini tanlang yoki savol yozing:",
    reply_markup: MENU,
  });
}

async function callAI(text: string, image?: string): Promise<string> {
  const cfg = await aiConfig();
  if (!cfg.key) return "⚠️ AI kaliti sozlanmagan. Admin paneldan Groq API kalitini kiriting.";
  const messages: any[] = [{ role: "system", content: SYSTEM }];
  if (image) {
    messages.push({
      role: "user",
      content: [
        { type: "text", text: text || "Bu rasmni tahlil qil." },
        { type: "image_url", image_url: { url: image } },
      ],
    });
  } else {
    messages.push({ role: "user", content: text });
  }
  const model = image ? "llama-3.2-11b-vision-preview" : cfg.model;
  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.key}` },
      body: JSON.stringify({ model, messages }),
    });
    const json: any = await res.json().catch(() => null);
    if (!res.ok) return `⚠️ AI xatosi: ${json?.error?.message || res.status}`;
    return json?.choices?.[0]?.message?.content || "Javob olinmadi.";
  } catch (e) {
    return `⚠️ Tarmoq xatosi: ${String(e)}`;
  }
}

export async function POST(request: Request) {
  const token = await dilnuraToken();
  if (!token) return Response.json({ ok: true });

  const secret = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'dilnura_webhook_secret'");
  if (secret?.value) {
    const h = request.headers.get("x-telegram-bot-api-secret-token");
    if (h !== secret.value) return new Response("forbidden", { status: 403 });
  }

  const update = await request.json().catch(() => null);
  if (!update) return Response.json({ ok: true });

  // Callback queries (inline buttons)
  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = cq.message?.chat?.id;
    const data = cq.data;
    await tg(token, "answerCallbackQuery", { callback_query_id: cq.id });
    if (data === "stats") {
      await tg(token, "sendMessage", { chat_id: chatId, text: "📊 Statistika: sayt admin panelida ko'ring yoki so'rang: \"statistika ko'rsat\"." });
    } else if (data === "img") {
      await tg(token, "sendMessage", { chat_id: chatId, text: "🖼 Rasm yaratish uchun: /image <tavsif>\nMasalan: /image cute anime cat" });
    } else if (data === "search") {
      await tg(token, "sendMessage", { chat_id: chatId, text: "🔍 Anime qidirish uchun nom yozing, masalan: Naruto" });
    } else if (data === "errors") {
      await tg(token, "sendMessage", { chat_id: chatId, text: "❌ Xatoliklar: admin panelida ko'ring yoki so'rang: \"so'nggi xatoliklar\"." });
    }
    return Response.json({ ok: true });
  }

  const msg = update.message;
  if (!msg) return Response.json({ ok: true });

  const chatId = msg.chat.id;
  const text: string = (msg.text || msg.caption || "").trim();

  if (text === "/start" || text === "/menu") {
    await sendMenu(token, chatId);
    return Response.json({ ok: true });
  }

  if (text === "/help") {
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: "Buyruqlar:\n/start — menyu\n/image <tavsif> — rasm yaratish\n/help — yordam\n\nYoki savol yozing, rasm yuboring.",
      reply_markup: MENU,
    });
    return Response.json({ ok: true });
  }

  if (text.startsWith("/image")) {
    const prompt = text.slice(6).trim();
    if (!prompt) {
      await tg(token, "sendMessage", { chat_id: chatId, text: "Foydalanish: /image <rasm tavsifi>" });
      return Response.json({ ok: true });
    }
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=512&height=512&nologo=true`;
    await tg(token, "sendPhoto", { chat_id: chatId, photo: url, caption: prompt });
    return Response.json({ ok: true });
  }

  // Photo analysis
  if (Array.isArray(msg.photo) && msg.photo.length) {
    const best = msg.photo[msg.photo.length - 1];
    const fileUrl = await downloadFile(token, best.file_id);
    if (!fileUrl) {
      await tg(token, "sendMessage", { chat_id: chatId, text: "Rasmni olib bo'lmadi." });
      return Response.json({ ok: true });
    }
    const reply = await callAI(text, fileUrl);
    await tg(token, "sendMessage", { chat_id: chatId, text: reply });
    return Response.json({ ok: true });
  }

  if (text) {
    const reply = await callAI(text);
    await tg(token, "sendMessage", { chat_id: chatId, text: reply, reply_markup: MENU });
  }

  return Response.json({ ok: true });
}

export async function GET() {
  return Response.json({ ok: true, service: "Dilnura Telegram bot webhook" });
}
