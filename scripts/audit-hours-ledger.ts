/**
 * Read-only hours ledger. Does not write Task or TimeEntry.
 *
 *   pnpm hours:audit-ledger
 *
 * Caps are 8h/day and 40h/week (not Workspace.dailyHourCapMinutes).
 * Output: tmp/hours-ledger/{task,person-day,person-week,issues}.csv + summary.json
 */
import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { buildHoursLedger, summarizeHoursLedger, type HoursLedger } from "../lib/hours-ledger";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const OUT_DIR = path.join(process.cwd(), "tmp", "hours-ledger");

function csvEscape(value: unknown): string {
  if (value == null) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replaceAll("\"", "\"\"")}"`;
  return str;
}

function writeCsv(file: string, headers: string[], rows: Array<Array<unknown>>) {
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) lines.push(row.map(csvEscape).join(","));
  writeFileSync(path.join(OUT_DIR, file), `${lines.join("\n")}\n`, "utf8");
}

function hours(seconds: number): string {
  return (seconds / 3600).toFixed(1);
}

function writeLedgers(ledger: HoursLedger) {
  mkdirSync(OUT_DIR, { recursive: true });

  writeCsv(
    "task-ledger.csv",
    [
      "taskId",
      "name",
      "parentName",
      "spaceName",
      "folderName",
      "listName",
      "listKind",
      "statusName",
      "productName",
      "modulePath",
      "assignees",
      "startDate",
      "dueDate",
      "completedAt",
      "weekdaySpan",
      "elapsedWeekdays",
      "exclusiveHours",
      "estimateHours",
      "loggedHours",
      "occupies",
      "flags",
    ],
    ledger.tasks.map((t) => [
      t.taskId,
      t.name,
      t.parentName,
      t.spaceName,
      t.folderName,
      t.listName,
      t.listKind,
      t.statusName,
      t.productName,
      t.modulePath,
      t.assignees.map((a) => a.name).join("|"),
      t.startDate,
      t.dueDate,
      t.completedAt,
      t.weekdaySpan,
      t.elapsedWeekdays,
      t.exclusiveMinutes == null ? "" : (t.exclusiveMinutes / 60).toFixed(1),
      t.timeEstimate == null ? "" : (t.timeEstimate / 60).toFixed(1),
      hours(t.loggedSeconds),
      t.occupies,
      t.flags.join("|"),
    ]),
  );

  writeCsv(
    "person-day-ledger.csv",
    [
      "userName",
      "jobKind",
      "date",
      "week",
      "weekday",
      "assignedCount",
      "assignedTasks",
      "products",
      "loggedHours",
      "capHours",
      "varianceHours",
      "unallocatedHours",
      "overCap",
      "parallel",
    ],
    ledger.personDays.map((d) => [
      d.userName,
      d.jobKind,
      d.date,
      d.week,
      d.weekday,
      d.assigned.length,
      d.assigned.map((t) => t.name).join("|"),
      [...new Set(d.assigned.map((t) => t.productName).filter(Boolean))].join("|"),
      hours(d.loggedSeconds),
      hours(d.capSeconds),
      hours(d.varianceSeconds),
      hours(d.unallocatedSeconds),
      d.overCap,
      d.parallel,
    ]),
  );

  writeCsv(
    "person-week-ledger.csv",
    [
      "userName",
      "jobKind",
      "week",
      "occupiedWeekdays",
      "assignedCount",
      "assignedTasks",
      "products",
      "loggedHours",
      "capHours",
      "varianceHours",
      "unallocatedHours",
      "overCap",
      "parallel",
    ],
    ledger.personWeeks.map((w) => [
      w.userName,
      w.jobKind,
      w.week,
      w.occupiedWeekdays,
      w.assigned.length,
      w.assigned.map((t) => t.name).join("|"),
      [...new Set(w.assigned.map((t) => t.productName).filter(Boolean))].join("|"),
      hours(w.loggedSeconds),
      hours(w.capSeconds),
      hours(w.varianceSeconds),
      hours(w.unallocatedSeconds),
      w.overCap,
      w.parallel,
    ]),
  );

  writeCsv(
    "issues.csv",
    ["severity", "kind", "entityType", "entityName", "userName", "date", "weekdaySpan", "loggedHours", "detail"],
    ledger.issues.map((i) => [
      i.severity,
      i.kind,
      i.entityType,
      i.entityName,
      i.userName ?? "",
      i.date ?? "",
      i.weekdaySpan ?? "",
      i.loggedSeconds == null ? "" : hours(i.loggedSeconds),
      i.detail,
    ]),
  );

  const summary = summarizeHoursLedger(ledger);
  writeFileSync(path.join(OUT_DIR, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  return summary;
}

async function main() {
  const [tasks, entries, modules, users] = await Promise.all([
    prisma.task.findMany({
      select: {
        id: true,
        name: true,
        parentId: true,
        archived: true,
        startDate: true,
        dueDate: true,
        completedAt: true,
        timeEstimate: true,
        moduleId: true,
        status: { select: { name: true, type: true } },
        list: {
          select: {
            id: true,
            name: true,
            kind: true,
            folder: { select: { id: true, name: true } },
            space: { select: { id: true, name: true } },
          },
        },
        assignees: { select: { user: { select: { id: true, name: true, jobKind: true } } } },
      },
    }),
    prisma.timeEntry.findMany({
      select: {
        taskId: true,
        userId: true,
        workDate: true,
        duration: true,
        startedAt: true,
        endedAt: true,
      },
    }),
    prisma.featureModule.findMany({
      select: { id: true, parentId: true, name: true },
    }),
    prisma.user.findMany({
      select: { id: true, name: true, jobKind: true },
    }),
  ]);

  const ledger = buildHoursLedger({
    tasks: tasks.map((t) => ({
      id: t.id,
      name: t.name,
      parentId: t.parentId,
      archived: t.archived,
      startDate: t.startDate,
      dueDate: t.dueDate,
      completedAt: t.completedAt,
      timeEstimate: t.timeEstimate,
      moduleId: t.moduleId,
      statusName: t.status.name,
      statusType: t.status.type,
      listId: t.list.id,
      listName: t.list.name,
      listKind: t.list.kind,
      folderId: t.list.folder?.id ?? null,
      folderName: t.list.folder?.name ?? null,
      spaceId: t.list.space.id,
      spaceName: t.list.space.name,
      assignees: t.assignees.map((a) => a.user),
    })),
    entries,
    modules,
    users,
  });

  const summary = writeLedgers(ledger);
  console.log("模式: READ-ONLY，未写入 Task / TimeEntry");
  console.log(`输出: ${OUT_DIR}`);
  console.log(
    `任务 ${summary.taskCount}（工时叶子 ${summary.effortLeafCount}），人日 ${summary.personDayCount}，人周 ${summary.personWeekCount}，异常 ${summary.issueCount}`,
  );
  console.log(`已填 ${summary.loggedHours}h，人日未分摊产能 ${summary.unallocatedDayHours}h`);
  console.log("异常计数:");
  for (const [kind, n] of Object.entries(summary.issues)) {
    if (n) console.log(`  ${kind}=${n}`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
