import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin } from "@/lib/admin-auth";
import {
  createVisualContent,
  getVisualAssetPath,
  getVisualCollection,
  getVisualContentMetadata,
  HomepageGalleryLimitError,
  listVisualContent,
} from "@/lib/visual-content";
import { validateMediaPathList } from "@/lib/media-assets";

type RouteContext = { params: Promise<{ collection: string }> };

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

export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  const collection = getVisualCollection((await context.params).collection);
  if (!collection) {
    return NextResponse.json({ error: "Konten tidak ditemukan." }, { status: 404 });
  }

  try {
    const items = await listVisualContent(collection);
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error(`Could not load public ${collection} content.`, error);
    return NextResponse.json(
      { error: `Konten ${collection} belum dapat dimuat.` },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext
) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Permintaan tidak valid." },
      { status: 403 }
    );
  }

  const collection = getVisualCollection((await context.params).collection);
  if (!collection) {
    return NextResponse.json({ error: "Konten tidak ditemukan." }, { status: 404 });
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

    const rawAssetPaths =
      typeof body === "object" && body !== null && "assetPaths" in body
        ? body.assetPaths
        : typeof body === "object" && body !== null && "assetPath" in body
          ? [body.assetPath]
          : null;
    const assets = validateMediaPathList(rawAssetPaths, (path) =>
      typeof path === "string" ? getVisualAssetPath(path, collection) : null
    );
    if ("error" in assets || assets.paths.length === 0) {
      return NextResponse.json(
        { error: "error" in assets ? assets.error : "Pilih media dari bucket yang sesuai." },
        { status: 400 }
      );
    }

    const metadata = getVisualContentMetadata(body, collection);
    if (!metadata) {
      return NextResponse.json(
        { error: "Isi nama galeri dan pilih apakah galeri tampil di beranda." },
        { status: 400 }
      );
    }

    const item = await createVisualContent(collection, assets.paths, metadata);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof HomepageGalleryLimitError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error(`Could not create ${collection} content.`, error);
    return NextResponse.json(
      { error: `Konten ${collection} belum dapat disimpan.` },
      { status: 503 }
    );
  }
}
