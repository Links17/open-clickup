import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import { updateMemberRole } from "@/lib/members";

const stamp = Date.now();
let workspaceId: string;
let ownerId: string;
let memberId: string;

beforeAll(async () => {
  const workspace = await prisma.workspace.create({ data: { name: `roles-${stamp}` } });
  workspaceId = workspace.id;
  const owner = await prisma.user.create({ data: { email: `owner-${stamp}@example.com`, name: "Owner" } });
  const member = await prisma.user.create({ data: { email: `member-${stamp}@example.com`, name: "Member" } });
  ownerId = owner.id;
  memberId = member.id;
  await prisma.workspaceMember.create({ data: { workspaceId, userId: ownerId, role: "OWNER" } });
  await prisma.workspaceMember.create({ data: { workspaceId, userId: memberId, role: "MEMBER" } });
});

afterAll(async () => {
  await prisma.workspace.delete({ where: { id: workspaceId } }).catch(() => {});
  await prisma.user.deleteMany({ where: { id: { in: [ownerId, memberId] } } }).catch(() => {});
});

describe("updateMemberRole", () => {
  it("promotes a member to admin and owner", async () => {
    const admin = await updateMemberRole({ workspaceId, targetUserId: memberId, role: "ADMIN" });
    expect(admin.role).toBe("ADMIN");
    const owner = await updateMemberRole({ workspaceId, targetUserId: memberId, role: "OWNER" });
    expect(owner.role).toBe("OWNER");
  });

  it("rejects removing the last remaining owner", async () => {
    await updateMemberRole({ workspaceId, targetUserId: memberId, role: "MEMBER" });
    await expect(updateMemberRole({ workspaceId, targetUserId: ownerId, role: "MEMBER" })).rejects.toMatchObject({
      status: 400,
    });
  });

  it("allows demoting an owner when another owner exists", async () => {
    await updateMemberRole({ workspaceId, targetUserId: memberId, role: "OWNER" });
    const demoted = await updateMemberRole({ workspaceId, targetUserId: ownerId, role: "ADMIN" });
    expect(demoted.role).toBe("ADMIN");
  });
});
