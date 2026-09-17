import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ApiError, route, ok } from "@/lib/api-helpers";
import { publish } from "@/lib/events";
import { putFile, safeExt } from "@/lib/storage";

type Ctx = { params: Promise<{ taskId: string }> };

const MAX_SIZE = 25 * 1024 * 1024; // 25 MB

export const POST = route(async (req, { params }: Ctx) => {
  const { taskId } = await params;
  const user = await requireUser();

  const task = await prisma.task.findUnique({ where: { id: taskId }, select: { listId: true } });
  if (!task) throw new ApiError(404, "Task not found");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "No file provided");
  if (file.size === 0) throw new ApiError(400, "File is empty");
  if (file.size > MAX_SIZE) throw new ApiError(413, "File exceeds 25 MB limit");

  const ext = safeExt(file.name);
  const key = `attachments/${taskId}/${randomUUID()}${ext}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  const url = await putFile(key, bytes, file.type || "application/octet-stream");

  const attachment = await prisma.attachment.create({
    data: {
      taskId,
      name: file.name,
      url,
      size: file.size,
      mime: file.type || "application/octet-stream",
      uploadedById: user.id,
    },
  });

  await prisma.activity.create({
    data: { taskId, userId: user.id, type: "attachment_added", data: { name: file.name } },
  });
  publish({ type: "list", listId: task.listId });

  return ok(attachment);
});
