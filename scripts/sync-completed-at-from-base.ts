/**
 * Sync Base `实际完成时间` onto DEV/TEST task.completedAt.
 * Does not invent dates when Base is empty. Dry-run by default.
 *
 *   pnpm hours:sync-completed
 *   pnpm hours:sync-completed -- --apply
 *   pnpm hours:sync-completed -- --apply --only 机械臂训练平台
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { computeDelayed } from "../lib/overview-stats";
import { LIFECYCLE_V2_BASE } from "./lib/import-lifecycle-product";

const APPLY = process.argv.includes("--apply");

const PRODUCTS: { tableId: string; spaceName: string }[] = [
  { tableId: "tblN4TpEXAEPj1hh", spaceName: "Helium" },
  { tableId: "tblP1ODr7fMWcTY3", spaceName: "SenseCAP PaaS" },
  { tableId: "tbl2RRB9BbIHPW4b", spaceName: "SenseCraft HMI" },
  { tableId: "tblLEiBrxYgGZ2iA", spaceName: "机械臂训练平台" },
  { tableId: "tblaJsPiyqiA93j8", spaceName: "MeshMSG" },
  { tableId: "tblZArwqkOtRwgmS", spaceName: "SenseCraft AI" },
  { tableId: "tblGqIsmANtWTc3B", spaceName: "SenseCraft Voice" },
  { tableId: "tblW9QhfadwbkFll", spaceName: "柴火创客" },
  { tableId: "tblfqVUmShuWIxfw", spaceName: "reCamera" },
  { tableId: "tbljHuw6qwxZOCmA", spaceName: "设备管理平台" },
  { tableId: "tbl0Ssp0LBZiYry3", spaceName: "用户中心" },
  { tableId: "tblIJYmURkYPMieI", spaceName: "支付中心" },
  { tableId: "tbl5UvBe13NXScaM", spaceName: "计量中心" },
  { tableId: "tblBMbNtCVfDp6Fb", spaceName: "reComputer AI Lab" },
  { tableId: "tblqtHFJi8qBehMq", spaceName: "reGoggles" },
  { tableId: "tblzar7fREwk3Qmv", spaceName: "运维" },
  { tableId: "tbl8dUEqLOCAJMX5", spaceName: "Vibe Coding" },
];

function parseOnly(): Set<string> | null {
  const i = process.argv.indexOf("--only");
  if (i < 0) return null;
  return new Set(
    process.argv
      .slice(i + 1)
      .filter((a) => !a.startsWith("--"))
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );
}

function lark(args: string[]) {
  const out = execFileSync("lark-cli", args, { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  return JSON.parse(out.slice(out.indexOf("{")));
}

function asDate(v: unknown): Date | null {
  if (!v || typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function sameInstant(a: Date | null, b: Date | null) {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.getTime() === b.getTime();
}

function loadCompletedAt(tableId: string): Map<string, Date> {
  const out = new Map<string, Date>();
  let offset = 0;
  const limit = 200;
  for (;;) {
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
      String(limit),
      "--offset",
      String(offset),
      "--field-id",
      "实际完成时间",
    ]);
    const data = d.data as {
      fields: string[];
      record_id_list: string[];
      data: unknown[][];
      has_more?: boolean;
    };
    const col = data.fields.indexOf("实际完成时间");
    if (col >= 0) {
      for (let i = 0; i < data.record_id_list.length; i++) {
        const completed = asDate(data.data[i][col]);
        if (completed) out.set(data.record_id_list[i], completed);
      }
    }
    if (!data.has_more || data.record_id_list.length === 0) break;
    offset += data.record_id_list.length;
  }
  return out;
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const only = parseOnly();
  const specs = PRODUCTS.filter((p) => {
    if (!only) return true;
    return only.has(p.spaceName.toLowerCase()) || only.has(p.tableId.toLowerCase());
  });
  if (!specs.length) throw new Error("没有匹配的项目表");

  const summary: Record<string, { updated: number; skippedEmpty: number; already: number }> = {};

  for (const spec of specs) {
    const space = await prisma.space.findFirst({ where: { name: spec.spaceName }, select: { id: true } });
    if (!space) {
      console.log(`skip missing space ${spec.spaceName}`);
      continue;
    }
    const fromBase = loadCompletedAt(spec.tableId);
    const tasks = await prisma.task.findMany({
      where: {
        list: { spaceId: space.id, kind: { in: ["DEV", "TEST"] } },
        archived: false,
        customFieldValues: { some: { field: { name: "base_record_id" } } },
      },
      select: {
        id: true,
        name: true,
        completedAt: true,
        dueDate: true,
        status: { select: { name: true, type: true } },
        assignees: { select: { userId: true } },
        customFieldValues: { where: { field: { name: "base_record_id" } }, select: { value: true } },
      },
    });

    let updated = 0;
    let skippedEmpty = 0;
    let already = 0;
    for (const task of tasks) {
      const recordId = task.customFieldValues[0]?.value;
      const baseId = typeof recordId === "string" ? recordId : null;
      if (!baseId) continue;
      const next = fromBase.get(baseId) ?? null;
      if (!next) {
        skippedEmpty += 1;
        continue;
      }
      if (sameInstant(task.completedAt, next)) {
        already += 1;
        continue;
      }
      const delayed = computeDelayed({
        dueDate: task.dueDate,
        statusName: task.status.name,
        statusType: task.status.type,
        completedAt: next,
        hasAssignee: task.assignees.length > 0,
      });
      console.log(
        `${APPLY ? "update" : "dry"} ${spec.spaceName} ${task.name} ${task.completedAt?.toISOString() ?? "null"} → ${next.toISOString()} delayed=${delayed}`,
      );
      if (APPLY) {
        await prisma.task.update({ where: { id: task.id }, data: { completedAt: next, delayed } });
      }
      updated += 1;
    }
    summary[spec.spaceName] = { updated, skippedEmpty, already };
  }

  console.log(JSON.stringify({ apply: APPLY, summary }, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
