import { describe, expect, it } from "vitest";
import {
  WEEK_BUDGET_MINUTES,
  allocateWeightedMinutes,
  computeTimeEstimates,
  difficultyWeight,
  isDailyOpsTask,
  type EstimateInputTask,
} from "@/lib/estimate-backfill";
import { desiredJobKind, jobKindFromName, participatesInEstimate, resolveJobKind } from "@/lib/job-kind";

const WEEK = { start: "2026-09-14", end: "2026-09-18" }; // Mon–Fri

function engineer(id = "eng"): EstimateInputTask["assignees"][number] {
  return { id, name: "王宗明", jobKind: "ENGINEER" };
}

function task(partial: Partial<EstimateInputTask> & Pick<EstimateInputTask, "id" | "name">): EstimateInputTask {
  return {
    listKind: "DEV",
    statusName: "进行中",
    startDate: WEEK.start,
    dueDate: WEEK.end,
    completedAt: null,
    archived: false,
    hasChildren: false,
    assignees: [engineer()],
    ...partial,
  };
}

describe("jobKindFromName", () => {
  it("maps product / PM / ops by exact name", () => {
    expect(jobKindFromName("李沁烨")).toBe("PRODUCT");
    expect(jobKindFromName("高世涵")).toBe("PRODUCT");
    expect(jobKindFromName("阙和荣")).toBe("PM");
    expect(jobKindFromName("张殿晶")).toBe("OPS");
    expect(jobKindFromName("王宗明")).toBeNull();
  });

  it("skips product and PM hours", () => {
    expect(participatesInEstimate("PRODUCT")).toBe(false);
    expect(participatesInEstimate("PM")).toBe(false);
    expect(participatesInEstimate("ENGINEER")).toBe(true);
    expect(participatesInEstimate("OPS")).toBe(true);
  });

  it("falls back to name map, then ENGINEER", () => {
    expect(resolveJobKind({ name: "阙和荣", jobKind: null })).toBe("PM");
    expect(resolveJobKind({ name: "王宗明", jobKind: null })).toBe("ENGINEER");
    expect(resolveJobKind({ name: "张殿晶", jobKind: "OPS" })).toBe("OPS");
  });

  it("annotates named roles even without tasks; others only if they have effort work", () => {
    expect(desiredJobKind("阙和荣", false)).toBe("PM");
    expect(desiredJobKind("张殿晶", false)).toBe("OPS");
    expect(desiredJobKind("王宗明", true)).toBe("ENGINEER");
    expect(desiredJobKind("路人", false)).toBeNull();
  });
});

describe("difficultyWeight", () => {
  it("uses title keywords", () => {
    expect(difficultyWeight("整理评审文档")).toBe(0.25);
    expect(difficultyWeight("调研对齐方案")).toBe(0.25);
    expect(difficultyWeight("修复登录 bug")).toBe(0.35);
    expect(difficultyWeight("适配配置文案")).toBe(0.35);
    expect(difficultyWeight("普通功能开发")).toBe(0.45);
    expect(difficultyWeight("支付网关联调")).toBe(0.6);
    expect(difficultyWeight("重构架构")).toBe(0.6);
  });
});

describe("isDailyOpsTask", () => {
  it("matches parent / folder / list, not the leaf title alone", () => {
    expect(isDailyOpsTask(task({ id: "a", name: "日常运维巡检" }))).toBe(false);
    expect(isDailyOpsTask(task({ id: "b", name: "巡检", parentNames: ["日常运维"] }))).toBe(true);
    expect(isDailyOpsTask(task({ id: "c", name: "巡检", folderName: "v1 日常运维" }))).toBe(true);
    expect(isDailyOpsTask(task({ id: "d", name: "巡检", listName: "日常运维" }))).toBe(true);
  });
});

describe("allocateWeightedMinutes", () => {
  it("sums exactly to the budget", () => {
    const out = allocateWeightedMinutes([0.25, 0.6], WEEK_BUDGET_MINUTES);
    expect(out.reduce((a, b) => a + b, 0)).toBe(WEEK_BUDGET_MINUTES);
    expect(out[1]).toBeGreaterThan(out[0]);
  });
});

