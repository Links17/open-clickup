import { loggedSeconds, type TimeEntryLite } from "@/lib/time";
import { isCompleteType } from "@/lib/status";

export type TaskStatInput = {
  dueDate: Date | string | null;
  status: { type: string };
  timeEstimate?: number | null;
  completedAt?: Date | string | null;
  delayed?: boolean;
};

export type EffortStats = {
  total: number;
  completed: number;
  overdue: number;
  estimateMinutes: number;
  loggedSeconds: number;
  varianceSeconds: number;
};

export type PersonProfile = {
  id: string;
  name: string;
  color: string;
  avatarUrl: string | null;
};

export type PersonEffort = PersonProfile & {
  userId: string;
  taskCount: number;
  activeCount: number;
  loggedSeconds: number;
};

export function startOfLocalDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

const MS_PER_DAY = 86_400_000;

export function calendarDaysBetween(from: Date | string, to: Date | string) {
  return Math.round(
    (startOfLocalDay(new Date(to)).getTime() - startOfLocalDay(new Date(from)).getTime()) / MS_PER_DAY,
  );
}

/**
 * Base `是否延期` (product task tables):
 * empty when no 任务执行人 or no 预计完成日期;
 * 🚨 已延期 when open and today > due, or 实际完成时间 > due;
 * otherwise ✅ 正常.
 * `进展 != 已完成` is name-based — 已取消 / 已停滞 still count as open.
 */
export type DelayStatus = "delayed" | "ok" | null;

/** Base treats only 进展=已完成 as done; 已取消/已停滞 stay open. Other names fall back to DONE type. */
function isBaseDone(statusName?: string | null, statusType?: string) {
  if (statusName === "已完成") return true;
  if (statusName === "已取消" || statusName === "已停滞") return false;
  return statusType === "DONE";
}

export function delayStatus(input: {
  dueDate: Date | string | null;
  statusName?: string | null;
  statusType?: string;
  completedAt?: Date | string | null;
  hasAssignee?: boolean;
  now?: Date;
}): DelayStatus {
  if (!input.dueDate) return null;
  if (input.hasAssignee === false) return null;
  const now = input.now ?? new Date();
  const due = startOfLocalDay(new Date(input.dueDate));
  const today = startOfLocalDay(now);
  const done = isBaseDone(input.statusName, input.statusType);
  const openOverdue = !done && due.getTime() < today.getTime();
  const completedLate =
    input.completedAt != null &&
    startOfLocalDay(new Date(input.completedAt)).getTime() > due.getTime();
  if (openOverdue || completedLate) return "delayed";
  return "ok";
}

export function taskDelayStatus(
  task: {
    dueDate: Date | string | null;
    completedAt?: Date | string | null;
    status: { name: string; type?: string };
    assignees: unknown[];
  },
  now?: Date,
): DelayStatus {
  return delayStatus({
    dueDate: task.dueDate,
    statusName: task.status.name,
    statusType: task.status.type,
    completedAt: task.completedAt,
    hasAssignee: task.assignees.length > 0,
    now,
  });
}

export function computeDelayed(input: {
  dueDate: Date | string | null;
  statusType: string;
  statusName?: string | null;
  completedAt?: Date | string | null;
  previouslyDelayed?: boolean;
  hasAssignee?: boolean;
  now?: Date;
}) {
  return delayStatus(input) === "delayed";
}

export function isCurrentlyOverdue(input: {
  dueDate: Date | string | null;
  statusType: string;
  now?: Date;
}) {
  if (!input.dueDate || isCompleteType(input.statusType)) return false;
  const now = input.now ?? new Date();
  return startOfLocalDay(new Date(input.dueDate)) < startOfLocalDay(now);
}

/** Open work due within `horizonDays`, including already overdue. No due date is not soon. */
export function isDueSoon(dueDate: Date | string | null, now = new Date(), horizonDays = 7) {
  if (!dueDate) return false;
  return calendarDaysBetween(now, dueDate) <= horizonDays;
}

/** Calendar days late for a delayed task; null when the task is not delayed. */
export function delayDays(input: {
  dueDate: Date | string | null;
  statusType: string;
  completedAt?: Date | string | null;
  previouslyDelayed?: boolean;
  now?: Date;
}): number | null {
  if (!computeDelayed(input)) return null;
  const now = input.now ?? new Date();
  const end = isCompleteType(input.statusType) ? (input.completedAt ?? now) : now;
  return Math.max(0, calendarDaysBetween(input.dueDate as Date | string, end));
}

export type HoursScheduleKpis = {
  currentlyOverdue: number;
  delayedCount: number;
  avgDelayDays: number | null;
  onTimeRate: number | null;
  completedCount: number;
};

