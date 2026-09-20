/**
 * Import a lifecycle-v2 product table into CSG-PM.
 * Version folder → Season 1–4 lists only when that season has leaves.
 */
import { execFileSync } from "node:child_process";
import { PrismaClient, Priority, StatusType } from "../../lib/generated/prisma/client";
import { colorFromString } from "../../lib/utils";
import { hydrateRichHtml } from "../../lib/rich-html";
import { computeDelayed } from "../../lib/overview-stats";
import { DEFAULT_MODULE_STATUSES } from "../../lib/modules";
import { defaultGradeForName } from "../../lib/product-grade";
import {
  DEV_LIST_NAME,
  LEGACY_PLANNING_LIST_NAME,
  MARKET_LIST_NAME,
  PLANNING_LIST_NAME,
  TEST_LIST_NAME,
  isEffortListKind,
  kindFromListName,
  mapImportedStatus,
  statusesForKind,
  viewsForKind,
} from "../../lib/list-kind";

export const LIFECYCLE_V2_BASE = "TDpybV4P1al804sVYgNcrYDAnDh";

export type ProductImportSpec = {
  tableId: string;
  spaceName: string;
  productCode: string;
  color?: string;
  /** Season list names to skip (e.g. 运维不建测试). */
  skipSeasonLists?: string[];
};

export type ProductImportResult = {
  space: string;
  productCode: string;
  versions: string[];
  listsByVersion: Record<string, string[]>;
  created: number;
  updated: number;
  tasks: number;
  skipped: number;
  hours: Record<string, number>;
};

const OWNER_NAMES = (process.env.FEISHU_OWNER_NAMES ?? "阙和荣")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const SEASONS = [
  { key: "s1", name: PLANNING_LIST_NAME, color: "#87909e", position: 1000 },
  { key: "s2", name: DEV_LIST_NAME, color: "#5b9fff", position: 2000 },
  { key: "s3", name: TEST_LIST_NAME, color: "#a875ff", position: 3000 },
  { key: "s4", name: MARKET_LIST_NAME, color: "#ff7800", position: 4000 },
] as const;

type SeasonName = (typeof SEASONS)[number]["name"];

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

type Row = Record<string, unknown> & { _id: string };
type ListCtx = { listId: string; statuses: Map<string, string>; fieldId: string };
type TaskPlan = {
  row: Row;
  versionId: string;
  listName: SeasonName;
  parentRecordId: string | null;
  depth: number;
};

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

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function hydrateImportedRich(s: string) {
  return hydrateRichHtml(escapeHtml(s));
}

function description(row: Row): string | null {
  const parts: string[] = [];
  const goal = text(row["事项目标"]);
  const ac = text(row["验收标准"]);
  const risk = text(row["风险备注"]);
  if (goal) parts.push(`<p><strong>事项目标</strong> ${hydrateImportedRich(goal)}</p>`);
  if (ac) parts.push(`<p><strong>验收标准</strong> ${hydrateImportedRich(ac)}</p>`);
  if (risk) parts.push(`<p><strong>风险备注</strong> ${hydrateImportedRich(risk)}</p>`);
  return parts.length ? parts.join("") : null;
}

function titleOf(r: Row): string {
  return text(r["事项"]).replace(/\s+/g, " ").trim();
}

function isSeasonDir(title: string): SeasonName | null {
  if (title.startsWith("Season 1") || title === LEGACY_PLANNING_LIST_NAME || title === PLANNING_LIST_NAME) {
    return PLANNING_LIST_NAME;
  }
  if (title.startsWith("Season 2") || title === DEV_LIST_NAME) return DEV_LIST_NAME;
  if (title.startsWith("Season 3") || title.includes("产品测试")) return TEST_LIST_NAME;
  if (title.startsWith("Season 4") || title === MARKET_LIST_NAME) return MARKET_LIST_NAME;
  return null;
}

function hasSeasonChild(id: string, rows: Row[]): boolean {
  return rows.some((r) => parentId(r["父记录"]) === id && Boolean(isSeasonDir(titleOf(r))));
}

function versionSortKey(title: string): [number, number, number, string] {
  const m = title.match(/^v?(\d+)(?:\.(\d+|x))?(?:\.(\d+))?/i);
  if (!m) return [999, 999, 999, title];
  const minor = m[2] === "x" || m[2] === "X" ? 0 : Number(m[2] ?? 0);
  return [Number(m[1]), minor, Number(m[3] ?? 0), title];
}

