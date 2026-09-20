import { describe, it, expect } from "vitest";
import {
  computeDelayed,
  delayStatus,
  folderLaunchOverdue,
  ownLoggedTotals,
  peopleEffort,
  taskEffortStats,
  taskOverviewStats,
} from "@/lib/overview-stats";

describe("taskOverviewStats", () => {
  const now = new Date("2026-09-17T12:00:00");

  it("counts completed and overdue root tasks", () => {
    const stats = taskOverviewStats(
      [
        { dueDate: "2026-09-10", status: { type: "ACTIVE" } },
        { dueDate: "2026-09-20", status: { type: "NOT_STARTED" } },
        { dueDate: "2026-09-01", status: { type: "DONE" }, completedAt: "2026-08-20" },
        { dueDate: null, status: { type: "ACTIVE" } },
      ],
      now,
    );
    expect(stats).toEqual({ total: 4, completed: 1, overdue: 1 });
  });

  it("keeps delay after a late DONE or CLOSED completion", () => {
    const late = taskOverviewStats(
      [
        {
          dueDate: "2026-09-10",
          status: { type: "DONE" },
          completedAt: "2026-09-17",
          delayed: true,
        },
        {
          dueDate: "2026-09-10",
          status: { type: "CLOSED" },
          completedAt: "2026-09-16",
        },
      ],
      now,
    );
    expect(late).toEqual({ total: 2, completed: 2, overdue: 2 });
  });
});

describe("delayStatus matches Base 是否延期", () => {
  const now = new Date("2026-09-17T12:00:00");

  it("is empty without assignee or due date", () => {
    expect(delayStatus({ dueDate: "2026-09-10", hasAssignee: false, statusName: "进行中", now })).toBeNull();
    expect(delayStatus({ dueDate: null, hasAssignee: true, statusName: "进行中", now })).toBeNull();
  });

  it("marks open work delayed only after the due calendar day", () => {
    expect(delayStatus({ dueDate: "2026-09-10", hasAssignee: true, statusName: "进行中", now })).toBe("delayed");
    expect(delayStatus({ dueDate: "2026-09-17", hasAssignee: true, statusName: "进行中", now })).toBe("ok");
    expect(delayStatus({ dueDate: "2026-09-10", hasAssignee: true, statusName: "已取消", now })).toBe("delayed");
  });

  it("uses 已完成 + 实际完成时间, not CLOSED type", () => {
    expect(
      delayStatus({
        dueDate: "2026-09-10",
        hasAssignee: true,
        statusName: "已完成",
        completedAt: "2026-09-16",
        now,
      }),
    ).toBe("delayed");
    expect(
      delayStatus({
        dueDate: "2026-09-10",
        hasAssignee: true,
        statusName: "已完成",
        completedAt: null,
        now,
      }),
    ).toBe("ok");
    expect(
      delayStatus({
        dueDate: "2026-09-20",
        hasAssignee: true,
        statusName: "已完成",
        completedAt: "2026-09-17",
        now,
      }),
    ).toBe("ok");
  });
});

describe("computeDelayed", () => {
  const now = new Date("2026-09-17T12:00:00");

  it("latches delay when completing after the due date", () => {
    expect(
      computeDelayed({
        dueDate: "2026-09-10",
        statusType: "DONE",
        completedAt: "2026-09-17",
        previouslyDelayed: true,
        now,
      }),
    ).toBe(true);
    expect(
      computeDelayed({
        dueDate: "2026-09-10",
        statusType: "CLOSED",
        completedAt: "2026-09-17",
        previouslyDelayed: false,
        now,
      }),
    ).toBe(true);
  });

  it("does not mark on-time completion as delayed", () => {
    expect(
      computeDelayed({
        dueDate: "2026-09-20",
        statusType: "DONE",
        completedAt: "2026-09-17",
        previouslyDelayed: false,
        now,
      }),
    ).toBe(false);
  });
});

describe("folderLaunchOverdue", () => {
  const now = new Date("2026-09-17T12:00:00");

  it("is overdue only when launch day passed and work remains", () => {
    expect(folderLaunchOverdue("2026-09-10", 2, now)).toBe(true);
    expect(folderLaunchOverdue("2026-09-10", 0, now)).toBe(false);
    expect(folderLaunchOverdue("2026-09-20", 2, now)).toBe(false);
    expect(folderLaunchOverdue(null, 2, now)).toBe(false);
  });
});

describe("taskEffortStats", () => {
  const now = new Date("2026-09-17T12:00:00");

  it("sums estimates and treats a missing side as zero variance", () => {
    const tasks = [
      { dueDate: null, status: { type: "ACTIVE" }, timeEstimate: 120 },
      { dueDate: null, status: { type: "DONE" }, timeEstimate: 60 },
    ];
    expect(taskEffortStats(tasks, 0, now)).toMatchObject({
      total: 2,
      completed: 1,
      estimateMinutes: 180,
      loggedSeconds: 0,
      varianceSeconds: -180 * 60,
    });
    expect(taskEffortStats([{ dueDate: null, status: { type: "ACTIVE" }, timeEstimate: null }], 3600, now)).toMatchObject({
      estimateMinutes: 0,
      loggedSeconds: 3600,
      varianceSeconds: 3600,
    });
  });
});

describe("ownLoggedTotals", () => {
  it("sums entry duration and does not roll parent trees", () => {
    const parent = "p";
    const child = "c";
    const entries = [
      { taskId: parent, userId: "u1", duration: 3600, startedAt: new Date(), endedAt: new Date() },
      { taskId: child, userId: "u1", duration: 1800, startedAt: new Date(), endedAt: new Date() },
      { taskId: child, userId: "u2", duration: 600, startedAt: new Date(), endedAt: new Date() },
    ];
    const all = ownLoggedTotals(entries, new Set([parent, child]));
    expect(all.total).toBe(6000);
    expect(all.byUser).toEqual({ u1: 5400, u2: 600 });
    expect(ownLoggedTotals(entries, new Set([parent])).total).toBe(3600);
  });
});

describe("peopleEffort", () => {
  it("counts assigned and active tasks; keeps estimate off the person row", () => {
    const alice = { id: "a", name: "Alice", color: "#111", avatarUrl: null };
    const bob = { id: "b", name: "Bob", color: "#222", avatarUrl: null };
    const rows = peopleEffort(
      [
        { status: { type: "ACTIVE" }, assignees: [{ user: alice }] },
        { status: { type: "DONE" }, assignees: [{ user: alice }, { user: bob }] },
      ],
      { a: 1800, b: 0 },
      [alice, bob],
    );
    expect(rows.map((r) => ({ id: r.userId, tasks: r.taskCount, active: r.activeCount, logged: r.loggedSeconds }))).toEqual([
      { id: "a", tasks: 2, active: 1, logged: 1800 },
      { id: "b", tasks: 1, active: 0, logged: 0 },
    ]);
  });
});
