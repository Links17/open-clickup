import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import { completeFeishuLogin } from "@/lib/feishu-auth";

const stamp = Date.now();
const openId = `ou-test-${stamp}`;

beforeAll(() => {
  process.env.FEISHU_ALLOWED_TENANT_KEY = "tenant-ok";
});

afterAll(async () => {
  delete process.env.FEISHU_ALLOWED_TENANT_KEY;
  await prisma.user.deleteMany({ where: { feishuOpenId: { startsWith: `ou-test-${stamp}` } } }).catch(() => {});
});

describe("completeFeishuLogin", () => {
  it("creates a member on first login and reuses the same user", async () => {
    const first = await completeFeishuLogin({
      openId,
      tenantKey: "tenant-ok",
      name: "飞书用户",
      email: `feishu-${stamp}@example.com`,
    });
    expect(first.feishuOpenId).toBe(openId);
    const member = await prisma.workspaceMember.findFirst({ where: { userId: first.id } });
    expect(member?.role).toBe("MEMBER");

    const second = await completeFeishuLogin({
      openId,
      tenantKey: "tenant-ok",
      name: "飞书用户改名",
    });
    expect(second.id).toBe(first.id);
    expect(second.name).toBe("飞书用户改名");
  });

  it("rejects a different tenant", async () => {
    await expect(
      completeFeishuLogin({ openId: `${openId}-other`, tenantKey: "nope", name: "X" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("does not merge when the Feishu email already belongs to someone else", async () => {
    const taken = `taken-${stamp}@example.com`;
    await prisma.user.create({ data: { email: taken, name: "Existing" } });
    const created = await completeFeishuLogin({
      openId: `${openId}-email`,
      tenantKey: "tenant-ok",
      name: "Feishu Collision",
      email: taken,
    });
    expect(created.email).toBe(`${openId}-email@feishu.local`);
    expect(created.id).not.toBe((await prisma.user.findUnique({ where: { email: taken } }))?.id);
    await prisma.user.delete({ where: { id: created.id } });
    await prisma.user.delete({ where: { email: taken } });
  });

  it("promotes configured owner names to workspace OWNER", async () => {
    const prev = process.env.FEISHU_OWNER_NAMES;
    process.env.FEISHU_OWNER_NAMES = `店长${stamp}`;
    const leadOpenId = `${openId}-lead`;
    const lead = await completeFeishuLogin({
      openId: leadOpenId,
      tenantKey: "tenant-ok",
      name: `店长${stamp}`,
    });
    const membership = await prisma.workspaceMember.findFirst({ where: { userId: lead.id } });
    expect(membership?.role).toBe("OWNER");
    await prisma.user.delete({ where: { id: lead.id } });
    if (prev === undefined) delete process.env.FEISHU_OWNER_NAMES;
    else process.env.FEISHU_OWNER_NAMES = prev;
  });

  it("binds an unbound same-name user instead of creating a duplicate", async () => {
    const placeholder = await prisma.user.create({
      data: { email: `pre-${stamp}@feishu.local`, name: `预建${stamp}` },
    });
    const bound = await completeFeishuLogin({
      openId: `${openId}-bind`,
      tenantKey: "tenant-ok",
      name: `预建${stamp}`,
      email: `real-${stamp}@example.com`,
    });
    expect(bound.id).toBe(placeholder.id);
    expect(bound.feishuOpenId).toBe(`${openId}-bind`);
    expect(bound.name).toBe(`预建${stamp}`);
    await prisma.user.delete({ where: { id: bound.id } });
  });

  it("updates an existing same-name user even if they already have another open_id", async () => {
    const existing = await prisma.user.create({
      data: {
        email: `imported-${stamp}@feishu.local`,
        name: `肖红秀${stamp}`,
        feishuOpenId: `${openId}-imported`,
      },
    });
    const bound = await completeFeishuLogin({
      openId: `${openId}-xiaohongxiu`,
      tenantKey: "tenant-ok",
      name: `肖红秀${stamp}`,
      avatarUrl: "https://example.com/a.png",
    });
    expect(bound.id).toBe(existing.id);
    expect(bound.feishuOpenId).toBe(`${openId}-xiaohongxiu`);
    expect(bound.name).toBe(`肖红秀${stamp}`);
    expect(bound.avatarUrl).toBe("https://example.com/a.png");
    expect(await prisma.user.count({ where: { name: `肖红秀${stamp}` } })).toBe(1);
    await prisma.user.delete({ where: { id: bound.id } });
  });

  it("merges a Feishu-login duplicate back into the older same-name user", async () => {
    const keep = await prisma.user.create({
      data: {
        email: `keep-${stamp}@feishu.local`,
        name: `谷丽红${stamp}`,
        feishuOpenId: `${openId}-keep`,
      },
    });
    const drop = await prisma.user.create({
      data: {
        email: `drop-${stamp}@feishu.local`,
        name: `谷丽红${stamp}`,
        feishuOpenId: `${openId}-drop`,
      },
    });
    const bound = await completeFeishuLogin({
      openId: `${openId}-drop`,
      tenantKey: "tenant-ok",
      name: `谷丽红${stamp}`,
    });
    expect(bound.id).toBe(keep.id);
    expect(bound.feishuOpenId).toBe(`${openId}-drop`);
    expect(await prisma.user.count({ where: { name: `谷丽红${stamp}` } })).toBe(1);
    expect(await prisma.user.findUnique({ where: { id: drop.id } })).toBeNull();
    await prisma.user.delete({ where: { id: bound.id } });
  });
});
