import { isEffortListKind } from "@/lib/list-kind";
import { modulePath } from "@/lib/modules";
import { productRootId } from "@/lib/hours-stats";
import {
  eachDateInclusive,
  formatWorkDate,
  isWeekday,
  loggedSeconds,
  todayWorkDate,
  weekBounds,
  type TimeEntryLite,
} from "@/lib/time";

export const DAY_CAP_MINUTES = 8 * 60;
export const WEEK_CAP_MINUTES = 40 * 60;
export const DAY_CAP_SECONDS = DAY_CAP_MINUTES * 60;
export const WEEK_CAP_SECONDS = WEEK_CAP_MINUTES * 60;
export const LONG_SPAN_WEEKDAYS = 10;
export const VERY_LONG_SPAN_WEEKDAYS = 20;

export type LedgerAssignee = { id: string; name: string; jobKind?: string | null };

export type LedgerTaskInput = {
  id: string;
  name: string;
  parentId: string | null;
  archived?: boolean;
  startDate: Date | string | null;
  dueDate: Date | string | null;
  completedAt: Date | string | null;
  timeEstimate: number | null;
  moduleId: string | null;
  statusName: string;
  statusType: string;
  listId: string;
  listName: string;
  listKind: string;
  folderId?: string | null;
  folderName?: string | null;
  spaceId: string;
  spaceName: string;
  assignees: LedgerAssignee[];
};

export type LedgerEntryInput = {
  taskId: string;
  userId: string;
  workDate: Date | string;
  duration: number;
  startedAt: Date | string;
  endedAt: Date | string | null;
};

export type LedgerModuleInput = { id: string; parentId: string | null; name: string };
export type LedgerUserInput = { id: string; name: string; jobKind?: string | null };

export type TaskLedgerRow = {
  taskId: string;
  name: string;
  parentId: string | null;
  parentName: string | null;
  spaceId: string;
  spaceName: string;
  folderId: string | null;
  folderName: string | null;
  listId: string;
  listName: string;
  listKind: string;
  statusName: string;
  statusType: string;
  productId: string | null;
  productName: string | null;
  moduleId: string | null;
  modulePath: string | null;
  assignees: LedgerAssignee[];
  startDate: string | null;
  dueDate: string | null;
  completedAt: string | null;
  weekdaySpan: number | null;
  elapsedWeekdays: number | null;
  exclusiveMinutes: number | null;
  timeEstimate: number | null;
  loggedSeconds: number;
  loggedByUser: Record<string, number>;
  isParent: boolean;
  effortEligible: boolean;
  occupies: boolean;
  flags: string[];
};

export type OccupiedTask = {
  taskId: string;
  name: string;
  spaceName: string;
  folderName: string | null;
  listName: string;
  productName: string | null;
};

export type PersonDayRow = {
  userId: string;
  userName: string;
  jobKind: string | null;
  date: string;
  week: string;
  weekday: boolean;
  assigned: OccupiedTask[];
  loggedSeconds: number;
  capSeconds: number;
  varianceSeconds: number;
  unallocatedSeconds: number;
  overCap: boolean;
  parallel: boolean;
};

export type PersonWeekRow = {
  userId: string;
  userName: string;
  jobKind: string | null;
  week: string;
  assigned: OccupiedTask[];
  loggedSeconds: number;
  capSeconds: number;
  varianceSeconds: number;
  unallocatedSeconds: number;
  overCap: boolean;
  parallel: boolean;
  occupiedWeekdays: number;
};

export type LedgerIssue = {
  severity: "error" | "warn" | "info";
  kind: string;
  entityType: "task" | "person-day" | "person-week";
  entityId: string;
  entityName: string;
  userId?: string;
  userName?: string;
  date?: string;
  weekdaySpan?: number | null;
  loggedSeconds?: number;
  detail: string;
};