function loadRows(tableId: string): Row[] {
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
    ...FIELDS.flatMap((f) => ["--field-id", f]),
  ]);
  const data = d.data as { fields: string[]; record_id_list: string[]; data: unknown[][]; has_more?: boolean };
  if (data.has_more) throw new Error(`${tableId} 超过 200 条，需要分页`);
  return data.record_id_list.map((id, i) => {
    const row = Object.fromEntries(data.fields.map((name, j) => [name, data.data[i][j]])) as Row;
    row._id = id;
    return row;
  });
}

async function ensureUser(
  prisma: PrismaClient,
  workspaceId: string,
  person: { id: string; name: string },
) {
  const openId = person.id.startsWith("ou_") ? person.id : null;
  let existing = await prisma.user.findFirst({ where: { name: person.name } });
  if (!existing && openId) {
    existing = await prisma.user.findUnique({ where: { feishuOpenId: openId } });
  }
  if (existing) {
    if (openId && !existing.feishuOpenId) {
      existing = await prisma.user.update({ where: { id: existing.id }, data: { feishuOpenId: openId } });
    }
    await prisma.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId, userId: existing.id } },
      create: {
        workspaceId,
        userId: existing.id,
        role: OWNER_NAMES.includes(person.name) ? "OWNER" : "MEMBER",
      },
      update: OWNER_NAMES.includes(person.name) ? { role: "OWNER" } : {},
    });
    return existing;
  }
  const user = await prisma.user.create({
    data: {
      name: person.name,
      email: openId ? `${openId}@feishu.local` : `${person.name}@feishu.local`,
      feishuOpenId: openId,
      color: colorFromString(person.name),
    },
  });
  await prisma.workspaceMember.create({
    data: {
      workspaceId,
      userId: user.id,
      role: OWNER_NAMES.includes(person.name) ? "OWNER" : "MEMBER",
    },
  });
  return user;
}

function locate(
  row: Row,
  byId: Map<string, Row>,
  versionIds: Set<string>,
): Omit<TaskPlan, "row"> | null {
  const pid = parentId(row["父记录"]);
  if (!pid) return null;
  const parent = byId.get(pid);
  if (!parent) return null;
  const parentTitle = titleOf(parent);
  const parentSeason = isSeasonDir(parentTitle);
  if (parentSeason) {
    const versionId = parentId(parent["父记录"]);
    if (!versionId || !versionIds.has(versionId)) return null;
    return { versionId, listName: parentSeason, parentRecordId: null, depth: 0 };
  }
  if (versionIds.has(parent._id)) {
    const stage = firstSelect(row["任务阶段"]);
    const own = isSeasonDir(titleOf(row)) ?? isSeasonDir(stage);
    const listName: SeasonName | null =
      own ??
      (titleOf(row) === "测试" || titleOf(row).includes("测试") || stage.includes("测试")
        ? TEST_LIST_NAME
        : null);
    if (!listName) return null;
    return { versionId: parent._id, listName, parentRecordId: null, depth: 0 };
  }

  let cur: Row | undefined = parent;
  let depth = 1;
  while (cur && depth < 10) {
    const up = parentId(cur["父记录"]);
    if (!up) return null;
    const upRow = byId.get(up);
    if (!upRow) return null;
    const season = isSeasonDir(titleOf(upRow));
    if (season) {
      const versionId = parentId(upRow["父记录"]);
      if (!versionId || !versionIds.has(versionId)) return null;
      return { versionId, listName: season, parentRecordId: pid, depth };
    }
    if (versionIds.has(upRow._id)) {
      const stage = firstSelect(row["任务阶段"]);
      const listName: SeasonName =
        isSeasonDir(titleOf(cur)) ??
        (titleOf(cur) === "测试" || stage.includes("测试") ? TEST_LIST_NAME : DEV_LIST_NAME);
      return { versionId: upRow._id, listName, parentRecordId: pid, depth };
    }
    cur = upRow;
    depth += 1;
  }
  return null;
}

