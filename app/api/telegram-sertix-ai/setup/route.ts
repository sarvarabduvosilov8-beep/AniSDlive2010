import { getCurrentUser } from "@/lib/auth";
import { getSertixAiSetting } from "@/lib/sertix-ai-settings";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return Response.json({ error: "Ruxsat yo'q" }, { status: 403 });
  }

  const token = await getSertixAiSetting("sertix_ai_bot_token");
  if (!token) return Response.json({ error: "Sertix-AI bot token sozlanmagan" }, { status: 400 });

  const secret = await getSertixAiSetting("sertix_ai_webhook_secret");
  const origin = (process.env.SITE_URL || "https://anisdlive-duw5ds.freebuff.site").replace(/\/$/, "");
  const url = `${origin}/api/telegram-sertix-ai`;
  const body: Record<string, string> = { url };
  if (secret) body.secret_token = secret;

  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (json?.ok) {
    await fetch(`https://api.telegram.org/bot${token}/setMyName`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Sertix-AI" }),
    }).catch(() => undefined);
  }
  return Response.json(json);
}
