"use client";

import { useState, useEffect } from "react";
import Link from "next/link";

type Msg = { role: "user" | "assistant"; content: string };

function renderContent(content: string) {
  const parts = content.split(/(!\[[^\]]*\]\([^)]+\))/g);
  return parts.map((part, idx) => {
    const m = part.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (m) {
      return (
        <img
          key={idx}
          src={m[2]}
          alt={m[1] || "rasm"}
          style={{ maxWidth: "100%", borderRadius: 8, marginTop: 8, display: "block" }}
        />
      );
    }
    // Auto-detect bare image URLs (pollinations/quickchart)
    const urlMatch = part.match(/(https?:\/\/[^\s]+(?:pollinations|quickchart)[^\s]*)/);
    if (urlMatch) {
      const before = part.slice(0, urlMatch.index);
      const url = urlMatch[1];
      const after = part.slice((urlMatch.index || 0) + url.length);
      return (
        <span key={idx}>
          {before}
          <img src={url} alt="rasm" style={{ maxWidth: "100%", borderRadius: 8, marginTop: 8, display: "block" }} />
          {after}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function AdminAIPage() {
  const [password, setPassword] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [aiKey, setAiKey] = useState("");
  const [aiModel, setAiModel] = useState("openai/gpt-oss-120b");
  const [aiUrl, setAiUrl] = useState("https://api.groq.com/openai/v1");
  const [sertixAiToken, setSertixAiToken] = useState("");
  const [settingsMsg, setSettingsMsg] = useState("");
  const [webhookMsg, setWebhookMsg] = useState("");

  async function loadSettings() {
    const res = await fetch("/api/admin/ai/settings");
    if (res.ok) {
      const j = await res.json();
      setAiModel(j.model || "openai/gpt-oss-120b");
      setAiUrl(j.baseUrl || "https://api.groq.com/openai/v1");
    }
  }
  async function registerWebhook() {
    setWebhookMsg("");
    const res = await fetch("/api/telegram-sertix-ai/setup", { method: "POST" });
    const j = await res.json().catch(() => ({}));
    if (res.ok && j?.ok) setWebhookMsg("✅ Sertix-AI webhook ulandi");
    else setWebhookMsg(j?.description || j?.error || "Xatolik");
  }

  async function saveSettings() {
    setSettingsMsg("");
    const res = await fetch("/api/admin/ai/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ key: aiKey, model: aiModel, baseUrl: aiUrl, sertixAiToken }),
    });
    const j = await res.json();
    if (res.ok) setSettingsMsg("✅ Saqlandi");
    else setSettingsMsg(j?.error || "Xatolik");
  }

  async function send() {
    if (!input.trim() || loading) return;
    const userMsg: Msg = { role: "user", content: input.trim() };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/ai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password, messages: next }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "Xatolik");
        return;
      }
      setMessages([...next, { role: "assistant", content: json.reply || "" }]);
      if (!unlocked) setUnlocked(true);
    } catch (e: any) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (unlocked) loadSettings();
  }, [unlocked]);

  if (!unlocked) {
    return (
      <div className="panel glass" style={{ maxWidth: 420, margin: "40px auto" }}>
        <h2 className="h3">🤖 Sertix-AI — parol</h2>
        <p className="small dim">AI bo'limiga kirish uchun alohida parolni kiriting.</p>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="AI parol"
          className="input"
          style={{ width: "100%", marginTop: 8 }}
        />
        <button
          className="btn btn-primary"
          style={{ marginTop: 12, width: "100%" }}
          onClick={() => {
            if (password.length < 4) {
              setError("Parol kamida 4 belgi");
              return;
            }
            setUnlocked(true);
            setError("");
          }}
        >
          Kirish
        </button>
        {error ? <p className="small" style={{ color: "red", marginTop: 8 }}>{error}</p> : null}
        <p className="small dim" style={{ marginTop: 12 }}>
          Birinchi marta kiritgan parolingiz saqlanadi.
        </p>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="panel glass">
        <div className="row spread">
          <h2 className="h3" style={{ margin: 0 }}>🤖 Sertix-AI — AI yordamchi</h2>
          <Link href="/admin" className="btn btn-sm">← Admin</Link>
        </div>
        <p className="small dim">
          Buyruq bering: statistika, yomon izohlarni o'chirish, anime o'chirish, xatolikni tahlil qilish.
        </p>
      </div>

      <div className="panel glass">
        <div className="row spread">
          <div className="h3" style={{ margin: 0 }}>⚙️ AI sozlamalari (bepul: Groq)</div>
          <button className="btn btn-sm" onClick={() => setShowSettings((v) => !v)}>
            {showSettings ? "Yopish" : "Ochish"}
          </button>
        </div>
        {showSettings ? (
          <div className="stack" style={{ marginTop: 10 }}>
            <input
              value={aiKey}
              onChange={(e) => setAiKey(e.target.value)}
              placeholder="API kalit (Groq: gsk_...)"
              className="input"
              style={{ width: "100%" }}
            />
            <input
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              placeholder="Model (llama-3.3-70b-versatile)"
              className="input"
              style={{ width: "100%" }}
            />
            <input
              value={aiUrl}
              onChange={(e) => setAiUrl(e.target.value)}
              placeholder="Base URL (https://api.groq.com/openai/v1)"
              className="input"
              style={{ width: "100%" }}
            />
            <input
              value={sertixAiToken}
              onChange={(e) => setSertixAiToken(e.target.value)}
              placeholder="Sertix-AI Telegram bot token (BotFather'dan)"
              className="input"
              style={{ width: "100%" }}
            />
            <button className="btn btn-sm" onClick={registerWebhook} type="button">
              🔗 Sertix-AI webhook'ni ulash
            </button>
            {webhookMsg && <div className="small" style={{ marginTop: 4 }}>{webhookMsg}</div>}
            <div className="row" style={{ gap: 8 }}>
              <button className="btn btn-primary btn-sm" onClick={saveSettings}>
                Saqlash
              </button>
              <span className="small dim">{settingsMsg}</span>
            </div>
            <p className="small dim">
              Bepul kalit: https://console.groq.com → API Keys. Boshqa OpenAI-compatible provayder ham ishlaydi (Gemini, OpenRouter).
            </p>
          </div>
        ) : null}
      </div>

      <div className="panel glass" style={{ minHeight: 300, maxHeight: 500, overflowY: "auto" }}>
        {messages.length === 0 ? (
          <p className="small dim">Salom! Nima qilay? Masalan: "statistika ko'rsat", "so'nggi izohlarni ko'rsat", "12-izohni o'chir".</p>
        ) : (
          messages.map((m, i) => (
            <div key={i} style={{ marginBottom: 12, textAlign: m.role === "user" ? "right" : "left" }}>
              <div
                className="glass"
                style={{
                  display: "inline-block",
                  padding: "8px 12px",
                  borderRadius: 8,
                  maxWidth: "80%",
                  whiteSpace: "pre-wrap",
                }}
              >
                {renderContent(m.content)}
              </div>
            </div>
          ))
        )}
        {loading ? <p className="small dim">AI javob bermoqda…</p> : null}
        {error ? <p className="small" style={{ color: "red" }}>{error}</p> : null}
      </div>

      <div className="row" style={{ gap: 8 }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") send();
          }}
          placeholder="Buyruq yozing…"
          className="input"
          style={{ flex: 1 }}
          disabled={loading}
        />
        <button className="btn btn-primary" onClick={send} disabled={loading || !input.trim()}>
          Yuborish
        </button>
      </div>
      <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: "wrap" }}>
        {[
          "Statistika ko'rsat",
          "So'nggi xatoliklar",
          "Eng ko'p ko'rilgan animelar",
          "Rasm yarat: cute anime cat",
          "Kanalga test post yubor",
        ].map((q) => (
          <button key={q} className="btn btn-sm" onClick={() => setInput(q)}>
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}