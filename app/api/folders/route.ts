import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { readJson, route, ok } from "@/lib/api-helpers";
import { createFolder } from "@/lib/folder-service";

const schema = z.object({
  spaceId: z.string().min(1),
  name: z.string().trim().min(1, "name is required"),
  startAt: z.string().nullable().optional(),
  targetLaunchAt: z.string().nullable().optional(),
  statusId: z.string().min(1).optional(),
});

export const POST = route(async (req) => {
  await requireRole("MEMBER");
  const body = await readJson(req, schema);
  const folder = await createFolder(body);
  return ok(folder);
});
