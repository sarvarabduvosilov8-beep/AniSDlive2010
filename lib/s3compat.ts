import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";

export type S3Config = {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl?: string;
  limitBytes: number;
};

export function makeS3Client(cfg: S3Config): S3Client {
  return new S3Client({
    endpoint: cfg.endpoint.replace(/\/+$/, ""),
    region: cfg.region || "auto",
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
    forcePathStyle: true,
  });
}

export async function s3Upload(
  cfg: S3Config,
  key: string,
  body: ArrayBuffer | Uint8Array | Blob,
  contentType?: string
): Promise<{ ok: boolean; url?: string; error?: string }> {
  try {
    const client = makeS3Client(cfg);
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucket,
        Key: key,
        Body: body as any,
        ContentType: contentType || undefined,
      })
    );
    const base = cfg.publicUrl
      ? cfg.publicUrl.replace(/\/+$/, "")
      : `${cfg.endpoint.replace(/\/+$/, "")}/${cfg.bucket}`;
    return { ok: true, url: `${base}/${key}` };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e) };
  }
}

export async function s3Delete(cfg: S3Config, key: string): Promise<boolean> {
  try {
    const client = makeS3Client(cfg);
    await client.send(
      new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key })
    );
    return true;
  } catch {
    return false;
  }
}

export async function s3List(
  cfg: S3Config,
  prefix?: string
): Promise<{ key: string; size: number }[]> {
  const out: { key: string; size: number }[] = [];
  try {
    const client = makeS3Client(cfg);
    let token: string | undefined;
    do {
      const res: any = await client.send(
        new ListObjectsV2Command({
          Bucket: cfg.bucket,
          Prefix: prefix,
          ContinuationToken: token,
          MaxKeys: 1000,
        })
      );
      for (const o of res?.Contents || []) {
        out.push({ key: o.Key, size: Number(o.Size || 0) });
      }
      token = res?.IsTruncated ? res.NextContinuationToken : undefined;
    } while (token && out.length < 5000);
  } catch {}
  return out;
}

export async function s3UsageBytes(cfg: S3Config): Promise<number> {
  const list = await s3List(cfg);
  return list.reduce((s, o) => s + (o.size || 0), 0);
}