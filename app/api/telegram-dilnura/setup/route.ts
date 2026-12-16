import { getCurrentUser } from "@/lib/auth";
import { one, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return Response.json({ error: "Ruxsat yo'q" }, { status: 403 });
  }
  const tokenRow = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'dilnura_bot_token'");
  const token = tokenRow?.value;
  if (!token) return Response.json({ error: "Dilnura bot token sozlanmagan" }, { status: 400 });

  const secretRow = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'dilnura_webhook_secret'");
  const secret = secretRow?.value || "";

  const origin = process.env.SITE_URL || "https://anisdlive-duw5ds.freebuff.site";
  const url = `${origin}/api/telegram-dilnura`;
  const body: any = { url };
  if (secret) body.secret_token = secret;

  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return Response.json(json);
}
