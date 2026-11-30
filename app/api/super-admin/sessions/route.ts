import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import {
  deactivateSessionById,
  listAdminSessions,
  requireSuperAdminSession,
} from "@/lib/admin-auth";

function isSameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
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

    const sessions = await listAdminSessions();
    return NextResponse.json(
      {
        sessions,
        currentSessionId: auth.session.session.id,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load admin sessions.", error);
    const message =
      error instanceof Error && error.message.includes("admin_sessions")
        ? error.message
        : "Gagal memuat data tracking login.";
    return NextResponse.json(
      { error: message },
      { status: 503, headers: { "Cache-Control": "no-store" } }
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
      !("sessionId" in body) ||
      typeof body.sessionId !== "string" ||
      body.sessionId.trim().length < 10
    ) {
      return NextResponse.json(
        { error: "ID sesi tidak valid." },
        { status: 400 }
      );
    }

    const sessionId = body.sessionId.trim();
    if (sessionId === auth.session.session.id) {
      return NextResponse.json(
        { error: "Gunakan tombol Keluar untuk mengakhiri sesi Anda sendiri." },
        { status: 400 }
      );
    }

    const closed = await deactivateSessionById(sessionId);
    if (!closed) {
      return NextResponse.json(
        { error: "Sesi belum dapat diakhiri." },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not terminate admin session.", error);
    return NextResponse.json(
      { error: "Gagal mengakhiri sesi pengelola." },
      { status: 503 }
    );
  }
}
