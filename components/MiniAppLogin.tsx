"use client";

import { useEffect, useState } from "react";

declare global {
  interface Window {
    Telegram?: any;
  }
}

export default function MiniAppLogin() {
  const [state, setState] = useState<"loading" | "browser" | "error" | "done">("loading");
  const [message, setMessage] = useState("Telegram ma'lumotlari tekshirilmoqda…");

  useEffect(() => {
    document.body.classList.add("tg");
    const tg = window.Telegram?.WebApp;

    if (!tg) {
      setState("browser");
      return;
    }

    try {
      tg.ready();
      tg.expand?.();
      tg.setHeaderColor?.("#05060c");
      tg.setBackgroundColor?.("#05060c");
    } catch {}

    const initData: string = tg.initData || "";
    if (!initData) {
      setState("error");
      setMessage(
        "Telegram ma'lumotlari topilmadi. Mini App'ni botdagi «Mini App» tugmasi orqali oching."
      );
      return;
    }

    fetch("/api/tg/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ initData }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok) {
          setState("done");
          setMessage("Tayyor! Saytga o'tilmoqda…");
          const params = new URLSearchParams(window.location.search);
          const nextRaw = params.get("next") || "/";
          const next =
            nextRaw.startsWith("/") && !nextRaw.startsWith("//") ? nextRaw : "/";
          window.location.replace(next);
        } else {
          setState("error");
          setMessage("Kirish amalga oshmadi: " + (json?.error || "noma'lum xato"));
        }
      })
      .catch(() => {
        setState("error");
        setMessage("Server bilan aloqa xatosi.");
      });
  }, []);

  return (
    <div className="container">
      <div className="auth-card glass" style={{ textAlign: "center" }}>
        <div style={{ fontSize: 38, marginBottom: 8 }}>🎬</div>
        <h1 className="h2" style={{ marginBottom: 6 }}>
          AniSDlive
        </h1>
        <p className="small muted" style={{ marginTop: 0 }}>
          {message}
        </p>

        {state === "browser" && (
          <div className="note" style={{ marginTop: 14 }}>
            Bu sahifa Telegram Mini App uchun. Oddiy brauzerda{" "}
            <a href="/" style={{ color: "var(--fg)" }}>
              bosh sahifa
            </a>
            ga o'ting.
          </div>
        )}

        {state === "done" && <div className="note note-ok">Muvaffaqiyatli kirdingiz ✅</div>}
      </div>
    </div>
  );
}
