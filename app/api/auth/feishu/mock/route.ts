import { z } from "zod";
import { createSession } from "@/lib/auth";
import { ApiError, ok, readJson, route } from "@/lib/api-helpers";
import { completeFeishuLogin } from "@/lib/feishu-auth";

const schema = z.object({
  openId: z.string().min(1),
  tenantKey: z.string().optional(),
  name: z.string().min(1),
  email: z.string().email().optional(),
});

/** Local/e2e only. Never enable in production. */
export const POST = route(async (req) => {
  if (process.env.NODE_ENV === "production" || process.env.FEISHU_MOCK_LOGIN !== "1") {
    throw new ApiError(404, "Not found");
  }
  const body = await readJson(req, schema);
  const user = await completeFeishuLogin({
    openId: body.openId,
    tenantKey: body.tenantKey ?? process.env.FEISHU_ALLOWED_TENANT_KEY ?? "",
    name: body.name,
    email: body.email,
  });
  await createSession(user.id);
  return ok({ id: user.id, name: user.name, email: user.email });
});
