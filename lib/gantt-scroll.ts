import { useLayoutEffect, useRef } from "react";
import { differenceInCalendarDays, startOfDay } from "date-fns";

export function ganttTodayScrollLeft(
  rangeStart: Date,
  dayWidth: number,
  today: Date = startOfDay(new Date()),
): number {
  const offset = differenceInCalendarDays(startOfDay(today), startOfDay(rangeStart));
  return Math.max(0, offset * dayWidth);
}

/** Scroll a Gantt overflow container so today sits at the left of the timeline. */
export function useScrollGanttToToday(rangeStart: Date, dayWidth: number) {
  const ref = useRef<HTMLDivElement>(null);
  const startMs = +startOfDay(rangeStart);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollLeft = ganttTodayScrollLeft(new Date(startMs), dayWidth);
  }, [startMs, dayWidth]);
  return ref;
}
