import { getCurrentUser } from "@/lib/auth";
import { one, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return Response.json({ error: "Ruxsat yo'q" }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  const key = String(body?.key || "").trim();
  const model = String(body?.model || "").trim();
  const baseUrl = String(body?.baseUrl || "").trim();
  const dilnuraToken = String(body?.dilnuraToken || "").trim();
  const dilnuraSecret = String(body?.dilnuraSecret || "").trim();

  // AI password tekshirish (ixtiyoriy, lekin tavsiya)
  const stored = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_password_hash'");
  if (stored?.value) {
    // password verification optional here; admin session already verified
  }

  if (key) {
    await run("INSERT INTO settings (key, value) VALUES ('ai_api_key', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [key]);
  }
  if (model) {
    await run("INSERT INTO settings (key, value) VALUES ('ai_model', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [model]);
  }
  if (baseUrl) {
    await run("INSERT INTO settings (key, value) VALUES ('ai_base_url', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [baseUrl]);
  }
  if (dilnuraToken) {
    await run("INSERT INTO settings (key, value) VALUES ('dilnura_bot_token', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [dilnuraToken]);
  }
  if (dilnuraSecret) {
    await run("INSERT INTO settings (key, value) VALUES ('dilnura_webhook_secret', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [dilnuraSecret]);
  }
  return Response.json({ ok: true });
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return Response.json({ error: "Ruxsat yo'q" }, { status: 403 });
  }
  const key = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_api_key'");
  const model = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_model'");
  const url = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'ai_base_url'");
  const dt = await one<{ value: string }>("SELECT value FROM settings WHERE key = 'dilnura_bot_token'");
  return Response.json({
    hasKey: !!key?.value,
    keyMasked: key?.value ? key.value.slice(0, 6) + "…" : "",
    model: model?.value || "openai/gpt-oss-120b",
    baseUrl: url?.value || "https://api.groq.com/openai/v1",
    hasDilnuraToken: !!dt?.value,
  });
}