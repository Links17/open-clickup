/**
 * Import PA-05100615_SenseCraft Vibe Coding from lifecycle v2 into CSG-PM.
 *
 *   pnpm exec tsx scripts/import-vibe-from-base.ts
 */
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { importLifecycleProduct } from "./lib/import-lifecycle-product";

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    await importLifecycleProduct(prisma, {
      tableId: "tbl8dUEqLOCAJMX5",
      spaceName: "SenseCraft Vibe Coding",
      productCode: "PA-05100615_SenseCraft Vibe Coding",
      color: "#fd71af",
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