export type HoursLedger = {
  today: string;
  dayCapMinutes: number;
  weekCapMinutes: number;
  tasks: TaskLedgerRow[];
  personDays: PersonDayRow[];
  personWeeks: PersonWeekRow[];
  issues: LedgerIssue[];
};

export function toYmd(value: Date | string | null | undefined): string | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return parsed.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
  }
  if (Number.isNaN(value.getTime())) return null;
  return value.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
}

export function taskWindow(task: Pick<LedgerTaskInput, "startDate" | "dueDate" | "completedAt">): {
  start: string | null;
  end: string | null;
} {
  const start = toYmd(task.startDate);
  const end = toYmd(task.dueDate) ?? toYmd(task.completedAt);
  return { start, end };
}

export function weekdayWindow(start: string, end: string): string[] {
  if (end < start) return [];
  return eachDateInclusive(start, end).filter(isWeekday);
}

function isCancelled(task: Pick<LedgerTaskInput, "statusName">): boolean {
  return task.statusName === "已取消";
}

function occupiesCapacity(task: LedgerTaskInput, isParent: boolean): boolean {
  if (task.archived) return false;
  if (isParent) return false;
  if (!isEffortListKind(task.listKind)) return false;
  if (isCancelled(task)) return false;
  return true;
}

function asLite(e: LedgerEntryInput): TimeEntryLite & { taskId: string; userId: string } {
  return {
    taskId: e.taskId,
    userId: e.userId,
    duration: e.duration,
    startedAt: e.startedAt,
    endedAt: e.endedAt,
    workDate: e.workDate,
  };
}

function uniqueOccupied(tasks: OccupiedTask[]): OccupiedTask[] {
  const seen = new Set<string>();
  const out: OccupiedTask[] = [];
  for (const task of tasks) {
    if (seen.has(task.taskId)) continue;
    seen.add(task.taskId);
    out.push(task);
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "zh") || a.taskId.localeCompare(b.taskId));
}

