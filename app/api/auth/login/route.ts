import { ApiError, route } from "@/lib/api-helpers";

export const POST = route(async () => {
  throw new ApiError(401, "Use Feishu login");
});
