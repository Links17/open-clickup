import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { readJson, route, ok } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ itemId: string }> };
const schema = z.object({
  name: z.string().trim().min(1).optional(),
  resolved: z.boolean().optional(),
});

export const PATCH = route(async (req, { params }: Ctx) => {
  const { itemId } = await params;
  await requireRole("MEMBER");
  const data = await readJson(req, schema);
  const item = await prisma.checklistItem.update({ where: { id: itemId }, data });
  return ok(item);
});

export const DELETE = route(async (_req, { params }: Ctx) => {
  const { itemId } = await params;
  await requireRole("MEMBER");
  await prisma.checklistItem.delete({ where: { id: itemId } });
  return ok({ ok: true });
});
