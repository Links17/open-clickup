import { describe, it, expect } from "vitest";
import { gunzipSync } from "node:zlib";
import { fail, gzipJsonResponse, ok, route } from "@/lib/api-helpers";
import { readEnvelope } from "@/lib/api";

describe("API envelope", () => {
  it("ok wraps payload as code 200 success", async () => {
    const res = ok({ id: "1" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ code: 200, msg: "success", data: { id: "1" } });
  });

  it("fail uses the status as code and null data", async () => {
    const res = fail(401, "Not authenticated");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: 401, msg: "Not authenticated", data: null });
  });

  it("readEnvelope returns data and throws on business errors", async () => {
    const good = new Response(JSON.stringify({ code: 200, msg: "success", data: { n: 1 } }));
    await expect(readEnvelope<{ n: number }>(good)).resolves.toEqual({ n: 1 });
    const bad = new Response(JSON.stringify({ code: 403, msg: "Nope", data: null }), { status: 403 });
    await expect(readEnvelope(bad)).rejects.toThrow("Nope");
  });
});

describe("gzipJsonResponse", () => {
  it("leaves small JSON uncompressed", async () => {
    const req = new Request("http://local/api", { headers: { "accept-encoding": "gzip" } });
    const res = await gzipJsonResponse(req, ok({ a: 1 }));
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(await res.json()).toEqual({ code: 200, msg: "success", data: { a: 1 } });
  });

  it("gzips large JSON when the client accepts gzip", async () => {
    const data = { text: "x".repeat(2000) };
    const req = new Request("http://local/api", { headers: { "accept-encoding": "gzip, deflate" } });
    const res = await gzipJsonResponse(req, ok(data));
    expect(res.headers.get("content-encoding")).toBe("gzip");
    const raw = gunzipSync(Buffer.from(await res.arrayBuffer()));
    expect(JSON.parse(raw.toString("utf8"))).toEqual({ code: 200, msg: "success", data });
  });

  it("skips gzip when Accept-Encoding has no gzip", async () => {
    const req = new Request("http://local/api");
    const res = await gzipJsonResponse(req, ok({ text: "x".repeat(2000) }));
    expect(res.headers.get("content-encoding")).toBeNull();
    expect((await res.json()).data.text).toHaveLength(2000);
  });
});

describe("route gzip", () => {
  it("compresses large handler responses", async () => {
    const handler = route(async () => ok({ text: "y".repeat(2000) }));
    const res = await handler(new Request("http://local/api", { headers: { "accept-encoding": "gzip" } }), {});
    expect(res.headers.get("content-encoding")).toBe("gzip");
  });
});

