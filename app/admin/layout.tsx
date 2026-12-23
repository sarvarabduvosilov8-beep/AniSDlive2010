import Link from "next/link";
import "./glass.css";
import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getLang } from "@/lib/lang";
import AdminTabs from "@/components/AdminTabs";
import { GlassButton } from "@/components/liquid-glass";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireAdmin();
  const lang = await getLang();

  return (
    <div
      className="container"
      style={{ maxWidth: "100%", overflowX: "clip", minWidth: 0 }}
    >
      <div
        className="row spread"
        style={{
          marginBottom: 16,
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          minWidth: 0,
        }}
      >
        <div style={{ minWidth: 0, flex: "1 1 auto" }}>
          <h1 className="h2" style={{ margin: 0, lineHeight: 1.1 }}>
            Admin panel
          </h1>
          <div className="small dim" style={{ marginTop: 2, lineHeight: 1.3 }}>
            @{admin.username} · {lang.toUpperCase()}
          </div>
        </div>
        <div className="row" style={{ flexShrink: 0, gap: 8, flexWrap: "wrap" }}>
          <GlassButton asChild size="sm">
            <Link href="/">Saytga</Link>
          </GlassButton>
          <GlassButton asChild size="sm">
            <Link href="/me">Profil</Link>
          </GlassButton>
        </div>
      </div>

      <div
        className="admin-shell"
        style={{ maxWidth: "100%", overflowX: "clip", minWidth: 0 }}
      >
        <div style={{ minWidth: 0, width: "100%", maxWidth: "100%", overflowX: "clip" }}>
          <div style={{ marginBottom: 12, minWidth: 0, maxWidth: "100%" }}>
            <AdminTabs />
          </div>
          {children}
        </div>
      </div>
      <GlassToaster />
    </div>
  );
}