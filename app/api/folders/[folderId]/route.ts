import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/permissions";
import { readJson, route, ok } from "@/lib/api-helpers";
import { updateFolder } from "@/lib/folder-service";
import { publish } from "@/lib/events";

type Ctx = { params: Promise<{ folderId: string }> };
const schema = z.object({
  name: z.string().trim().min(1).optional(),
  collapsed: z.boolean().optional(),
  startAt: z.string().nullable().optional(),
  targetLaunchAt: z.string().nullable().optional(),
  statusId: z.string().min(1).optional(),
});

export const PATCH = route(async (req, { params }: Ctx) => {
  const { folderId } = await params;
  await requireRole("MEMBER");
  const data = await readJson(req, schema);
  const folder = await updateFolder(folderId, data);
  return ok(folder);
});

export const DELETE = route(async (_req, { params }: Ctx) => {
  const { folderId } = await params;
  await requireRole("MEMBER");
  await prisma.folder.delete({ where: { id: folderId } });
  publish({ type: "bootstrap" });
  return ok({ ok: true });
});
