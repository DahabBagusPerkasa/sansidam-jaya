import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { ADMIN_SESSION_COOKIE, getSignedInSession } from "@/lib/admin-auth";

export async function GET(request: NextRequest) {
  try {
    const signedIn = await getSignedInSession();
    if (!signedIn) {
      const response = NextResponse.json(
        { authenticated: false },
        { headers: { "Cache-Control": "no-store" } }
      );
      if (request.cookies.has(ADMIN_SESSION_COOKIE)) {
        response.cookies.set(ADMIN_SESSION_COOKIE, "", {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: 0,
        });
      }
      return response;
    }

    return NextResponse.json(
      {
        authenticated: true,
        role: signedIn.admin.role,
        redirectTo:
          signedIn.admin.role === "super-admin" ? "/super-admin" : "/admin",
        expiresAt: signedIn.session.expiresAt,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not check admin session for hidden login shortcut.", error);
    return NextResponse.json(
      { error: "Sesi belum dapat diperiksa." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
