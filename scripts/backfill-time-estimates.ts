/**
 * Backfill Task.timeEstimate from weekday windows + difficulty.
 * Default dry-run. --apply writes only timeEstimate.
 * --seed-job-kind writes User.jobKind (no task columns).
 *
 *   pnpm hours:backfill-estimates
 *   pnpm hours:backfill-estimates -- --seed-job-kind
 *   pnpm hours:backfill-estimates -- --apply
 */
import "dotenv/config";
import { PrismaClient, type JobKind } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  WEEK_BUDGET_MINUTES,
  computeTimeEstimates,
  formatEstimateHours,
  type EstimateInputTask,
} from "../lib/estimate-backfill";
import { desiredJobKind } from "../lib/job-kind";
import { EFFORT_LIST_KINDS } from "../lib/list-kind";

const APPLY = process.argv.includes("--apply");
const SEED_JOB_KIND = process.argv.includes("--seed-job-kind");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

type LoadedTask = {
  id: string;
  name: string;
  parentId: string | null;
  startDate: Date | null;
  dueDate: Date | null;
  completedAt: Date | null;
  archived: boolean;
  status: { name: string };
  list: { name: string; kind: string; folder: { name: string } | null };
  assignees: Array<{ user: { id: string; name: string; jobKind: JobKind | null } }>;
};

function ancestorNames(
  parentId: string | null,
  byId: Map<string, { parentId: string | null; name: string }>,
): string[] {
  const names: string[] = [];
  let cur = parentId;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const node = byId.get(cur);
    if (!node) break;
    names.push(node.name);
    cur = node.parentId;
  }
  return names;
}

function toInput(tasks: LoadedTask[]): EstimateInputTask[] {
  const byId = new Map(tasks.map((t) => [t.id, { parentId: t.parentId, name: t.name }]));
  const parents = new Set(tasks.map((t) => t.parentId).filter((id): id is string => Boolean(id)));
  return tasks.map((t) => ({
    id: t.id,
    name: t.name,
    startDate: t.startDate,
    dueDate: t.dueDate,
    completedAt: t.completedAt,
    archived: t.archived,
    hasChildren: parents.has(t.id),
    listKind: t.list.kind,
    statusName: t.status.name,
    parentNames: ancestorNames(t.parentId, byId),
    folderName: t.list.folder?.name ?? null,
    listName: t.list.name,
    assignees: t.assignees.map((a) => ({
      id: a.user.id,
      name: a.user.name,
      jobKind: a.user.jobKind,
    })),
  }));
}

function printWeeks(weeks: ReturnType<typeof computeTimeEstimates>["weeks"]) {
  const byUser = new Map<string, typeof weeks>();
  for (const week of weeks) {
    const list = byUser.get(week.userName) ?? [];
    list.push(week);
    byUser.set(week.userName, list);
  }
  for (const [name, list] of [...byUser.entries()].sort((a, b) => a[0].localeCompare(b[0], "zh"))) {
    const bad = list.filter((w) => w.minutes !== WEEK_BUDGET_MINUTES);
    console.log(
      `  ${name}: ${list.length} 周, 每周 ${list.map((w) => formatEstimateHours(w.minutes)).join("/")}h` +
        (bad.length ? `  !! 非40h: ${bad.map((w) => `${w.week}=${formatEstimateHours(w.minutes)}`).join(",")}` : ""),
    );
    const opsWeeks = list.filter((w) => w.opsMinutes > 0);
    if (opsWeeks.length) {
      for (const w of opsWeeks) {
        console.log(
          `    ${w.week} 日常运维 ${formatEstimateHours(w.opsMinutes)}h / 其他 ${formatEstimateHours(w.otherMinutes)}h`,
        );
      }
    }
  }
}

async function seedJobKinds(effortUserIds: Set<string>) {
  const users = await prisma.user.findMany({ select: { id: true, name: true, jobKind: true } });
  const planned = users
    .map((u) => ({
      id: u.id,
      name: u.name,
      from: u.jobKind,
      to: desiredJobKind(u.name, effortUserIds.has(u.id)),
    }))
    .filter((u) => u.to && u.to !== u.from);

  console.log(`人员标注: ${planned.length} 人待写 jobKind`);
  for (const u of planned) {
    console.log(`  ${u.name}: ${u.from ?? "null"} → ${u.to}`);
  }
  if (!SEED_JOB_KIND || !planned.length) return planned.length;
  for (const u of planned) {
    await prisma.user.update({ where: { id: u.id }, data: { jobKind: u.to! } });
  }
  return planned.length;
}

async function main() {
  const tasks = (await prisma.task.findMany({
    where: { list: { kind: { in: [...EFFORT_LIST_KINDS] } } },
    select: {
      id: true,
      name: true,
      parentId: true,
      startDate: true,
      dueDate: true,
      completedAt: true,
      archived: true,
      status: { select: { name: true } },
      list: { select: { name: true, kind: true, folder: { select: { name: true } } } },
      assignees: { select: { user: { select: { id: true, name: true, jobKind: true } } } },
    },
  })) as LoadedTask[];

  const effortUserIds = new Set(tasks.flatMap((t) => t.assignees.map((a) => a.user.id)));
  await seedJobKinds(effortUserIds);

  const users = await prisma.user.findMany({ select: { id: true, name: true, jobKind: true } });
  const jobKindById = new Map(users.map((u) => [u.id, u.jobKind]));
  for (const task of tasks) {
    for (const a of task.assignees) {
      a.user.jobKind = jobKindById.get(a.user.id) ?? a.user.jobKind;
    }
  }

  const result = computeTimeEstimates(toInput(tasks));
  const nameById = new Map(tasks.map((t) => [t.id, t.name]));
  const prevById = new Map(
    (
      await prisma.task.findMany({
        where: { id: { in: result.updates.map((u) => u.id) } },
        select: { id: true, timeEstimate: true },
      })
    ).map((t) => [t.id, t.timeEstimate]),
  );

  const changed = result.updates.filter((u) => prevById.get(u.id) !== u.timeEstimate);
  const skipCounts = new Map<string, number>();
  for (const s of result.skipped) skipCounts.set(s.reason, (skipCounts.get(s.reason) ?? 0) + 1);

  console.log(`模式: ${APPLY ? "APPLY 只写 timeEstimate" : "DRY-RUN"}`);
  console.log(`预估: ${result.updates.length} 条可写, ${changed.length} 条会变, 跳过 ${result.skipped.length}`);
  console.log(
    `跳过原因: ${[...skipCounts.entries()].map(([k, n]) => `${k}=${n}`).join(", ") || "无"}`,
  );
  console.log("人周:");
  printWeeks(result.weeks);

  const top = [...result.updates].sort((a, b) => b.timeEstimate - a.timeEstimate).slice(0, 15);
  console.log("预估最高 15 条:");
  for (const u of top) {
    const prev = prevById.get(u.id);
    console.log(
      `  ${formatEstimateHours(u.timeEstimate)}h ← ${prev == null ? "空" : formatEstimateHours(prev) + "h"}  ${nameById.get(u.id)}`,
    );
  }

  if (!APPLY) {
    console.log("未写入 timeEstimate。确认后加 --apply。");
    return;
  }

  let written = 0;
  for (const u of changed) {
    await prisma.task.update({ where: { id: u.id }, data: { timeEstimate: u.timeEstimate } });
    written += 1;
  }
  console.log(`已更新 timeEstimate ${written} 条。`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
