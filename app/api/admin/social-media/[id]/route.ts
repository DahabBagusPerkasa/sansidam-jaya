import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin } from "@/lib/admin-auth";
import {
  deleteSocialMedia,
  updateSocialMedia,
  validateSocialMediaInput,
} from "@/lib/social-media";

type RouteContext = { params: Promise<{ id: string }> };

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

export async function PATCH(request: NextRequest, context: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }
  const id = parseId((await context.params).id);
  if (id === null) {
    return NextResponse.json({ error: "ID media sosial tidak valid." }, { status: 400 });
  }
  try {
    const authError = await requireAdmin();
    if (authError) return authError;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Data media sosial tidak valid." }, { status: 400 });
    }
    const parsed = validateSocialMediaInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const item = await updateSocialMedia(id, parsed.input);
    if (!item) {
      return NextResponse.json({ error: "Media sosial tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ item });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not update social media.", error);
    return NextResponse.json({ error: "Media sosial belum dapat diperbarui." }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }
  const id = parseId((await context.params).id);
  if (id === null) {
    return NextResponse.json({ error: "ID media sosial tidak valid." }, { status: 400 });
  }
  try {
    const authError = await requireAdmin();
    if (authError) return authError;
    const deleted = await deleteSocialMedia(id);
    if (!deleted) {
      return NextResponse.json({ error: "Media sosial tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not delete social media.", error);
    return NextResponse.json({ error: "Media sosial belum dapat dihapus." }, { status: 503 });
  }
}
