import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/api-helpers";
import { userSelect } from "@/lib/queries";
import type { Role } from "@/lib/roles";

export async function updateMemberRole(opts: {
  workspaceId: string;
  targetUserId: string;
  role: Role;
}) {
  const member = await prisma.workspaceMember.findUnique({
    where: { workspaceId_userId: { workspaceId: opts.workspaceId, userId: opts.targetUserId } },
  });
  if (!member) throw new ApiError(404, "Member not found");

  if (member.role === "OWNER" && opts.role !== "OWNER") {
    const owners = await prisma.workspaceMember.count({
      where: { workspaceId: opts.workspaceId, role: "OWNER" },
    });
    if (owners <= 1) throw new ApiError(400, "Cannot remove the last owner");
  }

  return prisma.workspaceMember.update({
    where: { id: member.id },
    data: { role: opts.role },
    include: { user: { select: userSelect } },
  });
}
