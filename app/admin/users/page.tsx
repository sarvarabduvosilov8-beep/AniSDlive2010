import { q } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { grantAdminAction, updateUserAction } from "@/lib/actions/admin";

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string }>;
}) {
  const sp = await searchParams;
  const admin = await requireAdmin();

  const rows = await q<any>(
    `SELECT u.id, u.username, u.role, u.blocked, u.created_at, u.tg_id, u.tg_username,
            (SELECT COUNT(*) FROM comments c WHERE c.user_id = u.id) AS comments,
            (SELECT COUNT(*) FROM favorites f WHERE f.user_id = u.id) AS favorites
       FROM users u ORDER BY u.created_at DESC`
  );

  return (
    <div className="panel glass">
      <div className="row spread" style={{ marginBottom: 12 }}>
        <div className="h3" style={{ margin: 0 }}>
          Foydalanuvchilar ({rows.length})
        </div>
        <span className="small dim">
          Bloklash · admin qilish · o&apos;chirish — har bir foydalanuvchi ostida
        </span>
      </div>

      {sp.ok === "admin" && <div className="note note-ok">Admin huquqi berildi ✅</div>}
      {sp.ok === "demoted" && <div className="note note-ok">Admin huquqi olib tashlandi</div>}
      {sp.ok && !["admin", "demoted"].includes(sp.ok) && (
        <div className="note note-ok">Bajarildi ✅</div>
      )}
      {sp.e === "self" && <div className="note note-error">O&apos;zingizni admin huquqidan mahrum qila olmaysiz.</div>}
      {sp.e === "empty" && <div className="note note-error">ID yoki username kiriting.</div>}
      {sp.e === "notfound" && <div className="note note-error">Bunday foydalanuvchi topilmadi (ID, @username yoki Telegram ID).</div>}

      <div className="panel glass" style={{ marginBottom: 14 }}>
        <div className="h3" style={{ marginTop: 0 }}>
          ID orqali admin huquqi berish
        </div>
        <p className="small muted" style={{ marginTop: 0 }}>
          Foydalanuvchi <b>ID</b>si (masalan <code>b3f1…</code>), <b>@username</b> yoki <b>Telegram ID</b>ini
          kiriting. O&apos;zi admin bo&apos;lgach, u ham anime qo&apos;shishi, qism yuklashi va botda
          «📢 Kanalga post» qilishi mumkin bo&apos;ladi.
        </p>
        <form action={grantAdminAction} className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <input name="who" className="input" placeholder="ID yoki @username" style={{ maxWidth: 320 }} required />
          <select name="role" className="input" defaultValue="admin" style={{ maxWidth: 220 }}>
            <option value="admin">Admin qilish</option>
            <option value="user">Admin huquqini olish</option>
          </select>
          <button type="submit" className="btn btn-primary btn-sm">
            🛠 Qo&apos;llash
          </button>
        </form>
      </div>

      {rows.length === 0 && <div className="empty">Hozircha foydalanuvchi yo&apos;q.</div>}

      <div className="user-list">
        {rows.map((u) => (
          <div key={u.id} className={"user-card" + (u.blocked ? " blocked" : "")}>
            <div className="user-row">
              <span className="avatar">{(u.username || "?").slice(0, 2).toUpperCase()}</span>
              <div className="user-info">
                <div className="user-name">
                  @{u.username}
                  {u.id === admin.id && <span className="tag">siz</span>}
                  {u.role === "admin" && <span className="tag tag-admin">admin</span>}
                  {u.blocked ? <span className="tag tag-danger">bloklangan</span> : null}
                </div>
                <div className="user-sub">
                  <span>💬 {u.comments}</span>
                  <span>⭐ {u.favorites}</span>
                  <span>📅 {formatDate(u.created_at)}</span>
                  <span className="user-tg">
                    {u.tg_username ? "@" + u.tg_username : u.tg_id ? "tg:" + u.tg_id : "Telegram yo'q"}
                  </span>
                </div>
              </div>
            </div>

            {u.id !== admin.id && (
              <div className="user-actions">
                <form action={updateUserAction}>
                  <input type="hidden" name="id" value={u.id} />
                  <input type="hidden" name="action" value={u.blocked ? "unblock" : "block"} />
                  <button type="submit" className="btn btn-sm">
                    {u.blocked ? "✅ Blokdan chiqarish" : "🚫 Bloklash"}
                  </button>
                </form>
                <form action={updateUserAction}>
                  <input type="hidden" name="id" value={u.id} />
                  <input type="hidden" name="action" value={u.role === "admin" ? "user" : "admin"} />
                  <button type="submit" className="btn btn-sm">
                    {u.role === "admin" ? "👤 Oddiy foydalanuvchi" : "🛠 Admin qilish"}
                  </button>
                </form>
                <form action={updateUserAction}>
                  <input type="hidden" name="id" value={u.id} />
                  <input type="hidden" name="action" value="delete" />
                  <button type="submit" className="btn btn-sm btn-danger">
                    🗑 O&apos;chirish
                  </button>
                </form>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="small dim" style={{ marginTop: 12 }}>
        O&apos;chirilgan foydalanuvchining izohlari, sevimlilari va sessiyalari ham tozalanadi.
      </div>
    </div>
  );
}
