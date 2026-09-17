import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

function bounceToCookieHost(req: NextRequest) {
  const raw = process.env.FEISHU_REDIRECT_URI;
  if (!raw) return null;
  let canonical: URL;
  try {
    canonical = new URL(raw);
  } catch {
    return null;
  }
  const host = req.headers.get("host") ?? "";
  const reqHostname = host.split(":")[0];
  if (!LOCAL_HOSTS.has(reqHostname) || !LOCAL_HOSTS.has(canonical.hostname)) return null;
  if (host === canonical.host) return null;
  const dest = req.nextUrl.clone();
  dest.protocol = canonical.protocol;
  dest.hostname = canonical.hostname;
  dest.port = canonical.port;
  return NextResponse.redirect(dest);
}

// Redirect unauthenticated page requests to /login (presence check only;
// API routes validate the session for real). Excludes /api, static assets, /login.
// (Next renamed the "middleware" file convention to "proxy".)
export function proxy(req: NextRequest) {
  const bounced = bounceToCookieHost(req);
  if (bounced) return bounced;

  const hasSession = req.cookies.has("cu_session");
  const { pathname } = req.nextUrl;

  if (!hasSession && pathname !== "/login") {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  if (hasSession && pathname === "/login") {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/|favicon.ico).*)"],
};
