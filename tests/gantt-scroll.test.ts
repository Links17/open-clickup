import { describe, it, expect } from "vitest";
import { ganttTodayScrollLeft } from "@/lib/gantt-scroll";

describe("ganttTodayScrollLeft", () => {
  it("scrolls to today when today is on the axis", () => {
    const start = new Date(2026, 8, 1);
    const today = new Date(2026, 8, 18);
    expect(ganttTodayScrollLeft(start, 34, today)).toBe(17 * 34);
  });

  it("stays at 0 when today is the axis start", () => {
    const today = new Date(2026, 8, 18);
    expect(ganttTodayScrollLeft(today, 34, today)).toBe(0);
  });

  it("stays at 0 when today is before the axis", () => {
    const start = new Date(2026, 8, 20);
    const today = new Date(2026, 8, 18);
    expect(ganttTodayScrollLeft(start, 34, today)).toBe(0);
  });
});
