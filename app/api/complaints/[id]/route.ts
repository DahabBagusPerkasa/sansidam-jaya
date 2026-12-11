import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin } from "@/lib/admin-auth";
import { deleteComplaint, updateComplaintTask } from "@/lib/complaints";

type RouteContext = { params: Promise<{ id: string }> };

function isSameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

function parseId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 403 }
    );
  }

  const id = parseId((await context.params).id);
  if (id === null) {
    return NextResponse.json(
      { error: "Pengaduan tidak ditemukan." },
      { status: 404 }
    );
  }

  try {
    const admin = await getSignedInAdmin();
    if (!admin) {
      return NextResponse.json(
        { error: "Sesi Anda telah berakhir. Silakan login kembali." },
        { status: 401 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Status pengaduan tidak valid." },
        { status: 400 }
      );
    }

    if (
      typeof body !== "object" ||
      body === null ||
      !("task" in body) ||
      typeof body.task !== "boolean"
    ) {
      return NextResponse.json(
        { error: "Status pengaduan tidak valid." },
        { status: 400 }
      );
    }

    const complaint = await updateComplaintTask(id, body.task);
    if (!complaint) {
      return NextResponse.json(
        { error: "Pengaduan tidak ditemukan." },
        { status: 404 }
      );
    }
    return NextResponse.json({ complaint });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not update complaint status.", error);
    return NextResponse.json(
      { error: "Status pengaduan belum dapat diperbarui." },
      { status: 503 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 403 }
    );
  }

  const id = parseId((await context.params).id);
  if (id === null) {
    return NextResponse.json(
      { error: "Pengaduan tidak ditemukan." },
      { status: 404 }
    );
  }

  try {
    const admin = await getSignedInAdmin();
    if (!admin) {
      return NextResponse.json(
        { error: "Sesi Anda telah berakhir. Silakan login kembali." },
        { status: 401 }
      );
    }

    const deleted = await deleteComplaint(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Pengaduan tidak ditemukan." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not delete complaint.", error);
    return NextResponse.json(
      { error: "Pengaduan belum dapat dihapus. Periksa konfigurasi Supabase." },
      { status: 503 }
    );
  }
}
