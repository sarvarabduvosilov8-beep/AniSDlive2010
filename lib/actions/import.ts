"use server";

import { redirect } from "next/navigation";
import { requireAdmin, randomId } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/db";
import { importBotToken, tg } from "@/lib/bot-watch";
import { siteOrigin } from "@/lib/site";

export async function saveImportBotAction(formData: FormData) {
  await requireAdmin();
  const token = String(formData.get("import_token") || "").trim();
  const channel = String(formData.get("import_channel") || "").trim();
  const doRegister = String(formData.get("register") || "") === "1";

  const existing = await importBotToken();

  if (token) {
    const me = await tg(token, "getMe");
    if (!me.result) {
      redirect(`/admin/settings?e=import_token&msg=${encodeURIComponent(me.error || "token ishlamadi")}`);
    }
    await setSetting("import_bot_token", token);
  }
  if (channel) {
    await setSetting("import_channel_id", channel);
  }

  if (doRegister) {
    const useToken = token || existing;
    if (!useToken) {
      redirect(`/admin/settings?e=import_token&msg=${encodeURIComponent("Avval bot tokenini kiriting")}`);
    }
    let secret = await getSetting("import_webhook_secret");
    if (!secret) {
      secret = randomId(24);
      await setSetting("import_webhook_secret", secret);
    }
    const origin = await siteOrigin();
    const res = await tg(useToken, "setWebhook", {
      url: `${origin}/api/telegram-import`,
      secret_token: secret,
      allowed_updates: ["message", "edited_message", "channel_post", "callback_query"],
      drop_pending_updates: true,
    });
    if (!res.result) {
      redirect(`/admin/settings?e=import_webhook&msg=${encodeURIComponent(res.error || "webhook ulanmadi")}`);
    }
    await tg(useToken, "setMyCommands", {
      commands: [
        { command: "start", description: "Botni ishga tushirish" },
        { command: "help", description: "Buyruqlar ro'yxati" },
        { command: "importkanal", description: "Kanal postlarini animega import qilish" },
        { command: "kanalstatus", description: "Pending postlar soni" },
        { command: "kanallist", description: "Pending postlar ro'yxati" },
        { command: "id", description: "Chat/kanal ID" },
        { command: "cancel", description: "Bekor qilish" },
      ],
    });
  }

  redirect("/admin/settings?ok=import");
}
