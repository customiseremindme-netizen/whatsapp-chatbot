import { NextResponse, type NextRequest } from "next/server";
/**
 * Only scripts that this server put in the page may run. Each answer carries a fresh random
 * value that they must repeat, so a script that someone manages to sneak in stays dead.
 */
const live = new URL(
  process.env.NEXT_PUBLIC_API_ORIGIN ?? "http://localhost:4000",
).origin;
const development = process.env.NODE_ENV !== "production";
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    // Styles cannot run code. The chatbot canvas positions its blocks with style attributes.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${live} ${live.replace(/^http/, "ws")}`,
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}
export const config = {
  matcher: [
    {
      source: "/((?!api/|_next/static|_next/image).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
