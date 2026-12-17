import { one, run } from "@/lib/db";

export type SertixAiSettingKey =
  | "sertix_ai_password_hash"
  | "sertix_ai_bot_token"
  | "sertix_ai_webhook_secret";

export async function getSertixAiSetting(key: SertixAiSettingKey): Promise<string> {
  const row = await one<{ value: string }>("SELECT value FROM settings WHERE key = ?", [key]);
  return row?.value || "";
}

export async function setSertixAiSetting(key: SertixAiSettingKey, value: string): Promise<void> {
  await run(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value],
  );
}
