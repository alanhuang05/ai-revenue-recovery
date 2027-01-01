import { NextResponse, type NextRequest } from "next/server";

/** The app has no sign-in, so it answers only to local hostnames. This also blocks DNS rebinding. */
export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
  const allowed = ["localhost", "127.0.0.1", "[::1]", ...(process.env.ALLOWED_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean)];
  if (!allowed.includes(host)) return new NextResponse("This host is not allowed.", { status: 403 });
  return NextResponse.next();
}
