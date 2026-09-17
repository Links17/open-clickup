import type { ApiEnvelope } from "@/lib/api-helpers";

export async function readEnvelope<T>(res: Response): Promise<T> {
  const json = (await res.json()) as ApiEnvelope<T>;
  if (!json || typeof json !== "object" || typeof json.code !== "number") {
    throw new Error(`Invalid API response (${res.status})`);
  }
  if (json.code !== 200) {
    throw new Error(json.msg || `Request failed: ${json.code}`);
  }
  return json.data as T;
}

export async function apiGet<T>(url: string): Promise<T> {
  const res = await fetch(url);
  return readEnvelope<T>(res);
}

export async function apiSend<T>(
  url: string,
  method: "POST" | "PATCH" | "PUT" | "DELETE",
  body?: unknown,
): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return readEnvelope<T>(res);
}
