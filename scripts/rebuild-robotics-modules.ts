/**
 * Rebuild 机械臂训练平台 into the approved five-layer module tree
 * and remap existing tasks. Dry-run by default; pass --apply to write.
 *
 *   pnpm modules:robotics
 *   pnpm modules:robotics -- --apply
 */
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  ROBOTICS_MODULE_TREE,
  classifyRoboticsTask,
  flattenRoboticsModuleTree,
} from "../lib/robotics-module-architecture";

const PRODUCT_NAME = "机械臂训练平台";
const PRODUCT_CODE = "PA-05100614_机械臂训练平台";
const LEGACY_TOP_LEVEL = ["Desktop App", "后端服务", "Agent Skill", "OpenCV"] as const;
const APPLY = process.argv.includes("--apply");

type ModuleRow = {
  id: string;
  parentId: string | null;
  name: string;
  position: number;
};

type TaskRow = {
  id: string;
  name: string;
  moduleId: string | null;
  list: { kind: string };
};

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

function pathKey(path: string[]) {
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

type DesiredTreeNode = { name: string; children?: readonly DesiredTreeNode[] };

function printDesiredTree(nodes: readonly DesiredTreeNode[], indent = "") {
  for (const node of nodes) {
    console.log(`${indent}- ${node.name}`);
    if (node.children?.length) printDesiredTree(node.children, `${indent}  `);
  }
}

async function resolveProduct() {
  const [byName, byCode] = await Promise.all([
    prisma.featureModule.findMany({
      where: { parentId: null, name: PRODUCT_NAME },
    }),
    prisma.featureModule.findMany({
      where: { parentId: null, productCode: PRODUCT_CODE },
    }),
  ]);
  const unique = new Map<string, (typeof byName)[number]>();
  for (const row of [...byName, ...byCode]) unique.set(row.id, row);
  if (unique.size !== 1) {
    throw new Error(
      `Product ambiguity: ${byName.length} by name, ${byCode.length} by code, ${unique.size} unique ids`,
    );
  }
  const product = [...unique.values()][0];
  if (product.name !== PRODUCT_NAME || product.productCode !== PRODUCT_CODE) {
    throw new Error(
      `Product mismatch: name=${product.name} code=${product.productCode} (expected ${PRODUCT_NAME} / ${PRODUCT_CODE})`,
    );
  }
  return product;
}

async function loadSubtree(productId: string, workspaceId: string) {
  const modules = await prisma.featureModule.findMany({
    where: { workspaceId },
    select: { id: true, parentId: true, name: true, position: true },
  });
  const descendants = descendantsOf(productId, modules);
  const subtreeIds = [productId, ...descendants.map((m) => m.id)];
  const tasks = await prisma.task.findMany({
    where: { moduleId: { in: subtreeIds } },
    select: { id: true, name: true, moduleId: true, list: { select: { kind: true } } },
    orderBy: { name: "asc" },
  });
  return { modules, descendants, subtreeIds, tasks };
}

function classifyAll(
  tasks: TaskRow[],
  byId: Map<string, ModuleRow>,
  productId: string,
) {
  return tasks.map((task) => {
    const oldPath = task.moduleId ? modulePath(task.moduleId, byId, productId) : [];
    const newPath = classifyRoboticsTask({ name: task.name, listKind: task.list.kind });
    return { task, oldPath, newPath };
  });
}

function assertUniqueDesiredPaths() {
  const keys = flattenRoboticsModuleTree().map((node) => pathKey(node.path));
  const seen = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) throw new Error(`Duplicate desired path: ${key}`);
    seen.add(key);
  }
}

