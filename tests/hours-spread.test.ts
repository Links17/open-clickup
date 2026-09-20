import { describe, expect, it } from "vitest";
import {
  exclusiveEstimateMinutes,
  fillExclusiveWeekdays,
  hoursToEstimateMinutes,
  hoursToSeconds,
  spreadSecondsAcrossWeekdays,
} from "@/lib/hours-spread";

describe("spreadSecondsAcrossWeekdays", () => {
  it("splits 24h across Mon–Wed as 8h each", () => {
    const days = spreadSecondsAcrossWeekdays("2026-05-18", "2026-05-20", 24 * 3600);
    expect(days).toEqual([
      { date: "2026-05-18", seconds: 8 * 3600 },
      { date: "2026-05-19", seconds: 8 * 3600 },
      { date: "2026-05-20", seconds: 8 * 3600 },
    ]);
    expect(days.reduce((s, d) => s + d.seconds, 0)).toBe(24 * 3600);
  });

  it("skips weekends when spreading 32h from Mon to next Wed", () => {
    const days = spreadSecondsAcrossWeekdays("2026-08-31", "2026-09-09", 32 * 3600);
    expect(days.map((d) => d.date)).toEqual([
      "2026-08-31",
      "2026-09-01",
      "2026-09-02",
      "2026-09-03",
      "2026-09-04",
      "2026-09-07",
      "2026-09-08",
      "2026-09-09",
    ]);
    expect(days.every((d) => d.seconds === 4 * 3600)).toBe(true);
    expect(days.reduce((s, d) => s + d.seconds, 0)).toBe(32 * 3600);
  });

  it("keeps a single weekday as the whole amount", () => {
    expect(spreadSecondsAcrossWeekdays("2026-05-22", "2026-05-22", 8 * 3600)).toEqual([
      { date: "2026-05-22", seconds: 8 * 3600 },
    ]);
  });

  it("returns nothing when there is no actual time", () => {
    expect(spreadSecondsAcrossWeekdays("2026-05-18", "2026-05-20", 0)).toEqual([]);
  });

  it("distributes remainder seconds to the first days", () => {
    const days = spreadSecondsAcrossWeekdays("2026-05-18", "2026-05-20", 10);
    expect(days.map((d) => d.seconds)).toEqual([4, 3, 3]);
    expect(days.reduce((s, d) => s + d.seconds, 0)).toBe(10);
  });

  it("returns nothing for a weekend-only window", () => {
    expect(spreadSecondsAcrossWeekdays("2026-09-05", "2026-09-06", 8 * 3600)).toEqual([]);
  });
});

describe("fillExclusiveWeekdays", () => {
  it("fills 8h on each weekday and skips weekends", () => {
    const days = fillExclusiveWeekdays("2026-05-22", "2026-05-26");
    expect(days).toEqual([
      { date: "2026-05-22", seconds: 8 * 3600 },
      { date: "2026-05-25", seconds: 8 * 3600 },
      { date: "2026-05-26", seconds: 8 * 3600 },
    ]);
    expect(exclusiveEstimateMinutes("2026-05-22", "2026-05-26")).toBe(3 * 8 * 60);
  });
});

describe("hours converters", () => {
  it("turns review hours into minutes and actual hours into seconds", () => {
    expect(hoursToEstimateMinutes(24)).toBe(24 * 60);
    expect(hoursToEstimateMinutes(null)).toBeNull();
    expect(hoursToSeconds(32)).toBe(32 * 3600);
    expect(hoursToSeconds(0)).toBe(0);
  });
});
