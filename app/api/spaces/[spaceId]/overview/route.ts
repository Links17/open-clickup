import { requireUser } from "@/lib/auth";
import { route, ok } from "@/lib/api-helpers";
import { getSpaceOverview } from "@/lib/space-overview";

type Ctx = { params: Promise<{ spaceId: string }> };

export const GET = route(async (req, { params }: Ctx) => {
  const { spaceId } = await params;
  await requireUser();
  const folderId = new URL(req.url).searchParams.get("folder");
  const data = await getSpaceOverview(spaceId, folderId);
  return ok(data);
});
