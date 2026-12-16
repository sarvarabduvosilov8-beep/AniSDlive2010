import { one } from "@/lib/db";

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  if (String(id).startsWith("drive:")) {
    const fileId = String(id).slice(6);
    const url = `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileId)}`;
    return Response.redirect(url, 302);
  }
  const row = await one<{ mime: string; data: any }>(
    "SELECT mime, data FROM posters WHERE id = ?",
    [id]
  );
  if (!row) return new Response("Not found", { status: 404 });

  const raw = row.data as ArrayBuffer | Uint8Array;
  const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);

  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "content-type": row.mime || "image/jpeg",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}
