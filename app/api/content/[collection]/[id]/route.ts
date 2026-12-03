import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin } from "@/lib/admin-auth";
import {
  deleteVisualContent,
  getVisualAssetPath,
  getVisualCollection,
  getVisualContentMetadata,
  HomepageGalleryLimitError,
  updateVisualContent,
} from "@/lib/visual-content";

type RouteContext = {
  params: Promise<{ collection: string; id: string }>;
};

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
  context: RouteContext
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 403 }
    );
  }

  const params = await context.params;
  const collection = getVisualCollection(params.collection);
  const id = parseId(params.id);
  if (!collection || id === null) {
    return NextResponse.json(
      { error: "Konten tidak ditemukan." },
      { status: 404 }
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
        { error: "Data media tidak valid." },
        { status: 400 }
      );
    }

    const assetPath =
      typeof body === "object" && body !== null && "assetPath" in body
        ? getVisualAssetPath(body.assetPath, collection)
        : null;
    if (!assetPath) {
      return NextResponse.json(
        { error: "Pilih gambar dari bucket yang sesuai." },
        { status: 400 }
      );
    }

    const metadata = getVisualContentMetadata(body, collection);
    if (!metadata) {
      return NextResponse.json(
        { error: "Isi nama foto dan pilih apakah foto tampil di beranda." },
        { status: 400 }
      );
    }

    const item = await updateVisualContent(
      collection,
      id,
      assetPath,
      metadata
    );
    if (!item) {
      return NextResponse.json(
        { error: "Konten tidak ditemukan." },
        { status: 404 }
      );
    }
    return NextResponse.json({ item });
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof HomepageGalleryLimitError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error(`Could not update ${collection} content.`, error);
    return NextResponse.json(
      { error: `Konten ${collection} belum dapat diperbarui.` },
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

  const params = await context.params;
  const collection = getVisualCollection(params.collection);
  const id = parseId(params.id);
  if (!collection || id === null) {
    return NextResponse.json(
      { error: "Konten tidak ditemukan." },
      { status: 404 }
    );
  }

  try {
    const authError = await requireAdmin();
    if (authError) return authError;

    const deleted = await deleteVisualContent(collection, id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Konten tidak ditemukan." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    unstable_rethrow(error);
    console.error(`Could not delete ${collection} content.`, error);
    return NextResponse.json(
      { error: `Konten ${collection} belum dapat dihapus.` },
      { status: 503 }
    );
  }
}
