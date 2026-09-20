/**
 * One-off: backfill 日常运维's 8h on unassigned leaves, then keep only
 * 阙和荣 / 张殿晶 / 王宗明.
 *
 *   pnpm exec tsx scripts/prune-users-and-backfill-hours.ts
 */
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const KEEP_NAMES = ["阙和荣", "张殿晶", "王宗明"];
const QUE_EMAIL = "herong.que@seeed.cc";

const MISSING = [
  {
    name: "为pmd那边增加两个cloudflare worker并配置dns",
    hours: 4,
    completedAt: new Date("2026-09-11T18:16:51.847+08:00"),
  },
  {
    name: "为bazaar fusion-new-api及fusion-new的线上测试增加secret，并在测试环境部署验证",
    hours: 4,
    completedAt: new Date("2026-09-11T18:16:51.750+08:00"),
  },
];

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const zhang = await prisma.user.findFirst({ where: { name: "张殿晶" } });
  const que = await prisma.user.findFirst({ where: { name: "阙和荣" } });
  if (!zhang || !que) throw new Error("missing 张殿晶 or 阙和荣");

  for (const item of MISSING) {
    const task = await prisma.task.findFirst({
      where: { name: item.name, parent: { name: "日常运维" } },
    });
    if (!task) throw new Error(`missing task ${item.name}`);
    await prisma.taskAssignee.upsert({
      where: { taskId_userId: { taskId: task.id, userId: zhang.id } },
      create: { taskId: task.id, userId: zhang.id },
      update: {},
    });
    const day = new Date(item.completedAt);
    day.setHours(12, 0, 0, 0);
    const duration = Math.round(item.hours * 3600);
    const startedAt = new Date(day);
    const endedAt = new Date(startedAt.getTime() + duration * 1000);
    await prisma.timeEntry.upsert({
      where: { taskId_userId_workDate: { taskId: task.id, userId: zhang.id, workDate: day } },
      create: {
        taskId: task.id,
        userId: zhang.id,
        workDate: day,
        duration,
        startedAt,
        endedAt,
        description: "imported from Base 实填工时(h)",
      },
      update: { duration, startedAt, endedAt },
    });
  }

  const extra = await prisma.user.findMany({ where: { name: { notIn: KEEP_NAMES } } });
  const extraIds = extra.map((u) => u.id);
  if (extraIds.length) {
    await prisma.task.updateMany({ where: { createdById: { in: extraIds } }, data: { createdById: que.id } });
    await prisma.activity.updateMany({ where: { userId: { in: extraIds } }, data: { userId: null } });
    await prisma.notification.updateMany({ where: { actorId: { in: extraIds } }, data: { actorId: null } });
    const links = extra.find((u) => u.email === QUE_EMAIL);
    if (links) {
      await prisma.user.update({
        where: { id: links.id },
        data: { email: `removed-${links.id}@feishu.local` },
      });
    }
    if (que.email.endsWith("@feishu.local")) {
      const taken = await prisma.user.findUnique({ where: { email: QUE_EMAIL } });
      if (!taken) {
        await prisma.user.update({ where: { id: que.id }, data: { email: QUE_EMAIL } });
      }
    }
    await prisma.user.deleteMany({ where: { id: { in: extraIds } } });
  }

  const remaining = await prisma.user.findMany({
    select: { name: true, email: true, feishuOpenId: true, memberships: { select: { role: true } } },
    orderBy: { name: "asc" },
  });
  const hours = await prisma.timeEntry.groupBy({
    by: ["userId"],
    _sum: { duration: true },
  });
  const hourByUser = Object.fromEntries(
    (
      await prisma.user.findMany({
        where: { id: { in: hours.map((h) => h.userId) } },
        select: { id: true, name: true },
      })
    ).map((u) => [
      u.name,
      (hours.find((h) => h.userId === u.id)?._sum.duration ?? 0) / 3600,
    ]),
  );
  console.log(JSON.stringify({ remaining, hours: hourByUser, deleted: extra.map((u) => u.name) }, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
