/**
 * Rebuild SenseCraft Voice into 客户端 / 功能 / Agent / 基建 and remap tasks.
 * Apply 时按 DEV+TEST 子树回写模块状态；客户端 / App 跟随功能层。
 *
 *   pnpm modules:voice
 *   pnpm modules:voice -- --apply
 */
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { isEffortListKind } from "../lib/list-kind";
import {
  VOICE_MODULE_TREE,
  classifyVoiceTask,
  flattenVoiceModuleTree,
} from "../lib/voice-module-architecture";
import { rebuildProductModules } from "./lib/rebuild-product-modules";

const APPLY = process.argv.includes("--apply");
const PRODUCT_NAME = "SenseCraft Voice";
const PRODUCT_CODE = "PA-05100617_SenseCraft Voice";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

type Derived = "规划" | "进行" | "交付" | "取消";

function deriveStatus(tasks: Array<{ status: { name: string; type: string } }>): Derived {
  const live = tasks.filter((t) => t.status.name !== "已取消");
  if (tasks.length > 0 && live.length === 0) return "取消";
  if (live.length === 0) return "规划";
  const stalled = live.filter((t) => t.status.name === "已停滞");
  const done = live.filter((t) => t.status.type === "DONE");
  const active = live.filter((t) => t.status.type === "ACTIVE");
  const remaining = live.length - done.length;
  if (remaining === 0 && stalled.length === 0) return "交付";
  if (active.length > 0 || done.length > 0 || stalled.length > 0) return "进行";
  return "规划";
}

async function rollupModuleStatus() {
  const product = await prisma.featureModule.findFirstOrThrow({
    where: { parentId: null, name: PRODUCT_NAME },
    select: { id: true, workspaceId: true },
  });
  const statusByName = new Map(
    (
      await prisma.workspaceModuleStatus.findMany({
        where: { workspaceId: product.workspaceId },
        select: { id: true, name: true },
      })
    ).map((s) => [s.name, s.id]),
  );
  const modules = await prisma.featureModule.findMany({
    where: { workspaceId: product.workspaceId },
    include: { status: { select: { name: true } } },
  });
  const byParent = new Map<string | null, typeof modules>();
  for (const m of modules) {
    const list = byParent.get(m.parentId) ?? [];
    list.push(m);
    byParent.set(m.parentId, list);
  }
  const subtreeIds = (id: string): string[] => {
    const out = [id];
    for (const child of byParent.get(id) ?? []) out.push(...subtreeIds(child.id));
    return out;
  };
  const treeIds = subtreeIds(product.id);
  const tasks = await prisma.task.findMany({
    where: { moduleId: { in: treeIds }, archived: false },
    select: {
      moduleId: true,
      status: { select: { name: true, type: true } },
      list: { select: { kind: true } },
    },
  });
  const effort = tasks.filter((t) => isEffortListKind(t.list.kind));
  const byId = new Map(modules.map((m) => [m.id, m]));

  for (const id of treeIds) {
    const node = byId.get(id);
    if (!node) continue;
    const ids = new Set(subtreeIds(id));
    const mine = effort.filter((t) => t.moduleId && ids.has(t.moduleId));
    const next = deriveStatus(mine);
    if (node.status.name === next) continue;
    const statusId = statusByName.get(next);
    if (!statusId) throw new Error(`missing status ${next}`);
    await prisma.featureModule.update({ where: { id }, data: { statusId } });
    console.log(`status ${node.name}: ${node.status.name} → ${next}`);
  }

  const feature = modules.find((m) => m.parentId === product.id && m.name === "功能");
  const client = modules.find((m) => m.parentId === product.id && m.name === "客户端");
  const app = modules.find((m) => m.parentId === client?.id && m.name === "App");
  if (feature && client && app) {
    const fresh = await prisma.featureModule.findUniqueOrThrow({
      where: { id: feature.id },
      select: { statusId: true, status: { select: { name: true } } },
    });
    await prisma.featureModule.updateMany({
      where: { id: { in: [client.id, app.id] } },
      data: { statusId: fresh.statusId },
    });
    console.log(`客户端 / App → ${fresh.status.name} (follow 功能)`);
  }
}

async function main() {
  await rebuildProductModules(
    prisma,
    {
      productName: PRODUCT_NAME,
      productCode: PRODUCT_CODE,
      tree: VOICE_MODULE_TREE,
      flatten: () => flattenVoiceModuleTree(),
      classify: classifyVoiceTask,
      legacyTopLevel: ["Mobile App"],
    },
    APPLY,
  );
  if (APPLY) await rollupModuleStatus();
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
