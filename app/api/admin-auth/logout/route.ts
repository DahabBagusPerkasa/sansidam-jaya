import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_CHALLENGE_COOKIE,
  ADMIN_SESSION_COOKIE,
  getSupabaseAuthConfig,
} from "@/lib/admin-auth";

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }

  const response = new NextResponse(null, { status: 204 });
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;

  if (token) {
    try {
      const { url, anonKey } = await getSupabaseAuthConfig();
      const logoutResponse = await fetch(`${url}/auth/v1/logout`, {
        method: "POST",
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });
      if (!logoutResponse.ok) {
        console.error(
          `Supabase logout failed with status ${logoutResponse.status}.`
        );
      }
    } catch (error) {
      console.error("Could not revoke the Supabase session.", error);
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
