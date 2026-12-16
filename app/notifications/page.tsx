import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getLang, t } from "@/lib/lang";
import { getNotifications } from "@/lib/queries";
import { markAllNotificationsReadAction } from "@/lib/actions/user";
import { formatNumber, timeAgo } from "@/lib/format";

export const metadata: Metadata = { title: "Bildirishnomalar" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const lang = await getLang();
  const d = t(lang);
  const items = await getNotifications(user.id);

  return (
    <div className="container">
      <div className="row spread" style={{ marginBottom: 14 }}>
        <h1 className="h2" style={{ margin: 0 }}>
          {lang === "en" ? "Notifications" : "Bildirishnomalar"}
        </h1>
        <div className="row">
          <form action={markAllNotificationsReadAction}>
            <button type="submit" className="btn btn-sm">
              {lang === "en" ? "Mark all read" : "Hammasini o'qildi"}
            </button>
          </form>
          <Link href="/" className="btn btn-sm">
            ← {d.nav_home}
          </Link>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="empty">
          <h3>{lang === "en" ? "No notifications" : "Bildirishnoma yo'q"}</h3>
        </div>
      ) : (
        <div className="stack">
          {items.map((n: any) => (
            <div
              key={n.id}
              className={"panel glass-soft" + (n.read ? "" : " notification-unread")}
              style={{ textDecoration: "none", color: "inherit" }}
            >
              {n.link ? (
                <Link href={n.link} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
                  <b style={{ display: "block" }}>{n.title}</b>
                  {n.body && <div className="small muted" style={{ marginTop: 4 }}>{n.body}</div>}
                  <div className="small dim" style={{ marginTop: 6 }}>{timeAgo(Number(n.created_at), lang)}</div>
                </Link>
              ) : (
                <>
                  <b style={{ display: "block" }}>{n.title}</b>
                  {n.body && <div className="small muted" style={{ marginTop: 4 }}>{n.body}</div>}
                  <div className="small dim" style={{ marginTop: 6 }}>{timeAgo(Number(n.created_at), lang)}</div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
