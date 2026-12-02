import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { listNews } from "@/lib/news";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const requestedLimit = Number(url.searchParams.get("limit") || 500);
    const limit =
      Number.isFinite(requestedLimit) && requestedLimit > 0
        ? Math.min(Math.floor(requestedLimit), 1000)
        : 500;
    const news = await listNews({
      homepageOnly: url.searchParams.get("homepage") === "true",
      limit,
    });
    return NextResponse.json(
      { news },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load published news.", error);
    return NextResponse.json(
      { error: "Berita belum dapat dimuat. Silakan coba kembali." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
