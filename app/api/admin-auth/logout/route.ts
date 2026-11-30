import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_CHALLENGE_COOKIE,
  ADMIN_SESSION_COOKIE,
  endAdminSessionByCookie,
} from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }

  const response = new NextResponse(null, { status: 204 });
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;

  if (token) {
    try {
      await endAdminSessionByCookie(token);
    } catch (error) {
      console.error("Could not close admin session in Supabase.", error);
    }
  }

  for (const name of [ADMIN_SESSION_COOKIE, ADMIN_CHALLENGE_COOKIE]) {
    response.cookies.set(name, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
  return response;
}
