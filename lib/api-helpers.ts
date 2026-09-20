import { gzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { ZodType } from "zod";

const GZIP_MIN_BYTES = 1024;

function acceptsGzip(req: Request): boolean {
  return /(?:^|,)\s*gzip\b/i.test(req.headers.get("accept-encoding") ?? "");
}

function compressibleType(type: string): boolean {
  return type.includes("application/json") || type.startsWith("text/");
}

/** Gzip JSON/text API bodies when the client asks for it and the payload is large enough. */
export async function gzipJsonResponse(req: Request, res: NextResponse): Promise<NextResponse> {
  if (!acceptsGzip(req)) return res;
  if (res.headers.get("content-encoding")) return res;
  const type = res.headers.get("content-type") ?? "";
  if (!compressibleType(type)) return res;

  const buf = Buffer.from(await res.arrayBuffer());
  const headers = new Headers(res.headers);
  if (buf.length < GZIP_MIN_BYTES) {
    return new NextResponse(buf, { status: res.status, headers });
  }
  const gz = gzipSync(buf);
  if (gz.length >= buf.length) {
    return new NextResponse(buf, { status: res.status, headers });
  }
  headers.set("content-encoding", "gzip");
  headers.set("content-length", String(gz.length));
  const vary = headers.get("vary");
  headers.set("vary", vary && !/\baccept-encoding\b/i.test(vary) ? `${vary}, Accept-Encoding` : vary ?? "Accept-Encoding");
  return new NextResponse(gz, { status: res.status, headers });
}

export type ApiEnvelope<T> = {
  code: number;
  msg: string;
  data: T | null;
};

/** Throw to short-circuit a route handler with a specific HTTP status. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function ok<T>(data: T): NextResponse {
  const body: ApiEnvelope<T> = { code: 200, msg: "success", data };
  return NextResponse.json(body, { status: 200 });
}

export function fail(code: number, msg: string, init?: { headers?: HeadersInit }): NextResponse {
  const body: ApiEnvelope<null> = { code, msg, data: null };
  return NextResponse.json(body, { status: code, headers: init?.headers });
}

/** Parse + validate a JSON request body against a zod schema. Throws ApiError(400) on failure. */
export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "Invalid JSON body");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ");
    throw new ApiError(400, msg);
  }
  return parsed.data;
}

/** Normalize any thrown value into a JSON error response. */
export function handleError(e: unknown): NextResponse {
  if (e instanceof ApiError) {
    return fail(e.status, e.message);
  }
  const code = (e as { code?: string })?.code;
  if (code === "P2025") {
    return fail(404, "Not found");
  }
  console.error("[api]", e);
  return fail(500, "Internal server error");
}

/** Wrap a route handler so thrown errors become consistent JSON responses. */
export function route<Ctx>(
  fn: (req: Request, ctx: Ctx) => Promise<NextResponse>,
): (req: Request, ctx: Ctx) => Promise<NextResponse> {
  return async (req, ctx) => {
    try {
      return await gzipJsonResponse(req, await fn(req, ctx));
    } catch (e) {
      return gzipJsonResponse(req, handleError(e));
    }
  };
}