export function buildHoursLedger(input: {
  tasks: LedgerTaskInput[];
  entries: LedgerEntryInput[];
  modules: LedgerModuleInput[];
  users: LedgerUserInput[];
  today?: string;
  now?: number;
}): HoursLedger {
  const today = input.today ?? todayWorkDate();
  const now = input.now ?? Date.now();
  const parentIds = new Set(input.tasks.map((t) => t.parentId).filter((id): id is string => Boolean(id)));
  const byId = new Map(input.tasks.map((t) => [t.id, t]));
  const moduleById = new Map(input.modules.map((m) => [m.id, m]));
  const userById = new Map(input.users.map((u) => [u.id, u]));

  const loggedByTask = new Map<string, LedgerEntryInput[]>();
  for (const entry of input.entries) {
    const list = loggedByTask.get(entry.taskId) ?? [];
    list.push(entry);
    loggedByTask.set(entry.taskId, list);
  }

  const tasks: TaskLedgerRow[] = input.tasks.map((task) => {
    const isParent = parentIds.has(task.id);
    const parent = task.parentId ? byId.get(task.parentId) : undefined;
    const { start, end } = taskWindow(task);
    const weekdays = start && end ? weekdayWindow(start, end) : [];
    const weekdaySpan = start && end ? weekdays.length : null;
    const elapsedWeekdays = start && end ? weekdays.filter((d) => d <= today).length : null;
    const exclusiveMinutes = weekdaySpan == null ? null : weekdaySpan * DAY_CAP_MINUTES;
    const ownEntries = loggedByTask.get(task.id) ?? [];
    const loggedByUser: Record<string, number> = {};
    for (const entry of ownEntries) {
      loggedByUser[entry.userId] = (loggedByUser[entry.userId] ?? 0) + loggedSeconds([asLite(entry)], now);
    }
    const loggedTotal = Object.values(loggedByUser).reduce((sum, n) => sum + n, 0);
    const rootId = productRootId(input.modules, task.moduleId);
    const path = task.moduleId
      ? modulePath(input.modules.map((m) => ({ ...m, position: 0 })), task.moduleId)
      : null;
    const flags: string[] = [];
    const effortEligible = isEffortListKind(task.listKind);
    const occupies = occupiesCapacity(task, isParent);
    if (isParent) flags.push("parent");
    if (!effortEligible) flags.push("not_effort_list");
    if (task.archived) flags.push("archived");
    if (isCancelled(task)) flags.push("cancelled");
    if (effortEligible && !isParent && !task.archived && !isCancelled(task)) {
      if (!start || !end) flags.push("missing_dates");
      if (task.assignees.length === 0) flags.push("missing_assignee");
      if (!task.moduleId) flags.push("missing_module");
      if (task.timeEstimate == null) flags.push("missing_estimate");
      if (weekdaySpan && weekdaySpan > 0 && loggedTotal === 0) flags.push("missing_logged");
      if (weekdaySpan != null && weekdaySpan >= VERY_LONG_SPAN_WEEKDAYS) flags.push("very_long_span");
      else if (weekdaySpan != null && weekdaySpan >= LONG_SPAN_WEEKDAYS) flags.push("long_span");
      if (task.assignees.length > 1) flags.push("needs_allocation");
    }

    return {
      taskId: task.id,
      name: task.name,
      parentId: task.parentId,
      parentName: parent?.name ?? null,
      spaceId: task.spaceId,
      spaceName: task.spaceName,
      folderId: task.folderId ?? null,
      folderName: task.folderName ?? null,
      listId: task.listId,
      listName: task.listName,
      listKind: task.listKind,
      statusName: task.statusName,
      statusType: task.statusType,
      productId: rootId,
      productName: rootId ? (moduleById.get(rootId)?.name ?? null) : null,
      moduleId: task.moduleId,
      modulePath: path,
      assignees: task.assignees,
      startDate: start,
      dueDate: toYmd(task.dueDate),
      completedAt: toYmd(task.completedAt),
      weekdaySpan,
      elapsedWeekdays,
      exclusiveMinutes,
      timeEstimate: task.timeEstimate,
      loggedSeconds: loggedTotal,
      loggedByUser,
      isParent,
      effortEligible,
      occupies,
      flags,
    };
  });

  const dayKey = (userId: string, date: string) => `${userId}:${date}`;
  const days = new Map<
    string,
    {
      userId: string;
      date: string;
      assigned: OccupiedTask[];
      loggedSeconds: number;
    }
  >();

  const ensureDay = (userId: string, date: string) => {
    const key = dayKey(userId, date);
    const existing = days.get(key);
    if (existing) return existing;
    const created = { userId, date, assigned: [] as OccupiedTask[], loggedSeconds: 0 };
    days.set(key, created);
    return created;
  };

  for (const row of tasks) {
    if (!row.occupies || !row.startDate || row.weekdaySpan == null) continue;
    const source = byId.get(row.taskId);
    if (!source) continue;
    const { start, end } = taskWindow(source);
    if (!start || !end) continue;
    const occupied: OccupiedTask = {
      taskId: row.taskId,
      name: row.name,
      spaceName: row.spaceName,
      folderName: row.folderName,
      listName: row.listName,
      productName: row.productName,
    };
    for (const date of weekdayWindow(start, end)) {
      for (const assignee of row.assignees) {
        ensureDay(assignee.id, date).assigned.push(occupied);
      }
    }
  }

  for (const entry of input.entries) {
    const date = formatWorkDate(entry.workDate);
    const day = ensureDay(entry.userId, date);
    day.loggedSeconds += loggedSeconds([asLite(entry)], now);
  }

  const personDays: PersonDayRow[] = [...days.values()]
    .map((day) => {
      const user = userById.get(day.userId);
      const assigned = uniqueOccupied(day.assigned);
      const weekday = isWeekday(day.date);
      const capSeconds = weekday ? DAY_CAP_SECONDS : 0;
      const varianceSeconds = day.loggedSeconds - capSeconds;
      return {
        userId: day.userId,
        userName: user?.name ?? day.userId,
        jobKind: user?.jobKind ?? null,
        date: day.date,
        week: weekBounds(day.date).from,
        weekday,
        assigned,
        loggedSeconds: day.loggedSeconds,
        capSeconds,
        varianceSeconds,
        unallocatedSeconds: Math.max(0, capSeconds - day.loggedSeconds),
        overCap: weekday && day.loggedSeconds > capSeconds,
        parallel: assigned.length > 1,
      };
    })
    .sort((a, b) => a.userName.localeCompare(b.userName, "zh") || a.date.localeCompare(b.date));

  const weekMap = new Map<
    string,
    {
      userId: string;
      week: string;
      assigned: OccupiedTask[];
      loggedSeconds: number;
      occupiedWeekdays: Set<string>;
    }
  >();
  for (const day of personDays) {
    const key = `${day.userId}:${day.week}`;
    const bucket = weekMap.get(key) ?? {
      userId: day.userId,
      week: day.week,
      assigned: [],
      loggedSeconds: 0,
      occupiedWeekdays: new Set<string>(),
    };
    bucket.assigned.push(...day.assigned);
    bucket.loggedSeconds += day.loggedSeconds;
    if (day.weekday && (day.assigned.length > 0 || day.loggedSeconds > 0)) {
      bucket.occupiedWeekdays.add(day.date);
    }
    weekMap.set(key, bucket);
  }

  const personWeeks: PersonWeekRow[] = [...weekMap.values()]
    .map((week) => {
      const user = userById.get(week.userId);
      const assigned = uniqueOccupied(week.assigned);
      return {
        userId: week.userId,
        userName: user?.name ?? week.userId,
        jobKind: user?.jobKind ?? null,
        week: week.week,
        assigned,
        loggedSeconds: week.loggedSeconds,
        capSeconds: WEEK_CAP_SECONDS,
        varianceSeconds: week.loggedSeconds - WEEK_CAP_SECONDS,
        unallocatedSeconds: Math.max(0, WEEK_CAP_SECONDS - week.loggedSeconds),
        overCap: week.loggedSeconds > WEEK_CAP_SECONDS,
        parallel: assigned.length > 1,
        occupiedWeekdays: week.occupiedWeekdays.size,
      };
    })
    .sort((a, b) => a.userName.localeCompare(b.userName, "zh") || a.week.localeCompare(b.week));

  const issues: LedgerIssue[] = [];
  const taskIssueMeta: Record<string, { severity: LedgerIssue["severity"]; detail: (row: TaskLedgerRow) => string }> = {
    missing_dates: { severity: "warn", detail: () => "缺少开始或截止日期，无法计算占用窗口" },
    missing_assignee: { severity: "warn", detail: () => "没有负责人" },
    missing_module: { severity: "info", detail: () => "没有挂模块" },
    missing_estimate: { severity: "info", detail: () => "没有预估工时" },
    missing_logged: { severity: "warn", detail: (row) => `跨 ${row.weekdaySpan} 个工作日但没有实际工时` },
    long_span: { severity: "info", detail: (row) => `工作日跨度 ${row.weekdaySpan} 天（≥${LONG_SPAN_WEEKDAYS}）` },
    very_long_span: { severity: "warn", detail: (row) => `工作日跨度 ${row.weekdaySpan} 天（≥${VERY_LONG_SPAN_WEEKDAYS}）` },
    needs_allocation: { severity: "warn", detail: (row) => `${row.assignees.length} 人共同负责，待百分比分摊` },
  };

  for (const row of tasks) {
    for (const flag of row.flags) {
      const meta = taskIssueMeta[flag];
      if (!meta) continue;
      issues.push({
        severity: meta.severity,
        kind: flag,
        entityType: "task",
        entityId: row.taskId,
        entityName: row.name,
        weekdaySpan: row.weekdaySpan,
        loggedSeconds: row.loggedSeconds,
        detail: meta.detail(row),
      });
    }
  }

  for (const day of personDays) {
    if (day.overCap) {
      issues.push({
        severity: "error",
        kind: "day_over_cap",
        entityType: "person-day",
        entityId: `${day.userId}:${day.date}`,
        entityName: `${day.userName} ${day.date}`,
        userId: day.userId,
        userName: day.userName,
        date: day.date,
        loggedSeconds: day.loggedSeconds,
        detail: `当日已填 ${(day.loggedSeconds / 3600).toFixed(1)}h，超过 8h`,
      });
    }
    if (!day.weekday && day.loggedSeconds > 0) {
      issues.push({
        severity: "info",
        kind: "weekend_logged",
        entityType: "person-day",
        entityId: `${day.userId}:${day.date}`,
        entityName: `${day.userName} ${day.date}`,
        userId: day.userId,
        userName: day.userName,
        date: day.date,
        loggedSeconds: day.loggedSeconds,
        detail: `周末填写了 ${(day.loggedSeconds / 3600).toFixed(1)}h`,
      });
    }
  }

  for (const week of personWeeks) {
    if (!week.overCap) continue;
    issues.push({
      severity: "error",
      kind: "week_over_cap",
      entityType: "person-week",
      entityId: `${week.userId}:${week.week}`,
      entityName: `${week.userName} ${week.week}`,
      userId: week.userId,
      userName: week.userName,
      date: week.week,
      loggedSeconds: week.loggedSeconds,
      detail: `当周已填 ${(week.loggedSeconds / 3600).toFixed(1)}h，超过 40h`,
    });
  }

  issues.sort((a, b) => {
    const rank = { error: 0, warn: 1, info: 2 };
    return rank[a.severity] - rank[b.severity] || a.kind.localeCompare(b.kind) || a.entityName.localeCompare(b.entityName, "zh");
  });

  return {
    today,
    dayCapMinutes: DAY_CAP_MINUTES,
    weekCapMinutes: WEEK_CAP_MINUTES,
    tasks,
    personDays,
    personWeeks,
    issues,
  };
}