async function applyRebuild(
  product: { id: string; workspaceId: string },
  mappings: ReturnType<typeof classifyAll>,
  beforeIds: string[],
  legacyIds: string[],
  legacyTopIds: string[],
) {
  await prisma.$transaction(async (tx) => {
    const defaultStatus = await tx.workspaceModuleStatus.findFirst({
      where: { workspaceId: product.workspaceId },
      orderBy: [{ position: "asc" }, { name: "asc" }],
    });
    if (!defaultStatus) {
      throw new Error("Workspace has no default module status");
    }

    const idByPath = new Map<string, string>([[ "", product.id ]]);
    const siblingIndex = new Map<string, number>();

    for (const node of flattenRoboticsModuleTree()) {
      const parentPath = node.path.slice(0, -1);
      const parentId = idByPath.get(pathKey(parentPath));
      if (!parentId) throw new Error(`Missing parent for ${pathKey(node.path)}`);
      const index = siblingIndex.get(parentId) ?? 0;
      siblingIndex.set(parentId, index + 1);
      const position = (index + 1) * 1000;

      let existing = await tx.featureModule.findFirst({
        where: { workspaceId: product.workspaceId, parentId, name: node.name },
      });
      if (!existing) {
        existing = await tx.featureModule.create({
          data: {
            workspaceId: product.workspaceId,
            parentId,
            name: node.name,
            statusId: defaultStatus.id,
            position,
          },
        });
      } else if (existing.position !== position) {
        existing = await tx.featureModule.update({
          where: { id: existing.id },
          data: { position },
        });
      }
      idByPath.set(pathKey(node.path), existing.id);
    }

    for (const { task, newPath } of mappings) {
      const targetId = newPath ? idByPath.get(pathKey(newPath)) : product.id;
      if (!targetId) throw new Error(`Missing target module for ${task.name}: ${newPath ? pathKey(newPath) : "root"}`);
      if (task.moduleId !== targetId) {
        await tx.task.update({
          where: { id: task.id },
          data: { moduleId: targetId },
        });
      }
    }

    const leftover = await tx.task.findMany({
      where: { moduleId: { in: legacyIds } },
      select: { id: true, name: true },
    });
    if (leftover.length) {
      throw new Error(
        `Legacy assignments remain: ${leftover.map((t) => t.name).join(", ")}`,
      );
    }

    if (legacyTopIds.length) {
      await tx.featureModule.deleteMany({ where: { id: { in: legacyTopIds } } });
    }

    const after = await tx.task.findMany({
      where: { id: { in: beforeIds } },
      select: { id: true },
    });
    if (after.length !== beforeIds.length) {
      throw new Error(
        `Task-count mismatch: before=${beforeIds.length} after=${after.length}`,
      );
    }
  }, { timeout: 60_000 });
}

async function main() {
  assertUniqueDesiredPaths();
  const product = await resolveProduct();
  const { modules, descendants, tasks } = await loadSubtree(product.id, product.workspaceId);
  const byId = new Map(modules.map((m) => [m.id, m]));
  const mappings = classifyAll(tasks, byId, product.id);
  const mapped = mappings.filter((row) => row.newPath);
  const kept = mappings.filter((row) => !row.newPath);

  const legacyTops = descendants.filter(
    (m) => m.parentId === product.id && LEGACY_TOP_LEVEL.includes(m.name as (typeof LEGACY_TOP_LEVEL)[number]),
  );
  const legacyNodes = legacyTops.flatMap((top) => [top, ...descendantsOf(top.id, modules)]);
  const legacyIds = legacyNodes.map((m) => m.id);

  console.log(`Product: ${product.name} (${product.productCode}) ${product.id}`);
  console.log(APPLY ? "Mode: APPLY" : "Mode: DRY-RUN (no writes)");
  console.log("\nDesired tree:");
  printDesiredTree(ROBOTICS_MODULE_TREE);

  console.log("\nTask mapping:");
  for (const { task, oldPath, newPath } of mappings) {
    const from = oldPath.length ? pathKey(oldPath) : PRODUCT_NAME;
    const to = newPath ? pathKey(newPath) : PRODUCT_NAME;
    console.log(`  [${task.list.kind}] ${task.name}`);
    console.log(`    ${from} → ${to}`);
  }

  console.log(`\nmapped: ${mapped.length}`);
  console.log(`kept on root: ${kept.length}`);
  console.log(`total: ${mappings.length}`);
  console.log(`legacy top-level nodes: ${legacyTops.map((m) => m.name).join(", ") || "(none)"}`);
  console.log(`legacy subtree nodes: ${legacyNodes.length}`);

  if (!APPLY) return;

  await applyRebuild(
    product,
    mappings,
    tasks.map((t) => t.id),
    legacyIds,
    legacyTops.map((m) => m.id),
  );
  console.log("\nApply complete.");
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