async function ensureList(
  prisma: PrismaClient,
  spaceId: string,
  folderId: string,
  season: (typeof SEASONS)[number],
): Promise<ListCtx> {
  const kind = kindFromListName(season.name);
  const names = season.name === PLANNING_LIST_NAME ? [PLANNING_LIST_NAME, LEGACY_PLANNING_LIST_NAME] : [season.name];
  let list = await prisma.list.findFirst({ where: { folderId, name: { in: [...names] } } });
  if (!list) {
    list = await prisma.list.create({
      data: {
        spaceId,
        folderId,
        name: season.name,
        kind,
        color: season.color,
        position: season.position,
        statuses: { create: statusesForKind(kind).map((s, j) => ({ ...s, position: j })) },
        views: {
          create: viewsForKind(kind).map((v, i) => ({ ...v, position: i })),
        },
        customFields: { create: { name: "base_record_id", type: "TEXT", position: 0 } },
      },
    });
  } else if (list.name !== season.name || list.kind !== kind) {
    list = await prisma.list.update({
      where: { id: list.id },
      data: { name: season.name, kind },
    });
  }
  let statuses = await prisma.status.findMany({ where: { listId: list.id } });
  const have = new Set(statuses.map((s) => s.name));
  let nextPos = statuses.reduce((m, s) => Math.max(m, s.position), -1);
  let createdStatus = false;
  for (const s of statusesForKind(kind)) {
    if (have.has(s.name)) continue;
    nextPos += 1;
    await prisma.status.create({ data: { listId: list.id, ...s, position: nextPos } });
    createdStatus = true;
  }
  if (createdStatus) {
    statuses = await prisma.status.findMany({ where: { listId: list.id } });
  }
  let field = await prisma.customField.findFirst({ where: { listId: list.id, name: "base_record_id" } });
  if (!field) {
    field = await prisma.customField.create({
      data: { listId: list.id, name: "base_record_id", type: "TEXT", position: 0 },
    });
  }
  return { listId: list.id, statuses: new Map(statuses.map((s) => [s.name, s.id])), fieldId: field.id };
}

