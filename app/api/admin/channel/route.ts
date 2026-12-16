import { getCurrentUser } from "@/lib/auth";
import { mainToken, tg } from "@/lib/bot-watch";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return Response.json({ error: "Ruxsat yo'q" }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const text = String(body?.text || "").slice(0, 4000);
  const imageUrl = String(body?.imageUrl || "").trim();
  if (!text && !imageUrl) {
    return Response.json({ error: "Matn yoki rasm URL kerak" }, { status: 400 });
  }
  const token = mainToken();
  if (!token) return Response.json({ error: "Bot token yo'q" }, { status: 400 });

  let result: any;
  if (imageUrl && text) {
    result = await tg(token, "sendPhoto", { chat_id: "@AniSDlive", photo: imageUrl, caption: text, parse_mode: "HTML" });
  } else if (imageUrl) {
    result = await tg(token, "sendPhoto", { chat_id: "@AniSDlive", photo: imageUrl });
  } else {
    result = await tg(token, "sendMessage", { chat_id: "@AniSDlive", text, parse_mode: "HTML" });
  }
  if (!result?.result) {
    return Response.json({ error: result?.error || "Yuborilmadi" }, { status: 500 });
  }
  return Response.json({ ok: true });
}
