import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { listSocialMedia } from "@/lib/social-media";

export async function GET() {
  try {
    const items = await listSocialMedia();
    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load public social media.", error);
    return NextResponse.json(
      { error: "Media sosial belum dapat dimuat." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
