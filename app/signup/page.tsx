import Link from "next/link";
import type { Metadata } from "next";
import { getLang, t } from "@/lib/lang";
import { signupAction } from "@/lib/actions/auth";

export const metadata: Metadata = { title: "Ro'yxatdan o'tish" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string }>;
}) {
  const sp = await searchParams;
  const lang = await getLang();
  const d = t(lang);

  const errors: Record<string, string> = {
    username: d.err_username,
    short: d.err_short,
    match: d.err_match,
    exists: d.err_exists,
  };
  const err = sp.e ? errors[sp.e] : null;

  return (
    <div className="container">
      <div className="auth-card glass">
        <h1 className="h2" style={{ marginBottom: 4 }}>
          {d.signup_title}
        </h1>
        <p className="small muted" style={{ marginTop: 0, marginBottom: 18 }}>
          {d.signup_sub}
        </p>

        {err && <div className="note note-error">{err}</div>}

        <form action={signupAction}>
          <div className="field">
            <label className="label" htmlFor="username">
              {d.username}
            </label>
            <input
              id="username"
              name="username"
              className="input"
              autoComplete="username"
              pattern="[A-Za-z0-9_.]{3,24}"
              title={d.err_username}
              required
            />
            <span className="hint">{d.err_username}</span>
          </div>
          <div className="field">
            <label className="label" htmlFor="email">
              {d.email_optional}
            </label>
            <input id="email" name="email" type="email" className="input" autoComplete="email" />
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
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="password2">
              {d.password2}
            </label>
            <input
              id="password2"
              name="password2"
              type="password"
              className="input"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block">
            {d.signup_btn}
          </button>
        </form>

        <div className="divider" />
        <div className="row spread small">
          <span className="muted">{d.have_account}</span>
          <Link href="/login" className="btn btn-sm">
            {d.login_btn}
          </Link>
        </div>
      </div>
    </div>
  );
}
