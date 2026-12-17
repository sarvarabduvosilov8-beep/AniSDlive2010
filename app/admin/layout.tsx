import Link from "next/link";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getLang } from "@/lib/lang";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireAdmin();
  const lang = await getLang();

  const links = [
    { href: "/admin", label: "📊 Dashboard" },
    { href: "/admin/stats", label: "📈 Statistika" },
    { href: "/admin/anime", label: "🎬 Animelar" },
    { href: "/admin/anime/new", label: "➕ Anime qo'shish" },
    { href: "/admin/comments", label: "💬 Izohlar" },
    { href: "/admin/users", label: "👥 Foydalanuvchilar" },
    { href: "/admin/requests", label: "📨 So'rovlar" },
    { href: "/admin/settings", label: "⚙️ Sozlamalar" },
    { href: "/admin/settings#import", label: "🤖 Yordamchi bot" },
    { href: "/admin/settings#seasons", label: "🎬 Fasllar" },
    { href: "/admin/settings#ai", label: "🧠 AI (Groq)" },
    { href: "/admin/storage", label: "🗂 Storage" },
    { href: "/admin/ai", label: "🤖 Sertix-AI" },
    { href: "/admin/channel", label: "📢 Kanalga yuborish" },
  ];

  return (
    <div className="container">
      <div className="row spread" style={{ marginBottom: 16 }}>
        <div>
          <h1 className="h2">Admin panel</h1>
          <div className="small dim">
            @{admin.username} · {lang.toUpperCase()}
          </div>
        </div>
        <div className="row">
          <Link href="/" className="btn btn-sm">
            Saytga
          </Link>
          <Link href="/me" className="btn btn-sm">
            Profil
          </Link>
        </div>
      </div>

      <div className="admin-shell">
        <aside className="admin-side glass">
          {links.map((l) => (
            <Link key={l.href} href={l.href}>
              {l.label}
            </Link>
          ))}
        </aside>
        <div style={{ minWidth: 0 }}>{children}</div>
      </div>
    </div>
  );
}
