import { prisma } from "@/lib/db";

/** Move all of `dropId` onto `keepId`, then delete the leftover user. */
export async function mergeUserInto(keepId: string, dropId: string) {
  if (keepId === dropId) return;

  await prisma.$transaction(async (tx) => {
    const drop = await tx.user.findUnique({ where: { id: dropId } });
    if (!drop) return;

    await tx.user.update({
      where: { id: dropId },
      data: {
        feishuOpenId: null,
        email: `merged-${dropId}@feishu.local`,
      },
    });

    await tx.task.updateMany({ where: { createdById: dropId }, data: { createdById: keepId } });
    await tx.activity.updateMany({ where: { userId: dropId }, data: { userId: keepId } });
    await tx.notification.updateMany({ where: { actorId: dropId }, data: { actorId: keepId } });
    await tx.notification.updateMany({ where: { userId: dropId }, data: { userId: keepId } });
    await tx.session.updateMany({ where: { userId: dropId }, data: { userId: keepId } });
    await tx.comment.updateMany({ where: { userId: dropId }, data: { userId: keepId } });

    const assignees = await tx.taskAssignee.findMany({ where: { userId: dropId } });
    for (const row of assignees) {
      const exists = await tx.taskAssignee.findUnique({
        where: { taskId_userId: { taskId: row.taskId, userId: keepId } },
      });
      if (exists) await tx.taskAssignee.delete({ where: { taskId_userId: { taskId: row.taskId, userId: dropId } } });
      else await tx.taskAssignee.update({ where: { taskId_userId: { taskId: row.taskId, userId: dropId } }, data: { userId: keepId } });
    }

    const watchers = await tx.taskWatcher.findMany({ where: { userId: dropId } });
    for (const row of watchers) {
      const exists = await tx.taskWatcher.findUnique({
        where: { taskId_userId: { taskId: row.taskId, userId: keepId } },
      });
      if (exists) await tx.taskWatcher.delete({ where: { taskId_userId: { taskId: row.taskId, userId: dropId } } });
      else await tx.taskWatcher.update({ where: { taskId_userId: { taskId: row.taskId, userId: dropId } }, data: { userId: keepId } });
    }

    const favorites = await tx.favorite.findMany({ where: { userId: dropId } });
    for (const row of favorites) {
      const exists = await tx.favorite.findUnique({
        where: { userId_listId: { userId: keepId, listId: row.listId } },
      });
      if (exists) await tx.favorite.delete({ where: { userId_listId: { userId: dropId, listId: row.listId } } });
      else await tx.favorite.update({ where: { userId_listId: { userId: dropId, listId: row.listId } }, data: { userId: keepId } });
    }

    const reactions = await tx.commentReaction.findMany({ where: { userId: dropId } });
    for (const row of reactions) {
      const exists = await tx.commentReaction.findUnique({
        where: { commentId_userId_emoji: { commentId: row.commentId, userId: keepId, emoji: row.emoji } },
      });
      if (exists) await tx.commentReaction.delete({ where: { id: row.id } });
      else await tx.commentReaction.update({ where: { id: row.id }, data: { userId: keepId } });
    }

    const entries = await tx.timeEntry.findMany({ where: { userId: dropId } });
    for (const row of entries) {
      const exists = await tx.timeEntry.findUnique({
        where: { taskId_userId_workDate: { taskId: row.taskId, userId: keepId, workDate: row.workDate } },
      });
      if (exists) await tx.timeEntry.delete({ where: { id: row.id } });
      else await tx.timeEntry.update({ where: { id: row.id }, data: { userId: keepId } });
    }

    const dropMemberships = await tx.workspaceMember.findMany({ where: { userId: dropId } });
    for (const row of dropMemberships) {
      const exists = await tx.workspaceMember.findUnique({
        where: { workspaceId_userId: { workspaceId: row.workspaceId, userId: keepId } },
      });
      if (exists) await tx.workspaceMember.delete({ where: { id: row.id } });
      else await tx.workspaceMember.update({ where: { id: row.id }, data: { userId: keepId } });
    }

    await tx.user.delete({ where: { id: dropId } });
  });
}
