import { NextResponse } from "next/server";
import { getStorageBucket } from "@/lib/storage";
import { providerForBucket } from "@/lib/storage-providers";

export const runtime = "nodejs";

function s3ConfigForBucket(bucket: string) {
  if (bucket === "R2") {
    const accountId = process.env.R2_ACCOUNT_ID;
    const accessKeyId = process.env.R2_ACCESS_KEY_ID;
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
    const b = process.env.R2_BUCKET_NAME;
    if (!accountId || !accessKeyId || !secretAccessKey || !b) return null;
    return {
      endpoint: process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`,
      region: "auto",
      accessKeyId,
      secretAccessKey,
      bucket: b,
      publicUrl: process.env.R2_PUBLIC_URL,
    };
  }
  if (bucket === "TIGRIS") {
    const accessKeyId = process.env.TIGRIS_ACCESS_KEY_ID;
    const secretAccessKey = process.env.TIGRIS_SECRET_ACCESS_KEY;
    const b = process.env.TIGRIS_BUCKET_NAME;
    if (!accessKeyId || !secretAccessKey || !b) return null;
    return {
      endpoint: process.env.TIGRIS_ENDPOINT || "https://t3.storage.dev",
      region: "auto",
      accessKeyId,
      secretAccessKey,
      bucket: b,
      publicUrl: process.env.TIGRIS_PUBLIC_URL,
    };
  }
  if (bucket === "B2") {
    const accessKeyId = process.env.B2_KEY_ID;
    const secretAccessKey = process.env.B2_APPLICATION_KEY;
    const b = process.env.B2_BUCKET_NAME;
    const endpoint = process.env.B2_ENDPOINT;
    if (!accessKeyId || !secretAccessKey || !b || !endpoint) return null;
    const region = process.env.B2_REGION || endpoint.match(/s3\.([^.]+)\.backblazeb2\.com/)?.[1] || "us-west-004";
    return {
      endpoint,
      region,
      accessKeyId,
      secretAccessKey,
      bucket: b,
      publicUrl: process.env.B2_PUBLIC_URL,
    };
  }
  return null;
}

export async function GET(
  request: Request,
  ctx: { params: Promise<{ bucket: string; key: string[] }> }
) {
  const { bucket, key } = await ctx.params;
  const objectKey = (key || []).map(decodeURIComponent).join("/");
  if (!objectKey) return new Response("Not found", { status: 404 });

  // R2 Sites binding
  if (bucket === "STORAGE1") {
    const b = await getStorageBucket();
    if (!b) return new Response("Storage unavailable", { status: 503 });

    const rangeHeader = request.headers.get("range");
    try {
      const head = await (b as any).head(objectKey);
      if (!head) return new Response("Not found", { status: 404 });
      const size = Number(head.size || 0);
      const contentType = head.httpMetadata?.contentType || "application/octet-stream";

      if (rangeHeader) {
        const m = rangeHeader.match(/bytes=(\d+)-(\d*)/);
        if (m) {
          const start = Number(m[1]);
          const end = m[2] ? Number(m[2]) : size - 1;
          const length = end - start + 1;
          const obj = await (b as any).get(objectKey, { range: { offset: start, length } });
          if (!obj) return new Response("Not found", { status: 404 });
          return new Response(obj.body, {
            status: 206,
            headers: {
              "content-type": contentType,
              "content-range": `bytes ${start}-${end}/${size}`,
              "accept-ranges": "bytes",
              "content-length": String(length),
              "cache-control": "public, max-age=31536000, immutable",
            },
          });
        }
      }

      const obj = await (b as any).get(objectKey);
      if (!obj) return new Response("Not found", { status: 404 });
      return new Response(obj.body, {
        status: 200,
        headers: {
          "content-type": contentType,
          "content-length": String(size),
          "accept-ranges": "bytes",
          "cache-control": "public, max-age=31536000, immutable",
        },
      });
    } catch (e: any) {
      return new Response("Error: " + String(e?.message || e), { status: 500 });
    }
  }

  // Google Drive (OAuth) — Range bilan oqim
  if (bucket === "GDRIVE") {
    try {
      const { driveIdFromKey, driveStream } = await import("@/lib/providers/google-drive");
      const fileId = driveIdFromKey(objectKey);
      if (!fileId) return new Response("Not found", { status: 404 });
      const rangeHeader = request.headers.get("range");
      const res = await driveStream(fileId, rangeHeader);
      if (!res.ok && res.status !== 206) {
        return new Response("Drive error " + res.status, { status: res.status });
      }
      const headers: Record<string, string> = {
        "content-type": res.headers.get("content-type") || "video/mp4",
        "accept-ranges": "bytes",
        "cache-control": "public, max-age=3600",
      };
      const len = res.headers.get("content-length");
      if (len) headers["content-length"] = len;
      const cr = res.headers.get("content-range");
      if (cr) headers["content-range"] = cr;
      return new Response(res.body, { status: rangeHeader ? 206 : 200, headers });
    } catch (e: any) {
      return new Response("Error: " + String(e?.message || e), { status: 500 });
    }
  }

  // S3-compatible providers
  const cfg = s3ConfigForBucket(bucket);
  if (cfg) {
    // If public URL available, redirect
    if (cfg.publicUrl) {
      const url = `${cfg.publicUrl.replace(/\/+$/, "")}/${objectKey}`;
      return NextResponse.redirect(url, 302);
    }
    // Otherwise stream via S3
    try {
      const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
      const client = new S3Client({
        endpoint: cfg.endpoint.replace(/\/+$/, ""),
        region: cfg.region || "auto",
        credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
        forcePathStyle: true,
      });
      const rangeHeader = request.headers.get("range");
      const params: any = { Bucket: cfg.bucket, Key: objectKey };
      if (rangeHeader) params.Range = rangeHeader;
      const res: any = await client.send(new GetObjectCommand(params));
      const headers: Record<string, string> = {
        "content-type": res.ContentType || "application/octet-stream",
        "accept-ranges": "bytes",
        "cache-control": "public, max-age=31536000, immutable",
      };
      if (res.ContentLength != null) headers["content-length"] = String(res.ContentLength);
      if (res.ContentRange) headers["content-range"] = res.ContentRange;
      return new Response(res.Body, {
        status: rangeHeader ? 206 : 200,
        headers,
      });
    } catch (e: any) {
      return new Response("Error: " + String(e?.message || e), { status: 500 });
    }
  }

  return new Response("Unknown bucket", { status: 404 });
}