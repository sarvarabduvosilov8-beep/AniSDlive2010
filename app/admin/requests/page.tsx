import { q } from "@/lib/db";
import { timeAgo } from "@/lib/format";
import { deleteRequestAction, setRequestStatusAction } from "@/lib/actions/admin";

const STATUS_LABEL: Record<string, string> = {
  new: "Yangi",
  in_progress: "Jarayonda",
  done: "Qo'shildi",
  rejected: "Rad etildi",
};

export default async function AdminRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string }>;
}) {
  const sp = await searchParams;
  const rows = await q<any>(
    `SELECT r.id, r.title, r.note, r.status, r.created_at, r.tg_username,
            u.username
       FROM requests r LEFT JOIN users u ON u.id = r.user_id
      ORDER BY CASE r.status WHEN 'new' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, r.created_at DESC
      LIMIT 200`
  );

  return (
    <div className="panel glass">
      <div className="h3">Anime so'rovlari ({rows.length})</div>
      {sp.ok && <div className="note note-ok">Saqlandi ✅</div>}

      {rows.length === 0 ? (
        <p className="small muted">Hozircha so'rov yo'q.</p>
      ) : (
        <div className="stack">
          {rows.map((r) => (
            <div key={r.id} className="comment" style={{ marginBottom: 0 }}>
              <div className="comment-head">
                <b>{r.title}</b>
                <span className="stat-pill" style={{ padding: "2px 9px", fontSize: 11 }}>
                  {STATUS_LABEL[r.status] || r.status}
                </span>
                <span className="small dim">
                  · {r.username ? "@" + r.username : r.tg_username ? "@" + r.tg_username : "mehmon"} ·{" "}
                  {timeAgo(Number(r.created_at))}
                </span>
                <div className="row-actions" style={{ marginLeft: "auto" }}>
                  {["new", "in_progress", "done", "rejected"].map((s) => (
                    <form action={setRequestStatusAction} key={s}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="status" value={s} />
                      <button type="submit" className="btn btn-sm">
                        {STATUS_LABEL[s]}
                      </button>
                    </form>
                  ))}
                  <form action={deleteRequestAction}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className="btn btn-sm btn-danger">
                      ✕
                    </button>
                  </form>
                </div>
              </div>
              {r.note && <div className="small muted">{r.note}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
