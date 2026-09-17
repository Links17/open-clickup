import { describe, it, expect } from "vitest";
import { fail, ok } from "@/lib/api-helpers";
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
