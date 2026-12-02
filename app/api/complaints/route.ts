import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { getSignedInAdmin } from "@/lib/admin-auth";
import { listComplaints } from "@/lib/complaints";

const MAX_REPORT_LENGTH = 5000;

function isSameOrigin(request: NextRequest): boolean {
  return request.headers.get("origin") === new URL(request.url).origin;
}

export async function GET() {
  try {
    const admin = await getSignedInAdmin();
    if (!admin) {
      return NextResponse.json(
        { error: "Sesi Anda telah berakhir. Silakan login kembali." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const complaints = await listComplaints();
    return NextResponse.json(
      { complaints },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    unstable_rethrow(error);
    console.error("Could not load admin complaints.", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar pengaduan." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_REPORT_LENGTH + 512) {
    return NextResponse.json(
      { error: "Laporan terlalu panjang. Maksimal 5.000 karakter." },
      { status: 413 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Isi laporan tidak valid." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null || !("laporan" in body)) {
    return NextResponse.json({ error: "Isi laporan tidak valid." }, { status: 400 });
  }

  if ("website" in body && body.website !== "") {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  if (typeof body.laporan !== "string") {
    return NextResponse.json({ error: "Isi laporan tidak valid." }, { status: 400 });
  }

  const laporan = body.laporan.trim();
  if (laporan.length < 10 || laporan.length > MAX_REPORT_LENGTH) {
    return NextResponse.json(
      { error: "Laporan harus berisi 10 sampai 5.000 karakter." },
      { status: 400 }
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Complaint submission is missing Supabase server configuration.");
    return NextResponse.json(
      { error: "Layanan pengaduan belum siap. Silakan coba lagi nanti." },
      { status: 503 }
    );
  }

  try {
    const projectUrl = new URL(supabaseUrl);
    projectUrl.pathname = projectUrl.pathname.replace(/\/+$/, "");
    projectUrl.search = "";
    projectUrl.hash = "";
    const baseUrl = projectUrl.toString().replace(/\/$/, "");

    const response = await fetch(`${baseUrl}/rest/v1/pengaduan`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({ laporan, task: false }),
      cache: "no-store",
    });

    if (!response.ok) {
      console.error(
        `Supabase complaint insert failed with HTTP ${response.status}.`
      );
      return NextResponse.json(
        {
          error:
            response.status === 401 || response.status === 403
              ? "Supabase menolak penyimpanan. Periksa izin INSERT service_role dan pengaturan RLS tabel pengaduan."
              : response.status === 404 || response.status === 400
              ? "Data pengaduan belum dapat disimpan. Periksa tabel pengaduan dan kolom laporan/task di Supabase."
              : "Pengaduan belum dapat disimpan. Silakan coba kembali nanti.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      { message: "Pengaduan berhasil dikirim. Terima kasih atas laporannya." },
      { status: 201 }
    );
  } catch (error) {
    console.error("Could not submit complaint to Supabase.", error);
    return NextResponse.json(
      { error: "Tidak dapat terhubung ke layanan pengaduan. Silakan coba lagi nanti." },
      { status: 503 }
    );
  }
}
