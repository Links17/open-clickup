import { describe, it, expect } from "vitest";
import {
  delayDays,
  hoursScheduleKpis,
  isCurrentlyOverdue,
} from "@/lib/overview-stats";
import { buildHoursOverview, filterHoursItems, loadBand, productRootId, type HoursTask, type HoursTaskItem } from "@/lib/hours-stats";

const now = new Date("2026-09-17T12:00:00");

describe("delayDays", () => {
  it("counts calendar days from due to today for open overdue work", () => {
    expect(
      delayDays({
        dueDate: "2026-09-10",
        statusType: "ACTIVE",
        now,
      }),
    ).toBe(7);
  });

  it("counts calendar days from due to completion when finished late", () => {
    expect(
      delayDays({
        dueDate: "2026-09-10",
        statusType: "DONE",
        completedAt: "2026-09-16",
        previouslyDelayed: true,
        now,
      }),
    ).toBe(6);
  });

  it("is null when the task is on time", () => {
    expect(
      delayDays({
        dueDate: "2026-09-20",
        statusType: "ACTIVE",
        now,
      }),
    ).toBeNull();
    expect(
      delayDays({
        dueDate: "2026-09-17",
        statusType: "DONE",
        completedAt: "2026-09-17",
        now,
      }),
    ).toBeNull();
  });
});

describe("hoursScheduleKpis", () => {
  it("separates current overdue from delayed-complete and computes on-time rate", () => {
    const kpis = hoursScheduleKpis(
      [
        { dueDate: "2026-09-10", status: { type: "ACTIVE" } },
        {
          dueDate: "2026-09-10",
          status: { type: "DONE" },
          completedAt: "2026-09-16",
          delayed: true,
        },
        {
          dueDate: "2026-09-20",
          status: { type: "CLOSED" },
          completedAt: "2026-09-12",
        },
        { dueDate: null, status: { type: "ACTIVE" } },
      ],
      now,
    );
    expect(kpis.currentlyOverdue).toBe(1);
    expect(kpis.delayedCount).toBe(2);
    expect(kpis.avgDelayDays).toBe(6.5);
    expect(kpis.completedCount).toBe(2);
    expect(kpis.onTimeRate).toBe(0.5);
  });

  it("returns null averages when nothing is delayed or completed", () => {
    expect(hoursScheduleKpis([{ dueDate: null, status: { type: "ACTIVE" } }], now)).toEqual({
      currentlyOverdue: 0,
      delayedCount: 0,
      avgDelayDays: null,
      onTimeRate: null,
      completedCount: 0,
    });
  });
});

describe("isCurrentlyOverdue", () => {
  it("ignores completed work", () => {
    expect(
      isCurrentlyOverdue({ dueDate: "2026-09-10", statusType: "DONE", now }),
    ).toBe(false);
    expect(
      isCurrentlyOverdue({ dueDate: "2026-09-10", statusType: "ACTIVE", now }),
    ).toBe(true);
  });
});

describe("productRootId", () => {
  const modules = [
    { id: "p", parentId: null, name: "PaaS" },
    { id: "l", parentId: "p", name: "Layer" },
    { id: "c", parentId: "l", name: "Card" },
  ];
  it("walks to the product root", () => {
    expect(productRootId(modules, "c")).toBe("p");
    expect(productRootId(modules, "p")).toBe("p");
    expect(productRootId(modules, null)).toBeNull();
  });
});

const alice = { id: "a", name: "Alice", color: "#111", avatarUrl: null };
const bob = { id: "b", name: "Bob", color: "#222", avatarUrl: null };

function task(partial: Partial<HoursTask> & Pick<HoursTask, "id" | "name">): HoursTask {
  return {
    listId: "list-1",
    dueDate: null,
    completedAt: null,
    delayed: false,
    timeEstimate: null,
    moduleId: null,
    status: { type: "ACTIVE", name: "进行", color: "#5b9fff" },
    assignees: [],
    ...partial,
  };
}

