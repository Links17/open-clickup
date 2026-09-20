import type { PrismaClient } from "../../lib/generated/prisma/client";

export type ModuleTreeNode = {
  name: string;
  children?: readonly ModuleTreeNode[];
};

export type FlatModuleNode = {
  name: string;
  path: string[];
  depth: number;
};

export type TaskHint = {
  name: string;
  listKind?: string | null;
  listFolder?: string | null;
};

export type RebuildProductSpec = {
  productName: string;
  productCode: string;
  tree: readonly ModuleTreeNode[];
  flatten: () => FlatModuleNode[];
  classify: (task: TaskHint) => string[] | null;
  legacyTopLevel: readonly string[];
};

type ModuleRow = {
  id: string;
  parentId: string | null;
  name: string;
  position: number;
};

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

function printDesiredTree(nodes: readonly ModuleTreeNode[], indent = "") {
  for (const node of nodes) {
    console.log(`${indent}- ${node.name}`);
    if (node.children?.length) printDesiredTree(node.children, `${indent}  `);
  }
}

function assertUniqueDesiredPaths(flatten: () => FlatModuleNode[]) {
  const keys = flatten().map((node) => pathKey(node.path));
  const seen = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) throw new Error(`Duplicate desired path: ${key}`);
    seen.add(key);
  }
}

async function resolveProduct(
  prisma: PrismaClient,
  productName: string,
  productCode: string,
) {
  const [byName, byCode] = await Promise.all([
    prisma.featureModule.findMany({ where: { parentId: null, name: productName } }),
    prisma.featureModule.findMany({ where: { parentId: null, productCode } }),
  ]);
  const unique = new Map<string, (typeof byName)[number]>();
  for (const row of [...byName, ...byCode]) unique.set(row.id, row);
  if (unique.size !== 1) {
    throw new Error(
      `Product ambiguity ${productName}: ${byName.length} by name, ${byCode.length} by code, ${unique.size} unique ids`,
    );
  }
  const product = [...unique.values()][0];
  if (product.name !== productName || product.productCode !== productCode) {
    throw new Error(`Product mismatch: ${product.name} / ${product.productCode}`);
  }
  return product;
}

