/**
 * Occupy HMI v0.3: 预计/实填 = 窗口工作日 × 8h. Feishu is not written.
 *
 *   pnpm hours:spread-hmi-versions
 *   pnpm hours:spread-hmi-versions -- --apply
 */
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { isEffortListKind } from "../lib/list-kind";
import { taskWindow, toYmd } from "../lib/hours-ledger";
import {
  exclusiveEstimateMinutes,
  fillExclusiveWeekdays,
  hoursToSeconds,
  spreadSecondsAcrossWeekdays,
} from "../lib/hours-spread";
import { parseWorkDate } from "../lib/time";

const APPLY = process.argv.includes("--apply");
const VERSIONS = [/^v0\.3\b/];

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

function fmt(seconds: number): string {
  return (seconds / 3600).toFixed(1);
}

function isTargetVersion(name: string): boolean {
  return VERSIONS.some((re) => re.test(name));
}

async function main() {
  const space = await prisma.space.findFirst({
    where: { name: { contains: "HMI" } },
    select: { id: true, name: true },
  });
  if (!space) throw new Error("找不到 HMI space");

  const tasks = await prisma.task.findMany({
    where: {
      archived: false,
      list: { spaceId: space.id, folderId: { not: null } },
    },
    select: {
      id: true,
      name: true,
      parentId: true,
      startDate: true,
      dueDate: true,
      completedAt: true,
      timeEstimate: true,
      status: { select: { name: true } },
      list: {
        select: {
          name: true,
          kind: true,
          folder: { select: { name: true, startAt: true, targetLaunchAt: true } },
        },
      },
      assignees: { select: { user: { select: { id: true, name: true } } } },
      timeEntries: { select: { userId: true, duration: true } },
    },
  });

  const childIds = new Set(tasks.map((t) => t.parentId).filter((id): id is string => Boolean(id)));
  const eligible = tasks.filter((task) => {
    if (childIds.has(task.id)) return false;
    if (task.status.name === "已取消") return false;
    if (!isEffortListKind(task.list.kind)) return false;
    if (!task.list.folder || !isTargetVersion(task.list.folder.name)) return false;
    return true;
  });

  type Daily = { taskId: string; userId: string; name: string; date: string; seconds: number };
  const dailies: Daily[] = [];
  const estimatePatches: { taskId: string; name: string; from: number | null; to: number }[] = [];
  const skipped: string[] = [];
  const byQuarter = new Map<string, number>();

  for (const task of eligible) {
    const { start, end } = taskWindow(task);
    const folderStart = toYmd(task.list.folder?.startAt);
    const folderEnd = toYmd(task.list.folder?.targetLaunchAt);
    const windowStart = start ?? folderStart;
    const windowEnd = end ?? folderEnd;
    if (!windowStart || !windowEnd) {
      skipped.push(`${task.name}: 缺日期`);
      continue;
    }

    const occupy = Boolean(task.timeEstimate || task.timeEntries.length);
    const exclusiveMinutes = exclusiveEstimateMinutes(windowStart, windowEnd);
    const estimateHours = occupy
      ? exclusiveMinutes / 60
      : task.timeEstimate == null
        ? null
        : task.timeEstimate / 60;
    if (occupy && exclusiveMinutes !== task.timeEstimate) {
      estimatePatches.push({
        taskId: task.id,
        name: task.name,
        from: task.timeEstimate,
        to: exclusiveMinutes,
      });
    }

    const people = task.assignees.map((a) => a.user);
    if (people.length === 0) {
      skipped.push(`${task.name}: 无执行人`);
      continue;
    }

    for (const user of people) {
      const logged = task.timeEntries
        .filter((e) => e.userId === user.id)
        .reduce((sum, e) => sum + e.duration, 0);
      const days = occupy
        ? fillExclusiveWeekdays(windowStart, windowEnd)
        : spreadSecondsAcrossWeekdays(
            windowStart,
            windowEnd,
            logged > 0 ? logged : hoursToSeconds(estimateHours),
          );
      if (!occupy && logged <= 0 && hoursToSeconds(estimateHours) <= 0) {
        skipped.push(`${task.name}/${user.name}: 无实填也无预估`);
        continue;
      }
      if (!days.length) {
        skipped.push(`${task.name}/${user.name}: 窗口内无工作日`);
        continue;
      }
      for (const day of days) {
        dailies.push({
          taskId: task.id,
          userId: user.id,
          name: `${task.list.folder?.name} / ${task.name}`,
          date: day.date,
          seconds: day.seconds,
        });
        const q = `${day.date.slice(0, 4)}-Q${Math.floor((Number(day.date.slice(5, 7)) - 1) / 3) + 1}`;
        byQuarter.set(q, (byQuarter.get(q) ?? 0) + day.seconds);
      }
    }
  }

  const total = dailies.reduce((sum, d) => sum + d.seconds, 0);
  console.log(`空间: ${space.name}`);
  console.log(`模式: ${APPLY ? "APPLY 写 CSG-PM" : "DRY-RUN"}`);
  console.log(`任务 ${eligible.length}，按日 ${dailies.length} 条 / ${fmt(total)}h`);
  console.log(
    `季度: ${[...byQuarter.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([q, s]) => `${q}=${fmt(s)}h`)
      .join(" ")}`,
  );
  for (const row of eligible) {
    const { start, end } = taskWindow(row);
    const logged = row.timeEntries.reduce((s, e) => s + e.duration, 0);
    const occupy = Boolean(row.timeEstimate || row.timeEntries.length);
    const { start: ws, end: we } = taskWindow(row);
    const nextEst =
      occupy && ws && we ? exclusiveEstimateMinutes(ws, we) / 60 : row.timeEstimate == null ? null : row.timeEstimate / 60;
    const nextLogged = occupy && ws && we ? exclusiveEstimateMinutes(ws, we) * 60 : logged;
    console.log(
      `- ${row.list.folder?.name} / ${row.name}: ${start}→${end} 预估${
        nextEst == null ? "—" : nextEst.toFixed(1)
      }h 实填${fmt(nextLogged)}h${occupy ? " （工作日×8h）" : ""}`,
    );
  }
  if (skipped.length) console.log(`跳过: ${skipped.join(" | ")}`);

  if (!APPLY) {
    console.log("未写入。确认后加 --apply。");
    return;
  }

  const taskIds = eligible.map((t) => t.id);
  await prisma.$transaction(async (tx) => {
    for (const patch of estimatePatches) {
      await tx.task.update({ where: { id: patch.taskId }, data: { timeEstimate: patch.to } });
    }
    if (taskIds.length) {
      await tx.timeEntry.deleteMany({ where: { taskId: { in: taskIds } } });
    }
    for (const day of dailies) {
      const workDate = parseWorkDate(day.date);
      const startedAt = new Date(workDate);
      startedAt.setUTCHours(4, 0, 0, 0);
      const endedAt = new Date(startedAt.getTime() + day.seconds * 1000);
      await tx.timeEntry.create({
        data: {
          taskId: day.taskId,
          userId: day.userId,
          workDate,
          duration: day.seconds,
          startedAt,
          endedAt,
          description: "spread v0.1-v0.3 window",
        },
      });
    }
  });
  console.log(`已写入按日 TimeEntry ${dailies.length} 条。`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
