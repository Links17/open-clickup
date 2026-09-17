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

  it("promotes 阙和荣 to workspace OWNER", async () => {
    const leadOpenId = `${openId}-lead`;
    const lead = await completeFeishuLogin({
      openId: leadOpenId,
      tenantKey: "tenant-ok",
      name: "阙和荣",
    });
    const membership = await prisma.workspaceMember.findFirst({ where: { userId: lead.id } });
    expect(membership?.role).toBe("OWNER");
    await prisma.user.delete({ where: { id: lead.id } });
  });
});