describe("computeTimeEstimates", () => {
  it("fills one engineer week to exactly 40h by difficulty", () => {
    const result = computeTimeEstimates([
      task({ id: "doc", name: "整理文档" }),
      task({ id: "pay", name: "支付网关联调" }),
    ]);
    expect(result.updates).toHaveLength(2);
    const total = result.updates.reduce((s, u) => s + u.timeEstimate, 0);
    expect(total).toBe(WEEK_BUDGET_MINUTES);
    const doc = result.updates.find((u) => u.id === "doc")!;
    const pay = result.updates.find((u) => u.id === "pay")!;
    expect(pay.timeEstimate).toBeGreaterThan(doc.timeEstimate);
    expect(result.weeks).toEqual([
      expect.objectContaining({ userId: "eng", minutes: WEEK_BUDGET_MINUTES }),
    ]);
  });

  it("does not invent hours for a week with no overlapping tasks", () => {
    const result = computeTimeEstimates([
      task({ id: "only", name: "普通功能", startDate: WEEK.start, dueDate: WEEK.end }),
    ]);
    expect(result.weeks).toHaveLength(1);
    expect(result.updates[0].timeEstimate).toBe(WEEK_BUDGET_MINUTES);
  });

  it("sums shares across weeks when a task spans two weeks", () => {
    const result = computeTimeEstimates([
      task({
        id: "span",
        name: "普通功能",
        startDate: "2026-09-14",
        dueDate: "2026-09-21",
      }),
    ]);
    expect(result.weeks).toHaveLength(2);
    expect(result.updates[0].timeEstimate).toBe(WEEK_BUDGET_MINUTES * 2);
  });

  it("skips 阙和荣 and product; they do not take a share", () => {
    const result = computeTimeEstimates([
      task({
        id: "shared",
        name: "普通功能",
        assignees: [
          engineer("eng"),
          { id: "pm", name: "阙和荣", jobKind: "PM" },
          { id: "pd", name: "李沁烨", jobKind: "PRODUCT" },
        ],
      }),
    ]);
    expect(result.updates).toEqual([{ id: "shared", timeEstimate: WEEK_BUDGET_MINUTES }]);
    expect(result.weeks.map((w) => w.userId)).toEqual(["eng"]);
  });

  it("skips a task that only has PM / product assignees", () => {
    const result = computeTimeEstimates([
      task({
        id: "pm-only",
        name: "排期评审",
        assignees: [{ id: "pm", name: "阙和荣", jobKind: "PM" }],
      }),
    ]);
    expect(result.updates).toEqual([]);
    expect(result.skipped).toContainEqual({ id: "pm-only", reason: "no_eligible_assignee" });
  });

  it("gives OPS 2/3 of the week to 日常运维", () => {
    const result = computeTimeEstimates([
      task({
        id: "ops",
        name: "巡检",
        parentNames: ["日常运维"],
        assignees: [{ id: "ops", name: "张殿晶", jobKind: "OPS" }],
      }),
      task({
        id: "feat",
        name: "网关改造",
        assignees: [{ id: "ops", name: "张殿晶", jobKind: "OPS" }],
      }),
    ]);
    const ops = result.updates.find((u) => u.id === "ops")!;
    const feat = result.updates.find((u) => u.id === "feat")!;
    expect(ops.timeEstimate).toBe(Math.round((WEEK_BUDGET_MINUTES * 2) / 3));
    expect(feat.timeEstimate).toBe(WEEK_BUDGET_MINUTES - ops.timeEstimate);
    expect(result.weeks[0]).toMatchObject({
      userId: "ops",
      minutes: WEEK_BUDGET_MINUTES,
      opsMinutes: ops.timeEstimate,
      otherMinutes: feat.timeEstimate,
    });
  });

  it("gives OPS the full 40h when the week is only 日常运维", () => {
    const result = computeTimeEstimates([
      task({
        id: "ops-a",
        name: "巡检",
        parentNames: ["日常运维"],
        assignees: [{ id: "ops", name: "张殿晶", jobKind: "OPS" }],
      }),
      task({
        id: "ops-b",
        name: "修监控",
        parentNames: ["日常运维"],
        assignees: [{ id: "ops", name: "张殿晶", jobKind: "OPS" }],
      }),
    ]);
    const total = result.updates.reduce((s, u) => s + u.timeEstimate, 0);
    expect(total).toBe(WEEK_BUDGET_MINUTES);
    expect(result.weeks[0].opsMinutes).toBe(WEEK_BUDGET_MINUTES);
    expect(result.weeks[0].otherMinutes).toBe(0);
  });

  it("splits a multi-assignee task into each person's week bucket", () => {
    const result = computeTimeEstimates([
      task({
        id: "pair",
        name: "普通功能",
        assignees: [engineer("a"), engineer("b")],
      }),
    ]);
    expect(result.updates[0].timeEstimate).toBe(WEEK_BUDGET_MINUTES * 2);
    expect(result.weeks).toHaveLength(2);
    expect(result.weeks.every((w) => w.minutes === WEEK_BUDGET_MINUTES)).toBe(true);
  });

  it("skips cancelled, planning, archived, directory, and dateless tasks", () => {
    const result = computeTimeEstimates([
      task({ id: "cancel", name: "普通功能", statusName: "已取消" }),
      task({ id: "plan", name: "普通功能", listKind: "PLANNING" }),
      task({ id: "arch", name: "普通功能", archived: true }),
      task({ id: "dir", name: "普通功能", hasChildren: true }),
      task({ id: "nodate", name: "普通功能", startDate: null, dueDate: null, completedAt: null }),
    ]);
    expect(result.updates).toEqual([]);
    expect(result.skipped.map((s) => s.reason).sort()).toEqual([
      "archived",
      "cancelled",
      "has_children",
      "missing_dates",
      "not_effort_list",
    ]);
  });

  it("uses completedAt when dueDate is missing", () => {
    const result = computeTimeEstimates([
      task({
        id: "done",
        name: "普通功能",
        dueDate: null,
        completedAt: WEEK.end,
      }),
    ]);
    expect(result.updates[0].timeEstimate).toBe(WEEK_BUDGET_MINUTES);
  });
});
