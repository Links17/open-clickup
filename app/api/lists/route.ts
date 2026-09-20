import { z } from "zod";
import { createListWithDefaults } from "@/lib/hierarchy";
import { requireRole } from "@/lib/permissions";
import { readJson, route, ok } from "@/lib/api-helpers";

const schema = z.object({
  spaceId: z.string().min(1),
  folderId: z.string().nullish(),
  name: z.string().trim().min(1, "name is required"),
  kind: z.enum(["PLANNING", "DEV", "TEST", "MARKET"]).optional(),
});

export const POST = route(async (req) => {
  await requireRole("MEMBER");
  const { spaceId, folderId, name, kind } = await readJson(req, schema);
  const list = await createListWithDefaults({ spaceId, folderId: folderId ?? null, name, kind });
  return ok(list);
});
