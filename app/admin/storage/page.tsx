import { q } from "@/lib/db";
import { STORAGE_LIMIT_BYTES } from "@/lib/storage";
import {
  PROVIDERS,
  isProviderAvailable,
  serverUploadLimitBytes,
  neonStatus,
} from "@/lib/storage-providers";
import {
  driveConfig,
  driveInfo,
  driveFileUrl,
  GDRIVE_BUCKET,
} from "@/lib/providers/google-drive";
import { saveDriveConfigAction, testDriveAction } from "@/lib/actions/storage";
import Link from "next/link";

function fmtBytes(bytes: number): string {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

function UsagePanel({
  title,
  subtitle,
  used,
  limit,
  extra,
  available,
  badge,
  children,
}: {
  title: string;
  subtitle?: string;
  used: number;
  limit: number;
  extra?: string;
  available: boolean;
  badge?: string;
  children?: React.ReactNode;
}) {
  const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
  const remaining = Math.max(0, limit - used);
  const tone = pct >= 90 ? "#ef4444" : pct >= 70 ? "#f59e0b" : "var(--accent, #8b5cf6)";
  return (
    <div className="usage-panel">
      <div className="usage-head">
        <div style={{ minWidth: 0 }}>
          <div className="usage-title">{title}</div>
          {subtitle && <div className="usage-sub">{subtitle}</div>}
        </div>
        <span className={`badge ${available ? "badge-ok" : "badge-err"}`}>
          {badge || (available ? "Sozlangan ✅" : "Sozlanmagan ❌")}
        </span>
      </div>

      <div className="usage-row">
        <span className="usage-label">Ishlatilgan</span>
        <span className="usage-value">
          {fmtBytes(used)} / {fmtBytes(limit)} · {pct.toFixed(0)}%
        </span>
      </div>
      <div className="usage-track">
        <div className="usage-fill" style={{ width: `${pct}%`, background: tone }} />
      </div>
      <div className="usage-row">
        <span className="usage-label">Qolgan</span>
        <span className="usage-value">{fmtBytes(remaining)}</span>
      </div>
      {extra && <div className="usage-foot">{extra}</div>}
      {children}
    </div>
  );
}

export default async function AdminStoragePage({
  searchParams,
}: {
  searchParams: Promise<{ drive?: string; dmsg?: string }>;
}) {
  const sp = await searchParams;
  const [files, buckets] = await Promise.all([
    q<any>("SELECT * FROM storage_files ORDER BY created_at DESC LIMIT 100"),
    q<{ bucket: string | null; s: number | null; n: number | null }>(
      "SELECT bucket, COALESCE(SUM(size), 0) AS s, COUNT(*) AS n FROM storage_files GROUP BY bucket"
    ),
  ]);

  const usage: Record<string, { bytes: number; files: number }> = {};
  for (const b of buckets) {
    if (!b.bucket) continue;
    usage[b.bucket] = { bytes: Number(b.s || 0), files: Number(b.n || 0) };
  }

  const storageProviders = PROVIDERS.filter((p) => p.kind === "storage");
  const databaseProviders = PROVIDERS.filter((p) => p.kind === "database");

  // Provayderlar mavjudligi (DB'dagi Drive sozlamalarini ham hisobga oladi)
  const availEntries = await Promise.all(
    storageProviders.map(async (p) => [p.id, await isProviderAvailable(p)] as const)
  );
  const avail: Record<string, boolean> = Object.fromEntries(availEntries);

  const gdrive = storageProviders.find((p) => p.id === "gdrive");
  const driveCfg = await driveConfig();
  const driveInfoRes = driveCfg ? await driveInfo() : null;
  const driveUsed = driveInfoRes?.ok
    ? Number(driveInfoRes.usageInDrive || 0)
    : usage[GDRIVE_BUCKET]?.bytes || 0;
  const driveLimit = driveInfoRes?.ok && driveInfoRes.limit ? driveInfoRes.limit : gdrive?.limitBytes || 0;

  const totalUsed =
    Object.entries(usage).reduce(
      (s, [bucket, v]) => (bucket === GDRIVE_BUCKET ? s + driveUsed : s + v.bytes),
      0
    ) || 0;
  const totalLimit = storageProviders.reduce((s, p) => s + p.limitBytes, 0);

  let neonInfo: any = null;
  const neon = databaseProviders.find((p) => p.id === "neon");
  if (neon && neon.available()) {
    try {
      neonInfo = await Promise.race([
        neonStatus(),
        new Promise((res) => setTimeout(() => res({ ok: false, error: "Vaqt tugadi" }), 8000)),
      ]);
    } catch {}
  }

  return (
    <div className="stack">
      <div className="panel glass">
        <div className="row spread" style={{ alignItems: "center" }}>
          <div>
            <div className="h2" style={{ marginBottom: 4 }}>
              Storage statistikasi
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Har bir storage alohida panelda — qancha joy ishlatilgani, qanchasi qolgani va
              yuklash limitlari. Yuklashda shu ko'rsatkichga qarab provayder tanlang.
            </p>
          </div>
          <Link href="/admin/anime" className="btn btn-sm">
            ← Animelar
          </Link>
        </div>
      </div>

      <UsagePanel
        title="Umumiy (barcha storage'lar)"
        subtitle={`${storageProviders.length} ta storage · ${files.length} ta oxirgi fayl ro'yxatda`}
        used={totalUsed}
        limit={totalLimit}
        available
        badge="Jami"
        extra={`Server (Worker) orqali bitta fayl limiti: ${fmtBytes(serverUploadLimitBytes())} — kattaroq faylni Google Drive'ga to'g'ridan-to'g'ri yuklang.`}
      />

      <div className="storage-usage-grid">
        {storageProviders.map((p) => {
          const u = usage[p.bucket] || { bytes: 0, files: 0 };
          const isDrive = p.id === "gdrive";
          const used = isDrive ? driveUsed : u.bytes;
          const limit = isDrive ? driveLimit : p.limitBytes;
          return (
            <UsagePanel
              key={p.id}
              title={p.name}
              subtitle={`Bucket: ${p.bucket} · ${p.freeTier}`}
              used={used}
              limit={limit}
              available={avail[p.id]}
              extra={`${u.files} ta fayl · bitta fayl limiti: ${fmtBytes(p.maxUploadBytes)} · server orqali: ${fmtBytes(
                serverUploadLimitBytes(p)
              )}`}
            >
              {p.uploadNote && (
                <div className="usage-foot" style={{ marginTop: 6 }}>
                  {p.uploadNote}
                </div>
              )}
              {isDrive && (
                <div className="usage-foot" style={{ marginTop: 6 }}>
                  {driveInfoRes?.ok ? (
                    <>
                      Ulangan: <b>{driveInfoRes.email}</b> · umumiy kvota{" "}
                      {fmtBytes(Number(driveInfoRes.usage || 0))} / {fmtBytes(Number(driveInfoRes.limit || 0))}
                    </>
                  ) : (
                    <>Holat: {driveInfoRes?.error || "sozlanmagan"}</>
                  )}
                </div>
              )}
              {!avail[p.id] && p.id !== "gdrive" && (
                <div className="usage-foot" style={{ marginTop: 8 }}>
                  <strong>Kerakli env:</strong> {p.envVars.join(", ")}
                  <br />
                  <strong>Qanday olish:</strong> {p.instructions}
                  <br />
                  <a
                    href={p.signupUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm"
                    style={{ marginTop: 6, display: "inline-block" }}
                  >
                    Ro'yxatdan o'tish
                  </a>
                </div>
              )}
            </UsagePanel>
          );
        })}
      </div>

      {/* ---------------- Google Drive ulash ---------------- */}
      <div className="panel glass">
        <div className="row spread" style={{ alignItems: "center" }}>
          <div>
            <div className="h3" style={{ marginBottom: 4 }}>
              Google Drive ulash (15 GB bepul)
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Katta anime fayllari (399 MB, 1 GB…) shu yerga <b>to'g'ridan-to'g'ri</b> yuklanadi —
              server cheklovlari ishlamaydi. Service account ishlamaydi (uning kvotasi 0), shuning
              uchun <b>OAuth refresh token</b> kerak.
            </p>
          </div>
          <span className={`badge ${avail["gdrive"] ? "badge-ok" : "badge-err"}`}>
            {avail["gdrive"] ? "Ulangan ✅" : "Ulanmagan ❌"}
          </span>
        </div>

        {sp?.drive && (
          <div
            className="small"
            style={{
              marginTop: 10,
              padding: "8px 10px",
              borderRadius: 8,
              background: sp.drive === "ok" ? "rgba(34,197,94,.12)" : "rgba(239,68,68,.12)",
              color: sp.drive === "ok" ? "#22c55e" : "#ef4444",
            }}
          >
            {sp.drive === "ok" ? "✅ " : "⚠️ "}
            {decodeURIComponent(sp.dmsg || "")}
          </div>
        )}

        <form action={saveDriveConfigAction} className="filters" style={{ marginTop: 12 }}>
          <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 220 }}>
            <label className="label" htmlFor="client_id">
              Client ID (OAuth)
            </label>
            <input id="client_id" name="client_id" className="input" placeholder="…apps.googleusercontent.com" />
          </div>
          <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 220 }}>
            <label className="label" htmlFor="client_secret">
              Client Secret
            </label>
            <input id="client_secret" name="client_secret" className="input" placeholder="GOCSPX-…" />
          </div>
          <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 220 }}>
            <label className="label" htmlFor="refresh_token">
              Refresh token
            </label>
            <input id="refresh_token" name="refresh_token" className="input" placeholder="1//0g…" />
          </div>
          <div className="field" style={{ marginBottom: 0, flex: 1, minWidth: 160 }}>
            <label className="label" htmlFor="folder_id">
              Papka ID (ixtiyoriy)
            </label>
            <input id="folder_id" name="folder_id" className="input" placeholder="AniSDlive" />
          </div>
          <div className="row" style={{ gap: 8, alignItems: "flex-end" }}>
            <button type="submit" className="btn btn-primary btn-sm">
              💾 Saqlash va tekshirish
            </button>
          </div>
        </form>

        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          <form action={testDriveAction}>
            <button type="submit" className="btn btn-sm">
              🔌 Ulanishni tekshirish
            </button>
          </form>
        </div>

        <details className="small muted" style={{ marginTop: 12 }}>
          <summary style={{ cursor: "pointer" }}>Refresh token qanday olinadi? (5 qadam)</summary>
          <ol style={{ marginTop: 8, paddingLeft: 18, lineHeight: 1.7 }}>
            <li>
              <a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noreferrer">
                console.cloud.google.com
              </a>{" "}
              → loyiha yarating → <b>Google Drive API</b> ni yoqing.
            </li>
            <li>
              <b>OAuth consent screen</b> → External → Publishing status ni <b>In production</b> qiling
              (Testing'da qolsa token 7 kunda o'chadi).
            </li>
            <li>
              <b>Credentials</b> → Create credentials → <b>OAuth client ID</b> → Web application →
              Authorized redirect URI:{" "}
              <code>https://developers.google.com/oauthplayground</code>
            </li>
            <li>
              <a href="https://developers.google.com/oauthplayground" target="_blank" rel="noreferrer">
                OAuth 2.0 Playground
              </a>{" "}
              → ⚙️ (Settings) → <b>Use your own OAuth credentials</b> ni belgilang va Client ID/Secret
              kiriting → Step 1 da scope: <code>https://www.googleapis.com/auth/drive</code> →
              Authorize → Step 2 → <b>Exchange authorization code for tokens</b>.
            </li>
            <li>
              Chiqqan <b>refresh_token</b> ni yuqoridagi maydonga qo'ying va “Saqlash va tekshirish”ni
              bosing. 15 GB bepul joy darhol panelda ko'rinadi.
            </li>
          </ol>
        </details>
      </div>

      {/* ---------------- Yuklash limitlari ---------------- */}
      <div className="panel glass">
        <div className="h3">Yuklash limitlari (rasmiy ma'lumot)</div>
        <p className="small muted" style={{ marginTop: 4 }}>
          “Server orqali” — admin panel formasidan yuklash (Cloudflare Worker: 100 MB so'rov tanasi va
          128 MB xotira). “Provayder” — xizmatning o'zi qabul qiladigan maksimal bitta fayl.
        </p>
        <div className="scroll-x">
          <table className="table">
            <thead>
              <tr>
                <th>Storage</th>
                <th>Bepul joy</th>
                <th>Bitta fayl (provayder)</th>
                <th>Server orqali</th>
                <th>To'g'ridan-to'g'ri</th>
              </tr>
            </thead>
            <tbody>
              {storageProviders.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}</td>
                  <td className="small dim">{p.freeTier}</td>
                  <td>{fmtBytes(p.maxUploadBytes)}</td>
                  <td>{fmtBytes(serverUploadLimitBytes(p))}</td>
                  <td className="small">
                    {p.directUpload === "gdrive" ? "✅ brauzer → Drive" : "❌ yo'q"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="small muted" style={{ marginTop: 8 }}>
          Eng katta bitta fayl: Google Drive — 5 TB (kuniga 750 GB yuklash). R2/Tigris/B2 — bitta PUT 5
          GiB, multipart bilan 5 TiB. Sites R2 bucket'i esa jami 2 GB.
        </div>
      </div>

      {databaseProviders.length > 0 && (
        <div className="panel glass">
          <div className="h3">Ma'lumotlar bazasi</div>
          {databaseProviders.map((p) => (
            <div key={p.id} style={{ marginTop: 8 }}>
              <div className="row spread">
                <div>
                  <b>{p.name}</b>
                  <div className="small muted">{p.freeTier}</div>
                </div>
                <span className={`badge ${p.available() ? "badge-ok" : "badge-err"}`}>
                  {p.available() ? "Sozlangan ✅" : "Sozlanmagan ❌"}
                </span>
              </div>
              {p.id === "neon" && p.available() && (
                <div className="small muted" style={{ marginTop: 4 }}>
                  {neonInfo?.ok
                    ? `Ulanish: ✅ ${neonInfo.version || ""}`
                    : `Ulanish: ❌ ${neonInfo?.error || ""}`}
                </div>
              )}
              <div className="small muted" style={{ marginTop: 4 }}>
                {p.instructions}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="panel glass">
        <div className="h3">Oxirgi yuklangan fayllar ({files.length})</div>
        {files.length === 0 ? (
          <p className="small muted">Hali fayl yuklanmagan.</p>
        ) : (
          <div className="scroll-x">
            <table className="table">
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Hajm</th>
                  <th>Turi</th>
                  <th>Storage</th>
                  <th>Anime</th>
                  <th>Sana</th>
                </tr>
              </thead>
              <tbody>
                {files.map((f: any) => (
                  <tr key={f.id}>
                    <td
                      className="small dim"
                      style={{
                        maxWidth: 260,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {f.storage_bucket === GDRIVE_BUCKET ? (
                        <a href={driveFileUrl(String(f.key))} target="_blank" rel="noreferrer">
                          Drive: {String(f.key).slice(0, 18)}…
                        </a>
                      ) : (
                        f.key
                      )}
                    </td>
                    <td>{fmtBytes(Number(f.size || 0))}</td>
                    <td className="small dim">{f.content_type || "—"}</td>
                    <td className="small dim">{f.storage_bucket || "—"}</td>
                    <td>{f.anime_id || "—"}</td>
                    <td className="small dim">
                      {new Date(Number(f.created_at)).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
