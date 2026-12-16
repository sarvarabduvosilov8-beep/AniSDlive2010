import Link from "next/link";
import type { Metadata } from "next";
import { getLang, t } from "@/lib/lang";
import { adminExists } from "@/lib/auth";
import { setupAction } from "@/lib/actions/auth";

export const metadata: Metadata = { title: "Birinchi admin" };

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string }>;
}) {
  const sp = await searchParams;
  const lang = await getLang();
  const d = t(lang);
  const taken = await adminExists();

  const errors: Record<string, string> = {
    username: d.err_username,
    short: d.err_short,
    match: d.err_match,
  };
  const err = sp.e ? errors[sp.e] : null;

  return (
    <div className="container">
      <div className="auth-card glass">
        <h1 className="h2" style={{ marginBottom: 4 }}>
          {d.setup_title}
        </h1>
        <p className="small muted" style={{ marginTop: 0, marginBottom: 18 }}>
          {d.setup_sub}
        </p>

        {taken ? (
          <div className="note">{d.setup_closed}</div>
        ) : (
          <>
            {err && <div className="note note-error">{err}</div>}
            <form action={setupAction}>
              <div className="field">
                <label className="label" htmlFor="username">
                  {d.username}
                </label>
                <input
                  id="username"
                  name="username"
                  className="input"
                  defaultValue="Sarvar2010"
                  autoComplete="username"
                  required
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
                {d.setup_btn}
              </button>
            </form>
          </>
        )}

        <div className="divider" />
        <Link href="/" className="small muted">
          ← {d.nav_home}
        </Link>
      </div>
    </div>
  );
}
