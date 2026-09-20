import { z } from "zod";
import { prisma } from "@/lib/db";
import { Priority } from "@/lib/generated/prisma/client";
import { requireRole } from "@/lib/permissions";
import { readJson, route, ok } from "@/lib/api-helpers";
import { publish } from "@/lib/events";
import { isCompleteType } from "@/lib/status";
import { delayStatus } from "@/lib/overview-stats";

async function notifyLists(ids: string[]) {
  const tasks = await prisma.task.findMany({ where: { id: { in: ids } }, select: { listId: true } });
  for (const listId of new Set(tasks.map((t) => t.listId))) publish({ type: "list", listId });
}

const schema = z.object({
  ids: z.array(z.string()).min(1, "ids[] required"),
  delete: z.boolean().optional(),
  patch: z
    .object({
      statusId: z.string().optional(),
      priority: z.enum(["URGENT", "HIGH", "NORMAL", "LOW"]).nullish(),
      assigneeIds: z.array(z.string()).optional(),
    })
    .optional(),
});

export const POST = route(async (req) => {
  await requireRole("MEMBER");
  const { ids, patch, delete: del } = await readJson(req, schema);

  if (del) {
    await notifyLists(ids); // resolve listIds before the rows are gone
    await prisma.task.deleteMany({ where: { id: { in: ids } } });
    return ok({ ok: true, deleted: ids.length });
  }

  if (patch?.statusId || patch?.priority !== undefined) {
    const st = patch.statusId ? await prisma.status.findUnique({ where: { id: patch.statusId } }) : null;
    const rows = await prisma.task.findMany({
      where: { id: { in: ids } },
      include: { status: { select: { type: true, name: true } }, assignees: { select: { userId: true } } },
    });
    const now = new Date();
    await prisma.$transaction(
      rows.map((row) => {
        const statusType = st?.type ?? row.status.type;
        const statusName = st?.name ?? row.status.name;
        const nowComplete = isCompleteType(statusType);
        const completedAt = patch.statusId
          ? nowComplete
            ? (row.completedAt ?? now)
            : null
          : row.completedAt;
        const hasAssignee = patch.assigneeIds !== undefined ? patch.assigneeIds.length > 0 : row.assignees.length > 0;
        return prisma.task.update({
          where: { id: row.id },
          data: {
            ...(patch.statusId ? { statusId: patch.statusId, completedAt } : {}),
            ...(patch.priority !== undefined ? { priority: patch.priority as Priority | null } : {}),
            delayed:
              delayStatus({
                dueDate: row.dueDate,
                statusName,
                statusType,
                completedAt,
                hasAssignee,
                now,
              }) === "delayed",
          },
        });
      }),
    );
  }

  if (patch?.assigneeIds) {
    await prisma.$transaction([
      prisma.taskAssignee.deleteMany({ where: { taskId: { in: ids } } }),
      prisma.taskAssignee.createMany({
        data: ids.flatMap((taskId) =>
          patch.assigneeIds!.map((userId) => ({ taskId, userId })),
        ),
        skipDuplicates: true,
      }),
    ]);
    if (!patch.statusId && patch.priority === undefined) {
      const rows = await prisma.task.findMany({
        where: { id: { in: ids } },
        include: { status: { select: { type: true, name: true } } },
      });
      const now = new Date();
      const hasAssignee = patch.assigneeIds.length > 0;
      await prisma.$transaction(
        rows.map((row) =>
          prisma.task.update({
            where: { id: row.id },
            data: {
              delayed:
                delayStatus({
                  dueDate: row.dueDate,
                  statusName: row.status.name,
                  statusType: row.status.type,
                  completedAt: row.completedAt,
                  hasAssignee,
                  now,
                }) === "delayed",
            },
          }),
        ),
      );
    }
  }

  await notifyLists(ids);
  return ok({ ok: true, updated: ids.length });
});
