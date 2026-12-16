"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Lang } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import type { SessionUser } from "@/lib/auth";
import LangSwitch from "./LangSwitch";
import { IconSearch } from "./icons";

export default function TopBar({
  user,
  lang,
  unread,
}: {
  user: SessionUser | null;
  lang: Lang;
  unread?: number;
}) {
  const d = t(lang);
  const pathname = usePathname() || "/";

  const links = [
    { href: "/", label: d.nav_home },
    { href: "/browse", label: d.nav_browse },
    { href: "/browse?format=Movie", label: lang === "en" ? "Movies" : "Filmlar" },
    { href: "/browse?sort=views", label: d.nav_top },
    { href: "/genres", label: d.nav_genres },
    { href: "/reviews", label: d.nav_community },
    { href: "https://t.me/AniSDlive", label: "📢 Kanal" },
  ];

  return (
    <header className="topbar-wrap">
      <div className="container">
        <div className="topbar glass">
          <Link href="/" className="brand">
            <img className="brand-logo" src="/logo.jpg" alt="AniSDlive" width={34} height={34} />
            AniSDlive
          </Link>
          <nav className="nav-links">
            {links.map((l) => {
              const active =
                l.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(l.href.split("?")[0]) && l.href !== "/browse?sort=views";
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={"nav-link" + (active ? " active" : "")}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>
          <form action="/browse" className="search-mini search-center" role="search">
            <IconSearch className="small" />
            <input name="q" placeholder={d.search_placeholder} aria-label={d.search_placeholder} />
          </form>
          <div className="topbar-right">
            <LangSwitch lang={lang} />
            {user && (
              <Link href="/notifications" className="btn btn-sm" style={{ position: "relative" }}>
                🔔
                {(unread || 0) > 0 && (
                  <span
                    style={{
                      position: "absolute",
                      top: -4,
                      right: -4,
                      background: "var(--red, #ef4444)",
                      color: "#fff",
                      fontSize: 10,
                      fontWeight: 700,
                      borderRadius: 999,
                      minWidth: 16,
                      height: 16,
                      display: "grid",
                      placeItems: "center",
                      padding: "0 4px",
                    }}
                  >
                    {unread}
                  </span>
                )}
              </Link>
            )}
            {user?.role === "admin" && (
              <Link href="/admin" className="btn btn-sm">
                {d.nav_admin}
              </Link>
            )}
            {user ? (
              <Link href="/me" className="btn btn-sm" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {user.avatar_id ? (
                  <img className="user-avatar-mini" src={`/api/poster/${user.avatar_id}`} alt="" />
                ) : null}
                {user.username}
              </Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-sm hide-xs">
                  {d.nav_login}
                </Link>
                <Link href="/signup" className="btn btn-primary btn-sm">
                  {d.nav_signup}
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
