/**
 * Sync HMI v2.2 / v2.3 from Feishu (read-only) onto CSG-PM:
 * 进展、评审预估、实填、开始/截止/完成、是否延期.
 *
 *   pnpm exec tsx scripts/sync-hmi-22-23.ts
 *   pnpm exec tsx scripts/sync-hmi-22-23.ts --apply
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { computeDelayed } from "../lib/overview-stats";
import { kindFromListName, mapImportedStatus, statusesForKind } from "../lib/list-kind";
import { hoursToEstimateMinutes, hoursToSeconds, spreadSecondsAcrossWeekdays } from "../lib/hours-spread";
import { taskWindow, toYmd } from "../lib/hours-ledger";
import { parseWorkDate } from "../lib/time";
import { LIFECYCLE_V2_BASE } from "./lib/import-lifecycle-product";

const APPLY = process.argv.includes("--apply");
const TABLE_ID = "tbl2RRB9BbIHPW4b";
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

type Row = Record<string, unknown> & { _id: string };

function lark(args: string[]) {
  const out = execFileSync("lark-cli", args, { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  return JSON.parse(out.slice(out.indexOf("{")));
}

function text(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return v.map(text).filter(Boolean).join(" ");
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return text(o.text ?? o.name ?? o.id ?? "");
  }
  return String(v).trim();
}

function firstSelect(v: unknown): string {
  return Array.isArray(v) ? text(v[0]) : text(v);
}

function parentId(v: unknown): string | null {
  if (!Array.isArray(v) || !v[0] || typeof v[0] !== "object") return null;
  return (v[0] as { id?: string }).id || null;
}

function people(v: unknown): { name: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => (x && typeof x === "object" ? String((x as { name?: string }).name ?? "").trim() : ""))
    .filter(Boolean)
    .map((name) => ({ name }));
}

function hours(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function asDate(v: unknown): Date | null {
  if (!v || typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isTargetVersion(name: string): boolean {
  return /^v2\.2(\s|$)/.test(name) || /^v2\.3(\s|$)/.test(name);
}

function loadFeishu(): Row[] {
  const fields = [
    "事项",
    "父记录",
    "任务执行人",
    "进展",
    "开始日期",
    "预计完成日期",
    "实际完成时间",
    "评审预估(h)",
    "实填工时(h)",
    "是否延期",
    "任务阶段",
  ];
  const d = lark([
    "base",
    "+record-list",
    "--base-token",
    LIFECYCLE_V2_BASE,
    "--table-id",
    TABLE_ID,
    "--as",
    "user",
    "--format",
    "json",
    "--limit",
    "200",
    ...fields.flatMap((f) => ["--field-id", f]),
  ]);
  const data = d.data as { fields: string[]; record_id_list: string[]; data: unknown[][] };
  return data.record_id_list.map((id, i) => {
    const row = Object.fromEntries(data.fields.map((name, j) => [name, data.data[i][j]])) as Row;
    row._id = id;
    return row;
  });
}

function versionName(row: Row, byId: Map<string, Row>): string | null {
  let cur: string | null = row._id;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const name = text(byId.get(cur)?.["事项"]);
    if (isTargetVersion(name)) return name;
    cur = parentId(byId.get(cur)?.["父记录"]);
  }
  return null;
}

async function main() {
  const rows = loadFeishu();
  const byId = new Map(rows.map((r) => [r._id, r]));
  const parentIds = new Set(rows.map((r) => parentId(r["父记录"])).filter((id): id is string => Boolean(id)));
  const leaves = rows.filter((r) => {
    if (parentIds.has(r._id)) return false;
    if (!versionName(r, byId)) return false;
    if (/^Season\s/.test(text(r["事项"]))) return false;
    return people(r["任务执行人"]).length > 0;
  });

  const space = await prisma.space.findFirst({
    where: { name: { contains: "HMI" } },
    include: {
      folders: {
        where: { OR: [{ name: { startsWith: "v2.2 " } }, { name: { startsWith: "v2.3 " } }] },
        include: { lists: { include: { statuses: true } } },
      },
    },
  });
  if (!space) throw new Error("找不到 HMI space");

  const folders = space.folders.filter((f) => isTargetVersion(f.name) && !/^v2\.3\.1/.test(f.name));
  const tasks = await prisma.task.findMany({
    where: { list: { folderId: { in: folders.map((f) => f.id) } } },
    include: {
      status: true,
      list: { include: { folder: true, statuses: true } },
      assignees: { include: { user: true } },
      timeEntries: true,
      customFieldValues: { include: { field: true } },
    },
  });
  const byRecordId = new Map<string, (typeof tasks)[number]>();
  const byFolderName = new Map<string, (typeof tasks)[number]>();
  for (const task of tasks) {
    const rec = task.customFieldValues.find((v) => v.field.name === "base_record_id");
    const recordId = typeof rec?.value === "string" ? rec.value : null;
    if (recordId) byRecordId.set(recordId, task);
    const key = `${task.list.folder?.name ?? ""}::${task.name}`;
    byFolderName.set(key, task);
  }

  type Daily = { taskId: string; userId: string; date: string; seconds: number };
  const dailies: Daily[] = [];
  const updates: string[] = [];
  const created: string[] = [];
  const unmatched: string[] = [];

  for (const row of leaves) {
    const version = versionName(row, byId)!;
    const name = text(row["事项"]).replace(/\s+/g, " ").trim();
    const folder = folders.find((f) => f.name === version) ?? folders.find((f) => f.name.startsWith(version.split(" ")[0]));
    if (!folder) {
      unmatched.push(`${version} / ${name}: 无对应文件夹`);
      continue;
    }
    const list = folder.lists.find((l) => l.name === "研发过程") ?? folder.lists[0];
    if (!list) {
      unmatched.push(`${version} / ${name}: 无列表`);
      continue;
    }
    let task = byRecordId.get(row._id) ?? byFolderName.get(`${folder.name}::${name}`);
    const kind = kindFromListName(list.name);
    const rawStatus = firstSelect(row["进展"]) || "规划中";
    const statusName = mapImportedStatus(kind, rawStatus);
    const status = list.statuses.find((s) => s.name === statusName) ?? list.statuses.find((s) => s.name === "规划中");
    if (!status) {
      unmatched.push(`${name}: 缺状态 ${statusName}`);
      continue;
    }
    const statusType = statusesForKind(kind).find((s) => s.name === statusName)?.type ?? status.type;
    const start = asDate(row["开始日期"]);
    const due = asDate(row["预计完成日期"]);
    const completedAt = asDate(row["实际完成时间"]);
    const estimate = hoursToEstimateMinutes(hours(row["评审预估(h)"]));
    const actualH = hours(row["实填工时(h)"]);
    const assignees = people(row["任务执行人"]);
    const delayed = computeDelayed({
      dueDate: due,
      statusName,
      statusType,
      completedAt,
      hasAssignee: assignees.length > 0,
    });

    if (!task) {
      if (!APPLY) {
        created.push(`${version} / ${name} 将新建 ${statusName} 预估${estimate == null ? "—" : estimate / 60}h 实填${actualH ?? 0}h`);
        continue;
      }
      const last = await prisma.task.findFirst({ where: { listId: list.id }, orderBy: { position: "desc" } });
      task = await prisma.task.create({
        data: {
          listId: list.id,
          statusId: status.id,
          name,
          startDate: start,
          dueDate: due,
          completedAt,
          delayed,
          timeEstimate: estimate,
          position: (last?.position ?? 0) + 1000,
        },
        include: {
          status: true,
          list: { include: { folder: true, statuses: true } },
          assignees: { include: { user: true } },
          timeEntries: true,
          customFieldValues: { include: { field: true } },
        },
      });
      created.push(`${version} / ${name}`);
    }

    const user = await prisma.user.findFirst({ where: { name: assignees[0]?.name } });
    const windowStart = toYmd(start) ?? taskWindow(task).start;
    const windowEnd = toYmd(completedAt) ?? toYmd(due) ?? taskWindow(task).end;
    const actualSeconds = hoursToSeconds(actualH);
    if (user && actualSeconds > 0 && windowStart && windowEnd) {
      for (const day of spreadSecondsAcrossWeekdays(windowStart, windowEnd, actualSeconds)) {
        dailies.push({ taskId: task.id, userId: user.id, date: day.date, seconds: day.seconds });
      }
    }

    updates.push(
      `${version} / ${name}: ${task.status.name}→${statusName} 预估${
        task.timeEstimate == null ? "—" : task.timeEstimate / 60
      }→${estimate == null ? "—" : estimate / 60}h 实填${
        task.timeEntries.reduce((s, e) => s + e.duration, 0) / 3600
      }→${actualH ?? 0}h 完成${toYmd(task.completedAt) ?? "—"}→${toYmd(completedAt) ?? "—"} 延期${task.delayed}→${delayed}`,
    );

    if (!APPLY) continue;

    await prisma.task.update({
      where: { id: task.id },
      data: {
        statusId: status.id,
        startDate: start,
        dueDate: due,
        completedAt,
        delayed,
        timeEstimate: estimate,
      },
    });
    if (user) {
      await prisma.taskAssignee.deleteMany({ where: { taskId: task.id } });
      await prisma.taskAssignee.create({ data: { taskId: task.id, userId: user.id } });
    }
  }

  console.log(`飞书: 只读 ${TABLE_ID}，未写入`);
  console.log(`模式: ${APPLY ? "APPLY 写 CSG-PM" : "DRY-RUN"}`);
  console.log(`叶子 ${leaves.length}，更新 ${updates.length}，新建 ${created.length}`);
  for (const line of updates) console.log(`- ${line}`);
  if (created.length) console.log(`新建: ${created.join(" | ")}`);
  if (unmatched.length) console.log(`未匹配: ${unmatched.join(" | ")}`);
  console.log(`按日实填 ${dailies.length} 条 / ${(dailies.reduce((s, d) => s + d.seconds, 0) / 3600).toFixed(1)}h`);

  if (!APPLY) {
    console.log("未写入。确认后加 --apply。");
    return;
  }

  const taskIds = [...new Set(dailies.map((d) => d.taskId))];
  const syncedIds = tasks
    .filter((t) => leaves.some((r) => (byRecordId.get(r._id) ?? byFolderName.get(`${t.list.folder?.name}::${text(r["事项"])}`))?.id === t.id))
    .map((t) => t.id);
  const clearIds = [...new Set([...taskIds, ...leaves.map((r) => (byRecordId.get(r._id) ?? byFolderName.get(`${versionName(r, byId)}::${text(r["事项"]).replace(/\s+/g, " ").trim()}`))?.id).filter((id): id is string => Boolean(id))])];

  await prisma.$transaction(async (tx) => {
    if (clearIds.length) await tx.timeEntry.deleteMany({ where: { taskId: { in: clearIds } } });
    for (const day of dailies) {
      const workDate = parseWorkDate(day.date);
      const startedAt = new Date(workDate);
      startedAt.setUTCHours(4, 0, 0, 0);
      await tx.timeEntry.create({
        data: {
          taskId: day.taskId,
          userId: day.userId,
          workDate,
          duration: day.seconds,
          startedAt,
          endedAt: new Date(startedAt.getTime() + day.seconds * 1000),
          description: "sync HMI v2.2/v2.3 实填工时(h)",
        },
      });
    }
  });
  console.log(`已写入任务字段，并重铺 TimeEntry ${dailies.length} 条。`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
