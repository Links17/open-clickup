import "dotenv/config";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import { createTask, updateTask } from "@/lib/tasks";

// Service-layer integration tests against a real Postgres (the CI build job
// provides one). Each run builds its own isolated workspace and tears it down.

let userId: string;
let listId: string;
const status: Record<string, string> = {}; // type -> id

beforeAll(async () => {
  const user = await prisma.user.create({
    data: { email: `itest-${Date.now()}@example.com`, name: "Integration Tester" },
  });
  userId = user.id;

  const workspace = await prisma.workspace.create({ data: { name: "ITest WS" } });
  await prisma.workspaceMember.create({
    data: { workspaceId: workspace.id, userId, role: "OWNER" },
  });
  const space = await prisma.space.create({ data: { workspaceId: workspace.id, name: "ITest Space" } });
  const list = await prisma.list.create({ data: { spaceId: space.id, name: "ITest List" } });
  listId = list.id;

  const defs: [string, "NOT_STARTED" | "ACTIVE" | "DONE" | "CLOSED"][] = [
    ["To Do", "NOT_STARTED"],
    ["In Progress", "ACTIVE"],
    ["Done", "DONE"],
    ["Closed", "CLOSED"],
  ];
  for (let i = 0; i < defs.length; i++) {
    const s = await prisma.status.create({
      data: { listId, name: defs[i][0], type: defs[i][1], position: i },
    });
    status[defs[i][1]] = s.id;
  }
});

afterAll(async () => {
  // delete the workspace (cascades space → list → tasks → activities, etc.)
  const list = await prisma.list.findUnique({ where: { id: listId }, select: { space: { select: { workspaceId: true } } } });
  if (list) await prisma.workspace.delete({ where: { id: list.space.workspaceId } }).catch(() => {});
  await prisma.user.delete({ where: { id: userId } }).catch(() => {});
});

describe("createTask", () => {
  it("defaults to the list's first status and logs a 'created' activity", async () => {
    const task = await createTask({ listId, name: "Created task", createdById: userId });
    expect(task.statusId).toBe(status.NOT_STARTED);
    const activities = await prisma.activity.findMany({ where: { taskId: task.id } });
    expect(activities.map((a) => a.type)).toContain("created");
  });
});

describe("updateTask status change", () => {
  it("sets completedAt and logs status_changed when moved to a DONE status", async () => {
    const task = await createTask({ listId, name: "Status task", createdById: userId });
    const updated = await updateTask(task.id, { statusId: status.DONE }, userId);
    expect(updated.completedAt).not.toBeNull();
    const acts = await prisma.activity.findMany({ where: { taskId: task.id }, orderBy: { createdAt: "desc" } });
    expect(acts.map((a) => a.type)).toContain("status_changed");
  });

  it("clears completedAt when moved back to a non-DONE status", async () => {
    const task = await createTask({ listId, name: "Reopen task", createdById: userId });
    await updateTask(task.id, { statusId: status.DONE }, userId);
    const reopened = await updateTask(task.id, { statusId: status.ACTIVE }, userId);
    expect(reopened.completedAt).toBeNull();
  });

  it("sets completedAt for CLOSED and keeps delayed after completing late", async () => {
    const task = await createTask({ listId, name: "Late closed", createdById: userId });
    const due = new Date();
    due.setDate(due.getDate() - 3);
    await updateTask(task.id, { dueDate: due.toISOString(), assigneeIds: [userId] }, userId);
    const done = await updateTask(task.id, { statusId: status.DONE }, userId);
    expect(done.delayed).toBe(true);
    expect(done.completedAt).not.toBeNull();
    const firstCompletedAt = done.completedAt!.toISOString();
    const closed = await updateTask(task.id, { statusId: status.CLOSED }, userId);
    expect(closed.delayed).toBe(true);
    expect(closed.completedAt?.toISOString()).toBe(firstCompletedAt);
  });

  it("accepts an explicit completedAt and recomputes delayed", async () => {
    const task = await createTask({ listId, name: "Base completed", createdById: userId });
    await updateTask(
      task.id,
      { dueDate: "2026-08-10T12:00:00.000Z", assigneeIds: [userId], statusId: status.DONE },
      userId,
    );
    const late = await updateTask(task.id, { completedAt: "2026-08-20T12:00:00.000Z" }, userId);
    expect(late.completedAt?.toISOString()).toBe("2026-08-20T12:00:00.000Z");
    expect(late.delayed).toBe(true);
    const onTime = await updateTask(task.id, { completedAt: "2026-08-09T12:00:00.000Z" }, userId);
    expect(onTime.completedAt?.toISOString()).toBe("2026-08-09T12:00:00.000Z");
    expect(onTime.delayed).toBe(false);
  });
});

describe("recurring tasks", () => {
  it("spawns the next occurrence when a recurring task is completed", async () => {
    const task = await createTask({ listId, name: "Recurring task", createdById: userId });
    await updateTask(task.id, { recurrence: "WEEKLY", dueDate: "2026-06-10T12:00:00.000Z" }, userId);
    await updateTask(task.id, { statusId: status.DONE }, userId);

    const all = await prisma.task.findMany({ where: { listId, name: "Recurring task" } });
    expect(all).toHaveLength(2);
    const spawned = all.find((t) => t.statusId === status.NOT_STARTED);
    expect(spawned).toBeTruthy();
    expect(spawned!.recurrence).toBe("WEEKLY");
    // due date advanced by 7 days (Jun 10 -> Jun 17)
    expect(spawned!.dueDate?.toISOString().slice(0, 10)).toBe("2026-06-17");
  });
});

describe("assignee diffing", () => {
  it("logs assignee_added then assignee_removed across updates", async () => {
    const task = await createTask({ listId, name: "Assign task", createdById: userId });
    await updateTask(task.id, { assigneeIds: [userId] }, userId);
    let assignees = await prisma.taskAssignee.findMany({ where: { taskId: task.id } });
    expect(assignees).toHaveLength(1);

    await updateTask(task.id, { assigneeIds: [] }, userId);
    assignees = await prisma.taskAssignee.findMany({ where: { taskId: task.id } });
    expect(assignees).toHaveLength(0);

    const types = (await prisma.activity.findMany({ where: { taskId: task.id } })).map((a) => a.type);
    expect(types).toContain("assignee_added");
    expect(types).toContain("assignee_removed");
  });
});

describe("planning lists do not record hours", () => {
  it("rejects timeEstimate on a PLANNING list", async () => {
    const existing = await prisma.list.findUniqueOrThrow({ where: { id: listId }, select: { spaceId: true } });
    const planning = await prisma.list.create({
      data: { spaceId: existing.spaceId, name: "产品规划", kind: "PLANNING" },
    });
    const st = await prisma.status.create({
      data: { listId: planning.id, name: "规划中", type: "NOT_STARTED", position: 0 },
    });
    const task = await prisma.task.create({
      data: { listId: planning.id, statusId: st.id, name: "PRD", position: 1 },
    });
    await expect(updateTask(task.id, { timeEstimate: 120 }, userId)).rejects.toMatchObject({
      status: 400,
      message: "This list does not record hours.",
    });
  });
});
