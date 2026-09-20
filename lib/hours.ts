import { prisma } from "@/lib/db";
import { userSelect } from "@/lib/queries";
import { listsTimeGraph, workspaceCapMinutes } from "@/lib/timesheet";
import { ROLE_RANK, type Role } from "@/lib/roles";
import { ownLoggedTotals } from "@/lib/overview-stats";
import { buildHoursOverview, type HoursPerson } from "@/lib/hours-stats";
import { EFFORT_LIST_KINDS } from "@/lib/list-kind";

export * from "@/lib/hours-stats";

export async function getWorkspaceHours(workspaceId: string, userId: string, role: Role) {
  const lead = ROLE_RANK[role] >= ROLE_RANK.ADMIN;
  const [lists, capMinutes] = await Promise.all([
    prisma.list.findMany({
      where: { space: { workspaceId }, kind: { in: [...EFFORT_LIST_KINDS] } },
      select: { id: true },
    }),
    workspaceCapMinutes(workspaceId),
  ]);
  const listIds = lists.map((l) => l.id);
  const [tasks, modules, graph] = await Promise.all([
    listIds.length
      ? prisma.task.findMany({
          where: { listId: { in: listIds }, archived: false },
          select: {
            id: true,
            name: true,
            listId: true,
            dueDate: true,
            completedAt: true,
            delayed: true,
            timeEstimate: true,
            moduleId: true,
            status: { select: { type: true, name: true, color: true } },
            assignees: { select: { user: { select: userSelect } } },
          },
        })
      : Promise.resolve([]),
    prisma.featureModule.findMany({
      where: { workspaceId },
      select: { id: true, parentId: true, name: true },
    }),
    listsTimeGraph(listIds),
  ]);

  const extraIds = Object.keys(
    ownLoggedTotals(graph.entries, new Set(tasks.map((t) => t.id))).byUser,
  ).filter((id) => !tasks.some((t) => t.assignees.some((a) => a.user.id === id)));
  const extraUsers =
    extraIds.length > 0
      ? await prisma.user.findMany({ where: { id: { in: extraIds } }, select: userSelect })
      : [];
  const extraById = new Map(extraUsers.map((u) => [u.id, u]));

  const overview = buildHoursOverview({
    tasks,
    entries: graph.entries,
    modules,
    userId,
    lead,
    capMinutes,
  });
  const patchPerson = (p: HoursPerson): HoursPerson => {
    const extra = extraById.get(p.userId);
    return extra ? { ...p, name: extra.name, color: extra.color, avatarUrl: extra.avatarUrl } : p;
  };
  return {
    ...overview,
    people: overview.people.map(patchPerson),
    items: overview.items.map((item) => ({
      ...item,
      assignees: item.assignees.map((a) => extraById.get(a.id) ?? a),
    })),
    delays: overview.delays.map((d) => ({
      ...d,
      assignees: d.assignees.map((a) => extraById.get(a.id) ?? a),
    })),
  };
}
