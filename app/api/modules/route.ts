import { z } from "zod";
import { requireRole } from "@/lib/permissions";
import { readJson, route, ok } from "@/lib/api-helpers";
import { createModule, listModules } from "@/lib/module-service";

const schema = z.object({
  name: z.string().trim().min(1, "name is required").max(80),
  parentId: z.string().nullish(),
  productCode: z.string().trim().max(40).nullish(),
});

export const GET = route(async () => {
  const { workspaceId } = await requireRole("MEMBER");
  const modules = await listModules(workspaceId);
  return ok(modules);
});

export const POST = route(async (req) => {
  const { workspaceId } = await requireRole("MEMBER");
  const { name, parentId, productCode } = await readJson(req, schema);
  const created = await createModule({
    workspaceId,
    name,
    parentId: parentId ?? null,
    productCode: productCode ?? null,
  });
  return ok(created);
});
