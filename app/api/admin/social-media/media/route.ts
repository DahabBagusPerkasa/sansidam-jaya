import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin, supabaseStorageFetch } from "@/lib/admin-auth";
import { getStoragePublicUrl } from "@/lib/storage-media";
import { getSocialMediaIconPath } from "@/lib/social-media";
import type { NewsMedia } from "@/lib/news-types";

const BUCKET = "media-sosial";
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MIME_BY_EXTENSION: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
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

export async function GET() {
  try {
    const authError = await requireAdmin();
    if (authError) return authError;
    const response = await supabaseStorageFetch(`object/list/${BUCKET}`, {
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
      throw new Error(`Supabase Storage list failed with status ${response.status}.`);
    }
    const payload: unknown = await response.json();
    if (
      !Array.isArray(payload) ||
      !payload.every(
        (item) =>
          typeof item === "object" &&
          item !== null &&
          "name" in item &&
          typeof item.name === "string" &&
          (!("metadata" in item) ||
            item.metadata === null ||
            (typeof item.metadata === "object" &&
              (!("mimetype" in item.metadata) ||
                typeof item.metadata.mimetype === "string") &&
              (!("size" in item.metadata) ||
                typeof item.metadata.size === "number")))
      )
    ) {
      throw new Error("Supabase Storage returned an invalid object list.");
    }
    const media: NewsMedia[] = payload.flatMap((item) => {
      const path = getSocialMediaIconPath(item.name);
      if (!path) return [];
      const extension = path.split(".").pop()?.toLowerCase();
      const expectedType = extension ? MIME_BY_EXTENSION[extension] : null;
      const contentType =
        typeof item.metadata?.mimetype === "string"
          ? item.metadata.mimetype === "image/jpg"
            ? "image/jpeg"
            : item.metadata.mimetype
          : expectedType;
      if (!expectedType || (contentType && contentType !== expectedType)) return [];
      return [{
        path,
        url: getStoragePublicUrl(path, BUCKET) ?? "",
        contentType: contentType || expectedType,
        size: typeof item.metadata?.size === "number" ? item.metadata.size : null,
      }];
    });
    return NextResponse.json({ media }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not list social media icons.", error);
    return NextResponse.json({ error: "Gagal memuat bucket media-sosial." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }
  if (Number(request.headers.get("content-length") || 0) > MAX_FILE_BYTES + 1024 * 1024) {
    return NextResponse.json({ error: "Ikon maksimal berukuran 5 MB." }, { status: 413 });
  }
  try {
    const authError = await requireAdmin();
    if (authError) return authError;
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Pilih file PNG, JPEG, atau WebP." }, { status: 400 });
    }
    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: "Ikon maksimal berukuran 5 MB." }, { status: 413 });
    }
    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    const contentType = MIME_BY_EXTENSION[extension];
    if (!contentType || file.type !== contentType) {
      return NextResponse.json({ error: "Format ikon harus PNG, JPEG, atau WebP." }, { status: 415 });
    }
    const baseName =
      file.name
        .replace(/\.[^.]+$/, "")
        .normalize("NFKD")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40) || "ikon";
    const path = `${Date.now()}-${randomUUID()}-${baseName}.${extension}`;
    const response = await supabaseStorageFetch(
      `object/${BUCKET}/${encodeURIComponent(path)}`,
      {
        method: "POST",
        headers: { "Content-Type": contentType, "x-upsert": "false" },
        body: Buffer.from(await file.arrayBuffer()),
      }
    );
    if (!response.ok) {
      const details = await response.text().catch(() => "");
      console.error(`Supabase Storage upload failed (HTTP ${response.status}).`, details);
      return NextResponse.json({ error: "Ikon belum dapat diunggah." }, { status: 502 });
    }
    return NextResponse.json(
      { path, url: getStoragePublicUrl(path, BUCKET), contentType },
      { status: 201 }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not upload social media icon.", error);
    return NextResponse.json({ error: "Ikon belum dapat diunggah ke bucket media-sosial." }, { status: 503 });
  }
}
