import { NextResponse, type NextRequest } from "next/server";
import { trackVisit } from "@/lib/analytics";

export const dynamic = "force-dynamic";

const COOKIE = "anisd_vid";

function isPublicPath(path: string): boolean {
  if (!path.startsWith("/")) return false;
  if (path.startsWith("/admin")) return false;
  if (path.startsWith("/api")) return false;
  if (path.startsWith("/_next")) return false;
  if (path.startsWith("/setup")) return false;
  return true;
}

export async function POST(req: NextRequest) {
  let path = "/";
  try {
    const body: any = await req.json();
    if (body && typeof body.path === "string") path = body.path;
  } catch {
    /* body yo'q — "/" deb hisoblaymiz */
  }

  path = path.split("?")[0].split("#")[0].slice(0, 200) || "/";

  const existing = req.cookies.get(COOKIE)?.value;
  const valid = Boolean(existing && /^[A-Za-z0-9-]{8,64}$/.test(existing));
  const visitorId = valid ? (existing as string) : crypto.randomUUID();

  if (isPublicPath(path)) {
    try {
      await trackVisit(visitorId, path);
    } catch {
      /* statistika yozilmasa ham sahifa ishlashda davom etadi */
    }
  }

  const res = NextResponse.json({ ok: true });
  if (!valid) {
    res.cookies.set(COOKIE, visitorId, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      httpOnly: true,
    });
  }
  return res;
}

export function GET() {
  return NextResponse.json({ ok: false }, { status: 405 });
}
