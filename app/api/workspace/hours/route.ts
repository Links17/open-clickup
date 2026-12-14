import { requireRole } from "@/lib/permissions";
import { route, ok } from "@/lib/api-helpers";
import { getWorkspaceHours } from "@/lib/hours";

export const GET = route(async () => {
  const { workspaceId } = await requireRole("GUEST");
  const data = await getWorkspaceHours(workspaceId);
  return ok(data);
});
