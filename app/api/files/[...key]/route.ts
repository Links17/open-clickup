import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/api-helpers";
import { getFile } from "@/lib/storage";

type Ctx = { params: Promise<{ key: string[] }> };

export const GET = route(async (_req, { params }: Ctx) => {
  await requireUser();
  const { key: parts } = await params;
  const key = (parts ?? []).join("/");
  const obj = await getFile(key);
  return new NextResponse(obj.body, {
    headers: {
      "Content-Type": obj.headers.get("content-type") || "application/octet-stream",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
});
