import { describe, expect, it } from "vitest";
import {
  DAY_CAP_SECONDS,
  WEEK_CAP_SECONDS,
  buildHoursLedger,
  summarizeHoursLedger,
  toYmd,
  weekdayWindow,
  type LedgerTaskInput,
} from "@/lib/hours-ledger";

const TODAY = "2026-09-18";

function engineer(id = "eng", name = "王宗明"): LedgerTaskInput["assignees"][number] {
  return { id, name, jobKind: "ENGINEER" };
}

function task(partial: Partial<LedgerTaskInput> & Pick<LedgerTaskInput, "id" | "name">): LedgerTaskInput {
  return {
    parentId: null,
    startDate: "2026-09-14",
    dueDate: "2026-09-18",
    completedAt: null,
    timeEstimate: 480,
    moduleId: "mod-1",
    statusName: "进行中",
    statusType: "ACTIVE",
    listId: "list-dev",
    listName: "研发过程",
    listKind: "DEV",
    folderId: "folder-1",
    folderName: "v1",
    spaceId: "space-1",
    spaceName: "SenseCraft HMI",
    assignees: [engineer()],
    ...partial,
  };
}

const modules = [
  { id: "prod-1", parentId: null, name: "SenseCraft HMI" },
  { id: "mod-1", parentId: "prod-1", name: "播放器" },
];
const users = [{ id: "eng", name: "王宗明", jobKind: "ENGINEER" }];

describe("toYmd", () => {
  it("keeps bare dates and converts Shanghai DateTimes", () => {
    expect(toYmd("2026-09-14")).toBe("2026-09-14");
    expect(toYmd(new Date("2026-09-13T16:00:00.000Z"))).toBe("2026-09-14");
  });
});

describe("weekdayWindow", () => {
  it("keeps Mon–Fri only", () => {
    expect(weekdayWindow("2026-09-14", "2026-09-20")).toEqual([
      "2026-09-14",
      "2026-09-15",
      "2026-09-16",
      "2026-09-17",
      "2026-09-18",
    ]);
  });
});

