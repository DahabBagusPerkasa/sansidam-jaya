import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import {
  deactivateSessionsByEmail,
  listAllAdmins,
  requireSuperAdminSession,
  supabaseServiceFetch,
  type AdminRole,
} from "@/lib/admin-auth";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isSameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

function isValidRole(value: unknown): value is AdminRole {
  return value === "admin" || value === "super-admin";
}

function validateUserFields(input: {
  nama: unknown;
  email: unknown;
  role: unknown;
}):
  | { ok: true; nama: string; email: string; role: AdminRole }
  | { ok: false; error: string } {
  if (
    typeof input.nama !== "string" ||
    typeof input.email !== "string" ||
    !isValidRole(input.role)
  ) {
    return { ok: false, error: "Data user tidak valid." };
  }

  const nama = input.nama.trim();
  const email = input.email.trim().toLowerCase();

  if (nama.length < 2 || nama.length > 120) {
    return { ok: false, error: "Nama harus berisi 2 sampai 120 karakter." };
  }
  if (email.length > 254 || !EMAIL_REGEX.test(email)) {
    return { ok: false, error: "Format email tidak valid." };
  }

  return { ok: true, nama, email, role: input.role };
}

function getPermissionErrorMessage(status: number, bodyText: string): string {
  if (status === 401 || status === 403 || bodyText.includes("42501")) {
    return "Supabase menolak perubahan tabel public.user. Pastikan service_role memiliki izin SELECT, INSERT, UPDATE, DELETE.";
  }
  return `Operasi user gagal di Supabase (HTTP ${status}).`;
}

