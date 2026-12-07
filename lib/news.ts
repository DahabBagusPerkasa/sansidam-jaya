import { supabaseServiceFetch } from "./admin-auth";
import { getStorageObjectPath, getStoragePublicUrl } from "./storage-media";
import type { NewsInput, NewsRecord } from "./news-types";
import { MAX_HOMEPAGE_NEWS } from "./content-limits";
import {
  encodeMediaPaths,
  getMediaContentType,
  readStoredMediaPaths,
  validateMediaPathList,
} from "./media-assets";

const NEWS_SELECT =
  "id,konten,judul,tanggal_berita,isi,kategori,badge,show,created_at";
const NEWS_TABLE = "berita";
export { MAX_HOMEPAGE_NEWS } from "./content-limits";
type StoredNewsRecord = Omit<
  NewsRecord,
  "mediaUrl" | "mediaPaths" | "mediaItems"
>;

export class HomepageNewsLimitError extends Error {
  constructor() {
    super(`Maksimal ${MAX_HOMEPAGE_NEWS} berita dapat ditampilkan di beranda.`);
    this.name = "HomepageNewsLimitError";
  }
}

export function getNewsMediaPath(konten: string | null): string | null {
  return getStorageObjectPath(konten, "konten-berita");
}

export function getNewsMediaPaths(konten: string | null): string[] {
  return readStoredMediaPaths(konten, (path) =>
    typeof path === "string" ? getNewsMediaPath(path) : null
  );
}

export function getNewsMediaUrl(konten: string | null): string | null {
  return getStoragePublicUrl(getNewsMediaPaths(konten)[0] ?? null, "konten-berita");
}

function isNewsRecord(value: unknown): value is StoredNewsRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    "konten" in value &&
    (value.konten === null || typeof value.konten === "string") &&
    "judul" in value &&
    typeof value.judul === "string" &&
    "tanggal_berita" in value &&
    typeof value.tanggal_berita === "string" &&
    "isi" in value &&
    typeof value.isi === "string" &&
    "kategori" in value &&
    typeof value.kategori === "string" &&
    "badge" in value &&
    (value.badge === null || typeof value.badge === "string") &&
    "show" in value &&
    typeof value.show === "boolean" &&
    "created_at" in value &&
    typeof value.created_at === "string"
  );
}

function withMediaUrl(row: StoredNewsRecord): NewsRecord {
  const mediaPaths = getNewsMediaPaths(row.konten);
  const mediaItems = mediaPaths.flatMap((path) => {
    const url = getStoragePublicUrl(path, "konten-berita");
    return url ? [{ path, url, contentType: getMediaContentType(path) }] : [];
  });
  return {
    ...row,
    mediaPaths,
    mediaItems,
    mediaUrl: mediaItems[0]?.url ?? null,
  };
}

export async function listNews(options?: {
  homepageOnly?: boolean;
  limit?: number;
}): Promise<NewsRecord[]> {
  const query = new URLSearchParams({
    select: NEWS_SELECT,
    order: "tanggal_berita.desc,created_at.desc",
    limit: String(
      Math.max(
        1,
        Math.min(
          options?.limit ?? 500,
          options?.homepageOnly ? MAX_HOMEPAGE_NEWS : 1000
        )
      )
    ),
  });
  if (options?.homepageOnly) query.set("show", "eq.true");

  const response = await supabaseServiceFetch(
    `${NEWS_TABLE}?${query.toString()}`
  );
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not load public.berita (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }

  const payload: unknown = await response.json();
  if (!Array.isArray(payload) || !payload.every(isNewsRecord)) {
    throw new Error("Supabase returned invalid public.berita data.");
  }
  return payload.map(withMediaUrl);
}

