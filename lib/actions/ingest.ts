"use server";

import { redirect } from "next/navigation";
import { requireAdmin, randomId } from "@/lib/auth";
import { getSetting, setSetting } from "@/lib/db";
import { ingestBotToken, registerIngestWebhook, tg } from "@/lib/bot-watch";
import { siteOrigin } from "@/lib/site";

function str(formData: FormData, key: string): string {
  return String(formData.get(key) || "").trim();
}

/** Ingest bot tokeni, kanal ID si va webhook'ini saqlash */
export async function saveIngestBotAction(formData: FormData) {
  await requireAdmin();
  const token = str(formData, "ingest_token");
  const channel = str(formData, "ingest_channel");
  const doRegister = str(formData, "register") === "1";

  const existing = await ingestBotToken();

  if (token) {
    const me = await tg(token, "getMe");
    if (!me.result) {
      redirect(`/admin/settings?e=ingest_token&msg=${encodeURIComponent(me.error || "token ishlamadi")}`);
    }
    await setSetting("ingest_bot_token", token);
  }
  if (channel) {
    await setSetting("ingest_channel_id", channel);
  }

  if (doRegister) {
    const useToken = token || existing;
    if (!useToken) {
      redirect(`/admin/settings?e=ingest_token&msg=${encodeURIComponent("Avval bot tokenini kiriting")}`);
    }
    let secret = await getSetting("ingest_webhook_secret");
    if (!secret) {
      secret = randomId(24);
      await setSetting("ingest_webhook_secret", secret);
    }
    const origin = await siteOrigin();
    const res = await registerIngestWebhook(origin, useToken, secret);
    if (!res.result) {
      redirect(`/admin/settings?e=ingest_webhook&msg=${encodeURIComponent(res.error || "webhook ulanmadi")}`);
    }
  }

  redirect("/admin/settings?ok=ingest");
}
