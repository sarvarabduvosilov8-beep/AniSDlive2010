import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createDriveUploadSession, driveConfigured } from "@/lib/providers/google-drive";

export const runtime = "nodejs";

/**
 * Google Drive resumable upload sessiyasini yaratadi.
 * Brauzer shu URL'ga to'g'ridan-to'g'ri PUT qiladi — fayl Worker'dan o'tmaydi,
 * shuning uchun 100 MB / 128 MB limitlari muammo bo'lmaydi.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Faqat admin uchun" }, { status: 401 });
  }

  // same-origin tekshiruvi (CSRF)
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const host = new URL(origin).host;
      if (host !== new URL(request.url).host) {
        return NextResponse.json({ error: "Ruxsat etilmagan origin" }, { status: 403 });
      }
    } catch {}
  }

  if (!(await driveConfigured())) {
    return NextResponse.json(
      { error: "Google Drive sozlanmagan. /admin/storage → Google Drive bo'limida ulang." },
      { status: 400 }
    );
  }

  let body: any = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
  }

  const name = String(body?.name || "video.mp4").slice(0, 200);
  const mimeType = String(body?.mimeType || "video/mp4");
  const size = Number(body?.size || 0);

  try {
    const { sessionUrl } = await createDriveUploadSession({ name, mimeType, size });
    return NextResponse.json({ sessionUrl, name });
  } catch (e: any) {
    return NextResponse.json({ error: String(e?.message || e) }, { status: 400 });
  }
}
