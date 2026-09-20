/**
 * Remount 机械臂训练平台 DEV tasks onto the live module tree.
 * Creates only `基建 / 数据基建` if missing. Dry-run by default.
 *
 *   pnpm modules:robotics:dev
 *   pnpm modules:robotics:dev -- --apply
 */
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { classifyRoboticsTask } from "../lib/robotics-module-architecture";

const PRODUCT_NAME = "机械臂训练平台";
const PRODUCT_CODE = "PA-05100614_机械臂训练平台";
const DATA_INFRA_PATH = ["基建", "数据基建"] as const;
const APPLY = process.argv.includes("--apply");

type ModuleRow = {
  id: string;
  parentId: string | null;
  name: string;
  position: number;
  status: { name: string };
};

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

function pathKey(path: readonly string[]) {
  return path.join(" / ");
}

function descendantsOf(rootId: string, modules: ModuleRow[]): ModuleRow[] {
  const byParent = new Map<string | null, ModuleRow[]>();
  for (const mod of modules) {
    const list = byParent.get(mod.parentId) ?? [];
    list.push(mod);
    byParent.set(mod.parentId, list);
  }
  const out: ModuleRow[] = [];
  const walk = (parentId: string) => {
    for (const child of byParent.get(parentId) ?? []) {
      out.push(child);
      walk(child.id);
    }
  };
  walk(rootId);
  return out;
}

function modulePath(id: string, byId: Map<string, ModuleRow>, stopAt: string): string[] {
  const names: string[] = [];
  let current: string | null = id;
  const seen = new Set<string>();
  while (current && current !== stopAt) {
    if (seen.has(current)) break;
    seen.add(current);
    const node = byId.get(current);
    if (!node) break;
    names.unshift(node.name);
    current = node.parentId;
  }
  return names;
}

function idByPathMap(productId: string, modules: ModuleRow[]) {
  const map = new Map<string, string>([["", productId]]);
  const subtree = descendantsOf(productId, modules);
  const byId = new Map(modules.map((m) => [m.id, m]));
  for (const node of subtree) {
    map.set(pathKey(modulePath(node.id, byId, productId)), node.id);
  }
  return map;
}

async function resolveProduct() {
  const [byName, byCode] = await Promise.all([
    prisma.featureModule.findMany({ where: { parentId: null, name: PRODUCT_NAME } }),
    prisma.featureModule.findMany({ where: { parentId: null, productCode: PRODUCT_CODE } }),
  ]);
  const unique = new Map<string, (typeof byName)[number]>();
  for (const row of [...byName, ...byCode]) unique.set(row.id, row);
  if (unique.size !== 1) {
    throw new Error(`Product ambiguity: ${unique.size} unique ids`);
  }
  const product = [...unique.values()][0];
  if (product.name !== PRODUCT_NAME || product.productCode !== PRODUCT_CODE) {
    throw new Error(`Product mismatch: ${product.name} / ${product.productCode}`);
  }
  return product;
}

async function ensureDataInfra(
  product: { id: string; workspaceId: string },
  modules: ModuleRow[],
  ids: Map<string, string>,
) {
  if (ids.has(pathKey(DATA_INFRA_PATH))) {
    return { created: false, id: ids.get(pathKey(DATA_INFRA_PATH))! };
  }
  const infraId = ids.get("基建");
  if (!infraId) throw new Error("Missing parent module: 基建");
  const defaultStatus = await prisma.workspaceModuleStatus.findFirst({
    where: { workspaceId: product.workspaceId },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  });
  if (!defaultStatus) throw new Error("Workspace has no default module status");
  const last = modules
    .filter((m) => m.parentId === infraId)
    .sort((a, b) => b.position - a.position)[0];
  const created = await prisma.featureModule.create({
    data: {
      workspaceId: product.workspaceId,
      parentId: infraId,
      name: "数据基建",
      statusId: defaultStatus.id,
      position: (last?.position ?? 0) + 1000,
    },
    include: { status: { select: { name: true } } },
  });
  modules.push(created);
  ids.set(pathKey(DATA_INFRA_PATH), created.id);
  return { created: true, id: created.id };
}

