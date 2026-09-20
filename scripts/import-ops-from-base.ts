/**
 * Import PA-CSG-Common_运维 from lifecycle v2 into CSG-PM.
 * Ops has no test/delivery list — only 研发过程 under each version folder.
 *
 *   pnpm exec tsx scripts/import-ops-from-base.ts
 */
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { PrismaClient, Priority, StatusType, ViewType } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { colorFromString } from "../lib/utils";
import { hydrateRichHtml } from "../lib/rich-html";
import { computeDelayed } from "../lib/overview-stats";
import { DEFAULT_MODULE_STATUSES } from "../lib/modules";
import { defaultGradeForName } from "../lib/product-grade";
import { DEV_LIST_NAME, DEV_STATUSES, LEGACY_PLANNING_LIST_NAME, PLANNING_LIST_NAME } from "../lib/list-kind";

const BASE = "TDpybV4P1al804sVYgNcrYDAnDh";
const TABLE = "tblzar7fREwk3Qmv";
const SPACE_NAME = "运维";
const PRODUCT_CODE = "PA-CSG-Common_运维";
const LIST_NAME = DEV_LIST_NAME;
const OWNER_NAMES = (process.env.FEISHU_OWNER_NAMES ?? "阙和荣")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const LIFECYCLE_STATUSES = DEV_STATUSES;

const PRIORITY: Record<string, Priority> = {
  S: Priority.URGENT,
  A: Priority.HIGH,
  B: Priority.NORMAL,
  C: Priority.LOW,
};

const FIELDS = [
  "事项",
  "父记录",
  "任务执行人",
  "进展",
  "迭代版本",
  "优先级",
  "开始日期",
  "预计完成日期",
  "实际完成时间",
  "预计上线时间",
  "评审预估(h)",
  "实填工时(h)",
  "事项目标",
  "验收标准",
  "风险备注",
  "相关功能模块",
  "任务阶段",
];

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
  if (Array.isArray(v)) return v.map(text).filter(Boolean).join(",");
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

/** 叶子常有实填但未填执行人；沿父记录（如日常运维）继承，避免丢掉工时。 */
function assigneesFor(row: Row, byId: Map<string, Row>): { id: string; name: string }[] {
  let cur: Row | undefined = row;
  for (let i = 0; i < 8 && cur; i++) {
    const list = people(cur["任务执行人"]);
    if (list.length) return list;
    const pid = parentId(cur["父记录"]);
    cur = pid ? byId.get(pid) : undefined;
  }
  return [];
}

function asDate(v: unknown): Date | null {
  if (!v || typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function hours(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function description(row: Row): string | null {
  const parts: string[] = [];
  const goal = text(row["事项目标"]);
  const ac = text(row["验收标准"]);
  const risk = text(row["风险备注"]);
  if (goal) parts.push(`<p><strong>事项目标</strong> ${hydrateRichHtml(escapeHtml(goal))}</p>`);
  if (ac) parts.push(`<p><strong>验收标准</strong> ${hydrateRichHtml(escapeHtml(ac))}</p>`);
  if (risk) parts.push(`<p><strong>风险备注</strong> ${hydrateRichHtml(escapeHtml(risk))}</p>`);
  return parts.length ? parts.join("") : null;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function isSeasonDir(title: string, n: number) {
  const names = ["", PLANNING_LIST_NAME, DEV_LIST_NAME, "产品测试和交付", "市场运营"];
  return (
    title.startsWith(`Season ${n}`) ||
    title === names[n] ||
    (n === 1 && title === LEGACY_PLANNING_LIST_NAME)
  );
}

function loadRows(): Row[] {
  const d = lark([
    "base",
    "+record-list",
    "--base-token",
    BASE,
    "--table-id",
    TABLE,
    "--as",
    "user",
    "--format",
    "json",
    "--limit",
    "200",
    ...FIELDS.flatMap((f) => ["--field-id", f]),
  ]);
  const data = d.data as { fields: string[]; record_id_list: string[]; data: unknown[][]; has_more?: boolean };
  if (data.has_more) throw new Error("运维表超过 200 条，需要分页");
  return data.record_id_list.map((id, i) => {
    const row = Object.fromEntries(data.fields.map((name, j) => [name, data.data[i][j]])) as Row;
    row._id = id;
    return row;
  });
}

async function ensureUser(workspaceId: string, name: string) {
  const existing = await prisma.user.findFirst({ where: { name } });
  if (existing) {
    await prisma.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId, userId: existing.id } },
      create: {
        workspaceId,
        userId: existing.id,
        role: OWNER_NAMES.includes(name) ? "OWNER" : "MEMBER",
      },
      update: OWNER_NAMES.includes(name) ? { role: "OWNER" } : {},
    });
    return existing;
  }
  const user = await prisma.user.create({
    data: {
      name,
      email: `${name}@feishu.local`,
      color: colorFromString(name),
    },
  });
  await prisma.workspaceMember.create({
    data: {
      workspaceId,
      userId: user.id,
      role: OWNER_NAMES.includes(name) ? "OWNER" : "MEMBER",
    },
  });
  return user;
}

