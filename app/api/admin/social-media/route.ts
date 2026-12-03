import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin } from "@/lib/admin-auth";
import {
  createSocialMedia,
  listSocialMedia,
  validateSocialMediaInput,
} from "@/lib/social-media";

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
    const items = await listSocialMedia();
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load admin social media.", error);
    return NextResponse.json(
      { error: "Daftar media sosial belum dapat dimuat." },
      { status: 503 }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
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
    const item = await createSocialMedia(parsed.input);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not create social media.", error);
    return NextResponse.json(
      { error: "Media sosial belum dapat disimpan." },
      { status: 503 }
    );
  }
}
