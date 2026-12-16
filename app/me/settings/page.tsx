import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getLang, t } from "@/lib/lang";
import { removeAvatarAction, updateAvatarAction, updateOwnPasswordAction } from "@/lib/actions/auth";

export const metadata: Metadata = { title: "Sozlamalar" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; ok?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const lang = await getLang();
  const d = t(lang);

  const errors: Record<string, string> = {
    bad: "Joriy parol xato",
    short: d.err_short,
    match: d.err_match,
    avatar: "Rasm yuklanmadi — faqat rasm fayli (JPG/PNG/WebP) tanlang",
    "avatar-big": "Rasm juda katta — 3 MB dan kichik bo'lishi kerak",
  };
  const oks: Record<string, string> = {
    avatar: "Profil rasmi yangilandi ✅",
    "avatar-removed": "Profil rasmi o'chirildi",
  };

  return (
    <div className="container">
      <div className="auth-card glass">
        <div className="row spread" style={{ marginBottom: 14 }}>
          <h1 className="h2">Sozlamalar</h1>
          <Link href="/me" className="small muted">
            ← {d.profile}
          </Link>
        </div>

        <div className="small dim" style={{ marginBottom: 16 }}>
          @{user.username}
        </div>

        {sp.ok && <div className="note note-ok">{oks[sp.ok] || "Bajarildi ✅"}</div>}
        {sp.e && <div className="note note-error">{errors[sp.e] || "Xatolik"}</div>}

        <div className="panel glass" style={{ marginBottom: 16 }}>
          <div className="h3" style={{ marginTop: 0 }}>
            Profil rasmi
          </div>
          <div className="row" style={{ gap: 12, alignItems: "center", marginBottom: 10 }}>
            {user.avatar_id ? (
              <img className="profile-avatar" src={`/api/poster/${user.avatar_id}`} alt="avatar" />
            ) : (
              <span className="avatar" style={{ width: 64, height: 64, fontSize: 22 }}>
                {user.username.slice(0, 2).toUpperCase()}
              </span>
            )}
            <div className="small muted">
              JPG, PNG yoki WebP · maksimal 3 MB. Rasm saytning yuqori panelida va profilingizda
              ko&apos;rinadi.
            </div>
          </div>
          <form action={updateAvatarAction} className="stack" style={{ gap: 8 }}>
            <input
              type="file"
              name="avatar"
              accept="image/png,image/jpeg,image/webp"
              className="input"
              required
            />
            <button type="submit" className="btn btn-primary btn-sm">
              ⬆️ Rasm yuklash
            </button>
          </form>
          {user.avatar_id && (
            <form action={removeAvatarAction} style={{ marginTop: 8 }}>
              <button type="submit" className="btn btn-sm btn-danger">
                🗑 Rasmni o&apos;chirish
              </button>
            </form>
          )}
        </div>

        <div className="h3">Parolni o&apos;zgartirish</div>
        <form action={updateOwnPasswordAction}>
          <div className="field">
            <label className="label" htmlFor="current">
              Joriy parol
            </label>
            <input id="current" name="current" type="password" className="input" required />
          </div>
          <div className="field">
            <label className="label" htmlFor="password">
              {d.password}
            </label>
            <input id="password" name="password" type="password" className="input" minLength={8} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="password2">
              {d.password2}
            </label>
            <input id="password2" name="password2" type="password" className="input" minLength={8} required />
          </div>
          <button type="submit" className="btn btn-primary btn-block">
            {d.save}
          </button>
        </form>
      </div>
    </div>
  );
}
