"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const seen = new Set<string>();

/** Har bir sahifa ochilishini /api/track'ga yuboradi (statistika uchun). */
export default function VisitTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    if (
      pathname.startsWith("/admin") ||
      pathname.startsWith("/api") ||
      pathname.startsWith("/_next") ||
      pathname.startsWith("/setup")
    ) {
      return;
    }
    if (seen.has(pathname)) return;
    seen.add(pathname);

    fetch("/api/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: pathname }),
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);

  return null;
}
