/**
 * Yordamchi (ingest) botda yangi anime qo'shish ustasi.
 *
 * Qadamlar: poster → nom → janrlar → yil → qism holati.
 * Holat `bot_states` jadvalida `ingest:<chat_id>` kaliti bilan saqlanadi,
 * shuning uchun asosiy botning suhbat holatlariga aralashmaydi.
 *
 * Qism holati: 1 qismli anime → `completed` (Tugallangan),
 * ko'p qismli / davom etayotgan anime → `ongoing` (Tugallanmagan).
 */
import { one, q, run } from "./db";
import { createAnimeFromText, setEpisodeTarget, tg } from "./bot-watch";

function escapeHtml(input: unknown): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function randomId(bytes = 12): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  let s = "";
  for (const c of b) s += c.toString(16).padStart(2, "0");
  return s;
}

const TTL = 30 * 60 * 1000;
const stateKey = (chatId: number | string) => `ingest:${chatId}`;

export type WizardStep = "poster" | "title" | "genres" | "year" | "episodes";
export type WizardData = {
  poster_id?: string | null;
  title?: string;
  genres?: string[];
  year?: number | null;
};
export type WizardState = { step: WizardStep; data: WizardData };

export async function setWizard(chatId: number | string, step: WizardStep, data: WizardData) {
  await run(
    "INSERT INTO bot_states (chat_id, step, data, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(chat_id) DO UPDATE SET step = excluded.step, data = excluded.data, updated_at = excluded.updated_at",
    [stateKey(chatId), `newanime_${step}`, JSON.stringify(data), Date.now()]
  );
}

export async function getWizard(chatId: number | string): Promise<WizardState | null> {
  const row = await one<{ step: string; data: string; updated_at: number }>(
    "SELECT step, data, updated_at FROM bot_states WHERE chat_id = ?",
    [stateKey(chatId)]
  );
  if (!row || !String(row.step || "").startsWith("newanime_")) return null;
  if (Date.now() - Number(row.updated_at) > TTL) {
    await clearWizard(chatId);
    return null;
  }
  try {
    return {
      step: row.step.slice("newanime_".length) as WizardStep,
      data: JSON.parse(row.data || "{}"),
    };
  } catch {
    return null;
  }
}

export async function clearWizard(chatId: number | string) {
  await run("DELETE FROM bot_states WHERE chat_id = ?", [stateKey(chatId)]);
}

/* ------------------------------ steps ------------------------------ */

export async function startNewAnime(chatId: number | string, token?: string) {
  await clearWizard(chatId);
  await setWizard(chatId, "poster", {});
  await tg(token, "sendMessage", {
    chat_id: chatId,
    text: [
      "➕ <b>Yangi anime qo'shish</b> (1/5)",
      "",
      "🖼 Anime <b>posterini rasm</b> sifatida yuboring.",
      "Poster bo'lmasa pastdagi tugmani bosing.",
    ].join("\n"),
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "⏭ Postersiz davom etish", callback_data: "na:skip_poster" }],
        [{ text: "✖️ Bekor qilish", callback_data: "na:cancel" }],
      ],
    },
  });
}

async function askTitle(chatId: number | string, token: string | undefined, data: WizardData) {
  await setWizard(chatId, "title", data);
  await tg(token, "sendMessage", {
    chat_id: chatId,
    text: "2/5 · ✏️ Anime <b>nomini</b> yozing:",
    parse_mode: "HTML",
  });
}

async function askGenres(chatId: number | string, token: string | undefined, data: WizardData) {
  await setWizard(chatId, "genres", data);
  const rows = await q<{ name_uz: string }>("SELECT name_uz FROM genres ORDER BY name_uz LIMIT 40");
  await tg(token, "sendMessage", {
    chat_id: chatId,
    text: [
      "3/5 · 🎭 <b>Janrlarni</b> vergul bilan yozing.",
      "Masalan: <code>Jangari, Sarguzasht</code>",
      "",
      rows.length ? `Mavjud janrlar: ${rows.map((r) => escapeHtml(r.name_uz)).join(", ")}` : "",
      "",
      "Janrsiz o'tish: <code>—</code>",
    ]
      .filter(Boolean)
      .join("\n"),
    parse_mode: "HTML",
  });
}

