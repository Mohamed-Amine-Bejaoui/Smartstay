import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const PROTECTED = ["/favorites"];

export async function middleware(req: NextRequest) {
  if (!PROTECTED.some((p) => req.nextUrl.pathname.startsWith(p))) return NextResponse.next();
  const token = req.cookies.get("session")?.value;
  try {
    if (!token) throw new Error();
    await jwtVerify(token, new TextEncoder().encode(process.env.AUTH_SECRET!));
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL(`/login?suite=${encodeURIComponent(req.nextUrl.pathname)}`, req.url));
  }
}

export const config = { matcher: ["/favorites/:path*"] };
