import { NextRequest, NextResponse } from "next/server";
import { decrypt } from "@/lib/session";

const publicRoutes = ["/login", "/login/verify", "/login/authenticator", "/login/new-password", "/setup"];
// Open to everyone, signed in to the staff app or not: client review pages check their own private
// token, and the client portal has its own separate sign-in.
const openPrefixes = ["/review/", "/portal", "/careers", "/enquire"];

export default async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (openPrefixes.some((prefix) => path.startsWith(prefix))) return NextResponse.next();
  const isPublicRoute = publicRoutes.includes(path);

  const cookie = req.cookies.get("session")?.value;
  const session = await decrypt(cookie);
  const isAuthed = Boolean(session?.userId);

  if (!isPublicRoute && !isAuthed) {
    return NextResponse.redirect(new URL("/login", req.nextUrl));
  }

  if (isPublicRoute && isAuthed) {
    return NextResponse.redirect(new URL("/dashboard", req.nextUrl));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|.*\\.png$|favicon.ico|pdf.worker.min.js).*)"],
};
