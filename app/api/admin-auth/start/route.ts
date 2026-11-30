import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_CHALLENGE_COOKIE,
  createChallengeToken,
  getSupabaseAuthConfig,
  lookupAdminCredentialsByName,
  verifyAdminPassword,
} from "@/lib/admin-auth";
import { ADMIN_CHALLENGE_SECONDS } from "@/lib/admin-auth-constants";

function isSameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

function clearChallengeCookie(response: NextResponse): NextResponse {
  response.cookies.set(ADMIN_CHALLENGE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

function safeDiagnostic(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted-email]")
    .replace(/(password|token|secret)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .slice(0, 240);
}

async function getAuthErrorDetails(
  response: Response
): Promise<{ code?: string; message?: string }> {
  const body = await response.text();
  try {
    const payload: unknown = JSON.parse(body);
    if (typeof payload !== "object" || payload === null) return {};

    const details = payload as Record<string, unknown>;
    return {
      code: safeDiagnostic(details.code ?? details.error_code),
      message: safeDiagnostic(
        details.msg ?? details.message ?? details.error_description
      ),
    };
  } catch {
    return { message: "Supabase Auth returned a non-JSON error response." };
  }
}

function getOtpErrorMessage(status: number, code?: string): string {
  if (code === "email_address_not_authorized") {
    return "SMTP bawaan Supabase hanya mengirim ke alamat anggota organisasi. Atur Custom SMTP untuk email admin.";
  }
  if (code === "captcha_failed") {
    return "Supabase menolak CAPTCHA. Hubungkan token CAPTCHA ke form atau nonaktifkan CAPTCHA Auth.";
  }
  if (status === 429) {
    return "Terlalu banyak permintaan kode. Tunggu sebentar sebelum mencoba lagi.";
  }
  if (status === 400 || status === 422) {
    return "Supabase menolak OTP. Periksa CAPTCHA, izin pendaftaran Email, dan apakah akun Auth sudah tersedia.";
  }
  if (status === 500) {
    return "Supabase Auth mengalami HTTP 500. Periksa Authentication Logs untuk memastikan apakah masalahnya SMTP atau database.";
  }
  return "Supabase gagal mengirim OTP. Periksa konfigurasi SMTP/email dan log Auth.";
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("nama" in body) ||
    typeof body.nama !== "string" ||
    !("password" in body) ||
    typeof body.password !== "string"
  ) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const nama = body.nama.trim();
  const password = body.password;
  if (nama.length < 2 || nama.length > 120 || password.length < 1 || password.length > 256) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  try {
    const records = await lookupAdminCredentialsByName(nama);
    if (records.length === 0) {
      return clearChallengeCookie(
        NextResponse.json(
          { error: "Nama atau password tidak sesuai." },
          { status: 401 }
        )
      );
    }
    if (records.length !== 1 || !records[0].email) {
      return clearChallengeCookie(
        NextResponse.json(
          { error: "Data pengelola tidak unik. Hubungi administrator sistem." },
          { status: 409 }
        )
      );
    }

    const storedPassword = records[0].password;
    if (
      typeof storedPassword !== "string" ||
      storedPassword.length === 0 ||
      !verifyAdminPassword(password, storedPassword)
    ) {
      return clearChallengeCookie(
        NextResponse.json(
          { error: "Nama atau password tidak sesuai." },
          { status: 401 }
        )
      );
    }

    const { url, anonKey } = await getSupabaseAuthConfig();
    const role = records[0].role;
    const challenge = createChallengeToken(records[0].email, role);
    const otpResponse = await fetch(`${url}/auth/v1/otp`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: records[0].email, create_user: true }),
      cache: "no-store",
    });

    if (!otpResponse.ok) {
      const details = await getAuthErrorDetails(otpResponse);
      console.error(
        `Supabase OTP request failed (HTTP ${otpResponse.status}, code=${details.code ?? "unknown"}): ${details.message ?? "no message"}`
      );
      return clearChallengeCookie(
        NextResponse.json(
          { error: getOtpErrorMessage(otpResponse.status, details.code) },
          { status: 502 }
        )
      );
    }

    const response = NextResponse.json({
      message: "Permintaan kode diterima. Periksa inbox dan folder spam email terdaftar.",
      expiresAt: challenge.expiresAt,
      serverNow: Date.now(),
    });
    response.cookies.set(
      ADMIN_CHALLENGE_COOKIE,
      challenge.token,
      {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: ADMIN_CHALLENGE_SECONDS,
      }
    );
    return response;
  } catch (error) {
    console.error("Could not start admin OTP sign-in.", error);
    return clearChallengeCookie(
      NextResponse.json(
        { error: "Pemeriksaan Supabase gagal. Pastikan URL, API key, dan koneksi database benar." },
        { status: 503 }
      )
    );
  }
}
