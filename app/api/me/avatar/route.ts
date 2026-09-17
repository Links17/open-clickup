import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { ApiError, route, ok } from "@/lib/api-helpers";
import { publish } from "@/lib/events";
import { deleteFileByUrl, putFile, safeExt } from "@/lib/storage";

const MAX_SIZE = 5 * 1024 * 1024; // 5 MB

export const POST = route(async (req) => {
  const user = await requireUser();

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "No file provided");
  if (!file.type.startsWith("image/")) throw new ApiError(400, "Avatar must be an image");
  if (file.size > MAX_SIZE) throw new ApiError(413, "Image exceeds 5 MB limit");

  const ext = safeExt(file.name, ".png");
  const key = `avatars/${user.id}/${randomUUID()}${ext}`;
  const url = await putFile(key, Buffer.from(await file.arrayBuffer()), file.type);
  const previous = user.avatarUrl;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { avatarUrl: url },
    select: { id: true, avatarUrl: true },
  });
  await deleteFileByUrl(previous);
  publish({ type: "bootstrap" });
  return ok(updated);
});
