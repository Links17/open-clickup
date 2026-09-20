import { describe, it, expect } from "vitest";
import { attachGraphTimeEntries, rollupProductTimesheetDays } from "@/lib/timesheet";

describe("attachGraphTimeEntries", () => {
  it("attaches parent and subtask entries from one graph query", () => {
    const tasks = [
      { id: "p1", name: "parent", subtasks: [{ id: "c1", name: "child" }] },
      { id: "p2", name: "other", subtasks: [] },
    ];
    const entries = [
      { taskId: "p1", duration: 3600 },
      { taskId: "c1", duration: 1800 },
    ];
    const out = attachGraphTimeEntries(tasks, entries);
    expect(out[0].timeEntries).toEqual([{ taskId: "p1", duration: 3600 }]);
    expect(out[0].subtasks?.[0].timeEntries).toEqual([{ taskId: "c1", duration: 1800 }]);
    expect(out[1].timeEntries).toEqual([]);
  });
});

describe("rollupProductTimesheetDays", () => {
  const modules = [
    { id: "hmi", parentId: null, name: "HMI", grade: "S" },
    { id: "hmi-ui", parentId: "hmi", name: "UI" },
    { id: "vibe", parentId: null, name: "Vibe", grade: "A" },
  ];

  it("rolls child modules into the product root and keeps empty products", () => {
    const rows = rollupProductTimesheetDays(
      [
        { moduleId: "hmi-ui", date: "2026-09-15", seconds: 7200 },
        { moduleId: "hmi", date: "2026-09-16", seconds: 3600 },
        { moduleId: "vibe", date: "2026-09-15", seconds: 1800 },
        { moduleId: null, date: "2026-09-15", seconds: 900 },
      ],
      modules,
    );
    expect(rows.map((r) => r.productId)).toEqual(["hmi", "vibe", "_none"]);
    expect(rows[0].days).toEqual({ "2026-09-15": 7200, "2026-09-16": 3600 });
    expect(rows[1].days).toEqual({ "2026-09-15": 1800 });
    expect(rows[2].name).toBe("");
    expect(rows[2].days).toEqual({ "2026-09-15": 900 });
  });
});
