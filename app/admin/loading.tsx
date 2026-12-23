export default function AdminLoading() {
  return (
    <div className="stack" aria-busy="true" aria-live="polite">
      <div className="kpi-grid">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} style={{ height: 72, borderRadius: 16, opacity: 0.45, background: "rgba(255,255,255,0.06)" }} />
        ))}
      </div>
      <div style={{ height: 220, borderRadius: 16, opacity: 0.45, background: "rgba(255,255,255,0.06)" }} />
      <div style={{ height: 180, borderRadius: 16, opacity: 0.45, background: "rgba(255,255,255,0.06)" }} />
    </div>
  );
}