export function hoursScheduleKpis(tasks: TaskStatInput[], now = new Date()): HoursScheduleKpis {
  let currentlyOverdue = 0;
  let delayedCount = 0;
  let delayDaySum = 0;
  let completedCount = 0;
  let onTimeCompleted = 0;
  for (const task of tasks) {
    const delayed = computeDelayed({
      dueDate: task.dueDate,
      statusType: task.status.type,
      completedAt: task.completedAt,
      previouslyDelayed: task.delayed,
      now,
    });
    if (
      isCurrentlyOverdue({
        dueDate: task.dueDate,
        statusType: task.status.type,
        now,
      })
    ) {
      currentlyOverdue += 1;
    }
    if (delayed) {
      delayedCount += 1;
      delayDaySum +=
        delayDays({
          dueDate: task.dueDate,
          statusType: task.status.type,
          completedAt: task.completedAt,
          previouslyDelayed: task.delayed,
          now,
        }) ?? 0;
    }
    if (isCompleteType(task.status.type)) {
      completedCount += 1;
      if (!delayed) onTimeCompleted += 1;
    }
  }
  return {
    currentlyOverdue,
    delayedCount,
    avgDelayDays: delayedCount === 0 ? null : delayDaySum / delayedCount,
    onTimeRate: completedCount === 0 ? null : onTimeCompleted / completedCount,
    completedCount,
  };
}

export function taskOverviewStats(tasks: TaskStatInput[], now = new Date()) {
  let completed = 0;
  let overdue = 0;
  for (const task of tasks) {
    if (isCompleteType(task.status.type)) completed += 1;
    if (
      computeDelayed({
        dueDate: task.dueDate,
        statusType: task.status.type,
        completedAt: task.completedAt,
        previouslyDelayed: task.delayed,
        now,
      })
    ) {
      overdue += 1;
    }
  }
  return { total: tasks.length, completed, overdue };
}

export function folderLaunchOverdue(
  targetLaunchAt: Date | string | null,
  incompleteCount: number,
  now = new Date(),
) {
  if (!targetLaunchAt || incompleteCount <= 0) return false;
  return startOfLocalDay(new Date(targetLaunchAt)) < startOfLocalDay(now);
}

export function taskEffortStats(
  tasks: TaskStatInput[],
  logged: number,
  now = new Date(),
): EffortStats {
  const base = taskOverviewStats(tasks, now);
  const estimateMinutes = tasks.reduce((sum, t) => sum + (t.timeEstimate ?? 0), 0);
  return {
    ...base,
    estimateMinutes,
    loggedSeconds: logged,
    varianceSeconds: logged - estimateMinutes * 60,
  };
}

/** Sum TimeEntry duration (plus running timers) for a task id set. Do not use parent rollups. */
export function ownLoggedTotals(
  entries: Array<TimeEntryLite & { taskId: string; userId: string }>,
  taskIds: Set<string>,
  now = Date.now(),
): { total: number; byUser: Record<string, number> } {
  const scoped = entries.filter((e) => taskIds.has(e.taskId));
  const grouped = new Map<string, TimeEntryLite[]>();
  for (const e of scoped) {
    const list = grouped.get(e.userId) ?? [];
    list.push(e);
    grouped.set(e.userId, list);
  }
  const byUser: Record<string, number> = {};
  for (const [userId, list] of grouped) byUser[userId] = loggedSeconds(list, now);
  return { total: loggedSeconds(scoped, now), byUser };
}

export function uniqueAssignees(tasks: Array<{ assignees: Array<{ user: PersonProfile }> }>): PersonProfile[] {
  const map = new Map<string, PersonProfile>();
  for (const task of tasks) {
    for (const a of task.assignees) {
      if (!map.has(a.user.id)) map.set(a.user.id, a.user);
    }
  }
  return [...map.values()];
}

export function peopleEffort(
  tasks: Array<{ status: { type: string }; assignees: Array<{ user: PersonProfile }> }>,
  loggedByUser: Record<string, number>,
  profiles: PersonProfile[],
): PersonEffort[] {
  const counts = new Map<string, { taskCount: number; activeCount: number }>();
  for (const task of tasks) {
    const seen = new Set<string>();
    for (const a of task.assignees) {
      if (seen.has(a.user.id)) continue;
      seen.add(a.user.id);
      const row = counts.get(a.user.id) ?? { taskCount: 0, activeCount: 0 };
      row.taskCount += 1;
      if (task.status.type === "ACTIVE") row.activeCount += 1;
      counts.set(a.user.id, row);
    }
  }
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const ids = new Set([...counts.keys(), ...Object.keys(loggedByUser)]);
  return [...ids]
    .map((id) => {
      const profile = byId.get(id);
      const c = counts.get(id) ?? { taskCount: 0, activeCount: 0 };
      return {
        id,
        userId: id,
        name: profile?.name ?? id,
        color: profile?.color ?? "#7b68ee",
        avatarUrl: profile?.avatarUrl ?? null,
        taskCount: c.taskCount,
        activeCount: c.activeCount,
        loggedSeconds: loggedByUser[id] ?? 0,
      };
    })
    .sort(
      (a, b) =>
        b.loggedSeconds - a.loggedSeconds || b.taskCount - a.taskCount || a.name.localeCompare(b.name),
    );
}
