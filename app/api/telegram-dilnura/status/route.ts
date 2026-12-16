import { getCurrentUser } from "@/lib/auth";
import { one } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return Response.json({ error: "Ruxsat yo'q" }, { status: 403 });
  }
  const token = await (async () => {
    const r = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'dilnura_bot_token'");
    return r?.value || "";
  })();
  const key = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_api_key'");
  let webhook: any = null;
  if (token) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`);
      webhook = await res.json();
    } catch {}
  }
  return Response.json({
    hasToken: !!token,
    hasAiKey: !!key?.value,
    webhook: webhook?.result || null,
  });
}
