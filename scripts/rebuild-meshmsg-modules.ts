/**
 * Rebuild MeshMSG into 客户端 / 功能 / 基建 and remap tasks.
 * Dry-run by default; pass --apply to write.
 *
 *   pnpm modules:meshmsg
 *   pnpm modules:meshmsg -- --apply
 */
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  MESHMSG_MODULE_TREE,
  classifyMeshmsgTask,
  flattenMeshmsgModuleTree,
} from "../lib/meshmsg-module-architecture";
import { rebuildProductModules } from "./lib/rebuild-product-modules";

const APPLY = process.argv.includes("--apply");

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  await rebuildProductModules(
    prisma,
    {
      productName: "MeshMSG",
      productCode: "PA-05100616_MeshMSG",
      tree: MESHMSG_MODULE_TREE,
      flatten: () => flattenMeshmsgModuleTree(),
      classify: classifyMeshmsgTask,
      legacyTopLevel: ["Mobile App"],
    },
    APPLY,
  );
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
