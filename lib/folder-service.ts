import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/api-helpers";
import { defaultModuleStatusId } from "@/lib/module-status-service";
import { publish } from "@/lib/events";

const folderInclude = {
  status: { select: { id: true, name: true, color: true, type: true } },
} as const;

export function localYmd(d: Date) {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });
}

/** Version bar: earliest task start → latest task due. Skips 已取消. */
export function folderScheduleFromTasks(
  tasks: Array<{ startDate: Date | string | null; dueDate: Date | string | null; status: { name: string } }>,
) {
  let minStart: Date | null = null;
  let maxDue: Date | null = null;
  for (const task of tasks) {
    if (task.status.name === "已取消") continue;
    if (task.startDate) {
      const start = new Date(task.startDate);
      if (!minStart || start.getTime() < minStart.getTime()) minStart = start;
    }
    if (task.dueDate) {
      const due = new Date(task.dueDate);
      if (!maxDue || due.getTime() > maxDue.getTime()) maxDue = due;
    }
  }
  return {
    startAt: minStart ? localYmd(minStart) : null,
    targetLaunchAt: maxDue ? localYmd(maxDue) : null,
  };
}

export async function rollupFolderSchedule(folderId: string) {
  const folder = await prisma.folder.findUnique({
    where: { id: folderId },
    select: { id: true },
  });
  if (!folder) throw new ApiError(404, "Folder not found");
  const tasks = await prisma.task.findMany({
    where: { list: { folderId }, archived: false, parentId: null },
    select: { startDate: true, dueDate: true, status: { select: { name: true } } },
  });
  return updateFolder(folderId, folderScheduleFromTasks(tasks));
}

export async function rollupSpaceFolderSchedules(spaceId: string) {
  const folders = await prisma.folder.findMany({
    where: { spaceId },
    select: { id: true },
    orderBy: { position: "asc" },
  });
  const updated = [];
  for (const folder of folders) {
    updated.push(await rollupFolderSchedule(folder.id));
  }
  return updated;
}

export function parseFolderDate(value: string | Date | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const d = value instanceof Date ? value : new Date(value.includes("T") ? value : `${value}T12:00:00`);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, "Invalid date");
  return d;
}

async function workspaceIdForSpace(spaceId: string) {
  const space = await prisma.space.findUnique({ where: { id: spaceId }, select: { workspaceId: true } });
  if (!space) throw new ApiError(404, "Space not found");
  return space.workspaceId;
}

async function assertStatusInWorkspace(statusId: string, workspaceId: string) {
  const status = await prisma.workspaceModuleStatus.findUnique({ where: { id: statusId } });
  if (!status || status.workspaceId !== workspaceId) {
    throw new ApiError(400, "Status does not belong to this workspace.");
  }
}

export async function createFolder(input: {
  spaceId: string;
  name: string;
  startAt?: string | Date | null;
  targetLaunchAt?: string | Date | null;
  statusId?: string;
}) {
  const workspaceId = await workspaceIdForSpace(input.spaceId);
  const statusId = input.statusId ?? (await defaultModuleStatusId(workspaceId));
  await assertStatusInWorkspace(statusId, workspaceId);
  const last = await prisma.folder.findFirst({ where: { spaceId: input.spaceId }, orderBy: { position: "desc" } });
  const folder = await prisma.folder.create({
    data: {
      spaceId: input.spaceId,
      name: input.name,
      position: (last?.position ?? 0) + 1000,
      statusId,
      startAt: parseFolderDate(input.startAt) ?? undefined,
      targetLaunchAt: parseFolderDate(input.targetLaunchAt) ?? undefined,
    },
    include: folderInclude,
  });
  publish({ type: "bootstrap" });
  return folder;
}

export async function updateFolder(
  folderId: string,
  patch: {
    name?: string;
    collapsed?: boolean;
    startAt?: string | Date | null;
    targetLaunchAt?: string | Date | null;
    statusId?: string;
  },
) {
  const existing = await prisma.folder.findUnique({
    where: { id: folderId },
    include: { space: { select: { workspaceId: true } } },
  });
  if (!existing) throw new ApiError(404, "Folder not found");
  if (patch.statusId) {
    await assertStatusInWorkspace(patch.statusId, existing.space.workspaceId);
  }
  const data: {
    name?: string;
    collapsed?: boolean;
    statusId?: string;
    startAt?: Date | null;
    targetLaunchAt?: Date | null;
  } = {};
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.collapsed !== undefined) data.collapsed = patch.collapsed;
  if (patch.statusId !== undefined) data.statusId = patch.statusId;
  if (patch.startAt !== undefined) data.startAt = parseFolderDate(patch.startAt) ?? null;
  if (patch.targetLaunchAt !== undefined) data.targetLaunchAt = parseFolderDate(patch.targetLaunchAt) ?? null;
  const folder = await prisma.folder.update({
    where: { id: folderId },
    data,
    include: folderInclude,
  });
  publish({ type: "bootstrap" });
  return folder;
}
