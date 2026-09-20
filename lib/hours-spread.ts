import { weekdayWindow } from "@/lib/hours-ledger";

export type SpreadDay = { date: string; seconds: number };

/** Split `totalSeconds` across weekdays in [start, end]. Sum is exact; extras go to the first days. */
export function spreadSecondsAcrossWeekdays(
  start: string,
  end: string,
  totalSeconds: number,
): SpreadDay[] {
  const total = Math.max(0, Math.round(totalSeconds));
  if (total <= 0) return [];
  const days = weekdayWindow(start, end);
  if (days.length === 0) return [];
  const base = Math.floor(total / days.length);
  let remain = total - base * days.length;
  return days.map((date) => {
    const extra = remain > 0 ? 1 : 0;
    if (remain > 0) remain -= 1;
    return { date, seconds: base + extra };
  });
}

export function fillExclusiveWeekdays(start: string, end: string): SpreadDay[] {
  return weekdayWindow(start, end).map((date) => ({ date, seconds: 8 * 3600 }));
}

export function exclusiveEstimateMinutes(start: string, end: string): number {
  return weekdayWindow(start, end).length * 8 * 60;
}

export function hoursToEstimateMinutes(hours: number | null | undefined): number | null {
  if (hours == null || !Number.isFinite(hours)) return null;
  return Math.round(hours * 60);
}

export function hoursToSeconds(hours: number | null | undefined): number {
  if (hours == null || !Number.isFinite(hours) || hours <= 0) return 0;
  return Math.round(hours * 3600);
}
