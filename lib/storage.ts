import { AwsClient } from "aws4fetch";
import { ApiError } from "@/lib/api-helpers";

const FILES_PREFIX = "/api/files/";
const LEGACY_PREFIX = "/uploads/";

function env(name: string): string {
  const v = process.env[name]?.trim();
  if (!v) throw new ApiError(500, `Missing ${name}`);
  return v;
}

function r2() {
  const accountId = env("R2_ACCOUNT_ID");
  const bucket = env("R2_BUCKET");
  const client = new AwsClient({
    accessKeyId: env("R2_ACCESS_KEY_ID"),
    secretAccessKey: env("R2_SECRET_ACCESS_KEY"),
    service: "s3",
    region: "auto",
  });
  const origin = `https://${accountId}.r2.cloudflarestorage.com/${bucket}`;
  return { client, origin };
}

function objectHref(origin: string, key: string) {
  return `${origin}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

export function publicBase(): string | null {
  const base = process.env.R2_PUBLIC_BASE?.trim();
  if (!base) return null;
  return base.replace(/\/$/, "");
}

export function objectUrl(key: string): string {
  const base = publicBase();
  if (base) return `${base}/${key}`;
  return `${FILES_PREFIX}${key}`;
}

export function objectKeyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const base = publicBase();
  if (base && url.startsWith(`${base}/`)) return url.slice(base.length + 1);
  if (url.startsWith(FILES_PREFIX)) return url.slice(FILES_PREFIX.length);
  if (url.startsWith(LEGACY_PREFIX)) return null;
  return null;
}

export function safeExt(name: string, fallback = ""): string {
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".")) : fallback;
  return ext.slice(0, 12).replace(/[^a-zA-Z0-9.]/g, "") || fallback;
}

export async function putFile(key: string, body: Buffer, contentType: string): Promise<string> {
  const { client, origin } = r2();
  const res = await client.fetch(objectHref(origin, key), {
    method: "PUT",
    body: new Uint8Array(body),
    headers: { "Content-Type": contentType || "application/octet-stream" },
  });
  if (!res.ok) throw new ApiError(502, `R2 upload failed (${res.status})`);
  return objectUrl(key);
}

export async function deleteFileByUrl(url: string | null | undefined): Promise<void> {
  const key = objectKeyFromUrl(url);
  if (!key) return;
  const { client, origin } = r2();
  await client.fetch(objectHref(origin, key), { method: "DELETE" }).catch(() => {});
}

export async function getFile(key: string) {
  if (!key || key.includes("..") || key.startsWith("/")) {
    throw new ApiError(400, "Invalid file key");
  }
  const { client, origin } = r2();
  const res = await client.fetch(objectHref(origin, key), { method: "GET" });
  if (res.status === 404) throw new ApiError(404, "File not found");
  if (!res.ok) throw new ApiError(502, `R2 fetch failed (${res.status})`);
  return res;
}
