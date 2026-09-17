import { isCompleteType } from "@/lib/status";
import {
  formatWorkDate,
  loggedSeconds,
  todayWorkDate,
  weekBounds,
  type TimeEntryLite,
} from "@/lib/time";
import {
  delayDays,
  hoursScheduleKpis,
  isDueSoon,
  type HoursScheduleKpis,
  type PersonProfile,
} from "@/lib/overview-stats";

export type HoursDelayItem = {
  id: string;
  name: string;
  listId: string;
  productName: string | null;
  moduleName: string | null;
  dueDate: string | null;
  completedAt: string | null;
  delayDays: number;
  open: boolean;
  status: { type: string; name: string; color: string };
  assignees: PersonProfile[];
};

export type HoursBucket = {
  id: string;
  name: string;
  estimateMinutes: number;
  remainingEstimateMinutes: number;
  loggedSeconds: number;
  varianceSeconds: number;
  delayedCount: number;
  currentlyOverdue: number;
  openCount: number;
};

export type LoadBand = "light" | "ok" | "busy" | "over";

export type HoursPerson = PersonProfile & {
  userId: string;
  estimateMinutes: number;
  remainingEstimateMinutes: number;
  dueSoonEstimateMinutes: number;
  loggedSeconds: number;
  weekLoggedSeconds: number;
  varianceSeconds: number;
  delayedCount: number;
  currentlyOverdue: number;
  openCount: number;
  productCount: number;
  load: LoadBand;
};

export type HoursTaskItem = {
  id: string;
  name: string;
  listId: string;
  productId: string | null;
  productName: string | null;
  moduleName: string | null;
  dueDate: string | null;
  completedAt: string | null;
  timeEstimate: number | null;
  loggedSeconds: number;
  loggedByUser: Record<string, number>;
  weekLoggedByUser: Record<string, number>;
  delayDays: number | null;
  open: boolean;
  dueSoon: boolean;
  status: { type: string; name: string; color: string };
  assignees: PersonProfile[];
};

export type HoursFilter = {
  personId?: string | null;
  productId?: string | null;
  scope?: "all" | "open" | "delayed";
  query?: string | null;
};

export type HoursOverview = {
  lead: boolean;
  capMinutes: number;
  weekCapMinutes: number;
  schedule: HoursScheduleKpis;
  effort: { estimateMinutes: number; loggedSeconds: number; varianceSeconds: number };
  delays: HoursDelayItem[];
  people: HoursPerson[];
  products: HoursBucket[];
  items: HoursTaskItem[];
};

export type HoursTask = {
  id: string;
  name: string;
  listId: string;
  dueDate: Date | string | null;
  completedAt: Date | string | null;
  delayed: boolean;
  timeEstimate: number | null;
  moduleId: string | null;
  status: { type: string; name: string; color: string };
  assignees: Array<{ user: PersonProfile }>;
};

export type HoursModule = { id: string; parentId: string | null; name: string };

export type HoursEntry = {
  taskId: string;
  userId: string;
  duration: number;
  startedAt: Date;
  endedAt: Date | null;
  workDate?: Date | string | null;
};

function toIso(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  return new Date(d).toISOString();
}

export function productRootId(modules: HoursModule[], moduleId: string | null): string | null {
  if (!moduleId) return null;
  const byId = new Map(modules.map((m) => [m.id, m]));
  const seen = new Set<string>();
  let cur: string | null = moduleId;
  while (cur) {
    if (seen.has(cur)) return cur;
    seen.add(cur);
    const node = byId.get(cur);
    if (!node?.parentId) return cur;
    cur = node.parentId;
  }
  return null;
}

function effortOf(estimateMinutes: number, loggedSeconds: number) {
  return {
    estimateMinutes,
    loggedSeconds,
    varianceSeconds: loggedSeconds - estimateMinutes * 60,
  };
}

