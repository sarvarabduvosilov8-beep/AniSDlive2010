"use client";

import { useEffect, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";
import { GlassTabs } from "@/components/liquid-glass";

const TABS = [
  { value: "/admin", label: "Dashboard" },
  { value: "/admin/anime", label: "Animelar" },
  { value: "/admin/anime/new", label: "Anime qo'shish" },
  { value: "/admin/users", label: "Foydalanuvchilar" },
  { value: "/admin/comments", label: "Izohlar" },
  { value: "/admin/requests", label: "So'rovlar" },
  { value: "/admin/settings", label: "Sozlamalar" },
  { value: "/admin/site-settings", label: "Sayt" },
  { value: "/admin/storage", label: "Storage" },
  { value: "/admin/stats", label: "Statistika" },
  { value: "/admin/ai", label: "Sertix AI" },
  { value: "/admin/channel", label: "Kanal" },
];

export default function AdminTabs() {
  const router = useRouter();
  const pathname = usePathname() || "/admin";
  const value =
    [...TABS]
      .sort((a, b) => b.value.length - a.value.length)
      .find((t) => pathname === t.value || pathname.startsWith(t.value + "/"))?.value ||
    "/admin";

  const wrapRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const active = wrap.querySelector('[aria-checked="true"], [aria-selected="true"], [data-state="active"]');
    if (active) {
      active.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    }
  }, [value, pathname]);

  return (
    <div
      ref={wrapRef}
      className="admin-tabs-wrap"
      style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", maxWidth: "100%", minWidth: 0 }}
    >
      <GlassTabs
        aria-label="Admin bo'limlari"
        value={value}
        onValueChange={(v) => router.push(v)}
        options={TABS}
        size="sm"
      />
    </div>
  );
}
