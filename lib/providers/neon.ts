import { neon } from "@neondatabase/serverless";

export const NEON_BUCKET = "NEON";

export function neonAvailable(): boolean {
  return Boolean(process.env.NEON_DATABASE_URL || process.env.DATABASE_URL);
}

export function neonUrl(): string | null {
  return process.env.NEON_DATABASE_URL || process.env.DATABASE_URL || null;
}

export async function neonStatus(): Promise<{ ok: boolean; version?: string; error?: string }> {
  const url = neonUrl();
  if (!url) return { ok: false, error: "NEON_DATABASE_URL sozlanmagan" };
  try {
    const sql = neon(url);
    const rows: any = await sql`SELECT version() AS v`;
    const v = Array.isArray(rows) ? rows[0]?.v : rows?.[0]?.v;
    return { ok: true, version: String(v || "").slice(0, 80) };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e) };
  }
}

// Neon is a database, not file storage. These are no-ops kept for interface symmetry.
export async function neonUsageBytes(): Promise<number> {
  return 0;
}