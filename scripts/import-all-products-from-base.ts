/**
 * Import remaining lifecycle-v2 product tables into CSG-PM.
 * Skips 运维 (already imported, no test lists), Vibe (already imported), 归档, and non-project tables.
 *
 *   pnpm exec tsx scripts/import-all-products-from-base.ts
 *   pnpm exec tsx scripts/import-all-products-from-base.ts --only Helium
 */
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  importLifecycleProduct,
  type ProductImportResult,
  type ProductImportSpec,
} from "./lib/import-lifecycle-product";

const SKIP_TABLE_IDS = new Set([
  "tbl8dUEqLOCAJMX5", // Vibe — already imported
  "tblzar7fREwk3Qmv", // 运维 — already imported, 研发过程 only
  "tblCuPEB4yJd70S7", // 基础架构_归档
]);

const PRODUCTS: ProductImportSpec[] = [
  { tableId: "tblN4TpEXAEPj1hh", spaceName: "Helium", productCode: "PA-05100803_Helium", color: "#5b9fff" },
  { tableId: "tblP1ODr7fMWcTY3", spaceName: "SenseCAP PaaS", productCode: "PA-05100603_SenseCAP PaaS", color: "#2eaadc" },
  { tableId: "tbl2RRB9BbIHPW4b", spaceName: "SenseCraft HMI", productCode: "PA-05100613_SenseCraft HMI", color: "#a875ff" },
  { tableId: "tblLEiBrxYgGZ2iA", spaceName: "机械臂训练平台", productCode: "PA-05100614_机械臂训练平台", color: "#ff7800" },
  { tableId: "tblaJsPiyqiA93j8", spaceName: "MeshMSG", productCode: "PA-05100616_MeshMSG", color: "#00c4b6" },
  { tableId: "tblZArwqkOtRwgmS", spaceName: "SenseCraft AI", productCode: "PA-05100612_SenseCraft AI", color: "#7c5cff" },
  { tableId: "tblGqIsmANtWTc3B", spaceName: "SenseCraft Voice", productCode: "PA-05100617_SenseCraft Voice", color: "#e94b8a" },
  { tableId: "tblW9QhfadwbkFll", spaceName: "柴火创客", productCode: "PA-Pending_柴火创客", color: "#f2c94c" },
  { tableId: "tblfqVUmShuWIxfw", spaceName: "reCamera", productCode: "PA-Pending_reCamera", color: "#56c271" },
  { tableId: "tbljHuw6qwxZOCmA", spaceName: "设备管理平台", productCode: "PA-05100703_设备管理平台", color: "#4b7bec" },
  { tableId: "tbl0Ssp0LBZiYry3", spaceName: "用户中心", productCode: "PA-CSG-Common_用户中心", color: "#c47aff" },
  { tableId: "tblIJYmURkYPMieI", spaceName: "支付中心", productCode: "PA-CSG-Common_支付中心", color: "#ff9f43" },
  { tableId: "tbl5UvBe13NXScaM", spaceName: "计量中心", productCode: "PA-CSG-Common_计量中心", color: "#6bc950" },
  { tableId: "tblBMbNtCVfDp6Fb", spaceName: "reComputer AI Lab", productCode: "PA-05100619_reComputer AI Lab", color: "#fd71af" },
  { tableId: "tblqtHFJi8qBehMq", spaceName: "reGoggles", productCode: "PA-05100620_reGoggles", color: "#87909e" },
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

async function main() {
  const only = parseOnly();
  const specs = PRODUCTS.filter((p) => {
    if (SKIP_TABLE_IDS.has(p.tableId)) return false;
    if (!only) return true;
    return (
      only.has(p.spaceName.toLowerCase()) ||
      only.has(p.productCode.toLowerCase()) ||
      only.has(p.tableId.toLowerCase())
    );
  });
  if (!specs.length) throw new Error("没有匹配的项目表");

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });

  const results: ProductImportResult[] = [];
  const failures: { space: string; error: string }[] = [];
  try {
    for (const spec of specs) {
      console.log(`\n===== ${spec.spaceName} (${spec.productCode}) =====`);
      try {
        results.push(await importLifecycleProduct(prisma, spec));
      } catch (e) {
        const error = e instanceof Error ? e.stack ?? e.message : String(e);
        console.error(error);
        failures.push({ space: spec.spaceName, error: e instanceof Error ? e.message : String(e) });
      }
    }
  } finally {
    await prisma.$disconnect();
  }

  const summary = {
    imported: results.map((r) => ({
      space: r.space,
      created: r.created,
      updated: r.updated,
      tasks: r.tasks,
      versions: r.versions,
      listsByVersion: r.listsByVersion,
      hours: r.hours,
    })),
    totals: {
      created: results.reduce((n, r) => n + r.created, 0),
      updated: results.reduce((n, r) => n + r.updated, 0),
      tasks: results.reduce((n, r) => n + r.tasks, 0),
    },
    failures,
  };
  console.log("\n===== SUMMARY =====");
  console.log(JSON.stringify(summary, null, 2));
  if (failures.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
