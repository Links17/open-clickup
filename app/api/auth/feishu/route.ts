import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { feishuAuthorizeUrl, feishuConfig } from "@/lib/feishu-auth";

const STATE_COOKIE = "feishu_oauth_state";

export async function GET(req: Request) {
  const rl = rateLimit(`feishu-login:${clientIp(req)}`, 20, 60_000);
  if (!rl.ok) {
    return NextResponse.redirect(new URL("/login?error=feishu_failed", req.url));
  }
  try {
    feishuConfig();
  } catch {
    return NextResponse.redirect(new URL("/login?error=feishu_failed", req.url));
  }
  const canonical = new URL(feishuConfig().redirectUri);
  const host = req.headers.get("host") ?? "";
  // Cookie is host-bound; Feishu callback uses FEISHU_REDIRECT_URI (127.0.0.1).
  // Do not use req.url — Next often reports localhost even when Host is 127.0.0.1.
  if (host !== canonical.host) {
    return NextResponse.redirect(`${canonical.origin}/api/auth/feishu`);
  }
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(feishuAuthorizeUrl(state));
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export function HEAD() {
  return new NextResponse(null, { status: 405, headers: { Allow: "GET" } });
}