export async function GET() {
  try {
    const auth = await requireSuperAdminSession();
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    const users = await listAllAdmins();
    return NextResponse.json(
      { users },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load users.", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar user." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 403 }
    );
  }

  try {
    const auth = await requireSuperAdminSession();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Permintaan tidak valid." },
        { status: 400 }
      );
    }

    if (typeof body !== "object" || body === null) {
      return NextResponse.json(
        { error: "Permintaan tidak valid." },
        { status: 400 }
      );
    }

    const record = body as Record<string, unknown>;
    const parsed = validateUserFields({
      nama: record.nama,
      email: record.email,
      role: record.role,
    });
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    if (
      typeof record.password !== "string" ||
      record.password.length < 4 ||
      record.password.length > 256
    ) {
      return NextResponse.json(
        { error: "Password harus berisi 4 sampai 256 karakter." },
        { status: 400 }
      );
    }

    const existing = await listAllAdmins();
    if (
      existing.some(
        (u) => u.nama.trim().toLowerCase() === parsed.nama.toLowerCase()
      )
    ) {
      return NextResponse.json(
        { error: "Nama user sudah digunakan." },
        { status: 409 }
      );
    }
    if (
      existing.some((u) => u.email.trim().toLowerCase() === parsed.email)
    ) {
      return NextResponse.json(
        { error: "Email user sudah terdaftar." },
        { status: 409 }
      );
    }

    const response = await supabaseServiceFetch("user", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        nama: parsed.nama,
        email: parsed.email,
        role: parsed.role,
        password: record.password,
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return NextResponse.json(
        { error: getPermissionErrorMessage(response.status, text) },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        user: {
          nama: parsed.nama,
          email: parsed.email,
          role: parsed.role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Could not create admin user.", error);
    return NextResponse.json(
      { error: "Gagal menambahkan user." },
      { status: 503 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 403 }
    );
  }

  try {
    const auth = await requireSuperAdminSession();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Permintaan tidak valid." },
        { status: 400 }
      );
    }

    if (typeof body !== "object" || body === null) {
      return NextResponse.json(
        { error: "Permintaan tidak valid." },
        { status: 400 }
      );
    }

    const record = body as Record<string, unknown>;
    if (
      typeof record.originalEmail !== "string" ||
      record.originalEmail.trim().length === 0
    ) {
      return NextResponse.json(
        { error: "Target user tidak valid." },
        { status: 400 }
      );
    }

    const originalEmail = record.originalEmail.trim().toLowerCase();
    const parsed = validateUserFields({
      nama: record.nama,
      email: record.email,
      role: record.role,
    });
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const hasNewPassword =
      typeof record.password === "string" && record.password.length > 0;
    if (
      hasNewPassword &&
      ((record.password as string).length < 4 ||
        (record.password as string).length > 256)
    ) {
      return NextResponse.json(
        { error: "Password baru harus berisi 4 sampai 256 karakter." },
        { status: 400 }
      );
    }

    if (
      originalEmail === auth.session.admin.email.toLowerCase() &&
      parsed.role !== "super-admin"
    ) {
      return NextResponse.json(
        {
          error:
            "Role akun Super-admin yang sedang aktif tidak dapat diturunkan menjadi Admin.",
        },
        { status: 400 }
      );
    }

    const existing = await listAllAdmins();
    const targetUser = existing.find(
      (u) => u.email.trim().toLowerCase() === originalEmail
    );
    if (!targetUser) {
      return NextResponse.json(
        { error: "User tidak ditemukan." },
        { status: 404 }
      );
    }

    const others = existing.filter(
      (u) => u.email.trim().toLowerCase() !== originalEmail
    );
    if (
      others.some(
        (u) => u.nama.trim().toLowerCase() === parsed.nama.toLowerCase()
      )
    ) {
      return NextResponse.json(
        { error: "Nama user sudah digunakan oleh akun lain." },
        { status: 409 }
      );
    }
    if (others.some((u) => u.email.trim().toLowerCase() === parsed.email)) {
      return NextResponse.json(
        { error: "Email user sudah digunakan oleh akun lain." },
        { status: 409 }
      );
    }

    const updatePayload: Record<string, string> = {
      nama: parsed.nama,
      email: parsed.email,
      role: parsed.role,
    };
    if (hasNewPassword) {
      updatePayload.password = record.password as string;
    }

    const query = new URLSearchParams({ email: `eq.${targetUser.email}` });
    const response = await supabaseServiceFetch(`user?${query}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify(updatePayload),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return NextResponse.json(
        { error: getPermissionErrorMessage(response.status, text) },
        { status: 502 }
      );
    }

    // Keep active tracking rows aligned with updated user details
    const sessionQuery = new URLSearchParams({
      user_email: `eq.${targetUser.email}`,
      is_active: "eq.true",
    });
    await supabaseServiceFetch(`admin_sessions?${sessionQuery}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        user_email: parsed.email,
        user_nama: parsed.nama,
        user_role: parsed.role,
      }),
    }).catch(() => {});

    return NextResponse.json({
      user: {
        nama: parsed.nama,
        email: parsed.email,
        role: parsed.role,
      },
    });
  } catch (error) {
    console.error("Could not update admin user.", error);
    return NextResponse.json(
      { error: "Gagal memperbarui data user." },
      { status: 503 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 403 }
    );
  }

  try {
    const auth = await requireSuperAdminSession();
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Permintaan tidak valid." },
        { status: 400 }
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("email" in body) ||
      typeof body.email !== "string" ||
      body.email.trim().length === 0
    ) {
      return NextResponse.json(
        { error: "Email user tidak valid." },
        { status: 400 }
      );
    }

    const targetEmail = body.email.trim().toLowerCase();
    if (targetEmail === auth.session.admin.email.toLowerCase()) {
      return NextResponse.json(
        { error: "Anda tidak dapat menghapus akun yang sedang digunakan." },
        { status: 400 }
      );
    }

    const existing = await listAllAdmins();
    const targetUser = existing.find(
      (u) => u.email.trim().toLowerCase() === targetEmail
    );
    if (!targetUser) {
      return NextResponse.json(
        { error: "User tidak ditemukan." },
        { status: 404 }
      );
    }

    await deactivateSessionsByEmail(targetUser.email).catch(() => {});

    const query = new URLSearchParams({ email: `eq.${targetUser.email}` });
    const response = await supabaseServiceFetch(`user?${query}`, {
      method: "DELETE",
      headers: {
        Prefer: "return=minimal",
      },
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return NextResponse.json(
        { error: getPermissionErrorMessage(response.status, text) },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not delete admin user.", error);
    return NextResponse.json(
      { error: "Gagal menghapus user." },
      { status: 503 }
    );
  }
}