export async function rebuildProductModules(
  prisma: PrismaClient,
  spec: RebuildProductSpec,
  apply: boolean,
) {
  assertUniqueDesiredPaths(spec.flatten);
  const product = await resolveProduct(prisma, spec.productName, spec.productCode);
  const space = await prisma.space.findFirst({ where: { name: spec.productName } });
  if (!space) throw new Error(`Missing space ${spec.productName}`);

  const modules = await prisma.featureModule.findMany({
    where: { workspaceId: product.workspaceId },
    select: { id: true, parentId: true, name: true, position: true },
  });
  const descendants = descendantsOf(product.id, modules);
  const byId = new Map(modules.map((m) => [m.id, m]));
  const legacyTops = descendants.filter(
    (m) => m.parentId === product.id && spec.legacyTopLevel.includes(m.name),
  );
  const legacyNodes = legacyTops.flatMap((top) => [top, ...descendantsOf(top.id, modules)]);
  const legacyIds = new Set(legacyNodes.map((m) => m.id));

  const tasks = await prisma.task.findMany({
    where: {
      OR: [{ list: { spaceId: space.id } }, { moduleId: { in: [product.id, ...descendants.map((m) => m.id)] } }],
      archived: false,
    },
    select: {
      id: true,
      name: true,
      moduleId: true,
      list: { select: { kind: true, name: true, folder: { select: { name: true } } } },
    },
    orderBy: { name: "asc" },
  });

  type Row = {
    task: (typeof tasks)[number];
    oldPath: string[];
    newPath: string[] | null;
    target: "classify" | "root" | "keep";
  };

  const rows: Row[] = tasks.map((task) => {
    const oldPath = task.moduleId ? modulePath(task.moduleId, byId, product.id) : [];
    const listFolder = task.list.folder?.name ?? task.list.name;
    const classified = spec.classify({
      name: task.name,
      listKind: task.list.kind,
      listFolder,
    });
    if (classified) {
      return { task, oldPath, newPath: classified, target: "classify" };
    }
    if (task.moduleId && !legacyIds.has(task.moduleId) && oldPath.length) {
      return { task, oldPath, newPath: oldPath, target: "keep" };
    }
    return { task, oldPath, newPath: null, target: "classify" };
  });

  console.log(`\n===== ${product.name} (${product.productCode}) ${product.id} =====`);
  console.log(apply ? "Mode: APPLY" : "Mode: DRY-RUN (no writes)");
  console.log("\nDesired tree:");
  printDesiredTree(spec.tree);

  console.log("\nTask mapping:");
  let remounted = 0;
  let ontoRoot = 0;
  let kept = 0;
  for (const row of rows) {
    if (row.target === "keep") {
      kept += 1;
      continue;
    }
    const from = row.oldPath.length ? pathKey(row.oldPath) : spec.productName;
    const to = row.newPath ? pathKey(row.newPath) : spec.productName;
    console.log(`  [${row.task.list.kind}/${row.task.list.folder?.name ?? row.task.list.name}] ${row.task.name}`);
    console.log(`    ${from} → ${to}`);
    if (row.newPath) remounted += 1;
    else ontoRoot += 1;
  }
  console.log(`\nDEV remounted: ${remounted}`);
  console.log(`onto root: ${ontoRoot}`);
  console.log(`kept (non-DEV already off legacy): ${kept}`);
  console.log(`legacy top-level: ${legacyTops.map((m) => m.name).join(", ") || "(none)"}`);

  if (!apply) return { remounted, ontoRoot, kept };

  await prisma.$transaction(
    async (tx) => {
      const defaultStatus = await tx.workspaceModuleStatus.findFirst({
        where: { workspaceId: product.workspaceId },
        orderBy: [{ position: "asc" }, { name: "asc" }],
      });
      if (!defaultStatus) throw new Error("Workspace has no default module status");

      const idByPath = new Map<string, string>([["", product.id]]);
      const siblingIndex = new Map<string, number>();
      for (const node of spec.flatten()) {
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

      const beforeIds = tasks.map((t) => t.id);
      for (const row of rows) {
        if (row.target === "keep") continue;
        const targetId = row.newPath ? idByPath.get(pathKey(row.newPath)) : product.id;
        if (!targetId) throw new Error(`Missing target for ${row.task.name}`);
        if (row.task.moduleId !== targetId) {
          await tx.task.update({ where: { id: row.task.id }, data: { moduleId: targetId } });
        }
      }

      const leftover = await tx.task.findMany({
        where: { moduleId: { in: [...legacyIds] } },
        select: { id: true, name: true },
      });
      if (leftover.length) {
        throw new Error(`Legacy assignments remain: ${leftover.map((t) => t.name).join(", ")}`);
      }

      const desiredIds = new Set(idByPath.values());
      const obsolete = descendants.filter((m) => !desiredIds.has(m.id));
      if (obsolete.length) {
        await tx.task.updateMany({
          where: { moduleId: { in: obsolete.map((m) => m.id) } },
          data: { moduleId: product.id },
        });
        const byDepth = [...obsolete].sort((a, b) => {
          const depth = (id: string) => modulePath(id, byId, product.id).length;
          return depth(b.id) - depth(a.id);
        });
        for (const node of byDepth) {
          await tx.featureModule.delete({ where: { id: node.id } });
        }
      }

      const after = await tx.task.findMany({
        where: { id: { in: beforeIds } },
        select: { id: true },
      });
      if (after.length !== beforeIds.length) {
        throw new Error(`Task-count mismatch: before=${beforeIds.length} after=${after.length}`);
      }
    },
    { timeout: 60_000 },
  );
  console.log("\nApply complete.");
  return { remounted, ontoRoot, kept };
}
