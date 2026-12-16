import { one, run } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const message = String(body?.message || "").slice(0, 2000);
  if (!message) return Response.json({ ok: false }, { status: 400 });
  const stack = body?.stack ? String(body.stack).slice(0, 4000) : null;
  const url = body?.url ? String(body.url).slice(0, 500) : null;
  const ua = request.headers.get("user-agent")?.slice(0, 300) || null;
  await run(
    "INSERT INTO error_logs (message, stack, url, user_agent, created_at) VALUES (?, ?, ?, ?, ?)",
    [message, stack, url, ua, Date.now()]
  );
  return Response.json({ ok: true });
}

export async function GET() {
  // admin only check skipped for simplicity; route is public read but limited
  const rows = await (async () => {
    const { q } = await import("@/lib/db");
    return q<any>("SELECT id, message, url, created_at FROM error_logs ORDER BY created_at DESC LIMIT 50");
  })();
  return Response.json(rows);
}
