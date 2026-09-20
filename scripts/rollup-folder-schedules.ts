/**
 * Roll version folder start/end from task dates.
 * start = earliest startDate, end = latest dueDate. Skips 已取消.
 *
 *   pnpm exec tsx scripts/rollup-folder-schedules.ts
 *   pnpm exec tsx scripts/rollup-folder-schedules.ts --only 机械臂训练平台
 */
import "dotenv/config";
import { prisma } from "../lib/db";
import { localYmd, rollupSpaceFolderSchedules } from "../lib/folder-service";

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
  const spaces = await prisma.space.findMany({
    orderBy: { position: "asc" },
    select: { id: true, name: true, _count: { select: { folders: true } } },
  });
  const summary: Record<string, { changed: number; folders: { name: string; startAt: string | null; endAt: string | null }[] }> = {};

  for (const space of spaces) {
    if (only && !only.has(space.name.toLowerCase())) continue;
    if (space._count.folders === 0) continue;
    const before = await prisma.folder.findMany({
      where: { spaceId: space.id },
      select: { id: true, startAt: true, targetLaunchAt: true },
    });
    const beforeMap = new Map(
      before.map((f) => [f.id, { s: f.startAt?.toISOString() ?? null, e: f.targetLaunchAt?.toISOString() ?? null }]),
    );
    const folders = await rollupSpaceFolderSchedules(space.id);
    let changed = 0;
    const rows = folders.map((f) => {
      const prev = beforeMap.get(f.id);
      const next = { s: f.startAt?.toISOString() ?? null, e: f.targetLaunchAt?.toISOString() ?? null };
      if (!prev || prev.s !== next.s || prev.e !== next.e) changed += 1;
      return {
        name: f.name,
        startAt: f.startAt ? localYmd(f.startAt) : null,
        endAt: f.targetLaunchAt ? localYmd(f.targetLaunchAt) : null,
      };
    });
    summary[space.name] = { changed, folders: rows };
  }

  console.log(JSON.stringify(summary, null, 2));
}

main().finally(() => prisma.$disconnect());
