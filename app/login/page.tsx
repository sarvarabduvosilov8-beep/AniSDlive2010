import Link from "next/link";
import type { Metadata } from "next";
import { getLang, t } from "@/lib/lang";
import { loginAction } from "@/lib/actions/auth";

export const metadata: Metadata = { title: "Kirish" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; next?: string }>;
}) {
  const sp = await searchParams;
  const lang = await getLang();
  const d = t(lang);
  const next = sp.next && sp.next.startsWith("/") ? sp.next : "/";

  const errors: Record<string, string> = {
    bad: d.err_bad_login,
    blocked: d.err_blocked,
    setup: d.setup_closed,
    changed: d.saved,
  };
  const err = sp.e ? errors[sp.e] : null;

  return (
    <div className="container">
      <div className="auth-card glass">
        <h1 className="h2" style={{ marginBottom: 4 }}>
          {d.login_title}
        </h1>
        <p className="small muted" style={{ marginTop: 0, marginBottom: 18 }}>
          {d.login_sub}
        </p>

        {err && (
          <div className={"note " + (sp.e === "changed" ? "note-ok" : "note-error")}>{err}</div>
        )}

        <form action={loginAction}>
          <input type="hidden" name="next" value={next} />
          <div className="field">
            <label className="label" htmlFor="username">
              {d.username}
            </label>
            <input
              id="username"
              name="username"
              className="input"
              autoComplete="username"
              required
              autoFocus
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="password">
              {d.password}
            </label>
            <input
              id="password"
              name="password"
              type="password"
              className="input"
              autoComplete="current-password"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block">
            {d.login_btn}
          </button>
        </form>

        <div className="divider" />
        <div className="row spread small">
          <span className="muted">{d.no_account}</span>
          <Link href="/signup" className="btn btn-sm">
            {d.signup_btn}
          </Link>
        </div>
      </div>
    </div>
  );
}
