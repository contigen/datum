import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/")) {
    response.headers.set("X-Datum-Engine", "deterministic-cad-v1");
  }
  return response;
}

export const config = {
  matcher: ["/api/:path*"],
};
