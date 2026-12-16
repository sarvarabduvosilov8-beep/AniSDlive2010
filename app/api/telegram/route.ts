import { handleUpdate } from "@/lib/telegram";
import { tgCall } from "@/lib/telegram";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const header = request.headers.get("x-telegram-bot-api-secret-token");
    if (header !== secret) {
      return new Response("forbidden", { status: 403 });
    }
  }

  const update = await request.json().catch(() => null);
  if (!update) return Response.json({ ok: true });

  // Har doim production manzil (SITE_URL preview bo'lsa ham bot havolalari production'ga ketadi)
  const origin = await siteOrigin();

  // chat id'ni erta olib qo'yamiz — xato bo'lsa foydalanuvchiga xabar yuborish uchun
  const chatId =
    update?.message?.chat?.id ||
    update?.edited_message?.chat?.id ||
    update?.callback_query?.message?.chat?.id;

  try {
    await handleUpdate(update, origin);
  } catch (err) {
    console.error("[telegram] update handling failed", err);
    if (chatId) {
      try {
        await tgCall("sendMessage", {
          chat_id: chatId,
          text: "⚠️ Buyruqni bajarishda xatolik yuz berdi. Iltimos, keyinroq qayta urinib ko'ring.",
        });
      } catch {}
    }
  }

  return Response.json({ ok: true });
}

export async function GET() {
  return Response.json({ ok: true, service: "AniSDlive bot webhook" });
}