async function main() {
  const rows = loadRows();
  const byId = new Map(rows.map((r) => [r._id, r]));
  const titleOf = (r: Row) => text(r["事项"]);

  const workspace = await prisma.workspace.findFirst({ orderBy: { createdAt: "asc" } });
  if (!workspace) throw new Error("No workspace");

  let folderStatus = await prisma.workspaceModuleStatus.findFirst({
    where: { workspaceId: workspace.id },
    orderBy: { position: "asc" },
  });
  if (!folderStatus) {
    await prisma.workspaceModuleStatus.createMany({
      data: DEFAULT_MODULE_STATUSES.map((s, i) => ({
        workspaceId: workspace.id,
        name: s.name,
        color: s.color,
        type: s.type as StatusType,
        position: i,
      })),
    });
    folderStatus = await prisma.workspaceModuleStatus.findFirstOrThrow({
      where: { workspaceId: workspace.id },
      orderBy: { position: "asc" },
    });
  }

  let product = await prisma.featureModule.findFirst({
    where: { workspaceId: workspace.id, parentId: null, productCode: PRODUCT_CODE },
  });
  if (!product) {
    const last = await prisma.featureModule.findFirst({
      where: { workspaceId: workspace.id, parentId: null },
      orderBy: { position: "desc" },
    });
    product = await prisma.featureModule.create({
      data: {
        workspaceId: workspace.id,
        name: SPACE_NAME,
        productCode: PRODUCT_CODE,
        grade: defaultGradeForName(SPACE_NAME),
        statusId: folderStatus.id,
        position: (last?.position ?? 0) + 1000,
      },
    });
  }

  let space = await prisma.space.findFirst({ where: { workspaceId: workspace.id, name: SPACE_NAME } });
  if (!space) {
    const last = await prisma.space.findFirst({
      where: { workspaceId: workspace.id },
      orderBy: { position: "desc" },
    });
    space = await prisma.space.create({
      data: {
        workspaceId: workspace.id,
        name: SPACE_NAME,
        color: "#64748b",
        position: (last?.position ?? 0) + 1000,
      },
    });
  }

  const versions = rows.filter((r) => {
    const parent = parentId(r["父记录"]);
    const p = parent ? byId.get(parent) : undefined;
    return Boolean(p && !parentId(p["父记录"]) && /^v\d/i.test(titleOf(r)));
  });

  type TaskPlan = { row: Row; versionId: string; parentRecordId: string | null; depth: number };
  const plans: TaskPlan[] = [];

  function underSeason2(row: Row): { versionId: string; depth: number } | null {
    let cur: Row | undefined = row;
    let depth = 0;
    while (cur) {
      const pid = parentId(cur["父记录"]);
      if (!pid) return null;
      const parent = byId.get(pid);
      if (!parent) return null;
      const pt = titleOf(parent);
      if (pt.includes("Season 3") || pt.includes("产品测试")) return null;
      if (pt.includes("Season 1") || pt.includes("Season 4") || pt.includes("市场运营") || pt.includes("产品规划")) {
        return null;
      }
      if (pt.includes("Season 2") || (pt === "研发过程" && versions.some((v) => v._id === parentId(parent["父记录"])))) {
        const versionId = parentId(parent["父记录"]);
        if (!versionId) return null;
        return { versionId, depth };
      }
      cur = parent;
      depth += 1;
      if (depth > 8) return null;
    }
    return null;
  }

  for (const row of rows) {
    const title = titleOf(row);
    if (!title) continue;
    if (isSeasonDir(title, 1) || isSeasonDir(title, 2) || isSeasonDir(title, 3) || isSeasonDir(title, 4)) continue;
    if (/^v\d/i.test(title) && versions.some((v) => v._id === row._id)) continue;
    if (title === SPACE_NAME && !parentId(row["父记录"])) continue;
    const loc = underSeason2(row);
    if (!loc) continue;
    const stage = firstSelect(row["任务阶段"]);
    if (stage && stage.includes("测试")) continue;
    const pid = parentId(row["父记录"]);
    const parentTitle = pid ? titleOf(byId.get(pid)!) : "";
    const parentIsSeason2 = parentTitle.includes("Season 2") || parentTitle === "研发过程";
    plans.push({
      row,
      versionId: loc.versionId,
      parentRecordId: parentIsSeason2 ? null : pid,
      depth: loc.depth,
    });
  }

  plans.sort((a, b) => a.depth - b.depth || titleOf(a.row).localeCompare(titleOf(b.row), "zh"));

  // Effort buckets (e.g. 日常运维): Base often stores a date-span 实填 on the
  // parent AND per-child 实填. Importing both double-counts logged time.
  // 评审预估 is never skipped — estimate and actual are independent tracks.
  const parentRecordIds = new Set(plans.map((p) => p.parentRecordId).filter((id): id is string => Boolean(id)));

  const listByVersion = new Map<string, { listId: string; statuses: Map<string, string>; fieldId: string }>();

  for (const [i, ver] of versions.entries()) {
    const name = titleOf(ver);
    let folder = await prisma.folder.findFirst({ where: { spaceId: space.id, name } });
    if (!folder) {
      folder = await prisma.folder.create({
        data: {
          spaceId: space.id,
          name,
          position: (i + 1) * 1000,
          statusId: folderStatus.id,
          targetLaunchAt: asDate(ver["预计上线时间"]),
        },
      });
    } else if (asDate(ver["预计上线时间"])) {
      await prisma.folder.update({
        where: { id: folder.id },
        data: { targetLaunchAt: asDate(ver["预计上线时间"]) },
      });
    }

    let list = await prisma.list.findFirst({ where: { folderId: folder.id, name: LIST_NAME } });
    if (!list) {
      list = await prisma.list.create({
        data: {
          spaceId: space.id,
          folderId: folder.id,
          name: LIST_NAME,
          kind: "DEV",
          color: "#5b9fff",
          position: 1000,
          statuses: { create: LIFECYCLE_STATUSES.map((s, j) => ({ ...s, position: j })) },
          views: {
            create: [
              { name: "List", type: ViewType.LIST, position: 0 },
              { name: "Board", type: ViewType.BOARD, position: 1 },
              { name: "Calendar", type: ViewType.CALENDAR, position: 2 },
              { name: "Gantt", type: ViewType.GANTT, position: 3 },
              { name: "Table", type: ViewType.TABLE, position: 4 },
            ],
          },
          customFields: { create: { name: "base_record_id", type: "TEXT", position: 0 } },
        },
      });
    }

    const statuses = await prisma.status.findMany({ where: { listId: list.id } });
    let field = await prisma.customField.findFirst({ where: { listId: list.id, name: "base_record_id" } });
    if (!field) {
      field = await prisma.customField.create({
        data: { listId: list.id, name: "base_record_id", type: "TEXT", position: 0 },
      });
    }
    listByVersion.set(ver._id, {
      listId: list.id,
      statuses: new Map(statuses.map((s) => [s.name, s.id])),
      fieldId: field.id,
    });
  }

  const taskIdByRecord = new Map<string, string>();
  let created = 0;
  let updated = 0;

  for (const plan of plans) {
    const ctx = listByVersion.get(plan.versionId);
    if (!ctx) continue;
    const row = plan.row;
    const title = titleOf(row);
    const statusName = firstSelect(row["进展"]) || "待开始";
    const statusId = ctx.statuses.get(statusName) ?? ctx.statuses.get("待开始");
    if (!statusId) throw new Error(`Missing status ${statusName} on list ${ctx.listId}`);
    const statusType = LIFECYCLE_STATUSES.find((s) => s.name === statusName)?.type ?? StatusType.NOT_STARTED;
    const due = asDate(row["预计完成日期"]);
    const start = asDate(row["开始日期"]);
    const completedAt = asDate(row["实际完成时间"]);
    const isEffortBucket = parentRecordIds.has(row._id);
    const estimateH = hours(row["评审预估(h)"]);
    const actualH = isEffortBucket ? null : hours(row["实填工时(h)"]);
    const prio = PRIORITY[firstSelect(row["优先级"])] ?? null;
    const delayed = computeDelayed({
      dueDate: due,
      statusName,
      statusType,
      completedAt,
      hasAssignee: people(row["任务执行人"]).length > 0,
    });
    const parentTaskId = plan.parentRecordId ? taskIdByRecord.get(plan.parentRecordId) ?? null : null;

    const existingVal = await prisma.customFieldValue.findFirst({
      where: { customFieldId: ctx.fieldId, value: { equals: row._id } },
    });

    const data = {
      listId: ctx.listId,
      statusId,
      parentId: parentTaskId,
      name: title,
      description: description(row),
      priority: prio,
      startDate: start,
      dueDate: due,
      completedAt,
      delayed,
      timeEstimate: estimateH != null ? Math.round(estimateH * 60) : null,
      moduleId: product.id,
    };

    let taskId: string;
    if (existingVal) {
      await prisma.task.update({ where: { id: existingVal.taskId }, data });
      taskId = existingVal.taskId;
      updated += 1;
    } else {
      const last = await prisma.task.findFirst({
        where: { listId: ctx.listId, parentId: parentTaskId },
        orderBy: { position: "desc" },
      });
      const task = await prisma.task.create({
        data: {
          ...data,
          position: (last?.position ?? 0) + 1000,
          customFieldValues: { create: { customFieldId: ctx.fieldId, value: row._id } },
        },
      });
      taskId = task.id;
      created += 1;
    }
    taskIdByRecord.set(row._id, taskId);

    const assignees = assigneesFor(row, byId);
    await prisma.taskAssignee.deleteMany({ where: { taskId } });
    for (const person of assignees) {
      const user = await ensureUser(workspace.id, person.name);
      await prisma.taskAssignee.create({ data: { taskId, userId: user.id } });
    }

    const iter = firstSelect(row["迭代版本"]);
    if (iter) {
      const tag = await prisma.tag.upsert({
        where: { spaceId_name: { spaceId: space.id, name: iter } },
        create: { spaceId: space.id, name: iter, color: "#5b9fff" },
        update: {},
      });
      await prisma.taskTag.upsert({
        where: { taskId_tagId: { taskId, tagId: tag.id } },
        create: { taskId, tagId: tag.id },
        update: {},
      });
    }

    if (isEffortBucket) {
      await prisma.timeEntry.deleteMany({ where: { taskId } });
    } else if (actualH && actualH > 0 && assignees[0]) {
      const user = await ensureUser(workspace.id, assignees[0].name);
      const workDate = completedAt ?? due ?? start ?? new Date();
      const day = new Date(workDate);
      day.setHours(12, 0, 0, 0);
      const duration = Math.round(actualH * 3600);
      const startedAt = new Date(day);
      const endedAt = new Date(startedAt.getTime() + duration * 1000);
      await prisma.timeEntry.upsert({
        where: { taskId_userId_workDate: { taskId, userId: user.id, workDate: day } },
        create: {
          taskId,
          userId: user.id,
          workDate: day,
          duration,
          startedAt,
          endedAt,
          description: "imported from Base 实填工时(h)",
        },
        update: { duration, startedAt, endedAt },
      });
    }
  }

  const leafCount = plans.filter((p) => p.parentRecordId == null).length;
  const subCount = plans.length - leafCount;
  console.log(
    JSON.stringify(
      {
        space: SPACE_NAME,
        productCode: PRODUCT_CODE,
        versions: versions.map((v) => titleOf(v)),
        lists: "研发过程 only (no 产品测试和交付)",
        created,
        updated,
        leaves: leafCount,
        subtasks: subCount,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
