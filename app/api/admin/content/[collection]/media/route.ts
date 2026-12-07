import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin, supabaseStorageFetch } from "@/lib/admin-auth";
import { getStoragePublicUrl } from "@/lib/storage-media";
import {
  getVisualAssetPath,
  getVisualBucket,
  getVisualCollection,
} from "@/lib/visual-content";
import type { NewsMedia } from "@/lib/news-types";

type RouteContext = { params: Promise<{ collection: string }> };

const MAX_FILE_BYTES = 30 * 1024 * 1024;
const MIME_BY_EXTENSION: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  mp4: "video/mp4",
};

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

function isStorageObject(
  value: unknown
): value is { name: string; metadata?: { mimetype?: unknown; size?: unknown } } {
  return (
    typeof value === "object" &&
    value !== null &&
    "name" in value &&
    typeof value.name === "string" &&
    (!("metadata" in value) ||
      value.metadata === null ||
      (typeof value.metadata === "object" &&
        (!("mimetype" in value.metadata) ||
          typeof value.metadata.mimetype === "string") &&
        (!("size" in value.metadata) ||
          typeof value.metadata.size === "number")))
  );
}

export async function GET(
  _request: NextRequest,
  context: RouteContext
) {
  const collection = getVisualCollection((await context.params).collection);
  if (!collection) {
    return NextResponse.json({ error: "Bucket tidak ditemukan." }, { status: 404 });
  }

  try {
    const authError = await requireAdmin();
    if (authError) return authError;

    const bucket = getVisualBucket(collection);
    const response = await supabaseStorageFetch(`object/list/${bucket}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prefix: "",
        limit: 1000,
        offset: 0,
        sortBy: { column: "name", order: "asc" },
      }),
    });
    if (!response.ok) {
      throw new Error(
        `Supabase Storage list failed with status ${response.status}.`
      );
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || !payload.every(isStorageObject)) {
      throw new Error("Supabase Storage returned an invalid object list.");
    }

    const media: NewsMedia[] = payload.flatMap((object) => {
      const path = getVisualAssetPath(object.name, collection);
      if (!path) return [];

      const metadata = object.metadata;
      const rawContentType = metadata?.mimetype;
      const contentType =
        typeof rawContentType === "string"
          ? rawContentType === "image/jpg"
            ? "image/jpeg"
            : rawContentType
          : null;
      const extension = path.split(".").pop()?.toLowerCase();
      const expectedType = extension ? MIME_BY_EXTENSION[extension] : null;
      if (!expectedType) return [];
      if (contentType && contentType !== expectedType) return [];

      return [
        {
          path,
          url: getStoragePublicUrl(path, getVisualBucket(collection)) ?? "",
          contentType: contentType || expectedType,
          size: typeof metadata?.size === "number" ? metadata.size : null,
        },
      ];
    });

    return NextResponse.json(
      { media },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error(`Could not list ${collection} media.`, error);
    return NextResponse.json(
      { error: `Gagal memuat media bucket ${getVisualBucket(collection)}.` },
      { status: 503 }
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
    return NextResponse.json({ error: "Bucket tidak ditemukan." }, { status: 404 });
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_FILE_BYTES + 1024 * 1024) {
    return NextResponse.json(
      { error: "File terlalu besar. Batas ukuran adalah 30 MB." },
      { status: 413 }
    );
  }

  try {
    const authError = await requireAdmin();
    if (authError) return authError;

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        {
          error:
            collection === "hero"
              ? "Pilih gambar PNG atau JPEG."
              : "Pilih gambar PNG, JPEG, WebP, atau video MP4.",
        },
        { status: 400 }
      );
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File terlalu besar. Batas ukuran adalah 30 MB." },
        { status: 413 }
      );
    }

    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    const expectedType = MIME_BY_EXTENSION[extension];
    const allowedForCollection =
      collection !== "hero" || ["png", "jpg", "jpeg"].includes(extension);
    if (!expectedType || !allowedForCollection || file.type !== expectedType) {
      return NextResponse.json(
        {
          error:
            collection === "hero"
              ? "Format banner hero harus PNG atau JPEG."
              : "Format file harus PNG, JPEG, WebP, atau MP4.",
        },
        { status: 415 }
      );
    }

    const safeBaseName =
      file.name
        .replace(/\.[^.]+$/, "")
        .normalize("NFKD")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || collection;
    const path = `${Date.now()}-${randomUUID()}-${safeBaseName}.${extension}`;
    const bucket = getVisualBucket(collection);
    const response = await supabaseStorageFetch(
      `object/${bucket}/${encodeURIComponent(path)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": expectedType,
          "x-upsert": "false",
        },
        body: Buffer.from(await file.arrayBuffer()),
      }
    );
    if (!response.ok) {
      const details = await response.text().catch(() => "");
      console.error(
        `Supabase Storage upload failed (HTTP ${response.status}).`,
        details
      );
      return NextResponse.json(
        { error: `File belum dapat diunggah ke bucket ${bucket}.` },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        path,
        url: getStoragePublicUrl(path, bucket),
        contentType: expectedType,
      },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error(`Could not upload ${collection} media.`, error);
    return NextResponse.json(
      { error: `File belum dapat diunggah ke bucket ${getVisualBucket(collection)}.` },
      { status: 503 }
    );
  }
}
