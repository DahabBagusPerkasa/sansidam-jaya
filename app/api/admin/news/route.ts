import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin } from "@/lib/admin-auth";
import {
  createNews,
  HomepageNewsLimitError,
  listNews,
  validateNewsInput,
} from "@/lib/news";

function isSameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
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

export async function GET() {
  try {
    const authError = await requireAdmin();
    if (authError) return authError;

    const news = await listNews();
    return NextResponse.json(
      { news },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load admin news.", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar berita." },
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

    const news = await createNews(parsed.input);
    return NextResponse.json({ news }, { status: 201 });
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof HomepageNewsLimitError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Could not create news.", error);
    return NextResponse.json(
      { error: "Berita belum dapat disimpan. Periksa konfigurasi Supabase." },
      { status: 503 }
    );
  }
}