describe("buildHoursLedger", () => {
  it("flags missing dates, assignee, module, estimate, and logged", () => {
    const ledger = buildHoursLedger({
      tasks: [
        task({
          id: "gap",
          name: "缺字段",
          startDate: null,
          dueDate: null,
          timeEstimate: null,
          moduleId: null,
          assignees: [],
        }),
      ],
      entries: [],
      modules,
      users,
      today: TODAY,
    });
    const row = ledger.tasks[0];
    expect(row.flags).toEqual(expect.arrayContaining([
      "missing_dates",
      "missing_assignee",
      "missing_module",
      "missing_estimate",
    ]));
    expect(row.flags).not.toContain("missing_logged");
    expect(ledger.issues.some((i) => i.kind === "missing_dates")).toBe(true);
  });

  it("marks long spans and exclusive minutes from weekday count", () => {
    const ledger = buildHoursLedger({
      tasks: [
        task({
          id: "long",
          name: "跨四周",
          startDate: "2026-08-03",
          dueDate: "2026-08-28",
        }),
      ],
      entries: [],
      modules,
      users,
      today: TODAY,
    });
    const row = ledger.tasks[0];
    expect(row.weekdaySpan).toBe(20);
    expect(row.exclusiveMinutes).toBe(20 * 8 * 60);
    expect(row.flags).toContain("very_long_span");
    expect(row.flags).toContain("missing_logged");
  });

  it("does not let parent or cancelled tasks occupy person-days", () => {
    const ledger = buildHoursLedger({
      tasks: [
        task({ id: "parent", name: "目录" }),
        task({ id: "child", name: "叶子", parentId: "parent" }),
        task({ id: "cancel", name: "作废", statusName: "已取消", statusType: "CLOSED" }),
      ],
      entries: [],
      modules,
      users,
      today: TODAY,
    });
    expect(ledger.tasks.find((t) => t.taskId === "parent")?.occupies).toBe(false);
    expect(ledger.tasks.find((t) => t.taskId === "cancel")?.occupies).toBe(false);
    expect(ledger.personDays.every((d) => d.assigned.every((t) => t.taskId === "child"))).toBe(true);
  });

  it("builds parallel person-days and leaves unallocated capacity", () => {
    const ledger = buildHoursLedger({
      tasks: [
        task({ id: "a", name: "任务A" }),
        task({ id: "b", name: "任务B" }),
      ],
      entries: [
        {
          taskId: "a",
          userId: "eng",
          workDate: "2026-09-14",
          duration: 2 * 3600,
          startedAt: "2026-09-14T01:00:00.000Z",
          endedAt: "2026-09-14T03:00:00.000Z",
        },
      ],
      modules,
      users,
      today: TODAY,
    });
    const monday = ledger.personDays.find((d) => d.date === "2026-09-14")!;
    expect(monday.assigned.map((t) => t.taskId).sort()).toEqual(["a", "b"]);
    expect(monday.parallel).toBe(true);
    expect(monday.loggedSeconds).toBe(2 * 3600);
    expect(monday.unallocatedSeconds).toBe(DAY_CAP_SECONDS - 2 * 3600);
    expect(monday.overCap).toBe(false);
  });

  it("flags day and week over cap, and needs_allocation for multi-assignee tasks", () => {
    const ledger = buildHoursLedger({
      tasks: [
        task({
          id: "pair",
          name: "双人任务",
          assignees: [engineer("eng"), engineer("ops", "张殿晶")],
        }),
      ],
      entries: [
        {
          taskId: "pair",
          userId: "eng",
          workDate: "2026-09-14",
          duration: 9 * 3600,
          startedAt: "2026-09-14T01:00:00.000Z",
          endedAt: "2026-09-14T10:00:00.000Z",
        },
        {
          taskId: "pair",
          userId: "eng",
          workDate: "2026-09-15",
          duration: 32 * 3600,
          startedAt: "2026-09-15T01:00:00.000Z",
          endedAt: "2026-09-16T09:00:00.000Z",
        },
      ],
      modules,
      users: [...users, { id: "ops", name: "张殿晶", jobKind: "OPS" }],
      today: TODAY,
    });
    expect(ledger.tasks[0].flags).toContain("needs_allocation");
    expect(ledger.issues.some((i) => i.kind === "day_over_cap")).toBe(true);
    const week = ledger.personWeeks.find((w) => w.userId === "eng")!;
    expect(week.loggedSeconds).toBe(41 * 3600);
    expect(week.overCap).toBe(true);
    expect(week.capSeconds).toBe(WEEK_CAP_SECONDS);
    expect(ledger.issues.some((i) => i.kind === "week_over_cap")).toBe(true);
  });

  it("keeps weekend logs as person-days without inventing 8h cap", () => {
    const ledger = buildHoursLedger({
      tasks: [task({ id: "a", name: "任务A" })],
      entries: [
        {
          taskId: "a",
          userId: "eng",
          workDate: "2026-09-19",
          duration: 3600,
          startedAt: "2026-09-19T01:00:00.000Z",
          endedAt: "2026-09-19T02:00:00.000Z",
        },
      ],
      modules,
      users,
      today: TODAY,
    });
    const sat = ledger.personDays.find((d) => d.date === "2026-09-19")!;
    expect(sat.weekday).toBe(false);
    expect(sat.capSeconds).toBe(0);
    expect(ledger.issues.some((i) => i.kind === "weekend_logged")).toBe(true);
  });

  it("summarizes issue counts without writing anything", () => {
    const ledger = buildHoursLedger({
      tasks: [task({ id: "a", name: "任务A", assignees: [engineer(), engineer("b", "谷丽红")] })],
      entries: [],
      modules,
      users: [...users, { id: "b", name: "谷丽红", jobKind: "ENGINEER" }],
      today: TODAY,
    });
    const summary = summarizeHoursLedger(ledger);
    expect(summary.issues.needs_allocation).toBe(1);
    expect(summary.issues.missing_logged).toBe(1);
    expect(summary.effortLeafCount).toBe(1);
  });
});
