/**
 * Rebuild 用户中心 / 支付中心 / 计量中心 and remap all tasks (DEV/TEST/…).
 * 支付: 客户端 / 功能；用户与计量另加「依赖」。不建 Agent / 基建。
 * Apply 时模块状态除「取消」外一律改为「交付」。
 * Dry-run by default; pass --apply to write.
 *
 *   pnpm modules:centers
 *   pnpm modules:centers -- --apply
 */
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  AUTH_MODULE_TREE,
  classifyAuthTask,
  flattenAuthModuleTree,
} from "../lib/auth-module-architecture";
import {
  BILLING_MODULE_TREE,
  classifyBillingTask,
  flattenBillingModuleTree,
} from "../lib/billing-module-architecture";
import {
  PAY_MODULE_TREE,
  classifyPayTask,
  flattenPayModuleTree,
} from "../lib/pay-module-architecture";
import { rebuildProductModules, type RebuildProductSpec } from "./lib/rebuild-product-modules";

const APPLY = process.argv.includes("--apply");
const LEGACY_TOP_LEVEL = ["后端服务", "Skills", "Agent", "基建"] as const;

const SPECS: RebuildProductSpec[] = [
  {
    productName: "用户中心",
    productCode: "PA-CSG-Common_用户中心",
    tree: AUTH_MODULE_TREE,
    flatten: () => flattenAuthModuleTree(),
    classify: classifyAuthTask,
    legacyTopLevel: LEGACY_TOP_LEVEL,
  },
  {
    productName: "支付中心",
    productCode: "PA-CSG-Common_支付中心",
    tree: PAY_MODULE_TREE,
    flatten: () => flattenPayModuleTree(),
    classify: classifyPayTask,
    legacyTopLevel: LEGACY_TOP_LEVEL,
  },
  {
    productName: "计量中心",
    productCode: "PA-CSG-Common_计量中心",
    tree: BILLING_MODULE_TREE,
    flatten: () => flattenBillingModuleTree(),
    classify: classifyBillingTask,
    legacyTopLevel: LEGACY_TOP_LEVEL,
  },
];

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function markTreeDelivered(productName: string) {
  const product = await prisma.featureModule.findFirst({
    where: { parentId: null, name: productName },
    select: { id: true, workspaceId: true },
  });
  if (!product) throw new Error(`Missing product ${productName}`);
  const delivered = await prisma.workspaceModuleStatus.findFirst({
    where: { workspaceId: product.workspaceId, name: "交付" },
  });
  if (!delivered) throw new Error("Workspace missing 交付 status");
  const cancelled = await prisma.workspaceModuleStatus.findFirst({
    where: { workspaceId: product.workspaceId, name: "取消" },
  });
  const modules = await prisma.featureModule.findMany({
    where: { workspaceId: product.workspaceId },
    select: { id: true, parentId: true, statusId: true },
  });
  const ids: string[] = [];
  const walk = (id: string) => {
    ids.push(id);
    for (const child of modules.filter((m) => m.parentId === id)) walk(child.id);
  };
  walk(product.id);
  const skip = new Set(cancelled ? [cancelled.id] : []);
  const toUpdate = ids.filter((id) => {
    const row = modules.find((m) => m.id === id);
    return row && row.statusId !== delivered.id && !skip.has(row.statusId);
  });
  if (toUpdate.length) {
    await prisma.featureModule.updateMany({
      where: { id: { in: toUpdate } },
      data: { statusId: delivered.id },
    });
  }
  console.log(`module status → 交付: ${toUpdate.length} (skipped 取消)`);
}

async function main() {
  for (const spec of SPECS) {
    await rebuildProductModules(prisma, spec, APPLY);
    if (APPLY) await markTreeDelivered(spec.productName);
  }
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
