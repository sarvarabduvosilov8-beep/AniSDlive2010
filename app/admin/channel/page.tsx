"use client";
import { useState } from "react";

export default function AdminChannelPage() {
  const [text, setText] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setMsg("");
    const res = await fetch("/api/admin/channel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, imageUrl }),
    });
    const j = await res.json().catch(() => ({}));
    setMsg(res.ok ? "✅ Kanalga yuborildi" : j?.error || "Xatolik");
    setBusy(false);
  }

  return (
    <div className="stack">
      <div className="panel glass">
        <div className="h3">📢 Kanalga yuborish (@AniSDlive)</div>
        <p className="small muted">
          Bu yerda istalgan matn va rasmni public kanalga yuborishingiz mumkin. Dilnura AI ham shu kanalga yubora oladi.
        </p>
        <div className="field">
          <label className="label">Matn</label>
          <textarea
            className="input"
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Xabar matni (HTML qo'llab-quvvatlanadi)"
          />
        </div>
        <div className="field">
          <label className="label">Rasm URL (ixtiyoriy)</label>
          <input
            className="input"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://..."
          />
        </div>
        <button className="btn btn-primary btn-sm" onClick={send} disabled={busy}>
          {busy ? "Yuborilmoqda…" : "Yuborish"}
        </button>
        {msg && <div className="note" style={{ marginTop: 10 }}>{msg}</div>}
      </div>
    </div>
  );
}
