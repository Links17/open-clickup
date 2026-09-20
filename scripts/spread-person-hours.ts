/**
 * Spread one person's 实填工时 across weekdays. Feishu is read-only.
 *
 *   pnpm hours:spread-person -- --user 陈文浩
 *   pnpm hours:spread-person -- --user 陈文浩 --apply
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { isEffortListKind } from "../lib/list-kind";
import { LIFECYCLE_V2_BASE } from "./lib/import-lifecycle-product";
import { toYmd } from "../lib/hours-ledger";
import { hoursToEstimateMinutes, hoursToSeconds, spreadSecondsAcrossWeekdays } from "../lib/hours-spread";
import { parseWorkDate } from "../lib/time";

const APPLY = process.argv.includes("--apply");
const userName = argValue("--user") ?? "陈文浩";
const tableId = argValue("--table-id") ?? "tbl2RRB9BbIHPW4b";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const OUT_DIR = path.join(process.cwd(), "tmp", "hours-ledger");

type Row = Record<string, unknown> & { _id: string };

function argValue(flag: string): string | null {
  const i = process.argv.indexOf(flag);
  if (i < 0) return null;
  const next = process.argv[i + 1];
  return next && !next.startsWith("--") ? next : null;
}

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
  if (Array.isArray(v)) return text(v[0]);
  return text(v);
}

function parentId(v: unknown): string | null {
  if (!Array.isArray(v) || !v[0] || typeof v[0] !== "object") return null;
  const id = (v[0] as { id?: string }).id;
  return id || null;
}

function people(v: unknown): { id: string; name: string }[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => {
      if (!x || typeof x !== "object") return null;
      const o = x as { id?: string; name?: string };
      if (!o.name) return null;
      return { id: o.id ?? "", name: o.name.trim() };
    })
    .filter((x): x is { id: string; name: string } => Boolean(x));
}

function hours(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function loadFeishuRows(): Row[] {
  const d = lark([
    "base",
    "+record-list",
    "--base-token",
    LIFECYCLE_V2_BASE,
    "--table-id",
    tableId,
    "--as",
    "user",
    "--format",
    "json",
    "--limit",
    "200",
    ...[
      "事项",
      "父记录",
      "任务执行人",
      "进展",
      "开始日期",
      "预计完成日期",
      "实际完成时间",
      "评审预估(h)",
      "实填工时(h)",
      "任务阶段",
    ].flatMap((f) => ["--field-id", f]),
  ]);
  const data = d.data as { fields: string[]; record_id_list: string[]; data: unknown[][]; has_more?: boolean };
  if (data.has_more) throw new Error(`${tableId} 超过 200 条，需要分页`);
  return data.record_id_list.map((id, i) => {
    const row = Object.fromEntries(data.fields.map((name, j) => [name, data.data[i][j]])) as Row;
    row._id = id;
    return row;
  });
}

function csvEscape(value: unknown): string {
  if (value == null) return "";
  const str = String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replaceAll("\"", "\"\"")}"`;
  return str;
}

function writeCsv(file: string, headers: string[], rows: Array<Array<unknown>>) {
  mkdirSync(OUT_DIR, { recursive: true });
  const lines = [headers.map(csvEscape).join(",")];
  for (const row of rows) lines.push(row.map(csvEscape).join(","));
  writeFileSync(path.join(OUT_DIR, file), `${lines.join("\n")}\n`, "utf8");
}

function fmtHours(seconds: number): string {
  return (seconds / 3600).toFixed(1);
}

async function main() {
  const user = await prisma.user.findFirst({ where: { name: userName } });
  if (!user) throw new Error(`找不到用户 ${userName}`);

  const tasks = await prisma.task.findMany({
    where: { assignees: { some: { userId: user.id } } },
    select: {
      id: true,
      name: true,
      parentId: true,
      archived: true,
      startDate: true,
      dueDate: true,
      completedAt: true,
      timeEstimate: true,
      status: { select: { name: true } },
      list: { select: { name: true, kind: true, space: { select: { name: true } } } },
      timeEntries: {
        where: { userId: user.id },
        select: { duration: true, workDate: true },
      },
    },
  });
  const childIds = new Set(tasks.map((t) => t.parentId).filter((id): id is string => Boolean(id)));

  const feishuRows = loadFeishuRows();
  const parentRecordIds = new Set(feishuRows.map((r) => parentId(r["父记录"])).filter((id): id is string => Boolean(id)));
  const feishuLeaves = feishuRows.filter((row) => {
    if (parentRecordIds.has(row._id)) return false;
    if (firstSelect(row["进展"]) === "已取消") return false;
    if (!people(row["任务执行人"]).some((p) => p.name === userName)) return false;
    const season = firstSelect(row["任务阶段"]);
    return season === "研发过程" || season === "产品测试和交付";
  });
  const feishuByName = new Map<string, Row[]>();
  for (const row of feishuLeaves) {
    const name = text(row["事项"]).replace(/\s+/g, " ").trim();
    if (!name) continue;
    const list = feishuByName.get(name) ?? [];
    list.push(row);
    feishuByName.set(name, list);
  }

  type Daily = {
    taskId: string;
    name: string;
    date: string;
    seconds: number;
    spaceName: string;
  };
  type EstimatePatch = { taskId: string; name: string; from: number | null; to: number };
  const dailies: Daily[] = [];
  const estimatePatches: EstimatePatch[] = [];
  const skipped: string[] = [];
  const unmatchedFeishu: string[] = [];
  const usedFeishu = new Set<string>();

  const eligible = tasks.filter((task) => {
    if (task.archived) return false;
    if (childIds.has(task.id)) return false;
    if (task.status.name === "已取消") return false;
    if (!isEffortListKind(task.list.kind)) return false;
    return true;
  });

  for (const task of eligible) {
    const candidates = feishuByName.get(task.name) ?? [];
    const taskStart = toYmd(task.startDate);
    const feishu =
      candidates.find((row) => toYmd(text(row["开始日期"]) || null) === taskStart) ??
      candidates[0] ??
      null;
    if (feishu) usedFeishu.add(feishu._id);

    const feishuEstimate = feishu ? hours(feishu["评审预估(h)"]) : null;
    const nextEstimate = hoursToEstimateMinutes(feishuEstimate);
    if (nextEstimate != null && nextEstimate !== task.timeEstimate) {
      estimatePatches.push({ taskId: task.id, name: task.name, from: task.timeEstimate, to: nextEstimate });
    }

    const feishuActual = feishu ? hours(feishu["实填工时(h)"]) : null;
    if (feishuActual == null || feishuActual <= 0) {
      skipped.push(feishu ? `${task.name}: 飞书无实填` : `${task.name}: 未匹配飞书`);
      continue;
    }
    const actualSeconds = hoursToSeconds(feishuActual);

    const start =
      toYmd(task.startDate) ?? (feishu ? toYmd(text(feishu["开始日期"]) || null) : null);
    const end =
      toYmd(task.completedAt) ??
      toYmd(task.dueDate) ??
      (feishu ? toYmd(text(feishu["实际完成时间"]) || null) ?? toYmd(text(feishu["预计完成日期"]) || null) : null);
    if (!start || !end) {
      skipped.push(`${task.name}: 缺日期`);
      continue;
    }
    const days = spreadSecondsAcrossWeekdays(start, end, actualSeconds);
    if (!days.length) {
      skipped.push(`${task.name}: 窗口内无工作日`);
      continue;
    }
    for (const day of days) {
      dailies.push({
        taskId: task.id,
        name: task.name,
        date: day.date,
        seconds: day.seconds,
        spaceName: task.list.space.name,
      });
    }
  }

  for (const row of feishuLeaves) {
    if (!usedFeishu.has(row._id)) unmatchedFeishu.push(text(row["事项"]));
  }

  const byDate = new Map<string, number>();
  for (const day of dailies) {
    byDate.set(day.date, (byDate.get(day.date) ?? 0) + day.seconds);
  }
  const overlaps = [...byDate.entries()]
    .filter(([, seconds]) => seconds > 8 * 3600)
    .sort((a, b) => a[0].localeCompare(b[0]));

  const slug = userName.replaceAll(/\s+/g, "-");
  writeCsv(
    `${slug}-daily.csv`,
    ["userName", "date", "taskId", "name", "spaceName", "hours"],
    dailies
      .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, "zh"))
      .map((d) => [userName, d.date, d.taskId, d.name, d.spaceName, fmtHours(d.seconds)]),
  );
  writeCsv(
    `${slug}-estimate-diff.csv`,
    ["taskId", "name", "fromHours", "toHours"],
    estimatePatches.map((p) => [
      p.taskId,
      p.name,
      p.from == null ? "" : (p.from / 60).toFixed(1),
      (p.to / 60).toFixed(1),
    ]),
  );
  writeCsv(
    `${slug}-overlap-days.csv`,
    ["date", "hours"],
    overlaps.map(([date, seconds]) => [date, fmtHours(seconds)]),
  );

  const totalSuggested = dailies.reduce((sum, d) => sum + d.seconds, 0);
  console.log(`用户: ${userName}`);
  console.log(`飞书: 只读 ${tableId}，未写入`);
  console.log(`模式: ${APPLY ? "APPLY 写 CSG-PM" : "DRY-RUN"}`);
  console.log(`建议按日 ${dailies.length} 条 / ${fmtHours(totalSuggested)}h`);
  console.log(`预估对齐 ${estimatePatches.length} 条`);
  console.log(`叠日 ${overlaps.length} 天: ${overlaps.map(([d, s]) => `${d}=${fmtHours(s)}h`).join(", ") || "无"}`);
  if (skipped.length) console.log(`跳过: ${skipped.join(" | ")}`);
  if (unmatchedFeishu.length) console.log(`飞书未匹配 CSG-PM: ${unmatchedFeishu.join(" | ")}`);
  console.log(`输出: ${OUT_DIR}/${slug}-daily.csv`);

  if (!APPLY) {
    console.log("未写入 CSG-PM。确认后加 --apply。");
    return;
  }

  const eligibleIds = eligible.map((t) => t.id);
  await prisma.$transaction(async (tx) => {
    for (const patch of estimatePatches) {
      await tx.task.update({ where: { id: patch.taskId }, data: { timeEstimate: patch.to } });
    }
    if (eligibleIds.length) {
      await tx.timeEntry.deleteMany({ where: { userId: user.id, taskId: { in: eligibleIds } } });
    }
    for (const day of dailies) {
      const workDate = parseWorkDate(day.date);
      const startedAt = new Date(workDate);
      startedAt.setUTCHours(4, 0, 0, 0);
      const endedAt = new Date(startedAt.getTime() + day.seconds * 1000);
      await tx.timeEntry.create({
        data: {
          taskId: day.taskId,
          userId: user.id,
          workDate,
          duration: day.seconds,
          startedAt,
          endedAt,
          description: "spread from 实填工时(h)",
        },
      });
    }
  });
  console.log(
    `已写入预估 ${estimatePatches.length} 条，按日 TimeEntry ${dailies.length} 条，并清掉他在未匹配/无实填任务上的旧条目。`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
