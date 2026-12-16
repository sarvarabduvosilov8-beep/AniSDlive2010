"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { setSetting } from "@/lib/db";

function str(formData: FormData, key: string): string {
  return String(formData.get(key) || "").trim();
}

export async function saveAiSettingsAction(formData: FormData) {
  await requireAdmin();
  const key = str(formData, "ai_api_key");
  const model = str(formData, "ai_model");
  const baseUrl = str(formData, "ai_base_url");
  if (key) await setSetting("ai_api_key", key);
  if (model) await setSetting("ai_model", model);
  if (baseUrl) await setSetting("ai_base_url", baseUrl.replace(/\/$/, ""));
  redirect("/admin/settings?ok=ai");
}

export async function saveGeminiSettingsAction(formData: FormData) {
  await requireAdmin();
  const key = str(formData, "gemini_api_key");
  const model = str(formData, "gemini_model");
  const baseUrl = str(formData, "gemini_base_url");
  if (key) await setSetting("gemini_api_key", key);
  if (model) await setSetting("gemini_model", model);
  if (baseUrl) await setSetting("gemini_base_url", baseUrl.replace(/\/$/, ""));
  redirect("/admin/settings?ok=gemini");
}