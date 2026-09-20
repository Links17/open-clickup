import { eachDateInclusive, isWeekday, weekBounds } from "@/lib/time";
import { participatesInEstimate, resolveJobKind, type JobKind } from "@/lib/job-kind";

export const WEEK_BUDGET_MINUTES = 40 * 60;
export const OPS_DAILY_NUMERATOR = 2;
export const OPS_DAILY_DENOMINATOR = 3;

export type EstimateInputTask = {
  id: string;
  name: string;
  startDate: Date | string | null;
  dueDate: Date | string | null;
  completedAt: Date | string | null;
  archived?: boolean;
  hasChildren?: boolean;
  listKind: string;
  statusName: string;
  parentNames?: string[];
  folderName?: string | null;
  listName?: string | null;
  assignees: Array<{ id: string; name: string; jobKind?: JobKind | null }>;
};

export type EstimateSkip = { id: string; reason: string };
export type EstimateUpdate = { id: string; timeEstimate: number };
export type PersonWeek = {
  userId: string;
  userName: string;
  week: string;
  minutes: number;
  opsMinutes: number;
  otherMinutes: number;
};

export type EstimateBackfillResult = {
  updates: EstimateUpdate[];
  skipped: EstimateSkip[];
  weeks: PersonWeek[];
};

const HARD_WEIGHT = 0.6;
const MEDIUM_WEIGHT = 0.35;
const LIGHT_WEIGHT = 0.25;
const DEFAULT_WEIGHT = 0.45;

export function difficultyWeight(name: string): number {
  const n = name.toLowerCase();
  if (/联调|重构|架构|网关|支付/.test(n)) return HARD_WEIGHT;
  if (/修复|bug|适配|配置|文案/.test(n)) return MEDIUM_WEIGHT;
  if (/文档|调研|对齐|整理|评审/.test(n)) return LIGHT_WEIGHT;
  return DEFAULT_WEIGHT;
}

export function isDailyOpsTask(task: Pick<EstimateInputTask, "parentNames" | "folderName" | "listName">): boolean {
  return [...(task.parentNames ?? []), task.folderName, task.listName].some((n) => Boolean(n && n.includes("日常运维")));
}

export function allocateWeightedMinutes(weights: number[], budget: number): number[] {
  if (weights.length === 0) return [];
  if (budget <= 0) return weights.map(() => 0);
  const safe = weights.map((w) => (w > 0 ? w : 0));
  const total = safe.reduce((a, b) => a + b, 0);
  const used = total > 0 ? safe : weights.map(() => 1);
  const denom = used.reduce((a, b) => a + b, 0);
  const raw = used.map((w) => (w / denom) * budget);
  const floors = raw.map((x) => Math.floor(x));
  let remain = budget - floors.reduce((a, b) => a + b, 0);
  const order = raw
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  const out = [...floors];
  for (let k = 0; k < remain; k++) out[order[k % order.length].i] += 1;
  return out;
}

function toYmd(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
  }
  if (Number.isNaN(value.getTime())) return null;
  return value.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
}

function skipReason(task: EstimateInputTask): string | null {
  if (task.archived) return "archived";
  if (task.hasChildren) return "has_children";
  if (task.listKind !== "DEV" && task.listKind !== "TEST") return "not_effort_list";
  if (task.statusName === "已取消") return "cancelled";
  if (!task.assignees.some((a) => participatesInEstimate(resolveJobKind(a)))) return "no_eligible_assignee";
  const start = toYmd(task.startDate);
  const end = toYmd(task.dueDate) ?? toYmd(task.completedAt);
  if (!start || !end) return "missing_dates";
  return null;
}

function weekdayWindow(task: EstimateInputTask): string[] {
  const start = toYmd(task.startDate)!;
  const end = (toYmd(task.dueDate) ?? toYmd(task.completedAt))!;
  if (end < start) return [];
  return eachDateInclusive(start, end).filter(isWeekday);
}