export async function importLifecycleProduct(
  prisma: PrismaClient,
  spec: ProductImportSpec,
): Promise<ProductImportResult> {
  const SPACE_NAME = spec.spaceName;
  const PRODUCT_CODE = spec.productCode;
  const skip = new Set(spec.skipSeasonLists ?? []);
  const rows = loadRows(spec.tableId);
  const byId = new Map(rows.map((r) => [r._id, r]));

  const workspace = await prisma.workspace.findFirst({ orderBy: { createdAt: "asc" } });
  if (!workspace) throw new Error("No workspace");
  const workspaceId = workspace.id;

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
  const folderStatusId = folderStatus.id;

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
  if (!product) throw new Error("Failed to resolve product module");
  const productId = product.id;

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
        color: spec.color ?? colorFromString(SPACE_NAME),
        position: (last?.position ?? 0) + 1000,
      },
    });
  }
  if (!space) throw new Error("Failed to resolve space");
  const spaceId = space.id;

  const versions = rows
    .filter((r) => {
      if (isSeasonDir(titleOf(r))) return false;
      if (hasSeasonChild(r._id, rows)) return true;
      const parent = parentId(r["父记录"]);
      const p = parent ? byId.get(parent) : undefined;
      return Boolean(p && !parentId(p["父记录"]) && /^v\d/i.test(titleOf(r)));
    })
    .sort((a, b) => {
      const ka = versionSortKey(titleOf(a));
      const kb = versionSortKey(titleOf(b));
      return ka[0] - kb[0] || ka[1] - kb[1] || ka[2] - kb[2] || ka[3].localeCompare(kb[3], "zh");
    });
  const versionIds = new Set(versions.map((v) => v._id));

  const plans: TaskPlan[] = [];
  for (const row of rows) {
    const title = titleOf(row);
    if (!title) continue;
    if (isSeasonDir(title)) continue;
    if (versionIds.has(row._id)) continue;
    if (!parentId(row["父记录"])) continue;
    const loc = locate(row, byId, versionIds);
    if (!loc) continue;
    plans.push({ row, ...loc });
  }
  plans.sort(
    (a, b) => a.depth - b.depth || titleOf(a.row).localeCompare(titleOf(b.row), "zh"),
  );

  const parentRecordIds = new Set(plans.map((p) => p.parentRecordId).filter((id): id is string => Boolean(id)));
  const listsByVersion = new Map<string, Map<SeasonName, ListCtx>>();
  const listsCreated: Record<string, string[]> = {};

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

    const needed = new Set(plans.filter((p) => p.versionId === ver._id).map((p) => p.listName));
    const map = new Map<SeasonName, ListCtx>();
    listsCreated[name] = [];
    for (const season of SEASONS) {
      if (!needed.has(season.name)) continue;
      if (skip.has(season.name) || (season.name === PLANNING_LIST_NAME && skip.has(LEGACY_PLANNING_LIST_NAME))) continue;
      map.set(season.name, await ensureList(prisma, space.id, folder.id, season));
      listsCreated[name].push(season.name);
    }
    listsByVersion.set(ver._id, map);
  }

  const moduleByName = new Map<string, string>();
  async function moduleIdFor(name: string | null): Promise<string> {
    if (!name) return productId;
    let id = moduleByName.get(name);
    if (id) return id;
    let child = await prisma.featureModule.findFirst({
      where: { workspaceId, parentId: productId, name },
    });
    if (!child) {
      const last = await prisma.featureModule.findFirst({
        where: { workspaceId, parentId: productId },
        orderBy: { position: "desc" },
      });
      child = await prisma.featureModule.create({
        data: {
          workspaceId,
          parentId: productId,
          name,
          statusId: folderStatusId,
          position: (last?.position ?? 0) + 1000,
        },
      });
    }
    moduleByName.set(name, child.id);
    return child.id;
  }

  const taskIdByRecord = new Map<string, string>();
  let created = 0;
  let updated = 0;
  const peopleHours: Record<string, number> = {};

  for (const plan of plans) {
    const ctx = listsByVersion.get(plan.versionId)?.get(plan.listName);
    if (!ctx) continue;
    const row = plan.row;
    const title = titleOf(row);
    const kind = kindFromListName(plan.listName);
    const recordsHours = isEffortListKind(kind);
    const rawStatus = firstSelect(row["进展"]) || (people(row["任务执行人"]).length ? "待开始" : "规划中");
    const statusName = mapImportedStatus(kind, rawStatus);
    const statusId =
      ctx.statuses.get(statusName) ??
      ctx.statuses.get("规划中") ??
      ctx.statuses.get("待开始") ??
      ctx.statuses.get("待测试");
    if (!statusId) throw new Error(`Missing status ${statusName} on list ${ctx.listId}`);
    const statusType =
      statusesForKind(kind).find((s) => s.name === statusName)?.type ?? StatusType.NOT_STARTED;
    const due = asDate(row["预计完成日期"]);
    const start = asDate(row["开始日期"]);
    const completedAt = asDate(row["实际完成时间"]);
    const isEffortBucket = parentRecordIds.has(row._id);
    const estimateH = recordsHours ? hours(row["评审预估(h)"]) : null;
    const actualH = !recordsHours || isEffortBucket ? null : hours(row["实填工时(h)"]);
    const prio = people(row["任务执行人"]).length ? (PRIORITY[firstSelect(row["优先级"])] ?? null) : null;
    const delayed = computeDelayed({
      dueDate: due,
      statusName,
      statusType,
      completedAt,
      hasAssignee: people(row["任务执行人"]).length > 0,
    });
    const parentTaskId = plan.parentRecordId ? (taskIdByRecord.get(plan.parentRecordId) ?? null) : null;
    const featureName = firstSelect(row["相关功能模块"]);
    const moduleId = await moduleIdFor(featureName || null);

    const existingVal = await prisma.customFieldValue.findFirst({
      where: {
        field: { name: "base_record_id", list: { spaceId: space.id } },
        value: { equals: row._id },
      },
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
      moduleId,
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
      const user = await ensureUser(prisma, workspace.id, person);
      await prisma.taskAssignee.create({ data: { taskId, userId: user.id } });
    }

    const iter = firstSelect(row["迭代版本"]);
    if (iter && plan.listName === DEV_LIST_NAME && !isEffortBucket) {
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

    if (!recordsHours || isEffortBucket) {
      await prisma.timeEntry.deleteMany({ where: { taskId } });
    } else if (actualH && actualH > 0 && assignees[0]) {
      const user = await ensureUser(prisma, workspace.id, assignees[0]);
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
      peopleHours[assignees[0].name] = (peopleHours[assignees[0].name] ?? 0) + actualH;
    }
  }

  const result: ProductImportResult = {
    space: SPACE_NAME,
    productCode: PRODUCT_CODE,
    versions: versions.map((v) => titleOf(v)),
    listsByVersion: listsCreated,
    created,
    updated,
    tasks: plans.length,
    skipped: rows.length - plans.length - versions.length,
    hours: peopleHours,
  };
  console.log(JSON.stringify(result, null, 2));
  return result;
}
