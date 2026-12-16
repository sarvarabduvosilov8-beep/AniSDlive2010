import { botConfigured, botDiagnostics, channelUrl } from "@/lib/telegram";
import { siteOrigin } from "@/lib/site";
import { q, getAllSettings } from "@/lib/db";
import { botSyncAction, updateAdminPasswordAction, updateAdminTelegramAction } from "@/lib/actions/admin";
import { saveIngestBotAction } from "@/lib/actions/ingest";
import { saveImportBotAction } from "@/lib/actions/import";
import { saveAiSettingsAction, saveGeminiSettingsAction } from "@/lib/actions/ai-settings";

import { getLang, t } from "@/lib/lang";
import Link from "next/link";

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string; msg?: string }>;
}) {
  const sp = await searchParams;
  const lang = await getLang();
  const d = t(lang);

  const origin = await siteOrigin();
  const productionOrigin = origin;
  const siteUrlEnv = (process.env.SITE_URL || "").replace(/\/$/, "");

  const allSettings = await getAllSettings();
  const savedIngestToken = allSettings.ingest_bot_token || process.env.TELEGRAM_INGEST_BOT_TOKEN || "";
  const savedIngestChannel = allSettings.ingest_channel_id || "";
  const savedImportToken = allSettings.import_bot_token || process.env.TELEGRAM_IMPORT_BOT_TOKEN || "";
  const savedImportChannel = allSettings.import_channel_id || "";
  const savedAiKey = allSettings.ai_api_key || null;
  const savedAiModel = allSettings.ai_model || null;
  const savedAiUrl = allSettings.ai_base_url || null;
  const savedGeminiKey = allSettings.gemini_api_key || null;
  const savedGeminiModel = allSettings.gemini_model || null;
  const savedGeminiUrl = allSettings.gemini_base_url || null;

  const counts = await q<{ a: number; b: number; c: number; e: number }>(
    "SELECT (SELECT COUNT(*) FROM anime) AS a, (SELECT COUNT(*) FROM episodes) AS b, (SELECT COUNT(*) FROM episodes WHERE season IS NOT NULL) AS c, (SELECT COUNT(DISTINCT anime_id) FROM episodes WHERE season IS NOT NULL) AS e"
  );
  const totalAnime = Number(counts?.[0]?.a || 0);
  const totalEpisodes = Number(counts?.[0]?.b || 0);
  const assignedEpisodes = Number(counts?.[0]?.c || 0);
  const animeWithSeasons = Number(counts?.[0]?.e || 0);

  const diag = await botDiagnostics();
  const webhookRaw = allSettings.webhook_info || null;
  let webhook: any = null;
  if (webhookRaw) {
    try {
      webhook = JSON.parse(webhookRaw);
    } catch {}
  }

  const oks: Record<string, string> = {
    commands: "Bot buyruqlari yangilandi ✅",
    webhook: "Webhook ulandi ✅",
    menu: "Mini App menyu tugmasi o'rnatildi ✅",
    info: "Webhook holati yangilandi ✅",
    tg: "Telegram akkaunt ulandi ✅",
    testpost: "Test post yuborildi ✅",
    ingest: "Bot sozlamalari saqlandi ✅",
    import: "Import bot sozlamalari saqlandi ✅",
    ai: "AI (Groq) sozlamalari saqlandi ✅",
    gemini: "Gemini AI sozlamalari saqlandi ✅",
  };
  const errs: Record<string, string> = {
    commands: "Buyruqlarni yangilashda xatolik (bot tokenini tekshiring)",
    webhook: "Webhook ulanmadi. SITE_URL to'g'riligini tekshiring",
    menu: "Menyu tugmasi o'rnatilmadi",
    info: "Webhook holatini olib bo'lmadi",
    testpost: "Test post yuborilmadi",
    ingest_token: "Bot tokeni ishlamadi",
    ingest_webhook: "Ingest bot webhook'i ulanmadi",
    import_token: "Import bot tokeni ishlamadi",
    import_webhook: "Import bot webhook'i ulanmadi",
    short: d.err_short,
    match: d.err_match,
    tgid: "Telegram ID noto'g'ri (faqat raqam, masalan 123456789)",
  };

  return (
    <div className="stack">
      <div className="panel glass" id="telegram">
        <div className="h3">Telegram bot</div>
        <table className="table" style={{ marginBottom: 14 }}>
          <tbody>
            <tr>
              <td className="dim">Bot tokeni</td>
              <td>{botConfigured() ? "✅ sozlangan" : "❌ TELEGRAM_BOT_TOKEN yo'q"}</td>
            </tr>
            <tr>
              <td className="dim">Majburiy kanal</td>
              <td>
                <a href={channelUrl()} target="_blank" rel="noreferrer">
                  {channelUrl()}
                </a>
              </td>
            </tr>
            <tr>
              <td className="dim">Sayt manzili (origin)</td>
              <td>
                <code>{origin}</code>
                {siteUrlEnv && siteUrlEnv !== origin && (
                  <div style={{ color: "var(--red)", marginTop: 4 }}>
                    ⚠️ SITE_URL muhiti <code>{siteUrlEnv}</code> ga sozlangan — bot havolalari uchun
                    production manzili ishlatilmoqda. Sites → Secrets bo'limida SITE_URL ni{" "}
                    <code>{origin}</code> ga o'zgartiring.
                  </div>
                )}
              </td>
            </tr>
            <tr>
              <td className="dim">Webhook manzili</td>
              <td>
                <code>{origin}/api/telegram</code>
              </td>
            </tr>
            {webhook && (
              <>
                <tr>
                  <td className="dim">Webhook holati</td>
                  <td className="small">
                    {webhook.url ? (
                      <>
                        <code>{webhook.url}</code> · pending: {webhook.pending}
                      </>
                    ) : (
                      "ulanmagan"
                    )}
                  </td>
                </tr>
                {webhook.last_error && (
                  <tr>
                    <td className="dim">Oxirgi xato</td>
                    <td className="small" style={{ color: "var(--red)" }}>
                      {webhook.last_error}
                    </td>
                  </tr>
                )}
              </>
            )}
            <tr>
              <td className="dim">Bot</td>
              <td className="small">{diag.bot || "❌ token ishlamayapti"}</td>
            </tr>
            <tr>
              <td className="dim">Botning kanaldagi holati</td>
              <td className="small">
                {diag.channelStatus || "—"}
                {" · "}
                {diag.canPost ? "post yubora oladi ✅" : "post yubora olmaydi ❌"}
              </td>
            </tr>
            <tr>
              <td className="dim">Ro&apos;yxatdagi buyruqlar</td>
              <td className="small">{diag.commands ?? 0} ta</td>
            </tr>
            <tr>
              <td className="dim">Webhookda yozilgan manzil</td>
              <td className="small">
                <code>{diag.webhookUrl || "ulanmagan"}</code>
                {diag.webhookUrl && diag.webhookUrl !== `${productionOrigin}/api/telegram` && (
                  <div style={{ color: "var(--red)", marginTop: 4 }}>
                    ⚠️ Webhook production manziliga ulanmagan — bot sayt yangilanishlarini olmaydi.
                    Pastdagi «Webhookni ulash» tugmasini bosing.
                  </div>
                )}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="note">
          <b>Preview va production farqi:</b> bot faqat bitta webhook'ga ulanadi. Preview manzili
          (<code>…-preview.freebuff.site</code>) vaqtinchalik — u o&apos;chsa bot ham javob bermaydi.
          Shuning uchun webhook har doim production manziliga ulanishi kerak.
        </div>

        <form action={botSyncAction} style={{ marginTop: 10 }}>
          <input type="hidden" name="what" value="webhook" />
          <div className="field" style={{ marginBottom: 8 }}>
            <label className="label" htmlFor="webhook_origin">
              Webhook manzili (production)
            </label>
            <input
              id="webhook_origin"
              name="origin"
              className="input"
              defaultValue={productionOrigin}
              placeholder="https://anisdlive-duw5ds.freebuff.site"
            />
            <div className="small dim" style={{ marginTop: 4 }}>
              Bu yerga faqat production manzilini yozing — preview manzili vaqtinchalik.
            </div>
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            🔗 Webhookni ulash
          </button>
        </form>

        <div className="row" style={{ gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          <form action={botSyncAction}>
            <input type="hidden" name="origin" value={productionOrigin} />
            <input type="hidden" name="what" value="commands" />
            <button type="submit" className="btn btn-sm">
              📋 Buyruqlarni yangilash
            </button>
          </form>
          <form action={botSyncAction}>
            <input type="hidden" name="origin" value={productionOrigin} />
            <input type="hidden" name="what" value="menu" />
            <button type="submit" className="btn btn-sm">
              🎬 Mini App menyusi
            </button>
          </form>
          <form action={botSyncAction}>
            <input type="hidden" name="what" value="info" />
            <button type="submit" className="btn btn-sm">
              🔍 Holatni tekshirish
            </button>
          </form>
          <form action={botSyncAction}>
            <input type="hidden" name="what" value="testpost" />
            <button type="submit" className="btn btn-sm">
              📢 Kanalga test post
            </button>
          </form>
        </div>

        {sp.msg && (
          <div
            className="note"
            style={{ marginTop: 10, borderColor: sp.ok ? "var(--green, #22c55e)" : "var(--red)" }}
          >
            {decodeURIComponent(sp.msg)}
          </div>
        )}

        <div className="note">
          Botni @AniSDlive kanaliga <b>admin</b> qilib qo'shgan bo'lishingiz kerak — aks holda majburiy
          obuna tekshiruvi ishlamaydi.
        </div>

      </div>

      <div className="panel glass" id="ingest">
        <div className="h3">🎬 Botda anime ko&apos;rish va video yuklash</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Anime kodini botga yuboring (masalan <code>101</code>) — bot qismlar menyusini chiqaradi va
          qismni tanlaganda videoni yuboradi.
        </p>
        <div className="note">
          <b>Video qo&apos;shish (eng oson yo&apos;l):</b> shu botga videoni yuboring, caption:{" "}
          <code>Nom | Janr, Janr | qism</code> (masalan <code>Naruto | Jangari | 2</code>). Kod
          avtomatik beriladi va video shu qismga bog&apos;lanadi. Caption yozmasangiz, nom video
          fayl nomidan olinadi (<code>Naruto - 02.mp4</code>).
        </div>

        <div className="h4" style={{ marginTop: 14 }}>Alohida (ingest) bot</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Video yuklash uchun alohida bot ishlatsangiz: token va xususiy kanal ID sini kiriting. Bot
          videoni kanalga forward qiladi, asosiy bot esa kanaldan foydalanuvchilarga yuboradi.{" "}
          <b>Asosiy bot kanalda admin bo&apos;lishi shart.</b>
        </p>
        <div className="small dim" style={{ marginBottom: 8 }}>
          Hozirgi token: {savedIngestToken ? "✅ saqlangan" : "— yo&apos;q"} · Kanal:{" "}
          {savedIngestChannel ? <code>{savedIngestChannel}</code> : "— yo&apos;q"}
        </div>
        <form action={saveIngestBotAction}>
          <div className="field">
            <label className="label" htmlFor="ingest_token">
              Ingest bot tokeni (BotFather)
            </label>
            <input
              id="ingest_token"
              name="ingest_token"
              className="input"
              placeholder="123456789:AA..."
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="ingest_channel">
              Xususiy kanal ID (masalan -1001234567890)
            </label>
            <input
              id="ingest_channel"
              name="ingest_channel"
              className="input"
              placeholder="-100..."
            />
          </div>
          <label className="small" style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
            <input type="checkbox" name="register" value="1" defaultChecked />
            Webhook&apos;ni ulash (sayt manziliga)
          </label>
          <button type="submit" className="btn btn-primary btn-sm">
            Saqlash
          </button>
        </form>
      </div>

      <div className="panel glass" id="import">
        <div className="h3">🤖 Yordamchi bot (import / kanaldan anime qo'shish)</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Storage kanaldagi videolarni saytga import qilish uchun alohida bot. Bot storage kanalida
          <b>admin</b> bo'lishi kerak — shunda yangi postlar avtomatik saqlanadi. Asosiy bot (bot1) ham
          storage kanalida admin bo'lishi kerak (video ko'rish uchun). Import qilingan qismlar bot1 da ko'rinadi.
        </p>
        <div className="small dim" style={{ marginBottom: 8 }}>
          Hozirgi token: {savedImportToken ? "✅ saqlangan" : "— yo'q"} · Kanal:{" "}
          {savedImportChannel ? <code>{savedImportChannel}</code> : "— yo'q"}
        </div>
        <form action={saveImportBotAction}>
          <div className="field">
            <label className="label" htmlFor="import_token">
              Import bot tokeni (BotFather)
            </label>
            <input id="import_token" name="import_token" className="input" placeholder="123456789:AA..." />
          </div>
          <div className="field">
            <label className="label" htmlFor="import_channel">
              Storage kanal ID (masalan -1001234567890)
            </label>
            <input id="import_channel" name="import_channel" className="input" placeholder="-100..." />
          </div>
          <label className="small" style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 8 }}>
            <input type="checkbox" name="register" value="1" defaultChecked />
            Webhook'ni ulash (sayt manziliga)
          </label>
          <button type="submit" className="btn btn-primary btn-sm">
            Saqlash
          </button>
        </form>
        <div className="note" style={{ marginTop: 10 }}>
          Ishlatish: storage kanalga video postlang (caption: anime nomi + qism). Keyin botga{" "}
          <code>/importkanal 101</code> yoki oddiy matn: <code>kanaldagi 4-48 qismlarni Naruto ga qosh</code> — AI o'zi tahlil qiladi, mos qismlar 0-100% progress bilan qo'shiladi.
          Qism oralig'i: <code>/importkanal 101 4-48</code> yoki <code>/importkanal Naruto 4 48</code>.
        </div>
        <div className="note" style={{ marginTop: 8 }}>
          <b>Kanal ID qayerdan olish:</b> import botni storage kanalga admin qiling, keyin botga{" "}
          <code>/id</code> yuboring yoki kanaldan biror xabarni botga forward qiling — ID chiqadi (manfiy son, -100...).
          Matn post bilan anime nomini belgilash: kanalga anime nomini yozib postlang (masalan "Naruto"), keyin videolarni postlang, oxirida{" "}
          <code>———————</code> ajratgich qo'ying — import bot shu nom ostidagi qismlarni tanlaydi.
        </div>
      </div>

      <div className="panel glass" id="ai">
        <div className="h3">🧠 Bot1 AI (Groq) sozlamalari</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Bot1 caption tahlili, anime moslash va AI agent uchun. Bepul kalit: console.groq.com → API Keys.
        </p>
        <div className="small dim" style={{ marginBottom: 8 }}>
          Holat: {savedAiKey ? "✅ kalit saqlangan" : "❌ kalit yo'q"} · Model:{" "}
          <code>{savedAiModel || "openai/gpt-oss-120b"}</code>
        </div>
        <form action={saveAiSettingsAction}>
          <div className="field">
            <label className="label" htmlFor="ai_api_key">Groq API kalit (gsk_...)</label>
            <input id="ai_api_key" name="ai_api_key" className="input" placeholder="gsk_..." defaultValue="" />
          </div>
          <div className="field">
            <label className="label" htmlFor="ai_model">Model</label>
            <input id="ai_model" name="ai_model" className="input" defaultValue={savedAiModel || "openai/gpt-oss-120b"} />
          </div>
          <div className="field">
            <label className="label" htmlFor="ai_base_url">Base URL</label>
            <input id="ai_base_url" name="ai_base_url" className="input" defaultValue={savedAiUrl || "https://api.groq.com/openai/v1"} />
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Saqlash</button>
        </form>
      </div>

      <div className="panel glass" id="gemini">
        <div className="h3">🤖 Bot1 AI (Gemini) sozlamalari</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Bot1 AI agent uchun Gemini API. Foydalanuvchi Gemini kalitini kiritadi. Bepul kalit:
          aistudio.google.com → Get API key. Agar Gemini kalit sozlangan bo'lsa, AI shuni ishlatadi
          (Groq o'rniga).
        </p>
        <div className="small dim" style={{ marginBottom: 8 }}>
          Holat: {savedGeminiKey ? "✅ kalit saqlangan" : "❌ kalit yo'q"} · Model:{" "}
          <code>{savedGeminiModel || "gemini-2.0-flash"}</code>
        </div>
        <form action={saveGeminiSettingsAction}>
          <div className="field">
            <label className="label" htmlFor="gemini_api_key">Gemini API kalit (AIza...)</label>
            <input id="gemini_api_key" name="gemini_api_key" className="input" placeholder="AIza..." defaultValue="" />
          </div>
          <div className="field">
            <label className="label" htmlFor="gemini_model">Model</label>
            <input id="gemini_model" name="gemini_model" className="input" defaultValue={savedGeminiModel || "gemini-2.0-flash"} />
          </div>
          <div className="field">
            <label className="label" htmlFor="gemini_base_url">Base URL (OpenAI-compatible)</label>
            <input id="gemini_base_url" name="gemini_base_url" className="input" defaultValue={savedGeminiUrl || "https://generativelanguage.googleapis.com/v1beta/openai"} />
          </div>
          <button type="submit" className="btn btn-primary btn-sm">Saqlash</button>
        </form>
      </div>

      <div className="panel glass" id="seasons">
        <div className="h3">🎬 Fasllar (seasons) — statistika</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Qaysi qismlar qaysi faslga tegishli ekanligini anime tahrir sahifasida belgilang.
          Masalan: 1-12 → 1-fasl, 13-24 → 2-fasl. Bot1 da qismlar fasl bo'yicha guruhlanadi.
        </p>
        <div className="kpi-grid" style={{ marginBottom: 12 }}>
          <div className="kpi glass">
            <div className="kpi-value">{totalAnime}</div>
            <div className="kpi-label">Animelar</div>
          </div>
          <div className="kpi glass">
            <div className="kpi-value">{animeWithSeasons}</div>
            <div className="kpi-label">Fasli belgilangan anime</div>
          </div>
          <div className="kpi glass">
            <div className="kpi-value">{totalEpisodes}</div>
            <div className="kpi-label">Jami qismlar</div>
          </div>
          <div className="kpi glass">
            <div className="kpi-value">{assignedEpisodes}</div>
            <div className="kpi-label">Fasl belgilangan qismlar</div>
          </div>
        </div>
        <div className="small dim" style={{ marginBottom: 10 }}>
          Belgilanmagan qismlar: {totalEpisodes - assignedEpisodes} ta · Faslsiz anime:{" "}
          {totalAnime - animeWithSeasons} ta
        </div>
        <Link href="/admin/anime" className="btn btn-primary btn-sm">
          🎬 Animelarni tahrirlash (fasl belgilash)
        </Link>
      </div>

      <div className="panel glass">
        <div className="h3">Telegram akkauntni ulash</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Admin panelga Telegram'dan kirish uchun Telegram ID'ingizni ulang. ID'ni botda /profile buyrug'i orqali bilib oling.
        </p>
        <form action={updateAdminTelegramAction}>
          <div className="field">
            <label className="label" htmlFor="tg_id">
              Telegram ID
            </label>
            <input id="tg_id" name="tg_id" className="input" placeholder="123456789" />
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            Ulash
          </button>
        </form>
      </div>

      <div className="panel glass">
        <div className="h3">Admin parolini o'zgartirish</div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Parol o'zgartirilgach barcha sessiyalar yopiladi va qaytadan kirishingiz kerak bo'ladi.
        </p>
        <form action={updateAdminPasswordAction}>
          <div className="field">
            <label className="label" htmlFor="password">
              Yangi parol
            </label>
            <input id="password" name="password" type="password" className="input" minLength={8} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="password2">
              Tasdiqlash
            </label>
            <input id="password2" name="password2" type="password" className="input" minLength={8} required />
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            {d.save}
          </button>
        </form>
      </div>

      {sp.ok && <div className="note note-ok">{oks[sp.ok] || "Bajarildi ✅"}</div>}
      {sp.e && <div className="note note-error">{errs[sp.e] || "Xatolik"}</div>}
    </div>
  );
}