describe("buildHoursOverview", () => {
  const modules = [
    { id: "p", parentId: null, name: "PaaS" },
    { id: "l", parentId: "p", name: "研发" },
    { id: "c", parentId: "l", name: "登录" },
  ];

  it("includes all tasks and logged time for every member", () => {
    const overview = buildHoursOverview({
      tasks: [
        task({
          id: "t1",
          name: "Mine late",
          dueDate: "2026-09-10",
          timeEstimate: 120,
          moduleId: "c",
          assignees: [{ user: alice }],
        }),
        task({
          id: "t2",
          name: "Bob late",
          dueDate: "2026-09-01",
          timeEstimate: 60,
          assignees: [{ user: bob }],
        }),
      ],
      entries: [
        { taskId: "t1", userId: "a", duration: 3600, startedAt: now, endedAt: now },
        { taskId: "t2", userId: "b", duration: 7200, startedAt: now, endedAt: now },
      ],
      modules,
      now,
    });
    expect(overview.schedule.delayedCount).toBe(2);
    expect(overview.delays.map((d) => d.id).sort()).toEqual(["t1", "t2"]);
    expect(overview.effort).toEqual({
      estimateMinutes: 180,
      loggedSeconds: 10800,
      varianceSeconds: 0,
    });
    expect(overview.people.map((p) => p.userId).sort()).toEqual(["a", "b"]);
    expect(overview.products).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "p",
          name: "PaaS",
          estimateMinutes: 120,
          remainingEstimateMinutes: 120,
          loggedSeconds: 3600,
          delayedCount: 1,
        }),
        expect.objectContaining({
          id: "_none",
          estimateMinutes: 60,
          remainingEstimateMinutes: 60,
          loggedSeconds: 7200,
          delayedCount: 1,
        }),
      ]),
    );
    expect(overview.items.map((i) => i.id).sort()).toEqual(["t1", "t2"]);
    expect(overview.people.find((p) => p.userId === "a")).toMatchObject({
      userId: "a",
      openCount: 1,
      productCount: 1,
      remainingEstimateMinutes: 120,
      dueSoonEstimateMinutes: 120,
      load: "light",
    });
  });

  it("rolls up workspace delay and product totals", () => {
    const overview = buildHoursOverview({
      tasks: [
        task({
          id: "t1",
          name: "Mine late",
          dueDate: "2026-09-10",
          timeEstimate: 120,
          moduleId: "c",
          assignees: [{ user: alice }],
        }),
        task({
          id: "t2",
          name: "On time",
          dueDate: "2026-09-20",
          timeEstimate: 60,
          status: { type: "DONE", name: "完成", color: "#6bc950" },
          completedAt: "2026-09-16",
          assignees: [{ user: bob }],
        }),
      ],
      entries: [
        { taskId: "t1", userId: "a", duration: 1800, startedAt: now, endedAt: now },
      ],
      modules,
      now,
    });
    expect(overview.schedule.currentlyOverdue).toBe(1);
    expect(overview.schedule.delayedCount).toBe(1);
    expect(overview.schedule.onTimeRate).toBe(1);
    expect(overview.delays[0]).toMatchObject({
      id: "t1",
      productName: "PaaS",
      moduleName: "登录",
      delayDays: 7,
      open: true,
    });
    expect(overview.effort.estimateMinutes).toBe(180);
    expect(overview.people.map((p) => p.userId).sort()).toEqual(["a", "b"]);
    expect(overview.people.find((p) => p.userId === "b")).toMatchObject({
      openCount: 0,
      remainingEstimateMinutes: 0,
    });
  });
});

describe("loadBand", () => {
  it("compares due-soon estimate to one week of capacity", () => {
    expect(loadBand(0, 2400)).toBe("light");
    expect(loadBand(960, 2400)).toBe("ok");
    expect(loadBand(2400, 2400)).toBe("ok");
    expect(loadBand(3000, 2400)).toBe("busy");
    expect(loadBand(4000, 2400)).toBe("over");
  });
});

describe("filterHoursItems", () => {
  const item = (partial: Partial<HoursTaskItem> & Pick<HoursTaskItem, "id" | "name">): HoursTaskItem => ({
    listId: "l1",
    productId: "p",
    productName: "PaaS",
    moduleName: null,
    dueDate: null,
    completedAt: null,
    timeEstimate: 60,
    loggedSeconds: 0,
    loggedByUser: {},
    weekLoggedByUser: {},
    delayDays: null,
    open: true,
    dueSoon: false,
    status: { type: "ACTIVE", name: "进行", color: "#5b9fff" },
    assignees: [alice],
    ...partial,
  });

  it("filters by person, product, and scope", () => {
    const items = [
      item({ id: "t1", name: "A open", assignees: [alice] }),
      item({
        id: "t2",
        name: "B delayed done",
        open: false,
        delayDays: 2,
        productId: "_none",
        productName: null,
        assignees: [bob],
        status: { type: "DONE", name: "完成", color: "#6bc950" },
      }),
    ];
    expect(filterHoursItems(items, { personId: "a" }).map((t) => t.id)).toEqual(["t1"]);
    expect(filterHoursItems(items, { productId: "_none" }).map((t) => t.id)).toEqual(["t2"]);
    expect(filterHoursItems(items, { scope: "open" }).map((t) => t.id)).toEqual(["t1"]);
    expect(filterHoursItems(items, { scope: "delayed" }).map((t) => t.id)).toEqual(["t2"]);
    expect(filterHoursItems(items, { query: "open" }).map((t) => t.id)).toEqual(["t1"]);
  });
});
