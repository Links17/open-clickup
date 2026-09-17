import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { objectKeyFromUrl, objectUrl, publicBase, safeExt } from "@/lib/storage";

const ORIG = { ...process.env };

beforeEach(() => {
  process.env.R2_PUBLIC_BASE = "";
});

afterEach(() => {
  process.env.R2_ACCOUNT_ID = ORIG.R2_ACCOUNT_ID;
  process.env.R2_ACCESS_KEY_ID = ORIG.R2_ACCESS_KEY_ID;
  process.env.R2_SECRET_ACCESS_KEY = ORIG.R2_SECRET_ACCESS_KEY;
  process.env.R2_BUCKET = ORIG.R2_BUCKET;
  process.env.R2_PUBLIC_BASE = ORIG.R2_PUBLIC_BASE;
});

describe("objectUrl", () => {
  it("serves through /api/files when no public base is set", () => {
    expect(publicBase()).toBeNull();
    expect(objectUrl("avatars/u1/a.png")).toBe("/api/files/avatars/u1/a.png");
  });

  it("uses the public CDN base when configured", () => {
    process.env.R2_PUBLIC_BASE = "https://cdn.example.com/";
    expect(objectUrl("attachments/t1/a.pdf")).toBe("https://cdn.example.com/attachments/t1/a.pdf");
  });
});

describe("objectKeyFromUrl", () => {
  it("parses proxy and public URLs, ignores leftover local uploads", () => {
    expect(objectKeyFromUrl("/api/files/avatars/u1/a.png")).toBe("avatars/u1/a.png");
    process.env.R2_PUBLIC_BASE = "https://cdn.example.com";
    expect(objectKeyFromUrl("https://cdn.example.com/attachments/t1/a.pdf")).toBe("attachments/t1/a.pdf");
    expect(objectKeyFromUrl("/uploads/old.png")).toBeNull();
    expect(objectKeyFromUrl("https://feishu.cn/avatar.png")).toBeNull();
  });
});

describe("safeExt", () => {
  it("keeps a short sanitized extension", () => {
    expect(safeExt("photo.PNG")).toBe(".PNG");
    expect(safeExt("noext")).toBe("");
    expect(safeExt("x.exe.sh", ".png")).toBe(".sh");
    expect(safeExt("../x.jpg")).toBe(".jpg");
  });
});
