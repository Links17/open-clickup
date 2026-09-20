import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import { createFolder, folderScheduleFromTasks, rollupFolderSchedule, updateFolder } from "@/lib/folder-service";
import { getSpaceOverview } from "@/lib/space-overview";
import { ensureModuleStatuses } from "@/lib/module-status-service";
import { createTask } from "@/lib/tasks";

let userId: string;
let workspaceId: string;
let spaceId: string;
let listId: string;

beforeAll(async () => {
  const user = await prisma.user.create({
    data: { email: `ov-${Date.now()}@example.com`, name: "Overview Tester" },
  });
  userId = user.id;
  const workspace = await prisma.workspace.create({ data: { name: "Overview WS" } });
  workspaceId = workspace.id;
  await prisma.workspaceMember.create({ data: { workspaceId, userId, role: "OWNER" } });
  const space = await prisma.space.create({ data: { workspaceId, name: "Product" } });
  spaceId = space.id;
  const list = await prisma.list.create({ data: { spaceId, name: "Loose" } });
  listId = list.id;
  await prisma.status.create({ data: { listId, name: "To Do", type: "NOT_STARTED", position: 0 } });
});

afterAll(async () => {
  await prisma.workspace.delete({ where: { id: workspaceId } }).catch(() => {});
  await prisma.user.delete({ where: { id: userId } }).catch(() => {});
});

describe("version folders", () => {
  it("defaults to the first workspace module status and stores launch date", async () => {
    const statuses = await ensureModuleStatuses(workspaceId);
    const folder = await createFolder({
      spaceId,
      name: "v0.1",
      startAt: "2026-09-01",
      targetLaunchAt: "2026-10-01",
    });
    expect(folder.statusId).toBe(statuses[0].id);
    expect(folder.status.name).toBe("规划");
    expect(folder.startAt).toBeTruthy();
    expect(folder.targetLaunchAt).toBeTruthy();

    const next = statuses.find((s) => s.name === "预研");
    expect(next).toBeTruthy();
    const patched = await updateFolder(folder.id, { statusId: next!.id });
    expect(patched.status.name).toBe("预研");

    const overview = await getSpaceOverview(spaceId);
    expect(overview.folders.some((f) => f.id === folder.id && f.status.name === "预研")).toBe(true);
    expect(overview.stats.total).toBeGreaterThanOrEqual(0);

    const scoped = await getSpaceOverview(spaceId, folder.id);
    expect(scoped.folder?.id).toBe(folder.id);
  });

  it("counts tasks under a version folder", async () => {
    const folder = await createFolder({ spaceId, name: "v1.0" });
    const list = await prisma.list.create({ data: { spaceId, folderId: folder.id, name: "Sprint" } });
    const status = await prisma.status.create({ data: { listId: list.id, name: "To Do", type: "NOT_STARTED", position: 0 } });
    await createTask({ listId: list.id, name: "Ship", statusId: status.id, createdById: userId });
    const overview = await getSpaceOverview(spaceId, folder.id);
    expect(overview.stats.total).toBe(1);
    expect(overview.folder?.stats.total).toBe(1);
  });

  it("sums estimates and own logged time including subtasks without parent rollup", async () => {
    const folder = await createFolder({ spaceId, name: "v2.0 effort" });
    const list = await prisma.list.create({ data: { spaceId, folderId: folder.id, name: "Sprint E" } });
    const todo = await prisma.status.create({ data: { listId: list.id, name: "To Do", type: "NOT_STARTED", position: 0 } });
    const doing = await prisma.status.create({ data: { listId: list.id, name: "Doing", type: "ACTIVE", position: 1 } });
    const parent = await createTask({
      listId: list.id,
      name: "Parent",
      statusId: todo.id,
      createdById: userId,
      assigneeIds: [userId],
    });
    const child = await createTask({
      listId: list.id,
      name: "Child",
      statusId: doing.id,
      parentId: parent.id,
      createdById: userId,
      assigneeIds: [userId],
    });
    await prisma.task.update({ where: { id: parent.id }, data: { timeEstimate: 120 } });
    await prisma.task.update({ where: { id: child.id }, data: { timeEstimate: 60 } });
    await prisma.timeEntry.create({
      data: {
        taskId: parent.id,
        userId,
        workDate: new Date("2026-09-01"),
        duration: 3600,
        endedAt: new Date(),
      },
    });
    await prisma.timeEntry.create({
      data: {
        taskId: child.id,
        userId,
        workDate: new Date("2026-09-02"),
        duration: 1800,
        endedAt: new Date(),
      },
    });

    const overview = await getSpaceOverview(spaceId, folder.id);
    expect(overview.stats.total).toBe(2);
    expect(overview.stats.completed).toBe(0);
    expect(overview.stats.estimateMinutes).toBe(180);
    expect(overview.stats.loggedSeconds).toBe(5400);
    expect(overview.stats.varianceSeconds).toBe(5400 - 180 * 60);
    expect(overview.folder?.assignees.map((u) => u.id)).toEqual([userId]);
    expect(overview.people).toHaveLength(1);
    expect(overview.people[0]).toMatchObject({
      userId,
      taskCount: 2,
      activeCount: 1,
      loggedSeconds: 5400,
    });
  });

  it("rolls version dates from earliest start and latest due", async () => {
    expect(
      folderScheduleFromTasks([
        { startDate: "2026-07-10T16:00:00.000Z", dueDate: "2026-07-14T16:00:00.000Z", status: { name: "已完成" } },
        { startDate: "2026-07-07T16:00:00.000Z", dueDate: "2026-08-25T16:00:00.000Z", status: { name: "已完成" } },
        { startDate: "2026-06-01T16:00:00.000Z", dueDate: "2026-12-01T16:00:00.000Z", status: { name: "已取消" } },
      ]),
    ).toEqual({ startAt: "2026-07-08", targetLaunchAt: "2026-08-26" });

    const folder = await createFolder({ spaceId, name: "v3.0 schedule" });
    const list = await prisma.list.create({ data: { spaceId, folderId: folder.id, name: "研发过程" } });
    const todo = await prisma.status.create({ data: { listId: list.id, name: "待开始", type: "NOT_STARTED", position: 0 } });
    const cancelled = await prisma.status.create({ data: { listId: list.id, name: "已取消", type: "CLOSED", position: 1 } });
    const early = await createTask({ listId: list.id, name: "Early", statusId: todo.id, createdById: userId });
    const late = await createTask({ listId: list.id, name: "Late", statusId: todo.id, createdById: userId });
    const dropped = await createTask({ listId: list.id, name: "Dropped", statusId: cancelled.id, createdById: userId });
    await prisma.task.update({
      where: { id: early.id },
      data: { startDate: new Date("2026-07-07T16:00:00.000Z"), dueDate: new Date("2026-07-10T16:00:00.000Z") },
    });
    await prisma.task.update({
      where: { id: late.id },
      data: { startDate: new Date("2026-08-01T16:00:00.000Z"), dueDate: new Date("2026-08-25T16:00:00.000Z") },
    });
    await prisma.task.update({
      where: { id: dropped.id },
      data: { startDate: new Date("2026-01-01T16:00:00.000Z"), dueDate: new Date("2026-12-01T16:00:00.000Z") },
    });

    const rolled = await rollupFolderSchedule(folder.id);
    expect(rolled.startAt ? localDay(rolled.startAt) : null).toBe("2026-07-08");
    expect(rolled.targetLaunchAt ? localDay(rolled.targetLaunchAt) : null).toBe("2026-08-26");
  });
});

function localDay(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
