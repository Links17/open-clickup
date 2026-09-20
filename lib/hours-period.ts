import { eachDateInclusive, formatWorkDate, parseWorkDate, weekBounds } from "@/lib/time";

export const HOURS_PERIODS = ["week", "month", "quarter", "year"] as const;
export type HoursPeriod = (typeof HOURS_PERIODS)[number];

export const YEAR_WINDOW = 5;

export type DateRange = { from: string; to: string };
export type PeriodColumn = { key: string; from: string; to: string; label: string };

function utcYmd(year: number, monthIndex: number, day: number): string {
  return formatWorkDate(new Date(Date.UTC(year, monthIndex, day)));
}

function lastDayOfMonth(year: number, monthIndex: number): string {
  return formatWorkDate(new Date(Date.UTC(year, monthIndex + 1, 0)));
}

export function monthBounds(isoDate: string): DateRange {
  return yearBounds(isoDate);
}

export function quarterBounds(isoDate: string): DateRange {
  return yearBounds(isoDate);
}

export function yearBounds(isoDate: string): DateRange {
  const y = parseWorkDate(isoDate).getUTCFullYear();
  return { from: utcYmd(y, 0, 1), to: utcYmd(y, 11, 31) };
}

export function yearWindowBounds(isoDate: string): DateRange {
  const end = parseWorkDate(isoDate).getUTCFullYear();
  const start = end - (YEAR_WINDOW - 1);
  return { from: utcYmd(start, 0, 1), to: utcYmd(end, 11, 31) };
}

export function periodBounds(period: HoursPeriod, isoDate: string): DateRange {
  if (period === "week") return weekBounds(isoDate);
  if (period === "year") return yearWindowBounds(isoDate);
  return yearBounds(isoDate);
}

export function shiftPeriodAnchor(period: HoursPeriod, isoDate: string, delta: number): string {
  const d = parseWorkDate(isoDate);
  if (period === "week") {
    d.setUTCDate(d.getUTCDate() + delta * 7);
    return formatWorkDate(d);
  }
  d.setUTCFullYear(d.getUTCFullYear() + delta);
  return formatWorkDate(d);
}

export function periodColumns(period: HoursPeriod, from: string, to: string): PeriodColumn[] {
  if (period === "month") {
    const y = parseWorkDate(from).getUTCFullYear();
    return Array.from({ length: 12 }, (_, m) => {
      const start = utcYmd(y, m, 1);
      return {
        key: start.slice(0, 7),
        from: start,
        to: lastDayOfMonth(y, m),
        label: String(m + 1),
      };
    });
  }
  if (period === "quarter") {
    const y = parseWorkDate(from).getUTCFullYear();
    return [0, 1, 2, 3].map((q) => {
      const start = utcYmd(y, q * 3, 1);
      return {
        key: `${y}-Q${q + 1}`,
        from: start,
        to: lastDayOfMonth(y, q * 3 + 2),
        label: `Q${q + 1}`,
      };
    });
  }
  if (period === "year") {
    const startY = parseWorkDate(from).getUTCFullYear();
    const endY = parseWorkDate(to).getUTCFullYear();
    return Array.from({ length: endY - startY + 1 }, (_, i) => {
      const y = startY + i;
      return {
        key: String(y),
        from: utcYmd(y, 0, 1),
        to: utcYmd(y, 11, 31),
        label: String(y),
      };
    });
  }
  return eachDateInclusive(from, to).map((date) => ({
    key: date,
    from: date,
    to: date,
    label: date.slice(5),
  }));
}

export function columnSeconds(days: Record<string, number>, column: PeriodColumn): number {
  let sum = 0;
  for (const [date, seconds] of Object.entries(days)) {
    if (date >= column.from && date <= column.to) sum += seconds;
  }
  return sum;
}

export function periodContains(range: DateRange, isoDate: string): boolean {
  return isoDate >= range.from && isoDate <= range.to;
}