async function askYear(chatId: number | string, token: string | undefined, data: WizardData) {
  await setWizard(chatId, "year", data);
  await tg(token, "sendMessage", {
    chat_id: chatId,
    text: "4/5 · 📅 <b>Yilini</b> yozing (masalan <code>2024</code>).\nO'tkazib yuborish: <code>—</code>",
    parse_mode: "HTML",
  });
}

async function askEpisodes(chatId: number | string, token: string | undefined, data: WizardData) {
  await setWizard(chatId, "episodes", data);
  await tg(token, "sendMessage", {
    chat_id: chatId,
    text: [
      "5/5 · 📺 <b>Qism holati</b>",
      "",
      "Anime 1 qismlik bo'lsa «✅ 1 qism · Tugallangan» ni bosing.",
      "Davom etayotgan bo'lsa «⏳ Tugallanmagan» ni bosing yoki qismlar sonini yozing (masalan <code>12</code>).",
    ].join("\n"),
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: [
        [{ text: "✅ 1 qism · Tugallangan", callback_data: "na:one" }],
        [{ text: "⏳ Tugallanmagan (davom etayotgan)", callback_data: "na:ongoing" }],
        [{ text: "✖️ Bekor qilish", callback_data: "na:cancel" }],
      ],
    },
  });
}

function parseEpisodes(text: string): { total: number | null; status: "completed" | "ongoing" } | null {
  const s = String(text || "").toLowerCase().trim();
  const n = Number((s.match(/\d{1,4}/) || [])[0] || 0);
  if (/tugallanmagan|davom|ongoing/.test(s)) return { total: n || null, status: "ongoing" };
  if (/tugallangan|tugatilgan|tugadi|yakun|completed/.test(s))
    return { total: n || 1, status: "completed" };
  if (n === 1) return { total: 1, status: "completed" };
  if (n > 1) return { total: n, status: "ongoing" };
  return null;
}

async function createFromWizard(
  chatId: number | string,
  token: string | undefined,
  data: WizardData,
  status: "completed" | "ongoing",
  total: number | null
) {
  if (!data.title) {
    await tg(token, "sendMessage", { chat_id: chatId, text: "❌ Nom yo'q. Ustani qaytadan boshlang: /yangi" });
    await clearWizard(chatId);
    return null;
  }
  const anime = await createAnimeFromText({
    title: data.title,
    genres: data.genres || [],
    year: data.year || undefined,
    posterId: data.poster_id || null,
    status,
  });
  await clearWizard(chatId);
  // Keyingi video shu animega qism bo'lib qo'shiladi
  await setEpisodeTarget(chatId, anime.id);

  const statusText = status === "completed" ? "✅ Tugallangan" : "⏳ Tugallanmagan";
  await tg(token, "sendMessage", {
    chat_id: chatId,
    text: [
      "✅ <b>Anime qo'shildi!</b>",
      "",
      `🎬 <b>${escapeHtml(anime.title)}</b>`,
      anime.year ? `📅 ${anime.year}` : "",
      data.genres && data.genres.length ? `🎭 ${data.genres.map((g) => escapeHtml(g)).join(", ")}` : "",
      `🆔 Kod: <code>${escapeHtml(anime.code || "")}</code>`,
      `📺 ${total ? `${total} qism` : "Qismlar"} · ${statusText}`,
      "",
      "Endi qism <b>videosini</b> yuboring — qism saqlanadi va kanalga poster bilan post chiqadi.",
      "Bekor qilish: /cancel",
    ]
      .filter(Boolean)
      .join("\n"),
    parse_mode: "HTML",
  });
  return anime;
}

/* ------------------------------ handlers ------------------------------ */

