"use client";
import { useEffect } from "react";

export default function ErrorReporter() {
  useEffect(() => {
    const send = (message: string, stack?: string) => {
      try {
        fetch("/api/errors", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ message, stack, url: location.href }),
          keepalive: true,
        });
      } catch {}
    };
    const onError = (e: ErrorEvent) => send(e.message || "Unknown error", e.error?.stack);
    const onRejection = (e: PromiseRejectionEvent) => send(String(e.reason?.message || e.reason || "Promise rejection"), e.reason?.stack);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
