/**
 * Set version folder status from real task completion (DEV + TEST leaves).
 * 取消 → all effort cancelled
 * 交付 → all remaining effort complete (DONE), none stalled
 * 进行 → any active, or mix of done + not started
 * 规划 → no effort started (or no effort tasks)
 *
 *   pnpm exec tsx scripts/rollup-folder-status.ts
 *   pnpm exec tsx scripts/rollup-folder-status.ts --apply
 *   pnpm exec tsx scripts/rollup-folder-status.ts --apply --only Helium
 */
import "dotenv/config";
import { prisma } from "../lib/db";
import { updateFolder } from "../lib/folder-service";
import { isEffortListKind } from "../lib/list-kind";

const APPLY = process.argv.includes("--apply");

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

async function main() {
  const only = parseOnly();
  const spaces = await prisma.space.findMany({
    orderBy: { position: "asc" },
    select: { id: true, name: true, workspaceId: true },
  });

  const report: Record<
    string,
    { changed: number; folders: { name: string; from: string; to: Derived; effort: Record<string, number> }[] }
  > = {};

  for (const space of spaces) {
    if (only && !only.has(space.name.toLowerCase())) continue;
    if (!only && space.name === "机械臂训练平台") continue;
    const statusByName = new Map(
      (
        await prisma.workspaceModuleStatus.findMany({
          where: { workspaceId: space.workspaceId },
          select: { id: true, name: true },
        })
      ).map((s) => [s.name, s.id]),
    );
    const folders = await prisma.folder.findMany({
      where: { spaceId: space.id },
      orderBy: { position: "asc" },
      include: {
        status: true,
        lists: { select: { id: true, kind: true } },
      },
    });
    const rows: { name: string; from: string; to: Derived; effort: Record<string, number> }[] = [];
    let changed = 0;
    for (const folder of folders) {
      const effortIds = folder.lists.filter((l) => isEffortListKind(l.kind)).map((l) => l.id);
      const tasks = effortIds.length
        ? await prisma.task.findMany({
            where: { listId: { in: effortIds }, archived: false, parentId: null },
            select: { status: { select: { name: true, type: true } } },
          })
        : [];
      const effort: Record<string, number> = {};
      for (const t of tasks) effort[t.status.name] = (effort[t.status.name] ?? 0) + 1;
      const next = deriveStatus(tasks);
      const from = folder.status.name;
      if (from !== next) changed += 1;
      rows.push({ name: folder.name, from, to: next, effort });
      if (APPLY && from !== next) {
        const statusId = statusByName.get(next);
        if (!statusId) throw new Error(`${space.name} missing status ${next}`);
        await updateFolder(folder.id, { statusId });
      }
    }
    report[space.name] = { changed, folders: rows };
  }

  console.log(JSON.stringify({ apply: APPLY, report }, null, 2));
}

main().finally(() => prisma.$disconnect());
