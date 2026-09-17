import { NextRequest, NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { ApiError } from "@/lib/api-helpers";
import { appOrigin, completeFeishuLogin, feishuProfileFromCode } from "@/lib/feishu-auth";

const STATE_COOKIE = "feishu_oauth_state";

function loginError(code: string) {
  const res = NextResponse.redirect(`${appOrigin()}/login?error=${code}`);
  res.cookies.delete(STATE_COOKIE);
  return res;
}

export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    const oauthError = params.get("error");
    const code = params.get("code") ?? params.get("authorization_code");
    const state = params.get("state");
    if (oauthError) return loginError("denied");
    if (!code || !state) {
      console.warn("[feishu-callback] missing code/state", {
        keys: [...params.keys()],
        href: req.nextUrl.href,
      });
      return loginError("missing_code");
    }

    const expected = req.cookies.get(STATE_COOKIE)?.value;
    if (!expected || expected !== state) {
      console.warn("[feishu-callback] bad_state", {
        hasCookie: Boolean(expected),
        host: req.headers.get("host"),
      });
      return loginError("bad_state");
    }

    const profile = await feishuProfileFromCode(code);
    const user = await completeFeishuLogin(profile);
    const res = NextResponse.redirect(`${appOrigin()}/`);
    res.cookies.delete(STATE_COOKIE);
    await createSession(user.id, res);
    return res;
  } catch (e) {
    const code = e instanceof ApiError && e.status === 403 ? "tenant" : "feishu_failed";
    console.warn("[feishu-callback] login failed", e instanceof Error ? e.message : e);
    return loginError(code);
  }
}
