import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ApiError, route, ok } from "@/lib/api-helpers";
import { publish } from "@/lib/events";
import { deleteFileByUrl } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = route(async (_req, { params }: Ctx) => {
  const { id } = await params;
  await requireUser();

  const attachment = await prisma.attachment.findUnique({
    where: { id },
    include: { task: { select: { listId: true } } },
  });
  if (!attachment) throw new ApiError(404, "Attachment not found");

  await prisma.attachment.delete({ where: { id } });
  await deleteFileByUrl(attachment.url);

  publish({ type: "list", listId: attachment.task.listId });
  return ok({ ok: true });
});
