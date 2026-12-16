"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import type { SessionUser } from "@/lib/auth";
import { IconGrid, IconHome, IconShield, IconUser, IconFire } from "./icons";

export default function BottomNav({
  user,
  lang,
}: {
  user: SessionUser | null;
  lang: Lang;
}) {
  const d = t(lang);
  const pathname = usePathname() || "/";

  const items = [
    { href: "/", label: d.nav_home, icon: <IconHome /> },
    { href: "/browse", label: d.nav_browse, icon: <IconGrid /> },
    { href: "/browse?sort=views", label: d.nav_top, icon: <IconFire /> },
    { href: user ? "/me" : "/login", label: user ? d.nav_me : d.nav_login, icon: <IconUser /> },
  ];

  if (user?.role === "admin") {
    items.push({ href: "/admin", label: d.nav_admin, icon: <IconShield /> });
  }

  return (
    <nav className="bottom-nav glass">
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          className={pathname === it.href ? "active" : ""}
        >
          {it.icon}
          <span>{it.label}</span>
        </Link>
      ))}
    </nav>
  );
}
