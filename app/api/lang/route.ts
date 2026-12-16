import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { LANG_COOKIE } from "@/lib/lang";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const l = url.searchParams.get("l") === "en" ? "en" : "uz";
  const rawNext = url.searchParams.get("next") || "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const store = await cookies();
  store.set(LANG_COOKIE, l, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  return NextResponse.redirect(new URL(next, url.origin));
}
