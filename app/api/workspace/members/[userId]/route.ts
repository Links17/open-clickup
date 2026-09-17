import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { updateMemberRole } from "@/lib/members";
import { readJson, route, ok } from "@/lib/api-helpers";
import { publish } from "@/lib/events";

type Ctx = { params: Promise<{ userId: string }> };

const schema = z.object({
  role: z.enum(["GUEST", "MEMBER", "ADMIN", "OWNER"]),
});

export const PATCH = route(async (req, { params }: Ctx) => {
  const { userId } = await params;
  const { workspaceId } = await requireRole("OWNER");
  const { role } = await readJson(req, schema);
  const member = await updateMemberRole({ workspaceId, targetUserId: userId, role });
  publish({ type: "bootstrap" });
  return ok({ userId: member.userId, role: member.role });
});
