import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { route, ok } from "@/lib/api-helpers";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = route(async (_req, { params }: Ctx) => {
  const { id } = await params;
  await requireRole("MEMBER");
  await prisma.taskTemplate.delete({ where: { id } });
  return ok({ ok: true });
});
