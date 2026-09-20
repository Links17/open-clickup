import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/api-helpers";
import { mergeUserInto } from "@/lib/merge-user";
import { colorFromString } from "@/lib/utils";

export type FeishuProfile = {
  openId: string;
  tenantKey: string;
  name: string;
  email?: string | null;
  avatarUrl?: string | null;
};

export function feishuConfig() {
  const appId = process.env.FEISHU_APP_ID;
  const appSecret = process.env.FEISHU_APP_SECRET;
  const redirectUri = process.env.FEISHU_REDIRECT_URI ?? "http://127.0.0.1:8090/api/auth/feishu/callback";
  const allowedTenantKey = process.env.FEISHU_ALLOWED_TENANT_KEY ?? "";
  if (!appId || !appSecret) throw new ApiError(500, "Feishu login is not configured");
  return { appId, appSecret, redirectUri, allowedTenantKey };
}

/** Origin of FEISHU_REDIRECT_URI — session cookies only work on this host. */
export function appOrigin() {
  return new URL(feishuConfig().redirectUri).origin;
}

export function feishuAuthorizeUrl(state: string) {
  const { appId, redirectUri } = feishuConfig();
  const url = new URL("https://accounts.feishu.cn/open-apis/authen/v1/authorize");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  const scope = process.env.FEISHU_OAUTH_SCOPE?.trim();
  if (scope) url.searchParams.set("scope", scope);
  return url.toString();
}

async function bindExistingUser(userId: string, profile: FeishuProfile) {
  const current = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const nextEmail =
    profile.email && current.email.endsWith("@feishu.local")
      ? await pickEmail(profile.openId, profile.email)
      : undefined;
  return prisma.user.update({
    where: { id: userId },
    data: {
      feishuOpenId: profile.openId,
      avatarUrl: profile.avatarUrl || current.avatarUrl,
      ...(nextEmail && nextEmail !== current.email ? { email: nextEmail } : {}),
    },
  });
}

async function pickEmail(openId: string, email?: string | null) {
  const raw = email?.trim().toLowerCase();
  if (raw) {
    const taken = await prisma.user.findUnique({ where: { email: raw }, select: { id: true } });
    if (!taken) return raw;
  }
  return `${openId}@feishu.local`;
}

function workspaceRoleFor(profile: FeishuProfile): "OWNER" | "MEMBER" {
  const openIds = (process.env.FEISHU_OWNER_OPEN_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const names = (process.env.FEISHU_OWNER_NAMES ?? "阙和荣")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (openIds.includes(profile.openId)) return "OWNER";
  if (names.includes(profile.name.trim())) return "OWNER";
  return "MEMBER";
}

export async function completeFeishuLogin(profile: FeishuProfile) {
  const allowed = process.env.FEISHU_ALLOWED_TENANT_KEY ?? "";
  if (allowed && profile.tenantKey !== allowed) {
    throw new ApiError(403, "This Feishu tenant is not allowed");
  }
  if (!profile.openId) throw new ApiError(400, "Missing Feishu open_id");

  const role = workspaceRoleFor(profile);
  const displayName = profile.name.trim() || "Feishu User";
  const byOpenId = await prisma.user.findUnique({ where: { feishuOpenId: profile.openId } });
  const named = displayName
    ? await prisma.user.findMany({ where: { name: displayName }, orderBy: { createdAt: "asc" } })
    : [];

  let user;
  if (named.length > 0) {
    const keep = named[0];
    const extraIds = new Set(named.slice(1).map((u) => u.id));
    if (byOpenId && byOpenId.id !== keep.id) extraIds.add(byOpenId.id);
    for (const extraId of extraIds) {
      await mergeUserInto(keep.id, extraId);
    }
    user = await bindExistingUser(keep.id, profile);
  } else if (byOpenId) {
    user = await prisma.user.update({
      where: { id: byOpenId.id },
      data: {
        name: displayName,
        avatarUrl: profile.avatarUrl || byOpenId.avatarUrl,
      },
    });
  } else {
    user = await prisma.user.create({
      data: {
        feishuOpenId: profile.openId,
        name: displayName,
        email: await pickEmail(profile.openId, profile.email),
        avatarUrl: profile.avatarUrl || null,
        color: colorFromString(profile.openId),
      },
    });
  }

  const workspace = await prisma.workspace.findFirst({ orderBy: { createdAt: "asc" } });
  if (workspace) {
    await prisma.workspaceMember.upsert({
      where: { workspaceId_userId: { workspaceId: workspace.id, userId: user.id } },
      create: { workspaceId: workspace.id, userId: user.id, role },
      update: role === "OWNER" ? { role: "OWNER" } : {},
    });
  }

  return user;
}

type TokenResponse = {
  code?: number;
  access_token?: string;
  error_description?: string;
  msg?: string;
};

type UserInfoResponse = {
  code?: number;
  msg?: string;
  data?: {
    open_id?: string;
    tenant_key?: string;
    name?: string;
    email?: string;
    enterprise_email?: string;
    avatar_url?: string;
  };
};

export async function feishuProfileFromCode(code: string): Promise<FeishuProfile> {
  const { appId, appSecret, redirectUri } = feishuConfig();
  const tokenRes = await fetch("https://open.feishu.cn/open-apis/authen/v2/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      client_id: appId,
      client_secret: appSecret,
      code,
      redirect_uri: redirectUri,
    }),
  });
  const token = (await tokenRes.json()) as TokenResponse;
  if (!tokenRes.ok || token.code !== 0 || !token.access_token) {
    throw new ApiError(401, token.error_description || token.msg || "Feishu token exchange failed");
  }

  const infoRes = await fetch("https://open.feishu.cn/open-apis/authen/v1/user_info", {
    headers: { Authorization: `Bearer ${token.access_token}` },
  });
  const info = (await infoRes.json()) as UserInfoResponse;
  if (!infoRes.ok || info.code !== 0 || !info.data?.open_id) {
    throw new ApiError(401, info.msg || "Feishu user info failed");
  }
  const d = info.data;
  return {
    openId: d.open_id!,
    tenantKey: d.tenant_key ?? "",
    name: d.name || "Feishu User",
    email: d.enterprise_email || d.email || null,
    avatarUrl: d.avatar_url || null,
  };
}
