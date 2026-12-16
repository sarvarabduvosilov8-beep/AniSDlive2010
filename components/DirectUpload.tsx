"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveUploadedEpisodeAction } from "@/lib/actions/storage";

function fmtMb(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  return `${Math.round(bytes / 1024 ** 2)} MB`;
}

/**
 * Katta fayllar uchun: brauzer → Google Drive (resumable upload).
 * Fayl serverdan o'tmaydi, shuning uchun 100 MB / 128 MB Worker limitlari
 * to'sqinlik qilmaydi (399 MB, 1 GB va hokazo).
 */
export default function DirectUpload({ animeId }: { animeId: number }) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [number, setNumber] = useState("");
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("");
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  const [state, setState] = useState<{ kind: "idle" | "ok" | "err"; text: string }>({
    kind: "idle",
    text: "",
  });

  async function upload() {
    if (busy) return;
    if (!file) {
      setState({ kind: "err", text: "Avval video faylni tanlang." });
      return;
    }
    setBusy(true);
    setProgress(0);
    setState({ kind: "idle", text: "Drive sessiyasi yaratilmoqda…" });
    try {
      const res = await fetch("/api/drive/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: file.name,
          mimeType: file.type || "video/mp4",
          size: file.size,
        }),
      });
      const j: any = await res.json().catch(() => ({}));
      if (!res.ok || !j?.sessionUrl) {
        throw new Error(j?.error || `Sessiya yaratilmadi (HTTP ${res.status})`);
      }

      setState({ kind: "idle", text: `Yuklanmoqda… (${fmtMb(file.size)})` });
      const uploaded: any = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", j.sessionUrl);
        xhr.setRequestHeader("Content-Type", file.type || "video/mp4");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100));
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText || "{}"));
            } catch {
              resolve({});
            }
          } else {
            reject(
              new Error(`Drive xatosi ${xhr.status}: ${String(xhr.responseText || "").slice(0, 300)}`)
            );
          }
        };
        xhr.onerror = () => reject(new Error("Tarmoq xatosi — fayl yuklanmadi. Internetni tekshirib qayta urinib ko'ring."));
        xhr.send(file);
      });

      const fileId = uploaded?.id;
      if (!fileId) throw new Error("Google Drive fayl ID qaytarmadi");

      setState({ kind: "idle", text: "Qism saqlanmoqda…" });
      const r = await saveUploadedEpisodeAction({
        animeId,
        number: number ? Number(number) : null,
        title,
        duration: duration ? Number(duration) : null,
        fileId,
        size: file.size,
        mimeType: file.type || "video/mp4",
        name: file.name,
      });
      if (!r.ok) throw new Error(r.error || "Saqlashda xatolik");

      setState({ kind: "ok", text: `✅ ${r.episodeNumber}-qism Google Drive'ga yuklandi va qo'shildi.` });
      setFile(null);
      setProgress(0);
      setInputKey((k) => k + 1);
      router.refresh();
    } catch (e: any) {
      setState({ kind: "err", text: String(e?.message || e) });
    } finally {
      setBusy(false);
    }
  }

  const color = state.kind === "ok" ? "#22c55e" : state.kind === "err" ? "#ef4444" : "var(--muted, #9ca3af)";

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="filters">
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="du_number">
            Qism raqami (bo'sh = avtomatik)
          </label>
          <input
            id="du_number"
            type="number"
            min={1}
            className="input"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="du_title">
            Qism nomi
          </label>
          <input
            id="du_title"
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label className="label" htmlFor="du_duration">
            Davomiylik (daqiqa)
          </label>
          <input
            id="du_duration"
            type="number"
            min={1}
            className="input"
            value={duration}
            onChange={(e) => setDuration(e.target.value)}
          />
        </div>
      </div>

      <div className="field" style={{ marginBottom: 0 }}>
        <label className="label" htmlFor="du_file">
          Video fayl (Google Drive'ga to'g'ridan-to'g'ri — hajm chegarasi amalda yo'q)
        </label>
        <input
          key={inputKey}
          id="du_file"
          type="file"
          accept="video/*,audio/*"
          className="input"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
        {file && (
          <div className="small dim" style={{ marginTop: 4 }}>
            {file.name} · {fmtMb(file.size)}
          </div>
        )}
      </div>

      {busy && (
        <div>
          <div className="usage-track" style={{ height: 8 }}>
            <div
              className="usage-fill"
              style={{ width: `${progress}%`, background: "var(--accent, #8b5cf6)" }}
            />
          </div>
          <div className="small dim" style={{ marginTop: 4 }}>
            {progress}%
          </div>
        </div>
      )}

      <div className="row" style={{ gap: 8, alignItems: "center" }}>
        <button type="button" className="btn btn-primary btn-sm" onClick={upload} disabled={busy}>
          {busy ? "Yuklanmoqda…" : "☁️ Drive'ga yuklash"}
        </button>
        {state.text && (
          <span className="small" style={{ color }}>
            {state.text}
          </span>
        )}
      </div>
    </div>
  );
}