type WeekSlot = {
  task: EstimateInputTask;
  weight: number;
  dailyOps: boolean;
};

export function computeTimeEstimates(tasks: EstimateInputTask[]): EstimateBackfillResult {
  const skipped: EstimateSkip[] = [];
  const eligible: Array<{ task: EstimateInputTask; weekdays: string[] }> = [];

  for (const task of tasks) {
    const reason = skipReason(task);
    if (reason) {
      skipped.push({ id: task.id, reason });
      continue;
    }
    const weekdays = weekdayWindow(task);
    if (weekdays.length === 0) {
      skipped.push({ id: task.id, reason: "no_weekdays" });
      continue;
    }
    eligible.push({ task, weekdays });
  }

  const buckets = new Map<string, { userId: string; userName: string; week: string; jobKind: JobKind; slots: WeekSlot[] }>();
  const names = new Map<string, string>();

  for (const { task, weekdays } of eligible) {
    const weeks = [...new Set(weekdays.map((d) => weekBounds(d).from))];
    const dailyOps = isDailyOpsTask(task);
    const weight = difficultyWeight(task.name);
    for (const assignee of task.assignees) {
      const jobKind = resolveJobKind(assignee);
      if (!participatesInEstimate(jobKind)) continue;
      names.set(assignee.id, assignee.name);
      for (const week of weeks) {
        const key = `${assignee.id}:${week}`;
        const bucket = buckets.get(key) ?? {
          userId: assignee.id,
          userName: assignee.name,
          week,
          jobKind,
          slots: [],
        };
        bucket.slots.push({ task, weight, dailyOps });
        buckets.set(key, bucket);
      }
    }
  }

  const minutesByTask = new Map<string, number>();
  const weeks: PersonWeek[] = [];

  for (const bucket of [...buckets.values()].sort((a, b) => a.userId.localeCompare(b.userId) || a.week.localeCompare(b.week))) {
    const opsSlots = bucket.jobKind === "OPS" ? bucket.slots.filter((s) => s.dailyOps) : [];
    const otherSlots = bucket.jobKind === "OPS" ? bucket.slots.filter((s) => !s.dailyOps) : bucket.slots;
    const groups =
      bucket.jobKind === "OPS" && opsSlots.length > 0 && otherSlots.length > 0
        ? [
            { slots: opsSlots, budget: Math.round((WEEK_BUDGET_MINUTES * OPS_DAILY_NUMERATOR) / OPS_DAILY_DENOMINATOR) },
            { slots: otherSlots, budget: WEEK_BUDGET_MINUTES - Math.round((WEEK_BUDGET_MINUTES * OPS_DAILY_NUMERATOR) / OPS_DAILY_DENOMINATOR) },
          ]
        : [{ slots: bucket.slots, budget: WEEK_BUDGET_MINUTES }];

    let opsMinutes = 0;
    let otherMinutes = 0;
    for (const group of groups) {
      const allocated = allocateWeightedMinutes(
        group.slots.map((s) => s.weight),
        group.budget,
      );
      group.slots.forEach((slot, i) => {
        const minutes = allocated[i];
        minutesByTask.set(slot.task.id, (minutesByTask.get(slot.task.id) ?? 0) + minutes);
        if (slot.dailyOps) opsMinutes += minutes;
        else otherMinutes += minutes;
      });
    }

    weeks.push({
      userId: bucket.userId,
      userName: bucket.userName,
      week: bucket.week,
      minutes: opsMinutes + otherMinutes,
      opsMinutes,
      otherMinutes,
    });
  }

  const updates = [...minutesByTask.entries()]
    .map(([id, timeEstimate]) => ({ id, timeEstimate }))
    .sort((a, b) => a.id.localeCompare(b.id));

  return { updates, skipped, weeks };
}

export function formatEstimateHours(minutes: number): string {
  return (minutes / 60).toFixed(1);
}