export function summarizeHoursLedger(ledger: HoursLedger) {
  const effortLeaves = ledger.tasks.filter(
    (t) => t.effortEligible && !t.isParent && !t.flags.includes("archived") && !t.flags.includes("cancelled"),
  );
  const countKind = (kind: string) => ledger.issues.filter((i) => i.kind === kind).length;
  const people = [...new Map(ledger.personDays.map((d) => [d.userId, { userId: d.userId, userName: d.userName, jobKind: d.jobKind }])).values()];
  return {
    today: ledger.today,
    dayCapHours: ledger.dayCapMinutes / 60,
    weekCapHours: ledger.weekCapMinutes / 60,
    taskCount: ledger.tasks.length,
    effortLeafCount: effortLeaves.length,
    personDayCount: ledger.personDays.length,
    personWeekCount: ledger.personWeeks.length,
    issueCount: ledger.issues.length,
    people,
    issues: {
      missing_dates: countKind("missing_dates"),
      missing_assignee: countKind("missing_assignee"),
      missing_module: countKind("missing_module"),
      missing_estimate: countKind("missing_estimate"),
      missing_logged: countKind("missing_logged"),
      long_span: countKind("long_span"),
      very_long_span: countKind("very_long_span"),
      needs_allocation: countKind("needs_allocation"),
      day_over_cap: countKind("day_over_cap"),
      week_over_cap: countKind("week_over_cap"),
      weekend_logged: countKind("weekend_logged"),
    },
    loggedHours: Number((ledger.personDays.reduce((sum, d) => sum + d.loggedSeconds, 0) / 3600).toFixed(1)),
    unallocatedDayHours: Number((ledger.personDays.reduce((sum, d) => sum + d.unallocatedSeconds, 0) / 3600).toFixed(1)),
  };
}