async function main() {
  const product = await resolveProduct();
  const space = await prisma.space.findFirst({ where: { name: PRODUCT_NAME } });
  if (!space) throw new Error("Missing space 机械臂训练平台");

  const modules = await prisma.featureModule.findMany({
    where: { workspaceId: product.workspaceId },
    select: { id: true, parentId: true, name: true, position: true, status: { select: { name: true } } },
  });
  const byId = new Map(modules.map((m) => [m.id, m]));
  const ids = idByPathMap(product.id, modules);
  const dataInfraMissing = !ids.has(pathKey(DATA_INFRA_PATH));

  const tasks = await prisma.task.findMany({
    where: { list: { kind: "DEV", spaceId: space.id } },
    select: {
      id: true,
      name: true,
      moduleId: true,
      list: { select: { kind: true, folder: { select: { name: true } } } },
    },
    orderBy: { name: "asc" },
  });

  type Row = {
    task: (typeof tasks)[number];
    oldPath: string[];
    newPath: string[] | null;
    skipCancelled: boolean;
    missingTarget: boolean;
  };

  const rows: Row[] = tasks.map((task) => {
    const current = task.moduleId ? byId.get(task.moduleId) : undefined;
    const skipCancelled = current?.status.name === "取消";
    const oldPath = task.moduleId ? modulePath(task.moduleId, byId, product.id) : [];
    const classified = skipCancelled
      ? oldPath
      : classifyRoboticsTask({ name: task.name, listKind: "DEV" });
    const newPath = skipCancelled ? oldPath : classified;
    const missingTarget = Boolean(
      newPath
      && !ids.has(pathKey(newPath))
      && pathKey(newPath) !== pathKey(DATA_INFRA_PATH),
    );
    return { task, oldPath, newPath, skipCancelled, missingTarget };
  });

  const missing = rows.filter((r) => r.missingTarget);
  if (missing.length) {
    throw new Error(
      `Missing target modules:\n${missing.map((r) => `  ${r.task.name} → ${pathKey(r.newPath!)}`).join("\n")}`,
    );
  }

  console.log(`Product: ${product.name} (${product.productCode}) ${product.id}`);
  console.log(APPLY ? "Mode: APPLY" : "Mode: DRY-RUN (no writes)");
  console.log(`DEV tasks: ${tasks.length}`);
  console.log(
    dataInfraMissing
      ? "数据基建: missing (will create under 基建 on apply)"
      : `数据基建: ${ids.get(pathKey(DATA_INFRA_PATH))}`,
  );

  let remounted = 0;
  let keptCancelled = 0;
  let ontoRoot = 0;
  for (const row of rows) {
    const from = row.oldPath.length
      ? pathKey(row.oldPath)
      : row.task.moduleId
        ? PRODUCT_NAME
        : "(null)";
    const to = row.newPath ? pathKey(row.newPath) : PRODUCT_NAME;
    const note = row.skipCancelled ? " [keep cancelled]" : "";
    console.log(`  [${row.task.list.folder?.name ?? "DEV"}] ${row.task.name}`);
    console.log(`    ${from} → ${to}${note}`);
    if (row.skipCancelled) keptCancelled += 1;
    else if (!row.newPath) ontoRoot += 1;
    else remounted += 1;
  }
  console.log(`\nclassified: ${remounted}`);
  console.log(`onto root: ${ontoRoot}`);
  console.log(`kept on cancelled: ${keptCancelled}`);

  if (!APPLY) return;

  if (dataInfraMissing) {
    const created = await ensureDataInfra(product, modules, ids);
    console.log(`Created 基建 / 数据基建 ${created.id}`);
  }

  const beforeIds = tasks.map((t) => t.id);
  let writes = 0;
  for (const row of rows) {
    if (row.skipCancelled) continue;
    const targetId = row.newPath ? ids.get(pathKey(row.newPath)) : product.id;
    if (!targetId) {
      throw new Error(`Missing target after ensure: ${row.newPath ? pathKey(row.newPath) : "root"}`);
    }
    if (row.task.moduleId !== targetId) {
      await prisma.task.update({ where: { id: row.task.id }, data: { moduleId: targetId } });
      writes += 1;
    }
  }

  const after = await prisma.task.findMany({
    where: { id: { in: beforeIds } },
    select: { id: true },
  });
  if (after.length !== beforeIds.length) {
    throw new Error(`Task-count mismatch: before=${beforeIds.length} after=${after.length}`);
  }
  console.log(`\nApply complete. moduleId writes: ${writes}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
