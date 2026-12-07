import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_CHALLENGE_COOKIE,
  ADMIN_DEVICE_COOKIE,
  ADMIN_SESSION_COOKIE,
  AdminDeviceLimitError,
  createAdminSession,
  getSupabaseAuthConfig,
  getSignedInSession,
  lookupAdminByEmail,
  readChallengeToken,
  resolveAdminDeviceIdentity,
} from "@/lib/admin-auth";
import {
  ADMIN_DEVICE_SECONDS,
  ADMIN_OTP_LENGTH,
  ADMIN_SESSION_SECONDS,
} from "@/lib/admin-auth-constants";

function isSameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

function getClientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || null;
  return request.headers.get("x-real-ip");
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }

  const challengeToken = request.cookies.get(ADMIN_CHALLENGE_COOKIE)?.value;
  const challenge = challengeToken ? readChallengeToken(challengeToken) : null;
  if (!challenge) {
    return NextResponse.json(
      { error: "Kode salah atau sudah kedaluwarsa. Periksa email atau minta kode baru." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Kode verifikasi tidak valid." }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("kode" in body) ||
    typeof body.kode !== "string" ||
    !new RegExp(`^\\d{${ADMIN_OTP_LENGTH}}$`).test(body.kode)
  ) {
    return NextResponse.json(
      { error: `Masukkan kode ${ADMIN_OTP_LENGTH} digit.` },
      { status: 400 }
    );
  }

  try {
    const { url, anonKey } = await getSupabaseAuthConfig();
    const response = await fetch(`${url}/auth/v1/verify`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: challenge.email,
        token: body.kode,
        type: "email",
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Kode salah atau sudah kedaluwarsa. Periksa email atau minta kode baru." },
        { status: 401 }
      );
    }

    const session: unknown = await response.json();
    if (
      typeof session !== "object" ||
      session === null ||
      !("access_token" in session) ||
      typeof session.access_token !== "string" ||
      !("expires_in" in session) ||
      typeof session.expires_in !== "number" ||
      !("user" in session) ||
      typeof session.user !== "object" ||
      session.user === null ||
      !("email" in session.user) ||
      typeof session.user.email !== "string" ||
      session.user.email.toLowerCase() !== challenge.email.toLowerCase()
    ) {
      return NextResponse.json(
        { error: "Sesi Supabase tidak valid. Silakan mulai kembali." },
        { status: 401 }
      );
    }

    const records = await lookupAdminByEmail(challenge.email);
    if (records.length !== 1 || records[0].role !== challenge.role) {
      return NextResponse.json(
        { error: "Akses tidak lagi terdaftar. Silakan hubungi pengelola." },
        { status: 403 }
      );
    }

    const existingSession = await getSignedInSession();
    if (
      existingSession &&
      existingSession.admin.email.toLowerCase() === records[0].email.toLowerCase() &&
      existingSession.admin.role === records[0].role
    ) {
      const response = NextResponse.json({
        redirectTo:
          records[0].role === "super-admin" ? "/super-admin" : "/admin",
        resumed: true,
      });
      response.cookies.set(ADMIN_CHALLENGE_COOKIE, "", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
      return response;
    }

    const device = resolveAdminDeviceIdentity(
      request.cookies.get(ADMIN_DEVICE_COOKIE)?.value
    );
    const createdSession = await createAdminSession({
      email: records[0].email,
      nama: records[0].nama,
      role: records[0].role,
      deviceIdHash: device.deviceIdHash,
      userAgent: request.headers.get("user-agent"),
      ipAddress: getClientIp(request),
    });

    const destination =
      records[0].role === "super-admin" ? "/super-admin" : "/admin";
    const nextResponse = NextResponse.json({ redirectTo: destination });
    nextResponse.cookies.set(
      ADMIN_SESSION_COOKIE,
      createdSession.cookieValue,
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: ADMIN_SESSION_SECONDS,
      }
    );
    nextResponse.cookies.set(ADMIN_DEVICE_COOKIE, device.cookieValue, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ADMIN_DEVICE_SECONDS,
    });
    nextResponse.cookies.set(ADMIN_CHALLENGE_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return nextResponse;
  } catch (error) {
    console.error("Could not verify admin OTP.", error);
    if (error instanceof AdminDeviceLimitError) {
      const response = NextResponse.json(
        { error: error.message },
        { status: 409 }
      );
      response.cookies.set(ADMIN_CHALLENGE_COOKIE, "", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      });
      return response;
    }
    const errorMessage =
      error instanceof Error && error.message.includes("admin_sessions")
        ? error.message
        : "Layanan verifikasi sedang bermasalah. Coba beberapa saat lagi.";
    return NextResponse.json({ error: errorMessage }, { status: 503 });
  }
}