export async function handleWizardText(
  chatId: number | string,
  text: string,
  token?: string
): Promise<boolean> {
  const state = await getWizard(chatId);
  if (!state) return false;
  const t = String(text || "").trim();

  switch (state.step) {
    case "poster":
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: "🖼 Poster uchun rasm yuboring yoki «⏭ Postersiz davom etish» tugmasini bosing.",
      });
      return true;
    case "title":
      if (t.length < 2) {
        await tg(token, "sendMessage", { chat_id: chatId, text: "✏️ Nom kamida 2 harf bo'lishi kerak. Yana yozing:" });
        return true;
      }
      await askGenres(chatId, token, { ...state.data, title: t });
      return true;
    case "genres": {
      const genres = /^[—–-]+$/.test(t)
        ? []
        : t
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
      await askYear(chatId, token, { ...state.data, genres });
      return true;
    }
    case "year": {
      const skip = /^[—–-]+$/.test(t) || /^(yo'q|yoq|skip)$/i.test(t);
      const year = skip ? null : (Number((t.match(/(?:19|20)\d{2}/) || [])[0] || 0) || null);
      await askEpisodes(chatId, token, { ...state.data, year });
      return true;
    }
    case "episodes": {
      const parsed = parseEpisodes(t);
      if (!parsed) {
        await tg(token, "sendMessage", {
          chat_id: chatId,
          text: "📺 Qism holatini tanlang: «✅ 1 qism · Tugallangan» yoki «⏳ Tugallanmagan», yoki qismlar sonini yozing (masalan <code>12</code>).",
          parse_mode: "HTML",
        });
        return true;
      }
      await createFromWizard(chatId, token, state.data, parsed.status, parsed.total);
      return true;
    }
  }
  return false;
}

export async function handleWizardPhoto(
  chatId: number | string,
  msg: any,
  token?: string
): Promise<boolean> {
  const state = await getWizard(chatId);
  if (!state || state.step !== "poster") return false;
  const photos: any[] = Array.isArray(msg?.photo) ? msg.photo : [];
  const best = photos[photos.length - 1];
  if (!best?.file_id) return false;

  const botToken = token || process.env.TELEGRAM_INGEST_BOT_TOKEN || "";
  const file = await tg(botToken, "getFile", { file_id: best.file_id });
  const filePath = file.result?.file_path;
  if (!filePath) {
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: "⚠️ Rasmni olib bo'lmadi. Qayta yuboring yoki «⏭ Postersiz davom etish» ni bosing.",
    });
    return true;
  }

  try {
    const res = await fetch(`https://api.telegram.org/file/bot${botToken}/${filePath}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > 5 * 1024 * 1024) {
      await tg(token, "sendMessage", {
        chat_id: chatId,
        text: "⚠️ Rasm 5 MB dan katta. Kichikroq poster yuboring yoki postersiz davom eting.",
      });
      return true;
    }
    const id = randomId(12);
    await run("INSERT INTO posters (id, mime, data, created_at) VALUES (?, ?, ?, ?)", [
      id,
      res.headers.get("content-type") || "image/jpeg",
      bytes,
      Date.now(),
    ]);
    await askTitle(chatId, token, { ...state.data, poster_id: id });
  } catch (err) {
    console.error("[ingest] poster save failed", err);
    await tg(token, "sendMessage", {
      chat_id: chatId,
      text: "⚠️ Posterni saqlab bo'lmadi. Qayta urinib ko'ring yoki postersiz davom eting.",
    });
  }
  return true;
}

export async function handleWizardCallback(
  chatId: number | string,
  data: string,
  token?: string
): Promise<boolean> {
  const action = String(data || "").slice(3);
  if (action === "cancel") {
    await clearWizard(chatId);
    await tg(token, "sendMessage", { chat_id: chatId, text: "✅ Bekor qilindi." });
    return true;
  }
  if (action === "skip_poster") {
    const state = await getWizard(chatId);
    if (!state) return true;
    await askTitle(chatId, token, { ...state.data, poster_id: null });
    return true;
  }
  if (action === "one" || action === "ongoing") {
    const state = await getWizard(chatId);
    if (!state || state.step !== "episodes") return true;
    await createFromWizard(
      chatId,
      token,
      state.data,
      action === "one" ? "completed" : "ongoing",
      action === "one" ? 1 : null
    );
    return true;
  }
  return true;
}
