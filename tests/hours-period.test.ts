import { describe, expect, it } from "vitest";
import {
  columnSeconds,
  periodBounds,
  periodColumns,
  periodContains,
  shiftPeriodAnchor,
} from "@/lib/hours-period";

describe("periodBounds", () => {
  it("keeps the current week as Mon–Sun", () => {
    expect(periodBounds("week", "2026-09-20")).toEqual({ from: "2026-09-14", to: "2026-09-20" });
  });

  it("uses a calendar year for month and quarter, and a 5-year window for year", () => {
    expect(periodBounds("month", "2026-09-20")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(periodBounds("quarter", "2026-09-20")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(periodBounds("year", "2026-09-20")).toEqual({ from: "2022-01-01", to: "2026-12-31" });
  });
});

describe("shiftPeriodAnchor", () => {
  it("moves week by week and the rest by year", () => {
    expect(shiftPeriodAnchor("week", "2026-09-20", -1)).toBe("2026-09-13");
    expect(shiftPeriodAnchor("month", "2026-09-20", 1)).toBe("2027-09-20");
    expect(shiftPeriodAnchor("quarter", "2026-09-20", -1)).toBe("2025-09-20");
    expect(shiftPeriodAnchor("year", "2026-09-20", 1)).toBe("2027-09-20");
  });
});

describe("periodColumns", () => {
  it("uses one column per day for a week", () => {
    expect(periodColumns("week", "2026-09-14", "2026-09-20")).toHaveLength(7);
  });

  it("uses 12 months for a month view", () => {
    const cols = periodColumns("month", "2026-01-01", "2026-12-31");
    expect(cols).toHaveLength(12);
    expect(cols[0]).toMatchObject({ key: "2026-01", from: "2026-01-01", to: "2026-01-31", label: "1" });
    expect(cols[11]).toMatchObject({ key: "2026-12", from: "2026-12-01", to: "2026-12-31", label: "12" });
  });

  it("uses Q1–Q4 for a quarter view", () => {
    const cols = periodColumns("quarter", "2026-01-01", "2026-12-31");
    expect(cols.map((c) => c.label)).toEqual(["Q1", "Q2", "Q3", "Q4"]);
    expect(cols[0]).toMatchObject({ from: "2026-01-01", to: "2026-03-31" });
    expect(cols[3]).toMatchObject({ from: "2026-10-01", to: "2026-12-31" });
  });

  it("uses one column per year", () => {
    const cols = periodColumns("year", "2022-01-01", "2026-12-31");
    expect(cols).toHaveLength(5);
    expect(cols[0]).toMatchObject({ from: "2022-01-01", to: "2022-12-31", label: "2022" });
    expect(cols[4]).toMatchObject({ from: "2026-01-01", to: "2026-12-31", label: "2026" });
  });
});

describe("columnSeconds", () => {
  it("sums days that fall inside a column", () => {
    const days = { "2026-07-01": 3600, "2026-07-02": 7200, "2026-07-06": 1800 };
    expect(columnSeconds(days, { key: "w", from: "2026-07-01", to: "2026-07-05", label: "07-01" })).toBe(10800);
  });

  it("knows whether today is in the visible range", () => {
    expect(periodContains({ from: "2026-09-01", to: "2026-09-30" }, "2026-09-20")).toBe(true);
    expect(periodContains({ from: "2026-09-01", to: "2026-09-30" }, "2026-10-01")).toBe(false);
  });
});