export function validateNewsInput(
  value: unknown
): { ok: true; input: NewsInput } | { ok: false; error: string } {
  if (typeof value !== "object" || value === null) {
    return { ok: false, error: "Data berita tidak valid." };
  }

  const record = value as Record<string, unknown>;
  const judul = typeof record.judul === "string" ? record.judul.trim() : "";
  const tanggalBerita =
    typeof record.tanggal_berita === "string"
      ? record.tanggal_berita.trim()
      : "";
  const isi = typeof record.isi === "string" ? record.isi.trim() : "";
  const kategori =
    typeof record.kategori === "string" ? record.kategori.trim() : "";
  const badge =
    typeof record.badge === "string" ? record.badge.trim() || null : null;
  const rawMediaPaths =
    "mediaPaths" in record
      ? record.mediaPaths
      : typeof record.konten === "string" && record.konten.startsWith("[")
        ? (() => {
            try {
              return JSON.parse(record.konten);
            } catch {
              return null;
            }
          })()
        : typeof record.konten === "string" && record.konten.trim()
          ? [record.konten.trim()]
          : [];

  if (!judul || judul.length > 200) {
    return { ok: false, error: "Judul wajib diisi (maksimal 200 karakter)." };
  }
  const parsedDate = new Date(`${tanggalBerita}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(tanggalBerita) ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== tanggalBerita
  ) {
    return { ok: false, error: "Tanggal berita tidak valid." };
  }
  if (!isi || isi.length > 50000) {
    return { ok: false, error: "Isi berita wajib diisi (maksimal 50.000 karakter)." };
  }
  if (!kategori || kategori.length > 80) {
    return { ok: false, error: "Kategori wajib diisi (maksimal 80 karakter)." };
  }
  if (badge && badge.length > 80) {
    return { ok: false, error: "Badge maksimal 80 karakter." };
  }
  const validatedMedia = validateMediaPathList(rawMediaPaths, (path) =>
    typeof path === "string" ? getNewsMediaPath(path) : null
  );
  if ("error" in validatedMedia) {
    return {
      ok: false,
      error: validatedMedia.error,
    };
  }
  if (typeof record.show !== "boolean") {
    return { ok: false, error: "Status publikasi tidak valid." };
  }

  return {
    ok: true,
    input: {
      konten: encodeMediaPaths(validatedMedia.paths),
      mediaPaths: validatedMedia.paths,
      judul,
      tanggal_berita: tanggalBerita,
      isi,
      kategori,
      badge,
      show: record.show,
    },
  };
}

async function ensureHomepageNewsCapacity(excludeId?: number): Promise<void> {
  const query = new URLSearchParams({
    select: "id",
    show: "eq.true",
    limit: String(MAX_HOMEPAGE_NEWS + 1),
  });
  const response = await supabaseServiceFetch(`${NEWS_TABLE}?${query.toString()}`);
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not check homepage news limit (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }
  const homepageNews: unknown = await response.json();
  if (
    !Array.isArray(homepageNews) ||
    !homepageNews.every(
      (item) =>
        typeof item === "object" &&
        item !== null &&
        "id" in item &&
        typeof item.id === "number"
    )
  ) {
    throw new Error("Supabase returned invalid homepage news data.");
  }
  if (
    homepageNews.filter((item) => item.id !== excludeId).length >=
    MAX_HOMEPAGE_NEWS
  ) {
    throw new HomepageNewsLimitError();
  }
}

export async function createNews(input: NewsInput): Promise<NewsRecord> {
  if (input.show) await ensureHomepageNewsCapacity();
  const response = await supabaseServiceFetch(NEWS_TABLE, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      konten: encodeMediaPaths(input.mediaPaths),
      judul: input.judul,
      tanggal_berita: input.tanggal_berita,
      isi: input.isi,
      kategori: input.kategori,
      badge: input.badge,
      show: input.show,
    }),
  });
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not create public.berita (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || rows.length !== 1 || !isNewsRecord(rows[0])) {
    throw new Error("Supabase returned invalid data after creating berita.");
  }
  return withMediaUrl(rows[0]);
}

export async function updateNews(
  id: number,
  input: NewsInput
): Promise<NewsRecord | null> {
  if (input.show) await ensureHomepageNewsCapacity(id);
  const query = new URLSearchParams({
    id: `eq.${id}`,
    select: NEWS_SELECT,
  });
  const response = await supabaseServiceFetch(
    `${NEWS_TABLE}?${query.toString()}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        konten: encodeMediaPaths(input.mediaPaths),
        judul: input.judul,
        tanggal_berita: input.tanggal_berita,
        isi: input.isi,
        kategori: input.kategori,
        badge: input.badge,
        show: input.show,
      }),
    }
  );
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not update public.berita (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error("Supabase returned invalid data after updating berita.");
  }
  if (rows.length === 0) return null;
  if (rows.length !== 1 || !isNewsRecord(rows[0])) {
    throw new Error("Supabase returned invalid data after updating berita.");
  }
  return withMediaUrl(rows[0]);
}

export async function deleteNews(id: number): Promise<boolean> {
  const query = new URLSearchParams({
    id: `eq.${id}`,
    select: "id",
  });
  const response = await supabaseServiceFetch(
    `${NEWS_TABLE}?${query.toString()}`,
    {
      method: "DELETE",
      headers: { Prefer: "return=representation" },
    }
  );
  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `Could not delete public.berita (HTTP ${response.status})${details ? `: ${details}` : ""}`
    );
  }
  const rows: unknown = await response.json();
  if (!Array.isArray(rows)) {
    throw new Error("Supabase returned invalid data after deleting berita.");
  }
  return rows.length === 1;
}
