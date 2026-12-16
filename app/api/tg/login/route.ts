import { createSession, createUser, findUserByUsername, randomId } from "@/lib/auth";
import { one, run } from "@/lib/db";

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmac(keyBytes: Uint8Array, msg: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes as unknown as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return crypto.subtle.sign("HMAC", key, enc.encode(msg));
}

export async function POST(request: Request) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    return Response.json({ ok: false, error: "BOT_TOKEN_MISSING" }, { status: 500 });
  }

  const body = await request.json().catch(() => null);
  const initData: string = body?.initData || "";
  if (!initData) return Response.json({ ok: false, error: "NO_INIT_DATA" }, { status: 400 });

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return Response.json({ ok: false, error: "NO_HASH" }, { status: 400 });
  params.delete("hash");

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const secretKey = new Uint8Array(await hmac(enc.encode("WebAppData"), botToken));
  const sig = toHex(await hmac(secretKey, dataCheckString));

  if (sig !== hash) {
    return Response.json({ ok: false, error: "BAD_SIGNATURE" }, { status: 401 });
  }

  const authDate = Number(params.get("auth_date") || 0);
  if (!authDate || Date.now() / 1000 - authDate > 86400) {
    return Response.json({ ok: false, error: "EXPIRED" }, { status: 401 });
  }

  const tgUser = JSON.parse(params.get("user") || "null");
  if (!tgUser?.id) {
    return Response.json({ ok: false, error: "NO_USER" }, { status: 400 });
  }

  const tgId = String(tgUser.id);
  const existing = await one<{ id: string; username: string; blocked: number }>(
    "SELECT id, username, blocked FROM users WHERE tg_id = ?",
    [tgId]
  );

  let userId = existing?.id;
  if (existing && Number(existing.blocked) === 1) {
    return Response.json({ ok: false, error: "BLOCKED" }, { status: 403 });
  }

  if (!userId) {
    let username = tgUser.username ? String(tgUser.username) : `tg_${tgId}`;
    if (username.length < 3) username = `tg_${tgId}`;
    if (username.length > 24) username = username.slice(0, 24);
    if (await findUserByUsername(username)) username = `${username.slice(0, 16)}_${randomId(3)}`;

    const user = await createUser({
      username,
      password: null,
      tg_id: tgId,
      tg_username: tgUser.username || null,
      display_name:
        [tgUser.first_name, tgUser.last_name].filter(Boolean).join(" ") || null,
    });
    userId = user.id;
  } else {
    await run(
      "UPDATE users SET tg_username = ?, display_name = COALESCE(?, display_name) WHERE id = ?",
      [
        tgUser.username || null,
        [tgUser.first_name, tgUser.last_name].filter(Boolean).join(" ") || null,
        userId,
      ]
    );
  }

  await createSession(userId);

  return Response.json({ ok: true, user: { id: userId } });
}
