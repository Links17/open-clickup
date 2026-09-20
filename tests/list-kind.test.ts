import { describe, it, expect } from "vitest";
import {
  DEV_LIST_NAME,
  DEV_STATUSES,
  LEGACY_PLANNING_LIST_NAME,
  PLANNING_LIST_NAME,
  PLANNING_STATUSES,
  TEST_LIST_NAME,
  TEST_STATUSES,
  defaultNameForKind,
  isEffortListKind,
  isPlanningListKind,
  kindFromListName,
  mapImportedStatus,
  statusesForKind,
  viewsForKind,
} from "@/lib/list-kind";

describe("kindFromListName", () => {
  it("maps season display names, including the legacy planning title", () => {
    expect(kindFromListName(PLANNING_LIST_NAME)).toBe("PLANNING");
    expect(kindFromListName(LEGACY_PLANNING_LIST_NAME)).toBe("PLANNING");
    expect(kindFromListName(DEV_LIST_NAME)).toBe("DEV");
    expect(kindFromListName(TEST_LIST_NAME)).toBe("TEST");
    expect(kindFromListName("市场运营")).toBe("MARKET");
    expect(kindFromListName("日常运维")).toBe("DEV");
  });
});

describe("isEffortListKind", () => {
  it("counts only 研发过程 and 产品测试和交付", () => {
    expect(isEffortListKind("DEV")).toBe(true);
    expect(isEffortListKind("TEST")).toBe(true);
    expect(isEffortListKind("PLANNING")).toBe(false);
    expect(isEffortListKind("MARKET")).toBe(false);
    expect(isEffortListKind(undefined)).toBe(false);
  });
});

describe("isPlanningListKind", () => {
  it("is only the 产品规划 list", () => {
    expect(isPlanningListKind("PLANNING")).toBe(true);
    expect(isPlanningListKind("DEV")).toBe(false);
    expect(isPlanningListKind("TEST")).toBe(false);
  });
});

describe("defaultNameForKind", () => {
  it("uses the season display name for each type", () => {
    expect(defaultNameForKind("PLANNING")).toBe("产品规划");
    expect(defaultNameForKind("DEV")).toBe("研发过程");
    expect(defaultNameForKind("TEST")).toBe("产品测试和交付");
    expect(defaultNameForKind("MARKET")).toBe("市场运营");
  });
});


describe("viewsForKind", () => {
  it("gives planning only a document page, not board/calendar/gantt/table", () => {
    expect(viewsForKind("PLANNING").map((v) => v.type)).toEqual(["LIST"]);
    expect(viewsForKind("DEV").map((v) => v.type)).toEqual(["LIST", "BOARD", "CALENDAR", "GANTT", "TABLE"]);
    expect(viewsForKind("TEST").map((v) => v.type)).toEqual(["LIST", "BOARD", "CALENDAR", "GANTT", "TABLE"]);
    expect(viewsForKind("MARKET").map((v) => v.type)).toEqual(["LIST", "BOARD", "CALENDAR", "GANTT", "TABLE"]);
  });
});

describe("statusesForKind", () => {
  it("gives planning and test their own workflows without 已提测", () => {
    expect(statusesForKind("PLANNING").map((s) => s.name)).toEqual(PLANNING_STATUSES.map((s) => s.name));
    expect(statusesForKind("TEST").map((s) => s.name)).toEqual(TEST_STATUSES.map((s) => s.name));
    expect(statusesForKind("DEV").map((s) => s.name)).toEqual(DEV_STATUSES.map((s) => s.name));
    expect(statusesForKind("PLANNING").some((s) => s.name === "已提测")).toBe(false);
    expect(statusesForKind("TEST").some((s) => s.name === "已提测")).toBe(false);
    expect(statusesForKind("DEV").some((s) => s.name === "已提测")).toBe(true);
  });
});

describe("mapImportedStatus", () => {
  it("collapses research/dev 7-state onto planning and test names", () => {
    expect(mapImportedStatus("PLANNING", "待开始")).toBe("规划中");
    expect(mapImportedStatus("PLANNING", "已提测")).toBe("进行中");
    expect(mapImportedStatus("PLANNING", "已停滞")).toBe("已取消");
    expect(mapImportedStatus("PLANNING", "已完成")).toBe("已完成");
    expect(mapImportedStatus("TEST", "待开始")).toBe("待测试");
    expect(mapImportedStatus("TEST", "已提测")).toBe("测试中");
    expect(mapImportedStatus("TEST", "已完成")).toBe("已通过");
    expect(mapImportedStatus("DEV", "已提测")).toBe("已提测");
  });
});
