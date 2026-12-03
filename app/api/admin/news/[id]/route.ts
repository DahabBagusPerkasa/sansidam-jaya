import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin } from "@/lib/admin-auth";
import {
  deleteNews,
  HomepageNewsLimitError,
  updateNews,
  validateNewsInput,
} from "@/lib/news";

function isSameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

function parseId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

async function requireAdmin() {
  const admin = await getSignedInAdmin();
  if (!admin) {
    return NextResponse.json(
      { error: "Sesi Anda telah berakhir. Silakan login kembali." },
      { status: 401 }
    );
  }
  return null;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 403 }
    );
  }

  const id = parseId((await context.params).id);
  if (id === null) {
    return NextResponse.json({ error: "ID berita tidak valid." }, { status: 400 });
  }

  try {
    const authError = await requireAdmin();
    if (authError) return authError;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Data berita tidak valid." },
        { status: 400 }
      );
    }

    const parsed = validateNewsInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const news = await updateNews(id, parsed.input);
    if (!news) {
      return NextResponse.json(
        { error: "Berita tidak ditemukan." },
        { status: 404 }
      );
    }
    return NextResponse.json({ news });
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof HomepageNewsLimitError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Could not update news.", error);
    return NextResponse.json(
      { error: "Berita belum dapat diperbarui. Periksa konfigurasi Supabase." },
      { status: 503 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 403 }
    );
  }

  const id = parseId((await context.params).id);
  if (id === null) {
    return NextResponse.json({ error: "ID berita tidak valid." }, { status: 400 });
  }

  try {
    const authError = await requireAdmin();
    if (authError) return authError;

    const deleted = await deleteNews(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Berita tidak ditemukan." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not delete news.", error);
    return NextResponse.json(
      { error: "Berita belum dapat dihapus. Periksa konfigurasi Supabase." },
      { status: 503 }
    );
  }
}