function asLite(e: HoursEntry): TimeEntryLite {
  return { duration: e.duration, startedAt: e.startedAt, endedAt: e.endedAt, workDate: e.workDate };
}

function entryDay(e: HoursEntry): string | null {
  if (e.workDate) return formatWorkDate(e.workDate);
  if (e.startedAt) return formatWorkDate(e.startedAt);
  return null;
}

/** Remaining open estimate vs one week's weekday cap. Date spans are not effort. */
export function loadBand(dueSoonEstimateMinutes: number, weekCapMinutes: number): LoadBand {
  if (weekCapMinutes <= 0) return "ok";
  const ratio = dueSoonEstimateMinutes / weekCapMinutes;
  if (ratio < 0.4) return "light";
  if (ratio <= 1) return "ok";
  if (ratio <= 1.5) return "busy";
  return "over";
}

export function filterHoursItems(items: HoursTaskItem[], filter: HoursFilter = {}): HoursTaskItem[] {
  const personId = filter.personId || null;
  const productId = filter.productId || null;
  const scope = filter.scope ?? "all";
  const query = filter.query?.trim().toLowerCase() ?? "";
  return items.filter((item) => {
    if (personId && !item.assignees.some((a) => a.id === personId)) return false;
    if (productId) {
      const id = item.productId ?? "_none";
      if (id !== productId) return false;
    }
    if (scope === "open" && !item.open) return false;
    if (scope === "delayed" && item.delayDays == null) return false;
    if (query) {
      const hay = [item.name, item.productName, item.moduleName, ...item.assignees.map((a) => a.name)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

function loggedMaps(
  entries: HoursEntry[],
  taskId: string,
  nowMs: number,
  weekFrom: string,
  weekTo: string,
) {
  const loggedByUser: Record<string, number> = {};
  const weekLoggedByUser: Record<string, number> = {};
  for (const e of entries) {
    if (e.taskId !== taskId) continue;
    const sec = loggedSeconds([asLite(e)], nowMs);
    if (sec <= 0) continue;
    loggedByUser[e.userId] = (loggedByUser[e.userId] ?? 0) + sec;
    const day = entryDay(e);
    if (day && day >= weekFrom && day <= weekTo) {
      weekLoggedByUser[e.userId] = (weekLoggedByUser[e.userId] ?? 0) + sec;
    }
  }
  return {
    loggedByUser,
    weekLoggedByUser,
    loggedSeconds: Object.values(loggedByUser).reduce((sum, n) => sum + n, 0),
  };
}

export function toHoursItems(input: {
  tasks: HoursTask[];
  entries: HoursEntry[];
  modules: HoursModule[];
  now?: Date;
}): HoursTaskItem[] {
  const now = input.now ?? new Date();
  const today = todayWorkDate(now);
  const { from, to } = weekBounds(today);
  const moduleById = new Map(input.modules.map((m) => [m.id, m]));
  const nowMs = now.getTime();
  return input.tasks.map((task) => {
    const days = delayDays({
      dueDate: task.dueDate,
      statusType: task.status.type,
      completedAt: task.completedAt,
      previouslyDelayed: task.delayed,
      now,
    });
    const open = !isCompleteType(task.status.type);
    const rootId = productRootId(input.modules, task.moduleId);
    const root = rootId ? moduleById.get(rootId) : undefined;
    const module = task.moduleId ? moduleById.get(task.moduleId) : undefined;
    const logged = loggedMaps(input.entries, task.id, nowMs, from, to);
    return {
      id: task.id,
      name: task.name,
      listId: task.listId,
      productId: root?.id ?? null,
      productName: root?.name ?? null,
      moduleName: module && module.id !== root?.id ? module.name : null,
      dueDate: toIso(task.dueDate),
      completedAt: toIso(task.completedAt),
      timeEstimate: task.timeEstimate,
      loggedSeconds: logged.loggedSeconds,
      loggedByUser: logged.loggedByUser,
      weekLoggedByUser: logged.weekLoggedByUser,
      delayDays: days,
      open,
      dueSoon: open && isDueSoon(task.dueDate, now),
      status: task.status,
      assignees: task.assignees.map((a) => a.user),
    };
  });
}

export function summarizeHours(
  items: HoursTaskItem[],
  input: { capMinutes: number; now?: Date },
): Pick<HoursOverview, "schedule" | "effort" | "delays" | "people" | "products"> {
  const weekCapMinutes = input.capMinutes * 5;
  const estimateMinutes = items.reduce((sum, t) => sum + (t.timeEstimate ?? 0), 0);
  const loggedSecondsTotal = items.reduce((sum, t) => sum + t.loggedSeconds, 0);

  const delays: HoursDelayItem[] = items
    .filter((t) => t.delayDays != null)
    .map((t) => ({
      id: t.id,
      name: t.name,
      listId: t.listId,
      productName: t.productName,
      moduleName: t.moduleName,
      dueDate: t.dueDate,
      completedAt: t.completedAt,
      delayDays: t.delayDays as number,
      open: t.open,
      status: t.status,
      assignees: t.assignees,
    }))
    .sort(
      (a, b) =>
        b.delayDays - a.delayDays ||
        (a.dueDate ?? "").localeCompare(b.dueDate ?? "") ||
        a.name.localeCompare(b.name),
    );

  const peopleMap = new Map<
    string,
    {
      profile: PersonProfile;
      estimateMinutes: number;
      remainingEstimateMinutes: number;
      dueSoonEstimateMinutes: number;
      loggedSeconds: number;
      weekLoggedSeconds: number;
      delayedCount: number;
      currentlyOverdue: number;
      openCount: number;
      products: Set<string>;
    }
  >();

  function personRow(user: PersonProfile) {
    let row = peopleMap.get(user.id);
    if (!row) {
      row = {
        profile: user,
        estimateMinutes: 0,
        remainingEstimateMinutes: 0,
        dueSoonEstimateMinutes: 0,
        loggedSeconds: 0,
        weekLoggedSeconds: 0,
        delayedCount: 0,
        currentlyOverdue: 0,
        openCount: 0,
        products: new Set(),
      };
      peopleMap.set(user.id, row);
    }
    return row;
  }

  for (const item of items) {
    const estimate = item.timeEstimate ?? 0;
    for (const user of item.assignees) {
      const row = personRow(user);
      row.estimateMinutes += estimate;
      if (item.open) {
        row.openCount += 1;
        row.remainingEstimateMinutes += estimate;
        if (item.dueSoon) row.dueSoonEstimateMinutes += estimate;
        row.products.add(item.productId ?? "_none");
      }
      if (item.delayDays != null) row.delayedCount += 1;
      if (item.open && item.delayDays != null) row.currentlyOverdue += 1;
    }
    for (const [userId, seconds] of Object.entries(item.loggedByUser)) {
      const existing = peopleMap.get(userId);
      if (existing) existing.loggedSeconds += seconds;
      else {
        peopleMap.set(userId, {
          profile: { id: userId, name: userId, color: "#7b68ee", avatarUrl: null },
          estimateMinutes: 0,
          remainingEstimateMinutes: 0,
          dueSoonEstimateMinutes: 0,
          loggedSeconds: seconds,
          weekLoggedSeconds: 0,
          delayedCount: 0,
          currentlyOverdue: 0,
          openCount: 0,
          products: new Set(),
        });
      }
    }
    for (const [userId, seconds] of Object.entries(item.weekLoggedByUser)) {
      const row = peopleMap.get(userId);
      if (row) row.weekLoggedSeconds += seconds;
    }
  }

  const people: HoursPerson[] = [...peopleMap.values()]
    .map((row) => ({
      ...row.profile,
      userId: row.profile.id,
      estimateMinutes: row.estimateMinutes,
      remainingEstimateMinutes: row.remainingEstimateMinutes,
      dueSoonEstimateMinutes: row.dueSoonEstimateMinutes,
      loggedSeconds: row.loggedSeconds,
      weekLoggedSeconds: row.weekLoggedSeconds,
      varianceSeconds: row.loggedSeconds - row.estimateMinutes * 60,
      delayedCount: row.delayedCount,
      currentlyOverdue: row.currentlyOverdue,
      openCount: row.openCount,
      productCount: row.products.size,
      load: loadBand(row.dueSoonEstimateMinutes, weekCapMinutes),
    }))
    .sort(
      (a, b) =>
        b.dueSoonEstimateMinutes - a.dueSoonEstimateMinutes ||
        b.remainingEstimateMinutes - a.remainingEstimateMinutes ||
        b.openCount - a.openCount ||
        a.name.localeCompare(b.name),
    );

  const productMap = new Map<
    string,
    {
      name: string;
      estimateMinutes: number;
      remainingEstimateMinutes: number;
      loggedSeconds: number;
      delayedCount: number;
      currentlyOverdue: number;
      openCount: number;
    }
  >();
  for (const item of items) {
    const id = item.productId ?? "_none";
    let row = productMap.get(id);
    if (!row) {
      row = {
        name: item.productName ?? "",
        estimateMinutes: 0,
        remainingEstimateMinutes: 0,
        loggedSeconds: 0,
        delayedCount: 0,
        currentlyOverdue: 0,
        openCount: 0,
      };
      productMap.set(id, row);
    }
    row.estimateMinutes += item.timeEstimate ?? 0;
    row.loggedSeconds += item.loggedSeconds;
    if (item.open) {
      row.openCount += 1;
      row.remainingEstimateMinutes += item.timeEstimate ?? 0;
    }
    if (item.delayDays != null) row.delayedCount += 1;
    if (item.open && item.delayDays != null) row.currentlyOverdue += 1;
  }

  const products: HoursBucket[] = [...productMap.entries()]
    .map(([id, row]) => ({
      id,
      name: row.name,
      remainingEstimateMinutes: row.remainingEstimateMinutes,
      openCount: row.openCount,
      delayedCount: row.delayedCount,
      currentlyOverdue: row.currentlyOverdue,
      ...effortOf(row.estimateMinutes, row.loggedSeconds),
    }))
    .sort(
      (a, b) =>
        b.remainingEstimateMinutes - a.remainingEstimateMinutes ||
        b.delayedCount - a.delayedCount ||
        a.name.localeCompare(b.name),
    );

  return {
    schedule: hoursScheduleKpis(
      items.map((t) => ({
        dueDate: t.dueDate,
        status: { type: t.status.type },
        timeEstimate: t.timeEstimate,
        completedAt: t.completedAt,
        delayed: t.delayDays != null,
      })),
      input.now,
    ),
    effort: effortOf(estimateMinutes, loggedSecondsTotal),
    delays,
    people,
    products,
  };
}

export function buildHoursOverview(input: {
  tasks: HoursTask[];
  entries: HoursEntry[];
  modules: HoursModule[];
  userId: string;
  lead: boolean;
  capMinutes?: number;
  now?: Date;
}): HoursOverview {
  const now = input.now ?? new Date();
  const capMinutes = input.capMinutes ?? 600;
  const scoped = input.lead
    ? input.tasks
    : input.tasks.filter((t) => t.assignees.some((a) => a.user.id === input.userId));
  const taskIds = new Set(scoped.map((t) => t.id));
  const entries = input.lead
    ? input.entries.filter((e) => taskIds.has(e.taskId))
    : input.entries.filter((e) => taskIds.has(e.taskId) && e.userId === input.userId);
  const items = toHoursItems({ tasks: scoped, entries, modules: input.modules, now });
  return {
    lead: input.lead,
    capMinutes,
    weekCapMinutes: capMinutes * 5,
    items,
    ...summarizeHours(items, { capMinutes, now }),
  };
}
