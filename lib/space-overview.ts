import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/api-helpers";
import { userSelect } from "@/lib/queries";
import { listsTimeGraph } from "@/lib/timesheet";
import { isEffortListKind } from "@/lib/list-kind";
import {
  folderLaunchOverdue,
  ownLoggedTotals,
  peopleEffort,
  taskEffortStats,
  uniqueAssignees,
  type PersonProfile,
} from "@/lib/overview-stats";

const folderStatusSelect = {
  id: true,
  name: true,
  color: true,
  type: true,
} as const;

const overviewTaskSelect = {
  id: true,
  listId: true,
  dueDate: true,
  completedAt: true,
  delayed: true,
  timeEstimate: true,
  status: { select: { type: true } },
  assignees: { select: { user: { select: userSelect } } },
} as const;

type OverviewTask = {
  id: string;
  listId: string;
  dueDate: Date | null;
  completedAt: Date | null;
  delayed: boolean;
  timeEstimate: number | null;
  status: { type: string };
  assignees: Array<{ user: PersonProfile }>;
};

function tasksForLists(tasks: OverviewTask[], listIds: string[]) {
  const allowed = new Set(listIds);
  return tasks.filter((t) => allowed.has(t.listId));
}

export async function getSpaceOverview(spaceId: string, folderId?: string | null) {
  const space = await prisma.space.findUnique({
    where: { id: spaceId },
    include: {
      folders: {
        orderBy: { position: "asc" },
        include: {
          status: { select: folderStatusSelect },
          lists: { orderBy: { position: "asc" }, select: { id: true, name: true, folderId: true, kind: true } },
        },
      },
      lists: {
        where: { folderId: null },
        orderBy: { position: "asc" },
        select: { id: true, name: true, folderId: true, kind: true },
      },
    },
  });
  if (!space) throw new ApiError(404, "Space not found");

  const focus = folderId ? space.folders.find((f) => f.id === folderId) : null;
  if (folderId && !focus) throw new ApiError(404, "Folder not found");

  const scopedLists = focus
    ? focus.lists
    : [...space.folders.flatMap((f) => f.lists), ...space.lists];
  const effortListIds = (lists: Array<{ id: string; kind: string }>) =>
    lists.filter((l) => isEffortListKind(l.kind)).map((l) => l.id);
  const allEffortIds = effortListIds([...space.folders.flatMap((f) => f.lists), ...space.lists]);

  const tasks: OverviewTask[] = allEffortIds.length
    ? await prisma.task.findMany({
        where: { listId: { in: allEffortIds }, archived: false },
        select: overviewTaskSelect,
      })
    : [];
  const graph = await listsTimeGraph(allEffortIds);

  const folders = space.folders.map((folder) => {
    const ids = effortListIds(folder.lists);
    const folderTasks = tasksForLists(tasks, ids);
    const logged = ownLoggedTotals(graph.entries, new Set(folderTasks.map((t) => t.id)));
    const stats = taskEffortStats(folderTasks, logged.total);
    return {
      id: folder.id,
      name: folder.name,
      spaceId: folder.spaceId,
      startAt: folder.startAt,
      targetLaunchAt: folder.targetLaunchAt,
      statusId: folder.statusId,
      status: folder.status,
      lists: folder.lists,
      stats,
      assignees: uniqueAssignees(folderTasks),
      launchOverdue: folderLaunchOverdue(folder.targetLaunchAt, stats.total - stats.completed),
    };
  });

  const scopedTasks = tasksForLists(tasks, effortListIds(scopedLists));
  const scopedLogged = ownLoggedTotals(graph.entries, new Set(scopedTasks.map((t) => t.id)));
  const profiles = new Map<string, PersonProfile>();
  for (const task of scopedTasks) {
    for (const a of task.assignees) profiles.set(a.user.id, a.user);
  }
  const missing = Object.keys(scopedLogged.byUser).filter((id) => !profiles.has(id));
  if (missing.length) {
    const extra = await prisma.user.findMany({ where: { id: { in: missing } }, select: userSelect });
    for (const u of extra) profiles.set(u.id, u);
  }

  return {
    space: { id: space.id, name: space.name, color: space.color, icon: space.icon },
    folder: focus ? folders.find((f) => f.id === focus.id) ?? null : null,
    folders,
    lists: scopedLists,
    stats: taskEffortStats(scopedTasks, scopedLogged.total),
    people: peopleEffort(scopedTasks, scopedLogged.byUser, [...profiles.values()]),
  };
}

export type SpaceOverview = Awaited<ReturnType<typeof getSpaceOverview>>;
