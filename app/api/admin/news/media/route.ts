import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin, supabaseStorageFetch } from "@/lib/admin-auth";
import { getNewsMediaUrl } from "@/lib/news";
import type { NewsMedia } from "@/lib/news-types";

const MAX_FILE_BYTES = 30 * 1024 * 1024;
const MIME_BY_EXTENSION: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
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

function getAllowedMediaType(path: string): string | null {
  const extension = path.split(".").pop()?.toLowerCase();
  return extension ? MIME_BY_EXTENSION[extension] ?? null : null;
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

export async function GET() {
  try {
    const authError = await requireAdmin();
    if (authError) return authError;

    const response = await supabaseStorageFetch("object/list/konten-berita", {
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
      const path = object.name;
      const expectedType = getAllowedMediaType(path);
      if (!expectedType) return [];
      const metadata = object.metadata;
      const rawContentType = metadata?.mimetype;
      const contentType =
        typeof rawContentType === "string"
          ? rawContentType === "image/jpg"
            ? "image/jpeg"
            : rawContentType
          : null;
      if (contentType && contentType !== expectedType) return [];
      return [
        {
          path,
          url: getNewsMediaUrl(path) ?? "",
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
    console.error("Could not list news media.", error);
    return NextResponse.json(
      { error: "Gagal memuat media bucket konten-berita." },
      { status: 503 }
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
        { error: "Pilih file PNG, JPEG, atau MP4." },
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
    if (!expectedType || file.type !== expectedType) {
      return NextResponse.json(
        { error: "Format file harus PNG, JPEG, atau MP4." },
        { status: 415 }
      );
    }

    const safeBaseName =
      file.name
        .replace(/\.[^.]+$/, "")
        .normalize("NFKD")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 60) || "berita";
    const path = `${Date.now()}-${randomUUID()}-${safeBaseName}.${extension}`;
    const response = await supabaseStorageFetch(
      `object/konten-berita/${encodeURIComponent(path)}`,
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
        { error: "File belum dapat diunggah ke bucket konten-berita." },
        { status: 502 }
      );
    }

    return NextResponse.json(
      { path, url: getNewsMediaUrl(path), contentType: expectedType },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not upload news media.", error);
    return NextResponse.json(
      { error: "File belum dapat diunggah. Periksa konfigurasi bucket Supabase." },
      { status: 503 }
    );
  }
}
