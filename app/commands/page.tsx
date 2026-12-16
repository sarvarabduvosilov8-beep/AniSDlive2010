import Link from "next/link";
import { getLang } from "@/lib/lang";
import { COMMANDS } from "@/lib/telegram";

export default async function CommandsPage() {
  const lang = await getLang();
  return (
    <div className="container">
      <div className="row spread" style={{ marginBottom: 14 }}>
        <h1 className="h2" style={{ margin: 0 }}>
          {lang === "en" ? "Bot commands" : "Bot buyruqlari"}
        </h1>
        <Link href="/" className="btn btn-sm">
          ← {lang === "en" ? "Home" : "Bosh sahifa"}
        </Link>
      </div>
      <p className="muted small" style={{ marginBottom: 14 }}>
        {lang === "en"
          ? "All commands available in @AniSDlive Telegram bot."
          : "@AniSDlive Telegram botidagi barcha buyruqlar."}
      </p>
      <div className="panel glass-soft">
        <div className="stack" style={{ gap: 6 }}>
          {COMMANDS.map(([cmd, desc]) => (
            <div key={cmd} className="row" style={{ justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <code style={{ color: "var(--accent)", fontWeight: 700 }}>/{cmd}</code>
              <span className="small muted" style={{ flex: 1, textAlign: "right" }}>{desc}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ marginTop: 14 }}>
        <a href="https://t.me/AniSDliveBot" target="_blank" rel="noreferrer" className="btn btn-primary">
          🤖 {lang === "en" ? "Open bot" : "Botni ochish"}
        </a>
      </div>
    </div>
  );
}
